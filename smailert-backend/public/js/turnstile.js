// turnstile.js: the Cloudflare check, for every form that has one (sign in, sign up, reset, support).
// The Cloudflare script is loaded by this file, once, when the first check is shown.

window.SmTurnstile = (() => {
    let config, script;
    /** What the server allows: { turnstileSiteKey, social, allowRegistration }. A failed request is tried again next time. */
    const settings = () => (config ||= fetch('/api/app-config').then(r => { if (!r.ok) throw new Error('offline'); return r.json(); }).catch(e => { config = null; throw e; }));

    const load = () => (script ||= new Promise((resolve, reject) => {
        const s = document.createElement('script'), fail = () => { script = null; s.remove(); reject(new Error('blocked')); };
        const timer = setTimeout(fail, 12000);
        window._onTurnstileLoad = () => { clearTimeout(timer); resolve(window.turnstile); };
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=_onTurnstileLoad&render=explicit';
        s.onerror = fail;
        document.head.append(s);
    }));

    function errorText(code) {
        const c = String(code ?? '');
        if (c === '110200') return 'This website address is not allowed in Cloudflare Turnstile settings.';
        if (/^[36]\d{5}$/.test(c)) return `The security check failed in this browser. Turn off Brave Shields, ad blocker or VPN for this site, or use Chrome or Edge, then press Try again. (Error ${c})`;
        return `The security check failed. Press Try again.${c ? ` (Error ${c})` : ''}`;
    }

    /** Shows the check in a box. token(): the answer, or a clear error. reset(): an answer works once, so ask for a new one after every try. */
    function mount(box) {
        let id = null, answer = null, problem = null, off = false, waiting = [];
        const slot = document.createElement('div'), note = document.createElement('div'), text = document.createElement('p'), again = document.createElement('button');
        slot.className = 'ts-slot'; note.className = 'ts-note hidden'; note.setAttribute('role', 'alert');
        again.type = 'button'; again.textContent = 'Try again';
        note.append(text, again); box.replaceChildren(slot, note);

        const settle = () => { waiting.forEach(f => f()); waiting = []; };
        const show = message => { problem = message; answer = null; text.textContent = message || ''; note.classList.toggle('hidden', !message); settle(); };
        async function start() {
            show(null); problem = null;
            let key;
            try { key = (await settings()).turnstileSiteKey; } catch { return show('The Smailert server cannot be reached. Check your connection and press Try again.'); }
            if (!key) { off = true; box.classList.add('hidden'); return settle(); }
            let api;
            try { api = await load(); } catch { return show('The security check could not load. Turn off your ad blocker for this site and press Try again.'); }
            if (id !== null) return api.reset(id);
            id = api.render(slot, {
                sitekey: key, appearance: 'always', size: 'flexible', theme: 'light',
                callback: t => { show(null); answer = t; settle(); },
                'expired-callback': () => { answer = null; },
                'error-callback': code => { show(errorText(code)); return true; },
                'timeout-callback': () => show('The security check timed out. Press Try again.'),
                'unsupported-callback': () => show('This browser does not support the security check. Try Chrome or Edge.'),
            });
        }
        again.addEventListener('click', start);
        start();
        return {
            /** Waits a few seconds for a check that is still running, so an early press on the button is not an error. */
            async token() {
                if (!off && !answer && !problem) await Promise.race([new Promise(r => waiting.push(r)), new Promise(r => setTimeout(r, 8000))]);
                if (off) return null;
                if (answer) return answer;
                throw new Error(problem || 'Please finish the security check above the button, then try again.');
            },
            reset() { answer = null; if (id !== null && window.turnstile) window.turnstile.reset(id); },
        };
    }
    return { mount, settings, errorText };
})();
