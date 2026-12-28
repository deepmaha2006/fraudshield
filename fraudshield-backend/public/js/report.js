// report.js : draws an engine report (link or message). Used by the checking page and the detection drawer.
// Everything here comes from attackers' messages: always esc().

const Report = (() => {
    const { esc, icon, verdictBadge, defang, fmtTime } = FS;
    const WORD = FS.VERDICT_LABEL;
    const VIA = { gmail: 'Gmail', sms: 'SMS on your phone', screenshot: 'your screenshot', manual: 'your check' };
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

    // ---------------------------------------------------------------- the simple part, for everyone
    /** The message with the telling words marked and links underlined. Works on plain text, then escapes each piece. */
    function marked(text, words = []) {
        const LINK = /\bh(?:tt|xx)ps?:\/\/[^\s<>"']+/gi;
        const low = text.toLowerCase(), hits = [...text.matchAll(LINK)].map(m => [m.index, m.index + m[0].length, 'a']);
        const free = (from, to) => hits.every(h => to <= h[0] || from >= h[1]);
        for (const w of [...words].sort((x, y) => y.length - x.length)) {
            for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) {
                let end = i + w.length;
                while (end < text.length && /[\p{L}\p{M}\p{N}]/u.test(text[end])) end++;
                if ((i === 0 || !/[\p{L}\p{M}\p{N}]/u.test(text[i - 1])) && free(i, end)) hits.push([i, end, 'w']);
            }
        }
        let out = '', at = 0, n = 0;
        for (const [from, to, kind] of hits.sort((x, y) => x[0] - y[0])) {
            const piece = text.slice(from, to);
            out += esc(text.slice(at, from)) + (kind === 'a' ? `<span class="ioc">${esc(defang(piece))}</span>` : `<mark style="--i:${n++}">${esc(piece)}</mark>`);
            at = to;
        }
        return out + esc(text.slice(at));
    }

    /** The part of an address that says who owns it stands out. */
    function owner(link) {
        const u = link.evidence?.url, host = u?.unicodeHost || u?.host, dom = u?.registrableDomain;
        const full = defang(link.finalUrl || link.url);
        const d = dom && host && !link.finalUrl ? defang(dom) : null, i = d ? full.lastIndexOf(d, full.indexOf('/', 9) < 0 ? undefined : full.indexOf('/', 9)) : -1;
        return i < 0 ? esc(full) : `${esc(full.slice(0, i))}<b>${esc(d)}</b>${esc(full.slice(i + d.length))}`;
    }

    const ICON = { otp: 'lock', transaction: 'activity', bill: 'file', delivery: 'inbox', travel: 'globe', security: 'shield', appointment: 'calendar', telecom: 'phone', offer: 'bolt', news: 'mail', personal: 'user', government: 'server', link: 'link', scam: 'shieldAlert', other: 'message' };
    const nameOf = d => (d.kind === 'url' ? 'Link' : d.label || 'Message');
    const wordsOf = d => d.snippet || d.subject || (/^https?:/i.test(d.target) ? defang(d.target) : d.target);

    /** One line of a list: the words of the message, who sent it, what it is. */
    function row(d, i = 0) {
        const said = { safe: 'You marked it safe', scam: 'You marked it as a scam' }[d.answer];
        return `<li class="cx-row ${esc(d.verdict)}" data-id="${d.id}" style="--i:${Math.min(i, 12)}">
          <b>${icon(ICON[d.verdict === 'legit' && d.category === 'scam' ? 'other' : d.category] || 'message')}</b>
          <button type="button" class="w"><span class="t">${esc(wordsOf(d))}</span><small>${esc([FS.whoFrom(d.sender), nameOf(d), said].filter(Boolean).join(', '))}</small></button>
          <em>${esc(WORD[d.verdict])}</em><time datetime="${esc(d.created_at)}">${esc(FS.timeAgo(d.created_at))}</time></li>`;
    }

    function messagePart(rep, a, detection) {
        const from = a.from, ico = ICON[a.type.id] || 'message';
        const when = FS.fmtWhen(rep.channel?.receivedAt || rep.channel?.date || detection?.created_at || rep.analyzedAt || Date.now());
        if (rep.kind === 'url') return `<section class="ms"><h3 class="rh">The link</h3><p class="ms-b ioc">${owner(rep)}</p>${rep.evidence?.url?.registrableDomain && !rep.finalUrl ? `<p class="ms-n">It belongs to <b>${esc(rep.evidence.url.registrableDomain)}</b>. Everything else in the address can be made up.</p>` : ''}${rep.finalUrl && rep.finalUrl !== rep.url ? `<p class="ms-n">It really opens <span class="ioc">${esc(defang(rep.finalUrl))}</span></p>` : ''}</section>`;
        const text = String(rep.preview || '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
        return `<section class="ms"><h3 class="rh">The message</h3>
          <div class="ms-h"><i>${icon(ico)}</i><p><b>${esc(from?.name || 'Unknown sender')}</b><small>${esc([from?.note, when].filter(Boolean).join(', '))}</small></p></div>
          ${detection?.subject ? `<p class="ms-j">${esc(detection.subject)}</p>` : ''}
          <blockquote class="ms-b">${text ? marked(text, a.words) : 'No text was found.'}</blockquote>
          ${a.wants?.length && rep.verdict !== 'legit' ? `<p class="ms-w"><b>It wants you to</b>${a.wants.map(w => `<span>${esc(w)}</span>`).join('')}</p>` : ''}</section>`;
    }

    function places(rep) {
        if (!rep.links?.length) return '';
        return `<section class="pl"><h3 class="rh">${rep.links.length > 1 ? 'Where the links go' : 'Where the link goes'}</h3><ul>${rep.links.slice(0, 5).map(l => `<li class="${esc(l.verdict)}"><b>${esc(WORD[l.verdict] || 'Unknown')}</b><span class="ioc">${owner({ ...l, evidence: l.report?.evidence })}</span></li>`).join('')}</ul></section>`;
    }

    const asked = answer => answer
        ? `<p>${icon('check')}<b>${answer === 'scam' ? 'You marked this as a scam.' : 'You marked this as safe.'}</b></p><button type="button" class="btn btn-sm" data-answer="undo">Undo</button>`
        : '<p><b>Do you know what it is?</b> Your answer helps with your next messages.</p><button type="button" class="btn btn-sm" data-answer="safe">It is safe</button><button type="button" class="btn btn-sm" data-answer="scam">It is a scam</button>';

    /** Draw a full report. `detection` (optional) adds source, time and sender. */
    function render(container, rep, detection) {
        const isUrl = rep.kind === 'url', a = rep.about;
        const target = isUrl ? rep.url : (rep.links?.[0]?.url || '');
        const v = WORD[rep.verdict] ? rep.verdict : 'suspicious';
        const more = (title, html) => (html ? `<h3 class="rh">${title}</h3>${html}` : '');
        container.innerHTML = `
          <article class="rv" data-v="${v}" style="--a:${Number(rep.risk) || 0}">
            <div class="rv-l" role="img" aria-label="Risk ${esc(rep.risk)} of 100">${gauge(rep.risk)}<p class="rv-n"><b data-roll>${esc(rep.risk)}</b> of 100 risk</p></div>
            <div class="rv-r"><h3 data-word>${WORD[v]}</h3>${a.scam ? `<p class="rv-k">${esc(a.scam.name)}</p>` : ''}<p class="rv-s">${esc(a.line || rep.summary || '')}</p></div>
          </article>
          <section class="rn"><h3 class="rh">${v === 'legit' ? 'Good to know' : 'What to do now'}</h3><${v === 'legit' ? 'ul' : 'ol'}>${a.todo.map((t, i) => `<li style="--i:${i}">${esc(t).replace('1930', '<a href="tel:1930">1930</a>')}</li>`).join('')}</${v === 'legit' ? 'ul' : 'ol'}></section>
          <div class="rq">
            ${messagePart(rep, a, detection)}
            <div>${a.why.length ? `<section class="wy"><h3 class="rh">${v === 'legit' ? 'Good signs' : 'Why we warn you'}</h3><ul>${a.why.map((t, i) => `<li style="--i:${i}">${esc(t)}</li>`).join('')}</ul></section>` : ''}
            ${places(rep)}${a.scam?.how ? `<section class="hw"><h3 class="rh">How this scam works</h3><p>${esc(a.scam.how)}</p></section>` : ''}</div>
          </div>
          ${detection?.id ? `<div class="aq no-print" data-aq>${asked(detection.answer)}</div>` : ''}
          <details class="rx"><summary class="rh">Technical details</summary>
            <p class="rv-m">${detection ? `<span>Number ${esc(detection.id)}, from ${esc(VIA[detection.source] || detection.source)}</span>` : ''}<span>${esc(rep.confidence ?? '–')}% sure</span><span>${rep.durationMs != null ? `${(rep.durationMs / 1000).toFixed(1)} s` : '–'}${rep.cached ? ', from a recent check' : ''}</span></p>
            <div class="rv-b no-print">${target ? `<button type="button" class="btn btn-sm" data-act="copy">${icon('copy')}Copy safe link</button>` : ''}<button type="button" class="btn btn-sm" data-act="export">${icon('download')}Save as JSON</button></div>
            ${more('Every sign', signalList(rep.signals))}${isUrl ? '' : links(rep)}
            ${more('Evidence', isUrl ? urlEvidence(rep) : messageEvidence(rep))}
            ${isUrl && rep.stages?.length ? more('How long each check took', trace(rep.stages)) : ''}
          </details>`;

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
        const aq = container.querySelector('[data-aq]');
        aq?.addEventListener('click', async e => {
            const b = e.target.closest('[data-answer]');
            if (!b || b.disabled) return;
            aq.querySelectorAll('button').forEach(x => { x.disabled = true; });
            try {
                const r = await answer(detection.id, b.dataset.answer);
                detection.answer = r.answer;
            } catch (err) { FS.toast(err.message, 'error'); }
            aq.innerHTML = asked(detection.answer);
        });
    }

    /** Saves the user's own answer and tells every list on the page. */
    async function answer(id, value) {
        const r = await FS.api(`/detections/${id}/answer`, { method: 'POST', body: { answer: value } });
        FS.toast(r.message, 'success');
        document.dispatchEvent(new CustomEvent('fs:answer', { detail: { id, status: r.status, answer: r.answer } }));
        return r;
    }

    return { render, row, wordsOf, WORD };
})();
