use std::net::IpAddr;
use std::sync::Arc;
use axum::extract::FromRef;

use crate::{db::Db, mailer::Mailer, original::Original, rate_limit::KeyedLimiter};

#[derive(Clone)]
pub struct AppState {
    pub original: Original,
    pub db: Option<Db>,
    pub mailer: Option<Mailer>,
    pub auth_limiter: Arc<KeyedLimiter<IpAddr>>,
    pub recovery_limiter: Arc<KeyedLimiter<IpAddr>>,
    pub analysis_limiter: Arc<KeyedLimiter<i64>>,
}

impl FromRef<AppState> for Original {
    fn from_ref(state: &AppState) -> Self {
        state.original.clone()
    }
}

impl FromRef<AppState> for Option<Db> {
    fn from_ref(state: &AppState) -> Self {
        state.db.clone()
    }
}

impl FromRef<AppState> for Option<Mailer> {
    fn from_ref(state: &AppState) -> Self {
        state.mailer.clone()
    }
}
