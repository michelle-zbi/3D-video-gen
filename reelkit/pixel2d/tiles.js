// reelkit/pixel2d/tiles.js — procedural ground painters (seeded, original). Each paints a rectangle on a stage's ground
// painter g (stage builder: b.ground(g => T.wood(g, 0, 160, 320, 140))). Emissive parts go on g.E.
//   wood  runner  wallpaper  wall (paper + chair rail + wainscot + baseboard)  void  snow  road  sidewalk  sky
//   house (a whole snowy two-storey house front: roof, siding, windows, door, porch, string lights)  stairs
import {PAL, mix} from './palette.js';
import {windowS, door as doorS, wreath, stringLights} from './props.js';

const H = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function wood(g, x, y, w, h, {ramp = PAL.wood, plank = 5, len = 28, seed = 1} = {}) {
  for (let j = 0; j < h; j += plank) {
    const row = j / plank;
    const off = Math.floor(H(row * 3.7 + seed) * len);
    for (let i = -off; i < w; i += len) {
      const v = H(row * 7.1 + i * 0.37 + seed);
      const c = v > 0.6 ? mix(ramp[2], ramp[3], 0.7) : v > 0.3 ? mix(ramp[2], ramp[3], 0.4) : ramp[2];
      const x0 = Math.max(0, i),
        x1 = Math.min(w, i + len);
      g.r(x + x0, y + j, x1 - x0, Math.min(plank, h - j), c);
      g.hl(x + x0, x + x1 - 1, y + j, mix(c, ramp[4] || ramp[3], 0.25));
      if (i >= 0) g.vl(x + i, y + j + 1, y + Math.min(j + plank, h) - 2, mix(ramp[1], c, 0.35));
      // one grain fleck per plank
      const gx = i + 4 + Math.floor(H(row * 11 + i + seed) * (len - 10));
      if (gx >= 0 && gx < w - 4) g.hl(x + gx, x + gx + 3, y + j + 2, mix(c, ramp[1], 0.22));
    }
    if (j + plank <= h) g.hl(x, x + w - 1, y + j + plank - 1, mix(ramp[1], ramp[2], 0.6));
  }
}
export function runner(g, x, y, w, h, {ramp = PAL.red, trim = PAL.gold} = {}) {
  g.r(x, y, w, h, ramp[1]);
  g.r(x, y + 2, w, h - 4, ramp[2]);
  g.hl(x, x + w - 1, y + 3, trim[2]);
  g.hl(x, x + w - 1, y + h - 4, trim[2]);
  for (let i = 0; i < w; i += 8) {
    const cx = x + i + 4,
      cy = y + Math.floor(h / 2);
    g.p(cx, cy - 2, trim[3]);
    g.p(cx - 2, cy, trim[3]);
    g.p(cx + 2, cy, trim[3]);
    g.p(cx, cy + 2, trim[3]);
    g.p(cx, cy, ramp[3]);
  }
  g.hl(x, x + w - 1, y + h - 1, ramp[0]);
}
export function wallpaper(g, x, y, w, h, {ramp = PAL.wallGreen, motif = 'diamond'} = {}) {
  g.r(x, y, w, h, ramp[2]);
  for (let i = 0; i < w; i += 10) {
    g.vl(x + i, y, y + h - 1, mix(ramp[2], ramp[1], 0.25));
    if (motif === 'diamond')
      for (let j = 4; j < h - 2; j += 10) {
        const cx = x + i + 5,
          cy = y + j + ((i / 10) % 2) * 5;
        if (cy + 1 >= y + h) continue;
        const m = mix(ramp[2], ramp[3], 0.6);
        g.p(cx, cy - 1, m);
        g.p(cx - 1, cy, m);
        g.p(cx + 1, cy, m);
        g.p(cx, cy + 1, m);
      }
  }
}
/** a full interior wall: void above, crown, wallpaper, chair rail, wainscot, baseboard. Returns the floor y. */
export function wall(g, x, y, w, h, {paper = PAL.wallGreen, panel = PAL.cream, crown = PAL.wood} = {}) {
  const ph = Math.round(h * 0.62);
  g.r(x, y, w, 3, crown[2]);
  g.hl(x, x + w - 1, y, crown[3]);
  wallpaper(g, x, y + 3, w, ph - 3, {ramp: paper});
  g.r(x, y + 3, w, 1, mix(paper[1], PAL.ink, 0.3)); // shadow under crown
  const ry = y + ph;
  g.r(x, ry, w, 3, panel[4]);
  g.hl(x, x + w - 1, ry + 2, panel[2]);
  const wy = ry + 3,
    wh = h - ph - 6;
  g.r(x, wy, w, wh, panel[3]);
  for (let i = 4; i < w; i += 20) {
    g.r(x + i, wy + 2, 16, wh - 4, panel[2]);
    g.r(x + i + 1, wy + 3, 14, wh - 6, panel[3]);
    g.hl(x + i + 1, x + i + 14, wy + 3, panel[4]);
  }
  g.r(x, y + h - 3, w, 3, crown[1]);
  g.hl(x, x + w - 1, y + h - 3, crown[2]);
  return y + h;
}
export function voidBand(g, x, y, w, h, col = '#1a1220') {
  g.r(x, y, w, h, col);
}
export function snow(g, x, y, w, h, {seed = 2, ramp = PAL.snow} = {}) {
  g.r(x, y, w, h, ramp[3]);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const n = H(i * 12.9898 + j * 78.233 + seed);
      if (n > 0.975) g.p(x + i, y + j, ramp[4]);
      else if (n < 0.035) g.p(x + i, y + j, ramp[2]);
    }
  // soft drifts: long low lumps with a shaded underside
  for (let k = 0; k < Math.round((w * h) / 2600); k++) {
    const cx = x + Math.floor(H(k * 3.3 + seed) * w),
      cy = y + 3 + Math.floor(H(k * 5.7 + seed) * (h - 6)),
      rw = 6 + Math.floor(H(k * 9.1) * 14);
    g.hl(cx - rw, cx + rw, cy, ramp[2]);
    g.hl(cx - rw + 2, cx + rw - 2, cy - 1, ramp[4]);
  }
}
export function road(g, x, y, w, h, {seed = 4} = {}) {
  const A = PAL.asphalt;
  g.r(x, y, w, h, A[2]);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const n = H(i * 3.1 + j * 17.7 + seed);
      if (n > 0.93) g.p(x + i, y + j, A[3]);
      else if (n < 0.05) g.p(x + i, y + j, A[1]);
    }
  // slushy tyre tracks
  for (const ty of [0.28, 0.4, 0.62, 0.74]) {
    const yy = y + Math.round(h * ty);
    g.hl(x, x + w - 1, yy, A[1]);
  }
  // dashed centre line, half under snow
  for (let i = 4; i < w; i += 24) g.r(x + i, y + Math.round(h / 2) - 1, 12, 2, i % 48 ? PAL.gold[2] : mix(PAL.gold[2], PAL.snow[3], 0.6));
  // slush edges
  for (let i = 0; i < w; i++) {
    const t = Math.round(H(i * 0.7 + seed) * 3);
    g.vl(x + i, y, y + t, PAL.snow[2]);
    g.vl(x + i, y + h - 1 - t, y + h - 1, PAL.snow[2]);
    if (t > 1) g.p(x + i, y + t, PAL.snow[1]);
  }
}
export function sidewalk(g, x, y, w, h) {
  g.r(x, y, w, h, PAL.grey[3]);
  for (let i = 0; i < w; i += 16) g.vl(x + i, y, y + h - 1, PAL.grey[2]);
  g.hl(x, x + w - 1, y + h - 1, PAL.grey[1]);
  g.hl(x, x + w - 1, y + h - 2, PAL.grey[4]);
  // shovelled, with snow left at the edges
  for (let i = 0; i < w; i++) {
    if (H(i * 1.7) > 0.4) g.p(x + i, y, PAL.snow[3]);
    if (H(i * 2.3) > 0.7) g.p(x + i, y + 1, PAL.snow[3]);
  }
}
export function sky(g, x, y, w, h, {seed = 9} = {}) {
  const N = PAL.night;
  const bands = [N[0], N[1], N[2], N[3]];
  for (let j = 0; j < h; j++) {
    const t = (j / h) * (bands.length - 1);
    const k = Math.floor(t),
      f = t - k;
    for (let i = 0; i < w; i++) {
      const th = ((i + j * 2) % 4) / 4;
      g.p(x + i, y + j, f > th + 0.25 && k + 1 < bands.length ? bands[k + 1] : bands[k]);
    }
  }
  for (let s = 0; s < (w * h) / 220; s++) {
    const sx = x + Math.floor(H(s * 7.7 + seed) * w),
      sy = y + Math.floor(H(s * 3.1 + seed) * h * 0.8);
    const c = H(s * 1.1) > 0.85 ? PAL.white : PAL.snow[2];
    g.p(sx, sy, c);
    g.E.p(sx, sy, mix(c, PAL.night[1], 0.35));
    if (H(s * 5.5) > 0.94) {
      g.E.p(sx - 1, sy, PAL.snow[1]);
      g.E.p(sx + 1, sy, PAL.snow[1]);
      g.E.p(sx, sy - 1, PAL.snow[1]);
      g.E.p(sx, sy + 1, PAL.snow[1]);
    }
  }
}
/** stairs going down (seen from above): n steps, each 6 px, darker the deeper */
export function stairs(g, x, y, w, n = 8, {ramp = PAL.wood} = {}) {
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const c = mix(ramp[3], PAL.ink, t * 0.6);
    g.r(x, y + i * 6, w, 6, c);
    g.hl(x, x + w - 1, y + i * 6, mix(ramp[4], PAL.ink, t * 0.6));
    g.hl(x, x + w - 1, y + i * 6 + 5, mix(ramp[1], PAL.ink, t * 0.6));
  }
}

/**
 * A two-storey snowy house front, painted straight onto the ground canvas (characters walk in front of it).
 * x = left edge, base = ground line y. o: {w, siding, roof, trim, door, wins: [{x, y, view, blinds, tape}],
 *   lights: 'multi'|'warm'|null, wreath, chimney}. Window x/y are relative to the wall's top-left. Returns geometry.
 */
export function house(g, x, base, o = {}) {
  const w = o.w || 132,
    wallH = o.wallH || 84,
    roofH = o.roofH || 46,
    S = o.siding || PAL.siding,
    R = o.roof || PAL.roof,
    trim = PAL.cream;
  const wy = base - wallH;
  // ---- wall (horizontal siding boards)
  g.r(x, wy, w, wallH, S[2]);
  for (let j = 0; j < wallH; j += 4) {
    g.hl(x, x + w - 1, wy + j + 3, S[1]);
    g.hl(x, x + w - 1, wy + j, S[3]);
  }
  g.vl(x, wy, base - 1, trim[3]);
  g.vl(x + 1, wy, base - 1, trim[4]);
  g.vl(x + w - 1, wy, base - 1, trim[2]);
  g.vl(x + w - 2, wy, base - 1, trim[3]);
  // foundation
  g.r(x - 2, base - 5, w + 4, 5, PAL.grey[2]);
  g.hl(x - 2, x + w + 1, base - 5, PAL.grey[3]);
  // ---- roof: seen from above-front, a shingled slope that overhangs the wall, deep in snow
  const ry = wy - roofH,
    ov = 6;
  for (let j = 0; j < roofH; j++) {
    const inset = Math.round(((roofH - j) / roofH) * 10);
    const x0 = x - ov + inset,
      x1 = x + w - 1 + ov - inset;
    g.hl(x0, x1, ry + j, R[2]);
    if (j % 5 === 4) g.hl(x0, x1, ry + j, R[1]);
    else if (j % 5 === 0) for (let i = x0 + ((j / 5) % 2) * 4; i <= x1; i += 8) g.p(i, ry + j, R[1]);
  }
  // snow blanket: most of the roof, ragged lower edge + icicles
  const sx0 = x - ov,
    sx1 = x + w - 1 + ov;
  for (let i = sx0; i <= sx1; i++) {
    const inset = (j => Math.round(((roofH - j) / roofH) * 10))(0);
    const depth = Math.round(roofH * 0.68 + Math.sin(i * 0.21) * 3 + H(i * 0.9) * 3);
    for (let j = 0; j < depth; j++) {
      const ins = Math.round(((roofH - j) / roofH) * 10);
      if (i < x - ov + ins || i > x + w - 1 + ov - ins) continue;
      const c = j < 2 ? PAL.snow[4] : j > depth - 3 ? PAL.snow[2] : H(i * 3 + j * 7) > 0.92 ? PAL.snow[4] : PAL.snow[3];
      g.p(i, ry + j, c);
    }
    void inset;
  }
  // eave: fascia board + snow lip + icicles
  g.r(x - ov, wy - 3, w + ov * 2, 3, trim[3]);
  g.hl(x - ov, x + w - 1 + ov, wy - 3, PAL.snow[4]);
  g.hl(x - ov, x + w - 1 + ov, wy - 1, trim[1]);
  for (let i = x - ov + 2; i < x + w + ov - 2; i += 3) {
    const L = 1 + Math.floor(H(i * 1.3) * 4);
    g.vl(i, wy, wy + L - 1, PAL.ice[2]);
    g.p(i, wy, PAL.white);
  }
  // shadow of the eave on the wall
  g.hl(x + 2, x + w - 3, wy, mix(S[1], PAL.ink, 0.3));
  g.hl(x + 2, x + w - 3, wy + 1, S[1]);
  // chimney
  if (o.chimney !== false) {
    const cx = x + Math.round(w * (o.chimneyAt || 0.75));
    g.r(cx, ry - 10, 12, 18, PAL.brick[2]);
    for (let j = ry - 8; j < ry + 8; j += 3) g.hl(cx, cx + 11, j, PAL.brick[1]);
    g.r(cx - 1, ry - 12, 14, 3, PAL.snow[4]);
    g.hl(cx - 1, cx + 12, ry - 10, PAL.snow[2]);
  }
  // ---- string lights along the eave
  if (o.lights) {
    const cols =
      o.lights === 'warm'
        ? [PAL.warm[3], PAL.warm[4]]
        : o.lights === 'blue'
          ? [PAL.blue[4], PAL.white]
          : [PAL.red[3], PAL.gold[3], PAL.green[4], PAL.blue[4]];
    const sl = stringLights(w + ov * 2 - 4, {colors: cols, sag: 0, step: 4});
    g.ctx.drawImage(sl.c, x - ov + 2, wy - 2);
    g.E.ctx.drawImage(sl.e, x - ov + 2, wy - 2);
    // and down the corners
    for (let j = wy + 2; j < base - 6; j += 5) {
      const c = cols[((j / 5) % cols.length) | 0];
      (g.p(x - 1, j, c), g.E.p(x - 1, j, c));
      (g.p(x + w, j, c), g.E.p(x + w, j, c));
    }
  }
  // ---- windows + door
  const put = (s, px, py) => {
    g.ctx.drawImage(s.c, px - s.ax, py - s.ay);
    if (s.e) g.E.ctx.drawImage(s.e, px - s.ax, py - s.ay);
  };
  for (const wn of o.wins || []) {
    const s = windowS({
      w: wn.w || 18,
      h: wn.h || 20,
      view: wn.view || 'warm',
      blinds: wn.blinds,
      tape: wn.tape,
      curtains: wn.curtains ?? wn.view !== 'purple',
      sill: true,
      frame: trim
    });
    put(s, x + wn.x, wy + wn.y);
    if (wn.shutters !== false) {
      const sw = (s.w - 4) / 2;
      void sw;
      const shc = o.shutter || PAL.green;
      g.r(x + wn.x - s.ax - 4, wy + wn.y - s.ay, 4, s.h - 3, shc[2]);
      g.r(x + wn.x - s.ax + s.w, wy + wn.y - s.ay, 4, s.h - 3, shc[2]);
      for (let j = 1; j < s.h - 4; j += 2) {
        g.hl(x + wn.x - s.ax - 4, x + wn.x - s.ax - 1, wy + wn.y - s.ay + j, shc[1]);
        g.hl(x + wn.x - s.ax + s.w, x + wn.x - s.ax + s.w + 3, wy + wn.y - s.ay + j, shc[1]);
      }
    }
  }
  if (o.door !== false) {
    const dx = x + (o.doorX ?? Math.round(w / 2)),
      dcol = o.doorCol || PAL.red;
    // porch: steps + a little roof
    g.r(dx - 16, base - 3, 32, 3, PAL.grey[3]);
    g.r(dx - 13, base, 26, 3, PAL.grey[2]);
    g.hl(dx - 13, dx + 12, base, PAL.snow[3]);
    const d = doorS({col: dcol, wreath: o.wreath !== false, w: 16, h: 28});
    put(d, dx, base - 3);
    // porch light
    g.r(dx + 12, base - 26, 3, 4, PAL.gold[2]);
    g.E.r(dx + 12, base - 26, 3, 3, PAL.warm[4]);
  }
  return {x, w, base, wy, ry, doorX: x + (o.doorX ?? Math.round(w / 2))};
}
