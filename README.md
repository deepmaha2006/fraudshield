<div align="center">

<img src="fraudshield-backend/public/favicon.svg" width="56" alt="FraudShield shield logo" />

# FraudShield

**Real-time phishing & scam detection — no blocklists, no keyword databases**

[![CI](https://github.com/deepmaha2006/fraudshield/actions/workflows/ci.yml/badge.svg)](https://github.com/deepmaha2006/fraudshield/actions/workflows/ci.yml)
[![CodeQL](https://github.com/deepmaha2006/fraudshield/actions/workflows/codeql.yml/badge.svg)](https://github.com/deepmaha2006/fraudshield/actions/workflows/codeql.yml)
[![160 tests](https://img.shields.io/badge/tests-160%20passing-brightgreen)](#development)
[![0 vulnerabilities](https://img.shields.io/badge/npm%20audit-0%20vulnerabilities-brightgreen)](https://github.com/deepmaha2006/fraudshield/security/dependabot)
[![License: ISC](https://img.shields.io/badge/license-ISC-blue)](#license)
[![Node.js ≥22](https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs)](https://nodejs.org)
[![Deployed on Vercel](https://img.shields.io/badge/deployed%20on-Vercel-black?logo=vercel)](https://fraudshield-detects.vercel.app)

[**Live demo →**](https://fraudshield-detects.vercel.app) · [Report a vulnerability](.github/SECURITY.md) · [Open an issue](../../issues/new/choose)

</div>

---

## What is FraudShield?

FraudShield is a **Security Operations Centre (SOC) console** that decides whether a link, e-mail, SMS or screenshot is legitimate or fraudulent by *measuring it live* — not by checking it against a static blocklist. Every submitted URL is resolved, connected to, fetched and inspected in real time. Each observation becomes a weighted signal and a final verdict is computed from those signals.

```
Analyst submits a link, message or screenshot
              │
              ▼
┌─────────────────────────────────────────────────────────┐
│                     Detection Engine                    │
│                                                         │
│  Lexical ──▶ DNS/TLS ──▶ RDAP ──▶ Content ──▶ Score    │
│                                                         │
│  risk  = noisy-OR of weighted signals                   │
│  trust = OV cert, DMARC, domain age → scale risk down  │
│  floor = critical signals cannot be offset by trust     │
│                                                         │
│  ≥ 65 → MALICIOUS   ≥ 30 → SUSPICIOUS   < 30 → LEGIT  │
└─────────────────────────────────────────────────────────┘
              │
              ▼
    SOC Console (live feed, triage, reports, export)
```

---

## Features

| Category | Capability |
|---|---|
| **Detection** | URL structure, DNS (NXDOMAIN, fast-flux TTLs, SPF/DMARC), TLS certificate inspection, RDAP domain age, landing-page content, redirect chain tracing, OCR screenshot analysis |
| **Message analysis** | English and Hindi urgency/credential/threat word scoring, link extraction with defanging, display-name spoofing, Reply-To diversion |
| **SSRF protection** | Single DNS resolution → private-range check → IP pinning (`engine/netguard.js`) — prevents DNS-rebinding and SSRF on every outbound probe |
| **Sources** | Manual URL / message / screenshot, Gmail IMAP IDLE push, Android SMS forwarder companion app |
| **Console** | Live detection feed with radar, evidence panel, triage queue, 12-day chart, IOC export (defanged CSV/JSON) |
| **Security** | Strict CSP, Cloudflare Turnstile, bcrypt passwords (cost 12), server-side sessions, CSRF tokens, AES-256-GCM encryption for stored credentials, rate limiting |
| **Deployment** | Vercel serverless + Supabase PostgreSQL, auto-migrations, daily cleanup cron, Android SMS companion |

---

## Tech stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 22+, Express 5 |
| Database | PostgreSQL via Supabase (transaction-mode pooler, port 6543) |
| Auth | Server-side sessions (express-session), bcryptjs, Cloudflare Turnstile |
| Email | Nodemailer (Gmail / SMTP), ImapFlow (IMAP IDLE push) |
| OCR | Tesseract.js (WASM — no native install required) |
| Frontend | Vanilla JS, Three.js, GSAP, Lenis, Oxanium + Instrument Sans — no framework, no build step |
| Hosting | Vercel (serverless functions + CDN edge) |
| Android | Kotlin SMS companion app (Android 8+, Gradle 9) |

---

## Repository layout

```
fraudshield/
├── fraudshield-backend/        Node.js + Express backend + frontend assets
│   ├── api/index.js            Vercel serverless entry point
│   ├── app.js                  Express application factory
│   ├── server.js               Local development entry point
│   ├── vercel.json             Vercel config: rewrites, CSP headers, cron
│   ├── db.js                   Database abstraction + auto-migrations
│   ├── engine/                 Detection pipeline
│   │   ├── lexical.js          URL structure analysis
│   │   ├── probe.js            DNS, TLS, HTTP redirect chain
│   │   ├── rdap.js             Domain age via live RDAP
│   │   ├── content.js          Landing-page content analysis
│   │   ├── netguard.js         SSRF / DNS-rebinding prevention
│   │   └── index.js            Message scoring + pipeline orchestration
│   ├── integrations/gmail.js   IMAP IDLE watcher
│   ├── lib/                    Shared utilities (config, sessions, pg, etc.)
│   ├── routes/                 Express route handlers
│   │   ├── account.js          Auth: register, login, reset, profile
│   │   ├── integrations.js     Gmail + Android pairing, ingest
│   │   └── soc.js              Detections, live feed, reports, cron
│   ├── migrations/             SQL migration files (run automatically)
│   ├── scripts/                Operator CLI tools (backup, restore, rotate keys)
│   ├── rattle/                 Formally verified Rattle port of the engine
│   ├── public/                 Frontend (plain HTML + CSS + JS, no build step)
│   │   ├── index.html          Landing page (globe, 3D phone, scanner, quiz)
│   │   ├── dashboard.html      SOC overview + live radar feed
│   │   ├── analyzer.html       Manual check: URL / message / screenshot
│   │   ├── detections.html     Detection queue and triage
│   │   ├── integrations.html   Gmail + Android management
│   │   ├── css/                Design system
│   │   │   ├── ft-tech.css     Landing page styles
│   │   │   ├── ft-auth.css     Auth dialogs and support form
│   │   │   ├── ft-console.css  Signed-in page shared styles
│   │   │   ├── fs-console.css  SOC console layout
│   │   │   ├── fs-base.css     Base reset and utilities
│   │   │   └── fs-tokens.css   Design tokens (colours, type, spacing)
│   │   └── js/                 Frontend scripts
│   │       ├── core.js         Auth, API helpers, FS.esc / FS.defang
│   │       ├── ft-console.js   Shared console utilities (FTC)
│   │       ├── ft-page.js      Landing page interactions
│   │       ├── landing.js      Landing page auth wiring
│   │       ├── dashboard.js    Dashboard + radar + live feed
│   │       ├── analyzer.js     Manual analysis tool
│   │       └── report.js       Result display and evidence panels
│   └── tests/                  Node built-in test runner (160 tests)
├── android-companion/          Kotlin SMS forwarder (Android 8+)
├── deploy/                     Self-hosting configs (nginx, systemd)
├── docs/                       Security and architecture documents
│   ├── SECURITY.md             Vulnerability disclosure policy
│   ├── SECURITY_AUDIT.md       Full code security audit
│   ├── THREAT_MODEL.md         STRIDE threat model
│   ├── SECURE_DEPLOYMENT.md    Production deployment checklist
│   └── INCIDENT_RESPONSE.md    Incident response runbook
└── .github/                    CI/CD workflows, issue templates, Dependabot
```

---

## Quick start (local development)

### Prerequisites

- Node.js 22 or later
- A PostgreSQL database — [Supabase free tier](https://supabase.com) works out of the box

```bash
git clone https://github.com/deepmaha2006/fraudshield.git
cd fraudshield/fraudshield-backend
npm install
cp .env.example .env        # fill in the values (see table below)
npm start
```

Open **http://localhost:3000**, create an account, sign in.
The database schema is created and migrated automatically on first start.

### Generate required secrets

```bash
# DATA_ENCRYPTION_KEY — 64 hex chars (32 random bytes)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# SESSION_SECRET — 64 hex chars
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> **Never change `DATA_ENCRYPTION_KEY` after connecting Gmail.** Stored Gmail App Passwords are encrypted with it. If you rotate this key, reconnect Gmail.

---

## Environment variables

Copy `.env.example`, fill in the values, then validate without printing them:

```bash
npm run check:config
```

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Recommended | `postgres://…` Supabase connection string — use port **6543** for serverless |
| `DATABASE_SCHEMA` | No | PostgreSQL schema name (default: `fraudshield`) |
| `DATA_ENCRYPTION_KEY` | **Yes** | 64 hex chars — encrypts stored Gmail App Passwords |
| `SESSION_SECRET` | **Yes** | 64+ char random string — signs session cookies |
| `PUBLIC_BASE_URL` | Production | `https://your-domain.com` — no trailing slash; used in email links and origin guard |
| `TURNSTILE_SITE_KEY` | Production | Cloudflare Turnstile site key |
| `TURNSTILE_SECRET_KEY` | Production | Cloudflare Turnstile secret key |
| `EMAIL_USER` | Recommended | Gmail address for outbound alerts |
| `EMAIL_APP_PASSWORD` | Recommended | Gmail App Password (not the account password) |
| `CRON_SECRET` | Production | Bearer token Vercel sends automatically to `/api/cron` daily |
| `TRUST_PROXY` | Production | `1` on Vercel and other reverse proxies |

Full reference and defaults: [`fraudshield-backend/.env.example`](fraudshield-backend/.env.example)

---

## Detection engine

```
engine/
├── lexical.js    URL structure — raw/decimal/hex IP hosts, "@" userinfo trick,
│                 punycode + mixed-script homographs, brand in subdomain
│                 (paypal.com.evil.xyz), deep subdomains, plain HTTP, .apk/.exe
├── probe.js      DNS · TLS certificate (chain, host match, age, OV) ·
│                 HTTP redirect chain hop-by-hop (cross-domain, HTTPS→HTTP)
├── rdap.js       Live RDAP to the authoritative registry (IANA bootstrap) —
│                 domain age, registry holds, unregistered domains
├── content.js    Landing-page behaviour — password/card/OTP/Aadhaar/PAN fields,
│                 cross-domain form posts, brand cloning, obfuscated JS, iframes
├── netguard.js   SSRF / DNS-rebinding prevention — private range blocklist,
│                 single resolution, IP pinning
└── index.js      Message scoring (English + Hindi), pipeline orchestration,
                  screenshot OCR, scoring model (noisy-OR + trust offset)
```

---

## Deploying to Vercel + Supabase

### One-time Vercel setup

1. **Push** this repo to GitHub (fork or your own account)
2. **Create a Supabase project** — copy the connection string (port **6543**, not 5432)
3. **Import to Vercel** → set **Root Directory** to `fraudshield-backend`
4. **Add environment variables** in Vercel → Settings → Environment Variables (all required ones from the table above)
5. **Redeploy** after adding variables — new env vars only reach new deployments

The `fraudshield-backend/vercel.json` configures all API rewrites, the daily cron, CSP headers and security headers automatically. No manual configuration beyond the env vars is needed.

### Cloudflare Turnstile

Add your production domain to the widget's hostname list at [dash.cloudflare.com](https://dash.cloudflare.com) → Turnstile → your widget → Hostnames.

### Why port 6543?

Vercel Fluid Compute can run many concurrent function instances. Supabase's **session-mode pooler (port 5432)** allows ~15 total connections — exhausted immediately on a typical page load. The **transaction-mode pooler (port 6543)** supports hundreds of concurrent connections and is required for serverless deployments.

---

## Connecting Gmail (real-time inbox monitoring)

1. Google Account → **Security** → enable 2-Step Verification
2. Create an App Password: <https://myaccount.google.com/apppasswords>
3. Console → **Integrations** → Gmail inbox → enter address + App Password

The server holds an IMAP IDLE connection; Gmail pushes each new message instantly. The latest 5 messages are analysed on first connect. Malicious mail gets the Gmail label **FraudShield/Threat**. The connection reconnects automatically with exponential back-off.

---

## Connecting an Android phone (real-time SMS)

1. Console → **Integrations** → Android SMS → **Pair device** — copy the server URL and device token (shown once)
2. Open `android-companion/` in Android Studio → run on your device
3. In the app: paste the URL + token → **Save**, grant permissions, tap **Test**

Every incoming SMS is posted to `POST /api/ingest/sms`, analysed live and displayed in the console feed with a notification for scams.

```http
POST /api/ingest/sms
Authorization: Device <token>
Content-Type: application/json

{ "sender": "VM-BANK", "body": "Your OTP is 123456" }
```

---

## Development

```bash
cd fraudshield-backend

npm test                    # 160 security + functional tests (temporary DB, no real mail)
npx eslint . --max-warnings 0   # 0 errors, 0 warnings (includes security rules)
npm run check:config        # validate config without printing secret values
npm audit --audit-level=high    # dependency vulnerability check
```

### Running tests

Tests use Node's built-in test runner with no external test framework. They spin up a real Express app with an in-memory SQLite-compatible layer — no live database or mail server needed.

```bash
# Run a single test file
node --test tests/engine.test.js

# Run with coverage
node --experimental-test-coverage --test
```

### Linting

ESLint is configured with `eslint-plugin-security`. Key rules enforced:
- No `eval`, `new Function`, implied eval or script URLs
- No `unsafe-inline` on CSP (`vercel.json`)
- All user-controlled output must go through `FS.esc()` / `FS.defang()`

---

## Security

### Hardening summary

| Control | Implementation |
|---|---|
| **SSRF prevention** | Private-IP blocklist + single DNS resolution + connection pinning (`engine/netguard.js`) |
| **CSP** | Strict policy in `vercel.json`; no `unsafe-inline` scripts; Turnstile iframe explicitly allowed |
| **Authentication** | bcrypt passwords (cost 12), server-side sessions, CSRF tokens, Cloudflare Turnstile on all auth forms |
| **Secret storage** | Gmail App Passwords encrypted at rest with AES-256-GCM (`DATA_ENCRYPTION_KEY`) |
| **SQL injection** | Parameterised queries throughout; no string concatenation into SQL |
| **XSS** | `FS.esc()` on all user-controlled output; IOCs always defanged (`FS.defang()`); scanned links never rendered clickable |
| **Rate limiting** | Per-IP and per-account limits on login, registration, password reset |
| **Dependencies** | 0 known vulnerabilities; Dependabot weekly security PRs; `npm audit` in CI |
| **Headers** | HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy (via `vercel.json`) |

### Reporting a vulnerability

**Do not open a public issue.**
Use GitHub's private [security advisory form](../../security/advisories/new).
See [`.github/SECURITY.md`](.github/SECURITY.md) and [`docs/SECURITY.md`](docs/SECURITY.md) for the full disclosure policy.

---

## API reference

All endpoints under `/api/` require a valid session cookie unless noted.

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/register` | Turnstile | Create account |
| `POST` | `/api/login` | Turnstile | Sign in |
| `POST` | `/api/logout` | Session | Sign out |
| `POST` | `/api/password-reset/request` | Turnstile | Send reset email |
| `POST` | `/api/password-reset/confirm` | Token | Set new password |
| `GET` | `/api/session` | — | Current session info (401 if signed out) |
| `GET` | `/api/app-config` | — | Public config (Turnstile site key, registration flag) |
| `POST` | `/api/analyse` | Session | Analyse a URL, message or screenshot |
| `GET` | `/api/detections` | Session | List detections (paginated, filtered) |
| `GET` | `/api/live` | Session | Server-Sent Events live feed |
| `POST` | `/api/ingest/sms` | Device token | Receive SMS from Android companion |
| `GET` | `/api/cron` | CRON_SECRET | Daily maintenance (Vercel Cron) |
| `GET` | `/healthz` | — | Health check (no DB) |
| `GET` | `/readyz` | — | Readiness check (requires DB) |

---

## Security and operations documents

| Document | Contents |
|---|---|
| [`.github/SECURITY.md`](.github/SECURITY.md) | Vulnerability disclosure policy and response SLA |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Extended security policy |
| [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) | Full code security audit findings |
| [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) | STRIDE threat model |
| [`docs/SECURE_DEPLOYMENT.md`](docs/SECURE_DEPLOYMENT.md) | Production deployment checklist |
| [`docs/INCIDENT_RESPONSE.md`](docs/INCIDENT_RESPONSE.md) | Incident response runbook |
| [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md) | Dependency SBOM and audit history |
| [`docs/PRODUCTION_READINESS_REPORT.md`](docs/PRODUCTION_READINESS_REPORT.md) | Pre-launch readiness checklist |

---

## Known limitations

- **Login lockout counters are in-process memory.** Each Vercel function instance counts separately; a distributed attacker can exceed the limit. Fix: move counters to PostgreSQL or Upstash Redis.
- **Gmail monitoring runs once daily on Vercel Hobby cron** while the console is closed. Vercel Pro enables minute-level cron schedules.
- **Support tickets are saved but not forwarded.** Add an email notification to `routes/account.js` → `POST /api/support`.

---

## Contributing

1. Fork → feature branch → pull request against `main`
2. All PRs require CI to pass: `npm audit`, ESLint (0 warnings), 160 tests
3. Keep plain HTML/CSS/JS — no React, no build step, no new libraries without discussion
4. All user-controlled output must go through `FS.esc()` / `FS.defang()`; no inline scripts; no raw SQL string concatenation
5. See [`.github/SECURITY.md`](.github/SECURITY.md) for vulnerability reports

---

## License

ISC © 2026 [deepmaha2006](https://github.com/deepmaha2006)
