// ft-fx.js : the second layer. Loader, sound, page wipe, compare slider, swipe quiz, data board and pointer effects.
// Runs after ft-page.js and uses window.FTPage = { go, load, calm }.
{
  const $ = (s, r = document) => r.querySelector(s),
    $$ = (s, r = document) => [...r.querySelectorAll(s)],
    root = document.documentElement,
    { calm } = FTPref,
    hover = matchMedia('(hover: hover)').matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const el = (tag, cls, html = '') => {
    const e = document.createElement(tag);
    e.className = cls;
    e.innerHTML = html;
    return e;
  };
  const visible = (e, cb, o = {}) => {
    const io = new IntersectionObserver(([x]) => cb(x.isIntersecting), o);
    io.observe(e);
    return io;
  };
  const once = (e, cb) => {
    const io = visible(
      e,
      v => {
        if (v) {
          io.disconnect();
          cb();
        }
      },
      { rootMargin: '0px 0px -15% 0px' },
    );
  };

  // ── loader: the F comes together from its three parts, counts up, then opens in a circle
  if (FTPref.loading) {
    const ld = el(
      'div',
      'ld',
      '<svg viewBox="28 26 57 57"><path fill="currentColor" d="M29 33A6 6 0 0 1 41 33V76A6 6 0 0 1 29 76Z"/><path fill="currentColor" d="M50.8 27L79.2 27L79.9 27.1L80.5 27.2L81 27.4L81.7 27.8L82.2 28.2L82.6 28.6L83.2 29.3L83.5 29.9L83.7 30.4L83.9 31L83.9 31.6L84 46.2L83.9 46.7L83.7 47.5L83.5 48L83.1 48.7L82.8 49.2L82.3 49.6L81.9 50L81.4 50.3L80.9 50.6L80.3 50.8L79.7 50.9L79.2 51L50.8 51L50 50.9L49.4 50.7L48.9 50.5L48.2 50.1L47.7 49.8L47.3 49.3L46.7 48.6L46.4 48L46.2 47.5L46 46.5L46 46L46 32L46 31.4L46.2 30.4L46.5 29.7L47 28.9L47.6 28.3L48.2 27.8L49 27.3L49.8 27.1ZM49.7 34.7L63.7 44.7L64.3 44.9L64.7 45L65.1 45.1L65.6 44.9L66.2 44.7L80.2 34.7L80.5 34.4L80.8 33.9L81 33.5L81.1 32.9L81 32.5L80.8 31.9L80.4 31.4L80.1 31.2L79.7 31L79.1 30.9L78.7 30.9L78.1 31L77.7 31.2L65 40.4L52.2 31.2L51.6 31L51 30.9L50.6 30.9L50.2 31L49.8 31.2L49.5 31.4L49.2 31.7L49 32.1L48.9 32.5L48.9 32.9L48.9 33.5L49.1 33.9L49.3 34.2Z"/><path class="nb" fill="#F5B544" d="M51 56H70A5.5 5.5 0 0 1 75.5 61.5V68.5A5.5 5.5 0 0 1 70 74H60L52.6 80.6A1.400 1.400 0 0 1 50.300 79.5V74A5 5 0 0 1 46 69V61A5 5 0 0 1 51 56Z"/></svg><b>0</b><pre></pre>',
    );
    ld.setAttribute('aria-hidden', 'true');
    document.body.append(ld);
    root.classList.remove('loading');
    const n = $('b', ld),
      pre = $('pre', ld),
      o = { v: 0 },
      hex = () =>
        Array.from({ length: 5 }, () =>
          Array.from({ length: 8 }, () => ((Math.random() * 256) | 0).toString(16).padStart(2, '0')).join(' '),
        ).join('\n');
    gsap
      .timeline({ onComplete: () => ld.remove() })
      .to(o, {
        v: 100,
        duration: 1.05,
        ease: 'power2.inOut',
        onUpdate: () => {
          n.textContent = Math.round(o.v);
          pre.textContent = hex();
          ld.style.setProperty('--p', o.v / 100);
        },
      })
      .to(ld, { '--r': Math.hypot(innerWidth, innerHeight) / 2 + 10 + 'px', duration: 0.9, ease: 'circ.inOut' }, '+=.08')
      .to([n, pre], { opacity: 0, duration: 0.25 }, '<');
  }

  // ── sound: off until asked for. Every sound is made here, there are no audio files.
  let ac = null,
    loud = false;
  const sb = $('#snd'),
    mb = $('#mot');
  const beep = (f, len = 0.06, type = 'square', vol = 0.035, to = f) => {
    if (!loud || !ac) return;
    const t = ac.currentTime,
      o = ac.createOscillator(),
      g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + len);
  };
  const tune = {
    legit: () => {
      beep(660, 0.09, 'sine', 0.08);
      setTimeout(() => beep(990, 0.16, 'sine', 0.08), 90);
    },
    suspicious: () => {
      beep(520, 0.1, 'triangle', 0.08);
      setTimeout(() => beep(520, 0.1, 'triangle', 0.08), 150);
    },
    malicious: () => {
      beep(240, 0.16, 'sawtooth', 0.06, 160);
      setTimeout(() => beep(240, 0.22, 'sawtooth', 0.06, 120), 190);
    },
  };
  sb.addEventListener('click', () => {
    loud = !loud;
    if (loud) {
      ac ??= new (window.AudioContext || window.webkitAudioContext)();
      ac.resume();
      setTimeout(tune.legit, 60);
    }
    sb.setAttribute('aria-pressed', loud);
    toast(loud ? 'Sound is on' : 'Sound is off');
  });
  addEventListener('ft:verdict', e => tune[e.detail]?.());
  if (hover)
    document.addEventListener('pointerover', e => {
      const t = e.target.closest?.('a,button');
      if (t && !t.contains(e.relatedTarget)) beep(1500, 0.025, 'square', 0.012);
    });
  mb.setAttribute('aria-pressed', !calm);
  mb.addEventListener('click', () => {
    try {
      localStorage.setItem('fs-motion', calm ? 'on' : 'off');
    } catch {
      toast('This browser blocks saved settings');
      return;
    }
    location.reload();
  });

  // ── toast and copy
  const tray = el('div', 'tray');
  tray.setAttribute('role', 'status');
  document.body.append(tray);
  function toast(t) {
    const e = el('p', 'toast');
    e.textContent = t;
    tray.replaceChildren(e);
    setTimeout(() => e.classList.add('bye'), 1900);
    setTimeout(() => e.remove(), 2400);
  }
  $('#copy').addEventListener('click', async () => {
    const s = `FraudShield text check: ${$('#risk').textContent}/100, ${$('#ver').textContent}. ${$$('#why b')
      .map(b => b.textContent)
      .join('; ')}`;
    try {
      await navigator.clipboard.writeText(s);
      $('#copy').classList.add('done');
      setTimeout(() => $('#copy').classList.remove('done'), 1400);
      toast('Result copied');
    } catch {
      toast('Copying is blocked in this browser');
    }
  });

  // ── page wipe for long jumps, so nobody scrolls through six screens to reach the FAQ
  FTPage.wipe = (target, jump) => {
    const w = el('div', 'wipe', '<i></i>'.repeat(6));
    document.body.append(w);
    gsap
      .timeline({ onComplete: () => w.remove() })
      .fromTo(
        w.children,
        { scaleY: 0 },
        { scaleY: 1, transformOrigin: 'bottom', duration: 0.42, ease: 'expo.inOut', stagger: 0.045 },
      )
      .add(jump)
      .to(w.children, { scaleY: 0, transformOrigin: 'top', duration: 0.5, ease: 'expo.inOut', stagger: 0.045 }, '+=.08');
  };

  // ── text decode, used when a check or a trace comes up
  const GL = '01<>/\\[]{}#%&=+*';
  const scramble = e => {
    if (calm || e.dataset.busy) return;
    const s = (e.dataset.s ??= e.textContent);
    let k = 0;
    e.dataset.busy = 1;
    const id = setInterval(() => {
      e.textContent = [...s].map((c, i) => (c === ' ' || i < k ? c : GL[(Math.random() * GL.length) | 0])).join('');
      k += 0.7;
      if (k > s.length) {
        clearInterval(id);
        e.textContent = s;
        delete e.dataset.busy;
      }
    }, 24);
  };
  $$('#stl li').forEach(l => {
    const h = $('h3', l);
    let was = false;
    new MutationObserver(() => {
      const on = l.classList.contains('on');
      if (on && !was) {
        scramble(h);
        beep(420, 0.05, 'square', 0.02, 900);
      }
      was = on;
    }).observe(l, { attributes: true, attributeFilter: ['class'] });
  });
  if (hover) $$('#nav a, .ft nav a').forEach(a => a.addEventListener('pointerenter', () => scramble(a)));

  // ── two pages, one copy: drag the divider
  const cmp = $('#cmp'),
    cr = $('#cmpr'),
    setCmp = v => cmp.style.setProperty('--c', v + '%');
  cr.addEventListener('input', () => {
    cmp.dataset.used = 1;
    setCmp(cr.value);
  });
  setCmp(cr.value);
  if (!calm)
    once(cmp, () => {
      const o = { v: 50 };
      gsap
        .timeline()
        .to(o, { v: 14, duration: 1.1, ease: 'power2.inOut', delay: 0.3 })
        .to(o, { v: 86, duration: 1.5, ease: 'power2.inOut' })
        .to(o, { v: 50, duration: 0.9, ease: 'elastic.out(1,.6)' })
        .eventCallback('onUpdate', () => {
          if (!cmp.dataset.used) {
            cr.value = o.v;
            setCmp(o.v);
          }
        });
    });
  if (!calm) {
    let left = 299;
    setInterval(() => {
      left = left ? left - 1 : 299;
      $('#cd').textContent = `0${(left / 60) | 0}:${String(left % 60).padStart(2, '0')}`;
    }, 1000);
  }

  // ── coverage filter: cells glide to their new places
  const TY = [['All'], ['Links', 0, 1, 2, 3, 4, 10], ['Email', 1, 6, 7, 8], ['Pages', 5, 11], ['Phone', 9, 10]],
    cells = $$('.cell');
  $('#filt').innerHTML = TY.map(
    ([n], i) => `<button type="button" aria-pressed="${!i}">${n}<sup>${i ? TY[i].length - 1 : cells.length}</sup></button>`,
  ).join('');
  $$('#filt button').forEach((b, i) =>
    b.addEventListener('click', () => {
      const was = cells.map(c => (c.hidden ? null : c.getBoundingClientRect()));
      $$('#filt button').forEach((o, k) => o.setAttribute('aria-pressed', k === i));
      cells.forEach((c, k) => {
        c.hidden = i > 0 && !TY[i].slice(1).includes(k);
      });
      if (!calm)
        cells.forEach((c, k) => {
          if (c.hidden) return;
          const n = c.getBoundingClientRect(),
            o = was[k];
          c.animate(
            o
              ? [{ transform: `translate(${o.left - n.left}px,${o.top - n.top}px)` }, { transform: 'none' }]
              : [
                  { opacity: 0, transform: 'scale(.8)' },
                  { opacity: 1, transform: 'none' },
                ],
            { duration: 620, easing: 'cubic-bezier(.22,1,.36,1)' },
          );
        });
      window.ScrollTrigger?.refresh();
    }),
  );

  // ── quiz: swipe or press. Springs back if you let go early.
  const Q = [
    [
      'VM-PARCEL',
      'Your parcel is held. Pay ₹25 today to release it: hxxp://parcel-fee[.]example',
      1,
      'A tiny fee gets your card number. The link is not the courier’s site.',
    ],
    [
      'AX-LOGIN',
      'Your OTP for login is 482910. Do not share it with anyone.',
      0,
      'It asks for nothing and has no link. Keep the code to yourself.',
    ],
    [
      'Income Tax Dept',
      'Refund of ₹15,490 approved. Enter card number today only: hxxps://refund-claim[.]example',
      1,
      'A refund never needs your card number, and the deadline is pressure.',
    ],
    [
      'CityCab',
      'Your cab is arriving. White car, number ends 4471.',
      0,
      'It matches something you booked, and asks for nothing.',
    ],
    [
      'Cyber Cell',
      'You are under digital arrest. Stay on this video call, tell no one and pay the fine.',
      1,
      'Police do not arrest anyone over a video call or take fines there.',
    ],
    [
      'Spice Garden',
      'Table for 4 confirmed, Saturday 8 pm. See you soon!',
      0,
      'A plain confirmation, with no link and no payment.',
    ],
  ];
  const deck = $('#deck'),
    say = $('#qsay');
  let qi = 0,
    good = 0,
    lock = false;
  const deal = () => {
    deck.innerHTML = Q.slice(qi, qi + 3)
      .map(
        ([f, t], i) =>
          `<div class="qc" style="--n:${i}"><b>${f}</b><p>${t}</p><em class="no">Scam</em><em class="yes">Safe</em></div>`,
      )
      .reverse()
      .join('');
    $('#qn').textContent = `${Math.min(qi + 1, Q.length)} of ${Q.length}`;
    $('#qbar').style.transform = `scaleX(${qi / Q.length})`;
    if (qi >= Q.length) {
      deck.innerHTML = `<div class="qc end" style="--n:0"><strong class="head">${good}/${Q.length}</strong><p>${good === Q.length ? 'Nothing got past you.' : 'Scams are built to look ordinary. Go again?'}</p><button type="button" class="btn fill" id="again">Play again</button></div>`;
      $('#again').addEventListener('click', () => {
        qi = good = 0;
        say.textContent = 'Swipe left for scam, right for safe.';
        deal();
      });
      if (good === Q.length) burst();
      return;
    }
    grab(deck.lastElementChild);
  };
  function answer(scam) {
    if (lock || qi >= Q.length) return;
    lock = true;
    const c = deck.lastElementChild,
      q = Q[qi],
      ok = !!q[2] === scam;
    good += ok;
    say.innerHTML = `<b>${ok ? 'Right.' : 'Not quite.'}</b> `;
    say.append(q[3]);
    say.dataset.ok = ok;
    tune[ok ? 'legit' : 'malicious']();
    if (ok) burst();
    c.style.setProperty('--yes', scam ? 0 : 1);
    c.style.setProperty('--no', scam ? 1 : 0);
    const next = () => {
      qi++;
      lock = false;
      deal();
    };
    if (calm) return next();
    if (!ok) c.classList.add('shake');
    gsap.to(c, {
      x: (scam ? -1 : 1) * innerWidth * 0.7,
      rotation: scam ? -24 : 24,
      duration: 0.55,
      delay: ok ? 0.12 : 0.5,
      ease: 'power2.in',
      onComplete: next,
    });
  }
  function grab(c) {
    let x0 = 0,
      dx = 0,
      down = false;
    c.addEventListener('pointerdown', e => {
      if (lock) return;
      down = true;
      x0 = e.clientX;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', e => {
      if (!down) return;
      dx = e.clientX - x0;
      gsap.set(c, { x: dx, rotation: dx / 18 });
      c.style.setProperty('--yes', clamp(dx / 110));
      c.style.setProperty('--no', clamp(-dx / 110));
    });
    const up = () => {
      if (!down) return;
      down = false;
      if (Math.abs(dx) > 110) answer(dx < 0);
      else {
        gsap.to(c, { x: 0, rotation: 0, duration: 0.8, ease: 'elastic.out(1,.5)' });
        c.style.setProperty('--yes', 0);
        c.style.setProperty('--no', 0);
      }
      dx = 0;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
  }
  $('#qno').addEventListener('click', () => answer(true));
  $('#qyes').addEventListener('click', () => answer(false));
  deck.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      answer(true);
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      answer(false);
    }
  });
  function burst() {
    if (calm) return;
    const r = deck.getBoundingClientRect(),
      C = ['#1A1AE6', '#FF4B14', '#0F1114', '#fff'];
    for (let i = 0; i < 34; i++) {
      const s = el('i', 'bit');
      s.style.background = C[i % 4];
      document.body.append(s);
      const a = Math.random() * 6.28,
        d = 120 + Math.random() * 240;
      gsap.fromTo(
        s,
        { x: r.left + r.width / 2, y: r.top + r.height / 2, scale: 1 },
        {
          x: '+=' + Math.cos(a) * d,
          y: '+=' + (Math.sin(a) * d - 60),
          rotation: Math.random() * 720,
          duration: 0.55,
          ease: 'power3.out',
        },
      );
      gsap.to(s, { y: '+=260', scale: 0, duration: 0.8, delay: 0.5, ease: 'power2.in', onComplete: () => s.remove() });
    }
  }
  deal();

  // ── data board. All numbers are samples and agree with each other: days add up to the total, and so do the verdicts.
  const DATA = {
      Week: { x: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], y: [31, 44, 28, 39, 52, 41, 27], v: [212, 31, 19] },
      Month: { x: ['Week 1', 'Week 2', 'Week 3', 'Week 4'], y: [238, 251, 274, 262], v: [832, 121, 72] },
    },
    COL = ['#3DD68C', '#FFC247', '#FF4B14'];
  const odo = $('#odo'),
    roll = n => {
      const s = String(n).padStart(4, '0');
      if (!odo.children.length)
        odo.innerHTML = [...s].map(() => `<span><i>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].join('<br>')}</i></span>`).join('');
      [...odo.children].forEach((c, i) => {
        c.style.setProperty('--d', s[i]);
        c.classList.toggle('lead', i < s.length - String(n).length);
      });
      odo.setAttribute('aria-label', n);
    };
  const board = k => {
    const D = DATA[k],
      W = 600,
      H = 220,
      max = Math.max(...D.y) * 1.15,
      P = D.y.map((v, i) => [20 + (i / (D.y.length - 1)) * (W - 40), H - 34 - (v / max) * (H - 60)]);
    let d = `M${P[0]}`;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1],
        b = P[i],
        m = (a[0] + b[0]) / 2;
      d += `C${m},${a[1]} ${m},${b[1]} ${b}`;
    }
    $('#area').innerHTML =
      `<path class="fillp" d="${d}L${P.at(-1)[0]},${H - 34}L${P[0][0]},${H - 34}Z"/><path class="ln" pathLength="1" d="${d}"/>` +
      P.map(
        (p, i) =>
          `<g class="pt" style="--i:${i}"><circle cx="${p[0]}" cy="${p[1]}" r="6"/><text x="${p[0]}" y="${p[1] - 14}" text-anchor="${i ? (i === P.length - 1 ? 'end' : 'middle') : 'start'}">${D.y[i]}</text><text class="ax" x="${p[0]}" y="${H - 8}" text-anchor="${i ? (i === P.length - 1 ? 'end' : 'middle') : 'start'}">${D.x[i]}</text></g>`,
      ).join('');
    const T = D.v.reduce((a, b) => a + b);
    let at = 0;
    $('#donut').innerHTML = D.v
      .map((v, i) => {
        const f = v / T,
          s = `<circle class="arc" style="--i:${i};stroke:${COL[i]}" cx="60" cy="60" r="46" pathLength="100" stroke-dasharray="${Math.max(0, f * 100 - 1.4)} 100" stroke-dashoffset="${-at * 100}"/>`;
        at += f;
        return s;
      })
      .join('');
    $('#legend').innerHTML = ['Legit', 'Suspicious', 'Malicious']
      .map((n, i) => `<li style="--c:${COL[i]}"><span>${n}</span><b>${D.v[i]}</b></li>`)
      .join('');
    roll(T);
    $$('#span button').forEach(b => b.setAttribute('aria-pressed', b.textContent === k));
  };
  $$('#span button').forEach(b => b.addEventListener('click', () => board(b.textContent)));
  board('Week');
  const HR = [1, 1, 3, 6, 5, 4, 6, 8, 5, 2];
  $('#heat').innerHTML =
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      .map(
        (d, r) =>
          `<span>${d}</span>` +
          HR.map((h, c) => `<i style="--k:${clamp((h + ((r * 5 + c * 3) % 4) - 1) / 10).toFixed(2)};--i:${r + c}"></i>`).join(''),
      )
      .join('') +
    '<span></span>' +
    ['6am', '', '10am', '', '2pm', '', '6pm', '', '10pm', ''].map(t => `<small>${t}</small>`).join('');

  // draggable map of one short link
  {
    const c = $('#net'),
      x = c.getContext('2d'),
      N = [
        ['tap', 0.5, 0.5, '#fff'],
        ['short link', 0.3, 0.28, '#8f9cff'],
        ['tracker', 0.72, 0.22, '#8f9cff'],
        ['ad page', 0.82, 0.66, '#FFC247'],
        ['new domain', 0.48, 0.8, '#FF4B14'],
        ['fake bank', 0.16, 0.72, '#FF4B14'],
      ],
      E = [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [0, 4],
      ];
    let w = 1,
      h = 1,
      on = false,
      held = null,
      P = null;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = w * d;
      c.height = h * d;
      x.setTransform(d, 0, 0, d, 0, 0);
      P = N.map(n => ({ x: n[1] * w, y: n[2] * h, vx: 0, vy: 0 }));
    };
    const draw = ms => {
      const t = ms / 1000;
      P.forEach((p, i) => {
        if (p === held) return;
        p.vx += (N[i][1] * w + Math.sin(t * 0.9 + i * 2) * 9 - p.x) * 0.012;
        p.vy += (N[i][2] * h + Math.cos(t * 0.7 + i) * 9 - p.y) * 0.012;
      });
      E.forEach(([a, b]) => {
        const A = P[a],
          B = P[b],
          dx = B.x - A.x,
          dy = B.y - A.y,
          L = Math.hypot(dx, dy) || 1,
          r = Math.hypot((N[a][1] - N[b][1]) * w, (N[a][2] - N[b][2]) * h),
          f = (L - r) * 0.006;
        if (A !== held) {
          A.vx += (dx / L) * f;
          A.vy += (dy / L) * f;
        }
        if (B !== held) {
          B.vx -= (dx / L) * f;
          B.vy -= (dy / L) * f;
        }
      });
      P.forEach(p => {
        if (p === held) return;
        p.vx *= 0.88;
        p.vy *= 0.88;
        p.x += p.vx;
        p.y += p.vy;
      });
      x.clearRect(0, 0, w, h);
      x.lineWidth = 2;
      E.slice(0, 5).forEach(([a, b], i) => {
        const A = P[a],
          B = P[b];
        x.strokeStyle = 'rgba(255,255,255,.35)';
        x.beginPath();
        x.moveTo(A.x, A.y);
        x.lineTo(B.x, B.y);
        x.stroke();
        const k = clamp(((t * 0.9) % 6) - i);
        if (k > 0 && k < 1) {
          x.fillStyle = '#FF4B14';
          x.fillRect(A.x + (B.x - A.x) * k - 5, A.y + (B.y - A.y) * k - 5, 10, 10);
        }
      });
      x.font = '500 14px "Instrument Sans", Arial';
      x.textAlign = 'center';
      P.forEach((p, i) => {
        x.fillStyle = N[i][3];
        x.beginPath();
        x.arc(p.x, p.y, i ? 11 : 15, 0, 7);
        x.fill();
        x.fillStyle = '#fff';
        x.fillText(N[i][0], clamp(p.x, 38, w - 38), p.y + 30);
      });
      if (on) requestAnimationFrame(draw);
    };
    size();
    draw(0);
    addEventListener('resize', () => {
      size();
      if (!on) draw(0);
    });
    if (!calm)
      visible(c, v => {
        const was = on;
        on = v;
        if (v && !was) requestAnimationFrame(draw);
      });
    c.addEventListener('pointerdown', e => {
      const r = c.getBoundingClientRect(),
        a = e.clientX - r.left,
        b = e.clientY - r.top;
      held = P.find(p => Math.hypot(p.x - a, p.y - b) < 34) || null;
      if (held) c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', e => {
      if (!held) return;
      const r = c.getBoundingClientRect();
      held.x = clamp(e.clientX - r.left, 14, w - 14);
      held.y = clamp(e.clientY - r.top, 14, h - 34);
      held.vx = held.vy = 0;
      if (calm) draw(0);
    });
    ['pointerup', 'pointercancel'].forEach(n =>
      c.addEventListener(n, () => {
        held = null;
      }),
    );
  }

  // ── a shield turning in plain characters
  {
    const pre = $('#ascii'),
      W = 46,
      H = 27,
      S = ' .:-=+*#%@';
    const inside = (x, y) => {
        const hw = y < 0.1 ? 0.8 - Math.max(0, -0.62 - y) * 1.9 : 0.8 * Math.sqrt(Math.max(0, 1 - ((y - 0.1) / 0.88) ** 2));
        return y > -0.95 && y < 0.98 && Math.abs(x) < hw && !(y < -0.62 && Math.abs(x) > (y + 0.95) * 2.5);
      },
      tick = (x, y) => {
        const s = (ax, ay, bx, by) => {
          const k = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
          return Math.hypot(x - ax - (bx - ax) * k, y - ay - (by - ay) * k);
        };
        return Math.min(s(-0.34, 0.02, -0.08, 0.28), s(-0.08, 0.28, 0.4, -0.28)) < 0.1;
      };
    const draw = a => {
      const c = Math.cos(a),
        s = Math.sin(a) * 0.16;
      let o = '';
      for (let r = 0; r < H; r++) {
        const y = ((r / (H - 1)) * 2 - 1) * 1.02;
        for (let q = 0; q < W; q++) {
          const X = ((q / (W - 1)) * 2 - 1) * 1.02;
          let ch = ' ';
          const cc = Math.abs(c) < 0.05 ? 0.05 : c,
            f = (X - s * Math.sign(cc)) / cc;
          if (inside(f, y)) ch = tick(f, y) ? ' ' : S[2 + Math.round(clamp(0.5 + 0.42 * Math.cos(a + f * 0.7) - y * 0.25) * 7)];
          else
            for (let k = -1; k <= 1; k += 0.25)
              if (inside((X - s * k) / cc, y)) {
                ch = '|';
                break;
              }
          o += ch;
        }
        o += '\n';
      }
      pre.textContent = o;
    };
    draw(0.5);
    if (!calm) {
      let on = false,
        last = 0;
      const loop = ms => {
        if (ms - last > 60) {
          last = ms;
          draw(ms / 1100);
        }
        if (on) requestAnimationFrame(loop);
      };
      visible(pre, v => {
        const was = on;
        on = v;
        if (v && !was) requestAnimationFrame(loop);
      });
    }
  }

  // ── pixels eat their way from one section into the next
  $$('canvas.px').forEach(c => {
    const x = c.getContext('2d');
    let rnd = [];
    const draw = () => {
      const r = c.getBoundingClientRect();
      if (r.bottom < -50 || r.top > innerHeight + 50) return;
      const w = (c.width = c.clientWidth),
        h = (c.height = c.clientHeight),
        s = Math.max(14, w / 44),
        nx = Math.ceil(w / s),
        ny = Math.ceil(h / s);
      while (rnd.length < nx * ny) rnd.push(Math.random());
      const p = calm ? 0.5 : clamp((innerHeight - r.top) / (innerHeight * 0.8 + h));
      x.fillStyle = c.dataset.a;
      x.fillRect(0, 0, w, h);
      x.fillStyle = c.dataset.b;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = clamp((p * 2.1 - (1 - j / ny) - rnd[j * nx + i] * 0.55) * 3);
          if (k > 0) {
            const z = s * k;
            x.fillRect(i * s + (s - z) / 2, j * s + (s - z) / 2, z + 0.6, z + 0.6);
          }
        }
    };
    draw();
    addEventListener('scroll', draw, { passive: true });
    addEventListener('resize', draw);
  });

  FTShader &&
    (() => {
      try {
        if (FTShader($('#blobs'))) $('.cta').classList.add('gl');
      } catch (e) {
        console.warn('shader', e);
      }
    })();

  // ── pointer: magnetic buttons, ripples, tilt with glare, bit trail, drag the rail
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest?.('.btn');
    if (!b || calm) return;
    const r = b.getBoundingClientRect(),
      s = el('i', 'rip');
    s.style.left = e.clientX - r.left + 'px';
    s.style.top = e.clientY - r.top + 'px';
    b.append(s);
    setTimeout(() => s.remove(), 650);
  });
  {
    const rail = $('#rail');
    let x0 = 0,
      s0 = 0,
      down = false,
      moved = 0;
    rail.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') return;
      down = true;
      moved = 0;
      x0 = e.clientX;
      s0 = rail.scrollLeft;
    });
    addEventListener('pointermove', e => {
      if (!down) return;
      moved = Math.abs(e.clientX - x0);
      if (moved > 6) {
        rail.classList.add('drag');
        rail.scrollLeft = s0 - (e.clientX - x0);
      }
    });
    addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      setTimeout(() => rail.classList.remove('drag'), 30);
    });
    rail.addEventListener(
      'click',
      e => {
        if (moved > 6) {
          e.stopPropagation();
          e.preventDefault();
          moved = 0;
        }
      },
      true,
    );
    rail.addEventListener('dragstart', e => e.preventDefault());
  }
  if (!calm && hover) {
    $$('.btn').forEach(b => {
      const x = gsap.quickTo(b, 'x', { duration: 0.5, ease: 'power3' }),
        y = gsap.quickTo(b, 'y', { duration: 0.5, ease: 'power3' });
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * 0.22);
        y((e.clientY - r.top - r.height / 2) * 0.3);
      });
      b.addEventListener('pointerleave', () => {
        x(0);
        y(0);
      });
    });
    $$('.tile,.lcard,#cmp').forEach(t => {
      const k = t.id === 'cmp' ? 1.6 : 5;
      t.classList.add('tilt');
      t.addEventListener('pointermove', e => {
        const r = t.getBoundingClientRect(),
          a = (e.clientX - r.left) / r.width - 0.5,
          b = (e.clientY - r.top) / r.height - 0.5;
        t.style.transform = `perspective(900px) rotateX(${-b * k}deg) rotateY(${a * k}deg)`;
        t.style.setProperty('--gx', (a + 0.5) * 100 + '%');
        t.style.setProperty('--gy', (b + 0.5) * 100 + '%');
      });
      t.addEventListener('pointerleave', () => {
        t.style.transform = '';
      });
    });
    let px = 0,
      py = 0;
    const hx = $('.hx-stage');
    hx.addEventListener(
      'pointermove',
      e => {
        if (Math.hypot(e.clientX - px, e.clientY - py) < 26) return;
        px = e.clientX;
        py = e.clientY;
        const s = el('i', 'tr', Math.random() < 0.5 ? '0' : '1');
        s.style.left = px + 'px';
        s.style.top = py + 'px';
        hx.append(s);
        setTimeout(() => s.remove(), 800);
      },
      { passive: true },
    );
  }
  // the round label turns with the scroll
  if (!calm) {
    const s = $('#seal');
    let a = 0,
      y0 = scrollY;
    gsap.ticker.add(() => {
      if (scrollY > innerHeight * 2) return;
      a += 0.12 + Math.abs(scrollY - y0) * 0.12;
      y0 = scrollY;
      s.style.transform = `rotate(${a}deg)`;
    });
  }
}
