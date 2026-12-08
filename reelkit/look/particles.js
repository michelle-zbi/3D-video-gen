// reelkit/look/particles.js — deterministic particles (fire, smoke, sparks, explosion, snow, rain, tears, dust).
//
//   import {makeParticles} from '/reelkit/look/particles.js';
//   const PX = makeParticles(E);                         // once, after createReel
//   const SMOKE = PX.add('smoke', {at: V(0, 2, 0)});      // emitters are E.transient: hidden every frame until updated
//   shot:  SMOKE.update(lt - .9);                         // t = seconds since the emitter started (negative = not yet)
//          const BOOM = PX.explosion({at}); ... const {flash} = BOOM.update(lt - 1.2); E.lights({p: at, i: flash * 400, c: 0xffa040});
//
// Why not three.quarks/three-nebula: they integrate state with dt every frame. render_fast.mjs renders frames out of order
// in parallel workers, so every frame here is a closed-form function of t: particle i has a hashed birth time, start
// position, velocity, life and spin, and its position at age a solves  dv/dt = g + k*(wind - v)  exactly:
//   v_inf = wind + g/k,  x(a) = x0 + v_inf*a + (v0 - v_inf)*(1 - e^{-k a})/k        (k = 0: x0 + v0 a + g a²/2)
// No Math.random, no accumulated state: the same t always gives the same picture, whatever was rendered before.

const PRESETS = {
  fire: {
    rate: 70,
    life: [0.55, 1.0],
    shape: 'disc',
    radius: 0.6,
    vel: [0, 3.2, 0],
    velJit: [0.8, 1.4, 0.8],
    g: [0, 3, 0],
    k: 1.2,
    size: [1.7, 0.5],
    sizeJit: 0.35,
    spin: 1.5,
    tex: 'puff',
    blend: 'add',
    color: [
      [0, 1, 0.9, 0.65, 0.9],
      [0.25, 1, 0.52, 0.14, 0.85],
      [0.65, 0.9, 0.22, 0.05, 0.5],
      [1, 0.4, 0.08, 0.02, 0]
    ],
    intensity: 1.6
  },
  smoke: {
    rate: 16,
    life: [2.4, 3.6],
    shape: 'disc',
    radius: 0.7,
    vel: [0, 2.2, 0],
    velJit: [0.6, 0.6, 0.6],
    g: [0, 0.6, 0],
    k: 0.9,
    wind: [0.8, 0, 0],
    size: [1.4, 5.5],
    sizeJit: 0.3,
    spin: 0.4,
    tex: 'puff',
    blend: 'normal',
    color: [
      [0, 0.3, 0.3, 0.32, 0],
      [0.08, 0.3, 0.3, 0.32, 0.6],
      [0.5, 0.42, 0.42, 0.44, 0.4],
      [1, 0.55, 0.55, 0.57, 0]
    ]
  },
  sparks: {
    rate: 0,
    burst: 70,
    burstSpread: 0.05,
    life: [0.35, 0.9],
    shape: 'point',
    vel: [0, 6, 0],
    velJit: [9, 7, 9],
    g: [0, -22, 0],
    k: 0.8,
    size: [0.16, 0.08],
    sizeJit: 0.3,
    stretch: 0.045,
    tex: 'spark',
    blend: 'add',
    color: [
      [0, 1, 0.95, 0.7, 1],
      [0.5, 1, 0.6, 0.15, 1],
      [1, 1, 0.3, 0.05, 0]
    ],
    intensity: 3
  },
  // explosion parts (PX.explosion composes these)
  fireball: {
    rate: 0,
    burst: 46,
    burstSpread: 0.06,
    life: [0.45, 0.95],
    shape: 'sphere',
    radius: 0.8,
    vel: [0, 2.5, 0],
    velJit: [9, 7, 9],
    g: [0, 4, 0],
    k: 3.2,
    size: [2.2, 4.6],
    sizeJit: 0.35,
    spin: 1.2,
    tex: 'puff',
    blend: 'add',
    color: [
      [0, 1, 0.9, 0.7, 0.9],
      [0.15, 1, 0.58, 0.18, 0.9],
      [0.55, 0.8, 0.22, 0.05, 0.55],
      [1, 0.25, 0.06, 0.02, 0]
    ],
    intensity: 1.35
  },
  boomsmoke: {
    rate: 0,
    burst: 34,
    burstSpread: 0.25,
    life: [2.2, 3.6],
    shape: 'sphere',
    radius: 1.2,
    vel: [0, 3.5, 0],
    velJit: [6, 4, 6],
    g: [0, 1.2, 0],
    k: 1.6,
    wind: [0.6, 0, 0],
    size: [3, 8],
    sizeJit: 0.3,
    spin: 0.3,
    tex: 'puff',
    blend: 'normal',
    color: [
      [0, 0.12, 0.11, 0.1, 0],
      [0.06, 0.14, 0.13, 0.12, 0.85],
      [0.5, 0.26, 0.25, 0.25, 0.55],
      [1, 0.38, 0.38, 0.38, 0]
    ]
  },
  snow: {
    rate: 260,
    life: 'fall',
    shape: 'box',
    box: [60, 0, 60],
    height: 26,
    vel: [0, -2.2, 0],
    velJit: [0.4, 0.5, 0.4],
    sway: [0.7, 1.3],
    g: [0, 0, 0],
    k: 0,
    prewarm: true,
    size: [0.22, 0.22],
    sizeJit: 0.4,
    tex: 'soft',
    blend: 'normal',
    color: [
      [0, 1, 1, 1, 0],
      [0.06, 1, 1, 1, 0.95],
      [0.92, 1, 1, 1, 0.95],
      [1, 1, 1, 1, 0]
    ]
  },
  rain: {
    rate: 1400,
    life: 'fall',
    shape: 'box',
    box: [50, 0, 50],
    height: 30,
    vel: [1.5, -34, 0],
    velJit: [0.3, 4, 0.3],
    g: [0, 0, 0],
    k: 0,
    prewarm: true,
    size: [0.05, 0.05],
    stretch: 0.022,
    tex: 'soft',
    blend: 'normal',
    color: [
      [0, 0.75, 0.82, 0.95, 0.45],
      [1, 0.75, 0.82, 0.95, 0.45]
    ]
  },
  tears: {
    rate: 22,
    life: [0.55, 0.8],
    shape: 'point',
    vel: [2.6, 1.6, 0.9],
    velJit: [0.5, 0.4, 0.4],
    g: [0, -14, 0],
    k: 0,
    local: true,
    size: [0.26, 0.2],
    sizeJit: 0.2,
    tex: 'drop',
    blend: 'normal',
    align: true,
    color: [
      [0, 0.55, 0.8, 1, 0.95],
      [0.85, 0.55, 0.8, 1, 0.9],
      [1, 0.55, 0.8, 1, 0]
    ]
  },
  dust: {
    rate: 0,
    burst: 24,
    burstSpread: 0.08,
    life: [0.8, 1.6],
    shape: 'disc',
    radius: 0.9,
    vel: [0, 0.9, 0],
    velJit: [3.2, 0.8, 3.2],
    g: [0, 0.2, 0],
    k: 2.4,
    size: [1, 2.8],
    sizeJit: 0.3,
    spin: 0.5,
    tex: 'puff',
    blend: 'normal',
    color: [
      [0, 0.62, 0.55, 0.45, 0],
      [0.1, 0.62, 0.55, 0.45, 0.55],
      [1, 0.7, 0.64, 0.56, 0]
    ]
  }
};

// integer hash -> [0,1)
function hh(a, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function makeParticles(E, {fog = true} = {}) {
  const {THREE, scene, camera} = E;
  // ---------- sprite textures (procedural, seeded)
  const tex = {};
  const mk = (name, n, draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    draw(c.getContext('2d'), n);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    tex[name] = t;
  };
  mk('soft', 64, (g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.45, 'rgba(255,255,255,.55)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, n, n);
  });
  mk('spark', 64, (g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,.8)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, n, n);
  });
  mk('puff', 128, (g, n) => {
    // cloudy puff: overlapping soft blobs, lit from the top
    let s = 7;
    const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 22; i++) {
      const a = R() * 6.283,
        d = R() * n * 0.2,
        x = n / 2 + Math.cos(a) * d,
        y = n / 2 + Math.sin(a) * d,
        rr = n * (0.16 + R() * 0.16),
        sh = 200 + Math.round(55 * (1 - (y - n * 0.3) / (n * 0.5)));
      const r = g.createRadialGradient(x, y, 0, x, y, rr);
      const v = Math.max(170, Math.min(255, sh));
      r.addColorStop(0, `rgba(${v},${v},${v},.5)`);
      r.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = r;
      g.fillRect(0, 0, n, n);
    }
    g.globalCompositeOperation = 'destination-in';
    const m = g.createRadialGradient(n / 2, n / 2, n * 0.25, n / 2, n / 2, n / 2);
    m.addColorStop(0, 'rgba(0,0,0,1)');
    m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m;
    g.fillRect(0, 0, n, n);
  });
  mk('drop', 64, (g, n) => {
    // teardrop, tip at the top of the texture, with a highlight and a darker rim
    const cx = n / 2,
      cy = n * 0.66,
      r = n * 0.27;
    g.fillStyle = 'rgba(255,255,255,.92)';
    g.beginPath();
    g.moveTo(cx, n * 0.06);
    g.lineTo(cx + r * 0.93, cy - r * 0.35);
    g.arc(cx, cy, r, -0.36, Math.PI + 0.36);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(70,120,190,.9)';
    g.lineWidth = n * 0.045;
    g.beginPath();
    g.arc(cx, cy, r * 0.97, 0.25, Math.PI - 0.25);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,1)';
    g.beginPath();
    g.ellipse(cx - r * 0.38, cy - r * 0.1, r * 0.17, r * 0.3, -0.35, 0, 7);
    g.fill();
  });

  const vert = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iVel; attribute vec2 iSR;
uniform float stretch; uniform bool align; varying vec2 vUv; varying vec4 vCol; varying float vDepth;
void main(){
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0); vec2 c = position.xy; vUv = uv;
  vec3 vv = (modelViewMatrix * vec4(iVel, 0.0)).xyz; float L = length(vv.xy); vec2 dir = L > 1e-5 ? vv.xy / L : vec2(0.0, 1.0); vec2 nrm = vec2(dir.y, -dir.x);
  if (stretch > 0.0) { float len = iSR.x + L * stretch; mv.xy += nrm * c.x * iSR.x + dir * c.y * len; }
  else if (align) { mv.xy += (-nrm * c.x - dir * c.y) * iSR.x; }   // sprite top (the drop's tip) trails the velocity
  else { float cs = cos(iSR.y), sn = sin(iSR.y); mv.xy += mat2(cs, sn, -sn, cs) * c * iSR.x; }
  vDepth = -mv.z; vCol = iCol; gl_Position = projectionMatrix * mv; }`;
  const frag = `
uniform sampler2D map; uniform float intensity, fogNear, fogFar; uniform vec3 fogColor; uniform bool additive, useFog; varying vec2 vUv; varying vec4 vCol; varying float vDepth;
void main(){
  vec4 t = texture2D(map, vUv); vec4 c = vec4(vCol.rgb * t.rgb * intensity, vCol.a * t.a);
  if (useFog) { float f = smoothstep(fogNear, fogFar, vDepth); if (additive) c.a *= 1.0 - f; else c.rgb = mix(c.rgb, fogColor, f); }
  if (c.a < .003) discard; gl_FragColor = c; }`;

  const quad = new THREE.PlaneGeometry(1, 1);
  const _c = new THREE.Color(),
    _v0 = new THREE.Vector3(),
    _o = new THREE.Vector3();
  const EMS = [];
  if (E.beforeRender)
    E.beforeRender(() => {
      for (const em of EMS) if (em.mesh.visible) em.flush();
    });

  function add(type, o = {}) {
    const P = {...PRESETS[type], ...o};
    if (!PRESETS[type] && !o.rate && !o.burst) throw new Error('particles: unknown type ' + type);
    const seed = o.seed ?? (EMS.length + 1) * 7919;
    const fallLife = P.life === 'fall';
    const lifeMax = fallLife ? P.height / Math.max(0.1, Math.abs(P.vel[1]) - Math.abs(P.velJit[1])) : P.life[1];
    const N = P.max ?? Math.ceil(P.burst ? P.burst : P.rate * lifeMax + 4);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    const A = {iPos: new Float32Array(N * 3), iCol: new Float32Array(N * 4), iVel: new Float32Array(N * 3), iSR: new Float32Array(N * 2)};
    for (const [k, a] of Object.entries(A)) {
      const at = new THREE.InstancedBufferAttribute(a, a.length / N);
      at.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, at);
    }
    const add_ = P.blend === 'add';
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: add_ ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        map: {value: tex[P.tex] || tex.soft},
        stretch: {value: P.stretch || 0},
        align: {value: !!P.align},
        intensity: {value: P.intensity ?? 1},
        additive: {value: add_},
        useFog: {value: fog && P.fog !== false},
        fogNear: {value: 1e5},
        fogFar: {value: 2e5},
        fogColor: {value: new THREE.Color()}
      }
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = P.renderOrder ?? (add_ ? 12 : 10);
    (o.parent || scene).add(mesh);
    E.transient(mesh);
    // colour ramp stops [t, r, g, b, a] in sRGB -> linear
    const ramp = P.color.map(([t, r, gg, b, a]) => {
      _c.setRGB(r, gg, b, THREE.SRGBColorSpace);
      return [t, _c.r, _c.g, _c.b, a];
    });
    const colAt = (u, out) => {
      let i = 0;
      while (i < ramp.length - 2 && u > ramp[i + 1][0]) i++;
      const a = ramp[i],
        b = ramp[i + 1],
        k = Math.min(1, Math.max(0, (u - a[0]) / Math.max(1e-6, b[0] - a[0])));
      for (let j = 0; j < 4; j++) out[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * k;
      return out;
    };
    const em = {mesh, P, N, type, alive: 0};
    const tmp = [0, 0, 0, 0],
      pool = [];

    // one particle at emitter time t; returns false if not alive
    function particle(i, t, origin, out) {
      const h = ch => hh(seed, i, ch);
      const birth = P.burst ? h(1) * (P.burstSpread || 0) : (i + h(1) * 0.9) / P.rate;
      if (!P.burst && P.duration != null && birth > P.duration) return false;
      const age = t - birth;
      if (age < 0) return false;
      // start velocity / offset
      const vx = P.vel[0] + (h(2) * 2 - 1) * P.velJit[0],
        vy = P.vel[1] + (h(3) * 2 - 1) * P.velJit[1],
        vz = P.vel[2] + (h(4) * 2 - 1) * P.velJit[2];
      let ox = 0,
        oy = 0,
        oz = 0;
      if (P.shape === 'disc') {
        const a = h(5) * 6.2832,
          r = Math.sqrt(h(6)) * P.radius;
        ox = Math.cos(a) * r;
        oz = Math.sin(a) * r;
      } else if (P.shape === 'sphere') {
        const a = h(5) * 6.2832,
          u = h(6) * 2 - 1,
          r = Math.cbrt(h(7)) * P.radius,
          s = Math.sqrt(1 - u * u);
        ox = Math.cos(a) * s * r;
        oy = u * r;
        oz = Math.sin(a) * s * r;
      } else if (P.shape === 'box') {
        ox = (h(5) - 0.5) * P.box[0];
        oy = P.height ?? 0;
        oz = (h(7) - 0.5) * P.box[2];
      }
      const life = fallLife ? (P.height + 1) / Math.max(0.1, -vy) : P.life[0] + h(8) * (P.life[1] - P.life[0]);
      if (age >= life) return false;
      const u = age / life;
      // origin: Vector3, or (birthTime, i) => Vector3 | {p, q} (q rotates the start offset + velocity: emitters on a moving/turning thing)
      const O0 = typeof origin === 'function' ? origin(birth, i) : origin,
        O = O0.isVector3 ? O0 : O0.p;
      const sx = P.dirFn ? P.dirFn(i) : 1;
      let v0 = _v0.set(vx * sx, vy, vz),
        off = _o.set(ox * sx, oy, oz);
      if (O0.q) {
        v0.applyQuaternion(O0.q);
        off.applyQuaternion(O0.q);
      }
      // closed-form drag + gravity + wind (world space)
      const k = P.k || 0,
        g = P.g || [0, 0, 0],
        w = P.wind || [0, 0, 0];
      let px, py, pz, ux, uy, uz;
      if (k > 0) {
        const e = Math.exp(-k * age),
          f = (1 - e) / k;
        const ix = w[0] + g[0] / k,
          iy = w[1] + g[1] / k,
          iz = w[2] + g[2] / k;
        px = ix * age + (v0.x - ix) * f;
        py = iy * age + (v0.y - iy) * f;
        pz = iz * age + (v0.z - iz) * f;
        ux = ix + (v0.x - ix) * e;
        uy = iy + (v0.y - iy) * e;
        uz = iz + (v0.z - iz) * e;
      } else {
        px = (v0.x + w[0]) * age + 0.5 * g[0] * age * age;
        py = v0.y * age + 0.5 * g[1] * age * age;
        pz = (v0.z + w[2]) * age + 0.5 * g[2] * age * age;
        ux = v0.x + w[0] + g[0] * age;
        uy = v0.y + g[1] * age;
        uz = v0.z + w[2] + g[2] * age;
      }
      if (P.sway) {
        const ph = h(9) * 6.28,
          fr = P.sway[1] * (0.7 + h(10) * 0.6);
        px += Math.sin(age * fr + ph) * P.sway[0];
        pz += Math.cos(age * fr * 0.8 + ph) * P.sway[0];
      }
      out.x = O.x + off.x + px;
      out.y = O.y + off.y + py;
      out.z = O.z + off.z + pz;
      out.vx = ux;
      out.vy = uy;
      out.vz = uz;
      out.i = i;
      const sz = (P.size[0] + (P.size[1] - P.size[0]) * u) * (1 + (h(11) * 2 - 1) * (P.sizeJit || 0));
      out.size = sz * (o.scale ?? 1);
      out.rot = h(12) * 6.28 + (P.spin || 0) * (h(13) - 0.5) * 2 * age;
      colAt(u, tmp);
      out.r = tmp[0];
      out.g = tmp[1];
      out.b = tmp[2];
      out.a = tmp[3] * (o.alpha ?? 1);
      return true;
    }

    // draw the emitter at time t (seconds since it started). opts: {at: Vector3 | (birthTime) => Vector3, alpha}
    em.update = function (t, u = {}) {
      const origin = u.at ?? o.at ?? new THREE.Vector3();
      if (t < 0 && !P.prewarm) {
        mesh.visible = false;
        em.alive = 0;
        return em;
      }
      const tt = P.prewarm ? t + lifeMax : t;
      let i0 = 0,
        i1 = N;
      if (!P.burst) {
        i1 = Math.floor(tt * P.rate) + 1;
        i0 = Math.max(0, Math.floor((tt - lifeMax) * P.rate) - 1);
      }
      let cnt = 0;
      for (let i = i0; i < i1 && cnt < N; i++) {
        const p = (pool[cnt] ||= {});
        if (particle(i, tt, origin, p)) cnt++;
      }
      em.list = pool.slice(0, cnt);
      em.alive = cnt;
      mesh.visible = cnt > 0;
      if (!E.beforeRender) em.flush(); // engine without the hook: sort with the camera as it is now
      return em;
    };
    // write the instance buffers. Runs right before the frame is rendered (E.beforeRender, after camfx), so normal-blended
    // particles are depth-sorted with the final camera of *this* frame. Sorting inside the shot would use whatever camera
    // the previous frame left behind when update() runs before cam(), which made frames depend on render order.
    em.flush = function () {
      const list = em.list;
      if (!list) return;
      em.list = null;
      if (!add_) {
        const cp = camera.position;
        for (const p of list) p.d = (p.x - cp.x) ** 2 + (p.y - cp.y) ** 2 + (p.z - cp.z) ** 2;
        list.sort((a, b) => b.d - a.d || a.i - b.i);
      }
      const n = Math.min(N, list.length);
      for (let j = 0; j < n; j++) {
        const p = list[j];
        A.iPos[j * 3] = p.x;
        A.iPos[j * 3 + 1] = p.y;
        A.iPos[j * 3 + 2] = p.z;
        A.iVel[j * 3] = p.vx;
        A.iVel[j * 3 + 1] = p.vy;
        A.iVel[j * 3 + 2] = p.vz;
        A.iCol[j * 4] = p.r;
        A.iCol[j * 4 + 1] = p.g;
        A.iCol[j * 4 + 2] = p.b;
        A.iCol[j * 4 + 3] = p.a;
        A.iSR[j * 2] = p.size;
        A.iSR[j * 2 + 1] = p.rot;
      }
      for (const k of Object.keys(A)) g.attributes[k].needsUpdate = true;
      g.instanceCount = n;
      const F = scene.fog,
        U = mat.uniforms;
      if (F && U.useFog.value) {
        U.fogNear.value = F.near;
        U.fogFar.value = F.far;
        U.fogColor.value.copy(F.color);
      }
      return em;
    };
    EMS.push(em);
    return em;
  }

  // explosion = fireball + smoke + sparks; update(t) returns {flash} (0..1, for E.lights / E.shake)
  function explosion(o = {}) {
    const s = o.scale ?? 1;
    const parts = [
      add('boomsmoke', {...o, scale: s, ...(o.smoke || {})}),
      add('fireball', {...o, scale: s, ...(o.fire || {})}),
      add('sparks', {burst: 90, ...o, scale: s, velJit: [14, 10, 14], ...(o.sparks || {})})
    ];
    return {
      parts,
      update(t, u = {}) {
        for (const p of parts) p.update(t, u);
        const flash = t < 0 ? 0 : Math.exp(-t * 7) * Math.min(1, t * 30);
        return {flash};
      }
    };
  }
  // tears streaming sideways out of both eyes of a char. Call update(t) after posing the char; the eyes are read at the
  // current frame (fine for short-lived drops; a moving head drags its stream along).
  function tears(c, o = {}) {
    const em = add('tears', {...o, dirFn: i => (i % 2 ? 1 : -1)});
    const L = new THREE.Vector3(),
      R = new THREE.Vector3(),
      q = new THREE.Quaternion();
    return {
      em,
      update(t) {
        c.headGroup.updateMatrixWorld(true);
        c.headGroup.localToWorld(L.set(-0.24, 0.08, 0.68));
        c.headGroup.localToWorld(R.set(0.24, 0.08, 0.68));
        c.headGroup.getWorldQuaternion(q);
        return em.update(t, {at: (b, i) => ({p: i % 2 ? R : L, q})});
      }
    };
  }
  return {add, explosion, tears, PRESETS, EMS, tex};
}
