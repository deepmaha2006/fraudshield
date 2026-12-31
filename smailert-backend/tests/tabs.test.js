// Switching between the tabs of the console: few requests, small answers, the same numbers as before.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { db, startServer, Client, uniqueEmail } = require('./helpers');

let srv, c, other, uid;
const DAY = 864e5;
const sig = (label, weight = 0.4, category = 'DNS') => ({ id: `x-${label}`, label, weight, category, severity: 'medium', detail: 'long text '.repeat(200) });

async function add(verdict, daysAgo, report, source = 'sms', status = 'open') {
    await db.run(`INSERT INTO detections (user_id, source, kind, target, risk, verdict, confidence, summary, report, status, created_at, snippet, category)
                  VALUES (?, ?, 'message', 'https://a.example/', 50, ?, 80, 's', ?, ?, ?, 'text', 'other')`,
    [uid, source, verdict, JSON.stringify({ kind: 'message', risk: 50, verdict, ...report }), status, new Date(Date.now() - daysAgo * DAY).toISOString()]);
}

before(async () => {
    await db.migrate();
    srv = await startServer();
    const email = uniqueEmail('tabs');
    c = await new Client(srv.base).signup(email);
    other = await new Client(srv.base).signup(uniqueEmail('tabs2'));
    uid = (await db.get('SELECT id FROM users WHERE email = ?', [email])).id;
    await add('malicious', 0, { durationMs: 1000, signals: [sig('Alpha'), sig('Beta'), sig('Weak', 0.1), sig('Good', -0.3), sig('Link result', 0.9, 'Embedded links')],
        links: [{ url: 'x', report: { signals: [sig('Alpha'), sig('Gamma')] } }, { url: 'y', report: { signals: [sig('Gamma')] } }] });
    await add('suspicious', 1, { durationMs: 3000, signals: [sig('Alpha')] }, 'manual');
    await add('legit', 1, { signals: [sig('Delta')], links: [] }, 'screenshot'); // honest: never counts as a warning sign
    await add('suspicious', 9, { signals: [sig('Alpha')], links: [] }, 'gmail', 'resolved');
});
after(() => srv.stop());

test('warning signs and times are counted inside the database exactly as from the full reports', async () => {
    const o = (await c.get('/api/overview')).json;
    const count = list => Object.fromEntries(list.map(i => [i.label, i.count]));
    assert.deepEqual(count(o.topIndicators), { Alpha: 3, Gamma: 2, Beta: 1 });
    assert.equal(o.kpis.avgAnalysisMs, 2000);
    const r = await c.get('/api/report?days=7');
    assert.deepEqual(count(r.json.topIndicators), { Alpha: 3, Gamma: 2, Beta: 1 });
    assert.ok(!('signs' in r.json.highRisk[0]) && !('ms' in r.json.highRisk[0]) && !('report' in r.json.highRisk[0]));
});

test('one report request carries the comparison with the period before', async () => {
    const [r, old, plain] = await Promise.all(['compare=1', 'before=7', 'x=1'].map(q => c.get(`/api/report?days=7&${q}`).then(x => x.json)));
    assert.deepEqual(r.previous, { total: old.total, byVerdict: old.byVerdict });
    assert.equal(r.previous.total, 1);
    assert.ok(!('previous' in plain));
    assert.equal((await other.get('/api/report?days=7&compare=1')).json.previous.total, 0);
});

test('the first live question also brings the session and the menu number, later ones do not', async () => {
    const first = (await c.get('/api/live')).json, session = (await c.get('/api/session')).json;
    assert.deepEqual(first.session, session);
    assert.equal(first.open, 2);
    const next = (await c.get(`/api/live?after=${first.cursor}`)).json;
    assert.ok(!('session' in next) && !('open' in next));
    assert.equal((await other.get('/api/live')).json.open, 0);
});

test('the list takes several sources, and ignores unknown ones', async () => {
    const of = async s => (await c.get(`/api/detections?source=${s}`)).json;
    assert.deepEqual((await of('manual,screenshot')).items.map(i => i.source).sort(), ['manual', 'screenshot']);
    assert.equal((await of('manual,nonsense')).total, 1);
    assert.equal((await of('nonsense')).total, 4);
    assert.equal((await of("sms'%20OR%201=1--")).total, 4);
});

test('an old CSRF token is refused with a code that the page understands', async () => {
    const r = await fetch(`${srv.base}/api/detections/1`, { method: 'DELETE', headers: { cookie: c.cookieHeader(), 'x-csrf-token': 'old' } });
    assert.equal(r.status, 403);
    assert.equal((await r.json()).code, 'csrf');
});
