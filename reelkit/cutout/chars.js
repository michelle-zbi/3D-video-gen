// reelkit/cutout/chars.js — "paper-cutout 2.5D" characters: flat, code-drawn paper puppets that stand in the 3D sets.
// Original art drawn on canvases (no creator's or show's design). See reelkit/cutout/README.md.
//
//   import {cutoutCast} from '/reelkit/cutout/chars.js';
//   const CUT = cutoutCast(E);                              // once, after createReel (hooks reset + billboard into E.run)
//   const DAD = CUT.make('dad');                            // a look name, or {...look fields}; CUT.make('mom', {top: '#7a2a6a'})
//   // in a shot (like an E.makeChar character):
//   E.put(DAD, x, z, ry);  DAD.setFace('shocked');  DAD.talk(lt - .2);  DAD.walk(T);  E.fr(DAD, 'med');
//
// A character is a THREE.Group with the engine-character handles (c.g = itself, c.root, c.headPivot, c.headGroup, c.RA/LA/RL/LL,
// c.baseScale), so E.put / E.fr / E.hp / E.subject / camera_moves targets work unchanged. Its parts are separate canvas-textured
// planes (legs, torso, head, face, arms) inside a billboard group that turns about Y to face the camera every frame; the
// character's own yaw (E.put ry) only decides whether it faces screen-left or screen-right (the puppet is mirrored).
// Every frame (before the shot) the kit hides it and resets pose + face, like E.makeChar characters.
//
// Faces (setFace): neutral happy smug shocked angry crying dead determined screaming sweating
//   (+ engine names mapped: smile grin -> happy, shock -> shocked, sad -> crying, tired sleep -> dead, intense -> determined,
//    shout -> screaming, creepy -> smug). Blinks on its own (per-character phase). talk(t) = mouth flaps, t = s since speaking.
// Poses: idle(T) walk(T, speed) run(T) point(how) armsUp(T) slump() wave(T) shrug() cross() ; lookAt(x, y) moves the pupils.
import * as THREE from 'three';

const PI = Math.PI;
const H = 5.9; // full height in world units, same as E.makeChar (E.fr sizes assume it)
const INK = 0.06; // ink line width (units)
const RIM = 0.05; // paper rim outside the ink (units)
const PPU = 200; // canvas pixels per unit

// ---------------------------------------------------------------- looks
export const CUTOUT_LOOKS = {
  // dad: holiday sweater (zigzag band), short hair, stubble
  dad: {
    skin: '#f0c39c', hair: '#4b2e1c', hairStyle: 'short', top: '#c4343c', topStyle: 'sweater', accent: '#f6efe2', accent2: '#2e7d4f',
    pants: '#45577a', shoes: '#3a271c', beard: 'stubble', build: 1.14, scale: 1.04
  },
  // mom: teal cardigan over a cream top, auburn bob, earrings
  mom: {
    skin: '#e9b48d', hair: '#8a3c1c', hairStyle: 'bob', top: '#2c8a7c', topStyle: 'cardigan', inner: '#f5ead6', pants: '#3b3552',
    shoes: '#6d2838', lips: '#c4505c', earrings: '#f2c84b', build: 0.98
  },
  // kid: orange hoodie, messy hair, big head
  kid: {
    skin: '#f6cfad', hair: '#2a1a12', hairStyle: 'messy', top: '#f39a1e', topStyle: 'hoodie', pants: '#3a5c9c', shoes: '#e8433a',
    scale: 0.68, headScale: 1.16, build: 0.92
  },
  // neighbour: puffer coat, cap, glasses
  neighbour: {
    skin: '#9c6b48', hair: '#1a1410', hairStyle: 'cap', hatColor: '#2a5bb0', top: '#7d8c3a', topStyle: 'puffer', pants: '#2b2b35',
    shoes: '#d8d4cc', glasses: 'square', build: 1.08
  },
  // old man: bald with side tufts, big glasses, moustache, brown cardigan, a little hunched
  oldman: {
    skin: '#f0c9a8', hair: '#ecebe6', hairStyle: 'bald', top: '#8b6a48', topStyle: 'cardigan', inner: '#e9e2cc', pants: '#5b5b64',
    shoes: '#2e2420', glasses: 'round', moustache: '#ecebe6', hunch: 1, scale: 0.95, build: 1.04
  }
};
CUTOUT_LOOKS.neighbor = CUTOUT_LOOKS.neighbour;
export const CUTOUT_MOODS = ['neutral', 'happy', 'smug', 'shocked', 'angry', 'crying', 'dead', 'determined', 'screaming', 'sweating'];
const MOOD_ALIAS = {
  smile: 'happy', grin: 'happy', bliss: 'happy', shock: 'shocked', sad: 'crying', tired: 'dead', sleep: 'dead', closed: 'dead',
  intense: 'determined', shout: 'screaming', creepy: 'smug', creepy2: 'smug', 'dead-eyes': 'dead', deadeyes: 'dead', nervous: 'sweating'
};

// ---------------------------------------------------------------- colour + drawing helpers
const css = c => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c);
const rgb = c => {
  const v = parseInt(css(c).slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const toHex = ([r, g, b]) => '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => {
  const A = rgb(a), B = rgb(b);
  return toHex(A.map((x, i) => x + (B[i] - x) * t));
};
const shadeOf = c => mix(c, '#2b2142', 0.27); // cool flat shadow
const lightOf = c => mix(c, '#fffaf0', 0.28);
const INKC = '#1c1622';
const PAPER = '#f6f0e2';
const WHITE = '#f8f5ee';

// deterministic jitter (no Math.random: the scene's RNG is seeded and shared)
const jit = (i, seed) => Math.sin(i * 0.71 + seed * 3.13) * 0.6 + Math.sin(i * 1.93 + seed * 5.37) * 0.4;
const ell = (cx, cy, rx, ry, n = 44, a0 = 0) => Array.from({length: n}, (_, i) => [cx + rx * Math.cos(a0 + (i / n) * 2 * PI), cy + ry * Math.sin(a0 + (i / n) * 2 * PI)]);
const arc = (cx, cy, rx, ry, a0, a1, n = 18) => Array.from({length: n + 1}, (_, i) => [cx + rx * Math.cos(a0 + ((a1 - a0) * i) / n), cy + ry * Math.sin(a0 + ((a1 - a0) * i) / n)]);
function rr(x0, y0, x1, y1, r, k = 5) {
  // rounded rect as points (counter-clockwise from bottom-left corner arc)
  const p = [];
  const c = [[x1 - r, y0 + r, -PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, PI / 2], [x0 + r, y0 + r, PI]];
  for (const [cx, cy, a] of c) for (let i = 0; i <= k; i++) p.push([cx + r * Math.cos(a + (i / k) * (PI / 2)), cy + r * Math.sin(a + (i / k) * (PI / 2))]);
  return p;
}
// wobbly closed smooth path through points (midpoint quadratics), amp = jitter in units
function path(pts, seed = 0, amp = 0.012, closed = true) {
  const q = pts.map(([x, y], i) => [x + amp * jit(i, seed), y + amp * jit(i + 17, seed + 1)]);
  const P = new Path2D();
  if (!closed) {
    P.moveTo(...q[0]);
    for (let i = 1; i < q.length - 1; i++) P.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
    P.lineTo(...q[q.length - 1]);
    return P;
  }
  const n = q.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  P.moveTo(...m(q[n - 1], q[0]));
  for (let i = 0; i < n; i++) P.quadraticCurveTo(q[i][0], q[i][1], ...m(q[i], q[(i + 1) % n]));
  P.closePath();
  return P;
}
// fill + flat shade (lower-right crescent) + ink; rim = paper edge outside the ink
function blob(g, pts, col, o = {}) {
  const P = path(pts, o.seed || 0, o.amp ?? 0.012);
  if (o.rim) {
    g.lineWidth = INK + 2 * RIM;
    g.strokeStyle = PAPER;
    g.lineJoin = 'round';
    g.stroke(P);
  }
  g.fillStyle = col;
  g.fill(P);
  if (o.shade !== false) {
    const [dx, dy] = o.shadeOff || [-0.16, 0.12];
    g.save();
    g.clip(P);
    g.fillStyle = o.shadeCol || shadeOf(col);
    g.fill(P);
    g.translate(dx, dy);
    g.fillStyle = col;
    g.fill(path(pts, o.seed || 0, o.amp ?? 0.012));
    g.restore();
  }
  if (o.after) {
    g.save();
    g.clip(P);
    o.after(g);
    g.restore();
  }
  if (o.ink !== false) {
    g.lineWidth = o.inkW || INK;
    g.strokeStyle = INKC;
    g.lineJoin = 'round';
    g.stroke(P);
  }
  return P;
}
function line(g, pts, w = INK, col = INKC, seed = 0, amp = 0.006) {
  g.lineWidth = w;
  g.strokeStyle = col;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke(path(pts, seed, amp, false));
}
function dot(g, x, y, r, col) {
  g.beginPath();
  g.arc(x, y, r, 0, 2 * PI);
  g.fillStyle = col;
  g.fill();
}
// three.js draws object uuids from Math.random, which the engine seeds for the scene: things made lazily while rendering
// (face textures, prepass/toon materials) must not advance it, or frames would depend on render history.
let RS = 99991;
export function noRand(fn) {
  const r0 = Math.random;
  Math.random = () => ((RS = (Math.imul(RS, 1664525) + 1013904223) >>> 0) / 4294967296);
  try {
    return fn();
  } finally {
    Math.random = r0;
  }
}
// a canvas whose drawing space is the part's local units (y up); rect = [x0, y0, x1, y1] in units
function canvasFor(rect, ppu, draw) {
  const [x0, y0, x1, y1] = rect;
  const cv = document.createElement('canvas');
  cv.width = Math.round((x1 - x0) * ppu);
  cv.height = Math.round((y1 - y0) * ppu);
  const g = cv.getContext('2d');
  g.setTransform(ppu, 0, 0, -ppu, -x0 * ppu, y1 * ppu);
  draw(g);
  const t = noRand(() => new THREE.CanvasTexture(cv));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- part rects (pivot-local units)
const R_HEAD = [-2.15, -0.55, 2.15, 2.75]; // head pivot at the neck; head centre at (0, 1.05)
const HC = [0, 1.05]; // head centre
const R_TORSO = [-1.35, 1.1, 1.35, 3.85]; // root-local
const R_ARM = [-0.42, -1.95, 0.42, 0.3]; // shoulder pivot
const R_LEG = [-0.5, -1.72, 0.85, 0.3]; // hip pivot; shoe points +x

// ---------------------------------------------------------------- head (shape + hair + ears; face is separate)
function drawHead(g, L, seed) {
  const [cx, cy] = HC, rx = 1.3, ry = 1.22;
  const st = L.hairStyle;
  // hair mass behind the head
  if (st === 'bob') blob(g, [...arc(cx, cy + 0.05, rx + 0.22, ry + 0.14, 0, PI, 20), [cx - rx - 0.24, cy - 0.7], [cx - rx + 0.05, cy - 0.98], [cx + rx - 0.05, cy - 0.98], [cx + rx + 0.24, cy - 0.7]], L.hair, {seed: seed + 2, rim: true});
  if (L.hat === 'santa') blob(g, [[cx + 0.6, cy + ry + 0.1], [cx + 1.45, cy + 0.35], [cx + 1.62, cy + 0.38], [cx + 1.1, cy + ry + 0.5]], '#c62a2f', {seed: seed + 9, rim: true});
  // ears
  for (const s of [-1, 1]) blob(g, ell(cx + s * (rx - 0.02), cy - 0.08, 0.24, 0.3, 18), L.skin, {seed: seed + 3 + s, rim: true, shadeOff: [-0.06 * s, 0.05]});
  if (L.earrings) for (const s of [-1, 1]) blob(g, ell(cx + s * (rx + 0.02), cy - 0.45, 0.09, 0.09, 12), L.earrings, {seed, shade: false, inkW: INK * 0.6});
  // head
  const hunch = L.hunch ? 0.04 : 0;
  blob(g, ell(cx, cy - hunch, rx, ry, 52, 0), L.skin, {seed: seed + 5, rim: true, shadeOff: [-0.2, 0.14]});
  // hair on top
  const top = cy + ry;
  if (st === 'short')
    blob(g, [[cx - rx - 0.03, cy + 0.15], [cx - rx + 0.05, cy + 0.65], [cx - 0.7, top - 0.02], [cx, top + 0.14], [cx + 0.75, top + 0.02], [cx + rx + 0.04, cy + 0.6], [cx + rx - 0.04, cy + 0.2], [cx + rx - 0.25, cy + 0.42], [cx + 0.6, cy + 0.66], [cx - 0.1, cy + 0.58], [cx - 0.75, cy + 0.66], [cx - rx + 0.2, cy + 0.42]], L.hair, {seed: seed + 6});
  if (st === 'bob')
    blob(g, [[cx - rx - 0.18, cy - 0.3], [cx - rx - 0.15, cy + 0.6], [cx - 0.7, top + 0.12], [cx + 0.2, top + 0.16], [cx + 0.95, top - 0.02], [cx + rx + 0.18, cy + 0.5], [cx + rx + 0.2, cy - 0.3], [cx + rx - 0.12, cy + 0.15], [cx + 0.9, cy + 0.55], [cx + 0.1, cy + 0.6], [cx - 0.55, cy + 0.42], [cx - rx + 0.1, cy + 0.1]], L.hair, {seed: seed + 6});
  if (st === 'messy')
    blob(g, [[cx - rx - 0.05, cy + 0.1], [cx - rx - 0.12, cy + 0.72], [cx - 1.05, top - 0.05], [cx - 0.95, top + 0.32], [cx - 0.45, top + 0.06], [cx - 0.2, top + 0.42], [cx + 0.15, top + 0.08], [cx + 0.55, top + 0.36], [cx + 0.7, top - 0.04], [cx + 1.25, top + 0.12], [cx + rx + 0.1, cy + 0.6], [cx + rx - 0.02, cy + 0.12], [cx + 0.85, cy + 0.5], [cx + 0.45, cy + 0.36], [cx + 0.1, cy + 0.6], [cx - 0.35, cy + 0.4], [cx - 0.8, cy + 0.58]], L.hair, {seed: seed + 6, amp: 0.02});
  if (st === 'bald') {
    for (const s of [-1, 1]) blob(g, [[cx + s * (rx - 0.3), cy + 0.42], [cx + s * (rx + 0.22), cy + 0.36], [cx + s * (rx + 0.28), cy - 0.05], [cx + s * (rx + 0.08), cy - 0.32], [cx + s * (rx - 0.18), cy - 0.05]], L.hair, {seed: seed + 6 + s, shade: false});
    line(g, [[cx - 0.55, top - 0.22], [cx - 0.25, top - 0.12]], 0.07, lightOf(lightOf(L.skin)), seed); // shine
  }
  if (st === 'cap') {
    const hc = L.hatColor || '#2a5bb0';
    blob(g, [[cx + 0.9, cy + 0.55], [cx + 2.0, cy + 0.42], [cx + 2.02, cy + 0.6], [cx + 1.0, cy + 0.8]], shadeOf(hc), {seed: seed + 8, shade: false, rim: true}); // brim (faces +x)
    blob(g, arc(cx, cy + 0.42, rx + 0.07, 0.98, 0, PI, 18), hc, {seed: seed + 7, rim: true});
    line(g, [[cx - rx + 0.1, cy + 0.6], [cx, cy + 0.66], [cx + rx - 0.1, cy + 0.6]], INK * 0.7, shadeOf(hc), seed);
    dot(g, cx - 0.05, cy + 1.42, 0.09, shadeOf(hc));
  }
  if (L.hat === 'beanie') {
    const bc = L.hatColor || '#2f7a4f';
    blob(g, arc(cx, cy + 0.5, rx + 0.08, 0.98, 0, PI, 18), bc, {seed: seed + 7, rim: true});
    blob(g, rr(cx - rx - 0.14, cy + 0.28, cx + rx + 0.14, cy + 0.72, 0.18), shadeOf(bc), {seed: seed + 8, shade: false});
    blob(g, ell(cx, top + 0.42, 0.3, 0.27, 16), PAPER, {seed: seed + 9, shade: false, rim: true});
  }
  if (L.hat === 'santa') {
    blob(g, [...arc(cx, cy + 0.5, rx + 0.06, 0.9, 0, PI * 0.5, 9), [cx + 0.2, cy + 1.55], [cx + 1.2, cy + 0.9], ...arc(cx, cy + 0.5, rx + 0.06, 0.9, PI * 0.55, PI, 9)], '#d42f34', {seed: seed + 7, rim: true});
    blob(g, rr(cx - rx - 0.16, cy + 0.26, cx + rx + 0.16, cy + 0.74, 0.22), PAPER, {seed: seed + 8, shade: false});
    blob(g, ell(cx + 1.55, cy + 0.32, 0.27, 0.25, 16), PAPER, {seed: seed + 10, shade: false, rim: true});
  }
}

// ---------------------------------------------------------------- face (own canvas, same rect as the head)
// st = {mood, open 0..2, blink, lx, ly}
function drawFace(g, L, st) {
  const [cx, cy] = HC;
  const m = st.mood, op = st.open, s = 1.22; // s = head radius
  const ex = 0.43, ey = cy - 0.08, erx = 0.25, ery = 0.31;
  const skinD = shadeOf(L.skin);
  const seed = 0;
  // ---- cheeks
  const blush = {happy: 0.5, smug: 0.35, crying: 0.6, angry: 0.55, screaming: 0.5, sweating: 0.25}[m] || 0;
  if (blush) for (const sx of [-1, 1]) {
    g.globalAlpha = blush;
    dot(g, cx + sx * 0.72, cy - 0.42, 0.24, m === 'angry' ? '#e0483c' : '#f07a86');
    g.globalAlpha = 1;
  }
  if (m === 'dead') for (const sx of [-1, 1]) {
    g.globalAlpha = 0.55;
    blob(g, ell(cx + sx * ex, ey - 0.33, 0.22, 0.09, 16), '#8a6a9a', {shade: false, ink: false, amp: 0.004});
    g.globalAlpha = 1;
  }
  // ---- eyes
  const eye = (sx, o = {}) => {
    const x = cx + sx * ex, y = ey + (o.dy || 0), rx = erx * (o.k || 1), ry = ery * (o.k || 1) * (o.ky || 1);
    if (o.closed) {
      // closed: an arc (up = happy squint ^, down = sleepy u)
      const a = o.closed === 'up' ? 1 : -1;
      line(g, [[x - rx, y - 0.02 * a], [x - rx * 0.4, y + 0.1 * a], [x + rx * 0.4, y + 0.1 * a], [x + rx, y - 0.02 * a]], INK * 1.1);
      return;
    }
    if (o.squeeze) {
      // > <  (scream / wince)
      const d = sx;
      line(g, [[x - rx * d, y + ry * 0.55], [x + rx * 0.9 * d, y], [x - rx * d, y - ry * 0.55]], INK * 1.25);
      return;
    }
    const E = path(ell(x, y, rx, ry, 30), seed + sx, 0.004);
    g.fillStyle = WHITE;
    g.fill(E);
    g.save();
    g.clip(E);
    if (!o.hollow) {
      const pr = 0.135 * (o.pupil || 1);
      const px = x + (st.lx || 0) * rx * 0.42 + (o.px || 0) * sx, py = y + (st.ly || 0) * ry * 0.35 + (o.py || 0);
      dot(g, px, py, pr, INKC);
      if (pr > 0.07) dot(g, px - pr * 0.35, py + pr * 0.4, pr * 0.32, '#ffffff');
      if (o.wet) {
        dot(g, px + pr * 0.35, py - pr * 0.3, pr * 0.16, '#ffffff');
        g.globalAlpha = 0.7;
        g.fillStyle = '#7cc4f0';
        g.fillRect(x - rx, y - ry, 2 * rx, ry * 0.55);
        g.globalAlpha = 1;
      }
    } else dot(g, x + (st.lx || 0) * 0.05, y - 0.02, 0.035, INKC);
    // upper lid: covers the top of the eye down to `lid` (0 = none, 1 = closed), slanted by `tilt` (inner end down > 0)
    if (o.lid) {
      const top = y + ry, h = 2 * ry * o.lid, t = (o.tilt || 0) * sx; // inner side = toward cx
      const yi = top - h - t * ry, yo = top - h + t * ry; // inner / outer lid heights
      const xi = x - sx * rx * 1.2, xo = x + sx * rx * 1.2;
      g.fillStyle = skinD;
      g.beginPath();
      g.moveTo(xi, top + 0.1);
      g.lineTo(xi, yi);
      g.lineTo(xo, yo);
      g.lineTo(xo, top + 0.1);
      g.fill();
      g.restore();
      g.save();
      g.clip(E);
      line(g, [[xi, yi], [xo, yo]], INK * 1.1);
    }
    // lower lid (cheek push: happy / smug)
    if (o.low) {
      g.fillStyle = L.skin;
      g.beginPath();
      g.ellipse(x, y - ry - ry * (1 - o.low) * 0.9 + 0.05, rx * 1.4, ry * 0.9, 0, 0, 2 * PI);
      g.fill();
    }
    g.restore();
    g.lineWidth = INK * 0.95;
    g.strokeStyle = INKC;
    g.stroke(E);
    if (o.low) line(g, [[x - rx * 0.95, y - ry * (0.35 + 0.5 * (1 - o.low))], [x, y - ry * (0.15 + 0.55 * (1 - o.low))], [x + rx * 0.95, y - ry * (0.35 + 0.5 * (1 - o.low))]], INK * 0.9);
  };
  const blinkable = !['screaming', 'dead'].includes(m);
  const B = st.blink && blinkable;
  const brow = (sx, inner, outer, w = 0.11, len = 0.3, arch = 0.04) => {
    // inner/outer = heights above the eye top at the brow's inner and outer end
    const x = cx + sx * ex, y0 = ey + ery + 0.12;
    const xi = x - sx * len * 0.5, xo = x + sx * len * 0.5;
    line(g, [[xi, y0 + inner], [x, y0 + (inner + outer) / 2 + arch], [xo, y0 + outer]], w, L.browColor || mix(L.hair, INKC, 0.55), sx);
  };
  switch (m) {
    case 'happy':
      for (const sx of [-1, 1]) B ? eye(sx, {closed: 'up'}) : eye(sx, {low: 0.55, py: 0.02});
      for (const sx of [-1, 1]) brow(sx, 0.12, 0.08, 0.1, 0.3, 0.08);
      break;
    case 'smug':
      for (const sx of [-1, 1]) B ? eye(sx, {closed: 'down'}) : eye(sx, {lid: 0.5, tilt: -0.12, low: 0.25, px: 0.06, py: -0.07});
      brow(-1, 0.02, 0.0, 0.1, 0.3, 0.0);
      brow(1, 0.12, 0.2, 0.1, 0.3, 0.07);
      break;
    case 'shocked':
      for (const sx of [-1, 1]) B ? eye(sx, {closed: 'down'}) : eye(sx, {k: 1.12, pupil: 0.45});
      for (const sx of [-1, 1]) brow(sx, 0.32, 0.26, 0.1, 0.3, 0.1);
      for (let i = -1; i <= 1; i++) line(g, [[cx + i * 0.22, cy + 0.9], [cx + i * 0.22, cy + 0.68]], INK * 0.8, '#5a6ab0');
      break;
    case 'angry':
      for (const sx of [-1, 1]) B ? eye(sx, {closed: 'down'}) : eye(sx, {lid: 0.36, tilt: 0.42, pupil: 0.85, py: -0.08});
      for (const sx of [-1, 1]) brow(sx, -0.1, 0.16, 0.14, 0.36, 0);
      // vein mark
      {
        const vx = cx + 0.78, vy = cy + 0.78;
        for (const a of [0, PI / 2, PI, -PI / 2]) line(g, [[vx + 0.07 * Math.cos(a + 0.8), vy + 0.07 * Math.sin(a + 0.8)], [vx + 0.07 * Math.cos(a + 0.8) + 0.09 * Math.cos(a + 0.4), vy + 0.07 * Math.sin(a + 0.8) + 0.09 * Math.sin(a + 0.4)], [vx + 0.2 * Math.cos(a + 0.8), vy + 0.2 * Math.sin(a + 0.8)]], 0.06, '#d63a3a');
      }
      break;
    case 'crying':
      for (const sx of [-1, 1]) B ? eye(sx, {closed: 'up'}) : eye(sx, {lid: 0.18, tilt: -0.35, pupil: 1.15, wet: true});
      for (const sx of [-1, 1]) brow(sx, 0.24, 0.02, 0.1, 0.3, 0.02);
      // tear streams
      for (const sx of [-1, 1]) {
        const x = cx + sx * (ex + 0.02);
        const P = [[x - 0.07, ey - ery + 0.02], [x - 0.08 + sx * 0.02, ey - 0.6], [x - 0.04 + sx * 0.05, cy - 0.95], [x + 0.1 + sx * 0.05, cy - 0.95], [x + 0.08 + sx * 0.02, ey - 0.6], [x + 0.07, ey - ery + 0.02]];
        blob(g, P, '#8fd0f4', {shade: false, inkW: INK * 0.55, amp: 0.008, seed: sx});
      }
      break;
    case 'dead':
      for (const sx of [-1, 1]) eye(sx, {lid: 0.42, tilt: -0.05, pupil: 0.3, ky: 0.92});
      for (const sx of [-1, 1]) brow(sx, 0.0, -0.06, 0.08, 0.28, -0.01);
      break;
    case 'determined':
      for (const sx of [-1, 1]) B ? eye(sx, {closed: 'down'}) : eye(sx, {lid: 0.34, tilt: 0.3, low: 0.18, pupil: 1.1, py: -0.06});
      for (const sx of [-1, 1]) brow(sx, -0.12, 0.08, 0.15, 0.38, 0.03);
      if (!B) for (const sx of [-1, 1]) {
        // star glint
        const x = cx + sx * ex + 0.1, y = ey + 0.0, r = 0.1;
        blob(g, [[x, y + r], [x + r * 0.25, y + r * 0.25], [x + r, y], [x + r * 0.25, y - r * 0.25], [x, y - r], [x - r * 0.25, y - r * 0.25], [x - r, y], [x - r * 0.25, y + r * 0.25]], '#fff7c8', {shade: false, ink: false, amp: 0});
      }
      break;
    case 'screaming':
      for (const sx of [-1, 1]) eye(sx, {squeeze: true, dy: 0.06});
      for (const sx of [-1, 1]) brow(sx, 0.3, 0.12, 0.12, 0.32, 0.03);
      break;
    case 'sweating':
      for (const sx of [-1, 1]) B ? eye(sx, {closed: 'down'}) : eye(sx, {k: 1.02, pupil: 0.7, px: 0.07});
      for (const sx of [-1, 1]) brow(sx, 0.22, 0.04, 0.1, 0.3, 0.02);
      break;
    default: // neutral
      for (const sx of [-1, 1]) B ? eye(sx, {closed: 'down'}) : eye(sx, {lid: 0.12});
      for (const sx of [-1, 1]) brow(sx, 0.06, 0.06, 0.1, 0.3, 0.03);
  }
  // ---- nose
  line(g, [[cx + 0.02, cy - 0.12], [cx + 0.12, cy - 0.24], [cx + 0.02, cy - 0.3]], INK * 0.75, mix(L.skin, INKC, 0.55));
  // ---- glasses (over the eyes)
  if (L.glasses) {
    for (const sx of [-1, 1]) {
      const x = cx + sx * ex;
      const P = L.glasses === 'round' ? ell(x, ey, erx + 0.1, ery + 0.06, 26) : rr(x - erx - 0.12, ey - ery - 0.02, x + erx + 0.12, ey + ery + 0.06, 0.1);
      g.lineWidth = INK * 0.95;
      g.strokeStyle = L.glassesColor || '#2b2430';
      g.stroke(path(P, sx, 0.003));
    }
    line(g, [[cx - ex + erx + 0.1, ey + 0.08], [cx, ey + 0.12], [cx + ex - erx - 0.1, ey + 0.08]], INK * 0.9, L.glassesColor || '#2b2430');
  }
  // ---- stubble / moustache
  if (L.beard === 'stubble') {
    g.globalAlpha = 0.18;
    blob(g, [[cx - 1.1, cy - 0.35], [cx - 0.75, cy - 0.95], [cx, cy - 1.18], [cx + 0.75, cy - 0.95], [cx + 1.1, cy - 0.35], [cx + 0.6, cy - 0.5], [cx, cy - 0.42], [cx - 0.6, cy - 0.5]], mix(L.hair, '#000000', 0.2), {shade: false, ink: false});
    g.globalAlpha = 1;
  }
  // ---- mouth
  const my = cy - 0.55;
  const mouthIn = '#6a1f2c', tongue = '#e0606a';
  const hole = (pts, o = {}) =>
    blob(g, pts, mouthIn, {
      shade: false,
      seed: 3,
      amp: 0.004,
      inkW: INK * 1.05,
      after: g2 => {
        if (o.tongue !== false) dot(g2, cx + (o.tx || 0), (o.ty ?? my - 0.28) , o.tr || 0.2, tongue);
        if (o.teeth) {
          g2.fillStyle = WHITE;
          g2.fillRect(cx - 0.6, o.teeth, 1.2, 0.5);
        }
        if (o.teethLow) {
          g2.fillStyle = WHITE;
          g2.fillRect(cx - 0.6, o.teethLow - 0.5, 1.2, 0.5);
        }
      }
    });
  const k = op / 2; // 0..1 jaw
  switch (m) {
    case 'happy': {
      const w = 0.5 + 0.06 * k, d = 0.32 + 0.18 * k;
      hole([[cx - w, my + 0.1], [cx - w * 0.5, my + 0.13], [cx + w * 0.5, my + 0.13], [cx + w, my + 0.1], [cx + w * 0.55, my - d * 0.85], [cx, my - d], [cx - w * 0.55, my - d * 0.85]], {teeth: my + 0.02, ty: my - d + 0.02, tr: 0.22});
      break;
    }
    case 'smug':
      if (op) hole([[cx - 0.1, my + 0.02], [cx + 0.45, my + 0.18], [cx + 0.36, my - 0.06 - 0.08 * k], [cx + 0.05, my - 0.1 - 0.08 * k]], {tongue: false});
      else line(g, [[cx - 0.32, my - 0.02], [cx + 0.02, my - 0.06], [cx + 0.3, my + 0.04], [cx + 0.46, my + 0.18]], INK * 1.15);
      line(g, [[cx + 0.5, my + 0.26], [cx + 0.54, my + 0.1]], INK * 0.8, mix(L.skin, INKC, 0.5));
      break;
    case 'shocked': {
      const rw = 0.16 + 0.05 * k, rh = 0.24 + 0.12 * k;
      hole(ell(cx, my - 0.06, rw, rh, 24), {ty: my - rh, tr: 0.12});
      break;
    }
    case 'angry':
      if (!op) {
        blob(g, rr(cx - 0.42, my - 0.18, cx + 0.42, my + 0.06, 0.08), WHITE, {shade: false, inkW: INK * 1.05});
        for (const x of [-0.21, 0, 0.21]) line(g, [[cx + x, my - 0.16], [cx + x, my + 0.04]], INK * 0.6);
        line(g, [[cx - 0.4, my - 0.06], [cx + 0.4, my - 0.06]], INK * 0.6);
      } else {
        const d = 0.32 + 0.16 * k;
        hole([[cx - 0.48, my + 0.08], [cx + 0.48, my + 0.08], [cx + 0.36, my - d], [cx - 0.36, my - d]], {teeth: my - 0.04, teethLow: my - d + 0.08, ty: my - d - 0.05, tr: 0.15});
      }
      break;
    case 'crying': {
      const d = 0.2 + 0.18 * k;
      hole([[cx - 0.42, my - 0.14], [cx - 0.24, my + 0.06], [cx - 0.08, my - 0.0], [cx + 0.08, my + 0.06], [cx + 0.24, my - 0.0], [cx + 0.42, my - 0.14], [cx + 0.2, my - 0.14 - d], [cx - 0.2, my - 0.14 - d]], {ty: my - 0.2 - d, tr: 0.16});
      break;
    }
    case 'dead':
      if (op) hole(ell(cx + 0.06, my - 0.04, 0.12, 0.06 + 0.05 * k, 16), {tongue: false});
      else line(g, [[cx - 0.3, my], [cx + 0.34, my - 0.02]], INK * 1.1);
      break;
    case 'determined': {
      // lopsided clenched-teeth grin: one corner up
      const d = 0.06 * k;
      blob(g, [[cx - 0.42, my + 0.0], [cx + 0.1, my + 0.02], [cx + 0.46, my + 0.16], [cx + 0.42, my - 0.1 - d], [cx + 0.05, my - 0.18 - d], [cx - 0.4, my - 0.12 - d]], WHITE, {shade: false, inkW: INK * 1.1, amp: 0.003});
      line(g, [[cx - 0.38, my - 0.06 - d / 2], [cx + 0.06, my - 0.07 - d / 2], [cx + 0.42, my + 0.03]], INK * 0.6);
      for (const x of [-0.18, 0.06, 0.28]) line(g, [[cx + x, my - 0.14 - d + 0.02 * x], [cx + x, my + 0.02 + 0.2 * Math.max(0, x)]], INK * 0.45);
      line(g, [[cx + 0.5, my + 0.26], [cx + 0.56, my + 0.1]], INK * 0.7, mix(L.skin, INKC, 0.5));
      break;
    }
    case 'screaming': {
      const w = 0.5 + 0.08 * k, d = 0.62 + 0.18 * k;
      hole([[cx - w, my + 0.18], [cx, my + 0.26], [cx + w, my + 0.18], [cx + w * 0.8, my - d * 0.6], [cx + w * 0.35, my - d], [cx - w * 0.35, my - d], [cx - w * 0.8, my - d * 0.6]], {teeth: my + 0.1, ty: my - d + 0.05, tr: 0.3});
      dot(g, cx, my + 0.04, 0.07, '#d8505c'); // uvula
      break;
    }
    case 'sweating':
      blob(g, [[cx - 0.4, my + 0.02], [cx + 0.4, my + 0.06], [cx + 0.38, my - 0.14 - 0.06 * k], [cx - 0.38, my - 0.16 - 0.06 * k]], WHITE, {shade: false, inkW: INK * 1.05, amp: 0.004});
      line(g, [[cx - 0.36, my - 0.06], [cx - 0.24, my - 0.0], [cx - 0.12, my - 0.08], [cx, my - 0.02], [cx + 0.12, my - 0.08], [cx + 0.24, my - 0.02], [cx + 0.36, my - 0.08]], INK * 0.65);
      break;
    default:
      if (op) hole(ell(cx, my - 0.06, 0.2 + 0.04 * k, 0.1 + 0.1 * k, 20), {ty: my - 0.18 - 0.08 * k, tr: 0.13});
      else line(g, [[cx - 0.26, my + 0.02], [cx, my - 0.04], [cx + 0.26, my + 0.02]], INK * 1.15);
  }
  if (L.moustache) blob(g, [[cx - 0.5, my + 0.08], [cx - 0.2, my + 0.3], [cx, my + 0.22], [cx + 0.2, my + 0.3], [cx + 0.5, my + 0.08], [cx + 0.2, my + 0.14], [cx, my + 0.1], [cx - 0.2, my + 0.14]], L.moustache, {shade: false, inkW: INK * 0.8});
  if (L.lips && ['neutral', 'smug', 'dead', 'determined'].includes(m) && !op) {
    /* the line mouths stay ink; lipstick shows on open mouths' rim */
  }
  // ---- sweat drops (sweating, also a single one on shocked)
  const drop = (x, y, r) => blob(g, [[x, y + r * 1.9], [x + r, y], [x + r * 0.7, y - r * 0.7], [x, y - r], [x - r * 0.7, y - r * 0.7], [x - r, y]], '#bfe6ff', {shade: false, inkW: INK * 0.7, after: g2 => dot(g2, x - r * 0.3, y + r * 0.1, r * 0.3, '#ffffff')});
  if (m === 'sweating') {
    drop(cx + 0.98, cy + 0.6, 0.16);
    drop(cx - 1.02, cy + 0.35, 0.12);
    drop(cx + 0.7, cy + 0.98, 0.1);
  }
  if (m === 'shocked') drop(cx + 1.0, cy + 0.55, 0.13);
}

// ---------------------------------------------------------------- torso / arms / legs
function drawTorso(g, L, seed) {
  const T = L.top, b = 1; // shape: rounded, slightly wider at the bottom
  const w0 = 1.05, w1 = 0.86, y0 = 1.32, y1 = 3.62;
  const hunch = L.hunch ? 0.12 : 0;
  const pts = [[-w0, y0 + 0.12], [-w0 + 0.12, y0], [w0 - 0.12, y0], [w0, y0 + 0.12], [w0 - 0.02, y0 + 1.1], [w1, y1 - 0.35], [w1 - 0.28, y1 - hunch], [-w1 + 0.28, y1 - hunch], [-w1, y1 - 0.35], [-w0 + 0.02, y0 + 1.1]];
  const st = L.topStyle;
  blob(g, pts, T, {
    seed,
    rim: true,
    after: g2 => {
      if (st === 'sweater') {
        // zigzag band + dots, ribbed hem
        const yb = 2.55;
        g2.fillStyle = L.accent || PAPER;
        g2.fillRect(-1.2, yb - 0.24, 2.4, 0.48);
        const zz = [];
        for (let i = 0; i <= 12; i++) zz.push([-1.2 + i * 0.2, yb + (i % 2 ? 0.14 : -0.14)]);
        line(g2, zz, 0.09, L.accent2 || '#2e7d4f', seed, 0.004);
        for (let i = 0; i < 6; i++) dot(g2, -1.0 + i * 0.4, yb + 0.42, 0.055, L.accent || PAPER);
        for (let i = 0; i < 6; i++) dot(g2, -0.8 + i * 0.4, yb - 0.42, 0.055, L.accent || PAPER);
        g2.fillStyle = shadeOf(T);
        g2.fillRect(-1.2, y0 - 0.1, 2.4, 0.34);
        for (let x = -1.0; x <= 1.0; x += 0.16) line(g2, [[x, y0], [x, y0 + 0.22]], 0.025, mix(T, INKC, 0.45));
      } else if (st === 'cardigan') {
        g2.fillStyle = L.inner || PAPER;
        g2.beginPath();
        g2.moveTo(-0.22, y0 - 0.1);
        g2.lineTo(-0.3, y1);
        g2.lineTo(0.3, y1);
        g2.lineTo(0.22, y0 - 0.1);
        g2.fill();
        line(g2, [[-0.24, y0], [-0.32, y1]], 0.04, mix(T, INKC, 0.5), seed);
        line(g2, [[0.24, y0], [0.32, y1]], 0.04, mix(T, INKC, 0.5), seed + 1);
        for (let i = 0; i < 3; i++) dot(g2, 0.36, 1.75 + i * 0.5, 0.07, mix(T, INKC, 0.55));
        for (const s of [-1, 1]) blob(g2, rr(s * 0.55 - 0.24, 1.55, s * 0.55 + 0.24, 1.98, 0.06), shadeOf(T), {shade: false, inkW: 0.03, seed: seed + s});
      } else if (st === 'hoodie') {
        blob(g2, [[-0.62, 1.55], [0.62, 1.55], [0.48, 2.2], [-0.48, 2.2]], shadeOf(T), {shade: false, inkW: 0.035, seed});
        for (const s of [-1, 1]) line(g2, [[s * 0.2, y1 - 0.15], [s * 0.24, y1 - 0.85]], 0.05, PAPER, seed + s);
        for (const s of [-1, 1]) dot(g2, s * 0.24, y1 - 0.88, 0.06, PAPER);
      } else if (st === 'puffer') {
        for (let y = y0 + 0.45; y < y1 - 0.1; y += 0.5) line(g2, [[-1.1, y], [-0.4, y - 0.05], [0.4, y - 0.05], [1.1, y]], 0.035, shadeOf(T), seed + y);
        line(g2, [[0.0, y0], [0.0, y1]], 0.05, mix(T, INKC, 0.5), seed);
        blob(g2, rr(-0.7, y1 - 0.38, 0.7, y1 + 0.2, 0.18), lightOf(T), {shade: false, inkW: 0.04, seed});
      } else if (st === 'tee') {
        blob(g2, ell(0, y1 - 0.05, 0.42, 0.22, 20), L.skin, {shade: false, inkW: 0.035});
      }
    }
  });
}
function drawArm(g, L, seed) {
  const sl = L.top, w = 0.24;
  // sleeve (shoulder cap down to the wrist), cuff, mitten hand
  blob(g, [[-w - 0.06, 0.12], [-0.05, 0.26], [w + 0.06, 0.12], [w + 0.02, -1.25], [w * 0.9, -1.42], [-w * 0.9, -1.42], [-w - 0.02, -1.25]], sl, {seed, rim: true, shadeOff: [-0.1, 0.05]});
  blob(g, rr(-w - 0.03, -1.5, w + 0.03, -1.3, 0.06), L.topStyle === 'sweater' ? shadeOf(sl) : mix(sl, '#000', 0.1), {seed: seed + 1, shade: false, inkW: INK * 0.8});
  blob(g, ell(0, -1.68, 0.24, 0.26, 20), L.skin, {seed: seed + 2, rim: true, shadeOff: [-0.06, 0.05]});
  line(g, [[0.17, -1.6], [0.26, -1.52]], INK * 0.7, INKC, seed); // thumb hint
}
function drawLeg(g, L, seed) {
  const w = 0.27;
  blob(g, [[-w - 0.03, 0.2], [w + 0.03, 0.2], [w, -1.3], [-w, -1.3]], L.pants, {seed, rim: true, shadeOff: [-0.1, 0.03]});
  // shoe: rounded, toe toward +x
  blob(g, [[-0.32, -1.25], [0.18, -1.22], [0.62, -1.36], [0.72, -1.52], [0.6, -1.62], [-0.3, -1.62], [-0.38, -1.5]], L.shoes, {seed: seed + 1, rim: true, shadeOff: [-0.06, 0.05]});
  line(g, [[-0.3, -1.52], [0.66, -1.52]], 0.05, lightOf(L.shoes), seed + 2);
}

// ---------------------------------------------------------------- registry (the kit resets + billboards these)
const ALL = [];
let NEXT = 1;
export const CUTOUTS = ALL;

function planeMesh(rect, tex, z, order) {
  const [x0, y0, x1, y1] = rect;
  const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
  geo.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
  const mat = new THREE.MeshBasicMaterial({map: tex, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false, alphaToCoverage: true});
  mat.userData.noToon = true;
  const m = new THREE.Mesh(geo, mat);
  m.position.z = z;
  m.renderOrder = order;
  m.userData.cutout = true;
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

/**
 * makeCutout(look, opts) -> THREE.Group (a cutout character). look = a name from CUTOUT_LOOKS or an object of look fields
 * (merged over opts.base or 'dad'). opts: {boil: true (3 hand-drawn line variants, swapped ~8x/s), shadow: true, seed}
 * Not added to a scene: cutoutCast(E).make() adds it and hooks it into the frame loop.
 */
export function makeCutout(look = 'dad', opts = {}) {
  const base = typeof look === 'string' ? CUTOUT_LOOKS[look] : CUTOUT_LOOKS[opts.base || look.base || 'dad'];
  if (!base) throw new Error('makeCutout: unknown look ' + look + ' (' + Object.keys(CUTOUT_LOOKS).join(', ') + ')');
  const L = {...base, ...(typeof look === 'object' ? look : {}), ...(opts.look || {})};
  for (const k of ['skin', 'hair', 'top', 'inner', 'accent', 'accent2', 'pants', 'shoes', 'hatColor', 'moustache', 'earrings', 'lips']) if (L[k] != null) L[k] = css(L[k]);
  const id = NEXT++;
  const seed = opts.seed ?? id * 7.3;
  const nb = opts.boil === false ? 1 : 3;
  const mk = (rect, draw) => Array.from({length: nb}, (_, v) => canvasFor(rect, PPU, g => draw(g, L, seed + v * 11.1)));
  const TX = {
    head: mk(R_HEAD, drawHead),
    torso: mk(R_TORSO, drawTorso),
    arm: mk(R_ARM, drawArm),
    arm2: mk(R_ARM, (g, L2, s) => drawArm(g, L2, s + 4)),
    leg: mk(R_LEG, drawLeg),
    leg2: mk(R_LEG, (g, L2, s) => drawLeg(g, L2, s + 4))
  };
  const faceCache = new Map();
  const faceTex = st => {
    const k = [st.mood, st.open, st.blink ? 1 : 0, st.lx, st.ly].join('|');
    let t = faceCache.get(k);
    if (!t) {
      t = canvasFor(R_HEAD, PPU * 0.8, g => drawFace(g, L, st));
      faceCache.set(k, t);
    }
    return t;
  };

  const c = new THREE.Group();
  c.name = opts.name || (typeof look === 'string' ? look : L.name || 'cutout');
  c.isCutout = true;
  c.look = L;
  c.g = c; // engine-character handle: E.put/E.fr use c.g
  c.bb = new THREE.Group(); // billboard (yaw to camera)
  c.add(c.bb);
  c.flip = new THREE.Group(); // mirrored when facing screen-left
  c.bb.add(c.flip);
  c.root = new THREE.Group();
  c.flip.add(c.root);
  const hs = L.headScale || 1;
  // legs (behind the torso)
  c.RL = new THREE.Group();
  c.LL = new THREE.Group();
  c.RL.position.set(0.42, 1.55, 0);
  c.LL.position.set(-0.42, 1.55, 0);
  c.root.add(c.RL, c.LL);
  const legR = planeMesh(R_LEG, TX.leg[0], -0.05, 1),
    legL = planeMesh(R_LEG, TX.leg2[0], -0.1, 0);
  c.RL.add(legR);
  c.LL.add(legL);
  // torso
  const torso = planeMesh(R_TORSO, TX.torso[0], 0, 2);
  c.torso = new THREE.Group();
  c.root.add(c.torso);
  c.torso.add(torso);
  c.torso.scale.x = L.build || 1;
  // arms: RA = front arm (screen side the character faces; drawn over the body), LA = back arm (behind)
  const sx = 0.86 * (L.build || 1);
  c.RA = new THREE.Group();
  c.LA = new THREE.Group();
  c.RA.position.set(sx, 3.3, 0);
  c.LA.position.set(-sx, 3.3, 0);
  c.root.add(c.RA, c.LA);
  const armF = planeMesh(R_ARM, TX.arm[0], 0.2, 6),
    armB = planeMesh(R_ARM, TX.arm2[0], -0.15, 0);
  c.RA.add(armF);
  c.LA.add(armB);
  // head (pivot at the neck) + face plane
  c.headPivot = new THREE.Group();
  c.headPivot.position.set(0, 3.5, 0);
  c.root.add(c.headPivot);
  c.headGroup = new THREE.Group();
  c.headGroup.position.set(0, 1.05 * hs, 0);
  c.headPivot.add(c.headGroup);
  const headM = planeMesh(R_HEAD, TX.head[0], 0.1, 3),
    faceM = planeMesh(R_HEAD, faceTex({mood: 'neutral', open: 0, blink: false, lx: 0, ly: 0}), 0.13, 4);
  for (const m of [headM, faceM]) {
    m.position.y = -1.05;
    c.headGroup.add(m);
  }
  c.headGroup.scale.setScalar(hs);
  // the face sits a touch lower on big-headed looks so the eyes stay mid-head
  c.parts = {legR, legL, torso, armF, armB, head: headM, face: faceM};
  // ground shadow (not billboarded)
  if (opts.shadow !== false) {
    const sh = new THREE.Mesh(
      new THREE.CircleGeometry(1.25, 28),
      new THREE.MeshBasicMaterial({color: 0x120c18, transparent: true, opacity: 0.32, depthWrite: false})
    );
    sh.rotation.x = -PI / 2;
    sh.position.y = 0.03;
    sh.scale.set(1.15, 0.55, 1);
    sh.renderOrder = -1;
    c.add(sh);
    c.shadowBlob = sh;
  }
  c.baseScale = L.scale || 1;
  c.scale.setScalar(c.baseScale);
  c.visible = false;
  const phase = (id * 0.731) % 1;

  // ---- per-frame state
  const S = {mood: 'neutral', open: 0, blink: null, lx: 0, ly: 0, side: 0};
  c.state = S;
  c.reset = () => {
    c.visible = false;
    c.position.set(0, 0, 0);
    c.rotation.set(0, 0, 0);
    c.scale.setScalar(c.baseScale);
    c.root.position.set(0, 0, 0);
    c.root.rotation.set(0, 0, 0);
    c.root.scale.set(1, 1, 1);
    c.torso.scale.set(L.build || 1, 1, 1);
    for (const l of [c.RA, c.LA, c.RL, c.LL]) l.rotation.set(0, 0, 0);
    c.RA.rotation.z = 0.12;
    c.LA.rotation.z = -0.12;
    c.headPivot.rotation.set(0, 0, L.hunch ? -0.04 : 0);
    c.headPivot.position.set(L.hunch ? 0.12 : 0, 3.5 - (L.hunch ? 0.1 : 0), 0);
    if (L.hunch) c.root.rotation.z = -0.05;
    S.mood = 'neutral';
    S.open = 0;
    S.blink = null;
    S.lx = S.ly = 0;
    S.side = 0;
    for (const m of Object.values(c.parts)) m.material.color.setRGB(1, 1, 1);
  };
  // multiply every part by a colour (night/indoor light matching); reset to white each frame
  c.tint = col => {
    for (const m of Object.values(c.parts)) m.material.color.set(col);
    return c;
  };
  // ---- faces
  c.setFace = m => {
    m = MOOD_ALIAS[m] || m;
    if (!CUTOUT_MOODS.includes(m)) console.warn('cutout: unknown mood ' + m);
    S.mood = m;
    return c;
  };
  c.talk = (t, amt = 1) => {
    if (t == null || t < 0) return c;
    const k = Math.floor(t * 7.5);
    const h = Math.abs(Math.sin(k * 12.9898 + id * 78.233) * 43758.5453) % 1;
    S.open = h < 0.28 ? 0 : h < 0.7 || amt < 1 ? 1 : 2;
    return c;
  };
  c.mouth = o => ((S.open = o), c);
  c.blink = on => ((S.blink = on), c);
  c.lookAt = (x = 0, y = 0) => {
    S.lx = Math.max(-1, Math.min(1, Math.round(x * 2) / 2));
    S.ly = Math.max(-1, Math.min(1, Math.round(y * 2) / 2));
    return c;
  };
  // side: +1 = faces screen-right, -1 = screen-left, 0 = auto from its yaw vs the camera
  c.face = side => ((S.side = side), c);
  // ---- poses (all in the puppet plane; +x = the way it faces)
  c.idle = (T = 0, ph = phase * 6) => {
    c.root.position.y = Math.sin(T * 2.2 + ph) * 0.05;
    c.torso.scale.y = 1 + Math.sin(T * 2.2 + ph) * 0.012;
    c.headPivot.rotation.z += Math.sin(T * 1.1 + ph) * 0.035;
    c.RA.rotation.z = 0.12 + Math.sin(T * 2.2 + ph) * 0.03;
    c.LA.rotation.z = -0.12 - Math.sin(T * 2.2 + ph) * 0.03;
    return c;
  };
  c.walk = (T = 0, speed = 1, amp = 1) => {
    const w = T * 9 * speed + phase * 6, s = Math.sin(w);
    c.RL.rotation.z = 0.42 * s * amp;
    c.LL.rotation.z = -0.42 * s * amp;
    c.RA.rotation.z = -0.45 * s * amp + 0.08;
    c.LA.rotation.z = 0.45 * s * amp - 0.08;
    c.root.position.y = Math.abs(Math.cos(w)) * 0.2 * amp; // paper-puppet hop
    c.root.rotation.z = -0.05 * amp + Math.sin(2 * w) * 0.02;
    c.headPivot.rotation.z += Math.sin(2 * w + 0.6) * 0.04;
    return c;
  };
  c.run = (T = 0) => {
    c.walk(T, 1.7, 1.35);
    c.root.rotation.z -= 0.1;
    c.RA.rotation.z *= 1.6;
    c.LA.rotation.z *= 1.6;
    return c;
  };
  // how: 'fwd' (default) | 'up' | 'down' | 'cam' (fore-shortened toward the lens) | angle in rad (0 = down, PI/2 = forward)
  c.point = (how = 'fwd') => {
    const a = typeof how === 'number' ? how : {fwd: 1.5, up: 2.35, down: 0.75, cam: 1.15}[how] ?? 1.5;
    c.RA.rotation.z = a;
    if (how === 'cam') c.RA.scale.y = 0.72;
    c.headPivot.rotation.z += 0.04;
    return c;
  };
  c.armsUp = (T = 0, amt = 1) => {
    c.RA.rotation.z = (2.75 + Math.sin(T * 14) * 0.12) * amt;
    c.LA.rotation.z = -(2.75 + Math.sin(T * 14 + 1.3) * 0.12) * amt;
    c.root.position.y = Math.abs(Math.sin(T * 7)) * 0.12 * amt;
    return c;
  };
  c.wave = (T = 0) => {
    c.RA.rotation.z = 2.5 + Math.sin(T * 12) * 0.35;
    return c;
  };
  c.slump = (amt = 1) => {
    c.RA.rotation.z = 0.02;
    c.LA.rotation.z = -0.02;
    c.RA.position.y = c.LA.position.y = 3.3 - 0.18 * amt;
    c.root.position.y = -0.12 * amt;
    c.torso.scale.y = 1 - 0.07 * amt;
    c.headPivot.position.y = 3.5 - 0.3 * amt;
    c.headPivot.rotation.z += -0.2 * amt;
    return c;
  };
  c.shrug = () => {
    c.RA.rotation.z = 0.95;
    c.LA.rotation.z = -0.95;
    c.headPivot.rotation.z += 0.12;
    return c;
  };
  c.cross = () => {
    c.RA.rotation.z = 0.6;
    c.LA.rotation.z = -0.25;
    return c;
  };
  const resetArmY = () => (c.RA.position.y = c.LA.position.y = 3.3, c.RA.scale.y = 1);
  const reset0 = c.reset;
  c.reset = () => (reset0(), resetArmY());

  // ---- per-frame finalise: textures (face, boil) + billboard toward `camera`
  const _cp = new THREE.Vector3(), _wp = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
  c.frame = (camera, T = 0) => {
    if (!c.visible) return;
    const blink = S.blink ?? ((T + phase * 3.4) % 3.4) < 0.11;
    c.parts.face.material.map = faceTex({...S, blink});
    const v = nb > 1 ? Math.floor((T + phase) * 8) % nb : 0;
    const p = c.parts;
    p.head.material.map = TX.head[v];
    p.torso.material.map = TX.torso[v];
    p.armF.material.map = TX.arm[v];
    p.armB.material.map = TX.arm2[v];
    p.legR.material.map = TX.leg[v];
    p.legL.material.map = TX.leg2[v];
    // billboard: yaw the bb group so the puppet plane faces the camera (cylindrical: stays upright)
    c.updateMatrixWorld(true);
    camera.getWorldPosition(_cp);
    c.getWorldPosition(_wp);
    c.getWorldQuaternion(_q);
    _e.setFromQuaternion(_q, 'YXZ');
    const yawCam = Math.atan2(_cp.x - _wp.x, _cp.z - _wp.z);
    c.bb.rotation.y = yawCam - _e.y;
    // facing: which screen side does the character's own forward (+z of c) point to?
    let side = S.side;
    if (!side) {
      const fx = Math.sin(_e.y), fz = Math.cos(_e.y);
      const rx = Math.cos(yawCam), rz = -Math.sin(yawCam); // camera right on the ground
      const d = fx * rx + fz * rz;
      side = d < -0.08 ? -1 : 1;
    }
    c.flip.scale.x = side;
    c.updateMatrixWorld(true);
  };
  ALL.push(c);
  return c;
}

/** Billboard + texture-update every visible cutout for this camera (look/cutout.js calls it before its prepass). */
export function frameCutouts(camera, T) {
  for (const c of ALL) if (c.visible && c.parent) c.frame(camera, T);
}

/**
 * cutoutCast(E) -> {make, cast, face, all}. Hooks the cutouts into E's frame: reset (hidden, default pose and face) before every
 * shot via E.run's reset, billboard + face textures right before composer.render. Call before E.run.
 */
export function cutoutCast(E) {
  if (E.__cutoutCast) return E.__cutoutCast;
  const mine = [];
  const run0 = E.run.bind(E);
  E.run = (shots, o = {}) => {
    const r0 = o.reset;
    return run0(shots, {
      ...o,
      reset(T, info) {
        for (const c of mine) c.reset();
        if (r0) r0(T, info);
      }
    });
  };
  const render0 = E.composer.render.bind(E.composer);
  E.composer.render = function (dt) {
    for (const c of mine) c.frame(E.camera, E.T);
    return render0(dt);
  };
  const K = {
    all: mine,
    make(look = 'dad', o = {}) {
      const c = makeCutout(look, o);
      E.scene.add(c);
      mine.push(c);
      return c;
    },
    // same signature idea as castOption(E, kind, overrides): CUT.cast('mom', {top: '#7a2a6a', name: 'MOM'})
    cast(kind, o = {}) {
      const {name, boil, shadow, seed, ...look} = o;
      return K.make({...CUTOUT_LOOKS[kind], ...look, base: kind}, {name: name || kind, boil, shadow, seed});
    },
    // E.fr for cutouts: frames on the drawn head (bigger than makeChar's), same sizes + options as E.fr
    fr(c, size = 'med', yaw = 0, o = {}) {
      if (!c.isCutout) return E.fr(c, size, yaw, o);
      const hs = c.look.headScale || 1;
      const top = 3.5 + (1.05 + 1.35) * hs + 0.15; // head top incl. hair, unscaled
      const dy = {xclose: -0.35, close: -0.2, med: 0, full: 0, wide: 0}[size] ?? 0;
      return E.fr(c, size, yaw, {...o, H: top * (size === 'xclose' || size === 'close' ? 1.08 : 1), dy: (o.dy || 0) + dy * c.baseScale});
    },
    tint(col) {
      for (const c of mine) c.tint(col);
    },
    // E.face-compatible: CUT.face(c, 'shock')
    face(c, m) {
      if (c.isCutout) c.setFace(m);
      else E.face(c, m);
    }
  };
  E.__cutoutCast = K;
  return K;
}
