// lib/captcha.js: the picture check on the sign-in and sign-up pages.
//
//   GET  /api/captcha          nine pictures in one image, or a question in words (?words=1)
//   POST /api/captcha/check    the answer; a right one gives a pass
//   the form sends the pass    valid for 10 minutes and 5 tries, so a typo in the password needs no new pictures
//
// The browser never gets the names of the pictures. The right answer travels in an encrypted, single-use token.
// This slows simple bots down. The strong check is Cloudflare Turnstile, which runs beside it.

const crypto = require('crypto');
const sharp = require('sharp');
const { all } = require('../db');
const { encrypt, decrypt, randomToken } = require('./secrets');
const { sets: SETS } = require('./captcha-pictures.json');

const NAMES = { vehicles: 'vehicles', animals: 'animals', food: 'things to eat', clothes: 'clothes' };
const ONE = { vehicles: 'a vehicle', animals: 'an animal', food: 'something to eat', clothes: 'something to wear' };
const CELL = 120, TTL_MS = 10 * 60 * 1000, TRIES_PER_PASS = 5;
const PAPER = ['#FFF1D6', '#E4E6FF', '#DDF3E6', '#FFE2DA', '#EDEDF0', '#D9F0FA'];

const pick = n => crypto.randomInt(n);
const any = list => list[pick(list.length)];
const between = (a, b) => a + pick(1000) / 1000 * (b - a);
function shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = pick(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

// ---- tokens: encrypted, with a purpose, so that one kind is never accepted as another
const seal = (kind, data, ttl = TTL_MS) => encrypt(JSON.stringify({ ...data, kind, id: randomToken(16), until: Date.now() + ttl }));
function unseal(kind, token) {
    let d;
    try { d = JSON.parse(decrypt(String(token ?? '').slice(0, 2000))); } catch { return null; }
    return d.kind === kind && d.until > Date.now() ? d : null;
}
/** Counts how often a token was used, for all servers together. False when it was used up. */
async function spend(token, times = 1) {
    return (await all('INSERT INTO used_tokens (id, until, uses) VALUES (?, ?, 1) ON CONFLICT(id) DO UPDATE SET uses = uses + 1 WHERE uses < ? RETURNING uses',
        [token.id, new Date(token.until).toISOString(), times])).length === 1;
}

// ---- challenges
function drawCell(body, i) {
    const x = i % 3 * CELL, y = Math.floor(i / 3) * CELL, s = between(2.1, 2.8), c = CELL / 2;
    const line = () => `<path d="M${between(0, CELL)} ${between(0, CELL)}Q${between(0, CELL)} ${between(0, CELL)} ${between(0, CELL)} ${between(0, CELL)}" fill="none" stroke="hsl(${pick(360)} 60% 45%)" stroke-opacity=".45" stroke-width="${between(1, 3)}"/>`;
    return `<svg x="${x}" y="${y}" width="${CELL}" height="${CELL}"><rect width="${CELL}" height="${CELL}" fill="${any(PAPER)}"/>${line()}`
        + `<g transform="translate(${c + between(-9, 9)} ${c + between(-9, 9)}) rotate(${between(-24, 24)}) scale(${pick(2) ? s : -s} ${s}) translate(-16 -16)">${body.replace(/\b(id="|url\(#)/g, `$1c${i}`)}</g>${line()}${line()}</svg>`;
}

async function pictures() {
    const kinds = Object.keys(SETS), target = any(kinds), n = 3 + pick(2);
    const bodies = shuffle([
        ...shuffle(Object.values(SETS[target])).slice(0, n).map(b => ({ b, ok: true })),
        ...shuffle(kinds.filter(k => k !== target).flatMap(k => Object.values(SETS[k]))).slice(0, 9 - n).map(b => ({ b, ok: false })),
    ]);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL * 3}" height="${CELL * 3}">${bodies.map((c, i) => drawCell(c.b, i)).join('')}</svg>`;
    const image = await sharp(Buffer.from(svg)).webp({ quality: 72 }).toBuffer();
    return { prompt: `Select all ${NAMES[target]}`, image: `data:image/webp;base64,${image.toString('base64')}`, token: seal('challenge', { answer: bodies.flatMap((c, i) => c.ok ? [i] : []) }) };
}

/** For people who cannot see the pictures. */
function words() {
    const kinds = Object.keys(SETS), target = any(kinds), name = k => any(Object.keys(SETS[k])).replace(/-face$/, '').replace(/^(red|running|billed|soft|delivery|top|motor)-/, '').replace(/-/g, ' ');
    const right = name(target), list = shuffle([right, ...shuffle(kinds.filter(k => k !== target)).slice(0, 3).map(name)]);
    return { prompt: `Which one is ${ONE[target]}?`, choices: list, token: seal('challenge', { answer: [list.indexOf(right)] }) };
}

/** The pass for a right answer, otherwise null. Every challenge can be answered once. */
async function checkAnswer(token, answer) {
    const c = unseal('challenge', token);
    if (!c || !await spend(c)) return null;
    const given = Array.isArray(answer) ? [...new Set(answer)].sort((a, b) => a - b) : [];
    return JSON.stringify(given) === JSON.stringify(c.answer) ? seal('pass', {}) : null;
}

async function usePass(token) {
    const p = unseal('pass', token);
    return Boolean(p && await spend(p, TRIES_PER_PASS));
}

module.exports = { pictures, words, checkAnswer, usePass, seal, unseal, spend };
