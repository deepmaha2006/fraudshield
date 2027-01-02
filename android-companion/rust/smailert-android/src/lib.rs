use jni::{
    objects::{JClass, JString},
    sys::jstring,
    JNIEnv,
};
use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{json, Value};

// ------------------------------------------------------------------ URL extraction

static URL_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(
        r#"(?i)\bhttps?://[^\s<>"'()]+|\b(?:[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?\.)+(?:com|net|org|info|biz|co|uk|io|app|link|click|live|online|site|xyz|top|win|gq|ml|tk|cf|ga)\b(?:/[^\s<>"'()]*)?"#,
    )
    .unwrap()
});

fn extract_urls_vec(text: &str) -> Vec<String> {
    URL_RE
        .find_iter(text)
        .map(|m| m.as_str().trim_end_matches('.').to_string())
        .collect()
}

// ------------------------------------------------------------------ Scam signal patterns

struct Signal {
    name: &'static str,
    weight: i32,
    re: Regex,
}

static SIGNALS: Lazy<Vec<Signal>> = Lazy::new(|| {
    let patterns: &[(&str, i32, &str)] = &[
        // High-confidence malicious patterns
        (
            "prize_lottery",
            40,
            r"(?i)\b(you.{0,5}(won|win|winner)|prize|lottery|jackpot|congratulations.{0,20}(won|selected))\b",
        ),
        (
            "account_suspended",
            35,
            r"(?i)\b(account.{0,10}(suspended|blocked|locked|disabled|restrict|compromis|unauthori)|verify.{0,10}account|update.{0,10}detail)\b",
        ),
        (
            "bank_verify",
            35,
            r"(?i)\b(bank.{0,15}(confirm|verif|update|click)|card.{0,10}(blocked|suspend|limit)|payment.{0,10}(fail|declin|issue))\b",
        ),
        (
            "authority_impersonation",
            40,
            r"(?i)\b(hmrc|irs|dvla|nhs|gov\.uk|police|court|warrant|arrest|fine.{0,5}must.{0,5}pay|official.{0,5}notice)\b",
        ),
        (
            "delivery_scam",
            30,
            r"(?i)\b(parcel.{0,10}(held|fee|custom|duty|failed)|delivery.{0,10}(attempt|fail|fee|update)|dhl|fedex|ups|royal.{0,5}mail).{0,30}(click|pay|confirm|link)\b",
        ),
        (
            "urgent_click",
            25,
            r"(?i)\b(urgent|immediately|expires?.{0,10}(today|hour|min)|act.{0,5}now|last.{0,5}(chance|warning)|limited.{0,5}(time|offer))\b",
        ),
        (
            "credential_harvest",
            35,
            r"(?i)\b(enter.{0,10}(password|pin|card|cvv|security.code)|confirm.{0,10}(identity|detail|info))\b",
        ),
        (
            "refund_tax",
            30,
            r"(?i)\b(tax.{0,10}(refund|rebate|return)|unclaimed.{0,10}(refund|fund)|claim.{0,10}(refund|tax|rebate))\b",
        ),
        (
            "short_url",
            15,
            r"(?i)\b(bit\.ly|tinyurl|goo\.gl|t\.co|ow\.ly|buff\.ly|adf\.ly|shorte\.st)/[a-zA-Z0-9]+",
        ),
        (
            "suspicious_tld",
            20,
            r"(?i)\b[a-z0-9\-]+\.(tk|ml|ga|cf|gq|xyz|top|win|click|live)\b",
        ),
        (
            "otp_request",
            15,
            r"(?i)\b(one.{0,5}time.{0,5}(password|code|pin)|otp|verification.{0,5}code|don.{0,5}t.{0,5}share.{0,5}code)\b",
        ),
        (
            "investment_scam",
            30,
            r"(?i)\b(invest.{0,10}(return|profit|guarant)|crypto.{0,10}(profit|earn|trade)|earn.{0,20}per.{0,5}(day|week|hour|month))\b",
        ),
    ];

    patterns
        .iter()
        .filter_map(|(name, weight, pat)| {
            Regex::new(pat)
                .ok()
                .map(|re| Signal { name, weight: *weight, re })
        })
        .collect()
});

// ------------------------------------------------------------------ Analysis engine

struct Analysis {
    risk: i32,
    signals: Vec<&'static str>,
    urls: Vec<String>,
}

fn analyze(text: &str, sender: &str) -> Analysis {
    let urls = extract_urls_vec(text);
    let mut risk: i32 = 0;
    let mut fired: Vec<&'static str> = Vec::new();

    for sig in SIGNALS.iter() {
        if sig.re.is_match(text) {
            risk += sig.weight;
            fired.push(sig.name);
        }
    }

    // URL count amplifier: more URLs in an SMS = higher suspicion
    if urls.len() >= 2 {
        risk += 10 * (urls.len() as i32 - 1);
    }

    // Sender heuristics
    let sender_lc = sender.to_lowercase();
    if !sender.is_empty() {
        // Numeric sender with many URLs is suspicious
        let is_numeric = sender.chars().all(|c| c.is_ascii_digit() || c == '+' || c == ' ' || c == '-');
        if is_numeric && !urls.is_empty() {
            risk += 5;
        }
        // Alpha sender impersonating known brands
        let brand_re = Regex::new(r"(?i)(amazon|paypal|netflix|apple|google|microsoft|barclays|lloyds|natwest|hsbc|santander|halifax|amazon.pay)").unwrap();
        if brand_re.is_match(&sender_lc) {
            risk += 15;
            fired.push("brand_impersonation");
        }
    }

    // Cap at 100
    risk = risk.min(100).max(0);

    Analysis { risk, signals: fired, urls }
}

fn verdict(risk: i32) -> &'static str {
    if risk >= 55 {
        "malicious"
    } else if risk >= 25 {
        "suspicious"
    } else {
        "legit"
    }
}

// ------------------------------------------------------------------ JNI bindings

/// `SmailertNative.analyzeMessage(String text, String sender) → String (JSON)`
///
/// Returns: `{"verdict":"legit"|"suspicious"|"malicious","risk":0–100,"links":["…"],"signals":N}`
#[no_mangle]
pub extern "system" fn Java_com_smailert_app_SmailertNative_analyzeMessage<'local>(
    mut env: JNIEnv<'local>,
    _class: JClass<'local>,
    text: JString<'local>,
    sender: JString<'local>,
) -> jstring {
    let text = jstr(&mut env, text);
    let sender = jstr(&mut env, sender);
    let a = analyze(&text, &sender);
    let out = json!({
        "verdict": verdict(a.risk),
        "risk": a.risk,
        "links": a.urls,
        "signals": a.signals.len(),
    });
    to_jstring(&mut env, &out.to_string())
}

/// `SmailertNative.extractUrls(String text) → String (JSON array)`
#[no_mangle]
pub extern "system" fn Java_com_smailert_app_SmailertNative_extractUrls<'local>(
    mut env: JNIEnv<'local>,
    _class: JClass<'local>,
    text: JString<'local>,
) -> jstring {
    let text = jstr(&mut env, text);
    let urls = extract_urls_vec(&text);
    let arr: Value = Value::Array(urls.into_iter().map(Value::String).collect());
    to_jstring(&mut env, &arr.to_string())
}

/// `SmailertNative.classifyMessage(String text, String sender) → String (JSON)`
#[no_mangle]
pub extern "system" fn Java_com_smailert_app_SmailertNative_classifyMessage<'local>(
    mut env: JNIEnv<'local>,
    _class: JClass<'local>,
    text: JString<'local>,
    sender: JString<'local>,
) -> jstring {
    let text_str = jstr(&mut env, text);
    let sender_str = jstr(&mut env, sender);
    let a = analyze(&text_str, &sender_str);
    let v = verdict(a.risk);
    let label = match v {
        "malicious" => "High risk — likely phishing or scam",
        "suspicious" => "Possible scam — review before clicking",
        _ => "Appears legitimate",
    };
    let out = json!({
        "verdict": v,
        "risk": a.risk,
        "label": label,
        "links": a.urls,
        "signals": a.signals,
        "sender": sender_str,
    });
    to_jstring(&mut env, &out.to_string())
}

// ------------------------------------------------------------------ helpers

fn jstr(env: &mut JNIEnv, s: JString) -> String {
    env.get_string(&s)
        .map(String::from)
        .unwrap_or_default()
}

fn to_jstring(env: &mut JNIEnv, s: &str) -> jstring {
    env.new_string(s)
        .map(|j| j.into_raw())
        .unwrap_or(std::ptr::null_mut())
}

// ------------------------------------------------------------------ unit tests

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_sms_is_legit() {
        let a = analyze("Hi, your appointment is at 3pm tomorrow.", "");
        assert_eq!(verdict(a.risk), "legit");
    }

    #[test]
    fn prize_sms_is_malicious() {
        let a = analyze(
            "Congratulations! You have won a £500 prize. Click http://bit.ly/xyz to claim NOW!",
            "",
        );
        assert!(a.risk >= 55, "risk was {}", a.risk);
        assert_eq!(verdict(a.risk), "malicious");
    }

    #[test]
    fn suspicious_bank_sms() {
        let a = analyze(
            "Your account has been suspended. Verify your details at http://secure-natwest.tk",
            "",
        );
        assert!(a.risk >= 30);
        assert!(["suspicious", "malicious"].contains(&verdict(a.risk)));
    }

    #[test]
    fn url_extraction() {
        let urls = extract_urls_vec("Visit https://example.com and http://bad.tk/path");
        assert_eq!(urls.len(), 2);
    }

    #[test]
    fn extract_returns_empty_for_no_urls() {
        let urls = extract_urls_vec("Call me back when you can.");
        assert!(urls.is_empty());
    }
}
