mod crypto;
mod d1;
mod db;
mod error;
mod guard;
mod mailer;
mod original;
mod rate_limit;
mod security;
mod session;
mod state;
mod units;

use std::net::SocketAddr;
use std::sync::Arc;

use axum::serve::ListenerExt;
use original::shutdown_signal;
use state::AppState;

#[tokio::main]
async fn main() {
    original::report_fallbacks();

    let original = original::Original::start().await;
    let db = db::Db::from_env();
    let mailer = mailer::Mailer::from_env();

    if db.is_none() {
        eprintln!(
            "[smailert] D1_URL not set — DB-backed routes will fall through to Node.js proxy."
        );
    }
    if mailer.is_none() {
        eprintln!(
            "[smailert] SMTP_HOST not set — email sending will fall through to Node.js proxy."
        );
    }

    let state = AppState {
        original,
        db,
        mailer,
        auth_limiter: Arc::new(rate_limit::auth_ip_limiter()),
        recovery_limiter: Arc::new(rate_limit::recovery_ip_limiter()),
        analysis_limiter: Arc::new(rate_limit::analysis_user_limiter()),
    };

    let app = units::router()
        .with_state(state.clone())
        .layer(axum::middleware::from_fn(guard::layer))
        .layer(axum::middleware::from_fn(security::layer));

    let port = std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8080);

    let listener = tokio::net::TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], port)))
        .await
        .expect("binding the port");
    let listener = listener.tap_io(|tcp| {
        let _ = tcp.set_nodelay(true);
    });

    let serving = axum::serve(listener, app).with_graceful_shutdown(shutdown_signal());

    tokio::select! {
        served = std::future::IntoFuture::into_future(serving) => served.expect("serving"),
        () = async {
            shutdown_signal().await;
            tokio::time::sleep(std::time::Duration::from_secs(10)).await;
        } => {}
    }

    state.original.stop();
}
