//! The Rust port of `engine/index.js`.

#![forbid(unsafe_code)]

use serde_json::Value;

fn w(s: &Value) -> f64 {
    s.get("weight").and_then(Value::as_f64).unwrap_or(f64::NAN)
}

fn noisy_or(list: &[&Value]) -> f64 {
    1.0 - list.iter().fold(1.0_f64, |a, s| a * (1.0 - w(s)))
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

fn js_max(a: f64, b: f64) -> f64 {
    // JS Math.max(NaN, x) = NaN; Rust f64::max(NaN, x) = x
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else {
        a.max(b)
    }
}

fn js_round(x: f64) -> i64 {
    // Math.round: rounds half toward +Infinity, implemented as floor(x + 0.5)
    if x.is_finite() {
        (x + 0.5).floor() as i64
    } else {
        0
    }
}

/// Port of `scoreSignals` (`engine/index.js:21`).
pub fn score_signals(signals: Value) -> Result<Value, String> {
    if signals.is_null() {
        return Err("TypeError: Cannot read properties of null (reading 'filter')".into());
    }
    let arr = signals.as_array().ok_or("TypeError: signals.filter is not a function")?;
    let risk: Vec<&Value> = arr.iter().filter(|s| w(s) > 0.0).collect();
    let trust: Vec<&Value> = arr.iter().filter(|s| w(s) < 0.0).collect();
    let raw = noisy_or(&risk);
    let trust_factor = trust.iter().fold(1.0_f64, |a, s| a * (1.0 + w(s)));
    let critical: Vec<&Value> = risk
        .iter()
        .copied()
        .filter(|s| s.get("severity").and_then(Value::as_str) == Some("critical"))
        .collect();
    let critical_floor = noisy_or(&critical);
    let result = js_round(js_max(raw * trust_factor, critical_floor) * 100.0);
    Ok(Value::from(result))
}

/// Port of `verdictFor` (`engine/index.js:31`).
pub fn verdict_for(risk: Value) -> Result<Value, String> {
    let n = js_to_number(&risk);
    let s = if n >= 65.0 {
        "malicious"
    } else if n >= 30.0 {
        "suspicious"
    } else {
        "legit"
    };
    Ok(Value::String(s.into()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn score_empty() {
        assert_eq!(score_signals(json!([])).unwrap(), json!(0));
    }

    #[test]
    fn score_single_risk() {
        let sig = json!([{"weight": 0.5, "severity": "high"}]);
        assert_eq!(score_signals(sig).unwrap(), json!(50));
    }

    #[test]
    fn score_critical_floor() {
        // critical floor cannot be suppressed by trust
        let sig = json!([
            {"weight": 0.9, "severity": "critical"},
            {"weight": -0.5, "severity": "info"}
        ]);
        let result = score_signals(sig).unwrap().as_i64().unwrap();
        assert!(result >= 90, "critical floor must dominate: got {result}");
    }

    #[test]
    fn score_null_throws() {
        assert!(score_signals(Value::Null).is_err());
    }

    #[test]
    fn score_non_array_throws() {
        assert!(score_signals(json!(42)).is_err());
        assert!(score_signals(json!("hello")).is_err());
    }

    #[test]
    fn verdict_thresholds() {
        assert_eq!(verdict_for(json!(65)).unwrap(), json!("malicious"));
        assert_eq!(verdict_for(json!(64)).unwrap(), json!("suspicious"));
        assert_eq!(verdict_for(json!(30)).unwrap(), json!("suspicious"));
        assert_eq!(verdict_for(json!(29)).unwrap(), json!("legit"));
        assert_eq!(verdict_for(json!(0)).unwrap(), json!("legit"));
    }

    #[test]
    fn verdict_coercion() {
        // JS: null coerces to 0
        assert_eq!(verdict_for(Value::Null).unwrap(), json!("legit"));
        // JS: "80" coerces to 80
        assert_eq!(verdict_for(json!("80")).unwrap(), json!("malicious"));
    }
}
