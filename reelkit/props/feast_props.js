// props/feast_props.js — holiday-dinner gag props (built for reels/foodcoma, 2026-11-25). All procedural, all pure functions of t.
//   import * as FP from '/reelkit/props/feast_props.js';
//   FP.makeSilverPlatter(E, {length: 7, width: 3.8, garnish: true}) -> Group (origin = bottom centre, long axis z); userData.top = surface y
//   FP.makeCouch(E, {w: 9, d: 3.8, color, legH: 1.1}) -> {g, body, legs[4], seatY, seatTop(dx) (local), collapse(k)}
//        collapse(k): 0 intact .. .35 legs snap outward .. 1 frame on the floor (with a small bounce); call every frame.
//   FP.makeExplodingChair(E, {color, cushion, h}) -> {g, pieces, creak(k), explode(t), seatY}
//        creak(k) bows the legs (0..1); explode(t) t<0 intact, t>=0 the chair blows apart into its parts + 26 splinters
//        (ballistic + spin, landing on the floor, deterministic per seed). Call one of them every frame (explode(-1) = intact).
//   FP.makeAirHorn(E) -> Group (canister + red trumpet; userData.mouth = local point of the bell)
//   FP.makeRosemary(E, {len: 1.6, needle, stem, glow}) -> Group (sprig along +y; glow = needle emissive so it stays green in a cold grade)
//   FP.makeRoastTurkey(E, {sweats: Material|null, color}) -> {g, body, wings[2] (pivots, hold things at wing.userData.hand), legs[2] (pivots), frills}
//        golden glossy roast turkey sitting upright (origin = bottom centre, front +z); with sweats it wears sweatpants (seat, ribbed
//        waistband, drawstrings, two pant legs with cuffs) and the drumstick bones + white paper frills poke out of the cuffs
//   FP.makeRoll(E, {r: .5}) -> Group (golden dinner roll); stack a few for a "roll burger"
export function makeSilverPlatter(E, {length = 7, width = 3.8, garnish = true} = {}) {
  const {THREE, mesh, M, hash} = E;
  const g = new THREE.Group();
  const sil = M(0xdfe3ea, {metalness: 1, roughness: 0.16}),
    sil2 = M(0xc8ccd4, {metalness: 1, roughness: 0.28});
  const prof = [
    [0, 0],
    [0.92, 0],
    [0.96, 0.05],
    [0.98, 0.16],
    [1.0, 0.2],
    [0.97, 0.2],
    [0.93, 0.1],
    [0, 0.1]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const tray = mesh(new THREE.LatheGeometry(prof, 48), sil, g, 0, 0, 0);
  tray.scale.set(width / 2, 1, length / 2);
  const base = mesh(new THREE.CylinderGeometry(0.9, 0.95, 0.1, 40), sil2, g, 0, 0.05, 0);
  base.scale.set(width / 2, 1, length / 2);
  const rim = mesh(new THREE.TorusGeometry(1, 0.035, 8, 64), sil2, g, 0, 0.2, 0);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(width / 2, length / 2, 1);
  for (const s of [-1, 1]) {
    const h = mesh(new THREE.TorusGeometry(0.35, 0.06, 8, 18, Math.PI), sil, g, 0, 0.2, s * (length / 2 + 0.02));
    h.rotation.x = -Math.PI / 2;
    if (s < 0) h.rotation.z = Math.PI;
  }
  if (garnish) {
    const leaf = M(0x4a8a2a, {roughness: 0.7}),
      cran = M(0xa8141e, {roughness: 0.3}),
      orng = M(0xf09a2a, {roughness: 0.5});
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const x = ((Math.cos(a) * width) / 2) * 0.82,
        z = ((Math.sin(a) * length) / 2) * 0.84;
      const l = mesh(new THREE.SphereGeometry(0.32, 8, 6), leaf, g, x, 0.16, z);
      l.scale.set(1.2, 0.25, 0.7);
      l.rotation.y = -a;
      if (i % 2) mesh(new THREE.SphereGeometry(0.09, 8, 6), cran, g, x * 0.92 + (hash(i) - 0.5) * 0.15, 0.25, z * 0.92);
      if (i % 5 === 0) {
        const o = mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), orng, g, x * 0.88, 0.22, z * 0.9);
        o.rotation.z = 0.3;
      }
    }
  }
  g.userData.top = 0.1;
  return g;
}

export function makeCouch(E, {w = 9, d = 3.8, color = 0x7a4a3a, legH = 1.1, cushion = null} = {}) {
  const {THREE, rbox, M, mesh} = E;
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const fab = M(color, {roughness: 0.95}),
    fab2 = M(cushion ?? new THREE.Color(color).multiplyScalar(1.12).getHex(), {roughness: 0.95}),
    wood = M(0x3a2414, {roughness: 0.5});
  rbox(w, 1.0, d, fab, body, 0, 0.5, 0, 0.2); // base frame (bottom at body y = 0)
  const n = 3,
    cw = (w - 1.6) / n;
  for (let i = 0; i < n; i++) rbox(cw - 0.05, 0.7, d - 0.7, fab2, body, -w / 2 + 0.8 + cw * (i + 0.5), 1.3, 0.3, 0.25); // seat cushions
  rbox(w, 2.6, 0.9, fab, body, 0, 2.0, -d / 2 + 0.45, 0.3); // back
  for (let i = 0; i < n; i++) {
    const b = rbox(cw - 0.15, 1.6, 0.6, fab2, body, -w / 2 + 0.8 + cw * (i + 0.5), 2.3, -d / 2 + 1.1, 0.28);
    b.rotation.x = -0.12;
  }
  for (const s of [-1, 1]) rbox(0.8, 1.9, d, fab, body, s * (w / 2 - 0.4), 1.2, 0, 0.3); // arms
  const legs = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const p = new THREE.Group();
      p.position.set(sx * (w / 2 - 0.5), legH, sz * (d / 2 - 0.45));
      g.add(p);
      const l = mesh(new THREE.CylinderGeometry(0.16, 0.11, legH, 10), wood, p, 0, -legH / 2, 0);
      p.userData = {sx, sz};
      legs.push(p);
    }
  const seatY = legH + 1.65;
  const seatTop = (dx = 0) => new THREE.Vector3(dx, seatY, 0.3);
  function collapse(k = 0) {
    k = Math.max(0, Math.min(1, k));
    const snap = Math.min(1, k / 0.35),
      fall = Math.max(0, (k - 0.2) / 0.8);
    legs.forEach((p, i) => {
      const s = p.userData;
      p.visible = true;
      p.rotation.set(s.sz * snap * 1.3, 0, -s.sx * snap * (1.1 + 0.3 * (i % 2)));
      p.position.y = legH * (1 - 0.7 * snap);
      p.position.x = s.sx * (w / 2 - 0.5 + snap * 0.9);
      p.position.z = s.sz * (d / 2 - 0.45 + snap * 0.5);
    });
    const drop = fall < 0.7 ? (fall / 0.7) ** 2 : 1 - Math.sin(((fall - 0.7) / 0.3) * Math.PI) * 0.06; // accelerate down, small bounce
    body.position.y = legH * (1 - drop);
    body.rotation.z = Math.sin(fall * Math.PI) * 0.03;
  }
  collapse(0);
  return {g, body, legs, seatY, seatTop, collapse, legH};
}

export function makeExplodingChair(E, {color = 0x8a5a3a, cushion = 0xb8582a, h = 4.8, seed = 7} = {}) {
  const {THREE, rbox, box, M, hash} = E;
  const g = new THREE.Group();
  const wood = M(color, {roughness: 0.6}),
    cm = M(cushion, {roughness: 0.9}),
    raw = M(0xd8b080, {roughness: 0.8});
  const k = h / 4.8,
    seatY = 2.1 * k;
  const pieces = [];
  const part = (mesh, vx, vy, vz, spin) => {
    pieces.push({m: mesh, p0: mesh.position.clone(), r0: mesh.rotation.clone(), v: new THREE.Vector3(vx, vy, vz), spin, half: 0.15});
    return mesh;
  };
  const legs = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const l = part(
        box(0.28 * k, seatY - 0.15 * k, 0.28 * k, wood, g, sx * 0.85 * k, (seatY - 0.15 * k) / 2, sz * 0.85 * k),
        sx * 6,
        3,
        sz * 6,
        [5, 2, 7]
      );
      legs.push(l);
    }
  part(box(2.1 * k, 0.25 * k, 2.1 * k, wood, g, 0, seatY, 0), 0, 9, 0, [6, 3, 4]);
  part(rbox(1.9 * k, 0.3 * k, 1.9 * k, cm, g, 0, seatY + 0.26 * k, 0, 0.1), -2, 11, 3, [3, 8, 2]);
  part(box(2.1 * k, 1.9 * k, 0.22 * k, wood, g, 0, seatY + 1.3 * k, -0.95 * k), 1, 7, -8, [7, 1, 3]);
  for (const sx of [-1, 1])
    part(box(0.24 * k, 2.4 * k, 0.24 * k, wood, g, sx * 0.85 * k, seatY + 1.1 * k, -0.95 * k), sx * 7, 6, -4, [4, 6, 9]);
  const splinters = [];
  for (let i = 0; i < 26; i++) {
    const len = (0.3 + hash(seed + i) * 0.9) * k;
    const s = box(
      0.07 * k,
      0.07 * k,
      len,
      hash(i + 3) > 0.5 ? raw : wood,
      g,
      (hash(i + 5) - 0.5) * 1.2 * k,
      seatY,
      (hash(i + 9) - 0.5) * 1.2 * k
    );
    const a = hash(seed * 3 + i) * Math.PI * 2,
      sp = 6 + hash(i * 7 + seed) * 9;
    s.visible = false;
    splinters.push(s);
    part(s, Math.cos(a) * sp, 4 + hash(i + 11) * 9, Math.sin(a) * sp, [hash(i) * 20, hash(i + 1) * 20, hash(i + 2) * 20]);
    pieces[pieces.length - 1].splinter = true;
  }
  const G = -26;
  function creak(kk = 0) {
    explode(-1);
    legs.forEach((l, i) => {
      l.scale.set(1 + 0.4 * kk, 1 - 0.12 * kk, 1);
      l.rotation.z = (i < 2 ? -1 : 1) * 0.12 * kk;
    });
  }
  function explode(t) {
    for (const p of pieces) {
      p.m.scale.set(1, 1, 1);
      if (t < 0) {
        p.m.position.copy(p.p0);
        p.m.rotation.copy(p.r0);
        p.m.visible = !p.splinter;
        continue;
      }
      p.m.visible = true;
      const y0 = p.p0.y,
        vy = p.v.y;
      const tg = (vy + Math.sqrt(vy * vy - 2 * G * Math.max(0, y0 - p.half))) / -G; // landing time
      const tt = Math.min(t, tg),
        slide = Math.max(0, t - tg),
        fr = 1 - Math.exp(-slide * 4);
      p.m.position.set(
        p.p0.x + p.v.x * (tt + fr * 0.12),
        Math.max(p.half, y0 + vy * tt + 0.5 * G * tt * tt),
        p.p0.z + p.v.z * (tt + fr * 0.12)
      );
      const ts = tt + fr * 0.1;
      p.m.rotation.set(p.r0.x + p.spin[0] * ts, p.r0.y + p.spin[1] * ts, p.r0.z + p.spin[2] * ts);
      if (t >= tg) {
        p.m.rotation.x = Math.round(p.m.rotation.x / Math.PI) * Math.PI;
        p.m.rotation.z = Math.round(p.m.rotation.z / Math.PI) * Math.PI;
      }
    }
  }
  explode(-1);
  return {g, pieces, creak, explode, seatY};
}

export function makeAirHorn(E) {
  const {THREE, mesh, M, cv} = E;
  const g = new THREE.Group();
  const lab = cv(256, 128, (c, w, h) => {
    c.fillStyle = '#f4f4f4';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#d81e1e';
    c.fillRect(0, 0, w, 26);
    c.fillRect(0, h - 26, w, 26);
    c.fillStyle = '#111';
    c.font = 'bold 44px "Arial Black",Arial';
    c.textAlign = 'center';
    c.fillText('AIR HORN', w / 2, 82);
  });
  mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 1.6, 24),
    new THREE.MeshStandardMaterial({map: lab, roughness: 0.4, metalness: 0.2}),
    g,
    0,
    0.8,
    0
  );
  mesh(new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(0xd81e1e, {roughness: 0.4}), g, 0, 1.6, 0);
  mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.3, 14), M(0x222222), g, 0, 1.9, 0);
  const horn = new THREE.Group();
  horn.position.set(0, 2.05, 0);
  g.add(horn);
  const tr = mesh(
    new THREE.CylinderGeometry(0.6, 0.12, 1.5, 24, 1, true),
    M(0xd81e1e, {roughness: 0.35, side: THREE.DoubleSide}),
    horn,
    0,
    0,
    0.75
  );
  tr.rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 12), M(0xf4f4f4), horn, 0, 0.22, -0.05);
  g.userData.mouth = new THREE.Vector3(0, 2.05, 1.5);
  return g;
}

export function makeRosemary(E, {len = 1.6, needle = 0x3e6a3a, stem: stemC = 0x6a5a2a, glow = 0} = {}) {
  const {THREE, mesh, M, hash} = E;
  const g = new THREE.Group();
  const stem = M(stemC, {roughness: 0.8}),
    nd = M(needle, {roughness: 0.55});
  if (glow) {
    nd.emissive = new THREE.Color(needle);
    nd.emissiveIntensity = glow;
  } // keeps it reading green under a cold grade
  mesh(new THREE.CylinderGeometry(0.025, 0.04, len, 6), stem, g, 0, len / 2, 0);
  for (let i = 0; i < 34; i++) {
    const y = 0.15 + (i / 34) * (len - 0.2),
      a = i * 2.4;
    const n = mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.32, 4), nd, g, Math.cos(a) * 0.1, y, Math.sin(a) * 0.1);
    n.rotation.z = Math.cos(a) * 0.9;
    n.rotation.x = Math.sin(a) * 0.9;
  }
  return g;
}

export function makeRoll(E, {r = 0.5} = {}) {
  const {THREE, mesh, M} = E;
  const g = new THREE.Group();
  const crust = M(0xc8782a, {roughness: 0.45}),
    inner = M(0xf2dca8, {roughness: 0.9});
  const top = mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), crust, g, 0, r * 0.25, 0);
  top.scale.y = 0.75;
  mesh(new THREE.CylinderGeometry(r, r * 0.92, r * 0.25, 20), inner, g, 0, r * 0.125, 0);
  const sh = mesh(new THREE.SphereGeometry(r * 0.55, 12, 8), M(0xe8b060, {roughness: 0.3}), g, 0, r * 0.55, 0);
  sh.scale.set(1, 0.35, 1);
  return g;
}

export function makeRoastTurkey(E, {sweats = null, color = 0xc8782e} = {}) {
  const {THREE, mesh, M, cv, hash, rbox, box} = E;
  const g = new THREE.Group();
  const skinT = cv(512, 512, (c, w, h) => {
    c.fillStyle = '#' + color.toString(16).padStart(6, '0');
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = hash(i) * w,
        y = hash(i + 9) * h,
        r = 10 + hash(i + 4) * 46;
      const gr = c.createRadialGradient(x, y, 0, x, y, r);
      const dark = hash(i + 2) > 0.45;
      gr.addColorStop(0, dark ? 'rgba(110,50,15,.55)' : 'rgba(250,200,110,.45)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.strokeStyle = 'rgba(90,40,10,.25)';
    c.lineWidth = 3;
    for (let i = 0; i < 40; i++) {
      c.beginPath();
      const x = hash(i + 50) * w,
        y = hash(i + 60) * h;
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 20, y + 8, x + 34, y - 4);
      c.stroke();
    }
  });
  const skin = new THREE.MeshPhysicalMaterial({map: skinT, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.15});
  const bone = M(0xf6f0e0, {roughness: 0.5}),
    paper = M(0xffffff, {roughness: 0.8});
  // body: a plump egg, breast forward, leaning back a little
  const body = new THREE.Group();
  body.position.set(0, 1.6, 0);
  g.add(body);
  const b = mesh(new THREE.SphereGeometry(1, 48, 32), skin, body, 0, 0, 0);
  b.scale.set(1.6, 1.35, 1.3);
  const br = mesh(new THREE.SphereGeometry(1, 32, 24), skin, body, 0, 0.25, 0.45);
  br.scale.set(1.25, 1.05, 1.0); // the breast
  const tail = mesh(new THREE.SphereGeometry(0.45, 16, 12), skin, body, 0, 0.2, -1.25);
  tail.scale.set(1, 0.7, 0.8);
  // wings as little arms
  const wings = [-1, 1].map(s => {
    const p = new THREE.Group();
    p.position.set(s * 1.5, 0.45, 0.2);
    body.add(p);
    const w = mesh(new THREE.SphereGeometry(0.6, 20, 14), skin, p, s * 0.2, -0.5, 0.2);
    w.scale.set(0.6, 1.25, 0.85);
    const tip = mesh(new THREE.SphereGeometry(0.34, 14, 10), skin, p, s * 0.25, -1.1, 0.45);
    p.userData.hand = new THREE.Vector3(s * 0.25, -1.15, 0.6);
    return p;
  });
  // legs: drumsticks (in sweatpants if given), bone + paper frill at the end
  const SW = sweats;
  const rib = SW
    ? new THREE.MeshStandardMaterial({
        color: SW.color ? SW.color.clone().multiplyScalar(0.85) : 0x9a9aa2,
        map: SW.map || null,
        roughness: 1
      })
    : null;
  if (SW) {
    const seat = mesh(new THREE.SphereGeometry(1.04, 48, 24, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), SW, body, 0, 0, 0);
    seat.scale.set(1.6, 1.35, 1.3);
    const band = mesh(new THREE.TorusGeometry(1.0, 0.09, 10, 64), rib, body, 0, -0.07, 0);
    band.rotation.x = Math.PI / 2;
    band.scale.set(1.67, 1.37, 1);
    for (const s of [-1, 1]) {
      const d = box(0.05, 0.55, 0.05, M(0xf4f4f4), body, s * 0.16, -0.4, 1.33);
      d.rotation.z = s * 0.12;
      box(0.08, 0.12, 0.08, M(0x777777, {metalness: 0.5}), body, s * 0.19, -0.7, 1.33);
    }
  }
  const frills = [];
  const legs = [-1, 1].map(s => {
    const p = new THREE.Group();
    p.position.set(s * 0.8, 0.75, 0.65);
    g.add(p);
    const thigh = mesh(new THREE.CapsuleGeometry(0.55, 1.5, 8, 20), SW || skin, p, 0, 0, 0.9);
    thigh.rotation.x = Math.PI / 2;
    if (SW) {
      const cuff = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 24), rib, p, 0, 0, 1.95);
      cuff.rotation.x = Math.PI / 2;
    } else {
      const knob = mesh(new THREE.SphereGeometry(0.45, 16, 12), skin, p, 0, 0, 1.85);
    }
    const bn = mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.7, 12), bone, p, 0, 0, 2.35);
    bn.rotation.x = Math.PI / 2;
    const fr = new THREE.Group();
    fr.position.set(0, 0, 2.6);
    p.add(fr);
    frills.push(fr);
    const ring = mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.32, 18, 1, true), paper, fr, 0, 0, 0.05);
    ring.rotation.x = Math.PI / 2;
    ring.material.side = THREE.DoubleSide;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const pet = box(0.1, 0.05, 0.32, paper, fr, Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.28);
      pet.rotation.set(-Math.sin(a) * 0.6, Math.cos(a) * 0.6, 0);
    }
    return p;
  });
  return {g, body, wings, legs, frills};
}
