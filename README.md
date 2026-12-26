<div align="center">

# FraudShield SOC

**Real-time phishing & scam detection — no blocklists, no keyword databases**

[![CI](https://github.com/deepmaha2006/fraudshield/actions/workflows/ci.yml/badge.svg)](https://github.com/deepmaha2006/fraudshield/actions/workflows/ci.yml)
[![Security audit](https://img.shields.io/badge/npm%20audit-0%20vulnerabilities-brightgreen)](https://github.com/deepmaha2006/fraudshield/security/dependabot)
[![License: ISC](https://img.shields.io/badge/license-ISC-blue)](#license)
[![Node.js: ≥20](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=nodedotjs)](https://nodejs.org)
[![Deployed on Vercel](https://img.shields.io/badge/deployed%20on-Vercel-black?logo=vercel)](https://fraudshield-detects.vercel.app)

[**Live demo →**](https://fraudshield-detects.vercel.app) · [Report a vulnerability](../../security/advisories/new) · [Open an issue](../../issues/new/choose)

</div>

---

## What is FraudShield?

FraudShield is a **Security Operations Centre (SOC) console** that decides whether a link, e-mail or SMS is legitimate or fraudulent by *measuring it live* — not by checking it against a static database. Every submitted URL is resolved, connected to, fetched and inspected; each observation becomes a weighted signal and the verdict is computed from those signals in real time.

```
Analyst submits a link
        │
        ▼
┌───────────────────────────────────────────────────────┐
│                   Detection Engine                    │
│                                                       │
│  Lexical ──▶ DNS/TLS ──▶ RDAP ──▶ Content ──▶ Score  │
│                                                       │
│  risk  = noisy-OR of risk signals                     │
│  trust = OV cert, DMARC, age → scale risk down        │
│  floor = critical signals cannot be offset by trust   │
│                                                       │
│  ≥ 65 → MALICIOUS   ≥ 30 → SUSPICIOUS   < 30 → LEGIT │
└───────────────────────────────────────────────────────┘
        │
        ▼
   SOC Console (live feed, triage, reports, export)
```

---

## Features

| Category | Capability |
|---|---|
| **Detection** | URL structure analysis, DNS (NXDOMAIN, fast-flux TTLs, SPF/DMARC), TLS certificate inspection, RDAP domain age, landing-page content analysis, redirect chain tracing |
| **SSRF protection** | Every outbound probe resolves the hostname once, checks against private/loopback ranges, and pins the connection to that IP (`engine/netguard.js`) |
| **Sources** | Manual URL/message/screenshot, Gmail IMAP IDLE push, Android SMS forwarder |
| **Console** | Live detection feed, evidence panel, triage queue, 7/30/90-day reports, IOC export (defanged CSV/JSON) |
| **Security** | Helmet CSP, Cloudflare Turnstile, bcrypt passwords, server-side sessions, rate limiting, AES-256 encryption for stored credentials |
| **Deployment** | Vercel (serverless), Supabase PostgreSQL, auto-migrations, daily cleanup cron |

---

## Detection engine

```
engine/
├── lexical.js    URL structure — raw/decimal/hex IP hosts, "@" userinfo trick,
│                 punycode + mixed-script homographs, brand embedded in subdomain
│                 (paypal.com.evil.xyz), deep subdomains, plain HTTP, .apk/.exe
├── probe.js      DNS · TLS certificate (chain, host match, age, OV) ·
│                 HTTP redirect chain hop-by-hop (cross-domain, HTTPS→HTTP)
├── rdap.js       Live RDAP to the authoritative registry (IANA bootstrap) —
│                 domain age, registry holds, unregistered domains
├── content.js    Landing-page behaviour — password/card/OTP/Aadhaar/PAN fields,
│                 cross-domain form posts, brand cloning, obfuscated JS, iframes
├── index.js      Message analysis (urgency, credential requests, SPF/DKIM/DMARC,
│                 display-name spoofing, Reply-To diversion) + scoring model
└── netguard.js   SSRF / DNS-rebinding prevention — private range blocklist
```

---

## Tech stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 22+, Express 5 |
| Database | PostgreSQL via Supabase (transaction-mode pooler) |
| Auth | Server-side sessions, bcryptjs, Cloudflare Turnstile |
| Email | Nodemailer (Gmail / SMTP), ImapFlow (IMAP IDLE) |
| OCR | Tesseract.js (WASM, no install script) |
| Frontend | Vanilla JS, Three.js, GSAP, Lenis — no framework |
| Hosting | Vercel (serverless functions + CDN edge) |
| Android | Kotlin SMS companion app (Android 8+) |

---

## Quick start

### Prerequisites

- Node.js 20 or later
- A PostgreSQL database (Supabase free tier works) **or** leave `DATABASE_URL` unset to use a local SQLite file

```bash
git clone https://github.com/deepmaha2006/fraudshield.git
cd fraudshield/fraudshield-backend
npm install
cp .env.example .env        # then fill in the values
npm start
```

Open **http://localhost:3000**, create an account, sign in.  
The database schema is created and migrated automatically on first start.

### Generate required secrets

```bash
# DATA_ENCRYPTION_KEY — 64 hex chars (32 random bytes)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> **Never change `DATA_ENCRYPTION_KEY` after connecting Gmail** — stored credentials are encrypted with it. Reconnect Gmail if you rotate this key.

---

## Environment variables

Copy `.env.example` and fill in the values. Validate without printing them:

```bash
npm run check:config
```

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Recommended | `postgres://…` Supabase connection string (port **6543** for serverless) |
| `DATABASE_SCHEMA` | No | PostgreSQL schema name (default: `fraudshield`) |
| `DATA_ENCRYPTION_KEY` | **Yes** | 64 hex chars — encrypts stored Gmail credentials |
| `PUBLIC_BASE_URL` | Production | `https://your-domain.com` — used in e-mail links |
| `TURNSTILE_SITE_KEY` | Production | Cloudflare Turnstile site key |
| `TURNSTILE_SECRET_KEY` | Production | Cloudflare Turnstile secret key |
| `EMAIL_USER` | Recommended | Gmail address for outbound alerts |
| `EMAIL_APP_PASSWORD` | Recommended | Gmail App Password (not account password) |
| `CRON_SECRET` | Production | Bearer token Vercel sends to `/api/cron` |
| `TRUST_PROXY` | Production | `1` on Vercel/reverse proxies |

Full reference: [`.env.example`](fraudshield-backend/.env.example)

---

## Connecting Gmail (real-time inbox monitoring)

1. Google Account → **Security** → enable 2-Step Verification
2. Create an App Password: <https://myaccount.google.com/apppasswords>
3. Console → **Integrations** → Gmail inbox → enter address + App Password

The server holds an IMAP IDLE connection; Gmail pushes each new message instantly. The latest 5 messages are analysed on first connect. Malicious mail gets the Gmail label **FraudShield/Threat**. Reconnects automatically with back-off.

---

## Connecting an Android phone (real-time SMS)

1. Console → **Integrations** → Android SMS → **Pair device** — copy the server URL and device token (shown once)
2. Open `android-companion/` in Android Studio → run on device
3. In the app: paste URL + token → **Save, grant permissions & test**

Every incoming SMS is posted to `POST /api/ingest/sms`, analysed live, and displayed in the console feed with a notification for scams.

```http
POST /api/ingest/sms
Authorization: Device <token>
Content-Type: application/json

{ "sender": "VM-BANK", "body": "Your OTP is 123456" }
```

---

## Deploying to Vercel + Supabase

### One-time setup

1. **Fork or push** this repo to GitHub
2. **Create a Supabase project** — copy the connection string (use port **6543**, not 5432)
3. **Import to Vercel** — point it at this repo
4. **Add environment variables** in Vercel project settings (all required ones from the table above)
5. **Add `CRON_SECRET`** — any long random string; Vercel sends it automatically to `/api/cron` daily

The schema migrations run automatically on first request. No manual database setup needed.

### Why port 6543?

Vercel Fluid Compute can run many concurrent function instances. Supabase's **session-mode pooler (port 5432)** allows only 15 total connections — exhausted immediately on a page load. The **transaction-mode pooler (port 6543)** supports hundreds of concurrent connections and is required for serverless deployments.

---

## Development

```bash
cd fraudshield-backend

npm test          # 71+ security and functional tests (temporary DB, no real mail)
npx eslint .      # lint including security rules (eslint-plugin-security)
npm run audit     # dependency vulnerability check (0 known vulnerabilities)
npm run check:config   # validate config without printing secret values
```

### Project layout

```
fraudshield-backend/
├── api/index.js          Vercel serverless entry point
├── app.js                Express application factory
├── server.js             Local dev entry point
├── db.js                 Database abstraction + migrations
├── engine/               Detection pipeline (see above)
├── integrations/
│   └── gmail.js          IMAP IDLE watcher
├── lib/
│   ├── config.js         Configuration, validated at startup
│   ├── detections.js     Detection storage and scoring helpers
│   ├── http.js           Origin guard, rate limiting
│   ├── pg.js             PostgreSQL adapter (transaction-mode pooler)
│   └── sessions.js       Server-side session management
├── routes/
│   ├── account.js        Auth: register, login, password reset, profile
│   ├── integrations.js   Gmail + Android pairing, ingest endpoints
│   └── soc.js            Detections, live feed, reports, cron
├── public/               SOC console (HTML + vanilla JS)
│   ├── index.html        3D landing page (Three.js + GSAP)
│   ├── dashboard.html    Overview and live feed
│   ├── analyzer.html     Manual analysis tool
│   ├── detections.html   Detection queue and triage
│   ├── integrations.html Gmail + Android management
│   ├── weekly-summary.html Threat reports
│   └── js/ css/          Frontend scripts and design system
└── tests/                Node built-in test runner
android-companion/        Kotlin SMS forwarder (Android 8+)
```

---

## Security

### Hardening summary

| Control | Implementation |
|---|---|
| **SSRF prevention** | Private-IP blocklist + single DNS resolution + connection pinning (`engine/netguard.js`) |
| **CSP** | Strict policy via Helmet; no `unsafe-inline` scripts; Turnstile iframe explicitly allowed |
| **Authentication** | bcrypt-hashed passwords (cost 12), server-side sessions, CSRF tokens, Cloudflare Turnstile on all auth forms |
| **Secret storage** | Gmail App Passwords encrypted at rest with AES-256-GCM (`DATA_ENCRYPTION_KEY`) |
| **SQL injection** | Parameterised queries throughout; no string concatenation into SQL |
| **XSS** | `FS.esc()` on all user-controlled output; IOCs always defanged (`FS.defang()`) |
| **Rate limiting** | Per-IP and per-account limits on login, registration, password reset |
| **Dependencies** | 0 known vulnerabilities; Dependabot weekly security PRs; `npm audit` in CI |
| **Headers** | HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy |

### Reporting a vulnerability

**Do not open a public issue.**  
Use GitHub's private [security advisory form](../../security/advisories/new).  
See [`docs/SECURITY.md`](docs/SECURITY.md) and [`.github/SECURITY.md`](.github/SECURITY.md) for the full policy.

---

## API reference (brief)

All endpoints under `/api/` require a valid session cookie unless noted.

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/register` | Create account (Turnstile required) |
| `POST` | `/api/login` | Sign in |
| `POST` | `/api/logout` | Sign out |
| `POST` | `/api/password-reset/request` | Send reset email |
| `POST` | `/api/password-reset/confirm` | Set new password with token |
| `GET` | `/api/session` | Current session info |
| `POST` | `/api/analyse` | Analyse a URL or message |
| `GET` | `/api/detections` | List detections (paginated, filtered) |
| `GET` | `/api/live` | Server-Sent Events live feed |
| `POST` | `/api/ingest/sms` | Receive SMS from Android companion (Device token auth) |
| `GET` | `/api/cron` | Daily maintenance (Vercel Cron / `CRON_SECRET` Bearer auth) |
| `GET` | `/healthz` | Health check (no auth, no DB) |
| `GET` | `/readyz` | Readiness check (requires DB) |

---

## Security & ops documents

| Document | Contents |
|---|---|
| [`docs/SECURITY.md`](docs/SECURITY.md) | Vulnerability disclosure policy |
| [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) | Full code security audit |
| [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) | STRIDE threat model |
| [`docs/SECURE_DEPLOYMENT.md`](docs/SECURE_DEPLOYMENT.md) | Production deployment checklist |
| [`docs/INCIDENT_RESPONSE.md`](docs/INCIDENT_RESPONSE.md) | Incident response runbook |
| [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md) | Dependency SBOM and audit history |
| [`docs/PRODUCTION_READINESS_REPORT.md`](docs/PRODUCTION_READINESS_REPORT.md) | Pre-launch readiness checklist |

---

## Known limitations

- **Login lockout counters are in-process memory.** Each Vercel instance counts separately; a distributed attacker can exceed the limit. Fix: move counters to PostgreSQL or Upstash Redis.
- **Gmail monitoring is once-a-day on Vercel Hobby cron** while the console is closed. Vercel Pro enables minute-level cron schedules.
- **Identity verification has no reviewer.** Submissions stay "Pending" indefinitely. Build an admin review page or remove the form before collecting real documents.
- **Support tickets are saved but not forwarded.** Add an email notification to `routes/account.js` → `POST /api/support`.

---

## Contributing

1. Fork → feature branch → pull request against `main`
2. All PRs require CI to pass (`npm audit`, ESLint, tests)
3. Follow the existing code style — no inline scripts, no raw SQL string concatenation, all user output through `FS.esc()` / `FS.defang()`
4. See [`.github/SECURITY.md`](.github/SECURITY.md) for vulnerability reports

---

## License

ISC © 2026 deepmaha2006
