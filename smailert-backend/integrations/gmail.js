// integrations/gmail.js
// Real-time Gmail monitoring over IMAP IDLE. Gmail pushes an EXISTS event the
// moment a message lands in INBOX; we fetch it, run the detection pipeline,
// record the detection and (for malicious mail) apply a Gmail label.

const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const { run, get, all } = require('../db');
const { decrypt } = require('../lib/secrets');
const { publish } = require('../lib/realtime');
const { recordDetection } = require('../lib/detections');
const { analyzeMessage } = require('../engine');
const { ALERT_HEADER } = require('../mailer');
const { log } = require('../lib/logger');

const CATEGORIES = ['primary', 'social', 'promotions', 'updates', 'forums']; // the tabs in Gmail
const HISTORY_DAYS = 7;          // older mail to check after connecting
const CHUNK = 20;
// Everything received, also mail that a filter archived. Without drafts and sent mail, but with mail to oneself.
const RECEIVED = '{in:inbox -in:sent} -in:drafts';
const daysAgo = n => new Date(Date.now() - n * 864e5).toISOString();
const THREAT_LABEL = 'Smailert/Threat';

const deps = { ImapFlow, analyzeMessage }; // tests put stand-ins here
const watchers = new Map(); // userId -> GmailWatcher

class GmailWatcher {
    constructor(userId, email, password) {
        this.userId = userId;
        this.email = email;
        this.password = password;
        this.client = null;
        this.stopped = false;
        this.retryMs = 5000;
        this.queue = Promise.resolve();
    }

    async setStatus(status, error = null) {
        this.status = status;
        await run('UPDATE gmail_accounts SET status = ?, last_error = ? WHERE user_id = ?', [status, error, this.userId]).catch(() => {});
        publish(this.userId, 'integration', { type: 'gmail', status, error, email: this.email });
    }

    scheduleRetry(reason) {
        if (this.stopped || this.retryTimer) return;
        this.setStatus('reconnecting', reason);
        this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            if (!this.stopped) this.start().catch(() => {});
        }, this.retryMs);
        this.retryMs = Math.min(this.retryMs * 2, 5 * 60 * 1000);
    }

    async start({ once = false } = {}) {
        this.stopped = false;
        if (!once) await this.setStatus('connecting');
        const client = new deps.ImapFlow({
            host: 'imap.gmail.com',
            port: 993,
            secure: true,
            auth: { user: this.email, pass: this.password },
            logger: false,
            emitLogs: false,
        });
        this.client = client;

        client.on('error', err => log.warn('gmail.client_error', { uid: this.userId, code: err.code, message: err.message }));
        client.on('close', () => {
            if (once || this.client !== client || this.stopped) return;
            this.scheduleRetry('Connection closed');
        });
        if (!once) client.on('exists', () => this.enqueueSync());

        try {
            await client.connect();
        } catch (err) {
            const authFailed = err.authenticationFailed || /auth|credentials|Invalid/i.test(err.responseText || err.message);
            if (authFailed) {
                this.stopped = true;
                await this.setStatus('auth_failed', 'Gmail rejected the App Password. Generate a new one and reconnect.');
                throw Object.assign(new Error('Gmail rejected these credentials'), { status: 422 });
            }
            if (once) await this.setStatus('reconnecting', err.message);
            else this.scheduleRetry(err.message);
            throw err;
        }

        // "All Mail" holds every tab and archived mail. It has another name in each language, so it is found
        // by its role. Someone can hide it from IMAP in Gmail's settings: then the inbox is what we get.
        const all = (await client.list()).find(m => m.specialUse === '\\All');
        // Holding the lock keeps the connection IDLE on the mailbox indefinitely.
        await client.getMailboxLock(all ? all.path : 'INBOX');
        this.retryMs = 5000;
        await this.setStatus('live');
        if (!once) this.enqueueSync();
    }

    enqueueSync() {
        // In slices, so that new mail does not have to wait until all older mail is done.
        this.queue = this.queue.then(() => this.sync(Date.now() + 60000))
            .then(more => { if (more && !this.stopped) setTimeout(() => this.enqueueSync(), 1000).unref(); })
            .catch(err => log.error('gmail.sync_failed', { uid: this.userId, message: err.message }));
    }

    /** UIDs of received mail in a range, each with its Gmail tab. */
    async list(range, since) {
        const find = raw => this.client.search({ uid: range, ...(since && { since: new Date(since) }), gmraw: raw }, { uid: true }).then(r => r || []);
        const uids = await find(RECEIVED);
        const tab = new Map();
        if (uids.length) for (const c of CATEGORIES.slice(1)) for (const u of await find(`category:${c}`)) tab.set(u, c);
        return uids.map(uid => ({ uid, category: tab.get(uid) || 'primary' }));
    }

    /**
     * First everything new, oldest first, then older mail, newest first. `deadline` (ms timestamp) leaves
     * the rest for the next run: nothing is skipped. Returns true while something is left.
     */
    async sync(deadline = Infinity) {
        const client = this.client;
        if (!client || !client.mailbox) return false;
        const { path, uidNext, uidValidity } = client.mailbox;
        const row = await get('SELECT last_uid, uid_validity, mailbox, categories, history_uid, history_since FROM gmail_accounts WHERE user_id = ?', [this.userId]);
        if (!row) { await this.stop(); return false; }
        const set = (sql, ...values) => run(`UPDATE gmail_accounts SET ${sql} WHERE user_id = ?`, [...values, this.userId]);
        const wanted = new Set(row.categories.split(','));

        // First run, another mailbox, or Gmail renumbered it: start here and look back.
        let { last_uid: last, history_uid: older, history_since: since } = row;
        if (last == null || row.uid_validity !== String(uidValidity) || row.mailbox !== path) {
            last = older = uidNext - 1;
            since = since || daysAgo(HISTORY_DAYS);
            await set('last_uid = ?, uid_validity = ?, mailbox = ?, history_uid = ?, history_since = ?', last, String(uidValidity), path, older, since);
        }
        last = Number(last); older = Number(older);

        if (uidNext - 1 > last) {
            // "n:*" also returns the newest message when nothing is newer than n.
            const fresh = (await this.list(`${last + 1}:*`)).filter(m => m.uid > last && m.uid < uidNext).sort((a, b) => a.uid - b.uid);
            const done = await this.work(fresh.filter(m => wanted.has(m.category)), deadline, false, uid => set('last_uid = ?', uid));
            if (!done) return true;
            await set('last_uid = ?', uidNext - 1);
        }

        if (!since) return false;
        const past = older > 0 ? (await this.list(`1:${older}`, since)).filter(m => m.uid <= older && wanted.has(m.category)).sort((a, b) => b.uid - a.uid) : [];
        let left = past.length;
        const done = await this.work(past, deadline, true, uid => set('history_uid = ?, history_left = ?', uid - 1, --left));
        if (done) await set('history_since = NULL, history_left = 0');
        else await set('history_left = ?', left);
        return !done;
    }

    /** Downloads and checks messages in order. False when the time was up before the end. */
    async work(list, deadline, history, after) {
        for (let i = 0; i < list.length; i += CHUNK) {
            const part = list.slice(i, i + CHUNK), ids = new Map();
            for await (const m of this.client.fetch(part.map(x => x.uid).join(','), { uid: true, emailId: true }, { uid: true })) ids.set(m.uid, m.emailId);
            for (const { uid, category } of part) {
                if (this.stopped || Date.now() > deadline) return false;
                const id = String(ids.get(uid) || `${this.client.mailbox.uidValidity}:${uid}`);
                // Claim the message first: two instances (or tabs) syncing together must not record it twice.
                const { changes } = await run('INSERT INTO gmail_seen (user_id, msg_id, category) VALUES (?, ?, ?) ON CONFLICT(user_id, msg_id) DO NOTHING', [this.userId, id, category]);
                if (changes) {
                    try {
                        const msg = await this.client.fetchOne(String(uid), { uid: true, source: { maxLength: 2 * 1024 * 1024 } }, { uid: true });
                        if (msg && msg.source) await this.analyse({ uid, source: msg.source, category, history });
                    } catch (err) {
                        log.error('gmail.message_failed', { uid: this.userId, imapUid: uid, message: err.message });
                        if (!this.client || this.client.usable === false) { // the line is gone: give the message back and try again later
                            await run('DELETE FROM gmail_seen WHERE user_id = ? AND msg_id = ?', [this.userId, id]);
                            throw err;
                        }
                    }
                }
                await after(uid);
            }
        }
        return true;
    }

    /** Messages recorded before gmail_seen existed, so that looking back does not list them again. */
    async recorded(messageId) {
        if (!this.known) {
            this.known = new Set();
            for (const { report } of await all("SELECT report FROM detections WHERE user_id = ? AND source = 'gmail' ORDER BY id DESC LIMIT 500", [this.userId])) {
                try { this.known.add(JSON.parse(report).channel.messageId); } catch { /* an old row without it */ }
            }
        }
        return Boolean(messageId) && this.known.has(messageId);
    }

    async analyse({ uid, source, category, history }) {
        const mail = await simpleParser(source, { skipImageLinks: true, skipTextToHtml: true });
        if (mail.headers.get(ALERT_HEADER.toLowerCase())) return; // our own alert e-mails
        if (history && await this.recorded(mail.messageId)) return;

        const from = mail.from?.value?.[0] || {};
        const replyTo = mail.replyTo?.value?.[0]?.address || null;
        const authResults = [].concat(mail.headers.get('authentication-results') || []).join('; ');

        // Calendar invitations carry their links in a file. What is written in it is checked like the mail itself.
        const files = (mail.attachments || []).map(a => ({ name: a.filename || '', type: a.contentType || '', head: /svg|html|xml|calendar/i.test(`${a.contentType} ${a.filename}`) ? a.content?.subarray?.(0, 200000).toString('utf8') : '' }));
        const invites = files.filter(f => /calendar/i.test(f.type) || /\.ics$/i.test(f.name)).map(f => f.head.replace(/\r?\n[ \t]/g, '').replace(/\\n/g, '\n').slice(0, 20000)).join('\n');
        const report = await deps.analyzeMessage({
            text: [mail.text || '', invites].filter(Boolean).join('\n'),
            html: typeof mail.html === 'string' ? mail.html : '',
            meta: { fromName: from.name, fromAddress: from.address, replyTo, authResults, subject: mail.subject || '', files },
            passive: history, // links in older mail are judged without opening them
        });
        report.channel = { type: 'gmail', mailbox: this.email, category, uid, messageId: mail.messageId || null, date: mail.date || null };

        const firstLink = report.links[0]?.url;
        await recordDetection(this.userId, {
            source: 'gmail',
            sender: from.address ? `${from.name ? from.name + ' ' : ''}<${from.address}>` : null,
            subject: (mail.subject || '(no subject)').slice(0, 300),
            target: firstLink || mail.subject || '(no content)',
            report,
            history,
        });
        await run(`UPDATE gmail_accounts SET messages_scanned = messages_scanned + 1, last_event_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ?`, [this.userId]);

        if (report.verdict === 'malicious') {
            // Gmail turns X-GM-LABELS into a visible label on the message.
            await this.client.messageFlagsAdd(String(uid), [THREAT_LABEL], { uid: true, useLabels: true })
                .catch(err => log.warn('gmail.label_failed', { uid: this.userId, message: err.message }));
        }
    }

    async stop() {
        this.stopped = true;
        clearTimeout(this.retryTimer);
        const c = this.client;
        this.client = null;
        if (c) await c.logout().catch(() => c.close());
    }
}

/** Verify credentials by logging in once, without starting a watcher. */
async function testCredentials(email, password) {
    const client = new deps.ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: email, pass: password }, logger: false });
    try {
        await client.connect();
        await client.logout();
    } catch (err) {
        const msg = err.authenticationFailed
            ? 'Gmail rejected the login. Use a 16-character App Password (Google Account → Security → 2-Step Verification → App passwords), not your normal password.'
            : `Could not reach Gmail IMAP: ${err.message}`;
        throw Object.assign(new Error(msg), { status: err.authenticationFailed ? 422 : 502 });
    }
}

async function startWatcher(userId) {
    await stopWatcher(userId);
    const row = await get('SELECT email, secret, enabled FROM gmail_accounts WHERE user_id = ?', [userId]);
    if (!row || !row.enabled) return null;
    const w = new GmailWatcher(userId, row.email, decrypt(row.secret));
    watchers.set(userId, w);
    await w.start();
    return w;
}

/**
 * Serverless hosts cannot hold an IDLE connection open: connect, analyse new mail, disconnect.
 * Called while a console page is open and by the scheduled job.
 */
const syncing = new Set();
async function syncOnce(userId, budgetMs = 40000) {
    if (syncing.has(userId)) return false;
    syncing.add(userId);
    const deadline = Date.now() + budgetMs;
    let w;
    try {
        const row = await get('SELECT email, secret, enabled, status FROM gmail_accounts WHERE user_id = ?', [userId]);
        if (!row || !row.enabled || row.status === 'auth_failed') return false; // rejected passwords are not retried
        w = new GmailWatcher(userId, row.email, decrypt(row.secret));
        await w.start({ once: true });
        await w.sync(deadline);
        return true;
    } finally {
        syncing.delete(userId);
        if (w) await w.stop();
    }
}

/** One pass over every connected mailbox, within a time budget (scheduled job). */
async function syncAll(budgetMs = 45000) {
    const deadline = Date.now() + budgetMs;
    let synced = 0;
    for (const { user_id } of await all('SELECT user_id FROM gmail_accounts WHERE enabled = 1 ORDER BY last_event_at IS NOT NULL, last_event_at')) {
        const left = deadline - Date.now();
        if (left < 5000) break;
        try { if (await syncOnce(user_id, left)) synced++; } catch (err) { log.warn('gmail.sync_failed', { uid: user_id, message: err.message }); }
    }
    return synced;
}

async function stopWatcher(userId) {
    const w = watchers.get(userId);
    watchers.delete(userId);
    if (w) await w.stop();
}

async function startAll() {
    const rows = await all('SELECT user_id FROM gmail_accounts WHERE enabled = 1');
    for (const { user_id } of rows) {
        startWatcher(user_id).catch(err => log.warn('gmail.start_failed', { uid: user_id, message: err.message }));
    }
    return rows.length;
}

const watcherStatus = userId => watchers.get(userId)?.status || null;

async function stopAll() {
    await Promise.all([...watchers.keys()].map(stopWatcher));
}

module.exports = { CATEGORIES, daysAgo, deps, testCredentials, startWatcher, stopWatcher, startAll, stopAll, watcherStatus, syncOnce, syncAll };
