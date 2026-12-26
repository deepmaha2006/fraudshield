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
    const app = await ensureApp();
    app(req, res);
};
