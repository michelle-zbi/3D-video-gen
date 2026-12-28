// reelkit/sets/gym.js — a small college gym: rubber floor, mirror wall, two treadmills facing the camera, dumbbell rack.
//   const GY = makeGym(E, {x: 520});  E.put(c, ...GY.tread(0), 0, GY.beltY)   treadmills 0 and 1, runner faces +z;  GY.real = E.real
const PI = Math.PI;
export function makeGym(E, {x = 520} = {}) {
  const {THREE, M, mesh, box, rbox, hash} = E;
  const real = (m, k) => ((m.userData.real = k), m);
  const G = E.group(E.scene, x, 0, 0);
  const dark = real(M(0x1b1c1f, {roughness: 0.6}), 'rubber'),
    black = real(M(0x25272b, {roughness: 0.4}), 'plastic'),
    steel = real(M(0xc3c7cd, {metalness: 0.9, roughness: 0.25}), 'metal'),
    red = real(M(0xc23a2c, {roughness: 0.4}), 'plastic'),
    wall = real(M(0xd8d9d4), 'plaster');
  const fl = mesh(new THREE.PlaneGeometry(34, 30), real(M(0x3a3d42, {roughness: 0.8}), 'rubber'), G, 0, 0.02, 3, false);
  fl.rotation.x = -PI / 2;
  box(34, 13, 0.4, wall, G, 0, 6.5, -9);
  box(0.4, 13, 30, wall, G, -14, 6.5, 3);
  box(0.4, 13, 30, wall, G, 14, 6.5, 3);
  box(34, 0.3, 30, wall, G, 0, 13, 3).castShadow = false;
  for (let i = 0; i < 4; i++) {
    mesh(new THREE.PlaneGeometry(5.9, 8), real(M(0xc8d4da, {roughness: 0.05, metalness: 1}), 'mirror'), G, -9 + i * 6, 5.6, -8.77, false);
    rbox(0.08, 8, 0.06, steel, G, -12 + i * 6, 5.6, -8.74, 0.01);
  }
  box(28, 0.5, 0.05, red, G, 0, 11, -8.76);
  const spots = [-2.2, 2.2];
  for (const s of spots) {
    const t = E.group(G, s, 0, 1);
    rbox(3.6, 0.7, 8.4, black, t, 0, 0.4, 0, 0.12);
    box(2.7, 0.06, 7.8, dark, t, 0, 0.78, 0);
    for (const k of [-1, 1]) {
      rbox(0.26, 4, 0.3, black, t, k * 1.75, 2.6, 3.3, 0.08);
      rbox(0.18, 0.18, 2.6, steel, t, k * 1.75, 3.9, 2.1, 0.08);
    }
    // console stays low, so the runner's face clears it
    const c = rbox(3.5, 0.9, 0.22, black, t, 0, 3.6, 3.55, 0.06);
    c.rotation.x = 0.35;
    rbox(3.5, 0.16, 0.18, red, t, 0, 3.05, 3.6, 0.05);
  }
  // dumbbells
  const rk = E.group(G, 9.6, 0, -6.6);
  for (const y of [1.4, 3]) {
    rbox(7, 0.16, 1.5, black, rk, 0, y, 0, 0.04);
    for (let i = 0; i < 6; i++) {
      const r = 0.34 + 0.04 * i;
      for (const k of [-1, 1])
        mesh(new THREE.CylinderGeometry(r, r, 0.42, 8), dark, rk, -2.8 + i * 1.1, y + r + 0.08, k * 0.45).rotation.x = PI / 2;
      mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.8, 14), steel, rk, -2.8 + i * 1.1, y + r + 0.08, 0).rotation.x = PI / 2;
    }
  }
  for (const s of [-1, 1]) rbox(0.2, 3.4, 1.4, black, rk, s * 3.4, 1.7, 0, 0.05);
  return {
    G,
    X: x,
    beltY: 0.8,
    tread: i => [x + spots[i], 0.6],
    real: {
      sun: false,
      points: false,
      fstop: 2.8,
      exposure: 0.7,
      world: {c: 0xdfe8f0, k: 0.35},
      areas: [
        {p: [x - 5, 12.7, 2], to: [x - 5, 0, 1.9], w: 3, h: 16, c: 0xf2f6ff, i: 5},
        {p: [x + 5, 12.7, 2], to: [x + 5, 0, 1.9], w: 3, h: 16, c: 0xf2f6ff, i: 5},
        {p: [x, 9, 19], to: [x, 4, 0], w: 12, h: 6, c: 0xfff0dc, i: 1.6, mirrored: false}
      ]
    }
  };
}
