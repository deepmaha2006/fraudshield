// routes/social.js: "Continue with Google / GitHub / Apple".
//
//   website   start -> provider -> callback -> session cookie -> dashboard
//   Android   start?app=<hash> in the phone's browser -> provider -> callback -> /app-login.html#<code> -> the app
//             -> POST /auth/app with the code and the secret behind the hash -> session cookie inside the app
// Google refuses sign-in inside an app's own web view, so the app has to go through the browser.

const express = require('express');
const config = require('../lib/config');
const { run, get, batch } = require('../db');
const { log } = require('../lib/logger');
const { randomToken } = require('../lib/secrets');
const { createSession, parseCookies } = require('../lib/sessions');
const { rateLimit, validate, httpError, EMAIL } = require('../lib/http');
const { seal, unseal, spend } = require('../lib/captcha');
const { PROVIDERS, available, startUrl } = require('../lib/social');
const crypto = require('crypto');

const router = express.Router();
const COOKIE = config.cookieSecure ? '__Host-fs_social' : 'fs_social';
const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const limiter = rateLimit({ name: 'social-ip', windowMs: 15 * 60 * 1000, max: 40, keyFn: req => req.ip, perIp: true, message: 'Too many attempts from this network. Try again in 15 minutes.' });

const redirectFor = (req, name) => `${config.publicBaseUrl || `${req.protocol}://${req.get('host')}`}/api/auth/${name}/callback`;
// Apple comes back with a POST from its own site; a Lax cookie would not be sent along.
const cookie = (value, age, name) => `${COOKIE}=${value}; Path=/; HttpOnly; Max-Age=${age}; SameSite=${PROVIDERS[name].post ? 'None' : 'Lax'}${config.cookieSecure ? '; Secure' : ''}`;
const back = (res, page) => res.redirect(303, page);

router.param('provider', (req, res, next, name) => next(available().includes(name) ? undefined : httpError(404, 'This way to sign in is not switched on.')));

router.get('/auth/:provider/start', limiter, (req, res) => {
    const name = req.params.provider, app = String(req.query.app ?? '');
    if (app && !/^[\w-]{43}$/.test(app)) throw httpError(400, 'Update the Smailert app and try again.');
    const flow = { provider: name, state: randomToken(24), nonce: randomToken(24), verifier: randomToken(48), app };
    res.append('Set-Cookie', cookie(encodeURIComponent(seal('social', flow)), 600, name));
    back(res, startUrl(name, { ...flow, redirect: redirectFor(req, name) }));
});

/** Finds or makes the account. An e-mail address counts only when the provider has confirmed it. */
async function accountFor(provider, who) {
    const known = () => get('SELECT u.id, u.full_name, u.email FROM user_identities i JOIN users u ON u.id = i.user_id WHERE i.provider = ? AND i.subject = ?', [provider, who.subject]);
    const user = await known();
    if (user) return user;

    const email = String(who.email || '').trim().toLowerCase();
    if (!who.verified || email.length > EMAIL.max || !EMAIL.pattern.test(email)) throw httpError(400, 'email');
    const link = ['INSERT INTO user_identities (provider, subject, user_id) SELECT ?, ?, id FROM users WHERE lower(email) = ?', [provider, who.subject, email]];
    const same = await get('SELECT id, email_verified_at FROM users WHERE lower(email) = ?', [email]);
    if (same?.email_verified_at) await run(...link);
    else if (same) {
        // Nobody ever proved that the first account belongs to this address. Whoever made it could still know its
        // password, so everything that opens the account is removed before its owner moves in.
        const mine = '(SELECT id FROM users WHERE lower(email) = ?)';
        await batch([
            [`DELETE FROM user_credentials WHERE user_id = ${mine}`, [email]],
            [`DELETE FROM devices WHERE user_id = ${mine}`, [email]],
            [`DELETE FROM device_pair_codes WHERE user_id = ${mine}`, [email]],
            [`DELETE FROM password_resets WHERE user_id = ${mine}`, [email]],
            [`UPDATE sessions SET revoked_at = ${NOW} WHERE revoked_at IS NULL AND user_id = ${mine}`, [email]],
            [`UPDATE users SET email_verified_at = ${NOW} WHERE lower(email) = ?`, [email]],
            link,
        ]);
        log.security('auth.social_claimed_unverified', { uid: same.id, provider });
    } else {
        if (!config.allowRegistration) throw httpError(403, 'closed');
        const name = String(who.name || '').replace(/[\0<>]/g, '').trim().slice(0, 120) || email.split('@')[0];
        await batch([[`INSERT INTO users (full_name, email, email_verified_at) VALUES (?, ?, ${NOW})`, [name, email]], link]);
        log.security('account.registered', { provider, level: 'info' });
    }
    return known();
}

async function callback(req, res) {
    const name = req.params.provider, input = PROVIDERS[name].post ? req.body || {} : req.query;
    const flow = unseal('social', parseCookies(req.headers.cookie)[COOKIE]);
    res.append('Set-Cookie', cookie('', 0, name));
    const fail = why => {
        log.security('auth.social_failed', { rid: req.id, ip: req.ip, provider: name, why, level: 'info' });
        back(res, flow?.app ? `/app-login.html#error=${why}` : `/login.html#error=${why}`);
    };
    if (!flow || flow.provider !== name || input.state !== flow.state) return fail('expired');
    if (input.error || typeof input.code !== 'string') return fail('cancelled');
    if (!await spend(flow)) return fail('expired');
    let user;
    try {
        const who = await PROVIDERS[name].who({ code: input.code, verifier: flow.verifier, nonce: flow.nonce, redirect: redirectFor(req, name), user: input.user });
        user = await accountFor(name, who);
    } catch (err) {
        if (err.expose && ['email', 'closed'].includes(err.message)) return fail(err.message);
        log.error('auth.social_error', { rid: req.id, provider: name, err });
        return fail('provider');
    }
    if (flow.app) return back(res, `/app-login.html#code=${encodeURIComponent(seal('app-login', { uid: user.id, app: flow.app }, 2 * 60 * 1000))}`);
    await createSession(res, user, req);
    log.security('auth.login_succeeded', { rid: req.id, ip: req.ip, uid: user.id, provider: name, level: 'info' });
    back(res, '/dashboard.html');
}
router.get('/auth/:provider/callback', limiter, (req, res, next) => PROVIDERS[req.params.provider].post ? next(httpError(405, 'Not allowed.')) : callback(req, res));
router.post('/auth/:provider/callback', limiter, express.urlencoded({ extended: false, limit: '20kb' }), (req, res, next) => PROVIDERS[req.params.provider].post ? callback(req, res) : next(httpError(405, 'Not allowed.')));

// The app proves with the secret behind the hash that it started this sign-in. A copied code is useless.
router.post('/auth/app', limiter, validate({
    code: { type: 'string', required: true, max: 2000 },
    secret: { type: 'string', required: true, min: 40, max: 100, pattern: /^[\w-]+$/ },
}), async (req, res) => {
    const c = unseal('app-login', req.valid.code);
    if (!c || crypto.createHash('sha256').update(req.valid.secret).digest('base64url') !== c.app || !await spend(c)) throw httpError(400, 'This sign-in has expired. Please try again.');
    const user = await get('SELECT id, full_name, email FROM users WHERE id = ?', [c.uid]);
    if (!user) throw httpError(400, 'This sign-in has expired. Please try again.');
    await createSession(res, user, req);
    log.security('auth.login_succeeded', { rid: req.id, ip: req.ip, uid: user.id, provider: 'app', level: 'info' });
    res.json({ message: 'Signed in.' });
});

module.exports = router;
