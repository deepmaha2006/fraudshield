// Continue with Google / GitHub / Apple, and the picture check.
const crypto = require('node:crypto');
const apple = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'g-id', GOOGLE_CLIENT_SECRET: 'g-secret', GITHUB_CLIENT_ID: 'h-id', GITHUB_CLIENT_SECRET: 'h-secret',
    APPLE_CLIENT_ID: 'a-id', APPLE_TEAM_ID: 'TEAM', APPLE_KEY_ID: 'KEY', APPLE_PRIVATE_KEY: apple.privateKey.export({ type: 'pkcs8', format: 'pem' }).replace(/\n/g, '\\n') });
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, Client, uniqueEmail, db, outbox } = require('./helpers');
const captcha = require('../lib/captcha');

let srv;
const real = globalThis.fetch, sent = [];
let provider = {}; // what the pretend provider says next
const idToken = claims => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;
before(async () => {
    srv = await startServer();
    globalThis.fetch = async (url, o = {}) => {
        const u = new URL(url), json = d => new Response(JSON.stringify(d));
        if (u.hostname === '127.0.0.1') return real(url, o);
        sent.push({ host: u.host, path: u.pathname, body: o.body && Object.fromEntries(o.body), auth: o.headers?.authorization });
        if (provider.down) return new Response('oops', { status: 500 });
        if (u.host === 'oauth2.googleapis.com') return json({ id_token: idToken({ iss: 'https://accounts.google.com', aud: 'g-id', exp: Date.now() / 1000 + 60, ...provider }) });
        if (u.host === 'appleid.apple.com') return json({ id_token: idToken({ iss: 'https://appleid.apple.com', aud: 'a-id', exp: Date.now() / 1000 + 60, ...provider }) });
        if (u.pathname === '/login/oauth/access_token') return json({ access_token: 'gh-token' });
        if (u.pathname === '/user') return json({ id: provider.id, login: 'octo', name: null });
        if (u.pathname === '/user/emails') return json(provider.mails);
        throw new Error(`unexpected ${url}`);
    };
});
after(async () => { globalThis.fetch = real; await srv?.stop(); });

/** Presses the button and comes back from the provider. */
async function go(name, says, { c = new Client(srv.base), app = '', change = {} } = {}) {
    const start = await c.get(`/api/auth/${name}/start${app && `?app=${app}`}`);
    assert.equal(start.status, 303);
    const to = new URL(start.headers.get('location')), q = Object.fromEntries(to.searchParams);
    provider = { nonce: q.nonce, ...says };
    const answer = { code: 'the-code', state: q.state, ...change };
    const back = name === 'apple'
        ? await c.req('POST', '/api/auth/apple/callback', { raw: new URLSearchParams({ ...answer, user: JSON.stringify({ name: { firstName: 'Asha', lastName: 'Rao' } }) }).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' }, origin: 'https://appleid.apple.com' })
        : await c.get(`/api/auth/${name}/callback?${new URLSearchParams(answer)}`);
    return { c, q, to, start, back, where: back.headers.get('location') };
}
const me = async c => (await c.get('/api/session')).json.user;

test('Google: a new user gets a confirmed account and a session', async () => {
    const email = uniqueEmail('goo');
    const r = await go('google', { sub: '1', email: email.toUpperCase(), email_verified: true, name: 'Asha <b>Rao</b>' });
    assert.equal(r.to.host, 'accounts.google.com');
    assert.equal(r.q.redirect_uri, `${srv.base}/api/auth/google/callback`);
    assert.equal(r.q.code_challenge_method, 'S256');
    assert.match(r.start.setCookie[0], /HttpOnly.*SameSite=Lax/);
    assert.equal(r.where, '/dashboard.html');
    assert.equal(crypto.createHash('sha256').update(sent.at(-1).body.code_verifier).digest('base64url'), r.q.code_challenge);
    assert.equal((await me(r.c)).email, email);
    assert.doesNotMatch((await me(r.c)).name, /[<>]/);
    assert.ok((await db.get('SELECT email_verified_at v FROM users WHERE email = ?', [email])).v);
    // The next time it is the same account, even with another address.
    const again = await go('google', { sub: '1', email: uniqueEmail('new'), email_verified: true });
    assert.equal((await me(again.c)).email, email);
});

test('GitHub: only the confirmed main address counts; Apple: signed secret, form answer, first name', async () => {
    const email = uniqueEmail('git');
    const r = await go('github', { id: 77, mails: [{ email: 'x@y.z', primary: false, verified: true }, { email, primary: true, verified: true }] });
    assert.equal((await me(r.c)).email, email);
    const no = await go('github', { id: 78, mails: [{ email: uniqueEmail(), primary: true, verified: false }] });
    assert.equal(no.where, '/login.html#error=email');
    const mail = uniqueEmail('app'), a = await go('apple', { sub: 'a1', email: mail, email_verified: 'true' });
    assert.match(a.start.setCookie[0], /SameSite=None/);
    assert.deepEqual(await me(a.c), { name: 'Asha Rao', email: mail, avatarUrl: null });
    const [h, p, s] = sent.at(-1).body.client_secret.split('.');
    assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: apple.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
});

test('a foreign, repeated, cancelled or broken answer signs nobody in', async () => {
    const good = { sub: '9', email: uniqueEmail('bad'), email_verified: true };
    const out = async (r, why) => { assert.equal(r.where, `/login.html#error=${why}`); assert.equal((await r.c.get('/api/session')).status, 401); };
    await out(await go('google', good, { change: { state: 'other' } }), 'expired');
    await out(await go('google', good, { change: { code: '', error: 'access_denied', state: undefined } }), 'expired');
    await out(await go('google', { ...good, nonce: 'other' }), 'provider');
    await out(await go('google', { ...good, aud: 'someone-else' }), 'provider');
    await out(await go('google', { ...good, exp: 5 }), 'provider');
    await out(await go('google', { ...good, email_verified: false }), 'email');
    await out(await go('google', { down: true }), 'provider');
    const c = new Client(srv.base), r = await go('google', good, { c });
    c.cookies.set('fs_social', r.start.setCookie[0].match(/=([^;]+)/)[1]); // the same answer a second time
    assert.equal((await c.get(`/api/auth/google/callback?code=x&state=${r.q.state}`)).headers.get('location'), '/login.html#error=expired');
    assert.equal((await c.get('/api/auth/facebook/start')).status, 404);
    assert.equal((await c.req('POST', '/api/auth/google/callback', { raw: '', origin: 'https://evil.example' })).status, 403);
});

test('an existing account: confirmed is joined, unconfirmed is taken back from whoever made it', async () => {
    const sure = uniqueEmail('sure'), old = await new Client(srv.base).signup(sure);
    await db.run("UPDATE users SET email_verified_at = '2026-01-01' WHERE email = ?", [sure]);
    assert.equal((await me((await go('google', { sub: 's1', email: sure, email_verified: true })).c)).email, sure);
    assert.equal((await old.get('/api/session')).status, 200);
    assert.equal((await new Client(srv.base).login(sure)).status, 200);

    // Somebody signs up with an address that is not theirs and waits for the owner.
    const mail = uniqueEmail('victim'), thief = await new Client(srv.base).signup(mail);
    const phone = await thief.post('/api/integrations/devices', { name: 'thief' });
    const owner = await go('google', { sub: 's2', email: mail, email_verified: true });
    assert.equal((await me(owner.c)).email, mail);
    assert.equal((await thief.get('/api/session')).status, 401);
    assert.equal((await new Client(srv.base).login(mail)).status, 401);
    assert.equal((await thief.get('/api/ingest/alerts', { headers: { 'x-device-token': phone.json.token } })).status, 401);
});

test('someone without a password can set one with "Forgot password?"', async () => {
    const email = uniqueEmail('nopw'), { c } = await go('google', { sub: 'n1', email, email_verified: true });
    c.csrf = (await c.get('/api/session')).json.csrf;
    const r = await c.post('/api/user/change-password', { currentPassword: 'x', newPassword: 'New-Password-1' });
    assert.match(r.json.message, /no password yet/);
    await c.post('/api/password/forgot', { email });
    const token = outbox.at(-1).text.match(/token=([\w-]+)/)[1];
    assert.equal((await c.post('/api/password/reset', { token, newPassword: 'New-Password-1' })).status, 200);
    assert.equal((await new Client(srv.base).login(email, 'New-Password-1')).status, 200);
});

test('Android: the code works once, and only with the secret of the app that asked', async () => {
    const secret = crypto.randomBytes(32).toString('base64url'), app = crypto.createHash('sha256').update(secret).digest('base64url');
    const says = { sub: 'and1', email: uniqueEmail('and'), email_verified: true };
    const { c, where } = await go('google', says, { app });
    assert.match(where, /^\/app-login\.html#code=/);
    assert.equal((await c.get('/api/session')).status, 401, 'the browser itself is not signed in');
    const code = decodeURIComponent(where.split('code=')[1]), web = new Client(srv.base);
    assert.equal((await web.post('/api/auth/app', { code, secret: 'x'.repeat(43) })).status, 400);
    assert.equal((await web.post('/api/auth/app', { code, secret }, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await web.post('/api/auth/app', { code, secret })).status, 200);
    assert.equal((await me(web)).email, says.email);
    assert.equal((await new Client(srv.base).post('/api/auth/app', { code, secret })).status, 400);
    assert.equal((await c.get('/api/auth/google/start?app=short')).status, 400);
});

// ------------------------------------------------------------ picture check
const answerOf = token => JSON.parse(require('../lib/secrets').decrypt(token)).answer;

test('picture check: names are not sent, an answer counts once, a pass five times', async () => {
    const c = new Client(srv.base), { json: t, text } = await c.get('/api/captcha');
    assert.match(t.image, /^data:image\/webp;base64,/);
    assert.deepEqual(Object.keys(t).sort(), ['image', 'prompt', 'token']);
    assert.doesNotMatch(text, /answer/);
    const right = answerOf(t.token);
    assert.ok(right.length === 3 || right.length === 4);
    const ok = await c.post('/api/captcha/check', { token: t.token, answer: [...right].reverse() });
    assert.equal(ok.status, 200);
    assert.equal((await c.post('/api/captcha/check', { token: t.token, answer: right })).status, 400, 'used');
    const t2 = (await c.get('/api/captcha')).json;
    assert.equal((await c.post('/api/captcha/check', { token: t2.token, answer: [0, 1, 2, 3, 4, 5, 6, 7, 8] })).status, 400);
    assert.equal((await c.post('/api/captcha/check', { token: t2.token, answer: answerOf(t2.token) })).status, 400, 'one try per picture');
    for (const bad of [{}, { token: 5, answer: 'x' }, { token: ok.json.pass, answer: [] }]) assert.equal((await c.post('/api/captcha/check', bad)).status, 400);
    for (let i = 0; i < 5; i++) assert.equal(await captcha.usePass(ok.json.pass), true);
    assert.equal(await captcha.usePass(ok.json.pass), false);
    assert.equal(await captcha.usePass(t.token), false, 'a task is not a pass');
});

test('picture check: sign-in and sign-up refuse to work without it', async () => {
    process.env.TEST_PICTURE_CHECK = '1';
    try {
        const c = new Client(srv.base), email = uniqueEmail('pic');
        const data = { fullName: 'Pic Test', email, password: 'Correct-Horse-9', termsAccepted: true };
        assert.equal((await c.post('/api/register', data)).json.code, 'picture-check');
        const w = (await c.get('/api/captcha?words=1')).json;
        assert.equal(w.choices.length, 4);
        const { pass } = (await c.post('/api/captcha/check', { token: w.token, answer: answerOf(w.token) })).json;
        assert.equal((await c.post('/api/register', { ...data, 'captcha-pass': pass })).status, 201);
        assert.equal((await c.post('/api/login', { email, password: data.password })).status, 400);
        assert.equal((await c.post('/api/login', { email, password: 'wrong', 'captcha-pass': pass })).status, 401);
        assert.equal((await c.post('/api/login', { email, password: data.password, 'captcha-pass': pass })).status, 200, 'no new pictures after a typo');
    } finally { delete process.env.TEST_PICTURE_CHECK; }
});
