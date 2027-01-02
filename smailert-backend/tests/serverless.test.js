// Behaviour on serverless hosts (Vercel): database calls, start-up failures, polling, scheduled job.
process.env.SERVERLESS = '1';
process.env.CRON_SECRET = 'test-cron-secret-0123456789';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startServer, Client, uniqueEmail, db } = require('./helpers');
const { recordDetection } = require('../lib/detections');
const d1 = require('../lib/d1');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await srv?.stop(); });

const report = { kind: 'url', risk: 10, verdict: 'legit', confidence: 90, summary: 't', signals: [] };

test('D1: reads are asked again, writes never, mistakes at once', async () => {
    const answers = [], seen = [];
    const server = http.createServer(async (req, res) => {
        let body = ''; for await (const c of req) body += c;
        seen.push({ auth: req.headers.authorization, body: JSON.parse(body) });
        const [status, out] = answers.shift();
        res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(out));
    }).listen(0, '127.0.0.1');
    await new Promise(r => server.once('listening', r));
    const send = d1.connect({ d1Url: `http://127.0.0.1:${server.address().port}`, d1Secret: 'x'.repeat(32) });
    const good = [200, { results: [{ rows: [{ data: { b64: 'AP8=' } }], changes: 1, lastId: 5 }] }], broken = [502, { error: 'bad gateway' }];
    try {
        answers.push(broken, [422, { error: 'D1_ERROR: D1 DB is overloaded.' }], good);
        const [r] = await send([{ sql: 'SELECT data FROM t WHERE a = ? AND b = ?', params: [Buffer.from([1, 2]), true] }], [1, 1]);
        assert.deepEqual(r.rows[0].data, Buffer.from([0, 255]));
        assert.equal(seen.length, 3);
        assert.deepEqual(seen[0], { auth: `Bearer ${'x'.repeat(32)}`, body: { stmts: [{ sql: 'SELECT data FROM t WHERE a = ? AND b = ?', params: [{ b64: 'AQI=' }, 1] }] } });
        answers.push(broken);
        await assert.rejects(send([{ sql: 'UPDATE t SET a = 1', params: [] }], [1, 1]), e => e.status === 503 && e.expose);
        answers.push([422, { error: 'UNIQUE constraint failed: users.email' }]);
        await assert.rejects(send([{ sql: 'SELECT 1', params: [] }], [1, 1]), /UNIQUE/);
        answers.push([401, { error: 'Not allowed' }]);
        await assert.rejects(send([{ sql: 'SELECT 1', params: [] }], [1, 1]), /D1_SECRET/);
        assert.equal(answers.length, 0);
        assert.equal(seen.length, 6);
        const two = n => [200, { results: n.map(v => ({ rows: [{ v }] })) }], ask = sql => send.read({ sql, params: [] }).then(r => r.rows[0].v, e => e.message);
        answers.push(two([1, 2]));
        assert.deepEqual(await Promise.all([ask('SELECT 1'), ask('SELECT 2')]), [1, 2]);
        assert.equal(seen.length, 7, 'two reads at the same time are one request');
        answers.push([422, { error: 'no such table: x' }], two([1]), [422, { error: 'no such table: x' }]);
        assert.deepEqual((await Promise.all([ask('SELECT 1'), ask('SELECT * FROM x')])).sort(), [1, 'no such table: x']);
    } finally { server.close(); }
});

test('a failed database start breaks neither pages nor later requests', async () => {
    const real = db.migrate;
    let broken = true;
    db.migrate = async () => { if (broken) throw new Error('max clients reached'); return real(); };
    delete require.cache[require.resolve('../api/index')];
    const handler = require('../api/index');
    const server = http.createServer(handler).listen(0, '127.0.0.1');
    await new Promise(r => server.once('listening', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        assert.equal((await fetch(`${base}/`)).status, 200);
        assert.equal((await fetch(`${base}/api/app-config`)).status, 200);
        const down = await fetch(`${base}/api/session`);
        assert.equal(down.status, 503);
        assert.match((await down.json()).message, /busy/);
        broken = false;
        assert.equal((await fetch(`${base}/api/session`)).status, 401, 'recovers without a restart');
    } finally {
        db.migrate = real;
        server.close();
    }
});

test('pages poll for new detections; other users see nothing', async () => {
    const email = uniqueEmail('poll');
    const c = await new Client(srv.base).signup(email);
    const other = await new Client(srv.base).signup(uniqueEmail('poll2'));
    assert.equal((await c.get('/api/session')).json.live, 'poll');
    assert.equal((await c.get('/api/stream')).status, 204);
    const { cursor, items } = (await c.get('/api/live')).json;
    assert.deepEqual(items, []);
    const uid = (await db.get('SELECT id FROM users WHERE email = ?', [email])).id;
    const d = await recordDetection(uid, { source: 'sms', target: 'x', report });
    const next = (await c.get(`/api/live?after=${cursor}`)).json;
    assert.deepEqual(next.items.map(i => i.id), [d.id]);
    assert.equal(next.cursor, d.id);
    assert.deepEqual((await other.get(`/api/live?after=${cursor}`)).json.items, []);
    assert.equal((await new Client(srv.base).get('/api/live')).status, 401);
});

test('the scheduled job needs its secret', async () => {
    const call = h => fetch(`${srv.base}/api/cron`, { headers: h });
    assert.equal((await call({})).status, 401);
    assert.equal((await call({ authorization: 'Bearer wrong' })).status, 401);
    assert.equal((await call({ authorization: `Bearer ${process.env.CRON_SECRET}` })).status, 200);
});

test('signing up again keeps the old password and says what to do', async () => {
    const email = uniqueEmail('again');
    const c = new Client(srv.base);
    await c.register(email, 'First-Password-1');
    const again = await c.register(email, 'Second-Password-2');
    assert.match(again.json.message, /earlier password still applies/);
    const refused = await new Client(srv.base).login(email, 'Second-Password-2');
    assert.equal(refused.status, 401);
    assert.match(refused.json.message, /Forgot password/);
    assert.equal((await new Client(srv.base).login(email, 'First-Password-1')).status, 200);
});

test('malformed cookies and out-of-range ids are not server errors', async () => {
    assert.equal((await fetch(`${srv.base}/api/session`, { headers: { cookie: 'x=%E0%A4%A; fs_session=%' } })).status, 401);
    const c = await new Client(srv.base).signup(uniqueEmail('range'));
    assert.equal((await c.get('/api/detections/99999999999')).status, 404);
    assert.equal((await c.req('DELETE', '/api/user/sessions/99999999999')).status, 404);
    assert.equal((await c.req('DELETE', '/api/integrations/devices/99999999999')).status, 404);
    assert.equal((await c.get('/api/detections?q=%5C')).status, 200);
});
