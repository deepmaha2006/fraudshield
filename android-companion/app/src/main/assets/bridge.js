function (word) {
  'use strict';
  // Runs inside our own site, only in the Android app. Adds the "This phone" switches and connects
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
    else if (m.t === 'social') social(m);
  }

  // ---- the server side of the switches, with the session of this page
  async function call(method, path, body) {
    const s = await fetch('/api/session', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null));
    if (!s) throw new Error('Sign in first.');
    const r = await fetch('/api' + path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': s.csrf }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.message || 'The server did not accept this.'), { status: r.status });
    return { ...d, email: s.user.email };
  }
  // Back from the phone's browser after "Continue with …": trade the code for a session inside the app.
  async function social(m) {
    const say = t => { const n = $('#ap-note'); if (n) { n.textContent = t; n.classList.remove('hidden'); } };
    say('Signing you in…');
    try {
      const r = await fetch('/api/auth/app', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: m.code, secret: m.secret }) });
      if (r.ok) return location.replace('/dashboard.html');
      say((await r.json()).message);
    } catch { say('The Smailert server cannot be reached. Please try again.'); }
  }
  async function pair() {
    if (busy) return;
    busy = true; draw();
    try {
      const d = await call('POST', '/integrations/devices', { name: S.model.slice(0, 60) });
      send('pair', { token: d.token, id: d.id, account: d.email });
    } catch (e) { toast(e.message, 'error'); }
    busy = false; draw();
  }
  async function leave() {
    if (busy) return;
    busy = true; draw();
    try { await call('DELETE', '/integrations/devices/' + S.device); } catch (e) { if (e.status !== 404) toast('Disconnected on this phone. The server could not be told: ' + e.message, 'error'); }
    send('unpair');
    busy = false;
  }

  // ---- "This phone", on the Integrations page
  const CSS = `.pwa-install-btn{display:none!important}
#fs-phone{margin-bottom:18px}#fs-phone p{margin:0}#fs-phone .r{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;align-items:center;padding:14px 0;border-top:1px solid var(--line-bold)}#fs-phone .r:first-child{border-top:0;padding-top:0}#fs-phone .r b{font-size:17px}#fs-phone .r p{grid-column:1;color:var(--note);font-size:15px}#fs-phone .w{grid-column:1/-1;margin-top:8px}
#fs-phone .sw{grid-area:1/2/3/3;position:relative;width:58px;height:44px;border:0;background:none;cursor:pointer}#fs-phone .sw::before{content:'';position:absolute;inset:7px 0;background:#A9ADBF;clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px);transition:background-color .3s}#fs-phone .sw::after{content:'';position:absolute;left:5px;top:12px;width:20px;height:20px;background:#fff;clip-path:polygon(50% 0,100% 16%,100% 60%,50% 100%,0 60%,0 16%);transition:translate .35s cubic-bezier(.3,1.6,.5,1)}#fs-phone .sw[aria-checked=true]::before{background:#1A1AE6}#fs-phone .sw[aria-checked=true]::after{translate:28px 0}#fs-phone .sw:disabled{opacity:.5}
#fs-phone .lock{background:#FFC247;color:#0F1114;margin:4px 0 14px;padding:16px}#fs-phone .lock b{font-size:18px}#fs-phone .lock ol{margin:10px 0 14px;padding-left:22px;line-height:1.5}#fs-phone .lock li{margin-bottom:5px}#fs-phone .lock p{margin-top:12px;font-size:15px}
#fs-phone .bs{display:flex;flex-wrap:wrap;gap:8px}#fs-phone select{min-height:44px;width:100%;padding:0 10px;border:2px solid var(--ink);background:#fff;font:500 16px var(--f-body)}`;
  document.head.append(el('style', { textContent: CSS }));
  const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return !t ? 'not yet' : m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
  const btn = (text, onclick, cls = 'btn btn-sm') => el('button', { type: 'button', className: cls, textContent: text, onclick });
  let days = '0', opened = false;
  function row(title, text, on, click, ...more) {
    const sw = el('button', { type: 'button', className: 'sw', disabled: busy, onclick: click });
    sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(on)); sw.setAttribute('aria-label', title);
    return el('div', { className: 'r' }, el('b', { textContent: title }), el('p', { textContent: text }), sw, ...more.filter(Boolean).map(m => { m.classList.add('w'); return m; }));
  }
  // Android itself blocks SMS for apps from outside a store. Only the owner of the phone can lift that, in the settings.
  function lock() {
    const li = t => el('li', { textContent: t }), mi = /xiaomi|redmi|poco/i.test(S.model);
    const go = other => () => { opened = true; send('unlock', { other }); draw(); };
    // Xiaomi's own page has no such entry behind its three dots. Android's page has it.
    return el('div', { className: 'lock' }, el('b', { textContent: 'One more step for SMS' }),
      el('ol', {}, li('Tap Open settings.'), li('Tap the three dots at the top right.'), li('Tap Allow restricted settings and confirm.'), li('Come back and switch on SMS again.')),
      el('div', { className: 'bs' }, btn('Open settings', go(mi), 'btn btn-sm btn-primary'), btn('Try again', () => send('allow', { what: 'sms', days: Number(days) }))),
      el('p', { textContent: opened ? 'No Allow restricted settings behind the three dots? Try the other page.' : 'Android asks this for every app that does not come from an app store. Only do it for apps you trust.' }),
      ...(opened ? [el('div', { className: 'bs', style: 'margin-top:8px' }, btn('Open the other page', go(!mi)))] : []));
  }
  function draw() {
    if (!S) return;
    strip();
    const box = $('#android-heading')?.closest('section');
    if (!box) return;
    $('#android-heading').textContent = 'This phone';
    [...box.children].forEach(c => { if (c.id !== 'fs-phone' && !c.matches('.int-panel-head') && !$('#devices', c)) c.style.display = 'none'; });
    let p = $('#fs-phone');
    if (!p) { p = el('div', { id: 'fs-phone' }); $('.int-panel-head', box).after(p); if (!S.paired) box.parentElement.insertBefore(box, box.parentElement.querySelector('section')); }
    const sms = S.paired && S.sms, mail = S.paired && S.mail;
    const back = el('select', { ariaLabel: 'Older SMS', onchange: e => { days = e.target.value; if (sms && Number(days)) send('allow', { what: 'sms', days: Number(days) }); } }, ...[['0', 'Only new SMS'], ['7', 'Also the last 7 days'], ['30', 'Also the last 30 days']].map(([v, t]) => el('option', { value: v, textContent: t, selected: v === days })));
    const kids = [
      row('SMS', !sms ? 'Checks each new message. A plain OTP never leaves the phone.' : !S.smsAllowed ? 'Android has taken the permission back. Switch off and on again.' : S.old ? 'New messages are checked. Older ones are being checked now.' : 'Each new message is checked.', sms && S.smsAllowed,
        () => (sms ? send('off', { what: 'sms' }) : send('allow', { what: 'sms', days: Number(days) })), S.smsLocked ? null : back),
      ...(S.smsLocked ? [lock()] : []),
      row('E-mail warnings', mail ? 'Last looked: ' + ago(S.lastCheck) + '. Choose which mail under Gmail.' : 'Rings when a dangerous mail arrives in your connected Gmail.', mail, () => send(mail ? 'off' : 'allow', { what: 'mail' })),
    ];
    if (sms || mail) {
      const tools = [btn('Test alert', () => send('test')), btn('Autostart', () => send('background')), btn('Disconnect', leave)];
      const note = !S.notify ? 'Notifications are off for this app, so you will not see warnings. Switch one of the choices off and on again.' : S.battery ? 'Connected to ' + S.account + '.' : 'Redmi, Xiaomi and Poco: switch on Autostart. In the app info, set Battery saver to No restrictions and switch off Pause app activity if unused. Otherwise the phone stops the checks or takes the SMS permission back.';
      kids.push(el('div', { className: 'r' }, el('p', { textContent: note, style: 'grid-column:1/-1' }), el('div', { className: 'bs w' }, ...tools)));
    }
    // Someone else signed in here: this phone still belongs to the first account.
    const me = typeof FS !== 'undefined' && FS.user?.email;
    if (S.paired && me && S.account && S.account !== me) kids.splice(0, kids.length, el('div', { className: 'lock' }, el('b', { textContent: 'This phone is connected to ' + S.account }), el('p', { textContent: 'Disconnect it first to use it with ' + me + '.' }), el('div', { className: 'bs', style: 'margin-top:12px' }, btn('Disconnect', leave, 'btn btn-sm btn-primary'))));
    p.replaceChildren(...kids);
  }
  function strip() {
    const old = $('#fs-strip');
    if ((S.paired && (S.sms || S.mail)) || document.body.dataset.page !== 'overview') { old?.remove(); return; }
    if (old) return;
    const a = el('a', { id: 'fs-strip', href: '/integrations.html', textContent: 'This phone is not protected yet. Turn on alerts' });
    a.style.cssText = 'display:block;padding:14px var(--pad);background:#FFC247;color:#0F1114;font-weight:600;text-decoration:underline;text-underline-offset:4px';
    $('main').prepend(a);
  }

  // ---- a shared picture: put it into the page's own file box, once the page is ready
  function image(data, tries = 40) {
    const input = $('#shot-input');
    if (!input || !$('#history li')) { if (tries) setTimeout(image, 250, data, tries - 1); return; }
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
  return true;
}
