// detections.js : everything that was checked, newest first, grouped by day. New items arrive live.

(async () => {
    if (!(await FS.init())) return;
    const { icon, defang } = FS;
    const $ = id => document.getElementById(id);
    const form = $('filters'), list = $('rows'), tabs = [...document.querySelectorAll('.quick-tab')];
    const PAGE = 50;
    let offset = 0, total = 0, items = [];

    // Filters can come from a link on another page.
    const params = new URLSearchParams(location.search);
    for (const el of form.elements) if (el.name && params.has(el.name)) el.value = params.get(el.name);
    if (form.elements.status.value === 'open' && !form.elements.verdict.value) form.elements.verdict.value = 'warned'; // same count as on the home page
    const filters = () => Object.fromEntries([...new FormData(form)].filter(([, v]) => v));

    const dayOf = iso => {
        const d = new Date(iso), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
        return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    };
    const row = (d, i) => Report.row(d, i).replace('</li>', `<button type="button" class="del-btn" data-del="${d.id}" aria-label="Delete">${icon('trash')}</button></li>`);

    function draw() {
        let day = '';
        const f = filters();
        list.innerHTML = items.length ? items.map((d, i) => { const t = dayOf(d.created_at), head = t === day ? '' : `<li class="day">${t}</li>`; day = t; return head + row(d, i); }).join('')
            : `<li class="cx-empty">${f.status && !f.q && !f.category ? 'Nothing is waiting for you. All clear.' : Object.keys(f).length ? 'Nothing found. Try another filter.' : 'Nothing checked yet. Check a message, or connect Gmail or your phone.'}</li>`;
        $('count').textContent = `${total.toLocaleString()} item${total === 1 ? '' : 's'}`;
        $('page-info').textContent = total > PAGE ? `${offset + 1} to ${Math.min(offset + PAGE, total)} of ${total.toLocaleString()}` : '';
        $('prev').disabled = offset === 0;
        $('next').disabled = offset + PAGE >= total;
        document.querySelector('.pager').hidden = total <= PAGE;
        const now = f.status === 'open' ? 'review' : f.verdict === 'malicious' ? 'scam' : f.verdict || f.status ? '' : 'all';
        tabs.forEach(t => { const on = t.dataset.qtab === now; t.classList.toggle('active', on); t.setAttribute('aria-pressed', String(on)); });
        $('day-note').hidden = !f.created_day;
    }
    let turn = 0;
    async function load() {
        const mine = ++turn;
        history.replaceState(null, '', `?${new URLSearchParams(filters())}`);
        const show = data => {
            if (mine !== turn) return; // a newer filter is already on its way
            total = data.total; items = data.items;
            draw();
        };
        const path = `/detections?${new URLSearchParams({ ...filters(), limit: PAGE, offset })}`;
        if (offset || filters().q) show(await FS.api(path)); else await FS.view(path, show);
    }
    const reload = () => { offset = 0; load().catch(err => FS.toast(err.message, 'error')); };

    let wait;
    form.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(reload, 250); });
    form.addEventListener('submit', e => e.preventDefault());
    const page = by => { offset = Math.max(0, offset + by); load().then(() => scrollTo(0, 0)).catch(err => FS.toast(err.message, 'error')); };
    $('prev').addEventListener('click', () => page(-PAGE));
    $('next').addEventListener('click', () => page(PAGE));
    tabs.forEach(t => t.addEventListener('click', () => {
        form.elements.verdict.value = { scam: 'malicious', review: 'warned' }[t.dataset.qtab] || '';
        form.elements.status.value = t.dataset.qtab === 'review' ? 'open' : '';
        reload();
    }));
    $('day-off').addEventListener('click', () => { form.elements.created_day.value = ''; reload(); });

    // ---- delete: gone from the list at once, from the server after ten seconds, unless undone
    let pending = null;
    async function finish() {
        if (!pending) return;
        const { d, timer, toast } = pending;
        pending = null; clearTimeout(timer); toast.remove();
        try { await FS.api(`/detections/${d.id}`, { method: 'DELETE' }); } catch (err) { FS.toast(err.message, 'error'); reload(); }
    }
    async function remove(id) {
        await finish();
        const at = items.findIndex(d => String(d.id) === id);
        if (at < 0) return;
        const [d] = items.splice(at, 1);
        total--; draw();
        const toast = Object.assign(document.createElement('div'), { className: 'undo-toast' });
        toast.setAttribute('role', 'status');
        toast.append('Deleted.', Object.assign(document.createElement('button'), { type: 'button', textContent: 'Undo' }));
        document.body.append(toast);
        toast.lastChild.addEventListener('click', () => { clearTimeout(pending.timer); pending = null; toast.remove(); items.splice(at, 0, d); total++; draw(); });
        pending = { d, toast, timer: setTimeout(finish, 10000) };
    }
    addEventListener('pagehide', finish);

    const pick = e => {
        const del = e.target.closest('[data-del]'), li = e.target.closest('.cx-row');
        if (del) remove(del.dataset.del); else if (li) Drawer.open(li.dataset.id);
    };
    list.addEventListener('click', pick);

    Drawer.onStatus((id, status, answer) => { const d = items.find(x => x.id === id); if (d) { Object.assign(d, { status, answer }); draw(); } });

    FS.on('detection', d => {
        const f = filters();
        const fits = k => !f[k] || f[k] === d[k] || (k === 'verdict' && f[k] === 'warned' && d.verdict !== 'legit');
        if (offset || f.q || f.created_day || ['verdict', 'source', 'status', 'category'].some(k => !fits(k))) return;
        items.unshift(d); total++; draw();
        if (!FTC.calm) list.querySelector('.cx-row')?.classList.add('fresh');
    });

    $('export-btn').addEventListener('click', () => {
        const cols = ['id', 'created_at', 'source', 'label', 'verdict', 'risk', 'status', 'answer', 'sender', 'subject', 'snippet', 'target'];
        const cell = v => `"${String(v ?? '').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
        const csv = [cols.join(','), ...items.map(d => cols.map(c => cell(c === 'target' ? defang(d[c]) : d[c])).join(','))].join('\r\n');
        FS.download(`smailert-${new Date().toISOString().slice(0, 10)}.csv`, `\ufeff${csv}`, 'text/csv');
    });

    // A warning on the phone opens its own message.
    const one = /^\d{1,10}$/.exec(params.get('open') || '');
    load().then(() => one && Drawer.open(one[0])).catch(err => FS.toast(err.message, 'error'));
})();
