// api/index.js — Vercel serverless entry point.
// Wraps the Express app as a single serverless function.

let handler;
let initError = null;
let initPromise = null; // deduplicate concurrent cold-starts within one instance

async function ensureApp() {
    if (initError) throw initError;
    if (handler) return handler;
    // Multiple concurrent requests on a cold instance share one initPromise,
    // so only the first request runs migrate(); the rest wait for the same result.
    if (!initPromise) {
        initPromise = (async () => {
            const { migrate } = require('../db');
            await migrate();
            const { createApp } = require('../app');
            handler = createApp();
            return handler;
        })().catch(err => {
            initError = err;
            initPromise = null; // allow retry on next request
            throw err;
        });
    }
    return initPromise;
}

module.exports = async (req, res) => {
    const app = await ensureApp();
    app(req, res);
};
