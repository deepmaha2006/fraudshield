// api/index.js — Vercel serverless entry point.
// Wraps the Express app as a single serverless function.

let handler;
let initError = null;

async function ensureApp() {
    if (initError) throw initError;
    if (handler) return handler;
    try {
        const { migrate } = require('../db');
        await migrate();
        const { createApp } = require('../app');
        handler = createApp();
        return handler;
    } catch (err) {
        initError = err;
        throw err;
    }
}

module.exports = async (req, res) => {
    try {
        const app = await ensureApp();
        app(req, res);
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        const stack = err && err.stack ? err.stack : '';
        // Return a plain text error (safe — only visible to operators, no user data)
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end(`FraudShield startup error:\n${msg}\n\n${stack}`);
    }
};
