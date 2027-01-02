// landing.js: public page. Signed-in state and the support form. Sign-in and sign-up have their own pages.

(() => {
    const $ = id => document.getElementById(id);
    // Addresses of the old side panel are still in e-mails, bookmarks and installed apps.
    const moved = { '#login': '/login.html', '#signup': '/signup.html', '#forgot': '/login.html#forgot' };
    const follow = () => { if (moved[location.hash]) location.replace(moved[location.hash]); };
    addEventListener('hashchange', follow);
    follow();

    document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = FS.icon(el.dataset.icon, el.className); });
    $('year').textContent = new Date().getFullYear();

    try { localStorage.removeItem('authToken'); localStorage.removeItem('user'); } catch { /* legacy cleanup */ }
    fetch('/api/session', { credentials: 'same-origin' }).then(r => {
        $('nav-auth').classList.toggle('hidden', r.ok);
        $('nav-console').classList.toggle('hidden', !r.ok);
        if (r.ok) { $('hero-cta').textContent = 'Open dashboard'; $('hero-cta').href = '/dashboard.html'; }
    }).catch(() => {});

    // ---- support form; its Cloudflare check starts when the form comes into view
    const form = $('support-form'), btn = form.querySelector('button[type="submit"]'), err = form.querySelector('[data-error]');
    let check;
    new IntersectionObserver((seen, watch) => { if (seen.some(e => e.isIntersecting)) { watch.disconnect(); check ||= SmTurnstile.mount($('turnstile-support')); } }, { rootMargin: '200px' }).observe($('support'));

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (btn.disabled) return;
        btn.disabled = true;
        err?.classList.add('hidden');
        check ||= SmTurnstile.mount($('turnstile-support'));
        try {
            const data = Object.fromEntries(new FormData(form)), token = await check.token();
            if (token) data['cf-turnstile-response'] = token;
            const res = await fetch('/api/support', { credentials: 'same-origin', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
            const r = await res.json().catch(() => null);
            check.reset();
            if (!r) throw new Error('The Smailert server cannot be reached right now. Please try again in a few minutes.');
            if (!res.ok) throw new Error(r.message || 'Request failed');
            form.reset();
            FS.toast(r.message, 'success');
        } catch (ex) {
            if (err) { err.textContent = ex.message; err.classList.remove('hidden'); } else FS.toast(ex.message, 'error');
        }
        btn.disabled = false;
    });
})();
