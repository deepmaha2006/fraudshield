// login.js: sign in, and "Forgot password?".

(() => {
    const { $, note, ERRORS, next, post, bind } = SmAuth, login = $('login-form');
    const scene = SmScene.login($('ap-scene')), forgot = $('forgot-form');
    $('l-pass').addEventListener('focus', () => scene.hide(true)); $('l-pass').addEventListener('blur', () => scene.hide(false));
    bind(login, {
        scene, turnstile: SmTurnstile.mount($('turnstile-login')), pictures: SmPictures.mount($('pictures-login')),
        async send(data) { await post('/login', data); scene.right(); setTimeout(() => location.replace(next), 420); },
    });

    let forgotReady = false;
    const show = name => {
        const reset = name === 'forgot';
        $('pane-login').classList.toggle('hidden', reset); $('pane-forgot').classList.toggle('hidden', !reset);
        document.title = reset ? 'Reset password — Smailert' : 'Sign in — Smailert';
        if (reset && !forgotReady) {
            forgotReady = true;
            bind(forgot, { turnstile: SmTurnstile.mount($('turnstile-forgot')), scene, async send(data) {
                const r = await post('/password/forgot', data);
                $('l-email').value = data.email; location.hash = '';
                note(`${r.message} It can take a minute; look in the spam folder too.`);
            } });
        }
        if (reset) { $('f-email').value ||= $('l-email').value; $('f-email').focus(); }
    };
    const route = () => {
        const h = location.hash;
        show(h === '#forgot' ? 'forgot' : 'login');
        if (h.startsWith('#error=')) { note(ERRORS[h.slice(7)] || ERRORS.provider, true); history.replaceState(null, '', location.pathname + location.search); }
    };
    addEventListener('hashchange', route); route();
    // From the sign-up page. The server's own words: they also fit when the address was already registered.
    try { const m = JSON.parse(sessionStorage.getItem('sm-signed-up')); if (m) { note(m.text); $('l-email').value = m.email; $('l-pass').focus(); sessionStorage.removeItem('sm-signed-up'); } } catch { /* storage unavailable */ }
})();
