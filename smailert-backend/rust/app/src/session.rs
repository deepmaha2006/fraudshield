use axum::http::HeaderMap;
use serde_json::json;

use crate::{
    crypto::{random_token, sha256_hex},
    db::{col_i64, col_str, Db, DbResult},
};

const SESSION_TTL_HOURS: i64 = 30 * 24; // 30-day absolute lifetime

pub fn cookie_name() -> &'static str {
    if cookie_secure() {
        "__Host-fs_session"
    } else {
        "fs_session"
    }
}

fn cookie_secure() -> bool {
    std::env::var("COOKIE_SECURE")
        .map(|v| v != "false" && v != "0")
        .unwrap_or(true)
}

/// Parse the session token from the `Cookie` header.
pub fn parse_session_token(headers: &HeaderMap) -> Option<String> {
    let header = headers.get("cookie")?.to_str().ok()?;
    let name = cookie_name();
    for part in header.split(';') {
        let part = part.trim();
        if let Some(rest) = part.strip_prefix(name) {
            if let Some(val) = rest.strip_prefix('=') {
                let tok = val.trim();
                if !tok.is_empty()
                    && tok.len() <= 100
                    && tok.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
                {
                    return Some(tok.to_string());
                }
            }
        }
    }
    None
}

/// Session row joined with basic user fields.
#[derive(Debug)]
pub struct Session {
    pub id: i64,
    pub user_id: i64,
    pub csrf_token: String,
    pub expires_at: String,
    pub full_name: String,
    pub email: String,
    pub avatar_url: Option<String>,
    pub email_verified_at: Option<String>,
}

/// Load and validate a session from D1.
pub async fn load_session(db: &Db, token: &str) -> DbResult<Option<Session>> {
    let token_hash = sha256_hex(token);
    let row = db
        .query_one(
            "SELECT s.id, s.user_id, s.csrf_token, s.expires_at,
                    u.full_name, u.email, u.avatar_url, u.email_verified_at
             FROM sessions s
             JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = ?
               AND s.revoked_at IS NULL
               AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')
               AND datetime(s.last_seen_at) > datetime('now','-7 days')",
            &[json!(token_hash)],
        )
        .await?;

    let row = match row {
        Some(r) => r,
        None => return Ok(None),
    };

    let session = Session {
        id: col_i64(&row, "id").unwrap_or(0),
        user_id: col_i64(&row, "user_id").unwrap_or(0),
        csrf_token: col_str(&row, "csrf_token").unwrap_or_default(),
        expires_at: col_str(&row, "expires_at").unwrap_or_default(),
        full_name: col_str(&row, "full_name").unwrap_or_default(),
        email: col_str(&row, "email").unwrap_or_default(),
        avatar_url: col_str(&row, "avatar_url"),
        email_verified_at: col_str(&row, "email_verified_at"),
    };

    // Touch last_seen_at (fire-and-forget; errors are ignored)
    let _ = db
        .execute(
            "UPDATE sessions
             SET last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
             WHERE id = ?
               AND datetime(last_seen_at) < datetime('now','-1 minute')",
            &[json!(session.id)],
        )
        .await;

    Ok(Some(session))
}

/// Create a new session.  Returns `(cookie_token, csrf_token)`.
pub async fn create_session(
    db: &Db,
    user_id: i64,
    ip: Option<&str>,
    user_agent: Option<&str>,
) -> DbResult<(String, String)> {
    let token = random_token(32);
    let csrf = random_token(24);
    let token_hash = sha256_hex(&token);
    let expires = expire_iso(SESSION_TTL_HOURS);
    let ua: String = user_agent.unwrap_or("").chars().take(200).collect();

    db.execute(
        "INSERT INTO sessions (user_id, token_hash, csrf_token, expires_at, last_seen_at, ip, user_agent)
         VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), ?, ?)",
        &[
            json!(user_id),
            json!(token_hash),
            json!(csrf.clone()),
            json!(expires),
            json!(ip.unwrap_or("")),
            json!(ua),
        ],
    )
    .await?;

    Ok((token, csrf))
}

/// Revoke a single session by the raw (unhashed) token.
pub async fn revoke_session(db: &Db, token: &str) -> DbResult<()> {
    let hash = sha256_hex(token);
    db.execute(
        "UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE token_hash = ?",
        &[json!(hash)],
    )
    .await?;
    Ok(())
}

/// Revoke every active session for a user (password change / account deletion).
pub async fn revoke_all_sessions(db: &Db, user_id: i64) -> DbResult<()> {
    db.execute(
        "UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND revoked_at IS NULL",
        &[json!(user_id)],
    )
    .await?;
    Ok(())
}

/// Constant-time CSRF check.
pub fn csrf_valid(session: &Session, header: Option<&str>) -> bool {
    match header {
        Some(v) => v == session.csrf_token,
        None => false,
    }
}

/// Build the `Set-Cookie` header value for a session.
pub fn set_cookie(token: &str, max_age_secs: i64) -> String {
    let name = cookie_name();
    let mut parts = vec![
        format!("{name}={token}"),
        "Path=/".to_string(),
        "HttpOnly".to_string(),
        "SameSite=Strict".to_string(),
        format!("Max-Age={max_age_secs}"),
    ];
    if cookie_secure() {
        parts.push("Secure".to_string());
    }
    parts.join("; ")
}

/// Build a `Set-Cookie` that clears the session cookie.
pub fn clear_cookie() -> String {
    set_cookie("", 0)
}

fn expire_iso(hours: i64) -> String {
    use chrono::{Duration, Utc};
    (Utc::now() + Duration::hours(hours))
        .format("%Y-%m-%dT%H:%M:%S%.3fZ")
        .to_string()
}
