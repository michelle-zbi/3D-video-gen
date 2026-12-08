// chud_props.js — Roblox-style props for the "chud" BBQ reel.
// Usage: import {makeProps} from '/reelkit/props/chud_props.js';
//        const P = makeProps(THREE, {RoundedBoxGeometry});
// Every maker returns a THREE.Group at the origin, standing on y=0, front facing +z.
// Units = studs (adult R6 character ≈ 5.2 tall).

export function makeProps(THREE, {RoundedBoxGeometry}) {
  // ---------------------------------------------------------------- helpers
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({color: c, roughness: 0.85, metalness: 0, ...o});
  const CHROME = () => M(0xe4e8ee, {metalness: 0.4, roughness: 0.22});
  function mesh(geo, mat, parent, x = 0, y = 0, z = 0, cast = true) {
    const m = new THREE.Mesh(geo, (mat && mat.isMaterial) || Array.isArray(mat) ? mat : M(mat));
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  const box = (w, h, d, m, p, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, p, x, y, z);
  const rbox = (w, h, d, m, p, x, y, z, r = 0.08) =>
    mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), m, p, x, y, z);
  // cylinder lying along x
  const cylX = (r, len, m, p, x, y, z, seg = 16) => {
    const c = mesh(new THREE.CylinderGeometry(r, r, len, seg), m, p, x, y, z);
    c.rotation.z = Math.PI / 2;
    return c;
  };
  function cv(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  function rng(seed) {
    // mulberry32
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const frac = x => x - Math.floor(x);
  function tube(points, r, m, p, seg = 24) {
    const curve = new THREE.CatmullRomCurve3(points.map(v => new THREE.Vector3(...v)));
    return mesh(new THREE.TubeGeometry(curve, seg, r, 8, false), m, p);
  }

  // ---------------------------------------------------------------- GRILL
  // Propane cart grill. Closed height 3.2. Firebox 2.4 wide (x) × 1.3 deep (z).
  // userData.lid    : Group, pivot at back hinge; lid.rotation.x = -1.3 opens it.
  // userData.valve  : Group on top of the propane tank; spin with valve.rotation.y.
  // userData.grateY : local y of the cooking grate surface (2.58). Grate spans x ±1.1, z ±0.55.
  // userData.tankPos: local position of the tank top (for close-ups).
  function makeGrill() {
    const g = new THREE.Group();
    g.name = 'grill';
    const body = M(0x2b2d33, {roughness: 0.55, metalness: 0.1});
    const dark = M(0x16171a, {roughness: 0.9});
    const steel = CHROME();
    const black = M(0x111111, {roughness: 0.6});
    // cart legs + shelf
    for (const x of [-1.02, 1.02]) for (const z of [-0.5, 0.5]) rbox(0.16, 1.75, 0.16, body, g, x, 0.875, z, 0.04);
    rbox(2.2, 0.08, 1.12, M(0x5a5e66, {roughness: 0.7}), g, 0, 0.42, 0, 0.03);
    for (const z of [-0.5, 0.5]) box(2.04, 0.08, 0.08, body, g, 0, 1.55, z);
    // caster wheels
    for (const z of [-0.5, 0.5]) {
      const w = cylX(0.16, 0.1, black, g, -1.13, 0.16, z, 14);
    }
    // a little charcoal bag + spare stuff on shelf (visual interest)
    rbox(0.7, 0.6, 0.45, M(0x2f5fb3), g, -0.45, 0.76, 0, 0.06);
    rbox(0.5, 0.14, 0.46, M(0xe9e2cf), g, -0.45, 1.0, 0, 0.05);
    // firebox (open top) y 1.75..2.6
    rbox(2.4, 0.12, 1.3, body, g, 0, 1.81, 0, 0.05); // floor
    rbox(2.4, 0.85, 0.1, body, g, 0, 2.175, -0.6, 0.04); // back
    rbox(0.1, 0.85, 1.3, body, g, -1.15, 2.175, 0, 0.04); // sides
    rbox(0.1, 0.85, 1.3, body, g, 1.15, 2.175, 0, 0.04);
    rbox(2.4, 0.85, 0.1, body, g, 0, 2.175, 0.6, 0.04); // front wall
    // stainless control panel on the front
    const panel = rbox(2.5, 0.42, 0.14, steel, g, 0, 2.02, 0.68, 0.05);
    panel.rotation.x = -0.18;
    for (const x of [-0.7, 0, 0.7]) {
      const k = mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.12, 14), black, g, x, 2.02, 0.78);
      k.rotation.x = Math.PI / 2 - 0.18;
      box(0.04, 0.14, 0.03, M(0xeeeeee), g, x, 2.05, 0.85).rotation.x = -0.18;
    }
    // burners + glowing-ish lava rocks inside
    for (const z of [-0.3, 0, 0.3]) cylX(0.045, 2.1, M(0x777b82, {roughness: 0.5}), g, 0, 2.0, z, 8);
    box(2.2, 0.06, 1.1, dark, g, 0, 1.9, 0);
    // grate (chrome bars along z) at y 2.555
    const grateM = M(0xb4bac2, {metalness: 0.3, roughness: 0.35});
    for (let i = 0; i < 11; i++) box(0.05, 0.05, 1.12, grateM, g, -1.0 + i * 0.2, 2.555, 0);
    for (const z of [-0.5, 0.5]) box(2.18, 0.05, 0.05, grateM, g, 0, 2.53, z);
    // side shelves
    for (const s of [-1, 1]) {
      rbox(0.9, 0.1, 1.1, M(0x55595f, {roughness: 0.6}), g, s * 1.65, 2.5, 0, 0.04);
      const br = box(0.06, 0.5, 0.06, body, g, s * 1.5, 2.25, 0.45);
      br.rotation.z = s * 0.7;
      const br2 = box(0.06, 0.5, 0.06, body, g, s * 1.5, 2.25, -0.45);
      br2.rotation.z = s * 0.7;
    }
    // hanging tool hooks: spatula + tongs on the left shelf front
    const sp = new THREE.Group();
    sp.position.set(-1.85, 2.4, 0.6);
    g.add(sp);
    box(0.06, 0.5, 0.04, M(0x5b3a21), sp, 0, -0.2, 0);
    rbox(0.18, 0.26, 0.03, steel, sp, 0, -0.55, 0, 0.02);
    const tg = new THREE.Group();
    tg.position.set(-1.5, 2.4, 0.6);
    g.add(tg);
    for (const dx of [-0.03, 0.03]) {
      const a = box(0.03, 0.7, 0.03, steel, tg, dx, -0.33, 0);
      a.rotation.z = dx * 2;
    }
    // LID — pivot at back hinge (y 2.6, z -0.65)
    const lid = new THREE.Group();
    lid.name = 'lid';
    lid.position.set(0, 2.6, -0.65);
    g.add(lid);
    rbox(2.44, 0.6, 1.36, body, lid, 0, 0.3, 0.68, 0.26);
    rbox(2.0, 0.05, 1.0, dark, lid, 0, 0.01, 0.68, 0.02); // underside (seen when open)
    // lid front badge + thermometer
    rbox(1.0, 0.18, 0.04, steel, lid, 0, 0.3, 1.37, 0.03);
    mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 16), steel, lid, 0, 0.5, 1.3).rotation.x = Math.PI / 2 - 0.7;
    // lid handle
    for (const x of [-0.7, 0.7]) box(0.07, 0.07, 0.22, steel, lid, x, 0.22, 1.44);
    cylX(0.055, 1.6, steel, lid, 0, 0.22, 1.56, 12);
    // hinge pins
    for (const x of [-1.0, 1.0]) cylX(0.06, 0.2, steel, lid, x, 0.02, 0, 10);
    // PROPANE TANK — stands on the ground under the right shelf
    const tank = new THREE.Group();
    tank.position.set(1.72, 0, 0.05);
    g.add(tank);
    const tankM = M(0xf1efe9, {roughness: 0.45, metalness: 0.1});
    mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 20, 1, true), M(0xd5d3cc, {side: THREE.DoubleSide, roughness: 0.5}), tank, 0, 0.07, 0); // foot ring
    mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.9, 22), tankM, tank, 0, 0.62, 0);
    const top = mesh(new THREE.SphereGeometry(0.44, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), tankM, tank, 0, 1.07, 0);
    top.scale.y = 0.5;
    const bot = mesh(new THREE.SphereGeometry(0.44, 22, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), tankM, tank, 0, 0.17, 0);
    bot.scale.y = 0.25;
    mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 22), M(0x2a6fd6), tank, 0, 0.55, 0); // label band
    // collar (open ring with handle cutouts)
    mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.32, 18, 1, true), M(0xd8d6cf, {side: THREE.DoubleSide, roughness: 0.5}), tank, 0, 1.35, 0);
    mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 22), M(0xd8d6cf), tank, 0, 1.51, 0).rotation.x = Math.PI / 2;
    // valve stem + regulator
    mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.22, 10), M(0xb08d3a, {metalness: 0.7, roughness: 0.35}), tank, 0, 1.36, 0);
    const reg = mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10),
      M(0xc8a24a, {metalness: 0.7, roughness: 0.35}),
      tank,
      -0.12,
      1.36,
      0
    );
    reg.rotation.z = Math.PI / 2;
    // RED VALVE HANDWHEEL (rotatable about y)
    const valve = new THREE.Group();
    valve.name = 'valve';
    valve.position.set(0, 1.52, 0);
    tank.add(valve);
    const red = M(0xe02424, {roughness: 0.45});
    mesh(new THREE.TorusGeometry(0.17, 0.04, 8, 22), red, valve, 0, 0, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const s = box(0.34, 0.05, 0.06, red, valve, 0, 0, 0);
      s.rotation.y = (i * Math.PI) / 3;
    }
    mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.09, 12), red, valve, 0, 0, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      box(0.05, 0.07, 0.05, red, valve, Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17).rotation.y = -a;
    }
    // hose tank regulator -> grill
    tube(
      [
        [1.72 - 0.2, 1.36, 0.05],
        [1.35, 1.25, 0.3],
        [1.15, 1.45, 0.35],
        [0.95, 1.75, 0.3]
      ],
      0.045,
      M(0x151515, {roughness: 0.7}),
      g,
      20
    );
    g.userData.lid = lid;
    g.userData.valve = valve;
    g.userData.grateY = 2.58;
    g.userData.tankPos = new THREE.Vector3(1.72, 1.52, 0.05);
    return g;
  }

  // ---------------------------------------------------------------- FIRE
  // userData.update(t, intensity): deterministic. intensity 0 → hidden, 1 → ~6 tall.
  // Base radius ~0.35 (small) .. 1.2 (huge). Origin = base of the flames.
  // userData.light: PointLight that follows intensity (can be removed if unwanted).
  function makeFire({seed = 7, light = true} = {}) {
    const g = new THREE.Group();
    g.name = 'fire';
    const r = rng(seed);
    const cube = new THREE.BoxGeometry(1, 1, 1);
    // toneMapped:false so the flames stay saturated and fully bright under ACES (reads as glowing)
    const mk = c => new THREE.MeshBasicMaterial({color: c, toneMapped: false});
    const mats = [mk(0xfff0a0), mk(0xffd23c), mk(0xffa224), mk(0xff6a16), mk(0xe8401a), mk(0xb8280e)]; // core → tip
    const N = 64,
      flames = [];
    for (let i = 0; i < N; i++) {
      const m = new THREE.Mesh(cube, mats[0]);
      m.castShadow = false;
      m.receiveShadow = false;
      g.add(m);
      flames.push({
        m,
        a: r() * Math.PI * 2,
        r0: Math.sqrt(r()),
        sp: 0.75 + r() * 0.7,
        off: r(),
        s: 0.38 + r() * 0.42,
        rs: r() * 6,
        ph: r() * 10,
        lvl: r()
      });
    }
    // static-ish core blocks
    const cores = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(cube, mats[i < 2 ? 1 : 2]);
      g.add(m);
      cores.push({m, a: (i / 5) * Math.PI * 2 + r(), rr: i < 2 ? 0.1 : 0.45, ph: r() * 10, s: 0.6 + r() * 0.3});
    }
    // sparks
    const sparks = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(cube, mats[1]);
      g.add(m);
      sparks.push({m, a: r() * Math.PI * 2, sp: 0.35 + r() * 0.3, off: r(), dr: 0.3 + r() * 0.7});
    }
    // smoke
    const smoke = [],
      smokeGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.18);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0x34302c : i % 3 === 1 ? 0x4a4541 : 0x625c57,
        roughness: 1,
        transparent: true,
        opacity: 0.6,
        depthWrite: false
      });
      const m = new THREE.Mesh(smokeGeo, mat);
      m.castShadow = false;
      g.add(m);
      smoke.push({m, mat, a: r() * Math.PI * 2, sp: 0.16 + r() * 0.1, off: r(), rs: r() * 4, s: 0.7 + r() * 0.6, wx: 0.6 + r() * 0.8});
    }
    let pl = null;
    if (light) {
      pl = new THREE.PointLight(0xff8a30, 0, 18, 1.4);
      pl.position.set(0, 1.2, 0);
      g.add(pl);
    }
    function update(t, I) {
      I = Math.max(0, Math.min(1, I || 0));
      g.visible = I > 0.002;
      if (pl) pl.intensity = 0;
      if (!g.visible) return;
      const H = 0.5 + 5.5 * I,
        R = 0.3 + 0.9 * I,
        S = 0.35 + 0.75 * I;
      const active = Math.round(N * (0.35 + 0.65 * I));
      flames.forEach((f, i) => {
        if (i >= active) {
          f.m.visible = false;
          return;
        }
        f.m.visible = true;
        const p = frac(t * f.sp * (1.1 + 0.5 * I) + f.off);
        const taper = Math.pow(1 - p, 0.6);
        const rad = f.r0 * R * taper;
        const sway = Math.sin(t * 3.1 + p * 4 + f.ph) * 0.18 * p * (0.4 + I);
        const x = Math.cos(f.a + t * 0.6) * rad + sway;
        const z = Math.sin(f.a + t * 0.6) * rad + Math.cos(t * 2.7 + f.ph) * 0.1 * p;
        const y = Math.pow(p, 0.85) * H * (0.55 + 0.45 * f.lvl) + 0.05;
        const grow = Math.min(1, p / 0.08);
        const sz = f.s * S * (1 - p * 0.7) * grow * (0.85 + 0.15 * Math.sin(t * 17 + f.ph));
        f.m.position.set(x, y, z);
        f.m.scale.set(sz, sz * 1.25, sz);
        f.m.rotation.set(f.rs + t * 1.3, f.rs * 2 + t * 0.9, 0.785 + Math.sin(t * 4 + f.ph) * 0.3);
        const q = p * 0.9 + f.r0 * 0.25 + 0.06 * Math.sin(t * 9 + f.ph);
        f.m.material = mats[Math.max(0, Math.min(5, Math.floor(q * 6)))];
      });
      cores.forEach((c, i) => {
        const fl = 0.8 + 0.2 * Math.sin(t * 11 + c.ph) * Math.sin(t * 7.3 + c.ph * 2);
        const s = c.s * S * fl * 1.05;
        c.m.position.set(Math.cos(c.a) * c.rr * R, s * 0.55, Math.sin(c.a) * c.rr * R);
        c.m.scale.set(s, s * 1.3, s);
        c.m.rotation.set(0, c.a + t * 0.7, 0.785 * (i % 2));
      });
      sparks.forEach(s => {
        const p = frac(t * s.sp + s.off);
        s.m.visible = I > 0.25;
        const y = p * H * 1.4 + 0.2,
          rr = s.dr * R * (0.4 + p);
        s.m.position.set(Math.cos(s.a + p * 3) * rr, y, Math.sin(s.a + p * 3) * rr);
        const sz = 0.09 * (1 - p) * (0.5 + I);
        s.m.scale.setScalar(sz);
        s.m.rotation.set(t * 5, t * 3, 0);
      });
      smoke.forEach((s, i) => {
        const p = frac(t * s.sp + s.off);
        const y = H * 0.7 + p * (2 + H * 1.4);
        const drift = p * p * 2.2 * s.wx * (0.4 + I);
        s.m.position.set(Math.cos(s.a) * R * 0.5 * (1 + p) + drift, y, Math.sin(s.a) * R * 0.5 * (1 + p) - drift * 0.3);
        const sz = s.s * (0.35 + 0.55 * I) * (0.5 + p * 1.6);
        s.m.scale.setScalar(sz);
        s.m.rotation.set(s.rs + t * 0.3, s.rs + t * 0.2, 0);
        s.mat.opacity = 0.85 * Math.min(1, p * 5) * (1 - p) * Math.min(1, I * 2.2);
        s.m.visible = s.mat.opacity > 0.01;
      });
      if (pl) {
        pl.intensity = I * 45 * (0.82 + 0.18 * Math.sin(t * 13) * Math.sin(t * 5.7 + 1));
        pl.position.y = H * 0.3;
        pl.distance = 6 + 16 * I;
      }
    }
    g.userData.update = update;
    g.userData.light = pl;
    update(0, 1);
    return g;
  }

  // ---------------------------------------------------------------- MOWER
  // Deck ≈1.3 wide × 1.6 long. Handle grip bar at y≈3.0, z≈-1.8 (behind deck), grip spans x ±0.6.
  // userData.wheels: 4 Groups, spin with wheel.rotation.x (positive = rolling toward +z... use -dist/radius for forward).
  // userData.wheelRadius = 0.28, userData.grip = Vector3(0,3.0,-1.8)
  function makeMower() {
    const g = new THREE.Group();
    g.name = 'mower';
    const red = M(0xd8261f, {roughness: 0.5, metalness: 0.1});
    const black = M(0x1b1b1d, {roughness: 0.7});
    const gray = M(0x9aa0a8, {metalness: 0.3, roughness: 0.4});
    // deck
    rbox(1.3, 0.36, 1.6, red, g, 0, 0.46, 0, 0.14);
    rbox(1.18, 0.1, 1.45, red, g, 0, 0.68, 0, 0.05);
    rbox(1.36, 0.14, 0.2, black, g, 0, 0.33, 0.78, 0.05); // front bumper skirt
    // engine
    mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.3, 18), black, g, 0, 0.86, 0.05);
    mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.24, 18), M(0x2f2f33, {roughness: 0.5}), g, 0, 1.12, 0.05);
    rbox(0.36, 0.14, 0.36, M(0xf2c230, {roughness: 0.5}), g, 0, 1.28, 0.05, 0.05); // fuel cap block
    mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), black, g, 0.22, 1.24, 0.2);
    rbox(0.22, 0.2, 0.18, gray, g, -0.38, 0.9, 0.3, 0.04); // air filter
    // wheels
    const wheels = [];
    for (const z of [0.6, -0.6])
      for (const x of [-0.7, 0.7]) {
        const w = new THREE.Group();
        w.position.set(x, 0.28, z);
        g.add(w);
        cylX(0.28, 0.16, black, w, 0, 0, 0, 16);
        cylX(0.15, 0.18, M(0xe6e6e6, {roughness: 0.5}), w, 0, 0, 0, 12);
        box(0.19, 0.2, 0.05, M(0xbfbfbf), w, 0, 0, 0); // hub spoke so spinning reads
        wheels.push(w);
      }
    // handle: two bars from deck rear (y .6, z -.7) to grip (y 3.0, z -1.8)
    const handleM = M(0x2a2a2e, {metalness: 0.2, roughness: 0.5});
    const a = new THREE.Vector3(0, 0.62, -0.72),
      b = new THREE.Vector3(0, 3.0, -1.8);
    const len = a.distanceTo(b),
      ang = Math.atan2(b.z - a.z, b.y - a.y);
    for (const x of [-0.55, 0.55]) {
      const bar = mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 8), handleM, g, x, (a.y + b.y) / 2, (a.z + b.z) / 2);
      bar.rotation.x = ang;
      box(0.14, 0.2, 0.14, black, g, x, 0.64, -0.72); // mount
    }
    cylX(0.07, 1.3, black, g, 0, 3.0, -1.8, 12); // foam grip
    cylX(0.035, 1.1, handleM, g, 0, 1.9, -1.29, 8); // cross brace
    const bail = cylX(0.03, 1.1, M(0xe0e0e0, {metalness: 0.3, roughness: 0.3}), g, 0, 2.86, -1.62, 8); // safety bail
    // grass bag
    const bag = rbox(0.95, 0.62, 0.7, M(0x3d7a3a, {roughness: 0.95}), g, 0, 0.78, -1.05, 0.2);
    bag.rotation.x = -0.35;
    rbox(0.9, 0.1, 0.1, black, g, 0, 0.9, -0.7, 0.04);
    g.userData.wheels = wheels;
    g.userData.wheelRadius = 0.28;
    g.userData.grip = new THREE.Vector3(0, 3.0, -1.8);
    return g;
  }

  // ---------------------------------------------------------------- PICKUP
  // Lifted pickup. Length ≈7.4 (z, bumper to bumper), width ≈4.1 incl. tyres, roof ≈5.95, light bar ≈6.25.
  // userData.wheels: 4 Groups (front pair z=+2.35, rear z=-2.35); spin with wheel.rotation.x.
  // userData.wheelRadius = 1.45; userData.bedFloorY (3.35), bed spans x ±1.35, z -3.45..-0.95.
  function makePickup({color = 0x941421} = {}) {
    const g = new THREE.Group();
    g.name = 'pickup';
    const paint = M(color, {roughness: 0.4, metalness: 0.15});
    const black = M(0x18181b, {roughness: 0.7});
    const tireM = M(0x1d1d1f, {roughness: 0.95});
    const chrome = CHROME();
    const glass = M(0x4d7396, {roughness: 0.15, metalness: 0.1});
    const WR = 1.45,
      WX = 1.62,
      WZ = 2.35,
      B0 = 3.05; // wheel radius, track/2, axle z, body bottom
    // wheels with knobby tread (InstancedMesh)
    const wheels = [];
    const lugGeo = new THREE.BoxGeometry(0.98 + 0.14, 0.34, 0.42);
    for (const z of [WZ, -WZ])
      for (const s of [-1, 1]) {
        const w = new THREE.Group();
        w.position.set(s * WX, WR, z);
        g.add(w);
        cylX(WR - 0.1, 1.0, tireM, w, 0, 0, 0, 28);
        const lugs = new THREE.InstancedMesh(lugGeo, tireM, 18);
        lugs.castShadow = true;
        lugs.receiveShadow = true;
        const d = new THREE.Object3D();
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          d.position.set(i % 2 ? 0.06 : -0.06, Math.cos(a) * (WR - 0.14), Math.sin(a) * (WR - 0.14));
          d.rotation.set(-a, 0, 0);
          d.updateMatrix();
          lugs.setMatrixAt(i, d.matrix);
        }
        w.add(lugs);
        // rim
        cylX(0.78, 1.04, M(0x2a2a2e, {roughness: 0.5}), w, 0, 0, 0, 20);
        cylX(0.62, 1.06, chrome, w, s * 0.0, 0, 0, 16);
        cylX(0.2, 1.12, M(0x2a2a2e, {roughness: 0.5}), w, 0, 0, 0, 10);
        for (let i = 0; i < 3; i++) {
          const sp = box(0.08, 1.1, 0.2, M(0x2a2a2e, {roughness: 0.4}), w, s * 0.54, 0, 0);
          sp.rotation.x = (i / 3) * Math.PI;
        }
        wheels.push(w);
      }
    // axles, frame, lift (yellow shocks) — the comedic gap
    for (const z of [WZ, -WZ]) {
      cylX(0.17, 2.6, black, g, 0, WR, z, 10);
      mesh(new THREE.SphereGeometry(0.4, 12, 10), black, g, 0, WR, z); // diff
      for (const s of [-1, 1]) {
        mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.55, 10), M(0xf2c230, {roughness: 0.45}), g, s * 1.05, WR + 0.8, z + 0.25);
        mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.6, 8), chrome, g, s * 1.05, WR + 0.8, z - 0.2);
        mesh(
          new THREE.CylinderGeometry(0.21, 0.21, 0.9, 12, 1, true),
          M(0xd42b2b, {side: THREE.DoubleSide}),
          g,
          s * 1.05,
          WR + 0.8,
          z - 0.2
        );
      }
    }
    for (const s of [-1, 1]) box(0.2, 0.3, 6.6, black, g, s * 0.95, B0 - 0.15, 0);
    // ---- body
    // hood / front
    rbox(3.0, 1.25, 2.1, paint, g, 0, B0 + 0.62, 2.55, 0.16);
    // power bulge
    rbox(1.3, 0.16, 1.6, paint, g, 0, B0 + 1.28, 2.45, 0.07);
    // cab lower
    rbox(3.0, 1.35, 2.25, paint, g, 0, B0 + 0.67, 0.37, 0.14);
    // cab greenhouse: pillars + roof
    const cabZ0 = -0.7,
      cabZ1 = 1.25,
      gy0 = B0 + 1.32,
      gy1 = B0 + 2.55;
    rbox(2.9, 0.2, 1.85, paint, g, 0, gy1 + 0.05, 0.25, 0.08); // roof
    for (const s of [-1, 1]) {
      box(0.16, gy1 - gy0, 0.2, paint, g, s * 1.36, (gy0 + gy1) / 2, cabZ0 + 0.12); // C pillar
      box(0.14, gy1 - gy0, 0.14, paint, g, s * 1.36, (gy0 + gy1) / 2, 0.3); // B pillar
      const ap = box(0.14, 1.42, 0.16, paint, g, s * 1.36, (gy0 + gy1) / 2 + 0.02, 1.38);
      ap.rotation.x = 0.38; // A pillar
      // side windows
      const sw1 = box(0.06, 1.08, 0.78, glass, g, s * 1.42, (gy0 + gy1) / 2, 0.78);
      sw1.castShadow = false;
      const sw2 = box(0.06, 1.08, 0.78, glass, g, s * 1.42, (gy0 + gy1) / 2, -0.2);
      // mirrors
      rbox(0.36, 0.32, 0.14, black, g, s * 1.72, gy0 + 0.2, 1.45, 0.05);
      box(0.25, 0.06, 0.06, black, g, s * 1.55, gy0 + 0.1, 1.45);
      // door seam + handle
      box(0.02, 1.2, 0.03, black, g, s * 1.505, B0 + 0.67, -0.22);
      box(0.02, 1.2, 0.03, black, g, s * 1.505, B0 + 0.67, 1.45);
      rbox(0.06, 0.08, 0.3, chrome, g, s * 1.52, B0 + 1.0, 0.75, 0.03);
      rbox(0.06, 0.08, 0.3, chrome, g, s * 1.52, B0 + 1.0, -0.15, 0.03);
      // fender flares (black), above both wheels
      for (const z of [WZ, -WZ]) {
        const fl = rbox(0.42, 0.22, 2.9, black, g, s * 1.42, B0 + 0.14, z, 0.08);
        const f1 = rbox(0.42, 0.22, 0.7, black, g, s * 1.42, B0 - 0.1, z + 1.35, 0.08);
        f1.rotation.x = 0.7;
        const f2 = rbox(0.42, 0.22, 0.7, black, g, s * 1.42, B0 - 0.1, z - 1.35, 0.08);
        f2.rotation.x = -0.7;
      }
      // chrome nerf bar / step
      const nb = mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 10), chrome, g, s * 1.62, B0 - 0.25, 0.4);
      nb.rotation.x = Math.PI / 2;
      for (const z of [-0.5, 1.3]) box(0.3, 0.25, 0.08, black, g, s * 1.5, B0 - 0.15, z);
      // bed sides
      rbox(0.14, 1.18, 2.6, paint, g, s * 1.43, B0 + 0.62, -2.2, 0.06);
      rbox(0.2, 0.1, 2.62, black, g, s * 1.42, B0 + 1.24, -2.2, 0.04); // bed rail cap
    }
    // windshield + rear window
    const ws = box(2.64, 1.36, 0.06, glass, g, 0, (gy0 + gy1) / 2 + 0.02, 1.36);
    ws.rotation.x = 0.38;
    box(2.64, 1.05, 0.06, glass, g, 0, (gy0 + gy1) / 2, cabZ0 + 0.02);
    box(2.9, 1.15, 0.16, paint, g, 0, B0 + 0.6, cabZ0 - 0.05); // cab back / bed front wall
    // bed floor (clean, EMPTY) with liner ribs
    const bedFloorY = B0 + 0.3;
    box(2.74, 0.2, 2.5, M(0x2b2b2f, {roughness: 0.95}), g, 0, B0 + 0.2, -2.2);
    for (let i = -3; i <= 3; i++) box(0.07, 0.04, 2.48, M(0x37373c, {roughness: 0.95}), g, i * 0.36, bedFloorY + 0.02, -2.2);
    box(2.9, 1.0, 0.16, paint, g, 0, B0 + 0.6, -3.5); // tailgate
    rbox(1.0, 0.2, 0.04, black, g, 0, B0 + 0.95, -3.59, 0.03); // tailgate handle recess
    for (const s of [-1, 1]) rbox(0.22, 0.55, 0.08, M(0xff2020, {emissive: 0x6a0000, roughness: 0.3}), g, s * 1.32, B0 + 0.75, -3.55, 0.04);
    // ---- front
    rbox(2.3, 0.7, 0.1, M(0x0e0e10, {roughness: 0.5}), g, 0, B0 + 0.72, 3.61, 0.05); // grille
    for (let i = 0; i < 3; i++) box(2.2, 0.06, 0.05, chrome, g, 0, B0 + 0.5 + i * 0.22, 3.67);
    rbox(2.45, 0.1, 0.08, chrome, g, 0, B0 + 1.1, 3.62, 0.04);
    for (const s of [-1, 1]) {
      rbox(0.5, 0.32, 0.08, M(0xfff8e6, {emissive: 0xfff2c8, emissiveIntensity: 0.9, roughness: 0.2}), g, s * 1.15, B0 + 0.9, 3.6, 0.06);
      rbox(0.5, 0.1, 0.06, M(0xffa21a, {emissive: 0x803c00, roughness: 0.3}), g, s * 1.15, B0 + 0.64, 3.6, 0.03);
    }
    // bumpers (chrome)
    rbox(3.4, 0.45, 0.45, chrome, g, 0, B0 - 0.05, 3.75, 0.14);
    rbox(3.2, 0.4, 0.4, chrome, g, 0, B0 - 0.05, -3.68, 0.12);
    for (const s of [-1, 1]) {
      const tr = mesh(new THREE.TorusGeometry(0.12, 0.04, 6, 12), M(0xe02424), g, s * 0.9, B0 - 0.32, 3.9);
      tr.rotation.y = Math.PI / 2;
    } // tow hooks
    // roof light bar
    rbox(2.7, 0.26, 0.3, black, g, 0, gy1 + 0.38, 0.85, 0.06);
    for (let i = 0; i < 8; i++)
      box(
        0.24,
        0.15,
        0.04,
        M(0xffffff, {emissive: 0xfff6dc, emissiveIntensity: 1.2, roughness: 0.2}),
        g,
        -1.12 + i * 0.32,
        gy1 + 0.38,
        1.0
      );
    for (const s of [-1, 1]) box(0.08, 0.2, 0.3, black, g, s * 1.2, gy1 + 0.2, 0.85);
    // antenna
    const ant = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 5), black, g, 1.25, gy1 + 0.3, -0.4);
    ant.rotation.x = -0.15;
    g.userData.wheels = wheels;
    g.userData.wheelRadius = WR;
    g.userData.bedFloorY = bedFloorY;
    return g;
  }

  // ---------------------------------------------------------------- BUNTING
  // Rope from (-length/2,0,0) to (+length/2,0,0), sagging ~6% of length; flags hang below (≈0.6 tall).
  // Flags are one InstancedMesh, double sided, facing ±z.
  function makeBunting(length = 12, {sag = null, spacing = 0.75, seed = 3} = {}) {
    const g = new THREE.Group();
    g.name = 'bunting';
    const S = sag == null ? Math.min(1.2, 0.06 * length + 0.1) : sag;
    const yAt = x => -S * (1 - Math.pow((2 * x) / length, 2));
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const x = -length / 2 + (length * i) / 24;
      pts.push([x, yAt(x), 0]);
    }
    tube(pts, 0.025, M(0xf3f0e6), g, 48).castShadow = false;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.3, 0, 0, 0, -0.7, 0, 0.3, 0, 0], 3));
    tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    const n = Math.max(2, Math.floor(length / spacing));
    const mat = new THREE.MeshStandardMaterial({color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide});
    const inst = new THREE.InstancedMesh(tri, mat, n);
    inst.castShadow = true;
    inst.receiveShadow = false;
    const cols = [0xe63946, 0xf4a261, 0xf9d71c, 0x2ec4b6, 0x3a86ff, 0x8338ec, 0xff5fa2, 0x52b788];
    const d = new THREE.Object3D(),
      r = rng(seed),
      col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = -length / 2 + ((i + 0.5) * length) / n;
      d.position.set(x, yAt(x), 0);
      const slope = Math.atan2(yAt(x + 0.01) - yAt(x - 0.01), 0.02);
      d.rotation.set((r() - 0.5) * 0.25, (r() - 0.5) * 0.4, slope);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
      inst.setColorAt(i, col.set(cols[i % cols.length]));
    }
    g.add(inst);
    g.userData.sag = S;
    return g;
  }

  // ---------------------------------------------------------------- TABLE
  // Folding party table 6.0 long (x) × 2.6 deep (z), top surface at y = userData.topY (2.45).
  function makeTable() {
    const g = new THREE.Group();
    g.name = 'table';
    const L = 6.0,
      D = 2.6,
      TY = 2.4;
    const check = (rx, ry) => {
      const t = cv(128, 128, c => {
        c.fillStyle = '#fbf7f0';
        c.fillRect(0, 0, 128, 128);
        c.fillStyle = 'rgba(214,40,48,.55)';
        c.fillRect(0, 0, 64, 128);
        c.fillRect(0, 0, 128, 64);
        c.fillStyle = '#d42a33';
        c.fillRect(0, 0, 64, 64);
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      return t;
    };
    const sq = 0.8; // world size of one red+white period
    // legs (metal, folding style)
    const legM = M(0x8a8e95, {metalness: 0.3, roughness: 0.4});
    for (const s of [-1, 1]) {
      for (const z of [-0.9, 0.9]) {
        const l = mesh(new THREE.CylinderGeometry(0.06, 0.06, TY - 0.1, 8), legM, g, s * 2.4, (TY - 0.1) / 2, z);
      }
      box(0.06, 0.06, 1.8, legM, g, s * 2.4, 0.5, 0);
      for (const z of [-0.9, 0.9]) box(0.25, 0.06, 0.2, M(0x222222), g, s * 2.4, 0.03, z);
    }
    box(L - 0.2, 0.12, D - 0.2, M(0xe8e4dc), g, 0, TY - 0.06, 0); // tabletop
    // cloth top
    const top = mesh(
      new THREE.BoxGeometry(L + 0.2, 0.04, D + 0.2),
      M(0xffffff, {map: check((L + 0.2) / sq, (D + 0.2) / sq)}),
      g,
      0,
      TY + 0.02,
      0
    );
    const drop = 0.6;
    for (const s of [-1, 1]) {
      mesh(
        new THREE.BoxGeometry(L + 0.2, drop, 0.03),
        M(0xffffff, {map: check((L + 0.2) / sq, drop / sq)}),
        g,
        0,
        TY + 0.04 - drop / 2,
        s * (D / 2 + 0.1)
      );
      mesh(
        new THREE.BoxGeometry(0.03, drop, D + 0.2),
        M(0xffffff, {map: check((D + 0.2) / sq, drop / sq)}),
        g,
        s * (L / 2 + 0.1),
        TY + 0.04 - drop / 2,
        0
      );
    }
    const y0 = TY + 0.04;
    const white = M(0xffffff, {roughness: 0.5});
    // plates
    for (const [x, z] of [
      [-2.2, 0.7],
      [-0.8, 0.75],
      [0.8, 0.75],
      [2.2, 0.7]
    ]) {
      mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.05, 20), white, g, x, y0 + 0.025, z);
      mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.052, 20), M(0xeeeeee, {roughness: 0.5}), g, x, y0 + 0.028, z);
    }
    // napkins on two plates
    rbox(0.3, 0.04, 0.3, M(0x7ec8e3), g, -2.2, y0 + 0.07, 0.7, 0.015).rotation.y = 0.4;
    rbox(0.3, 0.04, 0.3, M(0xf6d55c), g, 0.8, y0 + 0.07, 0.75, 0.015).rotation.y = -0.3;
    // bowls: chips + salad + watermelon platter
    const bowl = (x, z, c, fill) => {
      mesh(new THREE.CylinderGeometry(0.5, 0.32, 0.32, 20), M(c, {roughness: 0.5}), g, x, y0 + 0.16, z);
      const f = mesh(new THREE.SphereGeometry(0.44, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(fill), g, x, y0 + 0.27, z);
      f.scale.y = 0.45;
    };
    bowl(-1.5, -0.45, 0x2f6fd6, 0xf2c14e); // chips
    bowl(0, -0.5, 0xffffff, 0x6fbf4a); // salad
    // chips texture-y bits
    for (let i = 0; i < 5; i++) {
      const c = box(0.16, 0.03, 0.12, M(0xf6cf63), g, -1.5 + Math.cos(i * 1.3) * 0.2, y0 + 0.45, -0.45 + Math.sin(i * 1.3) * 0.2);
      c.rotation.set(0.4 * i, i, 0.3);
    }
    // tomato bits in salad
    for (let i = 0; i < 4; i++)
      mesh(new THREE.SphereGeometry(0.06, 8, 6), M(0xe23b3b), g, Math.cos(i * 1.7) * 0.22, y0 + 0.44, -0.5 + Math.sin(i * 1.7) * 0.22);
    // watermelon slices on a tray
    rbox(1.1, 0.05, 0.6, M(0xdcd6cc), g, 1.6, y0 + 0.025, -0.5, 0.02);
    for (let i = 0; i < 3; i++) {
      const w = new THREE.Group();
      w.position.set(1.25 + i * 0.35, y0 + 0.05, -0.5);
      w.rotation.y = 0.2;
      g.add(w);
      const seg = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 12, 1, false, -Math.PI / 2, Math.PI);
      const sl = mesh(seg, [M(0x2f8a3a), M(0xf0525a), M(0xf0525a)], w, 0, 0, 0);
      sl.rotation.set(Math.PI / 2, 0, 0);
      sl.rotation.z = 0;
      sl.rotation.set(0, Math.PI / 2, Math.PI / 2);
      sl.position.y = 0;
    }
    // red cups
    for (const [x, z] of [
      [-2.65, -0.3],
      [-2.45, -0.75],
      [2.6, -0.1]
    ]) {
      mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.38, 14), M(0xd62828, {roughness: 0.5}), g, x, y0 + 0.19, z);
      mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 14), white, g, x, y0 + 0.36, z);
    }
    // ketchup + mustard
    rbox(0.18, 0.48, 0.18, M(0xd11f1f, {roughness: 0.4}), g, -0.35, y0 + 0.24, 0.05, 0.06);
    mesh(new THREE.ConeGeometry(0.07, 0.18, 8), M(0xffffff), g, -0.35, y0 + 0.57, 0.05);
    rbox(0.18, 0.48, 0.18, M(0xf4c21a, {roughness: 0.4}), g, -0.08, y0 + 0.24, 0.05, 0.06);
    mesh(new THREE.ConeGeometry(0.07, 0.18, 8), M(0xd11f1f), g, -0.08, y0 + 0.57, 0.05);
    g.userData.topY = y0;
    g.userData.size = {x: L + 0.2, z: D + 0.2};
    return g;
  }

  // ---------------------------------------------------------------- SUNGLASSES
  // Head-local: place at (0, 0.05, 0.66) on a 1.35-wide head whose front face is at z≈0.65.
  // Group origin = centre of the lens back plane; lenses extend 0..+0.09 in z; arms run back to z≈-0.62 at x=±0.71.
  function makeSunglasses() {
    const g = new THREE.Group();
    g.name = 'sunglasses';
    const frame = M(0x0d0d0f, {roughness: 0.35, metalness: 0.3});
    const lensM = M(0x0a0c12, {roughness: 0.08, metalness: 0.75});
    const shine = new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.55});
    for (const s of [-1, 1]) {
      const L = new THREE.Group();
      L.position.set(s * 0.33, 0, 0.04);
      L.rotation.y = s * 0.26;
      g.add(L);
      rbox(0.6, 0.34, 0.07, lensM, L, 0, 0, 0, 0.06);
      // shine streaks (front)
      const st = mesh(new THREE.PlaneGeometry(0.07, 0.3), shine, L, -0.1 * s - 0.05, 0, 0.037, false);
      st.rotation.z = -0.6;
      const st2 = mesh(new THREE.PlaneGeometry(0.035, 0.24), shine, L, -0.1 * s + 0.05, -0.01, 0.037, false);
      st2.rotation.z = -0.6;
      // frame top bar over each lens
      rbox(0.64, 0.08, 0.1, frame, L, 0, 0.17, 0, 0.03);
      // temple wrap + arm
      const tp = rbox(0.1, 0.12, 0.2, frame, g, s * 0.66, 0.1, -0.06, 0.03);
      tp.rotation.y = s * 0.5;
      box(0.05, 0.08, 0.62, frame, g, s * 0.71, 0.1, -0.36);
    }
    rbox(0.14, 0.08, 0.08, frame, g, 0, 0.1, 0.07, 0.03); // bridge
    return g;
  }

  // ---------------------------------------------------------------- MANUAL
  // Open booklet ≈1.2 wide (x), 0.78 tall (y). Pages face -z (towards whoever holds it, standing behind it at -z);
  // outer covers face +z (camera): the +x half (front cover) reads "GRILL MANUAL".
  // Origin at the spine centre. userData.pages / userData.cover are the two half meshes.
  function makeManual() {
    const g = new THREE.Group();
    g.name = 'manual';
    const W = 0.58,
      Hh = 0.78,
      T = 0.03;
    const coverTex = cv(256, 344, (c, w, h) => {
      c.fillStyle = '#f2b51d';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d1d1d';
      c.fillRect(0, 0, w, 22);
      c.fillRect(0, h - 22, w, 22);
      c.font = '900 50px Arial Black, Arial';
      c.textAlign = 'center';
      c.fillStyle = '#1d1d1d';
      c.fillText('GRILL', w / 2, 92);
      c.fillText('MANUAL', w / 2 + 2, 148);
      // grill icon
      c.fillStyle = '#1d1d1d';
      c.beginPath();
      c.arc(w / 2, 232, 52, Math.PI, 0);
      c.fill();
      c.fillRect(w / 2 - 60, 232, 120, 14);
      c.lineWidth = 8;
      c.strokeStyle = '#1d1d1d';
      c.beginPath();
      c.moveTo(w / 2 - 40, 246);
      c.lineTo(w / 2 - 55, 300);
      c.moveTo(w / 2 + 40, 246);
      c.lineTo(w / 2 + 55, 300);
      c.stroke();
      c.fillStyle = '#e8401c';
      c.font = '900 24px Arial';
      c.fillText('READ FIRST!', w / 2, 330);
    });
    const backTex = cv(256, 344, (c, w, h) => {
      c.fillStyle = '#f2b51d';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d1d1d';
      c.fillRect(0, 0, w, 22);
      c.fillRect(0, h - 22, w, 22);
      c.fillStyle = '#fff';
      c.fillRect(60, 250, 136, 60);
      c.fillStyle = '#111';
      for (let i = 0; i < 26; i++) c.fillRect(66 + i * 5, 256, i % 3 ? 2 : 3, 44);
    });
    const pageTex = side =>
      cv(256, 344, (c, w, h) => {
        c.fillStyle = '#fbfaf5';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#2b2b2b';
        c.font = '900 26px Arial';
        c.fillText(side ? 'STEP 2' : 'STEP 1', 22, 44);
        c.fillStyle = '#9a9a9a';
        let y = 66;
        const r = rng(side ? 11 : 5);
        while (y < h - 20) {
          if (side === 0 && y > 150 && y < 240) {
            c.strokeStyle = '#555';
            c.lineWidth = 4;
            c.strokeRect(40, 156, w - 80, 76);
            c.fillStyle = '#e8401c';
            c.beginPath();
            c.arc(w / 2, 194, 22, 0, 7);
            c.fill();
            c.fillStyle = '#9a9a9a';
            y = 250;
            continue;
          }
          c.fillRect(22, y, 40 + r() * (w - 70), 8);
          y += 18;
        }
      });
    const edge = M(0xe9e6dc);
    const mk = (s, outer, inner) => {
      const half = new THREE.Group();
      half.rotation.y = s * 0.32;
      g.add(half);
      const mats = [edge, edge, edge, edge, M(0xffffff, {map: outer, roughness: 0.7}), M(0xffffff, {map: inner, roughness: 0.8})];
      const m = mesh(new THREE.BoxGeometry(W, Hh, T), mats, half, (s * W) / 2, 0, 0);
      // page block thickness
      mesh(
        new THREE.BoxGeometry(W - 0.04, Hh - 0.04, 0.04),
        [edge, edge, edge, edge, edge, M(0xffffff, {map: inner, roughness: 0.8})],
        half,
        s * (W / 2 - 0.01),
        0,
        -0.035
      );
      return m;
    };
    // NB: pz face of +x half = front cover; nz faces = pages.
    const front = mk(1, coverTex, pageTex(0));
    const back = mk(-1, backTex, pageTex(1));
    // spine
    mesh(new THREE.BoxGeometry(0.06, Hh, 0.06), M(0x1d1d1d), g, 0, 0, 0.0);
    g.userData.cover = front;
    g.userData.pages = back;
    return g;
  }

  // ---------------------------------------------------------------- HOTDOG
  // ≈0.95 long along x, 0.36 tall, origin at bottom centre. userData.setFrozen(bool).
  function makeHotdog() {
    const g = new THREE.Group();
    g.name = 'hotdog';
    const bunM = M(0xe0a457, {roughness: 0.8}),
      bunIn = M(0xf3d9a4),
      dogM = M(0xb5462a, {roughness: 0.45}),
      musM = M(0xf6c81a, {roughness: 0.5});
    const parts = [];
    parts.push([rbox(0.86, 0.1, 0.36, bunIn, g, 0, 0.07, 0, 0.04), 0xf3d9a4, 0xd6efff]);
    for (const s of [-1, 1]) parts.push([rbox(0.86, 0.2, 0.15, bunM, g, 0, 0.13, s * 0.12, 0.07), 0xe0a457, 0xb9e2ff]);
    const dog = mesh(new THREE.CapsuleGeometry(0.1, 0.78, 4, 12), dogM, g, 0, 0.22, 0);
    dog.rotation.z = Math.PI / 2;
    parts.push([dog, 0xb5462a, 0x8ec5f2]);
    for (let i = 0; i < 6; i++) {
      const m = box(0.16, 0.03, 0.04, musM, g, -0.32 + i * 0.13, 0.32, 0);
      m.rotation.y = i % 2 ? 0.6 : -0.6;
      parts.push([m, 0xf6c81a, 0xf4fbff]);
    }
    const frost = new THREE.Group();
    frost.visible = false;
    g.add(frost);
    const fm = M(0xffffff, {roughness: 0.3, emissive: 0x9fd6ff, emissiveIntensity: 0.25});
    for (const [x, y, z, s] of [
      [-0.3, 0.3, 0.1, 0.07],
      [0.05, 0.34, -0.08, 0.06],
      [0.33, 0.28, 0.09, 0.08],
      [-0.12, 0.2, -0.2, 0.06],
      [0.22, 0.19, 0.21, 0.05],
      [-0.4, 0.12, -0.18, 0.05]
    ]) {
      const c = box(s, s, s, fm, frost, x, y, z);
      c.rotation.set(x * 3, y * 5, z * 4);
    }
    for (const x of [-0.25, 0.1, 0.3]) {
      const ic = mesh(new THREE.ConeGeometry(0.03, 0.12, 5), fm, frost, x, 0.0, 0.2);
      ic.rotation.x = Math.PI;
    }
    g.userData.setFrozen = on => {
      parts.forEach(([m, a, b]) => {
        m.material.color.set(on ? b : a);
        m.material.roughness = on ? 0.25 : 0.7;
        m.material.emissive.set(on ? 0x16324a : 0);
      });
      frost.visible = !!on;
    };
    return g;
  }

  // ---------------------------------------------------------------- LAWN STRIPES
  // Flat w (x) × d (z) patch at y=0.02, stripes run along z, ~1.6 wide each.
  function makeLawnStripes(w = 16, d = 16, {stripe = 1.6, light = '#86c94a', dark = '#3f8f2a', seed = 9} = {}) {
    const g = new THREE.Group();
    g.name = 'lawnStripes';
    const n = Math.max(2, Math.round(w / stripe));
    const px = Math.min(2048, Math.max(256, Math.round(w * 48))),
      py = Math.min(2048, Math.max(256, Math.round(d * 48)));
    const r = rng(seed);
    const tex = cv(px, py, (c, W, H) => {
      for (let i = 0; i < n; i++) {
        const x0 = Math.floor((i * W) / n),
          x1 = Math.floor(((i + 1) * W) / n);
        const gr = c.createLinearGradient(0, 0, 0, H);
        const base = i % 2 ? dark : light;
        gr.addColorStop(0, base);
        gr.addColorStop(1, base);
        c.fillStyle = gr;
        c.fillRect(x0, 0, x1 - x0, H);
      }
      for (let k = 0; k < (px * py) / 30; k++) {
        const x = r() * W,
          y = r() * H,
          i = Math.floor((x / W) * n);
        c.fillStyle = i % 2 ? `rgba(20,70,15,${0.15 + r() * 0.2})` : `rgba(200,240,140,${0.12 + r() * 0.2})`;
        c.fillRect(x, y, 1.5, 3 + r() * 4);
      }
    });
    const m = mesh(new THREE.PlaneGeometry(w, d), M(0xffffff, {map: tex, roughness: 0.9}), g, 0, 0.02, 0, false);
    m.rotation.x = -Math.PI / 2;
    return g;
  }

  return {makeGrill, makeMower, makePickup, makeBunting, makeTable, makeSunglasses, makeManual, makeHotdog, makeFire, makeLawnStripes};
}
