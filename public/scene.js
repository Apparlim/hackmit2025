// Draws what you see through the window: stars, the Earth turning under you at
// sunrise, and an orbit line that is also a heartbeat. No libraries.
// app.js sets SpaceMedScene.level (0 to 1) from the microphone.
window.SpaceMedScene = (function () {
  const scene = { level: 0, mode: 'idle' };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const space = document.getElementById('space');
  const orbit = document.getElementById('orbit');
  const pen = orbit.getContext('2d');
  const gl = space.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });

  let W = 1, H = 1, dpr = 1;
  let planet = { x: 0, y: 0, r: 1 };
  let smooth = 0;

  // The Earth is a big circle whose top edge crosses the lower half of the window.
  function measure() {
    W = orbit.clientWidth; H = orbit.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 1.6);
    for (const c of [space, orbit]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const r = Math.max(W * 0.72, H * 0.8);
    planet = { x: W * 0.5, y: H * 0.6 + r, r };
  }

  const vertex = `#version 300 es
    in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

  const fragment = `#version 300 es
    precision highp float;
    uniform vec2 size; uniform vec3 planet; uniform float time, ready;
    uniform sampler2D dayMap, lightMap;
    out vec4 color;
    const float PI = 3.14159265;
    const vec3 SUN = normalize(vec3(.86, .34, -.1));

    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

    vec3 stars(vec2 px) {
      vec3 sum = vec3(0.);
      for (float i = 0.; i < 3.; i++) {
        float cell = 26. + i * 34.;
        vec2 q = px / cell + i * 17.; vec2 id = floor(q); float h = hash(id);
        if (h > .68 + i * .07) {
          vec2 at = vec2(hash(id + 3.1), hash(id + 7.7)) * .8 + .1;
          float d = length(fract(q) - at) * cell;
          float big = .7 + i * .42;
          float glow = exp(-d * d / (big * big)) + .05 * i * exp(-d / (1.5 + i));
          float twinkle = .8 + .2 * sin(time * (.6 + h * 2.) + h * 40.);
          sum += glow * twinkle * (.6 + 1.1 * hash(id + 9.)) * mix(vec3(1., .86, .68), vec3(.72, .87, 1.), hash(id + 5.));
        }
      }
      return sum;
    }

    // which part of the map is at this point on the ball
    vec2 place(vec3 n, float turn) {
      float a = -.62; // tip the globe so the north of India passes under the window
      vec3 q = vec3(n.x, cos(a) * n.y + sin(a) * n.z, -sin(a) * n.y + cos(a) * n.z);
      return vec2(fract(atan(q.x, q.z) / (2. * PI) + .5 + turn), .5 - asin(clamp(q.y, -1., 1.)) / PI);
    }

    // sample without a seam where the map wraps round
    vec3 map(sampler2D t, vec2 uv) {
      vec2 dx = dFdx(uv), dy = dFdy(uv);
      dx.x -= round(dx.x); dy.x -= round(dy.x);
      return textureGrad(t, uv, dx, dy).rgb;
    }

    void main() {
      vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
      vec2 p = vec2(px.x - planet.x, planet.y - px.y) / planet.z;
      float d = length(p);
      vec3 n = vec3(p, sqrt(max(0., 1. - d * d)));
      float turn = .215 + time * .00042;
      vec2 uv = place(n, turn), cloudUv = place(n, turn + time * .00012);
      vec3 ground = map(dayMap, uv); 
      float lamps = map(lightMap, uv).r;
      float cloud = map(lightMap, cloudUv).g;

      float sun = dot(n, SUN);
      float day = smoothstep(-.06, .42, sun);
      float dusk = exp(-pow((sun - .03) / .1, 2.));
      ground = pow(ground, vec3(.86)) * vec3(1., 1.02, 1.08);
      vec3 lit = mix(ground * 1.15, vec3(1.), cloud * .88) * day;
      lit += vec3(1., .34, .1) * dusk * (.05 + .45 * cloud);
      vec3 night = vec3(.012, .022, .045) + cloud * vec3(.018, .026, .042);
      night += vec3(1., .66, .32) * pow(lamps, 1.1) * 2.6 * (1. - cloud * .7);
      vec3 earth = lit + night * (1. - day);

      vec2 away = p / max(d, .0001);
      float glowSun = smoothstep(-.35, .95, dot(away, normalize(SUN.xy)));
      vec3 air = mix(vec3(.16, .42, .78), vec3(.55, .85, 1.), glowSun);
      float rim = pow(clamp(1. - n.z, 0., 1.), 3.2);
      earth = mix(earth, air * (.12 + 1.15 * glowSun), rim * .8);

      float up = max(0., d - 1.) * planet.z;
      vec3 sky = vec3(.004, .008, .018) + stars(px) * smoothstep(4., 60., up);
      sky += air * exp(-up / 9.) * (.14 + 1.1 * glowSun) + air * exp(-up / 46.) * .3 * glowSun;
      sky += vec3(1., .42, .14) * exp(-up / 120.) * .34 * pow(glowSun, 5.);

      float edge = smoothstep(-.8, .8, (d - 1.) * planet.z);
      vec3 c = mix(earth * ready, sky, edge);
      c += (hash(px + fract(time)) - .5) * .012;
      color = vec4(pow(clamp(c, 0., 1.), vec3(.94)), 1.);
    }`;

  let spot = null, ready = 0, loaded = 0;

  function setup() {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
    }
    gl.linkProgram(program); gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
    spot = (name) => gl.getUniformLocation(program, name);
    texture(0, 'dayMap', 'space/earth-day.webp');
    texture(1, 'lightMap', 'space/lights-and-clouds.webp');
  }

  function texture(unit, name, url) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.uniform1i(spot(name), unit);
    const img = new Image();
    img.onload = () => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      loaded++;
      if (calm.matches) draw(0);
    };
    img.src = url;
  }

  // One heartbeat, x from 0 to 1
  function beat(x) {
    const bump = (at, wide, tall) => tall * Math.exp(-(((x - at) / wide) ** 2));
    return bump(.2, .05, .13) - bump(.4, .018, .2) + bump(.45, .02, 1) - bump(.5, .02, .34) + bump(.74, .07, .22);
  }

  function drawOrbit(t) {
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, W, H);
    const lift = Math.max(46, H * 0.13);
    const R = planet.r + lift, tall = Math.min(110, H * 0.17);
    const half = Math.asin(Math.min(1, (W / 2 + 10) / R));
    const speed = scene.mode === 'listening' ? .2 : .12;
    const head = (t * speed) % 1.2;                // where the satellite is, 0 to 1 across the window
    const width = Math.min(.34, 300 / W);
    pen.lineWidth = 2.4; pen.lineJoin = 'round'; pen.lineCap = 'round';
    const at = (u, extra) => {
      const a = -half + u * 2 * half, r = R + extra;
      return [planet.x + Math.sin(a) * r, planet.y - Math.cos(a) * r];
    };
    const wobble = (u) => {
      let y = 0;
      const back = head - u;
      if (back > 0 && back < width) y += beat(1 - back / width) * tall;
      if (smooth > .01) y += Math.sin(u * 90 - t * 14) * Math.sin(u * 23 + t * 5) * smooth * tall * .55 * Math.sin(Math.PI * u);
      return y;
    };
    const steps = Math.ceil(W / 2.5);
    pen.strokeStyle = '#ff6a2b';
    for (const [wide, alpha] of [[7, .16], [2.4, 1]]) {
      pen.lineWidth = wide; pen.globalAlpha = alpha;
      pen.beginPath();
      for (let i = 0; i <= steps; i++) { const u = i / steps; pen.lineTo(...at(u, wobble(u))); }
      pen.stroke();
    }
    pen.globalAlpha = 1;
    if (head <= 1.02) {
      const [x, y] = at(head, 0);
      pen.fillStyle = '#efe3c8';
      pen.beginPath(); pen.arc(x, y, 4.5, 0, 7); pen.fill();
    }
  }

  function draw(ms) {
    const t = calm.matches ? 9.2 : ms / 1000 + 5;
    smooth += (scene.level - smooth) * .2;
    document.body.style.setProperty('--level', smooth.toFixed(3));
    if (loaded === 2) ready = calm.matches ? 1 : Math.min(1, ready + .04);
    if (spot) {
      gl.viewport(0, 0, space.width, space.height);
      gl.uniform2f(spot('size'), space.width, space.height);
      gl.uniform3f(spot('planet'), planet.x * dpr, planet.y * dpr, planet.r * dpr);
      gl.uniform1f(spot('time'), t); gl.uniform1f(spot('ready'), ready);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    drawOrbit(t);
  }

  let last = 0;
  function loop(ms) {
    if (!calm.matches && ms - last > 30) { last = ms; draw(ms); }
    requestAnimationFrame(loop);
  }

  // Bolts, spaced evenly along the ring
  function bolts() {
    const ring = document.querySelector('.ring');
    ring.querySelectorAll('i').forEach((b) => b.remove());
    const w = ring.offsetWidth - 15, h = ring.offsetHeight - 15;
    const r = Math.min(parseFloat(getComputedStyle(ring).borderTopLeftRadius), w / 2, h / 2) - 7;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`);
    const total = path.getTotalLength(), count = Math.round(total / 120);
    for (let i = 0; i < count; i++) {
      const p = path.getPointAtLength((i + .5) / count * total);
      const b = document.createElement('i');
      b.style.cssText = `left:${p.x - 7.5}px;top:${p.y - 7.5}px;--a:${(i * 67) % 180}deg`;
      ring.append(b);
    }
  }

  // Some computers have 3D graphics switched off. They get a picture of the same view.
  const useStill = () => { spot = null; space.parentElement.classList.add('still'); };
  try { if (gl) setup(); else useStill(); }
  catch (e) { console.error(e); useStill(); }
  space.addEventListener('webglcontextlost', useStill);

  const resize = () => { measure(); bolts(); draw(performance.now()); };
  addEventListener('resize', resize);
  calm.addEventListener('change', resize);
  resize();
  requestAnimationFrame(loop);
  return scene;
})();
