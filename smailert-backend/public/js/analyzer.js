// analyzer.js : check a link, a message or a screenshot.

(async () => {
    if (!(await FS.init())) return;
    const { esc } = FS;
    const { calm, isLink } = FTC;
    const $ = id => document.getElementById(id);
    const result = $('result');
    const lab = $('lab');

    // ---- tabs
    const tabs = [...document.querySelectorAll('.cx-tab')];
    const IDLE = { url: FTStack.draw[0], message: FTC.draw.message, screenshot: FTC.draw.screenshot };
    const stage = FTC.play($('stage'), IDLE.url);
    let current = 'url';
    let busy = false;
    function selectTab(name, focus) {
        current = name;
        tabs.forEach(t => { const on = t.dataset.tab === name; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
        document.querySelectorAll('[data-pane]').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== name));
        if (!busy) stage.set(IDLE[name]);
    }
    tabs.forEach((t, i) => {
        t.addEventListener('click', () => selectTab(t.dataset.tab));
        t.addEventListener('keydown', e => {
            const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (d) { e.preventDefault(); selectTab(tabs[(i + d + tabs.length) % tabs.length].dataset.tab, true); }
        });
    });

    // ---- while the server works: show what it is doing. The page only learns the timings at the end, so
    //      this cycles through drawings and a real clock, and never pretends a step has finished.
    const WAIT = ['Taking the address apart', 'Looking up the name', 'Following every redirect', 'Opening the certificate', 'Asking the registry', 'Reading the page'];
    let ticker = null;
    function startWait(kind) {
        const t0 = performance.now();
        const steps = kind === 'url' ? FTStack.draw.map((d, i) => [d, WAIT[i]])
            : [[IDLE[kind], kind === 'message' ? 'Reading the words' : 'Reading the picture'], ...[0, 2, 5].map(i => [FTStack.draw[i], WAIT[i]])];
        let k = -1;
        const tick = () => {
            const s = (performance.now() - t0) / 1000;
            $('clock').textContent = `${s.toFixed(1)} s`;
            const i = Math.floor(s / 1.7) % steps.length;
            if (i !== k) { k = i; stage.set(steps[i][0]); FTC.decode($('stage-t'), steps[i][1]); }
        };
        busy = true; lab.classList.add('busy'); tick(); ticker = setInterval(tick, 100);
    }
    function endWait() {
        clearInterval(ticker); busy = false; lab.classList.remove('busy');
        $('clock').textContent = ''; $('stage-t').textContent = 'What this check looks at'; stage.set(IDLE[current]);
    }

    async function run(button, kind, request) {
        if (busy) return;
        const label = button.innerHTML;
        button.disabled = true;
        button.innerHTML = '<span class="spinner"></span>Checking';
        result.classList.add('hidden');
        startWait(kind);
        try {
            const { detection, report } = await request();
            result.classList.remove('hidden');
            Report.render(result, report, detection);
            result.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
            loadHistory().catch(() => {});
        } catch (err) {
            result.classList.remove('hidden');
            result.innerHTML = `<p class="callout danger" role="alert">${esc(err.message)}</p>`;
        } finally {
            endWait();
            button.innerHTML = label;
            button.disabled = kind === 'screenshot' ? !file : false;
        }
    }

    // ---- link: the address is taken apart while you type (in the browser, nothing is opened)
    const urlInput = $('url-input');
    function showParts() {
        const v = urlInput.value.trim();
        let parts = [];
        try { if (v && isLink(v)) parts = FSRules.url(v).parts; } catch { /* half-typed address */ }
        $('cut').innerHTML = parts.map(([t, c, w], i) => `<div class="${c}" style="--i:${i}"><b>${esc(t)}</b><span>${esc(w)}</span></div>`).join('');
        $('cut-note').classList.toggle('hidden', !parts.length);
    }
    urlInput.addEventListener('input', showParts);
    $('form-url').addEventListener('submit', e => {
        e.preventDefault();
        const url = urlInput.value.trim();
        if (!url) { urlInput.focus(); return; }
        run($('url-submit'), 'url', () => FS.api('/analyze/url', { method: 'POST', body: { url } }));
    });

    // ---- message: risky words light up while you type
    const msg = $('msg-text');
    const hl = $('hl');
    function light() {
        const t = msg.value;
        let h = '', at = 0, i = 0;
        for (const m of FSRules.check(t).marks) {
            if (m.i < at) continue;
            h += `${esc(t.slice(at, m.i))}<mark class="${m.k === 'link' ? 'link' : ''}" style="--i:${i++}">${esc(t.slice(m.i, m.i + m.n))}</mark>`;
            at = m.i + m.n;
        }
        hl.innerHTML = `${h}${esc(t.slice(at))}\n`;
        hl.scrollTop = msg.scrollTop;
    }
    let wait;
    msg.addEventListener('input', () => { hl.textContent = ''; clearTimeout(wait); wait = setTimeout(light, 220); });
    msg.addEventListener('scroll', () => { hl.scrollTop = msg.scrollTop; });
    $('form-message').addEventListener('submit', e => {
        e.preventDefault();
        const text = msg.value.trim();
        if (!text) { msg.focus(); return; }
        const sender = $('msg-sender').value.trim() || undefined;
        // Start local wasm pre-screen in parallel with the server call.
        // If wasm returns suspicious/malicious before the server, show a provisional note.
        let prescreenDone = false;
        const prescreenNote = $('msg-prescreen');
        if (prescreenNote) prescreenNote.classList.add('hidden');
        window.SmWasm?.analyzeMessage(text, sender ?? '').then(r => {
            if (prescreenDone || !r) return;
            if ((r.verdict === 'suspicious' || r.verdict === 'malicious') && prescreenNote) {
                prescreenNote.textContent = r.verdict === 'malicious'
                    ? 'This message looks dangerous. Full analysis running…'
                    : 'This message looks suspicious. Full analysis running…';
                prescreenNote.className = `callout ${r.verdict === 'malicious' ? 'danger' : 'warn'}`;
                prescreenNote.removeAttribute('hidden');
                prescreenNote.classList.remove('hidden');
            }
        }).catch(() => {});
        run($('msg-submit'), 'message', () => {
            prescreenDone = true;
            if (prescreenNote) prescreenNote.classList.add('hidden');
            return FS.api('/analyze/message', { method: 'POST', body: { text, sender } });
        });
    });

    // ---- screenshot: click, drop or paste
    const shotInput = $('shot-input');
    const dz = $('dropzone');
    const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp'];
    const MAX_SHOT = 4 * 1024 * 1024; // the hosting platform refuses request bodies over 4.5 MB
    let file = null;
    function setFile(f) {
        if (f && !TYPES.includes(f.type)) { FS.toast('Use a PNG, JPG, WebP or BMP picture.', 'error'); f = null; }
        if (f && f.size > MAX_SHOT) { FS.toast('The picture must be under 4 MB.', 'error'); f = null; }
        if (!f) shotInput.value = '';
        file = f;
        $('shot-name').textContent = f ? `${f.name || 'Pasted picture'}, ${Math.max(1, Math.round(f.size / 1024))} KB` : 'PNG, JPG, WebP or BMP, up to 4 MB';
        $('shot-submit').disabled = !f;
        dz.classList.toggle('has', Boolean(f));
        const img = $('shot-img');
        if (!f) { img.removeAttribute('src'); return; }
        const r = new FileReader(); // a data: address, because the CSP does not allow blob: pictures
        r.onload = () => { img.src = r.result; };
        r.readAsDataURL(f);
    }
    dz.addEventListener('click', () => shotInput.click());
    dz.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); shotInput.click(); } });
    shotInput.addEventListener('click', e => e.stopPropagation());
    shotInput.addEventListener('change', () => { if (shotInput.files[0]) setFile(shotInput.files[0]); });
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop' || !dz.contains(e.relatedTarget)) dz.classList.remove('over'); }));
    dz.addEventListener('drop', e => { if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); });
    document.addEventListener('paste', e => {
        const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'));
        if (f) { e.preventDefault(); selectTab('screenshot'); setFile(f); }
    });
    $('form-screenshot').addEventListener('submit', e => {
        e.preventDefault();
        if (!file) return;
        const form = new FormData();
        form.append('screenshot', file, file.name || 'pasted.png');
        run($('shot-submit'), 'screenshot', () => FS.api('/analyze/screenshot', { method: 'POST', form }));
    });

    // ---- recent checks: links, messages and screenshots together
    async function loadHistory() {
        await FS.view('/detections?source=manual,screenshot&limit=8', d => { $('history').innerHTML = d.items.map((d, i) => Report.row(d, i)).join('') || '<li class="cx-empty">Nothing checked yet. Try a sample above.</li>'; });
    }
    $('history').addEventListener('click', e => { const li = e.target.closest('.cx-row'); if (li) Drawer.open(li.dataset.id); });
    Drawer.onStatus(() => loadHistory().catch(() => {}));

    // ---- what the checks know: the scam types, and how fresh the lists are
    async function loadScams() {
        await FS.view('/scams', drawScams);
    }
    $('scams-all').addEventListener('click', () => { $('known').classList.add('all'); $('scams').children[6].firstChild.focus(); });
    function drawScams(k) {
        $('scams').innerHTML = k.scams.map(s => `<details><summary>${esc(s.name)}</summary><p>${esc(s.what)}</p><p>${esc(s.how)}</p></details>`).join('');
        const day = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
        $('known-note').textContent = `Scam types updated ${day(k.updated)}.${k.sites ? ` ${k.sites.toLocaleString()} known scam sites, last updated ${day(k.checkedAt)}.` : ''}`;
        $('known').hidden = false;
    }

    // ---- fill in and run
    function fill(value, kind = isLink(value) ? 'url' : 'message') {
        selectTab(kind);
        if (kind === 'url') { urlInput.value = value; showParts(); } else { msg.value = value; light(); }
    }
    const go = kind => $(kind === 'url' ? 'form-url' : 'form-message').requestSubmit();
    const SAMPLES = {
        safe: 'https://www.wikipedia.org/',
        phish: 'Dear customer, your account will be blocked today. Update KYC now: hxxps://mybank.co.in.kyc-now[.]example/otp',
        hindi: 'आपका बिजली खाता आज बंद हो जाएगा। तुरंत ओटीपी भेजें।',
    };
    document.querySelectorAll('[data-sample]').forEach(b => b.addEventListener('click', () => { if (busy) return; const v = SAMPLES[b.dataset.sample]; fill(v); go(isLink(v) ? 'url' : 'message'); }));

    // From the dashboard: kept in this tab only, so the message never shows in the address bar or server logs.
    let handed = null;
    try { handed = sessionStorage.getItem('fs-scan'); sessionStorage.removeItem('fs-scan'); } catch { /* storage unavailable */ }
    const params = new URLSearchParams(location.search);
    if (['url', 'message', 'screenshot'].includes(params.get('tab'))) selectTab(params.get('tab'));
    if (params.get('url')) fill(params.get('url'), 'url');
    else if (params.get('msg')) fill(params.get('msg'), 'message');
    if (handed) { fill(handed); go(isLink(handed) ? 'url' : 'message'); }

    // Shared from another app: the service worker left it in IndexedDB.
    if (params.get('from') === 'share') {
        try {
            const db = await new Promise((res, rej) => { const r = indexedDB.open('fs-share', 1); r.onupgradeneeded = () => r.result.createObjectStore('pending'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
            const p = await new Promise((res, rej) => { const tx = db.transaction('pending', 'readwrite'); const q = tx.objectStore('pending').get('pending'); tx.objectStore('pending').delete('pending'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
            const text = p ? [p.title, p.text, p.url].filter(Boolean).join('\n').trim() : '';
            if (p?.hasImage && p.imageDataUrl) {
                const [head, b64] = p.imageDataUrl.split(',');
                setFile(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'shared.jpg', { type: head.slice(5).split(';')[0] }));
                selectTab('screenshot');
            } else if (text) fill(text);
            if (p?.hasImage || text) FS.toast('Shared content is ready. Press the check button.', 'success');
        } catch { /* private mode: nothing to load */ }
    }

    loadHistory().catch(() => {});
    loadScams().catch(() => {});
})();
