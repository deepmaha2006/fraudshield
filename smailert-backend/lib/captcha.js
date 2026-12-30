// lib/captcha.js — image-selection CAPTCHA challenge generation and validation.
// The encrypted token hides the correct answer from the client.
const crypto = require('crypto');
const { encrypt, decrypt } = require('./secrets');

const CATS = {
    vehicles: ['car', 'bus', 'bicycle', 'airplane'],
    animals:  ['cat', 'dog', 'fish', 'bird'],
    food:     ['apple', 'coffee', 'pizza', 'cake'],
};
const PROMPTS = { vehicles: 'vehicles', animals: 'animals', food: 'food items' };

// SVG bodies — viewBox="0 0 64 64", uses currentColor for theming
const ICONS = {
    car: '<rect x="4" y="26" width="56" height="20" rx="5" fill="currentColor"/><path d="M8 26L15 11Q17 8 21 8H43Q47 8 49 11L56 26Z" fill="currentColor"/><circle cx="15" cy="50" r="9" fill="white"/><circle cx="49" cy="50" r="9" fill="white"/><rect x="20" y="12" width="10" height="10" rx="2" fill="white"/><rect x="34" y="12" width="10" height="10" rx="2" fill="white"/>',
    bus: '<rect x="4" y="8" width="56" height="40" rx="5" fill="currentColor"/><rect x="10" y="14" width="16" height="14" rx="3" fill="white"/><rect x="38" y="14" width="16" height="14" rx="3" fill="white"/><line x1="4" y1="34" x2="60" y2="34" stroke="white" stroke-width="2"/><circle cx="16" cy="54" r="8" fill="currentColor"/><circle cx="48" cy="54" r="8" fill="currentColor"/>',
    bicycle: '<circle cx="13" cy="46" r="12" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="51" cy="46" r="12" fill="none" stroke="currentColor" stroke-width="4"/><path d="M27 46L33 20h8L47 46" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><line x1="27" y1="46" x2="41" y2="46" stroke="currentColor" stroke-width="3"/><circle cx="33" cy="13" r="6" fill="currentColor"/>',
    airplane: '<path d="M32 4L50 36H42L38 56H26L22 36H14Z" fill="currentColor"/><path d="M12 26L2 30V34L12 32" fill="currentColor"/><path d="M52 26L62 30V34L52 32" fill="currentColor"/>',
    cat: '<ellipse cx="32" cy="40" rx="20" ry="18" fill="currentColor"/><polygon points="10,26 17,8 25,26" fill="currentColor"/><polygon points="39,26 47,8 54,26" fill="currentColor"/><circle cx="24" cy="36" r="3.5" fill="white"/><circle cx="40" cy="36" r="3.5" fill="white"/><path d="M26 46Q32 52 38 46" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"/>',
    dog: '<ellipse cx="32" cy="40" rx="20" ry="17" fill="currentColor"/><ellipse cx="32" cy="22" rx="12" ry="10" fill="currentColor"/><ellipse cx="10" cy="32" rx="8" ry="6" fill="currentColor"/><ellipse cx="54" cy="32" rx="8" ry="6" fill="currentColor"/><circle cx="27" cy="20" r="3" fill="white"/><circle cx="37" cy="20" r="3" fill="white"/><path d="M26 46Q32 52 38 46" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"/>',
    fish: '<ellipse cx="28" cy="32" rx="22" ry="14" fill="currentColor"/><polygon points="50,20 64,32 50,44" fill="currentColor"/><circle cx="16" cy="28" r="4" fill="white"/>',
    bird: '<ellipse cx="34" cy="34" rx="18" ry="13" fill="currentColor"/><ellipse cx="20" cy="24" rx="12" ry="9" fill="currentColor"/><polygon points="52,32 62,22 62,44" fill="currentColor"/><path d="M8 24L2 22V26L8 28" fill="currentColor"/><circle cx="17" cy="22" r="3" fill="white"/>',
    apple: '<path d="M32 14C20 14 10 24 10 36 10 50 20 58 32 58 44 58 54 50 54 36 54 24 44 14 32 14Z" fill="currentColor"/><path d="M32 14C32 8 38 4 44 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M28 10C28 6 32 4 32 10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    coffee: '<path d="M10 22H50L45 54H15Z" fill="currentColor"/><path d="M50 28C62 28 62 44 50 44" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><rect x="8" y="56" width="44" height="6" rx="3" fill="currentColor"/><path d="M22 20C22 14 26 10 26 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M34 20C34 12 38 8 38 14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
    pizza: '<polygon points="32,4 60,58 4,58" fill="currentColor"/><circle cx="24" cy="40" r="5" fill="white"/><circle cx="40" cy="36" r="5" fill="white"/><circle cx="32" cy="50" r="4" fill="white"/>',
    cake: '<rect x="6" y="34" width="52" height="24" rx="4" fill="currentColor"/><rect x="14" y="22" width="36" height="14" rx="3" fill="currentColor"/><line x1="22" y1="8" x2="22" y2="22" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><line x1="32" y1="4" x2="32" y2="22" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><line x1="42" y1="8" x2="42" y2="22" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
};

function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function generateChallenge() {
    const catKeys = Object.keys(CATS);
    const targetCat = catKeys[crypto.randomInt(catKeys.length)];

    const targetItems = shuffle(CATS[targetCat]).slice(0, 3).map(k => ({ key: k, cat: targetCat }));
    const otherItems = [];
    for (const c of catKeys.filter(c => c !== targetCat)) {
        for (const k of shuffle(CATS[c]).slice(0, 3)) {
            otherItems.push({ key: k, cat: c });
        }
    }

    const all = shuffle([...targetItems, ...otherItems]);
    const correctIndices = all.reduce((acc, item, i) => {
        if (item.cat === targetCat) acc.push(i);
        return acc;
    }, []);

    const id = crypto.randomBytes(16).toString('hex');
    const expires = Date.now() + 10 * 60 * 1000; // 10 minutes
    const token = encrypt(JSON.stringify({ id, correctIndices, expires }));

    return {
        id,
        prompt: `Select all ${PROMPTS[targetCat]}`,
        images: all.map(item => ({ key: item.key, svg: ICONS[item.key] })),
        token,
    };
}

function validateChallenge(token, selectedIndices) {
    if (!token || !Array.isArray(selectedIndices)) return false;
    let data;
    try { data = JSON.parse(decrypt(token)); } catch { return false; }
    if (!data || Date.now() > data.expires) return false;
    const correct = [...data.correctIndices].sort((a, b) => a - b);
    const selected = [...selectedIndices].sort((a, b) => a - b);
    return correct.length === selected.length && correct.every((v, i) => v === selected[i]);
}

module.exports = { generateChallenge, validateChallenge };
