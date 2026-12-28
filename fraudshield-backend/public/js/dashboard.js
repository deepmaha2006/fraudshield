// dashboard.js : overview. Everything shown from detections is attacker-controlled: always esc() / defang().

(async () => {
    if (!(await FS.init())) return;
    const { esc, icon, timeAgo, fmtNum, defang, SOURCES } = FS;
    const { calm, isLink } = FTC;
    const $ = id => document.getElementById(id);
    const titleOf = d => d.subject || (/^https?:/i.test(d.target) ? defang(d.target) : d.target);

    // ---- scan box: says what it recognised, then hands over to the checking page
    const box = $('quick-input');
    const guess = () => { const v = box.value.trim(); $('quick-kind').textContent = !v ? 'Paste a link, a text or an email.' : isLink(v) ? 'This looks like a link. All six checks will run.' : 'This looks like a message. The words and any links inside are checked.'; };
    box.addEventListener('input', guess); guess();
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('quick-analyze').requestSubmit(); } });
    $('quick-analyze').addEventListener('submit', e => {
        e.preventDefault();
        const v = box.value.trim();
        if (!v) { box.focus(); return; }
        let kept = true;
        try { sessionStorage.setItem('fs-scan', v); } catch { kept = false; }
        location.href = kept ? '/analyzer.html' : `/analyzer.html?${isLink(v) ? 'url' : 'msg'}=${encodeURIComponent(v)}`;
    });

    // ---- numbers
    const KPI = [['total24h', 'Checked today', k => `${fmtNum(k.total7d)} in 7 days`, 'k1'], ['malicious24h', 'Malicious today', k => `${fmtNum(k.malicious7d)} in 7 days`, 'k2'], ['openIncidents', 'Waiting for you', () => 'Suspicious or malicious', 'k3'], ['avgAnalysisMs', 'Seconds to a verdict', k => (k.avgConfidence != null ? `${k.avgConfidence}% sure on average` : 'Nothing measured yet'), 'k4']];
    $('metrics').innerHTML = KPI.map(([k, t, , c], i) => `<a class="cx-k ${c}" style="--i:${i}" href="${['/detections.html', '/detections.html?verdict=malicious', '/detections.html?status=open', '/weekly-summary.html'][i]}"><span>${t}</span><b id="k-${k}">0</b><small id="s-${k}">&nbsp;</small></a>`).join('');
    function renderMetrics(k) {
        for (const [key, , sub] of KPI) {
            const el = $(`k-${key}`);
            if (key === 'avgAnalysisMs') { if (k[key] == null) el.textContent = '–'; else FTC.roll(el, k[key] / 1000, { fmt: n => n.toFixed(1) }); } else FTC.roll(el, k[key]);
            $(`s-${key}`).textContent = sub(k);
        }
    }

    // ---- radar: your latest detections. Closer to the middle means more risk.
    function renderRadar(items) {
        const R = $('radar');
        R.querySelectorAll('button').forEach(b => b.remove());
        items.slice(0, 14).forEach((d, i) => {
            const a = (d.id * 137.5 + i * 11) * Math.PI / 180, r = 9 + (100 - d.risk) * .36;
            const b = document.createElement('button');
            b.type = 'button'; b.className = d.verdict; b.dataset.id = d.id;
            b.style.cssText = `left:${50 + Math.cos(a) * r}%;top:${50 + Math.sin(a) * r}%;--t:${(((a * 180 / Math.PI + 90) % 360 + 360) % 360 / 360 * 5).toFixed(2)}s`;
            b.setAttribute('aria-label', `${FS.VERDICT_LABEL[d.verdict]}, risk ${d.risk}: ${String(titleOf(d)).slice(0, 80)}`);
            R.append(b);
        });
        $('radar-note').textContent = items.length ? 'Your latest checks. The closer to the middle, the higher the risk.' : 'Your checks will appear here.';
    }
    const tellRadar = e => { const b = e.target.closest('button'), d = b && recent.find(x => String(x.id) === b.dataset.id); if (d) $('radar-note').textContent = `${FS.VERDICT_LABEL[d.verdict]}, ${d.risk}/100: ${String(titleOf(d)).slice(0, 90)}`; };
    $('radar').addEventListener('pointerover', tellRadar);
    $('radar').addEventListener('focusin', tellRadar);
    $('radar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) Drawer.open(b.dataset.id); });

    // ---- 12-day chart. Each point opens that day.
    const dayLabel = iso => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    let drawn = '', lastTrend = null;
    function renderTrend(trend) {
        lastTrend = trend;
        const key = JSON.stringify(trend);
        if (key === drawn) return;
        drawn = key;
        $('range-text').textContent = `${dayLabel(trend[0].day)} to ${dayLabel(trend.at(-1).day)}`;
        $('trend-table').innerHTML = `<thead><tr><th>Day</th><th>Checks</th></tr></thead><tbody>${trend.map(d => `<tr><td>${esc(dayLabel(d.day))}</td><td>${d.total}</td></tr>`).join('')}</tbody>`;
        const el = $('trend'), W = Math.max(300, el.clientWidth), H = innerWidth < 768 ? 150 : 250, max = Math.max(4, ...trend.map(d => d.total)) * 1.18;
        const P = trend.map((d, i) => [22 + i / (trend.length - 1) * (W - 44), H - 34 - d.total / max * (H - 66)]);
        let path = `M${P[0]}`;
        for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], m = (a[0] + b[0]) / 2; path += `C${m},${a[1]} ${m},${b[1]} ${b}`; }
        const every = W < 520 ? 3 : 2;
        el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Checks per day"><path class="ar" d="${path}L${P.at(-1)[0]},${H - 34}L${P[0][0]},${H - 34}Z"/><path class="ln" pathLength="1" d="${path}"/>${P.map((p, i) => `<a href="/detections.html?created_day=${esc(trend[i].day)}" style="--i:${i}" aria-label="${esc(dayLabel(trend[i].day))}: ${trend[i].total} checks. Open this day"><rect x="${p[0] - (W - 44) / 22}" y="0" width="${(W - 44) / 11}" height="${H}"/><circle cx="${p[0]}" cy="${p[1]}" r="6"/><text class="n${trend[i].total ? '' : ' z'}" x="${p[0]}" y="${p[1] - 15}">${trend[i].total}</text>${(trend.length - 1 - i) % every ? '' : `<text class="d" x="${p[0]}" y="${H - 8}">${esc(dayLabel(trend[i].day))}</text>`}</a>`).join('')}</svg>`;
    }

    // ---- latest detections
    const row = (d, i) => `
      <li class="cx-row ${esc(d.verdict)}" data-id="${d.id}" tabindex="0" role="button" style="--i:${i}">
        <b>${esc(d.risk)}</b><span class="w"><span class="t">${esc(titleOf(d))}</span><small>${esc([SOURCES[d.source]?.label || d.source, d.sender, timeAgo(d.created_at)].filter(Boolean).join(', '))}</small></span>
        <em>${esc(FS.VERDICT_LABEL[d.verdict] || d.verdict)}</em></li>`;
    function renderActivity(total7d) {
        $('activity-sub').textContent = `${fmtNum(total7d)} item${total7d === 1 ? '' : 's'} checked in the last 7 days.`;
        $('activity').innerHTML = recent.length ? recent.slice(0, 6).map(row).join('') : '<li class="cx-empty">Nothing here yet. Paste a link above to make the first check.</li>';
    }

    function renderIndicators(items) {
        const max = Math.max(1, ...items.map(i => i.count));
        $('indicators').innerHTML = items.length ? items.slice(0, 6).map((s, i) => `<div class="cx-bar" style="--w:${s.count / max * 100}%;--i:${i}"><span>${esc(s.label)}</span><b>${s.count}</b><i></i></div>`).join('') : '<p class="cx-empty">No warning signs in the last 7 days.</p>';
    }

    // ---- sources: wires run while something is connected
    function renderSources(integ) {
        const g = integ.gmail, devs = integ.devices || [];
        const gOn = g?.live === 'live', pOn = devs.some(d => d.last_seen_at && Date.now() - new Date(d.last_seen_at) < 864e5);
        const S = [
            ['mail', 'Gmail', g ? `${g.email}, ${fmtNum(g.messages_scanned)} scanned` : 'Not connected', g ? (gOn ? 'Live' : g.status) : 'Connect', gOn ? 'on' : g ? 'mid' : 'off', '/integrations.html'],
            ['phone', 'Android SMS', devs.length ? `${devs.length} phone${devs.length > 1 ? 's' : ''}, ${fmtNum(devs.reduce((n, d) => n + d.messages_received, 0))} texts` : 'No phone paired', devs.length ? (pOn ? 'Live' : 'Idle') : 'Pair', pOn ? 'on' : devs.length ? 'mid' : 'off', '/integrations.html'],
            ['search', 'By hand', 'Links, messages, screenshots', 'Ready', 'on', '/analyzer.html'],
        ];
        $('sources').innerHTML = `<svg class="wires" viewBox="0 0 100 210" preserveAspectRatio="none" aria-hidden="true">${S.map((s, i) => `<path class="${s[4]}" vector-effect="non-scaling-stroke" d="M100 ${35 + i * 70}C40 ${35 + i * 70} 60 105 0 105"/>`).join('')}</svg><span class="core">${icon('shield')}</span><div>${S.map(s => `<a class="cx-src ${s[4]}" href="${s[5]}">${icon(s[0])}<span><b>${s[1]}</b><small>${esc(s[2])}</small></span><em>${esc(s[3])}</em></a>`).join('')}</div>`;
    }

    // ---- first steps
    function updateChecklist(o) {
        const done = [o.kpis.total7d > 0, Boolean(o.integrations.gmail), (o.integrations.devices || []).length > 0];
        ['cl-link', 'cl-gmail', 'cl-phone'].forEach((id, i) => $(id).classList.toggle('done', done[i]));
        $('setup-checklist').style.setProperty('--p', done.filter(Boolean).length / 3);
        $('setup-checklist').classList.toggle('hidden', done.every(Boolean));
    }

    // ---- data
    let recent = [];
    async function load() {
        const o = await FS.api('/overview');
        recent = o.recent;
        renderMetrics(o.kpis); renderTrend(o.trend); renderActivity(o.kpis.total7d); renderRadar(o.recent); renderIndicators(o.topIndicators); renderSources(o.integrations); updateChecklist(o);
        FS.setOpenCount(o.kpis.openIncidents);
    }
    const openRow = el => el?.dataset.id && Drawer.open(el.dataset.id);
    $('activity').addEventListener('click', e => openRow(e.target.closest('.cx-row')));
    $('activity').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRow(e.target.closest('.cx-row')); } });
    let timer;
    const later = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(() => {}), 1200); };
    FS.on('detection', d => {
        recent = [d, ...recent.filter(x => x.id !== d.id)];
        $('activity').innerHTML = recent.slice(0, 6).map(row).join('');
        if (!calm) $('activity').firstElementChild.classList.add('fresh');
        renderRadar(recent); later();
    });
    FS.on('integration', later);
    Drawer.onStatus(later);
    let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { drawn = ''; if (lastTrend) renderTrend(lastTrend); }, 200); });
    load().catch(err => FS.toast(err.message, 'error'));
})();
