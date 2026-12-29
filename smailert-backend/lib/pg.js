// lib/pg.js — PostgreSQL (e.g. Supabase) backend for db.js.
//
// The application's SQL is written for SQLite; translate() rewrites the few
// SQLite-only constructs it uses so the same statements run on PostgreSQL:
//   ? placeholders → $1..$n          strftime(…'now') → UTC ISO-8601 text
//   IS NOT ?       → IS DISTINCT FROM  LIKE → ILIKE (SQLite LIKE is case-insensitive)
//   INSERT into a table with an id column → … RETURNING id (for lastID)
//
// Table names are schema-qualified in the SQL itself instead of relying on a session-level
// search_path: a transaction-mode pooler (needed on serverless hosts) shares connections
// between clients, so session settings do not survive from one statement to the next.
//
// Tables live in their own schema (not `public`), so Supabase's auto-generated
// Data API (PostgREST + the public anon key) cannot reach them.

const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');
const { log } = require('./logger');

const NOW_SQLITE = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const NOW = `to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const ID_TABLES = new Set(['users', 'user_credentials', 'identity_verifications', 'support_tickets', 'detections',
    'devices', 'sessions', 'password_resets', 'email_verifications', 'device_pair_codes']);

// COUNT/SUM return int8 and AVG numeric, which node-postgres yields as strings; SQLite yields numbers.
const PARSERS = { 20: Number, 1700: Number };
const getTypeParser = (oid, format) => PARSERS[oid] || types.getTypeParser(oid, format);

let SCHEMA = 'fraudshield'; // set from config.dbSchema (validated identifier) by createPool

/**
 * Supabase's shared pooler listens twice on the same host with the same credentials:
 * 5432 = session mode (one database connection per client, 15 in total on the default size)
 * 6543 = transaction mode (connections are shared). Serverless instances exhaust session mode
 * ("EMAXCONNSESSION max clients reached"), so they always use the transaction port.
 */
function poolerPort(url, serverless) {
    const port = Number(url.port) || 5432;
    return serverless && port === 5432 && url.hostname.endsWith('.pooler.supabase.com') ? 6543 : port;
}

function createPool(config) {
    SCHEMA = config.dbSchema;
    const u = new URL(config.dbUrl);
    // Log DB host at startup so the Vercel Function log shows which region we are connecting to.
    // Supabase pooler hostnames look like: aws-0-ap-south-1.pooler.supabase.com
    // Vercel function region for this project is bom1 (Mumbai = ap-south-1).
    // If the Supabase region does NOT contain "ap-south-1", move the project in
    // the Supabase dashboard (Settings → General → Region) to ap-south-1 and
    // regenerate the connection string — this reduces round-trip latency from ~100 ms to ~5 ms.
    process.stderr.write(`[db] connecting to ${u.hostname} (Vercel region: ${process.env.VERCEL_REGION || 'local'})\n`);
    const local = ['localhost', '127.0.0.1', '::1'].includes(u.hostname);
    // Verified TLS. Supabase signs its database certificates with its own root CA (bundled);
    // DATABASE_CA_FILE points at another provider's CA.
    const caFile = config.dbCaFile || path.join(__dirname, '..', 'certs', 'supabase-ca.crt');
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- operator-supplied config path
    let sslCa; try { sslCa = fs.readFileSync(caFile, 'utf8'); } catch { /* absent: use OS trust store (works for pooler URLs) */ }
    const pool = new Pool({
        host: u.hostname,
        port: poolerPort(u, config.serverless),
        user: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password),
        database: decodeURIComponent(u.pathname.slice(1)) || 'postgres',
        ssl: local ? false : (sslCa ? { ca: sslCa, rejectUnauthorized: true } : { rejectUnauthorized: true }),
        max: config.dbPoolSize,
        idleTimeoutMillis: config.serverless ? 5000 : 30000,
        connectionTimeoutMillis: config.serverless ? 5000 : 10000,
        types: { getTypeParser },
    });
    pool.on('error', () => { /* idle connection dropped by the server; the pool replaces it */ });
    return pool;
}

// Failures to obtain a connection. The statement has not run yet, so trying again is safe.
const CONNECT_CODES = new Set(['53300', '57P03', '08001', '08004', '08006', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'EPIPE']);
const isConnectError = err => CONNECT_CODES.has(err.code) || /max clients|max client conn|too many (clients|connections)|connection timeout|Connection terminated/i.test(err.message);

/** Take a pooled connection; a momentarily full pooler is retried before the request fails with 503. */
async function connect(pool, delays = [150, 500, 1200]) {
    const giveUpAt = Date.now() + 8000;
    for (let i = 0; ; i++) {
        try { return await pool.connect(); } catch (err) {
            if (!isConnectError(err)) throw err;
            if (i >= delays.length || Date.now() > giveUpAt) throw Object.assign(new Error('The service is busy. Please try again in a few seconds.'), { status: 503, expose: true, cause: err });
            await new Promise(r => setTimeout(r, delays[i]));
        }
    }
}

/** Replace ? with $n outside quoted literals (standard SQL quoting: no backslash escapes). */
function numberPlaceholders(sql) {
    let out = '';
    let n = 0;
    let quote = null;
    for (const ch of sql) {
        if (quote) { if (ch === quote) quote = null; out += ch; continue; }
        if (ch === "'" || ch === '"') { quote = ch; out += ch; continue; }
        out += ch === '?' ? `$${++n}` : ch;
    }
    return out;
}

const TABLES = [...ID_TABLES, 'schema_meta', 'gmail_accounts', 'gmail_seen', 'blocked_hosts', 'feed_runs', 'user_hosts', 'avatars'].join('|');
// eslint-disable-next-line security/detect-non-literal-regexp -- built from the constant table list above
const TABLE_REF = new RegExp(`\\b(FROM|JOIN|INTO|UPDATE|REFERENCES|ON|TABLE(?:\\s+IF(?:\\s+NOT)?\\s+EXISTS)?)(\\s+)(${TABLES})\\b(?!\\s*\\.)`, 'gi');

const cache = new Map();
function translate(sql) {
    let hit = cache.get(sql);
    if (hit) return hit;
    let text = numberPlaceholders(sql)
        .split(NOW_SQLITE).join(NOW)
        .replace(/\bIS NOT (\$\d+)/g, 'IS DISTINCT FROM $1')
        .replace(/\bLIKE\b/g, 'ILIKE');
    const table = /^\s*INSERT\s+INTO\s+(\w+)/i.exec(text)?.[1]?.toLowerCase();
    const returnsId = ID_TABLES.has(table) && !/\bRETURNING\b/i.test(text);
    if (returnsId) text += ' RETURNING id';
    text = text.replace(TABLE_REF, (m, kw, sp, name) => `${kw}${sp}${SCHEMA}.${name}`);
    hit = { text, returnsId };
    if (cache.size < 1000) cache.set(sql, hit);
    return hit;
}

/**
 * Where the application's tables are and which version they have (0 = none yet).
 * An older deployment whose pooler ignored search_path will have created them in `public`;
 * keep using those rather than silently starting an empty database next to them.
 */
async function locate(db) {
    const { rows: [r] } = await db.query('SELECT to_regclass($1) IS NOT NULL AS own, to_regclass($2) IS NOT NULL AND to_regclass($3) IS NOT NULL AS legacy',
        [`${SCHEMA}.schema_meta`, 'public.schema_meta', 'public.user_credentials']);
    if (!r.own && r.legacy) {
        SCHEMA = 'public';
        cache.clear();
        // Supabase's Data API serves `public`; the tables should be moved to their own schema.
        log.error('db.tables_in_public_schema', { message: 'Application tables are in the public schema. Run scripts/check-supabase.js.' });
    }
    if (!r.own && !r.legacy) return { schema: SCHEMA, version: 0 };
    const { rows: [m] } = await db.query(`SELECT version FROM ${SCHEMA}.schema_meta WHERE id = 1`);
    return { schema: SCHEMA, version: m ? m.version : 0 };
}

async function prepareSchema(pool) {
    if (SCHEMA === 'public') return;
    await pool.query(`CREATE SCHEMA IF NOT EXISTS ${SCHEMA}`);
    // Supabase API roles must never reach application data, even if the schema is exposed later.
    await pool.query(`REVOKE ALL ON SCHEMA ${SCHEMA} FROM PUBLIC`);
    for (const role of ['anon', 'authenticated']) {
        const exists = await pool.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role]);
        if (exists.rowCount) await pool.query(`REVOKE ALL ON SCHEMA ${SCHEMA} FROM ${role}`);
    }
}

const ID = 'id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY';
const TS = `TEXT NOT NULL DEFAULT ${NOW}`;

// Same steps as db.js MIGRATIONS, in PostgreSQL DDL. Append-only; keep both lists in step.
const MIGRATIONS = [
    async run => {
        await run(`CREATE TABLE IF NOT EXISTS users (
            ${ID},
            full_name VARCHAR(255) NOT NULL,
            email VARCHAR(255) NOT NULL UNIQUE,
            phone_number VARCHAR(20),
            created_at ${TS},
            updated_at ${TS},
            avatar_url VARCHAR(255),
            email_high_risk_enabled INTEGER NOT NULL DEFAULT 1,
            email_weekly_summary_enabled INTEGER NOT NULL DEFAULT 1,
            total_scans INTEGER NOT NULL DEFAULT 0,
            threats_neutralized INTEGER NOT NULL DEFAULT 0,
            community_reports INTEGER NOT NULL DEFAULT 0
        )`);
        await run(`CREATE TABLE IF NOT EXISTS user_credentials (
            ${ID},
            user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
            password_hash VARCHAR(255) NOT NULL,
            created_at ${TS},
            updated_at ${TS}
        )`);
        await run(`CREATE TABLE IF NOT EXISTS identity_verifications (
            ${ID},
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            document_type TEXT NOT NULL CHECK(document_type IN ('Aadhaar', 'PAN', 'DL', 'Passport')),
            document_number_hash VARCHAR(255) NOT NULL,
            full_name_on_doc VARCHAR(255) NOT NULL,
            dob_on_doc TEXT NOT NULL,
            verification_status TEXT NOT NULL DEFAULT 'Pending' CHECK(verification_status IN ('Pending', 'Approved', 'Rejected')),
            created_at ${TS}
        )`);
        await run(`CREATE TABLE IF NOT EXISTS support_tickets (
            ${ID},
            user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            name VARCHAR(255) NOT NULL,
            email VARCHAR(255) NOT NULL,
            phone_number VARCHAR(20),
            issue_description TEXT NOT NULL,
            ticket_status TEXT NOT NULL DEFAULT 'Open' CHECK(ticket_status IN ('Open', 'In Progress', 'Closed')),
            created_at ${TS}
        )`);
        await run(`CREATE TABLE IF NOT EXISTS detections (
            ${ID},
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            source TEXT NOT NULL CHECK(source IN ('manual', 'screenshot', 'gmail', 'sms')),
            kind TEXT NOT NULL CHECK(kind IN ('url', 'message')),
            sender TEXT,
            subject TEXT,
            target TEXT NOT NULL,
            risk INTEGER NOT NULL,
            verdict TEXT NOT NULL CHECK(verdict IN ('legit', 'suspicious', 'malicious')),
            confidence INTEGER,
            summary TEXT,
            report TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'acknowledged', 'resolved', 'false_positive')),
            created_at ${TS}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_detections_user_time ON detections(user_id, created_at DESC)');
        await run(`CREATE TABLE IF NOT EXISTS gmail_accounts (
            user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            email TEXT NOT NULL,
            secret TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'connecting',
            last_error TEXT,
            last_uid BIGINT,
            uid_validity TEXT,
            messages_scanned INTEGER NOT NULL DEFAULT 0,
            last_event_at TEXT,
            created_at ${TS}
        )`);
        await run(`CREATE TABLE IF NOT EXISTS devices (
            ${ID},
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            platform TEXT NOT NULL DEFAULT 'android',
            token_hash TEXT NOT NULL UNIQUE,
            messages_received INTEGER NOT NULL DEFAULT 0,
            last_seen_at TEXT,
            created_at ${TS}
        )`);
    },
    async run => {
        await run(`CREATE TABLE IF NOT EXISTS sessions (
            ${ID},
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL UNIQUE,
            csrf_token TEXT NOT NULL,
            created_at ${TS},
            last_seen_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            revoked_at TEXT,
            ip TEXT,
            user_agent TEXT
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)');
        await run(`CREATE TABLE IF NOT EXISTS password_resets (
            ${ID},
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at TEXT NOT NULL,
            used_at TEXT,
            created_at ${TS}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id)');
    },
    async run => {
        await run('ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TEXT');
        await run(`CREATE TABLE IF NOT EXISTS email_verifications (
            ${ID},
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at TEXT NOT NULL,
            used_at TEXT,
            created_at ${TS}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id)');
    },
    async run => {
        await run(`CREATE TABLE IF NOT EXISTS avatars (
            name TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            mime TEXT NOT NULL,
            data BYTEA NOT NULL,
            created_at ${TS}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_avatars_user ON avatars(user_id)');
    },
    async run => {
        await run(`CREATE TABLE IF NOT EXISTS device_pair_codes (
            ${ID},
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            code_hash TEXT NOT NULL UNIQUE,
            expires_at TEXT NOT NULL,
            used_at TEXT,
            created_at ${TS}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_pair_codes_user ON device_pair_codes(user_id)');
    },

    // 6: Gmail beyond the first few inbox messages: which tabs to check, how far back to go,
    //    and which messages are done (Gmail's own ID, the same in every folder).
    async run => {
        await run("ALTER TABLE gmail_accounts ADD COLUMN categories TEXT NOT NULL DEFAULT 'primary,social,promotions,updates,forums'");
        await run('ALTER TABLE gmail_accounts ADD COLUMN mailbox TEXT');
        await run('ALTER TABLE gmail_accounts ADD COLUMN history_uid BIGINT');
        await run('ALTER TABLE gmail_accounts ADD COLUMN history_since TEXT');
        await run('ALTER TABLE gmail_accounts ADD COLUMN history_left INTEGER NOT NULL DEFAULT 0');
        await run(`CREATE TABLE IF NOT EXISTS gmail_seen (
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            msg_id TEXT NOT NULL,
            category TEXT NOT NULL,
            created_at ${TS},
            PRIMARY KEY (user_id, msg_id)
        )`);
    },

    // 7: what a message is, in words for the list; the user's own answer; and the public list of scam sites.
    async run => {
        await run('ALTER TABLE detections ADD COLUMN snippet TEXT');
        await run('ALTER TABLE detections ADD COLUMN category TEXT');
        await run('ALTER TABLE detections ADD COLUMN scam_type TEXT');
        await run('ALTER TABLE detections ADD COLUMN answer TEXT');
        await run('CREATE INDEX IF NOT EXISTS idx_detections_category ON detections(user_id, category)');
        await run(`CREATE TABLE IF NOT EXISTS blocked_hosts (
            host TEXT PRIMARY KEY,
            source TEXT NOT NULL,
            seen_at TEXT NOT NULL
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_blocked_hosts_source ON blocked_hosts(source, seen_at)');
        await run(`CREATE TABLE IF NOT EXISTS feed_runs (
            source TEXT PRIMARY KEY,
            ran_at TEXT NOT NULL,
            ok INTEGER NOT NULL,
            hosts INTEGER NOT NULL DEFAULT 0,
            message TEXT
        )`);
        await run(`CREATE TABLE IF NOT EXISTS user_hosts (
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            host TEXT NOT NULL,
            answer TEXT NOT NULL,
            created_at ${TS},
            PRIMARY KEY (user_id, host)
        )`);
    },
];

module.exports = { createPool, connect, poolerPort, locate, translate, prepareSchema, MIGRATIONS };
