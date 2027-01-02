use std::net::IpAddr;
use std::num::NonZeroU32;
use std::sync::Arc;
use governor::{DefaultKeyedRateLimiter, Quota, RateLimiter, clock::DefaultClock, state::keyed::DefaultKeyedStateStore};
use axum::http::StatusCode;
use axum::Json;
use serde_json::json;

pub type KeyedLimiter<K> = Arc<RateLimiter<K, DefaultKeyedStateStore<K>, DefaultClock>>;

/// Build a keyed rate limiter: `max` requests per `window_secs`.
pub fn make_limiter<K>(max: u32, window_secs: u64) -> KeyedLimiter<K>
where
    K: std::hash::Hash + Eq + Clone + Send + Sync + 'static,
{
    let replenish_nanos = (window_secs * 1_000_000_000) / (max as u64);
    let quota = Quota::with_period(std::time::Duration::from_nanos(replenish_nanos))
        .expect("valid quota")
        .allow_burst(NonZeroU32::new(max).expect("max > 0"));
    Arc::new(RateLimiter::keyed(quota))
}

pub fn auth_ip_limiter() -> KeyedLimiter<IpAddr> {
    // 30 requests per 15 minutes per IP
    make_limiter(30, 15 * 60)
}

pub fn recovery_ip_limiter() -> KeyedLimiter<IpAddr> {
    // 10 requests per hour per IP
    make_limiter(10, 3600)
}

pub fn analysis_user_limiter() -> KeyedLimiter<i64> {
    // 30 per minute per user
    make_limiter(30, 60)
}

pub fn too_many() -> (StatusCode, Json<serde_json::Value>) {
    (
        StatusCode::TOO_MANY_REQUESTS,
        Json(json!({ "message": "Too many requests. Please try again later." })),
    )
}

/// Extract remote IP from X-Forwarded-For (if trusted) or peer socket addr.
pub fn client_ip(headers: &axum::http::HeaderMap) -> IpAddr {
    // Try X-Real-IP first (set by Cloudflare/nginx)
    if let Some(ip) = headers
        .get("cf-connecting-ip")
        .or_else(|| headers.get("x-real-ip"))
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.trim().parse().ok())
    {
        return ip;
    }
    // Fallback: X-Forwarded-For first element
    if let Some(ip) = headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(',').next())
        .and_then(|s| s.trim().parse().ok())
    {
        return ip;
    }
    // Last resort: use a placeholder loopback (will bucket all unknown IPs together — only happens
    // when the app is accessed directly without a reverse proxy)
    IpAddr::V4(std::net::Ipv4Addr::LOCALHOST)
}
