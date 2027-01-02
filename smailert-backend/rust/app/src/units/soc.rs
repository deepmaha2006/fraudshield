/// SOC console routes: live polling, detection CRUD, overview statistics.
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::{
    db::{col_bool, col_i64, col_str, Db, Row},
    error::{AppError, AppResult},
    original::Original,
    session::{load_session, parse_session_token, csrf_valid},
    state::AppState,
};

// ------------------------------------------------------------------ /api/live  (polling)

#[derive(Deserialize)]
pub struct LiveQuery {
    pub after: Option<String>,
}

pub async fn live(
    State(state): State<AppState>,
    State(original): State<Original>,
    headers: HeaderMap,
    Query(q): Query<LiveQuery>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&original, &headers).await),
    };

    let token = parse_session_token(&headers).ok_or(AppError::Unauthorized)?;
    let session = load_session(&db, &token)
        .await?
        .ok_or(AppError::Unauthorized)?;

    let uid = session.user_id;
    let after: Option<i64> = q.after.as_deref().and_then(|s| s.parse().ok());
    let is_first = after.is_none();

    let items: Vec<Row> = if let Some(cursor) = after {
        db.query(
            "SELECT id, source, kind, sender, subject, target, risk, verdict, confidence, \
             summary, status, created_at, snippet, category, scam_type, answer \
             FROM detections WHERE user_id = ? AND id > ? ORDER BY id ASC LIMIT 50",
            &[json!(uid), json!(cursor)],
        )
        .await?
    } else {
        vec![]
    };

    let cursor: i64 = items
        .last()
        .and_then(|r| r.get("id").and_then(|v| v.as_i64()))
        .unwrap_or(if is_first {
            db.query_one(
                "SELECT COALESCE(MAX(id), 0) AS id FROM detections WHERE user_id = ?",
                &[json!(uid)],
            )
            .await?
            .and_then(|r| r.get("id").and_then(|v| v.as_i64()))
            .unwrap_or(0)
        } else {
            after.unwrap_or(0)
        });

    let gmail = gmail_row(&db, uid).await?;

    let mut body = json!({
        "cursor": cursor,
        "items": items,
        "gmail": gmail,
    });

    if is_first {
        let open_count = db
            .query_one(
                "SELECT COUNT(*) AS n FROM detections WHERE user_id = ? AND status = 'open' AND verdict != 'legit'",
                &[json!(uid)],
            )
            .await?
            .and_then(|r| r.get("n").and_then(|v| v.as_i64()))
            .unwrap_or(0);

        body["open"] = json!(open_count);
        body["session"] = json!({
            "userId": session.user_id,
            "fullName": session.full_name,
            "email": session.email,
            "csrfToken": session.csrf_token,
        });
    }

    Ok(Json(body).into_response())
}

// ------------------------------------------------------------------ /api/detections  (list)

#[derive(Deserialize)]
pub struct DetectionsQuery {
    pub verdict: Option<String>,
    pub source: Option<String>,
    pub status: Option<String>,
    pub q: Option<String>,
    pub created_day: Option<String>,
    pub limit: Option<String>,
    pub offset: Option<String>,
}

pub async fn list_detections(
    State(state): State<AppState>,
    State(original): State<Original>,
    headers: HeaderMap,
    Query(q): Query<DetectionsQuery>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&original, &headers).await),
    };

    let token = parse_session_token(&headers).ok_or(AppError::Unauthorized)?;
    let session = load_session(&db, &token)
        .await?
        .ok_or(AppError::Unauthorized)?;
    let uid = session.user_id;

    let mut where_clauses: Vec<String> = vec!["user_id = ?".into()];
    let mut params: Vec<Value> = vec![json!(uid)];

    if let Some(v) = &q.verdict {
        match v.as_str() {
            "warned" => where_clauses.push("verdict <> 'legit'".into()),
            "legit" | "suspicious" | "malicious" => {
                where_clauses.push("verdict = ?".into());
                params.push(json!(v));
            }
            _ => {}
        }
    }

    if let Some(src) = &q.source {
        let valid: Vec<&str> = src
            .split(',')
            .filter(|s| ["manual", "screenshot", "gmail", "sms"].contains(s))
            .collect();
        if !valid.is_empty() {
            let ph = valid.iter().map(|_| "?").collect::<Vec<_>>().join(", ");
            where_clauses.push(format!("source IN ({ph})"));
            for s in &valid {
                params.push(json!(*s));
            }
        }
    }

    if let Some(st) = &q.status {
        if ["open", "acknowledged", "resolved", "false_positive"].contains(&st.as_str()) {
            where_clauses.push("status = ?".into());
            params.push(json!(st));
        }
    }

    if let Some(day) = &q.created_day {
        if day.len() == 10 && day.chars().all(|c| c.is_ascii_digit() || c == '-') {
            where_clauses.push("DATE(created_at) = ?".into());
            params.push(json!(day));
        }
    }

    if let Some(text) = &q.q {
        let text = text.chars().take(100).collect::<String>();
        where_clauses.push(
            "(instr(lower(target), lower(?)) > 0 OR \
              instr(lower(sender), lower(?)) > 0 OR \
              instr(lower(subject), lower(?)) > 0 OR \
              instr(lower(snippet), lower(?)) > 0)"
                .into(),
        );
        params.extend([
            json!(text.clone()),
            json!(text.clone()),
            json!(text.clone()),
            json!(text),
        ]);
    }

    let limit: i64 = q.limit.as_deref()
        .and_then(|s| s.parse().ok())
        .map(|n: i64| n.clamp(1, 200))
        .unwrap_or(50);
    let offset: i64 = q.offset.as_deref()
        .and_then(|s| s.parse().ok())
        .map(|n: i64| n.max(0).min(1_000_000))
        .unwrap_or(0);

    let where_sql = where_clauses.join(" AND ");
    let count_params = params.clone();
    params.push(json!(limit));
    params.push(json!(offset));

    let rows_sql = format!(
        "SELECT id, source, kind, sender, subject, target, risk, verdict, confidence, \
         summary, status, created_at, snippet, category, scam_type, answer \
         FROM detections WHERE {where_sql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?"
    );
    let count_sql = format!("SELECT COUNT(*) AS n FROM detections WHERE {where_sql}");

    let (rows, count) = tokio::join!(
        db.query(&rows_sql, &params),
        db.query_one(&count_sql, &count_params),
    );

    let rows = rows?;
    let total = count?.and_then(|r| r.get("n").and_then(|v| v.as_i64())).unwrap_or(0);

    Ok(Json(json!({ "total": total, "items": rows })).into_response())
}

// ------------------------------------------------------------------ /api/detections/:id  (get)

pub async fn get_detection(
    State(state): State<AppState>,
    State(original): State<Original>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&original, &headers).await),
    };

    let token = parse_session_token(&headers).ok_or(AppError::Unauthorized)?;
    let session = load_session(&db, &token).await?.ok_or(AppError::Unauthorized)?;
    check_id(id)?;

    let row = db
        .query_one(
            "SELECT * FROM detections WHERE id = ? AND user_id = ?",
            &[json!(id), json!(session.user_id)],
        )
        .await?
        .ok_or_else(|| AppError::NotFound("Detection not found."))?;

    let report_str = col_str(&row, "report").unwrap_or_else(|| "{}".into());
    let report: Value = serde_json::from_str(&report_str).unwrap_or(json!({}));

    Ok(Json(json!({ "detection": row, "report": report })).into_response())
}

// ------------------------------------------------------------------ /api/detections/:id  (patch)

#[derive(Deserialize)]
pub struct PatchDetectionBody {
    pub status: String,
}

pub async fn patch_detection(
    State(state): State<AppState>,
    State(original): State<Original>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(body): Json<PatchDetectionBody>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&original, &headers).await),
    };

    let token = parse_session_token(&headers).ok_or(AppError::Unauthorized)?;
    let session = load_session(&db, &token).await?.ok_or(AppError::Unauthorized)?;

    let csrf = headers.get("x-csrf-token").and_then(|v| v.to_str().ok());
    if !csrf_valid(&session, csrf) {
        return Err(AppError::Forbidden);
    }

    check_id(id)?;

    if !["open", "acknowledged", "resolved", "false_positive"].contains(&body.status.as_str()) {
        return Err(AppError::BadRequest("Invalid status value.".into()));
    }

    let changes = db
        .execute(
            "UPDATE detections SET status = ? WHERE id = ? AND user_id = ?",
            &[json!(body.status.clone()), json!(id), json!(session.user_id)],
        )
        .await?;

    if changes == 0 {
        return Err(AppError::NotFound("Detection not found."));
    }

    Ok(Json(json!({ "message": "Status updated.", "status": body.status })).into_response())
}

// ------------------------------------------------------------------ /api/detections/:id  (delete)

pub async fn delete_detection(
    State(state): State<AppState>,
    State(original): State<Original>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&original, &headers).await),
    };

    let token = parse_session_token(&headers).ok_or(AppError::Unauthorized)?;
    let session = load_session(&db, &token).await?.ok_or(AppError::Unauthorized)?;

    let csrf = headers.get("x-csrf-token").and_then(|v| v.to_str().ok());
    if !csrf_valid(&session, csrf) {
        return Err(AppError::Forbidden);
    }

    check_id(id)?;

    let changes = db
        .execute(
            "DELETE FROM detections WHERE id = ? AND user_id = ?",
            &[json!(id), json!(session.user_id)],
        )
        .await?;

    if changes == 0 {
        return Err(AppError::NotFound("Detection not found."));
    }

    Ok(Json(json!({ "message": "Detection deleted." })).into_response())
}

// ------------------------------------------------------------------ /api/overview

pub async fn overview(
    State(state): State<AppState>,
    State(original): State<Original>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&original, &headers).await),
    };

    let token = parse_session_token(&headers).ok_or(AppError::Unauthorized)?;
    let session = load_session(&db, &token).await?.ok_or(AppError::Unauthorized)?;
    let uid = session.user_id;

    let since24 = days_ago_iso(1);
    let since7 = days_ago_iso(7);
    let since12 = days_ago_iso(12);

    // Pre-allocate params so temporaries outlive tokio::join!
    let p_k24 = [json!(uid), json!(since24)];
    let p_k7 = [json!(uid), json!(since7)];
    let p_open = [json!(uid)];
    let p_trend = [json!(uid), json!(since12)];
    let p_recent = [json!(uid)];
    let p_devices = [json!(uid)];

    let (k24, k7, open_row, trend_rows, recent, gmail, devices) = tokio::join!(
        db.query_one(
            "SELECT COUNT(*) total, \
             SUM(CASE WHEN verdict='malicious' THEN 1 ELSE 0 END) malicious, \
             SUM(CASE WHEN verdict='suspicious' THEN 1 ELSE 0 END) suspicious, \
             SUM(CASE WHEN verdict='legit' THEN 1 ELSE 0 END) legit \
             FROM detections WHERE user_id=? AND created_at>=?",
            &p_k24,
        ),
        db.query_one(
            "SELECT COUNT(*) total, SUM(CASE WHEN verdict='malicious' THEN 1 ELSE 0 END) malicious \
             FROM detections WHERE user_id=? AND created_at>=?",
            &p_k7,
        ),
        db.query_one(
            "SELECT COUNT(*) n FROM detections WHERE user_id=? AND status='open' AND verdict!='legit'",
            &p_open,
        ),
        db.query(
            "SELECT substr(created_at,1,10) AS day, COUNT(*) AS n \
             FROM detections WHERE user_id=? AND created_at>=? GROUP BY day",
            &p_trend,
        ),
        db.query(
            "SELECT id, source, kind, sender, subject, target, risk, verdict, confidence, \
             summary, status, created_at, snippet, category, scam_type, answer \
             FROM detections WHERE user_id=? ORDER BY id DESC LIMIT 25",
            &p_recent,
        ),
        gmail_row(&db, uid),
        db.query(
            "SELECT id, name, platform, messages_received, last_seen_at \
             FROM devices WHERE user_id=? ORDER BY id",
            &p_devices,
        ),
    );

    let k24 = k24?;
    let k7 = k7?;
    let open_count = open_row?.and_then(|r| r.get("n").and_then(|v| v.as_i64())).unwrap_or(0);
    let trend_rows = trend_rows?;
    let recent = recent?;
    let gmail = gmail?;
    let devices = devices?;

    fn kpi(row: &Option<Row>, key: &str) -> i64 {
        row.as_ref()
            .and_then(|r| r.get(key).and_then(|v| v.as_i64()))
            .unwrap_or(0)
    }

    // 12-day trend
    let trend_map: std::collections::HashMap<String, i64> = trend_rows
        .iter()
        .filter_map(|r| Some((col_str(r, "day")?, col_i64(r, "n").unwrap_or(0))))
        .collect();

    let trend: Vec<Value> = (0..12i64)
        .rev()
        .map(|i| {
            let day = day_offset_iso(i);
            json!({ "day": day, "total": trend_map.get(&day).copied().unwrap_or(0) })
        })
        .collect();

    // 7-day timeline by verdict
    let mut tl_map: std::collections::HashMap<String, [i64; 3]> = Default::default();
    for r in &recent {
        let day: String = col_str(r, "created_at")
            .unwrap_or_default()
            .chars()
            .take(10)
            .collect();
        let entry = tl_map.entry(day).or_insert([0, 0, 0]);
        match col_str(r, "verdict").unwrap_or_default().as_str() {
            "legit" => entry[0] += 1,
            "suspicious" => entry[1] += 1,
            "malicious" => entry[2] += 1,
            _ => {}
        }
    }
    let timeline: Vec<Value> = (0..7i64)
        .rev()
        .map(|i| {
            let day = day_offset_iso(i);
            let c = tl_map.get(&day).copied().unwrap_or([0, 0, 0]);
            json!({ "day": day, "legit": c[0], "suspicious": c[1], "malicious": c[2] })
        })
        .collect();

    Ok(Json(json!({
        "kpis": {
            "total24h": kpi(&k24, "total"),
            "malicious24h": kpi(&k24, "malicious"),
            "suspicious24h": kpi(&k24, "suspicious"),
            "legit24h": kpi(&k24, "legit"),
            "total7d": kpi(&k7, "total"),
            "malicious7d": kpi(&k7, "malicious"),
            "openIncidents": open_count,
        },
        "timeline": timeline,
        "trend": trend,
        "recent": recent,
        "integrations": {
            "gmail": gmail,
            "devices": devices,
        },
    }))
    .into_response())
}

// ------------------------------------------------------------------ /api/support

#[derive(Deserialize)]
pub struct SupportBody {
    pub name: String,
    pub email: String,
    #[serde(default)]
    pub phone_number: Option<String>,
    pub issue_description: String,
}

pub async fn submit_support(
    State(state): State<AppState>,
    State(original): State<Original>,
    headers: HeaderMap,
    Json(body): Json<SupportBody>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&original, &headers).await),
    };

    let name = body.name.trim().to_string();
    let email = body.email.trim().to_lowercase();
    let issue = body.issue_description.trim().to_string();

    if name.is_empty() || name.len() > 255 {
        return Err(AppError::BadRequest("Name is required (max 255 characters).".into()));
    }
    if email.is_empty() || !email.contains('@') || email.len() > 254 {
        return Err(AppError::BadRequest("Valid email is required.".into()));
    }
    if issue.is_empty() || issue.len() > 5000 {
        return Err(AppError::BadRequest("Issue description is required (max 5000 characters).".into()));
    }

    // Optional user_id from session
    let user_id: Option<i64> = if let Some(token) = parse_session_token(&headers) {
        load_session(&db, &token)
            .await
            .ok()
            .flatten()
            .map(|s| s.user_id)
    } else {
        None
    };

    db.execute(
        "INSERT INTO support_tickets (user_id, name, email, phone_number, issue_description) \
         VALUES (?, ?, ?, ?, ?)",
        &[
            json!(user_id),
            json!(name),
            json!(email),
            json!(body.phone_number.as_deref().filter(|s| !s.is_empty())),
            json!(issue),
        ],
    )
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(json!({ "message": "Your support ticket has been submitted. We'll be in touch soon." })),
    )
        .into_response())
}

// ------------------------------------------------------------------ shared helpers

async fn gmail_row(db: &Db, uid: i64) -> crate::db::DbResult<Value> {
    let row = db
        .query_one(
            "SELECT email, enabled, status, last_error, messages_scanned \
             FROM gmail_accounts WHERE user_id = ?",
            &[json!(uid)],
        )
        .await?;
    Ok(row
        .map(|r| {
            json!({
                "email": col_str(&r, "email"),
                "enabled": col_bool(&r, "enabled"),
                "status": col_str(&r, "status"),
                "lastError": col_str(&r, "last_error"),
                "messagesScanned": col_i64(&r, "messages_scanned").unwrap_or(0),
            })
        })
        .unwrap_or(Value::Null))
}

async fn proxy_forward(original: &Original, _headers: &HeaderMap) -> Response {
    use crate::original::proxy;
    proxy(State(original.clone()), axum::extract::Request::default()).await
}

fn check_id(id: i64) -> AppResult<()> {
    if id < 1 || id > 2_147_483_647 {
        return Err(AppError::NotFound("Detection not found."));
    }
    Ok(())
}

fn days_ago_iso(days: i64) -> String {
    use chrono::{Duration, Utc};
    (Utc::now() - Duration::days(days))
        .format("%Y-%m-%dT%H:%M:%S%.3fZ")
        .to_string()
}

fn day_offset_iso(days_ago: i64) -> String {
    use chrono::{Duration, Utc};
    (Utc::now() - Duration::days(days_ago))
        .format("%Y-%m-%d")
        .to_string()
}
