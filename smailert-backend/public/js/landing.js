// landing.js — public page: sign in, sign up, support.

(() => {
    const $ = id => document.getElementById(id);
    document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = FS.icon(el.dataset.icon, el.className); });
    $('year').textContent = new Date().getFullYear();

    // ── Cloudflare Turnstile widgets ─────────────────────────────────────────
    // Widgets are rendered lazily:
    //   • signup and forgot — when their dialog is first opened
    //   • support           — when the #support section scrolls into view
    //
    // If TURNSTILE_SITE_KEY is not configured, containers stay empty and the
    // server-side requireTurnstile middleware also passes through.

    let _tsKey  = null;
    let _tsLoaded = false;
    const tsWidgets  = {}; // container id → Turnstile widget id
    const tsState    = {}; // container id → 'loading'|'passed'|'failed'
    const tsPending  = new Set(); // ids queued before api.js or config is ready

    // Widget ↔ form mapping for disabling the submit button.
    const TS_FORM = {
        'turnstile-login':   'login-form',
        'turnstile-signup':  'signup-form',
        'turnstile-forgot':  'forgot-form',
        'turnstile-support': 'support-form',
    };

    function tsErrEl(id)   { return $(`ts-err-${id.replace('turnstile-', '')}`); }
    function tsRetryEl(id) { return $(`ts-retry-${id.replace('turnstile-', '')}`); }

    function updateSubmitBtn(id) {
        const form = $(TS_FORM[id]);
        if (!form) return;
        const btn = form.querySelector('button[type="submit"]');
        if (!btn) return;
        btn.disabled = !!_tsKey && tsState[id] !== 'passed';
    }

    function tsErrorMsg(code) {
        const c = String(code ?? '');
        if (c === '110200') return 'This website address is not allowed in Cloudflare Turnstile settings.';
        if (/^3\d{5}$|^6\d{5}$/.test(c)) {
            return `The security check failed in this browser. Turn off Brave Shields, ad blocker or VPN for this site, or use Chrome or Edge, then press Try again. (Error ${c})`;
        }
        return `The security check failed. Press Try again.${c ? ` (Error ${c})` : ''}`;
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
        const el = $(id);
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
            'timeout-callback': () => showTsError(id, 'The security check timed out. Press Try again.'),
            'unsupported-callback': () => showTsError(id, 'This browser does not support the security check. Try Chrome or Edge.'),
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

    // Inject error/retry sibling elements for each widget container.
    function injectTsUi(id) {
        const el = $(id);
        if (!el) return;
        const name = id.replace('turnstile-', '');
        const errDiv = document.createElement('div');
        errDiv.id = `ts-err-${name}`;
        errDiv.className = 'err-strip hidden';
        errDiv.setAttribute('role', 'alert');
        el.after(errDiv);
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.id = `ts-retry-${name}`;
        retryBtn.className = 'pill hidden';
        retryBtn.style.marginTop = '8px';
        retryBtn.textContent = 'Try again';
        errDiv.after(retryBtn);
    }

    for (const id of Object.keys(TS_FORM)) injectTsUi(id);

    // 10-second timeout: if api.js hasn't loaded, show a message on any queued widget.
    const _apiTimeout = setTimeout(() => {
        if (_tsLoaded) return;
        for (const id of tsPending) showTsError(id, 'The security check could not load. Turn off your ad blocker or Brave Shields for this site, or reload the page.');
    }, 10000);

    // Called by the Turnstile script once it has loaded (api.js?onload=_onTurnstileLoad).
    window._onTurnstileLoad = () => {
        clearTimeout(_apiTimeout);
        _tsLoaded = true;
        flushPending();
    };

    fetch('/api/app-config').then(r => r.json()).then(cfg => {
        _tsKey = cfg.turnstileSiteKey || null;
        if (_tsKey) {
            // Disable submit buttons now; they re-enable once the widget passes.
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

    try { localStorage.removeItem('authToken'); localStorage.removeItem('user'); } catch { /* legacy cleanup */ }
    fetch('/api/session', { credentials: 'same-origin' }).then(r => {
        const signedIn = r.ok;
        $('nav-auth').classList.toggle('hidden', signedIn);
        $('nav-console').classList.toggle('hidden', !signedIn);
        if (signedIn) {
            const cta = $('hero-cta');
            cta.textContent = 'Open dashboard';
            cta.removeAttribute('data-open');
            cta.addEventListener('click', () => { location.href = '/dashboard.html'; });
        }
    }).catch(() => {});

    const modals = { login: $('modal-login'), signup: $('modal-signup'), forgot: $('modal-forgot') };
    const closeAll = () => Object.values(modals).forEach(m => { m.classList.remove('is-open'); m.setAttribute('aria-hidden', 'true'); });
    const open = name => {
        closeAll();
        const m = modals[name];
        if (!m) return;
        m.classList.add('is-open');
        m.setAttribute('aria-hidden', 'false');
        const inp = m.querySelector('input');
        if (inp) inp.focus();
        // Lazy-render Turnstile widget when dialog first opens.
        if (name === 'login')  tryRenderWidget('turnstile-login');
        if (name === 'signup') tryRenderWidget('turnstile-signup');
        if (name === 'forgot') tryRenderWidget('turnstile-forgot');
    };
    document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', e => { if (!b.hasAttribute('data-open')) return; e.preventDefault(); open(b.dataset.open); }));
    document.querySelectorAll('[data-switch]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); open(a.dataset.switch); }));
    document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { const m = b.closest('.fs-dialog'); if (m) { m.classList.remove('is-open'); m.setAttribute('aria-hidden', 'true'); } }));
    Object.values(modals).forEach(m => m.addEventListener('click', e => { if (e.target === m) { m.classList.remove('is-open'); m.setAttribute('aria-hidden', 'true'); } }));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
    if (['#login', '#forgot', '#signup'].includes(location.hash)) open(location.hash.slice(1));

    // Render support widget when section scrolls into view.
    const supportSection = $('support');
    if (supportSection && 'IntersectionObserver' in window) {
        const obs = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) { tryRenderWidget('turnstile-support'); obs.disconnect(); }
        }, { threshold: 0.1 });
        obs.observe(supportSection);
    } else if (supportSection) {
        // Fallback: render immediately if IntersectionObserver not available.
        tryRenderWidget('turnstile-support');
    }

    // Stays visible in the sign-in dialog (a toast disappears before it can be acted on).
    const note = text => { $('login-note').textContent = text; $('login-note').classList.toggle('hidden', !text); document.querySelector('#login-form [data-error]').classList.add('hidden'); };
    document.querySelector('#login-form [data-switch="forgot"]').addEventListener('click', () => { $('f-email').value = $('l-email').value; });

    /** The CAPTCHA answer, or null when Turnstile is not configured. Throws if the check has not passed. */
    function captcha(id) {
        if (!_tsKey) return null;
        const token = getTurnstileToken(tsWidgets[id]);
        if (token) return token;
        const state = tsState[id];
        if (state === 'failed') throw new Error('The security check failed. Press Try again.');
        if (!_tsLoaded) throw new Error('The security check could not load. Turn off your ad blocker or Brave Shields for this site, then reload the page.');
        throw new Error('Please wait for the security check to finish, then try again.');
    }

    async function post(path, body) {
        const res = await fetch(`/api${path}`, { credentials: 'same-origin', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => null);
        // No JSON at all means the request never reached our server (for example a missing /api route on the host).
        if (!data) throw new Error('The Smailert server cannot be reached right now. Please try again in a few minutes.');
        if (!res.ok) throw new Error(data.message || 'Request failed');
        return data;
    }

    function bind(form, handler) {
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const btn = form.querySelector('button[type="submit"]');
            const err = form.querySelector('[data-error]');
            const label = btn.textContent;
            btn.disabled = true;
            btn.innerHTML = '<span class="spinner"></span>';
            err?.classList.add('hidden');
            try {
                await handler(Object.fromEntries(new FormData(form)));
            } catch (ex) {
                if (err) { err.textContent = ex.message; err.classList.remove('hidden'); } else FS.toast(ex.message, 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = label;
                // Re-apply Turnstile disabled state if still not passed.
                const tsId = Object.keys(TS_FORM).find(id => TS_FORM[id] === form.id);
                if (tsId) updateSubmitBtn(tsId);
            }
        });
    }

    bind($('login-form'), async data => {
        const token = captcha('turnstile-login');
        if (token) data['cf-turnstile-response'] = token;
        await post('/login', data); // sets the HttpOnly session cookie
        location.href = '/dashboard.html';
    });

    bind($('signup-form'), async data => {
        // Checkbox values arrive as strings from FormData; validate() expects a boolean.
        data.termsAccepted = data.termsAccepted === 'true';
        const token = captcha('turnstile-signup');
        if (token) data['cf-turnstile-response'] = token;
        try {
            const r = await post('/register', data);
            $('signup-form').reset();
            resetTurnstile('turnstile-signup');
            open('login');
            $('l-email').value = data.email;
            $('l-pass').focus();
            note(r.message);
        } catch (ex) {
            resetTurnstile('turnstile-signup');
            throw ex;
        }
    });

    bind($('forgot-form'), async data => {
        const token = captcha('turnstile-forgot');
        if (token) data['cf-turnstile-response'] = token;
        try {
            const r = await post('/password/forgot', data);
            $('forgot-form').reset();
            resetTurnstile('turnstile-forgot');
            open('login');
            $('l-email').value = data.email;
            note(`${r.message} It can take a minute; check the spam folder too.`);
        } catch (ex) {
            resetTurnstile('turnstile-forgot');
            throw ex;
        }
    });

    bind($('support-form'), async data => {
        const token = captcha('turnstile-support');
        if (token) data['cf-turnstile-response'] = token;
        try {
            const r = await post('/support', data);
            $('support-form').reset();
            resetTurnstile('turnstile-support');
            FS.toast(r.message, 'success');
        } catch (ex) {
            resetTurnstile('turnstile-support');
            throw ex;
        }
    });
})();
