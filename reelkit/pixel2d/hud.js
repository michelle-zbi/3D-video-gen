// reelkit/pixel2d/hud.js — "the reel is a video game" HUD widgets for pixel2d, drawn into the low-res frame.
//
//   import * as HUD from '/reelkit/pixel2d/hud.js';
//   HUD.quest(P, {title: 'SURVIVE DINNER', items: [{txt: 'SIT DOWN', done: true}, {txt: 'PASS THE HAM', done: 0.8}], t: lt});
//   HUD.bar(P, {label: 'PATIENCE', v: 0.18, color: PAL.red[3], from: 0.4, t: lt});
//   HUD.skipButton(P, {t: lt, fill: lt / 2, label: 'SKIP CUTSCENE', key: 'E'});
//   HUD.hotbar(P, {slots: ['gift', 'fork', 'phone', {icon: 'cookie', n: 3}], sel: 2, from: 1, t: lt - 0.5});
//   HUD.prompt(P, {key: 'E', txt: 'SKIP', x: 170, y: 230, t: lt});           // x, y = world px (a character's head)
//   HUD.achievement(P, {title: 'SURVIVED DINNER', sub: '0.4% OF PLAYERS', t: lt - 1});
//   HUD.xp(P, {gain: 50, t: lt, from: 0.3, to: 0.6, lv: 3});
//
// Every widget is a pure function of the times you pass (t = seconds since that widget appeared; negative = hidden),
// so frames render the same in any order (render_fast). Nothing reads the clock; widgets that idle-animate without a t
// (bar shake) use the engine time P.E.T.
//
// Size: HUD art is drawn on a virtual grid of u x u buffer pixels, u = round(buffer width / 160): the default 270x480
// buffer gets u = 2 (a 135x240 grid, 8 screen px per HUD pixel); 180x320 and zoom-2 views get u = 1. So the 5x7 font is
// ~56 px tall at 1080x1920: readable on a phone. Layout defaults keep every widget inside the phone-safe area
// (HUD.safe(P)): left 5%, right 15% (the app's button column; top widgets may use up to 95%), top 12%, and above the
// caption band (P.captionTop, default 1380 of 1920). Pass x, y (grid px) to place a widget yourself.
import {PAL, mix} from './palette.js';
import {text, textW} from './font.js';

const hash = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const cl = k => Math.max(0, Math.min(1, k));
const easeOut = k => 1 - Math.pow(1 - cl(k), 3);
const easeIn = k => Math.pow(cl(k), 3);
const backOut = k => {
  k = cl(k);
  const c1 = 1.9,
    c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};
const popY = t => (t < 0 ? null : t < 0.05 ? 3 : t < 0.1 ? -2 : t < 0.15 ? -1 : 0);

// HUD colours (from the palette): dark navy glass panels, white text, gold accents
export const HC = {
  ink: PAL.ink,
  panel: '#121731',
  edge: PAL.grey[3],
  text: PAL.white,
  dim: PAL.grey[4],
  gold: PAL.gold[3],
  good: PAL.green[4],
  bad: PAL.red[3],
  off: '#3a3f5c',
  trough: '#2a2236'
};

/** painter on the virtual grid: every HUD pixel is a u x u block of buffer pixels (font.js draws through p()) */
function vpainter(ctx, u) {
  const q = {
    ctx,
    u,
    p(x, y, c) {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x) * u, Math.round(y) * u, u, u);
    },
    r(x, y, w, h, c) {
      if (w <= 0 || h <= 0) return;
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x) * u, Math.round(y) * u, Math.round(w) * u, Math.round(h) * u);
    },
    hl(x0, x1, y, c) {
      q.r(Math.min(x0, x1), y, Math.abs(x1 - x0) + 1, 1, c);
    },
    vl(x, y0, y1, c) {
      q.r(x, Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1, c);
    },
    alpha(a, fn) {
      const o = ctx.globalAlpha;
      ctx.globalAlpha = a;
      fn();
      ctx.globalAlpha = o;
    }
  };
  return q;
}

/** the HUD grid + safe area for a buffer. All values in HUD grid px. */
function frame(P, B) {
  const u = Math.max(1, Math.round(B.w / 160));
  const VW = Math.floor(B.w / u),
    VH = Math.floor(B.h / u);
  return {
    u,
    VW,
    VH,
    x0: Math.round(VW * 0.05),
    x1: Math.round(VW * 0.85), // bottom half: the app's like/comment column sits right of this
    x1Top: Math.round(VW * 0.95), // top widgets may run wider
    y0: Math.round(VH * 0.12),
    y1: Math.floor((VH * (P.captionTop ?? 1380)) / 1920) - 3 // last row above the captions
  };
}

/** safe area in HUD grid px for the current view (call inside a shot, after P.view) */
export function safe(P) {
  const z = P.hudZoom || P.frame?.zoom || 1;
  return frame(P, {w: P.W / z, h: P.H / z});
}

function queue(P, fn) {
  P.draw((g, toS, B) => {
    const F = frame(P, B);
    const q = vpainter(g.ctx, F.u);
    const toV = (x, y) => {
      const [bx, by] = toS(x, y);
      return [Math.round(bx / F.u), Math.round(by / F.u)];
    };
    fn(q, F, toV, g);
  }, {ui: true, hud: true});
}

// ---------------------------------------------------------------- shared bits
/** text with a 1-px outline all round (for text floating over the world) */
function otext(q, s, x, y, col, ol = HC.ink) {
  for (const [a, b] of [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
    [0, 2],
    [-1, 2],
    [1, 2]
  ])
    text(q, s, x + a, y + b, ol);
  return text(q, s, x, y, col);
}
/** dark glass panel: ink rim (rounded corners), light inner edge, translucent fill */
function panel(q, x, y, w, h, {edge = HC.edge, fill = HC.panel, a = 0.88} = {}) {
  q.alpha(a, () => q.r(x + 1, y + 1, w - 2, h - 2, fill));
  q.hl(x + 1, x + w - 2, y, HC.ink);
  q.hl(x + 1, x + w - 2, y + h - 1, HC.ink);
  q.vl(x, y + 1, y + h - 2, HC.ink);
  q.vl(x + w - 1, y + 1, y + h - 2, HC.ink);
  q.hl(x + 2, x + w - 3, y + 1, edge);
  q.vl(x + 1, y + 2, y + h - 3, edge);
  q.vl(x + w - 2, y + 2, y + h - 3, mix(edge, HC.ink, 0.45));
  q.hl(x + 2, x + w - 3, y + h - 2, mix(edge, HC.ink, 0.45));
  q.p(x + 1, y + 1, HC.ink);
  q.p(x + w - 2, y + 1, HC.ink);
  q.p(x + 1, y + h - 2, HC.ink);
  q.p(x + w - 2, y + h - 2, HC.ink);
}
/** keyboard keycap with a letter (w = keyW(key), h = 13; pressed: the face drops 2 px onto its side). Returns w. */
export const keyW = key => Math.max(11, textW(key) + 6);
export function keycap(q, key, x, y, {pressed = false, col = PAL.white, side = PAL.grey[3]} = {}) {
  const tw = textW(key),
    w = keyW(key);
  const top = pressed ? y + 2 : y;
  q.r(x + 1, top, w - 2, y + 13 - top, HC.ink);
  q.r(x, top + 1, w, y + 11 - top, HC.ink);
  q.r(x + 1, top + 1, w - 2, 9, pressed ? PAL.grey[4] : col);
  if (!pressed) q.r(x + 1, top + 10, w - 2, 2, side);
  q.hl(x + 2, x + w - 3, top + 1, PAL.white);
  text(q, key, x + Math.floor((w - tw) / 2), top + 2, HC.ink);
  return w;
}
function wrap(s, maxW) {
  const out = [];
  let cur = '';
  for (const w of String(s).toUpperCase().split(/\s+/)) {
    const t = cur ? cur + ' ' + w : w;
    if (textW(t) > maxW && cur) {
      out.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) out.push(cur);
  return out;
}
/** pixel ring: band between radius rIn and rOut around (cx, cy); the first `fill` of it (clockwise from 12 o'clock) is `on` */
function ring(q, cx, cy, rOut, rIn, fill, on, off) {
  for (let j = Math.floor(cy - rOut); j <= Math.ceil(cy + rOut); j++)
    for (let i = Math.floor(cx - rOut); i <= Math.ceil(cx + rOut); i++) {
      const dx = i + 0.5 - cx,
        dy = j + 0.5 - cy,
        d = Math.hypot(dx, dy);
      if (d > rOut || d <= rIn) continue;
      let a = Math.atan2(dx, -dy) / (Math.PI * 2);
      if (a < 0) a += 1;
      q.p(i, j, a < fill ? on : off);
    }
}
function disc(q, cx, cy, r, c) {
  for (let j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++)
    for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) <= r) q.p(i, j, c);
}
function sparkles(q, cx, cy, k, n = 8, cols = [PAL.white, PAL.gold[4]]) {
  // k 0..1: a ring of plus-shaped glints flying out
  if (k < 0 || k > 1) return;
  const d = 3 + Math.round(k * 12);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const x = Math.round(cx + Math.cos(a) * d),
      y = Math.round(cy + Math.sin(a) * d * 0.8);
    const c = cols[i % cols.length];
    q.p(x, y, c);
    if (k < 0.6) (q.p(x - 1, y, c), q.p(x + 1, y, c), q.p(x, y - 1, c), q.p(x, y + 1, c));
  }
}

// ---------------------------------------------------------------- icons (12x12, original, code-drawn)
const K = {
  o: PAL.ink,
  w: PAL.white,
  W: PAL.grey[4],
  k: PAL.grey[1],
  K: PAL.grey[2],
  r: PAL.red[3],
  R: PAL.red[2],
  y: PAL.gold[3],
  Y: PAL.gold[2],
  g: PAL.green[3],
  G: PAL.green[2],
  b: PAL.blue[3],
  B: PAL.blue[4],
  n: PAL.wood[3],
  N: PAL.wood[1],
  c: PAL.woodLight[3],
  C: PAL.woodLight[2],
  p: PAL.pink[3]
};
const GRID = {
  gift: [
    '..oo....oo..',
    '.oyyo..oyyo.',
    '..oyyooyyo..',
    'oooooooooooo',
    'orrrryyrrrro',
    'oRRRRyyRRRRo',
    'oooooooooooo',
    '.orrryyrrro.',
    '.orrryyrrro.',
    '.orrryyrrro.',
    '.oRRRyyRRRo.',
    '.oooooooooo.'
  ],
  battery: [
    '....oooo....',
    '....oyyo....',
    '..oooooooo..',
    '..oyyyyyYo..',
    '..oyywyyYo..',
    '..oywwwyYo..',
    '..oyywyyYo..',
    '..oKKKKKko..',
    '..oKwwwKko..',
    '..oKKKKKko..',
    '..okkkkkko..',
    '..oooooooo..'
  ],
  phone: [
    '...oooooo...',
    '..okkkkkko..',
    '..okBbbbko..',
    '..okbBbbko..',
    '..okbbBbko..',
    '..okbbbBko..',
    '..okbbbbko..',
    '..okbbbbko..',
    '..okkkkkko..',
    '..okkwwkko..',
    '..okkkkkko..',
    '...oooooo...'
  ],
  remote: [
    '....oooo....',
    '...okkkko...',
    '...okrrko...',
    '...okkkko...',
    '...owkwko...',
    '...okkkko...',
    '...owkwko...',
    '...okkkko...',
    '...okbbko...',
    '...okkkko...',
    '...okkkko...',
    '....oooo....'
  ],
  fork: [
    '..o.o.o.o...',
    '..owowowo...',
    '..owowowo...',
    '..owowowo...',
    '..owwwwwo...',
    '...oWwWo....',
    '....owo.....',
    '....owo.....',
    '....owo.....',
    '....oWo.....',
    '....oWo.....',
    '.....o......'
  ],
  key: [
    '.oooo.......',
    'oyyyyo......',
    'oyooyo......',
    'oyooyo......',
    'oyyyyo......',
    '.oyyooooooo.',
    '..oyyyyyyyyo',
    '...ooooyoyo.',
    '.......oyo..',
    '........o...',
    '............',
    '............'
  ],
  cane: [
    '...oooo.....',
    '..owrrwo....',
    '.orwoooro...',
    '.owo..owo...',
    '.oo...oro...',
    '......owo...',
    '......oro...',
    '......owo...',
    '......oro...',
    '......owo...',
    '......oro...',
    '.......o....'
  ],
  bulb: [
    '....oooo....',
    '....oWWo....',
    '...oooooo...',
    '...orrrro...',
    '..orwrrrro..',
    '..orwrrrro..',
    '..orrrrrRo..',
    '..orrrrrRo..',
    '...orrrRo...',
    '...oRRRRo...',
    '....oRRo....',
    '.....oo.....'
  ],
  mug: [
    '...w..w.....',
    '....w..w....',
    '...w..w.....',
    '.oooooooo...',
    '.onnnnnno...',
    '.orrrrrrooo.',
    '.orwwwwro.o.',
    '.orrrrrro.o.',
    '.orwwwwrooo.',
    '.orrrrrro...',
    '.oRRRRRRo...',
    '..oooooo....'
  ]};
// shape icons: fill an implicit shape, outline it in ink
const SHAPE = {
  heart: [(x, y) => {
    const X = (x - 6) / 5.2,
      Y = (6.4 - y) / 5.2;
    return Math.pow(X * X + Y * Y - 0.6, 3) - X * X * Y * Y * Y * 0.9 <= 0;
  }, (i, j) => (i < 5 && j < 4 ? PAL.red[4] : j > 7 ? PAL.red[2] : PAL.red[3])],
  coin: [(x, y) => Math.hypot(x - 6, y - 6) <= 5.2, (i, j) => {
    const d = Math.hypot(i + 0.5 - 6, j + 0.5 - 6);
    if (d > 4) return PAL.gold[2];
    if (i >= 5 && i <= 6 && j >= 3 && j <= 8) return PAL.gold[1];
    return i + j < 9 ? PAL.gold[4] : PAL.gold[3];
  }],
  cookie: [(x, y) => Math.hypot(x - 6, y - 6) <= 5.4, (i, j) => {
    if ([[4, 4], [7, 3], [3, 7], [7, 7], [5, 9], [9, 5]].some(([a, b]) => a === i && b === j)) return PAL.wood[1];
    return i + j < 8 ? PAL.woodLight[3] : PAL.woodLight[2];
  }],
  star: [(x, y) => {
    const dx = x - 6,
      dy = y - 6.4;
    const a = Math.atan2(dx, -dy),
      seg = (Math.PI * 2) / 5;
    let m = (((a % seg) + seg) % seg) / seg;
    m = Math.abs(m - 0.5) * 2; // 1 at a point, 0 between
    return Math.hypot(dx, dy) <= 2.6 + 3.4 * Math.pow(m, 1.6);
  }, (i, j) => (i < 6 && j < 6 ? PAL.gold[4] : PAL.gold[3])]
};
export const ICONS = Object.keys(GRID).concat(Object.keys(SHAPE));
/** draw a built-in icon (name) into a 12x12 cell at (x, y) on the HUD grid */
export function icon(q, name, x, y) {
  if (GRID[name]) {
    GRID[name].forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = K[row[i]];
        if (c) q.p(x + i, y + j, c);
      }
    });
    return true;
  }
  const S = SHAPE[name];
  if (!S) return false;
  const [inside, col] = S;
  const m = [];
  for (let j = -1; j <= 12; j++) for (let i = -1; i <= 12; i++) m[(j + 1) * 14 + i + 1] = i >= 0 && j >= 0 && i < 12 && j < 12 && inside(i + 0.5, j + 0.5);
  const at = (i, j) => (i < -1 || j < -1 || i > 12 || j > 12 ? false : m[(j + 1) * 14 + i + 1]);
  for (let j = -1; j <= 12; j++)
    for (let i = -1; i <= 12; i++) {
      if (at(i, j)) q.p(x + i, y + j, col(i, j));
      else if (at(i + 1, j) || at(i - 1, j) || at(i, j + 1) || at(i, j - 1)) q.p(x + i, y + j, HC.ink);
    }
  return true;
}
function drawIcon(q, F, s, x, y, size, g) {
  // s: name | fn(q, x, y, size) | pixel2d sprite {c, w, h} | {icon, n, label}
  if (!s) return;
  const ic = s.icon ?? s;
  if (typeof ic === 'string') icon(q, ic, x + Math.floor((size - 12) / 2), y + Math.floor((size - 12) / 2));
  else if (typeof ic === 'function') ic(q, x, y, size);
  else if (ic && ic.c) {
    // a pixel2d sprite: drawn at its own (buffer) pixel size, centred in the slot
    const u = F.u;
    g.ctx.drawImage(ic.c, Math.round(((x + size / 2) * u) - ic.w / 2), Math.round(((y + size / 2) * u) - ic.h / 2));
  }
  if (s.n != null) {
    const ns = String(s.n);
    otext(q, ns, x + size - textW(ns) - 1, y + size - 8, PAL.white);
  }
}

// ---------------------------------------------------------------- widgets
/** "SKIP CUTSCENE" button: keycap inside a ring that fills clockwise as fill goes 0..1.
 *  o: {t, fill, label, key, sub: 'HOLD', x, y, deny: seconds since a refused skip (red ring + shake), denyLabel,
 *      done: seconds since fill completed (gold flash), dur} */
export function skipButton(P, o = {}) {
  queue(P, (q, F) => {
    const t = o.t ?? 1;
    if (t < 0 || (o.dur && t > o.dur)) return;
    const fill = cl(o.fill ?? 0),
      key = o.key ?? 'E',
      deny = typeof o.deny === 'number' ? o.deny : o.deny ? 9 : -1;
    const label = (deny >= 0 && o.denyLabel) || o.label || 'SKIP CUTSCENE';
    const sub = deny >= 0 ? o.denySub ?? 'LOCKED' : o.sub ?? 'HOLD';
    const D = 25,
      tw = Math.max(textW(label), sub ? textW(sub) : 0);
    const w = D + 4 + tw + 6;
    let x = o.x ?? F.x1 - w,
      y = o.y ?? F.y1 - D;
    x += Math.round((1 - backOut(t / 0.3)) * (F.VW - x + 4));
    if (deny >= 0 && deny < 0.5) x += [3, -3, 2, -2, 1, -1, 0][Math.floor(deny * 24) % 7];
    // label panel, tucked behind the ring
    panel(q, x + 11, y + 2, w - 11, D - 4, {edge: deny >= 0 ? HC.bad : HC.edge});
    if (sub) text(q, sub, x + D + 3, y + 5, deny >= 0 ? PAL.red[4] : HC.gold, {shadow: HC.ink});
    text(q, label, x + D + 3, y + (sub ? 14 : 9), PAL.white, {shadow: HC.ink});
    // ring
    const cx = x + D / 2,
      cy = y + D / 2;
    disc(q, cx, cy, D / 2, HC.ink);
    const done = o.done ?? (fill >= 1 ? 9 : -1);
    let on = PAL.white;
    if (fill >= 1) on = done < 0.6 && Math.floor(done * 10) % 2 === 0 ? PAL.white : HC.gold;
    if (deny >= 0) on = HC.bad;
    ring(q, cx, cy, D / 2 - 1, D / 2 - 5, deny >= 0 ? 1 : fill, on, HC.off);
    disc(q, cx, cy, D / 2 - 5, HC.panel);
    const kw = keyW(key);
    keycap(q, key, Math.round(cx - kw / 2), Math.round(cy - 6.5), {pressed: fill > 0 && fill < 1 && deny < 0});
    if (fill >= 1 && done >= 0 && deny < 0) sparkles(q, cx, cy, done / 0.5);
  });
}

/** quest tracker (top-left). items: [{txt, done: true | seconds-into-t when it ticks, fail: seconds}] .
 *  o: {title, items, t, header: 'QUEST', x, y, w} */
export function quest(P, o = {}) {
  queue(P, (q, F) => {
    const t = o.t ?? 1;
    if (t < 0) return;
    const header = o.header ?? 'QUEST';
    const maxW = (o.w ?? F.x1Top - F.x0) - 18;
    const title = wrap(o.title || '', maxW + 10);
    const rows = (o.items || []).map(it => ({it, lines: wrap(it.txt, maxW)}));
    const cw = Math.max(...title.map(l => textW(l)), ...rows.flatMap(r => r.lines.map(l => textW(l) + 10)), 30);
    const w = o.w ?? cw + 10;
    const h = 8 + title.length * 9 + 4 + rows.reduce((s, r) => s + r.lines.length * 9 + 2, 0) + 3;
    let x = o.x ?? F.x0,
      y = o.y ?? F.y0 + 44;
    x -= Math.round((1 - backOut(t / 0.28)) * (x + w + 4));
    panel(q, x, y, w, h);
    // header tab
    const hw = textW(header) + 6;
    q.r(x + 3, y - 7, hw, 12, HC.ink);
    q.r(x + 4, y - 6, hw - 2, 10, HC.gold);
    q.hl(x + 4, x + hw + 1, y - 6, PAL.gold[4]);
    text(q, header, x + 6, y - 5, HC.ink);
    let yy = y + 8;
    title.forEach(l => {
      text(q, l, x + 5, yy, HC.gold, {shadow: HC.ink});
      yy += 9;
    });
    q.hl(x + 4, x + w - 5, yy, HC.off);
    yy += 3;
    for (const {it, lines} of rows) {
      const dt = it.done === true ? 9 : typeof it.done === 'number' ? t - it.done : -1;
      const ft = typeof it.fail === 'number' ? t - it.fail : it.fail ? 9 : -1;
      const bx = x + 5,
        by = yy + (dt >= 0.04 && dt < 0.12 ? -1 : 0);
      // checkbox 7x7
      q.r(bx, by, 7, 7, HC.ink);
      q.r(bx + 1, by + 1, 5, 5, dt >= 0 ? (dt < 0.08 ? PAL.white : PAL.green[2]) : ft >= 0 ? PAL.red[1] : '#20264a');
      q.hl(bx + 1, bx + 5, by + 1, dt >= 0 ? PAL.green[3] : HC.off);
      if (dt >= 0) {
        const pts = [[1, 3], [2, 4], [3, 5], [4, 4], [5, 3], [6, 2], [7, 1], [8, 0]];
        const n = Math.min(pts.length, Math.floor(dt / 0.02) + 1);
        for (let i = 0; i < n; i++) {
          const [a, b] = pts[i];
          q.p(bx + a, by + b + 1, HC.ink);
          q.p(bx + a, by + b, PAL.green[4]);
        }
        sparkles(q, bx + 3, by + 3, dt / 0.35, 6, [PAL.green[4], PAL.white]);
      } else if (ft >= 0) {
        for (let i = 1; i < 6; i++) (q.p(bx + i, by + i, PAL.red[4]), q.p(bx + 6 - i, by + i, PAL.red[4]));
      }
      const col = dt >= 0 ? (dt < 0.15 ? PAL.white : HC.dim) : ft >= 0 ? PAL.red[4] : PAL.white;
      lines.forEach((l, i) => {
        const lx = x + 15,
          ly = yy + i * 9;
        text(q, l, lx, ly, col, {shadow: HC.ink});
        if (dt >= 0) {
          const k = cl((dt - 0.06) / 0.25);
          const lw = Math.round(textW(l) * k);
          if (lw > 0) q.hl(lx - 1, lx + lw, ly + 3, PAL.green[4]);
        }
      });
      yy += lines.length * 9 + 2;
    }
  });
}

/** labelled meter (health / patience). Shakes and blinks when v <= low.
 *  o: {label, v 0..1, color, x, y, w, from (old value: a white chunk drains to v), t (s since the change), low, num, T} */
export function bar(P, o = {}) {
  queue(P, (q, F) => {
    const T = o.T ?? P.E.T,
      v = cl(o.v ?? 1),
      low = o.low ?? 0.25,
      col = o.color || HC.bad;
    const w = o.w ?? 64,
      isLow = v <= low;
    let x = o.x ?? F.x0,
      y = o.y ?? F.y0;
    if (isLow) {
      const amp = v <= low / 2.5 ? 2 : 1,
        f = Math.floor(T * 22);
      x += [0, amp, 0, -amp][f % 4];
      y += [0, 0, 1, 0, -1][f % 5] * (amp > 1 ? 1 : 0);
    }
    const blink = isLow && Math.floor(T * 5) % 2 === 0;
    const label = (o.label ?? 'HEALTH').toUpperCase();
    otext(q, label, x + 1, y, blink ? PAL.red[4] : PAL.white);
    if (o.num != null) otext(q, String(o.num), x + w - textW(String(o.num)) - 1, y, PAL.white);
    const by = y + 10,
      bh = 9,
      iw = w - 2;
    q.r(x + 1, by, w - 2, bh, HC.ink);
    q.r(x, by + 1, w, bh - 2, HC.ink);
    q.r(x + 1, by + 1, iw, bh - 2, HC.trough);
    const fw = Math.round(iw * v);
    // drain chunk: from -> v
    if (o.from != null && o.from > v) {
      const k = (o.t ?? 9) < 0.15 ? 0 : easeOut(((o.t ?? 9) - 0.15) / 0.45);
      const cw = Math.round(iw * (o.from + (v - o.from) * k));
      if (cw > fw) q.r(x + 1 + fw, by + 1, cw - fw, bh - 2, PAL.white);
    }
    const c = blink ? mix(col, PAL.white, 0.45) : col;
    q.r(x + 1, by + 1, fw, bh - 2, c);
    if (fw > 0) {
      q.hl(x + 1, x + fw, by + 1, mix(c, PAL.white, 0.45));
      q.hl(x + 1, x + fw, by + bh - 2, mix(c, HC.ink, 0.35));
    }
    for (let i = 8; i < iw; i += 8) q.vl(x + 1 + i, by + 2, by + bh - 3, i < fw ? mix(c, HC.ink, 0.3) : '#352c44');
  });
}

/** item bar along the bottom with a selection frame that slides from `from` to `sel` over 0.18 s after t = 0.
 *  slots: [name | fn(q, x, y, size) | pixel2d sprite | {icon, n, label} | null]; o: {slots, sel, from, t, x, y, size, label} */
export function hotbar(P, o = {}) {
  queue(P, (q, F, toV, g) => {
    const t = o.t ?? 1,
      slots = o.slots || [],
      n = slots.length;
    if (!n) return;
    const S = o.size ?? 18,
      gap = 2,
      total = n * S + (n - 1) * gap;
    let x = o.x ?? Math.round((F.x0 + F.x1) / 2 - total / 2),
      y = o.y ?? F.y1 - S;
    const sel = o.sel ?? 0;
    const s = o.from != null && t < 0.18 ? o.from + (sel - o.from) * easeOut(Math.max(0, t) / 0.18) : sel;
    for (let i = 0; i < n; i++) {
      const sx = x + i * (S + gap);
      panel(q, sx, y, S, S, {a: 0.8});
      const bob = Math.round(s) === i && t >= 0.18 && t < 0.4 ? -1 : 0;
      drawIcon(q, F, slots[i], sx + 1, y + 1 + bob, S - 2, g);
    }
    // selection frame
    const px = x + Math.round(s * (S + gap));
    const fx = px - 2,
      fy = y - 2,
      fs = S + 4;
    q.r(fx - 1, fy - 1, fs + 2, 1, HC.ink);
    q.r(fx - 1, fy + fs, fs + 2, 1, HC.ink);
    q.r(fx - 1, fy, 1, fs, HC.ink);
    q.r(fx + fs, fy, 1, fs, HC.ink);
    for (const [a, b, ww, hh] of [
      [0, 0, fs, 2],
      [0, fs - 2, fs, 2],
      [0, 0, 2, fs],
      [fs - 2, 0, 2, fs]
    ])
      q.r(fx + a, fy + b, ww, hh, PAL.white);
    for (const [a, b] of [
      [0, 0],
      [fs - 3, 0],
      [0, fs - 3],
      [fs - 3, fs - 3]
    ])
      q.r(fx + a, fy + b, 3, 3, HC.gold);
    q.r(fx + 2, fy + 2, fs - 4, 1, HC.ink);
    // selected item's name above the bar for 1.6 s
    const cur = slots[Math.round(sel)];
    const name = o.label === false ? null : (cur && (cur.label || (typeof (cur.icon ?? cur) === 'string' ? cur.icon ?? cur : null))) || null;
    if (name && t >= 0 && t < 1.6) {
      const nm = name.toUpperCase(),
        nw = textW(nm);
      const lx = Math.max(F.x0, Math.min(F.x1 - nw, px + Math.round(S / 2 - nw / 2)));
      if (t < 1.3 || Math.floor(t * 10) % 2 === 0) otext(q, nm, lx, fy - 11, PAL.white);
    }
  });
}

/** "Press [E] to ..." bubble floating over a world point (a character's head).
 *  o: {key, txt, x, y (world px; screen: true = HUD grid px), t, pressed, mash (key bounces), hold 0..1 (fill strip)} */
export function prompt(P, o = {}) {
  queue(P, (q, F, toV) => {
    const t = o.t ?? 1;
    const dy0 = popY(t);
    if (dy0 === null || (o.dur && t > o.dur)) return;
    const key = o.key ?? 'E',
      txt = (o.txt ?? 'INTERACT').toUpperCase();
    const kw = keyW(key),
      tw = textW(txt);
    const w = 3 + kw + 4 + tw + 5,
      h = 18;
    const [vx, vy] = o.screen ? [o.x ?? F.VW / 2, o.y ?? F.VH / 2] : toV(o.x ?? 0, o.y ?? 0);
    const bob = t > 0.2 && Math.floor(t * 2) % 2 ? -1 : 0;
    const x = Math.max(F.x0, Math.min(F.x1Top - w, Math.round(vx - w / 2))),
      y = Math.round(vy - h - 5) + dy0 + bob;
    panel(q, x, y, w, h, {edge: PAL.grey[4]});
    // pointer
    const px = Math.max(x + 4, Math.min(x + w - 5, Math.round(vx)));
    q.r(px - 3, y + h - 1, 7, 1, HC.panel);
    q.r(px - 2, y + h, 5, 1, HC.panel);
    q.p(px, y + h + 1, HC.panel);
    q.p(px - 4, y + h - 1, HC.ink), q.p(px + 4, y + h - 1, HC.ink);
    q.p(px - 3, y + h, HC.ink), q.p(px + 3, y + h, HC.ink);
    q.p(px - 2, y + h + 1, HC.ink), q.p(px + 2, y + h + 1, HC.ink);
    q.r(px - 1, y + h + 2, 3, 1, HC.ink);
    const pressed = o.mash ? Math.floor(t * 8) % 2 === 0 : !!o.pressed;
    keycap(q, key, x + 3, y + 2, {pressed});
    text(q, txt, x + 3 + kw + 4, y + 6, PAL.white, {shadow: HC.ink});
    if (o.hold != null) {
      q.r(x + 2, y + h - 3, w - 4, 1, HC.off);
      q.r(x + 2, y + h - 3, Math.round((w - 4) * cl(o.hold)), 1, HC.gold);
    }
  });
}

/** achievement toast: slides down from the top, pops (medal glints, a shine sweeps across), leaves after dur.
 *  o: {title, sub, t, header: 'ACHIEVEMENT', icon: name (star) | fn, x, y, dur: 3,
 *      ramp: medal/edge colour ramp (default PAL.gold; PAL.red = QUEST FAILED, PAL.blue = rare item)} */
export function achievement(P, o = {}) {
  queue(P, (q, F) => {
    const t = o.t ?? 1,
      dur = o.dur ?? 3;
    if (t < 0 || t > dur + 0.3) return;
    const header = (o.header ?? 'ACHIEVEMENT').toUpperCase();
    const maxText = F.x1Top - F.x0 - 30;
    const title = wrap(o.title || '', maxText),
      sub = o.sub ? wrap(o.sub, maxText) : [];
    const R = o.ramp || PAL.gold;
    const lines = [[header, R[3]], ...title.map(l => [l, PAL.white]), ...sub.map(l => [l, HC.dim])];
    const tw = Math.max(...lines.map(([l]) => textW(l)));
    const w = 27 + tw + 6,
      h = Math.max(27, 5 + lines.length * 9 + 2);
    let x = o.x ?? Math.max(F.x0, Math.min(F.x1Top - w, Math.round(F.VW / 2 - w / 2))),
      y = o.y ?? F.y0;
    const off = y + h + 6;
    y -= Math.round(off * (1 - backOut(t / 0.3)) + off * easeIn((t - dur) / 0.25));
    panel(q, x, y, w, h, {edge: R[3]});
    // medal
    const pop = t >= 0.3 && t < 0.36 ? -2 : t >= 0.36 && t < 0.42 ? 1 : 0;
    const mx = x + 13,
      my = y + Math.round(h / 2) + pop;
    disc(q, mx, my, 10, HC.ink);
    disc(q, mx, my, 9, R[2]);
    disc(q, mx, my, 7.5, t >= 0.3 && t < 0.42 ? R[4] : R[3]);
    disc(q, mx - 2, my - 2, 2.5, R[4]);
    if (typeof o.icon === 'function') o.icon(q, mx - 6, my - 6, 12);
    else if (o.icon && o.icon !== 'star') icon(q, o.icon, mx - 6, my - 6);
    else {
      const st = ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '##...##'];
      st.forEach((r, j) => {
        for (let i = 0; i < 7; i++) if (r[i] === '#') (q.p(mx - 3 + i, my - 3 + j + 1, PAL.gold[1]), q.p(mx - 3 + i, my - 4 + j + 1, PAL.white));
      });
    }
    lines.forEach(([l, c], i) => text(q, l, x + 26, y + 5 + i * 9, c, {shadow: HC.ink}));
    // shine sweep
    const sx = (t - 0.4) * 220;
    if (sx > -8 && sx < w + h)
      q.alpha(0.35, () => {
        for (let j = 2; j < h - 2; j++) {
          const a = Math.round(sx - j * 0.6);
          for (let i = a; i < a + 4; i++) if (i > 1 && i < w - 2) q.p(x + i, y + j, PAL.white);
        }
      });
    sparkles(q, mx, my, (t - 0.3) / 0.45, 10);
  });
}

/** "+50 XP": a number that floats up, and (with from/to) an XP strip that fills, flashing LEVEL UP when it tops out.
 *  o: {gain, t, x, y, w, from, to, lv, at: [wx, wy] (pop the number over a world point instead), label: 'XP'} */
export function xp(P, o = {}) {
  queue(P, (q, F, toV) => {
    const t = o.t ?? 1;
    if (t < 0) return;
    const w = o.w ?? 64;
    const x = o.x ?? F.x0,
      y = o.y ?? F.y0 + 25;
    let ex = x + w + 3,
      ey = y - 2;
    if (o.from != null) {
      const lv = o.lv != null ? 'LV' + o.lv : '';
      const lw = lv ? otext(q, lv, x + 1, y - 1, HC.gold) + 4 : 0;
      const bx = x + lw,
        bw = w - lw,
        k = easeOut((t - 0.15) / 0.5);
      const v = cl(o.from + ((o.to ?? o.from) - o.from) * k);
      q.r(bx, y, bw, 6, HC.ink);
      q.r(bx + 1, y + 1, bw - 2, 4, HC.trough);
      const fw = Math.round((bw - 2) * v);
      q.r(bx + 1, y + 1, fw, 4, PAL.blue[3]);
      q.hl(bx + 1, bx + fw, y + 1, PAL.blue[4]);
      if (t > 0.15 && t < 0.7 && fw > 0) q.vl(bx + fw, y + 1, y + 4, PAL.white);
      if ((o.to ?? 0) >= 1 && t > 0.65 && t < 2.2 && Math.floor(t * 6) % 2 === 0) otext(q, 'LEVEL UP!', bx + Math.round(bw / 2 - 25), y + 8, HC.gold);
    }
    if (o.at) {
      const [vx, vy] = toV(o.at[0], o.at[1]);
      ex = vx - 12;
      ey = vy - 12;
    }
    if (o.gain != null && t < 1.5 && !(t > 1.1 && Math.floor(t * 10) % 2)) {
      const s = '+' + o.gain + ' ' + (o.label ?? 'XP');
      const rise = Math.round(easeOut(t / 0.6) * 10);
      const pop = popY(t) ?? 0;
      otext(q, s, Math.min(ex, F.x1Top - textW(s)), ey - rise + pop, t < 0.1 ? PAL.white : HC.gold);
    }
  });
}

/** debug: outline the safe area and the caption band (use in a gallery or with ?safe) */
export function guides(P) {
  queue(P, (q, F) => {
    const c = 'rgba(255,0,180,.7)';
    q.hl(F.x0, F.x1, F.y0, c);
    q.hl(F.x0, F.x1, F.y1, c);
    q.vl(F.x0, F.y0, F.y1, c);
    q.vl(F.x1, F.y0, F.y1, c);
    q.vl(F.x1Top, F.y0, Math.round(F.VH * 0.5), c);
    q.alpha(0.18, () => q.r(0, F.y1 + 3, F.VW, Math.round(F.VH * 0.1), '#ff00b4'));
  });
}

// ---------------------------------------------------------------- v2 widgets (first used by reels/skipcutscene)
/** RPG nameplate over a character: NAME + "LV n" chip, optional health strip under it.
 *  o: {name, lv, x, y (HUD grid px: centre-x, top), t, from (old level: ticks to lv at `tick` s, chip flashes),
 *      tick, grey (a gone character: greyed plate, no level), hp 0..1, hpFlicker (strip blinks), screen: false => x, y are world px} */
export function nameplate(P, o = {}) {
  queue(P, (q, F, toV) => {
    const t = o.t ?? 1;
    const dy0 = popY(t);
    if (dy0 === null) return;
    const name = String(o.name ?? '').toUpperCase();
    const ticked = o.from != null && t < (o.tick ?? 0.4) ? o.from : o.lv;
    const lv = o.grey || ticked == null ? '' : 'LV ' + ticked;
    const nw = textW(name),
      lw = lv ? textW(lv) + 6 : 0;
    const w = nw + 8 + (lw ? lw + 3 : 0),
      h = 13 + (o.hp != null ? 5 : 0);
    const [vx, vy] = o.screen === false ? toV(o.x ?? 0, o.y ?? 0) : [o.x ?? F.VW / 2, o.y ?? F.y0];
    const x = Math.max(F.x0 - 4, Math.min(F.x1Top - w, Math.round(vx - w / 2))),
      y = Math.round(vy) + dy0;
    const grey = !!o.grey;
    panel(q, x, y, w, h, {edge: grey ? PAL.grey[2] : HC.edge, fill: grey ? '#2a2733' : HC.panel});
    text(q, name, x + 4, y + 3, grey ? PAL.grey[3] : PAL.white, {shadow: HC.ink});
    if (lv) {
      const lx = x + nw + 9,
        flash = o.from != null && t >= (o.tick ?? 0.4) && t < (o.tick ?? 0.4) + 0.5 && Math.floor(t * 12) % 2 === 0;
      q.r(lx, y + 2, lw, 9, HC.ink);
      q.r(lx + 1, y + 2, lw - 2, 9, flash ? PAL.white : HC.gold);
      text(q, lv, lx + 3, y + 3, HC.ink);
      if (o.from != null && t >= (o.tick ?? 0.4)) sparkles(q, lx + lw / 2, y + 6, (t - (o.tick ?? 0.4)) / 0.4, 6);
    }
    if (o.hp != null) {
      const bw = w - 8,
        v = cl(o.hp),
        off = o.hpFlicker && Math.floor((o.T ?? P.E.T) * 7) % 3 === 0;
      q.r(x + 4, y + 12, bw, 3, HC.trough);
      if (!off) q.r(x + 4, y + 12, Math.max(1, Math.round(bw * v)), 3, v < 0.3 ? HC.bad : PAL.green[3]);
    }
    if (o.pointer !== false) {
      const px = Math.max(x + 3, Math.min(x + w - 4, Math.round(vx)));
      q.r(px - 2, y + h - 1, 5, 1, grey ? '#2a2733' : HC.panel);
      q.p(px, y + h, HC.ink), q.p(px - 1, y + h, HC.ink), q.p(px + 1, y + h, HC.ink);
      q.p(px - 3, y + h - 1, HC.ink), q.p(px + 3, y + h - 1, HC.ink);
    }
  });
}

/** game dialogue box: name tab + typed text; `cut` (s into t) freezes the text mid-word, the box flashes red and slides away.
 *  o: {who, text, t, cps: 28, cut, x, y, w, tab: colour of the name tab, dur} */
export function speech(P, o = {}) {
  queue(P, (q, F) => {
    const t = o.t ?? 1;
    if (t < 0 || (o.dur && t > o.dur)) return;
    const cut = o.cut ?? Infinity;
    if (t > cut + 0.22) return;
    const w = o.w ?? F.x1Top - F.x0;
    const lines = wrap(o.text || '', w - 10);
    const h = 8 + lines.length * 9 + 2;
    let x = o.x ?? F.x0,
      y = o.y ?? F.y0 + 8;
    const dy = popY(t) ?? 0;
    if (t > cut) x += Math.round(easeIn((t - cut) / 0.22) * (F.VW + 10));
    y += dy;
    panel(q, x, y, w, h, {edge: t > cut && t < cut + 0.1 ? HC.bad : HC.edge});
    if (o.who) {
      const who = String(o.who).toUpperCase(),
        ww = textW(who) + 6;
      q.r(x + 3, y - 7, ww, 11, HC.ink);
      q.r(x + 4, y - 6, ww - 2, 9, o.tab || PAL.blue[3]);
      text(q, who, x + 6, y - 5, PAL.white, {shadow: HC.ink});
    }
    const shown = Math.floor(Math.min(t, cut) * (o.cps ?? 28));
    let left = shown;
    lines.forEach((l, i) => {
      const s = l.slice(0, Math.max(0, left));
      left -= l.length + 1;
      text(q, s, x + 5, y + 6 + i * 9, PAL.white, {shadow: HC.ink});
    });
    const total = lines.join(' ').length;
    if (shown >= total && t < cut && Math.floor(t * 3) % 2 === 0) {
      const ax = x + w - 8,
        ay = y + h - 6;
      q.r(ax, ay, 5, 1, HC.gold), q.r(ax + 1, ay + 1, 3, 1, HC.gold), q.p(ax + 2, ay + 2, HC.gold);
    }
  });
}

/** pause / settings menu with toggle rows. rows: [{txt, on (bool), flip: s into t when it switches, dim}]
 *  o: {title: 'SETTINGS', rows, sel (cursor row), t, x, y, w} */
export function menu(P, o = {}) {
  queue(P, (q, F) => {
    const t = o.t ?? 1;
    if (t < 0) return;
    const rows = o.rows || [];
    const w = o.w ?? F.x1Top - F.x0,
      h = 16 + rows.length * 14 + 4;
    let x = o.x ?? F.x0,
      y = o.y ?? F.y0 + 6;
    y += popY(t) ?? 0; // pops in place (a slide-in showed half-cut text on stills)
    panel(q, x, y, w, h, {a: 0.94});
    const title = (o.title ?? 'SETTINGS').toUpperCase();
    text(q, title, x + Math.round(w / 2 - textW(title) / 2), y + 4, HC.gold, {shadow: HC.ink});
    q.hl(x + 4, x + w - 5, y + 13, HC.off);
    rows.forEach((r, i) => {
      const ry = y + 17 + i * 14,
        isSel = (o.sel ?? 0) === i;
      const on = r.flip != null && t >= r.flip ? !r.on : !!r.on;
      if (isSel) {
        q.alpha(0.5, () => q.r(x + 2, ry - 2, w - 4, 12, PAL.blue[1]));
        if (Math.floor(t * 4) % 2 === 0 || t < 0.3) {
          q.r(x + 4, ry + 1, 2, 5, PAL.white), q.p(x + 6, ry + 2, PAL.white), q.p(x + 6, ry + 4, PAL.white), q.p(x + 7, ry + 3, PAL.white);
        }
      }
      const lines = wrap(r.txt, w - 40);
      lines.slice(0, 1).forEach(l => text(q, l, x + 10, ry + 1, r.dim ? HC.dim : PAL.white, {shadow: HC.ink}));
      // toggle: pill with a knob; ON = green, knob right, label left; OFF = knob left, label right
      const tx = x + w - 34,
        k = r.flip != null ? cl((t - r.flip) / 0.08) : 1,
        pos = r.flip != null ? (r.on ? 1 - k : k) : on ? 1 : 0;
      q.r(tx, ry - 1, 30, 11, HC.ink);
      q.r(tx + 1, ry, 28, 9, on ? PAL.green[2] : '#3a3f5c');
      text(q, on ? 'ON' : 'OFF', on ? tx + 4 : tx + 12, ry + 1, on ? PAL.white : HC.dim);
      const kx = tx + 1 + Math.round(pos * 19);
      q.r(kx, ry, 9, 9, PAL.white);
      q.hl(kx, kx + 8, ry + 8, PAL.grey[4]);
      if (r.flip != null && t >= r.flip) sparkles(q, tx + 15, ry + 4, (t - r.flip) / 0.4, 6, [on ? PAL.green[4] : PAL.red[4], PAL.white]);
    });
  });
}

/** a row of key buttons (a choice wheel): items [{key, txt, locked, glow}]; locked = greyed + padlock, glow = pulsing gold edge.
 *  o: {items, t, x, y (default: centred, last row above the captions)} */
export function buttons(P, o = {}) {
  queue(P, (q, F) => {
    const t = o.t ?? 1;
    if (t < 0) return;
    const items = o.items || [];
    const ws = items.map(it => keyW(it.key ?? 'E') + 5 + textW(String(it.txt).toUpperCase()) + (it.locked ? 10 : 0) + 7);
    const gap = 4,
      total = ws.reduce((a, b) => a + b, 0) + gap * (items.length - 1),
      h = 19;
    let x = o.x ?? Math.round((F.x0 + F.x1) / 2 - total / 2);
    const y = o.y ?? F.y1 - h;
    items.forEach((it, i) => {
      const w = ws[i],
        d = popY(t - i * 0.08);
      if (d === null) return (x += w + gap);
      const glow = it.glow && Math.floor(t * 4) % 2 === 0;
      panel(q, x, y + d, w, h, {edge: it.locked ? PAL.grey[2] : glow ? PAL.gold[4] : HC.gold, fill: it.locked ? '#2a2733' : HC.panel});
      keycap(q, it.key ?? 'E', x + 3, y + 3 + d, {col: it.locked ? PAL.grey[3] : PAL.white});
      const tx = x + 3 + keyW(it.key ?? 'E') + 4;
      text(q, String(it.txt).toUpperCase(), tx, y + 7 + d, it.locked ? PAL.grey[3] : PAL.white, {shadow: HC.ink});
      if (it.locked) {
        // padlock
        const lx = x + w - 11,
          ly = y + 5 + d;
        q.r(lx + 1, ly, 5, 1, PAL.grey[4]), q.vl(lx + 1, ly, ly + 3, PAL.grey[4]), q.vl(lx + 5, ly, ly + 3, PAL.grey[4]);
        q.r(lx, ly + 4, 7, 6, PAL.gold[2]), q.hl(lx, lx + 6, ly + 4, PAL.gold[3]), q.p(lx + 3, ly + 6, HC.ink), q.p(lx + 3, ly + 7, HC.ink);
      }
      x += w + gap;
    });
  });
}
