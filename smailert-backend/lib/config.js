// lib/config.js — single source of configuration, validated at startup.
// Production fails closed: missing or unsafe settings stop the process.

require('dotenv').config({ quiet: true, path: process.env.DOTENV_PATH || require('path').join(__dirname, '..', '.env') });

const env = process.env;

// nosemgrep: ajinabraham.njsscan.dos.regex_dos.regex_dos -- reviewed: anchored alternation on an env value
const bool = (v, dflt) => v === undefined || v === '' ? dflt : /^(1|true|yes|on)$/i.test(v);
const int = (v, dflt, min, max) => {
    const n = v === undefined || v === '' ? dflt : Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw new Error(`expected integer ${min}-${max}, got "${v}"`);
    return n;
};

function load() {
    // Re-read on every call so reload() in tests can override NODE_ENV.
    const NODE_ENV = env.NODE_ENV || 'development';
    const isProd = NODE_ENV === 'production';
    const isTest = NODE_ENV === 'test';

    const errors = [];
    const warnings = [];
    const check = (name, fn) => { try { return fn(); } catch (e) { errors.push(`${name}: ${e.message}`); return undefined; } };

    const mailDefault = isTest ? 'memory' : (env.EMAIL_USER && env.EMAIL_APP_PASSWORD ? 'gmail' : env.SMTP_HOST ? 'smtp' : 'disabled');
    const cfg = {
        env: NODE_ENV,
        isProd,
        isTest,
        port: check('PORT', () => int(env.PORT, 3000, 0, 65535)),
        // Production sits behind a TLS reverse proxy, so bind to loopback unless told otherwise.
        host: env.HOST || (isProd ? '127.0.0.1' : '0.0.0.0'),
        dbFile: env.DB_FILE || 'smailert.db',
        // Cloudflare D1 through the Worker in ../cloudflare. When set, DB_FILE is ignored.
        d1Url: (env.D1_URL || '').trim().replace(/\/$/, ''),
        d1Secret: (env.D1_SECRET || '').trim(),
        // Serverless hosts (Vercel sets VERCEL=1): many short-lived instances, no work after the response,
        // no long-running background tasks.
        serverless: bool(env.SERVERLESS, Boolean(env.VERCEL)),
        // Bearer token for the scheduled-maintenance endpoint (/api/cron). Vercel Cron sends it automatically.
        cronSecret: env.CRON_SECRET || '',
        // User uploads live outside the code tree and outside public/ (read-only images, writable data dir).
        uploadDir: require('path').resolve(__dirname, '..', env.UPLOAD_DIR || 'data/uploads'),
        dataKey: env.DATA_ENCRYPTION_KEY || '',
        publicBaseUrl: (env.PUBLIC_BASE_URL || '').replace(/\/$/, ''),
        // A hop count ("1") for platform load balancers with changing addresses, or proxy IPs / names.
        trustProxy: /^\d+$/.test(env.TRUST_PROXY || '') ? Number(env.TRUST_PROXY) : env.TRUST_PROXY || (isProd ? '' : 'loopback'),
        cookieSecure: bool(env.COOKIE_SECURE, isProd),
        sessionTtlHours: check('SESSION_TTL_HOURS', () => int(env.SESSION_TTL_HOURS, 12, 1, 168)),
        sessionIdleMinutes: check('SESSION_IDLE_MINUTES', () => int(env.SESSION_IDLE_MINUTES, 120, 5, 1440)),
        allowRegistration: bool(env.ALLOW_REGISTRATION, true),
        retentionDays: check('DETECTION_RETENTION_DAYS', () => int(env.DETECTION_RETENTION_DAYS, 180, 1, 3650)),
        // Multiplier for per-IP limits only (per-account / per-e-mail limits never scale).
        // Lets a deployment behind carrier-grade NAT raise them; tests raise it because every client is 127.0.0.1.
        rateLimitScale: check('RATE_LIMIT_SCALE', () => int(env.RATE_LIMIT_SCALE, 1, 1, 1000)),
        mail: {
            transport: env.MAIL_TRANSPORT || mailDefault,
            from: env.MAIL_FROM || env.EMAIL_USER || '',
            gmailUser: env.EMAIL_USER || '',
            gmailPass: env.EMAIL_APP_PASSWORD || '',
            smtpHost: env.SMTP_HOST || '',
            smtpPort: check('SMTP_PORT', () => int(env.SMTP_PORT, 465, 1, 65535)),
            smtpUser: env.SMTP_USER || '',
            smtpPass: env.SMTP_PASS || '',
        },
        logLevel: env.LOG_LEVEL || (isTest ? 'silent' : 'info'),
        turnstileSiteKey: env.TURNSTILE_SITE_KEY || '',
        turnstileSecretKey: env.TURNSTILE_SECRET_KEY || '',
        // Sign-in with another account. A button appears only when all keys of its provider are set.
        social: {
            google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { id: env.GOOGLE_CLIENT_ID.trim(), secret: env.GOOGLE_CLIENT_SECRET.trim() } : null,
            github: env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET ? { id: env.GITHUB_CLIENT_ID.trim(), secret: env.GITHUB_CLIENT_SECRET.trim() } : null,
            apple: env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY
                ? { id: env.APPLE_CLIENT_ID.trim(), team: env.APPLE_TEAM_ID.trim(), keyId: env.APPLE_KEY_ID.trim(), key: env.APPLE_PRIVATE_KEY.replace(/\\n/g, '\n').trim() } : null,
        },
    };

    // ---- preview deployment isolation (Vercel sets VERCEL_ENV=preview for PR/branch previews)
    // Preview builds must never connect to the production database: a preview user can overwrite
    // or leak production data. Set PREVIEW_D1_URL in Vercel dashboard scoped to Preview
    // environments, or set ALLOW_PREVIEW_PRODUCTION_DB=true to acknowledge the risk explicitly.
    const vercelEnvValue = env.VERCEL_ENV || '';
    if (vercelEnvValue === 'preview') {
        if (env.PREVIEW_D1_URL) {
            cfg.d1Url = env.PREVIEW_D1_URL.trim().replace(/\/$/, '');
            cfg.d1Secret = (env.PREVIEW_D1_SECRET || '').trim();
        } else if (!bool(env.ALLOW_PREVIEW_PRODUCTION_DB, false)) {
            errors.push(
                'VERCEL_ENV=preview detected but PREVIEW_D1_URL is not set. ' +
                'Preview deployments must use a separate database to avoid modifying production data. ' +
                'Set PREVIEW_D1_URL in the Vercel dashboard (scoped to Preview environments only), ' +
                'or set ALLOW_PREVIEW_PRODUCTION_DB=true to acknowledge the risk.'
            );
        } else {
            warnings.push('ALLOW_PREVIEW_PRODUCTION_DB=true: preview deployments are using the same database as production.');
        }
    }

    // ---- always required
    if (!/^[0-9a-f]{64}$/i.test(cfg.dataKey)) errors.push('DATA_ENCRYPTION_KEY must be 64 hex characters (32 random bytes).');
    else if (/^(.)\1+$/.test(cfg.dataKey) || /^(0123456789abcdef)+$/i.test(cfg.dataKey)) errors.push('DATA_ENCRYPTION_KEY is a placeholder value; generate a random key.');
    if (cfg.d1Url && !/^https:\/\/[^\s/]+$/i.test(cfg.d1Url) && !(!isProd && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(cfg.d1Url))) errors.push('D1_URL must be the https:// address of the database Worker.');
    if (cfg.d1Url && cfg.d1Secret.length < 32) errors.push('D1_SECRET must have at least 32 characters.');
    if (cfg.serverless && isProd && !cfg.d1Url) errors.push('D1_URL and D1_SECRET are missing. This host keeps no files, so the database must be Cloudflare D1.');
    if (env.DATABASE_URL && !isTest) warnings.push('DATABASE_URL is no longer used and can be removed.');
    for (const [name, keys] of Object.entries({ google: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'], github: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'], apple: ['APPLE_CLIENT_ID', 'APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY'] })) {
        const missing = keys.filter(k => !env[k]);
        if (missing.length && missing.length < keys.length) warnings.push(`Sign-in with ${name} is off: ${missing.join(', ')} missing.`);
    }
    if (!['gmail', 'smtp', 'memory', 'disabled'].includes(cfg.mail.transport)) errors.push('MAIL_TRANSPORT must be gmail, smtp, memory or disabled.');
    if (cfg.mail.transport === 'gmail' && !(cfg.mail.gmailUser && cfg.mail.gmailPass)) errors.push('MAIL_TRANSPORT=gmail needs EMAIL_USER and EMAIL_APP_PASSWORD.');
    if (cfg.mail.transport === 'smtp' && !(cfg.mail.smtpHost && cfg.mail.from)) errors.push('MAIL_TRANSPORT=smtp needs SMTP_HOST and MAIL_FROM.');

    // ---- production only (fail closed)
    // ALLOW_MINIMAL_START=true skips mail and CAPTCHA checks for initial deploy only.
    // Remove this env var and add real SMTP + Turnstile credentials before going public.
    const minimalStart = isProd && Boolean(env.ALLOW_MINIMAL_START);
    if (isProd) {
        if (!/^https:\/\/[^/]+$/i.test(cfg.publicBaseUrl)) errors.push('PUBLIC_BASE_URL must be the https:// origin users reach the console on.');
        if (!cfg.cookieSecure) errors.push('COOKIE_SECURE must not be disabled in production.');
        if (!cfg.trustProxy) errors.push('TRUST_PROXY must name the reverse proxy (e.g. "loopback" or its IP); refusing to guess.');
        if (cfg.trustProxy === 'true' || cfg.trustProxy === '*') errors.push('TRUST_PROXY must not trust every hop.');
        if (cfg.mail.transport === 'memory') errors.push('MAIL_TRANSPORT=memory is for tests only.');
        if (!minimalStart && cfg.mail.transport === 'disabled') errors.push('MAIL_TRANSPORT must be configured in production (gmail or smtp); password reset and alert e-mails require a working transport.');
        if (!minimalStart && (!cfg.turnstileSiteKey || !cfg.turnstileSecretKey)) errors.push('TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are required in production (CAPTCHA cannot be skipped).');
    } else if (cfg.mail.transport === 'disabled') {
        warnings.push('No mail transport configured: alert and password-reset e-mails are disabled.');
    }
    for (const legacy of ['JWT_SECRET', 'SESSION_SECRET']) {
        if (env[legacy] && !isTest) warnings.push(`${legacy} is no longer used (sessions are server-side) and can be removed from .env.`);
    }

    return { cfg, errors, warnings };
}

const { cfg, errors, warnings } = load();
module.exports = cfg;
module.exports.validation = { errors, warnings };
module.exports.reload = load; // used by tests
