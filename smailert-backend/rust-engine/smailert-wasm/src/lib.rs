// WebAssembly bindings for browser-side message pre-screening.
// Loaded lazily via wasm-prescreen.js — zero network calls.
mod analysis;

use wasm_bindgen::prelude::*;

/// Quick analysis of one message.
/// Returns JSON: `{"verdict":"legit"|"suspicious"|"malicious","risk":0-100,"links":["..."],"signals":N}`.
#[wasm_bindgen(js_name = analyzeMessage)]
pub fn analyze_message(text: &str, sender: &str) -> String {
    analysis::analyze_message_json(text, sender)
}

/// Extract URLs and bare domains from a message body.
/// Returns JSON array of strings.
#[wasm_bindgen(js_name = extractUrls)]
pub fn extract_urls(text: &str) -> String {
    analysis::extract_urls_json(text)
}

/// Detailed classify result (which rules matched, sender type, etc.).
/// Returns full JSON object — heavier than analyzeMessage.
#[wasm_bindgen(js_name = classifyMessage)]
pub fn classify_message(text: &str, sender: &str) -> String {
    analysis::classify_json(text, sender)
}
