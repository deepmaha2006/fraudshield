// Guards for faults that broke sign-in in production: element order, missing ids, and host routing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const pages = fs.readdirSync(path.join(root, 'public')).filter(f => f.endsWith('.html'));

test('every element landing.js looks up exists, and stands before the script', () => {
    const html = read('public/index.html');
    const at = html.indexOf('js/landing.js');
    assert.ok(at > 0);
    const ids = new Set([...read('public/js/landing.js').matchAll(/\$\('([\w-]+)'\)/g)].map(m => m[1]));
    assert.ok(ids.has('support-form') && ids.has('nav-auth'));
    for (const id of ids) {
        const pos = html.indexOf(`id="${id}"`);
        assert.ok(pos > 0, `index.html has no #${id}`);
        assert.ok(pos < at, `#${id} must come before landing.js`);
    }
});

test('no page has duplicate ids or inline scripts (the CSP blocks them)', () => {
    for (const p of pages) {
        const html = read(`public/${p}`);
        const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
        assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], `${p}: duplicate ids`);
        assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/i, `${p}: inline script`);
    }
});

test('every local script and stylesheet a page asks for exists', () => {
    for (const p of pages) {
        for (const [, url] of read(`public/${p}`).matchAll(/(?:src|href)="(\/?(?:js|css)\/[^"?]+)/g)) {
            assert.ok(fs.existsSync(path.join(root, 'public', url)), `${p}: ${url} is missing`);
        }
    }
});

test('vercel.json in this folder sends all server paths to the function', () => {
    const cfg = JSON.parse(read('vercel.json'));
    // eslint-disable-next-line security/detect-non-literal-regexp -- patterns come from our own vercel.json
    const hits = url => cfg.rewrites.some(r => new RegExp(`^${r.source}$`).test(url) && r.destination === '/api/index');
    for (const u of ['/api/login', '/api/register', '/api/session', '/api/app-config', '/api/integrations/gmail/sync', '/api/ingest/sms', '/uploads/avatars/a.png', '/healthz', '/readyz']) assert.ok(hits(u), u);
    assert.ok(!hits('/dashboard.html'));
    assert.ok(cfg.functions['api/index.js']);
});

test('sign-in and sign-up exist only as pages: no side panel, and nothing still links to one', () => {
    const files = ['css', 'js'].flatMap(d => fs.readdirSync(path.join(root, 'public', d)).filter(f => /\.(css|js)$/.test(f)).map(f => `public/${d}/${f}`)).concat(pages.map(p => `public/${p}`));
    for (const f of files) {
        const text = read(f);
        assert.doesNotMatch(text, /fs-dialog|modal-(login|signup|forgot)|data-(open|switch)=/, f);
        assert.doesNotMatch(text, /(index\.html|["'(]\/)#(login|signup|forgot)/, `${f} links to the old panel`);
    }
    assert.match(read('public/js/core.js'), /toLogin = \(\) => \{ mem\.drop\(\); location\.replace\(`\/login\.html/);
    // Old addresses from e-mails and installed apps lead to the pages.
    for (const h of ['login', 'signup', 'forgot']) assert.match(read('public/js/landing.js'), new RegExp(`'#${h}': '/(login|signup)\\.html`)); // eslint-disable-line security/detect-non-literal-regexp -- fixed words
});

test('both pages have the three buttons, the picture check and the Cloudflare check', () => {
    for (const p of ['login', 'signup']) {
        const html = read(`public/${p}.html`);
        for (const name of ['google', 'github', 'apple']) assert.ok(html.includes(`href="/api/auth/${name}/start"`), `${p}: ${name}`);
        for (const id of [`pictures-${p}`, `turnstile-${p}`]) assert.ok(html.includes(`id="${id}"`), `${p}: ${id}`);
    }
});
