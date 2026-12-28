// report.js : draws an engine report (link or message). Used by the checking page and the detection drawer.
// Everything here comes from attackers' messages: always esc().

const Report = (() => {
    const { esc, icon, verdictBadge, defang, fmtTime, sourceLabel } = FS;
    const WORD = { legit: 'Legit', suspicious: 'Suspicious', malicious: 'Malicious' };
    const NEXT = {
        malicious: ['Do not open it, reply or call back.', 'Block the sender and report the message as spam.', 'Already typed a password, card or OTP? Change the password and call your bank now.'],
        suspicious: ['Do not share details or pay through this link.', 'Contact the sender another way, using a number you already have.', 'Mark it safe or malicious in Detections once you know.'],
        legit: ['Our checks found no strong warning signs.', 'Still be careful if it asks for money, a password or an OTP.'],
    };
    // Plain explanations for each kind of check. Keys are the category names the engine sends.
    const ABOUT = {
        'URL structure': 'How the address itself is written: lookalike names, odd endings, hidden parts.',
        DNS: 'Whether the name exists and where it points.',
        'Redirects & hosting': 'Every jump the link makes, and what kind of server answers.',
        'TLS certificate': 'Who issued the certificate, for which name, and how recently.',
        'Domain registration': 'When the domain was registered and by which company.',
        'Page behaviour': 'What the page asks for and where it sends it.',
        'Message content': 'Wording that rushes, threatens or asks for private details.',
        'Sender authentication': 'Whether the email really came from the address it shows.',
        'Embedded links': 'The result of opening each link inside the message.',
    };

    function gauge(risk) {
        const ticks = Array.from({ length: 41 }, (_, i) => {
            const a = Math.PI * (1 - i / 40), r = i % 10 ? 122 : 112;
            return `<line class="${i / 40 * 100 <= risk ? 'on' : ''}" style="--i:${i}" x1="${(150 + Math.cos(a) * r).toFixed(1)}" y1="${(156 - Math.sin(a) * r).toFixed(1)}" x2="${(150 + Math.cos(a) * 138).toFixed(1)}" y2="${(156 - Math.sin(a) * 138).toFixed(1)}"/>`;
        }).join('');
        return `<svg class="rv-gauge" viewBox="0 0 300 172" aria-hidden="true">${ticks}<path class="rv-needle" d="M150 156 146 62h8Z"/><circle cx="150" cy="156" r="9"/></svg>`;
    }

    /** Real timings from the engine, drawn as bars. */
    function trace(stages = []) {
        if (!stages.length) return '';
        const total = Math.max(1, stages.reduce((n, s) => n + (s.ms || 0), 0));
        let at = 0;
        return `<div class="rt">${stages.map((s, i) => {
            const l = at / total * 100, w = Math.max(1.2, (s.ms || 0) / total * 100);
            at += s.ms || 0;
            const word = s.status === 'ok' ? `${s.ms || 0} ms` : s.status === 'skipped' ? 'skipped' : 'no answer';
            return `<div class="rt-row ${esc(s.status)}" title="${esc(s.error || s.status)}"><span>${esc(s.name)}</span><i style="--l:${Math.min(98.8, l).toFixed(1)}%;--w:${w.toFixed(1)}%;--i:${i}"><u></u></i><b>${word}</b></div>`;
        }).join('')}</div>`;
    }

    function signalList(signals = []) {
        if (!signals.length) return '<p class="rs-none">No warning signs were raised.</p>';
        return `<div class="rs">${signals.map((s, i) => {
            const good = s.weight < 0;
            return `<details class="rs-row ${good ? 'good' : esc(s.severity)}" style="--i:${i}"><summary><span class="sev ${good ? 'trust' : esc(s.severity)}">${good ? 'good sign' : esc(s.severity)}</span><span class="rs-l">${esc(s.label)}</span><span class="rs-w" title="How much it counts"><i style="--w:${Math.min(100, Math.abs(s.weight) * 100).toFixed(0)}%"></i></span></summary>
              <div><p>${esc(s.detail)}</p><p class="rs-a"><b>${esc(s.category)}.</b> ${esc(ABOUT[s.category] || '')}</p></div></details>`;
        }).join('')}</div>`;
    }

    const kv = rows => `<dl class="kv">${rows.filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v, raw]) => `<dt>${esc(k)}</dt><dd>${raw ? v : esc(v)}</dd>`).join('')}</dl>`;
    const panel = (title, ico, body) => `<section class="re-p"><h4>${icon(ico)}${esc(title)}</h4>${body}</section>`;
    // "ioc" keeps capitals and small letters exactly as received. Addresses are case-sensitive after the domain.
    const code = v => `<span class="ioc">${esc(v)}</span>`;
    const days = n => n == null ? null : n >= 365 ? `${(n / 365).toFixed(1)} years (${n} days)` : `${n} days`;

    function urlEvidence(rep) {
        const e = rep.evidence || {};
        const out = [];
        const u = e.url;
        if (e.http) {
            out.push(panel(`Path of the link: ${e.http.chain.length} stop${e.http.chain.length > 1 ? 's' : ''}`, 'globe',
                `<ol class="hop">${e.http.chain.map((h, i) => `<li style="--i:${i}"><b>${esc(h.status)}</b><span class="ioc">${esc(defang(h.url))}</span><small>${esc(h.ip)}, ${esc(h.timeMs)} ms${h.server ? `, ${esc(h.server)}` : ''}</small></li>`).join('')}</ol>${kv([['Final status', e.http.finalStatus], ['Content type', e.http.contentType], ['Page size', e.http.bytes ? `${(e.http.bytes / 1024).toFixed(1)} KB` : null]])}`));
        }
        if (u) {
            out.push(panel('Address, taken apart', 'link', kv([
                ['Connection', u.scheme], ['Host', code(u.host), true],
                ['Displays as', u.unicodeHost !== u.host ? code(u.unicodeHost) : null, true],
                ['Real owner', code(u.registrableDomain), true], ['Prefix', u.subdomain ? code(u.subdomain) : null, true],
                ['Ending', u.publicSuffix], ['Port', u.port], ['Path', u.path !== '/' ? code(u.path) : null, true],
                ['Length', `${u.length} characters`], ['Randomness', `${u.hostEntropy} bits per character`],
            ])));
        }
        if (e.tls) {
            const t = e.tls;
            out.push(panel('Certificate', 'lock', kv([
                ['Trusted', t.authorized ? '<span class="sev trust">valid chain</span>' : `<span class="sev critical">${esc(t.authorizationError || 'untrusted')}</span>`, true],
                ['Issued to', t.subject?.CN], ['Organisation', t.subject?.O], ['Issuer', [t.issuer?.O, t.issuer?.CN].filter(Boolean).join(', ')],
                ['Valid from', t.validFrom?.slice(0, 10)], ['Valid to', t.validTo?.slice(0, 10)], ['Age', days(t.ageDays)], ['Protocol', t.protocol],
                ['Also covers', t.sans?.length ? code(t.sans.slice(0, 6).join(', ') + (t.sans.length > 6 ? ` +${t.sans.length - 6}` : '')) : null, true],
                ['SHA-256', t.fingerprint256 ? code(`${t.fingerprint256.slice(0, 47)}…`) : null, true],
            ])));
        }
        if (e.dns) {
            const d = e.dns, none = d.recordQueries ? 'none' : 'not asked';
            out.push(panel('DNS records', 'server', kv([
                ['A', d.a?.length ? code(d.a.map(r => r.address + (r.ttl != null ? ` (ttl ${r.ttl})` : '')).join(', ')) : 'none', true],
                ['AAAA', d.aaaa?.length ? code(d.aaaa.slice(0, 3).join(', ')) : null, true],
                ['MX', d.mx?.length ? code(d.mx.slice(0, 3).join(', ')) : none, true], ['NS', d.ns?.length ? code(d.ns.slice(0, 4).join(', ')) : null, true],
                ['SPF', d.spf ? code(d.spf.slice(0, 120)) : none, true], ['DMARC', d.dmarc ? code(d.dmarc.slice(0, 120)) : none, true],
            ])));
        }
        for (const [key, title] of [['registration', 'Domain registration'], ['originRegistration', 'Registration of the first link']]) {
            const r = e[key];
            if (!r) continue;
            out.push(panel(title, 'file', r.found === false ? `<p class="callout danger">${esc(r.domain)} is not registered.</p>` : kv([
                ['Domain', code(r.domain), true], ['Age', days(r.ageDays)], ['Registered', r.registered?.slice(0, 10)],
                ['Expires', r.expires?.slice(0, 10)], ['Registrar', r.registrar], ['Status', r.status?.join(', ')],
            ])));
        }
        if (e.content) {
            const c = e.content;
            out.push(panel('What the page does', 'file', kv([
                ['Title', c.title], ['Claims to be', c.claimedBrand], ['Forms', c.forms], ['Password fields', c.passwordFields],
                ['Asks for', c.sensitiveFields?.length ? c.sensitiveFields.join('; ') : null],
                ['Sends to', c.formTargets?.length ? code(c.formTargets.join(', ')) : null, true],
                ['Loads from', c.externalResourceDomains?.length ? code(c.externalResourceDomains.map(d => `${d.domain} ×${d.count}`).join(', ')) : null, true],
                ['Links', c.links], ['Page size', `${(c.bytes / 1024).toFixed(1)} KB`],
            ])));
        }
        return out.length ? `<div class="re">${out.join('')}</div>` : '';
    }

    function messageEvidence(rep) {
        const out = [];
        if (rep.preview) out.push(panel(rep.ocr ? 'Text read from the picture' : 'Message', 'message', `<blockquote class="msg">${esc(rep.preview)}</blockquote>`));
        const s = rep.evidence?.sender;
        if (s) {
            const res = v => v ? `<span class="sev ${v === 'pass' ? 'trust' : v === 'none' ? 'info' : 'critical'}">${esc(v)}</span>` : 'not reported';
            out.push(panel('Sender', 'mail', kv([
                ['Display name', s.name], ['Address', code(s.address), true], ['Replies go to', s.replyTo ? code(s.replyTo) : null, true],
                ['SPF', res(s.auth?.spf), true], ['DKIM', res(s.auth?.dkim), true], ['DMARC', res(s.auth?.dmarc), true],
            ])));
        }
        const ch = rep.channel;
        if (ch) {
            out.push(panel('How it arrived', ch.type === 'sms' ? 'phone' : 'mail', kv([
                ['Source', ch.type === 'sms' ? 'Android SMS' : 'Gmail'], ['Device', ch.device], ['Mailbox', ch.mailbox], ['Sender', ch.sender],
                ['Received', ch.receivedAt || ch.date ? fmtTime(ch.receivedAt || ch.date) : null], ['Message-ID', ch.messageId ? code(ch.messageId) : null, true],
            ])));
        }
        if (rep.ocr) out.push(panel('Picture', 'image', kv([['Characters read', rep.ocr.characters], ['Reading confidence', `${rep.ocr.confidence}%`]])));
        return out.length ? `<div class="re">${out.join('')}</div>` : '';
    }

    function links(rep) {
        if (!rep.links?.length) return '';
        return `<h3 class="rh">Links inside</h3><div class="rl">${rep.links.map(l => `
            <details class="link-item"><summary>${verdictBadge(l.verdict)}<span class="ioc">${esc(defang(l.finalUrl || l.url))}</span><b>${esc(l.risk)}/100</b></summary>
              <div>${l.report?.stages?.length ? `${trace(l.report.stages)}${signalList(l.report.signals)}${urlEvidence(l.report)}` : `<p>${esc(l.summary)}</p>`}</div></details>`).join('')}</div>`;
    }

    /** Draw a full report. `detection` (optional) adds source, time and sender. */
    function render(container, rep, detection) {
        const isUrl = rep.kind === 'url';
        const target = isUrl ? rep.url : (rep.links?.[0]?.url || '');
        const v = WORD[rep.verdict] ? rep.verdict : 'suspicious';
        const n = rep.signals?.length || 0;
        // On a phone the verdict, the advice and the signs come first; the rest opens with a tap.
        const more = (title, html) => (html ? `<details class="rx"${matchMedia('(max-width: 767px)').matches ? '' : ' open'}><summary class="rh">${title}</summary>${html}</details>` : '');
        container.innerHTML = `
          <article class="rv" data-v="${v}" style="--a:${Number(rep.risk) || 0}">
            <div class="rv-l" role="img" aria-label="Risk ${esc(rep.risk)} of 100, ${WORD[v]}">${gauge(rep.risk)}<b class="rv-n" data-roll>${esc(rep.risk)}</b></div>
            <div class="rv-r">
              <h3 data-word>${WORD[v]}</h3>
              <p class="rv-s">${esc(rep.summary || '')}</p>
              ${detection?.subject ? `<p class="rv-sub">${esc(detection.subject)}</p>` : ''}
              ${target ? `<p class="ioc rv-u">${esc(defang(target))}</p>` : ''}
              ${isUrl && rep.finalUrl && rep.finalUrl !== rep.url ? `<p class="ioc rv-u">Lands on ${esc(defang(rep.finalUrl))}</p>` : ''}
              <p class="rv-m">${detection ? `${sourceLabel(detection.source)}` : ''}<span>${esc(rep.confidence ?? '–')}% sure</span><span>${rep.durationMs != null ? `${(rep.durationMs / 1000).toFixed(1)} s` : '–'}${rep.cached ? ', from a recent check' : ''}</span><span>${esc(fmtTime(rep.analyzedAt || detection?.created_at || Date.now()))}</span>${detection?.sender ? `<span>From ${esc(detection.sender)}</span>` : ''}</p>
              <div class="rv-b no-print">${target ? `<button type="button" class="btn btn-sm" data-act="copy">${icon('copy')}Copy safe link</button>` : ''}<button type="button" class="btn btn-sm" data-act="export">${icon('download')}Save as JSON</button></div>
            </div>
          </article>
          <section class="rn"><h3 class="rh">What to do now</h3><ol>${NEXT[v].map((t, i) => `<li style="--i:${i}">${t}</li>`).join('')}</ol></section>
          <h3 class="rh">${n ? `${n} sign${n === 1 ? '' : 's'} found` : 'Signs'}</h3>${signalList(rep.signals)}
          ${isUrl ? '' : links(rep)}
          ${more('Evidence', isUrl ? urlEvidence(rep) : messageEvidence(rep))}
          ${isUrl && rep.stages?.length ? more('How long each check took', trace(rep.stages)) : ''}`;

        if (window.FTC && !FTC.calm) {
            const art = container.querySelector('.rv');
            art.classList.add('from0');
            requestAnimationFrame(() => requestAnimationFrame(() => art.classList.remove('from0')));
            FTC.roll(container.querySelector('[data-roll]'), Number(rep.risk) || 0, { from: 0, ms: 1100 });
            FTC.decode(container.querySelector('[data-word]'));
        }
        container.querySelector('[data-act="copy"]')?.addEventListener('click', () => FS.copy(defang(target)));
        container.querySelector('[data-act="export"]').addEventListener('click', () =>
            FS.download(`fraudshield-${detection?.id || 'report'}-${rep.verdict}.json`, JSON.stringify({ detection, report: rep }, null, 2)));
    }

    return { render, WORD };
})();
