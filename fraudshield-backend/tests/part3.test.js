// Tests for Part 3 backend additions:
//   GET /api/detections?created_day=YYYY-MM-DD  — date-scoped filter
//   GET /api/report?before=N                    — previous-period comparison
//   PATCH /api/detections/:id                   — quick Safe/Scam (cross-user isolation)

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
    await alice.signup('alice-p3@example.com');
    await bob.signup('bob-p3@example.com');
});

after(() => srv.stop());

// ---- created_day filter

test('created_day filter returns only detections from that day', async () => {
    // Analyze a URL to create a detection, then filter by today.
    const r = await alice.post('/api/analyze/url', { url: 'https://example.com/' });
    assert.ok(r.status === 200 || r.status === 201, `analyze: ${r.status} ${r.text}`);
    const today = new Date().toISOString().slice(0, 10);
    const list = await alice.get(`/api/detections?created_day=${encodeURIComponent(today)}`);
    assert.equal(list.status, 200, `list: ${list.status}`);
    assert.ok(list.json.total > 0, 'at least one detection today');
    for (const d of list.json.items) {
        assert.equal(d.created_at.slice(0, 10), today, `all rows should be from ${today}`);
    }
});

test('created_day filter with a past date returns empty', async () => {
    const past = '2000-01-01';
    const r = await alice.get(`/api/detections?created_day=${encodeURIComponent(past)}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.total, 0, 'no detections on 2000-01-01');
});

test('malformed created_day is ignored (not 500)', async () => {
    const r = await alice.get('/api/detections?created_day=not-a-date');
    assert.equal(r.status, 200, 'invalid date should be ignored, not error');
});

test('created_day is scoped to the caller only', async () => {
    // Bob has no detections, so his created_day query returns 0 even though Alice has some.
    const today = new Date().toISOString().slice(0, 10);
    const r = await bob.get(`/api/detections?created_day=${encodeURIComponent(today)}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.total, 0, "Bob should not see Alice's detections");
});

// ---- report?before=N (previous-period comparison)

test('report?before=N returns a valid period response', async () => {
    const r = await alice.get('/api/report?days=7&before=7');
    assert.equal(r.status, 200, `report: ${r.status} ${r.text}`);
    assert.ok(r.json.total >= 0, 'total must be a number');
    assert.ok(r.json.byVerdict, 'byVerdict present');
    assert.ok(r.json.byStatus, 'byStatus present');
    // The "before" window should end before the "current" window starts.
    const prevTo = new Date(r.json.to);
    const prevFrom = new Date(r.json.from);
    assert.ok(prevFrom < prevTo, 'from < to');
});

test('report?before=0 equals report with no before param', async () => {
    const [plain, withZero] = await Promise.all([
        alice.get('/api/report?days=7'),
        alice.get('/api/report?days=7&before=0'),
    ]);
    assert.equal(plain.status, 200);
    assert.equal(withZero.status, 200);
    assert.equal(plain.json.total, withZero.json.total, 'same total');
});

test('report?before is scoped to the caller only', async () => {
    const r = await bob.get('/api/report?days=7&before=7');
    assert.equal(r.status, 200);
    assert.equal(r.json.total, 0, "Bob's previous period should be empty");
});

// ---- PATCH /detections/:id cross-user (quick Safe/Scam)

test('PATCH status: owner can update their own detection', async () => {
    const create = await alice.post('/api/analyze/url', { url: 'https://example.com/' });
    assert.ok(create.status === 200 || create.status === 201);
    const id = create.json.detection.id;
    const r = await alice.patch(`/api/detections/${id}`, { status: 'false_positive' });
    assert.equal(r.status, 200, `owner patch: ${r.status} ${r.text}`);
    assert.equal(r.json.status, 'false_positive');
});

test('PATCH status: another user cannot update someone else\'s detection', async () => {
    const create = await alice.post('/api/analyze/url', { url: 'https://example.com/' });
    assert.ok(create.status === 200 || create.status === 201);
    const id = create.json.detection.id;
    const r = await bob.patch(`/api/detections/${id}`, { status: 'acknowledged' });
    assert.equal(r.status, 404, `cross-user patch must return 404, got ${r.status}`);
    // Verify status was not changed
    const check = await alice.get(`/api/detections/${id}`);
    assert.notEqual(check.json.detection.status, 'acknowledged', 'status must be unchanged');
});

test('PATCH status: invalid status value is rejected', async () => {
    const create = await alice.post('/api/analyze/url', { url: 'https://example.com/' });
    assert.ok(create.status === 200 || create.status === 201);
    const id = create.json.detection.id;
    const r = await alice.patch(`/api/detections/${id}`, { status: 'hacked' });
    assert.ok(r.status >= 400 && r.status < 500, `invalid status must be 4xx, got ${r.status}`);
});

test('PATCH status: unauthenticated request is rejected', async () => {
    const anon = new helpers.Client(srv.base);
    const r = await anon.req('PATCH', '/api/detections/1', { body: { status: 'resolved' }, origin: srv.base, csrf: false });
    assert.ok(r.status === 401 || r.status === 403, `expected 401/403, got ${r.status}`);
});
