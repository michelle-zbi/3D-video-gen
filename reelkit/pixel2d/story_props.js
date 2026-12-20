// reelkit/pixel2d/story_props.js — holiday-story props and full-screen UI painters (original designs), first used by
// reels/homeforxmas_px. Sprites are world-scale unless noted; UI painters draw on a painter g at buffer px.
//   contestSign(lines)  inflatable(k)  newsVan()  plinth(name)  stanchion()  ropeSprite(w)  noTouch()  reindeer()  confettiAt(g, ...)
//   phoneForm(g, x, y, lt, o)  postCard(g, x, y, lt, o)  weatherCard(g, B, lt, o)  lowerThird(g, x, y, w, lt, o)
import {PAL, mix} from './palette.js';
import {spr} from './sprite.js';
import {text, textW, big} from './font.js';

const memo = {};
const M = (k, fn) => memo[k] || (memo[k] = fn());
const H = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** wooden yard sign on two posts, snow on top, red/green trim; lines of text (5x7 font) */
export const contestSign = (lines = ['HOLIDAY LIGHTS', 'CONTEST', '1ST PRIZE $500']) =>
  M('sign' + lines.join('/'), () => {
    const w = Math.max(...lines.map(l => textW(l))) + 16,
      h = lines.length * 10 + 12;
    return spr(
      w + 2,
      h + 20,
      g => {
        g.r(8, h, 4, 18, PAL.wood[2]);
        g.r(w - 10, h, 4, 18, PAL.wood[2]);
        g.r(1, 1, w, h, PAL.red[2]);
        g.r(3, 3, w - 4, h - 4, PAL.green[2]);
        g.r(4, 4, w - 6, h - 6, PAL.cream[4]);
        for (let x = 2; x < w; x += 4) g.p(x, 2, PAL.gold[3]);
        lines.forEach((l, i) => {
          const tw = textW(l);
          text(g, l, 1 + Math.round((w - tw) / 2), 7 + i * 10, i === lines.length - 1 ? PAL.red[2] : PAL.green[1]);
        });
        // snow cap + holly
        g.r(0, 0, w + 2, 2, PAL.snow[4]);
        for (let x = 2; x < w; x += 7) g.p(x, 2, PAL.snow[3]);
        g.grid(['##.##', '.###.', '..#..'], {'#': PAL.green[3]}, 3, 3);
        g.p(5, 5, PAL.red[3]);
      },
      {ax: Math.floor(w / 2) + 1, ay: h + 19, outline: true, sh: w - 8}
    );
  });

/** the Hendersons' inflatable: an original green grump in a Santa suit. k = 0 upright .. 1 flat on the lawn */
export const inflatable = (k = 0) => {
  const q = Math.round(Math.min(1, Math.max(0, k)) * 6) / 6;
  return M('infl' + q, () => {
    const W = 50,
      Hh = 64;
    return spr(
      W,
      Hh,
      g => {
        const sq = 1 - q * 0.82; // height scale
        const lean = Math.round(q * 9); // slumps sideways
        const top = Math.round(Hh - 4 - (Hh - 8) * sq);
        const y = t => Math.round(top + (Hh - 4 - top) * t); // t: 0 head top .. 1 feet
        const cx = 25;
        // body (red suit), widening as it collapses
        const wide = 1 + q * 0.7;
        for (let t = 0.38; t <= 1; t += 0.01) {
          const hw = Math.round((9 + (t - 0.38) * 10) * wide);
          g.hl(cx - hw + Math.round(lean * (1 - t)), cx + hw + Math.round(lean * (1 - t)), y(t), t > 0.85 ? PAL.ink : PAL.red[2]);
        }
        // white trim + belt
        g.hl(cx - Math.round(13 * wide) + Math.round(lean * 0.3), cx + Math.round(13 * wide) + Math.round(lean * 0.3), y(0.7), PAL.ink);
        g.r(cx - 2 + Math.round(lean * 0.3), y(0.7), 4, 1, PAL.gold[3]);
        g.vl(cx + Math.round(lean * 0.5), y(0.42), y(0.68), PAL.cream[4]);
        // head: green, fuzzy, grumpy
        const hx = cx + lean,
          hy = y(0.2);
        const hr = Math.max(3, Math.round(9 * Math.max(0.45, sq)));
        g.ell(hx, hy, hr + 1, hr, PAL.green[3]);
        for (let i = 0; i < 6; i++) g.p(hx - hr + i * Math.round((2 * hr) / 5), hy - hr + (i % 2), PAL.green[4]);
        if (q < 0.9) {
          g.hl(hx - 4, hx - 2, hy - 2, PAL.ink); // scowling brows
          g.hl(hx + 2, hx + 4, hy - 2, PAL.ink);
          g.p(hx - 3, hy - 1, PAL.gold[3]);
          g.p(hx + 3, hy - 1, PAL.gold[3]);
          g.line(hx - 3, hy + 3, hx + 3, hy + 2, PAL.ink);
        }
        // Santa hat, drooping more as it deflates
        g.r(hx - hr, hy - hr - 2, hr * 2 + 1, 3, PAL.cream[4]);
        g.line(hx - hr + 2, hy - hr - 3, hx + hr + 2 + Math.round(q * 6), hy - hr - 9 + Math.round(q * 10), PAL.red[2]);
        g.ell(hx - 1, hy - hr - 5 + Math.round(q * 3), hr - 1, 3, PAL.red[2]);
        g.ell(hx + hr + 3 + Math.round(q * 6), hy - hr - 9 + Math.round(q * 10), 2, 2, PAL.cream[4]);
        // tether lines
        g.line(4, Hh - 2, cx - 9, y(0.6), PAL.grey[4]);
        g.line(W - 5, Hh - 2, cx + 9, y(0.6), PAL.grey[4]);
        g.r(cx - 12, Hh - 3, 24, 2, PAL.grey[1]); // fan base
      },
      {ax: 25, ay: Hh - 2, outline: true, sh: 34}
    );
  });
};

export const newsVan = () =>
  M('van', () =>
    spr(
      78,
      56,
      g => {
        // dish on the roof
        g.vl(54, 4, 14, PAL.grey[2]);
        g.ell(54, 5, 8, 3, PAL.grey[4]);
        g.hl(47, 61, 5, PAL.grey[5]);
        // body
        g.r(2, 14, 74, 30, PAL.white);
        g.r(2, 14, 74, 2, PAL.snow[4]);
        g.r(56, 18, 16, 10, PAL.glass[1]); // windscreen
        g.hl(57, 64, 19, PAL.glass[2]);
        g.r(2, 32, 74, 5, PAL.blue[2]);
        g.hl(2, 75, 31, PAL.red[2]);
        // big "5" logo and NEWS
        g.r(8, 17, 18, 13, PAL.blue[2]);
        g.grid(
          ['#####', '#....', '####.', '....#', '#...#', '.###.'].map(r => r.replace(/#/g, '#')),
          {'#': PAL.white},
          10,
          19
        );
        g.grid(['#####', '#....', '####.', '....#', '#...#', '.###.'], {'#': PAL.white}, 11, 19);
        text(g, 'NEWS', 29, 20, PAL.blue[2]);
        text(g, 'LIVE', 29, 33, PAL.white);
        g.r(70, 36, 6, 3, PAL.warm[3]);
        g.E.r(70, 36, 6, 3, PAL.warm[3]);
        g.r(8, 42, 12, 10, PAL.ink);
        g.r(56, 42, 12, 10, PAL.ink);
        g.r(11, 45, 6, 4, PAL.grey[2]);
        g.r(59, 45, 6, 4, PAL.grey[2]);
      },
      {ax: 39, ay: 52, outline: true, sh: 70}
    )
  );

/** stone plinth with the trophy and a brass plaque */
export const plinth = (name = 'THE TYLER') =>
  M('plinth' + name, () =>
    spr(
      64,
      72,
      g => {
        g.ctx.translate(10, 0);
        g.E.ctx.translate(10, 0);
        const G = PAL.gold;
        // trophy
        g.r(12, 2, 20, 3, G[3]);
        g.ell(22, 9, 10, 7, G[2]);
        g.r(13, 3, 18, 7, G[2]);
        g.hl(15, 19, 4, G[4]);
        g.vl(16, 5, 11, G[4]);
        g.r(8, 4, 4, 7, G[2]);
        g.r(32, 4, 4, 7, G[1]);
        g.r(20, 16, 4, 6, G[1]);
        g.r(15, 22, 14, 5, PAL.wood[2]);
        g.E.p(16, 5, G[4]);
        // plinth
        g.r(4, 27, 36, 4, PAL.grey[5]);
        g.r(6, 31, 32, 36, PAL.grey[4]);
        g.vl(37, 31, 66, PAL.grey[3]);
        g.r(2, 66, 40, 5, PAL.grey[4]);
        g.hl(2, 41, 66, PAL.grey[5]);
        // plaque
        const tw = textW(name);
        const pw = Math.max(26, tw + 4);
        g.r(22 - Math.round(pw / 2), 40, pw, 11, G[2]);
        g.hl(22 - Math.round(pw / 2), 22 + Math.round(pw / 2) - 1, 40, G[3]);
        text(g, name, 22 - Math.round(tw / 2), 42, PAL.ink);
        // snow on top edge
        g.hl(4, 39, 26, PAL.snow[4]);
      },
      {ax: 32, ay: 70, outline: true, sh: 40}
    )
  );
export const stanchion = () =>
  M('stan', () =>
    spr(
      8,
      26,
      g => {
        g.ell(3.5, 2, 2, 2, PAL.gold[3]);
        g.r(3, 4, 2, 18, PAL.gold[2]);
        g.r(0, 22, 8, 3, PAL.gold[1]);
      },
      {ax: 4, ay: 24, outline: true, sh: 8}
    )
  );
export const ropeSprite = (w = 30) =>
  M('rope' + w, () =>
    spr(
      w,
      8,
      g => {
        for (let x = 0; x < w; x++) {
          const y = Math.round(1 + Math.sin((x / (w - 1)) * Math.PI) * 4);
          g.r(x, y, 1, 2, PAL.red[1]);
          g.p(x, y, PAL.red[3]);
        }
      },
      {ax: 0, ay: 0}
    )
  );
export const noTouch = () =>
  M('notouch', () =>
    spr(
      42,
      34,
      g => {
        g.r(19, 18, 3, 15, PAL.grey[2]);
        g.r(1, 1, 40, 19, PAL.white);
        g.r(2, 2, 38, 17, PAL.red[2]);
        text(g, 'DO NOT', 4, 3, PAL.white);
        text(g, 'TOUCH', 7, 11, PAL.white);
        g.hl(1, 40, 0, PAL.snow[4]);
      },
      {ax: 21, ay: 32, outline: true}
    )
  );
/** a light-up wire reindeer (white emissive lines) */
export const reindeer = () =>
  M('deer', () =>
    spr(
      26,
      26,
      g => {
        const L = (a, b, c, d) => (g.line(a, b, c, d, PAL.cream[4]), g.E.line(a, b, c, d, PAL.cream[4]));
        L(4, 12, 18, 12);
        L(4, 12, 4, 17);
        L(18, 12, 18, 17);
        L(4, 17, 18, 17);
        L(5, 17, 4, 24);
        L(8, 17, 8, 24);
        L(15, 17, 15, 24);
        L(18, 17, 19, 24);
        L(18, 12, 20, 6);
        L(20, 6, 24, 7);
        L(20, 6, 19, 2);
        L(19, 3, 17, 1);
        L(19, 3, 22, 1);
        g.p(24, 7, PAL.red[3]);
        g.E.p(24, 7, PAL.red[3]);
      },
      {ax: 12, ay: 25}
    )
  );

/** confetti over the frame (pure function of t), buffer px */
export function confetti(g, B, t, n = 40, seed = 1) {
  const cols = [PAL.red[3], PAL.gold[3], PAL.green[4], PAL.white, PAL.led[3]];
  for (let i = 0; i < n; i++) {
    const x = Math.round(H(i * 3.7 + seed) * B.w + Math.sin(t * 3 + i) * 3);
    const y = Math.round(-10 + (H(i * 9.1 + seed) * 0.5 + t * (0.8 + H(i) * 0.6)) * B.h * 0.7);
    if (y < 0 || y > B.h) continue;
    g.r(x, y, 2, (Math.floor(t * 8 + i) % 2) + 1, cols[i % cols.length]);
  }
}

// ---------------------------------------------------------------- full-screen UI (draw with P.draw(fn, {ui: true}))
/** a phone in a hand, showing the lights-contest entry form; lt drives typing, k = 0..1 SUBMIT pressed */
export function phoneForm(g, x, y, lt, {submitAt = 1.4, address = '14 MAPLE CT'} = {}) {
  const w = 104,
    h = 168;
  g.r(x + 2, y, w - 4, h, PAL.ink);
  g.r(x, y + 2, w, h - 4, PAL.ink);
  g.r(x + 4, y + 8, w - 8, h - 16, PAL.cream[4]);
  g.r(x + 38, y + 3, 28, 2, PAL.grey[1]);
  // header
  g.r(x + 4, y + 8, w - 8, 16, PAL.green[2]);
  text(g, 'HOA LIGHTS', x + 10, y + 13, PAL.white);
  g.grid(['..#..', '.###.', '#####'], {'#': PAL.gold[3]}, x + 82, y + 13);
  // fields
  const field = (label, val, yy, n) => {
    text(g, label, x + 9, yy, PAL.grey[2]);
    g.r(x + 8, yy + 9, w - 16, 12, PAL.white);
    g.hl(x + 8, x + w - 9, yy + 20, PAL.grey[4]);
    text(g, val.slice(0, Math.max(0, n)), x + 11, yy + 12, PAL.ink);
  };
  const tN = Math.floor(Math.max(0, lt) * 18);
  field('ENTRY', 'TYLER', y + 30, tN);
  field('ADDRESS', address, y + 56, tN - 5);
  // photo of the house with the purple window
  text(g, 'PHOTO', x + 9, y + 82, PAL.grey[2]);
  g.r(x + 8, y + 91, w - 16, 40, PAL.night[1]);
  g.r(x + 30, y + 106, 44, 24, PAL.siding[1]);
  for (let i = 0; i < 4; i++) g.hl(x + 26 + i, x + 77 - i, y + 102 + i, PAL.snow[3]);
  g.r(x + 34, y + 110, 8, 7, PAL.warm[3]);
  g.r(x + 62, y + 110, 9, 8, PAL.led[2]);
  (g.E || g).r(x + 62, y + 110, 9, 8, PAL.led[2]);
  g.r(x + 34, y + 121, 8, 7, PAL.warm[3]);
  g.r(x + 50, y + 120, 6, 10, PAL.red[2]);
  for (let i = 0; i < 6; i++) g.p(x + 31 + i * 8, y + 106, BUL[i % 4]);
  // SUBMIT
  const pressed = lt >= submitAt;
  const by = y + 138 + (pressed ? 1 : 0);
  g.r(x + 14, by, w - 28, 16, pressed ? PAL.green[1] : PAL.green[3]);
  if (!pressed) g.hl(x + 14, x + w - 15, by, PAL.green[4]);
  text(g, pressed ? 'SENT!' : 'SUBMIT', x + 14 + Math.round((w - 28 - textW(pressed ? 'SENT!' : 'SUBMIT')) / 2), by + 5, PAL.white);
  // thumb
  const tx = x + 62 - Math.round(Math.max(0, submitAt - lt) * 20),
    ty = y + 150 + Math.round(Math.max(0, submitAt - lt) * 30);
  if (lt > submitAt - 0.6 && lt < submitAt + 0.4) {
    g.r(tx, ty, 12, 22, PAL.skin[2]);
    g.r(tx + 1, ty - 2, 10, 3, PAL.skin[2]);
    g.r(tx + 2, ty - 1, 7, 4, PAL.skin[3]);
    g.vl(tx + 11, ty, ty + 21, PAL.skin[1]);
  }
}
const BUL = [PAL.red[3], PAL.gold[3], PAL.green[4], PAL.blue[4]];

/** a generic social post card (no real logos): name, text lines, inline icons ('trophy', 'heart'), reactions */
export function postCard(g, x, y, lt, {name = 'DEB K.', lines = [], likes = 47, w = 146} = {}) {
  const h = 26 + lines.length * 10 + 16;
  const pop = lt < 0 ? null : lt < 0.06 ? 5 : lt < 0.12 ? -2 : 0;
  if (pop === null) return;
  y += pop;
  g.r(x + 1, y, w - 2, h, PAL.ink);
  g.r(x, y + 1, w, h - 2, PAL.ink);
  g.r(x + 1, y + 1, w - 2, h - 2, PAL.white);
  g.r(x + 1, y + 1, w - 2, 9, PAL.blue[2]);
  text(g, 'FEED', x + 5, y + 2, PAL.white);
  // avatar + name
  g.ell(x + 10, y + 17, 5, 5, PAL.hairBlonde[2]);
  g.ell(x + 10, y + 18, 3, 3, PAL.tan[2]);
  text(g, name, x + 19, y + 13, PAL.ink);
  text(g, '2M', x + w - 18, y + 13, PAL.grey[3]);
  let yy = y + 26;
  for (const ln of lines) {
    let xx = x + 6;
    for (const tok of ln.split(/(\[[a-z]+\])/)) {
      if (tok === '[trophy]') {
        g.grid(['#####', '#####', '.###.', '..#..', '.###.'], {'#': PAL.gold[3]}, xx, yy + 1);
        xx += 7;
      } else if (tok === '[heart]') {
        g.grid(['##.##', '#####', '.###.', '..#..'], {'#': PAL.led[2]}, xx, yy + 1);
        xx += 7;
      } else if (tok) xx += text(g, tok, xx, yy, PAL.ink) + 1;
    }
    yy += 10;
  }
  // reactions tick up
  const n = Math.round(likes * Math.min(1, Math.max(0, lt) / 1.2));
  g.hl(x + 4, x + w - 5, yy + 1, PAL.grey[5]);
  g.grid(['##.##', '#####', '.###.', '..#..'], {'#': PAL.red[3]}, x + 6, yy + 5);
  text(g, String(n), x + 14, yy + 4, PAL.grey[2]);
  text(g, 'COMMENTS ' + Math.round(n / 4), x + 50, yy + 4, PAL.grey[2]);
}

/** the weather card behind the presenter: header, big temperature, snowflake, line, scrolling ticker */
export function weatherCard(g, B, lt, {temp = '31°', line = 'FLURRIES OVERNIGHT', ticker = "WE'LL BE RIGHT BACK", safeW = 153} = {}) {
  // sky-blue map background with a pixel state outline and snow dots
  for (let y = 0; y < B.h; y++) g.hl(0, B.w - 1, y, mix(PAL.blue[2], PAL.blue[3], y / B.h));
  // map grid + pressure lines so the card isn't one flat colour
  for (let x = 0; x < B.w; x += 12) g.vl(x, 0, B.h - 1, mix(PAL.blue[2], PAL.blue[3], 0.5));
  for (let y = 0; y < B.h; y += 12) g.hl(0, B.w - 1, y, mix(PAL.blue[2], PAL.blue[3], 0.5));
  for (let k = 0; k < 3; k++) for (let x = 0; x < B.w; x++) g.p(x, Math.round(170 + k * 18 + Math.sin(x / 14 + k) * 6), PAL.blue[4]);
  for (let i = 0; i < 60; i++) {
    const sx = Math.floor(H(i * 3.3) * B.w),
      sy = Math.floor((H(i * 7.7) * B.h + lt * 12) % B.h);
    g.p(sx, sy, PAL.blue[4]);
  }
  // a snowy region on the map with a jagged coast
  for (let x = 10; x < 160; x++)
    g.vl(x, 120 + Math.round(Math.abs(Math.sin(x * 0.21)) * 5), 189 - Math.round(Math.abs(Math.cos(x * 0.13)) * 6), PAL.snow[3]);
  for (let x = 10; x < 160; x += 3) g.p(x, 124 + Math.round(Math.abs(Math.sin(x * 0.21)) * 5), PAL.snow[4]);
  for (const [x, y] of [
    [40, 140],
    [90, 150],
    [120, 132]
  ]) {
    g.grid(['#.#.#', '.###.', '##.##', '.###.', '#.#.#'], {'#': PAL.white}, x, y);
  }
  // header bar
  g.r(0, 40, safeW + 8, 18, PAL.red[2]);
  g.hl(0, safeW + 7, 40, PAL.red[3]);
  text(g, 'CH 5 WEATHER', 6, 46, PAL.white);
  g.grid(['.###.', '#...#', '.###.'], {'#': PAL.gold[3]}, safeW - 4, 46);
  // big temperature with a snowflake
  big(g, temp, 14, 68, PAL.white, {shade: PAL.blue[4]});
  const f = ['..#..', '#.#.#', '.###.', '##.##', '.###.', '#.#.#', '..#..'];
  for (let j = 0; j < f.length; j++) for (let i = 0; i < 5; i++) if (f[j][i] === '#') g.r(92 + i * 3, 64 + j * 3, 3, 3, PAL.white);
  text(g, line, 14, 92, PAL.white, {shadow: PAL.blue[0]});
  // ticker (scrolls)
  g.r(0, 226, B.w, 13, PAL.ink);
  g.r(0, 226, 30, 13, PAL.red[2]);
  text(g, 'CH5', 4, 229, PAL.white);
  const msg = (ticker + '  *  ').repeat(4);
  const off = Math.floor(lt * 40) % (textW(ticker + '  *  ') + 1);
  g.ctx.save();
  g.ctx.beginPath();
  g.ctx.rect(31, 226, B.w - 31, 13);
  g.ctx.clip();
  text(g, msg, 34 - off, 229, PAL.gold[3]);
  g.ctx.restore();
}

/** LIVE lower third (news) */
export function lowerThird(g, x, y, w, lt, {title = 'LOCAL TEEN WINS', sub = 'CH 5 NEWS  LIVE'} = {}) {
  if (lt < 0) return;
  const k = Math.min(1, lt / 0.06);
  const ww = Math.round(w * k);
  g.r(x, y, ww, 13, PAL.white);
  g.r(x, y + 13, Math.round(ww * 0.8), 10, PAL.blue[2]);
  g.r(x, y, Math.min(ww, 26), 13, PAL.red[2]);
  if (k < 1) return;
  text(g, 'LIVE', x + 3, y + 3, PAL.white);
  text(g, title, x + 30, y + 3, PAL.ink);
  text(g, sub, x + 4, y + 15, PAL.white);
  if (Math.floor(lt * 2) % 2 === 0) g.r(x + w - 6, y + 4, 3, 3, PAL.red[3]);
}

/** a folded bath towel jammed under a door: striped, fringed ends (reads as a towel at close range) */
export const bathTowel = () =>
  M('btowel', () =>
    spr(
      30,
      12,
      g => {
        g.r(3, 2, 24, 8, PAL.teal[3]);
        g.hl(3, 26, 2, mix(PAL.teal[3], PAL.white, 0.45));
        g.hl(3, 26, 9, PAL.teal[1]);
        for (const x of [8, 9, 20, 21]) g.vl(x, 2, 9, PAL.white);
        g.hl(3, 26, 6, PAL.teal[2]); // the fold
        for (let y = 3; y < 10; y += 2) {
          g.p(1, y, PAL.cream[4]);
          g.p(2, y, PAL.cream[3]);
          g.p(27, y, PAL.cream[3]);
          g.p(28, y, PAL.cream[4]);
        }
      },
      {ax: 15, ay: 10, outline: true}
    )
  );
