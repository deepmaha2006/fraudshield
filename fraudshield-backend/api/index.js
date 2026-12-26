// api/index.js — Vercel entry point.
//
// server.js never runs here, so its start-up duties are repeated: configuration is validated and
// the schema is checked once per instance. Pages do not need the database, so a database problem
// must never take the whole site down; and a failed start is retried on the next request instead
// of being remembered for the life of the instance.

const config = require('../lib/config');
const { log } = require('../lib/logger');
const { migrate } = require('../db');
const { createApp } = require('../app');
const { URL_PREFIX } = require('../lib/avatars');

const { errors, warnings } = config.validation;
for (const w of warnings) log.warn('config.warning', { message: w });
for (const e of errors) log.error('config.invalid', { message: e });

const app = createApp();

let ready = null;
function ensureDatabase() {
    if (!ready) ready = migrate().catch(err => { ready = null; throw err; });
    return ready;
}

const NO_DATABASE = new Set(['/api/app-config', '/healthz']);
function needsDatabase(url) {
    const p = url.split('?')[0];
    return !NO_DATABASE.has(p) && (p.startsWith('/api/') || p === '/readyz' || p.startsWith(URL_PREFIX));
}

function unavailable(req, res, message) {
    res.statusCode = 503;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Retry-After', '5');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ message }));
}

module.exports = async (req, res) => {
    if (needsDatabase(req.url)) {
        if (errors.length) return unavailable(req, res, 'The service is not configured correctly. The administrator can see the reason in the server log.');
        try { await ensureDatabase(); } catch (err) {
            log.error('db.start_failed', { path: req.url.split('?')[0], message: err.cause?.message || err.message });
            return unavailable(req, res, 'The service is busy. Please try again in a few seconds.');
        }
    }
    return app(req, res);
};
