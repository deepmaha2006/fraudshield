//! The Rust port of `engine/lexical.js`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::{Value, json};
use url::Url;

// --- Static compiled regexes ---

static RE_HAS_SCHEME: Lazy<Regex> = Lazy::new(|| {
    // JS: /^[a-z][a-z0-9+.-]*:\/\//i  — requires ://
    Regex::new(r"(?i-u)^[a-z][a-z0-9+.\-]*://").unwrap()
});

static RE_REDIRECT_PARAM: Lazy<Regex> = Lazy::new(|| {
    // JS: /=(https?:\/\/[^&]+)/i — no unicode-case feature; expand manually, keep cap group 1.
    Regex::new(r"=([Hh][Tt][Tt][Pp][Ss]?://[^&]+)").unwrap()
});

static RE_EXT: Lazy<Regex> = Lazy::new(|| {
    // JS: /\.(apk|exe|...)\$/i  on lowercased path
    Regex::new(r"(?i-u)\.(apk|exe|scr|msi|bat|cmd|vbs|js|jar|ps1|hta|iso|img|zip|rar|7z)$").unwrap()
});

static RE_PERCENT: Lazy<Regex> = Lazy::new(|| {
    // JS: /%[0-9a-f]{2}/gi
    Regex::new(r"(?i-u)%[0-9a-f]{2}").unwrap()
});

// --- Pure helpers ---

fn shannon_entropy(s: &str) -> f64 {
    if s.is_empty() {
        return 0.0;
    }
    // JS iterates Unicode code points; str.length is UTF-16.
    // For ASCII domain labels (punycode) code-points == chars == bytes.
    let chars: Vec<char> = s.chars().collect();
    let len = chars.len() as f64;
    let mut freq = std::collections::HashMap::<char, usize>::new();
    for &ch in &chars {
        *freq.entry(ch).or_insert(0) += 1;
    }
    freq.values().fold(0.0, |h, &c| {
        let p = c as f64 / len;
        h - p * p.log2()
    })
}

fn script_of(ch: char) -> &'static str {
    if ch.is_ascii() {
        return if ch.is_ascii_alphabetic() {
            "Latin"
        } else {
            "Common"
        };
    }
    match ch as u32 {
        0x00c0..=0x024f => "Latin",
        0x0370..=0x03ff => "Greek",
        0x0400..=0x052f => "Cyrillic",
        0x0530..=0x058f => "Armenian",
        0x0600..=0x06ff => "Arabic",
        0x0900..=0x097f => "Devanagari",
        0x4e00..=0x9fff => "Han",
        _ => "Other",
    }
}

/// Decode the numeric IP notations attackers use to hide addresses.
fn numeric_host_to_ip(host: &str) -> Option<String> {
    let n: u64 = if host.bytes().all(|b| b.is_ascii_digit()) {
        host.parse().ok()?
    } else {
        let h = host.to_ascii_lowercase();
        u64::from_str_radix(h.strip_prefix("0x")?, 16).ok()?
    };
    let n = u32::try_from(n).ok()?;
    let (a, b, c, d) = ((n >> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255);
    Some(format!("{a}.{b}.{c}.{d}"))
}

fn normalise_url(input: &str) -> Result<Url, String> {
    let raw = input.trim();
    // Defang: replace hxxp/hxxps prefix (case-insensitive), then [.] and [:]
    let mut s = raw.to_string();
    if s.len() >= 4 && s[..4].eq_ignore_ascii_case("hxxp") {
        s.replace_range(..4, "http");
    }
    let s = s.replace("[.]", ".").replace("[:]", ":");
    // Prepend scheme if absent
    let s = if !RE_HAS_SCHEME.is_match(&s) {
        format!("https://{s}")
    } else {
        s
    };
    let url = Url::parse(&s).map_err(|_| "TypeError: Invalid URL".to_string())?;
    match url.scheme() {
        "http" | "https" => Ok(url),
        scheme => Err(format!("Error: Unsupported scheme {scheme}:")),
    }
}

/// Single-byte percent-decode (matches JS decodeURIComponent for ASCII URL patterns).
fn percent_decode(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let bytes = s.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let (Some(h1), Some(h2)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            )
        {
            out.push((h1 * 16 + h2) as u8 as char);
            i += 3;
            continue;
        }
        out.push(bytes[i] as char);
        i += 1;
    }
    out
}

fn p(v: &mut Vec<Value>, id: &str, lbl: &str, d: &str, w: f64, sev: &str) {
    v.push(json!({
        "id": id,
        "category": "URL structure",
        "label": lbl,
        "detail": d,
        "weight": w,
        "severity": sev,
    }));
}

fn analyse_lexical(url: &Url) -> Value {
    let mut signals: Vec<Value> = Vec::new();
    let v = &mut signals;

    // Strip IPv6 brackets from hostname to match JS `url.hostname.replace(/^\[|\]$/g, '')`
    let raw_host = url.host_str().unwrap_or("");
    let host = raw_host
        .trim_start_matches('[')
        .trim_end_matches(']')
        .to_string();

    let host_is_ip = matches!(
        url.host(),
        Some(url::Host::Ipv4(_)) | Some(url::Host::Ipv6(_))
    );

    // Domain parsing with addr crate (replaces tldts)
    let (registrable, subdomain, public_suffix_val, is_icann, is_private, label) = if host_is_ip {
        (
            host.clone(),
            String::new(),
            Value::Null,
            false,
            false,
            host.clone(),
        )
    } else {
        match addr::parse_domain_name(&host) {
            Ok(d) => {
                let root = d.root().unwrap_or(&host).to_string();
                let prefix = d.prefix().unwrap_or("").to_string();
                let suffix = d.suffix().to_string();

                // PSL lookup to distinguish ICANN vs private (blogspot.com, github.io, etc.)
                let (is_icann, is_private) = {
                    use psl::Psl as _;
                    match psl::List.suffix(host.as_bytes()) {
                        Some(s) => (
                            s.typ() == Some(psl::Type::Icann),
                            s.typ() == Some(psl::Type::Private),
                        ),
                        None => (false, false),
                    }
                };

                // domainWithoutSuffix: strip suffix + dot from root
                let dws = if !suffix.is_empty() && root.ends_with(&suffix) {
                    root[..root.len() - suffix.len()]
                        .trim_end_matches('.')
                        .to_string()
                } else {
                    root.clone()
                };
                let lbl = if !dws.is_empty() { dws } else { root.clone() };

                (
                    root,
                    prefix,
                    Value::String(suffix),
                    is_icann,
                    is_private,
                    lbl,
                )
            }
            Err(_) => (
                host.clone(),
                String::new(),
                Value::Null,
                false,
                false,
                host.clone(),
            ),
        }
    };

    // Unicode host for IDN/homograph detection (replaces Node's domainToUnicode)
    let unicode_host = if host.contains("xn--") {
        let (uh, _) = idna::domain_to_unicode(&host);
        if uh.is_empty() { host.clone() } else { uh }
    } else {
        host.clone()
    };

    // Shannon entropy of label, rounded to 2 decimal places (matches JS `Number(x.toFixed(2))`)
    let entropy_raw = shannon_entropy(&label);
    let host_entropy = (entropy_raw * 100.0).round() / 100.0;

    // Build the facts object
    let href = url.to_string();
    // ASCII URLs: href.len() (bytes) == chars == UTF-16 code units
    let href_len = href.len();

    let query_str = match url.query() {
        Some(q) => format!("?{q}"),
        None => String::new(),
    };
    let port_val = url
        .port()
        .map(|p| Value::String(p.to_string()))
        .unwrap_or(Value::Null);

    let facts = json!({
        "scheme": url.scheme(),
        "host": host,
        "unicodeHost": unicode_host,
        "registrableDomain": registrable,
        "subdomain": subdomain,
        "publicSuffix": public_suffix_val,
        "isIp": host_is_ip,
        "port": port_val,
        "path": url.path(),
        "query": query_str,
        "length": href_len,
        "hostEntropy": host_entropy,
    });

    // --- Signals in JS order ---

    // 1. Raw IP or encoded IP
    let hidden_ip = numeric_host_to_ip(&host);
    if host_is_ip || hidden_ip.is_some() {
        let detail = if let Some(ref ip) = hidden_ip {
            format!(
                "Host {host} (decodes to {ip}) \u{2014} legitimate services publish named domains."
            )
        } else {
            format!("Host {host} \u{2014} legitimate services publish named domains.")
        };
        let (weight, sev) = if hidden_ip.is_some() {
            (0.7_f64, "critical")
        } else {
            (0.55_f64, "high")
        };
        let lbl = "Raw IP address instead of a domain name";
        p(v, "ip-host", lbl, &detail, weight, sev);
    }

    // 2. Credentials / "@" trick
    if !url.username().is_empty() || url.password().map(|p| !p.is_empty()).unwrap_or(false) {
        let detail = format!(
            "Everything before \"\u{40}\" is ignored by the browser; the real destination is {host}."
        );
        let lbl = "Credentials / \"\u{40}\" trick in URL";
        p(v, "userinfo", lbl, &detail, 0.6, "high");
    }

    // 3. Homograph / IDN (punycode host)
    if host.contains("xn--") {
        let mut scripts: Vec<&'static str> = Vec::new();
        for ch in unicode_host.chars() {
            if !matches!(ch, '.' | '-' | '0'..='9') {
                let s = script_of(ch);
                if s != "Common" && !scripts.contains(&s) {
                    scripts.push(s);
                }
            }
        }
        if scripts.len() > 1 {
            let joined = scripts.join(" + ");
            let detail = format!(
                "{host} renders as \"{unicode_host}\" mixing {joined} characters to imitate another name."
            );
            let lbl = "Mixed-script homograph domain";
            p(v, "homograph", lbl, &detail, 0.8, "critical");
        } else {
            let detail = format!("{host} renders as \"{unicode_host}\".");
            let lbl = "Internationalised (punycode) domain";
            p(v, "idn", lbl, &detail, 0.2, "medium");
        }
    }

    // 4. Unknown public suffix
    if !host_is_ip && hidden_ip.is_none() && !is_icann && !is_private {
        let suffix_for_detail = match &public_suffix_val {
            Value::String(s) if !s.is_empty() => s.clone(),
            _ => host.clone(),
        };
        let detail = format!("\"{suffix_for_detail}\" is not a delegated ICANN top-level domain.");
        let lbl = "Unrecognised public suffix";
        p(v, "unknown-suffix", lbl, &detail, 0.35, "medium");
    }

    // 5. Embedded domain-like label in subdomain (paypal.com.evil.xyz)
    if !subdomain.is_empty() {
        let embedded = subdomain.split('.').any(|lbl| {
            matches!(
                lbl.to_ascii_lowercase().as_str(),
                "com" | "net" | "org" | "gov" | "edu" | "co" | "in" | "io" | "info"
            )
        });
        if embedded {
            let detail = format!(
                "\"{subdomain}\" is only a prefix \u{2014} the site actually belongs to {registrable}."
            );
            let lbl = "Another domain name embedded in the subdomain";
            p(v, "embedded-domain", lbl, &detail, 0.55, "high");
        }
    }

    // 6. Deep subdomain chain
    let depth = if subdomain.is_empty() {
        0usize
    } else {
        subdomain.split('.').count()
    };
    if depth >= 3 {
        let detail = format!("{} subdomain levels before {}.", depth, registrable);
        let lbl = "Unusually deep subdomain chain";
        p(v, "deep-subdomain", lbl, &detail, 0.2, "medium");
    }

    // 7. Heavily hyphenated label
    let hyphens = label.chars().filter(|&c| c == '-').count();
    if hyphens >= 2 {
        let extra = hyphens.saturating_sub(2).min(3);
        let weight = 0.15 + (extra as f64) * 0.05;
        let detail = format!(
            "\"{label}\" contains {hyphens} hyphens, typical of keyword-stuffed throwaway domains."
        );
        let lbl = "Heavily hyphenated domain label";
        p(v, "hyphenated", lbl, &detail, weight, "low");
    }

    // 8. Digit-heavy label
    let digits = label.chars().filter(|c| c.is_ascii_digit()).count();
    let label_len = label.chars().count(); // ASCII labels: same as label.len()
    if label_len >= 8 && (digits as f64 / label_len as f64) > 0.3 {
        // JS: Math.round(digits / label.length * 100) — positive so math_round == round
        let pct = crate::js::math_round(digits as f64 / label_len as f64 * 100.0) as i64;
        let detail = format!("{}% of \"{}\" is numeric.", pct, label);
        let lbl = "Digit-heavy domain label";
        p(v, "digit-heavy", lbl, &detail, 0.2, "low");
    }

    // 9. High-entropy (algorithmically generated) domain
    let letters: String = label.chars().filter(|c| c.is_ascii_alphabetic()).collect();
    let letters_len = letters.len(); // ASCII, so len() == char count
    let vowel_count = letters
        .chars()
        .filter(|c| matches!(c.to_ascii_lowercase(), 'a' | 'e' | 'i' | 'o' | 'u'))
        .count();
    let vowel_ratio = if letters_len > 0 {
        vowel_count as f64 / letters_len as f64
    } else {
        0.0
    };
    // JS: label.length >= 12 uses UTF-16 length; for ASCII labels label.len() (bytes) is the same
    if label.len() >= 12 && host_entropy >= 3.5 && vowel_ratio < 0.25 {
        // JS: `Shannon entropy ${facts.hostEntropy} bits/char…` — uses JS number-to-string
        let entropy_str = crate::js::number_to_string(host_entropy);
        let detail =
            format!("Shannon entropy {entropy_str} bits/char with little pronounceable structure.");
        let lbl = "Random-looking (algorithmically generated) domain";
        p(v, "high-entropy", lbl, &detail, 0.3, "medium");
    }

    // 10. Non-standard port
    if let Some(port) = url.port()
        && port != 80
        && port != 443
    {
        let detail = format!("Service exposed on port {}.", port);
        p(v, "odd-port", "Non-standard port", &detail, 0.25, "medium");
    }

    // 11. Unencrypted HTTP
    if url.scheme() == "http" {
        let d = "Anything typed on this page travels in clear text.";
        p(v, "no-tls", "Unencrypted HTTP link", d, 0.2, "medium");
    }

    // 12. Very long / long URL (counts href characters)
    if href_len > 200 {
        let detail =
            format!("{href_len} characters \u{2014} often used to push the real host out of view.");
        p(v, "very-long", "Extremely long URL", &detail, 0.2, "low");
    } else if href_len > 110 {
        let detail = format!("{} characters.", href_len);
        p(v, "long", "Long URL", &detail, 0.08, "low");
    }

    // 13. Double slash in path
    if url.path().contains("//") {
        let d = "Common in open-redirect and path-confusion tricks.";
        let lbl = "Double slash inside the path";
        p(v, "path-double-slash", lbl, d, 0.15, "low");
    }

    // 14. Redirect parameter (URL embedded in query)
    let query_decoded = percent_decode(url.query().unwrap_or(""));
    let search_decoded = format!("?{query_decoded}");
    if let Some(caps) = RE_REDIRECT_PARAM.captures(&search_decoded) {
        let matched = caps.get(1).map_or("", |m| m.as_str());
        // JS: embeddedUrl[1].slice(0, 80)  — UTF-16 chars, same as chars for ASCII URLs
        let truncated: String = matched.chars().take(80).collect();
        let detail = format!("Possible open redirect towards {}.", truncated);
        let lbl = "URL carries another URL as a parameter";
        p(v, "redirect-param", lbl, &detail, 0.2, "medium");
    }

    // 15. Executable / archive extension
    let path_lower = url.path().to_ascii_lowercase();
    if let Some(caps) = RE_EXT.captures(&path_lower) {
        let ext = caps.get(1).map_or("", |m| m.as_str());
        let weight = if ext == "apk" { 0.6_f64 } else { 0.45_f64 };
        let detail = format!(
            "Path ends in .{ext} \u{2014} links in messages should not deliver installers."
        );
        let lbl = "Direct download of an executable / archive";
        p(v, "executable", lbl, &detail, weight, "high");
    }

    // 16. Heavily percent-encoded URL
    let percent_count = RE_PERCENT.find_iter(&href).count();
    if percent_count > 10 {
        let d = "Obfuscates the visible path or parameters.";
        let lbl = "Heavily percent-encoded URL";
        p(v, "heavy-encoding", lbl, d, 0.12, "low");
    }

    let _ = v;
    json!({ "facts": facts, "signals": signals })
}

/// Mimics JS `String(value)`: arrays join with commas, objects become `"[object Object]"`.
fn js_string_of(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => "null".to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        Value::Array(arr) => arr.iter().map(js_string_of).collect::<Vec<_>>().join(","),
        Value::Object(_) => "[object Object]".to_string(),
    }
}

/// Port of `lexicalFromString` (`engine/lexical.js:183`).
pub fn lexical_from_string(url_string: serde_json::Value) -> Result<serde_json::Value, String> {
    let input = js_string_of(&url_string);

    // Input size limit: reject excessively long strings before parsing
    if input.len() > 50_000 {
        return Err("TypeError: Invalid URL".to_string());
    }

    let url = normalise_url(&input)?;
    Ok(analyse_lexical(&url))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn safe_domain_has_no_signals() {
        let result = lexical_from_string(Value::String("https://google.com".into())).unwrap();
        let signals = result["signals"].as_array().unwrap();
        assert!(
            signals.is_empty(),
            "google.com should have no signals, got {signals:?}"
        );
    }

    #[test]
    fn ip_host_signal() {
        let result = lexical_from_string(Value::String("https://192.168.1.1".into())).unwrap();
        let ids: Vec<&str> = result["signals"]
            .as_array()
            .unwrap()
            .iter()
            .map(|s| s["id"].as_str().unwrap())
            .collect();
        assert!(ids.contains(&"ip-host"), "expected ip-host, got {ids:?}");
    }

    #[test]
    fn invalid_url_error() {
        let err = lexical_from_string(Value::String(String::new())).unwrap_err();
        assert_eq!(err, "TypeError: Invalid URL");
    }

    #[test]
    fn unsupported_scheme() {
        let err = lexical_from_string(Value::String("ftp://files.example.com".into())).unwrap_err();
        assert_eq!(err, "Error: Unsupported scheme ftp:");
    }

    #[test]
    fn defanged_url_parsed() {
        let result = lexical_from_string(Value::String("hxxps://evil[.]com/phish".into())).unwrap();
        assert_eq!(result["facts"]["host"], "evil.com");
    }

    #[test]
    fn entropy_rounded_to_2dp() {
        let result = lexical_from_string(Value::String("https://google.com".into())).unwrap();
        let ent = result["facts"]["hostEntropy"].as_f64().unwrap();
        assert!((ent * 100.0).fract() < 1e-9 || (ent * 100.0).fract() > 1.0 - 1e-9);
    }
}
