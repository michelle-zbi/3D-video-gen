// reelkit/pixel2d/pixel2d.js — 2D pixel-art scenes on the normal reel pipeline (make_reel2.sh, render_fast, stills, review).
//
// It is a thin layer over createReel(): timing.json/voice.json, captions (#word), title/flash/black, OV, SK (shots.js),
// window.renderAt / window.ready all come from reelkit/engine.js unchanged. The three.js canvas is hidden and its
// composer.render() is swapped for flush(), which draws one low-res frame (270x480 by default) and blits it 4x with
// nearest-neighbour onto #px (1080x1920). The engine sets the caption before it calls composer.render(), so captions,
// flashes and overlays stack on top exactly as in a 3D reel.
//
//   import {createPixelReel} from '/reelkit/pixel2d/pixel2d.js';
//   const P = await createPixelReel({story: 'pixel_demo', captions: {style: 'caps', hi: HI}});
//   const HALL = P.stage(320, 480, b => { b.ground(g => ...); b.prop(TREE, 40, 200); b.light(40, 190, 30, '#ffd9a0', .5); });
//   await P.run({
//     hook(lt, f, T) {
//       P.view(HALL, 160, 240);                      // camera centre in world px (rounded to whole pixels)
//       P.night('#5a6aa8');                           // ambient tint (multiply); P.light(x, y, r, col, k) adds soft pools
//       P.char(YOU, 120 + lt * 20, 300, {dir: 'right', walk: T, emote: '!', emoteT: lt - .4});
//       P.snow({n: 60});  P.ui.say({who: 'MOM', face: MOM, text: 'He is studying!', lt});
//     }
//   });
// Everything is a pure function of the frame time (render_fast renders frames out of order in parallel workers).
// Pixel rules: one pixel size per frame (zoom changes it for world + pixel UI together), every position rounded once,
// camera rounded before sprites are placed, so nothing shimmers. Docs: reelkit/pixel2d/README.md.
import {createReel} from '../engine.js';
import {makeShotKit} from '../shots.js';
import {canvas} from './sprite.js';
import {PAL, rgb} from './palette.js';
import {makeUI} from './ui.js';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const hash = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export async function createPixelReel(opts = {}) {
  const W = opts.w || 270,
    H = opts.h || 480,
    SCALE = 1080 / W;
  if (1920 / H !== SCALE || SCALE % 1) throw new Error('pixel2d: w/h must divide 1080x1920 by the same whole number');
  // captions sit a little lower than in 3D reels (top 1380 instead of 1230) so the middle band stays free for the characters
  const cap = {...(opts.captions || {})};
  cap.css = `top:${opts.captionTop ?? 1380}px;` + (cap.css || '');
  const E = await createReel({camfx: {whip: 0, kicks: false}, grain: false, ...opts, captions: cap, look: opts.look || 'night'});
  // ---- swap the 3D output for the pixel canvas
  E.gl.style.display = 'none';
  const vig = document.getElementById('vig');
  if (vig && !opts.vignette) vig.style.display = 'none';
  const disp = canvas(W, H);
  disp.id = 'px';
  disp.style.cssText = 'position:absolute;left:0;top:0;width:1080px;height:1920px;image-rendering:pixelated;image-rendering:crisp-edges';
  E.gl.after(disp);
  const DX = disp.getContext('2d');
  DX.imageSmoothingEnabled = false;
  const SK = makeShotKit(E);

  // per-zoom buffers (world + pixel UI are drawn at the same pixel size)
  const bufs = {};
  const bufFor = z => {
    if (bufs[z]) return bufs[z];
    const w = W / z,
      h = H / z;
    if (w % 1 || h % 1) throw new Error('pixel2d: zoom ' + z + ' does not divide ' + W + 'x' + H);
    const b = {w, h, c: canvas(w, h), l: canvas(w, h), e: canvas(w, h)};
    for (const k of ['c', 'l', 'e']) {
      b[k + 'x'] = b[k].getContext('2d', {willReadFrequently: k !== 'e'});
      b[k + 'x'].imageSmoothingEnabled = false;
    }
    return (bufs[z] = b);
  };

  // ---- frame state (reset every frame)
  let F;
  const resetFrame = () => {
    F = {
      stage: null,
      cx: 0,
      cy: 0,
      zoom: 1,
      list: [],
      lights: [],
      amb: null,
      snow: null,
      shake: 0,
      fade: 0,
      fadeCol: '#000',
      post: [],
      bg: PAL.night[0],
      emit: [],
      over: []
    };
  };
  resetFrame();

  // ---- stages: a prerendered ground canvas + static props (y-sorted with the dynamic ones) + static lights/emissive
  function stage(w, h, build) {
    const S = {w, h, ground: canvas(w, h), groundE: canvas(w, h), top: canvas(w, h), props: [], lights: [], anim: []};
    const gctx = S.ground.getContext('2d');
    const {painter} = P._sprite;
    const b = {
      w,
      h,
      // paint the floor/walls directly (g.E paints the ground's emissive layer)
      ground(fn) {
        const g = painter(gctx);
        g.E = painter(S.groundE.getContext('2d'));
        fn(g);
      },
      // paint the overhead layer (drawn above every sprite: ceiling beams, banister tops, tree canopies)
      top(fn) {
        fn(painter(S.top.getContext('2d')));
      },
      // tilemap: rows of chars, legend[ch] = (g, x, y, i, j) => paint one tile at x,y (tile px)
      tiles(rows, legend, {tw = 16, th = 16, ox = 0, oy = 0} = {}) {
        const g = painter(gctx);
        g.E = painter(S.groundE.getContext('2d'));
        rows.forEach((row, j) => {
          for (let i = 0; i < row.length; i++) {
            const fn = legend[row[i]];
            if (fn) fn(g, ox + i * tw, oy + j * th, i, j);
          }
        });
      },
      // a sprite drawn straight onto the ground (no y-sort: rugs, floor stains, paths)
      decal(s, x, y) {
        gctx.drawImage(s.c, x - s.ax, y - s.ay);
        if (s.e) S.groundE.getContext('2d').drawImage(s.e, x - s.ax, y - s.ay);
      },
      // y-sorted static prop; z lifts the sort key (things hanging on a wall: z = how far below the wall's base they sit)
      prop(s, x, y, o = {}) {
        S.props.push({s, x, y, z: o.z || 0, sh: o.sh ?? s.sh, name: o.name});
        return S.props[S.props.length - 1];
      },
      light(x, y, r, col, k = 1) {
        S.lights.push({x, y, r, col, k});
      },
      // animated static thing: fn(T, add) is called every frame this stage is on screen (twinkling bulbs, flicker)
      anim(fn) {
        S.anim.push(fn);
      }
    };
    build(b);
    return S;
  }

  // ---- per-shot API
  const P = {
    E,
    SK,
    W,
    H,
    captionTop: opts.captionTop ?? 1380, // full-res px; hud.js keeps its widgets above it
    PAL,
    stage,
    _sprite: null,
    /** camera: stage + centre (world px) + integer zoom (1, 2, 3) */
    view(S, cx, cy, zoom = 1, o = null) {
      F.stage = S;
      F.cx = cx;
      F.cy = cy;
      F.zoom = zoom;
      // optional cut settle (v2+): o = {settle: lt, from: [dx, dy], dur}: the camera starts offset by `from` and eases
      // to rest in whole-pixel steps over `dur` s. Leave o out for a plain view.
      if (o && o.settle !== undefined && o.from) {
        const k = Math.min(1, Math.max(0, o.settle / (o.dur || 0.3)));
        const e = Math.pow(1 - k, 3);
        F.cx += Math.round(o.from[0] * e);
        F.cy += Math.round(o.from[1] * e);
      }
    },
    /** sprite in screen (buffer) px, drawn above the world, under the lighting (v2+: busts, foreground props).
     *  o: {lit: false} draws it after the tint instead (unlit). */
    screen(s, sx, sy, o = {}) {
      if (!s) return;
      F.list.push({s, x: Math.round(sx), y: Math.round(sy), z: o.z || 0, sh: 0, front: true, scr: true, alpha: o.alpha});
    },
    get frame() {
      return F;
    },
    /** world -> buffer px (after view()) */
    toScreen(x, y) {
      const b = bufFor(F.zoom);
      return [Math.round(x) - Math.round(F.cx - b.w / 2), Math.round(y) - Math.round(F.cy - b.h / 2)];
    },
    /** add a sprite at world (x, y) = its anchor; o: {z: sort lift, sh: shadow w, flash, alpha, front (draw above all)} */
    add(s, x, y, o = {}) {
      if (!s) return;
      F.list.push({s, x, y, z: o.z || 0, sh: o.sh ?? s.sh, alpha: o.alpha, front: o.front, hide: o.hide});
    },
    /** character (chars.js): dir 'down'|'up'|'left'|'right', walk: time (s) -> walk cycle, else idle bob from T;
     *  pose 'sit' (upper body only), emote '!'|'?'|'heart'|'sweat'|'...'|'zz'|'anger', emoteT = seconds since it popped,
     *  face: 'shock'|'smile'|... (front view only), hold: sprite in hand */
    char(C, x, y, o = {}) {
      const fr = C.frame(o, E.T);
      F.list.push({
        s: fr.s,
        x: Math.round(x),
        y: Math.round(y) + (fr.dy || 0),
        z: o.z || 0,
        sh: o.pose === 'sit' ? 0 : fr.s.sh,
        alpha: o.alpha
      });
      if (o.hold) {
        const hx = fr.hand?.[0] || 0,
          hy = fr.hand?.[1] || 0;
        // held item sorts just in front of its holder (behind for 'up': the back faces the camera)
        F.list.push({
          s: o.hold,
          x: Math.round(x) + hx,
          y: Math.round(y) + hy + (fr.dy || 0),
          z: (o.z || 0) - hy + (o.dir === 'up' ? -0.5 : 0.5),
          sh: 0
        });
      }
      if (o.emote && (o.emoteT ?? 1) >= 0)
        F.over.push({kind: 'emote', C, e: o.emote, t: o.emoteT ?? 1, x: Math.round(x), y: Math.round(y) - fr.top + (fr.dy || 0)});
      return fr;
    },
    /** ambient tint (multiply). null = full daylight. */
    night(col = PAL.night[3]) {
      F.amb = col;
    },
    /** soft light pool: radius px, k 0..1 strength. Stepped + dithered, small on purpose. */
    light(x, y, r, col = '#ffd9a0', k = 0.8) {
      F.lights.push({x, y, r, col, k});
    },
    /** emissive sprite (ignores the tint): screens, bulbs */
    glowSprite(s, x, y) {
      F.emit.push({s, x, y});
    },
    snow(o = {}) {
      F.snow = {n: 70, wind: 6, speed: 22, ...o};
    },
    shake(px) {
      F.shake = px;
    },
    /** fade the pixel frame to a colour (0..1), drawn before the UI */
    fade(k, col = '#000') {
      F.fade = k;
      F.fadeCol = col;
    },
    /** custom draw after the world (before lighting unless {lit:false}): fn(g, toScreen) */
    draw(fn, o = {}) {
      F.post.push({fn, lit: o.lit !== false, ui: !!o.ui, hud: !!o.hud});
    },
    bg(col) {
      F.bg = col;
    },
    async run(shots, {reset = null, after = null} = {}) {
      await E.run(shots, {
        reset(T, info) {
          resetFrame();
          P.ui.begin();
          if (reset) reset(T, info);
        },
        after
      });
    }
  };

  // ---- draw one frame (called where the engine calls composer.render())
  function flush() {
    const z = F.zoom,
      B = bufFor(z),
      cx = B.cx,
      T = E.T;
    const sx = F.shake ? Math.round((hash(T * 60) - 0.5) * 2 * F.shake) : 0,
      sy = F.shake ? Math.round((hash(T * 60 + 7) - 0.5) * 2 * F.shake) : 0;
    const ox = Math.round(F.cx - B.w / 2) - sx,
      oy = Math.round(F.cy - B.h / 2) - sy;
    const S = F.stage;
    cx.globalCompositeOperation = 'source-over';
    cx.globalAlpha = 1;
    cx.fillStyle = F.bg;
    cx.fillRect(0, 0, B.w, B.h);
    B.ex.clearRect(0, 0, B.w, B.h);
    const add = (s, x, y, o = {}) => F.list.push({s, x, y, z: o.z || 0, sh: o.sh ?? 0});
    if (S) {
      cx.drawImage(S.ground, -ox, -oy);
      B.ex.drawImage(S.groundE, -ox, -oy);
      for (const fn of S.anim) fn(T, add, {light: P.light, emit: (s, x, y) => F.emit.push({s, x, y})});
    }
    // y-sort: static props + dynamic list
    const items = (S ? S.props : []).concat(F.list).filter(o => !o.hide);
    items.sort((a, b) => (a.front ? 1e6 : 0) + a.y + a.z - ((b.front ? 1e6 : 0) + b.y + b.z) || a.x - b.x);
    // shadows first (one pass, so overlapping shadows don't double up)
    cx.fillStyle = 'rgba(20,14,40,.28)';
    for (const o of items) {
      if (!o.sh || o.scr) continue;
      const w = o.sh,
        X = Math.round(o.x) - ox,
        Y = Math.round(o.y) - oy;
      const h = Math.max(2, Math.round(w / 3.5));
      for (let j = 0; j < h; j++) {
        const t = (j + 0.5) / h - 0.5,
          hw = Math.round((w / 2) * Math.sqrt(1 - 4 * t * t));
        cx.fillRect(X - hw, Y - Math.floor(h / 2) + j, hw * 2, 1);
      }
    }
    for (const o of items) {
      const s = o.s,
        X = Math.round(o.x) - (o.scr ? 0 : ox) - s.ax,
        Y = Math.round(o.y) - (o.scr ? 0 : oy) - s.ay;
      if (X > B.w || Y > B.h || X + s.w < 0 || Y + s.h < 0) continue;
      if (o.alpha !== undefined) cx.globalAlpha = o.alpha;
      cx.drawImage(s.c, X, Y);
      cx.globalAlpha = 1;
      // opts.occludeEmissive (v2+): a sprite hides the emissive pixels of things behind it (off = v1 behaviour)
      if (opts.occludeEmissive) {
        B.ex.globalCompositeOperation = 'destination-out';
        B.ex.drawImage(s.c, X, Y);
        B.ex.globalCompositeOperation = 'source-over';
      }
      if (s.e) B.ex.drawImage(s.e, X, Y);
    }
    if (S) cx.drawImage(S.top, -ox, -oy);
    const toS = (x, y) => [Math.round(x) - ox, Math.round(y) - oy];
    for (const p of F.post) if (p.lit && !p.ui) p.fn(P._sprite.painter(cx), toS, B);
    // ---- lighting: ambient multiply with stepped, dithered light pools (kept small: the owner dislikes heavy glow)
    if (F.amb) {
      // factor = ambient + light pools; only the pools are stepped (4 bands, crisp edges like hand-shaded pixel light;
      // P.frame.dither = true Bayer-dithers the band edges instead). Flat ambient areas stay clean.
      const L = B.lx;
      L.globalCompositeOperation = 'source-over';
      L.fillStyle = '#000';
      L.fillRect(0, 0, B.w, B.h);
      L.globalCompositeOperation = 'lighter';
      const lights = (S ? S.lights : []).concat(F.lights);
      for (const l of lights) {
        const [X, Y] = toS(l.x, l.y);
        if (X + l.r < 0 || Y + l.r < 0 || X - l.r > B.w || Y - l.r > B.h) continue;
        const gr = L.createRadialGradient(X, Y, 0, X, Y, l.r);
        const [r, g, b] = rgb(l.col);
        gr.addColorStop(0, `rgba(${r},${g},${b},${l.k})`);
        gr.addColorStop(0.5, `rgba(${r},${g},${b},${l.k * 0.4})`);
        gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
        L.fillStyle = gr;
        L.fillRect(X - l.r, Y - l.r, l.r * 2, l.r * 2);
      }
      const li = L.getImageData(0, 0, B.w, B.h).data;
      const im = cx.getImageData(0, 0, B.w, B.h),
        d = im.data;
      const A = rgb(F.amb).map(v => v / 255);
      const STEPS = 6;
      for (let y = 0, i = 0; y < B.h; y++)
        for (let x = 0; x < B.w; x++, i += 4) {
          const th = F.dither ? BAYER[(y & 3) * 4 + (x & 3)] : 0.5;
          for (let c = 0; c < 3; c++) {
            const v = li[i + c];
            const q = v ? Math.floor((v / 255) * STEPS + th) / STEPS : 0;
            d[i + c] = d[i + c] * Math.min(1.1, A[c] + q * (1.05 - A[c] * 0.5));
          }
        }
      cx.putImageData(im, 0, 0);
    }
    // emissive pixels on top, unaffected by the tint
    for (const e of F.emit) {
      const [X, Y] = toS(e.x, e.y);
      B.ex.drawImage(e.s.e || e.s.c, X - e.s.ax, Y - e.s.ay);
    }
    cx.drawImage(B.e, 0, 0);
    for (const p of F.post) if (!p.lit && !p.ui) p.fn(P._sprite.painter(cx), toS, B);
    // ---- snow (screen space, two depths, pure function of T)
    if (F.snow) {
      const s = F.snow;
      for (let i = 0; i < s.n; i++) {
        const near = i % 3 === 0,
          sp = (near ? 1.5 : 1) * s.speed * (0.75 + 0.5 * hash(i * 3.1)),
          H2 = B.h + 20;
        const y = ((((hash(i * 7.7) * H2 + T * sp) % H2) + H2) % H2) - 10;
        const x =
          ((((hash(i * 1.3) * (B.w + 40) + T * s.wind * (near ? 1.4 : 1) + Math.sin(T * (0.8 + hash(i) * 0.9) + i) * (near ? 3 : 2)) %
            (B.w + 40)) +
            B.w +
            40) %
            (B.w + 40)) -
          20;
        const X = Math.round(x),
          Y = Math.round(y);
        cx.fillStyle = near ? PAL.snow[4] : s.far || PAL.snow[2];
        if (near && i % 2 === 0) {
          cx.fillRect(X, Y - 1, 1, 3);
          cx.fillRect(X - 1, Y, 3, 1);
        } else cx.fillRect(X, Y, near ? 2 : 1, near ? 2 : 1);
      }
    }
    // overhead markers (emotes) above the world, below the UI
    for (const o of F.over) if (o.kind === 'emote') P.ui.emote(cx, o.e, o.t, o.x - ox, o.y - oy);
    if (F.fade > 0) {
      cx.globalAlpha = Math.min(1, F.fade);
      cx.fillStyle = F.fadeCol;
      cx.fillRect(0, 0, B.w, B.h);
      cx.globalAlpha = 1;
    }
    for (const p of F.post) if (p.ui && !(p.hud && HZ)) p.fn(P._sprite.painter(cx), toS, B);
    P.ui.flush(cx, B, T);
    DX.drawImage(B.c, 0, 0, B.w, B.h, 0, 0, W, H);
    // opts.hudZoom (v4+): HUD widgets get their own layer at a fixed pixel size, whatever the world's zoom (big faces at
    // zoom 3 with an 8-px HUD). Off = HUD draws into the world buffer as before.
    if (HZ && F.post.some(p => p.hud)) {
      HB.x.clearRect(0, 0, HB.w, HB.h);
      const k = z / HZ,
        toH = (x, y) => toS(x, y).map(v => Math.round(v / k));
      for (const p of F.post) if (p.hud) p.fn(P._sprite.painter(HB.x), toH, HB);
      DX.drawImage(HB.c, 0, 0, HB.w, HB.h, 0, 0, W, H);
    }
  }
  const HZ = opts.hudZoom || 0;
  const HB = HZ ? {w: W / HZ, h: H / HZ, c: canvas(W / HZ, H / HZ)} : null;
  if (HB) (HB.x = HB.c.getContext('2d'), (HB.x.imageSmoothingEnabled = false));
  P.hudZoom = HZ;
  E.composer.render = flush;
  P._sprite = await import('./sprite.js');
  P.ui = makeUI(P);
  window.__P = P;
  return P;
}
