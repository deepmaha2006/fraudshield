// weekly-summary.js — period threat report.

(async () => {
    if (!(await FS.init())) return;
    const { esc, icon, riskBar, sourceLabel, fmtTime, fmtNum, defang, SOURCES, STATUS_LABEL } = FS;
    const $ = id => document.getElementById(id);
    const VERDICTS = [['legit', FS.VERDICT_LABEL.legit, '--legit'], ['suspicious', FS.VERDICT_LABEL.suspicious, '--suspicious'], ['malicious', FS.VERDICT_LABEL.malicious, '--malicious']];

    $('print-btn').innerHTML = `${icon('print')}Print / PDF`;
    $('print-btn').addEventListener('click', () => window.print());

    const hbars = (el, items, color) => {
        const max = Math.max(1, ...items.map(i => i.count));
        el.innerHTML = items.some(i => i.count) ? items.map(i => `<div class="hbar"><span class="lbl">${esc(i.label)}</span><span class="n">${fmtNum(i.count)}</span>
          <div class="track"><span style="width:${i.count / max * 100}%;background:${color}"></span></div></div>`).join('') : '<div class="dim">No data for this period.</div>';
    };

    function fillDays(daily, days) {
        const map = Object.fromEntries(daily.map(d => [d.day, d]));
        const out = [];
        for (let i = days - 1; i >= 0; i--) {
            const day = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
            out.push(map[day] || { day, legit: 0, suspicious: 0, malicious: 0 });
        }
        return out;
    }

    const delta = (curr, prev) => {
        if (prev === 0 && curr === 0) return '';
        if (prev === 0) return ' ↑ new';
        const pct = Math.round((curr - prev) / prev * 100);
        if (pct === 0) return ' — no change';
        return pct > 0 ? ` ↑ ${pct}%` : ` ↓ ${Math.abs(pct)}%`;
    };

    async function load() {
        const days = Number($('days').value);
        await FS.view(`/report?days=${days}&compare=1`, r => { if (Number($('days').value) === days) draw(r, days); }, ['from', 'to']);
    }
    function draw(r, days) {
        const prev = r.previous;
        $('period').textContent = `${new Date(r.from).toLocaleDateString()} – ${new Date(r.to).toLocaleDateString()} · generated ${fmtTime(r.to)}`;
        const cmp = (curr, p) => `${delta(curr, p)} vs prev period`;
        $('kpis').innerHTML = [
            ['Items analysed', fmtNum(r.total), cmp(r.total, prev.total)],
            ['Likely scams', fmtNum(r.byVerdict.malicious), cmp(r.byVerdict.malicious, prev.byVerdict.malicious)],
            ['Suspicious', fmtNum(r.byVerdict.suspicious), cmp(r.byVerdict.suspicious, prev.byVerdict.suspicious)],
            ['Legit', fmtNum(r.byVerdict.legit), cmp(r.byVerdict.legit, prev.byVerdict.legit)],
            ['Still open', fmtNum(r.byStatus.open), 'need triage'],
        ].map(([l, v, m]) => `<div class="kpi"><div class="eyebrow">${esc(l)}</div><div class="value">${esc(v)}</div><div class="meta">${esc(m)}</div></div>`).join('');

        hbars($('sources'), Object.entries(r.bySource).map(([k, n]) => ({ label: SOURCES[k]?.label || k, count: n })), 'var(--ink)');
        hbars($('statuses'), Object.entries(r.byStatus).map(([k, n]) => ({ label: STATUS_LABEL[k], count: n })), 'var(--note)');
        hbars($('indicators'), r.topIndicators.map(i => ({ label: i.label, count: i.count })), 'var(--suspicious)');

        // One tip based on most common signal
        const tipEl = $('report-tip');
        if (tipEl && r.topIndicators.length) {
            tipEl.style.display = 'block';
            const top = r.topIndicators[0];
            const TIPS = {
                'Suspicious TLD': 'Unusual domain extensions (.xyz, .top, .click) are often used in scam campaigns.',
                'Redirect chain': 'Multiple redirects are a common technique to hide the final destination.',
                'No HTTPS': 'Legitimate services use HTTPS. Avoid entering any personal details on plain HTTP sites.',
                'Brand impersonation': 'Messages pretending to be from banks or government are almost always scams.',
                'Urgency cue': '"Act now" or "Account blocked" language is a classic pressure tactic.',
                'Short URL': 'Short links hide the real destination — always expand them before clicking.',
            };
            const tip = TIPS[top.label] || `Most common sign: ${top.label} (${top.count} time${top.count === 1 ? '' : 's'}).`;
            const strong = document.createElement('strong');
            strong.textContent = 'Tip: ';
            tipEl.innerHTML = '';
            tipEl.appendChild(strong);
            tipEl.appendChild(document.createTextNode(tip));
        }

        $('high').innerHTML = r.highRisk.length ? r.highRisk.map(d => `
          <tr class="clickable" data-id="${d.id}"><td class="nowrap dim">${esc(fmtTime(d.created_at))}</td><td>${sourceLabel(d.source)}</td>
            <td class="cell-main"><div class="t">${esc(d.subject || defang(d.target))}</div><div class="s">${esc(d.sender || d.summary || '')}</div></td>
            <td>${riskBar(d.risk)}</td></tr>`).join('') : '<tr><td colspan="4"><div class="empty">No scams in this period.</div></td></tr>';

        const series = fillDays(r.daily, days);
        const labels = series.map(d => new Date(d.day + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
        $('legend').innerHTML = VERDICTS.map(([, l, v]) => `<span><i style="background:var(${v})"></i>${l}</span>`).join('');
        $('daily-table').innerHTML = `<thead><tr><th>Day</th>${VERDICTS.map(([, l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead>
          <tbody>${series.filter(d => d.legit + d.suspicious + d.malicious).map(d => `<tr><td>${esc(d.day)}</td>${VERDICTS.map(([k]) => `<td class="mono">${d[k]}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="4" class="dim">No data</td></tr>'}</tbody>`;

        FS.bars($('daily'), labels, VERDICTS.map(([k, l, v]) => ({ name: l.toLowerCase(), color: `var(${v})`, values: series.map(d => d[k]) })));

        // Make daily bars clickable — navigate to detections filtered to that day.
        $('daily').querySelectorAll('.chart-bar').forEach((bar, i) => {
            if (!series[i]) return;
            bar.style.cursor = 'pointer';
            bar.setAttribute('title', `${labels[i]}: click to view detections`);
            bar.setAttribute('tabindex', '0');
            bar.setAttribute('role', 'button');
            const handler = () => { location.href = `/detections.html?created_day=${encodeURIComponent(series[i].day)}`; };
            bar.addEventListener('click', handler);
            bar.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handler(); } });
        });
    }

    $('high').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) Drawer.open(tr.dataset.id); });
    $('days').addEventListener('change', () => load().catch(err => FS.toast(err.message, 'error')));
    load().catch(err => FS.toast(err.message, 'error'));
})();
