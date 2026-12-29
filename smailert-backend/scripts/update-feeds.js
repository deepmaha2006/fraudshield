#!/usr/bin/env node
// scripts/update-feeds.js: download the public list of scam sites now. The site does it by itself every night.

const db = require('../db');
const { updateFeeds } = require('../lib/knowledge');

db.migrate().then(() => updateFeeds(600000)).then(async results => {
    console.log(results);
    await db.close();
    process.exit(results.every(r => r.ok) ? 0 : 1);
}).catch(err => { console.error(err.message); process.exit(1); });
