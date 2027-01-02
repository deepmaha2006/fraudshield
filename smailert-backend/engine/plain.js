// engine/plain.js
// Turns a technical report into what a person wants to know: what is this, who sent it, what does it
// want, why do we think so, what should I do. The technical report stays as it is.

const { parse: parseDomain } = require('tldts');
const { classify, scamById, readSender } = require('./scams');

// One short sentence for each sign. `h` is the address it is about, if there is one.
const WHY = {
    'embedded-domain': h => `The address starts like a known site, but it really belongs to ${h || 'someone else'}.`,
    homograph: () => 'The address uses letters that only look like normal ones.',
    idn: () => 'The address contains unusual letters.',
    'ip-host': () => 'The link has only numbers and no site name.',
    userinfo: () => 'The link hides its real address behind an @ sign.',
    'high-entropy': () => 'The site name looks like random letters.',
    'digit-heavy': () => 'The site name is full of numbers.',
    hyphenated: () => 'The site name is stitched together with many dashes.',
    'deep-subdomain': () => 'The address is unusually long and split into many parts.',
    'unknown-suffix': () => 'The address has an ending that does not exist.',
    'no-tls': () => 'The page is not protected: others could read what you type.',
    'no-resolve': () => 'The site does not exist or was already removed.',
    unregistered: () => 'Nobody owns this address.',
    'registry-hold': () => 'The address was shut down by the registry.',
    'age-days': () => 'The site was set up only days ago. Scam sites usually are.',
    'age-weeks': () => 'The site is only a few weeks old.',
    'age-months': () => 'The site is only a few months old.',
    'cross-redirect': () => 'The link jumps through other sites before it arrives.',
    downgrade: () => 'The link switches to an unprotected page on the way.',
    'cert-expired': () => 'The security certificate of the site has run out.',
    'cert-self-signed': () => 'The site made its own security certificate. Nobody checked it.',
    'cert-mismatch': () => 'The security certificate belongs to another site.',
    'cert-untrusted': () => 'The security certificate cannot be trusted.',
    'tls-fail': () => 'No secure connection to the site is possible.',
    'brand-mismatch': () => 'The page uses the name of a company that does not own it.',
    'cloned-assets': () => 'The page copies pictures from the real company.',
    'password-form': () => 'The page asks for a password.',
    'sensitive-fields': () => 'The page asks for card or identity details.',
    'form-exfil': () => 'What you type is sent to a different site.',
    'form-http': () => 'What you type is sent unprotected.',
    'kit-handler': () => 'The page is built like a ready-made scam page.',
    'apk-lure': () => 'The page wants you to install an app file.',
    executable: () => 'The link downloads a program.',
    'obfuscated-js': () => 'The page hides what it does.',
    'hidden-iframe': () => 'The page loads something invisible.',
    'no-right-click': () => 'The page blocks a closer look.',
    'internal-ip': () => 'The link points into a private network.',
    'non-web-port': () => 'The link opens an unusual door on the server.',
    'odd-port': () => 'The link opens an unusual door on the server.',
    'anchor-mismatch': () => 'The link shows one address and opens another.',
    'remote-access': () => 'It wants you to install an app that lets others control your phone.',
    'cred-urgency': () => 'It wants private details and puts you under time pressure.',
    'threat-urgency': () => 'It threatens you and sets a deadline.',
    'money-pressure': () => 'It talks about money and rushes you.',
    'dmarc-fail': () => 'The e-mail does not really come from the address it shows.',
    'spf-fail': () => 'The e-mail was sent from a server that the sender does not use.',
    'dkim-fail': () => 'The seal of the e-mail is broken: it was changed or forged.',
    'display-spoof': () => 'The sender name shows one company, the address belongs to another.',
    'reply-divert': () => 'Your answer would go to a different address.',
    'known-bad': h => `${h || 'The site'} is on a public list of scam sites.`,
    'your-report': h => `You marked ${h || 'this site'} as a scam before.`,
    'file-app': () => 'An app file is attached. Real companies never send apps by mail.',
    'file-program': () => 'A program is attached. It can take over your computer.',
    'file-page': () => 'The attachment is a hidden web page, not a normal document.',
    'office-person': () => 'It speaks for an office or a bank, but comes from a private phone number.',
};
const GOOD = {
    'age-established': 'The site has existed for many years.',
    'cert-ov': 'The company behind the site was checked for its certificate.',
    'auth-pass': 'The e-mail really comes from the address it shows.',
};
const domainOf = host => (host ? parseDomain(host).domain || host : null);
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } };

const DO = {
    malicious: ['Do not open the link, call back or reply.', 'Delete it and block the sender.', 'Already paid or typed something? Call 1930 and your bank now.'],
    suspicious: ['Do not pay or type anything yet.', 'Ask the company or person through a number or app you already use.', 'If you do not know the sender, delete it.'],
    legit: ['Nothing to do.', 'No bank or office ever needs your OTP, PIN or password.'],
};
const TITLE = { malicious: 'This is very likely a scam', suspicious: 'Be careful with this', legit: 'Looks fine' };

/** `d`: the saved detection, or what is known about it: { sender, subject } */
function describe(report, d = {}) {
    const isUrl = report.kind === 'url';
    const text = isUrl ? '' : [d.subject, report.preview].filter(Boolean).join('. ');
    const links = isUrl ? [report] : (report.links || []).map(l => l.report && l.report.signals ? l.report : l);
    const hosts = links.map(l => hostOf(l.finalUrl || l.url)).filter(Boolean);
    const c = isUrl ? null : classify(text, { sender: d.sender, hosts });
    const verdict = TITLE[report.verdict] ? report.verdict : 'suspicious';

    // A pattern found now counts for an old report only if that report was a warning as well.
    const saved = (report.signals || []).find(s => /^scam-/.test(s.id));
    const scam = verdict === 'legit' ? null : saved ? scamById(saved.id.slice(5)) : c?.found[0]?.rule || null;

    const bad = [], good = [];
    const take = (signals, host) => { for (const s of [...(signals || [])].sort((a, b) => b.weight - a.weight)) {
        const key = s.id.replace(/^(dest|origin)-/, '').replace(/:.*$/, '');
        if (s.weight > 0.1 && Object.hasOwn(WHY, key)) bad.push([s.weight, WHY[key](key === 'embedded-domain' ? domainOf(host) : host)]);
        else if (s.weight < 0 && Object.hasOwn(GOOD, key)) good.push(GOOD[key]);
    } };
    take(isUrl ? [] : report.signals, null);
    for (const l of links) take(l.signals, hostOf(l.finalUrl || l.url));
    const why = [...new Set(bad.sort((a, b) => b[0] - a[0]).map(x => x[1]))];

    const wants = [];
    if (c) {
        if (/\.apk\b|install|download/i.test(text) && verdict !== 'legit') wants.push('install an app');
        if (c.found.some(f => f.rule.id === 'otp-ask')) wants.push('give a secret code');
        if (hosts.length) wants.push('open a link');
        if (c.phone) wants.push('call or write to a number');
        if (scam && /\b(pay|fee|transfer|send)\b|भुगतान|₹/i.test(text)) wants.push('pay money');
    }
    const from = isUrl ? null : c.from;
    // The words in the message that gave it away, to be marked in the text.
    const words = verdict === 'legit' ? [] : [...new Set([
        ...(c ? c.found.flatMap(f => f.words) : []),
        ...(report.signals || []).filter(s => s.category === 'Message content').flatMap(s => [...String(s.detail).matchAll(/"([^"]{3,60})"/g)].map(m => m[1])),
    ].map(w => w.trim().toLowerCase()).filter(w => w.length > 2))].slice(0, 14);
    const type = isUrl ? { id: 'link', name: 'Link' } : scam ? { id: 'scam', name: scam.name } : c.type;
    const who = from => (from && !['unknown', 'name'].includes(from.kind) ? ` from ${from.name}` : '');
    const line = scam ? scam.what : verdict === 'legit' ? (isUrl ? `This link opens ${hosts[0] || 'the site you see'}. We found nothing wrong with it.` : `${type.name}${who(c.from)}. We found nothing wrong with it.`)
        : isUrl ? (verdict === 'malicious' ? 'This site shows the signs of a scam page.' : 'Do not type or pay anything on this page until you are sure who runs it.') : `${type.name}${who(c.from)}. Something about it does not fit.`;
    return {
        line, words,
        title: scam ? `Likely scam: ${scam.name}` : TITLE[verdict],
        type,
        scam: scam && { id: scam.id, name: scam.name, what: scam.what, how: scam.how },
        from: from && { ...from, note: from.kind === 'registered' ? 'Registered company sender' : from.kind === 'person' ? 'Private phone number' : from.kind === 'foreign' ? 'Number from abroad' : from.kind === 'short' ? 'Short company number' : from.kind === 'email' ? from.address : '' },
        wants,
        why: verdict === 'legit' ? [...new Set(good)].slice(0, 2) : why.slice(0, 3),
        todo: isUrl && verdict === 'malicious' ? ['Do not open the link.', 'If someone sent it to you, delete the message and block the sender.', DO.malicious[2]] : DO[verdict],
        goes: [...new Set(hosts)].slice(0, 5),
    };
}

/** One line for lists: the words of the message, not its link. */
function snippet(report, d = {}) {
    const t = report.kind === 'url' ? '' : (d.subject || report.preview || '');
    return t.replace(/\s+/g, ' ').trim().slice(0, 160) || null;
}

/** The same plain sentence for a sign, without an address. Null when the sign has none. */
const signOf = id => { const scam = /^scam-/.test(id) && scamById(id.slice(5)); const key = id.replace(/^(dest|origin)-/, '').replace(/:.*$/, ''); return scam ? scam.name : Object.hasOwn(WHY, key) ? WHY[key](null).replace(/\.$/, '') : null; };

module.exports = { signOf, describe, snippet, readSender };
