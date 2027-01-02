use axum::{
    routing::{delete, get, patch, post},
    Router,
};

use crate::{original, state::AppState};

mod app_config;
mod auth;
mod healthz;
mod ingest;
mod readyz;
mod soc;
mod user;

pub fn router() -> Router<AppState> {
    Router::new()
        // Health
        .route("/healthz", get(healthz::get))
        .route("/readyz", get(readyz::get))
        // App config (public — no DB needed)
        .route("/api/app-config", get(app_config::get))
        // Auth — natively handled when D1 is configured, falls through to Node.js otherwise
        .route("/api/auth/register", post(auth::register))
        .route("/api/auth/login", post(auth::login))
        .route("/api/auth/logout", post(auth::logout))
        .route("/api/auth/me", get(auth::me))
        // Legacy auth paths (same handlers)
        .route("/api/register", post(auth::register))
        .route("/api/login", post(auth::login))
        .route("/api/logout", post(auth::logout))
        // Password reset
        .route("/api/password/forgot", post(auth::forgot_password))
        .route("/api/password/reset", post(auth::reset_password))
        // Email verification
        .route("/api/email/verify", post(auth::verify_email))
        .route("/api/email/resend", post(auth::resend_verification))
        // User profile
        .route("/api/user", get(user::get_user).patch(user::patch_user))
        .route(
            "/api/user/preferences",
            get(user::get_preferences).patch(user::patch_preferences),
        )
        // Ingest (device-token authenticated, format-validated in guard.rs)
        .route("/api/ingest/ping", get(ingest::ping))
        .route("/api/ingest/sms", post(ingest::ingest_sms))
        .route("/api/ingest/alerts", get(ingest::alerts))
        // SOC console — live polling
        .route("/api/live", get(soc::live))
        // SOC console — detections CRUD
        .route("/api/detections", get(soc::list_detections))
        .route("/api/detections/:id", get(soc::get_detection))
        .route("/api/detections/:id", patch(soc::patch_detection))
        .route("/api/detections/:id", delete(soc::delete_detection))
        // Overview dashboard
        .route("/api/overview", get(soc::overview))
        // Support ticket submission (public — no session required)
        .route("/api/support", post(soc::submit_support))
        // Everything else → Node.js proxy
        .fallback(original::proxy)
}
