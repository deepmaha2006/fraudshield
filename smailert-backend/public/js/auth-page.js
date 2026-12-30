// auth-page.js — login.html and signup.html shared logic.
// Turnstile widget init, form submit, session redirect.

(() => {
    // Redirect to dashboard when already signed in.
    fetch('/api/session', { credentials: 'same-origin' })
        .then(r => { if (r.ok) location.replace('/dashboard.html'); })
        .catch(() => {});

    // ── Cloudflare Turnstile ──────────────────────────────────────────────────
    let _tsKey    = null;
    let _tsLoaded = false;
    const tsWidgets = {};   // container id → widget id
    const tsState   = {};   // container id → 'loading'|'passed'|'failed'
    const tsPending = new Set();

    // Widget → form mapping (only entries whose container exists on the page matter).
    const TS_FORM = {
        'turnstile-login':  'login-form',
        'turnstile-signup': 'signup-form',
        'turnstile-forgot': 'forgot-form',
    };

    function $id(id) { return document.getElementById(id); }
    function tsErrEl(id)   { return $id('ts-err-'   + id.replace('turnstile-', '')); }
    function tsRetryEl(id) { return $id('ts-retry-' + id.replace('turnstile-', '')); }

    function updateSubmitBtn(id) {
        const form = $id(TS_FORM[id]);
        if (!form) return;
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = !!_tsKey && tsState[id] !== 'passed';
    }

    function tsErrorMsg(code) {
        const c = String(code ?? '');
        if (c === '110200') return 'This website address is not allowed in Cloudflare Turnstile settings.';
        if (/^3\d{5}$|^6\d{5}$/.test(c)) {
            return 'Security check failed. Disable ad blockers, Brave Shields or VPN for this site, or use Chrome/Edge, then press Retry. (Error ' + c + ')';
        }
        return 'Security check failed. Press Retry.' + (c ? ' (Error ' + c + ')' : '');
    }

    function showTsError(id, msg) {
        const e = tsErrEl(id), r = tsRetryEl(id);
        if (e) { e.textContent = msg; e.classList.remove('hidden'); }
        if (r) r.classList.remove('hidden');
        tsState[id] = 'failed';
        updateSubmitBtn(id);
    }

    function clearTsError(id) {
        const e = tsErrEl(id), r = tsRetryEl(id);
        if (e) { e.textContent = ''; e.classList.add('hidden'); }
        if (r) r.classList.add('hidden');
    }

    function renderWidget(id) {
        if (!_tsKey || !_tsLoaded || tsWidgets[id]) return;
        const el = $id(id);
        if (!el) return;

        tsState[id] = 'loading';
        clearTsError(id);
        updateSubmitBtn(id);

        tsWidgets[id] = window.turnstile.render(el, {
            sitekey: _tsKey,
            appearance: 'always',
            callback: () => {
                tsState[id] = 'passed';
                clearTsError(id);
                updateSubmitBtn(id);
            },
            'error-callback': (code) => showTsError(id, tsErrorMsg(code)),
            'expired-callback': () => {
                tsState[id] = 'loading';
                clearTsError(id);
                updateSubmitBtn(id);
            },
            'timeout-callback': () => showTsError(id, 'Security check timed out. Press Retry.'),
            'unsupported-callback': () => showTsError(id, 'Browser not supported by security check. Try Chrome or Edge.'),
        });

        const retryBtn = tsRetryEl(id);
        if (retryBtn) {
            retryBtn.onclick = () => {
                tsState[id] = 'loading';
                clearTsError(id);
                updateSubmitBtn(id);
                window.turnstile.reset(tsWidgets[id]);
            };
        }
    }

    function tryRenderWidget(id) {
        tsPending.add(id);
        if (_tsKey && _tsLoaded) { renderWidget(id); tsPending.delete(id); }
    }

    function flushPending() {
        for (const id of [...tsPending]) { renderWidget(id); tsPending.delete(id); }
    }

    // Inject error/retry sibling elements for every widget container on this page.
    for (const id of Object.keys(TS_FORM)) {
        const el = $id(id);
        if (!el) continue;
        const name = id.replace('turnstile-', '');
        const errDiv = document.createElement('div');
        errDiv.id = 'ts-err-' + name;
        errDiv.className = 'err-strip hidden';
        errDiv.setAttribute('role', 'alert');
        el.after(errDiv);
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.id = 'ts-retry-' + name;
        retryBtn.className = 'pill hidden';
        retryBtn.style.cssText = 'margin-top:8px;margin-bottom:16px';
        retryBtn.textContent = 'Retry security check';
        errDiv.after(retryBtn);
    }

    // 10-second timeout: show a message if Cloudflare script hasn't loaded.
    const _apiTimeout = setTimeout(() => {
        if (_tsLoaded) return;
        for (const id of tsPending) {
            showTsError(id, 'Security check could not load. Disable your ad blocker or reload the page.');
        }
    }, 10000);

    // Called by the Turnstile script once it has loaded.
    window._onTurnstileLoad = () => {
        clearTimeout(_apiTimeout);
        _tsLoaded = true;
        flushPending();
    };

    // Fetch site key from the server, then render all pending widgets.
    fetch('/api/app-config').then(r => r.json()).then(cfg => {
        _tsKey = cfg.turnstileSiteKey || null;
        if (_tsKey) {
            for (const id of Object.keys(TS_FORM)) updateSubmitBtn(id);
            flushPending();
        }
    }).catch(() => {});

    function getTurnstileToken(widgetId) {
        if (typeof window.turnstile === 'undefined' || widgetId == null) return null;
        return window.turnstile.getResponse(widgetId) || null;
    }

    function resetTurnstile(id) {
        const widgetId = tsWidgets[id];
        if (typeof window.turnstile !== 'undefined' && widgetId != null) {
            tsState[id] = 'loading';
            clearTsError(id);
            updateSubmitBtn(id);
            window.turnstile.reset(widgetId);
        }
    }

    function captcha(id) {
        if (!_tsKey) return null;
        const token = getTurnstileToken(tsWidgets[id]);
        if (token) return token;
        const state = tsState[id];
        if (state === 'failed') throw new Error('Security check failed. Press Retry security check.');
        if (!_tsLoaded) throw new Error('Security check could not load. Disable your ad blocker or reload the page.');
        throw new Error('Please wait for the security check to finish, then try again.');
    }

    // ── utilities ─────────────────────────────────────────────────────────────
    async function post(path, body) {
        const res = await fetch('/api' + path, {
            credentials: 'same-origin',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => null);
        if (!data) throw new Error('Smailert server cannot be reached. Please try again in a few minutes.');
        if (!res.ok) throw new Error(data.message || 'Request failed');
        return data;
    }

    function showErr(form, msg) {
        const e = form.querySelector('[data-error]');
        if (!e) return;
        e.textContent = msg;
        e.classList.remove('hidden');
    }

    function hideErr(form) {
        const e = form.querySelector('[data-error]');
        if (e) e.classList.add('hidden');
    }

    function bind(formId, tsId, handler) {
        const form = $id(formId);
        if (!form) return;
        // Render the Turnstile widget immediately for visible forms.
        if (tsId) tryRenderWidget(tsId);
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const btn  = form.querySelector('button[type="submit"]');
            const lbl  = btn.querySelector('[data-label]');
            const orig = lbl ? lbl.textContent : btn.textContent;
            btn.disabled = true;
            if (lbl) lbl.innerHTML = '<span class="spinner"></span>';
            else      btn.innerHTML = '<span class="spinner"></span>';
            hideErr(form);
            try {
                await handler(Object.fromEntries(new FormData(form)));
            } catch (ex) {
                showErr(form, ex.message);
            } finally {
                btn.disabled = false;
                const lbl2 = btn.querySelector('[data-label]');
                if (lbl2) lbl2.textContent = orig;
                else      btn.textContent   = orig;
                if (tsId) updateSubmitBtn(tsId);
            }
        });
    }

    // ── login page ─────────────────────────────────────────────────────────────
    const paneLogin  = $id('pane-login');
    const paneForgot = $id('pane-forgot');

    function showPane(name) {
        if (paneLogin)  paneLogin.classList.toggle('hidden',  name !== 'login');
        if (paneForgot) paneForgot.classList.toggle('hidden', name !== 'forgot');
        if (name === 'forgot') {
            tryRenderWidget('turnstile-forgot');
            $id('f-email')?.focus();
        } else {
            $id('l-email')?.focus();
        }
    }

    $id('ap-forgot')?.addEventListener('click', e => { e.preventDefault(); showPane('forgot'); });
    $id('ap-back')?.addEventListener('click',   () => showPane('login'));
    $id('ap-back2')?.addEventListener('click',  e => { e.preventDefault(); showPane('login'); });

    function note(text) {
        const el = $id('ap-note');
        if (!el) return;
        el.textContent = text;
        el.classList.toggle('hidden', !text);
    }

    // Show registration-success note when arriving from signup.html.
    if (location.hash === '#registered' && $id('ap-note')) {
        note('Account created — sign in below.');
        history.replaceState(null, '', location.pathname);
    }

    // Load image CAPTCHAs on page load.
    if ($id('img-captcha-login'))  window.SmailertCaptcha?.load('img-captcha-login');
    if ($id('img-captcha-signup')) window.SmailertCaptcha?.load('img-captcha-signup');

    bind('login-form', 'turnstile-login', async data => {
        const tsToken = captcha('turnstile-login');
        if (tsToken) data['cf-turnstile-response'] = tsToken;
        const imgResult = window.SmailertCaptcha?.result('img-captcha-login');
        data['captcha-token']  = imgResult.token;
        data['captcha-answer'] = JSON.stringify(imgResult.answer);
        try {
            await post('/login', data);
            location.replace('/dashboard.html');
        } catch (ex) {
            window.SmailertCaptcha?.load('img-captcha-login');
            throw ex;
        }
    });

    bind('forgot-form', 'turnstile-forgot', async data => {
        const token = captcha('turnstile-forgot');
        if (token) data['cf-turnstile-response'] = token;
        try {
            const r = await post('/password/forgot', data);
            $id('forgot-form').reset();
            resetTurnstile('turnstile-forgot');
            showPane('login');
            const emailEl = $id('l-email');
            if (emailEl) emailEl.value = data.email;
            note(r.message + ' It can take a minute; check the spam folder too.');
        } catch (ex) {
            resetTurnstile('turnstile-forgot');
            throw ex;
        }
    });

    // ── signup page ────────────────────────────────────────────────────────────
    bind('signup-form', 'turnstile-signup', async data => {
        // Checkbox arrives as string from FormData; server expects boolean.
        data.termsAccepted = data.termsAccepted === 'true';
        const tsToken = captcha('turnstile-signup');
        if (tsToken) data['cf-turnstile-response'] = tsToken;
        const imgResult = window.SmailertCaptcha?.result('img-captcha-signup');
        data['captcha-token']  = imgResult.token;
        data['captcha-answer'] = JSON.stringify(imgResult.answer);
        try {
            await post('/register', data);
            location.replace('/login.html#registered');
        } catch (ex) {
            resetTurnstile('turnstile-signup');
            window.SmailertCaptcha?.load('img-captcha-signup');
            throw ex;
        }
    });
})();
