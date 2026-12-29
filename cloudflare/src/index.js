// The only door to the D1 database. The website on Vercel sends SQL here with a secret; nobody else can use it.
// POST /  { stmts: [{ sql, params }] }  ->  { results: [{ rows, changes, lastId }] }
// Several statements run as one D1 batch: all of them happen, or none.

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
/** Compares hashes, so neither the length nor the first wrong letter of the secret can be measured. */
async function allowed(request, secret = '') {
    secret = secret.trim();
    if (secret.length < 32) return false;
    const [a, b] = await Promise.all([sha(request.headers.get('authorization') || ''), sha(`Bearer ${secret}`)]);
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
}

// JSON has no bytes: pictures travel as { b64 }.
const fromWire = v => v && typeof v === 'object' ? Uint8Array.from(atob(v.b64), c => c.charCodeAt(0)) : v;
const toWire = v => {
    if (!v || typeof v !== 'object') return v;
    const bytes = v instanceof ArrayBuffer ? new Uint8Array(v) : v;
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.slice(i, i + 8192));
    return { b64: btoa(s) };
};

export default {
    async fetch(request, env) {
        if (request.method !== 'POST') return json({ error: 'Not found' }, 404);
        if (!await allowed(request, env.D1_SECRET)) return json({ error: 'Not allowed' }, 401);
        let stmts;
        try { ({ stmts } = await request.json()); } catch { return json({ error: 'Not JSON' }, 400); }
        if (!Array.isArray(stmts) || !stmts.length || stmts.length > 50) return json({ error: 'Send 1 to 50 statements' }, 400);
        try {
            const done = await env.DB.batch(stmts.map(s => env.DB.prepare(s.sql).bind(...(s.params || []).map(fromWire))));
            return json({ results: done.map(r => ({
                rows: (r.results || []).map(row => { for (const k in row) if (row[k] && typeof row[k] === 'object') row[k] = toWire(row[k]); return row; }),
                changes: r.meta.changes, lastId: r.meta.last_row_id,
            })) });
        } catch (err) {
            return json({ error: String(err.message || err) }, 422);
        }
    },
};
