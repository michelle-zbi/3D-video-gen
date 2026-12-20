// holiday_wear.js: Christmas / New Year costumes that dress an existing makeChar / castOption character.
//
//   import * as HW from '/reelkit/chars/holiday_wear.js';
//   const KYLE = castOption(E, 'boyfriend');
//   HW.uglySweater(E, KYLE, {pattern: 'reindeer'});        // 'reindeer' | 'tree' | 'snowflake' | 'fairisle'; base/ink/white/acc colours; pom: 3D nose poms
//   HW.elfCostume(E, KID);                                  // hat + bell, pointy ears, point collar, tunic, belt, striped tights, curly shoes
//   HW.antlers(E, MOM, {nose: true});                       // plush antler headband (+ red nose)
//   HW.beanie(E, c, {color, pom}); HW.scarf(E, c, {color, stripe}); HW.earmuffs(E, c, {color, band});
//   HW.nyeGlasses(E, c, {year: '2027'}); HW.partyHat(E, c, {colors});
// Santa hat / Santa suit / Mrs. Claus live in santa.js (addSantaHat, makeSanta, makeMrsClaus); this file re-exports them.
//
// Every function returns its THREE.Group and also keeps it on the character (c.sweater, c.elf, c.antlers, c.beanie,
// c.scarf, c.earmuffs, c.nyeGlasses, c.partyHat) so a shot can hide it: c.sweater.visible = false.
// The sweater and elf tunic hide the chars_detail outfit pieces they cover (kept in c.<handle>.userData.covered).
// All hand-built (no catalog/Polyfork costume pieces exist for blocky R6 heads); everything is registered with
// E.handmade. No emissive materials. Deterministic (seeded RNG, no Math.random).
export {addSantaHat, makeSanta, makeMrsClaus} from './santa.js';

const RED = 0xc8102e,
  GREEN = 0x1d6b3a,
  CREAM = 0xf3ede0,
  GOLD = 0xe2b33c,
  NAVY = 0x1f3768,
  BROWN = 0x6a4020;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const css = (THREE, c) => '#' + new THREE.Color(c).getHexString();
const shade = (THREE, c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
function newGroup(E, parent, name) {
  const g = new E.THREE.Group();
  g.name = name;
  parent.add(g);
  return g;
}
// hide chars_detail outfit groups on torso/arms (hoodie strings, cardigan panels, sleeves) under a full-cover garment
function coverOutfit(c, g) {
  const R = c.detail;
  const covered = [];
  if (R)
    for (const o of R.outfit)
      if (o.parent === c.root || o.parent === c.RA || o.parent === c.LA) {
        if (o.visible) covered.push(o);
        o.visible = false;
      }
  g.userData.covered = covered;
}
// a mesh with per-face materials, built through E.rbox so we don't need RoundedBoxGeometry here
function rboxMats(E, w, h, d, mats, parent, x, y, z, r = 0.1) {
  const m = E.rbox(w, h, d, mats[0], parent, x, y, z, r);
  m.material = mats;
  return m;
}

// ---------------------------------------------------------------------------------------------- knit textures
// A knit chart (rows of colour keys) drawn stitch by stitch: each stitch is a little "V" of two slanted loops.
function knitTex(E, chart, pal, {px = 12, rib = false, seed = 7} = {}) {
  const {THREE} = E;
  const rows = chart.length,
    cols = chart[0].length;
  const r = rng(seed);
  const cache = {};
  const col = k => cache[k] || (cache[k] = {fill: css(THREE, pal[k]), dark: shade(THREE, pal[k], 0.62), hi: shade(THREE, pal[k], 1.12)});
  return E.cv(cols * px, rows * px, g => {
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const k = chart[i][j],
          C = col(k),
          x = j * px,
          y = i * px;
        g.fillStyle = C.dark;
        g.fillRect(x, y, px, px);
        const ribDark = rib && j % 2 === 1;
        g.fillStyle = ribDark ? C.dark : C.fill;
        for (const sx of [-1, 1]) {
          g.save();
          g.translate(x + px / 2 + sx * px * 0.22, y + px * 0.5);
          g.rotate(sx * 0.5);
          g.beginPath();
          g.ellipse(0, 0, px * 0.24, px * 0.56, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        if (!ribDark) {
          g.fillStyle = C.hi;
          g.globalAlpha = 0.35;
          g.fillRect(x + px * 0.18, y + px * 0.2, px * 0.12, px * 0.25);
          g.fillRect(x + px * 0.7, y + px * 0.2, px * 0.12, px * 0.25);
          g.globalAlpha = 1;
        }
      }
    // wool fuzz
    g.globalAlpha = 0.08;
    for (let n = 0; n < cols * rows * 1.5; n++) {
      g.fillStyle = r() < 0.5 ? '#000' : '#fff';
      g.fillRect(r() * cols * px, r() * rows * px, 1.5, 1.5);
    }
    g.globalAlpha = 1;
  });
}
const knitMat = (E, tex) => new E.THREE.MeshStandardMaterial({map: tex, roughness: 1, metalness: 0});

// chart helpers: a chart is an array of arrays of palette keys ('b' base, 'i' ink, 'w' white, 'a' accent, 'r' nose, 't' trunk)
const blank = (rows, cols, k = 'b') => Array.from({length: rows}, () => Array(cols).fill(k));
function stamp(ch, art, r0, c0, mirror = false) {
  art.forEach((line, i) => {
    for (let j = 0; j < line.length; j++) {
      const k = line[mirror ? line.length - 1 - j : j];
      const rr = r0 + i,
        cc = c0 + j;
      if (k !== '.' && ch[rr] && cc >= 0 && cc < ch[rr].length) ch[rr][cc] = k;
    }
  });
}
function band(ch, r0, kind, cols) {
  if (kind === 'zig')
    for (let r = 0; r < 4; r++)
      for (let j = 0; j < cols; j++) ch[r0 + r][j] = Math.abs((j % 6) - 3) <= r ? 'w' : 'i';
  else if (kind === 'zag')
    for (let r = 0; r < 4; r++)
      for (let j = 0; j < cols; j++) ch[r0 + r][j] = Math.abs((j % 6) - 3) <= 3 - r ? 'w' : 'i';
  else if (kind === 'dots') for (let j = 0; j < cols; j++) ch[r0][j] = j % 4 === 1 ? 'w' : 'b';
  else if (kind === 'check') for (let r = 0; r < 2; r++) for (let j = 0; j < cols; j++) ch[r0 + r][j] = (j + r) % 2 ? 'i' : 'w';
  else if (kind === 'rib') for (let j = 0; j < cols; j++) ch[r0][j] = 'i';
}
const FLAKE7 = ['...w...', '.w.w.w.', '..www..', 'wwwwwww', '..www..', '.w.w.w.', '...w...'];
const FLAKE5 = ['w.w.w', '.www.', 'wwwww', '.www.', 'w.w.w'];
// reindeer facing left, 20 x 16 ('r' = nose)
const DEER = [
  'w..w.w..w...........',
  '.w.w.w.w............',
  '..wwwww.............',
  '...www..............',
  '..wwww..............',
  'rwwwww..............',
  '..wwww..............',
  '...www..............',
  '...wwwwwwwwwwwwwww..',
  '...wwwwwwwwwwwwwwwww',
  '....wwwwwwwwwwwwww..',
  '....wwwwwwwwwwwwww..',
  '....w.w........w.w..',
  '....w.w........w.w..',
  '....w.w........w.w..',
  '...ww.ww......ww.ww.'
];
const HEART = ['.ii.ii.', 'iiiiiii', 'iiiiiii', '.iiiii.', '..iii..', '...i...'];
const DIAMOND = ['...w...', '..wiw..', '.wiiiw.', 'wiiaiiw', '.wiiiw.', '..wiw..', '...w...'];
const MINITREE = ['..a..', '..i..', '.iii.', '..i..', '.iii.', 'iiiii', '..t..'];

function treeArt(rnd) {
  // a 23-wide, 22-tall tree with a star, tiers and ornaments
  const W = 23,
    rows = [];
  const star = ['...........a...........', '..........aaa..........', '.........aaaaa.........', '..........a.a..........'];
  rows.push(...star);
  const tiers = [
    [1, 5],
    [3, 9],
    [5, 13],
    [7, 17],
    [9, 21]
  ];
  for (const [w0, w1] of tiers)
    for (let k = 0; k < 3; k++) {
      const w = Math.round(w0 + ((w1 - w0) * k) / 2);
      const pad = (W - w) / 2;
      let s = '';
      for (let j = 0; j < W; j++) {
        if (j < pad || j >= W - pad) s += '.';
        else s += rnd() < 0.12 ? (rnd() < 0.5 ? 'w' : 'a') : 'i';
      }
      rows.push(s);
    }
  for (let k = 0; k < 3; k++) rows.push('.........ttttt.........');
  return rows;
}
function bigFlake(n = 23) {
  const a = Array.from({length: n}, () => Array(n).fill('.'));
  const c = (n - 1) / 2;
  const put = (x, y) => {
    const xi = Math.round(c + x),
      yi = Math.round(c + y);
    if (xi >= 0 && yi >= 0 && xi < n && yi < n) a[yi][xi] = 'w';
  };
  for (let k = 0; k < 6; k++) {
    const t = (k * Math.PI) / 3 + Math.PI / 2,
      dx = Math.cos(t),
      dy = Math.sin(t);
    for (let s = 0; s <= c; s += 0.5) put(dx * s, dy * s);
    for (const [at, len] of [
      [c * 0.45, c * 0.32],
      [c * 0.75, c * 0.22]
    ])
      for (const sg of [-1, 1]) {
        const t2 = t + sg * 0.85;
        for (let s = 0; s <= len; s += 0.5) put(dx * at + Math.cos(t2) * s, dy * at + Math.sin(t2) * s);
      }
  }
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) a[c + y][c + x] = 'a';
  return a.map(r => r.join(''));
}

function frontChart(pattern, rnd) {
  const N = 48,
    ch = blank(N, N);
  for (let r = 0; r < 3; r++) band(ch, r, 'rib', N);
  band(ch, 4, 'dots', N);
  band(ch, 6, 'zig', N);
  band(ch, 38, 'zag', N);
  band(ch, 43, 'dots', N);
  for (let r = 45; r < 48; r++) band(ch, r, 'rib', N);
  if (pattern === 'reindeer') {
    stamp(ch, DEER, 17, 27); // facing left (inwards)
    stamp(ch, DEER, 17, 1, true); // mirrored: facing right
    stamp(ch, MINITREE, 26, 21.5 | 0);
    stamp(ch, FLAKE5, 11, 4);
    stamp(ch, FLAKE5, 11, 39);
    stamp(ch, FLAKE5, 11, 21);
    for (let j = 0; j < N; j += 2) ch[34][j] = 'w';
  } else if (pattern === 'tree') {
    stamp(ch, treeArt(rnd), 12, 12);
    stamp(ch, FLAKE7, 13, 2);
    stamp(ch, FLAKE7, 13, 39);
    stamp(ch, FLAKE5, 26, 3);
    stamp(ch, FLAKE5, 26, 40);
    for (let j = 1; j < N; j += 3) ch[35][j] = 'w';
  } else if (pattern === 'snowflake') {
    stamp(ch, bigFlake(23), 12, 12);
    stamp(ch, FLAKE7, 12, 2);
    stamp(ch, FLAKE7, 12, 39);
    stamp(ch, FLAKE7, 26, 2);
    stamp(ch, FLAKE7, 26, 39);
  } else {
    // fair isle: rows of diamonds, hearts and little trees
    for (let j = 0; j < 6; j++) stamp(ch, DIAMOND, 12, 1 + j * 8);
    band(ch, 20, 'check', N);
    for (let j = 0; j < 6; j++) stamp(ch, HEART, 23, 1 + j * 8);
    band(ch, 30, 'check', N);
    for (let j = 0; j < 8; j++) stamp(ch, MINITREE, 31, 1 + j * 6);
  }
  return ch;
}
function backChart(rnd) {
  const N = 48,
    ch = blank(N, N);
  for (let r = 0; r < 3; r++) band(ch, r, 'rib', N);
  band(ch, 4, 'dots', N);
  band(ch, 6, 'zig', N);
  for (let k = 0; k < 9; k++) stamp(ch, FLAKE5, 13 + (k % 3) * 8, 3 + Math.floor(k / 3) * 16 + (k % 2) * 4);
  band(ch, 38, 'zag', N);
  band(ch, 43, 'dots', N);
  for (let r = 45; r < 48; r++) band(ch, r, 'rib', N);
  return ch;
}
function sideChart() {
  const ch = blank(48, 26);
  for (let r = 0; r < 3; r++) band(ch, r, 'rib', 26);
  band(ch, 4, 'dots', 26);
  band(ch, 6, 'zig', 26);
  stamp(ch, FLAKE7, 20, 9);
  band(ch, 38, 'zag', 26);
  band(ch, 43, 'dots', 26);
  for (let r = 45; r < 48; r++) band(ch, r, 'rib', 26);
  return ch;
}
function sleeveChart() {
  const ch = blank(36, 24);
  band(ch, 9, 'zig', 24);
  band(ch, 14, 'dots', 24);
  stamp(ch, FLAKE5, 18, 9);
  band(ch, 25, 'dots', 24);
  band(ch, 27, 'zag', 24);
  return ch;
}
const PATTERN_COLS = {
  reindeer: {base: RED, ink: GREEN},
  tree: {base: RED, ink: GREEN},
  snowflake: {base: NAVY, ink: RED},
  fairisle: {base: GREEN, ink: RED}
};

/**
 * Ugly Christmas sweater: knit-chart texture (stitch by stitch) on a shell over the torso and both sleeves,
 * zigzag bands, a big motif on the front, snowflakes on back/sides/sleeves, ribbed collar, hem and cuffs.
 * pattern: 'reindeer' | 'tree' | 'snowflake' | 'fairisle'. base/ink/white/acc override colours. pom: 3D red pom-pom noses (reindeer).
 */
export function uglySweater(E, c, {pattern = 'reindeer', base, ink, white = CREAM, acc = GOLD, pom = true, seed = 3} = {}) {
  const {THREE, M} = E;
  const P = PATTERN_COLS[pattern] || PATTERN_COLS.reindeer;
  base = base ?? P.base;
  ink = ink ?? P.ink;
  const pal = {b: base, i: ink, w: white, a: acc, r: RED === base ? 0x8a0a1e : RED, t: BROWN};
  const rnd = rng(seed);
  const g = newGroup(E, c.root, 'sweater:' + pattern);
  coverOutfit(c, g);
  const front = knitMat(E, knitTex(E, frontChart(pattern, rnd), pal, {seed})),
    back = knitMat(E, knitTex(E, backChart(rnd), pal, {seed: seed + 1})),
    side = knitMat(E, knitTex(E, sideChart(), pal, {seed: seed + 2})),
    plain = knitMat(E, knitTex(E, blank(16, 32), pal, {seed: seed + 3})),
    ribM = knitMat(E, knitTex(E, blank(6, 40, 'i'), pal, {rib: true, seed: seed + 4})),
    sleeve = knitMat(E, knitTex(E, sleeveChart(), pal, {seed: seed + 5}));
  // order of box faces: +x, -x, +y, -y, +z, -z
  const W = 2.16,
    H = 2.1,
    D = 1.16;
  rboxMats(E, W, H, D, [side, side, plain, plain, front, back], g, 0, 3.0, 0, 0.1);
  rboxMats(E, 1.3, 0.2, 0.9, [ribM, ribM, ribM, ribM, ribM, ribM], g, 0, 4.03, -0.02, 0.08); // crew-neck rib
  const sleeves = [];
  for (const a of [c.RA, c.LA]) {
    const s = newGroup(E, a, 'sleeve');
    rboxMats(E, 1.13, 1.62, 1.13, [sleeve, sleeve, plain, plain, sleeve, sleeve], s, 0, -0.79, 0, 0.1);
    rboxMats(E, 1.1, 0.26, 1.1, [ribM, ribM, ribM, ribM, ribM, ribM], s, 0, -1.7, 0, 0.06); // cuff
    sleeves.push(s);
  }
  g.userData.sleeves = sleeves;
  // 3D pom-pom noses on the reindeer: the 'r' stitches of the front chart, mapped to the front face
  if (pattern === 'reindeer' && pom) {
    const pm = M(0xd81828, {roughness: 0.95});
    const geo = new THREE.IcosahedronGeometry(0.075, 2);
    for (const col of [1 + 19, 27]) {
      const x = -W / 2 + ((col + 0.5) / 48) * W,
        y = 3.0 + H / 2 - ((22 + 0.5) / 48) * H;
      E.mesh(geo, pm, g, x, y, D / 2 + 0.04);
    }
  }
  // sleeves follow the arms, so they are separate groups: keep visibility in step with the sweater
  Object.defineProperty(g, 'visible', {
    get() {
      return this._vis !== false;
    },
    set(v) {
      this._vis = v;
      for (const s of sleeves) s.visible = v;
    },
    configurable: true
  });
  c.sweater = g;
  E.handmade(g, 'ugly sweater (' + pattern + ')');
  return g;
}

// ---------------------------------------------------------------------------------------------- elf
/** Elf costume: floppy hat with a gold bell, pointy ears, pointed two-colour collar, green tunic with a zigzag hem,
 *  black belt + gold buckle, red/white striped tights, curly-toe shoes. Parts can be switched off. */
export function elfCostume(
  E,
  c,
  {tunic = GREEN, trim = RED, points = CREAM, hat = true, ears = true, collar = true, belt = true, tights = true, shoes = true} = {}
) {
  const {THREE, M, mesh, rbox, cv} = E;
  const g = newGroup(E, c.root, 'elf');
  const T = M(tunic, {roughness: 0.95}),
    R = M(trim, {roughness: 0.95}),
    Pm = M(points, {roughness: 0.95}),
    goldM = M(GOLD, {metalness: 0.75, roughness: 0.3});
  const parts = {};
  if (hat) {
    const h = (parts.hat = newGroup(E, c.headGroup, 'elfHat'));
    // floppy cone: a cone whose upper part is sheared back and to the side
    const L = 1.9,
      geo = new THREE.ConeGeometry(0.74, L, 28, 18, true);
    geo.translate(0, L / 2, 0);
    const bend = t => [0.55 * t ** 2.6, -0.35 * t ** 3.2, -0.55 * t ** 2.4];
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / L,
        [bx, by, bz] = bend(t);
      p.setXYZ(i, p.getX(i) + bx, p.getY(i) + by, p.getZ(i) + bz);
    }
    geo.computeVertexNormals();
    const hm = new THREE.MeshStandardMaterial({color: tunic, roughness: 0.95, side: THREE.DoubleSide});
    mesh(geo, hm, h, 0, 0.62, -0.02);
    const tip = bend(1);
    // cuff band + hanging points
    mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.26, 28), R, h, 0, 0.66, -0.02);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const cone = mesh(new THREE.ConeGeometry(0.12, 0.24, 4), k % 2 ? R : Pm, h, Math.sin(a) * 0.79, 0.44, -0.02 + Math.cos(a) * 0.79);
      cone.rotation.x = Math.PI;
      cone.rotation.y = a;
    }
    // bell
    const bell = new THREE.Group();
    bell.position.set(tip[0], 0.62 + L + tip[1] - 0.06, -0.02 + tip[2]);
    h.add(bell);
    const bellGeo = new THREE.LatheGeometry(
      [
        [0.0, 0.17],
        [0.08, 0.16],
        [0.13, 0.08],
        [0.15, -0.04],
        [0.19, -0.12],
        [0.0, -0.12]
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      20
    );
    mesh(bellGeo, goldM, bell, 0, -0.12, 0);
    mesh(new THREE.TorusGeometry(0.05, 0.018, 6, 12), goldM, bell, 0, 0.08, 0);
    mesh(new THREE.SphereGeometry(0.045, 8, 6), M(0x2a2014), bell, 0, -0.26, 0);
    parts.bell = bell;
  }
  if (ears) {
    const e = (parts.ears = newGroup(E, c.headGroup, 'elfEars'));
    const sk = M(c.skin, {roughness: 0.8});
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(sx * 0.72, 0.05, -0.02);
      ear.rotation.set(-0.2, 0, -sx * 1.05);
      ear.scale.setScalar(1.45);
      e.add(ear);
      const s = new THREE.Shape();
      s.moveTo(-0.13, 0);
      s.quadraticCurveTo(-0.12, 0.3, 0, 0.55);
      s.quadraticCurveTo(0.1, 0.25, 0.13, 0);
      s.quadraticCurveTo(0, -0.12, -0.13, 0);
      const eg = new THREE.ExtrudeGeometry(s, {depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2});
      eg.translate(0, 0, -0.035);
      const m = mesh(eg, sk, ear, 0, 0, 0);
      m.rotation.y = Math.PI / 2;
    }
  }
  if (tunic !== false) {
    const t = (parts.tunic = newGroup(E, c.root, 'elfTunic'));
    coverOutfit(c, t);
    rbox(2.12, 2.06, 1.12, T, t, 0, 3.0, 0, 0.1);
    // zigzag hem hanging over the hips
    for (let k = 0; k < 9; k++) {
      const x = -0.96 + k * 0.24;
      for (const [z, ry] of [
        [0.58, 0],
        [-0.58, Math.PI]
      ]) {
        const tri = mesh(new THREE.ConeGeometry(0.13, 0.42, 3), k % 2 ? R : T, t, x, 1.84, z);
        tri.rotation.set(Math.PI, ry, 0);
        tri.scale.z = 0.35;
      }
    }
    for (const sx of [-1, 1])
      for (let k = 0; k < 4; k++) {
        const tri = mesh(new THREE.ConeGeometry(0.13, 0.42, 3), k % 2 ? R : T, t, sx * 1.08, 1.84, -0.36 + k * 0.24);
        tri.rotation.set(Math.PI, Math.PI / 2, 0);
        tri.scale.z = 0.35;
      }
    const sl = [];
    for (const a of [c.RA, c.LA]) {
      const s = newGroup(E, a, 'elfSleeve');
      rbox(1.1, 1.55, 1.1, T, s, 0, -0.76, 0, 0.1);
      rbox(1.14, 0.24, 1.14, R, s, 0, -1.58, 0, 0.06);
      sl.push(s);
    }
    parts.sleeves = sl;
  }
  if (collar) {
    const co = (parts.collar = newGroup(E, c.root, 'elfCollar'));
    mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.16, 28), R, co, 0, 4.05, 0).scale.z = 0.62;
    const N = 12;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2;
      const s = new THREE.Shape();
      s.moveTo(-0.24, 0);
      s.lineTo(0.24, 0);
      s.lineTo(0, 0.58);
      s.closePath();
      const fg = new THREE.ExtrudeGeometry(s, {depth: 0.04, bevelEnabled: false});
      const f = new THREE.Group();
      f.position.set(Math.sin(a) * 0.72, 4.04, Math.cos(a) * 0.48);
      f.rotation.y = a;
      co.add(f);
      const m = mesh(fg, k % 2 ? Pm : R, f, 0, 0, 0);
      m.rotation.x = Math.PI / 2 - 0.55; // lie outward, drooping over the shoulders
    }
  }
  if (belt) {
    const b = (parts.belt = newGroup(E, c.root, 'elfBelt'));
    rbox(2.18, 0.32, 1.18, M(0x161414, {roughness: 0.5}), b, 0, 2.38, 0, 0.06);
    rbox(0.5, 0.42, 0.08, goldM, b, 0, 2.38, 0.6, 0.04);
    rbox(0.3, 0.22, 0.1, M(0x161414, {roughness: 0.5}), b, 0, 2.38, 0.62, 0.03);
  }
  if (tights) {
    const tex = cv(64, 256, (gx, w, h) => {
      for (let i = 0; i < 8; i++) {
        gx.fillStyle = i % 2 ? css(THREE, CREAM) : css(THREE, trim);
        gx.fillRect(0, (i * h) / 8, w, h / 8);
      }
    });
    const tm = new THREE.MeshStandardMaterial({map: tex, roughness: 0.9});
    parts.tights = [];
    for (const l of [c.RL, c.LL]) parts.tights.push(rbox(1.05, 1.62, 1.05, tm, l, 0, -0.81, 0, 0.1));
  }
  if (shoes) {
    parts.shoes = [];
    for (const l of [c.RL, c.LL]) {
      const s = newGroup(E, l, 'elfShoe');
      rbox(1.1, 0.42, 1.2, T, s, 0, -1.8, 0.06, 0.12);
      const curl = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -1.85, 0.5),
        new THREE.Vector3(0, -1.85, 0.95),
        new THREE.Vector3(0, -1.6, 1.2),
        new THREE.Vector3(0, -1.4, 1.05)
      ]);
      // tapered curl: tube, then shrink the radius toward the tip
      const tg = new THREE.TubeGeometry(curl, 16, 0.2, 10, false);
      const p = tg.attributes.position;
      const pts = curl.getSpacedPoints(16);
      for (let i = 0; i < p.count; i++) {
        const ring = Math.floor(i / 11),
          k = 1 - (ring / 16) * 0.85,
          cp = pts[Math.min(ring, 16)];
        p.setXYZ(i, cp.x + (p.getX(i) - cp.x) * k, cp.y + (p.getY(i) - cp.y) * k, cp.z + (p.getZ(i) - cp.z) * k);
      }
      tg.computeVertexNormals();
      mesh(tg, T, s, 0, 0, 0);
      mesh(new THREE.SphereGeometry(0.07, 10, 8), goldM, s, 0, -1.42, 1.04);
      parts.shoes.push(s);
    }
  }
  // one handle: hiding c.elf hides every part (some live on the head and limbs)
  const all = [parts.hat, parts.ears, parts.tunic, parts.collar, parts.belt, ...(parts.sleeves || []), ...(parts.tights || []), ...(parts.shoes || [])].filter(Boolean);
  Object.defineProperty(g, 'visible', {
    get() {
      return this._vis !== false;
    },
    set(v) {
      this._vis = v;
      for (const p of all) p.visible = v;
    },
    configurable: true
  });
  g.userData.parts = parts;
  c.elf = g;
  E.handmade(c, 'elf costume');
  return g;
}

// ---------------------------------------------------------------------------------------------- head accessories
/** Plush reindeer antler headband (two branching felt antlers + ears), optional glossy red nose (not emissive). */
export function antlers(E, c, {color = 0x9a6a3a, band = 0x2a1a12, ears = true, nose = true, noseColor = 0xd0101e, bells = false} = {}) {
  const {THREE, M, mesh} = E;
  const g = newGroup(E, c.headGroup, 'antlers');
  const felt = M(color, {roughness: 1}),
    bandM = M(band, {roughness: 0.5});
  const bandTorus = mesh(new THREE.TorusGeometry(0.8, 0.055, 8, 40, Math.PI), bandM, g, 0, 0.06, -0.02);
  bandTorus.scale.set(1, 1.1, 1);
  const tube = (pts, r0, r1) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    const n = 14,
      tg = new THREE.TubeGeometry(curve, n, r0, 10, false),
      sp = curve.getSpacedPoints(n),
      p = tg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const ring = Math.floor(i / 11),
        k = 1 - (ring / n) * (1 - r1 / r0),
        cp = sp[Math.min(ring, n)];
      p.setXYZ(i, cp.x + (p.getX(i) - cp.x) * k, cp.y + (p.getY(i) - cp.y) * k, cp.z + (p.getZ(i) - cp.z) * k);
    }
    tg.computeVertexNormals();
    mesh(tg, felt, g, 0, 0, 0);
    mesh(new THREE.SphereGeometry(r1, 10, 8), felt, g, ...pts[pts.length - 1]);
  };
  for (const sx of [-1, 1]) {
    const x0 = sx * 0.48;
    tube(
      [
        [x0, 0.68, 0],
        [sx * 0.58, 1.05, 0],
        [sx * 0.85, 1.4, -0.02],
        [sx * 1.0, 1.75, 0]
      ],
      0.11,
      0.07
    );
    tube(
      [
        [sx * 0.6, 1.08, 0],
        [sx * 0.42, 1.38, 0.02],
        [sx * 0.36, 1.62, 0.02]
      ],
      0.085,
      0.06
    );
    tube(
      [
        [sx * 0.86, 1.42, 0],
        [sx * 1.2, 1.55, 0],
        [sx * 1.35, 1.72, 0]
      ],
      0.08,
      0.055
    );
    mesh(new THREE.SphereGeometry(0.13, 12, 10), felt, g, x0, 0.68, 0);
    if (ears) {
      const ear = mesh(new THREE.SphereGeometry(0.22, 14, 10), felt, g, sx * 0.86, 0.5, -0.02);
      ear.scale.set(0.45, 1, 0.2);
      ear.rotation.z = -sx * 0.9;
      const inner = mesh(new THREE.SphereGeometry(0.15, 12, 8), M(0xe8b8a8, {roughness: 1}), g, sx * 0.87, 0.5, 0.025);
      inner.scale.set(0.42, 0.95, 0.12);
      inner.rotation.z = -sx * 0.9;
    }
    if (bells) mesh(new THREE.SphereGeometry(0.09, 12, 8), M(GOLD, {metalness: 0.75, roughness: 0.3}), g, sx * 0.55, 0.62, 0.1);
  }
  if (nose) {
    const n = mesh(new THREE.SphereGeometry(0.15, 20, 14), M(noseColor, {roughness: 0.22, metalness: 0.05}), g, 0, -0.06, 0.68);
    g.userData.nose = n;
  }
  c.antlers = g;
  E.handmade(g, 'antler headband');
  return g;
}

/** Cuffed knit beanie with a pom-pom. stripe: second colour for a cuff stripe (null = none). */
export function beanie(E, c, {color = RED, pom = true, pomColor = CREAM, stripe = CREAM, lift = 0} = {}) {
  const {THREE, M, mesh} = E;
  const g = newGroup(E, c.headGroup, 'beanie');
  g.position.y = lift;
  const pal = {b: color, i: new THREE.Color(color).multiplyScalar(0.82).getHex(), w: stripe ?? color};
  const crownTex = knitTex(E, blank(20, 48), pal, {px: 10, rib: true, seed: 11});
  const cuffChart = blank(8, 48, 'i');
  if (stripe != null) for (const r of [3, 4]) cuffChart[r].fill('w');
  const cuffTex = knitTex(E, cuffChart, pal, {px: 10, rib: true, seed: 12});
  const crown = mesh(new THREE.SphereGeometry(0.82, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), knitMat(E, crownTex), g, 0, 0.62, -0.02);
  crown.scale.set(1, 0.98, 1);
  mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.36, 32, 1, true), knitMat(E, cuffTex), g, 0, 0.56, -0.02);
  mesh(new THREE.TorusGeometry(0.84, 0.05, 6, 32), M(pal.i, {roughness: 1}), g, 0, 0.74, -0.02).rotation.x = Math.PI / 2;
  if (pom) {
    const pg = new THREE.IcosahedronGeometry(0.27, 3);
    const p = pg.attributes.position,
      r = rng(5);
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (r() - 0.5) * 0.22;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    pg.computeVertexNormals();
    mesh(pg, M(pomColor, {roughness: 1}), g, 0, 1.48, -0.02);
  }
  c.beanie = g;
  E.handmade(g, 'beanie');
  return g;
}

/** Chunky striped knit scarf: wrap around the neck + two fringed tails down the front. */
export function scarf(E, c, {color = RED, stripe = CREAM, side = 1} = {}) {
  const {THREE, M} = E;
  const g = newGroup(E, c.root, 'scarf');
  const pal = {b: color, w: stripe ?? color, i: new THREE.Color(color).multiplyScalar(0.8).getHex()};
  const wrapChart = blank(10, 60);
  for (let j = 0; j < 60; j++) if (j % 12 < 3) for (let r = 0; r < 10; r++) wrapChart[r][j] = 'w';
  const tailChart = blank(40, 10);
  for (let r = 0; r < 40; r++) if (r % 10 >= 6) tailChart[r].fill('w');
  const wrapM = knitMat(E, knitTex(E, wrapChart, pal, {px: 10, rib: true, seed: 21})),
    tailM = knitMat(E, knitTex(E, tailChart, pal, {px: 10, rib: true, seed: 22}));
  rboxMats(E, 1.95, 0.46, 1.3, [wrapM, wrapM, wrapM, wrapM, wrapM, wrapM], g, 0, 4.12, -0.02, 0.2);
  const tails = [
    [0.42, 1.55, 0.12],
    [0.78, 1.2, -0.08]
  ];
  for (const [x, len, rz] of tails) {
    const t = new THREE.Group();
    t.position.set(side * x, 4.05, 0.62);
    t.rotation.set(-0.05, 0, side * rz);
    g.add(t);
    E.rbox(0.5, len, 0.16, tailM, t, 0, -len / 2, 0, 0.06);
    const fringe = M(stripe ?? color, {roughness: 1});
    for (let k = 0; k < 6; k++) E.box(0.05, 0.2, 0.06, fringe, t, -0.21 + k * 0.084, -len - 0.08, 0);
  }
  c.scarf = g;
  E.handmade(g, 'scarf');
  return g;
}

/** Fluffy earmuffs on a thin band over the head. */
export function earmuffs(E, c, {color = CREAM, band = RED} = {}) {
  const {THREE, M, mesh} = E;
  const g = newGroup(E, c.headGroup, 'earmuffs');
  mesh(new THREE.TorusGeometry(1.1, 0.06, 8, 40, Math.PI), M(band, {roughness: 0.4}), g, 0, 0.05, 0).scale.set(1, 1.0, 1);
  const fluff = M(color, {roughness: 1});
  for (const sx of [-1, 1]) {
    const pg = new THREE.IcosahedronGeometry(0.46, 3);
    const p = pg.attributes.position,
      r = rng(sx > 0 ? 31 : 32);
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (r() - 0.5) * 0.16;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    pg.computeVertexNormals();
    const m = mesh(pg, fluff, g, sx * 1.14, 0.0, 0.02);
    m.scale.set(0.6, 1, 1);
    mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 20), M(band, {roughness: 0.4}), g, sx * 1.04, 0.0, 0.02).rotation.z = Math.PI / 2;
  }
  c.earmuffs = g;
  E.handmade(g, 'earmuffs');
  return g;
}

/** Novelty New Year glasses: the year in big gold glitter digits with the lenses set in the two middle digits,
 *  "HAPPY NEW YEAR" across the top. A cut-out plane (alphaTest) with a dark backing for thickness. */
export function nyeGlasses(E, c, {year = '2027', color = '#e2b33c', text = '', lens = 0x10131a} = {}) {
  const {THREE, cv, mesh} = E;
  const g = newGroup(E, c.headGroup, 'nyeGlasses');
  const Wc = 1024,
    Hc = 400;
  const r = rng(41);
  const draw = (gx, fill) => {
    gx.clearRect(0, 0, Wc, Hc);
    gx.textAlign = 'center';
    gx.textBaseline = 'middle';
    gx.lineJoin = 'round';
    // digits: 4 slots 230 px apart; the middle two (slots 1 and 2) are over the eyes
    gx.font = '900 300px "Arial Black", "Helvetica Neue", Arial, sans-serif';
    const xs = [167, 397, 627, 857];
    [...year].slice(0, 4).forEach((d, i) => {
      gx.lineWidth = 34;
      gx.strokeStyle = '#141414';
      gx.strokeText(d, xs[i], 255);
      gx.fillStyle = fill;
      gx.fillText(d, xs[i], 255);
    });
    if (text) gx.font = '900 62px "Arial Black", Arial, sans-serif';
    if (text) {
    gx.lineWidth = 14;
    gx.strokeStyle = '#141414';
    gx.strokeText(text, Wc / 2, 52);
    gx.fillStyle = '#f4f0e6';
    gx.fillText(text, Wc / 2, 52);
    }
  };
  const tex = cv(Wc, Hc, gx => {
    draw(gx, color);
    // glitter
    gx.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 2600; i++) {
      gx.fillStyle = r() < 0.5 ? 'rgba(255,255,230,.8)' : 'rgba(120,80,10,.6)';
      gx.fillRect(r() * Wc, r() * Hc, 3, 3);
    }
    gx.globalCompositeOperation = 'source-over';
    // lenses inside the middle two digits
    for (const x of [397, 627]) {
      gx.fillStyle = 'rgba(16,19,26,.92)';
      gx.beginPath();
      gx.ellipse(x, 262, 62, 80, 0, 0, Math.PI * 2);
      gx.fill();
      gx.fillStyle = 'rgba(255,255,255,.35)';
      gx.beginPath();
      gx.ellipse(x - 22, 228, 14, 24, -0.4, 0, Math.PI * 2);
      gx.fill();
    }
  });
  const w = 2.2,
    h = (w * Hc) / Wc;
  const front = new THREE.MeshStandardMaterial({map: tex, alphaTest: 0.5, transparent: false, roughness: 0.35, metalness: 0.35, side: THREE.DoubleSide});
  // a second copy a hair behind, darker, reads as card thickness from the side
  const backTex = cv(Wc, Hc, gx => draw(gx, '#3a2a08'));
  const backM = new THREE.MeshStandardMaterial({map: backTex, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide});
  // the lens centres (canvas x 397 / 627) sit at head x -0.25 / +0.25 (the eyes); canvas y 262 at head y 0.1
  const ox = ((Wc / 2 - 512) / Wc) * w,
    oy = 0.1 - (h / 2 - (262 / Hc) * h);
  mesh(new THREE.PlaneGeometry(w, h), front, g, ox, oy, 0.86, false);
  mesh(new THREE.PlaneGeometry(w, h), backM, g, ox, oy, 0.845, false);
  // arms to the ears
  for (const sx of [-1, 1]) E.box(0.04, 0.05, 0.85, 0x141414, g, sx * 0.74, 0.12, 0.42);
  c.nyeGlasses = g;
  E.handmade(g, 'NYE ' + year + ' glasses');
  return g;
}

/** Striped cone party hat with a foil fringe pom on top and a chin elastic. */
export function partyHat(E, c, {colors = ['#1f3768', '#e2b33c', '#f3ede0'], tilt = 0.22, x = 0.2, lift = 0.3} = {}) {
  const {THREE, M, mesh, cv} = E;
  const g = newGroup(E, c.headGroup, 'partyHat');
  const tex = cv(512, 512, (gx, w, h) => {
    gx.fillStyle = colors[0];
    gx.fillRect(0, 0, w, h);
    gx.save();
    gx.translate(w / 2, h / 2);
    gx.rotate(-0.6);
    for (let i = -12; i < 12; i++) {
      gx.fillStyle = colors[1];
      gx.fillRect(i * 64, -w, 26, w * 2);
    }
    gx.restore();
    const r = rng(9);
    for (let i = 0; i < 40; i++) {
      gx.fillStyle = colors[2];
      gx.beginPath();
      gx.arc(r() * w, r() * h, 7, 0, Math.PI * 2);
      gx.fill();
    }
  });
  const cone = new THREE.Group();
  cone.position.set(x, 0.62 + lift, 0);
  cone.rotation.z = -tilt;
  g.add(cone);
  mesh(new THREE.ConeGeometry(0.42, 1.15, 32, 1, true), new THREE.MeshStandardMaterial({map: tex, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide}), cone, 0, 0.57, 0);
  mesh(new THREE.TorusGeometry(0.42, 0.04, 6, 32), M(colors[1], {metalness: 0.6, roughness: 0.3}), cone, 0, 0.0, 0).rotation.x = Math.PI / 2;
  const foil = M(colors[1], {metalness: 0.7, roughness: 0.3});
  const r = rng(17);
  for (let k = 0; k < 18; k++) {
    const s = mesh(new THREE.BoxGeometry(0.035, 0.32, 0.012), foil, cone, 0, 1.15, 0);
    s.rotation.set((r() - 0.5) * 2.2, r() * Math.PI, (r() - 0.5) * 2.2);
    s.translateY(0.12);
  }
  // elastic under the chin
  const el = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.2, 0.62 + lift, 0.1),
    new THREE.Vector3(-0.66, 0.0, 0.25),
    new THREE.Vector3(-0.3, -0.72, 0.3),
    new THREE.Vector3(0.3, -0.72, 0.3),
    new THREE.Vector3(0.66, 0.0, 0.25),
    new THREE.Vector3(0.5, 0.62 + lift, 0.1)
  ]);
  mesh(new THREE.TubeGeometry(el, 40, 0.015, 5, false), M(0x141414), g, 0, 0, 0, false);
  c.partyHat = g;
  E.handmade(g, 'party hat');
  return g;
}
