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

    const TABS = [['primary', 'Primary'], ['promotions', 'Promotions'], ['social', 'Social'], ['updates', 'Updates'], ['forums', 'Forums']];
    let editing = false;
    function renderGmail() {
        if (editing) return; // keep the choice that is not saved yet
        const g = state.gmail;
        const status = g ? (g.live || g.status) : null;
        const [dot, text] = GMAIL_STATUS[status] || ['', status || 'Not connected'];
        $('gmail-state').innerHTML = `<span class="dot ${dot}"></span><span style="font-size:12px">${esc(text)}</span>`;

        if (!g) {
            if ($('gmail-form') && !$('g-toggle')) return; // keep what the user is typing
            renderGmailWizard(1);
            return;
        }

        const on = new Set(g.categories.split(',')), sum = g.last_event_at ? `Last one ${timeAgo(g.last_event_at)}.` : 'Waiting for the first one.';
        $('gmail-body').innerHTML = `
          <p class="gm-who"><b>${esc(g.email)}</b><span>${fmtNum(g.messages_scanned)} mails checked. ${esc(sum)}</span></p>
          ${g.last_error ? `<div class="callout ${status === 'auth_failed' ? 'danger' : 'warn'}">${esc(g.last_error)}</div>` : ''}
          ${g.history_since ? `<p class="gm-run"><i aria-hidden="true"></i>${g.history_left ? `${fmtNum(g.history_left)} older mails left to check` : 'Looking for older mail'}</p>` : ''}
          <form id="gm-scope">
            <fieldset><legend>Which mail to check</legend><div class="gm-tabs">
              ${TABS.map(([k, t]) => `<label><input type="checkbox" name="c" value="${k}"${on.has(k) ? ' checked' : ''}><span>${t}<b>${fmtNum(g.counts[k] || 0)}</b></span></label>`).join('')}
            </div></fieldset>
            <label class="gm-back">Older mail <select name="days" class="select"><option value="0">Only new mail</option><option value="7" selected>Last 7 days</option><option value="30">Last 30 days</option></select></label>
            <button class="btn btn-primary" type="submit">Save and check</button>
          </form>
          <p class="gm-note">${g.mailbox === 'INBOX' ? 'Gmail shares only your inbox. To include archived mail, open Gmail settings, Labels, and tick Show in IMAP for All Mail.' : 'Archived mail is included. Spam is not, because Google has already caught it. The text is read on our server only to check it. A shortened copy stays in your detections.'}</p>
          <div class="row">
            <a class="btn" href="/detections.html?source=gmail">See results</a>
            <button class="btn" id="g-toggle">${g.enabled ? 'Pause' : 'Resume'}</button>
            <button class="btn btn-danger" id="g-remove">Disconnect</button>
          </div>
          ${status === 'auth_failed' ? `<details open><summary style="cursor:pointer">Replace App Password</summary>
            <form class="row" id="gmail-form" style="margin-top:10px"><input type="hidden" name="email" value="${esc(g.email)}">
              <input class="input" name="appPassword" type="password" required placeholder="New App Password" autocomplete="new-password">
              <button class="btn btn-primary" type="submit">Reconnect</button></form></details>` : ''}`;
        $('gm-scope').addEventListener('change', () => { editing = true; });
        $('gm-scope').addEventListener('submit', async e => {
            e.preventDefault();
            const f = new FormData(e.target);
            try {
                const r = await FS.api('/integrations/gmail/scope', { method: 'PUT', body: { categories: f.getAll('c'), days: Number(f.get('days')) } });
                editing = false;
                FS.toast(r.message, 'success');
                await load();
            } catch (err) { FS.toast(err.message, 'error'); }
        });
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
            `<tr><td colspan="4"><div class="empty">No phone connected yet.</div></td></tr>`;
    }

    $('devices').addEventListener('click', async e => {
        const btn = e.target.closest('[data-revoke]');
        if (!btn || !confirm(`Revoke "${btn.dataset.name}"? The phone will stop reporting SMS.`)) return;
        try { const r = await FS.api(`/integrations/devices/${btn.dataset.revoke}`, { method: 'DELETE' }); FS.toast(r.message, 'success'); load(); }
        catch (err) { FS.toast(err.message, 'error'); }
    });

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
            FS.toast(`First message received from ${src}: ${FS.VERDICT_LABEL[d.verdict].toLowerCase()}. See Messages.`, 'success');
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
