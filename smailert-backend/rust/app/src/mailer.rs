use lettre::{
    message::{header::ContentType, Mailbox},
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};

#[derive(Clone)]
pub struct Mailer {
    transport: AsyncSmtpTransport<Tokio1Executor>,
    from: Mailbox,
}

impl Mailer {
    pub fn from_env() -> Option<Self> {
        let host = std::env::var("SMTP_HOST").ok().filter(|s| !s.is_empty())?;
        let port: u16 = std::env::var("SMTP_PORT")
            .ok()
            .and_then(|p| p.parse().ok())
            .unwrap_or(587);
        let user = std::env::var("SMTP_USER").ok().unwrap_or_default();
        let pass = std::env::var("SMTP_PASS").ok().unwrap_or_default();
        let from_addr = std::env::var("SMTP_FROM")
            .ok()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Smailert <noreply@smailert.com>".into());

        let from: Mailbox = from_addr.parse().ok()?;

        let transport = if !user.is_empty() {
            AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&host)
                .ok()?
                .port(port)
                .credentials(Credentials::new(user, pass))
                .build()
        } else {
            AsyncSmtpTransport::<Tokio1Executor>::relay(&host)
                .ok()?
                .port(port)
                .build()
        };

        Some(Self { transport, from })
    }

    pub async fn send_password_reset(
        &self,
        to_name: &str,
        to_email: &str,
        reset_url: &str,
    ) -> Result<(), String> {
        let body = format!(
            "Hi {to_name},\n\nYou requested a password reset for your Smailert account.\n\nClick the link below to reset your password (valid for 30 minutes):\n\n{reset_url}\n\nIf you did not request this, you can safely ignore this email — your account has not been changed.\n\nSmailert Security Team"
        );
        let email = Message::builder()
            .from(self.from.clone())
            .to(format!("{to_name} <{to_email}>").parse().map_err(|e| format!("{e}"))?)
            .subject("Reset your Smailert password")
            .header(ContentType::TEXT_PLAIN)
            .body(body)
            .map_err(|e| format!("{e}"))?;

        self.transport
            .send(email)
            .await
            .map(|_| ())
            .map_err(|e| format!("{e}"))
    }

    pub async fn send_email_verification(
        &self,
        to_name: &str,
        to_email: &str,
        verify_url: &str,
    ) -> Result<(), String> {
        let body = format!(
            "Hi {to_name},\n\nWelcome to Smailert! Please verify your email address by clicking the link below (valid for 24 hours):\n\n{verify_url}\n\nIf you did not create this account, please ignore this email.\n\nSmailert Team"
        );
        let email = Message::builder()
            .from(self.from.clone())
            .to(format!("{to_name} <{to_email}>").parse().map_err(|e| format!("{e}"))?)
            .subject("Verify your Smailert email address")
            .header(ContentType::TEXT_PLAIN)
            .body(body)
            .map_err(|e| format!("{e}"))?;

        self.transport
            .send(email)
            .await
            .map(|_| ())
            .map_err(|e| format!("{e}"))
    }
}
