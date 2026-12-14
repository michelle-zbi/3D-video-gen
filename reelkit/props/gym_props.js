// props/gym_props.js — gym and studio equipment. Makers take the engine E and return a THREE.Group (handles on .userData).

// Megaformer-style pilates reformer as used in dark blue-lit studio classes (hand-built 2026-12-13 for reels/figuring:
// catalog, Polyfork, Poly Haven/OGA and Sketchfab's downloadable search had no reformer). Long black frame along x,
// fixed front (-x) and back (+x) platforms, a sliding carriage between them, spring bank in the gap at the front,
// looped handlebars at both ends, cable posts and strap handles at the back, blue under-glow.
// About 11 x 2.9 x 3 studs (a character is 5.9 tall). Origin on the floor at the centre.
//   const R = makeReformer(E); R.position.set(x, 0, z); R.userData.slide(k)   // k 0..1 moves the carriage back
export function makeReformer(E, {glow = 0x2f7bff, transient = false} = {}) {
  const {THREE, scene, mesh, box, rbox, M} = E;
  const G = new THREE.Group();
  scene.add(G);
  const black = M(0x17181c, {roughness: 0.55}),
    pad = M(0x26282e, {roughness: 0.85}),
    steel = M(0xc9ced6, {metalness: 0.85, roughness: 0.25}),
    white = M(0xf2f2f2, {roughness: 0.6}),
    yellow = M(0xf2c230, {metalness: 0.5, roughness: 0.35}),
    grey = M(0x9aa0aa, {metalness: 0.6, roughness: 0.35}),
    glowM = new THREE.MeshStandardMaterial({color: glow, emissive: glow, emissiveIntensity: 2.2});
  const cyl = (r, len, mat, parent, x, y, z, axis = 'y') => {
    const m = mesh(new THREE.CylinderGeometry(r, r, len, 14), mat, parent, x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    return m;
  };
  const L = 10.6,
    W = 2.6,
    TOP = 1.35; // top of the pads

  // frame: two side rails, end beams, four feet, steel tracks, blue glow strip underneath
  for (const z of [-W / 2, W / 2]) {
    rbox(L, 0.42, 0.3, black, G, 0, 0.85, z, 0.08);
    box(L - 0.6, 0.06, 0.1, steel, G, 0, 1.08, z * 0.86);
    box(L - 1, 0.07, 0.1, glowM, G, 0, 0.6, z * 0.98);
  }
  for (const x of [-L / 2 + 0.2, L / 2 - 0.2]) {
    rbox(0.4, 0.42, W + 0.3, black, G, x, 0.85, 0, 0.08);
    for (const z of [-W / 2, W / 2]) rbox(0.55, 0.65, 0.55, black, G, x, 0.33, z, 0.1);
  }

  // fixed platforms with white position lines
  const platform = (x, len) => {
    rbox(len, 0.3, W - 0.1, pad, G, x, TOP - 0.15, 0, 0.1);
    for (const dx of [-len * 0.25, len * 0.25]) box(0.05, 0.02, W - 0.7, white, G, x + dx, TOP + 0.005, 0);
  };
  platform(-L / 2 + 1.05, 1.7); // front
  platform(L / 2 - 1.25, 2.1); // back

  // sliding carriage
  const C = new THREE.Group();
  G.add(C);
  const CL = 3.9,
    CX0 = -0.35;
  rbox(CL, 0.34, W - 0.1, pad, C, 0, TOP - 0.17, 0, 0.12);
  rbox(CL - 0.3, 0.2, W - 0.5, black, C, 0, TOP - 0.4, 0, 0.05);
  for (const dx of [-1.3, -0.65, 0, 0.65, 1.3]) box(0.05, 0.02, W - 0.7, white, C, dx, TOP + 0.005, 0);
  for (const x of [-CL / 2 + 0.5, CL / 2 - 0.5]) for (const z of [-1, 1]) cyl(0.16, 0.12, steel, C, x, 1.0, z * (W / 2 - 0.28), 'z');
  C.position.x = CX0;

  // spring bank: eight coils from the front platform to the carriage, two colours (light and heavy)
  class Helix extends THREE.Curve {
    constructor(len, turns, r) {
      super();
      Object.assign(this, {len, turns, r});
    }
    getPoint(t, o = new THREE.Vector3()) {
      const a = t * this.turns * Math.PI * 2;
      return o.set(t * this.len, Math.cos(a) * this.r, Math.sin(a) * this.r);
    }
  }
  const SX0 = -L / 2 + 1.9,
    springs = [];
  for (let i = 0; i < 8; i++) {
    const s = mesh(new THREE.TubeGeometry(new Helix(1, 9, 0.085), 110, 0.03, 6), i < 6 ? yellow : grey, G, SX0, 1.02, (i - 3.5) * 0.27);
    springs.push(s);
  }
  box(0.12, 0.2, W - 0.5, steel, G, SX0, 1.02, 0); // spring bar

  // handlebars: a tall loop on each side at both ends, black grips on top
  const loop = (x, z, len, h) => {
    for (const dx of [-len / 2, len / 2]) cyl(0.075, h, steel, G, x + dx, 1.0 + h / 2, z);
    cyl(0.075, len + 0.15, steel, G, x, 1.0 + h, z, 'x');
    cyl(0.11, len * 0.6, black, G, x, 1.0 + h, z, 'x');
  };
  for (const z of [-W / 2 - 0.12, W / 2 + 0.12]) {
    loop(-L / 2 + 1.05, z, 1.3, 1.25);
    loop(L / 2 - 1.25, z, 1.5, 1.25);
  }
  // front crossbar
  cyl(0.075, W + 0.4, steel, G, -L / 2 + 0.3, 1.75, 0, 'z');
  for (const z of [-W / 2 - 0.12, W / 2 + 0.12]) cyl(0.075, 0.8, steel, G, -L / 2 + 0.3, 1.38, z);

  // back cable posts with pulleys, cables down to strap handles resting on the back platform
  for (const z of [-0.75, 0.75]) {
    const px = L / 2 - 0.2;
    cyl(0.09, 1.9, steel, G, px, 1.95, z);
    cyl(0.2, 0.1, black, G, px, 2.9, z, 'z');
    const hx = L / 2 - 1.5,
      dx = px - hx,
      dy = 2.9 - (TOP + 0.12),
      len = Math.hypot(dx, dy);
    const cable = cyl(0.03, len, black, G, (px + hx) / 2, (2.9 + TOP + 0.12) / 2, z);
    cable.rotation.z = Math.atan2(dx, dy) * -1;
    const h = mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 18), black, G, hx - 0.2, TOP + 0.08, z);
    h.rotation.x = Math.PI / 2;
  }

  G.userData.carriage = C;
  G.userData.slide = (k = 0) => {
    const d = k * 1.6;
    C.position.x = CX0 + d;
    const from = SX0,
      to = CX0 + d - CL / 2 + 0.1;
    for (const s of springs) s.scale.x = Math.max(0.1, to - from);
  };
  G.userData.slide(0);
  if (transient) E.transient(G);
  return G;
}
