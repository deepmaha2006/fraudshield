// integrations.js — Gmail connector and Android device pairing.

(async () => {
    if (!(await FS.init())) return;
    const { esc, icon, timeAgo, fmtNum, fmtTime } = FS;
    const $ = id => document.getElementById(id);
    document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });

    let state = { gmail: null, devices: [], serverUrls: [] };

    // ------------------------------------------------------------ Gmail wizard
    const GMAIL_ERROR_MAP = {
        'Invalid credentials': 'Wrong App Password — check it has 16 letters with no typos.',
        'LOGIN failed': 'Wrong App Password — check it has 16 letters with no typos.',
        'Too many simultaneous connections': 'Gmail is busy. Wait a minute and try again.',
        'ETIMEDOUT': 'Could not reach Gmail. Check your internet connection.',
        'ECONNREFUSED': 'Gmail is temporarily unavailable. Try again in a minute.',
        'ENOTFOUND': 'Could not reach Gmail. Check your internet connection.',
    };
    function friendlyGmailError(msg) {
        if (!msg) return 'Something went wrong. Please try again.';
        for (const [k, v] of Object.entries(GMAIL_ERROR_MAP)) {
            if (msg.includes(k)) return v;
        }
        return msg;
    }

    function renderGmailWizard(step = 1) {
        const prefillEmail = esc(FS.user?.email || '');
        const steps = [
            { n: 1, title: 'Turn on 2-Step Verification', body: `
              <p style="margin:0 0 16px">Google requires 2-Step Verification before you can create an App Password.</p>
              <a class="btn btn-primary" href="https://myaccount.google.com/security" target="_blank" rel="noopener noreferrer">Open Google Security →</a>
              <p style="margin:16px 0 0;font-size:var(--m2);color:var(--note)">Already enabled? Click Next.</p>` },
            { n: 2, title: 'Create an App Password', body: `
              <p style="margin:0 0 16px">An App Password lets FraudShield check your Gmail without storing your real Google password.</p>
              <a class="btn btn-primary" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer">Open App Passwords →</a>
              <p style="margin:16px 0 0;font-size:var(--m2);color:var(--note)">Select "Mail" and "Other device", then copy the 16-letter password Google shows you.</p>` },
            { n: 3, title: 'Paste your App Password', body: `
              <form id="gmail-form">
                <div class="field" style="margin-bottom:12px"><label for="g-email" style="font-size:var(--m2);color:var(--note);display:block;margin-bottom:4px">Gmail address</label>
                  <input class="input" id="g-email" name="email" type="email" required placeholder="you@gmail.com" value="${prefillEmail}" autocomplete="off" style="width:100%"></div>
                <div class="field" style="margin-bottom:16px"><label for="g-pass" style="font-size:var(--m2);color:var(--note);display:block;margin-bottom:4px">App Password (16 letters)</label>
                  <input class="input mono" id="g-pass" name="appPassword" type="password" required placeholder="xxxx xxxx xxxx xxxx" autocomplete="new-password" style="width:100%"></div>
                <button class="btn btn-primary" type="submit" id="g-connect-btn">Connect Gmail</button>
                <p style="margin:12px 0 0;font-size:var(--m2);color:var(--note)">Your App Password is encrypted with AES-256-GCM. You can remove it any time.</p>
              </form>` },
        ];
        const s = steps[step - 1];
        $('gmail-body').innerHTML = `
          <div style="margin-bottom:16px">
            ${steps.map(x => `<span class="wizard-step ${x.n === step ? 'active' : x.n < step ? 'done' : ''}">${x.n < step ? '✓' : x.n}</span>`).join('<span class="wizard-sep">›</span>')}
          </div>
          <h3 style="margin:0 0 12px;font-size:var(--b1)">${esc(s.title)}</h3>
          <div>${s.body}</div>
          <div style="margin-top:20px;display:flex;gap:10px">
            ${step > 1 ? `<button class="btn" id="wizard-back">← Back</button>` : ''}
            ${step < 3 ? `<button class="btn btn-primary" id="wizard-next">Next →</button>` : ''}
          </div>`;
        if (step < 3) {
            $('wizard-next')?.addEventListener('click', () => renderGmailWizard(step + 1));
        }
        if (step > 1) {
            $('wizard-back')?.addEventListener('click', () => renderGmailWizard(step - 1));
        }
        if (step === 3) {
            const passInput = $('g-pass');
            if (passInput) {
                passInput.addEventListener('input', () => {
                    const clean = passInput.value.replace(/\s+/g, '');
                    if (clean.length === 16) $('gmail-form').requestSubmit?.();
                });
            }
            $('gmail-form')?.addEventListener('submit', connectGmail);
        }
    }

    // ------------------------------------------------------------ Gmail
    const GMAIL_STATUS = {
        live: ['live', 'Live'], connecting: ['warn', 'Connecting'], reconnecting: ['warn', 'Reconnecting'],
        auth_failed: ['down', 'Credentials rejected'], paused: ['', 'Paused'],
    };

    function renderGmail() {
        const g = state.gmail;
        const status = g ? (g.live || g.status) : null;
        const [dot, text] = GMAIL_STATUS[status] || ['', status || 'Not connected'];
        $('gmail-state').innerHTML = `<span class="dot ${dot}"></span><span style="font-size:12px">${esc(text)}</span>`;

        if (!g) {
            if ($('gmail-form') && !$('g-toggle')) return; // keep what the user is typing
            renderGmailWizard(1);
            return;
        }

        $('gmail-body').innerHTML = `
          <dl class="kv">
            <dt>Mailbox</dt><dd class="mono">${esc(g.email)}</dd>
            <dt>Status</dt><dd>${esc(text)}</dd>
            <dt>Messages scanned</dt><dd>${fmtNum(g.messages_scanned)}</dd>
            <dt>Last message</dt><dd>${g.last_event_at ? `${esc(fmtTime(g.last_event_at))} (${timeAgo(g.last_event_at)})` : '—'}</dd>
            <dt>Connected since</dt><dd>${esc(fmtTime(g.created_at))}</dd>
          </dl>
          ${g.last_error ? `<div class="callout ${status === 'auth_failed' ? 'danger' : 'warn'}">${esc(g.last_error)}</div>` : ''}
          <div class="row">
            <button class="btn" id="g-toggle">${g.enabled ? 'Pause monitoring' : 'Resume monitoring'}</button>
            <a class="btn" href="/detections.html?source=gmail">View Gmail detections</a>
            <button class="btn btn-danger" id="g-remove" style="margin-left:auto">Disconnect</button>
          </div>
          ${status === 'auth_failed' ? `<details><summary style="cursor:pointer">Replace App Password</summary>
            <form class="row" id="gmail-form" style="margin-top:10px;flex-wrap:nowrap"><input type="hidden" name="email" value="${esc(g.email)}">
              <input class="input mono" name="appPassword" type="password" required placeholder="new app password" autocomplete="new-password">
              <button class="btn btn-primary" type="submit">Reconnect</button></form></details>` : ''}`;
        $('g-toggle').addEventListener('click', async () => {
            try { const r = await FS.api('/integrations/gmail', { method: 'PATCH', body: { enabled: !g.enabled } }); FS.toast(r.message, 'success'); load(); }
            catch (err) { FS.toast(err.message, 'error'); }
        });
        $('g-remove').addEventListener('click', async () => {
            if (!confirm(`Disconnect ${g.email}? Stored credentials will be deleted. Past detections are kept.`)) return;
            try { const r = await FS.api('/integrations/gmail', { method: 'DELETE' }); FS.toast(r.message, 'success'); load(); }
            catch (err) { FS.toast(err.message, 'error'); }
        });
        $('gmail-form')?.addEventListener('submit', connectGmail);
    }

    async function connectGmail(e) {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        const body = Object.fromEntries(new FormData(e.target));
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span> Verifying with Gmail…';
        try {
            const r = await FS.api('/integrations/gmail', { method: 'POST', body });
            FS.toast(r.message, 'success', 'Gmail connected');
            load();
        } catch (err) {
            const msg = friendlyGmailError(err.message);
            const errBox = document.createElement('p');
            errBox.className = 'callout danger';
            errBox.style.cssText = 'margin:12px 0 0';
            errBox.textContent = msg;
            btn.closest('form').appendChild(errBox);
            btn.disabled = false;
            btn.textContent = 'Connect Gmail';
        }
    }

    // ------------------------------------------------------------ Android devices
    function renderDevices() {
        const rows = state.devices;
        $('devices').innerHTML = rows.length ? rows.map(d => `
          <tr><td><div style="font-weight:500">${esc(d.name)}</div><div class="dim" style="font-size:12px">paired ${esc(fmtTime(d.created_at))}</div></td>
            <td class="mono">${fmtNum(d.messages_received)}</td>
            <td class="nowrap">${d.last_seen_at ? `<span class="row" style="gap:6px"><span class="dot ${Date.now() - new Date(d.last_seen_at) < 864e5 ? 'live' : ''}"></span>${timeAgo(d.last_seen_at)}</span>` : '<span class="dim">never</span>'}</td>
            <td style="text-align:right"><button class="btn btn-ghost btn-sm" data-revoke="${d.id}" data-name="${esc(d.name)}">${icon('trash')}Revoke</button></td></tr>`).join('') :
            `<tr><td colspan="4"><div class="empty">No devices paired yet.</div></td></tr>`;
    }

    $('devices').addEventListener('click', async e => {
        const btn = e.target.closest('[data-revoke]');
        if (!btn || !confirm(`Revoke "${btn.dataset.name}"? The phone will stop reporting SMS.`)) return;
        try { const r = await FS.api(`/integrations/devices/${btn.dataset.revoke}`, { method: 'DELETE' }); FS.toast(r.message, 'success'); load(); }
        catch (err) { FS.toast(err.message, 'error'); }
    });

    // QR pairing: request a code, show QR + 8-char string, poll until paired.
    let pairPollTimer = null;
    async function requestPairCode() {
        const name = $('pair-name')?.value.trim() || undefined;
        const btn = $('pair-get-btn');
        if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Generating…'; }
        try {
            const r = await FS.api('/integrations/devices/pair-code', { method: 'POST', body: {} });
            showPairCode(r, name);
        } catch (err) {
            FS.toast(err.message, 'error');
            if (btn) { btn.disabled = false; btn.textContent = 'Get pairing code'; }
        }
    }

    function showPairCode(r, deviceName) {
        clearTimeout(pairPollTimer);
        const box = $('pair-result');
        box.classList.remove('hidden');
        const expires = new Date(r.expiresAt);
        // Sanitise the SVG: strip any <script> tags (defence-in-depth, the SVG is server-generated).
        const safeSvg = r.qrSvg.replace(/<script[\s\S]*?<\/script>/gi, '');
        box.innerHTML = `
          <div style="display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start">
            <div class="qr-box" aria-label="QR code for pairing">${safeSvg}</div>
            <div>
              <p style="margin:0 0 8px;font-size:var(--m2);color:var(--note)">Or type this code in the app:</p>
              <div class="pair-code" id="pair-code-text">${esc(r.code)}</div>
              <p id="pair-expires" style="margin:12px 0 0;font-size:var(--m2);color:var(--note)">Expires in <span id="pair-countdown">10:00</span></p>
              <button class="btn btn-sm" id="pair-refresh" style="margin-top:8px">Refresh code</button>
            </div>
          </div>
          <p style="margin:16px 0 0;font-size:var(--m2);color:var(--note)">Scan the QR code with the FraudShield app, or enter the 8-letter code. Valid for 10 minutes, single use.</p>`;
        $('pair-refresh').addEventListener('click', () => { clearTimeout(pairPollTimer); requestPairCode(); });

        // Countdown timer.
        function tick() {
            const left = Math.max(0, expires - Date.now());
            const m = String(Math.floor(left / 60000)).padStart(2, '0');
            const s = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
            const el = $('pair-countdown');
            if (el) el.textContent = `${m}:${s}`;
            if (left > 0) pairPollTimer = setTimeout(tick, 1000);
            else { const p = $('pair-expires'); if (p) p.textContent = 'Code expired — click Refresh code.'; }
        }
        tick();

        // Poll for pairing completion.
        async function pollPaired(deviceName) {
            if (!$('pair-code-text')) return; // box was replaced
            await new Promise(r => setTimeout(r, 4000));
            if (!$('pair-code-text')) return;
            try {
                const fresh = await FS.api('/integrations');
                const before = state.devices.length;
                state = fresh;
                if (state.devices.length > before) {
                    clearTimeout(pairPollTimer);
                    renderDevices();
                    const newDev = state.devices[state.devices.length - 1];
                    $('pair-result').innerHTML = `<div class="callout ok"><b>${esc(newDev.name)}</b> paired successfully. You can now send test SMS from the app.</div>`;
                    return;
                }
            } catch { /* ignore */ }
            if (new Date(r.expiresAt) > new Date()) pollPaired(deviceName);
        }
        pollPaired(deviceName);
    }

    $('pair-get-btn')?.addEventListener('click', requestPairCode);

    // ------------------------------------------------------------ live events
    function logEvent(text) {
        const list = $('events');
        if (list.querySelector('.dim')) list.innerHTML = '';
        list.insertAdjacentHTML('afterbegin', `<li><span class="code">${new Date().toLocaleTimeString()}</span>${esc(text)}</li>`);
        while (list.children.length > 30) list.lastElementChild.remove();
    }
    let firstDetectionShown = false;
    FS.on('integration', ev => {
        logEvent(ev.type === 'gmail' ? `gmail · ${ev.status}${ev.error ? ' — ' + ev.error : ''}` : `device #${ev.id} · ${ev.status}`);
        load();
    });
    FS.on('detection', d => {
        logEvent(`detection #${d.id} · ${d.source} · ${d.verdict} (${d.risk})`);
        if (!firstDetectionShown) {
            firstDetectionShown = true;
            const src = d.source === 'gmail' ? 'Gmail' : d.source === 'sms' ? 'Android SMS' : d.source;
            FS.toast(`First message received from ${src} — ${d.verdict}! Check Detections.`, 'success');
        }
    });
    FS.on('stream', s => logEvent(`stream · ${s}`));

    async function load() {
        state = await FS.api('/integrations');
        renderGmail();
        renderDevices();
    }
    load().catch(err => FS.toast(err.message, 'error'));
})();
