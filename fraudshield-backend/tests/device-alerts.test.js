// GET /api/ingest/alerts : what the Android app asks in the background, with its device token.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const helpers = require('./helpers');
const { recordDetection } = require('../lib/detections');

let srv, alice, bob;
const phone = {};
const ask = (token, q = '') => fetch(`${srv.base}/api/ingest/alerts${q}`, { headers: token ? { authorization: `Device ${token}` } : {} });
const add = async (c, source, verdict, risk) => {
    const { id } = (await helpers.db.get('SELECT id FROM users WHERE email = ?', [c.email]));
    return Number((await recordDetection(id, { source, sender: 'x@example.com', target: 'secret text of the message', report: { kind: 'message', risk, verdict, confidence: 80, summary: 'Test' } })).id);
};

before(async () => {
    srv = await helpers.startServer();
    alice = await new helpers.Client(srv.base).signup('alice-alerts@example.com');
    bob = await new helpers.Client(srv.base).signup('bob-alerts@example.com');
    alice.email = 'alice-alerts@example.com'; bob.email = 'bob-alerts@example.com';
    for (const c of [alice, bob]) { const r = await c.post('/api/integrations/devices', { name: 'Phone' }); phone[c.email] = r.json; }
});
after(() => srv.stop());

test('needs a valid device token', async () => {
    assert.equal((await ask()).status, 401);
    assert.equal((await ask('fsd_wrong')).status, 401);
});

test('the first question only sets the start, then new warnings arrive once', async () => {
    const t = phone[alice.email].token;
    const old = await add(alice, 'gmail', 'malicious', 90);
    const first = await (await ask(t)).json();
    assert.deepEqual(first, { cursor: old, items: [] });

    const bad = await add(alice, 'gmail', 'malicious', 92);
    await add(alice, 'gmail', 'legit', 2);      // nothing to warn about
    await add(alice, 'manual', 'malicious', 92); // checked by hand
    const odd = await add(alice, 'sms', 'suspicious', 45);
    await add(bob, 'gmail', 'malicious', 99);    // another account
    const next = await (await ask(t, `?after=${first.cursor}`)).json();
    assert.deepEqual(next.items.map(d => Number(d.id)), [bad, odd]);
    assert.ok(!JSON.stringify(next).includes('secret text'), 'message text is not repeated in alerts');
    assert.deepEqual(await (await ask(t, `?after=${next.cursor}`)).json(), { cursor: next.cursor, items: [] });
});

test('rejects a broken cursor and a removed phone', async () => {
    const { token, id } = phone[bob.email];
    assert.equal((await ask(token, '?after=1%20OR%201=1')).status, 400);
    assert.equal((await bob.del(`/api/integrations/devices/${id}`)).status, 200);
    assert.equal((await ask(token)).status, 401);
});
