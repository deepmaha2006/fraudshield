// drawer.js : side panel (full screen on a phone) that opens one checked message or link.

const Drawer = (() => {
    const { esc, icon } = FS;
    let onStatusChange = () => {}, before = null;

    function close() {
        document.getElementById('drawer-root').innerHTML = '';
        document.removeEventListener('keydown', keys);
        document.documentElement.classList.remove('drawer-on');
        before?.focus?.({ preventScroll: true });
        before = null;
    }
    // Escape closes, Tab stays inside.
    const keys = e => {
        if (e.key === 'Escape') { close(); return; }
        if (e.key !== 'Tab') return;
        const f = [...document.querySelectorAll('.drawer :is(a[href], button, summary)')].filter(x => x.offsetParent && !x.disabled);
        if (!f.length) return;
        const at = e.shiftKey ? f[0] : f.at(-1), to = e.shiftKey ? f.at(-1) : f[0];
        if (document.activeElement === at) { e.preventDefault(); to.focus(); }
    };

    async function open(id) {
        const root = document.getElementById('drawer-root');
        before ||= document.activeElement;
        root.innerHTML = `
          <div class="drawer-backdrop" data-close></div>
          <aside class="drawer" role="dialog" aria-modal="true" aria-label="Result of the check">
            <div class="drawer-head"><button class="btn btn-sm drawer-x" data-close>${icon('x')}Close</button></div>
            <div class="drawer-body" id="drawer-body"><div class="empty"><span class="spinner"></span></div></div>
          </aside>`;
        root.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', close));
        document.addEventListener('keydown', keys);
        document.documentElement.classList.add('drawer-on');
        root.querySelector('.drawer-x').focus({ preventScroll: true });
        try {
            const { detection, report } = await FS.api(`/detections/${encodeURIComponent(id)}`);
            const body = document.getElementById('drawer-body');
            if (body) Report.render(body, report, detection);
        } catch (err) {
            const body = document.getElementById('drawer-body');
            if (body) body.innerHTML = `<div class="empty">${esc(err.message)}</div>`;
        }
    }
    document.addEventListener('fs:answer', e => onStatusChange(e.detail.id, e.detail.status, e.detail.answer));

    return { open, close, onStatus: fn => { onStatusChange = fn; } };
})();
