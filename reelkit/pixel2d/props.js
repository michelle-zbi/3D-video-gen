// reelkit/pixel2d/props.js — original holiday pixel props (3/4 top-down view, anchors at the base centre).
// Each maker returns a sprite (sprite.js) and is cached by its arguments. ALL lists one of each for the gallery.
//   tree({w,h,lights}) presents(seed) wreath() garland(w) stringLights(w,{colors}) snowman() lampPost() pine({snow})
//   door({sign, wreath, color}) towel() suitcase() table(w,h) chair(dir) plate() ham() candle() book(title) phone()
//   fork() window({night, blinds, tape, glow}) frame(kind) sconce() monitor() ringLight() deskSetup() fan(f) bed()
//   pizzaBox() can() fence(w) mailbox() car(col) stocking(col) fireplace() rug(w,h) clock() plant() banister(w) sideTable()
import {PAL, mix} from './palette.js';
import {spr} from './sprite.js';

const memo = {};
const M = (k, fn) => memo[k] || (memo[k] = fn());
const H = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const BULBS = [PAL.red[3], PAL.gold[3], PAL.green[4], PAL.blue[4], PAL.pink[3]];

// ---------------------------------------------------------------- Christmas
export const tree = ({w = 30, h = 46, lights = true, star = true, seed = 3} = {}) =>
  M('tree' + [w, h, lights, star, seed], () =>
    spr(
      w + 2,
      h + 2,
      g => {
        const cx = Math.floor((w + 2) / 2),
          top = 6,
          trunkH = 5,
          body = h - top - trunkH;
        const G = PAL.green;
        // three tiers, each wider at its bottom edge, scalloped
        const tiers = [
          [0, 0.38],
          [0.26, 0.7],
          [0.56, 1]
        ];
        const rows = [];
        for (let y = 0; y < body; y++) {
          let hw = 0;
          for (const [a, b] of tiers) {
            const t0 = a * body,
              t1 = b * body;
            if (y >= t0 && y <= t1) hw = Math.max(hw, 1.5 + ((y - t0) / (t1 - t0)) * ((w / 2 - 1) * (0.55 + 0.45 * b)));
          }
          rows.push(Math.round(hw));
        }
        rows.forEach((hw, y) => {
          const Y = top + y;
          for (let x = -hw; x <= hw; x++) {
            const edge = Math.abs(x) >= hw - 1;
            const n = H(x * 13.7 + y * 3.1 + seed);
            let c = x < -hw / 3 ? G[3] : x > hw / 3 ? G[1] : G[2];
            if (n > 0.82) c = x < 0 ? G[4] : G[2];
            if (n < 0.12) c = G[1];
            if (edge && (y + x) % 2 === 0 && y > 2) continue; // ragged needle edge
            g.p(cx + x, Y, c);
          }
          // scallop shadow under each tier
        });
        // tier underside shadows
        for (const [, b] of tiers.slice(0, 2)) {
          const y = Math.round(b * body) + top - 0;
          const hw = rows[Math.round(b * body) + 1] || 0;
          for (let x = -hw + 2; x <= hw - 2; x++) if (x % 3) g.p(cx + x, y + 1, G[0]);
        }
        // garland: two gold swoops
        for (let k = 0; k < 2; k++) {
          const y0 = top + Math.round(body * (0.3 + k * 0.33));
          const hw = rows[y0 - top] - 1;
          for (let x = -hw; x <= hw; x++) g.p(cx + x, y0 + Math.round((x + hw) / 4), x % 2 ? PAL.gold[3] : PAL.gold[2]);
        }
        // ornaments (colour layer) + bulbs (emissive)
        for (let i = 0; i < Math.round((w * h) / 46); i++) {
          const y = 4 + Math.floor(H(i * 9.1 + seed) * (body - 6));
          const hw = rows[y] - 2;
          if (hw < 1) continue;
          const x = Math.round((H(i * 4.3 + seed) * 2 - 1) * hw);
          const col = [PAL.red[3], PAL.gold[3], PAL.blue[3], PAL.cream[4]][i % 4];
          if (i % 3 === 0 && lights) {
            g.p(cx + x, top + y, col);
            g.E.p(cx + x, top + y, BULBS[i % 5]);
          } else {
            g.r(cx + x, top + y, 2, 2, col);
            g.p(cx + x, top + y, PAL.white);
            g.p(cx + x + 1, top + y + 1, mix(col, PAL.ink, 0.4));
          }
        }
        // trunk + red skirt
        g.r(cx - 2, top + body, 4, trunkH - 2, PAL.wood[2]);
        g.ell(cx - 0.5, h - 1, w / 2 - 3, 2, PAL.red[1]);
        g.hl(cx - w / 2 + 5, cx + w / 2 - 6, h - 2, PAL.red[2]);
        if (star) {
          const s = ['..#..', '.###.', '#####', '.###.', '.#.#.'];
          g.grid(s, {'#': PAL.gold[3]}, cx - 2, 0);
          g.E.grid(s, {'#': PAL.gold[4]}, cx - 2, 0);
          g.E.p(cx, 2, PAL.white);
        }
      },
      {ax: Math.floor((w + 2) / 2), ay: h - 1, outline: true, sh: w - 6}
    )
  );

export const present = ({w = 10, h = 8, col = PAL.red, rib = PAL.gold} = {}) =>
  M('present' + [w, h, col[2], rib[2]], () =>
    spr(
      w + 2,
      h + 6,
      g => {
        const top = 4,
          tH = 3;
        g.r(1, top, w, tH, col[3]);
        g.r(1, top + tH, w, h - tH, col[2]);
        g.vl(w, top + tH, top + h - 1, col[1]);
        const rx = Math.floor(w / 2);
        g.vl(rx, top, top + h - 1, rib[2]);
        g.hl(1, w, top + 1, rib[3]);
        g.p(rx + 1, top + tH, rib[1]);
        // bow
        g.grid(['##.##', '#####', '.#.#.'], {'#': rib[3]}, rx - 2, top - 3);
        g.p(rx, top - 2, rib[1]);
      },
      {ax: Math.floor((w + 2) / 2), ay: h + 4, outline: true, sh: w}
    )
  );
export const presents = () =>
  M('presents', () =>
    spr(
      34,
      20,
      g => {
        const ps = [
          [present({w: 11, h: 9, col: PAL.red, rib: PAL.gold}), 6, 19],
          [present({w: 9, h: 7, col: PAL.green, rib: PAL.red}), 19, 19],
          [present({w: 7, h: 6, col: PAL.blue, rib: PAL.cream}), 28, 19],
          [present({w: 7, h: 5, col: PAL.gold, rib: PAL.red}), 12, 19]
        ];
        for (const [s, x, y] of ps) g.ctx.drawImage(s.c, x - s.ax, y - s.ay);
      },
      {ax: 17, ay: 19, sh: 30}
    )
  );

export const wreath = ({r = 7, bow = true} = {}) =>
  M('wreath' + r + bow, () =>
    spr(
      r * 2 + 3,
      r * 2 + 5,
      g => {
        const c = r + 1;
        for (let y = -r; y <= r; y++)
          for (let x = -r; x <= r; x++) {
            const d = Math.hypot(x, y);
            if (d <= r && d >= r - 3.6) {
              const n = H(x * 7 + y * 13);
              g.p(c + x, c + y, n > 0.7 ? PAL.green[4] : y < 0 && x < 0 ? PAL.green[3] : n < 0.25 ? PAL.green[1] : PAL.green[2]);
            }
          }
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + 0.4;
          g.p(c + Math.round(Math.cos(a) * (r - 1.8)), c + Math.round(Math.sin(a) * (r - 1.8)), PAL.red[3]);
        }
        if (bow) {
          g.grid(['##.##', '#####', '.###.', '.#.#.', '#...#'], {'#': PAL.red[2]}, c - 2, c + r - 3);
          g.p(c, c + r - 2, PAL.red[3]);
        }
      },
      {ax: r + 1, ay: r * 2 + 3, outline: true}
    )
  );

/** a string of bulbs along a slight sag (emissive) */
export const stringLights = (w, {colors = BULBS, sag = 2, step = 4, wire = PAL.green[0]} = {}) =>
  M('sl' + [w, colors.join(), sag, step], () =>
    spr(
      w,
      sag + 4,
      g => {
        for (let x = 0; x < w; x++) {
          const y = Math.round(Math.sin((x / w) * Math.PI) * sag);
          g.p(x, y + 1, wire);
        }
        for (let x = 2, i = 0; x < w - 1; x += step, i++) {
          const y = Math.round(Math.sin((x / w) * Math.PI) * sag) + 2;
          const c = colors[i % colors.length];
          g.r(x, y, 1, 2, c);
          g.E.r(x, y, 1, 2, c);
          g.E.p(x, y, PAL.white);
        }
      },
      {ax: 0, ay: 0}
    )
  );
export const garland = (w, {bulbs = true} = {}) =>
  M('garland' + w + bulbs, () =>
    spr(
      w,
      9,
      g => {
        const sag = (x, span) => Math.round(Math.sin(((x % span) / span) * Math.PI) * 3);
        const span = 24;
        for (let x = 0; x < w; x++) {
          const y = 1 + sag(x, span);
          g.r(x, y, 1, 3, PAL.green[2]);
          if (H(x * 3.3) > 0.55) g.p(x, y - 1, PAL.green[3]);
          if (H(x * 5.1) > 0.6) g.p(x, y + 3, PAL.green[1]);
        }
        for (let x = 0; x < w; x += span) {
          g.grid(['#.#', '###', '.#.'], {'#': PAL.red[2]}, x - 1, 0);
        }
        if (bulbs)
          for (let x = 4, i = 0; x < w; x += 6, i++) {
            const y = 2 + sag(x, span) + 2;
            g.p(x, y, BULBS[i % 5]);
            g.E.p(x, y, BULBS[i % 5]);
          }
      },
      {ax: 0, ay: 0, outline: true}
    )
  );

export const snowman = () =>
  M('snowman', () =>
    spr(
      22,
      32,
      g => {
        const S = PAL.snow;
        g.ell(11, 23, 8, 7, S[3]);
        g.ell(11, 13, 6, 5, S[3]);
        g.ell(11, 5, 4.5, 4, S[3]);
        // shading (light from upper left)
        for (const [cx, cy, r] of [
          [11, 23, 8],
          [11, 13, 6],
          [11, 5, 4.5]
        ]) {
          for (let y = -r; y <= r; y++)
            for (let x = -r; x <= r; x++) {
              const d = Math.hypot(x / r, y / (r * 0.9));
              if (d <= 1 && x + y > r * 0.55) g.p(cx + x, cy + y, S[2]);
              if (d <= 1 && x + y < -r * 0.9) g.p(cx + x, cy + y, S[4]);
            }
        }
        g.p(9, 4, PAL.ink);
        g.p(13, 4, PAL.ink);
        g.hl(11, 14, 6, PAL.gold[2]); // carrot
        g.p(15, 6, PAL.gold[1]);
        g.p(11, 11, PAL.ink);
        g.p(11, 14, PAL.ink);
        g.p(11, 21, PAL.ink);
        // scarf
        g.r(6, 9, 11, 2, PAL.red[2]);
        g.r(13, 11, 2, 4, PAL.red[2]);
        g.hl(6, 16, 9, PAL.red[3]);
        // hat
        g.r(7, 0, 9, 1, PAL.ink);
        g.r(8, -3, 7, 3, PAL.inkSoft);
        // arms
        g.line(5, 12, 1, 9, PAL.wood[2]);
        g.line(17, 12, 21, 8, PAL.wood[2]);
        g.p(0, 8, PAL.wood[2]);
      },
      {ax: 11, ay: 30, outline: true, sh: 16}
    )
  );

export const pine = ({h = 40, snow = true, seed = 1} = {}) =>
  M('pine' + h + snow + seed, () =>
    spr(
      Math.round(h * 0.7) + 2,
      h + 2,
      g => {
        const w = Math.round(h * 0.7),
          cx = Math.floor(w / 2) + 1,
          G = PAL.green;
        const body = h - 5;
        for (let y = 0; y < body; y++) {
          const tier = (y % Math.round(body / 4)) / (body / 4);
          const hw = Math.round(1 + (y / body) * (w / 2 - 2) * 0.75 + tier * (w / 2) * 0.28);
          for (let x = -hw; x <= hw; x++) {
            const n = H(x * 9.7 + y * 2.3 + seed);
            let c = x < 0 ? G[2] : G[1];
            if (n > 0.85) c = G[3];
            if (snow && (tier < 0.3 || (n > 0.6 && x < hw / 2 && tier < 0.6))) c = n > 0.5 ? PAL.snow[3] : PAL.snow[4];
            if (Math.abs(x) === hw && (x + y) % 2) continue;
            g.p(cx + x, y + 1, c);
          }
        }
        g.r(cx - 1, body + 1, 3, 4, PAL.wood[1]);
      },
      {ax: Math.floor(Math.round(h * 0.7) / 2) + 1, ay: h, outline: true, sh: Math.round(h * 0.4)}
    )
  );

export const lampPost = () =>
  M('lamppost', () =>
    spr(
      12,
      44,
      g => {
        g.r(5, 8, 2, 34, PAL.grey[1]);
        g.vl(5, 8, 41, PAL.grey[2]);
        g.r(3, 40, 6, 3, PAL.grey[1]);
        g.r(2, 2, 8, 6, PAL.grey[1]);
        g.r(3, 3, 6, 4, PAL.warm[3]);
        g.E.r(3, 3, 6, 4, PAL.warm[3]);
        g.E.r(4, 4, 4, 2, PAL.warm[4]);
        g.r(4, 0, 4, 2, PAL.grey[2]);
        g.hl(2, 9, 1, PAL.snow[4]);
        // candy-cane ribbon
        for (let y = 10; y < 38; y += 4) g.r(5, y, 2, 2, PAL.red[2]);
        g.ctx.drawImage(wreath({r: 4, bow: true}).c, 1, 12);
      },
      {ax: 6, ay: 42, outline: true, sh: 8}
    )
  );

export const fence = (w = 48) =>
  M('fence' + w, () =>
    spr(
      w,
      16,
      g => {
        g.hl(0, w - 1, 5, PAL.cream[3]);
        g.hl(0, w - 1, 10, PAL.cream[3]);
        g.hl(0, w - 1, 11, PAL.cream[1]);
        for (let x = 1; x < w; x += 5) {
          g.r(x, 1, 3, 14, PAL.cream[4]);
          g.vl(x + 2, 2, 14, PAL.cream[2]);
          g.p(x + 1, 0, PAL.cream[4]);
          g.hl(x, x + 2, 1, PAL.snow[4]);
        }
      },
      {ax: 0, ay: 15, outline: true}
    )
  );
export const mailbox = () =>
  M('mailbox', () =>
    spr(
      12,
      20,
      g => {
        g.r(5, 9, 2, 10, PAL.wood[2]);
        g.r(1, 3, 10, 7, PAL.red[2]);
        g.hl(1, 10, 3, PAL.red[3]);
        g.r(2, 2, 8, 1, PAL.snow[4]);
        g.r(9, 4, 1, 3, PAL.gold[3]);
      },
      {ax: 6, ay: 19, outline: true, sh: 6}
    )
  );
export const candyCane = () =>
  M('cane', () =>
    spr(
      7,
      14,
      g => {
        g.grid(
          ['.###.', '#...#', '#...#', '....#', '....#', '....#', '....#', '....#', '....#', '....#', '....#', '....#'],
          {'#': PAL.white},
          1,
          1
        );
        for (const [x, y] of [
          [2, 1],
          [5, 3],
          [5, 6],
          [5, 9],
          [5, 12],
          [1, 3]
        ])
          g.p(x, y, PAL.red[2]);
      },
      {ax: 5, ay: 12, outline: true}
    )
  );
export const car = (col = PAL.red) =>
  M('car' + col[2], () =>
    spr(
      44,
      26,
      g => {
        // parked, seen from the front-top, roof covered in snow
        g.r(4, 6, 36, 14, col[2]);
        g.r(8, 2, 28, 8, col[3]);
        g.r(10, 3, 24, 5, PAL.glass[1]);
        g.hl(11, 20, 4, PAL.glass[2]);
        g.r(8, 0, 28, 3, PAL.snow[4]);
        g.r(4, 6, 36, 2, PAL.snow[3]);
        g.hl(4, 39, 15, col[1]);
        g.r(6, 12, 5, 3, PAL.cream[4]);
        g.r(33, 12, 5, 3, PAL.cream[4]);
        g.r(16, 16, 12, 3, PAL.grey[1]);
        g.r(4, 19, 6, 5, PAL.ink);
        g.r(34, 19, 6, 5, PAL.ink);
      },
      {ax: 22, ay: 23, outline: true, sh: 40}
    )
  );

// ---------------------------------------------------------------- house parts
export const door = ({col = PAL.wood, sign = null, wreath: wr = false, w = 18, h = 30, knob = true, open = 0} = {}) =>
  M('door' + [col[2], sign, wr, w, h, open], () =>
    spr(
      w + 4,
      h + 3,
      g => {
        // frame
        g.r(0, 0, w + 4, h + 2, PAL.cream[3]);
        g.vl(0, 0, h + 1, PAL.cream[1]);
        g.hl(0, w + 3, 0, PAL.cream[4]);
        g.r(2, 2, w, h, open ? PAL.ink : col[3]);
        if (!open) {
          // panels
          g.r(4, 4, w - 4, Math.floor(h / 2) - 4, col[2]);
          g.r(4, Math.floor(h / 2) + 2, w - 4, Math.floor(h / 2) - 4, col[2]);
          g.hl(4, w - 1, 4, col[1]);
          g.hl(4, w - 1, Math.floor(h / 2) + 2, col[1]);
          g.vl(w + 1, 2, h + 1, col[1]);
          if (knob) g.r(w - 2, Math.floor(h / 2), 2, 2, PAL.gold[3]);
        }
        if (sign) {
          const sw = Math.min(w - 2, sign === 'KEEP OUT' ? 16 : 14);
          g.r(Math.floor((w + 4 - sw) / 2), 6, sw, 8, PAL.white);
          g.r(Math.floor((w + 4 - sw) / 2), 6, sw, 1, PAL.cream[2]);
          g.vl(Math.floor((w + 4 - sw) / 2), 6, 13, PAL.cream[2]);
          // scrawled "KEEP / OUT" in red marker (3x? mini letters)
          const k = ['#.#.###.###.###', '##..#...#...#.#', '#.#.##..##..###', '#.#.###.###.#..'];
          const o = ['.#..#.#.###', '#.#.#.#..#.', '#.#.#.#..#.', '.#...#...#.'];
          const x0 = Math.floor((w + 4 - sw) / 2) + 1;
          g.grid(k, {'#': PAL.red[2]}, x0, 7);
          g.grid(o, {'#': PAL.red[2]}, x0 + 2, 12 - 0);
          g.p(x0 + 7, 5, PAL.grey[2]); // tape
          g.p(x0 + 8, 5, PAL.grey[3]);
        }
        if (wr) g.ctx.drawImage(wreath({r: 6}).c, Math.floor((w + 4) / 2) - 7, 3);
        // threshold
        g.hl(1, w + 2, h + 2, PAL.wood[1]);
      },
      {ax: Math.floor((w + 4) / 2), ay: h + 2}
    )
  );

export const towel = () =>
  M('towel', () =>
    spr(
      24,
      8,
      g => {
        // a rolled beach towel jammed along the gap: teal with white stripes, one end flopped out
        g.r(1, 1, 22, 5, PAL.teal[3]);
        g.hl(1, 22, 1, mix(PAL.teal[3], PAL.white, 0.4));
        g.hl(1, 22, 5, PAL.teal[2]);
        for (const x of [5, 6, 13, 14]) g.vl(x, 1, 5, PAL.white);
        for (const x of [5, 13]) g.p(x, 5, PAL.cream[3]);
        g.r(19, 4, 4, 3, PAL.teal[3]);
        g.hl(19, 22, 6, PAL.teal[2]);
        g.p(21, 4, PAL.white);
        for (let x = 2; x < 22; x += 4) g.p(x, 3, PAL.teal[2]);
      },
      {ax: 12, ay: 6, outline: true}
    )
  );
export const suitcase = () =>
  M('suitcase', () =>
    spr(
      14,
      20,
      g => {
        g.r(1, 6, 12, 13, PAL.blue[2]);
        g.vl(1, 6, 18, PAL.blue[3]);
        g.vl(12, 6, 18, PAL.blue[1]);
        g.hl(1, 12, 6, PAL.blue[3]);
        g.vl(4, 7, 17, PAL.blue[1]);
        g.vl(9, 7, 17, PAL.blue[1]);
        g.r(5, 1, 4, 1, PAL.grey[1]);
        g.vl(5, 1, 5, PAL.grey[1]);
        g.vl(8, 1, 5, PAL.grey[1]);
        g.r(3, 10, 3, 3, PAL.red[3]); // sticker
        g.p(4, 11, PAL.white);
        g.p(2, 19, PAL.ink);
        g.p(11, 19, PAL.ink);
      },
      {ax: 7, ay: 19, outline: true, sh: 10}
    )
  );

/** wall picture frame: kind 'family'|'snow'|'dog' */
export const frame = (kind = 'family') =>
  M('frame' + kind, () =>
    spr(
      16,
      14,
      g => {
        g.r(1, 1, 14, 12, PAL.gold[2]);
        g.hl(1, 14, 1, PAL.gold[3]);
        g.r(3, 3, 10, 8, kind === 'snow' ? PAL.blue[3] : PAL.cream[3]);
        if (kind === 'family') {
          for (const [x, c] of [
            [4, PAL.hairBrown[2]],
            [7, PAL.hairRed[2]],
            [10, PAL.hairBlonde[2]]
          ]) {
            g.r(x, 5, 2, 2, PAL.skin[2]);
            g.r(x, 4, 2, 1, c);
            g.r(x, 7, 2, 3, [PAL.red[2], PAL.green[2], PAL.blue[2]][(x - 4) / 3]);
          }
        } else if (kind === 'snow') {
          g.r(3, 8, 10, 3, PAL.snow[4]);
          g.grid(['..#..', '.###.', '#####'], {'#': PAL.green[2]}, 6, 5);
        } else {
          g.r(5, 6, 6, 4, PAL.wood[4]);
          g.r(9, 4, 3, 3, PAL.wood[4]);
          g.p(10, 5, PAL.ink);
        }
      },
      {ax: 8, ay: 13, outline: true}
    )
  );
export const sconce = () =>
  M('sconce', () =>
    spr(
      8,
      10,
      g => {
        g.r(3, 5, 2, 4, PAL.gold[2]);
        g.r(1, 1, 6, 5, PAL.warm[3]);
        g.E.r(1, 1, 6, 5, PAL.warm[3]);
        g.E.r(2, 2, 4, 2, PAL.warm[4]);
        g.hl(1, 6, 0, PAL.gold[2]);
      },
      {ax: 4, ay: 9, outline: true}
    )
  );
export const plant = () =>
  M('plant', () =>
    spr(
      14,
      18,
      g => {
        // poinsettia
        g.r(3, 12, 8, 5, PAL.gold[2]);
        g.hl(3, 10, 12, PAL.gold[3]);
        g.r(4, 17, 6, 1, PAL.gold[1]);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          g.r(7 + Math.round(Math.cos(a) * 4), 7 + Math.round(Math.sin(a) * 3), 2, 2, i % 2 ? PAL.red[2] : PAL.red[3]);
        }
        g.r(5, 9, 4, 3, PAL.green[2]);
        g.p(7, 7, PAL.gold[3]);
        g.p(8, 8, PAL.gold[3]);
      },
      {ax: 7, ay: 17, outline: true, sh: 8}
    )
  );
export const sideTable = () =>
  M('sidetable', () =>
    spr(
      20,
      18,
      g => {
        g.r(1, 4, 18, 4, PAL.wood[4]);
        g.r(1, 8, 18, 3, PAL.wood[2]);
        g.r(2, 11, 2, 6, PAL.wood[1]);
        g.r(16, 11, 2, 6, PAL.wood[1]);
        g.hl(1, 18, 4, PAL.wood[5]);
        // candle in a jar
        g.r(13, 0, 3, 4, PAL.red[3]);
        g.E.p(14, 0, PAL.warm[4]);
      },
      {ax: 10, ay: 17, outline: true, sh: 18}
    )
  );
export const banister = (w = 120) =>
  M('ban' + w, () =>
    spr(
      w,
      20,
      g => {
        g.r(0, 2, w, 3, PAL.wood[3]);
        g.hl(0, w - 1, 2, PAL.wood[4]);
        g.hl(0, w - 1, 4, PAL.wood[1]);
        for (let x = 2; x < w; x += 6) {
          g.r(x, 5, 2, 13, PAL.cream[4]);
          g.vl(x + 1, 5, 17, PAL.cream[2]);
        }
        g.r(0, 17, w, 2, PAL.wood[2]);
      },
      {ax: 0, ay: 18, outline: true}
    )
  );
export const rug = (w = 60, h = 30, col = PAL.red, {medallion = true} = {}) =>
  M('rug' + [w, h, col[2], medallion], () =>
    spr(
      w,
      h,
      g => {
        g.r(0, 0, w, h, col[1]);
        g.r(2, 2, w - 4, h - 4, col[2]);
        g.r(4, 4, w - 8, h - 8, col[1]);
        for (let x = 6; x < w - 6; x += 4) (g.p(x, 3, PAL.gold[3]), g.p(x, h - 4, PAL.gold[3]));
        for (let y = 6; y < h - 6; y += 4) (g.p(3, y, PAL.gold[3]), g.p(w - 4, y, PAL.gold[3]));
        if (medallion) {
          g.ell(w / 2 - 0.5, h / 2 - 0.5, w / 5, h / 5, col[3]);
          g.ell(w / 2 - 0.5, h / 2 - 0.5, w / 9, h / 9, PAL.gold[2]);
        }
      },
      {ax: 0, ay: 0}
    )
  );

// ---------------------------------------------------------------- dining
export const table = (w = 96, d = 34) =>
  M('table' + w + d, () =>
    spr(
      w,
      d + 12,
      g => {
        // tablecloth (white with red runner), seen from above at 3/4: top + hanging front edge
        g.r(0, 0, w, d, PAL.cream[4]);
        g.r(0, d, w, 7, PAL.cream[3]);
        g.hl(0, w - 1, d + 6, PAL.cream[2]);
        for (let x = 3; x < w; x += 6) g.vl(x, d + 1, d + 5, PAL.cream[2]);
        g.r(0, Math.floor(d / 2) - 5, w, 10, PAL.red[2]);
        g.hl(0, w - 1, Math.floor(d / 2) - 5, PAL.red[3]);
        g.hl(0, w - 1, Math.floor(d / 2) + 4, PAL.red[1]);
        for (let x = 2; x < w; x += 5) (g.p(x, Math.floor(d / 2) - 3, PAL.gold[3]), g.p(x, Math.floor(d / 2) + 2, PAL.gold[3]));
        g.r(0, d - 0, 7, 7, PAL.red[2]);
        g.r(w - 7, d, 7, 7, PAL.red[2]);
        // legs
        g.r(3, d + 7, 3, 5, PAL.wood[1]);
        g.r(w - 6, d + 7, 3, 5, PAL.wood[1]);
      },
      {ax: Math.floor(w / 2), ay: d + 11, outline: true, sh: w - 4}
    )
  );
export const chair = (dir = 'down') =>
  M('chair' + dir, () =>
    spr(
      16,
      26,
      g => {
        const W = PAL.wood;
        if (dir === 'down') {
          // back behind the sitter (drawn in front of the table edge? no: this is the far-side chair, back on top)
          g.r(2, 0, 12, 12, W[3]);
          g.r(4, 2, 8, 8, W[2]);
          g.vl(7, 2, 9, W[4]);
          g.hl(2, 13, 0, W[4]);
          g.r(2, 12, 12, 4, W[4]);
          g.r(2, 16, 2, 6, W[1]);
          g.r(12, 16, 2, 6, W[1]);
        } else {
          // near-side chair seen from behind: a low back (the sitter's head and shoulders show above it)
          g.r(2, 13, 12, 8, W[3]);
          g.r(4, 15, 8, 4, W[2]);
          g.vl(6, 15, 18, W[4]);
          g.vl(9, 15, 18, W[4]);
          g.hl(2, 13, 13, W[4]);
          g.r(2, 21, 2, 4, W[1]);
          g.r(12, 21, 2, 4, W[1]);
        }
      },
      {ax: 8, ay: dir === 'down' ? 21 : 24, outline: true, sh: dir === 'down' ? 0 : 12}
    )
  );
export const plate = (food = null) =>
  M('plate' + food, () =>
    spr(
      12,
      8,
      g => {
        g.ell(6, 4, 5, 3, PAL.white);
        g.ell(6, 4, 3, 1.5, PAL.cream[3]);
        if (food === 'ham') (g.r(4, 2, 4, 3, PAL.pink[3]), g.p(5, 2, PAL.pink[2]));
        if (food === 'peas') (g.p(4, 4, PAL.green[3]), g.p(6, 3, PAL.green[3]), g.p(7, 5, PAL.green[3]), g.r(7, 2, 2, 2, PAL.gold[3]));
      },
      {ax: 6, ay: 7, outline: true}
    )
  );
export const ham = () =>
  M('ham', () =>
    spr(
      26,
      18,
      g => {
        g.ell(13, 13, 12, 4, PAL.white);
        g.ell(13, 13, 10, 3, PAL.cream[3]);
        g.ell(12, 8, 9, 6, PAL.pink[2]);
        g.ell(11, 7, 7, 4, PAL.pink[3]);
        for (let i = 0; i < 4; i++) g.line(6 + i * 3, 3, 9 + i * 3, 12, PAL.gold[2]);
        g.r(19, 6, 5, 3, PAL.cream[4]);
        g.p(23, 5, PAL.cream[4]);
        g.p(23, 9, PAL.cream[4]);
        g.p(9, 6, PAL.white);
      },
      {ax: 13, ay: 16, outline: true}
    )
  );
export const candle = () =>
  M('candle', () =>
    spr(
      6,
      14,
      g => {
        g.r(1, 11, 4, 2, PAL.gold[2]);
        g.r(2, 4, 2, 7, PAL.cream[4]);
        g.vl(3, 4, 10, PAL.cream[3]);
        g.r(2, 1, 2, 3, PAL.warm[3]);
        g.E.r(2, 1, 2, 3, PAL.warm[3]);
        g.E.p(2, 2, PAL.warm[4]);
        g.E.p(2, 0, PAL.warm[2]);
      },
      {ax: 3, ay: 12, outline: true}
    )
  );
export const book = (title = 'LSAT') =>
  M('book' + title, () =>
    spr(
      12,
      14,
      g => {
        // a fat prep book: blue cover, gold band, page edges on the right
        g.r(1, 1, 9, 12, PAL.blue[2]);
        g.vl(1, 1, 12, PAL.blue[1]);
        g.hl(1, 9, 1, PAL.blue[3]);
        g.r(10, 2, 1, 11, PAL.cream[4]);
        g.r(2, 4, 8, 4, PAL.gold[3]);
        g.hl(3, 8, 5, PAL.gold[1]);
        g.hl(3, 6, 6, PAL.gold[1]);
        g.hl(3, 8, 10, PAL.blue[4]);
      },
      {ax: 6, ay: 13, outline: true}
    )
  );
export const phone = ({screen = true} = {}) =>
  M('phone' + screen, () =>
    spr(
      7,
      11,
      g => {
        g.r(1, 1, 5, 9, PAL.ink);
        g.r(2, 2, 3, 6, PAL.blue[3]);
        g.E.r(2, 2, 3, 6, PAL.blue[3]);
        g.E.p(2, 3, PAL.white);
        g.E.hl(2, 4, 5, PAL.white);
      },
      {ax: 3, ay: 9}
    )
  );
export const fork = () =>
  M('fork', () =>
    spr(
      4,
      9,
      g => {
        g.grid(['#.#', '#.#', '###', '.#.', '.#.', '.#.', '.#.'], {'#': PAL.grey[4]}, 0, 1);
        g.p(1, 7, PAL.grey[5]);
      },
      {ax: 1, ay: 8}
    )
  );
export const clock = () =>
  M('clock', () =>
    spr(
      14,
      14,
      g => {
        g.ell(6.5, 6.5, 6, 6, PAL.wood[3]);
        g.ell(6.5, 6.5, 4.5, 4.5, PAL.cream[4]);
        g.vl(6, 3, 6, PAL.ink);
        g.hl(6, 9, 6, PAL.ink);
      },
      {ax: 7, ay: 13, outline: true}
    )
  );
export const stocking = (col = PAL.red) =>
  M('stk' + col[2], () =>
    spr(
      10,
      15,
      g => {
        g.r(2, 1, 6, 3, PAL.cream[4]);
        g.r(2, 4, 5, 7, col[2]);
        g.r(2, 9, 8, 4, col[2]);
        g.hl(2, 9, 12, col[1]);
        g.p(9, 9, PAL.white);
        g.r(7, 9, 1, 1, col[3]);
      },
      {ax: 5, ay: 1, outline: true}
    )
  );
export const fireplace = () =>
  M('fireplace', () =>
    spr(
      50,
      40,
      g => {
        const B = PAL.brick;
        g.r(0, 4, 50, 36, B[2]);
        for (let y = 6; y < 40; y += 4) {
          g.hl(0, 49, y, B[1]);
          for (let x = (y / 4) % 2 ? 0 : 4; x < 50; x += 8) g.vl(x, y, y + 3, B[1]);
        }
        g.r(0, 0, 50, 5, PAL.wood[3]);
        g.hl(0, 49, 0, PAL.wood[4]);
        g.r(12, 16, 26, 24, PAL.ink);
        g.r(14, 18, 22, 22, '#160f14');
        // fire (emissive, small)
        g.r(17, 32, 16, 3, PAL.wood[2]);
        g.grid(['..#....#..', '.##..#.##.', '.###.####.', '##########'], {'#': PAL.warm[2]}, 20, 28);
        g.E.grid(['..#....#..', '.##..#.##.', '.###.####.', '##########'], {'#': PAL.warm[2]}, 20, 28);
        g.E.grid(['.....#....', '..#.##.#..'], {'#': PAL.warm[4]}, 20, 30);
      },
      {ax: 25, ay: 39, outline: true}
    )
  );

/** window: night sky with snow or lit interior. o: {w,h, view:'night'|'warm'|'purple'|'dark', blinds, tape, curtains, frost} */
export const windowS = (o = {}) => {
  const {w = 20, h = 22, view = 'night', blinds = false, tape = false, curtains = true, sill = true, frame: fc = PAL.cream} = o;
  return M('win' + JSON.stringify(o), () =>
    spr(
      w + 4,
      h + 5,
      g => {
        g.r(0, 0, w + 4, h + 3, fc[4]);
        g.vl(w + 3, 0, h + 2, fc[2]);
        g.hl(0, w + 3, h + 2, fc[2]);
        const X = 2,
          Y = 2,
          iw = w,
          ih = h - 1;
        const paint = (c, em) => {
          g.r(X, Y, iw, ih, c);
          if (em) g.E.r(X, Y, iw, ih, c);
        };
        if (view === 'night') {
          paint(PAL.night[2]);
          g.r(X, Y + ih - 5, iw, 5, PAL.snow[1]);
          g.dith(X, Y + ih - 6, iw, 1, PAL.snow[1]);
          for (let i = 0; i < 6; i++) g.p(X + Math.floor(H(i * 3.3) * iw), Y + Math.floor(H(i * 5.1) * (ih - 6)), PAL.snow[3]);
          g.grid(['..#..', '.###.', '#####'], {'#': PAL.green[1]}, X + iw - 8, Y + ih - 8);
        } else if (view === 'warm') {
          paint(PAL.warm[2], true);
          g.E.r(X, Y, iw, 3, PAL.warm[3]);
          g.E.r(X + 2, Y + ih - 6, 5, 6, PAL.green[2]); // a little tree silhouette inside
          g.E.p(X + 4, Y + ih - 7, PAL.green[2]);
          g.E.p(X + 3, Y + ih - 4, PAL.red[3]);
          g.E.p(X + 5, Y + ih - 3, PAL.gold[4]);
        } else if (view === 'purple') {
          paint(PAL.led[2], true);
          g.E.r(X, Y, iw, 2, PAL.led[3]);
          g.E.r(X, Y + ih - 2, iw, 2, PAL.led[1]);
        } else paint(PAL.glass[0]);
        if (blinds)
          for (let y = Y; y < Y + ih; y += 2) {
            g.hl(X, X + iw - 1, y, view === 'purple' ? PAL.led[1] : PAL.cream[2]);
            if (view === 'purple' || view === 'warm') g.E.hl(X, X + iw - 1, y, view === 'purple' ? PAL.led[1] : PAL.warm[1]);
          }
        // details over a lit pane go on both layers (the emissive pane would hide them otherwise), dimmed for night
        const lit = view === 'warm' || view === 'purple';
        const dn = c => mix(c, PAL.night[1], 0.45);
        const B = (fn, c) => {
          fn(g, c);
          if (lit) fn(g.E, dn(c));
        };
        B((q, c) => q.vl(X + Math.floor(iw / 2), Y, Y + ih - 1, c), fc[3]);
        B((q, c) => q.hl(X, X + iw - 1, Y + Math.floor(ih / 2), c), fc[3]);
        if (tape) {
          B((q, c) => q.line(X, Y, X + iw - 1, Y + ih - 1, c), PAL.grey[5]);
          B((q, c) => q.line(X + iw - 1, Y, X, Y + ih - 1, c), PAL.grey[5]);
          B((q, c) => q.line(X + 1, Y, X + iw - 1, Y + ih - 2, c), PAL.grey[4]);
          B((q, c) => q.line(X + iw - 2, Y, X, Y + ih - 2, c), PAL.grey[4]);
        }
        if (curtains) {
          B((q, c) => q.r(X, Y, 3, ih, c), PAL.red[2]);
          B((q, c) => q.r(X + iw - 3, Y, 3, ih, c), PAL.red[2]);
          B((q, c) => q.vl(X + 1, Y, Y + ih - 1, c), PAL.red[3]);
          B((q, c) => q.vl(X + iw - 2, Y, Y + ih - 1, c), PAL.red[1]);
        }
        if (sill) {
          g.r(0, h + 2, w + 4, 2, PAL.snow[4]);
        }
      },
      {ax: Math.floor((w + 4) / 2), ay: h + 4}
    )
  );
};

// ---------------------------------------------------------------- Tyler's room
export const monitor = (screen = PAL.led) =>
  M('mon' + screen[2], () =>
    spr(
      20,
      18,
      g => {
        g.r(0, 0, 20, 13, PAL.ink);
        g.r(1, 1, 18, 11, screen[2]);
        g.E.r(1, 1, 18, 11, screen[2]);
        g.E.r(2, 2, 8, 1, screen[4]);
        g.E.r(2, 4, 12, 1, screen[3]);
        g.E.r(2, 6, 6, 1, screen[3]);
        g.E.r(11, 6, 6, 4, screen[1]);
        g.r(9, 13, 2, 3, PAL.grey[1]);
        g.r(6, 16, 8, 2, PAL.grey[1]);
      },
      {ax: 10, ay: 17}
    )
  );
export const ringLight = () =>
  M('ring', () =>
    spr(
      20,
      44,
      g => {
        for (let y = -8; y <= 8; y++)
          for (let x = -8; x <= 8; x++) {
            const d = Math.hypot(x, y);
            if (d <= 8.4 && d >= 6) {
              g.p(10 + x, 9 + y, PAL.white);
              g.E.p(10 + x, 9 + y, d > 7.4 ? PAL.cream[4] : PAL.white);
            }
          }
        g.vl(10, 18, 40, PAL.grey[1]);
        g.line(10, 40, 4, 43, PAL.grey[1]);
        g.line(10, 40, 16, 43, PAL.grey[1]);
        g.r(8, 6, 5, 7, PAL.ink); // phone in the middle
      },
      {ax: 10, ay: 43, outline: true, sh: 12}
    )
  );
export const desk = (w = 70) =>
  M('desk' + w, () =>
    spr(
      w,
      22,
      g => {
        g.r(0, 0, w, 8, PAL.grey[2]);
        g.hl(0, w - 1, 0, PAL.grey[3]);
        g.r(0, 8, w, 4, PAL.grey[1]);
        g.r(2, 12, 3, 9, PAL.grey[1]);
        g.r(w - 5, 12, 3, 9, PAL.grey[1]);
        // LED strip along the front edge
        for (let x = 1; x < w - 1; x++) {
          const c = [PAL.led[3], PAL.pink[3], PAL.led[2]][Math.floor(x / 6) % 3];
          g.p(x, 11, c);
          g.E.p(x, 11, c);
        }
        // keyboard + mouse + energy cans
        g.r(Math.floor(w / 2) - 10, 2, 20, 4, PAL.ink);
        for (let x = Math.floor(w / 2) - 9; x < Math.floor(w / 2) + 9; x += 2) g.E.p(x, 3, PAL.led[3]);
        g.r(Math.floor(w / 2) + 13, 3, 3, 3, PAL.ink);
        g.r(4, 0, 3, 5, PAL.green[3]);
        g.hl(4, 6, 0, PAL.grey[4]);
        g.r(8, 1, 3, 5, PAL.green[3]);
        g.hl(8, 10, 1, PAL.grey[4]);
      },
      {ax: Math.floor(w / 2), ay: 21, outline: true, sh: w}
    )
  );
export const gamerChair = () =>
  M('gchair', () =>
    spr(
      18,
      24,
      g => {
        // seen from behind: a low racing-seat back (the sitter's head and headset show above it)
        g.r(2, 2, 14, 12, PAL.ink);
        g.r(3, 3, 12, 10, PAL.grey[1]);
        g.r(6, 4, 6, 8, PAL.led[1]);
        g.hl(6, 11, 4, PAL.led[2]);
        g.r(1, 12, 16, 3, PAL.grey[1]);
        g.vl(9, 15, 19, PAL.grey[2]);
        g.hl(3, 15, 20, PAL.grey[1]);
        g.p(3, 21, PAL.ink);
        g.p(15, 21, PAL.ink);
      },
      {ax: 9, ay: 21, outline: true, sh: 14}
    )
  );
export const boxFan = (f = 0) =>
  M('fan' + (f % 2), () =>
    spr(
      18,
      22,
      g => {
        g.r(1, 1, 16, 16, PAL.grey[4]);
        g.r(2, 2, 14, 14, PAL.grey[1]);
        for (let y = 3; y < 16; y += 2) g.hl(2, 15, y, PAL.grey[3]);
        const blades =
          f % 2
            ? ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#']
            : ['...#...', '...#...', '...#...', '#######', '...#...', '...#...', '...#...'];
        g.grid(blades, {'#': PAL.grey[5]}, 6, 5);
        g.r(8, 8, 2, 2, PAL.grey[0]);
        g.r(3, 17, 2, 4, PAL.grey[2]);
        g.r(13, 17, 2, 4, PAL.grey[2]);
      },
      {ax: 9, ay: 20, outline: true, sh: 14}
    )
  );
export const pizzaBox = () =>
  M('pizza', () =>
    spr(
      18,
      10,
      g => {
        g.r(1, 1, 16, 6, PAL.cream[3]);
        g.r(1, 7, 16, 2, PAL.cream[1]);
        g.hl(1, 16, 1, PAL.cream[4]);
        g.ell(8.5, 4, 4, 2, PAL.red[2]);
        g.p(6, 3, PAL.cream[4]);
        g.p(10, 4, PAL.cream[4]);
      },
      {ax: 9, ay: 9, outline: true}
    )
  );
export const bed = () =>
  M('bed', () =>
    spr(
      36,
      52,
      g => {
        g.r(0, 0, 36, 8, PAL.wood[2]);
        g.r(2, 8, 32, 40, PAL.cream[3]);
        g.r(4, 9, 12, 7, PAL.white);
        g.r(20, 9, 12, 7, PAL.white);
        g.r(2, 18, 32, 30, PAL.purple[1]);
        g.hl(2, 33, 18, PAL.purple[2]);
        for (let i = 0; i < 6; i++) g.line(4 + i * 5, 22, 8 + i * 5, 44, PAL.purple[0]);
        g.r(0, 46, 36, 6, PAL.wood[1]);
      },
      {ax: 18, ay: 51, outline: true, sh: 34}
    )
  );

export const ALL = {
  tree: tree(),
  presents: presents(),
  wreath: wreath(),
  garland: garland(48),
  lights: stringLights(40),
  snowman: snowman(),
  pine: pine(),
  lamppost: lampPost(),
  fence: fence(40),
  mailbox: mailbox(),
  cane: candyCane(),
  car: car(),
  door: door({sign: 'KEEP OUT'}),
  doorwr: door({wreath: true, col: PAL.red}),
  towel: towel(),
  suitcase: suitcase(),
  frame: frame(),
  frame2: frame('snow'),
  sconce: sconce(),
  plant: plant(),
  sidetbl: sideTable(),
  table: table(),
  chairD: chair('down'),
  chairU: chair('up'),
  plate: plate('ham'),
  ham: ham(),
  candle: candle(),
  book: book(),
  phone: phone(),
  fork: fork(),
  stocking: stocking(),
  fireplc: fireplace(),
  winNight: windowS(),
  winTape: windowS({view: 'purple', blinds: true, tape: true, curtains: false}),
  monitor: monitor(),
  ring: ringLight(),
  desk: desk(),
  gchair: gamerChair(),
  fan: boxFan(0),
  pizza: pizzaBox(),
  bed: bed()
};
