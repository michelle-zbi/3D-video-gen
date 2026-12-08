// chars/anime_face.js — anime-style painted faces for the blocky head (opt-in; the classic engine faces stay the default).
//   import {animeFace, ANIME_FACES} from '/reelkit/chars/anime_face.js';
//   c.faceM.map = animeFace(E.cv, 'smug', {skin: '#f6d9bd', iris: ['#2a1408', '#8a4a1c', '#e8a040']}); c.faceM.needsUpdate = true;
// Canvases are 1024px, drawn in 256 units (same layout as engine faceTex). Textures are cached per (expression, options).
// Expression types were chosen from the reference reels (ref3 simple storytime faces, ref20 anime Roblox faces); drawn from scratch.
export const ANIME_FACES = [
  'smile',
  'happy',
  'laugh',
  'grin',
  'wink',
  'shock',
  'blank',
  'angry',
  'furious',
  'smug',
  'unimpressed',
  'serene',
  'sad',
  'worried',
  'nervous',
  'cry',
  'sob',
  'teary',
  'embarrassed',
  'love',
  'determined',
  'sleepy',
  'dead',
  'dizzy',
  // dramatic storytime reactions
  'horror',
  'betrayed',
  'rage',
  'yandere',
  'villain',
  'despair',
  'gasp',
  'resolve',
  'shadowed',
  'wail',
  'panic',
  'jealous',
  'stunned',
  'menacing',
  'evil',
  'deadpan',
  'flustered',
  'awe',
  'heartbroken',
  'cringe'
];
const PI = Math.PI,
  cache = {};

export function animeFace(
  cv,
  ex,
  {skin = '#f6d9bd', iris = ['#2a1408', '#8a4a1c', '#e8a040'], ink = '#1a0c06', brow = '#4a2a18', size = 1024} = {}
) {
  const key = [ex, skin, iris.join(), ink, brow, size].join('|');
  if (cache[key]) return cache[key];
  return (cache[key] = cv(size, size, g => {
    g.scale(size / 256, size / 256);
    paint(g, ex, {skin, iris, ink, brow});
  }));
}

// also usable straight onto any 2D context (galleries, thumbnails)
export function paint(g, ex, {skin = '#f6d9bd', iris = ['#2a1408', '#8a4a1c', '#e8a040'], ink = '#1a0c06', brow: browC = '#4a2a18'} = {}) {
  g.fillStyle = skin;
  g.fillRect(0, 0, 256, 256);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const L = 80,
    R = 176,
    EY = 132,
    MY = 196;
  const blush = (k = 1) => {
    for (const x of [58, 198]) {
      const gr = g.createRadialGradient(x, 172, 2, x, 172, 30 * k);
      gr.addColorStop(0, `rgba(255,110,135,${0.5 * k})`);
      gr.addColorStop(1, 'rgba(255,110,135,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(x, 172, 32 * k, 16 * k, 0, 0, 7);
      g.fill();
      g.strokeStyle = `rgba(220,70,100,${0.7 * Math.min(1, k)})`;
      g.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(x + i * 10 - 4, 178);
        g.lineTo(x + i * 10 + 4, 166);
        g.stroke();
      }
    }
  };
  const brow = (x, s, tilt = 0, y = 82, w = 5) => {
    g.strokeStyle = browC;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x - 24 * s, y + tilt);
    g.quadraticCurveTo(x, y - 8, x + 24 * s, y - tilt);
    g.stroke();
  };
  const brows = (tilt = 0, y = 82, w = 5) => {
    brow(L, -1, tilt, y, w);
    brow(R, 1, -tilt, y, w);
  }; // tilt > 0: inner ends up (sad), < 0: inner down (angry)
  const nose = () => {
    g.strokeStyle = 'rgba(160,90,60,.7)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(129, 166);
    g.lineTo(126, 172);
    g.stroke();
  };
  // the big glossy eye. lid: 0..1 how far the upper lid comes down (flat line), look: iris x offset, pupil: iris scale, h: eye height
  function eye(x, s, {pupil = 1, h = 1, look = 0, lid = 0, heart = false, hl = true, ir = iris} = {}) {
    const top = EY - 33 * h + lid * 40 * h;
    g.save();
    g.beginPath();
    g.ellipse(x, EY, 25, 33 * h, 0, 0, 7);
    g.clip();
    g.fillStyle = '#fff';
    g.fillRect(x - 30, EY - 40, 60, 80);
    const ix = x + look;
    if (heart) {
      g.fillStyle = '#ff3a6a';
      heartPath(ix, EY + 2, 20);
      g.fill();
    } else {
      const gr = g.createLinearGradient(0, EY - 30, 0, EY + 30);
      gr.addColorStop(0, ir[0]);
      gr.addColorStop(0.45, ir[1]);
      gr.addColorStop(1, ir[2]);
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(ix, EY + 3, 21 * pupil, 29 * pupil, 0, 0, 7);
      g.fill();
      g.fillStyle = '#140804';
      g.beginPath();
      g.ellipse(ix, EY + 4, 9 * pupil, 13 * pupil, 0, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,220,160,.5)';
      g.beginPath();
      g.ellipse(ix, EY + 20 * pupil, 13 * pupil, 6, 0, 0, 7);
      g.fill();
    }
    if (lid > 0) {
      g.fillStyle = skin;
      g.fillRect(x - 30, EY - 40, 60, top - (EY - 40));
    }
    g.restore();
    if (hl && !heart) {
      g.fillStyle = '#fff';
      if (top < EY - 14) {
        g.beginPath();
        g.ellipse(ix - 8 * s, Math.max(EY - 12, top + 8), 8 * Math.min(1, pupil + 0.3), 10 * Math.min(1, pupil + 0.3), -0.3, 0, 7);
        g.fill();
      }
      g.beginPath();
      g.arc(ix + 9 * s, EY + 12, 4, 0, 7);
      g.fill();
    }
    g.strokeStyle = ink;
    if (lid > 0) {
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(x - 26, top + 2);
      g.lineTo(x + 26, top);
      g.stroke();
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x + 24 * s, top);
      g.lineTo(x + 33 * s, top - 6);
      g.stroke();
    } else {
      g.lineWidth = 8;
      g.beginPath();
      g.ellipse(x, EY, 26, 34 * h, 0, PI * 1.08, PI * 1.92);
      g.stroke();
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x + 22 * s, EY - 22 * h);
      g.lineTo(x + 34 * s, EY - 30 * h);
      g.stroke();
    }
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(x, EY, 24, 33 * h, 0, PI * 0.3, PI * 0.7);
    g.stroke();
  }
  const eyes = (o = {}) => {
    eye(L, -1, o);
    eye(R, 1, o);
  };
  function heartPath(x, y, r) {
    g.beginPath();
    g.moveTo(x, y + r * 0.9);
    g.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.45);
    g.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9);
  }
  const arc = (x, up = 1, w = 7) => {
    g.strokeStyle = ink;
    g.lineWidth = w;
    g.beginPath();
    g.arc(x, EY + 8 * up, 20, up > 0 ? PI * 1.15 : PI * 0.15, up > 0 ? PI * 1.85 : PI * 0.85);
    g.stroke();
  }; // ^ (up) or u (down)
  const closedLash = (x, s) => {
    arc(x, -1, 6);
    g.lineWidth = 3.5;
    for (const k of [0, 1, 2]) {
      const a = PI * (0.85 - k * 0.12) * (s < 0 ? 1 : 1);
      const px = x + Math.cos(s < 0 ? PI - a + PI * 0.0 : a) * 20 * (s < 0 ? -1 : 1);
      g.beginPath();
      const bx = x + s * (12 + k * 5),
        by = EY + 14 - k * 2;
      g.moveTo(bx, by);
      g.lineTo(bx + s * 5, by + 6);
      g.stroke();
    }
  }; // calm closed eye with lower lashes (ref20 "serene")
  const squint = (x, s) => {
    g.strokeStyle = ink;
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(x - 18 * s, EY - 14);
    g.lineTo(x + 14 * s, EY);
    g.lineTo(x - 18 * s, EY + 14);
    g.stroke();
  }; // > <
  const xeye = x => {
    g.strokeStyle = ink;
    g.lineWidth = 7;
    for (const d of [-1, 1]) {
      g.beginPath();
      g.moveTo(x - 16, EY - 16 * d);
      g.lineTo(x + 16, EY + 16 * d);
      g.stroke();
    }
  };
  const spiral = x => {
    g.strokeStyle = ink;
    g.lineWidth = 3.5;
    g.beginPath();
    for (let t = 0; t < 14; t += 0.2) g.lineTo(x + Math.cos(t) * t * 1.5, EY + Math.sin(t) * t * 1.5);
    g.stroke();
  };
  const dotEyes = () => {
    for (const x of [L, R]) {
      g.fillStyle = '#fff';
      g.strokeStyle = ink;
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(x, EY, 22, 28, 0, 0, 7);
      g.fill();
      g.stroke();
      g.fillStyle = ink;
      g.beginPath();
      g.arc(x, EY, 4, 0, 7);
      g.fill();
    }
  };
  const mouthLine = (pts, w = 4, c = '#6a2a1a') => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(...pts[0]);
    for (const p of pts.slice(1)) p.length === 4 ? g.quadraticCurveTo(...p) : g.lineTo(...p);
    g.stroke();
  };
  const smile = (w = 12, d = 8) =>
    mouthLine([
      [128 - w, MY - 4],
      [128, MY - 4 + d, 128 + w, MY - 4]
    ]);
  const frown = (w = 14, d = 8) =>
    mouthLine([
      [128 - w, MY + 4],
      [128, MY + 4 - d * 1.6, 128 + w, MY + 4]
    ]);
  const openMouth = (w = 22, d = 36, tongue = true) => {
    g.fillStyle = '#7a1a22';
    g.beginPath();
    g.moveTo(128 - w, MY - 10);
    g.quadraticCurveTo(128, MY - 10, 128 + w, MY - 10);
    g.quadraticCurveTo(128, MY - 10 + d * 1.1, 128 - w, MY - 10);
    g.fill();
    if (tongue) {
      g.fillStyle = '#ff7a8a';
      g.beginPath();
      g.ellipse(128, MY + d * 0.32, w * 0.55, 7, 0, 0, 7);
      g.fill();
    }
  };
  const oMouth = (rx = 10, ry = 14) => {
    g.fillStyle = '#5a1018';
    g.beginPath();
    g.ellipse(128, MY + 6, rx, ry, 0, 0, 7);
    g.fill();
  };
  const wavy = (w = 20) => {
    g.strokeStyle = '#6a2a1a';
    g.lineWidth = 4;
    g.beginPath();
    for (let i = 0; i <= 20; i++) {
      const x = 128 - w + (i * w) / 10;
      g.lineTo(x, MY + 2 + Math.sin(i * 1.6) * 3.5);
    }
    g.stroke();
  };
  const teeth = (w = 22) => {
    g.fillStyle = '#fff';
    g.strokeStyle = '#6a2a1a';
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(128 - w, MY - 8);
    g.quadraticCurveTo(128, MY - 2, 128 + w, MY - 8);
    g.quadraticCurveTo(128, MY + 18, 128 - w, MY - 8);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(128 - w + 4, MY - 2);
    g.quadraticCurveTo(128, MY + 3, 128 + w - 4, MY - 2);
    g.stroke();
  };
  const tears = (stream = true, k = 1) => {
    g.fillStyle = 'rgba(140,200,255,.9)';
    for (const x of [L, R]) {
      if (stream) {
        g.beginPath();
        g.moveTo(x - 10, EY + 28);
        g.quadraticCurveTo(x - 14, 220, x - 6, 256);
        g.lineTo(x + 6 * k, 256);
        g.quadraticCurveTo(x + 10, 220, x + 8, EY + 28);
        g.fill();
      } else {
        g.beginPath();
        g.moveTo(x + 18, EY + 26);
        g.quadraticCurveTo(x + 26, EY + 44, x + 18, EY + 48);
        g.quadraticCurveTo(x + 10, EY + 44, x + 18, EY + 26);
        g.fill();
      }
    }
  };
  const sweat = () => {
    g.fillStyle = 'rgba(150,210,255,.95)';
    g.strokeStyle = 'rgba(60,120,200,.8)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(214, 60);
    g.quadraticCurveTo(230, 88, 214, 96);
    g.quadraticCurveTo(198, 88, 214, 60);
    g.fill();
    g.stroke();
  };
  const lines = (x, y, n = 4, c = 'rgba(60,60,120,.6)') => {
    g.strokeStyle = c;
    g.lineWidth = 3;
    for (let i = 0; i < n; i++) {
      g.beginPath();
      g.moveTo(x + i * 10, y);
      g.lineTo(x + i * 10, y + 24);
      g.stroke();
    }
  };
  const vein = () => {
    g.strokeStyle = '#e8283a';
    g.lineWidth = 5;
    const vx = 206,
      vy = 46;
    for (const a of [0, PI / 2, PI, PI * 1.5]) {
      g.beginPath();
      g.arc(vx + Math.cos(a + PI / 4) * 12, vy + Math.sin(a + PI / 4) * 12, 8, a + PI * 0.75, a + PI * 1.75);
      g.stroke();
    }
  };
  const zz = () => {
    g.fillStyle = '#4a6ab8';
    g.font = '900 34px Arial';
    g.fillText('z', 196, 70);
    g.font = '900 24px Arial';
    g.fillText('z', 220, 46);
  };

  // --- dramatic helpers ---
  const gloom = (h = 104, a = 0.6, c = '40,30,90') => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, `rgba(${c},${a})`);
    gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, h);
    g.strokeStyle = `rgba(${c},${Math.min(1, a + 0.25)})`;
    g.lineWidth = 3.5;
    for (let i = 0; i < 15; i++) {
      const x = 22 + i * 15,
        len = h * (0.45 + 0.4 * Math.abs(Math.sin(i * 2.3)));
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, len);
      g.stroke();
    }
  }; // vertical gloom lines
  const shade = (y = 118, a = 0.85) => {
    const gr = g.createLinearGradient(0, 0, 0, y);
    gr.addColorStop(0, `rgba(18,8,28,${a})`);
    gr.addColorStop(0.8, `rgba(30,14,40,${a * 0.9})`);
    gr.addColorStop(1, `rgba(30,14,40,${a * 0.5})`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, y);
  }; // shadow band over the upper face
  const tint = c => {
    g.fillStyle = c;
    g.fillRect(0, 0, 256, 256);
  };
  const glowSlit = (x, s, c = '#ff3030', w = 22, hh = 7) => {
    const gr = g.createRadialGradient(x, EY, 2, x, EY, 40);
    gr.addColorStop(0, c + 'aa');
    gr.addColorStop(1, c + '00');
    g.fillStyle = gr;
    g.fillRect(x - 42, EY - 42, 84, 84);
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, EY, w, hh, -s * 0.32, 0, 7);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(x, EY, w * 0.55, hh * 0.45, -s * 0.32, 0, 7);
    g.fill();
  }; // glowing angled eye
  const glowRound = (x, c = '#fff8d0') => {
    const gr = g.createRadialGradient(x, EY, 2, x, EY, 34);
    gr.addColorStop(0, c);
    gr.addColorStop(0.35, c + 'cc');
    gr.addColorStop(1, c + '00');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, EY, 34, 0, 7);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(x, EY, 9, 12, 0, 0, 7);
    g.fill();
  };
  const star = (x, y, r, c = '#fff') => {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4 - PI / 2,
        rr = i % 2 ? r * 0.32 : r;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  }; // 4-point sparkle
  const steam = () => {
    g.fillStyle = 'rgba(255,255,255,.92)';
    g.strokeStyle = 'rgba(150,150,170,.9)';
    g.lineWidth = 2.5;
    for (const [x, y, s] of [
      [28, 44, -1],
      [228, 44, 1]
    ])
      for (const [dx, dy, r] of [
        [0, 0, 14],
        [s * 12, -14, 11],
        [s * 22, -30, 8]
      ]) {
        g.beginPath();
        g.arc(x + dx, y + dy + 16, r, 0, 7);
        g.fill();
        g.stroke();
      }
  };
  const menace = (c = '#6a2a9a') => {
    g.strokeStyle = c;
    g.lineWidth = 6;
    for (const [x, y, k] of [
      [14, 40, 1],
      [16, 150, 0.8],
      [222, 30, 0.9],
      [226, 140, 1.1]
    ]) {
      for (const dy of [0, 22 * k]) {
        g.beginPath();
        g.moveTo(x, y + dy);
        g.lineTo(x + 18 * k, y + dy);
        g.lineTo(x + 4 * k, y + dy + 12 * k);
        g.lineTo(x + 20 * k, y + dy + 12 * k);
        g.stroke();
      }
    }
  }; // abstract zigzag menace marks
  const burst = (x, y, n, r1, r2, a0, a1, c = ink, w = 4) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / Math.max(1, n - 1);
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      g.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
      g.stroke();
    }
  };
  const drop = (x, y, k = 1) => {
    g.fillStyle = 'rgba(150,210,255,.95)';
    g.strokeStyle = 'rgba(60,120,200,.85)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 14 * k, y + 26 * k, x, y + 34 * k);
    g.quadraticCurveTo(x - 14 * k, y + 26 * k, x, y);
    g.fill();
    g.stroke();
  };
  const flameBrow = (x, s) => {
    g.fillStyle = browC;
    g.beginPath();
    g.moveTo(x - s * 30, 74);
    g.lineTo(x - s * 22, 62);
    g.lineTo(x - s * 12, 76);
    g.lineTo(x - s * 2, 60);
    g.lineTo(x + s * 8, 82);
    g.lineTo(x + s * 18, 70);
    g.lineTo(x + s * 30, 100);
    g.lineTo(x + s * 24, 104);
    g.lineTo(x - s * 30, 84);
    g.closePath();
    g.fill();
  }; // spiky angry brow, inner end low
  const slant = (x, s, y1 = 84, y2 = 104, w = 8) => {
    g.strokeStyle = browC;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x + s * 26, y1);
    g.lineTo(x - s * 26, y2);
    g.stroke();
  }; // straight brow: outer end at y1, inner end at y2
  const emptyEye = (x, h = 1, c = '#fff') => {
    g.fillStyle = c;
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(x, EY, 24, 32 * h, 0, 0, 7);
    g.fill();
    g.stroke();
  };
  const clenched = (w = 30, hh = 22, y = MY - 10) => {
    g.fillStyle = '#fff';
    g.strokeStyle = '#6a2a1a';
    g.lineWidth = 3.5;
    g.beginPath();
    g.roundRect(128 - w, y, w * 2, hh, 8);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(128 - w, y + hh / 2);
    g.lineTo(128 + w, y + hh / 2);
    for (let i = 1; i < 6; i++) {
      const x = 128 - w + (i * w) / 3;
      g.moveTo(x, y + 2);
      g.lineTo(x, y + hh - 2);
    }
    g.stroke();
  };
  const sharpGrin = (x0, y0, x1, y1, dip = 22) => {
    const mx = (x0 + x1) / 2;
    g.fillStyle = '#fff';
    g.strokeStyle = ink;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(mx, (y0 + y1) / 2 + 6, x1, y1);
    g.quadraticCurveTo(mx, (y0 + y1) / 2 + dip + 12, x0, y0);
    g.fill();
    g.stroke();
    g.lineWidth = 2.5;
    g.beginPath();
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        x = x0 + (x1 - x0) * t,
        yb = y0 + (y1 - y0) * t + Math.sin(t * PI) * (dip * 0.55 + 6);
      g.lineTo(x, yb + (i % 2 ? -7 : 5));
    }
    g.stroke();
  }; // white crescent with jagged teeth line
  const crack = x => {
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x + 1, EY - 8);
    g.lineTo(x - 5, EY + 1);
    g.lineTo(x + 5, EY + 8);
    g.lineTo(x - 3, EY + 15);
    g.lineTo(x + 1, EY + 22);
    g.stroke();
  };
  const waterfall = () => {
    for (const x of [L, R]) {
      g.fillStyle = 'rgba(120,190,255,.9)';
      g.beginPath();
      g.moveTo(x - 20, EY + 10);
      g.lineTo(x + 20, EY + 10);
      g.lineTo(x + 26, 256);
      g.lineTo(x - 26, 256);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.85)';
      g.lineWidth = 3;
      for (const dx of [-10, 2, 12]) {
        g.beginPath();
        g.moveTo(x + dx, EY + 22);
        g.lineTo(x + dx * 1.3, 250);
        g.stroke();
      }
    }
  };

  switch (ex) {
    case 'smile':
      blush();
      brows(2);
      eyes();
      nose();
      smile();
      break;
    case 'happy':
      blush();
      brows(-4, 86);
      arc(L);
      arc(R);
      nose();
      openMouth(22, 36);
      break;
    case 'laugh':
      blush(1.2);
      brows(-2, 80);
      squint(L, -1);
      squint(R, 1);
      nose();
      openMouth(26, 44);
      break; // > <  (ref20)
    case 'grin':
      blush();
      brows(-3, 84);
      eyes({h: 0.85});
      nose();
      teeth(24);
      break;
    case 'wink':
      blush();
      brows(0, 82);
      eye(L, -1);
      arc(R);
      nose();
      mouthLine([
        [112, MY - 2],
        [128, MY + 8, 146, MY - 6]
      ]);
      g.fillStyle = '#ff7a8a';
      g.beginPath();
      g.ellipse(140, MY + 2, 6, 5, 0.3, 0, 7);
      g.fill();
      break;
    case 'shock':
      blush(0.6);
      brows(6, 70);
      eyes({pupil: 0.45, h: 1.1});
      nose();
      oMouth();
      lines(40, 40);
      break;
    case 'blank':
      brows(0, 74);
      dotEyes();
      nose();
      mouthLine([
        [120, MY],
        [136, MY]
      ]);
      break; // white dot eyes (ref20 surprise beat)
    case 'angry':
      g.strokeStyle = browC;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(54, 86);
      g.lineTo(104, 104);
      g.stroke();
      g.beginPath();
      g.moveTo(202, 86);
      g.lineTo(152, 104);
      g.stroke();
      eyes({h: 0.7});
      nose();
      mouthLine([
        [112, MY + 8],
        [122, MY],
        [134, MY + 8],
        [144, MY]
      ]);
      vein();
      break;
    case 'furious':
      g.strokeStyle = browC;
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(50, 80);
      g.lineTo(106, 108);
      g.stroke();
      g.beginPath();
      g.moveTo(206, 80);
      g.lineTo(150, 108);
      g.stroke();
      eyes({h: 0.65, pupil: 0.4});
      teeth(28);
      vein();
      g.fillStyle = 'rgba(255,60,60,.18)';
      g.fillRect(0, 0, 256, 256);
      break;
    case 'smug':
      blush(0.7);
      brow(L, -1, -2, 84);
      brow(R, 1, -8, 78);
      eyes({lid: 0.45, look: 6});
      nose();
      mouthLine([
        [112, MY],
        [130, MY + 8, 146, MY - 8]
      ]);
      break;
    case 'unimpressed':
      brows(0, 88, 4);
      eyes({lid: 0.55, pupil: 0.55, look: -6, hl: false});
      nose();
      mouthLine([
        [116, MY + 2],
        [140, MY + 2]
      ]);
      break; // flat lids (ref20 "hussed.")
    case 'serene':
      blush(0.8);
      brows(3, 84);
      closedLash(L, -1);
      closedLash(R, 1);
      nose();
      smile(9, 5);
      break; // calm closed eyes (ref20)
    case 'sad':
      brows(10, 82);
      eyes({h: 1.05, look: 0});
      nose();
      frown();
      break;
    case 'worried':
      brows(12, 80);
      eyes({pupil: 0.7});
      nose();
      wavy(18);
      break; // ref3 "you never tell"
    case 'nervous':
      blush(0.5);
      brows(12, 80);
      eyes({pupil: 0.55, look: 5});
      nose();
      wavy(22);
      sweat();
      break;
    case 'cry':
      brows(10, 82);
      eyes({h: 1.05});
      nose();
      tears(true);
      mouthLine([
        [112, MY + 10],
        [128, MY - 4, 144, MY + 10]
      ]);
      break;
    case 'sob':
      blush();
      brows(12, 80);
      arc(L, -1);
      arc(R, -1);
      tears(true, 1.4);
      openMouth(24, 40, false);
      break; // ref3 sobbing laugh-cry
    case 'teary':
      blush();
      brows(8, 82);
      eyes({h: 1.05});
      nose();
      tears(false);
      smile(14, 9);
      break; // ref3 smiling through a tear
    case 'embarrassed':
      blush(1.6);
      brows(10, 80);
      eyes({pupil: 0.6, look: -7});
      nose();
      wavy(14);
      lines(196, 150, 3, 'rgba(220,60,90,.7)');
      break;
    case 'love':
      blush(1.3);
      brows(4, 80);
      eyes({heart: true});
      nose();
      openMouth(18, 30);
      break;
    case 'determined':
      brows(-6, 92, 7);
      eyes({h: 0.8, pupil: 0.9});
      nose();
      mouthLine(
        [
          [114, MY],
          [142, MY - 2]
        ],
        5
      );
      g.fillStyle = 'rgba(255,255,255,.95)';
      for (const x of [L, R]) {
        g.beginPath();
        g.moveTo(x - 4, EY - 22);
        g.lineTo(x + 4, EY - 12);
        g.lineTo(x - 2, EY - 10);
        g.fill();
      }
      break;
    case 'sleepy':
      brows(2, 88);
      arc(L, -1, 6);
      arc(R, -1, 6);
      nose();
      oMouth(6, 8);
      zz();
      break;
    case 'dead':
      xeye(L);
      xeye(R);
      nose();
      mouthLine([
        [112, MY + 4],
        [128, MY - 4, 144, MY + 4]
      ]);
      g.fillStyle = '#ff7a8a';
      g.beginPath();
      g.ellipse(136, MY + 10, 7, 9, 0, 0, 7);
      g.fill();
      break;
    case 'dizzy':
      spiral(L);
      spiral(R);
      nose();
      wavy(18);
      break;
    // --- dramatic ---
    case 'horror':
      brows(14, 72);
      eyes({pupil: 0.28, h: 1.15, hl: false});
      gloom(108, 0.7);
      nose();
      openMouth(14, 24, false);
      wavy(16);
      drop(214, 56);
      drop(36, 70, 0.8);
      break; // shrunken pupils, gloom lines
    case 'betrayed':
      brows(12, 80);
      eyes({h: 1.08, pupil: 0.85});
      g.strokeStyle = 'rgba(120,190,255,.95)';
      g.lineWidth = 4;
      for (const x of [L, R]) {
        g.beginPath();
        g.ellipse(x, EY + 2, 23, 30, 0, PI * 0.15, PI * 0.85);
        g.stroke();
      }
      for (const x of [L - 6, R + 6]) {
        g.fillStyle = 'rgba(255,255,255,.95)';
        g.beginPath();
        g.arc(x + 6, EY - 4, 3.5, 0, 7);
        g.fill();
      }
      nose();
      g.fillStyle = 'rgba(140,200,255,.95)';
      g.beginPath();
      g.moveTo(L + 6, EY + 30);
      g.quadraticCurveTo(L + 14, EY + 60, L + 4, 212);
      g.quadraticCurveTo(L - 2, EY + 60, L + 6, EY + 30);
      g.fill();
      wavy(14);
      break; // glassy eyes, one tear
    case 'rage':
      tint('rgba(255,40,40,.2)');
      flameBrow(L, -1);
      flameBrow(R, 1);
      eyes({h: 0.62, pupil: 0.32, hl: false});
      g.fillStyle = '#5a0a12';
      g.beginPath();
      g.moveTo(90, MY - 26);
      g.quadraticCurveTo(128, MY - 34, 166, MY - 26);
      g.quadraticCurveTo(172, MY + 50, 128, MY + 52);
      g.quadraticCurveTo(84, MY + 50, 90, MY - 26);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(94, MY - 24);
      g.quadraticCurveTo(128, MY - 32, 162, MY - 24);
      g.lineTo(160, MY - 12);
      g.quadraticCurveTo(128, MY - 18, 96, MY - 12);
      g.fill();
      g.beginPath();
      g.moveTo(104, MY + 40);
      g.quadraticCurveTo(128, MY + 48, 152, MY + 40);
      g.lineTo(150, MY + 32);
      g.quadraticCurveTo(128, MY + 38, 106, MY + 32);
      g.fill();
      g.fillStyle = '#ff5a6a';
      g.beginPath();
      g.ellipse(128, MY + 22, 18, 8, 0, 0, 7);
      g.fill();
      vein();
      burst(128, MY + 10, 3, 66, 92, PI * 0.85, PI * 1.05, '#c01828', 5);
      burst(128, MY + 10, 3, 66, 92, -PI * 0.05, PI * 0.15, '#c01828', 5);
      break; // screaming
    case 'yandere':
      blush(1.4);
      brows(4, 78, 4);
      eyes({lid: 0.32, pupil: 0.72, hl: false, ir: ['#05000a', '#24081c', '#4a1030']});
      g.strokeStyle = 'rgba(255,255,255,.7)';
      g.lineWidth = 2;
      for (const x of [L, R]) {
        g.beginPath();
        g.arc(x, EY + 6, 9, 0, 7);
        g.stroke();
      }
      g.strokeStyle = 'rgba(70,20,60,.4)';
      g.lineWidth = 3;
      for (const x of [L, R]) {
        g.beginPath();
        g.ellipse(x, EY + 4, 27, 34, 0, PI * 0.2, PI * 0.8);
        g.stroke();
      }
      nose();
      mouthLine(
        [
          [92, MY - 12],
          [100, MY - 2, 128, MY + 4],
          [156, MY - 2, 164, MY - 12]
        ],
        3.5,
        '#4a1418'
      );
      break; // dead dark eyes, wide thin smile
    case 'villain':
      shade(116, 0.55);
      brow(L, -1, -10, 92, 6);
      brow(R, 1, 10, 66, 6);
      eyes({lid: 0.42, look: 7, pupil: 0.6, hl: false});
      glowSlit(L + 7, -1, '#ffd040', 7, 3);
      glowSlit(R + 7, 1, '#ffd040', 7, 3);
      nose();
      sharpGrin(98, MY - 4, 166, MY - 22, 22);
      break; // one brow up, shadowed eyes, sharp grin
    case 'despair':
      tint('rgba(40,40,80,.28)');
      gloom(120, 0.75, '20,20,60');
      brows(12, 82);
      emptyEye(L, 1, '#e8eaf2');
      emptyEye(R, 1, '#e8eaf2');
      nose();
      openMouth(14, 26, false);
      break; // empty eyes, dark overlay
    case 'gasp':
      blush(0.6);
      brows(8, 66);
      eyes({pupil: 0.6, h: 1.18});
      star(L - 10, EY - 12, 7);
      star(R - 10, EY - 12, 7);
      nose();
      oMouth(8, 10);
      burst(128, 120, 4, 112, 132, PI * 1.12, PI * 1.38, ink, 5);
      burst(128, 120, 4, 112, 132, PI * 1.62, PI * 1.88, ink, 5);
      break; // huge eyes, little o, shock lines
    case 'resolve':
      blush(0.7);
      slant(L, -1, 78, 100, 9);
      slant(R, 1, 78, 100, 9);
      eyes({h: 0.78, pupil: 0.85});
      tears(true, 1);
      clenched(26, 20);
      break; // crying but fierce
    case 'shadowed':
      shade(150, 0.92);
      {
        const gr = g.createLinearGradient(0, 150, 0, 178);
        gr.addColorStop(0, 'rgba(30,14,40,.46)');
        gr.addColorStop(1, 'rgba(30,14,40,0)');
        g.fillStyle = gr;
        g.fillRect(0, 150, 256, 28);
      }
      glowRound(L);
      glowRound(R);
      mouthLine(
        [
          [112, MY + 2],
          [144, MY + 2]
        ],
        5,
        '#3a1a10'
      );
      break; // dramatic shadow, glowing eyes
    case 'wail':
      blush();
      brows(16, 78);
      squint(L, -1);
      squint(R, 1);
      waterfall();
      g.fillStyle = '#6a1018';
      g.beginPath();
      g.moveTo(94, MY - 18);
      g.lineTo(162, MY - 18);
      g.lineTo(152, MY + 34);
      g.lineTo(104, MY + 34);
      g.closePath();
      g.fill();
      g.fillStyle = '#fff';
      g.fillRect(98, MY - 18, 60, 8);
      g.fillStyle = '#ff7a8a';
      g.beginPath();
      g.ellipse(128, MY + 26, 18, 7, 0, 0, 7);
      g.fill();
      break; // wailing, waterfall tears
    case 'panic':
      brows(14, 66);
      for (const x of [L, R]) {
        emptyEye(x, 1.12);
        g.fillStyle = ink;
        g.beginPath();
        g.arc(x + (x === L ? 6 : -6), EY + 4, 5, 0, 7);
        g.fill();
      }
      g.fillStyle = '#6a1018';
      g.beginPath();
      for (let i = 0; i <= 12; i++) g.lineTo(98 + i * 5, MY - 12 + Math.sin(i * 1.5) * 3);
      g.quadraticCurveTo(128, MY + 46, 98, MY - 12);
      g.fill();
      drop(214, 50);
      drop(38, 58, 0.8);
      drop(226, 104, 0.6);
      drop(20, 112, 0.6);
      lines(104, 18, 5);
      break; // tiny pupils, wobbly mouth, sweat everywhere
    case 'jealous':
      brows(-5, 86);
      eyes({lid: 0.5, look: -11, pupil: 0.7, hl: false});
      g.fillStyle = 'rgba(255,130,150,.55)';
      g.strokeStyle = 'rgba(200,80,100,.8)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(196, 186, 24, 0, 7);
      g.fill();
      g.beginPath();
      g.arc(196, 186, 30, -PI * 0.1, PI * 0.45);
      g.stroke();
      nose();
      mouthLine(
        [
          [106, MY + 4],
          [116, MY - 4, 126, MY + 4]
        ],
        4
      );
      gloom(56, 0.4, '60,110,60');
      break; // side-eye, puffed cheek, pout
    case 'stunned':
      brows(4, 70);
      emptyEye(L, 1.1);
      emptyEye(R, 1.1);
      nose();
      oMouth(14, 34);
      g.fillStyle = 'rgba(255,255,255,.0)';
      lines(100, 20, 6, 'rgba(60,60,120,.75)');
      break; // white eyes, jaw dropped
    case 'menacing':
      shade(124, 0.75);
      glowSlit(L, -1, '#c02bff');
      glowSlit(R, 1, '#c02bff');
      mouthLine(
        [
          [110, MY + 2],
          [146, MY - 4]
        ],
        5,
        '#2a0a1a'
      );
      menace();
      break; // dark glow + zigzag menace marks
    case 'evil':
      shade(90, 0.45);
      slant(L, -1, 80, 96, 7);
      slant(R, 1, 80, 96, 7);
      arc(L, 1, 8);
      arc(R, 1, 8);
      blush(0.5);
      sharpGrin(92, MY - 14, 164, MY - 14, 30);
      g.fillStyle = '#fff';
      g.strokeStyle = ink;
      g.lineWidth = 2.5;
      for (const x of [112, 144]) {
        g.beginPath();
        g.moveTo(x - 6, MY - 4);
        g.lineTo(x, MY + 10);
        g.lineTo(x + 6, MY - 4);
        g.fill();
        g.stroke();
      }
      break; // smug-evil laugh, fangs
    case 'deadpan':
      brows(0, 96, 4);
      g.strokeStyle = ink;
      g.lineWidth = 8;
      for (const x of [L, R]) {
        g.beginPath();
        g.moveTo(x - 24, EY);
        g.lineTo(x + 24, EY);
        g.stroke();
      }
      nose();
      mouthLine(
        [
          [120, MY + 2],
          [136, MY + 2]
        ],
        4
      );
      break; // -_-
    case 'flustered':
      tint('rgba(255,90,110,.18)');
      blush(1.9);
      brows(12, 78);
      eyes({pupil: 0.5, h: 1.05});
      nose();
      wavy(24);
      steam();
      break; // steam puffs, beet red
    case 'awe':
      blush();
      brows(6, 72);
      eyes({h: 1.12, hl: false});
      for (const x of [L, R]) {
        star(x - 2, EY - 2, 21, '#fffbe0');
        star(x + 11, EY + 18, 7);
        star(x - 12, EY + 16, 4);
      }
      star(30, 60, 10, '#ffe066');
      star(226, 70, 12, '#ffe066');
      star(214, 28, 7, '#ffe066');
      nose();
      openMouth(14, 22);
      break; // star sparkle eyes
    case 'heartbroken':
      tint('rgba(60,80,140,.15)');
      brows(12, 80);
      eyes({heart: true});
      crack(L);
      crack(R);
      tears(false);
      nose();
      wavy(14);
      break; // cracked heart pupils
    case 'cringe':
      brows(-2, 92, 6);
      for (const [x, s] of [
        [L, -1],
        [R, 1]
      ]) {
        g.strokeStyle = ink;
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(x - 22 * s, EY - 10);
        g.lineTo(x + 18 * s, EY + 2);
        g.lineTo(x - 22 * s, EY + 12);
        g.stroke();
      }
      g.strokeStyle = 'rgba(160,90,60,.8)';
      g.lineWidth = 2.5;
      for (const d of [-1, 1]) {
        g.beginPath();
        g.moveTo(128 + d * 6, 150);
        g.quadraticCurveTo(128 + d * 14, 156, 128 + d * 8, 162);
        g.stroke();
      }
      clenched(36, 18, MY - 6);
      lines(40, 36, 4);
      drop(220, 60, 0.8);
      break; // scrunched, teeth bared
    default:
      blush();
      brows(2);
      eyes();
      nose();
      smile();
  }
}
