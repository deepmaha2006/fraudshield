// The scam list, the plain words, the user's own answers and the public list of scam sites.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const h = require('./helpers');
const { describe, snippet } = require('../engine/plain');
const { classify, readSender, RULES } = require('../engine/scams');
const engine = require('../engine');
const knowledge = require('../lib/knowledge');
const { missed, wrong, kinds } = require('../scripts/check-scams');
const DATA = require('../knowledge/scam-rules.json');

let app, u;
const login = () => new h.Client(app.base).signup(h.uniqueEmail('know'));
before(async () => { app = await h.startServer(); u = await login(); });
after(() => app.stop());

test('all example scams are caught and no honest example is flagged', () => {
    const text = r => r.map(x => x.text);
    assert.deepEqual(text(missed), []);
    assert.deepEqual(text(wrong), []);
    assert.deepEqual(text(kinds), []);
});

test('the scam list is complete and has an example for every scam', () => {
    const seen = new Set(require('./fixtures/messages.json').map(m => m.rule));
    assert.equal(new Set(DATA.rules.map(r => r.id)).size, DATA.rules.length);
    for (const r of DATA.rules) {
        for (const k of ['id', 'name', 'what', 'how', 'source']) assert.ok(r[k], `${r.id} has no ${k}`);
        assert.ok(r.all.length && r.all.every(g => g.length), r.id);
        assert.ok(r.weight > 0 && r.weight < 1, r.id);
        assert.ok(seen.has(r.id), `${r.id} has no example`);
    }
    assert.equal(RULES.length, DATA.rules.length);
});

test('no message can make the patterns slow', () => {
    const t0 = Date.now();
    for (const t of ['otp share '.repeat(4000), 'never '.repeat(8000), 'a'.repeat(40000), 'ओटीपी '.repeat(6000)]) engine.textSignals(t);
    assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
});

test('senders are read the Indian way', () => {
    assert.deepEqual([readSender('VM-HDFCBK-T').kind, readSender('VM-HDFCBK-T').name], ['registered', 'HDFCBK']);
    assert.equal(readSender('+91 98765 43210').kind, 'person');
    assert.equal(readSender('+92 300 1234567').kind, 'foreign');
    assert.equal(readSender('Google <no-reply@accounts.google.com>').name, 'Google');
    assert.equal(classify('KYC update', { sender: 'x' }).found.length, 0);
});

test('a result is described in plain words', async () => {
    const bad = await engine.analyzeMessage({ text: 'Dear consumer your electricity will be disconnected tonight. Contact electricity officer 9876543211', meta: { sender: '9812345678' } });
    const d = describe(bad, { sender: '9812345678' });
    assert.equal(d.type.id, 'scam');
    assert.match(d.title, /electricity/i);
    assert.ok(d.words.includes('electricity') && d.why.length && d.todo.length && d.line);
    const text = 'Rs 500 debited from A/c XX1 to shop@ybl. UPI Ref 6362';
    const ok = describe(await engine.analyzeMessage({ text, meta: { sender: 'AD-SBIUPI-T' } }), { sender: 'AD-SBIUPI-T' });
    assert.equal(ok.scam, null);
    assert.equal(ok.type.id, 'transaction');
    assert.match(ok.line, /SBIUPI/);
    assert.deepEqual(ok.words, []);
    assert.equal(snippet({ preview: ' a \n b ' }), 'a b');
});

const check = async (user, text, sender) => (await user.post('/api/analyze/message', { text, sender })).json;

test('list and result carry the words, and old rows get them on first look', async () => {
    const { detection, report } = await check(u, 'Bhai kal college aa raha hai kya?', '9812345678');
    assert.equal(report.about.type.id, 'personal');
    assert.equal(detection.label, 'Personal message');
    await h.db.run('UPDATE detections SET category = NULL, snippet = NULL WHERE id = ?', [detection.id]);
    const { items } = (await u.get('/api/detections')).json;
    assert.deepEqual([items[0].category, items[0].snippet], ['personal', 'Bhai kal college aa raha hai kya?']);
    assert.equal((await u.get('/api/detections?category=scam')).json.items.length, 0);
    assert.equal((await u.get('/api/detections?verdict=warned')).json.items.length, 0);
});

test('"It is a scam" counts for that user and that site only, and can be undone', async () => {
    const other = await login();
    const text = 'Notes are here https://notes-abc.example/x';
    const first = await check(u, text);
    const id = first.detection.id;
    assert.equal((await other.post(`/api/detections/${id}/answer`, { answer: 'scam' })).status, 404);
    assert.equal((await u.post(`/api/detections/${id}/answer`, { answer: 'maybe' })).status, 400);
    const r = await u.post(`/api/detections/${id}/answer`, { answer: 'scam' });
    assert.equal(r.status, 200);
    assert.match(r.json.message, /notes-abc\.example/);
    const again = await check(u, text);
    assert.equal(again.report.verdict, 'malicious');
    assert.ok(again.report.about.why[0].includes('You marked'));
    assert.ok(!(await check(other, text)).report.signals.some(s => s.id === 'your-report'));
    await u.post(`/api/detections/${id}/answer`, { answer: 'undo' });
    assert.ok(!(await check(u, text)).report.signals.some(s => s.id === 'your-report'));
});

test('a shared site is never judged as a whole', async () => {
    const hosts = await knowledge.rememberAnswer((await h.db.get('SELECT MAX(id) AS id FROM users')).id, { kind: 'message', links: [{ url: 'https://bit.ly/a' }, { url: 'https://t.me/b' }] }, 'scam');
    assert.deepEqual(hosts, []);
    assert.deepEqual(knowledge.parseHosts('bit.ly\nwww.sbi.co.in\nBAD-site.example\nnot a host\n<b>x</b>.com\n'), ['bad-site.example']);
});

test('the public list is loaded, used, refreshed and protected against a broken download', async () => {
    let body = Array.from({ length: 900 }, (_, i) => `bad-${i}.example`).join('\n'), status = 200;
    const srv = http.createServer((q, s) => { s.statusCode = status; s.end(body); }).listen(0, '127.0.0.1');
    await new Promise(r => srv.once('listening', r));
    const feeds = [{ name: 'Test list', url: `http://127.0.0.1:${srv.address().port}/` }];
    const n = async () => (await h.db.all('SELECT hosts FROM host_lists')).flatMap(r => r.hosts.split(' ').filter(Boolean)).length;
    try {
        assert.deepEqual((await knowledge.updateFeeds(20000, feeds))[0], { source: 'Test list', ok: true, hosts: 900, message: null });
        const hit = await check(u, 'see https://bad-7.example/x');
        assert.equal(hit.report.verdict, 'malicious');
        assert.ok(hit.report.about.why.some(w => /public list/.test(w)));
        await new Promise(r => setTimeout(r, 5));
        body = body.split('\n').slice(0, 600).join('\n');
        assert.equal((await knowledge.updateFeeds(20000, feeds))[0].ok, true);
        assert.equal(await n(), 600, 'sites that were taken off the list are gone');
        body = 'oops';
        assert.equal((await knowledge.updateFeeds(20000, feeds))[0].ok, false);
        status = 500;
        assert.equal((await knowledge.updateFeeds(20000, feeds))[0].ok, false);
        assert.equal(await n(), 600, 'the good list stays');
        const info = (await u.get('/api/scams')).json;
        assert.equal(info.sites, 600);
        assert.equal(info.scams.length, RULES.length);
    } finally { srv.close(); }
});

test('only the scheduler can start an update', async () => {
    assert.equal((await u.get('/api/cron/feeds')).status, 401);
});
