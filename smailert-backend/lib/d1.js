// lib/d1.js: Cloudflare D1 through our own small Worker (../cloudflare). D1 is SQLite, so the SQL is the same
// as for the local file. Every call is one HTTPS request; several statements in one call are atomic.

const MAX_STATEMENTS = 50;   // D1, free plan: statements per Worker call
const TIMEOUT_MS = 15000;
const READ = /^\s*(SELECT|WITH|PRAGMA)\b/i;
const busy = cause => Object.assign(new Error('The service is busy. Please try again in a few seconds.'), { status: 503, expose: true, cause });

const toWire = v => Buffer.isBuffer(v) || v instanceof Uint8Array ? { b64: Buffer.from(v).toString('base64') } : typeof v === 'boolean' ? +v : v;
const fromWire = row => { for (const k in row) if (row[k] && typeof row[k] === 'object') row[k] = Buffer.from(row[k].b64, 'base64'); return row; };

function connect({ d1Url, d1Secret }) {
    /** stmts: [{ sql, params }]. Resolves to [{ rows, changes, lastId }]. */
    async function send(stmts, delays = [200, 800]) {
        if (stmts.length > MAX_STATEMENTS) throw new Error(`At most ${MAX_STATEMENTS} statements at once`);
        const body = JSON.stringify({ stmts: stmts.map(s => ({ sql: s.sql, params: s.params.map(toWire) })) });
        // Asking again is safe for reads only: a write may have happened although its answer got lost.
        const again = stmts.every(s => READ.test(s.sql));
        for (let i = 0; ; i++) {
            let res, out, failure;
            try {
                res = await fetch(d1Url, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { authorization: `Bearer ${d1Secret}`, 'content-type': 'application/json' } });
                out = await res.json();
            } catch (err) { failure = err; }
            if (out?.results) return out.results.map(r => ({ ...r, rows: r.rows.map(fromWire) }));
            if (res?.status === 401) throw new Error('The database Worker refused D1_SECRET.');
            // A mistake in the statement or a broken rule (UNIQUE …) stays the same however often we ask.
            const message = out?.error || failure?.message || `HTTP ${res?.status}`;
            if (res?.status === 422 && !/overloaded|reset|timeout|timed out|network|too many requests|daily/i.test(message)) throw new Error(message);
            if (!again || i >= delays.length) throw busy(new Error(message));
            await new Promise(r => setTimeout(r, delays[i]));
        }
    }

    // Reads that a page asks for at the same time (Promise.all) travel together: one request to the Worker, not eight.
    let waiting = [];
    function flush() {
        const group = waiting.splice(0, MAX_STATEMENTS);
        if (waiting.length) flush();
        send(group.map(w => w.stmt)).then(
            out => group.forEach((w, i) => w.resolve(out[i])),
            err => group.length === 1 || err.status === 503 ? group.forEach(w => w.reject(err)) : group.forEach(w => send([w.stmt]).then(r => w.resolve(r[0]), w.reject))); // one bad statement must not break the others
    }
    const read = stmt => new Promise((resolve, reject) => { if (waiting.push({ stmt, resolve, reject }) === 1) setImmediate(flush); });

    return Object.assign(send, { read, isRead: sql => READ.test(sql) });
}

module.exports = { connect, MAX_STATEMENTS };
