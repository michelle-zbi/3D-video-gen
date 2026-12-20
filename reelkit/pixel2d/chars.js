// reelkit/pixel2d/chars.js — original chibi pixel characters (23 px body, 4 directions, 4-frame walk, idle bob,
// sit pose, moods, portraits). All drawn in code from a "look"; every frame is built once and cached.
//
//   import {makeChar} from '/reelkit/pixel2d/chars.js';
//   const MOM = makeChar({skin: PAL.skin, hair: PAL.hairRed, hairStyle: 'bob', top: PAL.green, topStyle: 'snowflake', pants: PAL.blue, glasses: true});
//   P.char(MOM, x, y, {dir: 'down', walk: T})     // walk: time in s (omit = idle: 1 px breathing bob every ~0.8 s)
//   P.char(MOM, x, y, {dir: 'down', pose: 'sit', mood: 'shock', emote: '!', emoteT: lt - .3})
//   MOM.portrait('smile') -> 34x34 canvas (dialogue boxes)
// look: skin ramp, hair ramp, hairStyle short|long|bun|messy|bald|bob|ponytail, top ramp, topStyle
//   plain|xmas|snowflake|hoodie|stripe|snuggie|fairisle, pants ramp, shoes colour, hat null|santa|beanie|antlers, glasses,
//   beard ramp, headset, scarf ramp.
import {PAL} from './palette.js';
import {spr, flip, canvas, painter, outline} from './sprite.js';

const CW = 22,
  CH = 32,
  OX = 3,
  OY = 7; // body coords -> canvas
export const BODY_H = 23;

export function makeChar(L) {
  L = {skin: PAL.skin, hair: PAL.hairBrown, hairStyle: 'short', top: PAL.red, topStyle: 'plain', pants: PAL.blue, shoes: PAL.wood[1], ...L};
  const cache = {};
  const get = (dir, f, pose, mood, arm) => {
    const k = [dir, f, pose, mood, arm].join('|');
    if (cache[k]) return cache[k];
    let s;
    if (dir === 'left') s = flip(get('right', f, pose, mood, arm));
    else s = spr(CW, CH, g => body(g.at(OX, OY), L, dir, f, pose, mood, arm), {ax: OX + 7, ay: OY + 22, outline: true, sh: 12});
    return (cache[k] = s);
  };
  const C = {
    L,
    /** {s: sprite, top: px above the anchor to the head top, hand: [dx, dy] held-item offset} */
    frame(o = {}, T = 0) {
      const dir = o.dir || 'down',
        pose = o.pose || 'stand';
      let f = 0,
        dy = 0;
      if (o.walk !== undefined && o.walk !== false && pose === 'stand') f = Math.floor(o.walk * (o.fps || 8)) % 4;
      // talk: seconds since they started talking -> mouth flaps open/closed (front view), 1 px nod on open
      if (o.talk !== undefined && o.talk >= 0 && Math.floor(o.talk * 7) % 2 === 0) o = {...o, mood: 'talk'};
      const s = get(dir, f, pose, o.mood || 'smile', o.arm || 'down');
      // idle breathing: whole sprite never moves; frame 4 = body 1 px down (built below as f=4)
      if (f === 0 && o.walk === undefined && !o.still) {
        const ph = Math.floor(((T + (o.phase ?? L.phase ?? 0)) * 1.25) % 2);
        if (ph === 1) return {s: get(dir, 4, pose, o.mood || 'smile', o.arm || 'down'), top: 23, hand: hand(dir, o.arm), dy};
      }
      return {s, top: 23 + (L.hat ? 3 : 0), hand: hand(dir, o.arm), dy};
    },
    portrait: (mood = 'smile', lt = 1) => portrait(L, mood, lt, pcache),
    sprite: (dir = 'down', f = 0, pose = 'stand', mood = 'smile', arm = 'down') => get(dir, f, pose, mood, arm)
  };
  const pcache = {};
  return C;
}
const hand = (dir, arm) =>
  arm === 'up'
    ? dir === 'left'
      ? [-6, -12]
      : dir === 'right'
        ? [6, -12]
        : [10, -9]
    : dir === 'left'
      ? [-3, -5]
      : dir === 'right'
        ? [3, -5]
        : [6, -5];

// ---------------------------------------------------------------- body
function body(g, L, dir, f, pose, mood, arm) {
  const T = L.top,
    S = L.skin,
    Hr = L.hair,
    Pn = L.pants;
  const breathe = f === 4 ? 1 : 0;
  if (f === 4) f = 0;
  const bob = f === 1 || f === 3 ? -1 : 0;
  const by = bob; // head + torso shift
  const hb = bob + breathe; // head also sinks on the breath frame
  const sit = pose === 'sit';
  const robe = L.topStyle === 'snuggie';
  const side = dir === 'right',
    back = dir === 'up';

  // ---- legs
  if (!sit) {
    const shoe = L.shoes,
      shoeHi = PAL.grey[3];
    if (!side) {
      const lift = [0, 1, 0, 0][f],
        liftR = [0, 0, 0, 1][f];
      g.r(4, 19, 8, 1, Pn[1]);
      legV(g, 4, lift, Pn, shoe, robe);
      legV(g, 9, liftR, Pn, shoe, robe);
      if (!back) {
        g.p(4, 22 - lift, shoeHi);
        g.p(9, 22 - liftR, shoeHi);
      }
    } else {
      // side: far leg (shade) then near leg
      const far = [6, 9, 6, 4][f],
        near = [7, 4, 7, 9][f];
      legS(g, far, Pn[0], Pn[1], shoe);
      legS(g, near, Pn[1], Pn[2], shoe);
      g.r(6, 19, 4, 1, Pn[1]);
    }
  }
  // ---- torso + arms
  const ty = (sit ? 2 : 0) + by + breathe;
  if (!side) {
    // arms behind torso edges
    const sw = [0, -1, 0, 1][f];
    const armUp = arm === 'up';
    armV(g, 1, 12 + ty + (armUp ? 0 : sw), T, S, armUp, false, L);
    armV(g, 13, 12 + ty - (armUp ? 0 : sw), T, S, armUp && !back, true, L);
    g.r(4, 11 + ty, 8, 1, T[2]);
    g.r(3, 12 + ty, 10, 7, T[2]);
    g.vl(3, 12 + ty, 18 + ty, T[1]);
    g.vl(12, 12 + ty, 18 + ty, T[1]);
    g.hl(3, 12, 18 + ty, T[1]);
    if (!back) g.hl(5, 7, 12 + ty, T[3]);
    pattern(g, L, 'front', ty, back);
    if (robe && !sit) {
      g.r(3, 19, 10, 3, T[2]);
      g.hl(3, 12, 21, T[1]);
      g.vl(3, 19, 21, T[1]);
      g.vl(12, 19, 21, T[1]);
    }
    if (!back && L.topStyle !== 'hoodie' && L.topStyle !== 'snuggie') {
      g.hl(6, 9, 11 + ty, T[1]);
      g.hl(7, 8, 11 + ty, S[2]);
    }
    if (L.scarf) {
      g.hl(4, 11, 11 + ty, L.scarf[2]);
      g.hl(4, 11, 12 + ty, L.scarf[1]);
      if (!back) (g.r(9, 13 + ty, 2, 3, L.scarf[2]), g.hl(9, 10, 16 + ty, L.scarf[3]));
    }
  } else {
    const sw = arm === 'up' ? 0 : [0, 2, 0, -2][f];
    g.r(6, 11 + ty, 5, 1, T[2]);
    g.r(5, 12 + ty, 7, 7, T[2]);
    g.vl(5, 12 + ty, 18 + ty, T[1]);
    g.hl(5, 11, 18 + ty, T[1]);
    g.vl(11, 12 + ty, 17 + ty, T[3]);
    pattern(g, L, 'side', ty);
    if (robe && !sit) {
      g.r(5, 19, 7, 3, T[2]);
      g.hl(5, 11, 21, T[1]);
    }
    if (L.scarf) {
      g.hl(6, 11, 11 + ty, L.scarf[2]);
      g.hl(6, 11, 12 + ty, L.scarf[1]);
      g.r(5, 13 + ty, 2, 3, L.scarf[2]);
    }
    // near arm
    if (arm === 'up') {
      g.r(8, 9 + ty, 3, 5, T[3]);
      g.r(10, 7 + ty, 2, 3, T[3]);
      g.r(11, 5 + ty, 2, 2, S[2]);
    } else {
      g.r(7 + sw, 12 + ty, 3, 5, T[3]);
      g.vl(7 + sw, 12 + ty, 16 + ty, T[2]);
      g.r(7 + sw, 17 + ty, 2, 2, S[2]);
      g.p(8 + sw, 18 + ty, S[1]);
    }
  }
  // ---- head
  head(g, L, dir, hb + (sit ? 2 : 0), mood);
}
function legV(g, x, lift, Pn, shoe, robe) {
  if (!robe) {
    g.r(x, 19, 3, 3 - lift, Pn[2]);
    g.vl(x + 2, 19, 21 - lift, Pn[1]);
  }
  g.r(x, 22 - lift, 3, 1, shoe);
}
function legS(g, x, a, b, shoe) {
  g.r(x, 19, 3, 3, b);
  g.vl(x, 19, 21, a);
  g.r(x, 22, 4, 1, shoe);
}
function armV(g, x, y, T, S, up, right, L) {
  if (up) {
    g.r(x, y - 4, 2, 6, T[2]);
    g.vl(right ? x + 1 : x, y - 4, y + 1, T[1]);
    g.r(x, y - 6, 2, 2, S[2]);
    return;
  }
  g.r(x, y, 2, 5, L.topStyle === 'snuggie' ? T[2] : T[2]);
  g.vl(right ? x + 1 : x, y, y + 4, T[1]);
  g.r(x, y + 5, 2, 2, S[2]);
  g.p(right ? x + 1 : x, y + 6, S[1]);
}
function pattern(g, L, view, ty, back) {
  const T = L.top,
    st = L.topStyle,
    W = PAL.white;
  const x0 = view === 'side' ? 5 : 3,
    x1 = view === 'side' ? 11 : 12;
  if (st === 'xmas' || st === 'fairisle') {
    // knit band: zigzag of cream over two rows, dots row under it
    const band = st === 'xmas' ? PAL.cream[4] : PAL.gold[3];
    for (let x = x0 + 1; x < x1; x++) {
      g.p(x, 14 + ty + (x % 2), band);
      if (x % 3 === 0) g.p(x, 17 + ty, st === 'xmas' ? PAL.green[3] : W);
    }
    if (st === 'xmas' && view === 'front' && !back) {
      g.hl(x0 + 1, x1 - 1, 13 + ty, PAL.green[2]);
    }
  } else if (st === 'snowflake') {
    for (let x = x0 + 1; x < x1; x += 2) g.p(x, 13 + ty, W);
    for (let x = x0 + 2; x < x1; x += 2) g.p(x, 17 + ty, W);
    if (view === 'front' && !back) {
      g.p(7, 15 + ty, W);
      g.p(8, 15 + ty, W);
      g.p(7, 14 + ty, PAL.cream[3]);
      g.p(8, 16 + ty, PAL.cream[3]);
      g.p(6, 15 + ty, PAL.cream[3]);
      g.p(9, 15 + ty, PAL.cream[3]);
    }
  } else if (st === 'stripe') {
    for (let y = 13; y <= 17; y += 2) g.hl(x0 + 1, x1 - 1, y + ty, L.stripe || W);
  } else if (st === 'hoodie') {
    if (view === 'front' && !back) {
      g.hl(4, 11, 11 + ty, T[1]);
      g.hl(5, 10, 12 + ty, T[1]);
      g.p(6, 13 + ty, PAL.grey[5]);
      g.p(9, 13 + ty, PAL.grey[5]);
      g.p(6, 14 + ty, PAL.grey[4]);
      g.p(9, 14 + ty, PAL.grey[4]);
      g.hl(5, 10, 16 + ty, T[1]);
      g.r(5, 17 + ty, 6, 1, T[1]);
    } else if (back) {
      g.r(5, 11 + ty, 6, 3, T[1]);
      g.hl(6, 9, 11 + ty, T[3]);
    } else {
      g.r(5, 11 + ty, 3, 3, T[1]);
    }
  } else if (st === 'snuggie') {
    for (let y = 11; y <= 18; y++)
      for (let x = x0 + 1; x < x1; x++) if ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0) g.p(x, y + ty, PAL.ink);
    if (view === 'front' && !back) {
      g.vl(7, 13 + ty, 18 + ty, T[1]);
      g.hl(5, 10, 12 + ty, T[3]);
    }
  }
}
// ---------------------------------------------------------------- head
const HEAD = [
  [4, 11],
  [3, 12],
  [2, 13],
  [2, 13],
  [2, 13],
  [2, 13],
  [2, 13],
  [2, 13],
  [2, 13],
  [3, 12],
  [4, 11]
];
function head(g, L, dir, hy, mood) {
  const S = L.skin,
    H = L.hair,
    side = dir === 'right',
    back = dir === 'up',
    front = dir === 'down';
  const st = L.hairStyle;
  // hair that falls behind the head (drawn first)
  if (st === 'long' || st === 'ponytail') {
    if (front) {
      g.r(1, 4 + hy, 2, 9, H[1]);
      g.r(13, 4 + hy, 2, 9, H[1]);
    } else if (back) g.r(2, 6 + hy, 12, st === 'long' ? 8 : 4, H[1]);
    else if (st === 'long') g.r(2, 4 + hy, 5, 9, H[1]);
    if (st === 'ponytail' && side) g.r(1, 4 + hy, 3, 6, H[1]);
  }
  if (st === 'bun') (g.r(5, -3 + hy, 6, 4, H[2]), g.hl(6, 9, -3 + hy, H[3]));
  // skin
  HEAD.forEach(([a, b], j) => g.hl(a, b, j + hy, S[2]));
  if (front) {
    g.vl(2, 4 + hy, 8 + hy, S[1]);
    g.vl(13, 4 + hy, 8 + hy, S[1]);
    g.hl(4, 11, 10 + hy, S[1]);
  }
  // face
  if (front) faceFront(g, L, hy, mood);
  if (side) {
    g.p(14, 7 + hy, S[2]); // nose
    g.p(14, 8 + hy, S[1]);
    eyeS(g, 11, hy, mood);
    g.p(12, 8 + hy, PAL.blush);
    g.vl(7, 6 + hy, 7 + hy, S[1]); // ear
    g.p(8, 7 + hy, S[1]);
  }
  // hair over the head
  const Hh = H[2],
    Hd = H[1],
    Hl = H[3];
  if (st !== 'bald') {
    if (back) {
      HEAD.forEach(([a, b], j) => j < 10 && g.hl(a, b, j + hy, Hh));
      g.hl(4, 11, 9 + hy, Hd);
      g.hl(5, 8, 1 + hy, Hl);
      g.hl(4, 6, 2 + hy, Hl);
      if (st === 'messy') (g.p(4, -1 + hy, Hh), g.p(8, -1 + hy, Hh), g.p(11, -1 + hy, Hh));
    } else if (front) {
      for (let j = 0; j < 3; j++) g.hl(HEAD[j][0], HEAD[j][1], j + hy, Hh);
      const fr =
        st === 'messy'
          ? [1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1]
          : st === 'bob' || st === 'long'
            ? [1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1]
            : [1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1];
      fr.forEach((v, i) => v && g.p(2 + i, 3 + hy, Hh));
      g.vl(2, 3 + hy, st === 'bob' || st === 'long' ? 9 + hy : 6 + hy, Hh);
      g.vl(13, 3 + hy, st === 'bob' || st === 'long' ? 9 + hy : 6 + hy, Hh);
      if (st === 'bob' || st === 'long') (g.vl(3, 4 + hy, 5 + hy, Hh), g.vl(12, 4 + hy, 5 + hy, Hh));
      g.p(4, 4 + hy, Hd);
      g.hl(5, 8, 1 + hy, Hl);
      g.hl(4, 6, 2 + hy, Hl);
      if (st === 'messy') (g.p(4, -1 + hy, Hh), g.p(8, -1 + hy, Hh), g.p(11, -1 + hy, Hh), g.p(7, -1 + hy, Hd));
    } else {
      // side: cap + back of head
      for (let j = 0; j < 3; j++) g.hl(HEAD[j][0], HEAD[j][1], j + hy, Hh);
      g.hl(2, 13, 3 + hy, Hh);
      g.p(12, 3 + hy, S[2]);
      g.r(2, 4 + hy, 5, st === 'bob' || st === 'long' ? 6 : 4, Hh);
      g.hl(3, 4, 9 + hy, st === 'bob' || st === 'long' ? Hh : S[2]);
      g.vl(2, 4 + hy, 8 + hy, Hd);
      g.hl(6, 9, 1 + hy, Hl);
      if (st === 'messy') (g.p(5, -1 + hy, Hh), g.p(9, -1 + hy, Hh), g.p(12, 0 + hy, Hh));
    }
  } else {
    // bald on top, hair ring at the sides/back
    if (front) {
      g.vl(2, 4 + hy, 7 + hy, Hh);
      g.vl(13, 4 + hy, 7 + hy, Hh);
      g.hl(5, 6, 1 + hy, S[3]);
    } else if (back) {
      g.r(2, 4 + hy, 12, 5, Hh);
      g.hl(4, 11, 9 + hy, Hd);
      g.hl(5, 7, 1 + hy, S[3]);
    } else {
      g.r(2, 4 + hy, 5, 5, Hh);
      g.hl(6, 8, 1 + hy, S[3]);
    }
  }
  if (L.beard) {
    const B = L.beard;
    if (front) {
      g.r(3, 8 + hy, 10, 2, B[2]);
      g.r(4, 10 + hy, 8, 2, B[2]);
      g.hl(5, 10, 12 + hy, B[1]);
      g.vl(2, 6 + hy, 8 + hy, B[2]);
      g.vl(13, 6 + hy, 8 + hy, B[2]);
      g.hl(7, 8, 9 + hy, mood === 'shock' ? PAL.ink : B[1]);
      g.hl(6, 9, 8 + hy, B[3]);
    } else if (side) {
      g.r(8, 8 + hy, 6, 3, B[2]);
      g.r(7, 6 + hy, 2, 3, B[2]);
      g.hl(9, 12, 11 + hy, B[1]);
    }
  }
  if (L.glasses && !back) {
    const gc = PAL.ink;
    if (front) {
      g.hl(4, 6, 5 + hy, gc);
      g.hl(9, 11, 5 + hy, gc);
      g.vl(4, 5 + hy, 7 + hy, gc);
      g.vl(6, 5 + hy, 7 + hy, gc);
      g.vl(9, 5 + hy, 7 + hy, gc);
      g.vl(11, 5 + hy, 7 + hy, gc);
      g.hl(4, 6, 8 + hy, gc);
      g.hl(9, 11, 8 + hy, gc);
      g.hl(7, 8, 6 + hy, gc);
      g.p(5, 6 + hy, PAL.white);
      g.p(10, 6 + hy, PAL.white);
    } else {
      g.r(10, 5 + hy, 3, 4, gc);
      g.p(11, 6 + hy, PAL.white);
      g.p(11, 7 + hy, PAL.ink);
      g.hl(7, 9, 6 + hy, gc);
    }
  }
  if (L.headset) {
    const c = PAL.grey[1];
    if (front || back) {
      g.hl(3, 12, -1 + hy, c);
      g.vl(2, 0 + hy, 3 + hy, c);
      g.vl(13, 0 + hy, 3 + hy, c);
      g.r(1, 4 + hy, 2, 4, PAL.grey[2]);
      g.r(13, 4 + hy, 2, 4, PAL.grey[2]);
      g.p(1, 5 + hy, L.headsetLed || PAL.led[3]);
      g.p(14, 5 + hy, L.headsetLed || PAL.led[3]);
      if (front) (g.hl(11, 12, 9 + hy, c), g.p(10, 9 + hy, PAL.grey[3]));
    } else {
      g.hl(4, 11, -1 + hy, c);
      g.r(6, 4 + hy, 3, 4, PAL.grey[2]);
      g.p(7, 5 + hy, L.headsetLed || PAL.led[3]);
      g.line(9, 8 + hy, 12, 9 + hy, c);
    }
  }
  hat(g, L, dir, hy);
}
function faceFront(g, L, hy, mood) {
  const S = L.skin,
    ink = PAL.ink;
  if (mood === 'shock') {
    g.r(4, 5 + hy, 2, 3, PAL.white);
    g.r(10, 5 + hy, 2, 3, PAL.white);
    g.p(5, 6 + hy, ink);
    g.p(10, 6 + hy, ink);
    g.r(7, 8 + hy, 2, 2, PAL.red[0]);
  } else if (mood === 'happy') {
    (g.p(4, 7 + hy, ink), g.p(5, 6 + hy, ink), g.p(6, 7 + hy, ink));
    (g.p(9, 7 + hy, ink), g.p(10, 6 + hy, ink), g.p(11, 7 + hy, ink));
    g.hl(7, 8, 9 + hy, PAL.red[1]);
  } else if (mood === 'talk') {
    g.vl(5, 6 + hy, 7 + hy, ink);
    g.vl(10, 6 + hy, 7 + hy, ink);
    g.p(5, 6 + hy, PAL.inkSoft);
    g.p(10, 6 + hy, PAL.inkSoft);
    g.r(7, 8 + hy, 2, 2, PAL.red[0]);
    g.hl(7, 8, 9 + hy, PAL.red[2]);
  } else if (mood === 'tired') {
    g.hl(4, 6, 7 + hy, ink);
    g.hl(9, 11, 7 + hy, ink);
    g.hl(4, 6, 6 + hy, S[1]);
    g.hl(9, 11, 6 + hy, S[1]);
    g.hl(7, 8, 9 + hy, S[0]);
  } else if (mood === 'angry') {
    g.vl(5, 6 + hy, 7 + hy, ink);
    g.vl(10, 6 + hy, 7 + hy, ink);
    (g.p(4, 5 + hy, ink), g.p(6, 5 + hy, S[0]));
    (g.p(11, 5 + hy, ink), g.p(9, 5 + hy, S[0]));
    g.hl(7, 8, 9 + hy, PAL.red[0]);
  } else if (mood === 'sad') {
    g.vl(5, 6 + hy, 7 + hy, ink);
    g.vl(10, 6 + hy, 7 + hy, ink);
    (g.p(4, 5 + hy, S[0]), g.p(11, 5 + hy, S[0]));
    (g.p(7, 9 + hy, S[0]), g.p(8, 9 + hy, S[0]));
  } else {
    // smile (default): tall eyes with a catch light, little mouth
    g.vl(5, 6 + hy, 7 + hy, ink);
    g.vl(10, 6 + hy, 7 + hy, ink);
    g.p(5, 6 + hy, PAL.inkSoft);
    g.p(10, 6 + hy, PAL.inkSoft);
    if (mood === 'smile') g.hl(7, 8, 9 + hy, S[0]);
  }
  if (mood !== 'shock') {
    g.p(4, 8 + hy, PAL.blush);
    g.p(11, 8 + hy, PAL.blush);
  }
}
function eyeS(g, x, hy, mood) {
  if (mood === 'tired') return g.hl(x - 1, x, 7 + hy, PAL.ink);
  if (mood === 'shock') return (g.r(x - 1, 5 + hy, 2, 3, PAL.white), g.p(x, 6 + hy, PAL.ink));
  g.vl(x, 6 + hy, 7 + hy, PAL.ink);
}
function hat(g, L, dir, hy) {
  const front = dir === 'down',
    side = dir === 'right',
    back = dir === 'up';
  if (L.hat === 'santa') {
    const R = PAL.red,
      W = PAL.cream;
    // cone flopping to the right
    g.r(3, -1 + hy, 10, 2, R[2]);
    g.r(4, -3 + hy, 8, 2, R[2]);
    g.r(6, -4 + hy, 6, 1, R[2]);
    g.r(9, -5 + hy, 4, 1, R[2]);
    g.r(12, -4 + hy, 2, 2, R[1]);
    g.hl(5, 8, -3 + hy, R[3]);
    g.hl(4, 6, -1 + hy, R[3]);
    g.r(13, -3 + hy, 3, 3, W[4]);
    g.p(15, -1 + hy, W[2]);
    // brim
    g.r(2, 1 + hy, 12, 2, W[4]);
    g.hl(2, 13, 2 + hy, W[2]);
    g.p(4, 1 + hy, W[2]);
    g.p(9, 1 + hy, W[2]);
    if (side) g.r(13, 1 + hy, 1, 2, W[3]);
  } else if (L.hat === 'beanie') {
    const B = L.hatCol || PAL.green;
    g.r(3, -2 + hy, 10, 3, B[2]);
    g.r(2, 1 + hy, 12, 2, B[1]);
    g.hl(4, 7, -2 + hy, B[3]);
    for (let x = 3; x < 13; x += 2) g.p(x, 2 + hy, B[0]);
    g.r(7, -4 + hy, 2, 2, PAL.cream[4]);
  } else if (L.hat === 'antlers') {
    const A = PAL.wood;
    g.vl(3, -4 + hy, 0 + hy, A[3]);
    g.p(2, -3 + hy, A[3]);
    g.p(4, -2 + hy, A[3]);
    g.vl(12, -4 + hy, 0 + hy, A[3]);
    g.p(13, -3 + hy, A[3]);
    g.p(11, -2 + hy, A[3]);
  }
}

// ---------------------------------------------------------------- portrait (34x34, for dialogue boxes)
function portrait(L, mood, lt, pc) {
  const k = mood + (lt % 0.5 < 0.25 ? 'a' : 'b');
  const talking = mood.endsWith('!');
  const md = mood.replace('!', '');
  const key = md + (talking ? (Math.floor(lt * 8) % 2 ? 'o' : 'c') : '');
  if (pc[key]) return pc[key];
  const c = canvas(34, 34);
  const g = painter(c.getContext('2d'));
  const S = L.skin,
    H = L.hair,
    T = L.top;
  // shoulders
  g.ell(17, 33, 14, 7, T[2]);
  g.hl(6, 27, 28, T[3]);
  if (L.topStyle === 'xmas' || L.topStyle === 'fairisle' || L.topStyle === 'snowflake')
    for (let x = 6; x < 29; x += 2) g.p(x, 31 + (x % 4 ? 0 : 1), L.topStyle === 'fairisle' ? PAL.gold[3] : PAL.cream[4]);
  if (L.topStyle === 'hoodie') (g.ell(17, 28, 9, 3, T[1]), g.vl(13, 29, 33, PAL.grey[5]), g.vl(21, 29, 33, PAL.grey[5]));
  if (L.scarf) (g.r(9, 25, 16, 3, L.scarf[2]), g.hl(9, 24, 27, L.scarf[1]));
  // neck
  g.r(14, 23, 6, 4, S[1]);
  // hair behind
  if (L.hairStyle === 'long' || L.hairStyle === 'bob') g.r(5, 9, 24, L.hairStyle === 'long' ? 20 : 14, H[1]);
  if (L.hairStyle === 'bun') g.ell(17, 3, 5, 3, H[2]);
  // head
  g.ell(17, 14, 11, 10, S[2]);
  g.ell(17, 15, 10, 9, S[2]);
  g.hl(10, 24, 24, S[1]);
  g.vl(6, 12, 18, S[1]);
  g.vl(28, 12, 18, S[1]);
  // ears
  g.r(5, 14, 2, 4, S[1]);
  g.r(28, 14, 2, 4, S[1]);
  // eyes / mouth
  const ink = PAL.ink;
  const ey = 15;
  const eye = x => {
    if (md === 'tired') return (g.hl(x - 1, x + 2, ey + 1, ink), g.hl(x - 1, x + 2, ey, S[1]));
    if (md === 'happy') return (g.p(x - 1, ey + 1, ink), g.hl(x, x + 1, ey, ink), g.p(x + 2, ey + 1, ink));
    if (md === 'shock') return (g.r(x - 1, ey - 1, 4, 5, PAL.white), g.r(x, ey, 2, 2, ink));
    g.r(x, ey - 1, 2, 4, ink);
    g.p(x, ey - 1, PAL.white);
    if (md === 'angry') g.line(x - 2, ey - 3, x + 2, ey - 2, ink);
  };
  eye(11);
  eye(21);
  if (md !== 'shock') (g.r(8, 19, 3, 1, PAL.blush), g.r(23, 19, 3, 1, PAL.blush));
  const mouthOpen = talking && key.endsWith('o');
  if (md === 'shock') (g.r(15, 20, 4, 3, PAL.red[0]), g.hl(16, 17, 22, PAL.red[2]));
  else if (mouthOpen) (g.r(15, 20, 4, 2, PAL.red[0]), g.hl(16, 17, 21, PAL.red[2]));
  else if (md === 'happy' || md === 'smile') (g.hl(15, 18, 20, PAL.red[1]), g.p(14, 19, PAL.red[1]), g.p(19, 19, PAL.red[1]));
  else if (md === 'sad') (g.hl(15, 18, 21, S[0]), g.p(14, 22, S[0]), g.p(19, 22, S[0]));
  else g.hl(15, 18, 21, S[0]);
  // beard
  if (L.beard) {
    const B = L.beard;
    g.ell(17, 21, 10, 5, B[2]);
    g.r(7, 15, 3, 6, B[2]);
    g.r(25, 15, 3, 6, B[2]);
    g.hl(13, 21, 18, B[2]);
    g.hl(14, 20, 19, B[1]);
    if (md === 'shock') g.r(15, 20, 4, 3, PAL.red[0]);
    else g.hl(15, 18, 21, mouthOpen ? PAL.red[0] : B[1]);
    g.hl(12, 16, 17, B[3]);
  }
  // hair cap
  if (L.hairStyle !== 'bald') {
    g.ell(17, 8, 12, 6, H[2]);
    g.r(5, 8, 3, L.hairStyle === 'long' || L.hairStyle === 'bob' ? 14 : 8, H[2]);
    g.r(27, 8, 3, L.hairStyle === 'long' || L.hairStyle === 'bob' ? 14 : 8, H[2]);
    // fringe
    const fr = L.hairStyle === 'messy' ? [0, 2, 1, 3, 0, 2, 1, 3, 0, 2] : [2, 2, 3, 1, 0, 0, 1, 3, 2, 2];
    fr.forEach((d, i) => g.r(8 + i * 2, 11, 2, d + 1, H[2]));
    g.hl(10, 16, 4, H[3]);
    g.hl(8, 12, 5, H[3]);
    if (L.hairStyle === 'messy') for (const x of [9, 15, 21, 25]) g.r(x, 1, 2, 3, H[2]);
  } else {
    g.r(5, 10, 3, 6, H[2]);
    g.r(27, 10, 3, 6, H[2]);
    g.hl(12, 16, 6, S[3]);
    g.hl(13, 15, 5, S[3]);
  }
  if (L.glasses) {
    for (const x of [9, 19]) {
      g.r(x, 12, 7, 1, ink);
      g.r(x, 18, 7, 1, ink);
      g.vl(x, 12, 18, ink);
      g.vl(x + 6, 12, 18, ink);
    }
    g.hl(16, 18, 14, ink);
  }
  if (L.headset) {
    g.hl(8, 26, 2, PAL.grey[1]);
    g.r(4, 12, 4, 8, PAL.grey[2]);
    g.r(26, 12, 4, 8, PAL.grey[2]);
    g.p(5, 14, PAL.led[3]);
    g.p(28, 14, PAL.led[3]);
  }
  if (L.hat === 'antlers') {
    for (const [x, d] of [
      [8, -1],
      [26, 1]
    ]) {
      g.vl(x, 0, 6, PAL.wood[3]);
      g.p(x - d, 2, PAL.wood[3]);
      g.p(x - d * 2, 1, PAL.wood[3]);
      g.p(x + d, 3, PAL.wood[3]);
    }
  }
  if (L.hat === 'santa') {
    const R = PAL.red;
    g.ell(17, 4, 12, 4, R[2]);
    g.r(14, 0, 14, 4, R[2]);
    g.r(26, 1, 5, 4, R[1]);
    g.hl(10, 18, 2, R[3]);
    g.ell(30, 6, 3, 3, PAL.cream[4]);
    g.r(5, 8, 24, 4, PAL.cream[4]);
    g.hl(5, 28, 11, PAL.cream[2]);
  } else if (L.hat === 'beanie') {
    const B = L.hatCol || PAL.green;
    g.ell(17, 4, 12, 5, B[2]);
    g.r(5, 6, 24, 4, B[1]);
    g.hl(9, 15, 2, B[3]);
  }
  outline(c, PAL.ink);
  pc[key] = c;
  return c;
}
