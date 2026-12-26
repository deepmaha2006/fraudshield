// js/fs-globe.js : the hero globe. Dotted continents, glowing rim, moving arcs, name tags.
// Needs three.min.js and fs-world.js. Everything is drawn from code; there are no image files.
window.FSGlobe = (() => {
  const RAD = Math.PI / 180;
  const PLACES = [
    ['USA', 39, -98], ['CANADA', 56, -106], ['MEXICO', 23, -102], ['BRAZIL', -10, -52], ['ARGENTINA', -34, -64], ['COLOMBIA', 4, -73],
    ['UK', 54, -2], ['SPAIN', 40, -4], ['GERMANY', 51, 10], ['ITALY', 43, 12], ['TURKEY', 39, 35], ['EGYPT', 27, 30], ['NIGERIA', 9, 8],
    ['KENYA', 0, 38], ['SOUTH AFRICA', -30, 24], ['SAUDI ARABIA', 24, 45], ['UAE', 24, 54], ['RUSSIA', 60, 90], ['INDIA', 22, 78],
    ['SINGAPORE', 1, 104], ['VIETNAM', 16, 107], ['CHINA', 35, 104], ['HONG KONG', 22, 114], ['JAPAN', 36, 138], ['INDONESIA', -3, 118],
    ['AUSTRALIA', -25, 134], ['NEW ZEALAND', -42, 173] ];
  const ROUTES = [[18, 16], [18, 6], [18, 19], [0, 6], [0, 2], [0, 23], [3, 7], [3, 0], [6, 8], [7, 9], [8, 10], [11, 9], [12, 6], [13, 15],
    [14, 13], [14, 3], [15, 18], [17, 8], [21, 18], [22, 19], [23, 22], [24, 19], [25, 24], [25, 19], [26, 25], [1, 6], [5, 3], [4, 3], [20, 23], [12, 3]];
  const at = (lat, lon, r = 1) => {
    const la = lat * RAD, lo = lon * RAD;
    return new THREE.Vector3(Math.cos(la) * Math.sin(lo) * r, Math.sin(la) * r, Math.cos(la) * Math.cos(lo) * r);
  };

  function create(host, { calm = false } = {}) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return null; }
    const small = innerWidth < 768;
    host.append(renderer.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .1, 100);
    const U = { t: { value: 0 }, px: { value: 1 }, fade: { value: 0 } };

    // ── stars and a faint nebula, fixed to the screen
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { asp: { value: 1 }, t: U.t },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 v; uniform float asp, t;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += a*n(p); p = p*2.03 + 7.1; a *= .5; } return s; }
        float stars(vec2 p, float k, float cut){ vec2 g = floor(p*k), f = fract(p*k) - .5; float r = h(g); vec2 o = (vec2(h(g+3.1), h(g+9.7)) - .5) * .7;
          float tw = .7 + .3*sin(t*(.6 + r*2.) + r*40.); return step(cut, r) * smoothstep(.11, .0, length(f - o)) * (r - cut)/(1. - cut) * tw; }
        void main(){ vec2 p = vec2(v.x*asp, v.y); vec3 c = vec3(.004, .004, .005);
          float band = exp(-pow((p.y - .62 - .10*sin(p.x*1.7)) * 3.2, 2.));
          float cl = fbm(p*3.2 + 2.); c += vec3(.20, .095, .04) * pow(cl, 3.) * band * 1.5; c += vec3(.05, .045, .08) * pow(fbm(p*5. + 9.), 3.) * band;
          float s = stars(p, 26., .82)*.55 + stars(p + 4., 58., .80)*.38 + stars(p + 11., 110., .86)*.26;
          gl_FragColor = vec4(c + s * vec3(.95, .95, 1.), 1.); }` }));
    sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

    const place = new THREE.Group(), spin = new THREE.Group(); scene.add(place); place.add(spin);

    // ── body: dark ball, blue light from below, orange light from above, thin bright rim, soft halo
    const ball = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { fade: U.fade, soft: { value: 1 } },
      vertexShader: 'varying vec2 v; void main(){ v = (uv - .5) * 2.7; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform float fade, soft;
        void main(){ float d = length(v); vec2 u = v / max(d, .0001);
          float top = smoothstep(-.12, .75, u.y - u.x * .10);
          vec3 blue = vec3(.02, .16, 1.), sky = vec3(.38, .72, 1.), org = vec3(1., .36, .04), pale = vec3(1., .72, .46);
          vec3 glow = mix(blue, org, top), rim = mix(sky, pale, top);
          float w = mix(.36, .17, top);
          float aa = fwidth(d) * 1.2, in_ = 1. - smoothstep(1. - aa, 1. + aa, d);
          float k = clamp((d - (1. - w)) / w, 0., 1.);
          float side = mix(.42 + .58 * smoothstep(.15, -.95, u.y), .55 + .45*smoothstep(.2,1.,u.y), top);
          vec3 c = vec3(.006, .007, .012) + glow * pow(k, 2.3) * .95 * side;
          c += glow * smoothstep(.55, 1., d) * .10 * side;
          c = mix(c, rim, pow(k, 13.) * (.45 + .55 * side));
          float o = max(d - 1., 0.);
          float halo = (exp(-o * 34.) * .62 + exp(-o * 9.) * .16) * (.45 + .55 * side) * soft;
          halo *= 1. - smoothstep(.22, .34, o);
          vec3 oc = mix(glow, rim, exp(-o * 46.) * .7);
          float a = mix(halo, 1., in_);
          gl_FragColor = vec4(mix(oc, c, in_), a * fade); }` }));
    place.add(ball);

    // ── land dots on latitude rows, plus a finer coastline
    const pos = [], siz = [], step = small ? 2.1 : 1.65;
    for (let la = -56; la < 84; la += step) {
      const n = Math.round(360 * Math.cos(la * RAD) / step);
      for (let i = 0; i < n; i++) { const lo = i / n * 360 - 180; if (FSWorld.land(lo, la)) { const p = at(la, lo, 1.012); pos.push(p.x, p.y, p.z); siz.push(1.25 + ((i * 7) % 5) * .05); } }
    }
    const coast = FSWorld.coast, jump = small ? 4 : 2;
    for (let i = 0; i < coast.length; i += jump) { const p = at(coast[i + 1] / 10, coast[i] / 10, 1.012); pos.push(p.x, p.y, p.z); siz.push(1.35); }
    const dots = new THREE.BufferGeometry();
    dots.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dots.setAttribute('s', new THREE.Float32BufferAttribute(siz, 1));
    spin.add(new THREE.Points(dots, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
      vertexShader: `attribute float s; varying float a; uniform float px, fade; void main(){
        vec3 n = normalize(mat3(modelViewMatrix) * position); vec4 m = modelViewMatrix * vec4(position, 1.);
        float f = dot(n, normalize(-m.xyz)); a = smoothstep(-.10, .22, f) * (.42 + .5 * (1. - f)) * fade;
        gl_Position = projectionMatrix * m; gl_PointSize = s * px * 1.55; }`,
      fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.93, .95, 1., a * smoothstep(.5, .3, d)); }' })));

    // ── nodes
    const V = PLACES.map(([, la, lo]) => at(la, lo, 1.014)), ng = new THREE.BufferGeometry().setFromPoints(V);
    spin.add(new THREE.Points(ng, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
      vertexShader: `varying float a; uniform float px, fade; void main(){ vec3 n = normalize(mat3(modelViewMatrix) * position); vec4 m = modelViewMatrix * vec4(position, 1.);
        a = smoothstep(.0, .2, dot(n, normalize(-m.xyz))) * fade; gl_Position = projectionMatrix * m; gl_PointSize = 20. * px; }`,
      fragmentShader: `varying float a; uniform float t; void main(){ vec2 p = gl_PointCoord - .5; float d = length(p);
        float core = smoothstep(.215, .18, d), ring = smoothstep(.5, .1, d) * .35 * (.7 + .3*sin(t*3.)); gl_FragColor = vec4(1., .34, .02, (core + ring * (1. - core)) * a); }` })));

    // ── arcs: thin tubes with a comet running along each
    ROUTES.forEach(([i, j], k) => {
      const A = V[i], B = V[j], ang = A.angleTo(B), lift = 1 + Math.min(.62, .10 + ang * .30);
      const m1 = A.clone().lerp(B, .28).normalize().multiplyScalar(lift), m2 = A.clone().lerp(B, .72).normalize().multiplyScalar(lift);
      const g = new THREE.TubeGeometry(new THREE.CubicBezierCurve3(A, m1, m2, B), 72, .0028, 5, false);
      spin.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: U.t, fade: U.fade, o: { value: k * .618 % 1 }, sp: { value: .15 + (k % 5) * .018 } },
        vertexShader: `varying float u, f; void main(){ u = uv.x; vec4 m = modelViewMatrix * vec4(position, 1.); vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
          vec3 r = m.xyz - c.xyz; vec3 e = normalize(-c.xyz); float z = dot(r, e); float rr = length(r - e * z); f = z > 0. ? 1. : smoothstep(.985, 1.01, rr); gl_Position = projectionMatrix * m; }`,
        fragmentShader: `varying float u, f; uniform float t, o, sp, fade; void main(){ float h = fract(t * sp + o) * 1.9 - .1, d = h - u;
          float a = d < 0. ? 0. : smoothstep(.75, .0, d); gl_FragColor = vec4(mix(vec3(1., .30, .02), vec3(1., .62, .16), a * a), a * f * fade); }` })));
    });

    // ── name tags (HTML, so they stay sharp)
    const tags = PLACES.map(([name]) => { const e = document.createElement('div'); e.className = 'globe-tag'; e.textContent = name; host.append(e); return e; });

    let W = 1, H = 1, on = false, id = 0, last = 0, turn = 1.0, drag = 0, vis = 1;
    const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    function size() {
      W = host.clientWidth; H = host.clientHeight; const d = Math.min(devicePixelRatio || 1, small ? 2 : 1.75);
      renderer.setPixelRatio(d); renderer.setSize(W, H, false); U.px.value = d; sky.material.uniforms.asp.value = W / H;
      cam.aspect = W / H; const phone = W < 768;
      // radius is .485 of the screen height on desktop, cropped by the right edge
      const worldH = 1 / (phone ? Math.min(.62 * W / H, .34) : .485);
      cam.position.set(0, 0, worldH / 2 / Math.tan(cam.fov * RAD / 2)); cam.updateProjectionMatrix();
      const worldW = worldH * W / H;
      place.position.set(phone ? worldW * .30 : worldW * .43, phone ? worldH * .23 : 0, 0);
      ball.quaternion.copy(cam.quaternion);
    }
    const v = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3();
    function frame(ms) {
      const t = ms / 1000, dt = Math.min(.05, t - last || 0); last = t;
      if (!calm) { U.t.value += dt; turn += dt * .085 + drag; drag *= .94; }
      mouse.sx += (mouse.x - mouse.sx) * .05; mouse.sy += (mouse.y - mouse.sy) * .05;
      spin.rotation.set(.16 + mouse.sy * .10, -turn + mouse.sx * .16, 0);
      scene.updateMatrixWorld();
      renderer.render(scene, cam);
      c.setFromMatrixPosition(place.matrixWorld); const s = place.scale.x;
      tags.forEach((el, i) => {
        v.copy(V[i]).applyMatrix4(spin.matrixWorld); e.copy(cam.position).sub(v).normalize();
        const facing = v.clone().sub(c).normalize().dot(e); v.project(cam);
        const o = Math.max(0, Math.min(1, (facing - .10) * 6)) * U.fade.value * vis;
        if (o < .02) { if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden'; return; }
        el.style.visibility = 'visible'; el.style.opacity = o; el.style.filter = o < .95 ? `blur(${((1 - o) * 4).toFixed(1)}px)` : 'none';
        el.style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px, ${((1 - v.y) / 2 * H - 14 * s).toFixed(1)}px) translate(-50%, -100%)`;
      });
    }
    const loop = ms => { frame(ms); if (on && !calm) id = requestAnimationFrame(loop); };
    size(); addEventListener('resize', () => { size(); if (calm) frame(0); });
    new IntersectionObserver(([en]) => { on = en.isIntersecting; cancelAnimationFrame(id); if (on) id = requestAnimationFrame(loop); }).observe(host);
    if (!calm && matchMedia('(hover: hover)').matches) {
      addEventListener('pointermove', ev => { mouse.x = ev.clientX / innerWidth * 2 - 1; mouse.y = ev.clientY / innerHeight * 2 - 1; }, { passive: true });
      let down = false; host.addEventListener('pointerdown', () => { down = true; });
      addEventListener('pointerup', () => { down = false; }); host.addEventListener('pointermove', ev => { if (down) drag = -ev.movementX * .0009; });
    }
    if (calm) { U.fade.value = 1; } else { place.scale.setScalar(.4); }
    frame(performance.now());
    return {
      enter() { if (calm) return; gsap.to(place.scale, { x: 1, y: 1, z: 1, duration: 1.8, ease: 'expo.out' }); gsap.to(U.fade, { value: 1, duration: 1.2, ease: 'circ.inOut' }); },
      dim(k) { vis = k; renderer.domElement.style.opacity = k; },
      step: frame
    };
  }

  // Flat dotted map, used by the loader and the footer.
  function flat(canvas, { color = '#3a3a3a', step = 1.9, marks = [], calm = false } = {}) {
    const pts = []; for (let la = 80; la > -57; la -= step) for (let lo = -172; lo < 180; lo += step) if (FSWorld.land(lo, la)) pts.push([lo, la]);
    const M = marks.map(([la, lo, hot], i) => ({ la, lo, hot, d: (i * 7 % 13) * .23 }));
    let on = true;
    const draw = ms => {
      if (!canvas.isConnected) return; const w = canvas.clientWidth, h = canvas.clientHeight;
      if (on && w) {
        const d = Math.min(devicePixelRatio || 1, 2); if (canvas.width !== Math.round(w * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
        const x = canvas.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
        const X = lo => (lo + 172) / 352 * w, Y = la => (80 - la) / 137 * h, r = w / 352 * step * .28;
        x.fillStyle = color; pts.forEach(([lo, la]) => { x.fillRect(X(lo) - r, Y(la) - r, r * 2, r * 2); });
        M.forEach(m => { const s = calm ? .8 : .5 + .5 * Math.sin(ms / 1000 * 2.1 + m.d * 6); x.globalAlpha = m.hot ? 1 : .35 + .65 * s; x.fillStyle = m.hot ? '#2a3bff' : (canvas.dataset.mark || '#8a8a8a');
          x.beginPath(); x.arc(X(m.lo), Y(m.la), (m.hot ? 2.6 : 1.3) + (m.hot ? s : s * .8), 0, 7); x.fill(); x.globalAlpha = 1; });
      }
      if (!calm) requestAnimationFrame(draw);
    };
    new IntersectionObserver(([en]) => { on = en.isIntersecting; if (calm && on) draw(0); }).observe(canvas); requestAnimationFrame(draw);
  }
  return { create, flat, PLACES };
})();
