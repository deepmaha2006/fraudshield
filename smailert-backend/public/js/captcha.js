// captcha.js: the picture check. A slim row that opens nine pictures, and closes again with a tick.
// const check = SmPictures.mount(box); await check.pass() gives the pass for the form, or a clear error.

window.SmPictures = (() => {
    const PLACE = ['top left', 'top middle', 'top right', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];
    const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

    function mount(box, onDone = () => {}) {
        let task = null, pass = null, chosen = new Set(), busy = false;
        const tick = el('i', { className: 'pc-box' }), label = el('span', { textContent: 'I am not a robot' });
        const row = el('button', { type: 'button', className: 'pc-row' }, tick, label);
        const panel = el('div', { className: 'pc-panel hidden', id: `${box.id}-panel` }), say = el('p', { className: 'pc-say' });
        say.setAttribute('role', 'status');
        row.setAttribute('aria-expanded', 'false'); row.setAttribute('aria-controls', panel.id);
        box.replaceChildren(row, panel);

        const open = on => { panel.classList.toggle('hidden', !on); row.setAttribute('aria-expanded', String(on)); box.classList.toggle('open', on); };
        const setState = s => { box.dataset.state = s; label.textContent = { idle: 'I am not a robot', busy: 'One moment…', done: 'Picture check passed' }[s]; };

        async function load(words, message = '') {
            setState('busy'); chosen = new Set(); say.textContent = '';
            try {
                const r = await fetch(`/api/captcha${words ? '?words=1' : ''}`, { credentials: 'same-origin' });
                task = await r.json();
                if (!r.ok) throw new Error(task.message);
            } catch (e) {
                task = null; setState('idle'); open(true);
                panel.replaceChildren(el('p', { className: 'pc-say bad', textContent: e instanceof TypeError || e instanceof SyntaxError ? 'The pictures could not load. Check your connection and press the row again.' : e.message }));
                return;
            }
            draw(message); setState('idle'); open(true);
        }

        function draw(message) {
            const words = Boolean(task.choices), grid = el('div', { className: words ? 'pc-words' : 'pc-grid' });
            grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', task.prompt);
            const check = el('button', { type: 'button', className: 'pc-check', textContent: 'Check', disabled: true });
            (words ? task.choices : PLACE).forEach((name, i) => {
                const b = el('button', { type: 'button', textContent: words ? name : '' });
                b.setAttribute('aria-pressed', 'false');
                if (!words) {
                    b.setAttribute('aria-label', `Picture ${i + 1}, ${name}`);
                    b.style.backgroundImage = `url("${task.image}")`;
                    b.style.backgroundPosition = `${i % 3 * 50}% ${Math.floor(i / 3) * 50}%`;
                    b.style.setProperty('--i', i);
                }
                b.addEventListener('click', () => {
                    if (words) { chosen.clear(); grid.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false')); }
                    const on = !chosen.has(i);
                    if (on) chosen.add(i); else chosen.delete(i);
                    b.setAttribute('aria-pressed', String(on)); check.disabled = !chosen.size;
                });
                grid.append(b);
            });
            const fresh = el('button', { type: 'button', className: 'pc-link', textContent: words ? 'New question' : 'New pictures' });
            const other = el('button', { type: 'button', className: 'pc-link', textContent: words ? 'Use pictures' : 'I cannot see pictures' });
            fresh.addEventListener('click', () => load(words)); other.addEventListener('click', () => load(!words)); check.addEventListener('click', () => answer(words));
            say.textContent = message; say.classList.toggle('bad', Boolean(message));
            panel.replaceChildren(el('p', { className: 'pc-ask', textContent: task.prompt }), say, grid, el('div', { className: 'pc-foot' }, fresh, other, check));
        }

        async function answer(words) {
            if (busy) return;
            busy = true; setState('busy');
            try {
                const r = await fetch('/api/captcha/check', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: task.token, answer: [...chosen] }) });
                const d = await r.json();
                if (r.ok) { pass = d.pass; setState('done'); open(false); row.focus(); onDone(); } else await load(words, d.message);
            } catch { await load(words, 'That did not reach our server. Here is a new one.'); }
            busy = false;
        }

        row.addEventListener('click', () => {
            if (pass || busy) return;
            if (box.classList.contains('open')) open(false); else if (task) open(true); else load(false);
        });
        setState('idle');
        return {
            pass() {
                if (pass) return pass;
                if (!box.classList.contains('open')) load(false);
                throw new Error('Please do the picture check first.');
            },
            /** The server did not accept the pass any more (too old, or used five times). */
            renew() { pass = null; task = null; load(false); },
        };
    }
    return { mount };
})();
