// ft-console.js : motion and small shared pieces for the signed-in pages.
// Load after core.js and before the page's own script. Gives FTC to dashboard.js, analyzer.js and report.js.
window.FTC = (() => {
  const root = document.documentElement, calm = window.FTPref ? FTPref.calm : matchMedia('(prefers-reduced-motion: reduce)').matches, hover = matchMedia('(hover: hover)').matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  /** Count a number up (or down) inside an element. */
  function roll(el, to, { from = Number(el.dataset.v) || 0, ms = 900, fmt = n => Math.round(n).toLocaleString() } = {}) {
    el.dataset.v = to; if (calm || from === to) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), run = t => { if (Number(el.dataset.v) !== to) return; const k = clamp((t - t0) / ms), e = 1 - (1 - k) ** 4; el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(run); }; requestAnimationFrame(run);
  }
  /** Text settles out of random characters. */
  function decode(el, text = el.textContent) { if (calm) { el.textContent = text; return; } let k = 0; const G = '01<>/[]{}#%=+*'; clearInterval(el._d); el._d = setInterval(() => { el.textContent = [...text].map((c, i) => c === ' ' || i < k ? c : G[Math.random() * G.length | 0]).join(''); k += .8; if (k > text.length) { clearInterval(el._d); el.textContent = text; } }, 22); }
  /** Run draw(ctx, seconds) on a canvas while it is on screen. Returns { set(draw), stop() }. */
  function play(canvas, draw) {
    const x = canvas.getContext('2d'); let on = false, t0 = performance.now(), last = 0, alive = true;
    const one = () => draw(x, 3), loop = t => { if (!alive || !on) return; if (t - last > 33) { last = t; draw(x, (t - t0) / 1000); } requestAnimationFrame(loop); };
    if (calm) { one(); document.fonts?.ready.then(one); } else new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) requestAnimationFrame(loop); }).observe(canvas);
    return { set(d) { draw = d; t0 = performance.now(); if (calm) one(); }, stop() { alive = false; } };
  }

  // ── header: logo, motion switch
  const mark = $('.console-bar .wordmark');
  if (mark) mark.insertAdjacentHTML('afterbegin', '<svg viewBox="28 26 57 57" aria-hidden="true"><path fill="currentColor" d="M29 33A6 6 0 0 1 41 33V76A6 6 0 0 1 29 76Z"/><path fill="currentColor" d="M50.8 27L79.2 27L79.9 27.1L80.5 27.2L81 27.4L81.7 27.8L82.2 28.2L82.6 28.6L83.2 29.3L83.5 29.9L83.7 30.4L83.9 31L83.9 31.6L84 46.2L83.9 46.7L83.7 47.5L83.5 48L83.1 48.7L82.8 49.2L82.3 49.6L81.9 50L81.4 50.3L80.9 50.6L80.3 50.8L79.7 50.9L79.2 51L50.8 51L50 50.9L49.4 50.7L48.9 50.5L48.2 50.1L47.7 49.8L47.3 49.3L46.7 48.6L46.4 48L46.2 47.5L46 46.5L46 46L46 32L46 31.4L46.2 30.4L46.5 29.7L47 28.9L47.6 28.3L48.2 27.8L49 27.3L49.8 27.1ZM49.7 34.7L63.7 44.7L64.3 44.9L64.7 45L65.1 45.1L65.6 44.9L66.2 44.7L80.2 34.7L80.5 34.4L80.8 33.9L81 33.5L81.1 32.9L81 32.5L80.8 31.9L80.4 31.4L80.1 31.2L79.7 31L79.1 30.9L78.7 30.9L78.1 31L77.7 31.2L65 40.4L52.2 31.2L51.6 31L51 30.9L50.6 30.9L50.2 31L49.8 31.2L49.5 31.4L49.2 31.7L49 32.1L48.9 32.5L48.9 32.9L48.9 33.5L49.1 33.9L49.3 34.2Z"/><path class="nb" fill="#F5B544" d="M51 56H70A5.5 5.5 0 0 1 75.5 61.5V68.5A5.5 5.5 0 0 1 70 74H60L52.6 80.6A1.400 1.400 0 0 1 50.300 79.5V74A5 5 0 0 1 46 69V61A5 5 0 0 1 51 56Z"/></svg>');
  const right = $('.console-bar-right');
  if (right) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cx-motion'; b.setAttribute('aria-pressed', String(!calm)); b.innerHTML = '<i aria-hidden="true"></i>Motion';
    b.addEventListener('click', () => { try { localStorage.setItem('fs-motion', calm ? 'on' : 'off'); location.reload(); } catch { FS.toast('This browser blocks saved settings', 'error'); } }); right.prepend(b);
  }

  // ── phones: the menu becomes a tab bar at the bottom, the rest moves into the account menu
  const small = matchMedia('(max-width: 767px)'), I = { '/dashboard.html': 'overview', '/analyzer.html': 'search', '/detections.html': 'shield', '/integrations.html': 'plug', '/weekly-summary.html': 'report' };
  $$('.console-nav a').forEach(a => { const k = Object.keys(I).find(p => a.getAttribute('href').endsWith(p)); if (!k) { a.classList.add('nav-extra'); return; } a.dataset.short = { '/dashboard.html': 'Home', '/integrations.html': 'Connect' }[k] || a.firstChild.textContent.trim(); a.insertAdjacentHTML('afterbegin', FS.icon(I[k])); });
  document.addEventListener('click', e => { if (!small.matches || !e.target.closest('#topbar-avatar')) return; setTimeout(() => { const m = $('#user-menu'), out = m && $('#logout-btn', m); if (!out || $('.um', m)) return; const link = (t, h) => Object.assign(document.createElement('a'), { className: 'um', textContent: t, href: h }); const sw = Object.assign(document.createElement('button'), { className: 'um', type: 'button', textContent: calm ? 'Turn motion on' : 'Turn motion off' }); sw.addEventListener('click', () => $('.cx-motion')?.click()); out.before(link('Practice', '/practice.html'), sw); }); }, true);
  // Typing: the tab bar steps aside for the keyboard.
  document.addEventListener('focusin', e => root.classList.toggle('typing', e.target.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea')));
  document.addEventListener('focusout', () => root.classList.remove('typing'));
  // Settings: one section open at a time on a phone.
  const folds = $$('[data-page="settings"] section'); if (small.matches) folds.forEach((s, i) => { const h = $('h2', s); if (!h) return; s.classList.add('fold'); s.classList.toggle('shut', i > 0); h.tabIndex = 0; h.setAttribute('role', 'button'); h.setAttribute('aria-expanded', String(!i)); const go = () => { const shut = s.classList.toggle('shut'); h.setAttribute('aria-expanded', String(!shut)); }; h.addEventListener('click', go); h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });

  // ── ripple on press, brackets that lock onto what can be pressed
  if (!calm) {
    document.addEventListener('pointerdown', e => { const b = e.target.closest?.('.pill,.btn,.cx-tab,.sample-btn'); if (!b || b.disabled) return; const r = b.getBoundingClientRect(), s = document.createElement('i'); s.className = 'cx-rip'; s.style.left = e.clientX - r.left + 'px'; s.style.top = e.clientY - r.top + 'px'; b.append(s); setTimeout(() => s.remove(), 650); });
    if (hover) {
      const aim = document.createElement('i'); aim.className = 'cx-aim'; aim.setAttribute('aria-hidden', 'true'); aim.innerHTML = '<b></b><b></b><b></b><b></b>'; document.body.append(aim); let lock = null;
      const place = () => { if (!lock?.isConnected) { aim.style.opacity = 0; lock = null; return; } const r = lock.getBoundingClientRect(); aim.style.cssText = `opacity:1;width:${r.width + 12}px;height:${r.height + 12}px;transform:translate(${r.left - 6}px,${r.top - 6}px)`; };
      document.addEventListener('pointerover', e => { lock = e.target.closest?.('a,button:not(:disabled),summary,[role=button],tr.clickable,.sc-lock') || null; place(); }); addEventListener('scroll', place, { passive: true });
    }
  }

  // ── two extra drawings, in the same style as the six check plates
  const draw = window.FTStack ? (() => { const { kit: K } = FTStack, { base, flag, rr, mono, txt, dot, B, O, sm, cl } = K;
    return {
      message(x, t) { base(x, 'Words that push you'); const P = [['Dear customer, your account', 0], ['will be blocked today.', 1, 178, 330], ['Update KYC now or pay', 1, 0, 268], ['a fine of ₹500.', 1, 0, 340]]; x.fillStyle = '#eef0fb'; rr(x, 60, 120, 690, 340, 30); x.fill(); x.font = '500 44px "Instrument Sans", Arial'; P.forEach(([s, hot, a, w], i) => { const y = 192 + i * 72, k = sm((t % 6) * .9 - i * .55); if (hot) { x.fillStyle = 'rgba(255,75,20,.28)'; x.fillRect(96 + a - 6, y - 42, (w + 12) * k, 56); x.fillStyle = O; x.fillRect(96 + a - 6, y + 12, (w + 12) * k, 5); } txt(x, s, 96, y); });
        const y = 120 + (t * 120 % 340); x.fillStyle = 'rgba(26,26,230,.12)'; x.fillRect(60, y - 40, 690, 40); x.fillStyle = B; x.fillRect(60, y, 690, 4); [['deadline', 200], ['private details', 290], ['money', 380]].forEach(([n, yy], i) => { const k = sm((t % 6) * .9 - .8 - i * .5); x.globalAlpha = k; dot(x, 800, yy - 8, 10, O); mono(x, 24, 600); txt(x, n, 822, yy); x.globalAlpha = 1; }); flag(x, 'Pressure plus a request', 60, 575, cl((t % 6) - 2.4)); },
      screenshot(x, t) { base(x, 'Reading the picture'); const T = ['Electricity will be', 'cut tonight', 'बिजली आज रात', 'कट जाएगी']; x.save(); x.translate(300, 340); x.rotate(-.05); x.fillStyle = '#fff'; x.strokeStyle = '#0F1114'; x.lineWidth = 5; rr(x, -210, -210, 440, 440, 26); x.fill(); x.stroke(); const b = (t * .45 % 1.3) * 440 - 210; T.forEach((s, i) => { const y = -110 + i * 90; x.font = '600 42px "Instrument Sans", "Noto Sans Devanagari", Arial'; txt(x, s, -170, y); if (b > y) { x.lineWidth = 4; x.strokeStyle = i % 2 ? O : B; x.strokeRect(-180, y - 44, x.measureText(s).width + 20, 62); } }); if (b < 230) { x.fillStyle = 'rgba(255,75,20,.2)'; x.fillRect(-210, b - 44, 440, 44); x.fillStyle = O; x.fillRect(-210, b, 440, 5); } x.restore();
        x.fillStyle = '#0F1114'; rr(x, 610, 180, 370, 300, 12); x.fill(); x.font = '500 29px "Instrument Sans", "Noto Sans Devanagari", Arial'; T.forEach((s, i) => { const n = Math.floor(cl((t * .45 % 1.3) * 3.2 - i * .7) * s.length); txt(x, s.slice(0, n) + (n && n < s.length ? '▌' : ''), 640, 238 + i * 62, i % 2 ? '#FF8B66' : '#fff'); }); flag(x, 'English and Hindi', 610, 575, 1, B); }
    }; })() : {};
  const seen = (els, cb) => { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); cb(e.target); } }), { rootMargin: '0px 0px -8% 0px' }); els.forEach(e => io.observe(e)); };
  /** A single link, however it was copied: https, hxxps, bare or with [.] */
  const isLink = s => /^\S+$/.test(s) && (/^h(tt|xx)ps?:\/\//i.test(s) || /^[\w-]+((\.|\[\.\])[\w-]+)+([/?#:]\S*)?$/.test(s)); // eslint-disable-line security/detect-unsafe-regex
  root.classList.add('cx-ready');
  return { $, $$, calm, hover, clamp, roll, decode, play, draw, seen, isLink };
})();
