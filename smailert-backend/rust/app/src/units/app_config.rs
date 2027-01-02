use axum::http::header;
use axum::response::{IntoResponse, Response};
use axum::Json;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AppConfig {
    allow_registration: bool,
    turnstile_site_key: Option<String>,
    social: Vec<String>,
}

pub async fn get() -> Response {
    let allow_registration = std::env::var("ALLOW_REGISTRATION")
        .map(|v| v.to_lowercase() != "false" && v != "0")
        .unwrap_or(true);

    let turnstile_site_key = std::env::var("TURNSTILE_SITE_KEY")
        .ok()
        .filter(|s| !s.is_empty());

    let social = ["google", "github", "apple"]
        .into_iter()
        .filter(|&p| {
            let key = format!("{}_CLIENT_ID", p.to_uppercase());
            std::env::var(key).map(|v| !v.is_empty()).unwrap_or(false)
        })
        .map(String::from)
        .collect();

    (
        [(header::CACHE_CONTROL, "no-store")],
        Json(AppConfig { allow_registration, turnstile_site_key, social }),
    )
        .into_response()
}
