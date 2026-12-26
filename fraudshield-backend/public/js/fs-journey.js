// js/fs-journey.js : one message, followed by scroll through six scenes.
//   lift  ->  load  ->  drive (six checks)  ->  road (three verdicts)  ->  ship (the inbox)  ->  plane (wipe to white)
// All machines are modelled here from basic shapes. There are no image files and no third-party artwork.
window.FSJourney = (() => {
  const T = THREE, PI = Math.PI;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const ease = k => k * k * (3 - 2 * k);
  const E = (t, a, b) => ease(seg(t, a, b));
  const END = 19;                       // length of the journey in screens
  const ZT = 6;                         // depth of the lane the truck stands in
  const INK = '#0F1114';

  // ── materials
  const std = (color, rough = .6, metal = 0, more = {}) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...more });
  let M;
  function materials() {
    M = {
      ink: std('#17191d', .5, .25), dark: std('#0c0d10', .7, .1), rubber: std('#121315', .92), steel: std('#8d949c', .35, .85), rim: std('#a9afb6', .32, .8),
      chrome: std('#dfe4e8', .18, .95), blue: std('#1a2be6', .42, .12), deep: std('#101a7a', .5, .15), glass: std('#33434f', .08, .55), white: std('#eceded', .62, .05),
      navy: std('#1c2f6b', .6, .08), orange: std('#ff5a1c', .55, .05), light: std('#fff2c8', .3, 0, { emissive: '#ffd98a', emissiveIntensity: .7 }), red: std('#b3140f', .4, 0, { emissive: '#7a0800', emissiveIntensity: .5 })
    };
  }
  const mesh = (g, m, x = 0, y = 0, z = 0, p) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; if (p) p.add(o); return o; };
  const box = (p, m, w, h, d, x, y, z) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z, p);
  // side profile (x, y points) pulled along z, centred on z = 0
  function profile(p, m, pts, depth, z = 0, bevel = .06) {
    const s = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)));
    const g = new T.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
    return mesh(g, m, 0, 0, z - depth / 2 + bevel, p);
  }
  function rod(p, m, r) { const o = mesh(new T.CylinderGeometry(r, r, 1, 14), m, 0, 0, 0, p); o.aim = (a, b) => { const d = b.clone().sub(a); o.position.copy(a).addScaledVector(d, .5); o.scale.y = d.length(); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); }; return o; }
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
  const hazard = () => canvasTex(256, 32, (x, w, h) => { x.fillStyle = '#15171b'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffb21a'; for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 32, h); x.lineTo(i * 32 + 16, h); x.lineTo(i * 32 + 48, 0); x.lineTo(i * 32 + 32, 0); x.fill(); } });

  function wheel(p, r, w, x, y, z) {
    const g = new T.Group(); g.position.set(x, y, z); p.add(g);
    const tyre = mesh(new T.TorusGeometry(r * .76, r * .24, 12, 40), M.rubber, 0, 0, 0, g); tyre.scale.z = w / (r * .48);
    const tread = mesh(new T.CylinderGeometry(r * .965, r * .965, w * .74, 40, 1, true), M.rubber, 0, 0, 0, g); tread.rotation.x = PI / 2;
    const hub = mesh(new T.CylinderGeometry(r * .62, r * .62, w * .8, 32), M.dark, 0, 0, 0, g); hub.rotation.x = PI / 2;
    [1, -1].forEach(s => {
      const lip = mesh(new T.TorusGeometry(r * .56, r * .05, 8, 32), M.rim, 0, 0, s * w * .42, g); lip.castShadow = false;
      const cap = mesh(new T.CylinderGeometry(r * .2, r * .26, .08, 20), M.rim, 0, 0, s * w * .44, g); cap.rotation.x = PI / 2;
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, b = mesh(new T.CylinderGeometry(r * .055, r * .055, .07, 8), M.steel, Math.cos(a) * r * .4, Math.sin(a) * r * .4, s * w * .42, g); b.rotation.x = PI / 2; }
    });
    return g;
  }

  // ── container: length along z, doors at +z, base at y = 0
  const CL = 12.2, CW = 2.44, CH = 2.9;
  function container(color, code, { label = false } = {}) {
    const g = new T.Group(), m = std(color, .62, .1), frame = std(color, .55, .12);
    // corrugated walls as one folded ribbon each
    const ribbon = (len, h) => {
      const n = Math.round(len / .30), v = [], idx = [], q = [[0, 0], [.32, 0], [.5, -.055], [.82, -.055], [1, 0]]; let k = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
        const [a, d] = q[j], [b, e] = q[j + 1], u = (i + a) / n * len - len / 2, w = (i + b) / n * len - len / 2;
        v.push(u, 0, d, w, 0, e, w, h, e, u, h, d); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4;
      }
      const r = new T.BufferGeometry(); r.setAttribute('position', new T.Float32BufferAttribute(v, 3)); r.setIndex(idx); r.computeVertexNormals(); return r;
    };
    const side = ribbon(CL - .3, CH - .3);
    const a = mesh(side, m, CW / 2 - .02, .15, 0, g); a.rotation.y = PI / 2; const b = mesh(side, m, -CW / 2 + .02, .15, 0, g); b.rotation.y = -PI / 2;
    const roof = mesh(ribbon(CL - .3, CW - .16), m, CW / 2 - .08, CH - .04, 0, g); roof.rotation.set(-PI / 2, 0, PI / 2);
    box(g, m, CW - .12, CH - .2, CL - .24, 0, CH / 2, 0).scale.set(.93, .98, 1);
    [1, -1].forEach(sx => { [0, 1].forEach(y => box(g, frame, .13, .15, CL, sx * (CW / 2 - .065), y ? CH - .075 : .075, 0)); [1, -1].forEach(sz => box(g, frame, .15, CH, .15, sx * (CW / 2 - .075), CH / 2, sz * (CL / 2 - .075))); });
    [1, -1].forEach(sz => [0, 1].forEach(y => box(g, frame, CW, .15, .15, 0, y ? CH - .075 : .075, sz * (CL / 2 - .075))));
    [1, -1].forEach(sx => [1, -1].forEach(sz => [0, 1].forEach(y => box(g, M.dark, .2, .13, .2, sx * (CW / 2 - .09), y ? CH - .06 : .06, sz * (CL / 2 - .09)))));
    // doors
    const zf = CL / 2 + .01;
    [-1, 1].forEach(s => {
      box(g, m, CW / 2 - .1, CH - .28, .07, s * (CW / 4 - .03), CH / 2, zf - .04);
      for (let i = 0; i < 4; i++) box(g, frame, CW / 2 - .34, .34, .05, s * (CW / 4 - .03), .52 + i * .62, zf);
      [.3, .72].forEach(x => { const r = mesh(new T.CylinderGeometry(.028, .028, CH - .2, 8), M.chrome, s * x, CH / 2, zf + .06, g); r.castShadow = false; box(g, M.steel, .3, .05, .05, s * x + s * .08, 1.12, zf + .09); [.35, 1.4, 2.5].forEach(y => box(g, M.steel, .12, .06, .07, s * x, y, zf + .04)); });
    });
    box(g, M.dark, .03, CH - .3, .09, 0, CH / 2, zf - .02);
    const dt = canvasTex(256, 256, (x, w) => { x.fillStyle = label ? '#1a1c20' : '#fff'; x.textAlign = 'right'; x.font = '600 25px "JetBrains Mono", monospace'; x.fillText(code, w - 8, 30); x.font = '500 17px "JetBrains Mono", monospace'; ['MAX.GR. 30.480 KG', 'TARE     2.250 KG', 'NET     28.230 KG'].forEach((s, i) => x.fillText(s, w - 8, 86 + i * 24)); });
    const dp = mesh(new T.PlaneGeometry(1.02, 1.02), new T.MeshBasicMaterial({ map: dt, transparent: true, depthWrite: false }), .56, 2.12, zf + .035, g); dp.castShadow = false;
    [0, 1].forEach(y => { if (y) { const h = mesh(new T.PlaneGeometry(CW - .1, .13), new T.MeshBasicMaterial({ map: hazard() }), 0, CH - .075, zf + .006, g); h.castShadow = false; } });
    if (label) {
      const side = canvasTex(2048, 440, (x, w, h) => {
        x.fillStyle = '#17191d'; x.textBaseline = 'alphabetic';
        x.font = '600 40px "JetBrains Mono", monospace'; x.fillText('SMS / SAMPLE', 40, 78); x.fillText('FROM VM-BANKXX', 40, h - 40);
        x.font = '700 128px "JetBrains Mono", monospace'; x.fillText('hxxps://kyc-update[.]example', 34, 256, w - 80);
      });
      // visible side after the turn is local +x (it ends up facing the viewer)
      [1, -1].forEach(s => { const p = mesh(new T.PlaneGeometry(CL * .8, CL * .8 * 440 / 2048), new T.MeshBasicMaterial({ map: side, transparent: true, opacity: .9, depthWrite: false }), s * (CW / 2 + .015), CH / 2 + .05, 0, g); p.rotation.y = s * PI / 2; p.castShadow = false; });
    }
    return g;
  }

  // ── reach stacker, facing +x, origin on the ground at its centre
  function stacker() {
    const g = new T.Group(), wheels = [], hz = new T.MeshStandardMaterial({ map: hazard(), roughness: .6 });
    profile(g, M.blue, [[-3.7, 1.0], [-3.85, 1.5], [-3.7, 2.55], [-3.3, 2.95], [-2.1, 2.95], [-1.75, 2.4], [-1.45, 1.95], [2.1, 1.95], [2.9, 2.15], [3.7, 1.95], [4.05, 1.5], [3.9, 1.05], [3.3, 1.75], [2.6, 1.98], [1.9, 1.7], [1.4, .8], [-1.5, .8], [-1.9, 1.5], [-2.7, 1.8], [-3.4, 1.4]], 3.1, 0, .1);
    box(g, M.dark, 5.4, .5, 2.5, 0, 1.15, 0); box(g, M.dark, 1.5, .35, .06, -.2, 1.6, 1.57); box(g, M.steel, .9, .08, .5, 1.1, 1.0, 1.55); box(g, M.steel, .9, .08, .5, 1.1, .6, 1.55);
    [-1, 1].forEach(s => { wheels.push(wheel(g, .92, .7, -2.65, .92, s * 1.4)); wheels.push(wheel(g, .98, .62, 2.65, .98, s * 1.15)); wheels.push(wheel(g, .98, .62, 2.65, .98, s * 1.85)); });
    // cab
    profile(g, M.ink, [[-.95, 1.95], [-.95, 3.75], [-.75, 3.95], [.55, 3.95], [.72, 3.7], [.95, 2.4], [.95, 1.95]], 1.5, .55, .04);
    profile(g, M.glass, [[-.78, 2.35], [-.78, 3.62], [.48, 3.66], [.72, 2.5], [.72, 2.35]], 1.56, .55, .01);
    box(g, M.dark, .07, 1.6, 1.6, -.05, 3.0, .55); box(g, M.light, .12, .16, .4, .72, 3.95, .55);
    const beacon = mesh(new T.CylinderGeometry(.1, .12, .24, 12), M.orange, -3.0, 3.1, .9, g); beacon.castShadow = false;
    const nm = canvasTex(1024, 128, (x) => { x.fillStyle = '#fff'; x.font = '700 104px Oxanium, Arial'; x.textBaseline = 'middle'; x.fillText('FRAUDSHIELD', 10, 70); });
    const nmat = new T.MeshBasicMaterial({ map: nm, transparent: true, depthWrite: false });
    const n1 = mesh(new T.PlaneGeometry(2.2, .275), nmat, .1, 1.4, 1.62, g); n1.castShadow = false;
    box(g, M.blue, 1.1, 1.6, .5, -2.45, 3.2, .75); box(g, M.blue, 1.1, 1.6, .5, -2.45, 3.2, -.75);
    // boom
    const piv = new T.Vector3(-2.5, 3.85, 0), boom = new T.Group(); boom.position.copy(piv); g.add(boom);
    profile(boom, M.ink, [[-1.1, -.35], [-.7, .55], [6.6, .5], [6.6, -.5], [1.2, -.62]], 1.05, 0, .05);
    box(boom, M.dark, .28, 1.12, 1.16, 6.5, 0, 0); const n2 = mesh(new T.PlaneGeometry(4.2, .525), nmat, 3.7, 0, .54, boom); n2.castShadow = false;
    const inner = new T.Group(); boom.add(inner); box(inner, M.ink, 7, .72, .74, -3.5, 0, 0); box(inner, M.dark, .5, .95, .95, 0, -.05, 0);
    // spreader hangs from the boom head; its beam runs along z like the container
    const head = new T.Group(); g.add(head);
    const yoke = mesh(new T.CylinderGeometry(.34, .5, .6, 20), M.dark, 0, -.35, 0, head); yoke.castShadow = true;
    profile(head, M.ink, [[-1.1, -1.32], [1.1, -1.32], [.35, -.5], [-.35, -.5]], .9, 0, .04);
    box(head, M.ink, .95, .42, 11.6, 0, -1.4, 0); box(head, M.dark, 1.15, .5, 3.4, 0, -1.38, 0);
    [-1, 1].forEach(s => { box(head, hz, CW + .02, .34, .3, 0, -1.36, s * 6.0); [-1, 1].forEach(q => box(head, M.dark, .16, .3, .2, q * 1.08, -1.58, s * 6.0)); });
    const cyl = [-1, 1].map(() => rod(g, M.dark, .2)), ram = [-1, 1].map(() => rod(g, M.chrome, .13));
    g.setHead = (hx, hy) => {
      const dx = hx - piv.x, dy = hy - piv.y, a = Math.atan2(dy, dx), len = Math.hypot(dx, dy);
      boom.rotation.z = a; inner.position.x = len; head.position.set(hx, hy, 0);
      [-1, 1].forEach((s, i) => { const lo = new T.Vector3(1.15, 1.9, s * .85), hi = new T.Vector3(piv.x + Math.cos(a) * 4.3 + Math.sin(a) * .5, piv.y + Math.sin(a) * 4.3 - Math.cos(a) * .5, s * .62), mid = lo.clone().lerp(hi, .58); cyl[i].aim(lo, mid); ram[i].aim(mid, hi); });
    };
    g.wheels = wheels; g.head = head; return g;
  }

  // ── truck: trailer and tractor are separate so the truck can bend on the road. Both face +x.
  const DECK = 1.28;
  function truck() {
    const trailer = new T.Group(), tractor = new T.Group(), wheels = [];
    [-1, 1].forEach(s => { box(trailer, M.ink, 12.3, .26, .16, 0, DECK - .15, s * .5); box(trailer, M.ink, 4, .2, .16, -4, DECK - .4, s * .5); });
    for (let i = 0; i < 9; i++) box(trailer, M.dark, .14, .16, 2.4, -5.9 + i * 1.47, DECK - .12, 0);
    [-4.95, -3.65, -2.35].forEach(x => [-1, 1].forEach(s => wheels.push(wheel(trailer, .54, .42, x, .54, s * 1.0))));
    box(trailer, M.dark, .1, .5, 2.3, -6.1, .72, 0); [-1, 1].forEach(s => { box(trailer, M.red, .06, .14, .42, -6.17, .95, s * .85); box(trailer, M.steel, .12, .85, .12, 2.6, .72, s * .9); [0, 1].forEach(k => box(trailer, M.steel, 3.6, .09, .05, .1, .55 + k * .3, s * 1.2)); [-1.4, .1, 1.6].forEach(x => box(trailer, M.steel, .08, .6, .05, x, .75, s * 1.18)); });
    box(trailer, M.ink, .9, .55, 1.9, 1.5, .85, 0);
    // tractor: origin at the fifth wheel
    box(tractor, M.dark, 5.4, .3, 1.0, 1.6, .85, 0); box(tractor, M.steel, .9, .12, .9, 0, 1.1, 0);
    [-1, 1].forEach(s => { [-.35].forEach(x => wheels.push(wheel(tractor, .56, .6, x, .56, s * .95))); wheels.push(wheel(tractor, .56, .38, 3.45, .56, s * 1.03)); const t = mesh(new T.CylinderGeometry(.33, .33, 1.35, 20), M.steel, 1.5, .72, s * .95, tractor); t.rotation.z = PI / 2; });
    profile(tractor, M.ink, [[2.25, .95], [2.25, 3.55], [2.5, 3.9], [3.7, 3.72], [4.12, 3.2], [4.34, 2.0], [4.45, 1.75], [4.5, .62], [4.1, .55], [4.02, .95], [3.75, 1.2], [3.15, 1.2], [2.88, .95]], 2.42, 0, .07);
    profile(tractor, M.glass, [[3.05, 2.2], [3.05, 3.1], [3.62, 3.1], [3.98, 2.7], [4.02, 2.2]], 2.46, 0, .005);
    const ws = box(tractor, M.glass, .05, 1.05, 2.05, 4.25, 2.72, 0); ws.rotation.z = .2;
    box(tractor, M.dark, .5, .1, 2.3, 4.05, 3.6, 0); box(tractor, M.steel, .06, .5, 1.6, 4.5, 1.25, 0);
    for (let i = 0; i < 4; i++) box(tractor, M.dark, .07, .05, 1.62, 4.53, 1.08 + i * .13, 0);
    [-1, 1].forEach(s => { box(tractor, M.light, .06, .2, .42, 4.53, .82, s * .9); box(tractor, M.dark, .14, .75, .28, 3.95, 2.75, s * 1.42); box(tractor, M.steel, .03, .05, .8, 3.0, 2.0, s * 1.215).scale.z = .02; [0, 1].forEach(k => box(tractor, M.steel, .7, .06, .1, 3.0, .72 + k * .3, s * 1.18)); });
    profile(tractor, M.ink, [[2.3, 3.5], [2.4, 4.05], [3.0, 4.02], [3.65, 3.72]], 2.1, 0, .05);
    const st = mesh(new T.CylinderGeometry(.09, .09, 2.2, 12), M.chrome, 2.05, 2.2, .95, tractor); st.castShadow = true;
    const fs = canvasTex(256, 256, x => { x.fillStyle = '#fff'; x.font = '700 120px Oxanium, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('FS', 128, 134); });
    const f1 = mesh(new T.PlaneGeometry(.7, .7), new T.MeshBasicMaterial({ map: fs, transparent: true, depthWrite: false }), 2.65, 2.62, 1.225, tractor); f1.castShadow = false;
    const fold = box(tractor, M.ink, .1, 1.0, 2.0, 2.2, 3.2, 0); fold.castShadow = false;
    return { trailer, tractor, wheels };
  }

  // ── road, seen from above. Arrives from the left, bends down the screen, with a branch to the right.
  const RW = 13, R = 24, X0 = 4, XV = X0 + R, ZB = ZT + 14;
  function path(s) { // s = distance; 0 is the truck's parking place
    if (s <= X0) return [s, ZT, 0];
    const arc = R * PI / 2, k = s - X0;
    if (k < arc) { const a = k / R; return [X0 + Math.sin(a) * R, ZT + R - Math.cos(a) * R, a]; }
    return [XV, ZT + R + (k - arc), PI / 2];
  }
  function road() {
    const g = new T.Group(), flat = (pts, m, y) => { const o = new T.Mesh(new T.ShapeGeometry(new T.Shape(pts.map(([x, z]) => new T.Vector2(x, -z))), 24), m); o.rotation.x = -PI / 2; o.position.y = y; g.add(o); return o; };
    const mat = new T.MeshBasicMaterial({ color: '#0b0b0d' }), edge = new T.MeshBasicMaterial({ color: '#1b1c1f' }), h = RW / 2;
    const band = (o1, o2) => { const a = [], b = []; for (let s = -160; s <= X0; s += 20) { a.push([s, ZT + o1]); b.push([s, ZT + o2]); } for (let i = 0; i <= 40; i++) { const q = i / 40 * PI / 2; a.push([X0 + Math.sin(q) * (R - o1), ZT + R - Math.cos(q) * (R - o1)]); b.push([X0 + Math.sin(q) * (R - o2), ZT + R - Math.cos(q) * (R - o2)]); } a.push([XV - o1, 330]); b.push([XV - o2, 330]); return a.concat(b.reverse()); };
    flat(band(-h, h), mat, 0); flat([[XV - 3, ZB - h], [260, ZB - h], [260, ZB + h], [XV - 3, ZB + h]], mat, 0);
    // soft corners where the branch leaves the bend
    const q = (a, c, b) => { const o = []; for (let i = 0; i <= 14; i++) { const t = i / 14, u = 1 - t; o.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); } return o; };
    const aj = .62, on = [X0 + Math.sin(aj) * (R + h), ZT + R - Math.cos(aj) * (R + h)], cx = on[0] + (ZB - h - on[1]) / Math.tan(aj);
    flat([...q(on, [cx, ZB - h], [cx + 9, ZB - h]), [cx + 9, ZB], [XV - 4, ZB]], mat, .001);
    flat([...q([XV + h, ZB + h + 5], [XV + h, ZB + h], [XV + h + 5, ZB + h]), [XV, ZB]], mat, .001);
    // edge lines
    [[-h + .45, -h + .55], [h - .55, h - .45]].forEach(([a, b]) => flat(band(a, b), edge, .002));
    // no edge line across the mouth of the branch
    { const a = [], b = []; for (let i = 0; i <= 20; i++) { const k = lerp(aj, 1.44, i / 20); a.push([X0 + Math.sin(k) * (R + h + .02), ZT + R - Math.cos(k) * (R + h + .02)]); b.push([X0 + Math.sin(k) * (R + h - .8), ZT + R - Math.cos(k) * (R + h - .8)]); } flat(a.concat(b.reverse()), mat, .003); }
    // dashes
    const n = 150, d = new T.InstancedMesh(new T.PlaneGeometry(2.1, .28), new T.MeshBasicMaterial({ color: '#2b2c30' }), n * 2 + 60), o = new T.Object3D(); let k = 0;
    for (let i = 0; i < n; i++) { const [x, z, a] = path(-120 + i * 3.1 * 2); [-2.4, 2.4].forEach(w => { o.position.set(x - Math.sin(a) * w, .004, z + Math.cos(a) * w); o.rotation.set(-PI / 2, 0, -a); o.updateMatrix(); d.setMatrixAt(k++, o.matrix); }); }
    for (let i = 0; i < 30; i++) [-2.4, 2.4].forEach(w => { o.position.set(XV + 12 + i * 6.2, .004, ZB + w); o.rotation.set(-PI / 2, 0, 0); o.updateMatrix(); d.setMatrixAt(k++, o.matrix); });
    g.add(d);
    // painted island
    const isl = new T.MeshBasicMaterial({ color: '#2b2c30' });
    for (let i = 0; i < 5; i++) { const y = ZB - 1.4 + i * 1.25, w = 3.1 - i * .6; [[-1, 1]].forEach(() => { [1, -1].forEach(s => { const b = new T.Mesh(new T.PlaneGeometry(Math.max(.3, w), .26), isl); b.position.set(XV + 7.4 + s * w * .32, .005, y + .35); b.rotation.set(-PI / 2, 0, s * .8); g.add(b); }); }); }
    return g;
  }

  // ── ship from above: long axis on z, bow toward +z (down the screen)
  function ship() {
    const g = new T.Group(), BAYS = 13, PITCH = 13.6, ROWS = 5, HL = BAYS * PITCH / 2, HW = 9.2;
    const hull = new T.Shape(); const y0 = -HL - 12, y1 = HL + 10;
    hull.moveTo(-HW + 1.5, -y0); hull.lineTo(-HW, -(y0 + 5)); hull.lineTo(-HW, -(y1 - 8)); hull.bezierCurveTo(-HW, -(y1 + 6), -3, -(y1 + 15), 0, -(y1 + 17)); hull.bezierCurveTo(3, -(y1 + 15), HW, -(y1 + 6), HW, -(y1 - 8)); hull.lineTo(HW, -(y0 + 5)); hull.lineTo(HW - 1.5, -y0);
    const hm = mesh(new T.ExtrudeGeometry(hull, { depth: 3, bevelEnabled: true, bevelSize: .35, bevelThickness: .35, bevelSegments: 2 }), std('#123a63', .7, .1), 0, 0, 0, g); hm.rotation.x = -PI / 2;
    const deck = std('#1b5a8c', .75, .05), rail = std('#d8e2ea', .5, .2), steel = std('#0f2f50', .6, .3);
    box(g, deck, HW * 2 - 1.6, .3, HL * 2 + 6, 0, 3.5, 0);
    for (let i = 0; i <= BAYS; i++) { const z = -HL + i * PITCH; box(g, steel, HW * 2 - .4, 1.1, .8, 0, 4, z); [-1, 1].forEach(s => { box(g, rail, .5, 1.5, 1.6, s * (HW - .75), 4.2, z); box(g, rail, 1.4, .3, .25, s * (HW - 2.1), 4.7, z + .55); box(g, rail, .1, .5, PITCH - 1.6, s * (HW - .28), 4.0, z + PITCH / 2); }); }
    // containers, coloured as verdicts would be: most of them ordinary
    const pal = ['#e9ebee', '#1c2fd0', '#3f86e8', '#1f2a78', '#e9ebee', '#2fa36b', '#8fb8f0', '#1c2fd0', '#c9d3de', '#e9ebee'], n = BAYS * ROWS;
    const bodies = new T.InstancedMesh(new T.BoxGeometry(2.62, 3, 12), std('#ffffff', .62, .05), n), ribs = new T.InstancedMesh(new T.BoxGeometry(2.5, .1, .13), std('#ffffff', .6, .05), n * 26), o = new T.Object3D(), c = new T.Color();
    bodies.castShadow = bodies.receiveShadow = ribs.receiveShadow = true; const hot = []; let k = 0, r = 0;
    for (let b = 0; b < BAYS; b++) for (let q = 0; q < ROWS; q++) {
      const seed = Math.floor(Math.abs(Math.sin(b * 12.9 + q * 78.2) * 4375.5) % 1 * pal.length); let col = pal[seed], kind = '';
      if ((b === 6 && q === 2) || (b === 2 && q === 4) || (b === 10 && q === 0)) { col = '#e5261f'; kind = 'm'; } else if ((b * 5 + q * 11) % 17 === 4) { col = '#ffb42a'; }
      const x = (q - 2) * 2.95, z = -HL + (b + .5) * PITCH; c.set(col);
      o.position.set(x, 5.2, z); o.rotation.set(0, 0, 0); o.updateMatrix(); bodies.setMatrixAt(k, o.matrix); bodies.setColorAt(k, c); if (kind) hot.push([x, z]);
      for (let i = 0; i < 26; i++) { o.position.set(x, 6.72, z - 5.75 + i * .46); o.updateMatrix(); ribs.setMatrixAt(r, o.matrix); ribs.setColorAt(r++, c); } k++;
    }
    g.add(bodies, ribs);
    // bridge at the stern, mast and hatches at the bow
    box(g, std('#eef2f5', .5, .05), HW * 2 + 2.5, 3.4, 4.2, 0, 7.4, -HL - 5.4); box(g, M.glass, HW * 2 + 1.5, .6, .5, 0, 8.6, -HL - 3.2); box(g, std('#eef2f5', .5, .05), 5, 5, 3.4, 0, 9, -HL - 8.4); box(g, M.orange, 3, 1.2, 2, 0, 11.6, -HL - 8.4);
    box(g, rail, .5, 5, .5, 0, 6, HL + 14); box(g, steel, 5, 1, 3, 0, 4, HL + 10); [-1, 1].forEach(s => mesh(new T.CylinderGeometry(.7, .7, 1, 16), rail, s * 3, 4.2, HL + 14, g));
    const rings = hot.map(([x, z]) => { const m = new T.Mesh(new T.TorusGeometry(1, .06, 6, 48), new T.MeshBasicMaterial({ color: '#ff4b3a', transparent: true })); m.rotation.x = PI / 2; m.position.set(x, 9, z); g.add(m); return m; });
    g.rings = rings; g.len = [y0, y1 + 17]; g.half = HW; return g;
  }

  const NOISE = `float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float s=0.,a=.5; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<OCT;i++){ s+=a*n(p); p=m*p*2.03+3.7; a*=.5; } return s; }`;
  const full = (frag, uniforms, oct = 5, transparent = true) => { const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent, depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `#define OCT ${oct}\n${NOISE}\n${frag}` })); m.frustumCulled = false; return m; };

  const ocean = u => full(`varying vec2 v; uniform vec2 half_, c; uniform vec4 hull; uniform float t, k;
    void main(){ vec2 w = c + vec2(v.x, -v.y) * half_;                       // world x, z
      vec2 p = vec2(w.x, w.y - t * 5.);
      vec2 q = vec2(fbm(p*.045 + t*.05), fbm(p*.045 + 5.2 - t*.04)); float f = fbm(p*.075 + q*2.2);
      float big = fbm(p*.011 + 4.); vec3 col = mix(vec3(.0,.055,.27), vec3(.005,.20,.66), f*.85 + big*.35 - .12);
      float near = clamp(34. / half_.y, .0, 1.), r = 1. - abs(2.*fbm(p*mix(.05, .13, near) + q*1.9) - 1.); col += vec3(.04,.15,.32) * pow(r, 6.) * mix(.12, .30, near);
      col += vec3(.0,.05,.13) * (fbm(p*.5 + q*3.) - .5) * 1.2;
      float along = smoothstep(hull.w + 2., hull.w - 14., w.y) ;              // behind the bow
      float bow = clamp((hull.w - w.y) / 40., 0., 1.), edge = hull.y * mix(.1, 1., smoothstep(0., .62, bow));
      float past = max(hull.z - w.y, 0.);                                     // distance behind the stern
      float d = abs(w.x) - edge, spread = 1.4 + bow * 2.6 + past * .055;
      float lace = 1. - abs(2.*fbm(vec2(w.x*.34 + q.x*2., w.y*.16 - t*1.7)) - 1.); lace = pow(lace, 3.6);
      float side = exp(-max(d, 0.) / spread) * step(-1., d) * along * smoothstep(9., .0, past);
      float v_ = exp(-pow((abs(w.x) - edge - 2. - (hull.w - w.y) * .16) / (2.2 + (hull.w - w.y) * .03), 2.)) * along;
      float wake = smoothstep(hull.y * 1.15 + past*.07, hull.y * .35, abs(w.x)) * smoothstep(0., 4., past) * exp(-past / 150.);
      float foam = side * lace * 2.1 + side * exp(-max(d,0.)*1.4) * (.12 + .5 * fbm(vec2(w.x*.6, w.y*.3 - t*2.))) + v_ * lace * .35 + wake * (lace * 1.1 + .16);
      foam += smoothstep(.72, .86, fbm(p*.05 + 20.)) * pow(r, 7.) * .55;
      col = mix(col, vec3(.86,.94,1.), clamp(foam, 0., .92));
      col *= 1. - .22 * dot(v, v) * .5; gl_FragColor = vec4(col, 1.); }`, u, 5, false);

  const clouds = u => full(`varying vec2 v; uniform float t, k, asp;
    void main(){ vec2 p = vec2(v.x * asp, v.y); float a = 0.; vec3 col = vec3(.86,.83,.96);
      for (int i = 0; i < 2; i++){ float s = 1. + float(i) * .8; vec2 q = p * (1.15 / (.55 + k*.6)) * s + vec2(t*.03*s + float(i)*7., k*1.1*s);
        float f = fbm(q + fbm(q*1.7 + 3.) * .7); float edge = .92 - k * 1.05 + (1. - smoothstep(.0, 1.25, length(p*vec2(.6,1.)))) * .22 * (1. - k);
        float m = smoothstep(edge, edge + .26, f); float lit = smoothstep(.25, .8, fbm(q*1.2 + vec2(.22,.28))); vec3 cc = mix(vec3(.80,.78,.95), vec3(1.), clamp(lit*.8 + m*.45, 0., 1.)); col = mix(col, cc, m); a = max(a, m); }
      a = max(a, smoothstep(.72, 1., k)); gl_FragColor = vec4(col, a); }`, u, 5);

  // ── plane from above, nose toward +x
  function plane() {
    const g = new T.Group(), w = std('#f3f4f6', .38, .12), grey = std('#c3c8ce', .4, .3);
    const pr = [[0, -37], [.5, -36], [1.5, -31], [2.9, -22], [3.75, -12], [3.9, 0], [3.9, 22], [3.6, 28], [2.9, 32], [2.3, 34], [1.6, 35.4], [.9, 36.3], [.35, 36.7], [0, 36.8]].map(([r, y]) => new T.Vector2(r, y));
    const body = mesh(new T.LatheGeometry(pr, 40), w, 0, 0, 0, g); body.rotation.z = -PI / 2;
    const slab = (pts, d, m, y) => { [1, -1].forEach(s => { const sh = new T.Shape(pts.map(([x, z]) => new T.Vector2(x, z * s))); const o = mesh(new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: .18, bevelThickness: .16, bevelSegments: 2 }), m, 0, y, 0, g); o.rotation.x = -PI / 2; }); };
    slab([[13, 2], [-13, 48], [-19.5, 48], [-15, 26], [-9.5, 12], [-8, 2]], .7, w, .2);
    slab([[-13, 48], [-13.9, 49.6], [-19.8, 49.6], [-19.5, 48]], .7, M.blue, .2);
    slab([[-26, 1], [-35, 15], [-38.5, 15], [-34.5, 1]], .5, w, 1.2); slab([[-35, 15], [-35.7, 16.2], [-38.8, 16.2], [-38.5, 15]], .5, M.orange, 1.2);
    // control-surface lines and tail fin
    [1, -1].forEach(s => { const l = (x1, z1, x2, z2, y) => { const a = new T.Vector3(x1, y, z1 * s), b = new T.Vector3(x2, y, z2 * s), r = rod(g, grey, .07); r.aim(a, b); r.castShadow = false; }; l(-5.5, 5, -12.6, 25, 1.15); l(-12.6, 25, -16.9, 47, 1.15); l(9, 6, -11.5, 42, 1.15); l(-4.5, 11, -9.3, 11.8, 1.15); l(-9.5, 25, -14.6, 25.8, 1.15); l(-33, 4, -37, 14, 1.95); });
    const fin = new T.Shape([[-24, 0], [-33, 9.5], [-37.5, 9.5], [-36, 0]].map(([x, y]) => new T.Vector2(x, y))); mesh(new T.ExtrudeGeometry(fin, { depth: .5, bevelEnabled: true, bevelSize: .1, bevelThickness: .1 }), M.blue, 0, 2, -.25, g);
    [[14.5, 9.5], [27, 2.5]].forEach(([z, x]) => [1, -1].forEach(s => { const e = mesh(new T.CylinderGeometry(1.75, 1.35, 7, 28), w, x, -1.6, z * s, g); e.rotation.z = -PI / 2; const f = mesh(new T.CylinderGeometry(1.78, 1.78, .5, 28), grey, x + 3.4, -1.6, z * s, g); f.rotation.z = -PI / 2; const i = mesh(new T.CircleGeometry(1.4, 28), M.dark, x + 3.7, -1.6, z * s, g); i.rotation.y = PI / 2; box(g, w, 5.5, .8, .6, x - 2.8, -.4, z * s); }));
    const ck = new T.Shape(); ck.moveTo(30.2, -2.1); ck.quadraticCurveTo(33, 0, 30.2, 2.1); ck.lineTo(28.8, 2.3); ck.quadraticCurveTo(31, 0, 28.8, -2.3); const cg = mesh(new T.ShapeGeometry(ck, 12), M.glass, 0, 4.3, 0, g); cg.rotation.x = -PI / 2; 
    const tx = canvasTex(1024, 128, x => { x.fillStyle = INK; x.font = '700 96px Oxanium, Arial'; x.textBaseline = 'middle'; x.fillText('FRAUDSHIELD', 20, 70); }); const tp = mesh(new T.PlaneGeometry(20, 2.5), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }), 11, 4.0, 0, g); tp.rotation.x = -PI / 2; tp.castShadow = false;
    // everything behind the wings is white: this is what wipes the clouds away
    const ws = new T.Shape([[-400, -170], [-49, -170], [-15, -46], [6, -4], [6, 4], [-15, 46], [-49, 170], [-400, 170]].map(([x, y]) => new T.Vector2(x, y))); const wm = new T.Mesh(new T.ShapeGeometry(ws), new T.MeshBasicMaterial({ color: '#ffffff' })); wm.rotation.x = -PI / 2; wm.position.y = -12; g.add(wm);
    return g;
  }

  // ── stage
  function create(section, hooks = {}) {
    const stage = section.querySelector('.j-stage'), canvas = section.querySelector('.j-canvas');
    let rn; try { rn = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return null; }
    materials();
    rn.shadowMap.enabled = true; rn.shadowMap.type = T.PCFShadowMap; rn.autoClear = false; rn.setClearColor(0, 0);
    // soft studio light for reflections
    const envS = new T.Scene(); envS.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: '#8f97a3', side: T.BackSide })));
    [[0, 16, 0, 16, 2, 16, 3.2], [-14, 5, 6, 2, 10, 10, 1.8], [12, 6, 12, 8, 8, 2, 2.6], [0, -16, 0, 24, 1, 24, .25]].forEach(([x, y, z, w, h, d, i]) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(i, i, i) })); m.position.set(x, y, z); envS.add(m); });
    const pm = new T.PMREMGenerator(rn), env = pm.fromScene(envS, .04).texture; pm.dispose();
    const light = (s, dir, amb, sh) => { s.environment = env; s.environmentIntensity = amb; const l = new T.DirectionalLight('#fff', dir); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); const c = l.shadow.camera; c.left = c.bottom = -sh; c.right = c.top = sh; c.near = 1; c.far = 260; l.shadow.bias = -.0006; l.shadow.normalBias = .04; l.shadow.radius = 3; s.add(l, l.target); return l; };

    // scene 1: machines and road
    const s1 = new T.Scene(), l1 = light(s1, 2.3, .62, 17), cam = new T.PerspectiveCamera(4, 1, 20, 3000);
    const rig = stacker(); s1.add(rig);
    const boxA = container('#e4e5e4', 'FSMU 040044', { label: true }), boxB = container('#1b2f7a', 'FSMU 118207'), boxC = container('#f2601d', 'FSMU 552913'); s1.add(boxA, boxB, boxC);
    const tk = truck(); s1.add(tk.trailer, tk.tractor);
    const rd = road(); s1.add(rd); const shade = new T.Mesh(new T.PlaneGeometry(600, 600), new T.ShadowMaterial({ opacity: .3 })); shade.rotation.x = -PI / 2; shade.position.set(0, .01, 100); shade.receiveShadow = true; s1.add(shade);
    const beamTex = canvasTex(256, 4, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(26,43,255,0)'); g.addColorStop(.93, 'rgba(26,43,255,.55)'); g.addColorStop(.965, 'rgba(120,140,255,1)'); g.addColorStop(1, 'rgba(26,43,255,1)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    const beam = new T.Mesh(new T.PlaneGeometry(3.6, CH - .06), new T.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false })); s1.add(beam);

    // scene 2: ship
    const s2 = new T.Scene(), l2 = light(s2, 1.75, .36, 60), cam2 = new T.PerspectiveCamera(4, 1, 20, 12000), uO = { half_: { value: new T.Vector2() }, c: { value: new T.Vector2() }, hull: { value: new T.Vector4() }, t: { value: 0 }, k: { value: 0 } };
    const sea = ocean(uO); sea.renderOrder = -5; s2.add(sea); const sh = ship(); s2.add(sh); uO.hull.value.set(0, sh.half + .3, sh.len[0], sh.len[1]);
    // scene 3: clouds and plane
    const s3 = new T.Scene(), l3 = light(s3, 1.0, .5, 60), cam3 = new T.PerspectiveCamera(4, 1, 20, 3000), uC = { t: { value: 0 }, k: { value: 0 }, asp: { value: 1 } }; const cl = clouds(uC); cl.renderOrder = -5; const s3c = new T.Scene(); s3c.add(cl); const pl = plane(); s3.add(pl); l3.position.set(-30, 90, -40);

    const q = s => section.querySelector(s), floor = q('.j-floor'), ghost = q('.j-ghost'), gauge = q('.j-gauge'), num = q('#risk'), track = q('.j-track'), st = [...section.querySelectorAll('.station')], left = q('.j-left'), right = q('.j-right'), rlist = q('.j-right > *'), seaT = q('.j-sea'), RISK = st.map(s => +s.dataset.risk);
    const show = (el, o) => { el.style.opacity = o; el.style.visibility = o < .01 ? 'hidden' : 'visible'; };
    let W = 1, H = 1, asp = 1, cur = -1, want = 0, spinA = 0, clock = 0, lastMs = 0, ghostW = 0, seaH = 0, rightH = 0, roadH = 0;
    function size() {
      W = stage.clientWidth; H = stage.clientHeight; asp = W / H; rn.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); rn.setSize(W, H, false); [cam, cam2, cam3].forEach(c => { c.aspect = asp; });
      ghostW = ghost.offsetWidth; seaH = seaT.offsetHeight; rightH = right.clientHeight; roadH = rlist.offsetHeight; uC.asp.value = asp;
    }
    function aim(c, x, y, z, vh, pitch) { const d = vh / 2 / Math.tan(c.fov * PI / 360), s = Math.sin(pitch), k = Math.cos(pitch); c.position.set(x, y + d * s, z + d * k); c.up.set(0, k, -s); c.near = d * .4; c.far = d * 2 + 400; c.lookAt(x, y, z); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
    const pv = new T.Vector3(), py = z => { pv.set(0, 0, z).project(cam); return (1 - pv.y) / 2 * H; };

    function draw(t, speed) {
      const wide = asp > 1.05, fitH = (h, w) => Math.max(h, w / asp);
      // ── lift
      const arrive = 1 - Math.pow(1 - seg(t, -.75, .75), 3), low = E(t, .75, 1.25), up = E(t, 1.4, 2.0), turn = E(t, 2.0, 2.95), drop = E(t, 3.5, 3.95), free = E(t, 4.05, 4.5), go = E(t, 4.5, 5.6);
      let hy = lerp(10.4, CH * 2 + 1.55, low); hy = lerp(hy, 10.9, up); hy = lerp(hy, 9.2, turn); hy = lerp(hy, DECK + CH + 1.55, drop); hy = lerp(hy, 9.6, free);
      const hx = lerp(7.3, 6, turn), sx = lerp(-34, 0, arrive) - go * 46;
      rig.setHead(hx, hy); rig.position.set(sx, 0, 0); rig.rotation.y = -PI / 2 * turn; rig.wheels.forEach(w => { w.rotation.z = -sx / .95; });
      rig.visible = t < 5.7; const gone = turn * 26 + go * 30; boxB.position.set(7.3 + gone, 0, 0); boxC.position.set(9.85 + gone, 0, 0); boxB.visible = boxC.visible = t < 4.4;
      // ── truck
      const back = 1 - Math.pow(1 - seg(t, 2.85, 3.5), 3), dist = E(t, 8.9, 10.7) * (X0 + R * PI / 2 + 4) + Math.max(0, seg(t, 10.7, 13.7)) * 78, TX = lerp(44, 0, back);
      const place = (o, s) => { const [x, z, a] = path(s); o.position.set(x + (t < 4 ? TX : 0), 0, z); o.rotation.y = -a; };
      place(tk.tractor, dist + 4.9); place(tk.trailer, dist); const tq = path(dist + 4.9), rq = path(dist - 3.6), ta = Math.atan2(tq[1] - rq[1], tq[0] - rq[0]); tk.trailer.rotation.y = -ta;
      if (dist > 0) tk.trailer.position.set(tq[0] - Math.cos(ta) * 4.9, 0, tq[1] - Math.sin(ta) * 4.9);
      tk.trailer.visible = tk.tractor.visible = t > 2.8; spinA += speed * (t > 4.5 ? 9 : 0); tk.wheels.forEach(w => { w.rotation.z = -spinA - dist / .55 + (t < 4 ? -TX / .55 : 0); });
      // ── the message container
      if (t < 1.32) { boxA.position.set(7.3, CH, 0); boxA.rotation.y = 0; }
      else if (t < 3.97) { const a = -PI / 2 * turn; boxA.position.set(sx + Math.cos(a) * hx, hy - 1.55 - CH, -Math.sin(a) * hx); boxA.rotation.y = a; }
      else { boxA.position.copy(tk.trailer.position); boxA.position.y = DECK; boxA.rotation.y = tk.trailer.rotation.y - PI / 2; }
      // ── scan beam over the container while the checks run
      const scan = seg(t, 4.9, 5.2) * (1 - seg(t, 8.3, 8.6)), ph = (clock * .28) % 1; beam.visible = scan > .01; beam.material.opacity = scan * Math.min(1, ph * 9, (1 - ph) * 9); const edge = ph * CL, bw = Math.max(.02, Math.min(3.6, edge)); beam.scale.x = bw / 3.6; beam.position.set(tk.trailer.position.x - CL / 2 + edge - bw / 2, DECK + CH / 2, ZT + CW / 2 + .12);
      // ── camera
      const rise = E(t, 4.4, 5.2), pitch = E(t, 8.55, 9.45), follow = E(t, 10.2, 11.0), g = lerp(wide ? .10 : .34, wide ? .60 : .66, rise);
      let vh = lerp(fitH(13.2, 23), fitH(18, 17.5), rise); vh = lerp(vh, wide ? 50 : 54, pitch); vh = lerp(vh, wide ? 42 : 50, follow);
      const roadX = wide ? XV : XV - vh * asp * .30, tz = tk.trailer.position.z, tx = tk.trailer.position.x;
      let cx = lerp(lerp(2.4, wide ? .3 : 1.4, turn), 1.6 + (wide ? lerp(vh * asp * .16, vh * asp * .08, seg(t, 5, 8.4)) : .2), rise); cx = lerp(cx, wide ? XV - .5 : Math.min(roadX, tx + 6), pitch); if (!wide) cx = lerp(cx, roadX, follow);
      const cy = lerp(vh * (.5 - g), 0, pitch), cz = lerp(lerp(0, ZT, E(t, 2.0, 2.9)), lerp(wide ? 17 : ZT + 8, tz + 4, follow), pitch);
      aim(cam, cx, cy, cz, vh, pitch * PI / 2);
      const fz = lerp(1.9, ZT + 1.25, E(t, 2.0, 2.9)), top = lerp(py(fz), py(ZT - RW / 2), E(t, 8.55, 8.75)), bot = lerp(H, py(ZT + RW / 2), E(t, 8.55, 9.3));
      const flo = pitch < .995; floor.style.display = flo ? 'block' : 'none'; if (flo) floor.style.transform = `translateY(${top.toFixed(1)}px) scaleY(${(Math.max(0, bot - top) / H).toFixed(4)})`; rd.visible = pitch > .12; shade.visible = pitch > .02;
      const lx = t < 4.2 ? cx : tx, lz = t < 4.2 ? 2 : tz; l1.intensity = lerp(2.3, 1.25, pitch); l1.target.position.set(lx, 0, lz); l1.position.set(lx - 22 + pitch * 4, 60, lz + 44 - pitch * 62);
      // ── words
      const shift = seg(t, 4.9, 8.6); show(ghost, seg(t, 4.7, 5.1) * (1 - seg(t, 8.6, 8.9))); ghost.style.transform = `translate3d(${(W * .9 - shift * (ghostW + W * .55)).toFixed(1)}px,0,0)`;
      show(gauge, seg(t, 4.6, 4.9) * (1 - seg(t, 10.15, 10.4)));
      const k = seg(t, 5.55, 8.35), start = W * (wide ? .44 : .06), trackEnd = st.at(-1).offsetLeft + start - W * (wide ? .56 : .2); track.style.transform = `translate3d(${(start - k * trackEnd - 0).toFixed(1)}px,0,0)`; show(track, seg(t, 5.05, 5.3) * (1 - seg(t, 8.5, 8.75)));
      let lit = -1; st.forEach((s, i) => { const on = s.offsetLeft + start - k * trackEnd < W * (wide ? .66 : .5) && t > 5.5; s.classList.toggle('is-on', on); if (on) lit = i; }); num.textContent = String(lit < 0 ? 0 : RISK[lit]).padStart(2, '0');
      const rt = seg(t, 10.7, 11.2); show(left, rt * (1 - seg(t, 13.3, 13.6))); left.style.transform = `translateY(${((1 - ease(rt)) * 60).toFixed(1)}px)`; show(right, seg(t, 10.5, 10.7)); rlist.style.transform = `translateY(${lerp(rightH * .62, -(roadH - rightH * .62), seg(t, 10.6, 13.3)).toFixed(1)}px)`;
      [...rlist.children].forEach(c => { const r = c.offsetTop + lerp(rightH * .62, -(roadH - rightH * .62), seg(t, 10.6, 13.3)); c.classList.toggle('is-on', r < rightH * .62); });
      const slide = seg(t, 12.95, 13.75), yEdge = (1 - slide) * H; left.style.clipPath = right.style.clipPath = slide > 0 ? `inset(0 0 ${(H - yEdge).toFixed(1)}px 0)` : 'none';

      // ── render
      rn.setScissorTest(false); rn.setViewport(0, 0, W, H); rn.clear();
      if (slide < 1) { if (slide > 0) { rn.setScissorTest(true); rn.setScissor(0, H - yEdge, W, yEdge); } rn.render(s1, cam); rn.setScissorTest(false); }
      if (slide > 0 && t < 18.3) {
        const z = E(t, 14.0, 17.0), v2 = Math.exp(lerp(Math.log(wide ? 38 : 86), Math.log(wide ? 330 : 420), z)), sz = lerp(8, 0, z);
        aim(cam2, 0, 0, sz, v2, PI / 2 - .0001); uO.half_.value.set(v2 * asp / 2, v2 / 2); uO.c.value.set(0, sz); uO.t.value = clock + t * 6; l2.position.set(-36, 90, sz - 30); l2.target.position.set(0, 0, sz); const e = Math.max(60, Math.min(150, v2)); if (Math.abs(l2.shadow.camera.right - e) > 4) { const c = l2.shadow.camera; c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix(); }
        sh.rings.forEach((r, i) => { const p = (clock * .55 + i * .33) % 1, s = lerp(1.5, Math.max(6, v2 * .05), p); r.scale.set(s, s, 1); r.material.opacity = (1 - p) * .95; });
        rn.setViewport(0, -yEdge, W, H); if (yEdge > 0) { rn.setScissorTest(true); rn.setScissor(0, 0, W, H - yEdge); } rn.clearDepth(); rn.render(s2, cam2); rn.setScissorTest(false); rn.setViewport(0, 0, W, H);
      }
      const sp = seg(t, 13.7, 17.5); show(seaT, t > 13.4 && t < 17.7 ? 1 : 0); seaT.style.transform = `translate3d(0,${lerp(H, -seaH, sp).toFixed(1)}px,0)`;
      const ck = seg(t, 16.7, 17.75), fly = seg(t, 17.5, 19.1);
      if (ck > 0 && fly < 1) { uC.k.value = ck; uC.t.value = clock; const v3 = wide ? 40 : 46; aim(cam3, 0, 0, 0, v3, PI / 2 - .0001); const span = v3 * asp / 2; pl.visible = fly > 0; pl.position.x = lerp(-span - 42, span + 58, fly); pl.position.z = Math.sin(clock * .8) * .25; l3.target.position.set(0, 0, 0); cl.visible = true; rn.clearDepth(); rn.render(s3c, cam3); if (fly > 0) rn.render(s3, cam3); }
      hooks.tone?.((slide > .93 && t < 16.9) ? 'dark' : 'light');
    }
    let on = false, id = 0;
    const progress = () => { const r = section.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight), 0, 1) * END - (r.top > 0 ? clamp(r.top / innerHeight, 0, 1) * .75 : 0); };
    function tick(ms) { const dt = Math.min(.05, (ms - lastMs) / 1000 || 0); lastMs = ms; clock += dt; want = progress(); const prev = cur < -.9 ? want : cur; cur = Math.abs(want - prev) > 3 ? want : prev + (want - prev) * (1 - Math.exp(-dt * 9)); draw(cur, Math.max(0, cur - prev) + dt * .16); if (on) id = requestAnimationFrame(tick); }
    size(); let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(size, 120); });
    new IntersectionObserver(([e]) => { on = e.isIntersecting; cancelAnimationFrame(id); if (on) { lastMs = performance.now(); id = requestAnimationFrame(tick); } }, { rootMargin: '20% 0px' }).observe(section);
    // compile shaders ahead of time so the first scroll does not stutter
    const warm = () => { rn.compile(s1, cam); rn.compile(s2, cam2); rn.compile(s3, cam3); rn.compile(s3c, cam3); };
    return { END, size, warm, still(t) { on = false; cancelAnimationFrame(id); size(); clock = 2.2; draw(t, 0); } };
  }
  return { create, END };
})();
