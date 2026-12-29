// ft-sorter.js : messages fall, collide and are pushed into three bins. Circle physics, no library.
window.FTSorter = (canvas, onCount, calm) => {
  const C = ['#0A7A3D', '#FFC247', '#FF4B14'],
    INK = ['#fff', '#0F1114', '#fff'],
    x = canvas.getContext('2d');
  let w = 0,
    h = 0,
    P = [],
    on = false,
    last = 0,
    next = 0,
    n = 0;
  const N = [0, 0, 0],
    m = { x: -999, y: -999, vx: 0 };
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * d;
    canvas.height = h * d;
    x.setTransform(d, 0, 0, d, 0, 0);
  };
  const R = () => Math.max(13, Math.min(26, w / 46)),
    wall = () => h * 0.54;
  const add = (px = w / 2 + (Math.random() - 0.5) * w * 0.1, py = -30) => {
    const r = Math.random(),
      b = r < 0.5 ? 0 : r < 0.74 ? 1 : 2;
    P.push({
      x: px,
      y: py,
      vx: (Math.random() - 0.5) * 60,
      vy: 0,
      r: R() * (0.85 + Math.random() * 0.3),
      b,
      k: n++ % 3,
      a: Math.random() * 6,
      in: 0,
      out: 0,
    });
  };
  function step(dt) {
    const W = w / 3,
      top = wall(),
      max = Math.round((w * h * 0.3) / (R() * R() * 4));
    const live = P.filter(p => !p.out);
    if (live.length > max)
      live
        .filter(p => p.in)
        .slice(0, 3)
        .forEach(p => {
          p.out = 1;
        });
    P.forEach(p => {
      p.vy += 1150 * dt;
      const c = (p.b + 0.5) * W;
      if (p.y > h * 0.2 && p.y < top + p.r) {
        p.vx += (c - p.x) * 13 * dt;
        p.vx *= 1 - 1.6 * dt;
      }
      const dx = p.x - m.x,
        dy = p.y - m.y,
        d = Math.hypot(dx, dy);
      if (d < 70) {
        p.vx += (dx / (d || 1)) * 1500 * dt;
        p.vy += (dy / (d || 1)) * 2200 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += (p.vx * dt) / p.r;
    });
    for (let it = 0; it < 3; it++) {
      for (let i = 0; i < P.length; i++)
        for (let j = i + 1; j < P.length; j++) {
          const a = P[i],
            b = P[j];
          if (a.out || b.out) continue;
          const dx = b.x - a.x,
            dy = b.y - a.y,
            r = a.r + b.r;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d >= r) continue;
          const o = ((r - d) / 2) * 0.9,
            nx = dx / d,
            ny = dy / d;
          a.x -= nx * o;
          a.y -= ny * o;
          b.x += nx * o;
          b.y += ny * o;
          const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (v < 0) {
            const f = v * 0.58;
            a.vx += f * nx;
            a.vy += f * ny;
            b.vx -= f * nx;
            b.vy -= f * ny;
          }
        }
      P.forEach(p => {
        if (p.out) return;
        if (p.y + p.r > h - 4) {
          p.y = h - 4 - p.r;
          p.vy *= -0.22;
          p.vx *= 0.9;
        }
        if (p.y > top) {
          const l = p.b * W + 5 + p.r,
            r = (p.b + 1) * W - 5 - p.r;
          if (p.x < l) {
            p.x = l;
            p.vx *= -0.3;
          }
          if (p.x > r) {
            p.x = r;
            p.vx *= -0.3;
          }
          if (!p.in) {
            p.in = 1;
            N[p.b]++;
            onCount(N, p.b);
          }
        }
        p.x = Math.max(p.r, Math.min(w - p.r, p.x));
      });
    }
    P = P.filter(p => p.y < h + 80);
  }
  function glyph(p) {
    const s = p.r * 0.5;
    x.strokeStyle = INK[p.b];
    x.lineWidth = Math.max(1.5, p.r * 0.11);
    x.lineJoin = 'round';
    x.beginPath();
    if (p.k === 0) {
      x.rect(-s, -s * 0.7, s * 2, s * 1.4);
      x.moveTo(-s, -s * 0.7);
      x.lineTo(0, s * 0.2);
      x.lineTo(s, -s * 0.7);
    } else if (p.k === 1) {
      x.moveTo(-s, -s * 0.75);
      x.lineTo(s, -s * 0.75);
      x.lineTo(s, s * 0.4);
      x.lineTo(-s * 0.2, s * 0.4);
      x.lineTo(-s * 0.65, s);
      x.lineTo(-s * 0.65, s * 0.4);
      x.lineTo(-s, s * 0.4);
      x.closePath();
    } else {
      x.arc(-s * 0.5, 0, s * 0.5, 0, 7);
      x.moveTo(s, 0);
      x.arc(s * 0.5, 0, s * 0.5, 0, 7);
      x.moveTo(-s * 0.4, 0);
      x.lineTo(s * 0.4, 0);
    }
    x.stroke();
  }
  function paint(t) {
    x.clearRect(0, 0, w, h);
    const W = w / 3,
      top = wall();
    x.lineWidth = 2;
    x.setLineDash([3, 9]);
    x.lineDashOffset = -t * 30;
    [0, 1, 2].forEach(i => {
      x.strokeStyle = C[i];
      x.beginPath();
      x.moveTo(w / 2, 0);
      x.bezierCurveTo(w / 2, h * 0.3, (i + 0.5) * W, h * 0.2, (i + 0.5) * W, top);
      x.stroke();
    });
    x.setLineDash([]);
    [0, 1, 2].forEach(i => {
      x.fillStyle = C[i];
      x.globalAlpha = 0.1;
      x.fillRect(i * W + 5, top, W - 10, h - top);
      x.globalAlpha = 1;
      x.fillRect(i * W + 5, h - 4, W - 10, 4);
      x.fillRect(i * W + 5, top, 3, h - top);
      x.fillRect((i + 1) * W - 8, top, 3, h - top);
    });
    P.forEach(p => {
      x.save();
      x.translate(p.x, p.y);
      x.fillStyle = C[p.b];
      x.beginPath();
      x.arc(0, 0, p.r, 0, 7);
      x.fill();
      x.rotate(Math.sin(p.a) * 0.6);
      glyph(p);
      x.restore();
    });
  }
  const loop = ms => {
    const t = ms / 1000,
      dt = Math.min(0.026, t - last || 0.016);
    last = t;
    if (t > next) {
      add();
      next = t + 0.32;
    }
    step(dt);
    paint(t);
    if (on) requestAnimationFrame(loop);
  };
  size();
  addEventListener('resize', size);
  for (let i = 0; i < 26; i++) {
    add(w / 2, -i * 34);
  }
  for (let i = 0; i < 150; i++) step(0.02);
  paint(0);
  if (calm) return;
  new IntersectionObserver(([e]) => {
    const was = on;
    on = e.isIntersecting;
    if (on && !was) requestAnimationFrame(loop);
  }).observe(canvas);
  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    m.x = e.clientX - r.left;
    m.y = e.clientY - r.top;
  });
  canvas.addEventListener('pointerleave', () => {
    m.x = -999;
  });
  canvas.addEventListener('click', e => {
    const r = canvas.getBoundingClientRect();
    for (let i = 0; i < 6; i++) add(e.clientX - r.left + (i - 2.5) * 20, Math.min(e.clientY - r.top, h * 0.4) - i * 8);
  });
};
