// reelkit/papercut/papercut.js: flat 2D cut-paper silhouettes (German Scherenschnitt) on a plain 2D canvas.
// No WebGL, so it renders at a usable speed on a machine without a GPU. The page exposes window.ready and
// window.renderAt(t), which is all render_fast.mjs, stills.js and review.sh need. Docs: reelkit/papercut/README.md.
import {shotAt} from '../timing.mjs';

export const W = 1080,
  H = 1920;
export const INK = '#120a09',
  CREAM = '#f6e3b4',
  RED = '#b3261e',
  GOLD = '#ffd27a',
  BLUE = '#4f7be8';
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const sm = (x, a = 0, b = 1) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export const back = (x, a = 0, b = 1) => {
  // ease out with a small overshoot, for things that pop in
  const k = clamp((x - a) / (b - a)) - 1;
  return 1 + 2.4 * k * k * k + 1.4 * k * k;
};
export const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export const SKY = {
  dusk: ['#1d2a3f', '#8a4a3c', '#e8a04a', '#f6d58a'],
  day: ['#4f8296', '#9dbb9f', '#f0d48c', '#fbe9b8'],
  night: ['#0b1226', '#1b2a4a', '#3a4a6b', '#6f6a78'],
  blood: ['#1b0d14', '#5a1a1c', '#b5402a', '#e8924a'],
  room: ['#2a1712', '#5b2f1e', '#9a5a2c', '#c98a45']
};
// rye colours from far to near, per light
export const RYE = {
  dusk: ['#a8602c', '#74401f', '#4a2513', '#1c0e0a'],
  day: ['#dcae55', '#bd8433', '#8a5520', '#3d2110'],
  night: ['#34405c', '#232c45', '#151b30', '#080b16'],
  blood: ['#7c2f1c', '#541d14', '#33110e', '#150807']
};

export async function createPapercut({story, font = '/reelkit/papercut/fonts/IMFeENrm28P.ttf'}) {
  const [timing, voice] = await Promise.all(['timing', 'voice'].map(n => fetch(`/reels/${story}/${n}.json`).then(r => r.json())));
  document.fonts.add(await new FontFace('Fell', `url(${font})`, {unicodeRange: 'U+20-2F, U+3A-17F, U+2000-206F'}).load());
  const FONT = "Fell, 'Liberation Serif', Georgia, serif"; // Fell's old-style 1 reads as I, so digits use the fallback
  document.body.style.cssText = 'margin:0;background:#000;overflow:hidden';
  const mk = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
  const main = mk(W, H);
  main.style.cssText = `display:block;width:${W}px;height:${H}px`;
  document.body.append(main);
  const g = main.getContext('2d', {alpha: false});
  const P = {g, timing, T: 0};

  // ---- small helpers
  P.at = (x, y, fn, {s = 1, sx = s, sy = s, r = 0, a = 1} = {}) => {
    g.save();
    g.translate(x, y);
    if (r) g.rotate(r);
    g.scale(sx, sy);
    if (a < 1) g.globalAlpha *= clamp(a);
    fn();
    g.restore();
  };
  P.path = (d, fill, stroke, lw = 6) => {
    const p = P.path.cache[d] || (P.path.cache[d] = new Path2D(d));
    if (fill) {
      g.fillStyle = fill;
      g.fill(p);
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lw;
      g.lineCap = g.lineJoin = 'round';
      g.stroke(p);
    }
  };
  P.path.cache = {};
  P.dot = (x, y, r, c, ry = r) => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, r, ry, 0, 0, 7);
    g.fill();
  };
  P.glow = (x, y, r, rgb, k = 1) => {
    const m = g.createRadialGradient(x, y, 0, x, y, r);
    m.addColorStop(0, `rgba(${rgb},${k})`);
    m.addColorStop(0.35, `rgba(${rgb},${k * 0.45})`);
    m.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = m;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  P.text = (s, x, y, size, col = CREAM, {align = 'center', edge = INK, lw = size * 0.2} = {}) => {
    g.font = `${size}px ${FONT}`;
    g.textAlign = align;
    g.lineJoin = 'round';
    if (lw) {
      g.strokeStyle = edge;
      g.lineWidth = lw;
      g.strokeText(s, x, y);
    }
    g.fillStyle = col;
    g.fillText(s, x, y);
  };
  // camera: z zoom about (cx, cy), which lands on the middle of the picture. depth 0 = sky (barely moves), 1 = subject
  let C = {z: 1, cx: 540, cy: 960};
  P.cam = (z = 1, cx = 540, cy = 960) => {
    C = {z, cx, cy};
  };
  P.layer = (depth, fn) => {
    g.save();
    const z = 1 + (C.z - 1) * depth;
    g.translate(540, 960);
    g.scale(z, z);
    g.translate(-540 - (C.cx - 540) * depth, -960 - (C.cy - 960) * depth);
    fn();
    g.restore();
  };

  // ---- sky, land
  P.sky = (name, {sun = null, r = 150, disc = '#fff0c4', halo = '255,225,160', stars = 0} = {}) => {
    const c = SKY[name],
      k = g.createLinearGradient(0, 0, 0, 1500);
    [0, 0.4, 0.72, 1].forEach((p, i) => k.addColorStop(p, c[i]));
    g.fillStyle = k;
    g.fillRect(0, 0, W, H);
    if (stars) {
      const R = rng(11);
      for (let i = 0; i < stars; i++) {
        const x = R() * W,
          y = R() * 1000,
          q = 1.2 + R() * 2.6;
        g.globalAlpha = 0.45 + 0.4 * Math.sin(P.T * 2 + i);
        P.dot(x, y, q, '#fdf3d0');
      }
      g.globalAlpha = 1;
    }
    if (sun) {
      P.glow(sun[0], sun[1], r * 3.6, halo, 0.9);
      P.dot(sun[0], sun[1], r, disc);
    }
  };
  P.hill = (y, amp, col, f = 220, ph = 1) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(-300, 2400);
    for (let x = -300; x <= 1380; x += 24) g.lineTo(x, y + Math.sin(x / f + ph) * amp);
    g.lineTo(1380, 2400);
    g.fill();
  };
  P.village = (x, y, col, s = 1, win = null) =>
    P.at(
      x,
      y,
      () => {
        for (const [a, w, h] of [
          [0, 70, 50],
          [84, 54, 40],
          [150, 82, 58]
        ]) {
          P.path(`M${a} 40V${-h}L${a - 8} ${-h}L${a + w / 2} ${-h - 46}L${a + w + 8} ${-h}H${a + w}V40Z`, col);
          if (win) {
            g.fillStyle = win;
            g.fillRect(a + w / 2 - 7, -h + 12, 14, 18);
          }
        }
        P.path('M246 40V-100H238L264 -205L290 -100H282V40Z', col);
      },
      {s}
    );

  // ---- rye. Ears are sprites (one per colour), stalks are one quadratic each; the wind is a wave that runs along x.
  const ears = {};
  const earSprite = col => {
    if (ears[col]) return ears[col];
    const c = mk(120, 300),
      x = c.getContext('2d');
    x.translate(60, 290);
    x.scale(2, 2);
    x.fillStyle = x.strokeStyle = col;
    x.lineCap = 'round';
    for (let i = 0; i < 8; i++)
      for (const d of [-1, 1]) {
        x.save();
        x.translate(d * 4, -i * 10);
        x.rotate(d * 0.45);
        x.beginPath();
        x.ellipse(0, -6, 3.6, 9, 0, 0, 7);
        x.fill();
        x.lineWidth = 1.1;
        x.beginPath();
        x.moveTo(0, -10);
        x.lineTo(d * 2, -42);
        x.stroke();
        x.restore();
      }
    return (ears[col] = c);
  };
  P.wind = {amp: 1, dir: -1, gust: null}; // gust: {x, w, k}: a bump that bends the rye as it passes
  P.stalk = (x, y, h, lean, col, z = 1) => {
    const tx = x + lean,
      ty = y - h;
    g.strokeStyle = col;
    g.lineWidth = 3 * z;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + lean * 0.2, y - h * 0.6, tx, ty);
    g.stroke();
    const a = Math.atan2(lean * 0.9, h * 0.5),
      c = Math.cos(a) * z * 0.5,
      s = Math.sin(a) * z * 0.5,
      m = g.getTransform();
    g.transform(c, s, -s, c, tx, ty);
    g.drawImage(earSprite(col), -60, -290);
    g.setTransform(m);
  };
  const beds = {};
  P.rye = (y, h, col, z = 1, n = 90, {x0 = -120, x1 = 1200, seed = 7, floor = true, k = 1, skip = null} = {}) => {
    const id = [n, seed].join();
    if (!beds[id]) {
      const R = rng(seed * 97 + n);
      beds[id] = Array.from({length: n}, () => [R(), R(), R(), R()]);
    }
    if (floor) {
      const q = g.createLinearGradient(0, y - h * 0.62, 0, y - h * 0.1);
      q.addColorStop(0, col + '00');
      q.addColorStop(1, col);
      g.fillStyle = q;
      g.fillRect(x0, y - h * 0.62, x1 - x0, h * 0.62 + 900);
    }
    const w = P.wind,
      T = P.T;
    for (const [a, b, c, d] of beds[id]) {
      const x = x0 + a * (x1 - x0);
      if (skip && skip(x)) continue;
      let l = 14 + 16 * Math.sin(T * 1.7 + (x * -w.dir) / 170 + d) + 7 * Math.sin(T * 3.1 + x / 60);
      if (w.gust) {
        const u = (x - w.gust.x) / w.gust.w;
        l += 95 * (w.gust.k ?? 1) * Math.exp(-u * u);
      }
      P.stalk(x, y + b * 40, h * (0.8 + c * 0.4) * k, w.dir * l * w.amp * z, col, z);
    }
  };
  P.flower = (x, y, r, c = BLUE, c2 = '#27348b') => {
    g.fillStyle = c;
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698;
      g.beginPath();
      g.moveTo(x, y);
      for (const [q, d] of [
        [r * 1.05, -0.3],
        [r * 0.8, 0],
        [r * 1.05, 0.3]
      ])
        g.lineTo(x + Math.sin(a + d) * q, y - Math.cos(a + d) * q);
      g.fill();
    }
    P.dot(x, y, r * 0.28, c2);
  };
  P.stemFlower = (x, y, h, r, col = INK) => {
    const s = Math.sin(P.T * 1.8 + x) * 8 * P.wind.dir;
    P.path.cache = P.path.cache;
    g.strokeStyle = col;
    g.lineWidth = r * 0.17;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x, y - h * 0.6, x + s, y - h);
    g.stroke();
    P.flower(x + s, y - h, r);
  };

  // ---- the wolf (facing left). Local units: nose at (0, 0), the ear tips near (270, -245), hinge of the jaw at (235, 55)
  const HEAD =
    'M0 0C40 -20 95 -40 150 -55C175 -85 200 -120 235 -145L269 -245L299 -163L345 -235L363 -135C395 -85 435 -45 495 -30L560 40L520 330L240 330C235 240 250 150 243 100L235 52C190 45 140 44 113 43L97 70L85 40L55 37L41 62L31 35C12 34 -8 15 0 0Z';
  const HEAD_ONLY = HEAD.replace('L560 40L520 330L240 330C235 240 250 150 243 100', 'C500 60 440 150 380 210L215 235C240 200 250 150 243 100');
  const JAW = 'M243 40L165 50L150 34L138 58L95 85L82 66L74 90C35 98 38 122 72 126C140 134 205 130 243 118Z';
  P.wolfHead = ({jaw = 0, eye = 1, col = '#23140f', line = '#e8a04a', ear = '#b8542f', iris = '#ffd873', look = 0, tongue = true, neck = true} = {}) => {
    P.at(
      240,
      70,
      () =>
        P.at(-240, -70, () => {
          if (tongue && jaw > 0.15) P.path('M225 78C170 66 120 74 88 92C120 104 180 108 225 100Z', '#a3301f');
          P.path(JAW, col);
        }),
      {r: -jaw * 0.42}
    );
    P.path(neck ? HEAD : HEAD_ONLY, col);
    P.path('M269 -213L287 -159L251 -151Z', ear);
    for (const d of ['M285 -35Q327 -35 335 -5', 'M275 -5Q319 -5 327 33', 'M261 23Q299 23 307 65']) P.path(d, null, line, 5);
    if (eye > 0.02)
      P.at(
        220,
        -72,
        () => {
          P.path('M-27 5Q-3 -23 27 -5Q3 17 -27 5Z', iris);
          P.dot(-1 + look * 9, -2, 5, col, 11);
        },
        {sx: 1, sy: eye}
      );
    else P.path('M193 -70Q218 -62 247 -74', null, line, 4);
  };
  const bz = (a, b, c, d, t) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
  // body behind the head; mane and back are ears of rye
  P.wolf = ({jaw, eye, col = '#23140f', tail = true, run = 0, nod = 0, mane = 1, ...o} = {}) => {
    const by = Math.sin(run * 11) * 10;
    if (tail)
      P.at(1130, 130 + by, () => P.path('M-60 -10C60 -70 150 -60 270 -130C230 -20 120 60 -50 90Z', col), {
        r: Math.sin(P.T * 3 + run * 11) * 0.12
      });
    P.path('M430 -60C560 0 760 -20 900 20C1050 60 1140 110 1160 200L1130 420H260L300 120Z', col);
    for (let i = 0; i < 46; i++) {
      const t = i / 45,
        x = bz(380, 560, 900, 1130, t),
        y = bz(-95, 10, -30, 130, t),
        l = 34 + 12 * Math.sin(P.T * 4 + i * 0.4);
      P.stalk(x - 6, y + 34, (46 + 16 * Math.sin(i * 2.3)) * mane, l, col, 0.62);
    }
    P.at(300, 60, () => P.at(-300, -60, () => P.wolfHead({jaw, eye, col, ...o})), {r: nod});
  };

  // ---- people: flat puppets about 400 units tall, feet at (0, 0), facing right. arm / arm2: radians, 0 = hanging down
  P.person = ({
    col = INK,
    head = 'scarf',
    accent = RED,
    apron = CREAM,
    arm = 0.3,
    arm2 = -0.2,
    lean = 0,
    man = false,
    walk = 0,
    hold = null,
    jaw = 0,
    beard = false,
    fancy = false
  } = {}) => {
    const st = Math.sin(walk * 7);
    P.at(0, 0, () => {
      if (man) {
        for (const d of [-1, 1])
          P.at(d * 14, -165, () => P.path('M-17 0H17L14 160H34V172H-14Z', col), {r: d * st * 0.32});
        P.path('M-42 -320C-52 -240 -46 -190 -44 -150H44C46 -200 52 -250 40 -320Z', col);
      } else {
        for (const d of [-1, 1]) P.at(d * 16, -30, () => P.path('M-9 0H9V22H26V32H-9Z', col), {r: d * st * 0.3});
        P.path(
          fancy
            ? 'M-34 -320C-40 -270 -30 -240 -30 -225C-90 -170 -130 -90 -138 -14H138C130 -90 90 -170 30 -225C30 -240 40 -270 34 -320Z'
            : 'M-34 -320C-42 -270 -34 -240 -34 -225C-62 -160 -80 -90 -86 -20H86C80 -90 62 -160 34 -225C34 -240 42 -270 34 -320Z',
          fancy ? accent : col
        );
        if (apron) {
          P.path('M-6 -222H34C54 -160 62 -110 66 -52H4C-4 -110 -8 -170 -6 -222Z', apron);
          for (let i = 0; i < 4; i++) P.dot(13 + i * 15, -66, 4, col);
          P.path('M34 -150L42 -136L34 -122L26 -136Z', accent);
        }
      }
      const limb = (a, fn) =>
        P.at(
          4,
          -300,
          () => {
            P.path('M-13 -8C-15 50 -12 90 -9 128H11C15 90 17 40 15 -8Z', col);
            P.dot(1, 134, 13, col);
            if (fn) P.at(1, 134, fn);
          },
          {r: -a}
        );
      limb(arm2, null);
      P.at(
        0,
        -330,
        () => {
          if (head === 'wolf') P.at(62, 6, () => P.wolfHead({jaw, col, neck: false}), {sx: -0.36, sy: 0.36});
          else {
            P.path('M-12 14V-20H16V14Z', col);
            // profile: brow, nose, chin
            P.path('M-40 -56C-42 -104 34 -112 38 -66L40 -56L52 -42L40 -38L38 -22C34 -8 8 -8 -8 -14C-30 -20 -40 -36 -40 -56Z', col);
            if (beard) P.path('M38 -34C44 4 26 22 6 14C-6 6 -10 -10 -10 -26Z', col);
            if (head === 'scarf') {
              P.path('M20 -98C-26 -116 -58 -80 -50 -36C-46 -14 -30 0 -10 -4C-4 -34 6 -66 20 -98Z', accent);
              P.path('M-42 -14L-78 6L-60 14L-66 34L-30 2Z', accent);
              for (const [x, y] of [
                [-14, -88],
                [-34, -62],
                [-14, -56],
                [-30, -30]
              ])
                P.dot(x, y, 4, CREAM);
            } else if (head === 'hat') {
              P.path('M-74 -78C-30 -92 30 -92 74 -78L66 -70C20 -78 -30 -78 -66 -70Z', col);
              P.path('M-36 -80C-36 -128 30 -128 34 -82Z', col);
              P.path('M-36 -86H35', null, accent, 7);
            } else if (head === 'bonnet') {
              P.path('M24 -104C-30 -128 -70 -86 -56 -36C-48 -10 -24 -2 -10 -8C-8 -40 4 -72 24 -104Z', CREAM);
              P.path('M24 -104C8 -76 -4 -40 -10 -8', null, accent, 6);
            } else if (head === 'hair') P.path('M34 -84C10 -118 -44 -106 -46 -56C-46 -36 -38 -24 -28 -20C-26 -50 -4 -78 34 -84Z', '#0a0504');
          }
        },
        {r: -lean * 0.5}
      );
      limb(arm, hold);
    }, {r: lean});
  };
  P.scythe = (r = 0) =>
    P.at(
      0,
      0,
      () => {
        P.path('M0 -150L16 190', null, INK, 10);
        P.path('M12 186C70 176 130 196 172 240C110 220 60 218 14 214Z', '#d9d2bd');
      },
      {r}
    );
  P.sheaf = ({eyes = 0, tie = 1, s = 1, col = '#c98f3c', dark = '#5e3018', shake = 0} = {}) =>
    P.at(
      Math.sin(P.T * 40) * 5 * shake,
      0,
      () => {
        const R = rng(5);
        P.path('M-92 0C-60 -80 -40 -130 -44 -175C-60 -215 -84 -240 -96 -262Q0 -330 96 -262C84 -240 60 -215 44 -175C40 -130 60 -80 92 0Z', dark);
        for (let i = 0; i < 34; i++) {
          const u = R() * 2 - 1;
          P.stalk(u * 66, -175 - R() * 30, 120 + R() * 70, u * 105 + Math.sin(P.T * 2 + i) * 4, i % 3 ? col : '#8a5520', 0.95);
        }
        for (let i = 0; i < 15; i++) {
          const u = i / 7 - 1;
          P.path(`M${u * 40} -175Q${u * 38} -90 ${u * 84} 0`, null, i % 2 ? col : '#8a5520', 6);
        }
        if (tie > 0) {
          g.globalAlpha *= clamp(tie);
          P.path('M-50 -178Q0 -158 50 -178V-154Q0 -134 -50 -154Z', RED);
          P.path('M30 -160L78 -130L58 -124L62 -104L24 -146Z', RED);
          g.globalAlpha = 1;
        }
        if (eyes > 0)
          for (const d of [-1, 1])
            P.at(
              d * 38,
              -262,
              () => {
                P.dot(0, 0, 34, '#1b0d08', 26);
                P.path('M-24 -2Q0 -20 24 4Q0 18 -24 -2Z', '#ffd873');
                P.dot(0, 0, 5, '#1b0d08', 11);
              },
              {sx: d, sy: eyes}
            );
      },
      {s}
    );
  P.letter = (x, y, s = 1, r = 0) =>
    P.at(
      x,
      y,
      () => {
        P.path('M-46 -30H46V30H-46Z', CREAM);
        P.path('M-46 -30L0 6L46 -30', null, '#8a5a32', 4);
        P.dot(0, 6, 9, RED);
      },
      {s, r}
    );
  // big single ear for close-ups. spikes: [[side, index, grown 0..1], ...] ergot in place of a grain
  P.bigEar = ({col = '#c98f3c', dark = '#7a4a1c', spikes = [], n = 9} = {}) => {
    P.path('M0 900C6 600 -6 300 0 0', null, dark, 16);
    for (let i = n - 1; i >= 0; i--)
      for (const d of [-1, 1])
        P.at(
          d * 24,
          -i * 62,
          () => {
            const sp = spikes.find(q => q[0] === d && q[1] === i);
            const k = sp ? sp[2] : 0;
            P.path('M0 -60C6 -140 10 -200 16 -300', null, dark, 3);
            if (k < 1) P.at(0, 0, () => {
              P.path('M0 0C-34 -26 -34 -74 0 -112C34 -74 34 -26 0 0Z', col);
              P.path('M0 -8C-6 -40 -4 -70 0 -98', null, dark, 4);
            }, {s: 1 - k * 0.5});
            if (k > 0) P.at(0, 0, () => {
              P.path('M-16 4C-26 -70 -8 -170 34 -236C46 -160 40 -60 16 4Z', '#1a0f1c');
              P.path('M-4 -20C-8 -80 4 -140 24 -190', null, '#5b3d63', 5);
            }, {s: k});
          },
          {r: d * 0.42, sx: d}
        );
  };

  // ---- frame, grain, captions
  const frame = mk(W, H);
  const drawFrame = () => {
    const f = frame.getContext('2d'),
      F = INK;
    const leaf = (x, y, a, l) => {
      f.save();
      f.translate(x, y);
      f.rotate(a);
      f.beginPath();
      f.moveTo(0, 0);
      f.quadraticCurveTo(l * 0.5, -l * 0.42, l, 0);
      f.quadraticCurveTo(l * 0.5, l * 0.42, 0, 0);
      f.fill();
      f.restore();
    };
    for (const d of [1, -1]) {
      f.save();
      if (d < 0) {
        f.translate(W, 0);
        f.scale(-1, 1);
      }
      f.fillStyle = f.strokeStyle = F;
      f.fill(new Path2D('M0 0H541V64C330 70 150 150 70 420Q40 560 40 760V1920H0Z'));
      f.lineWidth = 9;
      f.lineCap = 'round';
      f.stroke(new Path2D('M60 520C120 470 190 470 205 400C215 340 150 330 150 380'));
      f.stroke(new Path2D('M200 190C290 290 380 270 400 205C412 160 350 150 350 190'));
      for (const l of [[110, 482, -1.5, 60], [150, 464, 1, 56], [190, 440, 0.2, 58], [250, 244, 1.6, 60], [300, 264, 0.9, 58], [345, 262, 1.8, 54], [388, 234, 0.3, 58]]) leaf(...l);
      f.save();
      f.translate(236, 330);
      f.fill(new Path2D('M62 -14L42 -22Q28 -40 10 -24Q-24 -20 -46 8L-96 16L-84 28L-98 42L-44 30Q20 40 40 -6Z'));
      f.lineWidth = 5;
      f.stroke(new Path2D('M-6 30L-22 72'));
      f.strokeStyle = '#d98a45';
      f.lineWidth = 3;
      f.stroke(new Path2D('M8 0Q-14 16 -40 16'));
      f.fillStyle = '#d98a45';
      f.beginPath();
      f.arc(30, -20, 3.5, 0, 7);
      f.fill();
      f.restore();
      f.fillStyle = '#c98a4a';
      for (let i = 0; i < 9; i++) {
        f.beginPath();
        f.arc(18, 620 + i * 140, 6, 0, 7);
        f.fill();
        f.save();
        f.translate(18, 690 + i * 140);
        f.rotate(0.785);
        f.fillRect(-7, -7, 14, 14);
        f.restore();
      }
      f.restore();
    }
  };
  drawFrame();
  const FL = [[92, 96, 42], [190, 64, 24], [48, 210, 24], [150, 384, 17], [350, 194, 17]];
  const grain = mk(256, 256);
  {
    const x = grain.getContext('2d'),
      d = x.createImageData(256, 256),
      R = rng(3);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = R() < 0.5 ? 0 : 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = R() * 16;
    }
    x.putImageData(d, 0, 0);
  }
  const grainPat = g.createPattern(grain, 'repeat');

  // captions: phrases of a few words; the word being spoken is gold
  const phrases = [];
  for (const s of voice.segments) {
    let cur = [];
    const flush = () => {
      if (cur.length) phrases.push(cur);
      cur = [];
    };
    for (const w of s.words) {
      const t = w.word.trim();
      if (cur.length && [...cur.map(q => q.t), t].join(' ').length > 19) flush();
      cur.push({t, a: w.start, b: w.end});
      if (/[.,?!]"?$/.test(t)) flush();
    }
    flush();
  }
  const caption = T => {
    let k = -1;
    phrases.forEach((p, i) => {
      if (T >= p[0].a - 0.06) k = i;
    });
    if (k < 0) return;
    const p = phrases[k];
    if (T > p.at(-1).b + 0.45) return;
    g.font = `104px ${FONT}`;
    g.textAlign = 'left';
    g.lineJoin = 'round';
    const sp = 26,
      ws = p.map(w => g.measureText(w.t).width),
      tot = ws.reduce((a, b) => a + b, 0) + sp * (p.length - 1),
      pop = 0.94 + 0.06 * back(T, p[0].a - 0.06, p[0].a + 0.12);
    P.at(
      540,
      1500,
      () => {
        for (const pass of [0, 1]) {
          let x = -tot / 2;
          p.forEach((w, i) => {
            if (!pass) {
              g.strokeStyle = INK;
              g.lineWidth = 24;
              g.strokeText(w.t, x, 0);
            } else {
              g.fillStyle = T >= w.a - 0.04 && (i === p.length - 1 || T < p[i + 1].a - 0.04) ? '#ffc94d' : '#fff3d0';
              g.fillText(w.t, x, 0);
            }
            x += ws[i] + sp;
          });
        }
      },
      {s: pop}
    );
  };

  /** Time (s) the nth `word` of a shot is spoken, relative to that shot's cut. */
  P.wt = (shot, word, nth = 0) => {
    const i = timing.lines.findIndex(l => l.shot === shot),
      c = i ? timing.lines[i].start - 0.08 : 0;
    const w = voice.segments[i].words.filter(w => w.word.toLowerCase().includes(word.toLowerCase()))[nth];
    if (!w) throw new Error(`papercut: no word "${word}" in ${shot}`);
    return w.start - c;
  };
  let DARK = 0;
  /** Close the picture in around (x, y): k 0..1. For suspense; resets every frame. */
  P.dark = (k, x = 540, y = 900) => {
    DARK = {k, x, y};
  };
  P.run = shots => {
    window.renderAt = T => {
      const s = shotAt(timing, T);
      P.T = T;
      P.wind = {amp: 1, dir: -1, gust: null};
      P.cam();
      DARK = null;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      shots[s.ln.shot](s.lt, s.f, T, s.end - (T - s.lt));
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      if (DARK?.k > 0) {
        const m = g.createRadialGradient(DARK.x, DARK.y, 180, DARK.x, DARK.y, 900);
        m.addColorStop(0, 'rgba(10,5,8,0)');
        m.addColorStop(1, `rgba(10,5,8,${clamp(DARK.k)})`);
        g.fillStyle = m;
        g.fillRect(0, 0, W, H);
      }
      // a dark foot so the captions always read
      const q = g.createLinearGradient(0, 1280, 0, 1760);
      q.addColorStop(0, 'rgba(18,10,9,0)');
      q.addColorStop(1, 'rgba(18,10,9,.96)');
      g.fillStyle = q;
      g.fillRect(0, 1280, W, 640);
      g.drawImage(frame, 0, 0);
      for (const [x, y, r] of FL) {
        P.flower(x, y, r);
        P.flower(W - x, y, r);
      }
      P.flower(540, 40, 30);
      caption(T);
      const o = Math.floor(T * 12) * 61;
      g.save();
      g.translate(-(o % 256), -((o * 3) % 256));
      g.fillStyle = grainPat;
      g.fillRect(0, 0, W + 256, H + 256);
      g.restore();
      const end = timing.total - T;
      if (end < 0.5) {
        g.fillStyle = `rgba(18,10,9,${1 - end / 0.5})`;
        g.fillRect(0, 0, W, H);
      }
    };
    window.renderAt(0);
    window.ready = true;
  };
  return P;
}
