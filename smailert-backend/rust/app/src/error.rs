use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

use crate::d1::D1Error;

#[derive(Debug)]
pub enum AppError {
    Db(D1Error),
    Unauthorized,
    Forbidden,
    NotFound(&'static str),
    BadRequest(String),
    Conflict(String),
    Internal,
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, msg) = match &self {
            AppError::Db(e) => {
                eprintln!("[smailert] DB error: {e}");
                (StatusCode::INTERNAL_SERVER_ERROR, "Internal server error.".to_string())
            }
            AppError::Unauthorized => (StatusCode::UNAUTHORIZED, "Authentication required.".to_string()),
            AppError::Forbidden => (StatusCode::FORBIDDEN, "Cross-origin request rejected.".to_string()),
            AppError::NotFound(m) => (StatusCode::NOT_FOUND, m.to_string()),
            AppError::BadRequest(m) => (StatusCode::BAD_REQUEST, m.clone()),
            AppError::Conflict(m) => (StatusCode::CONFLICT, m.clone()),
            AppError::Internal => (StatusCode::INTERNAL_SERVER_ERROR, "Internal server error.".to_string()),
        };
        (status, Json(json!({"message": msg}))).into_response()
    }
}

impl From<D1Error> for AppError {
    fn from(e: D1Error) -> Self {
        AppError::Db(e)
    }
}

pub type AppResult<T> = Result<T, AppError>;
