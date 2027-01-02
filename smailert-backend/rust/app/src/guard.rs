use axum::{
    body::Body,
    http::{Method, Request, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use axum::http::HeaderValue;

// Public API paths: no session required (login, register, social auth, ingest, support).
// Use exact paths where possible to avoid excluding unknown sub-paths that fall to soc.js.
fn is_public_api(path: &str) -> bool {
    path.starts_with("/api/auth/")
        || path == "/api/app-config"
        || path == "/api/captcha"
        || path == "/api/captcha/check"
        || path == "/api/register"
        || path == "/api/login"
        || path == "/api/password/forgot"
        || path == "/api/password/reset"
        || path == "/api/email/verify"
        || path == "/api/support"
}

// Routes that skip the origin guard: ingest (device-token auth) and Apple callback.
fn skip_origin_guard(path: &str) -> bool {
    path.starts_with("/api/ingest/") || path == "/api/auth/apple/callback"
}

// Known ingest paths that authenticate via device token header.
fn is_device_token_path(path: &str) -> bool {
    matches!(path, "/api/ingest/ping" | "/api/ingest/sms" | "/api/ingest/alerts")
}

fn has_device_token(req: &Request<Body>) -> bool {
    req.headers()
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.starts_with("Device ") && v.len() > 7)
        || req
            .headers()
            .get("x-device-token")
            .and_then(|v| v.to_str().ok())
            .is_some_and(|v| !v.trim().is_empty())
}

// The origin the server considers its own: PUBLIC_BASE_URL env var or http://<host>.
fn expected_origin(host: Option<&str>) -> String {
    if let Ok(url) = std::env::var("PUBLIC_BASE_URL") {
        let url = url.trim_end_matches('/');
        if !url.is_empty() {
            return url.to_owned();
        }
    }
    host.map(|h| format!("http://{h}")).unwrap_or_default()
}

pub async fn layer(req: Request<Body>, next: Next) -> Response {
    let path = req.uri().path().to_owned();
    let method = req.method().clone();

    if path.starts_with("/api/") {
        // ---- origin guard: unsafe cross-origin requests → 403
        let safe = matches!(method, Method::GET | Method::HEAD | Method::OPTIONS);
        if !safe && !skip_origin_guard(&path) {
            let origin = req
                .headers()
                .get("origin")
                .and_then(|v| v.to_str().ok())
                .map(str::to_owned);
            let site = req
                .headers()
                .get("sec-fetch-site")
                .and_then(|v| v.to_str().ok())
                .map(str::to_owned);
            let host = req
                .headers()
                .get("host")
                .and_then(|v| v.to_str().ok())
                .map(str::to_owned);

            let ok = match origin.as_deref() {
                Some(o) => o == expected_origin(host.as_deref()),
                None => matches!(
                    site.as_deref(),
                    None | Some("same-origin") | Some("none")
                ),
            };

            if !ok {
                let mut res = (
                    StatusCode::FORBIDDEN,
                    Json(serde_json::json!({"message": "Cross-origin request rejected."})),
                )
                    .into_response();
                res.headers_mut().insert(
                    "cache-control",
                    HeaderValue::from_static("no-store"),
                );
                return res;
            }
        }

        // ---- ingest guard: /api/ingest/* without device token
        // Known device-token paths (ping, sms, alerts) run a rate limiter before the auth check,
        // so their 401 includes RateLimit-Remaining — proxy those to Node.js to preserve that.
        // Unknown ingest paths fall through to soc.js authenticate with no rate limiter, so wire
        // those natively. /api/ingest/pair uses pairing-code validation, also proxy it.
        if path.starts_with("/api/ingest/") {
            let proxy = is_device_token_path(&path)
                || path == "/api/ingest/pair"
                || has_device_token(&req);

            if proxy {
                return next.run(req).await;
            }

            // Unknown ingest path, no token → "Authentication required." + CORS
            let mut res = (
                StatusCode::UNAUTHORIZED,
                Json(serde_json::json!({"message": "Authentication required."})),
            )
                .into_response();
            res.headers_mut().insert("cache-control", HeaderValue::from_static("no-store"));
            res.headers_mut().insert("access-control-allow-origin", HeaderValue::from_static("*"));
            return res;
        }

        // ---- session guard: non-public /api/ paths without a session cookie → 401
        if !is_public_api(&path) {
            let has_session = req
                .headers()
                .get("cookie")
                .and_then(|v| v.to_str().ok())
                .is_some_and(|c| c.contains("fs_session="));

            if !has_session {
                let mut res = (
                    StatusCode::UNAUTHORIZED,
                    Json(serde_json::json!({"message": "Authentication required."})),
                )
                    .into_response();
                res.headers_mut().insert(
                    "cache-control",
                    HeaderValue::from_static("no-store"),
                );
                return res;
            }
        }
    }

    next.run(req).await
}
