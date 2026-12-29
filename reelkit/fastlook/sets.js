// reelkit/fastlook/sets.js: the low-poly cast and sets for the Don Angie story, shared by every scene that uses them.
//   const Z = makeSets(S, K);  const r = Z.restaurant(), l = Z.livingRoom(), b = Z.building();   each returns {root, ...people and props}
//   Z.mood('table' | 'sofa' | 'building')   sets the lights, shadow box and depth of field for that set
export const CAST = {
  ex: {skin: 0xe2a27c, cheek: 0xd98a68, hair: 0x4a2a1c, top: 0x24406e, suit: 1, hairStyle: 'quiff', legs: 0x1c3052, iris: 0x3f6a7a},
  she: {fem: 1, skin: 0x9a5c3c, cheek: 0x8f4c32, hair: 0x1c1622, top: 0xc42c2a, dress: 1, hairStyle: 'bob', lips: 0xb0202c, legs: 0x9a5c3c, lid: 0x6a3426, browY: 0.965, shoe: 0xc42c2a},
  you: {fem: 1, skin: 0xefb491, cheek: 0xe2937a, hair: 0xa8431f, top: 0x7a9a3c, hoodie: 1, hairStyle: 'bun', lips: 0xc05048, legs: 0x4b5a7a, iris: 0x3f7a52, shoe: 0xf4ead8}
};

export function makeSets(S, K) {
  const {THREE, V, group, light, tex} = S, {f, box, cyl, ico, tri, flat} = K;
  const skyline = (p, w, h, z, seed = 3) => { let s = seed; const r = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
    for (let x = -w / 2; x < w / 2; ) { const bw = 0.5 + r() * 0.8, bh = h * (0.35 + r() * 0.6); box(bw, bh, 0.3, 0x24305c, p, x + bw / 2, bh / 2, z, {j: 0.03}); for (let yy = 0.3; yy < bh - 0.2; yy += 0.36) for (let xx = 0.16; xx < bw - 0.1; xx += 0.26) if (r() > 0.45) flat([[0, 0], [0.12, 0], [0.12, 0.18], [0, 0.18]], r() > 0.3 ? 0xffc765 : 0x7fb0e0, p, x + xx, yy, z + 0.17, {glow: 0.8}); x += bw + 0.03; } };

  function restaurant() {
    const R = group();
    // back wall: green panels, a window onto the city, a wine shelf
    const wallC = 0x1f5d55;
    for (let i = -7; i <= 7; i++) for (let j = 0; j < 6; j++) { const x = i * 1.6, y = j * 1.9 - 1.6; if (x > 0.9 && x < 5.2 && y > 2.8 && y < 7.5) continue; tri([[-0.8, -0.95, 0], [0.8, -0.95, 0], [0.8, 0.95, 0], [-0.8, 0.95, 0], [0, 0, 0.1 + K.rnd() * 0.12]], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], wallC, R, x, y, -3.4, {j: 0.05}); }
    box(7, 6, 0.1, 0x141d45, R, 3.2, 5, -4.6, {glow: 0.4, j: 0});
    const city = group(R, 3.1, 2.6, -4.3); skyline(city, 7, 4.6, 0);
    ico(0.42, 1, 0xfff0c4, city, 0.9, 4.5, -0.1, 1, 1, 0.3, {glow: 1.0});
    for (const [w, h, x, y] of [[5.0, 0.24, 3.05, 7.7], [5.0, 0.3, 3.05, 2.75], [0.24, 5, 0.7, 5.2], [0.24, 5, 5.4, 5.2], [0.12, 5, 3.05, 5.2], [4.8, 0.12, 3.05, 5.4]]) box(w, h, 0.34, 0xc98d3e, R, x, y, -3.25);
    for (const y of [4.1, 6.0]) { box(3.9, 0.16, 0.8, 0x8a4f2a, R, -2.9, y, -2.9); for (let i = 0; i < 6; i++) K.bottle(R, -4.5 + i * 0.64, y + 0.08, -2.85, [0x2c4d33, 0x5a1a2a, 0x8a6a2a][i % 3], i % 2 ? 0xf0e4c8 : 0xd9a02e, 0.95); }
    // booth
    box(13, 1.9, 0.9, 0x8c3326, R, 0, 0.6, -2.0, {j: 0.05}); for (let i = -4; i <= 4; i++) { const b = box(1.32, 2.0, 0.4, 0xa9402e, R, i * 1.4, 0.75, -1.5); b.rotation.x = -0.12; } box(13, 0.18, 1, 0xc98d3e, R, 0, 1.68, -2.0);
    // table with a checked cloth
    const TY = 0.25;
    const cloth = (c, n) => { if (n.y < 0.5 && n.y > -0.5) return Math.floor((Math.atan2(c.x, c.z) + 9) * 6) % 2 ? 0xf2e6d0 : 0xc84a38; return 0xf2e6d0; };
    { const P = [], F = [], n = 13, sz = 0.72; const cols = []; const g = group(R, 0, TY, 2.1);
      for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const x = (i + 0.5) * sz, z = (j + 0.5) * sz; if (Math.hypot(x, z) < 4.5) f(new THREE.PlaneGeometry(sz, sz).rotateX(-Math.PI / 2), (i + j) & 1 ? 0xf5ead6 : 0xc9503f, g, x, 0, z, {j: 0.03, rough: 0.95}); }
      cyl(4.4, 4.4, 0.1, 22, 0xe9dcc2, g, 0, -0.07, 0); f(new THREE.CylinderGeometry(4.4, 4.7, 2.6, 26, 1, true), cloth, g, 0, -1.4, 0, {rough: 0.95}); }
    const pan = K.lasagna(R, 0, TY + 0.06, 3.5, 1.02);
    const glasses = [K.glass(R, -2.5, TY, 2.1), K.glass(R, 2.55, TY, 2.2)], candle = K.candle(R, 0.0, TY, 1.0);
    const lamp = K.lamp(R, -0.1, 7.35, 0.6); 
    const EX = K.person({...CAST.ex, legs: 0}), SHE = K.person({...CAST.she, legs: 0});
    EX.g.position.set(-1.38, 0.35, -0.35); EX.g.rotation.y = 0.2; SHE.g.position.set(1.4, 0.2, -0.3); SHE.g.rotation.y = -0.2; R.add(EX.g, SHE.g);
    { const g = SHE.arms.R.h, m = 0xd9dde4, fk = group(g, 0, 0.12, 0.25); box(0.07, 1.1, 0.05, m, fk, 0, 0.3, 0, {rough: 0.25}); box(0.3, 0.12, 0.05, m, fk, 0, 0.88, 0, {rough: 0.25}); for (let i = 0; i < 4; i++) box(0.04, 0.34, 0.04, m, fk, -0.13 + i * 0.087, 1.1, 0, {rough: 0.25}); }
    const pt = new THREE.PointLight(0xffa850, 26, 9, 1.6); pt.position.set(0, 1.9, 1.6); R.add(pt);
    return {root: R, EX, SHE, pan, glasses, candle, lamp, TY};
  }

  // her sofa, seen from the front
  function livingRoom() {
    const R = group(), wall = 0x5a4790;
    for (let i = -5; i <= 5; i++) for (let j = 0; j < 8; j++) { const x = i * 1.6, y = j * 1.9 - 1.6; if (x < -1.2 && x > -4.6 && y > 3.4 && y < 7.4) continue; tri([[-0.8, -0.95, 0], [0.8, -0.95, 0], [0.8, 0.95, 0], [-0.8, 0.95, 0], [0, 0, 0.1 + K.rnd() * 0.12]], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], wall, R, x, y, -3.4, {j: 0.05}); }
    box(5, 6, 0.1, 0x16204c, R, -2.9, 5.2, -4.5, {glow: 0.5, j: 0});
    const c = group(R, -2.9, 2.7, -4.2); skyline(c, 4.6, 3.4, 0, 9); ico(0.36, 1, 0xfff0c4, c, 0.35, 4.0, -0.1, 1, 1, 0.3, {glow: 1});
    for (const [w, h, x, y] of [[3.9, 0.24, -2.9, 7.4], [3.9, 0.3, -2.9, 3.25], [0.24, 4.3, -4.75, 5.3], [0.24, 4.3, -1.05, 5.3], [0.13, 4.3, -2.9, 5.3], [3.6, 0.13, -2.9, 5.4]]) box(w, h, 0.34, 0xf2e6d0, R, x, y, -3.25);
    box(9, 2.6, 1.0, 0xc9622a, R, 0, 1.0, -1.5, {j: 0.05}); for (const s of [-1, 1]) { const q = box(3.3, 2.3, 0.5, 0xd97a3a, R, s * 1.7, 1.15, -0.95); q.rotation.x = -0.14; box(3.4, 0.7, 2.6, 0xd97a3a, R, s * 1.7, -0.3, 0.6); box(1.0, 2.6, 3.2, 0xb5542a, R, s * 3.95, 0.5, 0.2); }
const cu = ico(0.95, 1, 0x2f8f8c, R, 2.35, 1.05, -0.3, 1, 1, 0.5); cu.rotation.set(-0.2, -0.25, 0.5);
    { const l = group(R, 3.0, 0, -2.6); cyl(0.08, 0.08, 4.6, 5, 0x2a1d1a, l, 0, 2.3, 0); cyl(0.5, 0.95, 1.1, 8, 0xffe2a0, l, 0, 4.7, 0, {glow: 0.9}); const p = new THREE.PointLight(0xffb868, 40, 9, 1.5); p.position.set(0, 4.4, 1); l.add(p); }
    const YOU = K.person(CAST.you); YOU.g.position.set(0, 0.35, 0); R.add(YOU.g);
    const ph = phone(R, false), glow = new THREE.PointLight(0x9fd8ff, 5, 5, 1.6), rage = new THREE.PointLight(0xff2a10, 0, 7, 1.3); R.add(glow, rage); rage.position.set(0, 3.2, 2.6);
    return {root: R, YOU, phone: ph, glow, rage};
  }

  // a slice of a Manhattan building: he is downstairs with your lasagna, you are upstairs watching it happen
  function building() {
    const B = group();
    const room = (y, wall, floor, w = 9, d = 7, h = 5.4) => { const g = group(B, 0, y, 0);
      box(w + 0.6, 0.5, d + 0.6, 0x6e3a2c, g, 0, -0.27, 0); const n = 9; for (let i = 0; i < n; i++) box(w / n - 0.03, 0.08, d, floor, g, -w / 2 + (i + 0.5) * (w / n), 0.02, 0, {j: 0.09});
      f(new THREE.BoxGeometry(w + 0.6, h, 0.3, 5, 4, 1), wall, g, 0, h / 2, -d / 2 - 0.15, {j: 0.04}); f(new THREE.BoxGeometry(0.3, h, d + 0.6, 1, 4, 4), wall, g, -w / 2 - 0.15, h / 2, 0, {j: 0.04}); return g; };
    const lo = room(0, 0x24685f, 0xa8683c), up = room(8.3, 0x5a4790, 0x8a5a3a);
    // brick edge and roof
    for (const y of [0, 8.3]) { for (let i = 0; i < 9; i++) { box(0.5, 0.5, 0.34, 0xa34a34, B, 4.82, y + i * 0.6 + 0.3, -3.65, {j: 0.14}); box(0.34, 0.5, 0.5, 0xa34a34, B, -4.65, y + i * 0.6 + 0.3, 3.55, {j: 0.14}); } }
    // cornice along the two standing walls (the roof is off, so we can look in)
    for (const [w, d, x, z] of [[10.1, 0.7, 0, -3.65], [0.7, 7.8, -4.65, 0]]) { box(w, 0.35, d, 0x54433f, B, x, 13.85, z); box(w + 0.2, 0.2, d + 0.2, 0x3f3331, B, x, 14.1, z); }
    { const t = group(B, -3.4, 14.2, -3.0); for (const [x, z] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]]) box(0.12, 1.1, 0.12, 0x4a3a34, t, x, 0.5, z); cyl(0.95, 0.95, 1.6, 10, 0x9a5f38, t, 0, 1.8, 0, {j: 0.12}); f(new THREE.ConeGeometry(1.15, 0.8, 10), 0x5a4a48, t, 0, 3.0, 0); }
    // street
    box(16, 0.4, 13, 0x8b8f9c, B, 1.2, -0.75, 1.6, {j: 0.02}); box(40, 0.3, 40, 0x2b2f45, B, 0, -1.05, 6, {j: 0.02});
    // downstairs
    const sg = tex(768, 192, (c, w, h) => { c.fillStyle = '#c8392a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff2d2'; c.font = '118px Slab'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DON ANGIE', w / 2, h / 2 + 6, 700); });
    box(5.0, 1.35, 0.12, 0xd9a02e, lo, 0.9, 3.75, -3.4); S.mesh(new THREE.PlaneGeometry(4.75, 1.15), new THREE.MeshBasicMaterial({map: sg}), lo, 0.9, 3.75, -3.32, {cast: false});
    const tb = group(lo, 0.9, 1.75, 0.5), ts = 0.62; cyl(1.9, 1.9, 0.12, 14, 0xf2e6d0, tb, 0, 0, 0); f(new THREE.CylinderGeometry(1.9, 2.05, 0.8, 14, 1, true), (c, n) => (Math.floor((Math.atan2(c.x, c.z) + 9) * 4.5) % 2 ? 0xf2e6d0 : 0xc84a38), tb, 0, -0.4, 0); cyl(0.2, 0.3, 1.7, 6, 0x5a3222, tb, 0, -0.9, 0);
    K.lasagna(tb, 0, 0.09, 0.1, 0.5); K.glass(tb, -1.25, 0.06, 0.6, 0.55); K.glass(tb, 1.2, 0.06, -0.5, 0.55); K.candle(tb, 0.1, 0.06, -1.25, 0.6);
    const chair = (p, x, z, ry, col) => { const c = group(p, x, 0, z); c.rotation.y = ry; box(1.5, 0.16, 1.4, col, c, 0, 1.1, 0); box(1.5, 1.7, 0.16, col, c, 0, 1.95, -0.65); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.14, 1.1, 0.14, 0x4a2a1c, c, a * 0.62, 0.55, b * 0.58); };
    const sit = (o, p, x, y, z, ry) => { const c = K.person(o); c.g.scale.setScalar(ts); c.g.position.set(x, y, z); c.g.rotation.y = ry; p.add(c.g); return c; };
    chair(lo, -1.75, 0.35, 1.45, 0x8c3326); chair(lo, 3.45, 0.1, -1.2, 0x8c3326);
    const EX = sit(CAST.ex, lo, -1.75, 1.42, 0.35, 1.2), SHE = sit(CAST.she, lo, 3.35, 1.42, 0.0, -0.95);
    EX.pose({lid: 0.5, gaze: [0.2, 0], brow: [0.5, -0.15], mouth: 'smirk', head: [0.02, -0.35, 0], L: [-0.7, 1.0, 1.8], R: [0.7, 1.0, 1.8]});
    SHE.pose({lid: 0.35, gaze: [-0.2, 0], brow: [0.7, 0.05], mouth: 'smile', head: [0, 0.2, 0.08], L: [-0.7, 1.0, 1.8], R: [0.7, 1.5, 1.6]});
    const lamp = K.lamp(lo, 0.9, 4.7, 0.5, 0xc8392a, 0.7); lamp.children[0].visible = false;
    for (const y of [2.1, 3.3]) { box(0.6, 0.12, 3.6, 0x8a4f2a, lo, -4.1, y, -0.6); for (let i = 0; i < 6; i++) K.bottle(lo, -4.1, y + 0.06, -2.1 + i * 0.6, [0x2c4d33, 0x5a1a2a, 0x8a6a2a][i % 3], 0xf0e4c8, 0.62); }
    K.plant(lo, 3.9, 0.05, -2.7, 1.0); K.plant(lo, -3.8, 0.05, 2.9, 0.8);
    // upstairs
    const win = group(up, 1.9, 3.1, -3.42); box(3.0, 2.7, 0.14, 0xf2e6d0, win, 0, 0, 0); box(2.7, 2.4, 0.06, 0x16204c, win, 0, 0, 0.07, {glow: 0.5, j: 0}); const c2 = group(win, 0, -1.2, 0.02); skyline(c2, 2.0, 1.7, 0, 9); ico(0.26, 1, 0xfff0c4, win, 0.75, 0.7, 0.14, 1, 1, 0.3, {glow: 1}); box(0.09, 2.4, 0.1, 0xf2e6d0, win, 0, 0, 0.32); box(2.7, 0.09, 0.1, 0xf2e6d0, win, 0, 0, 0.32);
    const co = group(up, -0.4, 0, -1.6); box(5.2, 0.9, 2.0, 0xc9622a, co, 0, 0.6, 0); box(5.2, 2.0, 0.6, 0xc9622a, co, 0, 1.5, -0.9); for (const s of [-1, 1]) (box(0.6, 1.5, 2.1, 0xb5542a, co, s * 2.7, 0.9, 0), box(2.35, 0.4, 1.7, 0xd97a3a, co, s * 1.2, 1.2, 0.12));
    const rug = cyl(2.6, 2.6, 0.06, 14, 0xe8c26a, up, 0.2, 0.08, 1.2, {j: 0.05});
    const YOU = sit(CAST.you, up, -0.3, 1.5, -1.5, 0.25);
    YOU.pose({lid: 0.12, gaze: [0, -0.8], brow: [-0.6, 0.42], mouth: 'grit', head: [0.28, 0.08, 0], L: [-0.35, 1.5, 1.35], R: [0.4, 1.5, 1.35]});
    const phone = group(YOU.body, 0.02, 1.75, 1.75); { const ph = phone; ph.rotation.x = 0.5; box(0.62, 1.1, 0.08, 0x15151c, ph, 0, 0, 0); box(0.54, 0.98, 0.03, 0xbfe8ff, ph, 0, 0, -0.05, {glow: 1.4, j: 0}); const l = new THREE.PointLight(0x9fd8ff, 1.3, 3.4, 1.6); l.position.set(0, 0.2, -0.4); ph.add(l); }
    { const t = group(up, 2.0, 0, 1.6); cyl(0.9, 0.9, 0.12, 9, 0x8a4f2a, t, 0, 0.95, 0); cyl(0.1, 0.35, 0.95, 6, 0x5a3222, t, 0, 0.47, 0); cyl(0.36, 0.26, 0.6, 8, 0xd8392e, t, 0, 1.3, 0); for (let i = 0; i < 6; i++) box(0.3, 0.07, 0.07, 0xf0c36c, t, Math.cos(i) * 0.14, 1.62, Math.sin(i * 2) * 0.14).rotation.y = i; }
    K.plant(up, -3.7, 0.05, 2.6, 1.1); { const l = group(up, 3.7, 0, -2.6); cyl(0.06, 0.06, 2.9, 5, 0x2a1d1a, l, 0, 1.45, 0); cyl(0.35, 0.65, 0.75, 8, 0xffe2a0, l, 0, 3.1, 0, {glow: 0.9}); }
    for (const [i, c] of [[0, 0xd9a02e], [1, 0x2f8f8c]]) box(0.1, 1.1, 0.9, c, up, -4.4, 3.4, -1.4 + i * 1.4);
    const pl = (p, x, y, z, c, i, d) => { const l = new THREE.PointLight(c, i, d, 1.5); l.position.set(x, y, z); p.add(l); };
    pl(lo, 0.9, 4.1, 0.8, 0xffb060, 42, 9); pl(up, 3.4, 3.6, -1.8, 0xffb868, 26, 8);
    return {root: B, lo, up, EX, SHE, YOU, phone, lamp};
  }

  // a phone. front: the screen faces the camera (+z) and `paint(fn)` draws on it
  function phone(p, front = true, w = 1.12, h = 2.2) {
    const g = group(p), c = document.createElement('canvas'); c.width = 560; c.height = 1100;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const r = 0.14, o = [[-w / 2 + r, -h / 2], [w / 2 - r, -h / 2], [w / 2, -h / 2 + r], [w / 2, h / 2 - r], [w / 2 - r, h / 2], [-w / 2 + r, h / 2], [-w / 2, h / 2 - r], [-w / 2, -h / 2 + r]];
    f(new THREE.ExtrudeGeometry(new THREE.Shape(o.map(q => new THREE.Vector2(...q))), {depth: 0.12, bevelEnabled: false}), 0x15151c, g, 0, 0, -0.06, {rough: 0.3});
    if (front) S.mesh(new THREE.PlaneGeometry(w - 0.12, h - 0.14), new THREE.MeshBasicMaterial({map: t}), g, 0, 0, 0.075, {cast: false});
    else { box(0.36, 0.36, 0.05, 0x2a2a34, g, -w / 2 + 0.3, h / 2 - 0.32, 0.08); for (const [x, y] of [[-0.08, 0.08], [0.08, -0.08]]) cyl(0.07, 0.07, 0.05, 7, 0x08080c, g, -w / 2 + 0.3 + x, h / 2 - 0.32 + y, 0.12).rotation.x = Math.PI / 2; }
    g.paint = fn => { fn(c.getContext('2d'), c.width, c.height); t.needsUpdate = true; };
    return g;
  }

  function mood(k) {
    const M = {
      table: {key: [0xffd9a8, 3.1], fill: [0x9fb4ff, 0x8a4a30, 0.75], rim: [0x7fa8ff, 2.2], env: 0.22, bg: 0x0c0a14, sh: 9},
      sofa: {key: [0xffdcc4, 2.5], fill: [0x9f9cf0, 0x7a4038, 0.8], rim: [0xffb070, 2.6], env: 0.2, bg: 0x0c0a14, sh: 9},
      building: {key: [0xa9bcff, 1.25], fill: [0x7f92e8, 0x40305a, 0.8], rim: [0xffffff, 0.5], env: 0.16, bg: 0x1a1f3f, sh: 13}
    }[k];
    S.key.color.setHex(M.key[0]); S.key.intensity = M.key[1]; S.fillLight.color.setHex(M.fill[0]); S.fillLight.groundColor.setHex(M.fill[1]); S.fillLight.intensity = M.fill[2];
    S.rim.color.setHex(M.rim[0]); S.rim.intensity = M.rim[1]; S.scene.environmentIntensity = M.env; S.scene.background = new THREE.Color(M.bg);
    Object.assign(S.key.shadow.camera, {left: -M.sh, right: M.sh, top: M.sh, bottom: -M.sh}); S.key.shadow.camera.updateProjectionMatrix();
    if (k === 'building') light(V(9, 16, 12), V(0, 4, 0)); else light(V(-5, 9, 9), V(0, 1, 1));
    if (S.scene.fog) (S.scene.fog.near = k === 'building' ? 60 : 15), (S.scene.fog.far = k === 'building' ? 95 : 24);
  }
  return {restaurant, livingRoom, building, phone, skyline, mood};
}
