// reelkit/pixel2d/bust.js — big close-up characters (56x66 px upper body, about 2.7x the walking sprite) for
// medium/close shots, drawn from the same look objects as chars.js (makeChar(L).L), at the world's pixel size.
// Visual-novel style: the bust stands in front of the stage, in screen space (P.screen).
//
//   import {bust, bigEmote, bigItem, popY} from '/reelkit/pixel2d/bust.js';
//   P.screen(bust(MOM, {mood: 'happy', talk: lt, arm: 'up', hold: 'book'}), 78, 190);   // anchor = bottom centre
//   P.screen(bigEmote('!'), 100, 120 + popY(lt - .2));
// moods: smile happy talk shock tired angry sad; talk: seconds since speaking (mouth flaps); arm: 'down'|'up';
// hold: 'book'|'phone'|sprite; look: 'front'|'left'|'right' (eyes only).
import {PAL, mix} from './palette.js';
import {spr} from './sprite.js';

const memo = {};
let NEXT = 1; // look ids for the cache (no Math.random: it is seeded for the scene)
export const BUST_W = 56,
  BUST_H = 66;

/** whole-pixel pop for bust-scale elements (null before it starts) */
export const popY = t => (t < 0 ? null : t < 0.05 ? 6 : t < 0.1 ? -3 : t < 0.15 ? -1 : 0);

export function bust(C, o = {}) {
  const L = C.L || C;
  let mood = o.mood || 'smile';
  if (o.talk !== undefined && o.talk >= 0 && Math.floor(o.talk * 7) % 2 === 0) mood = mood === 'shock' ? 'shock' : 'talk';
  const blink = o.blink !== undefined && o.blink >= 0 && o.blink % 3.1 < 0.12;
  const key = [
    L.top[2],
    L.hair[2],
    L.hairStyle,
    L.hat,
    L.topStyle,
    mood,
    o.arm,
    typeof o.hold === 'string' ? o.hold : o.hold ? 'spr' : '',
    o.look,
    blink,
    o.lit
  ].join('|');
  const id = (L.__id || (L.__id = 'L' + NEXT++)) + key;
  if (memo[id]) return memo[id];
  const s = spr(BUST_W, BUST_H, g => draw(g, L, {...o, mood, blink}), {ax: 28, ay: BUST_H - 1, outline: true});
  return (memo[id] = s);
}

function draw(g, L, o) {
  const S = L.skin,
    H = L.hair,
    T = L.top,
    st = L.hairStyle,
    ink = PAL.ink;
  const cx = 28,
    hy = 23; // head centre
  // ---- hair behind the head
  if (st === 'bob' || st === 'long') g.r(11, 12, 34, st === 'long' ? 34 : 24, H[1]);
  if (st === 'bun') (g.ell(cx, 5, 6, 5, H[2]), g.hl(25, 29, 2, H[3]));
  if (st === 'curly') curlsBehind(g, H, cx); // v3+
  if (L.hat === 'hood') plaid(g, (x, y) => Math.hypot((x - cx) / 18, (y - hy + 1) / 17) <= 1 && y < 42, L.top); // v3+
  // ---- torso
  for (let y = 40; y < BUST_H; y++) {
    const hw = Math.min(25, 12 + (y - 40) * 2.2);
    g.hl(Math.round(cx - hw), Math.round(cx + hw - 1), y, T[2]);
    g.p(Math.round(cx - hw), y, T[3]);
    g.hl(Math.round(cx + hw - 4), Math.round(cx + hw - 1), y, T[1]);
  }
  g.hl(10, 22, 44, T[3]); // shoulder highlight
  // arms: sleeve seams
  g.vl(11, 48, BUST_H - 1, T[1]);
  g.vl(44, 48, BUST_H - 1, T[1]);
  pattern(g, L, cx);
  if (L.topStyle === 'snuggie') snuggieFront(g, L, cx); // v3+
  if (L.topStyle === 'coat') coatFront(g, L, cx); // v3+
  // neck + collar
  g.r(24, 35, 8, 6, S[1]);
  g.hl(24, 31, 36, S[0]);
  if (L.topStyle === 'hoodie') {
    g.ell(cx, 41, 11, 3, T[1]);
    g.hl(20, 35, 40, T[3]);
    g.vl(23, 43, 52, PAL.grey[5]);
    g.vl(32, 43, 52, PAL.grey[5]);
    g.p(23, 53, PAL.grey[4]);
    g.p(32, 53, PAL.grey[4]);
  } else if (L.topStyle !== 'snuggie') {
    g.hl(22, 33, 40, T[1]);
    g.hl(21, 34, 41, T[1]);
    g.hl(23, 32, 39, T[3]);
  }
  if (L.scarf) {
    const F = L.scarf;
    g.r(17, 37, 22, 5, F[2]);
    g.hl(17, 38, 37, F[3]);
    g.hl(17, 38, 41, F[1]);
    g.r(31, 42, 6, 12, F[2]);
    g.vl(36, 42, 53, F[1]);
    for (let x = 31; x < 37; x += 2) g.p(x, 54, F[3]);
  }
  // ---- head
  g.ell(cx, hy, 14, 13, S[2]);
  g.ell(cx - 1, hy - 1, 12, 11, S[2]);
  for (let y = hy + 6; y <= hy + 13; y++) g.p(cx + 12 - (y - hy - 6), y, S[1]); // jaw shade right
  g.hl(cx - 7, cx + 7, hy + 13, S[1]);
  g.r(12, hy - 1, 3, 7, S[1]); // ears
  g.r(42, hy - 1, 3, 7, S[1]);
  g.p(13, hy + 1, S[0]);
  g.p(43, hy + 1, S[0]);
  face(g, L, o, cx, hy);
  // ---- beard
  if (L.beard) {
    const B = L.beard;
    g.ell(cx, hy + 9, 13, 6, B[2]);
    g.r(14, hy, 4, 9, B[2]);
    g.r(38, hy, 4, 9, B[2]);
    g.hl(cx - 9, cx + 9, hy + 15, B[1]);
    g.hl(cx - 5, cx + 5, hy + 5, B[2]); // moustache
    g.hl(cx - 4, cx + 4, hy + 4, B[3]);
    mouth(g, o.mood, cx, hy, B);
  }
  hair(g, L, cx, hy);
  if (L.glasses) {
    for (const x of [16, 32]) {
      g.hl(x, x + 9, hy - 4, ink);
      g.hl(x, x + 9, hy + 3, ink);
      g.vl(x, hy - 4, hy + 3, ink);
      g.vl(x + 9, hy - 4, hy + 3, ink);
      g.p(x + 2, hy - 3, PAL.white);
    }
    g.hl(26, 31, hy - 2, ink);
  }
  hat(g, L, cx, hy);
  if (L.hat === 'hood') hoodRim(g, L, cx, hy); // v3+
  // ---- raised arm + held item (screen right)
  if (o.arm === 'up') {
    g.r(42, 34, 8, 16, T[2]);
    g.vl(49, 34, 49, T[1]);
    g.vl(42, 34, 49, T[3]);
    g.r(43, 27, 7, 7, S[2]);
    g.hl(43, 49, 33, S[1]);
    if (o.hold === 'book') book(g, 37, 6);
    else if (o.hold === 'phone') phone(g, 41, 13, o.lit);
    else if (o.hold === 'trophy')
      trophy(g, 36, 4); // v3+
    else if (o.hold === 'mic') mic(g, 40, 10);
    else if (o.hold === 'clipboard') clipboard(g, 36, 10);
    else if (o.hold === 'point') {
      g.r(44, 17, 3, 11, S[2]); // index finger pointing up
      g.vl(46, 17, 27, S[1]);
      g.p(44, 17, S[3] || S[2]);
    }
    // fingers over the item
    g.r(43, 27, 3, 3, S[2]);
    g.p(43, 29, S[1]);
  }
  // v3+: hands held low in front holding a phone (typing / scrolling)
  if (o.arm === 'phone') {
    g.r(18, 50, 20, 6, T[3]);
    g.r(20, 46, 16, 12, PAL.ink);
    g.r(21, 47, 14, 9, PAL.blue[3]);
    g.E.r(21, 47, 14, 9, PAL.blue[3]);
    g.E.hl(22, 32, 49, PAL.white);
    g.E.hl(22, 29, 52, PAL.blue[4]);
    g.r(17, 55, 6, 5, S[2]);
    g.r(33, 55, 6, 5, S[2]);
  }
}

// ---------------------------------------------------------------- v3 additions (homeforxmas_px)
function plaid(g, inside, R) {
  // buffalo check: 4 px red / black blocks, dark red where they overlap
  for (let y = 0; y < BUST_H; y++)
    for (let x = 0; x < BUST_W; x++) {
      if (!inside(x, y)) continue;
      const a = Math.floor(x / 4) % 2,
        b = Math.floor(y / 4) % 2;
      g.p(x, y, a && b ? PAL.ink : a || b ? R[1] : R[2]);
    }
}
function snuggieFront(g, L, cx) {
  const R = L.top;
  plaid(g, (x, y) => y >= 40 && Math.abs(x + 0.5 - cx) <= Math.min(25, 12 + (y - 40) * 2.2), R);
  // the open front of the blanket and two huge sleeves with hands poking out
  g.vl(cx, 44, BUST_H - 1, PAL.ink);
  for (const [x, d] of [
    [6, 1],
    [38, -1]
  ]) {
    g.r(x, 54, 12, 9, R[2]);
    g.hl(x, x + 11, 54, R[3]);
    g.hl(x, x + 11, 62, R[0]);
    g.r(x + 3, 58, 6, 4, L.skin[2]);
    g.p(x + (d > 0 ? 8 : 3), 59, L.skin[1]);
  }
}
function coatFront(g, L, cx) {
  const T = L.top;
  // lapels + buttons + a belt line
  g.line(cx - 1, 42, cx - 8, 52, T[1]);
  g.line(cx, 42, cx + 7, 52, T[1]);
  g.line(cx - 2, 42, cx - 9, 52, T[3]);
  for (const y of [50, 56, 62]) g.r(cx - 1, y, 2, 2, PAL.gold[3]);
}
function hoodRim(g, L, cx, hy) {
  // hood up: plaid cap over the hair, a soft rim framing the face
  plaid(g, (x, y) => Math.hypot((x - cx) / 17, (y - hy + 2) / 16) <= 1 && (y < hy - 7 || Math.abs(x - cx) > 12), L.top);
  for (let a = Math.PI * 1.05; a < Math.PI * 1.95; a += 0.04)
    g.p(Math.round(cx + Math.cos(a) * 13.5), Math.round(hy - 2 + Math.sin(a) * 12.5), PAL.cream[4]);
}
function curlsBehind(g, H, cx) {
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * (0.05 + (i / 13) * 0.9);
    g.ell(Math.round(cx - Math.cos(a) * 17), Math.round(22 + Math.sin(a) * 4 + (i % 2) * 2), 4, 4, H[i % 3 ? 2 : 1]);
  }
  for (const x of [11, 15, 41, 45]) g.ell(x, 34, 4, 5, H[2]);
}
function trophy(g, x, y) {
  const G = PAL.gold;
  g.r(x + 2, y, 16, 3, G[3]);
  g.ell(x + 10, y + 6, 8, 6, G[2]);
  g.r(x + 3, y + 1, 14, 6, G[2]);
  g.hl(x + 4, x + 8, y + 2, G[4]);
  g.vl(x + 5, y + 3, y + 8, G[4]);
  g.r(x - 1, y + 2, 3, 6, G[2]); // handles
  g.r(x + 18, y + 2, 3, 6, G[1]);
  g.r(x + 8, y + 12, 4, 5, G[1]);
  g.r(x + 4, y + 17, 12, 5, PAL.wood[2]);
  g.hl(x + 4, x + 15, y + 17, PAL.wood[3]);
  g.r(x + 7, y + 19, 6, 2, G[3]);
  g.E.p(x + 5, y + 3, G[4]);
}
function mic(g, x, y) {
  g.r(x + 2, y + 8, 4, 14, PAL.grey[1]);
  g.ell(x + 4, y + 4, 4, 4, PAL.grey[3]);
  g.dith(x + 1, y + 1, 7, 6, PAL.grey[2]);
  g.r(x, y + 9, 9, 7, PAL.blue[2]); // channel flag
  g.hl(x, x + 8, y + 9, PAL.blue[3]);
  g.grid(['###', '#..', '###', '..#', '###'], {'#': PAL.white}, x + 3, y + 10);
}
function clipboard(g, x, y) {
  g.r(x, y, 18, 23, PAL.wood[3]);
  g.r(x + 2, y + 3, 14, 18, PAL.white);
  g.r(x + 6, y - 1, 6, 4, PAL.grey[2]);
  for (let j = 6; j < 19; j += 3) g.hl(x + 4, x + 13 - (j % 2) * 3, y + j, PAL.grey[3]);
  g.p(x + 4, y + 6, PAL.red[2]);
}

function pattern(g, L, cx) {
  const st = L.topStyle,
    W = PAL.cream[4];
  if (st === 'xmas') {
    for (let x = 6; x < 50; x++) {
      g.p(x, 50 + ((x >> 1) % 2), W);
      if (x % 4 === 0) g.p(x, 55, PAL.green[3]);
      if (x % 4 === 2) g.p(x, 47, PAL.green[3]);
    }
    // little tree on the chest
    g.grid(['..#..', '.###.', '#####', '..#..'], {'#': PAL.green[3]}, cx - 2, 57);
    g.p(cx, 56, PAL.gold[3]);
  } else if (st === 'snowflake') {
    for (let x = 6; x < 50; x += 3) (g.p(x, 47, W), g.p(x + 1, 62, W));
    const f = ['#.#.#', '.###.', '##.##', '.###.', '#.#.#'];
    g.grid(f, {'#': W}, cx - 2, 52);
  } else if (st === 'fairisle') {
    for (let x = 6; x < 50; x++) {
      g.p(x, 49, PAL.gold[3]);
      g.p(x, 54, PAL.gold[3]);
      if (x % 3 === 0) (g.p(x, 51, W), g.p(x + 1, 52, W));
    }
  } else if (st === 'stripe') {
    for (let y = 46; y < 66; y += 4) (g.hl(6, 49, y, L.stripe || W), g.hl(6, 49, y + 1, L.stripe || W));
  }
}

function face(g, L, o, cx, hy) {
  const ink = PAL.ink,
    S = L.skin,
    m = o.mood;
  const look = o.look === 'left' ? -1 : o.look === 'right' ? 1 : 0;
  const ey = hy - 2;
  const eye = x => {
    if (o.blink || m === 'happy') {
      // closed / smiling arcs
      (g.p(x - 1, ey + 2, ink), g.hl(x, x + 2, ey + 1, ink), g.p(x + 3, ey + 2, ink));
      return;
    }
    if (m === 'shock') {
      g.r(x - 1, ey - 2, 5, 6, PAL.white);
      g.r(x + 1 + look, ey, 2, 2, ink);
      return;
    }
    if (m === 'tired') {
      g.hl(x - 1, x + 3, ey, S[0]); // heavy lid
      g.r(x, ey + 1, 3, 2, ink);
      g.p(x + 1 + look, ey + 1, PAL.inkSoft);
      return;
    }
    g.r(x, ey - 1, 3, 5, ink);
    g.p(x + (look > 0 ? 1 : 0), ey - 1, PAL.white);
    g.p(x + 2, ey + 2, PAL.inkSoft);
  };
  eye(19);
  eye(34);
  // brows
  const bc = mix(L.hair[1], PAL.ink, 0.3);
  if (m === 'angry') (g.line(17, ey - 5, 22, ey - 3, bc), g.line(39, ey - 5, 34, ey - 3, bc));
  else if (m === 'sad') (g.line(17, ey - 3, 22, ey - 5, bc), g.line(39, ey - 3, 34, ey - 5, bc));
  else if (m === 'shock') (g.hl(18, 22, ey - 6, bc), g.hl(34, 38, ey - 6, bc));
  else if (m === 'tired') (g.hl(18, 22, ey - 3, bc), g.hl(34, 38, ey - 3, bc));
  else (g.hl(18, 22, ey - 4, bc), g.hl(34, 38, ey - 4, bc));
  // nose + blush
  g.p(cx, hy + 3, S[1]);
  g.p(cx - 1, hy + 4, S[1]);
  if (m !== 'shock' && m !== 'tired') {
    g.r(15, hy + 4, 4, 2, PAL.blush);
    g.r(37, hy + 4, 4, 2, PAL.blush);
  }
  if (L.old) {
    // v4 (skipcutscene): age lines (bags under the eyes, crow's feet, smile lines)
    g.hl(18, 22, ey + 4, S[1]);
    g.hl(33, 37, ey + 4, S[1]);
    (g.p(15, ey - 1, S[1]), g.p(15, ey + 1, S[1]), g.p(40, ey - 1, S[1]), g.p(40, ey + 1, S[1]));
    if (!L.beard) (g.vl(21, hy + 5, hy + 7, S[1]), g.vl(35, hy + 5, hy + 7, S[1]));
  }
  if (!L.beard) mouth(g, m, cx, hy, null);
}
function mouth(g, m, cx, hy, B) {
  const y = hy + 7,
    D = PAL.red[0],
    R = PAL.red[2];
  if (m === 'talk') (g.r(cx - 2, y, 5, 3, D), g.hl(cx - 1, cx + 1, y + 2, R));
  else if (m === 'shock') (g.r(cx - 2, y, 5, 5, D), g.hl(cx - 1, cx + 1, y + 4, R), g.hl(cx - 1, cx + 1, y - 1, B ? B[2] : D));
  else if (m === 'happy')
    (g.r(cx - 4, y, 9, 3, D),
      g.hl(cx - 3, cx + 3, y, PAL.white),
      g.hl(cx - 2, cx + 2, y + 2, R),
      g.p(cx - 5, y - 1, D),
      g.p(cx + 5, y - 1, D));
  else if (m === 'tired') g.hl(cx - 3, cx + 3, y + 1, D);
  else if (m === 'angry' || m === 'sad') (g.hl(cx - 3, cx + 3, y + 1, D), g.p(cx - 4, y + 2, D), g.p(cx + 4, y + 2, D));
  else (g.hl(cx - 3, cx + 3, y + 1, D), g.p(cx - 4, y, D), g.p(cx + 4, y, D));
}
function hair(g, L, cx, hy) {
  const H = L.hair,
    st = L.hairStyle;
  if (st === 'bald') {
    g.r(13, hy - 6, 4, 10, H[2]);
    g.r(40, hy - 6, 4, 10, H[2]);
    g.hl(22, 27, hy - 11, L.skin[3]);
    g.hl(23, 25, hy - 12, L.skin[3]);
    return;
  }
  // cap
  for (let y = hy - 14; y <= hy - 6; y++) {
    const t = (y - (hy - 14)) / 8;
    const hw = Math.round(9 + Math.sqrt(t) * 7);
    g.hl(cx - hw, cx + hw - 1, y, H[2]);
  }
  // fringe clumps
  const clumps =
    st === 'messy' ? [5, 3, 6, 2, 5, 4, 6, 3] : st === 'bob' || st === 'long' ? [6, 5, 4, 2, 2, 4, 5, 6] : [5, 4, 3, 5, 4, 3, 4, 5];
  clumps.forEach((d, i) => {
    const x = 13 + i * 4;
    g.r(x, hy - 6, 4, d - 1, H[2]);
    g.p(x + 1, hy - 6 + d - 1, H[2]);
    g.p(x, hy - 6, H[1]);
  });
  // sides
  const side = st === 'bob' || st === 'long' ? 18 : 8;
  g.r(12, hy - 8, 4, side, H[2]);
  g.r(40, hy - 8, 4, side, H[2]);
  g.vl(43, hy - 8, hy - 9 + side, H[1]);
  // shine
  g.hl(cx - 7, cx - 2, hy - 12, H[3]);
  g.hl(cx - 9, cx - 5, hy - 11, H[3]);
  if (st === 'messy')
    for (const [x, h] of [
      [15, 4],
      [22, 6],
      [30, 5],
      [37, 4]
    ])
      (g.r(x, hy - 14 - h, 3, h, H[2]), g.p(x + 1, hy - 14 - h, H[3]));
  if (st === 'curly') {
    // v3+: a crown of curls
    for (let i = 0; i < 7; i++) {
      const x = 15 + i * 4;
      g.ell(x, hy - 14 - (i % 2), 3, 3, H[2]);
      g.p(x - 1, hy - 16 - (i % 2), H[3]);
    }
    for (const x of [13, 43]) g.ell(x, hy - 3, 3, 4, H[2]);
  }
}
function hat(g, L, cx, hy) {
  if (L.hat === 'santa') {
    const R = PAL.red,
      W = PAL.cream;
    g.ell(cx, hy - 14, 15, 6, R[2]);
    g.r(18, hy - 24, 24, 8, R[2]);
    g.r(30, hy - 27, 16, 4, R[2]);
    g.r(42, hy - 26, 5, 6, R[1]);
    g.hl(20, 30, hy - 22, R[3]);
    g.hl(17, 26, hy - 18, R[3]);
    g.ell(48, hy - 18, 4, 4, W[4]);
    g.p(46, hy - 20, PAL.white);
    g.r(11, hy - 12, 34, 5, W[4]);
    g.hl(11, 44, hy - 8, W[2]);
    for (let x = 13; x < 44; x += 5) g.p(x, hy - 10, W[3]);
  } else if (L.hat === 'antlers') {
    const A = PAL.wood[3];
    for (const [x, d] of [
      [16, -1],
      [40, 1]
    ]) {
      g.r(x, hy - 24, 2, 11, A);
      g.r(x - d * 3, hy - 22, 3, 2, A);
      g.r(x + d * 2, hy - 19, 3, 2, A);
      g.r(x - d * 2, hy - 27, 2, 3, A);
    }
    g.hl(14, 42, hy - 13, PAL.wood[2]);
  } else if (L.hat === 'earmuffs') {
    // v3+: headband + fluffy muffs
    const B = L.hatCol || PAL.pink;
    for (let x = 13; x <= 43; x++) g.p(x, Math.round(hy - 13 - Math.sqrt(Math.max(0, 225 - (x - cx) * (x - cx))) * 0.3), PAL.grey[4]);
    for (const x0 of [10, 46]) {
      g.ell(x0, hy, 5, 6, B[2]);
      g.ell(x0 - 1, hy - 2, 2, 2, B[3]);
    }
  } else if (L.hat === 'beanie') {
    const B = L.hatCol || PAL.green;
    g.ell(cx, hy - 15, 15, 8, B[2]);
    g.r(12, hy - 12, 32, 5, B[1]);
    for (let x = 13; x < 44; x += 2) g.p(x, hy - 10, B[0]);
    g.ell(cx, hy - 24, 3, 3, PAL.cream[4]);
  } else if (L.hat === 'cap') {
    // v4 (skipcutscene): ball cap, front view: crown, a front panel with a patch, the brim as a band over the brow
    const B = L.hatCol || PAL.red;
    g.ell(cx, hy - 14, 15, 9, B[2]);
    g.r(13, hy - 14, 30, 6, B[2]);
    g.ell(cx - 4, hy - 18, 6, 3, B[3]);
    g.r(cx - 5, hy - 19, 10, 6, PAL.cream[4]);
    g.hl(cx - 5, cx + 4, hy - 14, PAL.cream[2]);
    g.r(cx - 3, hy - 18, 6, 3, B[1]);
    g.r(11, hy - 9, 34, 3, B[1]);
    g.hl(12, 43, hy - 9, B[3]);
    g.hl(11, 44, hy - 6, PAL.ink);
  }
  if (L.headset) {
    const c = PAL.grey[1];
    for (let x = 12; x <= 44; x++) {
      const y = Math.round(hy - 15 - Math.sqrt(Math.max(0, 256 - (x - cx) * (x - cx))) * 0.35);
      g.p(x, y, c);
      g.p(x, y + 1, PAL.grey[2]);
    }
    g.r(8, hy - 5, 6, 11, PAL.grey[2]);
    g.r(42, hy - 5, 6, 11, PAL.grey[2]);
    g.vl(13, hy - 5, hy + 5, PAL.grey[0]);
    g.r(9, hy - 2, 2, 4, PAL.led[3]);
    g.E.r(9, hy - 2, 2, 4, PAL.led[3]);
    g.E.r(45, hy - 2, 2, 4, PAL.led[3]);
    g.r(45, hy - 2, 2, 4, PAL.led[3]);
    g.line(46, hy + 6, 36, hy + 9, c);
    g.r(34, hy + 8, 3, 3, PAL.grey[1]);
  }
}
function book(g, x, y) {
  // fat LSAT prep book, 19x22
  g.r(x, y, 17, 22, PAL.blue[2]);
  g.vl(x, y, y + 21, PAL.blue[1]);
  g.hl(x, x + 16, y, PAL.blue[3]);
  g.r(x + 17, y + 1, 2, 21, PAL.cream[4]);
  g.vl(x + 18, y + 1, y + 21, PAL.cream[2]);
  g.r(x + 1, y + 4, 16, 8, PAL.gold[3]);
  // "LSAT" in 3x5 letters
  const W = ['#...###.###.###', '#...#...#.#..#.', '#...###.###..#.', '#.....#.#.#..#.', '###.###.#.#..#.'];
  g.grid(W, {'#': PAL.blue[0]}, x + 2, y + 5);
  g.hl(x + 2, x + 15, y + 15, PAL.blue[4]);
  g.hl(x + 2, x + 10, y + 17, PAL.blue[4]);
}
function phone(g, x, y, lit) {
  g.r(x, y, 10, 16, PAL.ink);
  g.r(x + 1, y + 2, 8, 12, PAL.blue[3]);
  g.E.r(x + 1, y + 2, 8, 12, lit === false ? PAL.blue[2] : PAL.blue[3]);
  g.E.hl(x + 2, x + 6, y + 4, PAL.white);
  g.E.hl(x + 2, x + 7, y + 6, PAL.blue[4]);
  g.E.r(x + 2, y + 8, 3, 4, PAL.led[2]);
  g.E.r(x + 6, y + 10, 2, 2, PAL.green[3]);
}

/** big emote bubble (25x23) for bust shots: '!' '?' '...' 'heart' 'sweat' 'anger' */
export function bigEmote(kind) {
  const k = 'em' + kind;
  if (memo[k]) return memo[k];
  let s;
  if (kind === 'sweat')
    s = spr(
      12,
      16,
      g => {
        g.ell(6, 10, 4, 4, PAL.blue[3]);
        for (let y = 2; y < 8; y++) g.hl(6 - Math.floor((y - 1) / 2), 6 + Math.floor((y - 1) / 2), y, PAL.blue[3]);
        g.r(4, 8, 2, 3, PAL.blue[4]);
        g.p(4, 7, PAL.white);
      },
      {ax: 6, ay: 15, outline: PAL.ink}
    );
  else
    s = spr(
      27,
      26,
      g => {
        g.ell(13, 10, 12, 9, PAL.white);
        g.hl(4, 22, 18, PAL.cream[3]);
        g.r(10, 19, 5, 2, PAL.white);
        g.r(11, 21, 3, 2, PAL.white);
        g.p(12, 23, PAL.white);
        const sym = {
          '!': [['.##.', '.##.', '.##.', '.##.', '.##.', '....', '.##.', '.##.'], PAL.red[2]],
          '?': [['.####.', '##..##', '....##', '...##.', '..##..', '......', '..##..', '..##..'], PAL.blue[2]],
          '...': [['........', '........', '........', '........', '........', '........', '##.##.##', '##.##.##'], PAL.ink],
          heart: [['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], PAL.red[3]],
          anger: [['##..##', '.#..#.', '......', '.#..#.', '##..##'], PAL.red[2]]
        }[kind] || [['#'], PAL.ink];
        const w = sym[0][0].length;
        g.grid(sym[0], {'#': sym[1]}, 13 - Math.floor(w / 2), 6);
      },
      {ax: 13, ay: 24, outline: PAL.ink}
    );
  return (memo[k] = s);
}

/** the back of a monitor seen from the viewer's side, with the screen's light spilling round its edges (emissive rim) */
export function monitorBack(w = 40, h = 26, {bright = false} = {}) {
  const k = 'mb' + w + 'x' + h + (bright ? 'b' : '');
  if (bright && !memo[k]) {
    // v3+: lighter casing, a 2 px lit rim all round and the screen's light on the desk
    memo[k] = spr(
      w + 4,
      h + 12,
      g => {
        g.r(0, 0, w + 4, h + 4, PAL.led[2]);
        g.E.r(0, 0, w + 4, 2, PAL.led[3]);
        g.E.r(0, 0, 2, h + 4, PAL.led[2]);
        g.E.r(w + 2, 0, 2, h + 4, PAL.led[2]);
        g.r(2, 2, w, h, PAL.grey[2]);
        g.r(4, 4, w - 4, h - 4, PAL.grey[1]);
        g.hl(2, w + 1, 2, PAL.grey[3]);
        g.r(Math.floor(w / 2), h + 4, 5, 5, PAL.grey[2]);
        g.r(Math.floor(w / 2) - 6, h + 9, 17, 2, PAL.grey[2]);
      },
      {ax: Math.floor(w / 2) + 2, ay: h + 10}
    );
  }
  if (memo[k]) return memo[k];
  return (memo[k] = spr(
    w + 2,
    h + 10,
    g => {
      g.r(1, 1, w, h, PAL.grey[1]);
      g.r(3, 3, w - 4, h - 4, PAL.grey[0]);
      g.hl(1, w, 1, PAL.grey[2]);
      for (let x = 6; x < w - 4; x += 4) g.hl(x, x + 1, Math.floor(h / 2), PAL.grey[1]);
      // light spilling over the top edge
      g.E.hl(2, w - 1, 0, PAL.led[3]);
      g.E.p(1, 0, PAL.led[2]);
      g.E.p(w, 0, PAL.led[2]);
      g.r(Math.floor(w / 2) - 2, h + 1, 5, 6, PAL.grey[1]);
      g.r(Math.floor(w / 2) - 8, h + 7, 17, 2, PAL.grey[1]);
    },
    {ax: Math.floor(w / 2) + 1, ay: h + 8}
  ));
}

/** close-up ring light (a big white ring on a stand), emissive */
export function bigRing(r = 15) {
  const k = 'ring' + r;
  if (memo[k]) return memo[k];
  return (memo[k] = spr(
    r * 2 + 3,
    r * 2 + 40,
    g => {
      const c = r + 1;
      for (let y = -r; y <= r; y++)
        for (let x = -r; x <= r; x++) {
          const d = Math.hypot(x, y);
          if (d <= r + 0.4 && d >= r - 3) {
            g.p(c + x, c + y, PAL.cream[4]);
            g.E.p(c + x, c + y, d > r - 1 ? PAL.cream[4] : PAL.white);
          }
        }
      g.r(c - 3, c - 5, 7, 11, PAL.ink); // phone clamp in the middle
      g.vl(c, c + r, c + r + 36, PAL.grey[2]);
      g.vl(c + 1, c + r, c + r + 36, PAL.grey[1]);
    },
    {ax: r + 1, ay: r * 2 + 38, outline: true}
  ));
}
