// js/fs-landing.js : wires the landing page together.
document.addEventListener('DOMContentLoaded', () => {
  const { wordmark, dotIcon, ICONS, lanes } = FSScenes, calm = FSMotion.calm;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

  $$('[data-dot]').forEach(e => { e.innerHTML = dotIcon(ICONS[e.dataset.dot]); });

  // motion switch
  const mb = $('#motion-btn');
  mb.textContent = calm ? 'Motion: off' : 'Motion: on'; mb.setAttribute('aria-pressed', String(!calm));
  mb.addEventListener('click', () => { try { localStorage.setItem('fs-motion', calm ? 'on' : 'off'); } catch { /* storage unavailable */ } scrollTo(0, 0); location.reload(); });

  // ── hero
  const host = $('#globe'), hero = $('.hx');
  let globe = null; try { globe = FSGlobe.create(host, { calm }); } catch (e) { console.warn('Globe unavailable.', e); }
  const inner = $$('.hx-copy .mask > span'), acts = $('.hx-copy .hero-actions'), dome = $('.hx-dome');
  function heroIn() {
    globe?.enter();
    if (calm) return;
    gsap.fromTo(inner, { yPercent: 115 }, { yPercent: 0, duration: 1.1, ease: 'power3.out', stagger: .09, delay: .1, onComplete: heroScroll });
    gsap.fromTo(acts, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .9, ease: 'power3.out', delay: .75 });
  }
  let wired = false;
  function heroScroll() {
    if (wired) return; wired = true;
    const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom bottom', scrub: true } });
    tl.fromTo(inner, { yPercent: 0 }, { yPercent: -115, stagger: .02, duration: .2, ease: 'power1.in', immediateRender: false }, .06)
      .fromTo(acts, { opacity: 1 }, { opacity: 0, duration: .14, immediateRender: false }, .1).set(acts, { visibility: 'hidden' }, .25)
      .fromTo('.hx-note', { opacity: 1 }, { opacity: 0, duration: .1 }, .06)
      .fromTo(dome, { y: () => innerHeight }, { y: () => -innerHeight * 1.7, duration: .92 }, .08);
    if (globe) ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom bottom', onUpdate: s => globe.dim(1 - Math.min(1, Math.max(0, (s.progress - .1) / .42))) });
  }

  // ── journey
  const sec = $('#journey');
  let trip = null; try { if (!calm) trip = FSJourney.create(sec, { tone: v => { if (sec.dataset.top !== v) sec.dataset.top = v; } }); } catch (e) { console.warn('3D scenes unavailable, showing the plain version.', e); }
  if (!trip) sec.classList.add('is-static');

  // ── loader. The number follows real work: fonts, page files, globe, scenes.
  const ld = $('#fs-loader'), done = { n: 0 }, total = 4, step = () => { done.n++; };
  document.fonts.ready.then(step); if (document.readyState === 'complete') step(); else addEventListener('load', step, { once: true });
  setTimeout(() => { step(); try { trip?.warm(); } catch { /* compiled later, on first use */ } step(); }, 60);
  function openPage() {
    const far = Math.hypot(innerWidth, innerHeight) / 2 + 4;
    gsap.timeline({ onComplete: () => ld.remove() })
      .to('.ld-map', { opacity: 0, filter: 'blur(8px)', duration: .45, ease: 'power2.in' })
      .to('.ld-name', { opacity: 0, filter: 'blur(8px)', duration: .4 }, '<.25')
      .to(ld, { backgroundColor: '#333', duration: .3 }, '<.1').to(ld, { '--r': far + 'px', duration: 1.1, ease: 'circ.inOut' }, '<.05')
      .add(heroIn, '<.45');
  }
  if (calm) { ld.remove(); heroIn(); } else {
    gsap.set(inner, { yPercent: 115 }); gsap.set(acts, { opacity: 0 });
    let seen = false; try { seen = sessionStorage.getItem('fs-loaded') === '1'; sessionStorage.setItem('fs-loaded', '1'); } catch { /* storage unavailable */ }
    const t0 = performance.now(), rings = gsap.fromTo('.ld-rings i', { scale: .5, opacity: 0 }, { keyframes: { '0%': { scale: .5, opacity: 0 }, '25%': { opacity: .7 }, '100%': { scale: 3.4, opacity: 0 } }, duration: 3.2, ease: 'none', stagger: { each: .8, repeat: -1 } });
    let shown = 0, stop = 0; const num = $('#ld-num'), min = seen ? 900 : 2700;
    if (seen) gsap.to('.ld-name', { opacity: 1, duration: .4 });
    else {
      rings.pause(0); gsap.set('.ld-rings', { opacity: 0 }); gsap.to('.ld-map', { opacity: 1, duration: .5 });
      FSGlobe.flat($('#ld-canvas'), { color: '#343538', marks: FSGlobe.PLACES.map(([, a, b], i) => [a, b, i === 18 || i === 0 || i === 6 || i === 23]) });
      const L = ['URL structure', 'DNS records', 'Redirect chain', 'TLS certificate', 'Registration', 'Page behaviour'], R = ['Gmail', 'Android SMS', 'Manual check', 'Screenshot', 'English', 'Hindi']; let i = 0;
      stop = setInterval(() => { [['#ld-left', L], ['#ld-list', R]].forEach(([s, a]) => { const li = document.createElement('li'); li.textContent = a[i % a.length]; $(s).append(li); }); i++; }, 170);
    }
    const tick = () => {
      const lim = done.n / total * 100, age = performance.now() - t0; shown = Math.min(lim, shown + Math.max(.4, (Math.min(lim, age / min * 100) - shown) * .2)); num.textContent = String(Math.floor(shown)).padStart(2, '0');
      if ((shown >= 99.5 && age > min) || age > 9000) { clearInterval(stop); num.textContent = '100'; openPage(); return; }
      setTimeout(tick, 16);
    };
    tick();
  }

  // ── small scenes
  lanes($('#lanes'), calm);
  FSGlobe.flat($('#ft-canvas'), { color: '#c4c6ca', marks: FSGlobe.PLACES.map(([, a, b], i) => [a, b, i === 18]), calm });
  wordmark($('#mark'), 'FRAUDSHIELD', { calm });

  // header: news line
  const lines = ['Verdicts: legit / suspicious / malicious', 'Six live checks on every link', 'Three ways in: Gmail, SMS, manual'], roll = $('#strip-roll').firstElementChild; let li = 0;
  if (!calm) setInterval(() => gsap.to(roll, { yPercent: -110, duration: .4, ease: 'power2.in', onComplete: () => { li = (li + 1) % lines.length; roll.textContent = lines[li]; gsap.fromTo(roll, { yPercent: 110 }, { yPercent: 0, duration: .4, ease: 'power2.out' }); } }), 3600);
  const tick = $('.top-tick'); tick.append(tick.firstElementChild.cloneNode(true), tick.firstElementChild.cloneNode(true)); $$('.nav-list a').forEach((a, i) => a.style.setProperty('--i', i));

  // sample detections: the panel follows the row
  const rows = $$('.news-row'), th = [...$('.news-thumb').children]; const pick = i => { rows.forEach((r, k) => r.classList.toggle('is-on', k === i)); th.forEach((r, k) => r.classList.toggle('is-on', k === i)); };
  rows.forEach((r, i) => ['pointerenter', 'focus', 'click'].forEach(e => r.addEventListener(e, () => pick(i)))); pick(0);

  // footer marquee switch
  const words = { checks: 'URL structure · DNS records · Redirect chain · TLS certificate · Domain registration · Page behaviour · ', lures: 'KYC update · Parcel fee · Electricity cut · OTP request · Refund link · Job offer · ' };
  $$('[data-run]').forEach(b => b.addEventListener('click', () => { $$('[data-run]').forEach(o => o.setAttribute('aria-pressed', String(o === b))); const m = $('#ft-marquee'), s = document.createElement('span'); s.textContent = words[b.dataset.run]; m.replaceChildren(s); FSMotion.marquee(m); }));

  FSMotion.init();
  window.FSPage = { trip, globe };
});
