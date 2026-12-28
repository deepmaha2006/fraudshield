// detections.js — filterable detection queue with live inserts.

(async () => {
    if (!(await FS.init())) return;
    const { esc, icon, verdictBadge, riskBar, sourceLabel, fmtTime, defang, STATUS_LABEL } = FS;
    const $ = id => document.getElementById(id);
    const form = $('filters');
    const PAGE = 50;
    let offset = 0;
    let total = 0;
    let lastItems = [];

    $('export-btn').innerHTML = `${icon('download')}Export CSV`;

    // Restore filters from the query string (deep links from other pages).
    const params = new URLSearchParams(location.search);
    for (const el of form.elements) if (el.name && params.has(el.name)) el.value = params.get(el.name);

    const filters = () => Object.fromEntries([...new FormData(form)].filter(([, v]) => v));

    const statusChip = s => `<span class="badge ${s === 'open' ? 'info' : 'neutral'}">${esc(STATUS_LABEL[s] || s)}</span>`;
    const row = d => `
      <tr class="clickable" data-id="${d.id}" tabindex="0">
        <td class="mono dim col-no">${d.id}</td>
        <td class="nowrap dim col-when">${esc(fmtTime(d.created_at))}</td>
        <td class="nowrap col-from">${sourceLabel(d.source)}</td>
        <td class="cell-main"><div class="t ${d.subject ? '' : 'mono'}">${esc(d.subject || (d.kind === 'url' || /^https?:/i.test(d.target) ? defang(d.target) : d.target))}</div>
          <div class="s">${esc([d.sender, d.summary].filter(Boolean).join(' — '))}</div></td>
        <td class="col-v">${verdictBadge(d.verdict)}</td>
        <td class="col-r">${riskBar(d.risk)}</td>
        <td data-status>${statusChip(d.status)}</td>
        <td class="col-del" style="white-space:nowrap">
          <span class="qact">
            <button class="qact-btn safe" data-safe="${d.id}" aria-label="Mark safe" title="Safe">✓ Safe</button>
            <button class="qact-btn scam" data-scam="${d.id}" aria-label="Mark scam" title="Scam">⚠ Scam</button>
          </span>
          <button class="del-btn" data-del="${d.id}" aria-label="Delete detection ${d.id}" title="Delete">&#x2715;</button>
        </td>
      </tr>`;

    async function load() {
        const q = new URLSearchParams({ ...filters(), limit: PAGE, offset });
        history.replaceState(null, '', `?${new URLSearchParams(filters())}`);
        const data = await FS.api(`/detections?${q}`);
        total = data.total;
        lastItems = data.items;
        const emptyMsg = (Object.keys(filters()).length === 0)
            ? `${icon('inbox')}<div>No detections yet.</div><div style="font-size:var(--b2);color:var(--note);margin-top:6px">Check a link or connect Gmail to start seeing results.</div>`
            : `${icon('search')}<div>Nothing here.</div><div style="font-size:var(--b2);color:var(--note);margin-top:6px">Try a different filter or clear the search.</div>`;
        $('rows').innerHTML = data.items.length ? data.items.map(row).join('') :
            `<tr><td colspan="8"><div class="empty">${emptyMsg}</div></td></tr>`;
        $('count').textContent = `${total.toLocaleString()} result${total === 1 ? '' : 's'}`;
        $('page-info').textContent = total ? `${offset + 1}–${Math.min(offset + PAGE, total)} of ${total.toLocaleString()}` : '';
        $('prev').disabled = offset === 0;
        $('next').disabled = offset + PAGE >= total;
    }

    let debounce;
    form.addEventListener('input', () => { clearTimeout(debounce); debounce = setTimeout(() => { offset = 0; load(); }, 250); });
    form.addEventListener('submit', e => e.preventDefault());
    $('prev').addEventListener('click', () => { offset = Math.max(0, offset - PAGE); load(); });
    $('next').addEventListener('click', () => { offset += PAGE; load(); });

    // ---- quick tabs ----
    document.querySelectorAll('.quick-tab[data-qtab]').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.quick-tab').forEach(t => { t.classList.remove('active'); t.setAttribute('aria-selected', 'false'); });
            tab.classList.add('active');
            tab.setAttribute('aria-selected', 'true');
            const v = tab.dataset.qtab;
            $('det-verdict').value = v === 'malicious' ? 'malicious' : '';
            $('det-status').value  = v === 'review'    ? 'open'      : '';
            offset = 0;
            load();
        });
    });

    // ---- safe / scam quick status ----
    let _statusUndoTimer = null;
    function showStatusUndoToast(id, prevStatus, newStatus, cell) {
        clearTimeout(_statusUndoTimer);
        document.getElementById('status-undo-toast')?.remove();
        const label = newStatus === 'false_positive' ? 'Marked Safe' : 'Marked Scam';
        const toast = document.createElement('div');
        toast.id = 'status-undo-toast';
        toast.className = 'undo-toast';
        toast.setAttribute('role', 'status');
        const msg = document.createTextNode(label + '. ');
        const undoBtn = document.createElement('button');
        undoBtn.textContent = 'Undo';
        undoBtn.id = 'status-undo-btn';
        toast.appendChild(msg);
        toast.appendChild(undoBtn);
        document.body.appendChild(toast);

        _statusUndoTimer = setTimeout(async () => {
            toast.remove();
            _statusUndoTimer = null;
        }, 10000);

        undoBtn.addEventListener('click', async () => {
            clearTimeout(_statusUndoTimer);
            _statusUndoTimer = null;
            toast.remove();
            try {
                await FS.api(`/detections/${id}`, { method: 'PATCH', body: { status: prevStatus } });
                if (cell) cell.innerHTML = statusChip(prevStatus);
                Drawer.onStatus && Drawer.onStatus(id, prevStatus);
            } catch { /* ignore */ }
        });
    }

    // ---- delete with undo ----
    let _undoTimer = null;
    function showUndoToast(id, tr) {
        // Remove any existing toast first.
        clearTimeout(_undoTimer);
        document.getElementById('undo-toast')?.remove();
        const toast = document.createElement('div');
        toast.id = 'undo-toast';
        toast.className = 'undo-toast';
        toast.setAttribute('role', 'status');
        toast.innerHTML = 'Detection deleted. <button id="undo-btn">Undo</button>';
        document.body.appendChild(toast);

        _undoTimer = setTimeout(async () => {
            toast.remove();
            _undoTimer = null;
            try {
                await FS.api(`/detections/${id}`, { method: 'DELETE' });
                total--;
                $('count').textContent = `${total.toLocaleString()} result${total === 1 ? '' : 's'}`;
            } catch (err) {
                tr.classList.remove('del-pending');
                FS.toast(err.message || 'Could not delete. Please try again.', 'error');
            }
        }, 10000);

        document.getElementById('undo-btn').addEventListener('click', () => {
            clearTimeout(_undoTimer);
            _undoTimer = null;
            toast.remove();
            tr.classList.remove('del-pending');
        });
    }

    const openRow = tr => tr && Drawer.open(tr.dataset.id);
    $('rows').addEventListener('click', async e => {
        const del = e.target.closest('[data-del]');
        if (del) {
            e.stopPropagation();
            const tr = del.closest('tr');
            tr.classList.add('del-pending');
            showUndoToast(del.dataset.del, tr);
            return;
        }
        // Safe/Scam quick buttons
        const safeBtn = e.target.closest('[data-safe]');
        const scamBtn = e.target.closest('[data-scam]');
        const qBtn = safeBtn || scamBtn;
        if (qBtn) {
            e.stopPropagation();
            const id = qBtn.dataset.safe || qBtn.dataset.scam;
            const newStatus = safeBtn ? 'false_positive' : 'acknowledged';
            const tr = qBtn.closest('tr[data-id]');
            const cell = tr?.querySelector('[data-status]');
            const prevStatus = lastItems.find(d => String(d.id) === String(id))?.status || 'open';
            try {
                await FS.api(`/detections/${id}`, { method: 'PATCH', body: { status: newStatus } });
                if (cell) cell.innerHTML = statusChip(newStatus);
                showStatusUndoToast(id, prevStatus, newStatus, cell);
            } catch (err) {
                FS.toast(err.message || 'Could not update status.', 'error');
            }
            return;
        }
        openRow(e.target.closest('tr[data-id]'));
    });
    $('rows').addEventListener('keydown', e => {
        if (e.key === 'Delete' || e.key === 'Backspace') {
            const btn = e.currentTarget.querySelector(`tr[data-id="${e.target.closest('tr[data-id]')?.dataset.id}"] [data-del]`);
            if (btn && e.target.closest('tr[data-id]')) { e.preventDefault(); btn.click(); return; }
        }
        if (e.key === 'Enter') openRow(e.target.closest('tr[data-id]'));
    });

    Drawer.onStatus((id, status) => {
        const cell = document.querySelector(`tr[data-id="${id}"] [data-status]`);
        if (cell) cell.innerHTML = statusChip(status);
    });

    FS.on('detection', d => {
        const f = filters();
        const matches = offset === 0 && !f.q && (!f.verdict || f.verdict === d.verdict) && (!f.source || f.source === d.source) && (!f.status || f.status === d.status);
        if (!matches) return;
        const tbody = $('rows');
        if (tbody.querySelector('.empty')) tbody.innerHTML = '';
        tbody.insertAdjacentHTML('afterbegin', row(d));
        tbody.firstElementChild.classList.add('flash');
        total++;
        $('count').textContent = `${total.toLocaleString()} result${total === 1 ? '' : 's'}`;
    });

    $('export-btn').addEventListener('click', () => {
        const cols = ['id', 'created_at', 'source', 'verdict', 'risk', 'confidence', 'status', 'sender', 'subject', 'target', 'summary'];
        const cell = v => `"${String(v ?? '').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
        const csv = [cols.join(','), ...lastItems.map(d => cols.map(c => cell(c === 'target' ? defang(d[c]) : d[c])).join(','))].join('\r\n');
        FS.download(`fraudshield-detections-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv');
    });

    load().catch(err => FS.toast(err.message, 'error'));
})();
