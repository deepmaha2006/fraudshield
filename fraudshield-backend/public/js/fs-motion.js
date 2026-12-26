// js/fs-motion.js : needs gsap, ScrollTrigger and Lenis loaded before it.
window.FSMotion = (() => {
  // motion is on unless the visitor turns it off in the header (see fs-motion-pref.js)
  const root = document.documentElement.classList;
  const calm = root.contains('motion-on') ? false : root.contains('motion-off') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desk = () => innerWidth > 767;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  gsap.registerPlugin(ScrollTrigger);

  // Plays an animation the first time an element is really on screen. Uses the browser's own
  // visibility check, so a late layout change can never leave text hidden.
  const onView = (el, anim, margin = '0px 0px -12% 0px') => {
    anim.pause(); new IntersectionObserver(([e], ob) => { if (e.isIntersecting) { ob.disconnect(); anim.play(); } }, { rootMargin: margin }).observe(el);
    return anim;
  };

  let lenis = null;
  function smooth() {
    if (calm || !desk() || !window.Lenis) return;
    lenis = new Lenis({ syncTouch: false, anchors: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  function lines(el) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
    const words = [];
    nodes.forEach(n => {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(w => {
        if (!w.trim()) return frag.append(w);
        const s = document.createElement('span');
        s.textContent = w; s.style.display = 'inline-block';
        s.dataset.c = getComputedStyle(n.parentElement).color;
        frag.append(s); words.push(s);
      });
      n.replaceWith(frag);
    });
    const rows = []; let y = null;
    words.forEach(w => {
      const t = w.offsetTop;
      if (y === null || Math.abs(t - y) > 4) { rows.push([]); y = t; }
      rows.at(-1).push(w);
    });
    return rows.map(r => {
      const line = document.createElement('span');
      line.className = 'wipe-line';
      line.textContent = r.map(w => w.textContent).join(' ');
      line.style.setProperty('--final', r[0].dataset.c);
      return line;
    });
  }

  function wipe(el, { delay = 0, trigger = el } = {}) {
    if (calm) return;
    document.fonts.ready.then(() => {
      const html = el.innerHTML, rows = lines(el);
      el.replaceChildren(...rows);
      onView(trigger, gsap.to(rows, { '--p': 100, duration: 1.2, ease: 'power1.inOut', stagger: .1, delay, onComplete: () => { el.innerHTML = html; } }));
    });
  }

  const rise = (el, delay = 0) => calm || onView(el, gsap.from(el, { y: 32, opacity: 0, duration: 1, ease: 'power3', delay, clearProps: 'transform,opacity' }), '0px');
  const rule = el => calm || onView(el.parentElement, gsap.from(el, { scaleX: 0, transformOrigin: 'left', duration: 1.2, ease: 'power1.out', delay: .15 }));

  function open(el) {
    if (calm) return;
    const inner = el.firstElementChild;
    onView(el, gsap.timeline()
      .fromTo(el, { clipPath: 'inset(20%)' }, { clipPath: 'inset(0%)', duration: 2, ease: 'expo.out' })
      .fromTo(inner, { scale: 1.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 2, ease: 'expo.out' }, 0));
  }

  function count(el) {
    const to = +el.dataset.count, dp = (el.dataset.count.split('.')[1] || '').length;
    if (calm) return;
    const o = { v: 0 };
    onView(el, gsap.to(o, { v: to, duration: 1, ease: 'power1.out',
      onUpdate: () => { el.textContent = o.v.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp }); } }));
  }

  function shuffle(btn) {
    if (calm) return;
    const t = btn.querySelector('[data-label]') || btn;
    btn.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse' || btn.dataset.busy) return;
      const src = t.textContent, L = [...src]; let k = -3;
      btn.dataset.busy = 1; btn.style.width = btn.offsetWidth + 'px'; btn.setAttribute('aria-label', src);
      const id = setInterval(() => {
        if (k > L.length) { clearInterval(id); t.textContent = src; delete btn.dataset.busy; btn.style.width = ''; btn.removeAttribute('aria-label'); return; }
        const pool = gsap.utils.shuffle([...L]);
        for (let i = 0; i < k; i++) pool[i] = L[i];
        t.textContent = pool.join(''); k++;
      }, 30);
    });
  }

  function spotlight(items, on = 'is-on') {
    items.forEach(it => ScrollTrigger.create({ trigger: it, start: 'top 60%', end: 'bottom 60%', toggleClass: { targets: it, className: on } }));
  }

  function header(el) {
    const dark = $$('[data-top]');
    let last = scrollY;
    const run = () => {
      const y = scrollY, h = el.offsetHeight;
      el.classList.toggle('stuck', y > 40); el.classList.toggle('packed', y > innerHeight * .25);
      if (Math.abs(y - last) > 4) { el.classList.toggle('away', y > h * 3 && y > last && !el.classList.contains('open')); last = y; }
      const at = dark.filter(s => s.getBoundingClientRect().top <= 60).at(-1);
      el.classList.toggle('dark', at?.dataset.top === 'dark');
    };
    new MutationObserver(run).observe(document.body, { subtree: true, attributeFilter: ['data-top'] });
    addEventListener('scroll', run, { passive: true }); run();
  }

  function menu(btn) {
    const box = document.getElementById(btn.getAttribute('aria-controls')), top = btn.closest('.top');
    const set = on => { btn.setAttribute('aria-expanded', on); box.classList.toggle('is-open', on); top.classList.toggle('open', on); };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
    box.addEventListener('click', e => e.target.closest('a') && set(false));
    addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('is-open')) { set(false); btn.focus(); } });
  }

  function cursor() {
    if (calm || !matchMedia('(hover: hover)').matches) return;
    const el = document.createElement('div');
    el.className = 'cursor'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<svg viewBox="0 0 64 64"><circle class="track" cx="32" cy="32" r="30"/><circle class="bar" cx="32" cy="32" r="30" pathLength="100" stroke-dasharray="0 100"/></svg>';
    document.body.append(el);
    const x = gsap.quickTo(el, 'x', { duration: .35, ease: 'power3' }), y = gsap.quickTo(el, 'y', { duration: .35, ease: 'power3' });
    addEventListener('pointermove', e => { x(e.clientX); y(e.clientY); }, { passive: true });
    const bar = el.querySelector('.bar');
    ScrollTrigger.create({ start: 0, end: 'max', onUpdate: s => bar.setAttribute('stroke-dasharray', `${s.progress * 100} 100`) });
    const dot = document.createElement('i'); el.append(dot);
    document.addEventListener('pointerover', e => gsap.to(el, { opacity: e.target.closest('a,button,input,textarea,select,summary') ? 0 : 1, duration: .3 }));
  }

  function marquee(el, pxPerSec = 40) {
    const one = el.firstElementChild, w = one.offsetWidth;
    el.style.setProperty('--dur', Math.ceil(w / pxPerSec) + 's');
    for (let i = 0; i < Math.ceil(innerWidth / w) + 1; i++) { const c = one.cloneNode(true); c.setAttribute('aria-hidden', 'true'); el.append(c); }
  }

  function sideways(section, track, onProgress) {
    if (calm || innerWidth < 992) { section.classList.add('is-stacked'); return; }
    const dist = () => track.scrollWidth - innerWidth;
    gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: {
      trigger: section, start: 'top top', end: () => '+=' + dist() * 1.4, pin: true, scrub: true, invalidateOnRefresh: true,
      onUpdate: s => onProgress?.(s.progress) } });
  }

  function init() {
    smooth(); cursor();
    $$('.top').forEach(header); $$('.menu-btn').forEach(menu);
    $$('[data-wipe]').forEach(e => wipe(e, { delay: +e.dataset.wipe || 0 }));
    $$('[data-rise]').forEach(e => rise(e, +e.dataset.rise || 0));
    $$('[data-rule]').forEach(rule); $$('[data-open-media]').forEach(open);
    $$('[data-count]').forEach(count); $$('.pill, [data-shuffle]').forEach(shuffle);
    $$('.marquee').forEach(e => marquee(e)); spotlight($$('[data-spot]'));
  }
  return { init, wipe, rise, rule, open, count, shuffle, spotlight, sideways, marquee, calm, get lenis() { return lenis; } };
})();
