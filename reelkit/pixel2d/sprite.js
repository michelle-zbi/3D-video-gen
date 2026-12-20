// reelkit/pixel2d/sprite.js — pixel painter and the sprite object every pixel2d layer draws.
//
//   const S = spr(16, 24, g => { g.r(2, 2, 12, 20, PAL.red[2]); g.p(5, 6, PAL.ink); g.E.r(4, 4, 2, 2, PAL.warm[3]); }, {ax: 8, ay: 23, outline: true});
//   // S = {c: canvas, e: emissive canvas|null, w, h, ax, ay, sh}   drawn with its anchor (ax, ay) on the world point (feet / base)
//
// Painter g (all integer pixels, no anti-aliasing):
//   g.p(x,y,c)  g.r(x,y,w,h,c)  g.hl(x0,x1,y,c)  g.vl(x,y0,y1,c)  g.ell(cx,cy,rx,ry,c)  g.line(x0,y0,x1,y1,c)
//   g.grid(rows, key, ox, oy)   ASCII art: each char looks up key[ch] (a colour), '.' / ' ' = transparent
//   g.dith(x,y,w,h,c,phase)     50% checker fill        g.clear(x,y,w,h)
//   g.E.<same>                  draws on the emissive layer (pixels that ignore the night tint: bulbs, lit windows, screens)
//   g.at(x,y) translated painter (shares the canvases)
// Options: ax, ay anchor; outline: true (selective outline: each edge pixel's own colour, darkened) | colour string;
//   sh: shadow width (an oval drop shadow drawn under the anchor), 0 = none.
import {outlineOf} from './palette.js';

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function painter(ctx, ox = 0, oy = 0) {
  const g = {
    ctx,
    p(x, y, c) {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x + ox), Math.round(y + oy), 1, 1);
    },
    r(x, y, w, h, c) {
      if (w <= 0 || h <= 0) return;
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x + ox), Math.round(y + oy), Math.round(w), Math.round(h));
    },
    hl(x0, x1, y, c) {
      g.r(Math.min(x0, x1), y, Math.abs(x1 - x0) + 1, 1, c);
    },
    vl(x, y0, y1, c) {
      g.r(x, Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1, c);
    },
    clear(x, y, w, h) {
      ctx.clearRect(x + ox, y + oy, w, h);
    },
    // filled ellipse, pixel-exact (centre may be .5 for even sizes)
    ell(cx, cy, rx, ry, c) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        const dy = (y + 0.5 - (cy + 0.5)) / (ry + 0.25);
        if (Math.abs(dy) > 1) continue;
        const hw = (rx + 0.25) * Math.sqrt(1 - dy * dy);
        const x0 = Math.round(cx - hw),
          x1 = Math.round(cx + hw);
        if (x1 >= x0) g.r(x0, y, x1 - x0 + 1, 1, c);
      }
    },
    line(x0, y0, x1, y1, c) {
      x0 = Math.round(x0);
      y0 = Math.round(y0);
      x1 = Math.round(x1);
      y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0),
        dy = -Math.abs(y1 - y0),
        sx = x0 < x1 ? 1 : -1,
        sy = y0 < y1 ? 1 : -1;
      let e = dx + dy;
      for (;;) {
        g.p(x0, y0, c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * e;
        if (e2 >= dy) {
          e += dy;
          x0 += sx;
        }
        if (e2 <= dx) {
          e += dx;
          y0 += sy;
        }
      }
    },
    dith(x, y, w, h, c, ph = 0) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i + j + ph) % 2 === 0) g.p(x + i, y + j, c);
    },
    grid(rows, key, gx = 0, gy = 0) {
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          const k = key[row[i]];
          if (k) g.p(gx + i, gy + j, k);
        }
      });
    },
    at(x, y) {
      const q = painter(ctx, ox + x, oy + y);
      if (g.E) q.E = g.E.at(x, y);
      return q;
    }
  };
  return g;
}

/** Selective outline: every transparent pixel touching an opaque one (4-neighbour) gets that neighbour's colour darkened
 *  (or a fixed colour). Run after drawing, on the colour layer only. */
export function outline(c, col = null, {diag = false} = {}) {
  const ctx = c.getContext('2d'),
    {width: w, height: h} = c;
  const im = ctx.getImageData(0, 0, w, h),
    d = im.data;
  const out = new Uint8ClampedArray(d);
  const N = diag
    ? [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [-1, -1],
        [1, -1],
        [-1, 1]
      ]
    : [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ];
  const cache = {};
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] > 0) continue;
      for (const [dx, dy] of N) {
        const X = x + dx,
          Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = (Y * w + X) * 4;
        if (d[j + 3] === 0) continue;
        let o = col;
        if (!o) {
          const k = (d[j] << 16) | (d[j + 1] << 8) | d[j + 2];
          o = cache[k] || (cache[k] = outlineOf('#' + k.toString(16).padStart(6, '0')));
        }
        out[i] = parseInt(o.slice(1, 3), 16);
        out[i + 1] = parseInt(o.slice(3, 5), 16);
        out[i + 2] = parseInt(o.slice(5, 7), 16);
        out[i + 3] = 255;
        break;
      }
    }
  im.data.set(out);
  ctx.putImageData(im, 0, 0);
  return c;
}

/** Build a sprite: draw(g) paints on a w x h canvas (g.E = emissive layer). */
export function spr(w, h, draw, {ax = Math.floor(w / 2), ay = h - 1, outline: ol = false, sh = 0, olDiag = false} = {}) {
  const c = canvas(w, h),
    e = canvas(w, h);
  const g = painter(c.getContext('2d'));
  g.E = painter(e.getContext('2d'));
  draw(g);
  if (ol) outline(c, ol === true ? null : ol, {diag: olDiag});
  const used = hasPixels(e);
  return {c, e: used ? e : null, w, h, ax, ay, sh};
}

export function hasPixels(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
  return false;
}

/** Mirror a sprite left-right (anchor mirrored too). */
export function flip(S) {
  const f = c => {
    if (!c) return null;
    const o = canvas(c.width, c.height),
      x = o.getContext('2d');
    x.translate(c.width, 0);
    x.scale(-1, 1);
    x.drawImage(c, 0, 0);
    return o;
  };
  return {...S, c: f(S.c), e: f(S.e), ax: S.w - 1 - S.ax};
}

/** Load a PNG (e.g. a CC0 tilesheet under /assets/pixel/) -> Image (await). */
export function loadImage(url) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('pixel2d: could not load ' + url));
    im.src = url;
  });
}
/** Cut a tile/sprite out of a sheet: sheet(img, tile, gap) -> (col,row,{w,h,ax,ay}) => sprite */
export function sheet(img, tile = 16, gap = 0) {
  return (col, row, o = {}) => {
    const w = o.w || tile,
      h = o.h || tile;
    const c = canvas(w, h);
    c.getContext('2d').drawImage(img, col * (tile + gap), row * (tile + gap), w, h, 0, 0, w, h);
    return {c, e: null, w, h, ax: o.ax ?? Math.floor(w / 2), ay: o.ay ?? h - 1, sh: o.sh || 0};
  };
}
export {painter};
