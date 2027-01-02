use axum::{http::StatusCode, response::IntoResponse, Json};

use crate::d1;

pub async fn get() -> impl IntoResponse {
    let d1 = d1::D1::from_env();
    if d1::ping_opt(d1.as_ref()).await {
        Json(serde_json::json!({"status": "ready"})).into_response()
    } else {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(serde_json::json!({"status": "unavailable"})),
        )
            .into_response()
    }
}
