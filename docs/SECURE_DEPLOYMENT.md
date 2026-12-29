# Smailert: running it safely

| Part | Where | What it does |
|---|---|---|
| Website and API | Vercel, project `smailert-detects`, root directory `smailert-backend` | Pages, sign-in, detection engine, scheduled jobs |
| Database | Cloudflare D1, database `smailert` | All data |
| Database door | Cloudflare Worker `smailert-db` (`cloudflare/`) | Runs SQL for the website only, checked by `D1_SECRET` |
| Android app | GitHub releases | `Smailert.apk` |

## Settings

All settings are environment variables in Vercel, Settings, Environment Variables. `smailert-backend/.env.example` lists them all. Check them with `npm run check:config`; it prints names, never values. In production the server refuses to start when one of these is wrong:

| Variable | Requirement |
|---|---|
| `D1_URL` | `https://` address of the Worker |
| `D1_SECRET` | At least 32 characters, the same value as the Worker's secret |
| `DATA_ENCRYPTION_KEY` | 64 hex characters from a random generator |
| `PUBLIC_BASE_URL` | `https://smailert-detects.vercel.app` |
| `TRUST_PROXY` | `1` on Vercel |
| `MAIL_TRANSPORT` | `gmail` or `smtp` with its own settings |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | From the Turnstile widget. Its hostname list must contain the site |

Set `PREVIEW_D1_URL` and `PREVIEW_D1_SECRET` (scope: Preview) to a second Worker and database if you use preview deployments. Without them a preview refuses to touch the database.

## The first setup of the database

```bash
cd cloudflare
npx wrangler login
npx wrangler d1 create smailert --location apac   # put the printed id into wrangler.jsonc
npx wrangler deploy                               # prints the address for D1_URL
npx wrangler secret put D1_SECRET                 # the value is asked for, not shown
```

The website creates and updates the tables by itself at the first request. To do it by hand, run `npm run migrate` in `smailert-backend` with `D1_URL` and `D1_SECRET` set.

## Limits of Cloudflare's free plan

100,000 rows written and 5 million rows read a day, 500 MB per database. After a daily limit is reached, the site answers "The service is busy" until midnight UTC. Look at D1, `smailert`, Metrics in the Cloudflare dashboard. The nightly list of scam sites writes 512 rows.

## Backup and restore

- **Undo a mistake:** D1 Time Travel keeps the last 7 days on the free plan (30 on the paid plan). `npx wrangler d1 time-travel info smailert`, then `npx wrangler d1 time-travel restore smailert --timestamp=<time>`. A restore replaces the whole database.
- **Own copy, once a week:** `npx wrangler d1 export smailert --remote --output smailert-<date>.sql`. The file holds personal data: keep it encrypted, outside the repository.

## Changes to the tables

Add a new step at the end of `MIGRATIONS` in `db.js` and raise `lib/schema.js`. Never edit a released step. The statements of a step run as one batch of at most 49. Steps only go forward: to go back, restore the database to a time before the release and deploy the old code.

## Changing secrets

| Secret | How | Effect |
|---|---|---|
| `D1_SECRET` | `npx wrangler secret put D1_SECRET`, the same value in Vercel, redeploy | The site is down between the two steps |
| `DATA_ENCRYPTION_KEY` | `node scripts/rotate-encryption-key.js`, then the new value in Vercel, redeploy | None. Without the script every user must connect Gmail again |
| `EMAIL_APP_PASSWORD`, `SMTP_PASS` | New one at the provider, then Vercel, redeploy, remove the old one | None |
| `CRON_SECRET` | Vercel and the GitHub Actions secret of the same name | Jobs fail until both match |
| All sessions | `npx wrangler d1 execute smailert --remote --command "UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE revoked_at IS NULL"` | Everyone signs in again |

## Before a release

- [ ] CI is green on the commit.
- [ ] `/healthz` and `/readyz` answer, sign-in works, a check of a link works.
- [ ] A copy of the database from today exists.
- [ ] The `Smailert.apk` link on the site downloads the newest version.
