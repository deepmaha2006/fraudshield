// auth-page.js: what login.html and signup.html share. login.js and signup.js are the pages themselves.

window.SmAuth = (() => {
    const $ = id => document.getElementById(id);
    document.documentElement.classList.remove('loading');
    // Whoever signs in next must not see what the console pages remembered for the last account (core.js).
    try { Object.keys(sessionStorage).filter(k => k.startsWith('sm:')).forEach(k => sessionStorage.removeItem(k)); } catch { /* storage unavailable */ }
    const inOldApp = /SmailertApp\/2\b/.test(navigator.userAgent); // app 2.5 and older cannot finish a sign-in with another account

    // Where to go after signing in: the page that sent the visitor here, if it is one of ours.
    // Reconstructed from validated parts so the value never comes directly from user input.
    const next = (() => {
        const wanted = new URLSearchParams(location.search).get('next') || '';
        const qi = wanted.indexOf('?');
        const page  = qi < 0 ? wanted : wanted.slice(0, qi);
        const query = qi < 0 ? ''      : wanted.slice(qi + 1);
        const PAGES = ['dashboard', 'analyzer', 'detections', 'integrations', 'weekly-summary', 'practice', 'profile'];
        const matched = PAGES.find(p => page === `/${p}.html`);
        if (matched && /^[\w=&-]*$/.test(query)) {
            // Build from the allowlist constant, not from user-supplied page.
            const safePage = `/${matched}.html`;
            return query ? `${safePage}?${query}` : safePage;
        }
        return '/dashboard.html';
    })();

    fetch('/api/session', { credentials: 'same-origin' }).then(r => { if (r.ok) location.replace(next); }).catch(() => {});

    // ------------------------------------------------------------ messages
    const note = (text, bad) => { const n = $('ap-note'); n.textContent = text; n.classList.toggle('hidden', !text); n.classList.toggle('bad', Boolean(bad)); };
    const ERRORS = {
        cancelled: 'Sign-in was cancelled. Nothing was changed.',
        expired: 'That took too long, or cookies are blocked for this site. Please try again.',
        email: 'That account has no confirmed e-mail address. Confirm it there first, or sign up with your e-mail here.',
        closed: 'New accounts are closed at the moment.',
        provider: 'The other service did not answer correctly. Please try again, or use your e-mail and password.',
    };

    // ------------------------------------------------------------ Google, GitHub, Apple
    const social = $('ap-social');
    SmTurnstile.settings().then(cfg => {
        const on = inOldApp ? [] : cfg.social || [];
        social.querySelectorAll('a[data-provider]').forEach(a => a.classList.toggle('hidden', !on.includes(a.dataset.provider)));
        social.classList.toggle('hidden', !on.length);
        if (cfg.allowRegistration === false && location.pathname.startsWith('/signup')) note(ERRORS.closed, true);
    }).catch(() => {});
    social.addEventListener('click', e => { const a = e.target.closest('a[data-provider]'); if (a) { a.classList.add('busy'); setTimeout(() => a.classList.remove('busy'), 6000); } });

    // ------------------------------------------------------------ forms
    async function post(path, body) {
        const res = await fetch(`/api${path}`, { credentials: 'same-origin', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
        const data = await res?.json().catch(() => null);
        if (!data) throw new Error('The Smailert server cannot be reached. Check your connection and try again.');
        if (!res.ok) throw Object.assign(new Error(data.message || 'That did not work. Please try again.'), { code: data.code });
        return data;
    }

    /** Checks the fields, runs both checks and sends. */
    function bind(form, { turnstile, pictures, scene, send }) {
        const btn = form.querySelector('button[type="submit"]'), err = form.querySelector('[data-error]');
        const complain = (text, field) => { err.textContent = text; err.classList.remove('hidden'); scene?.wrong(); (field || err).focus({ preventScroll: Boolean(!field) }); err.scrollIntoView({ block: 'nearest' }); };
        form.addEventListener('input', () => err.classList.add('hidden'));
        form.addEventListener('submit', async e => {
            e.preventDefault();
            if (btn.getAttribute('aria-busy') === 'true') return;
            err.classList.add('hidden');
            const wrong = [...form.elements].find(f => f.willValidate && !f.validity.valid);
            if (wrong) return complain(wrong.type === 'checkbox' ? 'Please accept the Terms of Service and Privacy Policy.' : wrong.value ? wrong.type === 'email' ? 'That e-mail address does not look complete.' : `${wrong.dataset.name} is too short.` : `${wrong.dataset.name} is missing.`, wrong);
            btn.setAttribute('aria-busy', 'true');
            let used = false;
            try {
                const data = Object.fromEntries(new FormData(form));
                if (pictures) data['captcha-pass'] = pictures.pass();
                const token = await turnstile.token();
                if (token) data['cf-turnstile-response'] = token;
                used = true;
                await send(data);
            } catch (ex) {
                if (ex.code === 'picture-check') pictures?.renew();
                complain(ex.message);
            }
            if (used) turnstile.reset(); // an answer counts once
            btn.removeAttribute('aria-busy');
        });
    }

    document.querySelectorAll('[data-reveal]').forEach(b => b.addEventListener('click', () => {
        const input = $(b.dataset.reveal), show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    }));

    return { $, note, ERRORS, next, post, bind };
})();
