function (word) {
  'use strict';
  // Runs inside our own site, only in the Android app. Adds the "This phone" switch and connects
  // saving, printing and sharing to Android. MainActivity.java is the other side.
  if (window.__fsApp) return false;
  window.__fsApp = true;
  let port, S = null, busy = false;
  const $ = (s, r = document) => r.querySelector(s);
  const send = (t, o) => port.postMessage(JSON.stringify({ ...o, t }));
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const toast = (m, k) => (typeof FS !== 'undefined' ? FS.toast(m, k) : 0);

  // Only a message with the one-time word is from the app. Any other sender is ignored.
  addEventListener('message', e => {
    if (port || e.data !== word || !e.ports[0]) return;
    e.stopImmediatePropagation();
    port = e.ports[0];
    port.onmessage = m => on(JSON.parse(m.data));
    send('hello');
  }, true);

  function on(m) {
    if (m.t === 'state') { S = m; draw(); }
    else if (m.t === 'allowed') pair();
    else if (m.t === 'text') { sessionStorage.setItem('fs-scan', m.text); location.replace('/analyzer.html'); }
    else if (m.t === 'image') image(m.image);
  }

  // ---- the server side of the switch, with the session of this page
  async function call(method, path, body) {
    const s = await fetch('/api/session', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null));
    if (!s) throw new Error('Sign in first.');
    if (!method) return s;
    const r = await fetch('/api' + path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': s.csrf }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.message || 'The server did not accept this.'), { status: r.status });
    return { ...d, email: s.user.email };
  }
  async function pair() {
    if (busy) return;
    busy = true; draw();
    try {
      const me = await call();
      if (!S.paired || S.account !== me.user.email) {
        const d = await call('POST', '/integrations/devices', { name: S.model.slice(0, 60) });
        send('pair', { token: d.token, id: d.id, account: d.email });
      }
      toast('This phone is protected.', 'success');
    } catch (e) { toast(e.message, 'error'); }
    busy = false; draw();
  }
  async function off() {
    if (busy) return;
    busy = true; draw();
    try { await call('DELETE', '/integrations/devices/' + S.device); } catch (e) { if (e.status !== 404) toast('Turned off on this phone. The server could not be told: ' + e.message, 'error'); }
    send('unpair');
    busy = false;
  }

  // ---- "This phone", on the Integrations page
  const ago = t => (t ? Math.max(0, Math.round((Date.now() - t) / 6e4)) + ' min ago' : 'soon');
  function draw() {
    if (!S) return;
    strip();
    const box = $('#android-heading')?.closest('section');
    if (!box) return;
    $('#android-heading').textContent = 'This phone';
    [...box.children].forEach(c => { if (c.id !== 'fs-phone' && !c.matches('.int-panel-head') && !$('#devices', c)) c.style.display = 'none'; });
    let p = $('#fs-phone');
    if (!p) { p = el('div', { id: 'fs-phone' }); $('.int-panel-head', box).after(p); }
    const row = (ok, name, text, fix) => {
      const mark = el('i', { ariaHidden: 'true' });
      mark.style.cssText = `flex:none;width:18px;height:18px;margin-top:3px;background:${ok ? '#14975A' : '#FF4B14'};clip-path:polygon(50% 0,100% 16%,100% 60%,50% 100%,0 60%,0 16%)`;
      const t = el('div', {}, el('b', { textContent: name }), el('div', { textContent: text }));
      t.style.flex = '1';
      const r = el('div', {}, mark, t);
      r.style.cssText = 'display:flex;gap:14px;padding:14px 0;border-top:1px solid var(--line-bold)';
      if (fix) t.append(el('button', { className: 'btn btn-sm', type: 'button', textContent: fix[0], onclick: fix[1], style: 'margin-top:10px' }));
      return r;
    };
    const kids = [];
    if (!S.paired) {
      kids.push(el('p', { textContent: S.sms === 'none' ? 'Get an alert on this phone when a scam e-mail arrives. No code needed.' : 'Get an alert when a scam SMS or e-mail arrives. No code needed.' }));
    } else {
      kids.push(row(true, 'Connected', S.account + '. Last check: ' + ago(S.lastCheck) + '.'));
      if (S.sms !== 'none') kids.push(S.sms === 'on' ? row(true, 'New SMS are checked', 'Plain OTP messages stay on this phone.') : row(false, 'SMS are not checked', 'Allow SMS. If the button does nothing, open App settings, Permissions, SMS.', ['Allow SMS', () => send('allow')]));
      else kids.push(row(false, 'SMS are not read by this edition', 'Hold a message, tap Share and choose FraudShield to check it.'));
      kids.push(S.notify ? row(true, 'Alerts are on', 'Dangerous messages ring, suspicious ones arrive quietly.', ['Send a test alert', () => send('test')]) : row(false, 'Alerts are off', 'Allow notifications, or you will not see a warning.', ['Allow alerts', () => send('allow')]));
      kids.push(row(S.battery, S.battery ? 'Runs in the background' : 'The phone may stop the background check', 'On Redmi, Xiaomi and Poco: turn on Autostart for FraudShield, and set Battery saver to No restrictions.', ['Open Autostart', () => send('background')]));
    }
    const main = el('button', { className: S.paired ? 'btn' : 'pill pill-fill', type: 'button', disabled: busy, textContent: busy ? 'One moment' : S.paired ? 'Turn off on this phone' : 'Turn on protection', onclick: S.paired ? off : () => send('allow') });
    const more = el('button', { className: 'btn', type: 'button', textContent: 'App settings', onclick: () => send('settings') });
    const foot = el('div', { style: 'display:flex;flex-wrap:wrap;gap:10px;margin-top:18px' }, main, more);
    p.replaceChildren(...kids, foot);
    p.style.marginBottom = '22px';
  }
  function strip() {
    const old = $('#fs-strip');
    if (S.paired || document.body.dataset.page !== 'overview') { old?.remove(); return; }
    if (old) return;
    const a = el('a', { id: 'fs-strip', href: '/integrations.html', textContent: 'This phone is not protected yet. Turn on alerts' });
    a.style.cssText = 'display:block;padding:14px var(--pad);background:#FFC247;color:#0F1114;font-weight:600;text-decoration:underline;text-underline-offset:4px';
    $('main').prepend(a);
  }

  // ---- a shared picture: put it into the page's own file box, once the page is ready
  function image(data, tries = 40) {
    const input = $('#shot-input');
    if (!input || !$('#history tr')) { if (tries) setTimeout(image, 250, data, tries - 1); return; }
    const [head, b64] = data.split(','), type = head.slice(5).split(';')[0], dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'shared.' + type.split('/')[1], { type }));
    $('[data-tab="screenshot"]').click();
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ---- saving and printing: a web view cannot do either by itself
  const blobs = new Map(), make = URL.createObjectURL.bind(URL), click = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = b => { const u = make(b); if (b instanceof Blob) { blobs.set(u, b); setTimeout(() => blobs.delete(u), 6e4); } return u; };
  HTMLAnchorElement.prototype.click = function () {
    const b = this.download && blobs.get(this.href);
    if (!b) return click.call(this);
    const name = this.download, r = new FileReader();
    r.onload = () => send('save', { name, type: b.type.split(';')[0] || 'application/octet-stream', data: r.result.split(',')[1] });
    r.readAsDataURL(b);
  };
  window.print = () => send('print');
  document.head.append(el('style', { textContent: '.pwa-install-btn{display:none!important}' }));
  return true;
}
