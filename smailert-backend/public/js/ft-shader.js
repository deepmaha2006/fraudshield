// ft-shader.js : halftone metaballs in plain WebGL. The dots swell where the blobs meet and follow the pointer.
window.FTShader = canvas => {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return null;
  const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
  const FS = `precision highp float; uniform vec2 r, m; uniform float t, c;
    float ball(vec2 p, vec2 q, float s){ vec2 d = p - q; return s * s / (dot(d, d) + .0004); }
    void main(){
      vec2 cell = floor(gl_FragCoord.xy / c) * c + c * .5, p = cell / r.y; float a = r.x / r.y;
      float f = ball(p, m, .11);
      for (int i = 0; i < 7; i++) { float k = float(i) * 1.7; f += ball(p, vec2(a * (.5 + .48 * sin(t * .23 + k * 2.1)), .5 + .46 * cos(t * .31 + k)), .10 + .03 * sin(k)); }
      float size = smoothstep(.35, 1.7, f) * .5, d = length(fract(gl_FragCoord.xy / c) - .5);
      float edge = smoothstep(.20, .46, abs(cell.x / r.x - .5));
      vec3 blue = vec3(.102, .102, .902), soft = vec3(.23, .25, 1.), hot = vec3(1., .294, .078);
      vec3 ink = mix(soft, hot, edge * smoothstep(.9, 1.8, f));
      gl_FragColor = vec4(mix(blue, ink, 1. - smoothstep(size - .06, size + .06, d)), 1.);
    }`;
  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const pr = gl.createProgram();
  gl.attachShader(pr, make(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr);
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = n => gl.getUniformLocation(pr, n),
    U = { r: u('r'), m: u('m'), t: u('t'), c: u('c') },
    m = { x: 0.5, y: 0.5, sx: 0.5, sy: 0.5 };
  let on = false,
    d = 1;
  const size = () => {
    d = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = canvas.clientWidth * d;
    canvas.height = canvas.clientHeight * d;
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const draw = ms => {
    m.sx += (m.x - m.sx) * 0.07;
    m.sy += (m.y - m.sy) * 0.07;
    gl.uniform2f(U.r, canvas.width, canvas.height);
    gl.uniform2f(U.m, (m.sx * canvas.width) / canvas.height, 1 - m.sy);
    gl.uniform1f(U.t, ms / 1000);
    gl.uniform1f(U.c, 11 * d);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (on) requestAnimationFrame(draw);
  };
  size();
  addEventListener('resize', size);
  draw(4000);
  if (FTPref.calm) return true;
  canvas.parentElement.addEventListener(
    'pointermove',
    e => {
      const r = canvas.getBoundingClientRect();
      m.x = (e.clientX - r.left) / r.width;
      m.y = (e.clientY - r.top) / r.height;
    },
    { passive: true },
  );
  new IntersectionObserver(([e]) => {
    const was = on;
    on = e.isIntersecting;
    if (on && !was) requestAnimationFrame(draw);
  }).observe(canvas);
  return true;
};
