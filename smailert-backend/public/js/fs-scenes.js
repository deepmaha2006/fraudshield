// js/fs-scenes.js : canvas animations, no libraries, no image files.
window.FSScenes = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;
  function fit(c) {
    const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    c.width = r.width * d; c.height = r.height * d;
    const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0);
    return { x, w: r.width, h: r.height };
  }
  function loop(c, draw) {
    let on = false, id = 0;
    const tick = t => { draw(t / 1000); if (on) id = requestAnimationFrame(tick); };
    if (calm) { draw(4); return; }
    new IntersectionObserver(([e]) => { on = e.isIntersecting; cancelAnimationFrame(id); if (on) id = requestAnimationFrame(tick); }).observe(c);
  }

  function sphere(canvas, { nodes, tilt = -.38, speed = .07 } = {}) {
    let g = fit(canvas); addEventListener('resize', () => { g = fit(canvas); });
    const N = 2600, pts = [];
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963; pts.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    const P = nodes.map(n => { const la = n.lat * Math.PI / 180, lo = n.lon * Math.PI / 180; return [Math.cos(la) * Math.sin(lo), -Math.sin(la), Math.cos(la) * Math.cos(lo)]; });
    const rot = ([x, y, z], a) => {
      const X = x * Math.cos(a) + z * Math.sin(a), Z = z * Math.cos(a) - x * Math.sin(a);
      return [X, y * Math.cos(tilt) - Z * Math.sin(tilt), y * Math.sin(tilt) + Z * Math.cos(tilt)];
    };
    const slerp = (a, b, t) => { const o = Math.acos(Math.max(-1, Math.min(1, a[0]*b[0]+a[1]*b[1]+a[2]*b[2]))), s = Math.sin(o) || 1, p = Math.sin((1 - t) * o) / s, q = Math.sin(t * o) / s; return a.map((v, i) => v * p + b[i] * q); };
    loop(canvas, t => {
      const { x, w, h } = g, R = Math.min(w, h) * .37, cx = w / 2, cy = h / 2, a = t * speed;
      x.clearRect(0, 0, w, h);
      [['26,26,230', .25], ['255,75,20', -.3]].forEach(([c, dy]) => {
        const k = x.createRadialGradient(cx, cy + R * dy, R * .72, cx, cy + R * dy * .4, R * 1.2);
        k.addColorStop(0, `rgba(${c},0)`); k.addColorStop(.55, `rgba(${c},.55)`); k.addColorStop(1, `rgba(${c},0)`);
        x.fillStyle = k; x.fillRect(0, 0, w, h);
      });
      x.fillStyle = '#0A0B0E'; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill();
      const rim = x.createLinearGradient(0, cy - R, 0, cy + R);
      rim.addColorStop(0, '#FF8A5C'); rim.addColorStop(.42, 'rgba(255,255,255,.12)'); rim.addColorStop(1, '#5B6BFF');
      x.strokeStyle = rim; x.lineWidth = 1.5; x.stroke();
      pts.forEach(p => { const q = rot(p, a); if (q[2] < 0) return; x.fillStyle = `rgba(255,255,255,${.1 + q[2] * .5})`; x.fillRect(cx + q[0] * R, cy + q[1] * R, 1.4, 1.4); });
      P.forEach((p, i) => {
        const b = P[(i + 1) % P.length], f = (t * .22 + i * .37) % 1.5;
        for (let s = 0; s < 40; s++) {
          const u = s / 40, tail = f - u; if (tail < 0 || tail > .45) continue;
          const m = slerp(p, b, u), v = slerp(p, b, u + .026), L = 1 + Math.sin(u * Math.PI) * .22, L2 = 1 + Math.sin((u + .026) * Math.PI) * .22;
          const q = rot(m.map(n => n * L), a), r = rot(v.map(n => n * L2), a); if (q[2] < -.1) continue;
          x.strokeStyle = `rgba(255,107,60,${1 - tail / .45})`; x.beginPath(); x.moveTo(cx + q[0] * R, cy + q[1] * R); x.lineTo(cx + r[0] * R, cy + r[1] * R); x.stroke();
        }
      });
      x.font = '500 11px "JetBrains Mono", monospace'; x.textBaseline = 'middle';
      P.forEach((p, i) => {
        const q = rot(p, a), o = Math.max(0, Math.min(1, (q[2] - .12) * 4)); if (!o) return;
        const X = cx + q[0] * R, Y = cy + q[1] * R, s = nodes[i].label, tw = x.measureText(s).width;
        x.globalAlpha = o; x.fillStyle = '#FF4B14'; x.beginPath(); x.arc(X, Y, 3.5, 0, TAU); x.fill();
        x.fillStyle = '#15171B'; x.fillRect(X - tw / 2 - 8, Y - 34, tw + 16, 22);
        x.fillStyle = '#fff'; x.fillText(s, X - tw / 2, Y - 22.5); x.globalAlpha = 1;
      });
    });
  }

  function wordmark(canvas, text, { calm: still = calm } = {}) {
    let g, dots = [], id = 0; const m = { x: -999, y: -999 };
    const build = () => {
      g = fit(canvas); const { x, w, h } = g, step = 5;
      let s = h * 1.1; x.font = `700 ${s}px Oxanium, Arial`; s *= w / x.measureText(text).width;
      s = Math.min(s, h * 1.25); x.font = `700 ${s}px Oxanium, Arial`; x.textBaseline = 'middle'; x.fillStyle = '#000';
      x.clearRect(0, 0, w, h); x.fillText(text, (w - x.measureText(text).width) / 2, h / 2 + s * .06);
      const d = canvas.width / w, im = x.getImageData(0, 0, canvas.width, canvas.height).data; dots = [];
      for (let y = 0; y < h; y += step) for (let X = 0; X < w; X += step)
        if (im[(Math.floor(y * d) * canvas.width + Math.floor(X * d)) * 4 + 3] > 128) dots.push({ ox: X, oy: y, x: X, y, vx: 0, vy: 0, e: .04 + Math.random() * .04, f: .8 + Math.random() * .1 });
      paint();
    };
    const paint = () => { const { x, w, h } = g; x.clearRect(0, 0, w, h); x.fillStyle = getComputedStyle(canvas).color; dots.forEach(p => { x.beginPath(); x.arc(p.x, p.y, 1.5, 0, TAU); x.fill(); }); };
    const tick = () => {
      let live = false;
      dots.forEach(p => {
        const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1;
        if (d < 56) { const k = (56 - d) / 56 * 6; p.vx += dx / d * k; p.vy += dy / d * k; }
        p.vx *= p.f; p.vy *= p.f; p.x += p.vx + (p.ox - p.x) * p.e; p.y += p.vy + (p.oy - p.y) * p.e;
        if (Math.abs(p.x - p.ox) + Math.abs(p.y - p.oy) > .2) live = true;
      });
      paint(); id = live ? requestAnimationFrame(tick) : 0;
    };
    document.fonts.load('700 100px Oxanium').then(build); addEventListener('resize', build);
    if (still) return;
    // the word gathers itself out of scattered dots the first time it is seen
    new IntersectionObserver(([e], ob) => { if (!e.isIntersecting || !g) return; ob.disconnect(); dots.forEach(p => { p.x = p.ox + (Math.random() - .5) * 260; p.y = p.oy + (Math.random() - .5) * g.h * 1.4; }); if (!id) id = requestAnimationFrame(tick); }, { threshold: .35 }).observe(canvas);
    canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); m.x = e.clientX - r.left; m.y = e.clientY - r.top; if (!id) id = requestAnimationFrame(tick); });
    canvas.addEventListener('pointerleave', () => { m.x = m.y = -999; });
  }

  // small picture in the intro: traffic moving along curved lanes, a few of them flagged
  function lanes(canvas, still) {
    if (!canvas) return; const P = [], N = 9; let on = false;
    for (let i = 0; i < 46; i++) P.push({ l: i % N, u: Math.random(), s: .05 + Math.random() * .09, c: i % 11 === 3 ? '#ff5a1c' : i % 3 ? '#8f9cff' : '#ffffff' });
    const at = (l, u, w, h) => { const k = (l - N / 2) / N; return [w * (.5 + k * 1.15 + Math.sin(u * 5.2 + l * .16) * .17), h * (1.12 - u * 1.24)]; };
    let last = 0; const draw = ms => {
      const g = canvas.width === Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2)) ? { x: canvas.getContext('2d'), w: canvas.clientWidth, h: canvas.clientHeight } : fit(canvas), { x, w, h } = g, dt = Math.min(.05, (ms - last) / 1000); last = ms;
      x.fillStyle = '#05060f'; x.fillRect(0, 0, w, h); x.lineCap = 'round';
      for (let l = 0; l < N; l++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const [a, b] = at(l, i / 40, w, h); if (i) x.lineTo(a, b); else x.moveTo(a, b); } x.strokeStyle = l % 3 ? '#141a52' : '#1f2a8c'; x.lineWidth = w * .042; x.stroke(); }
      P.forEach(p => { p.u = (p.u + p.s * dt * (p.l % 2 ? 1 : -1) + 1) % 1; for (let i = 0; i < 9; i++) { const [a, b] = at(p.l, p.u - i * .011 * (p.l % 2 ? 1 : -1), w, h); x.globalAlpha = 1 - i / 9; x.fillStyle = p.c; x.beginPath(); x.arc(a, b, w * .008, 0, TAU); x.fill(); } x.globalAlpha = 1; });
      if (on && !still) requestAnimationFrame(draw);
    };
    new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on) requestAnimationFrame(draw); }).observe(canvas);
  }

  function dotIcon(rows, size = 64) {
    const n = rows.length, c = size / n;
    return `<svg class="dot-icon" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">` + rows.map((r, y) => [...r].map((ch, x) =>
      `<circle class="${ch === 'o' ? 'lit' : ''}" style="--d:${((x * 7 + y * 11) % 15) * .03}s" cx="${(x + .5) * c}" cy="${(y + .5) * c}" r="${c * .4}"/>`).join('')).join('') + '</svg>';
  }
  const ICONS = {
    link:   ['...........','......ooo..','.....o...o.','....o....o.','...o.oo.o..','...oo..oo..','..o.oo.o...','.o....o....','.o...o.....','..ooo......','...........'],
    dns:    ['...........','.ooooooooo.','.o.......o.','.o.o.o...o.','.ooooooooo.','...........','.ooooooooo.','.o.......o.','.o.o.o...o.','.ooooooooo.','...........'],
    route:  ['...........','.ooo.......','.o.o.......','.ooooooo...','.......o...','...ooooo...','...o.......','...ooooooo.','.......o.o.','.......ooo.','...........'],
    lock:   ['...........','...ooooo...','..o.....o..','..o.....o..','.ooooooooo.','.o.......o.','.o...o...o.','.o...o...o.','.o.......o.','.ooooooooo.','...........'],
    record: ['...........','.oooooo....','.o....oo...','.o.....oo..','.o.ooo..o..','.o......o..','.o.oooo.o..','.o......o..','.o.ooo..o..','.oooooooo..','...........'],
    page:   ['...........','.ooooooooo.','.o.o.o...o.','.ooooooooo.','.o.......o.','.o.ooooo.o.','.o.......o.','.o.ooooo.o.','.o.......o.','.ooooooooo.','...........'],
    mail:   ['...........','...........','.ooooooooo.','.oo.....oo.','.o.o...o.o.','.o..o.o..o.','.o...o...o.','.o.......o.','.ooooooooo.','...........','...........'],
    phone:  ['...ooooo...','...o...o...','...o...o...','...o...o...','...o...o...','...o...o...','...o...o...','...ooooo...','...o.o.o...','...ooooo...','...........'],
    shield: ['...........','.....o.....','..ooooooo..','.oo.....oo.','.o.....o.o.','.o....o..o.','.o.o.o...o.','..o.o...o..','...o...o...','....ooo....','...........']
  };
  return { sphere, wordmark, lanes, dotIcon, ICONS };
})();
