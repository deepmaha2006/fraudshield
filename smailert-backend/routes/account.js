// routes/account.js — registration, sessions, password recovery, profile,
// identity verification, support.

const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const os = require('os');
const fs = require('fs');
const config = require('../lib/config');
const { run, get, all, batch } = require('../db');
const { log } = require('../lib/logger');
const { sha256, randomToken } = require('../lib/secrets');
const { createSession, clearCookie, loadSession, revokeSession, revokeAllForUser } = require('../lib/sessions');
const { authenticate, requireCsrf, rateLimit, loginThrottle, validate, requireTurnstile, requirePictureCheck, httpError, EMAIL, PASSWORD } = require('../lib/http');
const captcha = require('../lib/captcha');
const social = require('../lib/social');
const { inspectImage } = require('../lib/images');
const { sendPasswordReset, sendEmailVerification } = require('../mailer');
const { URL_PREFIX, mimeFor } = require('../lib/avatars');
const sharp = require('sharp');

const router = express.Router();
const BCRYPT_COST = 12;
const RESET_TTL_MS = 30 * 60 * 1000;
// Compared against when the account does not exist, so response time does not reveal registered e-mails.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-password', BCRYPT_COST);

const ipKey = req => req.ip;
const authLimiter = rateLimit({ name: 'auth-ip', windowMs: 15 * 60 * 1000, max: 30, keyFn: ipKey, perIp: true, message: 'Too many attempts from this network. Try again in 15 minutes.' });
const recoveryLimiter = rateLimit({ name: 'recovery-ip', windowMs: 60 * 60 * 1000, max: 10, keyFn: ipKey, perIp: true, message: 'Too many recovery requests. Try again later.' });
const recoveryEmailLimiter = rateLimit({ name: 'recovery-email', windowMs: 60 * 60 * 1000, max: 3, keyFn: req => `e:${String(req.body?.email || '').toLowerCase()}`, message: 'Too many recovery requests. Try again later.' });

const avatarUpload = multer({
    // Staged in the temp dir only until the content is verified; the picture itself is stored in the database.
    storage: multer.diskStorage({
        destination: os.tmpdir(),
        // Fully-random server-chosen name: no user-identifying prefix.
        filename: (req, file, cb) => cb(null, `${randomToken(16)}.upload`),
    }),
    limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0 },
    fileFilter: (req, file, cb) => cb(null, /^image\/(png|jpeg|webp|gif)$/.test(file.mimetype)),
});

const baseUrl = req => config.publicBaseUrl || `${req.protocol}://${req.get('host')}`;

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
/** Issue a single-use e-mail verification link; older links are invalidated. */
async function issueVerification(user, req) {
    const token = randomToken(32);
    await batch([
        [`UPDATE email_verifications SET used_at = ${NOW} WHERE user_id = ? AND used_at IS NULL`, [user.id]],
        ['INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [user.id, sha256(token), new Date(Date.now() + VERIFY_TTL_MS).toISOString()]],
    ]);
    await sendEmailVerification(user, `${baseUrl(req)}/verify-email.html#token=${token}`);
}

// ---------------------------------------------------------------- public configuration
router.get('/app-config', (req, res) => {
    res.json({
        allowRegistration: config.allowRegistration,
        turnstileSiteKey: config.turnstileSiteKey || null,
        social: social.available(),
    });
});

// ---------------------------------------------------------------- image CAPTCHA challenge
const captchaLimiter = rateLimit({ name: 'captcha-ip', windowMs: 60 * 1000, max: 30, keyFn: ipKey, perIp: true, message: 'Too many requests. Try again shortly.' });

router.get('/captcha', captchaLimiter, async (req, res) => {
    res.json(req.query.words ? captcha.words() : await captcha.pictures());
});
router.post('/captcha/check', captchaLimiter, async (req, res) => {
    const pass = await captcha.checkAnswer(req.body?.token, req.body?.answer);
    if (!pass) throw httpError(400, 'Not quite. Here is a new one.');
    res.json({ pass });
});

// ---------------------------------------------------------------- registration & sessions
router.post('/register', authLimiter, requireTurnstile, requirePictureCheck, validate({
    fullName: { type: 'string', required: true, min: 2, max: 120, label: 'Full name' },
    email: { ...EMAIL, required: true, label: 'Email' },
    password: { ...PASSWORD, required: true },
    termsAccepted: { type: 'boolean', required: true, label: 'Terms acceptance' },
}), async (req, res) => {
    if (!config.allowRegistration) throw httpError(403, 'Registration is closed. Ask an administrator for access.');
    if (!req.valid.termsAccepted) throw httpError(400, 'You must accept the Terms of Service and Privacy Policy to create an account.');
    const { fullName, email, password } = req.valid;
    // Shown for new and existing addresses alike. It has to say what to do in both cases: otherwise someone
    // who signed up before believes the password was replaced and then cannot sign in.
    const generic = { message: 'If this e-mail is new, your account is ready: sign in below. If you signed up with it before, your earlier password still applies. Forgotten it? Choose “Forgot password?”.' };

    const hash = await bcrypt.hash(password, BCRYPT_COST);
    try {
        const [{ lastID: userId }] = await batch([
            ['INSERT INTO users (full_name, email) VALUES (?, ?)', [fullName, email]],
            ['INSERT INTO user_credentials (user_id, password_hash) SELECT id, ? FROM users WHERE email = ?', [hash, email]],
        ]);
        log.security('account.registered', { rid: req.id, ip: req.ip, uid: userId, level: 'info' });
        // Send verification email but do not block registration if the mailer fails —
        // the account exists and the user can request a new link from Settings after sign-in.
        try {
            await issueVerification({ id: userId, full_name: fullName, email }, req);
        } catch (mailErr) {
            log.error('account.verify_email_send_failed', { rid: req.id, uid: userId, err: mailErr.message });
        }
    } catch (err) {
        if (!/UNIQUE/.test(err.message)) throw err;
        // Same response as success: registration must not reveal which e-mails exist.
        log.security('account.register_duplicate', { rid: req.id, ip: req.ip, level: 'info' });
    }
    res.status(201).json(generic);
});

router.post('/login', authLimiter, requireTurnstile, requirePictureCheck, validate({
    email: { ...EMAIL, required: true, label: 'Email' },
    password: { type: 'string', trim: false, required: true, max: 256, label: 'Password' },
}), async (req, res) => {
    const { email, password } = req.valid;
    const key = sha256(email);
    const wait = loginThrottle.check(key);
    if (wait) {
        log.security('auth.login_throttled', { rid: req.id, ip: req.ip, account: key.slice(0, 12) });
        res.setHeader('Retry-After', wait);
        throw httpError(429, `Too many failed attempts for this account. Try again in ${Math.ceil(wait / 60)} minute(s).`);
    }

    const user = await get(`SELECT u.id, u.full_name, u.email, u.avatar_url, uc.password_hash
                            FROM users u JOIN user_credentials uc ON u.id = uc.user_id WHERE lower(u.email) = ?`, [email]);
    const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) {
        const failures = loginThrottle.fail(key);
        log.security('auth.login_failed', { rid: req.id, ip: req.ip, account: key.slice(0, 12), failures });
        throw httpError(401, 'Invalid email or password. If you already had an account, signing up again did not change its password: use “Forgot password?” to set a new one.');
    }
    loginThrottle.succeed(key);

    // Opportunistically upgrade legacy hashes (cost 10) to the current cost.
    if (bcrypt.getRounds(user.password_hash) < BCRYPT_COST) {
        await run('UPDATE user_credentials SET password_hash = ? WHERE user_id = ?', [await bcrypt.hash(password, BCRYPT_COST), user.id]);
    }
    // Session fixation: any session cookie presented at login is discarded.
    const previous = await loadSession(req);
    if (previous) await revokeSession(previous.id);

    const session = await createSession(res, user, req);
    log.security('auth.login_succeeded', { rid: req.id, ip: req.ip, uid: user.id, level: 'info' });
    res.json({ message: 'Signed in.', csrf: session.csrf, user: { name: user.full_name, email: user.email, avatarUrl: user.avatar_url } });
});

router.get('/session', authenticate, (req, res) => {
    const s = req.session;
    res.json({ user: { name: s.full_name, email: s.email, avatarUrl: s.avatar_url }, csrf: s.csrf_token, expiresAt: s.expires_at, live: config.serverless ? 'poll' : 'stream' });
});

router.post('/logout', authenticate, requireCsrf, async (req, res) => {
    await revokeSession(req.session.id);
    clearCookie(res);
    log.security('auth.logout', { rid: req.id, uid: req.user.id, level: 'info' });
    res.json({ message: 'Signed out.' });
});

// ---------------------------------------------------------------- password recovery
router.post('/password/forgot', recoveryLimiter, recoveryEmailLimiter, requireTurnstile, validate({ email: { ...EMAIL, required: true } }), async (req, res) => {
    const { email } = req.valid;
    const generic = { message: 'If an account exists for that address, a reset link has been sent.' };
    const user = await get('SELECT id, full_name, email FROM users WHERE lower(email) = ?', [email]);
    if (!user) {
        log.security('auth.reset_unknown_account', { rid: req.id, ip: req.ip, level: 'info' });
        return res.json(generic);
    }
    const token = randomToken(32);
    await batch([
        // Only the newest link is valid.
        [`UPDATE password_resets SET used_at = ${NOW} WHERE user_id = ? AND used_at IS NULL`, [user.id]],
        ['INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [user.id, sha256(token), new Date(Date.now() + RESET_TTL_MS).toISOString()]],
    ]);
    // Token travels in the URL fragment so it never reaches server logs or Referer headers.
    await sendPasswordReset(user, `${baseUrl(req)}/reset-password.html#token=${token}`);
    log.security('auth.reset_requested', { rid: req.id, ip: req.ip, uid: user.id, level: 'info' });
    res.json(generic);
});

router.post('/password/reset', recoveryLimiter, validate({
    token: { type: 'string', required: true, min: 20, max: 100, pattern: /^[\w-]+$/ },
    newPassword: { ...PASSWORD, required: true, label: 'New password' },
}), async (req, res) => {
    const { token, newPassword } = req.valid;
    const hash = await bcrypt.hash(newPassword, BCRYPT_COST);
    // One batch: a link works once, even if it is opened twice at the same moment. The link is used up last.
    const owner = `(SELECT user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ${NOW})`, link = sha256(token);
    const [changed] = await batch([
        // Someone who came with Google, GitHub or Apple has no password yet: this gives them one.
        [`INSERT INTO user_credentials (user_id, password_hash) SELECT user_id, ? FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ${NOW}
            ON CONFLICT(user_id) DO UPDATE SET password_hash = excluded.password_hash RETURNING user_id`, [hash, link]],
        [`UPDATE sessions SET revoked_at = ${NOW} WHERE revoked_at IS NULL AND user_id = ${owner}`, [link]],
        [`UPDATE password_resets SET used_at = ${NOW} WHERE used_at IS NULL AND user_id = ${owner}`, [link]],
    ]);
    const userId = changed.rows[0]?.user_id;
    if (!userId) {
        log.security('auth.reset_token_invalid', { rid: req.id, ip: req.ip });
        throw httpError(400, 'This reset link is invalid or has expired. Request a new one.');
    }
    log.security('auth.password_reset', { rid: req.id, ip: req.ip, uid: userId });
    res.json({ message: 'Password updated. All sessions were signed out — sign in with the new password.' });
});

// ---------------------------------------------------------------- e-mail verification
router.post('/email/verify', recoveryLimiter, validate({
    token: { type: 'string', required: true, min: 20, max: 100, pattern: /^[\w-]+$/ },
}), async (req, res) => {
    const link = sha256(req.valid.token);
    const [confirmed] = await batch([
        [`UPDATE users SET email_verified_at = COALESCE(email_verified_at, ${NOW})
            WHERE id = (SELECT user_id FROM email_verifications WHERE token_hash = ? AND used_at IS NULL AND expires_at > ${NOW}) RETURNING id`, [link]],
        [`UPDATE email_verifications SET used_at = ${NOW} WHERE token_hash = ? AND used_at IS NULL AND expires_at > ${NOW}`, [link]],
    ]);
    const userId = confirmed.rows[0]?.id;
    if (!userId) {
        log.security('account.verify_token_invalid', { rid: req.id, ip: req.ip, level: 'info' });
        throw httpError(400, 'This confirmation link is invalid or has expired. Request a new one from Settings.');
    }
    log.security('account.email_verified', { rid: req.id, uid: userId, level: 'info' });
    res.json({ message: 'E-mail address confirmed. High-risk alerts can now be delivered.' });
});

// ---------------------------------------------------------------- everything under /user requires a session + CSRF
router.use('/user', authenticate, requireCsrf);

router.get('/user/profile', async (req, res) => {
    const profile = await get(`SELECT id, full_name, email, phone_number, created_at, avatar_url, email_verified_at,
        email_high_risk_enabled FROM users WHERE id = ?`, [req.user.id]);
    if (!profile) throw httpError(404, 'User not found.');
    const v = await get('SELECT verification_status FROM identity_verifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1', [req.user.id]);
    profile.verification_status = v ? v.verification_status : 'Not Submitted';
    res.json(profile);
});

router.post('/user/resend-verification',
    rateLimit({ name: 'verify-resend', windowMs: 60 * 60 * 1000, max: 3, keyFn: req => `u${req.user.id}`, message: 'Too many confirmation e-mails. Try again later.' }),
    async (req, res) => {
        const user = await get('SELECT id, full_name, email, email_verified_at FROM users WHERE id = ?', [req.user.id]);
        if (user.email_verified_at) return res.json({ message: 'Your e-mail address is already confirmed.' });
        await issueVerification(user, req);
        res.json({ message: 'Confirmation e-mail sent. Check your inbox.' });
    });

router.put('/user/profile', validate({
    fullName: { type: 'string', required: true, min: 2, max: 120, label: 'Full name' },
    phone: { type: 'string', max: 20, pattern: /^\+?[\d\s()-]{6,20}$/, patternMessage: 'Enter a valid phone number.' },
}), async (req, res) => {
    await run('UPDATE users SET full_name = ?, phone_number = ? WHERE id = ?', [req.valid.fullName, req.valid.phone || null, req.user.id]);
    res.json({ message: 'Profile updated.' });
});

router.put('/user/preferences', validate({
    emailHighRisk: { type: 'boolean', required: true },
    // emailWeeklySummary: removed (Option B — feature not yet implemented; see SECURITY_AUDIT_REPORT.md §Future work)
}), async (req, res) => {
    await run('UPDATE users SET email_high_risk_enabled = ? WHERE id = ?',
        [+req.valid.emailHighRisk, req.user.id]);
    res.json({ message: 'Notification preferences saved.' });
});

router.post('/user/change-password', validate({
    currentPassword: { type: 'string', trim: false, required: true, max: 256 },
    newPassword: { ...PASSWORD, required: true, label: 'New password' },
}), async (req, res) => {
    const row = await get('SELECT password_hash FROM user_credentials WHERE user_id = ?', [req.user.id]);
    if (!row) throw httpError(400, 'You have no password yet, because you sign in with another account. Sign out, choose “Forgot password?” and set one first.');
    if (!(await bcrypt.compare(req.valid.currentPassword, row.password_hash))) {
        log.security('auth.password_change_failed', { rid: req.id, uid: req.user.id });
        throw httpError(400, 'Current password is incorrect.');
    }
    await run('UPDATE user_credentials SET password_hash = ? WHERE user_id = ?', [await bcrypt.hash(req.valid.newPassword, BCRYPT_COST), req.user.id]);
    await revokeAllForUser(req.user.id, req.session.id);
    log.security('auth.password_changed', { rid: req.id, uid: req.user.id });
    res.json({ message: 'Password changed. Other sessions were signed out.' });
});

router.get('/user/sessions', async (req, res) => {
    const rows = await all(`SELECT id, created_at, last_seen_at, expires_at, ip, user_agent FROM sessions
                            WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY last_seen_at DESC`,
        [req.user.id, new Date().toISOString()]);
    res.json(rows.map(r => ({ ...r, current: r.id === req.session.id })));
});

router.delete('/user/sessions/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw httpError(404, 'Session not found.');
    const { changes } = await run(`UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
                                  WHERE id = ? AND user_id = ? AND revoked_at IS NULL`, [id, req.user.id]);
    if (!changes) throw httpError(404, 'Session not found.');
    log.security('auth.session_revoked', { rid: req.id, uid: req.user.id, level: 'info' });
    res.json({ message: 'Session signed out.' });
});

router.post('/user/upload-picture', (req, res, next) => avatarUpload.single('avatar')(req, res, err => {
    if (err) return next(httpError(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, err.code === 'LIMIT_FILE_SIZE' ? 'Image must be under 2 MB.' : 'Upload rejected.'));
    next();
}), async (req, res) => {
    if (!req.file) throw httpError(400, 'Upload a PNG, JPEG, WebP or GIF image under 2 MB.');
    let info;
    let data;
    try {
        info = await inspectImage(req.file.path, ['png', 'jpeg', 'webp', 'gif']);
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- path is server-generated (temp dir + multer server-chosen name), never user input
        data = await fs.promises.readFile(req.file.path);
    } catch (err) {
        log.security('upload.rejected', { rid: req.id, uid: req.user.id, kind: 'avatar', reason: err.message });
        throw err;
    } finally {
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- path is server-generated (temp dir + multer server-chosen name), never user input
        await fs.promises.unlink(req.file.path).catch(() => {});
    }
    // Re-encode through sharp: metadata is stripped by default (no withMetadata() call),
    // normalises encoding, and prevents polyglot / embedded-payload files.
    let processed;
    try {
        processed = await sharp(data, { animated: info.type === 'gif' })
            .toFormat(info.type)
            .toBuffer();
    } catch (sharpErr) {
        log.security('upload.rejected', { rid: req.id, uid: req.user.id, kind: 'avatar', reason: `re-encode failed: ${sharpErr.message}` });
        throw httpError(415, 'Image could not be processed. Try a different file.');
    }
    // Extension from magic-byte sniffing; name is fully random (no user-ID prefix).
    const finalName = req.file.filename.replace(/\.upload$/, info.ext);
    const avatarUrl = URL_PREFIX + finalName;
    await batch([
        ['INSERT INTO avatars (name, user_id, mime, data) VALUES (?, ?, ?, ?)', [finalName, req.user.id, mimeFor(finalName), processed]],
        ['UPDATE users SET avatar_url = ? WHERE id = ?', [avatarUrl, req.user.id]],
        ['DELETE FROM avatars WHERE user_id = ? AND name <> ?', [req.user.id, finalName]],
    ]);
    res.json({ message: 'Profile picture updated.', avatarUrl });
});

router.delete('/user/remove-picture', async (req, res) => {
    await batch([
        ['UPDATE users SET avatar_url = NULL WHERE id = ?', [req.user.id]],
        ['DELETE FROM avatars WHERE user_id = ?', [req.user.id]],
    ]);
    res.json({ message: 'Profile picture removed.' });
});

const DOC_PATTERNS = {
    Aadhaar: /^\d{12}$/,
    PAN: /^[A-Z]{5}\d{4}[A-Z]$/,
    DL: /^[A-Z0-9 -]{8,20}$/,
    Passport: /^[A-Z]\d{7}$/,
};
router.post('/user/verify-identity', validate({
    fullNameOnDoc: { type: 'string', required: true, min: 2, max: 120 },
    dob: { type: 'string', required: true, pattern: /^\d{4}-\d{2}-\d{2}$/ },
    docType: { type: 'string', required: true, enum: Object.keys(DOC_PATTERNS) },
    docNumber: { type: 'string', required: true, max: 20 },
}), async (req, res) => {
    const { fullNameOnDoc, dob, docType } = req.valid;
    const docNumber = req.valid.docNumber.toUpperCase();
    if (!DOC_PATTERNS[docType].test(docNumber)) throw httpError(400, `That is not a valid ${docType} number.`);
    const born = new Date(`${dob}T00:00:00Z`);
    const age = (Date.now() - born) / (365.25 * 86400000);
    if (Number.isNaN(born.getTime()) || age < 13 || age > 120) throw httpError(400, 'Enter a valid date of birth.');

    const existing = await get("SELECT id FROM identity_verifications WHERE user_id = ? AND verification_status IN ('Pending','Approved')", [req.user.id]);
    if (existing) throw httpError(409, 'You already have an active verification request.');
    await run(`INSERT INTO identity_verifications (user_id, document_type, document_number_hash, full_name_on_doc, dob_on_doc)
               VALUES (?, ?, ?, ?, ?)`, [req.user.id, docType, await bcrypt.hash(docNumber, BCRYPT_COST), fullNameOnDoc, dob]);
    log.security('account.identity_submitted', { rid: req.id, uid: req.user.id, level: 'info' });
    res.json({ message: 'Verification submitted for review.' });
});

router.delete('/user/account', validate({ password: { type: 'string', trim: false, required: true, max: 256 } }), async (req, res) => {
    const row = await get('SELECT password_hash FROM user_credentials WHERE user_id = ?', [req.user.id]);
    if (!row) throw httpError(400, 'You have no password yet, because you sign in with another account. Sign out, choose “Forgot password?” and set one first.');
    if (!(await bcrypt.compare(req.valid.password, row.password_hash))) {
        log.security('account.delete_failed', { rid: req.id, uid: req.user.id });
        throw httpError(400, 'Password is incorrect.');
    }
    await require('../integrations/gmail').stopWatcher(req.user.id);
    // ON DELETE CASCADE removes credentials, sessions, detections, Gmail secret, devices, resets, avatars.
    await run('DELETE FROM users WHERE id = ?', [req.user.id]);
    clearCookie(res);
    log.security('account.deleted', { rid: req.id, uid: req.user.id });
    res.json({ message: 'Your account and all associated data were deleted.' });
});

// ---------------------------------------------------------------- support
router.post('/support', rateLimit({ name: 'support-ip', windowMs: 60 * 60 * 1000, max: 10, keyFn: ipKey, perIp: true }), requireTurnstile, validate({
    name: { type: 'string', required: true, min: 2, max: 120 },
    email: { ...EMAIL, required: true },
    phone: { type: 'string', max: 20, pattern: /^\+?[\d\s()-]{6,20}$/, patternMessage: 'Enter a valid phone number.' },
    problem: { type: 'string', required: true, min: 10, max: 5000, label: 'Description' },
}), async (req, res) => {
    const session = await loadSession(req);
    const { name, email, phone, problem } = req.valid;
    await run('INSERT INTO support_tickets (user_id, name, email, phone_number, issue_description) VALUES (?, ?, ?, ?, ?)',
        [session?.user_id ?? null, name, email, phone || null, problem]);
    res.json({ message: 'Support ticket submitted.' });
});

module.exports = router;
module.exports.DOC_PATTERNS = DOC_PATTERNS;
