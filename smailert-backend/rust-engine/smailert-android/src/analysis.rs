// Pure text analysis for offline SMS pre-screening.
// Extracted from smailert-core/src/port.rs — network-free, async-free.
#![forbid(unsafe_code)]

use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

use serde_json::{Value, json};

// ─── Timestamp helper ─────────────────────────────────────────────────────

pub fn ms_to_iso(ms: f64) -> String {
    let ms_i = ms as i64;
    match chrono::DateTime::from_timestamp(
        ms_i / 1000,
        ((ms_i % 1000).unsigned_abs() as u32) * 1_000_000,
    ) {
        Some(dt) => dt.format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string(),
        None => "1970-01-01T00:00:00.000Z".to_string(),
    }
}

// ─── Scam database ────────────────────────────────────────────────────────

const SCAM_RULES_JSON: &str =
    include_str!("../../smailert-core/scam-rules.json");

struct CompiledRule {
    id: String,
    name: String,
    what: String,
    how: String,
    weight: f64,
    needs: Option<String>,
    tests: Vec<fancy_regex::Regex>,
}

struct CompiledType {
    id: String,
    name: String,
    test: fancy_regex::Regex,
}

struct ScamDb {
    rules: Vec<CompiledRule>,
    types: Vec<CompiledType>,
    official: HashSet<String>,
    shared: HashSet<String>,
}

static SCAM_DB: OnceLock<ScamDb> = OnceLock::new();

fn get_db() -> &'static ScamDb {
    SCAM_DB.get_or_init(|| {
        let v: Value = serde_json::from_str(SCAM_RULES_JSON)
            .expect("scam-rules.json is embedded at compile time");
        let compile_words = |words: &Value| -> fancy_regex::Regex {
            let parts: Vec<String> = words
                .as_array()
                .unwrap_or(&vec![])
                .iter()
                .map(|w| {
                    let ws = w.as_str().unwrap_or("");
                    let open = ws.ends_with('*');
                    let base = if open { &ws[..ws.len() - 1] } else { ws };
                    let escaped =
                        regex::escape(&base.to_lowercase()).replace(' ', r"\s+");
                    let latin = ws.chars().any(|c| c.is_ascii_alphanumeric());
                    let starts_latin = ws
                        .chars()
                        .next()
                        .map(|c| c.is_ascii_alphanumeric())
                        .unwrap_or(false);
                    let ends_latin = ws
                        .chars()
                        .last()
                        .map(|c| c.is_ascii_alphanumeric())
                        .unwrap_or(false);
                    let lb = if starts_latin { "(?<![a-zA-Z0-9])" } else { "" };
                    let la = if latin && !open && ends_latin {
                        "(?![a-zA-Z0-9])"
                    } else {
                        ""
                    };
                    format!("{lb}{escaped}{la}")
                })
                .collect();
            let pattern = format!("(?i){}", parts.join("|"));
            fancy_regex::Regex::new(&pattern)
                .unwrap_or_else(|_| fancy_regex::Regex::new("(?i)(?!x)x").unwrap())
        };
        let rules = v["rules"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .map(|r| {
                let tests = r["all"]
                    .as_array()
                    .unwrap_or(&vec![])
                    .iter()
                    .map(compile_words)
                    .collect();
                CompiledRule {
                    id: r["id"].as_str().unwrap_or("").to_string(),
                    name: r["name"].as_str().unwrap_or("").to_string(),
                    what: r["what"].as_str().unwrap_or("").to_string(),
                    how: r["how"].as_str().unwrap_or("").to_string(),
                    weight: r["weight"].as_f64().unwrap_or(0.0),
                    needs: r["needs"].as_str().map(|s| s.to_string()),
                    tests,
                }
            })
            .collect();
        let types = v["types"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .map(|t| CompiledType {
                id: t["id"].as_str().unwrap_or("").to_string(),
                name: t["name"].as_str().unwrap_or("").to_string(),
                test: compile_words(&t["any"]),
            })
            .collect();
        let official: HashSet<String> = v["official"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .filter_map(|x| x.as_str().map(|s| s.to_string()))
            .collect();
        let shared: HashSet<String> = v["shared"]
            .as_array()
            .unwrap_or(&vec![])
            .iter()
            .filter_map(|x| x.as_str().map(|s| s.to_string()))
            .collect();
        ScamDb { rules, types, official, shared }
    })
}

// ─── Domain info ─────────────────────────────────────────────────────────

struct DomainInfo {
    domain: Option<String>,
    is_icann: bool,
    is_ip: bool,
}

fn is_valid_hostname_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '-' || c == '.' || c == '_' || !c.is_ascii()
}

fn parse_domain_info(host: &str) -> DomainInfo {
    let h = host.trim_matches(|c| c == '[' || c == ']');
    if h.parse::<std::net::Ipv4Addr>().is_ok()
        || h.parse::<std::net::Ipv6Addr>().is_ok()
    {
        return DomainInfo {
            domain: Some(h.to_string()),
            is_icann: false,
            is_ip: true,
        };
    }
    if h.chars().any(|c| !is_valid_hostname_char(c)) {
        return DomainInfo {
            domain: Some(h.to_string()),
            is_icann: false,
            is_ip: false,
        };
    }
    let labels: Vec<&str> = h.split('.').collect();
    if labels.len() < 2 {
        return DomainInfo {
            domain: Some(h.to_string()),
            is_icann: false,
            is_ip: false,
        };
    }
    let suffix = detect_suffix(&labels);
    let suffix_parts = suffix.split('.').count();
    if labels.len() <= suffix_parts {
        return DomainInfo { domain: None, is_icann: true, is_ip: false };
    }
    let registrable_idx = labels.len() - suffix_parts - 1;
    let label = labels[registrable_idx];
    let registrable = format!("{}.{}", label, suffix);
    let is_icann = !suffix.is_empty();
    DomainInfo { domain: Some(registrable), is_icann, is_ip: false }
}

fn detect_suffix(labels: &[&str]) -> String {
    if labels.len() >= 2 {
        let two =
            format!("{}.{}", labels[labels.len() - 2], labels[labels.len() - 1]);
        match two.to_lowercase().as_str() {
            "co.in" | "net.in" | "org.in" | "firm.in" | "gen.in" | "ind.in"
            | "ac.in" | "edu.in" | "res.in" | "gov.in" | "nic.in" | "mil.in" => {
                return two;
            }
            "co.uk" | "org.uk" | "me.uk" | "ltd.uk" | "net.uk" | "gov.uk"
            | "sch.uk" => return two,
            "com.au" | "net.au" | "org.au" | "edu.au" | "gov.au" | "asn.au"
            | "id.au" => return two,
            "com.br" | "org.br" | "net.br" | "edu.br" | "gov.br" => return two,
            "co.jp" | "or.jp" | "ne.jp" | "ac.jp" | "go.jp" | "ed.jp" => {
                return two;
            }
            "co.nz" | "org.nz" | "net.nz" | "govt.nz" | "ac.nz" => return two,
            "co.za" | "org.za" | "net.za" | "gov.za" | "edu.za" => return two,
            _ => {}
        }
    }
    labels.last().map(|s| s.to_string()).unwrap_or_default()
}

// ─── Helpers ─────────────────────────────────────────────────────────────

#[allow(dead_code)]
fn val_to_arr<'a>(v: &'a Value, _param: &str) -> Result<&'a Vec<Value>, String> {
    match v {
        Value::Array(a) => Ok(a),
        _ => Err("signals is not iterable".to_string()),
    }
}

#[allow(dead_code)]
fn val_to_str_coerce(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        Value::Array(a) => a
            .iter()
            .map(|e| match e {
                Value::Null => String::new(),
                _ => val_to_str_coerce(e),
            })
            .collect::<Vec<_>>()
            .join(","),
        Value::Object(_) => "[object Object]".to_string(),
    }
}

#[allow(dead_code)]
fn js_falsy(v: &Value) -> bool {
    match v {
        Value::Null => true,
        Value::Bool(false) => true,
        Value::Number(n) => {
            n.as_f64().map(|f| f == 0.0 || f.is_nan()).unwrap_or(false)
        }
        Value::String(s) => s.is_empty(),
        _ => false,
    }
}

#[allow(dead_code)]
fn js_str_or_empty(v: &Value) -> String {
    if js_falsy(v) { String::new() } else { val_to_str_coerce(v) }
}

// ─── Text normalisation ───────────────────────────────────────────────────

static ADVICE_PATTERNS: OnceLock<Vec<regex::Regex>> = OnceLock::new();

fn get_advice_patterns() -> &'static Vec<regex::Regex> {
    ADVICE_PATTERNS.get_or_init(|| {
        let pats = [
            r"(?i)\b(?:do not|don't|never|not to|please avoid|avoid)\s+(?:ever\s+)?(?:share|shar|disclos|giv|reveal|tell|forward|send|enter|click|provide)[^.!\n|]{0,120}",
            r"(?i)\b(?:will|does|do|would)\s+(?:never|not)\s+(?:ask|call|request)[^.!\n|]{0,120}",
            r"(?i)\bnever\s+asks?\b[^.!\n|]{0,120}",
            r"(?i)(?:otp|pin|cvv|password)[^.!\n|]{0,40}\b(?:share|kisi)[^.!\n|]{0,20}\b(?:na|mat|nahi)\b[^.!\n|]{0,20}",
            r"(?i)[^.!\n|]{0,60}\b(?:share|batay?[ea]?)\s+(?:na|mat|nahi)\b[^.!\n|]{0,20}",
        ];
        pats.iter().map(|p| regex::Regex::new(p).unwrap()).collect()
    })
}

fn normalise_text(text: &str) -> String {
    use unicode_normalization::UnicodeNormalization;
    let nfkc: String = text.nfkc().collect();
    let no_invisible: String = nfkc
        .chars()
        .filter(|&c| {
            c != '\u{00AD}'
                && !('\u{200B}'..='\u{200F}').contains(&c)
                && !('\u{2060}'..='\u{2064}').contains(&c)
                && c != '\u{FEFF}'
        })
        .collect();
    let collapsed = regex::Regex::new(r"\s+")
        .unwrap()
        .replace_all(&no_invisible, " ");
    collapsed.chars().take(20000).collect()
}

fn without_advice_str(text: &str) -> String {
    let mut result = text.to_string();
    for re in get_advice_patterns() {
        result = re.replace_all(&result, " ").to_string();
    }
    result
}

fn is_official_host(host: &str) -> bool {
    let db = get_db();
    let info = parse_domain_info(host);
    if info.domain.as_deref().is_some_and(|d| db.official.contains(d)) {
        return true;
    }
    let re = regex::Regex::new(r"(?i)(^|\.)(?:gov|nic|bank)\.in$").unwrap();
    re.is_match(host)
}

// ─── Sender classifier ────────────────────────────────────────────────────

fn read_sender_internal(s: &str) -> Value {
    if s.is_empty() || s == "unknown" {
        return json!({"kind": "unknown", "name": "Unknown sender"});
    }
    let re_reg =
        regex::Regex::new(r"(?i)^[A-Z]{2}-([A-Z0-9]{3,11})(?:-([PSTG]))?$")
            .unwrap();
    if let Some(caps) = re_reg.captures(s) {
        let name = caps.get(1).map(|m| m.as_str()).unwrap_or("");
        let letter = caps.get(2).map(|m| m.as_str().to_uppercase());
        let letter_map: HashMap<&str, &str> = [
            ("P", "advertising"),
            ("S", "service message"),
            ("T", "transaction"),
            ("G", "government"),
        ]
        .iter()
        .cloned()
        .collect();
        let use_ = letter.as_deref().and_then(|l| letter_map.get(l).copied());
        return json!({"kind": "registered", "name": name, "letter": letter, "use": use_, "raw": s});
    }
    let digits: String = s
        .chars()
        .filter(|c| !matches!(*c, ' ' | '\t' | '(' | ')' | '+' | '-'))
        .collect();
    if regex::Regex::new(r"^(?:91|0)?[6-9]\d{9}$")
        .unwrap()
        .is_match(&digits)
    {
        return json!({"kind": "person", "name": s});
    }
    if regex::Regex::new(r"^\d{3,8}$").unwrap().is_match(&digits) {
        return json!({"kind": "short", "name": s});
    }
    if regex::Regex::new(r"^\d{9,15}$").unwrap().is_match(&digits) {
        let kind = if regex::Regex::new(r"^(?:91|0)").unwrap().is_match(&digits) {
            "person"
        } else {
            "foreign"
        };
        return json!({"kind": kind, "name": s});
    }
    let re_mail =
        regex::Regex::new(r"<([^<>\s]+@[^<>\s]+)>$|^([^<>\s]+@[^<>\s]+)$")
            .unwrap();
    if let Some(caps) = re_mail.captures(s) {
        let addr = caps
            .get(1)
            .or_else(|| caps.get(2))
            .map(|m| m.as_str())
            .unwrap_or("");
        let name_part = s
            .trim_end_matches(|c| c != '<')
            .trim()
            .trim_end_matches('<')
            .trim()
            .to_string();
        let display = if name_part.is_empty() { addr.to_string() } else { name_part };
        return json!({"kind": "email", "name": display, "address": addr});
    }
    json!({"kind": "name", "name": &s[..s.len().min(60)]})
}

// ─── Classify ────────────────────────────────────────────────────────────

fn classify_internal(text: &str, sender: Option<&str>) -> Value {
    let db = get_db();
    let all = normalise_text(text);
    let asks = without_advice_str(&all);
    let from_v = read_sender_internal(sender.unwrap_or(""));
    let phone = {
        let re = fancy_regex::Regex::new(
            r"(?<![\\d.,₹])(?:\+?91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?!\d)",
        )
        .unwrap_or_else(|_| fancy_regex::Regex::new("(?!x)x").unwrap());
        re.is_match(&asks).unwrap_or(false)
    };
    // Detect links from the text itself so link-gated rules can fire
    let extracted_urls = extract_urls_from(text);
    let link = !extracted_urls.is_empty();
    let only_official = link
        && extracted_urls.iter().all(|u| {
            let host = u
                .trim_start_matches("https://")
                .trim_start_matches("http://")
                .split('/')
                .next()
                .unwrap_or(u.as_str());
            is_official_host(host)
        });
    let msg_type = db.types.iter().find(|t| t.test.is_match(&all).unwrap_or(false));
    let mut found: Vec<Value> = vec![];
    for r in &db.rules {
        if r.needs.as_deref() == Some("link") && !link {
            continue;
        }
        if r.needs.as_deref() == Some("contact") && !link && !phone {
            continue;
        }
        let all_match = r.tests.iter().all(|t| t.is_match(&asks).unwrap_or(false));
        if !all_match {
            continue;
        }
        let mut weight = r.weight;
        if only_official {
            weight *= 0.35;
        } else if from_v["kind"].as_str() == Some("registered") {
            weight *= 0.6;
        }
        let w = (weight * 100.0).round() / 100.0;
        let words: Vec<Value> = r
            .tests
            .iter()
            .map(|t| {
                t.find(&asks)
                    .unwrap_or(None)
                    .map(|m| Value::String(m.as_str().to_string()))
                    .unwrap_or(Value::String(String::new()))
            })
            .collect();
        found.push(json!({
            "rule": {"id": r.id, "name": r.name, "what": r.what, "how": r.how, "weight": r.weight},
            "weight": w,
            "words": words
        }));
    }
    found.sort_by(|a, b| {
        b["weight"]
            .as_f64()
            .unwrap_or(0.0)
            .partial_cmp(&a["weight"].as_f64().unwrap_or(0.0))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    let from_kind = from_v["kind"].as_str().unwrap_or("").to_string();
    let office_re = fancy_regex::Regex::new(r"(?i)(?<![a-zA-Z0-9])(?:bank|kyc|electricity|bijli|customs|police|cbi|income tax|rto|challan|trai|customer care|courier|fedex|india post|account|debit card|credit card|lottery|बैंक|बिजली|पुलिस|केवाईसी)(?![a-zA-Z0-9])").unwrap_or_else(|_| fancy_regex::Regex::new("(?!x)x").unwrap());
    let office_from_person = ["person", "foreign"].contains(&from_kind.as_str())
        && office_re.is_match(&asks).unwrap_or(false)
        && (phone || link)
        && !found.is_empty();
    let otp_type = msg_type.map(|t| t.id.as_str() == "otp").unwrap_or(false);
    let plain_code = otp_type && !link && found.is_empty();
    let type_obj = if let Some(t) = msg_type {
        json!({"id": t.id, "name": t.name})
    } else if from_v["letter"].as_str() == Some("P") {
        json!({"id": "offer", "name": "Offer or advertising"})
    } else if from_v["letter"].as_str() == Some("G") {
        json!({"id": "government", "name": "Government message"})
    } else if from_kind == "person" {
        json!({"id": "personal", "name": "Personal message"})
    } else {
        let name = if from_kind == "email" { "E-mail" } else { "Message" };
        json!({"id": "other", "name": name})
    };
    json!({
        "from": from_v,
        "phone": phone,
        "link": link,
        "onlyOfficial": only_official,
        "plainCode": plain_code,
        "found": found,
        "officeFromPerson": office_from_person,
        "type": type_obj
    })
}

// ─── URL extraction ───────────────────────────────────────────────────────

fn extract_urls_from(text: &str) -> Vec<String> {
    let refanged = regex::Regex::new(r"(?i)\bhxxp(s?)://")
        .unwrap()
        .replace_all(text, "http$1://")
        .into_owned();
    let text_str = fancy_regex::Regex::new(r"(?i)(?<=[a-z0-9-])\[\.\](?=[a-z0-9-])")
        .map(|re| re.replace_all(&refanged, ".").into_owned())
        .unwrap_or(refanged);
    let url_re =
        regex::Regex::new(r#"(?i)\bhttps?://[^\s<>"'`)\]]+"#).unwrap();
    let bare_re = regex::Regex::new(
        r#"(?i)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?:/[^\s<>"'`)\]]*)?"#,
    )
    .unwrap();
    let re_ip_like = regex::Regex::new(r"^\d+(\.\d+)+$").unwrap();
    let mut found_set: HashSet<String> = HashSet::new();
    let mut found_vec: Vec<String> = vec![];
    let mut insert = |s: String| {
        if found_set.insert(s.clone()) {
            found_vec.push(s);
        }
    };
    for m in url_re.find_iter(&text_str) {
        let url = m
            .as_str()
            .trim_end_matches(['.', ',', ';', ':', '!', '?'])
            .to_string();
        insert(url);
    }
    let without_full = url_re.replace_all(&text_str, " ").to_string();
    for m in bare_re.find_iter(&without_full) {
        let candidate = m
            .as_str()
            .trim_end_matches(['.', ',', ';', ':', '!', '?'])
            .to_string();
        let info = parse_domain_info(&candidate);
        if info.domain.is_some() && info.is_icann && !re_ip_like.is_match(&candidate)
        {
            insert(candidate);
        }
    }
    found_vec
}

// ─── Scoring ─────────────────────────────────────────────────────────────

fn score_signals_internal(signals: &[Value]) -> f64 {
    let risk: Vec<&Value> = signals
        .iter()
        .filter(|s| s["weight"].as_f64().map(|w| w > 0.0).unwrap_or(false))
        .collect();
    let trust: Vec<&Value> = signals
        .iter()
        .filter(|s| s["weight"].as_f64().map(|w| w < 0.0).unwrap_or(false))
        .collect();
    let noisy_or = |list: &[&Value]| -> f64 {
        1.0 - list.iter().fold(1.0f64, |acc, s| {
            acc * (1.0 - s["weight"].as_f64().unwrap_or(0.0))
        })
    };
    let raw = noisy_or(&risk);
    let trust_factor = trust
        .iter()
        .fold(1.0f64, |acc, s| acc * (1.0 + s["weight"].as_f64().unwrap_or(0.0)));
    let critical: Vec<&Value> = risk
        .iter()
        .filter(|s| s["severity"].as_str() == Some("critical"))
        .cloned()
        .collect();
    let critical_floor = noisy_or(&critical);
    ((raw * trust_factor).max(critical_floor) * 100.0).round()
}

fn verdict_for_risk(risk: f64) -> &'static str {
    if risk >= 65.0 { "malicious" } else if risk >= 30.0 { "suspicious" } else { "legit" }
}

// ─── Top-level: analyze a message ────────────────────────────────────────

/// Offline analysis of a single SMS/message.
/// Returns `{"verdict":"legit"|"suspicious"|"malicious","risk":0.0,"links":["..."]}`.
pub fn analyze_message(text: &str, sender: Option<&str>) -> Value {
    let classify = classify_internal(text, sender);
    let found = classify["found"].as_array().cloned().unwrap_or_default();
    // extract_urls_from was already called by classify_internal; re-run here for the output
    let urls = extract_urls_from(text);
    let link = !urls.is_empty();

    let mut signals: Vec<Value> = vec![];
    for f in &found {
        if let Some(w) = f["weight"].as_f64() {
            if let Some(rule) = f["rule"].as_object() {
                signals.push(json!({
                    "id": format!("scam-{}", rule.get("id").and_then(|v| v.as_str()).unwrap_or("")),
                    "category": "Message content",
                    "label": rule.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                    "detail": "",
                    "weight": w,
                    "severity": "high"
                }));
            }
        }
    }

    // Bonus signal: has external non-official links → raises risk slightly
    if link {
        let all_official = urls.iter().all(|u| {
            let host = u
                .trim_start_matches("https://")
                .trim_start_matches("http://")
                .split('/')
                .next()
                .unwrap_or(u.as_str());
            is_official_host(host)
        });
        if !all_official {
            signals.push(json!({
                "id": "has-links",
                "category": "Links",
                "label": "Contains external links",
                "detail": "",
                "weight": 0.15,
                "severity": "medium"
            }));
        }
    }

    let risk = score_signals_internal(&signals);
    let verdict = verdict_for_risk(risk);

    json!({
        "verdict": verdict,
        "risk": risk,
        "links": urls,
        "signals": signals.len()
    })
}

// ─── Public wrappers (used by JNI lib.rs) ────────────────────────────────

pub fn analyze_message_json(text: &str, sender: &str) -> String {
    let sender_opt = if sender.is_empty() { None } else { Some(sender) };
    let result = analyze_message(text, sender_opt);
    serde_json::to_string(&result).unwrap_or_else(|_| r#"{"verdict":"legit","risk":0,"links":[],"signals":0}"#.to_string())
}

pub fn extract_urls_json(text: &str) -> String {
    let urls = extract_urls_from(text);
    let v: Value = Value::Array(urls.into_iter().map(Value::String).collect());
    serde_json::to_string(&v).unwrap_or_else(|_| "[]".to_string())
}

pub fn classify_json(text: &str, sender: &str) -> String {
    let sender_opt = if sender.is_empty() { None } else { Some(sender) };
    let result = classify_internal(text, sender_opt);
    serde_json::to_string(&result).unwrap_or_else(|_| "{}".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_legit_otp() {
        let r = analyze_message("Your OTP is 123456. Do not share with anyone.", None);
        // OTP advisory messages should be legit or at most suspicious
        let verdict = r["verdict"].as_str().unwrap_or("");
        assert!(verdict == "legit" || verdict == "suspicious", "got {verdict}");
    }

    #[test]
    fn test_phishing() {
        let r = analyze_message(
            "URGENT: Your account will be blocked. Click http://bit.ly/fake to verify KYC now!",
            None,
        );
        let verdict = r["verdict"].as_str().unwrap_or("");
        assert!(
            verdict == "suspicious" || verdict == "malicious",
            "phishing should be suspicious/malicious, got {verdict}"
        );
    }

    #[test]
    fn test_url_extraction() {
        let urls = extract_urls_from("Visit https://example.com or hxxp://phish.site/steal");
        assert!(urls.iter().any(|u| u.contains("example.com")));
        assert!(urls.iter().any(|u| u.contains("phish.site")));
    }
}
