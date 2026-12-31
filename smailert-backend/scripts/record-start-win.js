#!/usr/bin/env node
// Windows wrapper for record-start.sh used by rust-anything app_replay.
// Sets DOTENV_PATH and starts server.js with the same record environment.
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
process.env.DOTENV_PATH = path.join(root, '.env.record');
const child = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
});
child.on('exit', (code) => process.exit(code ?? 0));
