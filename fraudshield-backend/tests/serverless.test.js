// Behaviour on serverless hosts (Vercel): pooler choice, start-up failures, polling, scheduled job.
process.env.SERVERLESS = '1';
process.env.CRON_SECRET = 'test-cron-secret-0123456789';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startServer, Client, uniqueEmail, db } = require('./helpers');
const { recordDetection } = require('../lib/detections');
const pg = require('../lib/pg');

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await srv?.stop(); });

const report = { kind: 'url', risk: 10, verdict: 'legit', confidence: 90, summary: 't', signals: [] };

test('Supabase session-pooler URLs use the transaction port on serverless hosts only', () => {
    const u = new URL('postgresql://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:5432/postgres');
    assert.equal(pg.poolerPort(u, true), 6543);
    assert.equal(pg.poolerPort(u, false), 5432);
    assert.equal(pg.poolerPort(new URL('postgres://a:b@db.example.com:5432/x'), true), 5432);
});

test('table names are schema-qualified, aliases and columns are not', () => {
    const t = sql => pg.translate(sql).text;
    const own = /\b(fraudshield|fs_test_\w+)\./;
    assert.match(t('SELECT u.id FROM users u JOIN sessions s ON s.user_id = u.id'), /FROM \w+\.users u JOIN \w+\.sessions s ON s\.user_id/);
    assert.match(t('INSERT INTO detections (id) VALUES (?)'), /INTO \w+\.detections \(id\) VALUES \(\$1\) RETURNING id/);
    assert.match(t('CREATE INDEX i ON devices(user_id)'), /ON \w+\.devices\(user_id\)/);
    assert.match(t('CREATE TABLE IF NOT EXISTS avatars (u INTEGER REFERENCES users(id) ON DELETE CASCADE)'), /EXISTS \w+\.avatars .*REFERENCES \w+\.users\(id\) ON DELETE/);
    assert.match(t('UPDATE gmail_accounts SET status = ?'), own);
    assert.doesNotMatch(t('SELECT 1 AS ok'), own);
});

test('a full connection pool is retried, then answered with 503', async () => {
    const full = Object.assign(new Error('(EMAXCONNSESSION) max clients reached in session mode'), { code: 'XX000' });
    let calls = 0;
    assert.equal(await pg.connect({ connect: async () => { if (++calls < 3) throw full; return 'conn'; } }, [1, 1, 1]), 'conn');
    await assert.rejects(pg.connect({ connect: async () => { throw full; } }, [1, 1]), e => e.status === 503 && e.expose);
    await assert.rejects(pg.connect({ connect: async () => { throw new Error('password authentication failed'); } }, [1]), /password/);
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
