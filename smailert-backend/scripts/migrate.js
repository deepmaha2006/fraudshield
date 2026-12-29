#!/usr/bin/env node
// scripts/migrate.js — run all pending database migrations (idempotent).
//
// Usage:
//   node scripts/migrate.js            # applies all pending steps
//   D1_URL=https://… D1_SECRET=… node scripts/migrate.js   # Cloudflare D1
//
// The steps are in db.js. The site also runs them by itself at the first request.

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const db = require('../db');

db.migrate()
    .then(({ from, to }) => {
        if (from === to) {
            console.log(`Schema is already at version ${to}. Nothing to do.`);
        } else {
            console.log(`Migrations applied: v${from} → v${to}`);
        }
        return db.close();
    })
    .then(() => process.exit(0))
    .catch(err => {
        console.error('Migration failed:', err.message);
        process.exit(1);
    });
