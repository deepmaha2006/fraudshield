// ft-rules.js : the text and URL-structure rules from engine/lexical.js and engine/index.js, for the browser.
// Same weights and thresholds. DNS, redirects, TLS, registry and page checks need the server and are not here.
// Keep the Hindi (Devanagari) words the same as in engine/index.js.
window.FSRules = (() => {
  const L = {
    urgency:
      /\b(urgent(?:ly)?|immediately|within \d+\s*(?:hours?|hrs|minutes?|mins)|today only|last (?:chance|warning|reminder|date)|expir(?:e|es|ed|ing)|suspend(?:ed)?|blocked|deactivat\w*|turant|jaldi|abhi\b|band ho)|तुरंत|जल्दी|अभी|बंद हो|ब्लॉक|आखिरी मौका/i,
    credentials:
      /\b(otp|one[- ]time password|password|passcode|cvv|card (?:number|details)|kyc|aadha+r|pan card|upi pin|net ?banking|verify (?:your )?(?:account|identity|details)|update (?:your )?(?:details|kyc|pan))\b|ओटीपी|पासवर्ड|केवाईसी|आधार|पिन नंबर/i,
    money:
      /(\bwon\b|winner|prize|lottery|reward|cashback|refund|bonus|free gift|lucky draw|\binvest(?:ment)?\b|guaranteed returns?|\bcrypto|₹\s?\d[\d,]*|\brs\.?\s?\d[\d,]*|\binr\s?\d|\$\s?\d)|इनाम|लॉटरी|रिफंड/i,
    threat:
      /\b(legal action|police|arrest(?:ed)?|court|penalty|\bfine\b|\bfir\b|cyber ?cell|disconnect(?:ed|ion)?|electricity (?:will be|supply)|customs)|पुलिस|गिरफ्तार|कानूनी/i,
    remote: /\b(anydesk|teamviewer|quick ?support|rustdesk|screen ?shar\w*)\b/i,
  };
  const SUF2 = /(^|\.)((co|com|org|net|gov|ac|edu|res|nic|gen|firm|ind)\.(in|uk|au|jp|nz|za|br))$/i;
  const KNOWN =
    /\.(com|net|org|in|io|co|info|app|dev|xyz|top|online|site|shop|club|live|me|ai|biz|gov|edu|uk|us|link|click|bank|store|tech|cloud|page|ly|gl|cc|tv|ru|cn|de|fr|jp|au|br|za|nz)$/i;
  const LINK = /\b(?:h(?:tt|xx)ps?:\/\/)[^\s<>"'`)]+|(?<![@\w.-])(?:[a-z0-9-]+(?:\.|\[\.\]))+[a-z]{2,24}(?:\/[^\s<>"'`)]*)?\b/gi; // eslint-disable-line security/detect-unsafe-regex
  const refang = s =>
    s
      .replace(/^hxxp/i, 'http')
      .replace(/\[\.\]/g, '.')
      .replace(/\[:\]/g, ':')
      .replace(/[.,;:!?]+$/, '');
  const or = a => 1 - a.reduce((p, s) => p * (1 - s.w), 1);
  const sig = (label, why, w) => ({ label, why, w });
  const entropy = s => {
    const f = {};
    for (const c of s) f[c] = (f[c] || 0) + 1;
    return Object.values(f).reduce((h, c) => h - (c / s.length) * Math.log2(c / s.length), 0);
  };

  function split(host) {
    if (/^\d+(\.\d+){3}$/.test(host)) return { ip: true, sub: '', dom: host, label: host }; // eslint-disable-line security/detect-unsafe-regex
    const p = host.split('.'),
      n = SUF2.test(host) ? 3 : 2;
    return { ip: false, sub: p.slice(0, -n).join('.'), dom: p.slice(-n).join('.'), label: p.at(-n) || host };
  }
  function url(raw) {
    let s = refang(raw.trim());
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    const u = new URL(s),
      out = [],
      host = u.hostname,
      h = split(host),
      add = (...a) => out.push(sig(...a));
    if (h.ip) add('Raw IP address instead of a name', `Real services publish a domain name, not ${host}.`, 0.55);
    if (u.username || u.password) add('The @ trick', `Everything before the @ is ignored. The link really opens ${host}.`, 0.6);
    if (host.includes('xn--')) add('Letters from another alphabet', `${host} is drawn with lookalike characters.`, 0.2);
    if (!h.ip && !KNOWN.test(host))
      add('Unrecognised domain ending', `".${host.split('.').pop()}" is not a normal public ending.`, 0.35);
    if (h.sub.split('.').some(l => /^(com|net|org|gov|edu|co|in|io|info)$/i.test(l)))
      add('Another site’s name used as a prefix', `"${h.sub}" is decoration. The site belongs to ${h.dom}.`, 0.55);
    if (h.sub && h.sub.split('.').length >= 3)
      add('Very deep subdomain', `${h.sub.split('.').length} levels before the real name.`, 0.2);
    const hy = (h.label.match(/-/g) || []).length;
    if (hy >= 2) add('Stuffed with hyphens', `"${h.label}" looks like a throwaway name.`, 0.15 + Math.min(hy - 2, 3) * 0.05);
    const dg = (h.label.match(/\d/g) || []).length;
    if (h.label.length >= 8 && dg / h.label.length > 0.3) add('Mostly digits', `"${h.label}" is hard to tie to anyone.`, 0.2);
    const le = h.label.replace(/[^a-z]/gi, '');
    if (h.label.length >= 12 && entropy(h.label) >= 3.5 && le && (le.match(/[aeiou]/gi) || []).length / le.length < 0.25)
      add('Random-looking name', 'Looks machine-generated.', 0.3);
    if (u.port && !['80', '443'].includes(u.port)) add('Unusual port', `Served on port ${u.port}.`, 0.25);
    if (u.protocol === 'http:') add('No encryption', 'Anything typed there travels in clear text.', 0.2);
    if (/=(https?:\/\/[^&]+)/i.test(u.search)) add('Carries a second link inside', 'It may bounce you somewhere else.', 0.2);
    const ex = u.pathname.toLowerCase().match(/\.(apk|exe|scr|msi|bat|cmd|vbs|js|jar|ps1|hta|iso|img|zip|rar|7z)$/);
    if (ex)
      add(
        'Downloads a file',
        `The link ends in .${ex[1]}. Messages should not deliver installers.`,
        ex[1] === 'apk' ? 0.6 : 0.45,
      );
    const parts = [
      [u.protocol + '//', 'scheme', 'How it connects'],
      u.username && [decodeURIComponent(u.username) + '@', 'bait', 'Ignored by the browser'],
      h.sub && [h.sub + '.', h.sub === 'www' ? '' : 'bait', h.sub === 'www' ? 'Usual prefix' : 'Prefix, anyone can type this'],
      [h.dom, 'dom', 'Who really owns it'],
      u.port && [':' + u.port, 'path', 'Port'],
      (u.pathname + u.search).length > 1 && [u.pathname + u.search, 'path', 'Page and data'],
    ].filter(Boolean);
    return { host, parts, signals: out, risk: Math.round(or(out) * 100) };
  }
  const verdict = r => (r >= 65 ? 'malicious' : r >= 30 ? 'suspicious' : 'legit');

  function check(text) {
    text = String(text || '').slice(0, 4000);
    const hit = {},
      marks = [],
      out = [],
      links = [];
    for (const k in L) {
      const m = text.match(L[k]);
      if (m) {
        hit[k] = m[0];
        marks.push({ i: m.index, n: m[0].length, k });
      }
    }
    const q = k => `"${hit[k]}"`,
      add = (...a) => out.push(sig(...a));
    if (hit.remote) add('Asks for a remote-control app', `${q('remote')} hands over your screen.`, 0.55);
    if (hit.credentials && hit.urgency)
      add('Rushes you for private details', `${q('urgency')} next to ${q('credentials')}.`, 0.4);
    else if (hit.credentials) add('Mentions private details', q('credentials'), 0.15);
    if (hit.threat && hit.urgency) add('Threat with a deadline', `${q('threat')} with ${q('urgency')}.`, 0.35);
    else if (hit.threat) add('Threatening language', q('threat'), 0.12);
    if (hit.money && (hit.urgency || hit.credentials))
      add('Money under pressure', `${q('money')} with ${q(hit.urgency ? 'urgency' : 'credentials')}.`, 0.3);
    else if (hit.money) add('Mentions money', q('money'), 0.08);
    const ab = text.replace(/[^a-z]/gi, '');
    if (ab.length > 40 && (ab.match(/[A-Z]/g) || []).length / ab.length > 0.5)
      add('Mostly capitals', 'A common pressure style.', 0.08);
    for (const m of text.matchAll(LINK)) {
      try {
        const l = url(m[0]);
        links.push(l);
        marks.push({ i: m.index, n: m[0].length, k: 'link' });
      } catch {
        /* not a link */
      }
    }
    const bare = links.length === 1 && text.trim() === [...text.matchAll(LINK)][0]?.[0];
    if (bare) out.push(...links[0].signals);
    else
      links.slice(0, 5).forEach(l => {
        if (l.risk >= 30)
          out.push({
            ...sig(
              `Link scores ${l.risk}`,
              l.signals
                .map(s => s.label.toLowerCase())
                .slice(0, 3)
                .join(', ') + '.',
              Math.min(l.risk / 100, 0.95),
            ),
            link: 1,
          });
      });
    out.sort((a, b) => b.w - a.w);
    const risk = Math.round(or(out) * 100);
    return { risk, verdict: verdict(risk), signals: out, links, marks: marks.sort((a, b) => a.i - b.i) };
  }
  return { check, url, verdict };
})();
