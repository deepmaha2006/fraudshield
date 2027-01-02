use axum::{
    extract::State,
    http::HeaderMap,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

use crate::{
    db::{col_bool, col_i64, col_str, Db},
    error::{AppError, AppResult},
    original::Original,
    session::{csrf_valid, load_session, parse_session_token, Session},
};

// ------------------------------------------------------------------ GET /api/user

pub async fn get_user(
    State(db_opt): State<Option<Db>>,
    State(original): State<Original>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = match db_opt {
        Some(d) => d,
        None => return Ok(crate::original::proxy(State(original), axum::extract::Request::default()).await),
    };
    let session = require_session(&db, &headers).await?;
    user_json(&db, session.user_id).await
}

// ------------------------------------------------------------------ PATCH /api/user

#[derive(Deserialize)]
pub struct PatchUserBody {
    pub full_name: Option<String>,
    pub avatar_url: Option<String>,
}

pub async fn patch_user(
    State(db_opt): State<Option<Db>>,
    State(original): State<Original>,
    headers: HeaderMap,
    Json(body): Json<PatchUserBody>,
) -> AppResult<Response> {
    let db = match db_opt {
        Some(d) => d,
        None => return Ok(crate::original::proxy(State(original), axum::extract::Request::default()).await),
    };
    let session = require_session(&db, &headers).await?;

    if !csrf_valid(&session, headers.get("x-csrf-token").and_then(|v| v.to_str().ok())) {
        return Err(AppError::Forbidden);
    }

    if let Some(ref name) = body.full_name {
        let name = name.trim();
        if name.is_empty() || name.len() > 100 {
            return Err(AppError::BadRequest("Full name must be 1–100 characters.".into()));
        }
        db.execute(
            "UPDATE users SET full_name = ? WHERE id = ?",
            &[json!(name), json!(session.user_id)],
        )
        .await?;
    }

    if let Some(ref url) = body.avatar_url {
        let url = url.trim();
        if !url.is_empty() && !url.starts_with("https://") {
            return Err(AppError::BadRequest("Avatar URL must use HTTPS.".into()));
        }
        if url.len() > 2048 {
            return Err(AppError::BadRequest("Avatar URL is too long.".into()));
        }
        let url_val = if url.is_empty() {
            serde_json::Value::Null
        } else {
            json!(url)
        };
        db.execute(
            "UPDATE users SET avatar_url = ? WHERE id = ?",
            &[url_val, json!(session.user_id)],
        )
        .await?;
    }

    user_json(&db, session.user_id).await
}

// ------------------------------------------------------------------ GET /api/user/preferences

pub async fn get_preferences(
    State(db_opt): State<Option<Db>>,
    State(original): State<Original>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = match db_opt {
        Some(d) => d,
        None => return Ok(crate::original::proxy(State(original), axum::extract::Request::default()).await),
    };
    let session = require_session(&db, &headers).await?;
    preferences_json(&db, session.user_id).await
}

// ------------------------------------------------------------------ PATCH /api/user/preferences

#[derive(Deserialize)]
pub struct PatchPrefsBody {
    pub sms_alerts_enabled: Option<bool>,
    pub gmail_alerts_enabled: Option<bool>,
}

pub async fn patch_preferences(
    State(db_opt): State<Option<Db>>,
    State(original): State<Original>,
    headers: HeaderMap,
    Json(body): Json<PatchPrefsBody>,
) -> AppResult<Response> {
    let db = match db_opt {
        Some(d) => d,
        None => return Ok(crate::original::proxy(State(original), axum::extract::Request::default()).await),
    };
    let session = require_session(&db, &headers).await?;

    if !csrf_valid(&session, headers.get("x-csrf-token").and_then(|v| v.to_str().ok())) {
        return Err(AppError::Forbidden);
    }

    if let Some(enabled) = body.sms_alerts_enabled {
        db.execute(
            "UPDATE users SET sms_alerts_enabled = ? WHERE id = ?",
            &[json!(enabled as i64), json!(session.user_id)],
        )
        .await?;
    }

    if let Some(enabled) = body.gmail_alerts_enabled {
        db.execute(
            "UPDATE users SET gmail_alerts_enabled = ? WHERE id = ?",
            &[json!(enabled as i64), json!(session.user_id)],
        )
        .await?;
    }

    preferences_json(&db, session.user_id).await
}

// ------------------------------------------------------------------ shared query functions

async fn user_json(db: &Db, user_id: i64) -> AppResult<Response> {
    let row = db
        .query_one(
            "SELECT id, email, full_name, avatar_url, created_at,
                    email_verified_at, plan, sms_alerts_enabled, gmail_alerts_enabled
             FROM users WHERE id = ?",
            &[json!(user_id)],
        )
        .await?
        .ok_or(AppError::NotFound("User not found."))?;

    Ok(Json(json!({
        "id": col_i64(&row, "id"),
        "email": col_str(&row, "email"),
        "fullName": col_str(&row, "full_name"),
        "avatarUrl": col_str(&row, "avatar_url"),
        "createdAt": col_str(&row, "created_at"),
        "emailVerifiedAt": col_str(&row, "email_verified_at"),
        "plan": col_str(&row, "plan").unwrap_or_else(|| "free".to_string()),
        "preferences": {
            "smsAlertsEnabled": col_bool(&row, "sms_alerts_enabled"),
            "gmailAlertsEnabled": col_bool(&row, "gmail_alerts_enabled"),
        }
    }))
    .into_response())
}

async fn preferences_json(db: &Db, user_id: i64) -> AppResult<Response> {
    let row = db
        .query_one(
            "SELECT sms_alerts_enabled, gmail_alerts_enabled FROM users WHERE id = ?",
            &[json!(user_id)],
        )
        .await?
        .ok_or(AppError::NotFound("User not found."))?;

    Ok(Json(json!({
        "smsAlertsEnabled": col_bool(&row, "sms_alerts_enabled"),
        "gmailAlertsEnabled": col_bool(&row, "gmail_alerts_enabled"),
    }))
    .into_response())
}

// ------------------------------------------------------------------ session helper

async fn require_session(db: &Db, headers: &HeaderMap) -> AppResult<Session> {
    let token = parse_session_token(headers).ok_or(AppError::Unauthorized)?;
    load_session(db, &token).await?.ok_or(AppError::Unauthorized)
}
