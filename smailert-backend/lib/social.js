// lib/social.js: talking to Google, GitHub and Apple. No library: three requests each.
// Every provider ends in the same shape: { subject, email, verified, name }.

const crypto = require('crypto');
const config = require('./config');

const TIMEOUT = 10000;
async function ask(url, options = {}) {
    const res = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT), headers: { accept: 'application/json', 'user-agent': 'Smailert', ...options.headers } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new Error(`${new URL(url).host}: ${data.error || `HTTP ${res.status}`}`); // never the body: it can hold tokens
    return data;
}
const form = data => ({ method: 'POST', body: new URLSearchParams(data) });

/** The signed statement about the user. It comes straight from the provider over TLS, so OpenID Connect asks for these checks, not for the signature. */
function readIdToken(token, { issuers, audience, nonce }) {
    const c = JSON.parse(Buffer.from(String(token).split('.')[1] || '', 'base64url').toString());
    if (!issuers.includes(c.iss) || c.aud !== audience || !(c.exp * 1000 > Date.now()) || c.nonce !== nonce) throw new Error('The statement of the provider does not belong to this sign-in.');
    return { subject: String(c.sub), email: c.email, verified: c.email_verified === true || c.email_verified === 'true', name: c.name };
}

/** Apple wants a freshly signed secret in place of a fixed one. */
function appleSecret({ team, keyId, key, id }) {
    const part = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
    const text = `${part({ alg: 'ES256', kid: keyId })}.${part({ iss: team, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: id })}`;
    return `${text}.${crypto.sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

const PROVIDERS = {
    google: {
        label: 'Google', page: 'https://accounts.google.com/o/oauth2/v2/auth', pkce: true, extra: { scope: 'openid email profile', prompt: 'select_account' },
        async who({ code, verifier, nonce, redirect }) {
            const { id, secret } = config.social.google;
            const t = await ask('https://oauth2.googleapis.com/token', form({ grant_type: 'authorization_code', code, client_id: id, client_secret: secret, redirect_uri: redirect, code_verifier: verifier }));
            return readIdToken(t.id_token, { issuers: ['https://accounts.google.com', 'accounts.google.com'], audience: id, nonce });
        },
    },
    github: {
        label: 'GitHub', page: 'https://github.com/login/oauth/authorize', pkce: true, extra: { scope: 'read:user user:email' },
        async who({ code, verifier, redirect }) {
            const { id, secret } = config.social.github;
            const t = await ask('https://github.com/login/oauth/access_token', form({ code, client_id: id, client_secret: secret, redirect_uri: redirect, code_verifier: verifier }));
            const headers = { authorization: `Bearer ${t.access_token}` };
            const [me, mails] = await Promise.all([ask('https://api.github.com/user', { headers }), ask('https://api.github.com/user/emails', { headers })]);
            const mail = mails.find(m => m.primary && m.verified);
            return { subject: String(me.id), email: mail?.email, verified: Boolean(mail), name: me.name || me.login };
        },
    },
    apple: {
        // Apple sends the answer as a form from its own site when the e-mail is asked for.
        label: 'Apple', page: 'https://appleid.apple.com/auth/authorize', post: true, extra: { scope: 'name email', response_mode: 'form_post' },
        async who({ code, nonce, redirect, user }) {
            const a = config.social.apple;
            const t = await ask('https://appleid.apple.com/auth/token', form({ grant_type: 'authorization_code', code, client_id: a.id, client_secret: appleSecret(a), redirect_uri: redirect }));
            const me = readIdToken(t.id_token, { issuers: ['https://appleid.apple.com'], audience: a.id, nonce });
            try { const n = JSON.parse(user).name; me.name = [n.firstName, n.lastName].filter(Boolean).join(' '); } catch { /* only sent the first time */ }
            return me;
        },
    },
};

/** The providers that have keys, in the order of the buttons. */
const available = () => Object.keys(PROVIDERS).filter(p => config.social[p]);

function startUrl(name, { state, nonce, verifier, redirect }) {
    const p = PROVIDERS[name], u = new URL(p.page);
    const q = { client_id: config.social[name].id, redirect_uri: redirect, response_type: 'code', state, ...p.extra };
    if (name !== 'github') q.nonce = nonce;
    if (p.pkce) Object.assign(q, { code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
    for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
    return u.href;
}

module.exports = { PROVIDERS, available, startUrl, readIdToken, appleSecret };
