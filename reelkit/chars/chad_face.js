// chars/chad_face.js — "chad" / gigachad / mogging meme faces for the blocky head (same API shape as chars/anime_face.js).
//   import {chadFace, CHAD_FACES} from '/reelkit/chars/chad_face.js';
//   c.faceM.map = chadFace(E.cv, 'smolder', {skin: '#8a5a3c'}); c.faceM.needsUpdate = true;
// Canvases are 1024px, drawn in 256 units (same layout as engine faceTex / anime_face: eyes ~y128, mouth ~y196).
// The chad look comes only from brows / eyes / jaw / expression: heavy low straight brows, narrow hooded "hunter" eyes,
// a drawn jaw + chin contour, cheekbone shading and optional stubble. All shading is the given skin colour darkened
// (translucent), so it works on light and dark skin alike. Deterministic (seeded hash for the stubble dots).
export const CHAD_FACES = ['smolder', 'smirk', 'stoic', 'sigma', 'jawclench', 'mewing', 'unbothered', 'wink', 'cope', 'mogged'];
const PI = Math.PI,
  cache = {};
const DEF_IRIS = ['#1a120a', '#5a3a1c', '#9a7040'];

export function chadFace(cv, ex, {skin = '#f6d9bd', iris = DEF_IRIS, ink = '#1a0c06', brow = '#2a160c', stubble = true, size = 1024} = {}) {
  const key = [ex, skin, iris.join(), ink, brow, stubble, size].join('|');
  if (cache[key]) return cache[key];
  return (cache[key] = cv(size, size, g => {
    g.scale(size / 256, size / 256);
    paint(g, ex, {skin, iris, ink, brow, stubble});
  }));
}

const hexRGB = h => {
  h = h.replace('#', '');
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hash = i => {
  let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

// also usable straight onto any 2D context (galleries, thumbnails)
export function paint(g, ex, {skin = '#f6d9bd', iris = DEF_IRIS, ink = '#1a0c06', brow: browC = '#2a160c', stubble = true} = {}) {
  g.save();
  g.fillStyle = skin;
  g.fillRect(0, 0, 256, 256);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const [sr, sg, sb] = hexRGB(skin),
    lum = (0.3 * sr + 0.59 * sg + 0.11 * sb) / 255;
  // translucent darker skin; slightly warmer/redder so it reads as shadow, not dirt. Dark skins get a touch more alpha.
  const sh = (a, k = 0.5) =>
    `rgba(${(sr * k) | 0},${(sg * k * 0.82) | 0},${(sb * k * 0.75) | 0},${Math.min(1, a * (lum < 0.45 ? 1.25 : 1))})`;
  const lip = sh(1, lum < 0.45 ? 0.55 : 0.5); // opaque darkened skin for lip / mouth lines
  const L = 82,
    R = 174,
    EY = 130,
    MY = 198;

  // ---------- structure: cheekbones, jaw, chin ----------
  const cheekbones = (a = 1) => {
    for (const s of [-1, 1]) {
      const x = 128 + s * 84;
      g.save();
      g.translate(x, 172);
      g.rotate(s * -0.55);
      const gr = g.createRadialGradient(0, 0, 2, 0, 0, 30);
      gr.addColorStop(0, sh(0.32 * a));
      gr.addColorStop(1, sh(0));
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(0, 0, 30, 11, 0, 0, 7);
      g.fill();
      g.restore();
      g.strokeStyle = sh(0.4 * a);
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(128 + s * 104, 156);
      g.quadraticCurveTo(128 + s * 90, 168, 128 + s * 66, 176);
      g.stroke();
    }
  };
  // jaw: dark corners outside the V, contour line, chin pad + cleft. a: strength (mogged fades it), k: extra thickness (mewing)
  const jaw = (a = 1, k = 1, dashed = false) => {
    for (const s of [-1, 1]) {
      const X = v => 128 + s * (v - 128);
      g.fillStyle = sh(0.42 * a, 0.55);
      g.beginPath();
      g.moveTo(X(0), 150);
      g.lineTo(X(14), 150);
      g.quadraticCurveTo(X(22), 214, X(84), 240);
      g.quadraticCurveTo(X(108), 250, X(112), 256);
      g.lineTo(X(0), 256);
      g.closePath();
      g.fill();
      g.strokeStyle = sh(0.8 * a, 0.42);
      g.lineWidth = 4.5 * k;
      if (dashed) g.setLineDash([7, 9]);
      g.beginPath();
      g.moveTo(X(14), 150);
      g.quadraticCurveTo(X(22), 214, X(84), 240);
      g.quadraticCurveTo(X(104), 248, X(110), 254);
      g.stroke();
      g.setLineDash([]);
      if (k > 1) {
        g.lineWidth = 2.5;
        g.strokeStyle = sh(0.5 * a, 0.45);
        g.beginPath();
        g.moveTo(X(32), 176);
        g.quadraticCurveTo(X(40), 214, X(84), 232);
        g.stroke();
      }
    } // second edge line: extra-chiselled
    // chin pad + cleft
    g.strokeStyle = sh(0.6 * a, 0.45);
    g.lineWidth = 2.8 * Math.min(k, 1.3);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(128 + s * 22, 228);
      g.quadraticCurveTo(128 + s * 24, 246, 128 + s * 14, 254);
      g.stroke();
    }
    g.lineWidth = 3 * Math.min(k, 1.3);
    g.beginPath();
    g.moveTo(128, 236);
    g.quadraticCurveTo(126, 245, 128, 254);
    g.stroke();
    const gr = g.createRadialGradient(128, 214, 2, 128, 214, 26);
    gr.addColorStop(0, sh(0.28 * a));
    gr.addColorStop(1, sh(0));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(128, 216, 28, 9, 0, 0, 7);
    g.fill();
  }; // under-lip shadow
  const nose = () => {
    g.fillStyle = sh(0.22);
    g.beginPath();
    g.moveTo(130, 128);
    g.quadraticCurveTo(140, 152, 140, 170);
    g.lineTo(130, 172);
    g.closePath();
    g.fill();
    g.strokeStyle = sh(0.75, 0.45);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(132, 146);
    g.quadraticCurveTo(140, 162, 138, 170);
    g.quadraticCurveTo(130, 175, 120, 171);
    g.stroke();
  };
  const doStubble = (a = 1) => {
    if (!stubble) return;
    g.save();
    g.beginPath();
    g.moveTo(26, 164);
    g.quadraticCurveTo(70, 180, 100, 178);
    g.quadraticCurveTo(128, 172, 156, 178);
    g.quadraticCurveTo(186, 180, 230, 164);
    g.quadraticCurveTo(232, 214, 172, 240);
    g.quadraticCurveTo(128, 260, 84, 240);
    g.quadraticCurveTo(24, 214, 26, 164);
    g.closePath();
    g.clip();
    const gr = g.createLinearGradient(0, 168, 0, 200);
    gr.addColorStop(0, sh(0, 0.4));
    gr.addColorStop(1, sh(0.16 * a, 0.4));
    g.fillStyle = gr;
    g.fillRect(0, 160, 256, 96);
    g.fillStyle = sh(0.42 * a, 0.35);
    for (let i = 0; i < 900; i++) {
      const x = 20 + hash(i * 3 + 1) * 216,
        y = 166 + hash(i * 3 + 2) * 90,
        r = 0.7 + hash(i * 3 + 3) * 0.8;
      if (Math.abs(y - MY) < 5 && Math.abs(x - 128) < 30) continue;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    g.restore();
  };

  // ---------- brows: thick flat slabs, sitting low on the eye ----------
  // tilt > 0: inner end lower (intense), < 0: inner end higher (worried). y: centre height. th: thickness
  const brow = (x, s, {y = 106, tilt = 3, th = 11, arch = 0} = {}) => {
    const xi = x - s * 26,
      xo = x + s * 32,
      yi = y + tilt,
      yo = y - tilt + 2,
      mx = (xi + xo) / 2,
      my = (yi + yo) / 2 - arch;
    g.fillStyle = browC;
    g.beginPath();
    g.moveTo(xi, yi - th / 2);
    g.quadraticCurveTo(mx, my - th / 2 - 1, xo, yo - th * 0.3);
    g.lineTo(xo + s * 2, yo + th * 0.1);
    g.quadraticCurveTo(mx, my + th / 2 + 1, xi, yi + th / 2);
    g.closePath();
    g.fill();
    g.strokeStyle = browC;
    g.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      const t = 0.05 + i / 10,
        bx = xi + (xo - xi) * t,
        by = yi + (yo - yi) * t - Math.sin(t * PI) * arch;
      g.beginPath();
      g.moveTo(bx, by + th * 0.45);
      g.lineTo(bx + s * 4, by - th * 0.55 - 1.5);
      g.stroke();
    }
  }; // hair-stroke edge
  const brows = (o = {}, o2 = o) => {
    brow(L, -1, o);
    brow(R, 1, o2);
  };

  // ---------- eyes: narrow almond, hooded flat lid, small iris, one highlight ----------
  // open: height scale; lid: 0..1 how far the flat upper lid drops; look/lookY: iris offset; ir: iris radius; pupil: pupil radius; hl: highlight
  function eye(x, s, {open = 1, lid = 0.4, look = 0, lookY = 0, ir = 8.5, pupil = 4, hl = true, deep = 1, white = '#f6f1e8'} = {}) {
    const xi = x - s * 22,
      xo = x + s * 25,
      yi = EY + 2,
      yo = EY - 3,
      ht = 13 * open,
      hb = 9 * open,
      N = 24;
    // deep-set shadow under the brow
    const gr = g.createRadialGradient(x, EY - 6, 4, x, EY - 6, 38);
    gr.addColorStop(0, sh(0.3 * deep));
    gr.addColorStop(1, sh(0));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(x, EY - 4, 40, 24, 0, 0, 7);
    g.fill();
    const top = [],
      bot = [];
    const lidAt = t => EY - ht + lid * (ht + hb * 0.9) + (yo - yi) * (t - 0.5) * 0.5;
    for (let i = 0; i <= N; i++) {
      const t = i / N,
        px = xi + (xo - xi) * t,
        cy = yi + (yo - yi) * t,
        sn = Math.sin(PI * t);
      const at = cy - ht * Math.pow(sn, 0.7),
        ab = cy + hb * Math.pow(sn, 0.9);
      top.push([px, Math.min(ab, Math.max(at, lid > 0 ? lidAt(t) : at))]);
      bot.push([px, ab]);
    }
    // hood crease above the lid
    g.strokeStyle = sh(0.55, 0.45);
    g.lineWidth = 2.5;
    g.beginPath();
    for (let i = 3; i <= N; i++) {
      const t = i / N,
        px = xi + (xo - xi) * t;
      g.lineTo(px, Math.min(top[i][1], yi + (yo - yi) * t - ht * Math.pow(Math.sin(PI * t), 0.7)) - 6 - 2 * t);
    }
    g.stroke();
    g.save();
    g.beginPath();
    top.forEach(p => g.lineTo(...p));
    for (let i = N; i >= 0; i--) g.lineTo(...bot[i]);
    g.closePath();
    g.clip();
    g.fillStyle = white;
    g.fillRect(x - 32, EY - 30, 64, 60);
    const ix = x + look,
      iy = EY + 1 + lookY;
    g.fillStyle = iris[1];
    g.beginPath();
    g.arc(ix, iy, ir, 0, 7);
    g.fill();
    g.strokeStyle = iris[0];
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#0c0604';
    g.beginPath();
    g.arc(ix, iy, pupil, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,.22)';
    g.fillRect(x - 32, EY - 30, 64, 4 + (top[N >> 1][1] - (EY - 30))); // lid shadow on the eyeball
    g.restore();
    if (hl) {
      g.fillStyle = '#fff';
      const hy = Math.max(iy - 3, top[N >> 1][1] + 3.5);
      g.beginPath();
      g.arc(ix - 3 * s + 1, hy, 2.6, 0, 7);
      g.fill();
    }
    // upper lid: thick ink with a little outer flick; lower lid: thin
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.beginPath();
    top.forEach(p => g.lineTo(...p));
    g.lineTo(xo + s * 6, top[N][1] - 3);
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = sh(0.9, 0.35);
    g.beginPath();
    bot.slice(4).forEach(p => g.lineTo(...p));
    g.stroke();
  }
  const eyes = (o = {}, o2 = o) => {
    eye(L, -1, o);
    eye(R, 1, o2);
  };
  const closedEye = (x, s, curve = 6) => {
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x - s * 22, EY + 2);
    g.quadraticCurveTo(x + s * 2, EY + 2 + curve, x + s * 25, EY - 1);
    g.lineTo(x + s * 31, EY - 5);
    g.stroke();
    g.strokeStyle = sh(0.55, 0.45);
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(x - s * 16, EY - 7);
    g.quadraticCurveTo(x, EY - 10, x + s * 20, EY - 9);
    g.stroke();
  };

  // ---------- mouths ----------
  const line = (pts, w = 4.5, c = lip) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(...pts[0]);
    for (const p of pts.slice(1)) p.length === 4 ? g.quadraticCurveTo(...p) : g.lineTo(...p);
    g.stroke();
  };
  const lowerLip = (w = 14, y = MY + 8, a = 0.35) => {
    g.strokeStyle = sh(a, 0.5);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(128 - w, y);
    g.quadraticCurveTo(128, y + 4, 128 + w, y);
    g.stroke();
  };
  const dimple = (x, y, s, a = 0.7) => {
    g.strokeStyle = sh(a, 0.45);
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(x, y - 6);
    g.quadraticCurveTo(x + s * 4, y, x, y + 6);
    g.stroke();
  };
  const smirkMouth = (up = 8, w = 20) => {
    line([
      [128 - w, MY + 1],
      [128 + 4, MY + 3, 128 + w, MY + 1 - up]
    ]);
    dimple(128 + w + 4, MY - up + 2, 1);
    lowerLip(11, MY + 9);
  };
  const teethGrit = (w = 28, h = 16) => {
    const y = MY - 8;
    g.fillStyle = sh(1, 0.3);
    g.beginPath();
    g.roundRect(128 - w - 3, y - 3, 2 * w + 6, h + 6, 7);
    g.fill();
    g.fillStyle = '#f8f4ea';
    g.beginPath();
    g.roundRect(128 - w, y, 2 * w, h, 5);
    g.fill();
    g.strokeStyle = 'rgba(60,40,30,.75)';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(128 - w, y + h / 2);
    g.lineTo(128 + w, y + h / 2);
    for (let i = 1; i < 7; i++) {
      const x = 128 - w + (i * w) / 3.5;
      g.moveTo(x, y + 1);
      g.lineTo(x + (i % 2 ? 1 : -1), y + h - 1);
    }
    g.stroke();
    g.strokeStyle = lip;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(128 - w - 2, y - 2, 2 * w + 4, h + 4, 7);
    g.stroke();
  };
  const wave = (w = 20, amp = 3, rise = 0, y = MY) => {
    g.strokeStyle = lip;
    g.lineWidth = 4.2;
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      g.lineTo(128 - w + 2 * w * t, y - rise * t + Math.sin(t * PI * 4) * amp);
    }
    g.stroke();
  };

  // ---------- extras ----------
  const vein = (x, y, s) => {
    g.strokeStyle = sh(0.85, 0.5);
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(x, y - 26);
    g.quadraticCurveTo(x + s * 8, y - 12, x + s * 2, y);
    g.quadraticCurveTo(x - s * 6, y + 12, x + s * 4, y + 24);
    g.stroke();
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x + s * 2, y);
    g.quadraticCurveTo(x + s * 12, y + 4, x + s * 16, y + 14);
    g.stroke();
    g.beginPath();
    g.moveTo(x + s * 5, y - 14);
    g.lineTo(x + s * 14, y - 18);
    g.stroke();
  };
  const animeVein = (x, y) => {
    g.strokeStyle = '#d8283a';
    g.lineWidth = 3.5;
    for (const a of [0, PI / 2, PI, PI * 1.5]) {
      g.beginPath();
      g.arc(x + Math.cos(a + PI / 4) * 8, y + Math.sin(a + PI / 4) * 8, 5.5, a + PI * 0.75, a + PI * 1.75);
      g.stroke();
    }
  };
  const strain = (x, y, s) => {
    g.strokeStyle = sh(0.75, 0.45);
    g.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(x + s * i * 7, y + i * 3);
      g.quadraticCurveTo(x + s * (i * 7 + 5), y + 10 + i * 3, x + s * i * 7, y + 20 + i * 3);
      g.stroke();
    }
  };
  const drop = (x, y, k = 1) => {
    g.fillStyle = 'rgba(160,215,255,.95)';
    g.strokeStyle = 'rgba(50,110,200,.9)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 13 * k, y + 24 * k, x, y + 32 * k);
    g.quadraticCurveTo(x - 13 * k, y + 24 * k, x, y);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.beginPath();
    g.ellipse(x - 3 * k, y + 22 * k, 2.2 * k, 4 * k, 0, 0, 7);
    g.fill();
  };
  const sparkle = (x, y, r, c = '#fff') => {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4 - PI / 2,
        rr = i % 2 ? r * 0.28 : r;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(40,30,20,.35)';
    g.lineWidth = 1;
    g.stroke();
  };
  const twitch = (x, y) => {
    g.strokeStyle = ink;
    g.lineWidth = 2.5;
    for (const [dx, dy, ex2, ey] of [
      [-6, -8, -10, -16],
      [6, -10, 9, -19],
      [16, -4, 23, -9]
    ]) {
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.lineTo(x + ex2, y + ey);
      g.stroke();
    }
  };
  const gloom = (a = 0.5) => {
    const gr = g.createLinearGradient(0, 0, 0, 96);
    gr.addColorStop(0, `rgba(40,40,100,${a})`);
    gr.addColorStop(1, 'rgba(40,40,100,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 96);
    g.strokeStyle = `rgba(40,40,110,${a + 0.2})`;
    g.lineWidth = 3;
    for (let i = 0; i < 13; i++) {
      const x = 24 + i * 17,
        len = 30 + 40 * hash(i + 77);
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, len);
      g.stroke();
    }
  };

  const base = (a = 1, k = 1, dashed = false) => {
    cheekbones(a);
    jaw(a, k, dashed);
    doStubble(a);
    nose();
  };
  switch (ex) {
    case 'smolder':
      base();
      brows({tilt: 3});
      eyes({lid: 0.45});
      smirkMouth(5, 19);
      break; // calm hunter stare, slight smirk
    case 'smirk':
      base();
      brow(L, -1, {tilt: 4, y: 108});
      brow(R, 1, {tilt: -2, y: 100, arch: 3});
      eyes({lid: 0.42}, {lid: 0.32});
      line(
        [
          [108, MY + 3],
          [130, MY + 4, 154, MY - 10]
        ],
        4.8
      );
      dimple(158, MY - 8, 1, 0.85);
      lowerLip(9, MY + 10);
      line(
        [
          [104, MY + 1],
          [108, MY + 3]
        ],
        3,
        sh(0.6, 0.45)
      );
      break; // one-sided grin
    case 'stoic':
      base();
      brows({tilt: 1, th: 12});
      eyes({lid: 0.4, hl: true});
      line(
        [
          [110, MY],
          [146, MY]
        ],
        4.5
      );
      lowerLip(10, MY + 9);
      break; // flat, unbothered
    case 'sigma':
      base();
      brow(L, -1, {tilt: 2, y: 104});
      brow(R, 1, {tilt: 5, y: 108});
      eyes({lid: 0.5, look: 11, lookY: 1});
      line(
        [
          [114, MY + 1],
          [134, MY + 2, 144, MY - 3]
        ],
        4.2
      );
      lowerLip(9, MY + 9);
      break; // side glance, tiny smirk
    case 'jawclench':
      base(1, 1.25);
      brows({tilt: 9, th: 12, y: 108});
      eyes({lid: 0.5, ir: 7, pupil: 3});
      teethGrit(28, 16);
      vein(22, 86, 1);
      vein(234, 86, -1);
      strain(30, 186, 1);
      strain(226, 186, -1);
      animeVein(214, 58);
      break; // try-hard: gritted teeth, temple veins, jaw strain
    case 'mewing':
      base(1, 1.7);
      brows({tilt: 2, y: 104});
      eyes({lid: 0.55, lookY: 4, ir: 8});
      line(
        [
          [112, MY],
          [144, MY]
        ],
        3.4
      );
      lowerLip(9, MY + 7, 0.45);
      g.strokeStyle = sh(0.7, 0.45);
      g.lineWidth = 2;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(128 + s * 18, MY - 4);
        g.lineTo(128 + s * 20, MY + 4);
        g.stroke();
      }
      sparkle(38, 222, 11);
      sparkle(218, 222, 11);
      sparkle(56, 238, 6);
      break; // lips pressed, looking down the nose, chiselled jaw
    case 'unbothered':
      base();
      brows({tilt: -1, y: 102, th: 10});
      eyes({lid: 0.78, lookY: 2, hl: false});
      line(
        [
          [112, MY],
          [128, MY + 4, 144, MY - 1]
        ],
        4
      );
      lowerLip(9, MY + 9);
      break; // half-lidded, calm
    case 'wink':
      base();
      brow(L, -1, {tilt: 2, y: 104});
      brow(R, 1, {tilt: 7, y: 112});
      eye(L, -1, {lid: 0.4});
      closedEye(R, 1, 6);
      smirkMouth(9, 20);
      sparkle(214, 100, 10, '#fff8c0');
      break; // chad wink + smirk
    case 'cope':
      base(0.85);
      brow(L, -1, {tilt: 3, y: 106});
      brow(R, 1, {tilt: -6, y: 94, arch: 4});
      twitch(R + 12, 84);
      eyes({lid: 0.3, ir: 7.5}, {lid: 0.12, ir: 7.5, pupil: 3.2});
      wave(22, 2.4, 9);
      dimple(153, MY - 9, 1, 0.6);
      drop(222, 98, 1.1);
      drop(30, 120, 0.7);
      break; // failing try-hard: wobbly smirk, twitching brow, sweat
    case 'mogged':
      gloom(0.42);
      base(0.28, 1, true);
      g.fillStyle = 'rgba(60,70,140,.10)';
      g.fillRect(0, 0, 256, 256);
      brows({tilt: -8, y: 96, th: 9});
      eyes({open: 1.75, lid: 0, ir: 9, pupil: 1.6, hl: false, deep: 0.4});
      g.fillStyle = '#0c0604';
      for (const x of [L, R]) {
        g.beginPath();
        g.arc(x, EY + 1, 2.6, 0, 7);
        g.fill();
      }
      wave(20, 3.4, 0, MY + 2);
      drop(218, 70, 1.2);
      drop(36, 88, 0.9);
      break; // crumbling: wide eyes, tiny pupils, fading jaw, wavy mouth
    default:
      base();
      brows();
      eyes();
      smirkMouth();
  }
  g.restore();
}
