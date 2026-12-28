// ft-page.js : wires the tech landing page together. Needs gsap, ScrollTrigger, three and the ft-*/fs-* files.
{
  const $ = (s, r = document) => r.querySelector(s),
    $$ = (s, r = document) => [...r.querySelectorAll(s)],
    root = document.documentElement;
  const { calm, loading } = FTPref,
    wait0 = loading ? 1.25 : 0,
    hover = matchMedia('(hover: hover)').matches,
    esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const V = { legit: 'vg', suspicious: 'vy', malicious: 'vr' },
    cap = s => s[0].toUpperCase() + s.slice(1);
  const safe = (n, f) => {
    try {
      return f();
    } catch (e) {
      console.warn(n, e);
    }
  };
  gsap.registerPlugin(ScrollTrigger);
  const seen = (els, cb, o = {}) => {
    const io = new IntersectionObserver(es => es.forEach(e => cb(e.target, e.isIntersecting, io)), o);
    els.forEach(e => io.observe(e));
  };

  // ── scanner
  const S = [
    ['KYC text', 'Dear customer, your account will be blocked today. Update KYC now: hxxps://mybank.co.in.kyc-now[.]example/otp'],
    ['Parcel fee', 'Delivery failed. Pay ₹25 today only to release your parcel: hxxp://parcel-fee[.]example/pay'],
    ['Hindi text', 'आपका बिजली खाता आज बंद हो जाएगा। तुरंत ओटीपी भेजें।'],
    ['Just a link', 'https://support@203.0.113.7:8080/login'],
    ['A real OTP', 'Your OTP for login is 482910. Do not share it with anyone.'],
    ['From a friend', 'Dinner at 8? Table is booked under Asha.'],
  ];
  const msg = $('#msg'),
    hl = $('#hl'),
    out = $('#out'),
    lab = $('.lab');
  let shown = 0;
  $('#ticks').innerHTML = Array.from({ length: 41 }, (_, i) => {
    const a = Math.PI * (1 - i / 40),
      r = i % 10 ? 122 : 112;
    return `<line x1="${150 + Math.cos(a) * r}" y1="${156 - Math.sin(a) * r}" x2="${150 + Math.cos(a) * 138}" y2="${156 - Math.sin(a) * 138}"/>`;
  }).join('');
  const ticks = $$('#ticks line');
  function scan(quiet) {
    const r = FSRules.check(msg.value);
    let h = '',
      at = 0,
      n = 0;
    r.marks.forEach(m => {
      if (m.i < at) return;
      h +=
        esc(msg.value.slice(at, m.i)) +
        `<mark class="${m.k === 'link' ? 'link' : ''}" style="--i:${n++}">${esc(msg.value.slice(m.i, m.i + m.n))}</mark>`;
      at = m.i + m.n;
    });
    hl.innerHTML = h + esc(msg.value.slice(at)) + '\n';
    out.dataset.v = r.verdict;
    $('#needle').style.setProperty('--a', r.risk);
    ticks.forEach((t, i) => t.classList.toggle('on', (i / 40) * 100 <= r.risk));
    $('#ver').textContent = msg.value.trim() ? cap(r.verdict) : 'Waiting';
    const o = { v: shown };
    shown = r.risk;
    if (calm || quiet) $('#risk').textContent = r.risk;
    else
      gsap.to(o, {
        v: r.risk,
        duration: 0.8,
        onUpdate: () => {
          $('#risk').textContent = Math.round(o.v);
        },
      });
    $('#why').innerHTML = r.signals.length
      ? r.signals
          .slice(0, 5)
          .map((s, i) => `<li style="--i:${i}"><b>${esc(s.label)}</b>${esc(s.why)}</li>`)
          .join('')
      : `<li>${msg.value.trim() ? 'No warning signs in the wording or the link. The live checks would still open any link before calling it safe.' : 'Paste a message or a link to score it.'}</li>`;
    $('#cut').innerHTML = r.links
      .slice(0, 1)
      .flatMap(l => l.parts)
      .map(([t, c, w], i) => `<div class="${c}" style="--i:${i}"><b>${esc(t)}</b><span>${w}</span></div>`)
      .join('');
    if (!quiet) {
      if (msg.value) dispatchEvent(new CustomEvent('ft:verdict', { detail: r.verdict }));
      lab.classList.remove('busy');
      void lab.offsetWidth;
      lab.classList.add('busy');
    }
  }
  const load = t => {
    msg.value = t;
    $$('#chips button').forEach((b, i) => b.setAttribute('aria-pressed', S[i][1] === t));
    scan();
    msg.scrollTop = 0;
  };
  $('#chips').innerHTML = S.map(([n]) => `<button type="button" aria-pressed="false">${n}</button>`).join('');
  $$('#chips button').forEach((b, i) => b.addEventListener('click', () => load(S[i][1])));
  let wait;
  msg.addEventListener('input', () => {
    hl.textContent = '';
    $$('#chips button').forEach(b => b.setAttribute('aria-pressed', 'false'));
    clearTimeout(wait);
    wait = setTimeout(() => scan(true), 250);
  });
  msg.addEventListener('scroll', () => {
    hl.scrollTop = msg.scrollTop;
  });
  $('#scan').addEventListener('click', () => scan());
  $('#clear').addEventListener('click', () => {
    load('');
    msg.focus();
  });
  load(S[0][1]);
  // ── drawings and lists
  $('#cgrid').innerHTML = FTArt.cov
    .map(([k, t, p]) => `<div class="cell">${FTArt.icons[k]}<h3>${t}</h3><p>${p}</p></div>`)
    .join('');
  $$('.cell').forEach(c =>
    ['pointerenter', 'pointerleave'].forEach(n =>
      c.addEventListener(n, e => {
        const r = c.getBoundingClientRect();
        c.style.setProperty('--mx', e.clientX - r.left + 'px');
        c.style.setProperty('--my', e.clientY - r.top + 'px');
      }),
    ),
  );
  const F = ['#FFC247', '#FF4B14', '#8f9cff', '#FFC247', '#8f9cff', '#FF4B14', '#8f9cff', '#FFC247'];
  $('#rail').innerHTML = FTArt.life
    .map(([t, m, a], i) => {
      const r = FSRules.check(m);
      return `<button type="button" class="lcard" style="--c:${F[i]}"><span class="pic">${a}</span><span class="tx"><strong>${t}</strong><q>${esc(m)}</q><em class="${V[r.verdict]}">${r.risk} ${r.verdict}</em></span></button>`;
    })
    .join('');
  $$('.lcard').forEach((c, i) =>
    c.addEventListener('click', () => {
      load(FTArt.life[i][1]);
      go($('#try'));
    }),
  );
  const rail = $('#rail'),
    by = d => rail.scrollBy({ left: d * 448, behavior: calm ? 'auto' : 'smooth' });
  $('#lp').addEventListener('click', () => by(-1));
  $('#ln').addEventListener('click', () => by(1));
  rail.addEventListener('keydown', e => {
    if (e.target === rail && /Arrow(Left|Right)/.test(e.key)) {
      e.preventDefault();
      by(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  const ST = ['Address', 'DNS', 'Redirects', 'TLS', 'Registry', 'Page'],
    RW = [
      [
        'Account will be blocked today, with a KYC link',
        'SMS',
        'malicious',
        [2, 41, 380, 160, 520, 610],
        'gyrrrr',
        'Two-day-old domain asking for an OTP.',
      ],
      [
        'Electricity notice asking to install a support app',
        'Gmail',
        'malicious',
        [2, 33, 90, 140, 480, 350],
        'yggyrr',
        'The page pushes a remote-control app.',
      ],
      [
        'Parcel fee of ₹25',
        'SMS',
        'suspicious',
        [1, 52, 210, 130, 610, 300],
        'ygygyy',
        'New domain, and a card form for a tiny fee.',
      ],
      [
        'Newsletter link, sender and certificate match',
        'Manual',
        'legit',
        [1, 18, 40, 95, 260, 180],
        'gggggg',
        'Old domain, valid certificate, nothing asked for.',
      ],
      [
        'Display name claims a bank it does not own',
        'Gmail',
        'malicious',
        [2, 64, 300, 150, 440, 520],
        'rygyrr',
        'The brand on the page is not the owner of the domain.',
      ],
      [
        'Short link that crosses three domains',
        'Manual',
        'suspicious',
        [1, 29, 720, 120, 390, 240],
        'ggrgyg',
        'Three owners between the tap and the page.',
      ],
    ];
  $('#rows').innerHTML = RW.map(
    r => `<li><button type="button"><span>${r[0]}<small>${r[1]}</small></span><em class="${V[r[2]]}">${r[2]}</em></button></li>`,
  ).join('');
  const rows = $$('#rows button'),
    pick = i => {
      const r = RW[i];
      if (rows[i].getAttribute('aria-pressed') === 'true') return;
      rows.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
      const tot = r[3].reduce((a, b) => a + b);
      let at = 0;
      $('#tt').textContent = `${(tot / 1000).toFixed(1)} seconds, start to verdict`;
      $('#tn').textContent = r[5];
      $('#bars').innerHTML = r[3]
        .map((m, k) => {
          const l = (at / tot) * 82,
            w = Math.max(1, (m / tot) * 82);
          at += m;
          return `<div class="tb"><span>${ST[k]}</span><i style="--l:${l}%;--w:${w}%;--i:${k};--c:${{ g: '#3DD68C', y: '#FFC247', r: '#FF4B14' }[r[4][k]]}"><u></u><s style="${l > 55 ? `right:${100 - l + 1}%` : `left:${l + w + 1}%`}">${m} ms</s></i></div>`;
        })
        .join('');
    };
  rows.forEach((b, i) => ['pointerenter', 'focus', 'click'].forEach(e => b.addEventListener(e, () => pick(i))));
  pick(0);

  // ── x-ray lens
  const X = [
    [
      'Dear customer, your account will be [blocked today|0]. Update KYC now: [mybank.co.in|1].[kyc-now.example|2]',
      ['A deadline, so you act before you think', 'A bank’s name, used only as a prefix', 'The real owner: a two-day-old domain'],
    ],
    [
      'Delivery failed. [Pay ₹25|0] to release your parcel: [hxxp|1]://[parcel-fee.example|2]',
      ['A small fee, so it feels harmless', 'No encryption on a payment page', 'Not the courier’s own domain'],
    ],
    [
      'Your [electricity will be cut|0] tonight. [Install the support app|1] and [call our officer|2].',
      [
        'A threat that sounds official',
        'A remote-control app hands over your screen',
        'A private number in place of the utility’s own',
      ],
    ],
  ];
  const lens = $('#lens');
  let lx = 0.62,
    ly = 0.5,
    tx = 0.62,
    ty = 0.5,
    hold = 0,
    lon = false;
  const xray = i => {
    const h = X[i][0].replace(
      /\[([^|\]]+)\|(\d)\]/g,
      (_, t, k) => `<mark class="${k === '2' ? 'r' : ''}" data-k="${k}">${esc(t)}</mark>`,
    );
    $('#xp').innerHTML = $('#xq').innerHTML = `<p>${h}</p>`;
    $$('.tabs button').forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    $('#clues').innerHTML = X[i][1].map(c => `<li><button type="button">${c}</button></li>`).join('');
    $$('#clues button').forEach((b, k) => ['pointerenter', 'focus', 'click'].forEach(e => b.addEventListener(e, () => aimAt(k))));
  };
  const put = () => {
    lens.style.setProperty('--x', lx * 100 + '%');
    lens.style.setProperty('--y', ly * 100 + '%');
  };
  const aimAt = k => {
    const m = $(`#xp [data-k="${k}"]`)?.getClientRects()[0],
      r = lens.getBoundingClientRect();
    if (!m) return;
    tx = (m.left + m.width / 2 - r.left) / r.width;
    ty = (m.top + m.height / 2 - r.top) / r.height;
    hold = performance.now() + 4000;
    if (calm) {
      lx = tx;
      ly = ty;
      put();
    }
  };
  $$('.tabs button').forEach((b, i) =>
    b.addEventListener('click', () => {
      xray(i);
      aimAt(0);
    }),
  );
  xray(0);
  lens.addEventListener('pointermove', e => {
    const r = lens.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width;
    ty = (e.clientY - r.top) / r.height;
    hold = performance.now() + 2500;
    if (calm) {
      lx = tx;
      ly = ty;
      put();
    }
  });
  const lt = ms => {
    if (ms > hold) {
      tx = 0.5 + Math.cos(ms / 2600) * 0.32;
      ty = 0.5 + Math.sin(ms / 1500) * 0.2;
    }
    lx += (tx - lx) * 0.12;
    ly += (ty - ly) * 0.12;
    put();
    if (lon) requestAnimationFrame(lt);
  };
  put();
  if (!calm)
    seen([lens], (_, v) => {
      const w = lon;
      lon = v;
      if (v && !w) requestAnimationFrame(lt);
    });

  // ── canvases
  safe('sorter', () =>
    FTSorter(
      $('#sorter'),
      (N, b) => {
        N.forEach((n, i) => {
          $('#n' + i).textContent = n;
        });
        const l = $$('.bins li')[b];
        l.classList.remove('hit');
        void l.offsetWidth;
        l.classList.add('hit');
      },
      calm,
    ),
  );
  safe('wordmark', () => FSScenes.wordmark($('#mark'), 'FRAUDSHIELD', { calm }));
  let globe = safe('globe', () => FSGlobe.create($('#globe'), { calm }));
  if (!globe) {
    const c = document.createElement('canvas');
    c.className = 'flat';
    $('#globe').append(c);
    safe('map', () =>
      FSGlobe.flat(c, { color: '#5b63d8', calm, marks: FSGlobe.PLACES.map(([, a, b], i) => [a, b, i % 4 === 0]) }),
    );
  }
  const sec = $('#checks'),
    li = $$('#stl li'),
    stack = calm ? null : safe('stack', () => FTStack.create($('#gl')));
  if (!stack) {
    sec.classList.add('flat');
    li.slice(0, 6).forEach((l, i) => {
      const c = document.createElement('canvas');
      c.width = FTStack.W;
      c.height = FTStack.H;
      l.prepend(c);
      const d = () => FTStack.draw[i](c.getContext('2d'), 3);
      d();
      document.fonts?.ready.then(d);
    });
  } else {
    let cur = -9;
    ScrollTrigger.create({
      trigger: sec,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: s => {
        const p = s.progress,
          q = ((p - 0.2) / 0.7) * 6,
          i = q < -0.05 ? -1 : p > 0.925 ? 6 : Math.min(5, Math.floor(q + 0.05));
        stack.set(p);
        if (i === cur) return;
        cur = i;
        $('.st-intro').classList.toggle('off', i >= 0);
        li.forEach((l, k) => {
          l.classList.toggle('on', k === i);
          l.classList.toggle('past', k < i && k !== i);
        });
        const r = i < 0 ? 0 : +li[i].dataset.r;
        $('.st-risk').classList.toggle('on', i >= 0);
        $('.st-risk').style.setProperty('--r', r / 100);
        const o = { v: +$('#strisk').textContent };
        gsap.to(o, {
          v: r,
          duration: 0.6,
          onUpdate: () => {
            $('#strisk').textContent = Math.round(o.v);
          },
        });
      },
    });
  }

  // ── text
  const FL = [
    ['SMS', 'Your parcel is held. Pay ₹25'],
    ['Email', 'Verify within 2 hours'],
    ['Link', 'mybank.co.in.kyc-now[.]example'],
    ['SMS', 'You won! Share OTP to claim'],
  ];
  let fi = 0,
    fc = 0;
  const feed = $('#feed'),
    type = () => {
      const [k, t] = FL[fi];
      $('#feed-tag').textContent = k;
      feed.textContent = t.slice(0, fc);
      fc++;
      if (fc > t.length + 34) {
        fc = 0;
        fi = (fi + 1) % FL.length;
      }
    };
  if (calm) feed.textContent = FL[0][1];
  else setInterval(type, 46);
  const fill = $('#fillin');
  fill.innerHTML = fill.textContent
    .split(' ')
    .map(w => `<span>${esc(w)}</span>`)
    .join(' ');
  ['KYC update', 'Parcel fee', 'Lottery win', 'Refund link', 'Job offer']
    .concat('|', 'OTP request', 'Digital arrest', 'Power cut', 'UPI collect', 'Loan approval')
    .join('~')
    .split('~|~')
    .forEach((r, i) => {
      const s = r
        .split('~')
        .map(w => `<span>${w}</span>`)
        .join('');
      $('#run' + (i + 1)).innerHTML = s + s + s + s;
    });
  const lenis = !calm && innerWidth > 820 && window.Lenis ? new Lenis({ syncTouch: false }) : null;
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  function go(el) {
    const far = Math.abs(el.getBoundingClientRect().top) > innerHeight * 3;
    if (far && !calm && FTPage.wipe) {
      FTPage.wipe(el, () => {
        const y = el.getBoundingClientRect().top + scrollY - 60;
        lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y);
      });
      return;
    }
    lenis ? lenis.scrollTo(el, { offset: -60 }) : el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  }
  const top = $('.top'),
    burger = $('#burger'),
    menu = v => {
      top.classList.toggle('open', v);
      burger.setAttribute('aria-expanded', v);
    };
  $$('a[href^="#"]:not([href="#"])').forEach(a =>
    a.addEventListener('click', e => {
      const t = $(a.getAttribute('href'));
      if (!t) return;
      e.preventDefault();
      menu(false);
      go(t);
      t.setAttribute('tabindex', '-1');
      t.focus({ preventScroll: true });
    }),
  );
  burger.addEventListener('click', () => menu(!top.classList.contains('open')));
  addEventListener('keydown', e => e.key === 'Escape' && menu(false));

  window.FTPage = { go, load, calm };
  // ── header follows the section under it
  let last = 0;
  const secs = $$('main > section'),
    links = $$('#nav a');
  const bar = () => {
    const y = scrollY,
      m = root.scrollHeight - innerHeight;
    top.style.setProperty('--sp', m > 0 ? y / m : 0);
    if (Math.abs(y - last) > 6) {
      top.classList.toggle('away', y > last && y > innerHeight && !top.classList.contains('open'));
      last = y;
    }
    const s = secs.filter(e => e.getBoundingClientRect().top <= 40).at(-1),
      dk = s ? 'dark' in s.dataset && !(s.id === 'top' && y > innerHeight * 1.02) : true;
    top.classList.toggle('dark', dk);
    top.classList.toggle('stuck', y > innerHeight * 0.2 && s?.id !== 'top');
    if (s && dk) top.style.setProperty('--bgc', getComputedStyle(s).backgroundColor);
    links.forEach(a => a.classList.toggle('on', a.hash === '#' + s?.id));
  };
  addEventListener('scroll', bar, { passive: true });
  addEventListener('resize', bar);
  bar();
  seen($$('.sc,.cell,.lcard'), (e, v) => e.classList.toggle('in', v));

  if (!calm) {
    // hero
    const inner = $$('.hx .mask>span'),
      rest = [$('.hx-lead'), $('.hx .row')];
    gsap.delayedCall(wait0, () => globe?.enter());
    gsap.from(inner, {
      yPercent: 115,
      duration: 1.1,
      ease: 'power3.out',
      stagger: 0.09,
      delay: wait0 + 0.1,
      onComplete: () => {
        gsap.set(inner, { clearProps: 'transform' });
        letters();
      },
    });
    gsap.from(rest, { opacity: 0, y: 24, duration: 0.9, stagger: 0.1, delay: wait0 + 0.6, clearProps: 'all' });
    gsap
      .timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: '.hx', start: 'top top', end: 'bottom bottom', scrub: true },
      })
      .to('.hx-copy', { y: () => -innerHeight * 0.5, duration: 0.3 }, 0.05)
      .fromTo('.hx-copy', { opacity: 1 }, { opacity: 0, duration: 0.16, immediateRender: false }, 0.14)
      .to('.hx-feed', { opacity: 0, duration: 0.1 }, 0.05)
      .fromTo('.hx-dome', { y: () => innerHeight }, { y: () => -innerHeight * 1.7, duration: 0.92 }, 0.08);
    if (globe)
      ScrollTrigger.create({
        trigger: '.hx',
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: s => globe.dim(1 - Math.min(1, Math.max(0, (s.progress - 0.1) / 0.42))),
      });
    // hero letters go thin around the pointer
    function letters() {
      if (!hover) return;
      inner.forEach(s => {
        s.setAttribute('aria-hidden', 'true');
        s.innerHTML = [...s.textContent].map(c => (c === ' ' ? ' ' : `<b>${c}</b>`)).join('');
      });
      $('.hx h1').setAttribute('aria-label', 'Check every link before you tap it');
      const b = $$('.hx h1 b');
      $('.hx-stage').addEventListener(
        'pointermove',
        e => {
          if (scrollY > innerHeight * 0.3) return;
          b.forEach(c => {
            const r = c.getBoundingClientRect(),
              d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
            c.style.fontWeight = Math.round(700 - 480 * Math.max(0, 1 - d / 260));
          });
        },
        { passive: true },
      );
    }
    // statement fills word by word
    const ws = $$('#fillin span');
    ScrollTrigger.create({
      trigger: fill,
      start: 'top 82%',
      end: 'bottom 45%',
      onUpdate: s => ws.forEach((w, i) => w.style.setProperty('--k', Math.max(0, Math.min(1, s.progress * (ws.length + 4) - i)))),
    });
    // headings arrive letter by letter
    $$('[data-type]').forEach(h => {
      let i = 0;
      const t = h.textContent;
      h.setAttribute('aria-label', t);
      h.innerHTML = t
        .split(' ')
        .map(
          w =>
            `<span class="wd" aria-hidden="true">${[...w].map(c => `<span class="ch" style="--i:${i++}">${esc(c)}</span>`).join('')}</span>`,
        )
        .join(' ');
    });
    seen(
      $$('[data-type]'),
      (e, v, io) => {
        if (v) {
          e.classList.add('go');
          io.unobserve(e);
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    $$('[data-count]').forEach(d => {
      const o = { v: +d.dataset.count ? 0 : 9 };
      ScrollTrigger.create({
        trigger: d,
        start: 'top 92%',
        once: true,
        onEnter: () =>
          gsap.to(o, {
            v: +d.dataset.count,
            duration: 1.3,
            ease: 'power2.out',
            onUpdate: () => {
              d.textContent = Math.round(o.v);
            },
          }),
      });
    });
    // marquee: drifts by itself, scroll pushes it
    const r1 = $('#run1'),
      r2 = $('#run2');
    let mx = 0,
      ron = false;
    seen([$('.run')], (_, v) => {
      ron = v;
    });
    let ly0 = scrollY;
    gsap.ticker.add((_, dt) => {
      const v = scrollY - ly0;
      ly0 = scrollY;
      if (!ron) return;
      mx += dt * 0.05 + Math.abs(v) * 0.6;
      const a = r1.scrollWidth / 4,
        b = r2.scrollWidth / 4;
      r1.style.setProperty('--x', -(mx % a) + 'px');
      r2.style.setProperty('--x', (mx % b) - b + 'px');
    });
    gsap.utils
      .toArray('.sc')
      .slice(0, -1)
      .forEach(c =>
        gsap.to(c.children, {
          scale: 0.93,
          opacity: 0.5,
          ease: 'none',
          scrollTrigger: { trigger: c.nextElementSibling, start: 'top 85%', end: 'top 90px', scrub: true },
        }),
      );
    // brackets lock onto whatever can be pressed
    if (hover) {
      const aim = $('#aim'),
        qx = gsap.quickTo(aim, 'x', { duration: 0.22, ease: 'power3' }),
        qy = gsap.quickTo(aim, 'y', { duration: 0.22, ease: 'power3' });
      let lock = null;
      const track = e => {
        aim.style.opacity = e.target.closest?.('textarea,#lens') ? 0 : 1;
        const t = e.target.closest?.('a,button,summary,.cell');
        if (t) {
          const r = t.getBoundingClientRect();
          aim.style.setProperty('--w', r.width + 14 + 'px');
          aim.style.setProperty('--h', r.height + 14 + 'px');
          qx(r.left - 7);
          qy(r.top - 7);
          lock = t;
        } else {
          if (lock) {
            aim.style.setProperty('--w', '34px');
            aim.style.setProperty('--h', '34px');
            lock = null;
          }
          qx(e.clientX - 17);
          qy(e.clientY - 17);
        }
      };
      addEventListener('pointermove', track, { passive: true });
      document.addEventListener('pointerleave', () => {
        aim.style.opacity = 0;
      });
      addEventListener(
        'scroll',
        () => {
          if (lock) {
            aim.style.opacity = 0;
          }
        },
        { passive: true },
      );
    }
    addEventListener('load', () => ScrollTrigger.refresh());
  }
}
