// Tests for DELETE /api/detections/:id
// Verifies that a user can delete their own detection, that the deletion is permanent,
// and that one user cannot delete another user's detection (ownership enforcement).

const { db } = require('./helpers');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const helpers = require('./helpers');

let srv, alice, bob;
let aliceDetectionId;

before(async () => {
    await db.migrate();
    srv = await helpers.startServer();
    alice = new helpers.Client(srv.base);
    bob   = new helpers.Client(srv.base);
    await alice.signup('alice-del@example.com');
    await bob.signup('bob-del@example.com');

    // Create a detection for Alice via the analyze endpoint.
    const r = await alice.post('/api/analyze/url', { url: 'https://example.com/' });
    assert.ok(r.status === 200 || r.status === 201, `analyze failed: ${r.status} ${r.text}`);
    aliceDetectionId = r.json.detection.id;
    assert.ok(aliceDetectionId > 0, 'detection id must be positive');
});

after(() => srv.stop());

test('owner can delete their own detection', async () => {
    const r = await alice.del(`/api/detections/${aliceDetectionId}`);
    assert.equal(r.status, 200, `expected 200, got ${r.status}: ${r.text}`);
    assert.ok(r.json.message, 'response should include a message');
});

test('deleted detection is no longer accessible', async () => {
    // After deletion in the previous test, GET should return 404.
    const r = await alice.get(`/api/detections/${aliceDetectionId}`);
    assert.equal(r.status, 404, `expected 404 after deletion, got ${r.status}`);
});

test('another user cannot delete a detection they do not own', async () => {
    // Create a fresh detection for Alice.
    const create = await alice.post('/api/analyze/url', { url: 'https://example.com/' });
    assert.ok(create.status === 200 || create.status === 201);
    const id = create.json.detection.id;

    // Bob tries to delete it — must get 404 (not 403, to avoid leaking existence).
    const r = await bob.del(`/api/detections/${id}`);
    assert.equal(r.status, 404, `Bob must get 404, not ${r.status}`);

    // Detection must still exist for Alice.
    const check = await alice.get(`/api/detections/${id}`);
    assert.equal(check.status, 200, 'Alice should still see her detection after Bob tried to delete it');
});

test('unauthenticated request returns 401', async () => {
    const anon = new helpers.Client(srv.base);
    const r = await anon.req('DELETE', `/api/detections/1`, { origin: srv.base, csrf: false });
    assert.ok(r.status === 401 || r.status === 403, `expected 401/403, got ${r.status}`);
});

test('invalid id returns 404', async () => {
    const r = await alice.del('/api/detections/0');
    assert.equal(r.status, 404);
    const r2 = await alice.del('/api/detections/abc');
    assert.equal(r2.status, 404);
});
