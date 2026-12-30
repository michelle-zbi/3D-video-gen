// reelkit/sets/datacenter.js — a server aisle and, behind its end wall, a dark hall with one big machine in it.
//   const DC = makeDatacenter(E, {x: 400, sign: 'LinkedIn'});
//   DC.power(k, T)      LEDs and light strips: k = 1 on .. 0 dead; the dark runs down the aisle from the far end
//   DC.core(k, text)    the machine: k = glow 0..1, text = its display ('WAKING UP|04:00', '' = off)
//   DC.STRIP            power strip with two labelled plugs (transient); DC.PLUG one loose plug (transient), prongs toward +y
//   DC.plugIn(p, ry)    puts the strip somewhere
// The aisle runs along z at X (camera looks to -z), 7 wide, racks both sides. The hall is at CX, open toward +z.
// E.real for each: DC.real (aisle, lit), DC.realDark, DC.realCore.
const PI = Math.PI;
export function makePlug(E, {label = '', color = 0xf2efe8, tag = '#ffffff', ink = '#16181c'} = {}) {
  const {THREE, M, rbox, mesh, cv} = E;
  const g = new THREE.Group();
  const real = (m, k) => ((m.userData.real = k), m);
  const body = real(M(color, {roughness: 0.5}), 'plastic'),
    brass = real(M(0xd2b26a, {metalness: 0.9, roughness: 0.3}), 'metal');
  rbox(0.62, 0.62, 0.42, body, g, 0, 0, 0, 0.12);
  rbox(0.4, 0.34, 0.32, body, g, 0, -0.42, 0, 0.1);
  for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 20), body, g, 0, -0.62 - i * 0.09, 0).rotation.x = PI / 2;
  for (const s of [-1, 1]) rbox(0.05, 0.46, 0.16, brass, g, s * 0.14, 0.5, 0, 0.015);
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 14), brass, g, 0, 0.46, -0.14);
  if (label) {
    const lines = label.split('|');
    const t = cv(768, 256, (c, w, h) => {
      c.fillStyle = tag;
      c.fillRect(0, 0, w, h);
      c.fillStyle = ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      let s = lines.length > 1 ? 104 : 150;
      c.font = `800 ${s}px Arial,"Liberation Sans"`;
      const m = Math.max(...lines.map(l => c.measureText(l).width));
      if (m > w - 50) s = (s * (w - 50)) / m;
      c.font = `800 ${s}px Arial,"Liberation Sans"`;
      lines.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * s * 1.08));
    });
    const f = new THREE.Group();
    f.position.set(0, -0.02, 0.23);
    g.add(f);
    rbox(1.5, 0.5, 0.02, real(M(tag), 'paper'), f, 0, 0, 0, 0.008);
    mesh(
      new THREE.PlaneGeometry(1.46, 0.48),
      real(new THREE.MeshStandardMaterial({map: t, roughness: 0.7}), 'paper'),
      f,
      0,
      0,
      0.013,
      false
    );
  }
  return g;
}
export function cable(E, pts, {r = 0.09, color = 0x1a1b1e, parent} = {}) {
  const {THREE, M, mesh} = E;
  const m = M(color, {roughness: 0.6});
  m.userData.real = 'rubber';
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, r, 12), m, parent ?? E.scene, 0, 0, 0);
}
export function makeDatacenter(E, {x = 400, sign = 'LinkedIn'} = {}) {
  const {THREE, M, mesh, box, rbox, cv, V, hash} = E;
  const real = (m, k) => ((m.userData.real = k), m);
  const G = E.group(E.scene, x, 0, 0);
  const L = 64,
    H = 11,
    z0 = -46;
  const black = real(M(0x17191d, {roughness: 0.45, metalness: 0.4}), 'metal_dark'),
    face = real(M(0x25282e, {roughness: 0.5, metalness: 0.4}), 'metal_dark'),
    steel = real(M(0xb9bec6, {roughness: 0.3, metalness: 0.9}), 'metal'),
    wall = real(M(0xd9dce0), 'paint'),
    vent = real(M(0x0c0d0f), 'rubber');
  // raised floor: 2-unit tiles
  const ft = cv(512, 512, (c, w, h) => {
    c.fillStyle = '#b4b9c0';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#6d7279';
    c.lineWidth = 7;
    c.strokeRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      c.fillStyle = `rgba(${hash(i) > 0.5 ? '255,255,255' : '60,64,70'},.13)`;
      c.fillRect(hash(i + 0.3) * w, hash(i + 0.7) * h, 3, 3);
    }
  });
  ft.wrapS = ft.wrapT = THREE.RepeatWrapping;
  ft.repeat.set(7, L / 2);
  const fl = mesh(
    new THREE.PlaneGeometry(14, L),
    real(new THREE.MeshStandardMaterial({map: ft, roughness: 0.3}), 'tile'),
    G,
    0,
    0.02,
    z0 + L / 2,
    false
  );
  fl.rotation.x = -PI / 2;
  box(14, H, 0.4, wall, G, 0, H / 2, z0);
  const ce = box(14, 0.3, L, real(M(0x4a4e55), 'paint'), G, 0, H + 0.15, z0 + L / 2);
  ce.castShadow = false;
  for (const s of [-1, 1]) box(0.3, H, L, wall, G, s * 7, H / 2, z0 + L / 2);
  // racks
  const n = 17,
    P = 3.3;
  const LED = [0x39ff88, 0x39a8ff, 0xffb23a];
  const ledMat = [];
  const racks = [];
  for (let i = 0; i < n; i++) {
    const zz = z0 + 4 + i * P;
    const lm = LED.map(c => real(new THREE.MeshStandardMaterial({color: 0x101010, emissive: c, emissiveIntensity: 6}), 'led'));
    ledMat.push({z: zz, lm, i});
    for (const s of [-1, 1]) {
      const r = E.group(G, s * 5.1, 0, zz);
      r.rotation.y = -s * (PI / 2);
      rbox(3.16, 8.6, 3.2, black, r, 0, 4.4, 0, 0.05);
      box(2.8, 8.1, 0.06, vent, r, 0, 4.45, 1.6);
      for (let u = 0; u < 15; u++) {
        const y = 0.75 + u * 0.53,
          k = hash(i * 31 + u * 3.7 + s);
        if (k < 0.1) continue;
        rbox(2.74, 0.46, 0.12, face, r, 0, y, 1.64, 0.02);
        for (let a = 0; a < 5; a++) rbox(0.34, 0.28, 0.03, k < 0.5 ? vent : steel, r, -1.05 + a * 0.4, y, 1.71, 0.01);
        for (let a = 0; a < 3; a++)
          if (hash(i * 7 + u * 1.9 + a * 5 + s) > 0.25)
            box(0.07, 0.07, 0.03, lm[Math.floor(hash(u + a * 2.2 + i) * 3)], r, 1.0 + a * 0.13, y + 0.06, 1.72).castShadow = false;
      }
      racks.push(r);
    }
  }
  // cable trays and light strips
  for (const s of [-1, 1]) {
    rbox(1.2, 0.14, L - 4, steel, G, s * 2.7, 9.6, z0 + L / 2, 0.02);
    for (let i = 0; i < 6; i++)
      cable(
        E,
        [0, 1, 2, 3, 4, 5].map(k =>
          V(s * 2.7 - 0.4 + i * 0.16 + 0.07 * (hash(i * 3 + k) - 0.5), 9.76 + 0.05 * hash(i + k * 7), z0 + 2 + (k * (L - 6)) / 5)
        ),
        {
          r: 0.07,
          color: [0x2a6fd0, 0xe0b030, 0x1b1c20, 0xd8dade][i % 4],
          parent: G
        }
      );
  }
  const strips = [];
  for (let i = 0; i < 9; i++) {
    const m = real(new THREE.MeshStandardMaterial({color: 0xffffff, emissive: 0xe8f2ff, emissiveIntensity: 5}), 'led');
    const b = rbox(1.1, 0.1, 3.4, m, G, 0, 10.9, z0 + 4 + i * 6.6, 0.03);
    b.castShadow = false;
    strips.push({z: z0 + 4 + i * 6.6, m});
  }
  // end wall: the sign and the outlet
  const st = cv(1024, 300, (c, w, h) => {
    c.fillStyle = '#0a66c2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '800 150px Arial,"Liberation Sans"';
    c.fillText(sign, w / 2, h / 2 + 6);
  });
  rbox(5.2, 1.6, 0.12, real(M(0x0a66c2), 'paint'), G, 0, 7.6, z0 + 0.3, 0.04);
  mesh(
    new THREE.PlaneGeometry(5.1, 1.5),
    real(new THREE.MeshStandardMaterial({map: st, roughness: 0.5}), 'paint'),
    G,
    0,
    7.6,
    z0 + 0.37,
    false
  );
  const plate = E.group(G, 0, 3.2, z0 + 0.24);
  rbox(1.5, 2.2, 0.1, real(M(0xf4f2ec), 'ceramic'), plate, 0, 0, 0, 0.05);
  for (const s of [-1, 1]) {
    for (const a of [-1, 1]) box(0.07, 0.3, 0.03, vent, plate, a * 0.16, s * 0.5 + 0.05, 0.06);
    mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16), vent, plate, 0, s * 0.5 - 0.22, 0.06).rotation.x = PI / 2;
  }
  // the power strip: two plugs in it, each with a label
  const STRIP = new THREE.Group();
  E.scene.add(STRIP);
  const grey = real(M(0xe9e6df, {roughness: 0.4}), 'plastic');
  rbox(4.6, 0.55, 1.1, grey, STRIP, 0, 0, 0, 0.12);
  rbox(
    0.5,
    0.12,
    0.42,
    real(new THREE.MeshStandardMaterial({color: 0x300806, emissive: 0xff2a10, emissiveIntensity: 1.2}), 'led'),
    STRIP,
    -1.95,
    0.29,
    0,
    0.03
  );
  const P1 = makePlug(E, {label: 'LinkedIn', tag: '#0a66c2', ink: '#ffffff'}),
    P2 = makePlug(E, {label: 'SUPER-|INTELLIGENCE', tag: '#f6d32c', color: 0x1b1c20});
  [P1, P2].forEach((p, i) => {
    p.rotation.x = PI;
    p.position.set(-0.75 + i * 1.95, 0.82, 0);
    p.children[p.children.length - 1].rotation.set(0, 0, PI);
    p.children[p.children.length - 1].position.z = 0.23;
    p.rotation.y = PI;
    STRIP.add(p);
  });
  const PLUG = makePlug(E, {label: 'LinkedIn', tag: '#0a66c2', ink: '#ffffff'});
  E.scene.add(PLUG);
  E.transient(STRIP, PLUG);

  // the hall with the machine
  const CX = x + 60,
    C = E.group(E.scene, CX, 0, 0);
  const cf = mesh(new THREE.PlaneGeometry(60, 60), real(M(0x23262b, {roughness: 0.25}), 'concrete'), C, 0, 0.02, 0, false);
  cf.rotation.x = -PI / 2;
  box(60, 34, 0.5, real(M(0x2b2f35), 'concrete'), C, 0, 17, -22);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) rbox(1.6, 34, 1.6, real(M(0x33373e), 'concrete'), C, s * 13, 17, -18 + i * 8, 0.08);
  box(60, 0.5, 60, real(M(0x1b1e23), 'concrete'), C, 0, 34, 8).castShadow = false;
  for (const s of [-1, 1]) box(0.5, 34, 60, real(M(0x24282e), 'concrete'), C, s * 24, 17, 8);
  const hull = real(M(0x101216, {roughness: 0.3, metalness: 0.5}), 'metal_dark');
  mesh(new THREE.CylinderGeometry(6.4, 7.2, 2, 64), hull, C, 0, 1, -8);
  mesh(new THREE.CylinderGeometry(4.6, 5.2, 13, 64), hull, C, 0, 8.4, -8);
  mesh(new THREE.CylinderGeometry(5.4, 4.6, 1.4, 64), hull, C, 0, 15.6, -8);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * PI * 2;
    const f = rbox(0.3, 12.6, 0.9, steel, C, Math.sin(a) * 5.1, 8.4, -8 + Math.cos(a) * 5.1, 0.05);
    f.rotation.y = a;
    f.visible = Math.abs(Math.sin(a)) > 0.45 || Math.cos(a) < 0;
  }
  const eyeM = real(new THREE.MeshStandardMaterial({color: 0x140604, emissive: 0xff5a1e, emissiveIntensity: 6}), 'led'),
    ringM = real(new THREE.MeshStandardMaterial({color: 0x0a0a0c, emissive: 0xff8a3a, emissiveIntensity: 3}), 'led');
  mesh(new THREE.SphereGeometry(1.25, 48, 32), eyeM, C, 0, 11.2, -3.55).scale.z = 0.35;
  mesh(new THREE.TorusGeometry(1.9, 0.16, 20, 80), steel, C, 0, 11.2, -3.35);
  for (const y of [3, 14.6]) mesh(new THREE.TorusGeometry(y < 5 ? 5.4 : 5.05, 0.1, 12, 100), ringM, C, 0, y, -8).rotation.x = PI / 2;
  const scr = cv(1024, 512, () => {});
  let shown = null;
  const screen = t => {
    if (t === shown) return;
    shown = t;
    const c = scr.image.getContext('2d');
    c.fillStyle = '#050505';
    c.fillRect(0, 0, 1024, 512);
    if (t) {
      const [a, b] = t.split('|');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ffb27a';
      c.font = '700 92px "JetBrains Mono","DejaVu Sans Mono",monospace';
      c.fillText(a, 512, 150);
      c.fillStyle = '#ff6a2a';
      c.font = '800 220px "JetBrains Mono","DejaVu Sans Mono",monospace';
      c.fillText(b, 512, 340);
    }
    scr.needsUpdate = true;
  };
  screen('WAKING UP|04:00');
  rbox(6.4, 3.4, 0.4, hull, C, 0, 6.2, -2.9, 0.08);
  mesh(new THREE.PlaneGeometry(6, 3), real(new THREE.MeshBasicMaterial({map: scr, toneMapped: false}), 'screen'), C, 0, 6.2, -2.68, false);
  for (let i = 0; i < 9; i++) {
    const a = -1.2 + i * 0.3;
    cable(
      E,
      [
        V(Math.sin(a) * 6.8, 0.8, -8 + Math.cos(a) * 6.8),
        V(Math.sin(a) * 9, 0.16, -8 + Math.cos(a) * 9),
        V(a * 9, 0.15, 6),
        V(a * 12, 0.15, 24)
      ],
      {r: 0.16, parent: C}
    );
  }
  const q = (k, m) => (Math.round(k * 10) / 10) * m; // few distinct values: each one is a new material in Blender
  function power(k = 1, T = 0) {
    const front = z0 + (1 - k) * (L + 8) - 4; // everything behind this z (nearer the far end) is dead
    for (const {z, lm, i} of ledMat)
      lm.forEach((m, j) => (m.emissiveIntensity = z < front ? 0 : hash(Math.floor(T * 7 + j * 0.37) + i * 3.3 + j) > 0.35 ? 8 : 2));
    for (const {z, m} of strips) m.emissiveIntensity = z < front ? 0 : 14;
  }
  function core(k = 1, text) {
    eyeM.emissiveIntensity = q(k, 9);
    ringM.emissiveIntensity = q(k, 5);
    screen(text);
  }
  const real0 = {
    sun: false,
    areas: [{p: [x, 9.5, 24], to: [x, 4, 0], w: 9, h: 6, c: 0xeaf2ff, i: 3}],
    world: {c: 0xcfe0ff, k: 0.12},
    points: false,
    fstop: 2,
    exposure: 0.35
  };
  return {
    G,
    C,
    X: x,
    CX,
    z0,
    outlet: V(x, 3.2, z0 + 0.3),
    STRIP,
    P1,
    P2,
    PLUG,
    power,
    core,
    real: real0,
    realDark: {...real0, areas: [{p: [x, 9.5, 24], to: [x, 4, 0], w: 9, h: 6, c: 0x86a4ff, i: 1}], world: {c: 0x5a78c0, k: 0.12}},
    realEnd: {
      ...real0,
      areas: [
        {p: [x + 1.5, 10.4, z0 + 13], to: [x, 3.6, z0 + 1], w: 4, h: 3, c: 0xf2f6ff, i: 12},
        {p: [x - 2, 10.4, z0 + 5], to: [x, 3, z0 + 2], w: 3, h: 3, c: 0xffe8cc, i: 6}
      ]
    },
    realCore: {
      sun: false,
      areas: [
        {p: [CX - 16, 15, 12], to: [CX, 7, -6], w: 8, h: 14, c: 0x6f95ff, i: 7},
        {p: [CX + 15, 9, 14], to: [CX, 6, -6], w: 6, h: 10, c: 0xffa060, i: 3}
      ],
      world: {c: 0x5a78c0, k: 0.1},
      points: false,
      fstop: 2.4,
      exposure: 0.5
    }
  };
}
