use axum::{extract::Request, middleware::Next, response::Response};
use axum::http::HeaderValue;

const CSP: &str = "default-src 'self';\
script-src 'self' https://challenges.cloudflare.com 'wasm-unsafe-eval';\
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;\
font-src 'self' https://fonts.gstatic.com;\
img-src 'self' data:;\
connect-src 'self' https://challenges.cloudflare.com;\
frame-src https://challenges.cloudflare.com;\
object-src 'none';\
base-uri 'none';\
frame-ancestors 'none';\
form-action 'self'";

/// Adds Helmet-equivalent security headers to responses from native handlers.
/// Proxied responses already carry these from Node.js, so we skip them.
pub async fn layer(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    let headers = response.headers_mut();

    // Native handlers don't set CSP; proxied responses already have it from Node.js.
    if !headers.contains_key("content-security-policy") {
        let _ = headers.insert(
            "content-security-policy",
            HeaderValue::from_static(CSP),
        );
        let _ = headers.insert("cross-origin-opener-policy", HeaderValue::from_static("same-origin"));
        let _ = headers.insert("cross-origin-resource-policy", HeaderValue::from_static("same-origin"));
        let _ = headers.insert("origin-agent-cluster", HeaderValue::from_static("?1"));
        let _ = headers.insert("permissions-policy", HeaderValue::from_static("camera=(), microphone=(), geolocation=(), payment=(), usb=()"));
        let _ = headers.insert("referrer-policy", HeaderValue::from_static("no-referrer"));
        let _ = headers.insert("x-content-type-options", HeaderValue::from_static("nosniff"));
        let _ = headers.insert("x-dns-prefetch-control", HeaderValue::from_static("off"));
        let _ = headers.insert("x-download-options", HeaderValue::from_static("noopen"));
        let _ = headers.insert("x-frame-options", HeaderValue::from_static("SAMEORIGIN"));
        let _ = headers.insert("x-permitted-cross-domain-policies", HeaderValue::from_static("none"));
        let _ = headers.insert("x-xss-protection", HeaderValue::from_static("0"));
    }

    // Express sets `application/json; charset=utf-8`; Axum's Json sets only `application/json`.
    if headers.get("content-type").is_some_and(|v| v == "application/json") {
        let _ = headers.insert(
            "content-type",
            HeaderValue::from_static("application/json; charset=utf-8"),
        );
    }

    // HSTS in production (set by PUBLIC_BASE_URL starting with https://)
    if !headers.contains_key("strict-transport-security") {
        let is_https = std::env::var("PUBLIC_BASE_URL")
            .map(|u| u.starts_with("https://"))
            .unwrap_or(false);
        if is_https {
            let _ = headers.insert(
                "strict-transport-security",
                HeaderValue::from_static("max-age=31536000; includeSubDomains"),
            );
        }
    }

    // Add a request-id if the proxied response didn't include one.
    if !headers.contains_key("x-request-id") {
        if let Ok(val) = HeaderValue::from_str(&uuid::Uuid::new_v4().to_string()) {
            let _ = headers.insert("x-request-id", val);
        }
    }

    response
}
