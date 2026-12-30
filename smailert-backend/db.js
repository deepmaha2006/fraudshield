// db.js: database access: promise helpers, atomic batches, versioned migrations, retention housekeeping.
//
// Two places, one set of SQLite statements:
//   * local file     (DB_FILE)            development and tests
//   * Cloudflare D1  (D1_URL + D1_SECRET) the live site, through the Worker in ../cloudflare
//
// D1 has no BEGIN … COMMIT across requests. What must happen together goes into one batch().

const path = require('path');
const fs = require('fs');
const { AsyncLocalStorage } = require('async_hooks');
const config = require('./lib/config');

const D1 = Boolean(config.d1Url);
const DB_PATH = D1 ? null : config.dbFile === ':memory:' ? ':memory:' : path.resolve(__dirname, config.dbFile);
const send = D1 ? require('./lib/d1').connect(config) : null;
const client = D1 ? null : require('@libsql/client').createClient({ url: DB_PATH === ':memory:' ? ':memory:' : `file:${DB_PATH}` });

// undefined becomes NULL. NUL bytes in mail or OCR text would cut a SQLite string short.
const clean = v => v === undefined ? null : typeof v === 'string' ? v.replace(/\0/g, '') : v;
const recorder = new AsyncLocalStorage(); // store: the statements a migration step wants to run

const SLOW_MS = 300;
async function execute(stmts) {
    const t0 = Date.now(), list = stmts.map(([sql, params = []]) => ({ sql, params: params.map(clean) }));
    try {
        if (D1) return list.length === 1 && send.isRead(list[0].sql) ? [await send.read(list[0])] : await send(list);
        const done = await client.batch(list.map(s => ({ sql: s.sql, args: s.params })), 'write');
        return done.map(rs => ({
            rows: rs.rows.map(r => Object.fromEntries(rs.columns.map((c, i) => [c, r[i]]))),
            changes: rs.rowsAffected,
            lastId: rs.lastInsertRowid === undefined ? undefined : Number(rs.lastInsertRowid),
        }));
    } finally {
        const ms = Date.now() - t0;
        if (ms > SLOW_MS) process.stderr.write(`[db] slow ${ms}ms: ${list[0].sql.replace(/\s+/g, ' ').trimStart().slice(0, 120)}\n`);
    }
}

const run = async (sql, params) => {
    const queue = recorder.getStore();
    if (queue) { queue.push([sql, params]); return { lastID: undefined, changes: undefined }; }
    const [r] = await execute([[sql, params]]);
    return { lastID: r.lastId, changes: r.changes };
};
const all = async (sql, params) => (await execute([[sql, params]]))[0].rows;
const get = async (sql, params) => (await all(sql, params))[0];
/** Runs [[sql, params], …] together: all of them happen, or none. */
const batch = async stmts => (await execute(stmts)).map(r => ({ rows: r.rows, changes: r.changes, lastID: r.lastId }));

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ','now'))";

// Ordered, append-only migrations. The statements of a step run as one batch, so a step happens whole or not at all.
// Inside a step, all() and get() see the database as it was before the step. Never edit a released step, append a new one.
const MIGRATIONS = [
    // 1: baseline schema (idempotent, so pre-existing databases adopt it unchanged)
    async () => {
        await run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name VARCHAR(255) NOT NULL,
            email VARCHAR(255) NOT NULL UNIQUE,
            phone_number VARCHAR(20),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            avatar_url VARCHAR(255),
            email_high_risk_enabled TINYINT(1) NOT NULL DEFAULT 1,
            email_weekly_summary_enabled TINYINT(1) NOT NULL DEFAULT 1,
            total_scans INTEGER NOT NULL DEFAULT 0,
            threats_neutralized INTEGER NOT NULL DEFAULT 0,
            community_reports INTEGER NOT NULL DEFAULT 0
        )`);
        await run(`CREATE TABLE IF NOT EXISTS user_credentials (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
            password_hash VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`);
        await run(`CREATE TABLE IF NOT EXISTS identity_verifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            document_type TEXT CHECK(document_type IN ('Aadhaar', 'PAN', 'DL', 'Passport')) NOT NULL,
            document_number_hash VARCHAR(255) NOT NULL,
            full_name_on_doc VARCHAR(255) NOT NULL,
            dob_on_doc DATE NOT NULL,
            verification_status TEXT CHECK(verification_status IN ('Pending', 'Approved', 'Rejected')) NOT NULL DEFAULT 'Pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`);
        await run(`CREATE TABLE IF NOT EXISTS support_tickets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            name VARCHAR(255) NOT NULL,
            email VARCHAR(255) NOT NULL,
            phone_number VARCHAR(20),
            issue_description TEXT NOT NULL,
            ticket_status TEXT CHECK(ticket_status IN ('Open', 'In Progress', 'Closed')) NOT NULL DEFAULT 'Open',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`);
        await run(`CREATE TABLE IF NOT EXISTS detections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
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
            created_at TEXT NOT NULL DEFAULT ${NOW}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_detections_user_time ON detections(user_id, created_at DESC)');
        await run(`CREATE TABLE IF NOT EXISTS gmail_accounts (
            user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            email TEXT NOT NULL,
            secret TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'connecting',
            last_error TEXT,
            last_uid INTEGER,
            uid_validity TEXT,
            messages_scanned INTEGER NOT NULL DEFAULT 0,
            last_event_at TEXT,
            created_at TEXT NOT NULL DEFAULT ${NOW}
        )`);
        await run(`CREATE TABLE IF NOT EXISTS devices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            platform TEXT NOT NULL DEFAULT 'android',
            token_hash TEXT NOT NULL UNIQUE,
            messages_received INTEGER NOT NULL DEFAULT 0,
            last_seen_at TEXT,
            created_at TEXT NOT NULL DEFAULT ${NOW}
        )`);
    },

    // 2: server-side sessions and password-reset tokens
    async () => {
        await run(`CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL UNIQUE,
            csrf_token TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT ${NOW},
            last_seen_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            revoked_at TEXT,
            ip TEXT,
            user_agent TEXT
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)');
        await run(`CREATE TABLE IF NOT EXISTS password_resets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at TEXT NOT NULL,
            used_at TEXT,
            created_at TEXT NOT NULL DEFAULT ${NOW}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id)');
    },

    // 3: e-mail ownership verification. Alert e-mails are only sent to verified addresses,
    // so the service cannot be used to mail arbitrary third parties. Accounts that existed
    // before this migration are grandfathered as verified.
    async () => {
        await run('ALTER TABLE users ADD COLUMN email_verified_at TEXT');
        await run(`UPDATE users SET email_verified_at = ${NOW} WHERE email_verified_at IS NULL`);
        await run(`CREATE TABLE IF NOT EXISTS email_verifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at TEXT NOT NULL,
            used_at TEXT,
            created_at TEXT NOT NULL DEFAULT ${NOW}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id)');
    },

    // 4: profile pictures move into the database so they survive hosts without a persistent
    // disk. Pictures already on disk are imported once; links whose file is gone are cleared.
    async () => {
        await run(`CREATE TABLE IF NOT EXISTS avatars (
            name TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            mime TEXT NOT NULL,
            data BLOB NOT NULL,
            created_at TEXT NOT NULL DEFAULT ${NOW}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_avatars_user ON avatars(user_id)');
        const { nameFromUrl, mimeFor } = require('./lib/avatars');
        for (const u of await all('SELECT id, avatar_url FROM users WHERE avatar_url IS NOT NULL')) {
            const name = nameFromUrl(u.avatar_url);
            let data = null;
            // eslint-disable-next-line security/detect-non-literal-fs-filename -- name validated by nameFromUrl (server-generated pattern)
            if (name) try { data = fs.readFileSync(path.join(config.uploadDir, 'avatars', name)); } catch { /* file no longer exists */ }
            if (data) await run('INSERT OR IGNORE INTO avatars (name, user_id, mime, data) VALUES (?, ?, ?, ?)', [name, u.id, mimeFor(name), data]);
            else await run('UPDATE users SET avatar_url = NULL WHERE id = ?', [u.id]);
        }
    },

    // 5: one-time 8-character pairing codes that the Android companion app exchanges for a
    //    device token. Each code expires after 10 minutes and can only be used once.
    async () => {
        await run(`CREATE TABLE IF NOT EXISTS device_pair_codes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            code_hash TEXT NOT NULL UNIQUE,
            expires_at TEXT NOT NULL,
            used_at TEXT,
            created_at TEXT NOT NULL DEFAULT ${NOW}
        )`);
        await run('CREATE INDEX IF NOT EXISTS idx_pair_codes_user ON device_pair_codes(user_id)');
    },

    // 6: Gmail beyond the first few inbox messages: which tabs to check, how far back to go,
    //    and which messages are done (Gmail's own ID, the same in every folder).
    async () => {
        await run("ALTER TABLE gmail_accounts ADD COLUMN categories TEXT NOT NULL DEFAULT 'primary,social,promotions,updates,forums'");
        await run('ALTER TABLE gmail_accounts ADD COLUMN mailbox TEXT');
        await run('ALTER TABLE gmail_accounts ADD COLUMN history_uid BIGINT');
        await run('ALTER TABLE gmail_accounts ADD COLUMN history_since TEXT');
        await run('ALTER TABLE gmail_accounts ADD COLUMN history_left INTEGER NOT NULL DEFAULT 0');
        await run(`CREATE TABLE IF NOT EXISTS gmail_seen (
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            msg_id TEXT NOT NULL,
            category TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT ${NOW},
            PRIMARY KEY (user_id, msg_id)
        )`);
    },

    // 7: what a message is, in words for the list; the user's own answer; and the public list of scam sites.
    async () => {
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
            created_at TEXT NOT NULL DEFAULT ${NOW},
            PRIMARY KEY (user_id, host)
        )`);
    },

    // 8: the public list of scam sites, about 230 sites per row in place of one row per site. The list changes
    //    every night, and Cloudflare counts every row written.
    async () => {
        await run('DROP TABLE IF EXISTS blocked_hosts');
        await run(`CREATE TABLE host_lists (
            bucket INTEGER NOT NULL,
            source TEXT NOT NULL,
            hosts TEXT NOT NULL,
            PRIMARY KEY (bucket, source)
        ) WITHOUT ROWID`);
    },

    // 9: sign-in with Google, GitHub or Apple; and tokens that may be used only once (or a few times).
    async () => {
        await run(`CREATE TABLE user_identities (
            provider TEXT NOT NULL,
            subject TEXT NOT NULL,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            created_at TEXT NOT NULL DEFAULT ${NOW},
            PRIMARY KEY (provider, subject)
        )`);
        await run('CREATE INDEX idx_user_identities_user ON user_identities(user_id)');
        await run(`CREATE TABLE used_tokens (
            id TEXT PRIMARY KEY,
            until TEXT NOT NULL,
            uses INTEGER NOT NULL
        )`);
    },
];
if (MIGRATIONS.length !== require('./lib/schema').SCHEMA_VERSION) throw new Error('lib/schema.js SCHEMA_VERSION must equal the number of migrations in db.js');

const VERSION = 'SELECT version FROM schema_meta WHERE id = 1';
const version = () => get(VERSION).then(r => r?.version ?? 0, err => { if (/no such table/.test(err.message)) return null; throw err; });

async function migrate() {
    if (!D1) for (const p of ['busy_timeout = 5000', 'foreign_keys = ON', 'journal_mode = WAL', 'synchronous = NORMAL']) await client.execute(`PRAGMA ${p}`);
    let from = await version(); // the normal case ends here: one small read
    if (from === null) {
        await batch([['CREATE TABLE IF NOT EXISTS schema_meta (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL)'], ['INSERT OR IGNORE INTO schema_meta (id, version) VALUES (1, 0)']]);
        from = await version();
    }
    for (let v = from; v < MIGRATIONS.length; v++) {
        const queue = [];
        await recorder.run(queue, MIGRATIONS[v]);
        // Two instances can start at once. The second one breaks this rule (version is NOT NULL) and changes nothing.
        try { await batch([['UPDATE schema_meta SET version = CASE WHEN version = ? THEN ? END WHERE id = 1', [v, v + 1]], ...queue]); } catch (err) { if (await version() <= v) throw err; }
    }
    restrictFilePermissions();
    return { from, to: MIGRATIONS.length };
}

/** Owner-only access to the local database file and its WAL/SHM files (POSIX). */
function restrictFilePermissions() {
    if (process.platform === 'win32' || D1 || DB_PATH === ':memory:') return;
    for (const f of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) {
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- path comes from the configuration, never user input
        try { fs.chmodSync(f, 0o600); } catch { /* file may not exist yet */ }
    }
}

// quick_check reads the whole database, and D1 counts every row read.
const integrityCheck = async () => D1 ? (await get('SELECT 1 AS ok')).ok === 1 : (await get('PRAGMA quick_check')).quick_check === 'ok';

/** Data-retention housekeeping; idempotent. */
async function purgeExpired() {
    const cutoff = new Date(Date.now() - config.retentionDays * 86400000).toISOString();
    const week = new Date(Date.now() - 7 * 86400000).toISOString();
    const d = await run('DELETE FROM detections WHERE created_at < ?', [cutoff]);
    await run('DELETE FROM gmail_seen WHERE created_at < ?', [cutoff]);
    const s = await run('DELETE FROM sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)', [week, week]);
    const r = await run('DELETE FROM password_resets WHERE expires_at < ?', [week]);
    const v = await run('DELETE FROM email_verifications WHERE expires_at < ?', [week]);
    const p = await run('DELETE FROM device_pair_codes WHERE expires_at < ?', [week]);
    await run('DELETE FROM used_tokens WHERE until < ?', [new Date().toISOString()]);
    return { detections: d.changes, sessions: s.changes, passwordResets: r.changes, emailVerifications: v.changes, pairCodes: p.changes };
}

let closed = false;
async function close() {
    if (closed) return;
    closed = true;
    client?.close();
}

module.exports = { run, get, all, batch, migrate, integrityCheck, purgeExpired, close, D1, DB_PATH, MIGRATIONS };
