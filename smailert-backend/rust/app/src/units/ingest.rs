use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

use crate::{
    crypto::sha256_hex,
    db::{col_f64, col_i64, col_str, Db},
    error::{AppError, AppResult},
};

// ------------------------------------------------------------------ ping

pub async fn ping(
    State(db_opt): State<Option<Db>>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = db_opt.ok_or(AppError::Unauthorized)?;
    let device_id = resolve_device(&db, &headers).await?;

    let row = db
        .query_one(
            "SELECT COUNT(*) AS n FROM detections WHERE device_id = ? AND sent_at IS NULL",
            &[json!(device_id)],
        )
        .await?;

    let pending = row.and_then(|r| col_i64(&r, "n")).unwrap_or(0);
    Ok(Json(json!({ "pending": pending })).into_response())
}

// ------------------------------------------------------------------ ingest_sms

#[derive(Deserialize)]
pub struct SmsBody {
    pub sender: String,
    pub body: String,
}

pub async fn ingest_sms(
    State(db_opt): State<Option<Db>>,
    headers: HeaderMap,
    Json(body): Json<SmsBody>,
) -> AppResult<Response> {
    let db = db_opt.ok_or(AppError::Unauthorized)?;

    let sender = body.sender.trim().to_string();
    let text = body.body.trim().to_string();
    if text.is_empty() {
        return Err(AppError::BadRequest("SMS body is required.".into()));
    }
    if sender.len() > 100 {
        return Err(AppError::BadRequest("Sender field too long.".into()));
    }
    if text.len() > 4096 {
        return Err(AppError::BadRequest("SMS body exceeds 4096 characters.".into()));
    }

    let device_id = resolve_device(&db, &headers).await?;

    // Dedup: ignore SMS we've already received (same device + body hash)
    let body_hash = sha256_hex(&text);
    let dup = db
        .query_one(
            "SELECT id FROM sms_ingest WHERE device_id = ? AND body_hash = ? ORDER BY id DESC LIMIT 1",
            &[json!(device_id), json!(body_hash.clone())],
        )
        .await?;

    if dup.is_some() {
        return Ok((StatusCode::OK, Json(json!({ "status": "duplicate" }))).into_response());
    }

    db.execute(
        "INSERT INTO sms_ingest (device_id, sender, body, body_hash, received_at)
         VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
        &[json!(device_id), json!(sender), json!(text), json!(body_hash)],
    )
    .await?;

    Ok((StatusCode::CREATED, Json(json!({ "status": "queued" }))).into_response())
}

// ------------------------------------------------------------------ alerts

pub async fn alerts(
    State(db_opt): State<Option<Db>>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = db_opt.ok_or(AppError::Unauthorized)?;
    let device_id = resolve_device(&db, &headers).await?;

    let rows = db
        .query(
            "SELECT id, verdict, score, label, detail, created_at
             FROM detections
             WHERE device_id = ? AND sent_at IS NULL
             ORDER BY id ASC
             LIMIT 50",
            &[json!(device_id)],
        )
        .await?;

    let mut detections = Vec::new();
    let mut ids_to_mark: Vec<i64> = Vec::new();

    for row in &rows {
        let id = col_i64(&row, "id").unwrap_or(0);
        let verdict = col_str(&row, "verdict").unwrap_or_default();
        let score = col_f64(&row, "score").unwrap_or(0.0);
        let label = col_str(&row, "label").unwrap_or_default();
        let detail = col_str(&row, "detail").unwrap_or_default();
        let created_at = col_str(&row, "created_at").unwrap_or_default();

        detections.push(json!({
            "id": id,
            "verdict": verdict,
            "score": score,
            "label": label,
            "detail": detail,
            "createdAt": created_at,
        }));
        ids_to_mark.push(id);
    }

    // Mark all returned detections as sent in one batch
    for id in ids_to_mark {
        let _ = db
            .execute(
                "UPDATE detections SET sent_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
                &[json!(id)],
            )
            .await;
    }

    Ok(Json(json!({ "detections": detections })).into_response())
}

// ------------------------------------------------------------------ helper: resolve device

async fn resolve_device(db: &Db, headers: &HeaderMap) -> AppResult<i64> {
    let auth = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Device "))
        .map(str::trim)
        .ok_or(AppError::Unauthorized)?;

    if auth.is_empty() || auth.len() > 128 {
        return Err(AppError::Unauthorized);
    }

    let token_hash = sha256_hex(auth);
    let row = db
        .query_one(
            "SELECT id FROM devices WHERE token_hash = ? AND revoked_at IS NULL",
            &[json!(token_hash)],
        )
        .await?
        .ok_or(AppError::Unauthorized)?;

    col_i64(&row, "id").ok_or(AppError::Unauthorized)
}
