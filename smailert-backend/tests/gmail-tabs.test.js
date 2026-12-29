// Gmail: every tab is read, nothing is skipped in a burst, older mail is looked through quietly.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const helpers = require('./helpers');
const { db } = helpers;
const gmail = require('../integrations/gmail');
const { encrypt } = require('../lib/secrets');
const config = require('../lib/config');

/** A mailbox that answers like Gmail's IMAP server, as far as the watcher asks. */
const box = { all: true, mails: [], opened: [], searches: [] };
class FakeImap {
    constructor() { this.usable = true; }
    on() {}
    async connect() {}
    async logout() {}
    close() {}
    async list() { return [{ path: 'INBOX', specialUse: '\\Inbox' }, ...(box.all ? [{ path: '[Gmail]/Sab mail', specialUse: '\\All' }] : [])]; }
    async getMailboxLock(path) {
        box.opened.push(path);
        this.mailbox = { path, uidValidity: 7n, get uidNext() { return Math.max(0, ...box.mails.map(m => m.uid)) + 1; } };
    }
    async search({ uid, since, gmraw }) {
        box.searches.push(gmraw);
        const [from, to] = uid.split(':'), top = this.mailbox.uidNext - 1, lo = to === '*' ? Math.min(Number(from), top) : Number(from), hi = to === '*' ? top : Number(to);
        return box.mails.filter(m => m.uid >= lo && m.uid <= hi && (!since || m.date >= since) && (gmraw.startsWith('category:') ? gmraw === `category:${m.tab}` : !m.sent)).map(m => m.uid);
    }
    async *fetch(uids) { for (const u of uids.split(',').map(Number)) yield { uid: u, emailId: `gm${u}` }; }
    async fetchOne(uid) {
        const m = box.mails.find(x => x.uid === Number(uid));
        return { uid: m.uid, source: Buffer.from(`From: Shop <a@example.com>\r\nTo: b@example.com\r\nSubject: mail ${m.uid}\r\nMessage-ID: <${m.uid}@x>\r\n\r\nHello ${m.uid}`) };
    }
}
const DAY = 864e5, TABS = ['primary', 'social', 'promotions', 'updates', 'forums'];
const mail = (uid, tab, ageDays = 0, more = {}) => ({ uid, tab, date: new Date(Date.now() - ageDays * DAY), ...more });
const subjects = async id => (await db.all("SELECT subject FROM detections WHERE user_id = ? AND source = 'gmail' ORDER BY id", [id])).map(r => Number(r.subject.split(' ')[1]));

let srv, c, id, passive;
before(async () => {
    srv = await helpers.startServer();
    config.serverless = true; // no standing connections: each test decides when mail is read
    gmail.deps.ImapFlow = FakeImap;
    gmail.deps.analyzeMessage = async o => { passive.push(o.passive); return { kind: 'message', verdict: 'malicious', risk: 90, confidence: 80, summary: 'x', signals: [], links: [] }; };
    c = await new helpers.Client(srv.base).signup('tabs@example.com');
    id = (await db.get('SELECT id FROM users WHERE email = ?', ['tabs@example.com'])).id;
    await db.run("INSERT INTO gmail_accounts (user_id, email, secret, enabled, status) VALUES (?, 'me@gmail.com', ?, 1, 'live')", [id, encrypt('abcdefghijklmnop')]);
});
after(() => srv.stop());

test('the first run looks back a week through every tab, newest first, and stays quiet', async () => {
    passive = [];
    box.mails = [mail(1, 'primary', 20), mail(2, 'forums', 6), mail(3, 'promotions', 5), mail(4, 'social', 4), mail(5, 'updates', 3), mail(6, 'primary', 2), mail(7, 'primary', 1, { sent: true })];
    assert.equal(await gmail.syncOnce(id), true);
    assert.deepEqual(box.opened, ['[Gmail]/Sab mail'], 'All Mail is found by role, in any language');
    assert.deepEqual(await subjects(id), [6, 5, 4, 3, 2]);
    assert.ok(passive.every(Boolean), 'links in older mail are not opened');
    const g = (await c.get('/api/integrations')).json.gmail;
    assert.deepEqual(g.counts, { primary: 1, social: 1, promotions: 1, updates: 1, forums: 1 });
    assert.equal(g.history_since, null);
});

test('a burst of 60 new messages is read completely, in order', async () => {
    passive = [];
    for (let i = 0; i < 60; i++) box.mails.push(mail(8 + i, TABS[i % 5]));
    await gmail.syncOnce(id);
    assert.deepEqual((await subjects(id)).slice(5), Array.from({ length: 60 }, (_, i) => 8 + i));
    assert.ok(passive.every(p => !p), 'links in new mail are opened');
    const n = (await subjects(id)).length;
    await gmail.syncOnce(id);
    assert.equal((await subjects(id)).length, n, 'nothing twice');
});

test('time running out leaves the rest for the next run', async () => {
    for (let i = 0; i < 4; i++) box.mails.push(mail(68 + i, 'promotions'));
    await gmail.syncOnce(id, -1);
    assert.ok(!(await subjects(id)).includes(68));
    await gmail.syncOnce(id);
    assert.deepEqual((await subjects(id)).slice(-4), [68, 69, 70, 71]);
});

test('the user chooses the tabs, and an added tab is caught up', async () => {
    assert.equal((await c.put('/api/integrations/gmail/scope', { categories: ['nonsense'], days: 7 })).status, 400);
    assert.equal((await c.put('/api/integrations/gmail/scope', { categories: ['primary'], days: 0 })).status, 200);
    box.mails.push(mail(72, 'promotions'), mail(73, 'primary'));
    await gmail.syncOnce(id);
    assert.equal((await subjects(id)).at(-1), 73);
    await c.put('/api/integrations/gmail/scope', { categories: ['promotions', 'primary'], days: 7 });
    await gmail.syncOnce(id);
    const s = await subjects(id);
    assert.equal(s.filter(x => x === 72).length, 1);
    assert.equal(new Set(s).size, s.length, 'no message is listed twice');
});

test('older mail does not ring on the phone, new mail does', async () => {
    const { token } = (await c.post('/api/integrations/devices', { name: 'Phone' })).json;
    const r = await (await fetch(`${srv.base}/api/ingest/alerts?after=0`, { headers: { authorization: `Device ${token}` } })).json();
    const rows = await db.all('SELECT id FROM detections WHERE user_id = ? ORDER BY id', [id]);
    assert.deepEqual(r.items.map(x => Number(x.id)), rows.slice(5, 15).map(x => Number(x.id)), 'starts after the five older ones');
});

test('falls back to the inbox when All Mail is hidden', async () => {
    box.all = false; box.opened = [];
    await gmail.syncOnce(id);
    assert.deepEqual(box.opened, ['INBOX']);
    assert.equal((await c.get('/api/integrations')).json.gmail.mailbox, 'INBOX');
});
