// api/index.js — Vercel serverless entry point.
// Wraps the Express app as a single serverless function.

let handler;

async function ensureApp() {
    if (handler) return handler;
    const { migrate } = require('../db');
    await migrate();
    const { createApp } = require('../app');
    handler = createApp();
    return handler;
}

module.exports = async (req, res) => {
    const app = await ensureApp();
    app(req, res);
};
