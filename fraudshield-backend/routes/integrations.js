// routes/integrations.js — Gmail connector, Android device pairing, SMS ingest.

const express = require('express');
const os = require('os');
const crypto = require('crypto');
const { run, get, all, purgeExpired } = require('../db');
const config = require('../lib/config');
const { log } = require('../lib/logger');
const { authenticate, requireCsrf, rateLimit, validate, httpError, EMAIL } = require('../lib/http');
const { encrypt, sha256, randomToken } = require('../lib/secrets');
const { recordDetection } = require('../lib/detections');
const { publish } = require('../lib/realtime');
const { analyzeMessage } = require('../engine');
const gmail = require('../integrations/gmail');
const { updateFeeds } = require('../lib/knowledge');
const { labelOf } = require('../engine/scams');
const QRCode = require('qrcode');

// 32-character alphabet that avoids look-alike characters (0,1,I,O).
const PAIR_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function genPairCode() {
    const bytes = crypto.randomBytes(8);
    return Array.from(bytes).map(b => PAIR_CHARS[b % 32]).join('');
}
const PAIR_TTL_MS = 10 * 60 * 1000; // 10 minutes

const router = express.Router();

function serverUrls(req) {
    // In production only the public HTTPS origin is advertised; LAN addresses are a development convenience.
    if (config.isProd) return [config.publicBaseUrl];
    const port = req.socket.localPort;
    const urls = [];
    for (const list of Object.values(os.networkInterfaces())) {
        for (const n of list || []) if (n.family === 'IPv4' && !n.internal) urls.push(`http://${n.address}:${port}`);
    }
    if (config.publicBaseUrl) urls.unshift(config.publicBaseUrl);
    return urls;
}

// ---------------------------------------------------------------- Android SMS ingest (device-token auth)
const deviceLimiter = rateLimit({ name: 'device', windowMs: 60 * 1000, max: 60, keyFn: req => `d${req.device.id}`, message: 'Device rate limit reached.' });
const ingestIpLimiter = rateLimit({ name: 'ingest-ip', windowMs: 60 * 1000, max: 120, keyFn: req => req.ip, perIp: true, message: 'Too many requests.' });

async function authenticateDevice(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Device ') ? header.slice(7).trim() : (req.headers['x-device-token'] || '').trim();
    if (!token || token.length > 100) return res.status(401).json({ message: 'Device token required.' });
    const device = await get('SELECT * FROM devices WHERE token_hash = ?', [sha256(token)]);
    if (!device) {
        log.security('device.auth_failed', { rid: req.id, ip: req.ip });
        return res.status(401).json({ message: 'Unknown or revoked device token.' });
    }
    req.device = device;
    next();
}

const scalar = v => (typeof v === 'string' || typeof v === 'number') ? String(v) : null;
function parseTime(raw) {
    if (!raw) return null;
    const d = new Date(/^\d+$/.test(raw) ? Number(raw) : raw);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

router.post('/ingest/sms', ingestIpLimiter, authenticateDevice, deviceLimiter, async (req, res) => {
    const b = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    // Accept the companion app's payload and common SMS-forwarder field names; only scalars.
    // eslint-disable-next-line no-control-regex -- deliberately strips control characters (log/header injection defence)
    const sender = (scalar(b.sender ?? b.from ?? b.address ?? b.phone) || 'unknown').replace(/[\u0000-\u001f]/g, ' ').slice(0, 64);
    const body = (scalar(b.body ?? b.message ?? b.text ?? b.msg) || '').slice(0, 5000);
    const receivedAt = parseTime(scalar(b.receivedAt ?? b.timestamp));
    if (!body.trim()) throw httpError(400, 'SMS body is empty.');

    const { device } = req;
    await run(`UPDATE devices SET messages_received = messages_received + 1, last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`, [device.id]);
    publish(device.user_id, 'integration', { type: 'device', id: device.id, status: 'seen' });

    const history = b.history === true; // an older message that the user asked to have checked
    const report = await analyzeMessage({ text: body, meta: { sender }, passive: history });
    report.channel = { type: 'sms', device: device.name, deviceId: device.id, sender, receivedAt };
    const detection = await recordDetection(device.user_id, {
        source: 'sms', sender, subject: null, target: report.links[0]?.url || report.preview.slice(0, 160), report, history,
    });
    res.json({
        id: detection.id,
        verdict: report.verdict,
        risk: report.risk,
        scam: report.about.scam?.name ?? null,
        summary: report.summary,
        advice: report.verdict === 'legit' ? null : 'Do not tap links, call back, or share OTP / PIN. Delete and block the sender.',
    });
});

router.get('/ingest/ping', ingestIpLimiter, authenticateDevice, async (req, res) => {
    await run(`UPDATE devices SET last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`, [req.device.id]);
    publish(req.device.user_id, 'integration', { type: 'device', id: req.device.id, status: 'seen' });
    res.json({ ok: true, device: req.device.name });
});

/**
 * The Android app asks this every 15 minutes: "anything dangerous since detection N?"
 * Without `after` it only answers where to start, so that old detections never ring.
 * Links and messages that the user checked by hand are left out: they have seen the answer.
 */
const alertsLimiter = rateLimit({ name: 'device-alerts', windowMs: 60 * 1000, max: 6, keyFn: req => `d${req.device.id}`, message: 'Device rate limit reached.' });
router.get('/ingest/alerts', ingestIpLimiter, authenticateDevice, alertsLimiter, async (req, res) => {
    const raw = req.query.after;
    if (raw !== undefined && !/^\d{1,15}$/.test(String(raw))) throw httpError(400, 'after must be a number.');
    const { device } = req;
    await run(`UPDATE devices SET last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`, [device.id]);
    // Serverless hosts have no process that waits for new mail, so the phone's question starts the check.
    if (config.serverless) await gmail.syncOnce(device.user_id, 25000).catch(err => log.warn('gmail.sync_failed', { uid: device.user_id, message: err.message }));

    const newest = Number((await get('SELECT MAX(id) AS id FROM detections WHERE user_id = ?', [device.user_id]))?.id || 0);
    if (raw === undefined) return res.json({ cursor: newest, items: [] });
    const after = Number(raw), PAGE = 10;
    const items = await all(`SELECT id, source, sender, risk, verdict, summary, created_at, category, scam_type FROM detections
        WHERE user_id = ? AND id > ? AND id <= ? AND verdict <> 'legit' AND source IN ('gmail', 'sms') AND report NOT LIKE '%"history":true%' ORDER BY id LIMIT ${PAGE}`, [device.user_id, after, newest]);
    res.json({
        cursor: items.length === PAGE ? Number(items[PAGE - 1].id) : newest,
        items: items.map(({ category, scam_type, ...i }) => ({ ...i, scam: category === 'scam' ? labelOf(category, scam_type) : null })),
    });
});

// ---------------------------------------------------------------- scheduled maintenance (hosts without a long-running process)
// Called by Vercel Cron (or any scheduler) with "Authorization: Bearer <CRON_SECRET>".
const fromCron = (req, res) => {
    const given = Buffer.from(req.get('authorization') || '');
    const want = Buffer.from(`Bearer ${config.cronSecret}`);
    if (config.cronSecret.length < 16 || given.length !== want.length || !crypto.timingSafeEqual(given, want)) {
        log.security('cron.rejected', { rid: req.id, ip: req.ip, configured: Boolean(config.cronSecret) });
        res.status(401).json({ message: 'Authentication required.' });
        return false;
    }
    return true;
};

router.get('/cron', async (req, res) => {
    if (!fromCron(req, res)) return;
    const purged = await purgeExpired();
    const mailboxes = await gmail.syncAll();
    log.info('cron.done', { ...purged, mailboxes });
    res.json({ ok: true });
});

// Its own run, because the first one already uses the time for mailboxes.
router.get('/cron/feeds', async (req, res) => {
    if (!fromCron(req, res)) return;
    res.json({ ok: true, feeds: await updateFeeds() });
});

// ---------------------------------------------------------------- everything below needs a console session
router.use('/integrations', authenticate, requireCsrf);

router.get('/integrations', async (req, res) => {
    const [g, devices, counts] = await Promise.all([
        get('SELECT email, enabled, status, last_error, messages_scanned, last_event_at, created_at, categories, mailbox, history_since, history_left FROM gmail_accounts WHERE user_id = ?', [req.user.id]),
        all('SELECT id, name, platform, messages_received, last_seen_at, created_at FROM devices WHERE user_id = ? ORDER BY id', [req.user.id]),
        all('SELECT category, COUNT(*) AS n FROM gmail_seen WHERE user_id = ? GROUP BY category', [req.user.id]),
    ]);
    res.json({ gmail: g ? { ...g, live: gmail.watcherStatus(req.user.id), counts: Object.fromEntries(counts.map(c => [c.category, Number(c.n)])) } : null, devices, serverUrls: serverUrls(req), polling: config.serverless });
});

router.post('/integrations/gmail', rateLimit({ name: 'gmail-connect', windowMs: 10 * 60 * 1000, max: 8, keyFn: req => `g${req.user.id}` }), validate({
    email: { ...EMAIL, required: true, label: 'Gmail address' },
    appPassword: { type: 'string', required: true, max: 40, label: 'App Password' },
}), async (req, res) => {
    const { email } = req.valid;
    const appPassword = req.valid.appPassword.replace(/\s+/g, '');
    if (!/^[a-z]{16}$/i.test(appPassword)) throw httpError(400, 'Enter the 16-letter Google App Password (spaces are fine).');

    await gmail.testCredentials(email, appPassword);
    await run(`INSERT INTO gmail_accounts (user_id, email, secret, enabled, status, last_error, last_uid, uid_validity)
               VALUES (?, ?, ?, 1, 'connecting', NULL, NULL, NULL)
               ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, secret = excluded.secret, enabled = 1,
               status = 'connecting', last_error = NULL, last_uid = NULL, uid_validity = NULL, history_uid = NULL, history_since = NULL`,
        [req.user.id, email, encrypt(appPassword)]);
    // Serverless: the console page triggers the first sync right after this response.
    if (!config.serverless) gmail.startWatcher(req.user.id).catch(err => log.error('gmail.start_failed', { uid: req.user.id, message: err.message }));
    log.security('integration.gmail_connected', { rid: req.id, uid: req.user.id, level: 'info' });
    res.json({ message: `${config.serverless ? `Connected to ${email}. New mail is checked every minute while FraudShield is open.` : `Monitoring ${email} in real time.`} The last 7 days are being checked now.` });
});

router.patch('/integrations/gmail', validate({ enabled: { type: 'boolean', required: true } }), async (req, res) => {
    const { enabled } = req.valid;
    const { changes } = await run('UPDATE gmail_accounts SET enabled = ?, status = ? WHERE user_id = ?', [+enabled, enabled ? 'connecting' : 'paused', req.user.id]);
    if (!changes) throw httpError(404, 'No Gmail account connected.');
    if (enabled) {
        if (!config.serverless) gmail.startWatcher(req.user.id).catch(err => log.error('gmail.start_failed', { uid: req.user.id, message: err.message }));
    } else {
        await gmail.stopWatcher(req.user.id);
        publish(req.user.id, 'integration', { type: 'gmail', status: 'paused' });
    }
    res.json({ message: enabled ? 'Gmail monitoring resumed.' : 'Gmail monitoring paused.' });
});

// Serverless hosts only: check the mailbox now. The console calls this while it is open.
// Which tabs to check, and how far back. A newly added tab is looked through for the last days as well.
router.put('/integrations/gmail/scope', rateLimit({ name: 'gmail-scope', windowMs: 60 * 1000, max: 12, keyFn: req => `g${req.user.id}` }), async (req, res) => {
    const list = Array.isArray(req.body?.categories) ? gmail.CATEGORIES.filter(c => req.body.categories.includes(c)) : [];
    const days = Number(req.body?.days);
    if (!list.length) throw httpError(400, 'Choose at least one kind of mail.');
    if (![0, 7, 30].includes(days)) throw httpError(400, 'Choose 0, 7 or 30 days.');
    const { changes } = await run('UPDATE gmail_accounts SET categories = ?, history_uid = last_uid, history_since = ?, history_left = 0 WHERE user_id = ?',
        [list.join(','), days ? gmail.daysAgo(days) : null, req.user.id]);
    if (!changes) throw httpError(404, 'No Gmail account connected.');
    if (!config.serverless) gmail.startWatcher(req.user.id).catch(err => log.error('gmail.start_failed', { uid: req.user.id, message: err.message }));
    res.json({ message: days ? `Saved. The last ${days} days are being checked.` : 'Saved. New mail is checked.' });
});

router.post('/integrations/gmail/sync', rateLimit({ name: 'gmail-sync', windowMs: 60 * 1000, max: 6, keyFn: req => `g${req.user.id}` }), async (req, res) => {
    if (!config.serverless) return res.json({ synced: false }); // the IDLE watcher already does it
    const synced = await gmail.syncOnce(req.user.id).catch(err => { log.warn('gmail.sync_failed', { uid: req.user.id, message: err.message }); return false; });
    res.json({ synced });
});

router.delete('/integrations/gmail', async (req, res) => {
    await gmail.stopWatcher(req.user.id);
    await run('DELETE FROM gmail_accounts WHERE user_id = ?', [req.user.id]);
    await run('DELETE FROM gmail_seen WHERE user_id = ?', [req.user.id]);
    publish(req.user.id, 'integration', { type: 'gmail', status: 'disconnected' });
    log.security('integration.gmail_disconnected', { rid: req.id, uid: req.user.id, level: 'info' });
    res.json({ message: 'Gmail disconnected and stored credentials deleted.' });
});

router.post('/integrations/devices', validate({ name: { type: 'string', max: 60, label: 'Device name' } }), async (req, res) => {
    const name = req.valid.name || 'Android phone';
    const count = await get('SELECT COUNT(*) n FROM devices WHERE user_id = ?', [req.user.id]);
    if (count.n >= 10) throw httpError(400, 'Device limit reached (10). Revoke an old device first.');
    const token = `fsd_${randomToken(24)}`;
    const { lastID } = await run('INSERT INTO devices (user_id, name, token_hash) VALUES (?, ?, ?)', [req.user.id, name, sha256(token)]);
    publish(req.user.id, 'integration', { type: 'device', id: lastID, status: 'paired' });
    log.security('integration.device_paired', { rid: req.id, uid: req.user.id, device: lastID, level: 'info' });
    // The raw token is returned exactly once; only its hash is stored.
    res.status(201).json({ id: lastID, name, token, endpoint: '/api/ingest/sms', serverUrls: serverUrls(req) });
});

router.delete('/integrations/devices/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw httpError(404, 'Device not found.');
    const { changes } = await run('DELETE FROM devices WHERE id = ? AND user_id = ?', [id, req.user.id]);
    if (!changes) throw httpError(404, 'Device not found.');
    publish(req.user.id, 'integration', { type: 'device', id, status: 'revoked' });
    log.security('integration.device_revoked', { rid: req.id, uid: req.user.id, device: id, level: 'info' });
    res.json({ message: 'Device revoked. Its token no longer works.' });
});

// ---------------------------------------------------------------- QR / 8-char pairing code
const pairCodeLimiter = rateLimit({ name: 'pair-code', windowMs: 10 * 60 * 1000, max: 10, keyFn: req => `pc${req.user.id}` });

router.post('/integrations/devices/pair-code', pairCodeLimiter, async (req, res) => {
    // Invalidate any unexpired codes for this user so only one is live at a time.
    await run("DELETE FROM device_pair_codes WHERE user_id = ? AND used_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')", [req.user.id]);
    const code = genPairCode();
    const expiresAt = new Date(Date.now() + PAIR_TTL_MS).toISOString();
    await run('INSERT INTO device_pair_codes (user_id, code_hash, expires_at) VALUES (?, ?, ?)', [req.user.id, sha256(code), expiresAt]);

    // Deep link handled by the Android app; fallback URL works in a browser.
    const deepLink = `fraudshield://pair/${code}`;
    const qrSvg = await QRCode.toString(deepLink, { type: 'svg', errorCorrectionLevel: 'M', width: 200, margin: 2 });
    res.json({ code, qrSvg, expiresAt });
});

// ---------------------------------------------------------------- App exchanges the pair code for a device token (no session auth)
const pairExchangeLimiter = rateLimit({ name: 'pair-exchange', windowMs: 10 * 60 * 1000, max: 20, keyFn: req => req.ip, perIp: true, message: 'Too many pairing attempts.' });

router.post('/ingest/pair', ingestIpLimiter, pairExchangeLimiter, validate({
    code: { type: 'string', required: true, min: 8, max: 8, pattern: /^[A-Z2-9]{8}$/, label: 'Pairing code' },
    name: { type: 'string', max: 60, label: 'Device name' },
}), async (req, res) => {
    const { code, name } = req.valid;
    const row = await get("SELECT id, user_id FROM device_pair_codes WHERE code_hash = ? AND used_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')", [sha256(code)]);
    if (!row) {
        log.security('pair.code_invalid', { rid: req.id, ip: req.ip });
        throw httpError(400, 'That code is wrong, expired, or already used. Get a new one from the Integrations page.');
    }
    // Mark used immediately (before creating device) to prevent race-condition double-use.
    await run("UPDATE device_pair_codes SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?", [row.id]);

    const deviceName = name || 'Android phone';
    const count = await get('SELECT COUNT(*) n FROM devices WHERE user_id = ?', [row.user_id]);
    if (count.n >= 10) throw httpError(400, 'Device limit reached (10). Revoke an old device first.');
    const token = `fsd_${randomToken(24)}`;
    const { lastID } = await run('INSERT INTO devices (user_id, name, token_hash) VALUES (?, ?, ?)', [row.user_id, deviceName, sha256(token)]);
    publish(row.user_id, 'integration', { type: 'device', id: lastID, status: 'paired' });
    log.security('integration.device_paired_via_qr', { rid: req.id, uid: row.user_id, device: lastID, level: 'info' });
    res.status(201).json({ id: lastID, name: deviceName, token, endpoint: '/api/ingest/sms', serverUrl: serverUrls(req)[0] || '' });
});

module.exports = router;
