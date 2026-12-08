// reelkit/overlay.js — on-screen graphics kit for 1080x1920 storytime reels.
//
// Everything is a pure function of time (no CSS animations, no timers, no state carried between frames),
// so frames can be rendered out of order by parallel workers.
//
//   import {makeOverlay, newsTexture, cardsTexture, glitchCurve} from '/reelkit/overlay.js';
//   const OV = makeOverlay(document.getElementById('ui'));     // adds two <canvas> children to #ui
//   window.renderAt = T => {
//     ...set camera...
//     OV.begin();                                              // clear (everything hidden)
//     OV.nameTag({name:'BLACK JHON', sub:'SERIAL KILLER', world:headPos, camera, lt, side:'left'});
//     OV.statPop({text:'+$1,000', x:540, y:900, lt});
//     OV.glitch(glitchCurve(lt, 0.8), T);                      // 0..1, T seeds the jitter
//     renderer.render(scene, camera);
//     OV.end();                                                // after render: glitch reads the WebGL canvas
//   };
//
// Common options on every element:
//   lt   local time in the shot (s). Elements pop in from lt=0 (scale + opacity ease).
//   dur  optional: element fades out over the last 0.25 s before lt=dur.
//
// Texture versions for 3D screens (call tex.update(t) inside renderAt to animate):
//   newsTexture(THREE, {headline, sub, ticker, victim, t}) -> CanvasTexture (1024x576)
//   cardsTexture(THREE, {items, footer, title, t})        -> CanvasTexture (1024x768)

export const W = 1080,
  H = 1920;
export const FONT_R = '"Arial Rounded MT Bold","Arial Black",Arial,sans-serif';
export const FONT_B = '"Arial Black","Arial Rounded MT Bold",Arial,sans-serif';
export const COL = {
  red: '#ff2b3a',
  redDark: '#b3101e',
  ink: '#0f1218',
  panel: 'rgba(14,17,24,0.9)',
  white: '#ffffff',
  grey: '#b9c1cf',
  yellow: '#ffd23a',
  green: '#3dff7a',
  navy: '#0b1838'
};

// ---------- math / easing ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const easeOutCubic = x => 1 - Math.pow(1 - clamp(x), 3);
export const easeInOut = x => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
export const easeOutBack = (x, k = 1.9) => {
  x = clamp(x);
  return 1 + (k + 1) * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2);
};
const hash = n => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** pop-in: {s: scale 0..~1.1..1, a: opacity} starting at `delay`, lasting `d` seconds */
export function pop(lt, delay = 0, d = 0.3) {
  const x = (lt - delay) / d;
  return {s: x <= 0 ? 0 : easeOutBack(x), a: clamp(x * 2.2)};
}
/** fade-out multiplier for an element that lives `dur` seconds (1 when dur is undefined) */
export const life = (lt, dur, fade = 0.25) => (dur == null ? 1 : clamp((dur - lt) / fade));
/** a glitch strength envelope for a transition of `dur` seconds: hits fast, flickers, decays */
export function glitchCurve(lt, dur = 0.8) {
  if (lt < 0 || lt > dur) return 0;
  const x = lt / dur,
    env = Math.sin(Math.PI * x) ** 0.6;
  const flick = 0.55 + 0.45 * hash(Math.floor(lt * 30));
  return clamp(env * flick * 1.15);
}

// ---------- canvas helpers ----------
function font(ctx, size, fam = FONT_R, spacing = 0) {
  ctx.font = `${Math.round(size)}px ${fam}`;
  ctx.letterSpacing = spacing ? `${spacing}px` : '0px';
}
/** shrink font until text fits maxW; returns the size used */
function fit(ctx, text, maxW, size, fam = FONT_R, spacing = 0, min = 12) {
  font(ctx, size, fam, spacing);
  while (size > min && ctx.measureText(text).width > maxW) {
    size -= 2;
    font(ctx, size, fam, spacing);
  }
  return size;
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
/** scale (and fade) everything drawn in fn around (ax, ay) */
function scaled(ctx, ax, ay, s, a, fn, rot = 0) {
  if (s <= 0.001 || a <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= clamp(a);
  ctx.translate(ax, ay);
  if (rot) ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.translate(-ax, -ay);
  fn();
  ctx.restore();
}
function shadow(ctx, blur = 24, y = 8, a = 0.45) {
  ctx.shadowColor = `rgba(0,0,0,${a})`;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = y;
  ctx.shadowOffsetX = 0;
}
function noShadow(ctx) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.shadowOffsetX = 0;
}
/** outlined text (thick dark stroke under a fill) */
function outlined(ctx, text, x, y, fill, stroke = '#000', lw = 10) {
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (ctx.measureText(t).width > maxW && line) {
        out.push(line);
        line = word;
      } else line = t;
    }
    out.push(line);
  }
  return out;
}
const pad2 = n => String(Math.floor(n)).padStart(2, '0');
const clockStr = s => `${pad2(s / 3600)}:${pad2((s / 60) % 60)}:${pad2(s % 60)}`;

// ---------- shared drawing primitives (used by DOM layer and by the textures) ----------

/** red LIVE pill with a blinking dot. Returns its width. */
function drawLive(ctx, x, y, s, t, label = 'LIVE') {
  font(ctx, 40 * s, FONT_B, 2 * s);
  const tw = ctx.measureText(label).width,
    h = 64 * s,
    w = tw + 92 * s;
  shadow(ctx, 18 * s, 6 * s, 0.4);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#ff3a48');
  g.addColorStop(1, '#d4111f');
  ctx.fillStyle = g;
  rrect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  noShadow(ctx);
  const on = t % 1 < 0.62;
  ctx.fillStyle = on ? '#fff' : 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(x + 36 * s, y + h / 2, 11 * s, 0, Math.PI * 2);
  ctx.fill();
  if (on) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.arc(x + 36 * s, y + h / 2, (14 + 5 * (t % 1)) * s, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 62 * s, y + h / 2 + 2 * s);
  return w;
}
/** dark channel bug next to the LIVE pill */
function drawChannel(ctx, x, y, s, text, clock) {
  font(ctx, 34 * s, FONT_B, 1 * s);
  const tw = ctx.measureText(text).width,
    h = 64 * s;
  font(ctx, 32 * s, FONT_R);
  const cw = clock ? ctx.measureText(clock).width + 36 * s : 0;
  const w = tw + 40 * s + cw;
  shadow(ctx, 18 * s, 6 * s, 0.4);
  ctx.fillStyle = 'rgba(10,14,24,0.92)';
  rrect(ctx, x, y, w, h, 14 * s);
  ctx.fill();
  noShadow(ctx);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  font(ctx, 34 * s, FONT_B, 1 * s);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, x + 20 * s, y + h / 2 + 2 * s);
  if (clock) {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x + tw + 38 * s, y + 14 * s, 2 * s, h - 28 * s);
    font(ctx, 32 * s, FONT_R);
    ctx.fillStyle = COL.yellow;
    ctx.fillText(clock, x + tw + 56 * s, y + h / 2 + 2 * s);
  }
  return w;
}
/** "VICTIM #7" info box. victim: string | {title, lines:[...]} */
function drawVictim(ctx, x, y, w, s, victim) {
  const v = typeof victim === 'string' ? {title: victim, lines: []} : victim;
  const lines = v.lines || [];
  const hh = 70 * s,
    lh = 44 * s,
    bh = lines.length ? lines.length * lh + 26 * s : 0;
  shadow(ctx, 24 * s, 8 * s, 0.5);
  ctx.fillStyle = 'rgba(10,14,24,0.94)';
  rrect(ctx, x, y, w, hh + bh, 16 * s);
  ctx.fill();
  noShadow(ctx);
  ctx.save();
  rrect(ctx, x, y, w, hh + bh, 16 * s);
  ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + hh);
  g.addColorStop(0, '#ff3442');
  g.addColorStop(1, '#c90f1c');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, hh);
  ctx.restore();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  fit(ctx, v.title, w - 30 * s, 44 * s, FONT_B, 1 * s);
  ctx.fillStyle = '#fff';
  ctx.fillText(v.title, x + w / 2, y + hh / 2 + 2 * s);
  ctx.textAlign = 'left';
  lines.forEach((ln, i) => {
    const m = /^([^:]+):\s*(.*)$/.exec(String(ln)),
      k = m ? m[1] : ln,
      val = m ? m[2] : null;
    const yy = y + hh + 13 * s + lh * i + lh / 2;
    if (val != null) {
      font(ctx, 28 * s, FONT_R, 1 * s);
      ctx.fillStyle = COL.grey;
      ctx.fillText(k.toUpperCase(), x + 22 * s, yy);
      ctx.textAlign = 'right';
      fit(ctx, val, w * 0.55, 30 * s, FONT_R);
      ctx.fillStyle = '#fff';
      ctx.fillText(val, x + w - 22 * s, yy);
      ctx.textAlign = 'left';
    } else {
      fit(ctx, ln, w - 44 * s, 30 * s, FONT_R);
      ctx.fillStyle = '#fff';
      ctx.fillText(ln, x + 22 * s, yy);
    }
  });
  return hh + bh;
}
/** "BREAKING NEWS" tab + red headline banner + sub strip, revealed by a left-to-right wipe k (0..1) */
function drawHeadline(ctx, x, y, w, s, headline, sub, k, tab = 'BREAKING NEWS') {
  const tabH = 56 * s,
    bh = 136 * s,
    sh = 74 * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 40 * s, y - 40 * s, (w + 80 * s) * easeOutCubic(k), tabH + bh + sh + 100 * s);
  ctx.clip();
  // tab
  font(ctx, 32 * s, FONT_B, 3 * s);
  const tabW = ctx.measureText(tab).width + 44 * s;
  shadow(ctx, 30 * s, 10 * s, 0.5);
  ctx.fillStyle = '#fff';
  rrect(ctx, x, y, tabW, tabH + 16 * s, [14 * s, 14 * s, 0, 0]);
  ctx.fill();
  // banner
  const g = ctx.createLinearGradient(0, y + tabH, 0, y + tabH + bh);
  g.addColorStop(0, '#ff2f3e');
  g.addColorStop(1, '#c20d1a');
  ctx.fillStyle = g;
  rrect(ctx, x, y + tabH, w, bh, [0, 16 * s, 0, 0]);
  ctx.fill();
  noShadow(ctx);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y + tabH, w, 6 * s);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  font(ctx, 32 * s, FONT_B, 3 * s);
  ctx.fillStyle = COL.red;
  ctx.fillText(tab, x + 22 * s, y + tabH / 2 + 3 * s);
  const hs = fit(ctx, headline, w - 56 * s, 76 * s, FONT_B, 0);
  ctx.shadowColor = 'rgba(80,0,0,0.6)';
  ctx.shadowOffsetY = 4 * s;
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.fillText(headline, x + 28 * s, y + tabH + bh / 2 + hs * 0.04);
  noShadow(ctx);
  // sub strip
  if (sub) {
    ctx.fillStyle = '#f4f6fa';
    rrect(ctx, x, y + tabH + bh, w, sh, [0, 0, 16 * s, 16 * s]);
    ctx.fill();
    fit(ctx, sub, w - 56 * s, 40 * s, FONT_R, 0.5 * s);
    ctx.fillStyle = COL.ink;
    ctx.fillText(sub, x + 28 * s, y + tabH + bh + sh / 2 + 2 * s);
  }
  ctx.restore();
  return tabH + bh + (sub ? sh : 0);
}
/** ticker crawl. Text scrolls left at `speed` px/s (in unscaled px). */
function drawTicker(ctx, x, y, w, s, text, t, label = 'LATEST', speed = 170) {
  const h = 72 * s;
  ctx.fillStyle = 'rgba(8,12,22,0.95)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = COL.yellow;
  ctx.fillRect(x, y, w, 4 * s);
  font(ctx, 32 * s, FONT_B, 2 * s);
  const lw = ctx.measureText(label).width + 44 * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + lw, y, w - lw, h);
  ctx.clip();
  font(ctx, 36 * s, FONT_R, 0.5 * s);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const item = String(text).toUpperCase() + '   ●   ';
  const iw = ctx.measureText(item).width;
  let ox = x + lw + 24 * s - ((t * speed * s) % iw);
  ctx.fillStyle = '#fff';
  for (; ox < x + w; ox += iw) ctx.fillText(item, ox, y + h / 2 + 3 * s);
  ctx.restore();
  ctx.fillStyle = COL.yellow;
  ctx.fillRect(x, y, lw, h);
  ctx.beginPath();
  ctx.moveTo(x + lw, y);
  ctx.lineTo(x + lw + 18 * s, y + h / 2);
  ctx.lineTo(x + lw, y + h);
  ctx.fill();
  font(ctx, 32 * s, FONT_B, 2 * s);
  ctx.fillStyle = COL.ink;
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 20 * s, y + h / 2 + 3 * s);
  return h;
}
/** blocky Roblox-style avatar in a square. it: {color, skin, unknown} */
function drawAvatar(ctx, x, y, a, it = {}) {
  ctx.save();
  rrect(ctx, x, y, a, a, a * 0.14);
  ctx.clip();
  const bg = ctx.createLinearGradient(0, y, 0, y + a);
  bg.addColorStop(0, '#2a3346');
  bg.addColorStop(1, '#151a26');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, a, a);
  const cx = x + a / 2;
  if (it.unknown) {
    ctx.fillStyle = '#05070b';
    ctx.fillRect(cx - a * 0.2, y + a * 0.16, a * 0.4, a * 0.36);
    ctx.fillRect(cx - a * 0.38, y + a * 0.58, a * 0.76, a * 0.5);
    font(ctx, a * 0.34, FONT_B);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COL.red;
    ctx.fillText('?', cx, y + a * 0.36);
  } else {
    ctx.fillStyle = it.color || '#3b82f6'; // torso
    ctx.fillRect(cx - a * 0.38, y + a * 0.62, a * 0.76, a * 0.5);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(cx - a * 0.38, y + a * 0.62, a * 0.76, a * 0.05);
    ctx.fillStyle = it.skin || '#f5cd30'; // head
    rrect(ctx, cx - a * 0.21, y + a * 0.16, a * 0.42, a * 0.42, a * 0.06);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillRect(cx - a * 0.11, y + a * 0.29, a * 0.05, a * 0.08);
    ctx.fillRect(cx + a * 0.06, y + a * 0.29, a * 0.05, a * 0.08);
    ctx.lineWidth = a * 0.025;
    ctx.strokeStyle = '#111';
    ctx.beginPath();
    ctx.arc(cx, y + a * 0.4, a * 0.09, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  rrect(ctx, x + 1, y + 1, a - 2, a - 2, a * 0.14);
  ctx.stroke();
}
/** stacked dossier of person cards; returns total height. lt drives the staggered pop-in. */
function drawCards(ctx, x, y, w, s, {items = [], footer, title, lt = 9}) {
  const ch = 168 * s,
    gap = 20 * s,
    a = 128 * s;
  let yy = y;
  if (title) {
    const p = pop(lt, 0, 0.25);
    scaled(ctx, x, yy, 1, p.a, () => {
      font(ctx, 30 * s, FONT_B, 4 * s);
      const tw = ctx.measureText(title).width;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      shadow(ctx, 12 * s, 3 * s, 0.8);
      ctx.fillStyle = '#fff';
      ctx.fillText(title, x + 4 * s, yy + 22 * s);
      noShadow(ctx);
      ctx.fillStyle = COL.red;
      ctx.fillRect(x + tw + 22 * s, yy + 20 * s, w - tw - 22 * s, 4 * s);
    });
    yy += 64 * s;
  }
  items.forEach((it, i) => {
    const d = 0.12 + i * 0.16,
      k = easeOutCubic((lt - d) / 0.35),
      p = pop(lt, d, 0.32);
    if (k <= 0) return;
    const rot = (i % 2 ? 1 : -1) * 0.012,
      cy = yy + i * (ch + gap);
    ctx.save();
    ctx.globalAlpha *= p.a;
    ctx.translate((1 - k) * 220 * s, 0);
    ctx.translate(x + w / 2, cy + ch / 2);
    ctx.rotate(rot * (1 - k * 0.5));
    ctx.translate(-(x + w / 2), -(cy + ch / 2));
    // paper stack edge behind
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    rrect(ctx, x + 10 * s, cy + 10 * s, w, ch, 20 * s);
    ctx.fill();
    shadow(ctx, 30 * s, 12 * s, 0.55);
    ctx.fillStyle = 'rgba(16,20,30,0.95)';
    rrect(ctx, x, cy, w, ch, 20 * s);
    ctx.fill();
    noShadow(ctx);
    ctx.save();
    rrect(ctx, x, cy, w, ch, 20 * s);
    ctx.clip();
    ctx.fillStyle = it.color || COL.red;
    ctx.fillRect(x, cy, 10 * s, ch);
    ctx.restore();
    drawAvatar(ctx, x + 28 * s, cy + (ch - a) / 2, a, it);
    const tx = x + 28 * s + a + 28 * s,
      tw = w - (tx - x) - 28 * s;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    fit(ctx, String(it.name || '').toUpperCase(), tw, 46 * s, FONT_B, 0.5 * s);
    ctx.fillStyle = '#fff';
    ctx.fillText(String(it.name || '').toUpperCase(), tx, cy + 58 * s);
    if (it.line) {
      fit(ctx, it.line, tw, 30 * s, FONT_R);
      ctx.fillStyle = COL.grey;
      ctx.fillText(it.line, tx, cy + 102 * s);
    }
    if (it.contact) {
      const c = /^last/i.test(it.contact) ? it.contact : `LAST CONTACT: ${it.contact}`;
      fit(ctx, c.toUpperCase(), tw, 30 * s, FONT_R, 1 * s);
      ctx.fillStyle = '#ff4552';
      ctx.fillText(c.toUpperCase(), tx, cy + 142 * s);
    }
    // stamp
    if (it.stamp) {
      ctx.save();
      ctx.translate(x + w - 90 * s, cy + 52 * s);
      ctx.rotate(-0.18);
      font(ctx, 26 * s, FONT_B, 2 * s);
      const sw = ctx.measureText(it.stamp).width + 24 * s;
      ctx.strokeStyle = 'rgba(255,60,70,0.85)';
      ctx.lineWidth = 4 * s;
      rrect(ctx, -sw / 2, -22 * s, sw, 44 * s, 8 * s);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,60,70,0.9)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.stamp, 0, 2 * s);
      ctx.restore();
    }
    ctx.restore();
  });
  yy += items.length * (ch + gap);
  if (footer) {
    const d = 0.2 + items.length * 0.16,
      p = pop(lt, d, 0.3),
      fh = 76 * s;
    scaled(ctx, x + w / 2, yy + fh / 2, p.s, p.a, () => {
      shadow(ctx, 24 * s, 8 * s, 0.5);
      const g = ctx.createLinearGradient(0, yy, 0, yy + fh);
      g.addColorStop(0, '#ff2f3e');
      g.addColorStop(1, '#c20d1a');
      ctx.fillStyle = g;
      rrect(ctx, x, yy, w, fh, fh / 2);
      ctx.fill();
      noShadow(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      fit(ctx, String(footer).toUpperCase(), w - 60 * s, 40 * s, FONT_B, 2 * s);
      ctx.fillStyle = '#fff';
      ctx.fillText(String(footer).toUpperCase(), x + w / 2, yy + fh / 2 + 2 * s);
    });
    yy += fh;
  }
  return yy - y;
}

// ---------- the DOM overlay ----------
export function makeOverlay(root, opts = {}) {
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    Object.assign(c.style, {position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px', pointerEvents: 'none'});
    return c;
  };
  const gl = mk();
  gl.style.display = 'none';
  gl.dataset.reelkit = 'glitch'; // RGB-split copy of the 3D frame (below scene captions)
  const DPR = opts.dpr ?? (window.devicePixelRatio || 1); // 2 when rendering 4K (render_fast --4k)
  const fx = mk();
  fx.dataset.reelkit = 'overlay'; // all graphics
  fx.width = W * DPR;
  fx.height = H * DPR;
  root.insertBefore(gl, root.firstChild);
  root.appendChild(fx);
  const ctx = fx.getContext('2d'),
    gctx = gl.getContext('2d');
  const tmp = [0, 1, 2].map(() => {
    const c = document.createElement('canvas');
    c.width = W / 2;
    c.height = H / 2;
    return c;
  });
  const comp = document.createElement('canvas');
  comp.width = W / 2;
  comp.height = H / 2;
  let glitchS = 0,
    glitchT = 0;
  const source = () =>
    opts.source ||
    document.querySelector('canvas#gl') ||
    [...document.querySelectorAll('canvas')].find(c => c !== gl && c !== fx && !root.contains(c));

  const project = (world, camera) => {
    const p = world.clone().project(camera);
    return {x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H, visible: p.z > -1 && p.z < 1 && Math.abs(p.x) < 1.3 && Math.abs(p.y) < 1.3};
  };

  const OV = {
    canvas: fx,
    ctx,
    project,
    begin() {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      glitchS = 0;
    },

    /** name tag tracking a 3D point. side: which side of the point the label sits on. */
    nameTag({name, sub, world, camera, x, y, lt = 9, side = 'right', dur, rise = 150, out = 110, color = COL.red}) {
      let px = x,
        py = y;
      if (world && camera) {
        const p = project(world, camera);
        if (!p.visible) return;
        px = p.x;
        py = p.y;
      }
      const L = life(lt, dur);
      if (L <= 0) return;
      const dir = side === 'left' ? -1 : 1;
      font(ctx, 54, FONT_B, 0.5);
      const nw = ctx.measureText(name).width;
      font(ctx, 32, FONT_R, 3);
      const sw = sub ? ctx.measureText(sub.toUpperCase()).width : 0;
      const bw = Math.max(nw, sw) + 62,
        bh = sub ? 136 : 92;
      // elbow: diagonal up-out, then horizontal into the box
      let bx = dir > 0 ? px + out : px - out - bw,
        by = py - rise - bh / 2;
      bx = clamp(bx, 36, W - 36 - bw);
      by = clamp(by, 120, H - 300 - bh);
      const jx = dir > 0 ? bx : bx + bw,
        jy = by + bh / 2,
        ex = jx - dir * 46;
      ctx.save();
      ctx.globalAlpha = L;
      // line (draws itself on)
      const k = easeOutCubic(lt / 0.25);
      const pts = [
        [px, py],
        [ex, jy],
        [jx, jy]
      ];
      const seg = [Math.hypot(ex - px, jy - py), Math.abs(jx - ex)],
        tot = seg[0] + seg[1];
      let rem = k * tot;
      const path = [pts[0]];
      for (let i = 0; i < 2 && rem > 0; i++) {
        const f = Math.min(1, rem / (seg[i] || 1));
        rem -= seg[i];
        path.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const [lw, c] of [
        [10, 'rgba(0,0,0,0.55)'],
        [4.5, '#fff']
      ]) {
        ctx.strokeStyle = c;
        ctx.lineWidth = lw;
        ctx.beginPath();
        path.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
        ctx.stroke();
      }
      // dot with a pulse ring
      const dp = pop(lt, 0, 0.22);
      scaled(ctx, px, py, dp.s, dp.a, () => {
        const ph = (lt * 1.2) % 1;
        ctx.strokeStyle = `rgba(255,43,58,${0.8 * (1 - ph)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(px, py, 12 + ph * 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#000';
        ctx.globalAlpha *= 0.5;
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha /= 0.5;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
      });
      // box
      const bp = pop(lt, 0.14, 0.32);
      scaled(ctx, jx, jy, bp.s, bp.a, () => {
        shadow(ctx, 28, 10, 0.5);
        ctx.fillStyle = 'rgba(12,15,22,0.93)';
        rrect(ctx, bx, by, bw, bh, 18);
        ctx.fill();
        noShadow(ctx);
        ctx.save();
        rrect(ctx, bx, by, bw, bh, 18);
        ctx.clip();
        ctx.fillStyle = color;
        ctx.fillRect(dir > 0 ? bx : bx + bw - 9, by, 9, bh);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.13)';
        ctx.lineWidth = 2;
        rrect(ctx, bx + 1, by + 1, bw - 2, bh - 2, 17);
        ctx.stroke();
        const tx = bx + (dir > 0 ? 36 : 26);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        font(ctx, 54, FONT_B, 0.5);
        ctx.fillStyle = '#fff';
        ctx.fillText(name, tx, by + (sub ? 70 : 66));
        if (sub) {
          font(ctx, 32, FONT_R, 3);
          ctx.fillStyle = '#ff4552';
          ctx.fillText(sub.toUpperCase(), tx, by + 114);
        }
      });
      ctx.restore();
    },

    /** full-frame broadcast insert: LIVE pill, channel bug, victim box, headline banner, ticker crawl */
    news({
      headline = 'BREAKING NEWS',
      sub,
      ticker,
      victim,
      channel = 'RBX NEWS 24',
      clock = '21:52',
      tab = 'BREAKING NEWS',
      t = 0,
      lt = t,
      dur,
      y = 1080
    }) {
      const L = life(lt, dur);
      if (L <= 0) return;
      ctx.save();
      ctx.globalAlpha = L;
      // subtle top/bottom vignette so text pops on any scene
      const vg = ctx.createLinearGradient(0, y - 260, 0, H);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.5, 'rgba(0,0,0,0.45)');
      vg.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.globalAlpha = L * clamp(lt / 0.3);
      ctx.fillStyle = vg;
      ctx.fillRect(0, y - 260, W, H - y + 260);
      ctx.globalAlpha = L;
      let p = pop(lt, 0, 0.3);
      scaled(ctx, 48, 152, p.s, p.a, () => {
        const lw = drawLive(ctx, 48, 120, 1, t);
        drawChannel(ctx, 48 + lw + 14, 120, 1, channel, clock);
      });
      if (victim) {
        p = pop(lt, 0.35, 0.32);
        scaled(ctx, W - 48, y - 60, p.s, p.a, () => {
          drawVictim(ctx, W - 48 - 380, y - 60 - victimH(victim), 380, 1, victim);
        });
      }
      const hh = drawHeadline(ctx, 40, y, W - 80, 1, headline, sub, (lt - 0.1) / 0.45, tab);
      if (ticker) {
        const k = easeOutCubic((lt - 0.3) / 0.35);
        ctx.save();
        ctx.translate(0, (1 - k) * 120);
        ctx.globalAlpha *= k;
        drawTicker(ctx, 0, y + hh + 40, W, 1, ticker, t);
        ctx.restore();
      }
      ctx.restore();
    },

    /** person-of-interest dossier */
    cards({items = [], footer, title, lt = 9, x = 60, y = 520, w = W - 120, dur}) {
      const L = life(lt, dur);
      if (L <= 0) return;
      ctx.save();
      ctx.globalAlpha = L;
      drawCards(ctx, x, y, w, 1, {items, footer, title, lt});
      ctx.restore();
    },

    /** glitch / chromatic aberration. strength 0..1; t (scene time) seeds the jitter. Composited in end(). */
    glitch(strength, t = 0) {
      if (typeof strength === 'object') {
        t = strength.t ?? 0;
        strength = strength.strength ?? 0;
      }
      glitchS = Math.max(glitchS, clamp(strength));
      glitchT = t;
    },

    /** phone-recording frame: REC dot, running timer, corner brackets */
    rec({t = 0, lt = t, start = 0, label = 'REC', info = '1080p · 30 FPS', dur, top = 110, bottom = 300, inset = 54}) {
      const L = life(lt, dur);
      if (L <= 0) return;
      const p = pop(lt, 0, 0.25);
      const a = p.a * L,
        grow = 0.9 + 0.1 * easeOutCubic(lt / 0.3);
      ctx.save();
      ctx.globalAlpha = a;
      // soft vignette
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.62);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
      const x0 = inset,
        y0 = top,
        x1 = W - inset,
        y1 = H - bottom,
        cx = W / 2,
        cy = (y0 + y1) / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1 / grow, 1 / grow);
      ctx.translate(-cx, -cy);
      const Lb = 110;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const [lw, c] of [
        [13, 'rgba(0,0,0,0.35)'],
        [7, '#fff']
      ]) {
        ctx.strokeStyle = c;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x0, y0 + Lb);
        ctx.lineTo(x0, y0);
        ctx.lineTo(x0 + Lb, y0);
        ctx.moveTo(x1 - Lb, y0);
        ctx.lineTo(x1, y0);
        ctx.lineTo(x1, y0 + Lb);
        ctx.moveTo(x0, y1 - Lb);
        ctx.lineTo(x0, y1);
        ctx.lineTo(x0 + Lb, y1);
        ctx.moveTo(x1 - Lb, y1);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x1, y1 - Lb);
        ctx.stroke();
      }
      // centre crosshair
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 26, cy);
      ctx.lineTo(cx + 26, cy);
      ctx.moveTo(cx, cy - 26);
      ctx.lineTo(cx, cy + 26);
      ctx.stroke();
      ctx.restore();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      shadow(ctx, 10, 2, 0.6);
      const on = t % 1 < 0.6;
      ctx.fillStyle = on ? '#ff2533' : 'rgba(255,37,51,0.25)';
      ctx.beginPath();
      ctx.arc(x0 + 52, y0 + 62, 17, 0, Math.PI * 2);
      ctx.fill();
      font(ctx, 46, FONT_B, 2);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, x0 + 84, y0 + 65);
      ctx.textAlign = 'right';
      font(ctx, 44, FONT_R, 2);
      ctx.fillText(clockStr(start + Math.max(0, t)), x1 - 34, y0 + 65);
      font(ctx, 28, FONT_R, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.textAlign = 'left';
      ctx.fillText(info, x0 + 36, y1 - 44);
      // battery
      noShadow(ctx);
      const bx = x1 - 112,
        byy = y1 - 62;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      rrect(ctx, bx, byy, 66, 34, 7);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillRect(bx + 68, byy + 11, 6, 12);
      ctx.fillStyle = '#4cff7d';
      rrect(ctx, bx + 5, byy + 5, 42, 24, 4);
      ctx.fill();
      ctx.restore();
    },

    /** cartoon sound-effect word: pops in, wobbles, fades. */
    sfxWord({
      text = 'ZAP!',
      x = W / 2,
      y = H / 2,
      lt = 9,
      color = COL.yellow,
      angle = -9,
      size = 180,
      dur = 1.1,
      burst = false,
      fam = FONT_B,
      stroke = '#111'
    }) {
      if (lt < 0 || lt > dur) return;
      const sIn = lt < 0.1 ? easeOutCubic(lt / 0.1) * 1.28 : 1.28 - 0.28 * easeOutBack((lt - 0.1) / 0.22, 3.2);
      const out = clamp((dur - lt) / 0.28),
        sc = sIn * (1 + (1 - out) * 0.25);
      const rot = ((angle + Math.sin(lt * 17) * 4 * Math.exp(-lt * 2.5)) * Math.PI) / 180;
      scaled(
        ctx,
        x,
        y,
        sc,
        out,
        () => {
          if (burst) {
            const n = 14,
              R = size * 1.25,
              r = size * 0.82,
              br = (lt * 30 * Math.PI) / 180;
            ctx.beginPath();
            for (let i = 0; i < n * 2; i++) {
              const a = br + (i * Math.PI) / n,
                rr = (i % 2 ? r : R) * (1 + 0.08 * Math.sin(i * 2.3));
              const px = x + Math.cos(a) * rr * 1.15,
                py = y + Math.sin(a) * rr * 0.8;
              i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
            }
            ctx.closePath();
            ctx.fillStyle = typeof burst === 'string' ? burst : '#fff';
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 10;
            ctx.lineJoin = 'round';
            ctx.fill();
            ctx.stroke();
          }
          font(ctx, size, fam, -size * 0.02);
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';
          const chars = [...text],
            ws = chars.map(c => ctx.measureText(c).width),
            tw = ws.reduce((a, b) => a + b, 0) - size * 0.02 * chars.length;
          const g = ctx.createLinearGradient(0, -size * 0.42, 0, size * 0.42);
          g.addColorStop(0, '#fff');
          g.addColorStop(0.18, color);
          g.addColorStop(1, shade(color, -0.25));
          const pass = fn => {
            let cx = x - tw / 2;
            chars.forEach((c, i) => {
              const dy = Math.sin(lt * 11 + i * 1.3) * size * 0.035 * Math.exp(-lt * 1.5);
              const r = Math.sin(lt * 9 + i * 2.1) * 0.06 * Math.exp(-lt * 1.5);
              ctx.save();
              ctx.translate(cx + ws[i] / 2, y + dy);
              ctx.rotate(r);
              fn(c, -ws[i] / 2);
              ctx.restore();
              cx += ws[i] - size * 0.02;
            });
          };
          ctx.lineJoin = 'round';
          pass((c, ox) => {
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fillText(c, ox + size * 0.05, size * 0.07);
          });
          pass((c, ox) => {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = size * 0.2;
            ctx.strokeText(c, ox, 0);
          });
          pass((c, ox) => {
            ctx.fillStyle = g;
            ctx.fillText(c, ox, 0);
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = size * 0.018;
            ctx.strokeText(c, ox, -size * 0.012);
          });
        },
        rot
      );
    },

    /** typewriter text box. Characters appear at `cps`; box size is fixed by the full text. */
    type({text = '', lt = 9, x = 60, y = 1220, w = W - 120, cps = 28, size = 48, speaker, delay = 0.25, dur, align = 'left'}) {
      const L = life(lt, dur);
      if (L <= 0) return;
      font(ctx, size, FONT_R);
      const lines = wrap(ctx, text, w - 88);
      const lh = size * 1.3,
        bh = lines.length * lh + 76,
        p = pop(lt, 0, 0.28);
      const n = Math.max(0, Math.floor((lt - delay) * cps));
      ctx.save();
      ctx.globalAlpha = L;
      scaled(ctx, x + w / 2, y + bh / 2, 0.92 + 0.08 * p.s, p.a, () => {
        shadow(ctx, 30, 12, 0.5);
        ctx.fillStyle = 'rgba(12,15,22,0.92)';
        rrect(ctx, x, y, w, bh, 26);
        ctx.fill();
        noShadow(ctx);
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 3;
        rrect(ctx, x + 1.5, y + 1.5, w - 3, bh - 3, 25);
        ctx.stroke();
        if (speaker) {
          font(ctx, 32, FONT_B, 2);
          const sw = ctx.measureText(speaker.toUpperCase()).width + 40;
          ctx.fillStyle = COL.red;
          rrect(ctx, x + 34, y - 26, sw, 52, 14);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';
          ctx.fillText(speaker.toUpperCase(), x + 54, y + 2);
        }
        font(ctx, size, FONT_R);
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#fff';
        let left = n,
          cx = x + 44,
          cy = y + 38 + size;
        for (let i = 0; i < lines.length; i++) {
          const ln = lines[i],
            shown = ln.slice(0, Math.max(0, left));
          cy = y + 38 + size + i * lh;
          const ox = align === 'center' ? x + (w - ctx.measureText(ln).width) / 2 : x + 44;
          ctx.fillText(shown, ox, cy);
          cx = ox + ctx.measureText(shown).width;
          if (left <= ln.length) break;
          left -= ln.length + 1;
        }
        const typing = n < text.length;
        if (typing || (lt * 2.2) % 1 < 0.55) {
          ctx.fillStyle = COL.red;
          ctx.fillRect(cx + 6, cy - size * 0.78, size * 0.12, size * 0.9);
        }
      });
      ctx.restore();
    },

    /** "+$1,000" floating up and fading */
    statPop({text = '+$1,000', x = W / 2, y = H / 2, lt = 9, color = COL.green, size = 110, dur = 1.5, rise = 200}) {
      if (lt < 0 || lt > dur) return;
      const p = pop(lt, 0, 0.32),
        out = clamp((dur - lt) / 0.4),
        yy = y - easeOutCubic(lt / dur) * rise;
      scaled(ctx, x, yy, p.s, p.a * out, () => {
        font(ctx, size, FONT_B, 0);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const g = ctx.createLinearGradient(0, yy - size / 2, 0, yy + size / 2);
        g.addColorStop(0, '#eaffef');
        g.addColorStop(0.3, color);
        g.addColorStop(1, shade(color, -0.3));
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillText(text, x + 5, yy + 9);
        outlined(ctx, text, x, yy, g, '#0a0d12', size * 0.17);
        // sparkles
        for (let i = 0; i < 4; i++) {
          const a = i * 1.7 + 0.6,
            r = size * (0.75 + ((0.35 * i) % 2)),
            k = clamp((lt - 0.08 * i) / 0.5);
          if (k <= 0 || k >= 1) continue;
          const sx = x + Math.cos(a) * r * 1.9 * (0.6 + k * 0.4),
            sy = yy + Math.sin(a) * r * 0.7 * (0.6 + k * 0.4),
            ss = size * 0.14 * Math.sin(Math.PI * k);
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.moveTo(sx, sy - ss);
          ctx.lineTo(sx + ss * 0.3, sy);
          ctx.lineTo(sx, sy + ss);
          ctx.lineTo(sx - ss * 0.3, sy);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(sx - ss, sy);
          ctx.lineTo(sx, sy + ss * 0.3);
          ctx.lineTo(sx + ss, sy);
          ctx.lineTo(sx, sy - ss * 0.3);
          ctx.closePath();
          ctx.fill();
        }
      });
    },

    /** finish the frame. Call after renderer.render() so the glitch can sample the 3D frame. */
    end() {
      if (glitchS <= 0.001) {
        gl.style.display = 'none';
        fx.style.transform = '';
        fx.style.filter = '';
        return;
      }
      const s = glitchS,
        seed = Math.floor(glitchT * 30) + 1,
        src = source();
      gl.style.display = 'block';
      const w = W / 2,
        h = H / 2;
      if (src) {
        const chans = ['#f00', '#0f0', '#00f'];
        tmp.forEach((c, i) => {
          const x = c.getContext('2d');
          x.globalCompositeOperation = 'copy';
          x.drawImage(src, 0, 0, w, h);
          x.globalCompositeOperation = 'multiply';
          x.fillStyle = chans[i];
          x.fillRect(0, 0, w, h);
        });
        const cc = comp.getContext('2d');
        cc.globalCompositeOperation = 'copy';
        cc.fillStyle = '#000';
        cc.fillRect(0, 0, w, h);
        cc.globalCompositeOperation = 'lighter';
        const d = (6 + 22 * s) * (0.6 + 0.8 * hash(seed));
        cc.drawImage(tmp[0], -d, d * 0.15 * (hash(seed + 3) - 0.5));
        cc.drawImage(tmp[1], 0, 0);
        cc.drawImage(tmp[2], d, 0);
        gctx.globalCompositeOperation = 'copy';
        gctx.imageSmoothingEnabled = true;
        gctx.drawImage(comp, 0, 0, W, H);
        gctx.globalCompositeOperation = 'source-over';
        // horizontal band displacement (scanline jitter)
        const bands = Math.round(3 + 10 * s);
        for (let i = 0; i < bands; i++) {
          const r1 = hash(seed * 7.1 + i),
            r2 = hash(seed * 3.3 + i * 5.7),
            r3 = hash(seed + i * 11.9);
          const by = Math.floor(r1 * H),
            bhh = Math.floor(8 + r2 * 120 * s),
            off = (r3 - 0.5) * 260 * s;
          gctx.drawImage(comp, 0, by / 2, w, bhh / 2, off, by, W, bhh);
          if (r2 > 0.7) {
            gctx.fillStyle = `rgba(${r3 > 0.5 ? '255,40,80' : '40,220,255'},${0.25 * s})`;
            gctx.fillRect(0, by, W, bhh);
          }
        }
        // blocky digital noise
        for (let i = 0; i < Math.round(8 * s); i++) {
          const r1 = hash(seed * 1.9 + i * 3.1),
            r2 = hash(seed * 4.7 + i * 2.3);
          gctx.fillStyle = `rgba(255,255,255,${0.15 + 0.3 * r2 * s})`;
          gctx.fillRect(r1 * W, r2 * H, 20 + 160 * r2, 6 + 18 * r1);
        }
      } else {
        gctx.clearRect(0, 0, W, H);
      }
      // scanlines + rolling bar
      gctx.fillStyle = `rgba(0,0,0,${0.22 * s})`;
      for (let yy = 0; yy < H; yy += 6) gctx.fillRect(0, yy, W, 2);
      const roll = ((glitchT * 900) % (H + 300)) - 150;
      const rg = gctx.createLinearGradient(0, roll - 120, 0, roll + 120);
      rg.addColorStop(0, 'rgba(255,255,255,0)');
      rg.addColorStop(0.5, `rgba(255,255,255,${0.12 * s})`);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      gctx.fillStyle = rg;
      gctx.fillRect(0, roll - 120, W, 240);
      // graphics layer: RGB split + jitter
      const d2 = Math.round(3 + 12 * s),
        jx = Math.round((hash(seed + 9) - 0.5) * 40 * s);
      fx.style.transform = `translateX(${jx}px)`;
      fx.style.filter = `drop-shadow(${d2}px 0 0 rgba(255,0,60,0.75)) drop-shadow(${-2 * d2}px 0 0 rgba(0,230,255,0.75))`;
    }
  };
  return OV;
}
function victimH(v) {
  const n = typeof v === 'string' ? 0 : (v.lines || []).length;
  return 70 + (n ? n * 44 + 26 : 0);
}
function shade(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = c => Math.round(clamp(k < 0 ? c * (1 + k) : c + (255 - c) * k, 0, 255));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ---------- canvas textures for 3D screens ----------
function makeTex(THREE, w, h, draw, opts) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.update = (t = 0, more = {}) => {
    Object.assign(opts, more);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    draw(ctx, w, h, {...opts, t});
    tex.needsUpdate = true;
    return tex;
  };
  tex.update(opts.t || 0);
  return tex;
}
function screenBg(ctx, w, h, t, c0 = '#0c1a3d', c1 = '#190a1e') {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, c0);
  g.addColorStop(1, c1);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120,170,255,0.07)';
  ctx.lineWidth = 2;
  for (let x = ((t * 20) % 48) - 48; x < w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}
function screenFx(ctx, w, h) {
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.7);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

/** news broadcast as a 1024x576 CanvasTexture. Animate with tex.update(t). */
export function newsTexture(THREE, opts = {}) {
  return makeTex(
    THREE,
    1024,
    576,
    (ctx, w, h, o) => {
      const {headline = 'BREAKING NEWS', sub, ticker, victim, channel = 'RBX NEWS 24', clock = '21:52', t = 0, photo = {}} = o;
      screenBg(ctx, w, h, t);
      // "photo" of the suspect, red-lit, behind a frame
      const px = 40,
        py = 100,
        pw = 400,
        ph = 196;
      ctx.save();
      rrect(ctx, px, py, pw, ph, 14);
      ctx.clip();
      const pg = ctx.createRadialGradient(px + pw / 2, py + ph * 0.4, 10, px + pw / 2, py + ph / 2, pw * 0.7);
      pg.addColorStop(0, '#7a1420');
      pg.addColorStop(1, '#16070b');
      ctx.fillStyle = pg;
      ctx.fillRect(px, py, pw, ph);
      drawAvatar(ctx, px + pw - 210, py + 16, 180, {unknown: photo.unknown ?? true, color: photo.color, skin: photo.skin});
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      rrect(ctx, px, py, pw, ph, 14);
      ctx.stroke();
      font(ctx, 20, FONT_B, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(photo.label || 'SUSPECT', px + 14, py + ph - 20);
      const lw = drawLive(ctx, 32, 28, 0.8, t);
      drawChannel(ctx, 32 + lw + 12, 28, 0.8, channel, clock);
      if (victim) drawVictim(ctx, 476, 100, 508, 0.9, victim);
      drawHeadline(ctx, 0, 312, w, 0.7, headline, sub, 1);
      if (ticker) drawTicker(ctx, 0, h - 58, w, 0.8, ticker, t);
      screenFx(ctx, w, h);
    },
    opts
  );
}

/** person-of-interest database screen as a 1024x768 CanvasTexture. Animate with tex.update(t). */
export function cardsTexture(THREE, opts = {}) {
  return makeTex(
    THREE,
    1024,
    768,
    (ctx, w, h, o) => {
      const {items = [], footer, title = 'POLICE DATABASE', t = 0, lt = 9} = o;
      screenBg(ctx, w, h, 0, '#0a1222', '#0d0b19');
      ctx.fillStyle = 'rgba(255,43,58,0.92)';
      ctx.fillRect(0, 0, w, 64);
      font(ctx, 30, FONT_B, 4);
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(title, 28, 34);
      font(ctx, 24, FONT_R, 2);
      ctx.textAlign = 'right';
      ctx.fillText((t % 1 < 0.5 ? '● ' : '  ') + 'SEARCHING', w - 28, 34);
      const n = Math.max(1, items.length),
        s = Math.min(0.85, (h - 64 - 40 - (footer ? 76 : 0) * 0.85) / (n * 188 + (footer ? 90 : 0)));
      drawCards(ctx, 40, 92, w - 80, s, {items, footer, lt});
      screenFx(ctx, w, h);
    },
    opts
  );
}
