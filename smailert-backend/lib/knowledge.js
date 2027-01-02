// lib/knowledge.js
// What the database knows about a site: the public list of scam sites, and the user's own answers.

const { createHash } = require('crypto');
const { run, get, all, batch } = require('../db');
const { scoreSignals, verdictFor, sortSignals, summarise } = require('../engine');
const { isShared, isOfficial } = require('../engine/scams');
const { log } = require('./logger');

const hostOf = u => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; } };
/** Every host a report is about: the links as written and where they end. */
const hostsOf = report => [...new Set((report.kind === 'url' ? [report] : report.links || []).flatMap(l => [hostOf(l.url), hostOf(l.finalUrl)]).filter(Boolean))].slice(0, 20);

/** Adds what is known about the sites to a fresh report and judges again. Never makes a check fail. */
async function applyKnowledge(userId, report) {
    const hosts = hostsOf(report);
    if (!hosts.length) return report;
    try {
        const marks = hosts.map(() => '?').join(',');
        const [listed, mine] = await Promise.all([
            findListed(hosts),
            all(`SELECT host, answer FROM user_hosts WHERE user_id = ? AND host IN (${marks})`, [userId, ...hosts]),
        ]);
        const safe = new Set(mine.filter(m => m.answer === 'safe').map(m => m.host));
        const add = [];
        for (const l of listed) if (!safe.has(l.host)) add.push({ id: 'known-bad', category: 'Known scam sites', label: `${l.host} is on a list of scam sites`, detail: `Source: ${l.source}`, weight: 0.8, severity: 'critical' });
        for (const m of mine) if (m.answer === 'scam') add.push({ id: 'your-report', category: 'Known scam sites', label: `You marked ${m.host} as a scam`, detail: 'From your own answer.', weight: 0.7, severity: 'critical' });
        if (!add.length) return report;
        report.signals = sortSignals([...(report.signals || []), ...add]);
        report.risk = scoreSignals(report.signals);
        report.verdict = verdictFor(report.risk);
        report.summary = summarise(report.verdict, report.signals);
    } catch (err) {
        log.warn('knowledge.failed', { message: err.message });
    }
    return report;
}

/** The user's answer counts for later messages with the same site, for this user only. Returns the sites. */
async function rememberAnswer(userId, report, answer) {
    // A link shortener or a big platform carries good and bad links: never judge all of it.
    const hosts = hostsOf(report).filter(h => !isShared(h) && !(answer === 'scam' && isOfficial(h)));
    for (const host of hosts) {
        if (!answer) await run('DELETE FROM user_hosts WHERE user_id = ? AND host = ?', [userId, host]);
        else await run('INSERT INTO user_hosts (user_id, host, answer) VALUES (?, ?, ?) ON CONFLICT(user_id, host) DO UPDATE SET answer = excluded.answer', [userId, host, answer]);
    }
    return hosts;
}

// ---------------------------------------------------------------- public list of scam sites
const FEEDS = [
    { name: 'Phishing.Database', url: 'https://phish.co.za/latest/phishing-domains-ACTIVE.txt' }, // MIT licence, see docs/SCAM-DATABASE.md
];
const MAX_BYTES = 12 * 1024 * 1024, MAX_HOSTS = 120000;

// The list is kept in 512 rows of about 230 sites. A night writes 512 rows, not 120,000 (Cloudflare's free plan
// allows 100,000 a day), and a check reads one row per site.
const BUCKETS = 512, ROWS_PER_CALL = 32;
const bucketOf = host => createHash('sha256').update(host).digest().readUInt16BE(0) % BUCKETS;

/** Which of these sites are on a public list. */
async function findListed(hosts) {
    const buckets = [...new Set(hosts.map(bucketOf))];
    const rows = await all(`SELECT source, hosts FROM host_lists WHERE bucket IN (${buckets.map(() => '?').join(',')})`, buckets);
    return rows.flatMap(r => { const list = new Set(r.hosts.split(' ')); return hosts.filter(h => list.has(h)).map(host => ({ host, source: r.source })); });
}
// eslint-disable-next-line security/detect-unsafe-regex -- literal hostname validator, label length is bounded by {0,61}
const HOST = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/;

function parseHosts(text) {
    const out = new Set();
    for (const line of text.split('\n')) {
        const h = line.trim().toLowerCase().replace(/^www\./, '');
        // Shared platforms and official sites on a public list are mistakes or single bad pages.
        if (HOST.test(h) && !isShared(h) && !isOfficial(h)) { out.add(h); if (out.size >= MAX_HOSTS) break; }
    }
    return [...out];
}

async function download(url) {
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Smailert' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    let size = 0; const parts = [];
    for await (const chunk of res.body) { size += chunk.length; if (size > MAX_BYTES) throw new Error('File too large'); parts.push(chunk); }
    return Buffer.concat(parts).toString('utf8');
}

/** Once a day. An empty, broken or half list never replaces a good one. */
async function updateFeeds(budgetMs = 50000, feeds = FEEDS) {
    const deadline = Date.now() + budgetMs, results = [];
    for (const feed of feeds) {
        const now = new Date().toISOString();
        const before = (await get('SELECT hosts FROM feed_runs WHERE source = ?', [feed.name]))?.hosts || 0;
        let ok = false, count = before, message = null;
        try {
            const hosts = parseHosts(await download(feed.url));
            if (hosts.length < Math.max(100, before / 3)) throw new Error(`Only ${hosts.length} sites in the list, ${before} before`);
            const rows = Array.from({ length: BUCKETS }, () => []);
            for (const h of hosts) rows[bucketOf(h)].push(h);
            for (let i = 0; i < BUCKETS; i += ROWS_PER_CALL) {
                if (Date.now() > deadline) throw new Error(`Time is up after ${i} of ${BUCKETS} rows`);
                // Every row is written, also an empty one: that is how sites that were taken off disappear.
                await batch(rows.slice(i, i + ROWS_PER_CALL).map((list, k) => ['INSERT INTO host_lists (bucket, source, hosts) VALUES (?, ?, ?) ON CONFLICT(bucket, source) DO UPDATE SET hosts = excluded.hosts', [i + k, feed.name, list.join(' ')]]));
            }
            count = hosts.length;
            ok = true;
        } catch (err) { message = err.message.slice(0, 200); }
        await run('INSERT INTO feed_runs (source, ran_at, ok, hosts, message) VALUES (?, ?, ?, ?, ?) ON CONFLICT(source) DO UPDATE SET ran_at = excluded.ran_at, ok = excluded.ok, hosts = excluded.hosts, message = excluded.message', [feed.name, now, +ok, count, message]);
        log[ok ? 'info' : 'warn']('feeds.updated', { source: feed.name, hosts: count, message });
        results.push({ source: feed.name, ok, hosts: count, message });
    }
    return results;
}

module.exports = { applyKnowledge, rememberAnswer, updateFeeds, parseHosts, hostsOf, FEEDS };
