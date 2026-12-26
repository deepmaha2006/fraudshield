//! The Rust port of `engine/content.js`.

#![forbid(unsafe_code)]

use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{Value, json};
use std::collections::{HashMap, HashSet};
use unicode_normalization::UnicodeNormalization as _;
use url::Url;

fn mk_attr(n: &str) -> Regex {
    Regex::new(&format!(r#"(?i)\b{n}\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))"#)).unwrap()
}
static A_CONTENT: Lazy<Regex> = Lazy::new(|| mk_attr("content"));
static A_NAME: Lazy<Regex> = Lazy::new(|| mk_attr("name"));
static A_ID: Lazy<Regex> = Lazy::new(|| mk_attr("id"));
static A_PLACE: Lazy<Regex> = Lazy::new(|| mk_attr("placeholder"));
static A_AUTO: Lazy<Regex> = Lazy::new(|| mk_attr("autocomplete"));
static A_ACTION: Lazy<Regex> = Lazy::new(|| mk_attr("action"));
static RE_FORM: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)<form\b[^>]{0,1500}>").unwrap());
static RE_INPUT: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)<input\b[^>]{0,1500}>").unwrap());
static RE_PASS: Lazy<Regex> = Lazy::new(|| Regex::new(r#"(?i)type\s*=\s*["']?password"#).unwrap());
static RE_SENS: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)(card.?num|cc.?num|cvv|cvc|expiry|exp.?date|otp|one.?time|upi.?pin|\bpin\b|aadha+r|\bpan\b|ssn|social.?security|account.?num|ifsc|mother.?s.?maiden|net.?banking)").unwrap()
});
static RE_OG: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r#"(?i)<meta[^>]{1,1500}property\s*=\s*["']og:site_name["'][^>]{0,1500}>"#).unwrap()
});
static RE_TITLE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?i)<title[^>]{0,1500}>([\s\S]{0,1000}?)</title>").unwrap());
static RE_REFS: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"(?i)\b(?:src|href)\s*=\s*["']([^"']+)["']"#).unwrap());
static RE_ANCHORS: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"(?i)<a\b[^>]{0,1500}href\s*=\s*["']([^"']*)["']"#).unwrap());
static RE_META_REF: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r#"(?i)<meta[^>]{1,1500}http-equiv\s*=\s*["']?refresh[^>]{0,1500}>"#).unwrap()
});
static RE_META_URL: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)url\s*=(.+)").unwrap());
static RE_JS_RD: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)(window|document|top)\.location(\.href)?\s*=|location\.replace\(").unwrap()
});
static RE_EVAL: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?-u)\beval\s*\(").unwrap());
static RE_ATOB: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?-u)\batob\s*\(").unwrap());
static RE_UNESCAPE: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?-u)\bunescape\s*\(").unwrap());
static RE_FROMCH: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(?-u)String\.fromCharCode\s*\(").unwrap());
static RE_DOCWR: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?-u)document\.write\s*\(").unwrap());
static RE_BLOB: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"(?-u)["'][A-Za-z0-9+/=]{3000,}["']"#).unwrap());
static RE_HID_IF: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r#"(?i)<iframe[^>]{1,1500}(width\s*=\s*["']?0|height\s*=\s*["']?0|display\s*:\s*none|visibility\s*:\s*hidden)"#).unwrap()
});
static RE_CTX_A: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r#"(?i)oncontextmenu\s{0,10}=\s{0,10}["']?\s{0,10}return\s{1,10}false"#).unwrap()
});
static RE_CTX_J: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r#"(?i)addEventListener\(\s*["']contextmenu["'][\s\S]{0,80}preventDefault"#).unwrap()
});
static RE_APK: Lazy<Regex> = Lazy::new(|| Regex::new(r#"(?i)\.apk["'\s>]"#).unwrap());
static RE_DL: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)download|install").unwrap());
static RE_SEP: Lazy<Regex> = Lazy::new(|| {
    Regex::new(
        r"\s[|\-\u{2013}\u{2014}:\u{00B7}\u{2022}]\s|\s[|\u{2013}\u{2014}\u{00B7}\u{2022}]\s?",
    )
    .unwrap()
});
static RE_GENERIC: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)^(log\s?in|sign\s?in|login|account|verify|home|welcome|secure|update|online|official|portal)").unwrap()
});
static RE_HTTP_A: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^http://").unwrap());
static RE_PHP_ML: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^mailto:|\.php(\?|$)").unwrap());
static RE_WS: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s+").unwrap());
static RE_DEAD: Lazy<Regex> = Lazy::new(|| Regex::new(r"(?i)^javascript:\s*(void|;)").unwrap());

fn js_string(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => "null".into(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        Value::Array(a) => a.iter().map(js_string).collect::<Vec<_>>().join(","),
        Value::Object(_) => "[object Object]".into(),
    }
}

fn js_truthy(v: &Value) -> bool {
    match v {
        Value::Null | Value::Bool(false) => false,
        Value::Number(n) => n.as_f64().unwrap_or(0.0) != 0.0,
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}

fn decode_entities(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&nbsp;", " ")
}

fn attr(tag: &str, re: &Regex) -> Option<String> {
    let caps = re.captures(tag)?;
    let val =
        caps.get(2).or_else(|| caps.get(3)).or_else(|| caps.get(4)).map_or("", |m| m.as_str());
    Some(decode_entities(val))
}

fn brand_key(s: &str) -> String {
    let lower = s.to_lowercase();
    lower.as_str().nfkd().filter(|c| c.is_ascii_alphanumeric()).collect()
}

fn registrable(host: &str) -> String {
    match addr::parse_domain_name(host) {
        Ok(d) => d.root().unwrap_or(host).to_string(),
        Err(_) => host.to_string(),
    }
}

fn dws(host: &str) -> String {
    let Ok(d) = addr::parse_domain_name(host) else {
        return String::new();
    };
    let root = d.root().unwrap_or(host);
    let sfx = d.suffix().to_string();
    if sfx.is_empty() || !root.ends_with(&sfx) {
        return root.to_string();
    }
    root[..root.len() - sfx.len()].trim_end_matches('.').to_string()
}

fn domain_of(r: &str, base: &Url) -> Option<String> {
    let u = base.join(r).ok()?;
    if !matches!(u.scheme(), "http" | "https") {
        return None;
    }
    Some(registrable(u.host_str()?))
}

fn p(sigs: &mut Vec<Value>, id: &str, lbl: &str, detail: &str, weight: f64, sev: &str) {
    sigs.push(json!({
        "id": id,
        "category": "Page behaviour",
        "label": lbl,
        "detail": detail,
        "weight": weight,
        "severity": sev,
    }));
}

fn dedup_take(items: &[String], n: usize) -> Vec<String> {
    let mut s = HashSet::new();
    items.iter().filter(|x| s.insert(x.as_str())).take(n).cloned().collect()
}

fn js_to_number(v: &Value) -> f64 {
    match v {
        Value::Null => 0.0,
        Value::Bool(b) => *b as u8 as f64,
        Value::Number(n) => n.as_f64().unwrap_or(f64::NAN),
        Value::String(s) => s.trim().parse().unwrap_or(f64::NAN),
        Value::Array(a) if a.is_empty() => 0.0,
        Value::Array(a) if a.len() == 1 => js_to_number(&a[0]),
        _ => f64::NAN,
    }
}

fn sens_parts(i: &str) -> Option<String> {
    let mut parts: Vec<String> = Vec::new();
    for a in [&A_NAME, &A_ID, &A_PLACE, &A_AUTO] {
        parts.extend(attr(i, a).filter(|s: &String| !s.is_empty()));
    }
    RE_SENS.is_match(&parts.join(" ")).then_some(parts.join(" "))
}

pub fn analyse_content(html: Value, page_url: Value, ctx: Option<Value>) -> Result<Value, String> {
    if matches!(ctx, Some(Value::Null)) {
        return Err(
            "TypeError: Cannot read properties of null (reading 'domainAgeDays')".to_string()
        );
    }
    let domain_age: Option<f64> = ctx
        .as_ref()
        .and_then(|c| c.as_object()?.get("domainAgeDays"))
        .filter(|v| !matches!(v, Value::Null))
        .map(js_to_number);
    let young = domain_age.is_some_and(|d| d < 90.0);
    let page_url_str = js_string(&page_url);
    let page_url_p = Url::parse(&page_url_str).map_err(|_| "TypeError: Invalid URL".to_string())?;
    let page_host = page_url_p.host_str().ok_or_else(|| "TypeError: Invalid URL".to_string())?;
    let html_str = js_string(&html);
    let html_b: String = html_str.chars().take(600_000).collect();
    let page_domain = registrable(page_host);
    let page_dws = dws(page_host);
    let page_key = brand_key([&page_domain, &page_dws][(!page_dws.is_empty()) as usize]);

    let forms: Vec<&str> = RE_FORM.find_iter(&html_b).map(|m| m.as_str()).collect();
    let inputs: Vec<&str> = RE_INPUT.find_iter(&html_b).map(|m| m.as_str()).collect();
    let pw_fields = inputs.iter().filter(|i| RE_PASS.is_match(i)).count();
    let sens_fields: Vec<String> = inputs.iter().filter_map(|i| sens_parts(i)).collect();
    let form_targets: Vec<String> = forms
        .iter()
        .filter_map(|f| attr(f, &A_ACTION))
        .filter(|a| !a.is_empty() && a != "#")
        .collect();
    let ext_actions: Vec<String> = {
        let mut seen = HashSet::new();
        form_targets
            .iter()
            .filter_map(|a| domain_of(a, &page_url_p))
            .filter(|d| d != &page_domain && seen.insert(d.clone()))
            .collect()
    };
    let insecure: Vec<&str> =
        form_targets.iter().filter(|a| RE_HTTP_A.is_match(a)).map(String::as_str).collect();
    let php_ml: Vec<&str> =
        form_targets.iter().filter(|a| RE_PHP_ML.is_match(a)).map(String::as_str).collect();
    let collects = pw_fields > 0 || !sens_fields.is_empty();
    let mut signals: Vec<Value> = Vec::new();
    let sv = &mut signals;

    if pw_fields > 0 {
        let det = format!("{pw_fields} password field(s) on {page_domain}.");
        let (w, sev): (f64, &str) = [(0.08, "info"), (0.55, "high")][young as usize];
        p(sv, "password-form", "Page asks for a password", &det, w, sev);
    }
    if !sens_fields.is_empty() {
        let joined = dedup_take(&sens_fields, 5).join("; ");
        let (w, sev): (f64, &str) = [(0.3, "medium"), (0.6, "critical")][young as usize];
        let det = format!("Fields: {joined}");
        p(sv, "sensitive-fields", "Collects payment / identity data", &det, w, sev);
    }
    if collects && !ext_actions.is_empty() {
        let joined = ext_actions.join(", ");
        let det = format!("Data typed here is posted to {joined}, not {page_domain}.");
        p(sv, "form-exfil", "Form submits to a different domain", &det, 0.6, "critical");
    }
    if collects && !insecure.is_empty() {
        p(sv, "form-http", "Credentials submitted over plain HTTP", insecure[0], 0.45, "high");
    }
    if collects && !php_ml.is_empty() && young {
        let det = format!("{} \u{2014} typical of phishing-kit collectors.", php_ml[0]);
        p(sv, "kit-handler", "Form handled by a bare PHP / mailto script", &det, 0.25, "medium");
    }

    let head: String = html_b.chars().take(100_000).collect();
    let (title, brand) = {
        let og_name = RE_OG.find(&head).and_then(|m| attr(m.as_str(), &A_CONTENT));
        let title_raw = RE_TITLE
            .captures(&head)
            .and_then(|c| c.get(1))
            .map(|m| decode_entities(m.as_str()))
            .map(|t| RE_WS.replace_all(&t, " ").trim().to_string())
            .unwrap_or_default();
        let brand: Option<String> = og_name.or_else(|| {
            if title_raw.is_empty() {
                return None;
            }
            let parts: Vec<&str> =
                RE_SEP.split(&title_raw).map(str::trim).filter(|p| !p.is_empty()).collect();
            parts
                .iter()
                .find(|p| !RE_GENERIC.is_match(p) && p.len() <= 40)
                .map(|s| s.to_string())
                .or_else(|| parts.first().map(|s| s.to_string()))
        });
        (title_raw, brand.map(|b| b.chars().take(60).collect::<String>()))
    };
    let brand_k = brand.as_deref().map(brand_key).unwrap_or_default();
    let brand_matches = brand_k.is_empty()
        || brand_k.len() < 3
        || page_key.contains(&brand_k[..])
        || brand_k.contains(&page_key[..]);

    if collects && !brand_matches {
        let brand_name = brand.as_deref().unwrap_or("");
        let lbl = "Page claims a brand that does not own this domain";
        let det = format!("Presents itself as \"{brand_name}\" but is hosted on {page_domain}.");
        p(sv, "brand-mismatch", lbl, &det, 0.6, "critical");
    }

    let refs: Vec<&str> =
        RE_REFS.captures_iter(&html_b).filter_map(|c| c.get(1)).map(|m| m.as_str()).collect();
    let ref_domains: Vec<String> = refs.iter().filter_map(|r| domain_of(r, &page_url_p)).collect();
    let external: Vec<&String> = ref_domains.iter().filter(|d| d.as_str() != page_domain).collect();
    let mut counts = HashMap::<&str, usize>::new();
    for d in &external {
        *counts.entry(d.as_str()).or_insert(0) += 1;
    }
    let mut tally = counts.into_iter().map(|(k, v)| (k.to_string(), v)).collect::<Vec<_>>();
    tally.sort_by_key(|a| std::cmp::Reverse(a.1));
    let (top_domain, top_count) =
        tally.first().map(|(d, c)| (Some(d.as_str()), *c)).unwrap_or((None, 0));
    let top_key = top_domain.map(|td| brand_key(&dws(td))).unwrap_or_default();
    let ref_len = ref_domains.len();

    if collects
        && !brand_matches
        && top_domain.is_some()
        && ref_len >= 8
        && (top_count as f64 / ref_len as f64) > 0.3
        && (!top_key.is_empty()
            && (top_key.contains(&brand_k[..]) || brand_k.contains(&top_key[..])))
    {
        let pct = crate::js::math_round(top_count as f64 / ref_len as f64 * 100.0) as i64;
        let td = top_domain.unwrap_or("");
        let lbl = "Login page hot-links the impersonated brand's assets";
        let det = format!(
            "{pct}% of resources load from {td} while the page lives on {page_domain} \u{2014} a cloned login page."
        );
        p(sv, "cloned-assets", lbl, &det, 0.5, "critical");
    }

    let anchors: Vec<&str> = RE_ANCHORS
        .captures_iter(&html_b)
        .filter_map(|c| c.get(1))
        .map(|m| m.as_str().trim())
        .collect();
    let dead = anchors.iter().filter(|h| **h == "#" || h.is_empty() || RE_DEAD.is_match(h)).count();
    if anchors.len() >= 8 && (dead as f64 / anchors.len() as f64) > 0.5 {
        let total = anchors.len();
        let det =
            format!("{dead}/{total} anchors are \"#\" or javascript:void \u{2014} a facade page.");
        p(sv, "dead-links", "Most links on the page lead nowhere", &det, 0.2, "medium");
    }

    if let Some(meta) = RE_META_REF.find(&head) {
        let content = attr(meta.as_str(), &A_CONTENT).unwrap_or_default();
        let url_part = RE_META_URL
            .captures(&content)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().replace(['\'', '"'], "").trim().to_string());
        let td = url_part.as_deref().and_then(|u| domain_of(u, &page_url_p));
        let is_ext = td.as_deref().is_some_and(|d| d != page_domain.as_str());
        let det = td.as_deref().map_or_else(
            || "Page reloads itself automatically.".into(),
            |d| format!("Bounces the visitor to {d}."),
        );
        let (w, sev): (f64, &str) = [(0.08, "low"), (0.3, "medium")][is_ext as usize];
        p(sv, "meta-refresh", "Automatic meta-refresh redirect", &det, w, sev);
    }

    if RE_JS_RD.is_match(&html_b) && html_b.len() < 4000 {
        let det = "Content is a thin wrapper that forwards the visitor elsewhere.";
        p(sv, "js-redirect", "Script-driven redirect on a near-empty page", det, 0.2, "medium");
    }

    let obf: Vec<(&str, usize)> = [
        ("eval()", RE_EVAL.find_iter(&html_b).count()),
        ("atob()", RE_ATOB.find_iter(&html_b).count()),
        ("unescape()", RE_UNESCAPE.find_iter(&html_b).count()),
        ("String.fromCharCode()", RE_FROMCH.find_iter(&html_b).count()),
        ("document.write()", RE_DOCWR.find_iter(&html_b).count()),
    ]
    .into_iter()
    .filter(|(_, n)| *n > 0)
    .collect();
    let big_blob = RE_BLOB.is_match(&html_b);
    let obf_score: usize = obf.iter().map(|(_, n)| n).sum();
    if big_blob || obf_score >= 4 {
        let parts: Vec<String> = obf.iter().map(|(n, c)| format!("{n}\u{d7}{c}")).collect();
        let blob_bit = ["", ", large encoded payload"][big_blob as usize];
        let det = format!("{}{blob_bit}.", parts.join(", "));
        let w = [0.2_f64, 0.35][big_blob as usize];
        p(sv, "obfuscated-js", "Obfuscated JavaScript", &det, w, "medium");
    }

    if RE_HID_IF.is_match(&html_b) {
        let det = "Invisible frame loads third-party content silently.";
        p(sv, "hidden-iframe", "Hidden iframe", det, 0.3, "medium");
    }

    if RE_CTX_A.is_match(&html_b) || RE_CTX_J.is_match(&html_b) {
        let det = "Page tries to stop visitors from inspecting it.";
        p(sv, "no-right-click", "Right-click / inspect disabled", det, 0.15, "low");
    }

    if RE_APK.is_match(&html_b) && RE_DL.is_match(&html_b) {
        let det = "Sideloaded APKs are the main delivery method for banking trojans in SMS scams.";
        p(sv, "apk-lure", "Page pushes an Android APK download", det, 0.45, "high");
    }

    let title_capped: String = title.chars().take(200).collect();
    let form_tgts_uniq: Vec<Value> =
        dedup_take(&form_targets, 10).into_iter().map(Value::String).collect();
    let sens_uniq: Vec<Value> =
        dedup_take(&sens_fields, 10).into_iter().map(Value::String).collect();
    let ext_res: Vec<Value> =
        tally.iter().take(8).map(|(d, n)| json!({ "domain": d, "count": n })).collect();
    let _ = sv;
    Ok(json!({
        "facts": {
            "title": title_capped,
            "claimedBrand": brand,
            "forms": forms.len(),
            "passwordFields": pw_fields,
            "sensitiveFields": sens_uniq,
            "formTargets": form_tgts_uniq,
            "externalResourceDomains": ext_res,
            "links": anchors.len(),
            "bytes": html_b.encode_utf16().count(),
        },
        "signals": signals,
    }))
}

pub fn analyse_content_from_string(
    html: Value,
    page_url: Value,
    ctx_json: Value,
) -> Result<Value, String> {
    let ctx: Value = if js_truthy(&ctx_json) {
        let s = js_string(&ctx_json);
        serde_json::from_str(&s).unwrap_or(Value::Object(Default::default()))
    } else {
        Value::Object(Default::default())
    };
    let result = analyse_content(html, page_url, Some(ctx))?;
    Ok(Value::String(serde_json::to_string(&result).map_err(|e| e.to_string())?))
}
