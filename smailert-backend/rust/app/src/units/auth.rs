use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

use crate::{
    crypto::{bcrypt_hash, bcrypt_verify, random_token, sha256_hex},
    db::{col_i64, col_str, Db},
    error::{AppError, AppResult},
    mailer::Mailer,
    original::Original,
    rate_limit::{client_ip, too_many, KeyedLimiter},
    session::{
        clear_cookie, create_session, load_session, parse_session_token, revoke_session,
        set_cookie,
    },
    state::AppState,
};

const SESSION_MAX_AGE_SECS: i64 = 30 * 24 * 3600;
const MIN_PASSWORD_LEN: usize = 8;
const MAX_EMAIL_LEN: usize = 254;
const MAX_NAME_LEN: usize = 120;
#[allow(dead_code)]
const RESET_TTL_SECS: i64 = 30 * 60;
#[allow(dead_code)]
const VERIFY_TTL_SECS: i64 = 24 * 3600;

/// Constant-time bcrypt hash for unknown emails — prevents timing side-channels.
static DUMMY_HASH: &str = "$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/VZ5kQSgxS";

// ------------------------------------------------------------------ register

#[derive(Deserialize)]
pub struct RegisterBody {
    pub email: String,
    pub password: String,
    #[serde(rename = "fullName", alias = "full_name")]
    pub full_name: String,
    #[serde(default)]
    pub terms_accepted: bool,
}

pub async fn register(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<RegisterBody>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&state.original, &headers).await),
    };

    // Rate limit by IP
    let ip = client_ip(&headers);
    if state.auth_limiter.check_key(&ip).is_err() {
        return Ok(too_many().into_response());
    }

    let email = body.email.trim().to_lowercase();
    validate_email(&email)?;
    if body.password.len() < MIN_PASSWORD_LEN {
        return Err(AppError::BadRequest("Password must be at least 8 characters.".into()));
    }
    let full_name = body.full_name.trim().to_string();
    if full_name.is_empty() || full_name.len() > MAX_NAME_LEN {
        return Err(AppError::BadRequest("Full name must be 2–120 characters.".into()));
    }

    // Generic message shown for both new and existing emails (prevents email enumeration)
    let generic = json!({ "message": "If this e-mail is new, your account is ready: sign in below. If you signed up before, your earlier password still applies." });

    let existing = db
        .query_one("SELECT id FROM users WHERE email = ?", &[json!(email.clone())])
        .await?;
    if existing.is_some() {
        return Ok((StatusCode::CREATED, Json(generic)).into_response());
    }

    let hash = bcrypt_hash(&body.password).map_err(|_| AppError::Internal)?;

    // Insert user + credentials in a batch
    let results = db
        .batch(&[
            (
                "INSERT INTO users (full_name, email, created_at, updated_at) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
                &[json!(full_name.clone()), json!(email.clone())][..],
            ),
            (
                "INSERT INTO user_credentials (user_id, password_hash, created_at, updated_at) SELECT id, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM users WHERE email = ?",
                &[json!(hash), json!(email.clone())][..],
            ),
        ])
        .await?;
    drop(results);

    // Get the new user id
    let user_row = db
        .query_one("SELECT id FROM users WHERE email = ?", &[json!(email.clone())])
        .await?;
    let user_id = user_row
        .and_then(|r| col_i64(&r, "id"))
        .ok_or(AppError::Internal)?;

    // Issue email verification (non-blocking — don't fail registration if mail fails)
    if let Some(ref mailer) = state.mailer {
        let token = random_token(32);
        let token_hash = sha256_hex(&token);
        let _ = db
            .execute(
                "INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES (?, ?, datetime('now', '+1 day'))",
                &[json!(user_id), json!(token_hash)],
            )
            .await;
        let base = public_base_url();
        let verify_url = format!("{base}/verify-email.html#token={token}");
        let _ = mailer
            .send_email_verification(&full_name, &email, &verify_url)
            .await;
    }

    let ip_str = ip.to_string();
    let ua = user_agent_str(&headers);
    let (token, csrf) = create_session(&db, user_id, Some(&ip_str), ua.as_deref()).await?;

    Ok(session_response(StatusCode::CREATED, &token, &csrf))
}

// ------------------------------------------------------------------ login

#[derive(Deserialize)]
pub struct LoginBody {
    pub email: String,
    pub password: String,
}

pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<LoginBody>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&state.original, &headers).await),
    };

    // Rate limit by IP
    let ip = client_ip(&headers);
    if state.auth_limiter.check_key(&ip).is_err() {
        return Ok(too_many().into_response());
    }

    let email = body.email.trim().to_lowercase();
    let row = db
        .query_one(
            "SELECT u.id, uc.password_hash FROM users u JOIN user_credentials uc ON uc.user_id = u.id WHERE u.email = ?",
            &[json!(email)],
        )
        .await?;

    let (user_id, hash) = match row {
        Some(r) => (
            col_i64(&r, "id"),
            col_str(&r, "password_hash").unwrap_or_else(|| DUMMY_HASH.to_string()),
        ),
        None => (None, DUMMY_HASH.to_string()),
    };

    // Always run bcrypt_verify — prevents timing oracle
    let valid = bcrypt_verify(&body.password, &hash);

    if !valid || user_id.is_none() {
        return Err(AppError::BadRequest("Incorrect email or password.".into()));
    }

    let user_id = user_id.unwrap();
    let ip_str = ip.to_string();
    let ua = user_agent_str(&headers);
    let (token, csrf) = create_session(&db, user_id, Some(&ip_str), ua.as_deref()).await?;

    Ok(session_response(StatusCode::OK, &token, &csrf))
}

// ------------------------------------------------------------------ logout

pub async fn logout(
    State(db_opt): State<Option<Db>>,
    headers: HeaderMap,
) -> AppResult<Response> {
    if let (Some(db), Some(token)) = (db_opt, parse_session_token(&headers)) {
        let _ = revoke_session(&db, &token).await;
    }
    Ok((
        StatusCode::OK,
        [(header::SET_COOKIE, clear_cookie())],
        Json(json!({ "message": "Logged out." })),
    )
        .into_response())
}

// ------------------------------------------------------------------ me

pub async fn me(
    State(db_opt): State<Option<Db>>,
    State(original): State<Original>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = match db_opt {
        Some(d) => d,
        None => return Ok(proxy_forward(&original, &headers).await),
    };

    let token = parse_session_token(&headers).ok_or(AppError::Unauthorized)?;
    let session = load_session(&db, &token)
        .await?
        .ok_or(AppError::Unauthorized)?;

    Ok(Json(json!({
        "userId": session.user_id,
        "fullName": session.full_name,
        "email": session.email,
        "avatarUrl": session.avatar_url,
        "emailVerifiedAt": session.email_verified_at,
        "csrfToken": session.csrf_token,
    }))
    .into_response())
}

// ------------------------------------------------------------------ password/forgot

#[derive(Deserialize)]
pub struct ForgotBody {
    pub email: String,
}

pub async fn forgot_password(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ForgotBody>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&state.original, &headers).await),
    };

    // Rate limit by IP
    let ip = client_ip(&headers);
    if state.recovery_limiter.check_key(&ip).is_err() {
        return Ok(too_many().into_response());
    }

    let email = body.email.trim().to_lowercase();
    validate_email(&email)?;

    // Always return the same message regardless of whether the email exists
    let ok = Json(json!({ "message": "If an account with that email exists, you will receive a password reset link shortly." }));

    let user = db
        .query_one(
            "SELECT id, full_name, email FROM users WHERE email = ?",
            &[json!(email)],
        )
        .await?;
    let user = match user {
        Some(u) => u,
        None => return Ok(ok.into_response()),
    };

    let user_id = col_i64(&user, "id").ok_or(AppError::Internal)?;
    let full_name = col_str(&user, "full_name").unwrap_or_default();

    let token = random_token(32);
    let token_hash = sha256_hex(&token);

    // Invalidate existing reset tokens for this user
    let _ = db
        .execute(
            "UPDATE password_resets SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND used_at IS NULL",
            &[json!(user_id)],
        )
        .await;

    db.execute(
        "INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, datetime('now', '+30 minutes'))",
        &[json!(user_id), json!(token_hash)],
    )
    .await?;

    if let Some(ref mailer) = state.mailer {
        let base = public_base_url();
        let reset_url = format!("{base}/reset-password.html#token={token}");
        let _ = mailer
            .send_password_reset(&full_name, &email, &reset_url)
            .await;
    }

    Ok(ok.into_response())
}

// ------------------------------------------------------------------ password/reset

#[derive(Deserialize)]
pub struct ResetBody {
    pub token: String,
    pub password: String,
}

pub async fn reset_password(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ResetBody>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&state.original, &headers).await),
    };

    if body.password.len() < MIN_PASSWORD_LEN {
        return Err(AppError::BadRequest("Password must be at least 8 characters.".into()));
    }

    let token = body.token.trim().to_string();
    if token.is_empty() || token.len() > 100 {
        return Err(AppError::BadRequest("Invalid reset token.".into()));
    }

    let token_hash = sha256_hex(&token);
    let row = db
        .query_one(
            "SELECT id, user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')",
            &[json!(token_hash.clone())],
        )
        .await?;

    let row = row.ok_or_else(|| AppError::BadRequest("This reset link has expired or already been used.".into()))?;
    let reset_id = col_i64(&row, "id").ok_or(AppError::Internal)?;
    let user_id = col_i64(&row, "user_id").ok_or(AppError::Internal)?;

    let hash = bcrypt_hash(&body.password).map_err(|_| AppError::Internal)?;

    // Update password + mark token used
    db.batch(&[
        (
            "UPDATE user_credentials SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ?",
            &[json!(hash), json!(user_id)][..],
        ),
        (
            "UPDATE password_resets SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
            &[json!(reset_id)][..],
        ),
        // Revoke all existing sessions for security
        (
            "UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND revoked_at IS NULL",
            &[json!(user_id)][..],
        ),
    ])
    .await?;

    // Create a fresh session for the user
    let ip_str = client_ip(&headers).to_string();
    let ua = user_agent_str(&headers);
    let (token, csrf) = create_session(&db, user_id, Some(&ip_str), ua.as_deref()).await?;

    Ok(session_response(StatusCode::OK, &token, &csrf))
}

// ------------------------------------------------------------------ email/verify

#[derive(Deserialize)]
pub struct VerifyEmailBody {
    pub token: String,
}

pub async fn verify_email(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<VerifyEmailBody>,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&state.original, &headers).await),
    };

    let token = body.token.trim().to_string();
    if token.is_empty() || token.len() > 100 {
        return Err(AppError::BadRequest("Invalid verification token.".into()));
    }

    let token_hash = sha256_hex(&token);
    let row = db
        .query_one(
            "SELECT id, user_id FROM email_verifications WHERE token_hash = ? AND used_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')",
            &[json!(token_hash)],
        )
        .await?;

    let row = row.ok_or_else(|| AppError::BadRequest("This verification link has expired or already been used.".into()))?;
    let verify_id = col_i64(&row, "id").ok_or(AppError::Internal)?;
    let user_id = col_i64(&row, "user_id").ok_or(AppError::Internal)?;

    db.batch(&[
        (
            "UPDATE email_verifications SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
            &[json!(verify_id)][..],
        ),
        (
            "UPDATE users SET email_verified_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND email_verified_at IS NULL",
            &[json!(user_id)][..],
        ),
    ])
    .await?;

    Ok(Json(json!({ "message": "Email verified successfully." })).into_response())
}

// ------------------------------------------------------------------ email/resend

pub async fn resend_verification(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = match state.db {
        Some(d) => d,
        None => return Ok(proxy_forward(&state.original, &headers).await),
    };

    let token_cookie = parse_session_token(&headers).ok_or(AppError::Unauthorized)?;
    let session = load_session(&db, &token_cookie)
        .await?
        .ok_or(AppError::Unauthorized)?;

    // Only resend if not already verified
    if session.email_verified_at.is_some() {
        return Ok(Json(json!({ "message": "Email is already verified." })).into_response());
    }

    let token = random_token(32);
    let token_hash = sha256_hex(&token);

    let _ = db
        .execute(
            "UPDATE email_verifications SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND used_at IS NULL",
            &[json!(session.user_id)],
        )
        .await;

    db.execute(
        "INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES (?, ?, datetime('now', '+1 day'))",
        &[json!(session.user_id), json!(token_hash)],
    )
    .await?;

    if let Some(ref mailer) = state.mailer {
        let base = public_base_url();
        let verify_url = format!("{base}/verify-email.html#token={token}");
        let _ = mailer
            .send_email_verification(&session.full_name, &session.email, &verify_url)
            .await;
    }

    Ok(Json(json!({ "message": "Verification email sent." })).into_response())
}

// ------------------------------------------------------------------ helpers

fn session_response(status: StatusCode, token: &str, csrf: &str) -> Response {
    (
        status,
        [
            (header::SET_COOKIE.to_string(), set_cookie(token, SESSION_MAX_AGE_SECS)),
            ("x-csrf-token".to_string(), csrf.to_string()),
        ],
        Json(json!({ "csrfToken": csrf })),
    )
        .into_response()
}

async fn proxy_forward(original: &Original, _headers: &HeaderMap) -> Response {
    use crate::original::proxy;
    proxy(State(original.clone()), axum::extract::Request::default()).await
}

fn validate_email(email: &str) -> AppResult<()> {
    if email.is_empty() || email.len() > MAX_EMAIL_LEN || !email.contains('@') {
        return Err(AppError::BadRequest("Invalid email address.".into()));
    }
    // Basic format: local@domain.tld
    let parts: Vec<&str> = email.splitn(2, '@').collect();
    if parts.len() != 2 || parts[0].is_empty() || !parts[1].contains('.') {
        return Err(AppError::BadRequest("Invalid email address.".into()));
    }
    Ok(())
}

fn client_ip_str(headers: &HeaderMap) -> String {
    client_ip(headers).to_string()
}

fn user_agent_str(headers: &HeaderMap) -> Option<String> {
    headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.chars().take(200).collect())
}

fn public_base_url() -> String {
    std::env::var("PUBLIC_BASE_URL")
        .unwrap_or_else(|_| "https://smailert.com".into())
}
