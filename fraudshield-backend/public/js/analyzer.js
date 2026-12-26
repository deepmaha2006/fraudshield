// analyzer.js — manual investigation (URL, message text, screenshot OCR).

(async () => {
    if (!(await FS.init())) return;
    const { esc, icon, verdictBadge, riskBar, timeAgo, defang } = FS;
    const $ = id => document.getElementById(id);
    const result = $('result');

    document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });

    // ---- tabs
    const tabs = document.querySelectorAll('.tab');
    function selectTab(name) {
        tabs.forEach(t => { const on = t.dataset.tab === name; t.classList.toggle('active', on); t.setAttribute('aria-selected', on); });
        document.querySelectorAll('[data-pane]').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== name));
    }
    tabs.forEach(t => t.addEventListener('click', () => selectTab(t.dataset.tab)));

    // ---- run an analysis
    const URL_STAGES = ['URL structure', 'DNS resolution', 'HTTP fetch & redirects', 'TLS certificate', 'Domain registration (RDAP)', 'Page content analysis'];
    const MSG_STAGES = ['Language signals', 'Link extraction', 'Live link analysis'];

    async function run(button, label, stages, request) {
        const original = button.textContent;
        button.disabled = true;
        button.innerHTML = '<span class="spinner"></span> Analysing';
        result.classList.remove('hidden');
        Report.renderPending(result, label, stages);
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
        try {
            const { detection, report } = await request();
            Report.render(result, report, detection);
            loadHistory();
        } catch (err) {
            result.innerHTML = `<div class="panel-body"><div class="callout danger">${esc(err.message)}</div></div>`;
        } finally {
            button.disabled = false;
            button.textContent = original;
        }
    }

    $('form-url').addEventListener('submit', e => {
        e.preventDefault();
        const url = $('url-input').value.trim();
        if (!url) return;
        run($('url-submit'), url, URL_STAGES, () => FS.api('/analyze/url', { method: 'POST', body: { url } }));
    });

    $('form-message').addEventListener('submit', e => {
        e.preventDefault();
        const text = $('msg-text').value.trim();
        if (!text) return;
        run($('msg-submit'), text.slice(0, 140), MSG_STAGES, () =>
            FS.api('/analyze/message', { method: 'POST', body: { text, sender: $('msg-sender').value.trim() || undefined } }));
    });

    // ---- screenshot
    const shotInput = $('shot-input');
    const dz = $('dropzone');
    let file = null;
    const MAX_SHOT = 4 * 1024 * 1024; // the hosting platform refuses request bodies over 4.5 MB
    const setFile = f => {
        if (f && f.size > MAX_SHOT) { FS.toast('Screenshot must be under 4 MB.', 'error'); f = null; shotInput.value = ''; }
        file = f;
        $('shot-name').textContent = f ? `${f.name} · ${(f.size / 1024).toFixed(0)} KB` : 'PNG, JPEG, WebP · max 4 MB';
        $('shot-submit').disabled = !f;
    };
    shotInput.addEventListener('change', () => setFile(shotInput.files[0] || null));
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f && f.type.startsWith('image/')) setFile(f); });
    $('form-screenshot').addEventListener('submit', e => {
        e.preventDefault();
        if (!file) return;
        const form = new FormData();
        form.append('screenshot', file);
        run($('shot-submit'), file.name, ['OCR (eng+hin)', ...MSG_STAGES], () => FS.api('/analyze/screenshot', { method: 'POST', form }));
    });

    // ---- history
    async function loadHistory() {
        const { items } = await FS.api('/detections?source=manual&limit=8');
        $('history').innerHTML = items.length ? items.map(d => `
          <tr class="clickable" data-id="${d.id}" tabindex="0">
            <td class="nowrap dim">${timeAgo(d.created_at)}</td>
            <td class="cell-main"><div class="t mono">${esc(d.kind === 'url' ? defang(d.target) : d.target)}</div><div class="s">${esc(d.summary || '')}</div></td>
            <td>${verdictBadge(d.verdict)}</td><td>${riskBar(d.risk)}</td></tr>`).join('') :
            `<tr><td colspan="4"><div class="empty">No investigations yet.</div></td></tr>`;
    }
    $('history').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) Drawer.open(tr.dataset.id); });

    // Deep link: analyzer.html?url=...
    const params = new URLSearchParams(location.search);
    const pre = params.get('url');
    if (pre) { $('url-input').value = pre; }

    // Share target: service worker stored shared content in IndexedDB.
    if (params.get('from') === 'share') {
        try {
            const db = await new Promise((res, rej) => {
                const r = indexedDB.open('fs-share', 1);
                r.onupgradeneeded = () => r.result.createObjectStore('pending');
                r.onsuccess = () => res(r.result);
                r.onerror = () => rej(r.error);
            });
            const payload = await new Promise((res, rej) => {
                const tx = db.transaction('pending', 'readwrite');
                const req = tx.objectStore('pending').get('pending');
                tx.objectStore('pending').delete('pending');
                req.onsuccess = () => res(req.result);
                req.onerror = () => rej(req.error);
            });
            if (payload) {
                const text = [payload.title, payload.text, payload.url].filter(Boolean).join('\n').trim();
                if (payload.hasImage && payload.imageDataUrl) {
                    // Convert data URL back to File and pre-load screenshot tab.
                    const res = await fetch(payload.imageDataUrl);
                    const blob = await res.blob();
                    const f = new File([blob], 'shared.jpg', { type: blob.type });
                    setFile(f);
                    selectTab('screenshot');
                } else if (text) {
                    $('msg-text').value = text;
                    selectTab('message');
                }
                if (text || payload.hasImage) {
                    const confirmed = confirm('FraudShield received shared content. Scan it now?');
                    if (confirmed) {
                        if (payload.hasImage) $('form-screenshot').dispatchEvent(new Event('submit'));
                        else $('form-message').dispatchEvent(new Event('submit'));
                    }
                }
            }
        } catch { /* ignore IndexedDB errors (private mode, etc.) */ }
    }

    // iOS: share_target POST is not supported. Show a banner with quick-action buttons.
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
    if (isIos) {
        const iosBanner = document.createElement('div');
        iosBanner.className = 'callout info';
        iosBanner.style.cssText = 'margin-bottom:24px;display:flex;gap:12px;flex-wrap:wrap;align-items:center';
        iosBanner.innerHTML = 'On iPhone, tap <b>Paste message</b> or <b>Upload screenshot</b> after copying suspicious content.';
        const pasteBtn = document.createElement('button');
        pasteBtn.className = 'btn btn-sm';
        pasteBtn.textContent = 'Paste message';
        pasteBtn.addEventListener('click', async () => {
            try {
                const txt = await navigator.clipboard.readText();
                if (txt) { $('msg-text').value = txt; selectTab('message'); }
            } catch { selectTab('message'); $('msg-text').focus(); }
        });
        const uploadBtn = document.createElement('button');
        uploadBtn.className = 'btn btn-sm';
        uploadBtn.textContent = 'Upload screenshot';
        uploadBtn.addEventListener('click', () => { selectTab('screenshot'); shotInput.click(); });
        iosBanner.appendChild(pasteBtn);
        iosBanner.appendChild(uploadBtn);
        result.parentElement.insertBefore(iosBanner, result.parentElement.firstChild);
    }

    loadHistory().catch(() => {});
})();
