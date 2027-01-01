// >>> rust-anything: smailert-core is on. `rust-anything disable ../rust-engine/smailert-core` removes this block.
// @ts-ignore
const __rustAnything_smailert_core = ((p) => p && p.env.RUST_ANYTHING_MODE !== 'old' && p.env.RUST_ANYTHING_UNIT_SMAILERT_CORE !== 'original' && (() => { try { const m = p.getBuiltinModule('node:module'); const at = p.getBuiltinModule('node:path').join(__dirname, "../rust-engine/smailert-core/index.cjs"); return m.createRequire(at)(at) } catch (e) { if (p.env.RUST_ANYTHING_MODE === 'new') throw e } })())(globalThis.process)
// @ts-ignore
if (__rustAnything_smailert_core) { readSender = __rustAnything_smailert_core.readSender }
// <<< rust-anything: smailert-core
// engine/scams.js
// What kind of message is this, and does it follow a known scam? The knowledge is in knowledge/scam-rules.json:
// plain word lists, no patterns from outside, so a new scam is added without touching code.

const { parse: parseDomain } = require('tldts');
const DB = require('../knowledge/scam-rules.json');

const SPECIAL = /[.*+?^${}()|[\]\\]/g;
/** One alternation per word group. Latin words must stand alone; Devanagari has no \b, so it is matched as written. */
function compile(words) {
    const parts = words.map(w => {
        const open = w.endsWith('*');
        const t = (open ? w.slice(0, -1) : w).toLowerCase().replace(SPECIAL, '\\$&').replace(/ /g, '\\s+');
        const latin = /[a-z0-9]/i.test(w);
        return `${/^[a-z0-9]/i.test(w) ? '(?<![a-z0-9])' : ''}${t}${latin && !open && /[a-z0-9]$/i.test(w) ? '(?![a-z0-9])' : ''}`;
    });
    // eslint-disable-next-line security/detect-non-literal-regexp -- escaped words from our own data file
    return new RegExp(parts.join('|'), 'i');
}
const RULES = DB.rules.map(r => ({ ...r, tests: r.all.map(compile) }));
const TYPES = DB.types.map(t => ({ ...t, test: compile(t.any) }));
const OFFICIAL = new Set(DB.official), SHARED = new Set(DB.shared);

/** Same letters for the same look: full-width and styled letters, and invisible characters between letters. */
const normalise = text => String(text || '').normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]/g, '').replace(/\s+/g, ' ').slice(0, 20000);

// "Never share your OTP" is advice from an honest sender and must not count as asking for the OTP.
const ADVICE = [
    // eslint-disable-next-line security/detect-unsafe-regex -- literal advice pattern, bounded {0,120}
    /\b(?:do not|don'?t|never|not to|please avoid|avoid)\s+(?:ever\s+)?(?:share|shar|disclos|giv|reveal|tell|forward|send|enter|click|provide)[^.!\n|]{0,120}/gi,
    /\b(?:will|does|do|would)\s+(?:never|not)\s+(?:ask|call|request)[^.!\n|]{0,120}/gi,
    /\bnever\s+asks?\b[^.!\n|]{0,120}/gi,
    /(?:otp|pin|cvv|password)[^.!\n|]{0,40}\b(?:share|kisi)[^.!\n|]{0,20}\b(?:na|mat|nahi)\b[^.!\n|]{0,20}/gi,
    /[^.!\n|]{0,60}\b(?:share|batay?[ea]?)\s+(?:na|mat|nahi)\b[^.!\n|]{0,20}/gi,
    /[^।.!\n]{0,80}(?:न|ना|मत|नहीं)\s*(?:बताए|बताएं|बताना|साझा|शेयर|दें|दीजिए)[^।.!\n]{0,20}/g,
    /[^।.!\n]{0,80}(?:साझा|शेयर)\s*(?:न|ना|मत)\s*कर[^।.!\n]{0,20}/g,
];
const withoutAdvice = text => ADVICE.reduce((t, re) => t.replace(re, ' '), text);

// eslint-disable-next-line security/detect-unsafe-regex -- literal phone pattern, optional prefix is unambiguous
const PHONE = /(?<![\d.,₹])(?:\+?91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?!\d)/;
const isOfficial = host => { const d = parseDomain(host || ''); return OFFICIAL.has(d.domain) || /(^|\.)(gov|nic|bank)\.in$/i.test(host || ''); };
const isShared = host => SHARED.has(host) || SHARED.has(parseDomain(host || '').domain);

const LETTER = { P: 'advertising', S: 'service message', T: 'transaction', G: 'government' };
/**
 * Who is it from? Indian companies must register a sender name (VM-AIRTEL-S). The letters in front
 * are the network, the last letter is the kind of message. A person has a phone number.
 */
function readSender(sender) {
    const s = String(sender || '').trim();
    if (!s || s === 'unknown') return { kind: 'unknown', name: 'Unknown sender' };
    const h = /^[A-Z]{2}-([A-Z0-9]{3,11})(?:-([PSTG]))?$/i.exec(s);
    if (h) return { kind: 'registered', name: h[1], letter: h[2] ? h[2].toUpperCase() : null, use: h[2] ? LETTER[h[2].toUpperCase()] : null, raw: s };
    const digits = s.replace(/[\s()+-]/g, '');
    if (/^(?:91|0)?[6-9]\d{9}$/.test(digits)) return { kind: 'person', name: s };
    if (/^\d{3,8}$/.test(digits)) return { kind: 'short', name: s };
    if (/^\d{9,15}$/.test(digits)) return { kind: /^(?:91|0)/.test(digits) ? 'person' : 'foreign', name: s };
    const mail = /<([^<>\s]+@[^<>\s]+)>$/.exec(s) || /^([^<>\s]+@[^<>\s]+)$/.exec(s);
    if (mail) return { kind: 'email', name: s.replace(/\s*<[^<>]*>$/, '') || mail[1], address: mail[1] };
    return { kind: 'name', name: s.slice(0, 60) };
}

const OFFICE = compile(['bank', 'kyc', 'electricity', 'bijli', 'customs', 'police', 'cbi', 'income tax', 'rto', 'challan', 'trai', 'customer care', 'courier', 'fedex', 'india post', 'account', 'debit card', 'credit card', 'lottery', 'बैंक', 'बिजली', 'पुलिस', 'केवाईसी']);

/**
 * @param {string} text
 * @param {{ sender?: string, hosts?: string[] }} where  hosts: every host behind the links in the message
 */
function classify(text, { sender, hosts = [] } = {}) {
    const all = normalise(text), asks = withoutAdvice(all);
    const from = readSender(sender);
    const phone = PHONE.test(asks);
    const link = hosts.length > 0;
    const onlyOfficial = link && hosts.every(isOfficial);
    const type = TYPES.find(t => t.test.test(all));

    const found = [];
    for (const r of RULES) {
        if (r.needs === 'link' && !link) continue;
        if (r.needs === 'contact' && !link && !phone) continue;
        if (!r.tests.every(t => t.test(asks))) continue;
        let weight = r.weight;
        // Real companies write "update your KYC" too. A registered sender or an official address makes the
        // pattern less telling, but never silent: names on an SMS can be misused as well.
        if (onlyOfficial) weight *= 0.35;
        else if (from.kind === 'registered') weight *= 0.6;
        found.push({ rule: r, weight: Math.round(weight * 100) / 100, words: r.tests.map(t => t.exec(asks)[0]) });
    }
    found.sort((a, b) => b.weight - a.weight);
    const officeFromPerson = ['person', 'foreign'].includes(from.kind) && OFFICE.test(asks) && (phone || link) && found.length > 0;

    return {
        from, phone, link, onlyOfficial,
        // An honest code message: it has no link and does not ask to pass the code on.
        plainCode: type?.id === 'otp' && !link && !found.length,
        found, officeFromPerson,
        type: type ? { id: type.id, name: type.name } : from.letter === 'P' ? { id: 'offer', name: 'Offer or advertising' } : from.letter === 'G' ? { id: 'government', name: 'Government message' }
            : from.kind === 'person' ? { id: 'personal', name: 'Personal message' } : { id: 'other', name: from.kind === 'email' ? 'E-mail' : 'Message' },
    };
}

const scamById = id => RULES.find(r => r.id === id) || null;

/** What a list calls a message: the name of the scam or of the kind of message. */
const NAMES = { ...Object.fromEntries(DB.types.map(t => [t.id, t.name])), personal: 'Personal message', government: 'Government message', link: 'Link', other: 'Message' };
const labelOf = (category, scamType) => (category === 'scam' ? RULES.find(r => r.id === scamType)?.name || 'Scam' : NAMES[category] || null);

module.exports = { labelOf, classify, readSender, scamById, withoutAdvice, normalise, isShared, isOfficial, RULES, TYPES, UPDATED: DB.updated };
