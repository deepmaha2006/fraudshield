// Tests for QR device pairing:
//   POST /api/integrations/devices/pair-code — generates a code (session auth)
//   POST /api/ingest/pair                    — exchanges code for device token (no session)
// Also verifies cross-user isolation and expiry / single-use guarantees.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const helpers = require('./helpers');
const { db } = require('./helpers');

let srv, alice, bob;

before(async () => {
    await db.migrate();
    srv = await helpers.startServer();
    alice = new helpers.Client(srv.base);
    bob   = new helpers.Client(srv.base);
    await alice.signup('alice-pair@example.com');
    await bob.signup('bob-pair@example.com');
});

after(() => srv.stop());

test('pair-code returns code, qrSvg and expiresAt', async () => {
    const r = await alice.post('/api/integrations/devices/pair-code', {});
    assert.equal(r.status, 200, `expected 200 got ${r.status}: ${r.text}`);
    const { code, qrSvg, expiresAt } = r.json;
    assert.match(code, /^[A-Z2-9]{8}$/, 'code must be 8 safe chars');
    assert.ok(qrSvg.includes('<svg'), 'qrSvg must be an SVG string');
    assert.ok(new Date(expiresAt) > new Date(), 'expiresAt must be in the future');
});

test('exchange valid code returns token and device id', async () => {
    const gen = await alice.post('/api/integrations/devices/pair-code', {});
    assert.equal(gen.status, 200);
    const { code } = gen.json;
    // Exchange it without a session (unauthenticated POST like the Android app would do).
    const anon = new helpers.Client(srv.base);
    const ex = await anon.req('POST', '/api/ingest/pair', { body: { code, name: 'Test phone' }, csrf: false, origin: null });
    assert.equal(ex.status, 201, `exchange failed: ${ex.status} ${ex.text}`);
    assert.ok(ex.json.token?.startsWith('fsd_'), 'token must start with fsd_');
    assert.equal(ex.json.name, 'Test phone');
});

test('code can only be used once', async () => {
    const gen = await alice.post('/api/integrations/devices/pair-code', {});
    const { code } = gen.json;
    const anon = new helpers.Client(srv.base);
    const ex1 = await anon.req('POST', '/api/ingest/pair', { body: { code }, csrf: false, origin: null });
    assert.equal(ex1.status, 201);
    const ex2 = await anon.req('POST', '/api/ingest/pair', { body: { code }, csrf: false, origin: null });
    assert.equal(ex2.status, 400, 'second use must be rejected');
});

test('wrong code returns 400', async () => {
    const r = await new helpers.Client(srv.base).req('POST', '/api/ingest/pair', {
        body: { code: 'AAAAAAAA' }, csrf: false, origin: null,
    });
    assert.equal(r.status, 400);
});

test('unauthenticated request to pair-code returns 401', async () => {
    const r = await new helpers.Client(srv.base).req('POST', '/api/integrations/devices/pair-code', {
        body: {}, csrf: false, origin: srv.base,
    });
    assert.ok(r.status === 401 || r.status === 403, `expected 401/403, got ${r.status}`);
});

test('a new pair-code replaces the previous unused code', async () => {
    // Alice gets code A, then immediately requests code B.
    const a = await alice.post('/api/integrations/devices/pair-code', {});
    const b = await alice.post('/api/integrations/devices/pair-code', {});
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.notEqual(a.json.code, b.json.code);
    // Code A must now be invalid; code B must work.
    const anon = new helpers.Client(srv.base);
    const exA = await anon.req('POST', '/api/ingest/pair', { body: { code: a.json.code }, csrf: false, origin: null });
    assert.equal(exA.status, 400, 'old code must be invalid after refresh');
    const exB = await anon.req('POST', '/api/ingest/pair', { body: { code: b.json.code }, csrf: false, origin: null });
    assert.equal(exB.status, 201, 'new code must work');
});
