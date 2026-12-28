// ft-stack.js : the six checks as a 3D exploded view. A phone lies down, six drawing plates lift out of it,
// each one turns to face you while its check runs. Every drawing is code: FTStack.draw[i](ctx, t).
window.FTStack = (() => {
  const W = 1040,
    H = 660,
    B = '#1A1AE6',
    K = '#0F1114',
    O = '#FF4B14',
    G = '#0A7A3D',
    T = Math.PI * 2;
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
    sm = v => {
      v = cl(v);
      return v * v * (3 - 2 * v);
    };
  const mono = (x, s, w = 500) => {
      x.font = `${w} ${s}px "JetBrains Mono", Consolas, monospace`;
    },
    head = (x, s) => {
      x.font = `700 ${s}px Oxanium, "Arial Narrow", Arial`;
    };
  function rr(x, a, b, w, h, r) {
    x.beginPath();
    x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r);
    x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r);
    x.arcTo(a, b, a + w, b, r);
    x.closePath();
  }
  const line = (x, ...p) => {
    x.beginPath();
    for (let i = 0; i < p.length; i += 2) i ? x.lineTo(p[i], p[i + 1]) : x.moveTo(p[i], p[i + 1]);
    x.stroke();
  };
  const dot = (x, a, b, r, c) => {
    x.fillStyle = c;
    x.beginPath();
    x.arc(a, b, r, 0, T);
    x.fill();
  };
  const txt = (x, s, a, b, c = K, al = 'left') => {
    x.fillStyle = c;
    x.textAlign = al;
    x.fillText(s, a, b);
    x.textAlign = 'left';
  };
  function base(x, name) {
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#fff';
    rr(x, 0, 0, W, H, 34);
    x.fill();
    x.save();
    x.clip();
    x.strokeStyle = 'rgba(26,26,230,.09)';
    x.lineWidth = 1;
    for (let i = 40; i < W; i += 40) line(x, i, 0, i, H);
    for (let i = 40; i < H; i += 40) line(x, 0, i, W, i);
    x.restore();
    x.lineCap = x.lineJoin = 'round';
    x.textBaseline = 'alphabetic';
    head(x, 34);
    txt(x, name, 48, 74, K);
    x.strokeStyle = K;
    x.lineWidth = 3;
    [
      [24, 24, 1, 1],
      [W - 24, 24, -1, 1],
      [24, H - 24, 1, -1],
      [W - 24, H - 24, -1, -1],
    ].forEach(([a, b, c, d]) => line(x, a + 18 * c, b, a, b, a, b + 18 * d));
  }
  const flag = (x, s, a, b, k = 1, c = O) => {
    if (k <= 0) return;
    x.globalAlpha = cl(k);
    mono(x, 24, 600);
    const w = x.measureText(s).width + 34;
    x.fillStyle = c;
    rr(x, a, b - 28, w, 42, 8);
    x.fill();
    txt(x, s, a + 17, b + 1, '#fff');
    x.globalAlpha = 1;
  };

  const draw = [
    // address taken apart
    (x, t) => {
      base(x, 'Address, taken apart');
      const P = [
        ['https://', K, 'connection'],
        ['mybank.co.in.', O, 'bait'],
        ['kyc-now', B, 'real owner'],
        ['.example', B, ''],
        ['/otp', K, 'page'],
      ];
      mono(x, 36, 600);
      const open = sm(t * 0.8) * 26;
      let a = 58;
      const X = [];
      P.forEach(([s, c, n], i) => {
        const w = x.measureText(s).width,
          y = 300 + Math.sin(t * 1.6 + i) * 5;
        X.push([a, w]);
        x.fillStyle = c === K ? '#eceef6' : c;
        if (i !== 3) {
          rr(x, a - 8, y - 56, w + 16 + (i === 2 ? X.w3 || x.measureText('.example').width : 0), 80, 10);
          x.fill();
        }
        txt(x, s, a, y, c === K ? K : '#fff');
        if (n) {
          x.strokeStyle = c;
          x.lineWidth = 3;
          line(x, a + w / 2, y + 34, a + w / 2, y + 86);
          mono(x, 24, 500);
          txt(x, n, a + w / 2, y + 118, c, 'center');
          mono(x, 36, 600);
        }
        a += w + (i === 2 ? 0 : open);
      });
      const s = ((t * 0.32) % 1) * 980 + 30,
        g = x.createLinearGradient(s - 90, 0, s, 0);
      g.addColorStop(0, 'rgba(255,75,20,0)');
      g.addColorStop(1, 'rgba(255,75,20,.25)');
      x.fillStyle = g;
      x.fillRect(s - 90, 210, 90, 150);
      x.fillStyle = O;
      x.fillRect(s, 200, 4, 170);
      flag(x, 'A bank’s name used as a prefix', 58, 560, t * 1.5 - 1);
    },
    // resolver tree
    (x, t) => {
      base(x, 'Name lookup');
      const N = [
        [150, 330, 'link'],
        [410, 180, 'root'],
        [410, 330, 'registry'],
        [410, 480, 'name server'],
        [770, 200, 'A record'],
        [770, 330, 'mail policy'],
        [770, 460, 'private range?'],
      ];
      x.lineWidth = 4;
      [
        [0, 1],
        [0, 2],
        [0, 3],
        [3, 4],
        [3, 5],
        [3, 6],
      ].forEach(([a, b], i) => {
        const p = N[a],
          q = N[b],
          m = (p[0] + q[0]) / 2;
        x.strokeStyle = 'rgba(15,17,20,.22)';
        x.beginPath();
        x.moveTo(p[0], p[1]);
        x.bezierCurveTo(m, p[1], m, q[1], q[0], q[1]);
        x.stroke();
        const u = (t * 0.7 + i * 0.21) % 1,
          v = 1 - u,
          bx = v * v * v * p[0] + 3 * v * v * u * m + 3 * v * u * u * m + u * u * u * q[0],
          by = v * v * v * p[1] + 3 * v * v * u * p[1] + 3 * v * u * u * q[1] + u * u * u * q[1];
        dot(x, bx, by, 9, i > 2 ? O : B);
      });
      N.forEach(([a, b, n], i) => {
        const p = (t * 0.8 + i * 0.3) % 1;
        x.strokeStyle = `rgba(26,26,230,${1 - p})`;
        x.lineWidth = 3;
        x.beginPath();
        x.arc(a, b, 26 + p * 26, 0, T);
        x.stroke();
        dot(x, a, b, 26, i === 5 ? O : i ? B : K);
        mono(x, 23, 600);
        txt(x, n, a, b + 62, K, 'center');
      });
      flag(x, 'No mail policy published', 580, 590, t * 1.4 - 1);
    },
    // redirect hops
    (x, t) => {
      base(x, 'Every hop, followed');
      const P = [
          [120, 210],
          [340, 430],
          [560, 210],
          [760, 430],
          [920, 230],
        ],
        n = ['short link', 'tracker', 'ad page', 'new domain', 'landing'];
      const p = Math.min(4, (t * 0.75) % 5.4);
      x.lineWidth = 5;
      for (let i = 0; i < 4; i++) {
        x.setLineDash([4, 16]);
        x.strokeStyle = 'rgba(15,17,20,.35)';
        line(x, ...P[i], ...P[i + 1]);
        x.setLineDash([]);
        const k = cl(p - i);
        if (k) {
          x.strokeStyle = i > 1 ? O : B;
          line(x, ...P[i], P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k);
        }
      }
      P.forEach(([a, b], i) => {
        const on = p >= i;
        x.fillStyle = on ? (i > 2 ? O : B) : '#fff';
        x.strokeStyle = on ? x.fillStyle : K;
        x.lineWidth = 4;
        rr(x, a - 42, b - 32, 84, 64, 12);
        x.fill();
        x.stroke();
        mono(x, 28, 600);
        txt(x, i < 4 ? '30' + (i % 2 ? 2 : 1) : '200', a, b + 10, on ? '#fff' : K, 'center');
        mono(x, 23, 500);
        txt(x, n[i], a, b + 68, K, 'center');
      });
      const i = Math.min(3, Math.floor(p)),
        k = p - i;
      dot(x, P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k, 13, K);
      flag(x, '4 hops, 3 owners', 58, 590, p > 3 ? (p - 3) * 2 : 0);
    },
    // certificate chain
    (x, t) => {
      base(x, 'Certificate, opened');
      [
        ['Root', G],
        ['Issuer', G],
        ['This site', O],
      ].forEach(([n, c], i) => {
        const y = 130 + i * 148,
          k = sm(t * 1.2 - i * 0.4);
        x.globalAlpha = 0.25 + 0.75 * k;
        x.strokeStyle = c;
        x.lineWidth = 5;
        x.fillStyle = '#fff';
        rr(x, 60, y, 330, 108, 16);
        x.fill();
        x.stroke();
        head(x, 32);
        txt(x, n, 150, y + 65);
        dot(x, 105, y + 54, 22, c);
        x.strokeStyle = '#fff';
        x.lineWidth = 5;
        c === G
          ? line(x, 95, y + 54, 103, y + 63, 117, y + 44)
          : (line(x, 97, y + 46, 113, y + 62), line(x, 113, y + 46, 97, y + 62));
        if (i) {
          x.strokeStyle = K;
          x.lineWidth = 4;
          line(x, 225, y - 40, 225, y);
        }
        x.globalAlpha = 1;
      });
      const a = t * 0.5,
        cx = 720,
        cy = 300;
      x.save();
      x.translate(cx, cy);
      x.rotate(a);
      x.fillStyle = B;
      x.beginPath();
      for (let i = 0; i < 48; i++) {
        const r = i % 2 ? 138 : 154,
          q = (i / 48) * T;
        x.lineTo(Math.cos(q) * r, Math.sin(q) * r);
      }
      x.fill();
      x.restore();
      dot(x, cx, cy, 112, '#fff');
      const op = sm(Math.sin(t * 1.3) * 0.8 + 0.5);
      x.strokeStyle = K;
      x.lineWidth = 13;
      x.save();
      x.translate(cx + 34, cy - 14);
      x.rotate(op * 0.55);
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(0, -24);
      x.arc(-34, -24, 34, 0, Math.PI, true);
      x.lineTo(-68, 0);
      x.stroke();
      x.restore();
      x.fillStyle = K;
      rr(x, cx - 52, cy - 14, 104, 76, 12);
      x.fill();
      dot(x, cx, cy + 18, 10, '#fff');
      x.fillStyle = '#fff';
      x.fillRect(cx - 4, cy + 20, 8, 24);
      flag(x, 'Issued 3 hours ago', 560, 560, t * 1.4 - 1);
    },
    // registry timeline
    (x, t) => {
      base(x, 'Registry record');
      const r = [
        ['Registered', '2 days ago', O],
        ['Registrar', 'budget reseller', K],
        ['Owner', 'hidden', K],
        ['Status', 'active, no hold', G],
      ];
      r.forEach(([a, b, c], i) => {
        const y = 160 + i * 66,
          k = cl(t * 1.6 - i * 0.35);
        x.strokeStyle = 'rgba(15,17,20,.2)';
        x.lineWidth = 2;
        line(x, 58, y + 20, 980, y + 20);
        mono(x, 26, 500);
        txt(x, a, 58, y, '#5F6063');
        mono(x, 28, 600);
        txt(x, b.slice(0, Math.ceil(b.length * k)) + (k < 1 && k > 0 ? '▌' : ''), 380, y, c);
      });
      mono(x, 22, 500);
      const n = 30,
        on = cl((t * 0.55) % 1.6) * n;
      for (let i = 0; i < n; i++) {
        const X = 58 + i * 31.2,
          last = i > 27;
        x.fillStyle = i < on ? (last ? O : '#d9dcf5') : '#f1f2f8';
        rr(x, X, 450, 25, last && i < on ? 60 + Math.sin(t * 5 + i) * 5 : 60, 5);
        x.fill();
      }
      txt(x, '30 days ago', 58, 550, '#5F6063');
      txt(x, 'today', 990, 550, '#5F6063', 'right');
      flag(x, 'Two days old', 700, 605, t * 1.4 - 1);
    },
    // page x-ray
    (x, t) => {
      base(x, 'The page itself');
      x.strokeStyle = K;
      x.lineWidth = 4;
      x.fillStyle = '#fff';
      rr(x, 60, 116, 520, 470, 18);
      x.fill();
      x.stroke();
      line(x, 60, 166, 580, 166);
      [O, '#FFC247', G].forEach((c, i) => dot(x, 90 + i * 28, 141, 8, c));
      x.fillStyle = B;
      rr(x, 100, 196, 150, 40, 6);
      x.fill();
      mono(x, 22, 600);
      txt(x, 'MY BANK', 118, 224, '#fff');
      ['Card number', 'CVV', 'OTP'].forEach((n, i) => {
        const y = 262 + i * 80,
          hot = (((t * 0.8) % 3) | 0) === i;
        x.strokeStyle = hot ? O : 'rgba(15,17,20,.35)';
        x.lineWidth = hot ? 6 : 3;
        rr(x, 100, y, 440, 60, 8);
        x.stroke();
        mono(x, 24, 500);
        txt(x, n, 122, y + 39, hot ? O : '#5F6063');
        if (hot) {
          const k = (((t * 0.8) % 1) * 8) | 0;
          for (let j = 0; j < k; j++) dot(x, 380 + j * 18, y + 30, 5, K);
        }
      });
      x.fillStyle = K;
      rr(x, 100, 508, 440, 54, 27);
      x.fill();
      mono(x, 22, 600);
      txt(x, 'Continue', 320, 542, '#fff', 'center');
      x.strokeStyle = O;
      x.lineWidth = 5;
      x.setLineDash([14, 12]);
      x.lineDashOffset = -t * 60;
      x.beginPath();
      x.moveTo(590, 535);
      x.bezierCurveTo(720, 535, 690, 300, 800, 300);
      x.stroke();
      x.setLineDash([]);
      x.fillStyle = K;
      for (let i = 0; i < 3; i++) {
        rr(x, 800, 236 + i * 48, 170, 40, 8);
        x.fill();
        dot(x, 826, 256 + i * 48, 7, ((t * 3 + i) | 0) % 2 ? O : '#fff');
        x.fillStyle = K;
      }
      mono(x, 22, 500);
      txt(x, 'someone else’s', 885, 415, K, 'center');
      txt(x, 'server', 885, 444, K, 'center');
      flag(x, 'Asks for your OTP', 640, 575, t * 1.4 - 1);
    },
  ];
  // the phone's own screen
  function phone(x, t, end) {
    const w = 520,
      h = 1060;
    x.clearRect(0, 0, w, h);
    x.fillStyle = end ? O : '#f3f4fb';
    rr(x, 0, 0, w, h, 56);
    x.fill();
    x.textBaseline = 'alphabetic';
    x.fillStyle = K;
    rr(x, 185, 22, 150, 34, 17);
    x.fill();
    if (end) {
      head(x, 150);
      txt(x, '91', w / 2, 470, '#fff', 'center');
      head(x, 58);
      txt(x, 'MALICIOUS', w / 2, 550, '#fff', 'center');
      x.font = '500 30px "Instrument Sans", Arial';
      txt(x, 'Do not open this link', w / 2, 610, '#fff', 'center');
      x.strokeStyle = '#fff';
      x.lineWidth = 12;
      x.beginPath();
      x.moveTo(260, 180);
      x.lineTo(350, 215);
      x.lineTo(345, 275);
      x.quadraticCurveTo(330, 325, 260, 350);
      x.quadraticCurveTo(190, 325, 175, 275);
      x.lineTo(170, 215);
      x.closePath();
      x.stroke();
      return;
    }
    mono(x, 26, 600);
    txt(x, 'VM-ALERTS', w / 2, 130, K, 'center');
    x.fillStyle = '#fff';
    rr(x, 34, 180, 440, 330, 30);
    x.fill();
    x.font = '500 33px "Instrument Sans", Arial';
    ['Dear customer, your', 'account will be blocked', 'today. Update KYC now:'].forEach((s, i) => txt(x, s, 64, 242 + i * 46));
    mono(x, 25, 600);
    txt(x, 'hxxps://mybank.co.in', 64, 398, B);
    txt(x, '.kyc-now[.]example/otp', 64, 434, B);
    mono(x, 20, 500);
    txt(x, 'sample message', 64, 482, '#5F6063');
    const p = (t * 0.6) % 1;
    x.strokeStyle = `rgba(255,75,20,${1 - p})`;
    x.lineWidth = 6;
    x.beginPath();
    x.arc(250, 415, 20 + p * 90, 0, T);
    x.stroke();
    x.fillStyle = '#e3e5f3';
    rr(x, 34, 950, 452, 66, 33);
    x.fill();
  }

  function create(host) {
    // The site’s trimmed three.js does not export these two by name.
    const O3 = new THREE.Object3D(),
      Quat = O3.quaternion.constructor,
      Eul = O3.rotation.constructor;
    let R;
    try {
      R = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return null;
    }
    host.append(R.domElement);
    const S = new THREE.Scene(),
      cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
    const mk = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d'),
        tx = new THREE.CanvasTexture(c);
      tx.anisotropy = R.capabilities.getMaxAnisotropy();
      if ('colorSpace' in tx) tx.colorSpace = THREE.SRGBColorSpace;
      return { x, tx };
    };
    const shape = (w, h, r) => {
      const s = new THREE.Shape(),
        a = -w / 2,
        b = -h / 2;
      s.moveTo(a + r, b);
      s.lineTo(a + w - r, b);
      s.quadraticCurveTo(a + w, b, a + w, b + r);
      s.lineTo(a + w, b + h - r);
      s.quadraticCurveTo(a + w, b + h, a + w - r, b + h);
      s.lineTo(a + r, b + h);
      s.quadraticCurveTo(a, b + h, a, b + h - r);
      s.lineTo(a, b + r);
      s.quadraticCurveTo(a, b, a + r, b);
      return s;
    };
    S.add(new THREE.HemisphereLight(0xffffff, 0x8f9cff, 2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-3, 5, 6);
    S.add(sun);
    // phone: body, screen, side keys, camera bump, circuit board just under the glass
    const ph = new THREE.Group(),
      dark = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.45, metalness: 0.5 }),
      body = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape(1.74, 3.5, 0.24), {
          depth: 0.13,
          bevelEnabled: true,
          bevelSize: 0.035,
          bevelThickness: 0.035,
          bevelSegments: 4,
          curveSegments: 12,
        }),
        dark,
      );
    body.position.z = -0.18;
    ph.add(body);
    const ps = mk(520, 1060),
      pe = mk(520, 1060),
      scr = new THREE.Mesh(
        new THREE.PlaneGeometry(1.64, 3.36),
        new THREE.MeshBasicMaterial({ map: ps.tx, transparent: true, toneMapped: false }),
      );
    scr.position.z = 0.02;
    ph.add(scr);
    [
      [0.9, 0.62, 0.5],
      [0.9, 1.15, 0.22],
      [-0.9, 0.9, 0.34],
    ].forEach(([a, b, l]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, l, 0.07), dark);
      m.position.set(a, b, -0.11);
      ph.add(m);
    });
    S.add(ph);
    const plates = draw.map((d, i) => {
      const g = new THREE.Group(),
        c = mk(W, H),
        m = new THREE.Mesh(
          new THREE.PlaneGeometry(3.12, 1.98),
          new THREE.MeshBasicMaterial({ map: c.tx, transparent: true, toneMapped: false, side: THREE.DoubleSide }),
        );
      m.position.z = 0.031;
      const slab = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape(3.12, 1.98, 0.1), { depth: 0.05, bevelEnabled: false, curveSegments: 6 }),
        new THREE.MeshStandardMaterial({ color: 0xb9c0ff, roughness: 0.6 }),
      );
      slab.position.z = -0.022;
      g.add(slab, m);
      S.add(g);
      return { g, m, c, d, k: 0, seen: -1 };
    });
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 1, 10),
      new THREE.MeshBasicMaterial({ color: 0xff4b14, transparent: true }),
    );
    S.add(beam);
    const Qlie = new Quat().setFromEuler(new Eul(-1.02, 0.0, 0.62, 'XYZ')),
      Qup = new Quat(),
      Qt = new Quat(),
      turn = new Quat().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2),
      nz = new THREE.Vector3(),
      v = new THREE.Vector3(),
      base0 = new THREE.Vector3(),
      show = new THREE.Vector3(),
      E = new Eul();
    let on = false,
      id = 0,
      prog = 0,
      soft = 0,
      mx = 0,
      my = 0,
      Wd = 1,
      Hd = 1,
      tall = false,
      lastDraw = 0,
      sx = 1;
    const size = () => {
      Wd = host.clientWidth;
      Hd = host.clientHeight;
      if (!Wd) return;
      R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
      R.setSize(Wd, Hd, false);
      cam.aspect = Wd / Hd;
      tall = Wd / Hd < 1;
      cam.position.set(0, 0, tall ? 11.5 : 11);
      cam.updateProjectionMatrix();
    };
    function frame(ms) {
      const t = ms / 1000;
      soft += (prog - soft) * 0.14;
      const p = soft,
        vh = 2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.z,
        vw = vh * cam.aspect;
      const lie = sm((p - 0.03) / 0.1) * (1 - sm((p - 0.905) / 0.06)),
        q = ((p - 0.2) / 0.7) * 6;
      sx = tall ? Math.min(1, vw / 3.5) : Math.min(1, vw / 9.4);
      const px = tall ? 0 : vw * 0.22,
        end = p > 0.94;
      E.set(-0.12 + my * 0.1, -0.42 * (1 - lie) + mx * 0.16 + (end ? 0.25 : 0), 0.08);
      Qup.setFromEuler(E);
      ph.quaternion.copy(Qup).slerp(Qlie, lie);
      ph.position.set(tall ? 0 : px + lie * vw * 0.1, tall ? vh * 0.2 - lie * 1.05 * sx : -lie * 1.3 * sx, -lie * 1.4);
      const s = (tall ? 0.8 : 1.08) * sx * (1 - lie * 0.22);
      ph.scale.setScalar(s);
      nz.set(0, 0, 1).applyQuaternion(ph.quaternion);
      base0.copy(ph.position);
      show.set(tall ? 0 : px, tall ? vh * 0.21 : 0.72, 1.25);
      let hot = -1,
        best = 0;
      plates.forEach((o, i) => {
        const d = q - i,
          k = sm(d / 0.3) * (1 - sm((d - 0.82) / 0.3));
        o.k = k;
        if (k > best) {
          best = k;
          hot = i;
        }
        const lift = sm((lie - i * 0.05) * 1.3),
          gap = (0.16 + (5 - i) * 0.3) * lift * s;
        v.copy(base0).addScaledVector(nz, gap + 0.03);
        o.g.position.copy(v).lerp(show, k);
        if (k > 0 && k < 1) o.g.position.y += Math.sin(k * Math.PI) * 0.35;
        Qt.copy(ph.quaternion).multiply(turn);
        E.set(my * 0.12, mx * 0.2 - 0.1 * (1 - k), 0);
        Qup.setFromEuler(E);
        o.g.quaternion.copy(Qt).slerp(Qup, k);
        const sc = (0.52 + (tall ? 0.36 : 0.47) * k) * sx * 1.02 + (tall ? 0.02 : 0.1) * k;
        o.g.scale.setScalar(sc);
        o.g.visible = lie > 0.02 && lift > 0.01;
        o.m.material.opacity = 1;
      });
      beam.visible = best > 0.3 && best < 1.01 && lie > 0.9;
      if (beam.visible) {
        v.copy(plates[hot].g.position).sub(base0);
        const L = v.length();
        beam.position.copy(base0).addScaledVector(v, 0.5);
        beam.scale.set(1, L, 1);
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
        beam.material.opacity = 0.55 + 0.3 * Math.sin(t * 9);
      }
      if (ms - lastDraw > 33) {
        lastDraw = ms;
        if (lie < 0.5) {
          const c = end ? pe : ps;
          phone(c.x, t, end);
          c.tx.needsUpdate = true;
          scr.material.map = c.tx;
        }
        if (hot >= 0) {
          const o = plates[hot];
          if (o.seen < 0 || best < 0.05) o.seen = t;
          o.d(o.c.x, Math.max(0, t - o.seen));
          o.c.tx.needsUpdate = true;
        }
        plates.forEach((o, i) => {
          if (i !== hot && o.seen !== -2 && o.k === 0) {
            o.seen = -1;
          }
        });
      }
      R.render(S, cam);
    }
    const prime = () => {
      plates.forEach(o => {
        o.d(o.c.x, 3);
        o.c.tx.needsUpdate = true;
      });
      phone(ps.x, 0, false);
      phone(pe.x, 0, true);
      ps.tx.needsUpdate = pe.tx.needsUpdate = true;
    };
    const loop = ms => {
      frame(ms);
      if (on) id = requestAnimationFrame(loop);
    };
    size();
    prime();
    document.fonts?.ready.then(prime);
    addEventListener('resize', size);
    new IntersectionObserver(
      ([e]) => {
        on = e.isIntersecting;
        cancelAnimationFrame(id);
        if (on) id = requestAnimationFrame(loop);
      },
      { rootMargin: '100px' },
    ).observe(host);
    addEventListener(
      'pointermove',
      e => {
        mx = (e.clientX / innerWidth) * 2 - 1;
        my = (e.clientY / innerHeight) * 2 - 1;
      },
      { passive: true },
    );
    return {
      set: p => {
        prog = p;
      },
      jump: p => {
        prog = soft = p;
      },
    };
  }
  return { create, draw, W, H, kit: { base, flag, rr, line, mono, head, txt, dot, sm, cl, B, K, O, G, T } };
})();
