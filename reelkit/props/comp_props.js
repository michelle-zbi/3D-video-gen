// comp_props.js — Roblox-style interior sets + props for the "Total Comp" reel
// (a new grad applies for AI research and quant jobs).
// Usage: import {makeComp} from '/reelkit/props/comp_props.js';
//        const C = makeComp(THREE, {RoundedBoxGeometry});
//        const lab = C.makeLabOffice({seed: 7}); scene.add(lab);
// Conventions: every maker returns a THREE.Group at the origin, standing on y=0, front facing +z.
// Rooms are centred on the origin in x and z and are OPEN on the +z side (no front wall).
// Units = studs (adult R6 character ≈ 5.7 tall, kids at scale .8).
// Deterministic: all randomness is seeded and happens at build time; nothing random at render time.
// Geometry is merged per material (one Mesh per material per set) wherever possible.
// Text uses generic names only.

import {propKit} from './_kit.js';
export function makeComp(THREE, {RoundedBoxGeometry}) {
  const {rng, cvs, scaleUV, noise, rr, merge, xf, tex, mesh} = propKit(THREE); // ./_kit.js
  // ================================================================ helpers
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({color: c, roughness: 0.62, metalness: 0, ...o});
  const VC = (o = {}) => M(0xffffff, {vertexColors: true, ...o});
  const DS = THREE.DoubleSide,
    PI = Math.PI;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function cv(w, h, draw, repeat = false) {
    const c = cvs(w, h);
    draw(c.getContext('2d'), w, h);
    return tex(c, repeat);
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const RBOX = (w, h, d, r = 0.08, seg = 2) =>
    new RoundedBoxGeometry(w, h, d, seg, Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));
  const CYL = (rt, rb, h, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const SPH = (r, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
  const PLANE = (w, h) => new THREE.PlaneGeometry(w, h);
  function tint(geo, c) {
    const col = new THREE.Color(c),
      n = geo.attributes.position.count,
      a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a[i * 3] = col.r;
      a[i * 3 + 1] = col.g;
      a[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return geo;
  }
  function uvRect(geo, u0, v0, u1, v1) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(u0, u1, uv.getX(i)), lerp(v0, v1, uv.getY(i)));
    return geo;
  }
  // Collects geometry per material; flush() emits one Mesh per material.
  class Bucket {
    constructor() {
      this.map = new Map();
    }
    add(mat, geo) {
      let a = this.map.get(mat);
      if (!a) this.map.set(mat, (a = []));
      a.push(geo);
      return geo;
    }
    put(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, col = null) {
      xf(geo, x, y, z, rx, ry, rz);
      if (col != null) tint(geo, col);
      return this.add(mat, geo);
    }
    flush(parent) {
      for (const [mat, list] of this.map) {
        const g = merge(list);
        g.computeBoundingSphere();
        g.computeBoundingBox();
        const m = new THREE.Mesh(g, mat);
        m.castShadow = !mat.userData.noCast;
        m.receiveShadow = !mat.userData.noRecv;
        parent.add(m);
      }
      this.map.clear();
    }
  }
  // A local assembly of parts that can be stamped into a Bucket with a transform.
  class Piece {
    constructor() {
      this.l = [];
    }
    put(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, col = null) {
      xf(geo, x, y, z, rx, ry, rz);
      if (col != null) tint(geo, col);
      this.l.push([mat, geo]);
      return this;
    }
    to(B, x = 0, y = 0, z = 0, ry = 0, s = 1) {
      for (const [m, g] of this.l) B.add(m, xf(g.clone(), x, y, z, 0, ry, 0, s));
      return this;
    }
  }
  const cache = {};
  const once = (k, f) => cache[k] || (cache[k] = f());

  // ---------------------------------------------------------------- canvas text helpers
  const F = {
    sans: '"Avenir Next","Helvetica Neue",Helvetica,Arial,sans-serif',
    black: '"Arial Black","Avenir Next",Arial,sans-serif',
    hand: '"Marker Felt","Chalkboard SE","Comic Sans MS",cursive',
    kid: '"Chalkboard SE","Comic Sans MS","Marker Felt",cursive',
    mono: 'Menlo,Monaco,"Courier New",monospace',
    serif: 'Georgia,"Times New Roman",serif'
  };
  const font = (c, s, w, f) => {
    c.font = `${w} ${s}px ${f}`;
  };
  function fit(c, text, x, y, maxW, size, weight = '700', fam = F.sans) {
    let s = size;
    font(c, s, weight, fam);
    while (s > 8 && c.measureText(text).width > maxW) {
      s -= 1;
      font(c, s, weight, fam);
    }
    c.fillText(text, x, y);
    return s;
  }
  function spark(c, x, y, r, col, lw) {
    // generic 8-ray logo mark
    c.save();
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 4;
      c.beginPath();
      c.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
      c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      c.stroke();
    }
    c.restore();
  }
  function starPath(c, x, y, r, ri = r * 0.45, rot = -PI / 2) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + (i * PI) / 5,
        rr2 = i % 2 ? ri : r;
      c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
    }
    c.closePath();
  }
  function goldStar(c, x, y, r) {
    starPath(c, x, y, r);
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
    g.addColorStop(0, '#fff3a6');
    g.addColorStop(0.6, '#f6c331');
    g.addColorStop(1, '#d99a12');
    c.fillStyle = g;
    c.fill();
    c.lineWidth = Math.max(2, r * 0.09);
    c.strokeStyle = '#b8780a';
    c.stroke();
  }
  function wrapLines(c, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const w of para.split(' ')) {
        const t = line ? line + ' ' + w : w;
        if (c.measureText(t).width > maxW && line) {
          out.push(line);
          line = w;
        } else line = t;
      }
      out.push(line);
    }
    return out;
  }
  function blobs(c, w, h, r, n, col, a, rad) {
    for (let i = 0; i < n; i++) {
      const x = r() * w,
        y = r() * h,
        R = rad * (0.4 + r());
      const g = c.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, col.replace('A', (a * r()).toFixed(3)));
      g.addColorStop(1, col.replace('A', '0'));
      c.fillStyle = g;
      c.fillRect(x - R, y - R, 2 * R, 2 * R);
      for (const [dx, dy] of [
        [w, 0],
        [-w, 0],
        [0, h],
        [0, -h]
      ]) {
        c.save();
        c.translate(dx, dy);
        c.fillRect(x - R, y - R, 2 * R, 2 * R);
        c.restore();
      }
    }
  }

  // ---------------------------------------------------------------- shared materials
  const MAT = () =>
    once('mats', () => {
      const T = {
        toy: VC({roughness: 0.58}), // painted plastic / lacquer
        soft: VC({roughness: 0.82}), // fabric, felt, paper
        metal: VC({roughness: 0.34, metalness: 0.5}), // frames, legs, chrome-ish
        shell: VC({roughness: 0.82}), // walls
        ceil: VC({roughness: 0.9, emissive: 0x5e5c58}), // ceilings (slight self-light so they never go black)
        leaf: VC({roughness: 0.6}),
        gold: VC({roughness: 0.26, metalness: 0.8, side: DS}),
        bottle: VC({roughness: 0.22}),
        glass: M(0xd6eef6, {transparent: true, opacity: 0.17, roughness: 0.05, depthWrite: false, side: DS}),
        shade: VC({roughness: 0.45, side: DS}),
        bulb: M(0xfff3d6, {emissive: 0xffc27a, emissiveIntensity: 2.4}),
        strip: M(0xffffff, {emissive: 0xfff1dc, emissiveIntensity: 1.25}),
        wood: M(0xffffff, {map: TEX.wood(), roughness: 0.5}),
        walnut: M(0x6e4a30, {map: TEX.wood(), roughness: 0.42})
      };
      T.shell.userData.noCast = true;
      T.ceil.userData.noCast = true;
      T.glass.userData.noCast = true;
      T.strip.userData.noCast = true;
      T.bulb.userData.noCast = true;
      return T;
    });

  // ---------------------------------------------------------------- shared textures
  const TEX = {
    concrete: () =>
      once('concrete', () =>
        cv(
          512,
          512,
          (c, w, h) => {
            const r = rng(11);
            c.fillStyle = '#c3beb6';
            c.fillRect(0, 0, w, h);
            blobs(c, w, h, r, 40, 'rgba(120,112,104,A)', 0.16, 120);
            blobs(c, w, h, r, 30, 'rgba(255,252,246,A)', 0.2, 90);
            noise(c, w, h, r, 2500, 0.06, 2);
            c.fillStyle = 'rgba(80,74,68,.35)';
            c.fillRect(0, 0, w, 2);
            c.fillRect(0, 0, 2, h);
          },
          true
        )
      ),
    wood: () =>
      once('wood', () =>
        cv(
          512,
          512,
          (c, w, h) => {
            const r = rng(5);
            c.fillStyle = '#c99a68';
            c.fillRect(0, 0, w, h);
            for (let i = 0; i < 90; i++) {
              const y = r() * h,
                a = 0.04 + r() * 0.08;
              c.strokeStyle = r() < 0.6 ? `rgba(110,62,28,${a})` : `rgba(255,226,180,${a})`;
              c.lineWidth = 1 + r() * 4;
              c.beginPath();
              c.moveTo(0, y);
              for (let x = 0; x <= w; x += 32) c.lineTo(x, y + Math.sin(x * 0.02 + i) * 4);
              c.stroke();
            }
            noise(c, w, h, r, 900, 0.05, 2);
          },
          true
        )
      ),
    planks: () =>
      once('planks', () =>
        cv(
          512,
          512,
          (c, w, h) => {
            // 4 planks across, staggered
            const r = rng(21),
              cols = ['#b98657', '#c69460', '#ad7a4c', '#c08a58', '#b5814f'];
            for (let i = 0; i < 4; i++) {
              let y = -r() * 256;
              while (y < h) {
                const L = 180 + r() * 200;
                c.fillStyle = cols[(r() * cols.length) | 0];
                c.fillRect(i * 128, y, 128, L);
                for (let k = 0; k < 9; k++) {
                  c.strokeStyle = `rgba(90,50,20,${0.05 + r() * 0.07})`;
                  c.lineWidth = 1 + r() * 2;
                  const x = i * 128 + 8 + r() * 112;
                  c.beginPath();
                  c.moveTo(x, y);
                  c.lineTo(x + (r() - 0.5) * 6, y + L);
                  c.stroke();
                }
                c.fillStyle = 'rgba(60,34,16,.45)';
                c.fillRect(i * 128, y, 128, 3);
                y += L;
              }
              c.fillStyle = 'rgba(60,34,16,.5)';
              c.fillRect(i * 128, 0, 3, h);
            }
          },
          true
        )
      ),
    parquet: () =>
      once('parquet', () =>
        cv(
          512,
          512,
          (c, w, h) => {
            // basket-weave parquet, 4×4 squares
            const r = rng(31),
              S = 128,
              n = 4,
              pw = S / n;
            for (let i = 0; i < 4; i++)
              for (let j = 0; j < 4; j++)
                for (let k = 0; k < n; k++) {
                  const t = 0.85 + r() * 0.25;
                  c.fillStyle = `rgb(${(150 * t) | 0},${(98 * t) | 0},${(58 * t) | 0})`;
                  if ((i + j) % 2) c.fillRect(i * S + k * pw, j * S, pw, S);
                  else c.fillRect(i * S, j * S + k * pw, S, pw);
                  c.strokeStyle = 'rgba(50,26,10,.55)';
                  c.lineWidth = 2;
                  if ((i + j) % 2) c.strokeRect(i * S + k * pw, j * S, pw, S);
                  else c.strokeRect(i * S, j * S + k * pw, S, pw);
                }
            for (let i = 0; i < 160; i++) {
              c.strokeStyle = `rgba(255,220,170,${r() * 0.06})`;
              c.lineWidth = 1;
              const x = r() * w,
                y = r() * h;
              c.beginPath();
              c.moveTo(x, y);
              c.lineTo(x + 30, y + (r() - 0.5) * 4);
              c.stroke();
            }
          },
          true
        )
      ),
    leather: () =>
      once('leather', () =>
        cv(
          512,
          512,
          (c, w, h) => {
            // tufted oxblood leather
            const r = rng(41);
            c.fillStyle = '#7d2622';
            c.fillRect(0, 0, w, h);
            const S = 128;
            for (let y = -S; y <= h + S; y += S / 2)
              for (let x = ((y / (S / 2)) % 2 ? S / 2 : 0) - S; x <= w + S; x += S) {
                const g = c.createRadialGradient(x - 10, y - 14, 4, x, y, S * 0.62);
                g.addColorStop(0, 'rgba(255,170,150,.28)');
                g.addColorStop(0.7, 'rgba(255,170,150,0)');
                g.addColorStop(1, 'rgba(0,0,0,.0)');
                c.fillStyle = g;
                c.fillRect(x - S, y - S, 2 * S, 2 * S);
              }
            c.strokeStyle = 'rgba(30,5,5,.45)';
            c.lineWidth = 3;
            for (let k = -8; k < 8; k++) {
              c.beginPath();
              c.moveTo(k * S, 0);
              c.lineTo(k * S + h, h);
              c.stroke();
              c.beginPath();
              c.moveTo(k * S + h, 0);
              c.lineTo(k * S, h);
              c.stroke();
            }
            for (let y = 0; y <= h; y += S / 2)
              for (let x = (y / (S / 2)) % 2 ? S / 2 : 0; x <= w; x += S) {
                const g = c.createRadialGradient(x, y, 0, x, y, 14);
                g.addColorStop(0, '#2a0806');
                g.addColorStop(0.5, '#4a110e');
                g.addColorStop(1, 'rgba(74,17,14,0)');
                c.fillStyle = g;
                c.beginPath();
                c.arc(x, y, 14, 0, 7);
                c.fill();
              }
            noise(c, w, h, r, 1500, 0.07, 2);
          },
          true
        )
      ),
    blocks: () =>
      once('blocks', () =>
        cv(
          512,
          512,
          (c, w, h) => {
            // painted cinder block, 4 × 8 blocks
            const r = rng(51);
            c.fillStyle = '#8c9096';
            c.fillRect(0, 0, w, h);
            for (let j = 0; j < 8; j++)
              for (let i = -1; i < 5; i++) {
                const x = i * 128 + (j % 2 ? 64 : 0),
                  y = j * 64,
                  t = 0.94 + r() * 0.1;
                c.fillStyle = `rgb(${(172 * t) | 0},${(176 * t) | 0},${(181 * t) | 0})`;
                rr(c, x + 3, y + 3, 122, 58, 6);
                c.fill();
              }
            noise(c, w, h, r, 3000, 0.07, 2);
          },
          true
        )
      ),
    lino: () =>
      once('lino', () =>
        cv(
          256,
          256,
          (c, w, h) => {
            // kindergarten floor tiles
            const r = rng(61);
            for (let i = 0; i < 2; i++)
              for (let j = 0; j < 2; j++) {
                c.fillStyle = (i + j) % 2 ? '#f3e9d2' : '#bfe0c8';
                c.fillRect(i * 128, j * 128, 128, 128);
              }
            c.strokeStyle = 'rgba(0,0,0,.08)';
            c.lineWidth = 2;
            for (let i = 0; i <= 2; i++) {
              c.strokeRect(i * 128, 0, 0, h);
              c.strokeRect(0, i * 128, w, 0);
            }
            noise(c, w, h, r, 600, 0.05, 2);
          },
          true
        )
      ),
    screens: () =>
      once('screens', () =>
        cv(1024, 1024, c => {
          // 4 × 8 atlas of 256×128 monitor screens
          const r = rng(71),
            accents = ['#ff8a5c', '#4fd1c5', '#f6c453', '#a78bfa', '#7dd36f', '#ff6b9a'];
          for (let k = 0; k < 32; k++) {
            const x0 = (k % 4) * 256,
              y0 = ((k / 4) | 0) * 128,
              kind = k % 4,
              ac = accents[k % accents.length];
            c.save();
            c.beginPath();
            c.rect(x0, y0, 256, 128);
            c.clip();
            c.fillStyle = kind === 1 ? '#1e1f2b' : kind === 3 ? '#0d1117' : '#121a2b';
            c.fillRect(x0, y0, 256, 128);
            c.fillStyle = 'rgba(255,255,255,.08)';
            c.fillRect(x0, y0, 256, 12);
            for (let d = 0; d < 3; d++) {
              c.fillStyle = ['#ff5f57', '#febc2e', '#28c840'][d];
              c.beginPath();
              c.arc(x0 + 8 + d * 9, y0 + 6, 3, 0, 7);
              c.fill();
            }
            if (kind === 0 || kind === 2) {
              // loss curve(s)
              c.strokeStyle = 'rgba(255,255,255,.09)';
              c.lineWidth = 1;
              for (let i = 1; i < 6; i++) {
                c.beginPath();
                c.moveTo(x0 + 22, y0 + 14 + i * 18);
                c.lineTo(x0 + 250, y0 + 14 + i * 18);
                c.stroke();
              }
              c.fillStyle = 'rgba(255,255,255,.7)';
              font(c, 11, 700, F.sans);
              c.fillText(kind ? 'eval loss' : 'train loss', x0 + 24, y0 + 26);
              const runs = kind ? 2 : 1;
              for (let q = 0; q < runs; q++) {
                c.strokeStyle = q ? '#8ab4ff' : ac;
                c.lineWidth = 2.5;
                c.beginPath();
                const k2 = 3 + r() * 3,
                  fl = 0.15 + r() * 0.15;
                for (let x = 0; x <= 224; x += 3) {
                  const t = x / 224,
                    v = fl + (1 - fl) * Math.exp(-k2 * t) + (r() - 0.5) * 0.05 * (1 - t * 0.5) + q * 0.06;
                  c.lineTo(x0 + 24 + x, y0 + 30 + (1 - (1 - v)) * 86);
                }
                c.stroke();
              }
              c.fillStyle = 'rgba(255,255,255,.35)';
              c.fillRect(x0 + 22, y0 + 116, 228, 1);
              c.fillRect(x0 + 22, y0 + 20, 1, 96);
            } else if (kind === 1) {
              // code
              c.fillStyle = '#d6deeb';
              font(c, 11, 600, F.mono);
              c.fillText(
                ['def train(model):', 'class Attention:', 'for step in range(N):', 'loss.backward()'][(k >> 2) % 4],
                x0 + 22,
                y0 + 26
              );
              const cols = ['#c792ea', '#82aaff', '#c3e88d', '#f78c6c', '#89ddff', '#ffcb6b', '#d6deeb'];
              for (let l = 0; l < 8; l++) {
                c.fillStyle = 'rgba(255,255,255,.22)';
                c.fillRect(x0 + 6, y0 + 36 + l * 11, 9, 5);
                let x = x0 + 22 + (l % 3) * 12;
                const n = 1 + ((r() * 5) | 0);
                for (let t = 0; t < n; t++) {
                  const wd = 10 + r() * 40;
                  c.fillStyle = cols[(r() * cols.length) | 0];
                  c.fillRect(x, y0 + 35 + l * 11, wd, 6);
                  x += wd + 6;
                  if (x > x0 + 240) break;
                }
              }
            } else {
              // terminal
              font(c, 10, 600, F.mono);
              c.fillStyle = '#7ee787';
              for (let l = 0; l < 9; l++) {
                const st = 41000 + (k * 97 + l * 200);
                c.fillText(`step ${st}  loss ${(1.9 - l * 0.03 - r() * 0.02).toFixed(3)}`, x0 + 8, y0 + 26 + l * 11);
              }
              c.fillStyle = ac;
              c.fillRect(x0 + 8, y0 + 116, 8, 9);
            }
            c.restore();
          }
        })
      ),
    cityView: (w, h, seed) =>
      once('city' + w + 'x' + h + seed, () =>
        cv(w, h, c => {
          // daylight skyline view
          const r = rng(seed),
            g = c.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, '#7fbcf0');
          g.addColorStop(0.7, '#cfe7fa');
          g.addColorStop(1, '#eef6fb');
          c.fillStyle = g;
          c.fillRect(0, 0, w, h);
          for (let i = 0; i < 6; i++) {
            const x = r() * w,
              y = h * (0.12 + r() * 0.25),
              s = 40 + r() * 70;
            c.fillStyle = 'rgba(255,255,255,.85)';
            for (let k = 0; k < 4; k++) {
              c.beginPath();
              c.arc(x + k * s * 0.45, y + (k % 2) * s * 0.12, s * (0.35 + (k % 2) * 0.12), 0, 7);
              c.fill();
            }
          }
          for (let layer = 0; layer < 2; layer++) {
            let x = -20;
            while (x < w) {
              const bw = 30 + r() * 70,
                bh = h * (layer ? 0.18 + r() * 0.25 : 0.3 + r() * 0.35);
              c.fillStyle = layer ? '#9fb3c6' : '#b9c9d8';
              c.fillRect(x, h - bh, bw, bh);
              c.fillStyle = layer ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.3)';
              for (let yy = h - bh + 8; yy < h - 10; yy += 12) for (let xx = x + 5; xx < x + bw - 8; xx += 10) c.fillRect(xx, yy, 5, 6);
              x += bw + 4 + r() * 10;
            }
          }
          c.fillStyle = '#7fae5a';
          for (let i = 0; i < 40; i++) {
            const x = r() * w;
            c.beginPath();
            c.arc(x, h - 4, 14 + r() * 18, 0, 7);
            c.fill();
          }
        })
      )
  };
  // a shared emissive screen material for the monitor atlas
  const screenMat = () =>
    once('screenMat', () => {
      const t = TEX.screens();
      return M(0x000000, {map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.95, roughness: 0.3});
    });

  // ---------------------------------------------------------------- shared building blocks
  // floor plane (uv tiled every `tile` units)
  function floor(g, W, D, map, tile, color = 0xffffff, rough = 0.5, x = 0, z = 0) {
    const geo = scaleUV(PLANE(W, D), W / tile, D / tile);
    xf(geo, x, 0, z, -PI / 2);
    const m = mesh(geo, M(color, {map, roughness: rough}), g, 0, 0, 0, 0, false);
    return m;
  }
  // back + left (+ right) walls and ceiling into bucket B (shell material = no shadow casting)
  function shell(B, W, D, H, {wall = 0xefe9df, back = wall, ceil = 0xf2efe9, base = 0x5b5650, right = true} = {}) {
    const T = MAT(),
      hx = W / 2,
      hz = D / 2;
    B.put(T.shell, BOX(W + 0.8, H, 0.4), 0, H / 2, -hz - 0.2, 0, 0, 0, back);
    B.put(T.shell, BOX(0.4, H, D), -hx - 0.2, H / 2, 0, 0, 0, 0, wall);
    if (right) B.put(T.shell, BOX(0.4, H, D), hx + 0.2, H / 2, 0, 0, 0, 0, wall);
    B.put(T.ceil, BOX(W + 0.8, 0.4, D), 0, H + 0.2, 0, 0, 0, 0, ceil);
    B.put(T.toy, BOX(W, 0.32, 0.1), 0, 0.16, -hz + 0.05, 0, 0, 0, base);
    B.put(T.toy, BOX(0.1, 0.32, D), -hx + 0.05, 0.16, 0, 0, 0, 0, base);
    if (right) B.put(T.toy, BOX(0.1, 0.32, D), hx - 0.05, 0.16, 0, 0, 0, 0, base);
  }
  // wall-facing helpers: rotation so a +z-facing thing faces into the room from a wall
  const FACE = {back: 0, left: PI / 2, right: -PI / 2};
  // textured plane (decal) mesh
  function decal(g, w, h, mat, x, y, z, ry = 0, rx = 0) {
    const m = mesh(xf(PLANE(w, h), 0, 0, 0, rx), mat, g, x, y, z, ry, false);
    return m;
  }
  const basic = (map, o = {}) => new THREE.MeshBasicMaterial({map, toneMapped: true, ...o});
  const lit = (map, I = 0.9, o = {}) =>
    M(0xffffff, {map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: I, roughness: 0.4, ...o});

  // pot plant: big leafy plant into bucket. s = scale
  function plant(B, x, z, s, seed, {pot = 0xe9e4da, y = 0, droopy = false} = {}) {
    const T = MAT(),
      r = rng(seed);
    B.put(T.toy, RBOX(1.1 * s, 1.0 * s, 1.1 * s, 0.25 * s), x, y + 0.5 * s, z, 0, 0, 0, pot);
    B.put(T.soft, CYL(0.48 * s, 0.48 * s, 0.06, 14), x, y + 1.0 * s, z, 0, 0, 0, 0x4a3524);
    B.put(T.toy, CYL(0.06 * s, 0.09 * s, 1.6 * s, 6), x, y + 1.7 * s, z, 0, 0, 0, 0x6b4a2e);
    const greens = droopy ? [0xb59a48, 0x9c8a3c, 0xc2a85a] : [0x3f8f3a, 0x4fa446, 0x2f7a35, 0x5cb54e];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + r() * 0.5,
        h = (droopy ? 0.9 : 1.3 + r() * 1.3) * s,
        d = (0.35 + r() * 0.45) * s;
      const geo = new THREE.IcosahedronGeometry(0.42 * s, 1);
      xf(
        geo,
        x + Math.cos(a) * d,
        y + h + 1.0 * s - (droopy ? d * 0.8 : 0),
        z + Math.sin(a) * d,
        r(),
        a,
        droopy ? 0.9 : r() * 0.6,
        1,
        0.55,
        1.25
      );
      B.add(T.leaf, tint(geo, greens[i % greens.length]));
    }
  }
  // sitting chair (office), seat top at `seatH`, faces +z
  function officeChair(col, {seatH = 2, backH = 2, wide = 1.7, base = 0x2d3035} = {}) {
    const T = MAT(),
      P = new Piece();
    P.put(T.toy, RBOX(wide, 0.3, 1.6, 0.12), 0, seatH - 0.15, 0, 0, 0, 0, col);
    P.put(T.toy, RBOX(wide, backH, 0.26, 0.12), 0, seatH + backH / 2 + 0.1, -0.78, -0.08, 0, 0, col);
    P.put(T.metal, CYL(0.1, 0.1, seatH - 0.5, 8), 0, (seatH - 0.5) / 2 + 0.25, 0, 0, 0, 0, 0xb9bec5);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      P.put(T.toy, RBOX(0.85, 0.12, 0.16, 0.05), Math.cos(a) * 0.4, 0.22, Math.sin(a) * 0.4, 0, -a, 0, base);
      P.put(T.toy, SPH(0.1, 8, 6), Math.cos(a) * 0.8, 0.1, Math.sin(a) * 0.8, 0, 0, 0, 0x1b1c1f);
    }
    return P;
  }
  // lathe trophy cup (gold) into bucket, height ≈ 1.2*s
  function trophy(B, x, y, z, s, col = 0xf2c34a) {
    const T = MAT(),
      pts = [
        [0.0, 0],
        [0.36, 0],
        [0.36, 0.12],
        [0.24, 0.15],
        [0.22, 0.3],
        [0.08, 0.36],
        [0.07, 0.58],
        [0.16, 0.66],
        [0.33, 0.76],
        [0.43, 1.0],
        [0.46, 1.22],
        [0.4, 1.22],
        [0.36, 0.98],
        [0, 0.9]
      ].map(([a, b]) => new THREE.Vector2(a * s, b * s));
    B.put(T.gold, new THREE.LatheGeometry(pts, 20), x, y, z, 0, 0, 0, col);
    for (const sx of [-1, 1])
      B.put(T.gold, new THREE.TorusGeometry(0.17 * s, 0.035 * s, 6, 14, PI), x + sx * 0.42 * s, y + 0.98 * s, z, 0, 0, (-sx * PI) / 2, col);
    B.put(T.toy, RBOX(0.62 * s, 0.3 * s, 0.62 * s, 0.05), x, y - 0.15 * s + 0.0001, z, 0, 0, 0, 0x2a211b);
  }
  function books(B, x0, x1, y, z, depth, seed, ry = 0, cx = 0, cz = 0) {
    // books standing on a shelf (local frame rotated by ry around (cx,cz))
    const T = MAT(),
      r = rng(seed),
      cols = [0xc0392b, 0x2e86c1, 0xf1c40f, 0x27ae60, 0x8e44ad, 0xe67e22, 0x34495e, 0xd35400, 0x16a085, 0xf5f0e1];
    let x = x0;
    while (x < x1 - 0.15) {
      const w = 0.12 + r() * 0.14,
        h = 0.65 + r() * 0.4,
        lean = r() < 0.08 ? 0.25 : 0;
      if (r() < 0.1) {
        x += 0.2;
        continue;
      }
      const geo = RBOX(w, h, depth * (0.75 + r() * 0.2), 0.03);
      xf(geo, x + w / 2, y + h / 2, 0, 0, 0, -lean);
      xf(geo, 0, 0, z, 0, 0, 0);
      xf(geo, 0, 0, 0, 0, ry, 0);
      xf(geo, cx, 0, cz);
      B.add(T.toy, tint(geo, cols[(r() * cols.length) | 0]));
      x += w + 0.02 + lean * 0.4;
    }
  }

  // ================================================================ LAB OFFICE
  function signTex() {
    return once('signTex', () =>
      cv(2048, 320, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = '#fffaf0';
        c.shadowColor = 'rgba(255,214,150,.9)';
        c.shadowBlur = 22;
        spark(c, 160, h / 2, 95, '#fffaf0', 30);
        c.letterSpacing = '24px';
        c.textBaseline = 'middle';
        c.textAlign = 'left';
        fit(c, 'FRONTIER LAB', 320, h / 2 + 8, w - 360, 210, 600, F.sans);
      })
    );
  }
  function whiteboardTex(kind) {
    return once('wb' + kind, () =>
      cv(1024, 600, (c, w, h) => {
        const r = rng(81 + kind);
        c.fillStyle = '#fbfbf8';
        c.fillRect(0, 0, w, h);
        blobs(c, w, h, r, 10, 'rgba(120,130,150,A)', 0.06, 120);
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.textBaseline = 'alphabetic';
        if (kind === 0) {
          c.fillStyle = '#1f4fbf';
          font(c, 70, 700, F.hand);
          c.fillText('SCALING LAWS', 40, 92);
          c.strokeStyle = '#1f4fbf';
          c.lineWidth = 6;
          c.beginPath();
          c.moveTo(40, 108);
          c.lineTo(500, 104);
          c.stroke();
          c.fillStyle = '#222';
          font(c, 64, 400, F.hand);
          c.fillText('L(N) = (Nc / N)^α', 40, 200);
          c.fillText('α ≈ 0.076', 40, 280);
          c.fillStyle = '#d43a2f';
          c.fillText('∇L = 0 ???', 40, 370);
          c.strokeStyle = '#222';
          c.lineWidth = 5;
          c.beginPath();
          c.moveTo(600, 140);
          c.lineTo(600, 420);
          c.lineTo(960, 420);
          c.stroke();
          c.strokeStyle = '#d43a2f';
          c.lineWidth = 7;
          c.beginPath();
          for (let x = 0; x <= 340; x += 6) c.lineTo(610 + x, 160 + 240 * (1 - Math.exp(-x / 70)) - (x > 240 ? (x - 240) * 0.6 : 0));
          c.stroke();
          c.fillStyle = '#222';
          font(c, 40, 400, F.hand);
          c.fillText('compute →', 760, 470);
          c.save();
          c.translate(575, 360);
          c.rotate(-PI / 2);
          c.fillText('loss', 0, 0);
          c.restore();
          c.fillStyle = '#1b8a4a';
          font(c, 56, 700, F.hand);
          c.fillText('AGI by Q3?', 60, 500);
          c.strokeStyle = '#1b8a4a';
          c.lineWidth = 5;
          c.beginPath();
          c.ellipse(205, 482, 190, 52, -0.04, 0, 7);
          c.stroke();
          c.fillStyle = '#222';
          font(c, 44, 400, F.hand);
          c.fillText('☐ hire grads', 600, 560);
        } else {
          c.fillStyle = '#222';
          font(c, 64, 700, F.hand);
          c.fillText('THE PLAN', 40, 86);
          const boxes = [
            ['DATA', 40, '#1f4fbf'],
            ['MODEL', 290, '#d43a2f'],
            ['EVALS', 560, '#1b8a4a'],
            ['SHIP', 820, '#8a3fbf']
          ];
          c.lineWidth = 6;
          for (const [t, x, col] of boxes) {
            c.strokeStyle = col;
            rr(c, x, 150, 170, 100, 14);
            c.stroke();
            c.fillStyle = col;
            font(c, 46, 700, F.hand);
            c.textAlign = 'center';
            c.fillText(t, x + 85, 216);
            c.textAlign = 'left';
          }
          c.strokeStyle = '#222';
          c.lineWidth = 5;
          for (const x of [215, 465, 735]) {
            c.beginPath();
            c.moveTo(x, 200);
            c.lineTo(x + 70, 200);
            c.moveTo(x + 55, 186);
            c.lineTo(x + 72, 200);
            c.lineTo(x + 55, 214);
            c.stroke();
          }
          c.fillStyle = '#222';
          font(c, 54, 400, F.hand);
          c.fillText('step 4: ???', 60, 350);
          c.fillStyle = '#d43a2f';
          c.fillText('step 5: AGI', 60, 430);
          c.fillStyle = '#1f4fbf';
          font(c, 48, 400, F.hand);
          c.fillText('tokens / $ ↑↑↑', 560, 360);
          c.strokeStyle = '#d43a2f';
          c.lineWidth = 6;
          c.beginPath();
          c.moveTo(560, 420);
          for (let x = 0; x < 360; x += 8) c.lineTo(560 + x, 520 - Math.pow(x / 360, 3) * 120);
          c.stroke();
        }
      })
    );
  }
  function labelTex(
    text,
    {bg = 'rgba(245,248,250,.92)', fg = '#3a4048', w = 1024, h = 96, size = 56, fam = F.sans, weight = 600, spacing = '8px', span = 1} = {}
  ) {
    return once('label' + text + bg + fg + w + h + span, () =>
      cv(w, h, c => {
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
        c.fillStyle = fg;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.letterSpacing = spacing;
        fit(c, text, w / 2, h / 2 + 3, w * span - 40, size, weight, fam);
      })
    );
  }

  function makeLabOffice({seed = 7} = {}) {
    const g = new THREE.Group();
    g.name = 'labOffice';
    const W = 40,
      D = 30,
      H = 12,
      hx = W / 2,
      hz = D / 2,
      r = rng(seed),
      T = MAT(),
      B = new Bucket();
    floor(g, W, D, TEX.concrete(), 5, 0xffffff, 0.38);
    shell(B, W, D, H, {wall: 0xf1ece4, back: 0xf1ece4, ceil: 0x8d8f93, right: false});
    // --- right wall = floor-to-ceiling windows with daylight view
    B.put(T.shell, BOX(0.4, 1.2, D), hx + 0.2, 0.6, 0, 0, 0, 0, 0xe9e4dc);
    B.put(T.shell, BOX(0.4, 1.6, D), hx + 0.2, H - 0.8, 0, 0, 0, 0, 0xe9e4dc);
    B.put(T.toy, BOX(0.1, 0.32, D), hx - 0.05, 0.16, 0, 0, 0, 0, 0x5b5650);
    decal(g, D, H - 2.8, basic(TEX.cityView(1536, 480, 3)), hx + 0.05, 1.2 + (H - 2.8) / 2, 0, -PI / 2);
    for (let z = -hz; z <= hz + 0.01; z += 3.75)
      B.put(
        T.metal,
        BOX(0.22, H - 2.8, 0.2),
        hx - 0.05,
        1.2 + (H - 2.8) / 2,
        Math.max(-hz + 0.1, Math.min(hz - 0.1, z)),
        0,
        0,
        0,
        0x2b2f35
      );
    B.put(T.metal, BOX(0.22, 0.16, D), hx - 0.05, 6.2, 0, 0, 0, 0, 0x2b2f35);
    // --- ceiling: ducts + light strips
    for (const x of [-10.5, 10.5]) {
      B.put(T.metal, xf(CYL(0.42, 0.42, D, 18), 0, 0, 0, PI / 2), x, H - 0.8, 0, 0, 0, 0, 0xc9ccd1);
      for (let z = -hz + 2; z < hz; z += 6) B.put(T.metal, BOX(0.05, 0.6, 0.05), x, H - 0.3, z, 0, 0, 0, 0x777b82);
    }
    for (const x of [-13, 0, 13]) for (const z of [-10, 0, 10]) B.put(T.strip, BOX(6, 0.08, 0.35), x, H - 0.04, z);
    // --- back wall: wood slat feature wall + FRONTIER LAB sign + planter
    B.put(T.shell, BOX(21, H, 0.1), 0, H / 2, -hz + 0.05, 0, 0, 0, 0x2f2a26);
    for (let i = 0; i < 52; i++) B.put(T.wood, BOX(0.24, H, 0.16), -10.2 + 0.2 + i * 0.4, H / 2, -hz + 0.18);
    const SY = 9.6,
      sign = decal(
        g,
        16,
        2.5,
        M(0xffffff, {
          map: signTex(),
          transparent: true,
          emissive: 0xfff2dc,
          emissiveMap: signTex(),
          emissiveIntensity: 1.3,
          roughness: 0.5
        }),
        0,
        SY,
        -hz + 0.32
      );
    sign.renderOrder = 2;
    B.put(T.toy, RBOX(15, 1.3, 1.3, 0.18), 0, 0.65, -hz + 1.05, 0, 0, 0, 0x34383e);
    for (let i = 0; i < 14; i++) {
      const geo = new THREE.IcosahedronGeometry(0.62, 1);
      xf(geo, -6.8 + i * 1.05, 1.55 + r() * 0.25, -hz + 1.05 + (r() - 0.5) * 0.4, r(), r() * 3, 0, 1, 0.8, 1);
      B.add(T.leaf, tint(geo, [0x3f8f3a, 0x4fa446, 0x2f7a35][i % 3]));
    }
    // --- glass meeting rooms (back corners)
    const rooms = [
      {x0: -hx + 0.1, x1: -12, label: 'ROOM: ATTENTION', inner: -12},
      {x0: 12, x1: hx - 0.1, label: 'FINAL ROUND', inner: 12}
    ];
    const z0 = -hz + 0.1,
      z1 = -8,
      GH = 9;
    for (const rm of rooms) {
      const wdt = rm.x1 - rm.x0,
        cx = (rm.x0 + rm.x1) / 2,
        dep = z1 - z0,
        cz = (z0 + z1) / 2;
      // glass + header
      mesh(xf(PLANE(wdt, GH), 0, 0, 0), T.glass, g, cx, GH / 2, z1, 0, false).renderOrder = 3;
      mesh(xf(PLANE(dep, GH), 0, 0, 0, 0, PI / 2), T.glass, g, rm.inner, GH / 2, cz, 0, false).renderOrder = 3;
      B.put(T.shell, BOX(wdt, H - GH, 0.3), cx, GH + (H - GH) / 2, z1, 0, 0, 0, 0xe9e4dc);
      B.put(T.shell, BOX(0.3, H - GH, dep), rm.inner, GH + (H - GH) / 2, cz, 0, 0, 0, 0xe9e4dc);
      // frames
      for (let k = 0; k <= 3; k++)
        B.put(T.metal, BOX(0.14, GH, 0.14), rm.x0 + 0.07 + (k * (wdt - 0.14)) / 3, GH / 2, z1, 0, 0, 0, 0x26292e);
      for (let k = 0; k <= 2; k++)
        B.put(T.metal, BOX(0.14, GH, 0.14), rm.inner, GH / 2, z0 + 0.07 + (k * (dep - 0.14)) / 2, 0, 0, 0, 0x26292e);
      for (const y of [0.06, GH]) {
        B.put(T.metal, BOX(wdt, 0.14, 0.16), cx, y, z1, 0, 0, 0, 0x26292e);
        B.put(T.metal, BOX(0.16, 0.14, dep), rm.inner, y, cz, 0, 0, 0, 0x26292e);
      }
      // door handle
      const hxp = rm.inner < 0 ? rm.inner - 1.0 : rm.inner + 1.0;
      B.put(T.metal, BOX(0.08, 1.6, 0.08), hxp, 3.3, z1 + 0.18, 0, 0, 0, 0xd8dbe0);
      // frosted label band
      const band = decal(
        g,
        wdt - 0.3,
        0.75,
        M(0xffffff, {map: labelTex(rm.label, {w: 2100, h: 200, size: 120, span: 0.3}), transparent: true, opacity: 0.92, roughness: 0.4}),
        cx,
        4.4,
        z1 + 0.02
      );
      band.renderOrder = 4;
    }
    // left room: long table, chairs, TV
    {
      const cx = (-hx + -12) / 2,
        cz = (z0 + z1) / 2;
      B.put(T.wood, RBOX(5.4, 0.18, 2.4, 0.08), cx, 3.2, cz);
      for (const sx of [-1, 1]) B.put(T.metal, RBOX(0.2, 3.1, 1.8, 0.06), cx + sx * 2.2, 1.55, cz, 0, 0, 0, 0x2a2d32);
      for (const sx of [-1.3, 1.3])
        for (const sz of [-1, 1]) officeChair(sx < 0 ? 0xe7b04a : 0x3f7f86, {backH: 1.6}).to(B, cx + sx, 0, cz + sz * 1.9, sz > 0 ? PI : 0);
      B.put(T.toy, RBOX(4.2, 2.4, 0.18, 0.06), cx, 5.6, z0 + 0.15, 0, 0, 0, 0x15171b);
      decal(
        g,
        3.9,
        2.1,
        lit(
          cv(780, 420, (c, w, h) => {
            c.fillStyle = '#10182a';
            c.fillRect(0, 0, w, h);
            c.fillStyle = '#fff';
            font(c, 46, 700, F.sans);
            c.fillText('Q3 COMPUTE', 30, 64);
            const v = [0.25, 0.35, 0.5, 0.62, 0.85, 0.98];
            v.forEach((t, i) => {
              c.fillStyle = i === 5 ? '#ff8a5c' : '#4fd1c5';
              rr(c, 50 + i * 118, h - 30 - t * 290, 80, t * 290, 8);
              c.fill();
            });
          }),
          1
        ),
        cx,
        5.6,
        z0 + 0.26
      );
    }
    // right room: FINAL ROUND round table + 2 chairs
    const icx = (12 + hx - 0.1) / 2,
      icz = (z0 + z1) / 2;
    const RT = 3.2;
    B.put(T.wood, CYL(1.6, 1.6, 0.16, 36), icx, RT - 0.08, icz);
    B.put(T.metal, CYL(0.14, 0.14, RT - 0.1, 10), icx, (RT - 0.1) / 2, icz, 0, 0, 0, 0x2a2d32);
    B.put(T.metal, CYL(0.9, 1.0, 0.12, 24), icx, 0.06, icz, 0, 0, 0, 0x2a2d32);
    officeChair(0x2f3540, {backH: 1.8}).to(B, icx, 0, icz - 2.2, 0);
    officeChair(0xe8735a, {backH: 1.8}).to(B, icx, 0, icz + 2.2, PI);
    B.put(T.bottle, CYL(0.18, 0.2, 0.6, 14), icx + 0.7, RT + 0.3, icz - 0.2, 0, 0, 0, 0xbfe3f2);
    for (const dx of [-0.5, 0.9])
      B.put(T.bottle, CYL(0.12, 0.1, 0.3, 12), icx + dx, RT + 0.15, icz + 0.6 - (dx > 0 ? 1.2 : 0), 0, 0, 0, 0xd9f0fa);
    {
      // table tent card facing +z (towards the candidate / camera)
      const tent = mesh(
        PLANE(1.3, 0.42),
        M(0xffffff, {
          map: labelTex('FINAL ROUND', {bg: '#1d2430', fg: '#ffd27a', w: 640, h: 200, size: 88, fam: F.black, weight: 900, spacing: '4px'}),
          roughness: 0.5
        }),
        g,
        icx - 0.3,
        RT + 0.23,
        icz + 0.5,
        0
      );
      tent.rotation.x = -0.35;
      B.put(T.toy, BOX(1.32, 0.44, 0.03), icx - 0.3, RT + 0.23, icz + 0.485, -0.35, 0, 0, 0x1d2430);
    }
    // plant inside interview room corner
    plant(B, hx - 1.2, z0 + 1.2, 0.8, seed + 9);
    // --- rows of standing desks with dual monitors
    const deskSpots = [],
      deskFacing = [];
    const SM = screenMat(),
      screensB = [];
    const rowZ = [-5.2, 1.6],
      deskX = [-7.5, -2.5, 2.5, 7.5],
      DH = 3.3;
    for (const zr of rowZ)
      for (const s of [1, -1])
        for (const dx of deskX) {
          const P = new Piece(),
            dz = zr + s * 0.85,
            ry = s > 0 ? 0 : PI;
          P.put(T.wood, RBOX(3.2, 0.12, 1.6, 0.05), 0, DH, 0);
          for (const lx of [-1.3, 1.3]) {
            P.put(T.metal, RBOX(0.18, DH - 0.06, 0.18, 0.05), lx, (DH - 0.06) / 2, -0.2, 0, 0, 0, 0x3a3e45);
            P.put(T.metal, RBOX(0.2, 0.1, 1.4, 0.04), lx, 0.05, 0, 0, 0, 0, 0x3a3e45);
          }
          P.put(T.metal, RBOX(2.6, 0.12, 0.1, 0.04), 0, DH - 0.4, -0.2, 0, 0, 0, 0x3a3e45);
          P.put(T.metal, CYL(0.05, 0.05, 0.7, 8), 0, DH + 0.35, -0.62, 0, 0, 0, 0x9ea3aa);
          P.put(T.metal, RBOX(0.5, 0.04, 0.3, 0.02), 0, DH + 0.08, -0.6, 0, 0, 0, 0x9ea3aa);
          for (const mx of [-1, 1]) {
            const a = -mx * 0.14,
              bx = mx * 0.69,
              by = DH + 0.62,
              bz = -0.6;
            P.put(T.toy, RBOX(1.36, 0.8, 0.07, 0.03), bx, by, bz, 0, a, 0, 0x1c1e23);
            const k = (r() * 32) | 0,
              u0 = (k % 4) / 4,
              v1 = 1 - ((k / 4) | 0) / 8;
            const sg = uvRect(PLANE(1.28, 0.72), u0 + 0.002, v1 - 1 / 8 + 0.002, u0 + 0.25 - 0.002, v1 - 0.002);
            xf(sg, bx + Math.sin(a) * 0.04, by, bz + Math.cos(a) * 0.04, 0, a, 0);
            xf(sg, dx, 0, dz, 0, ry, 0);
            screensB.push(sg);
          }
          P.put(T.toy, RBOX(1.1, 0.05, 0.36, 0.02), 0, DH + 0.085, 0.2, 0, 0, 0, 0xe6e6e9);
          P.put(T.toy, RBOX(0.18, 0.04, 0.28, 0.02), 0.85, DH + 0.08, 0.25, 0, 0, 0, 0xe6e6e9);
          const mc = [0xe8735a, 0xf2b33d, 0x4fa3a5, 0xffffff, 0x8e6cc7][(r() * 5) | 0];
          P.put(T.toy, CYL(0.13, 0.12, 0.28, 12), -1.25, DH + 0.2, 0.3, 0, 0, 0, mc);
          if (r() < 0.45) {
            P.put(T.toy, CYL(0.16, 0.12, 0.26, 10), 1.3, DH + 0.19, -0.45, 0, 0, 0, 0xf4efe6);
            for (let q = 0; q < 4; q++)
              P.put(
                T.leaf,
                xf(new THREE.IcosahedronGeometry(0.13, 0), 0, 0, 0, 0, 0, 0, 1, 1.3, 1),
                1.3 + ((q % 2) - 0.5) * 0.14,
                DH + 0.45 + q * 0.04,
                -0.45 + (q > 1 ? 0.1 : -0.1),
                q,
                0,
                0,
                0x4fa446
              );
          }
          if (r() < 0.4)
            P.put(T.toy, RBOX(0.55, 0.06, 0.75, 0.02), -0.9, DH + 0.09, 0.1, 0, 0.2, 0, [0x2e86c1, 0xe74c3c, 0xf1c40f][(r() * 3) | 0]);
          P.to(B, dx, 0, dz, ry);
          deskSpots.push(V(dx, 0, dz + s * 1.35));
          deskFacing.push(s > 0 ? PI : 0);
        }
    B.add(SM, merge(screensB));
    SM.userData.noCast = true;
    // pendants over the desk rows (shade + bulb + cord)
    const pend = (x, z, col) => {
      B.put(T.metal, CYL(0.025, 0.025, H - 7.5, 5), x, 7.5 + (H - 7.5) / 2, z, 0, 0, 0, 0x222222);
      B.put(
        T.shade,
        new THREE.LatheGeometry(
          [
            [0.1, 0.55],
            [0.2, 0.5],
            [0.45, 0.27],
            [0.62, 0]
          ].map(([a, b]) => new THREE.Vector2(a, b)),
          22
        ),
        x,
        7.0,
        z,
        0,
        0,
        0,
        col
      );
      B.put(T.bulb, SPH(0.18, 12, 8), x, 7.02, z);
    };
    for (const dx of deskX) pend(dx, rowZ[0], 0x2f4a3e);
    for (const dx of [deskX[0], deskX[3]]) pend(dx, rowZ[1], 0x2f4a3e);
    for (const [x, z] of [
      [-6, -5.2],
      [6, -5.2],
      [-6, 1.6],
      [6, 1.6]
    ]) {
      const L = new THREE.PointLight(0xffc98a, 16, 15, 1.4);
      L.position.set(x, 6.6, z);
      g.add(L);
    }
    // --- mobile whiteboard (faces camera, near the desks) + wall whiteboard (left wall)
    const wbA = M(0xffffff, {map: whiteboardTex(0), roughness: 0.32});
    {
      const P = new Piece(),
        bw = 5.2,
        bh = 3.05;
      P.put(T.metal, RBOX(bw + 0.24, bh + 0.24, 0.14, 0.06), 0, 4.6, 0, 0, 0, 0, 0xc9cdd3);
      for (const sx of [-1, 1]) {
        P.put(T.metal, RBOX(0.14, 6.2, 0.14, 0.05), sx * (bw / 2 + 0.2), 3.1, 0, 0, 0, 0, 0x8c9198);
        P.put(T.metal, RBOX(0.14, 0.14, 1.6, 0.05), sx * (bw / 2 + 0.2), 0.3, 0, 0, 0, 0, 0x8c9198);
        for (const z of [-0.7, 0.7]) P.put(T.toy, SPH(0.12, 8, 6), sx * (bw / 2 + 0.2), 0.12, z, 0, 0, 0, 0x1b1c1f);
      }
      P.put(T.metal, RBOX(bw * 0.8, 0.08, 0.22, 0.03), 0, 3.0, 0.12, 0, 0, 0, 0xc9cdd3);
      for (let i = 0; i < 4; i++)
        P.put(
          T.toy,
          xf(CYL(0.04, 0.04, 0.4, 8), 0, 0, 0, 0, 0, PI / 2),
          -1 + i * 0.5,
          3.07,
          0.15,
          0,
          0,
          0,
          [0x1f4fbf, 0xd43a2f, 0x1b8a4a, 0x222222][i]
        );
      const wx = -13,
        wz = -3.8,
        wry = 0.5;
      P.to(B, wx, 0, wz, wry);
      const bm = mesh(PLANE(bw, bh), wbA, g, wx + Math.sin(wry) * 0.08, 4.6, wz + Math.cos(wry) * 0.08, wry, false);
      const bmBack = mesh(PLANE(bw, bh), M(0xf2f2ee), g, wx - Math.sin(wry) * 0.08, 4.6, wz - Math.cos(wry) * 0.08, wry + PI, false);
    }
    {
      B.put(T.metal, RBOX(0.12, 3.6, 7.2, 0.05), -hx + 0.07, 5.0, 3.6, 0, 0, 0, 0xc9cdd3);
      decal(g, 6.9, 3.35, M(0xffffff, {map: whiteboardTex(1), roughness: 0.32}), -hx + 0.15, 5.0, 3.6, PI / 2);
      B.put(T.metal, RBOX(0.25, 0.08, 5, 0.03), -hx + 0.2, 3.12, 3.6, 0, 0, 0, 0xc9cdd3);
    }
    // --- lounge: rug + beanbags + low table
    B.put(T.soft, RBOX(8, 0.05, 6.5, 0.02), -14.5, 0.025, 7.6, 0, 0, 0, 0xd8c3a0);
    B.put(T.soft, RBOX(7.2, 0.055, 5.7, 0.02), -14.5, 0.03, 7.6, 0, 0, 0, 0xe9dcc2);
    for (const [x, z, col, ry] of [
      [-16.3, 6.0, 0xf2b33d, 0.3],
      [-12.6, 5.6, 0xe8735a, -0.4],
      [-15.6, 9.6, 0x4fa3a5, 1.2],
      [-12.2, 9.4, 0x8e6cc7, -1]
    ]) {
      B.put(T.soft, xf(SPH(1.15, 22, 14), 0, 0, 0, 0, 0, 0, 1, 0.62, 1), x, 0.62, z, 0, 0, 0, col);
      B.put(
        T.soft,
        xf(SPH(0.85, 18, 10), 0, 0, 0, 0, 0, 0, 1, 0.7, 0.55),
        x - Math.sin(ry) * 0.6,
        1.15,
        z - Math.cos(ry) * 0.6,
        0,
        ry,
        0,
        col
      );
    }
    B.put(T.toy, CYL(1.0, 1.0, 0.14, 28), -14.3, 1.1, 7.6, 0, 0, 0, 0xf4efe6);
    B.put(T.toy, CYL(0.7, 0.8, 1.0, 20), -14.3, 0.5, 7.6, 0, 0, 0, 0xd9d2c4);
    B.put(T.toy, RBOX(0.7, 0.08, 0.5, 0.02), -14.1, 1.21, 7.4, 0, 0.4, 0, 0xc6c9ce); // laptop
    // --- kombucha fridge (left wall, facing +x)
    {
      const P = new Piece(),
        F_ = 0.9;
      P.put(T.toy, RBOX(2.6, 6.6, 1.8, 0.14), 0, 3.3, 0, 0, 0, 0, 0x2c6b66);
      P.put(T.strip, BOX(2.1, 5.0, 0.05), 0, 3.1, F_ + 0.01);
      const cols = [0xd99a3b, 0xe86d8f, 0x7cb342, 0x8e5cc7, 0xf2c94c];
      for (let s = 0; s < 4; s++) {
        const y = 1.0 + s * 1.2;
        P.put(T.metal, BOX(2.1, 0.05, 0.6), 0, y - 0.03, F_ + 0.3, 0, 0, 0, 0xdfe3e6);
        for (let b = 0; b < 6; b++) {
          const bx = -0.85 + b * 0.34,
            col = cols[(s + b) % cols.length];
          P.put(T.bottle, CYL(0.13, 0.13, 0.55, 10), bx, y + 0.28, F_ + 0.3, 0, 0, 0, col);
          P.put(T.bottle, CYL(0.05, 0.11, 0.2, 8), bx, y + 0.65, F_ + 0.3, 0, 0, 0, col);
          P.put(T.toy, CYL(0.06, 0.06, 0.06, 8), bx, y + 0.78, F_ + 0.3, 0, 0, 0, 0xf4efe6);
        }
      }
      for (const sx of [-1, 1]) P.put(T.toy, RBOX(0.2, 5.6, 0.7, 0.06), sx * 1.2, 3.1, F_ + 0.3, 0, 0, 0, 0x2c6b66);
      P.put(T.toy, RBOX(2.6, 0.3, 0.7, 0.06), 0, 0.45, F_ + 0.3, 0, 0, 0, 0x2c6b66);
      P.put(T.toy, RBOX(2.6, 0.5, 0.7, 0.06), 0, 5.95, F_ + 0.3, 0, 0, 0, 0x2c6b66);
      P.put(T.metal, RBOX(0.1, 2.2, 0.1, 0.04), 0.95, 3.3, F_ + 0.75, 0, 0, 0, 0xe2e5ea);
      const fx = -hx + 0.95,
        fz = 11.8;
      P.to(B, fx, 0, fz, PI / 2);
      mesh(PLANE(2.2, 5.2), T.glass, g, fx + F_ + 0.66, 3.1, fz, PI / 2, false).renderOrder = 3;
      decal(
        g,
        2.4,
        0.5,
        lit(
          labelTex('KOMBUCHA', {bg: '#2c6b66', fg: '#fff3d6', w: 768, h: 160, size: 110, fam: F.black, weight: 900, spacing: '6px'}),
          0.35
        ),
        fx + F_ + 0.66,
        5.95,
        fz,
        PI / 2
      );
    }
    // --- coffee bar (right side, front)
    {
      B.put(T.toy, RBOX(2.6, 3.0, 8.5, 0.1), hx - 1.5, 1.5, 7.4, 0, 0, 0, 0x34383e);
      B.put(T.wood, RBOX(2.9, 0.16, 8.8, 0.06), hx - 1.55, 3.08, 7.4);
      B.put(T.metal, RBOX(1.3, 1.1, 0.9, 0.12), hx - 1.4, 3.7, 5.0, 0, 0, 0, 0xc9ccd1);
      B.put(T.toy, RBOX(1.1, 0.25, 0.6, 0.06), hx - 1.4, 4.35, 5.0, 0, 0, 0, 0x2a2d32);
      for (let i = 0; i < 4; i++)
        B.put(
          T.toy,
          CYL(0.13, 0.11, 0.25, 12),
          hx - 1.9 + (i % 2) * 0.4,
          3.29,
          7.0 + i * 0.5,
          0,
          0,
          0,
          [0xffffff, 0xe8735a, 0xf2b33d, 0x4fa3a5][i]
        );
      B.put(T.toy, xf(SPH(0.6, 18, 8), 0, 0, 0, 0, 0, 0, 1, 0.4, 1), hx - 1.5, 3.3, 9.5, 0, 0, 0, 0xf4efe6);
      for (let i = 0; i < 6; i++)
        B.put(
          T.toy,
          SPH(0.17, 10, 8),
          hx - 1.6 + ((i % 3) - 1) * 0.3,
          3.5 + (i > 2 ? 0.15 : 0),
          9.5 + ((i % 2) - 0.5) * 0.3,
          0,
          0,
          0,
          [0xe74c3c, 0xf1c40f, 0x7cb342][i % 3]
        );
      for (const z of [5.2, 7.4, 9.6]) {
        B.put(T.toy, CYL(0.55, 0.55, 0.18, 18), hx - 3.6, 2.5, z, 0, 0, 0, 0xe8a23a);
        B.put(T.metal, CYL(0.07, 0.07, 2.4, 8), hx - 3.6, 1.2, z, 0, 0, 0, 0x2a2d32);
        B.put(T.metal, CYL(0.45, 0.45, 0.06, 16), hx - 3.6, 0.03, z, 0, 0, 0, 0x2a2d32);
      }
    }
    // --- plants
    plant(B, -hx + 1.3, -6.6, 1.5, seed + 1);
    plant(B, hx - 1.3, -6.4, 1.6, seed + 2);
    plant(B, hx - 1.3, 1.5, 1.3, seed + 3);
    plant(B, -hx + 1.3, -1.4, 1.2, seed + 4);
    plant(B, -10.8, 1.4, 1.0, seed + 5, {pot: 0xd9734a});
    plant(B, 10.8, -2.0, 1.1, seed + 6, {pot: 0x34383e});
    B.flush(g);
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      deskSpots,
      deskFacing,
      interviewSpot: V(icx, RT, icz),
      interviewSeats: [
        {pos: V(icx, 2.0, icz - 2.2), ry: 0, who: 'interviewer'},
        {pos: V(icx, 2.0, icz + 2.2), ry: PI, who: 'candidate'}
      ],
      signPos: V(0, SY, -hz + 0.35),
      whiteboardPos: V(-13, 4.6, -3.8),
      fridgePos: V(-hx + 1.6, 3.1, 11.8),
      loungePos: V(-14.5, 0, 7.6)
    };
    return g;
  }

  // ================================================================ KEVIN'S OFFICE
  function plaqueAtlas() {
    return once('plaques', () =>
      cv(1024, 840, c => {
        const P = [
          ['BEST PAPER', 'AWARDED TO', 'KEVIN', 'gold'],
          ['40,000', 'CITATIONS', 'and counting', 'cert'],
          ['OUTSTANDING', 'PAPER', 'AWARD', 'cert2'],
          ['h-index', '97', '', 'big']
        ];
        P.forEach(([a, b, d, kind], i) => {
          const x0 = (i % 2) * 512,
            y0 = ((i / 2) | 0) * 420,
            w = 512,
            h = 420;
          c.save();
          c.translate(x0, y0);
          c.textAlign = 'center';
          if (kind === 'gold' || kind === 'big') {
            c.fillStyle = '#2b1d14';
            c.fillRect(0, 0, w, h);
            const g = c.createLinearGradient(0, 30, w, h - 30);
            g.addColorStop(0, '#fbe08a');
            g.addColorStop(0.45, '#e7b23c');
            g.addColorStop(0.55, '#f7d470');
            g.addColorStop(1, '#c48a1e');
            c.fillStyle = g;
            rr(c, 34, 34, w - 68, h - 68, 18);
            c.fill();
            c.strokeStyle = '#8a5d12';
            c.lineWidth = 6;
            rr(c, 50, 50, w - 100, h - 100, 12);
            c.stroke();
            c.fillStyle = '#3a2508';
            if (kind === 'big') {
              fit(c, a, w / 2, 150, 400, 84, 800, F.serif);
              fit(c, b, w / 2, 320, 380, 190, 900, F.black);
            } else {
              font(c, 34, 700, F.serif);
              c.fillText(b, w / 2, 125);
              fit(c, a, w / 2, 215, 400, 84, 900, F.serif);
              spark(c, w / 2, 300, 34, '#3a2508', 9);
              font(c, 40, 700, F.serif);
              c.fillText(d, w / 2, 370);
            }
          } else {
            c.fillStyle = '#fbf6e8';
            c.fillRect(0, 0, w, h);
            c.strokeStyle = '#1f3d6b';
            c.lineWidth = 10;
            c.strokeRect(22, 22, w - 44, h - 44);
            c.lineWidth = 3;
            c.strokeRect(36, 36, w - 72, h - 72);
            c.fillStyle = '#1f3d6b';
            fit(c, a, w / 2, 145, 420, 96, 900, F.serif);
            fit(c, b, w / 2, 230, 420, 70, 800, F.serif);
            font(c, 34, 400, F.serif);
            c.fillStyle = '#333';
            c.fillText(d, w / 2, 290);
            goldStar(c, w / 2 + 150, 340, 42);
            c.fillStyle = '#c0392b';
            c.beginPath();
            c.moveTo(w / 2 + 130, 360);
            c.lineTo(w / 2 + 120, 405);
            c.lineTo(w / 2 + 145, 392);
            c.fill();
            c.strokeStyle = '#333';
            c.lineWidth = 3;
            c.beginPath();
            c.moveTo(90, 360);
            for (let k = 0; k < 9; k++) c.lineTo(100 + k * 18, 352 + (k % 2 ? 12 : -8));
            c.stroke();
          }
          c.restore();
        });
      })
    );
  }
  function makeKevinOffice() {
    const g = new THREE.Group();
    g.name = 'kevinOffice';
    const W = 16,
      D = 14,
      H = 11,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket(),
      r = rng(3);
    floor(g, W, D, TEX.parquet(), 3, 0xffffff, 0.42);
    shell(B, W, D, H, {wall: 0x2d4a40, back: 0x2d4a40, ceil: 0xf1ebdd, base: 0x3a2a1e});
    // rug
    decal(
      g,
      10,
      6.4,
      M(0xffffff, {
        map: cv(640, 420, (c, w, h) => {
          c.fillStyle = '#7a1f22';
          c.fillRect(0, 0, w, h);
          c.strokeStyle = '#d9a843';
          c.lineWidth = 14;
          c.strokeRect(22, 22, w - 44, h - 44);
          c.lineWidth = 4;
          c.strokeRect(44, 44, w - 88, h - 88);
          c.fillStyle = '#d9a843';
          c.beginPath();
          c.ellipse(w / 2, h / 2, 120, 80, 0, 0, 7);
          c.fill();
          c.fillStyle = '#5a1418';
          c.beginPath();
          c.ellipse(w / 2, h / 2, 96, 60, 0, 0, 7);
          c.fill();
          c.fillStyle = '#d9a843';
          for (const [x, y] of [
            [80, 80],
            [w - 80, 80],
            [80, h - 80],
            [w - 80, h - 80]
          ]) {
            c.beginPath();
            c.arc(x, y, 18, 0, 7);
            c.fill();
          }
        }),
        roughness: 0.9
      }),
      0,
      0.015,
      -1.2,
      0,
      -PI / 2
    ).receiveShadow = true;
    // wainscot (all three walls) + chair rail + crown
    for (const [w, x, z, ry] of [
      [W, 0, -hz + 0.08, 0],
      [D, -hx + 0.08, 0, PI / 2],
      [D, hx - 0.08, 0, -PI / 2]
    ]) {
      B.put(T.walnut, BOX(w, 3.4, 0.16), x, 1.7, z, 0, ry);
      B.put(T.gold, BOX(w, 0.12, 0.26), x, 3.42, z, 0, ry, 0, 0xc99a3a);
      B.put(T.walnut, BOX(w, 0.4, 0.3), x, H - 0.2, z, 0, ry);
      const n = Math.round(w / 2.2);
      for (let i = 0; i < n; i++) {
        const t = -w / 2 + ((i + 0.5) * w) / n;
        const geo = RBOX(w / n - 0.5, 2.2, 0.1, 0.05);
        xf(geo, t, 1.85, 0.08);
        xf(geo, 0, 0, 0, 0, ry);
        xf(geo, x, 0, z);
        B.add(T.walnut, geo);
      }
    }
    // plaque wall (2 columns flanking the chair)
    const PA = M(0xffffff, {map: plaqueAtlas(), roughness: 0.35, metalness: 0.1}),
      plaques = [];
    const spots = [
      [-5.1, 7.6],
      [5.1, 7.6],
      [-5.1, 4.95],
      [5.1, 4.95]
    ];
    spots.forEach(([x, y], i) => {
      B.put(T.walnut, RBOX(2.9, 2.45, 0.16, 0.05), x, y, -hz + 0.1);
      const geo = uvRect(PLANE(2.6, 2.13), (i % 2) * 0.5, 1 - (((i / 2) | 0) + 1) * 0.5, (i % 2) * 0.5 + 0.5, 1 - ((i / 2) | 0) * 0.5);
      xf(geo, x, y, -hz + 0.19);
      plaques.push(geo);
      B.put(T.gold, CYL(0.05, 0.05, 1.4, 8), x, y + 1.42, -hz + 0.32, 0, 0, PI / 2, 0xd9a843);
      B.put(T.strip, BOX(1.2, 0.03, 0.06), x, y + 1.36, -hz + 0.32);
    });
    B.add(PA, merge(plaques));
    // credenzas with trophies
    for (const sx of [-1, 1]) {
      const cx = sx * 5.1;
      B.put(T.walnut, RBOX(4.3, 2.2, 1.1, 0.08), cx, 1.1, -hz + 0.7);
      B.put(T.gold, BOX(4.3, 0.06, 0.02), cx, 1.6, -hz + 1.26, 0, 0, 0, 0xc99a3a);
      for (const dx of [-1.2, 1.2]) B.put(T.gold, CYL(0.06, 0.06, 0.3, 8), cx + dx, 1.1, -hz + 1.28, PI / 2, 0, 0, 0xd9a843);
      trophy(B, cx - 1.3, 2.2 + 0.3 * 0.9, -hz + 0.7, 0.7);
      trophy(B, cx, 2.2 + 0.3 * 1.0, -hz + 0.7, 1.0, 0xf6cf55);
      trophy(B, cx + 1.3, 2.2 + 0.3 * 0.75, -hz + 0.7, 0.75, 0xd8dde3);
    }
    // giant executive chair
    const chZ = -4.0;
    {
      const LM = M(0xffffff, {map: TEX.leather(), roughness: 0.48}),
        C = new THREE.Group();
      C.position.set(0, 0, chZ);
      g.add(C);
      const LB = new Bucket(),
        chrome = 0xc7ccd3;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2 + 0.3;
        LB.put(T.metal, RBOX(2.0, 0.28, 0.5, 0.12), Math.cos(a) * 1.0, 0.5, Math.sin(a) * 1.0, 0, -a, 0, chrome);
        LB.put(T.toy, SPH(0.3, 12, 8), Math.cos(a) * 1.95, 0.3, Math.sin(a) * 1.95, 0, 0, 0, 0x1b1c1f);
      }
      LB.put(T.metal, CYL(0.32, 0.38, 1.6, 14), 0, 1.35, 0, 0, 0, 0, chrome);
      LB.put(T.metal, RBOX(2.2, 0.3, 2.2, 0.1), 0, 2.15, 0, 0, 0, 0, 0x2a2d32);
      LB.put(LM, RBOX(4.4, 1.0, 3.9, 0.45, 3), 0, 2.75, 0);
      LB.put(LM, RBOX(4.4, 6.1, 1.1, 0.5, 3), 0, 6.15, -1.75, -0.1);
      LB.put(LM, RBOX(3.6, 1.0, 0.5, 0.25, 3), 0, 8.55, -1.38, -0.1);
      for (const sx of [-1, 1]) {
        LB.put(LM, RBOX(0.9, 0.9, 3.6, 0.4, 3), sx * 2.45, 4.0, 0.05);
        LB.put(T.metal, RBOX(0.4, 1.0, 0.4, 0.1), sx * 2.45, 3.2, 0.9, 0, 0, 0, chrome);
      }
      // gaming booster seat on top
      const BS = 0xd8262f,
        BK = 0x18191d,
        WH = 0xf4f4f4,
        by = 3.25;
      LB.put(T.toy, RBOX(2.0, 0.55, 1.9, 0.2), 0, by + 0.27, 0.25, 0, 0, 0, BK);
      LB.put(T.toy, RBOX(1.5, 0.18, 1.6, 0.08), 0, by + 0.62, 0.3, 0, 0, 0, BS);
      for (const sx of [-1, 1]) LB.put(T.toy, RBOX(0.3, 0.4, 1.7, 0.12), sx * 0.85, by + 0.7, 0.3, 0, 0, sx * 0.15, BK);
      LB.put(T.toy, RBOX(1.8, 2.6, 0.4, 0.18), 0, by + 1.95, -0.6, -0.08, 0, 0, BS);
      for (const sx of [-1, 1]) {
        LB.put(T.toy, RBOX(0.36, 2.4, 0.6, 0.14), sx * 0.82, by + 1.85, -0.48, -0.08, sx * -0.35, 0, BK);
        LB.put(T.toy, BOX(0.12, 2.5, 0.05), sx * 0.38, by + 1.95, -0.38, -0.08, 0, 0, WH);
      }
      LB.put(T.toy, RBOX(0.9, 0.5, 0.28, 0.14), 0, by + 2.85, -0.33, -0.08, 0, 0, BK);
      LB.put(T.toy, RBOX(0.7, 0.32, 0.1, 0.08), 0, by + 2.85, -0.18, -0.08, 0, 0, WH);
      LB.flush(C);
    }
    // desk
    const dZ = -0.6,
      DH = 2.85;
    B.put(T.walnut, RBOX(8.0, 0.28, 3.0, 0.1), 0, DH - 0.14, dZ);
    B.put(T.gold, BOX(8.0, 0.08, 0.04), 0, DH - 0.22, dZ + 1.51, 0, 0, 0, 0xc99a3a);
    for (const sx of [-1, 1]) {
      B.put(T.walnut, RBOX(2.3, DH - 0.28, 2.7, 0.08), sx * 2.75, (DH - 0.28) / 2, dZ);
      for (let k = 0; k < 3; k++) {
        B.put(T.walnut, RBOX(1.9, 0.7, 0.08, 0.04), sx * 2.75, 0.55 + k * 0.8, dZ + 1.36);
        B.put(T.gold, xf(CYL(0.04, 0.04, 0.5, 8), 0, 0, 0, 0, 0, PI / 2), sx * 2.75, 0.55 + k * 0.8, dZ + 1.44, 0, 0, 0, 0xd9a843);
      }
    }
    B.put(T.walnut, RBOX(3.3, 2.0, 0.12, 0.04), 0, 1.5, dZ + 0.9);
    // desk props: nameplate, juice box, crayon cup, laptop, papers, trophy
    B.put(T.toy, xf(new THREE.CylinderGeometry(0.22, 0.22, 2.1, 3), 0, 0, 0, 0, 0, PI / 2), 0, DH + 0.14, dZ + 1.0, PI / 6, 0, 0, 0x16171a);
    decal(
      g,
      1.95,
      0.3,
      M(0xffffff, {
        map: labelTex('CHIEF SCIENTIST', {
          bg: '#16171a',
          fg: '#e9bf55',
          w: 900,
          h: 140,
          size: 84,
          fam: F.serif,
          weight: 700,
          spacing: '6px'
        }),
        roughness: 0.3,
        metalness: 0.2
      }),
      0,
      DH + 0.18,
      dZ + 1.13,
      0,
      -PI / 6
    );
    B.put(T.toy, RBOX(0.36, 0.52, 0.24, 0.04), 2.2, DH + 0.26, dZ + 0.2, 0, -0.3, 0, 0xf28c28);
    B.put(T.toy, RBOX(0.3, 0.2, 0.02, 0.02), 2.22, DH + 0.3, dZ + 0.33, 0, -0.3, 0, 0x7cc142);
    B.put(T.toy, CYL(0.02, 0.02, 0.45, 6), 2.25, DH + 0.62, dZ + 0.15, 0, 0, 0.25, 0xffffff);
    B.put(T.toy, CYL(0.2, 0.18, 0.45, 14), -2.5, DH + 0.22, dZ + 0.1, 0, 0, 0, 0x2e86c1);
    for (let i = 0; i < 6; i++)
      B.put(
        T.toy,
        CYL(0.04, 0.04, 0.6, 6),
        -2.5 + Math.cos(i) * 0.1,
        DH + 0.55,
        dZ + 0.1 + Math.sin(i) * 0.1,
        ((i % 3) - 1) * 0.2,
        0,
        ((i % 2) - 0.5) * 0.3,
        [0xe74c3c, 0xf1c40f, 0x27ae60, 0x2e86c1, 0x8e44ad, 0xe67e22][i]
      );
    B.put(T.metal, RBOX(1.5, 0.06, 1.0, 0.03), 0.6, DH + 0.03, dZ - 0.5, 0, 0, 0, 0xc8ccd2);
    B.put(T.metal, RBOX(1.5, 1.0, 0.05, 0.03), 0.6, DH + 0.5, dZ - 0.02, 0.25, 0, 0, 0xc8ccd2);
    B.put(T.soft, BOX(0.85, 0.18, 1.1), -1.2, DH + 0.09, dZ - 0.3, 0, 0.15, 0, 0xfafafa);
    trophy(B, 3.3, DH + 0.3 * 0.55, dZ - 0.4, 0.55);
    // bookcase (left wall)
    {
      B.put(T.walnut, BOX(0.15, 8.4, 5.6), -hx + 0.2, 4.2, 0.2);
      for (const sz of [-1, 1]) B.put(T.walnut, RBOX(1.25, 8.4, 0.18, 0.05), -hx + 0.7, 4.2, 0.2 + sz * 2.75);
      B.put(T.walnut, RBOX(1.3, 0.3, 5.8, 0.06), -hx + 0.7, 8.45, 0.2);
      for (let k = 0; k < 6; k++) {
        const y = 0.5 + k * 1.35;
        B.put(T.walnut, BOX(1.1, 0.1, 5.4), -hx + 0.65, y, 0.2);
        books(B, -2.5, 2.9, y + 0.05, 0, 0.8, 30 + k, PI / 2, -hx + 0.65, 0.2);
      }
    }
    // right wall window with curtains + city view
    {
      decal(g, 6, 5.6, basic(TEX.cityView(900, 840, 8)), hx - 0.14, 6.0, -0.6, -PI / 2);
      B.put(T.toy, RBOX(0.3, 6.0, 0.3, 0.06), hx - 0.2, 6.0, -0.6 - 3.1, 0, 0, 0, 0xf1ebdd);
      B.put(T.toy, RBOX(0.3, 6.0, 0.3, 0.06), hx - 0.2, 6.0, -0.6 + 3.1, 0, 0, 0, 0xf1ebdd);
      B.put(T.toy, RBOX(0.3, 0.3, 6.5, 0.06), hx - 0.2, 9.05, -0.6, 0, 0, 0, 0xf1ebdd);
      B.put(T.toy, RBOX(0.5, 0.25, 6.5, 0.06), hx - 0.25, 3.0, -0.6, 0, 0, 0, 0xf1ebdd);
      B.put(T.toy, BOX(0.12, 5.6, 0.12), hx - 0.15, 6.0, -0.6, 0, 0, 0, 0xf1ebdd);
      for (const sz of [-1, 1])
        for (let k = 0; k < 3; k++) B.put(T.soft, CYL(0.3, 0.38, 7.6, 10), hx - 0.6, 5.9, -0.6 + sz * (3.4 + k * 0.45), 0, 0, 0, 0xc59a3a);
      B.put(T.gold, xf(CYL(0.06, 0.06, 9, 8), 0, 0, 0, PI / 2), hx - 0.6, 9.75, -0.6, 0, 0, 0, 0xd9a843);
    }
    plant(B, hx - 1.4, 5.4, 1.3, 44, {pot: 0x22262a});
    // globe on a stand (front-left)
    B.put(T.toy, SPH(0.75, 20, 14), -hx + 2.3, 3.4, 4.6, 0, 0, 0.4, 0x3b7fbf);
    B.put(T.gold, new THREE.TorusGeometry(0.85, 0.05, 6, 28), -hx + 2.3, 3.4, 4.6, 0, 0.6, 0.4, 0xd9a843);
    B.put(T.walnut, CYL(0.08, 0.12, 2.6, 8), -hx + 2.3, 1.3, 4.6);
    B.put(T.walnut, CYL(0.6, 0.7, 0.12, 16), -hx + 2.3, 0.06, 4.6);
    // recessed ceiling lights
    for (const [x, z] of [
      [-4, -3],
      [4, -3],
      [-4, 3],
      [4, 3],
      [0, 0]
    ])
      B.put(T.strip, CYL(0.45, 0.45, 0.05, 18), x, H - 0.02, z);
    for (const [x, z, I] of [
      [-3, 1, 14],
      [3, 1, 14],
      [0, -3, 10]
    ]) {
      const L = new THREE.PointLight(0xffd29a, I, 13, 1.4);
      L.position.set(x, 8.5, z);
      g.add(L);
    }
    B.flush(g);
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      chairSeat: V(0, 3.97, chZ + 0.35),
      chairFacing: 0,
      chairPos: V(0, 0, chZ),
      plaqueWall: V(0, 6.3, -hz + 0.2),
      deskTop: V(0, DH, dZ),
      nameplate: V(0, DH + 0.18, dZ + 1.13)
    };
    return g;
  }

  // ================================================================ QUANT ROOM
  function boardCanvas(text) {
    return cv(1024, 600, (c, w, h) => {
      const r = rng(91);
      c.fillStyle = '#fbfbf8';
      c.fillRect(0, 0, w, h);
      blobs(c, w, h, r, 8, 'rgba(110,120,140,A)', 0.07, 140);
      const lines = String(text).split('\n');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#1d2a6b';
      let size = Math.min(230, ((h - 80) / lines.length) * 0.85);
      font(c, size, 700, F.hand);
      while (size > 20 && lines.some(l => c.measureText(l).width > w - 90)) {
        size -= 4;
        font(c, size, 700, F.hand);
      }
      lines.forEach((l, i) => {
        c.fillStyle = /-\$|−/.test(l) ? '#c62f2f' : '#1d2a6b';
        c.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.1);
      });
      if (lines.length === 1) {
        c.strokeStyle = /-\$/.test(text) ? '#c62f2f' : '#1d2a6b';
        c.lineWidth = 9;
        c.lineCap = 'round';
        const tw = c.measureText(lines[0]).width;
        c.beginPath();
        c.moveTo(w / 2 - tw / 2, h / 2 + size * 0.55);
        c.lineTo(w / 2 + tw / 2, h / 2 + size * 0.5);
        c.stroke();
      }
    });
  }
  function makeQuantRoom() {
    const g = new THREE.Group();
    g.name = 'quantRoom';
    const W = 12,
      D = 12,
      H = 10,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket();
    floor(g, W, D, TEX.concrete(), 4, 0x8e8c88, 0.45);
    // cinder block walls (textured), dark ceiling
    const blk = M(0xffffff, {map: TEX.blocks(), roughness: 0.9});
    blk.userData.noCast = true;
    B.add(blk, scaleUV(xf(BOX(W + 0.8, H, 0.4), 0, H / 2, -hz - 0.2), W / 6.4, H / 6.4));
    for (const sx of [-1, 1]) B.add(blk, scaleUV(xf(BOX(0.4, H, D), sx * (hx + 0.2), H / 2, 0), D / 6.4, H / 6.4));
    B.put(T.ceil, BOX(W + 0.8, 0.4, D), 0, H + 0.2, 0, 0, 0, 0, 0x4a4d52);
    for (const [w, x, z, ry] of [
      [W, 0, -hz + 0.05, 0],
      [D, -hx + 0.05, 0, PI / 2],
      [D, hx - 0.05, 0, PI / 2]
    ])
      B.put(T.toy, BOX(w, 0.4, 0.1), x, 0.2, z, 0, ry, 0, 0x3a3c40);
    // metal table (bolted) + cuff loop
    const tz = -0.6,
      TH = 3.2;
    B.put(T.metal, RBOX(4.4, 0.14, 2.5, 0.05), 0, TH - 0.07, tz, 0, 0, 0, 0xa9aeb5);
    B.put(T.metal, RBOX(4.2, 0.16, 2.3, 0.04), 0, TH - 0.2, tz, 0, 0, 0, 0x7d828a);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        B.put(T.metal, RBOX(0.18, TH - 0.2, 0.18, 0.05), sx * 1.95, (TH - 0.2) / 2, tz + sz * 1.0, 0, 0, 0, 0x6d7279);
        B.put(T.metal, CYL(0.2, 0.2, 0.05, 10), sx * 1.95, 0.025, tz + sz * 1.0, 0, 0, 0, 0x6d7279);
      }
    B.put(T.metal, new THREE.TorusGeometry(0.13, 0.035, 6, 16), 0, TH + 0.1, tz, 0, 0, 0, 0xc8ccd2);
    // a paper + pen on the table
    B.put(T.soft, BOX(0.8, 0.02, 1.05), -0.9, TH + 0.01, tz + 0.2, 0, 0.2, 0, 0xfafafa);
    B.put(T.toy, xf(CYL(0.03, 0.03, 0.6, 6), 0, 0, 0, 0, 0, PI / 2), -0.3, TH + 0.04, tz + 0.45, 0, 0.5, 0, 0x1f4fbf);
    // two metal chairs facing each other across x
    const chair = new Piece(),
      SH = 2.0;
    chair.put(T.metal, RBOX(1.5, 0.14, 1.4, 0.05), 0, SH - 0.07, 0, 0, 0, 0, 0x8d939b);
    chair.put(T.metal, RBOX(1.5, 1.4, 0.1, 0.05), 0, SH + 0.9, -0.7, -0.08, 0, 0, 0x8d939b);
    for (const sx of [-1, 1]) {
      chair.put(T.metal, RBOX(0.1, SH + 1.6, 0.1, 0.03), sx * 0.68, (SH + 1.6) / 2, -0.68, -0.04, 0, 0, 0x5d6269);
      chair.put(T.metal, RBOX(0.1, SH, 0.1, 0.03), sx * 0.68, SH / 2, 0.62, 0, 0, 0, 0x5d6269);
    }
    const cA = V(-2.75, SH, tz),
      cB = V(2.75, SH, tz);
    chair.to(B, cA.x, 0, cA.z, PI / 2);
    chair.to(B, cB.x, 0, cB.z, -PI / 2);
    // hanging lamp (pivot at ceiling: swing with userData.lamp.rotation.z / .x)
    const lamp = new THREE.Group();
    lamp.position.set(0, H, tz);
    g.add(lamp);
    const LB = new Bucket(),
      LH = 3.1;
    LB.put(T.metal, CYL(0.03, 0.03, LH, 5), 0, -LH / 2, 0, 0, 0, 0, 0x1a1a1a);
    LB.put(
      T.shade,
      new THREE.LatheGeometry(
        [
          [0.12, 0.5],
          [0.2, 0.44],
          [0.6, 0.16],
          [0.95, 0]
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        26
      ),
      0,
      -LH - 0.5,
      0,
      0,
      0,
      0,
      0x2f4a3a
    );
    LB.put(T.bulb, SPH(0.22, 12, 8), 0, -LH - 0.45, 0);
    LB.flush(lamp);
    const spot = new THREE.SpotLight(0xffe2b0, 45, 14, 0.62, 0.55, 2);
    spot.position.set(0, -LH - 0.4, 0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.bias = -0.0005;
    spot.shadow.normalBias = 0.02;
    const tgt = new THREE.Object3D();
    tgt.position.set(0, -H + TH, 0);
    lamp.add(spot, tgt);
    spot.target = tgt;
    const fill = new THREE.PointLight(0xbcc8d8, 3, 14, 1.2);
    fill.position.set(0, 6, 3);
    g.add(fill);
    // whiteboard on back wall (setBoard)
    const bw = 6,
      bh = 3.4,
      by = 5.3;
    B.put(T.metal, RBOX(bw + 0.24, bh + 0.24, 0.14, 0.06), 0, by, -hz + 0.07, 0, 0, 0, 0xc4c8ce);
    B.put(T.metal, RBOX(bw * 0.7, 0.08, 0.25, 0.03), 0, by - bh / 2 - 0.16, -hz + 0.2, 0, 0, 0, 0xc4c8ce);
    B.put(T.toy, xf(CYL(0.045, 0.045, 0.45, 8), 0, 0, 0, 0, 0, PI / 2), -0.9, by - bh / 2 - 0.08, -hz + 0.22, 0, 0, 0, 0x1d2a6b);
    B.put(T.toy, xf(CYL(0.045, 0.045, 0.45, 8), 0, 0, 0, 0, 0, PI / 2), -0.3, by - bh / 2 - 0.08, -hz + 0.22, 0, 0, 0, 0xc62f2f);
    const boardCache = new Map(),
      boardMat = M(0xffffff, {roughness: 0.3});
    const board = decal(g, bw, bh, boardMat, 0, by, -hz + 0.15);
    const setBoard = text => {
      let t = boardCache.get(text);
      if (!t) {
        t = boardCanvas(text);
        boardCache.set(text, t);
      }
      boardMat.map = t;
      boardMat.needsUpdate = true;
    };
    setBoard('EV = -$40');
    // one-way mirror (left wall)
    B.put(T.metal, RBOX(0.16, 3.2, 5.6, 0.06), -hx + 0.08, 5.2, -0.5, 0, 0, 0, 0x3d4046);
    mesh(PLANE(5.2, 2.8), M(0x1d232b, {roughness: 0.06, metalness: 0.85}), g, -hx + 0.18, 5.2, -0.5, PI / 2, false);
    // steel door (right wall) with lit wire-glass window
    B.put(T.metal, RBOX(0.2, 7.2, 3.4, 0.06), hx - 0.1, 3.6, 2.6, 0, 0, 0, 0x55606b);
    B.put(T.metal, RBOX(0.18, 7.0, 3.2, 0.05), hx - 0.14, 3.55, 2.6, 0, 0, 0, 0x6f7c88);
    decal(
      g,
      0.9,
      1.4,
      basic(
        cv(90, 140, (c, w, h) => {
          c.fillStyle = '#e8eef2';
          c.fillRect(0, 0, w, h);
          c.strokeStyle = 'rgba(80,90,100,.5)';
          c.lineWidth = 1;
          for (let i = -h; i < w + h; i += 12) {
            c.beginPath();
            c.moveTo(i, 0);
            c.lineTo(i + h, h);
            c.stroke();
            c.beginPath();
            c.moveTo(i + h, 0);
            c.lineTo(i, h);
            c.stroke();
          }
        })
      ),
      hx - 0.25,
      5.4,
      2.2,
      -PI / 2
    );
    B.put(T.metal, xf(CYL(0.06, 0.06, 0.5, 8), 0, 0, 0, PI / 2), hx - 0.35, 3.4, 3.7, 0, 0, 0, 0xc8ccd2);
    // corner camera with red LED
    B.put(T.toy, RBOX(0.5, 0.4, 0.8, 0.1), hx - 0.7, H - 0.9, -hz + 0.7, 0.35, -0.75, 0, 0xe6e7ea);
    B.put(T.toy, RBOX(0.1, 0.5, 0.1, 0.03), hx - 0.5, H - 0.4, -hz + 0.5, 0, 0, 0, 0xe6e7ea);
    B.put(M(0xff2020, {emissive: 0xff1010, emissiveIntensity: 3}), SPH(0.06, 8, 6), hx - 0.95, H - 0.78, -hz + 0.98);
    // vent + floor drain
    B.put(T.metal, RBOX(1.6, 0.8, 0.08, 0.04), 3.6, H - 1.2, -hz + 0.04, 0, 0, 0, 0x9aa0a8);
    for (let k = 0; k < 5; k++) B.put(T.toy, BOX(1.4, 0.05, 0.05), 3.6, H - 1.5 + k * 0.15, -hz + 0.1, 0, 0, 0, 0x2a2c30);
    B.put(T.metal, CYL(0.35, 0.35, 0.02, 18), 1.6, 0.01, 2.6, 0, 0, 0, 0x55595f);
    B.flush(g);
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      chairA: cA,
      chairAFacing: PI / 2,
      chairB: cB,
      chairBFacing: -PI / 2,
      tableTop: V(0, TH, tz),
      boardPos: V(0, by, -hz + 0.15),
      setBoard,
      lamp,
      spot,
      board
    };
    return g;
  }

  // ================================================================ COIN
  function coinFace(kind) {
    return once('coin' + kind, () =>
      cv(512, 512, (c, w, h) => {
        const cx = w / 2,
          cy = h / 2,
          R = 250;
        const g = c.createRadialGradient(cx - 80, cy - 90, 20, cx, cy, R);
        g.addColorStop(0, '#fff1a8');
        g.addColorStop(0.45, '#f3c446');
        g.addColorStop(1, '#c58a17');
        c.fillStyle = '#c58a17';
        c.fillRect(0, 0, w, h);
        c.fillStyle = g;
        c.beginPath();
        c.arc(cx, cy, R, 0, 7);
        c.fill();
        c.lineWidth = 14;
        c.strokeStyle = '#a8740f';
        c.beginPath();
        c.arc(cx, cy, R - 30, 0, 7);
        c.stroke();
        c.lineWidth = 5;
        c.strokeStyle = '#fff0a0';
        c.beginPath();
        c.arc(cx, cy, R - 40, 0, 7);
        c.stroke();
        // bead ring
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * PI * 2;
          c.fillStyle = '#e3ad2c';
          c.beginPath();
          c.arc(cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14), 6, 0, 7);
          c.fill();
        }
        const emb = draw => {
          c.save();
          c.translate(5, 6);
          c.fillStyle = c.strokeStyle = '#8f5f0a';
          draw();
          c.restore();
          c.save();
          c.translate(-3, -3);
          c.fillStyle = c.strokeStyle = '#fff6c2';
          draw();
          c.restore();
          c.fillStyle = c.strokeStyle = '#e8b230';
          draw();
        };
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        if (kind === 'heads') {
          emb(() => {
            font(c, 250, 900, F.black);
            c.fillText('$1', cx, cy + 10);
          });
          emb(() => {
            font(c, 34, 900, F.sans);
            c.fillText('IN EV WE TRUST', cx, cy - 150);
            c.fillText('★  2026  ★', cx, cy + 160);
          });
        } else {
          emb(() => {
            c.lineWidth = 14;
            c.lineJoin = 'round';
            rr(c, cx - 95, cy - 110, 190, 180, 30);
            c.fill();
          });
          c.fillStyle = '#8f5f0a';
          c.beginPath();
          c.arc(cx - 40, cy - 40, 14, 0, 7);
          c.arc(cx + 40, cy - 40, 14, 0, 7);
          c.fill();
          c.strokeStyle = '#8f5f0a';
          c.lineWidth = 12;
          c.lineCap = 'round';
          c.beginPath();
          c.arc(cx, cy + 0, 46, 0.2 * PI, 0.8 * PI);
          c.stroke();
          emb(() => {
            c.fillRect(cx - 120, cy + 80, 240, 60);
          });
          emb(() => {
            font(c, 40, 900, F.sans);
            c.fillText('HEADS', cx, cy - 160);
          });
        }
      })
    );
  }
  function makeCoin() {
    const g = new THREE.Group();
    g.name = 'coin';
    const R = 0.3,
      TH = 0.05;
    const edge = cv(
      256,
      32,
      (c, w, h) => {
        c.fillStyle = '#d9a12a';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#9c6c10';
        for (let x = 0; x < w; x += 4) c.fillRect(x, 0, 2, h);
      },
      true
    );
    edge.repeat.set(8, 1);
    const heads = coinFace('heads'),
      tails = coinFace('tails');
    const gm = map =>
      M(0xffffff, {
        map,
        bumpMap: map,
        bumpScale: 2,
        roughness: 0.32,
        metalness: 0.3,
        emissive: 0xffd76a,
        emissiveMap: map,
        emissiveIntensity: 0.22
      });
    const spin = new THREE.Group();
    spin.position.y = R;
    g.add(spin);
    const coin = new THREE.Group();
    spin.add(coin);
    const rim = new THREE.Mesh(
      xf(new THREE.CylinderGeometry(R, R, TH, 48, 1, true), 0, 0, 0, PI / 2),
      M(0xf0bf45, {map: edge, roughness: 0.3, metalness: 0.3, emissive: 0x6a4a00, emissiveIntensity: 0.3})
    );
    const front = new THREE.Mesh(new THREE.CircleGeometry(R, 48), gm(heads));
    front.position.z = TH / 2;
    const back = new THREE.Mesh(new THREE.CircleGeometry(R, 48), gm(tails));
    back.position.z = -TH / 2;
    back.rotation.y = PI;
    for (const m of [rim, front, back]) {
      m.castShadow = m.receiveShadow = true;
      coin.add(m);
    }
    // flip(t): t∈[0,1]. t=0: lying flat "$1"-side up at the hand (centre y=R); rises to `height` at t=.5;
    // t=1: back at y=R, upright with the "$1" face toward +z (camera). Deterministic, no randomness.
    const flip = (t, {height = 2.2, turns = 5} = {}) => {
      t = Math.max(0, Math.min(1, t));
      spin.position.y = R + height * 4 * t * (1 - t);
      spin.rotation.set(-PI / 2 + t * (turns * 2 * PI + PI / 2), Math.sin(t * PI) * 0.35, 0);
    };
    const rest = () => {
      spin.position.y = R;
      spin.rotation.set(0, 0, 0);
    }; // upright, "$1" toward +z
    g.userData = {flip, rest, spin, coin, radius: R, center: V(0, R, 0)};
    return g;
  }

  // ================================================================ HOME OFFICE
  function tcChartTex() {
    return once('tcChart', () =>
      cv(1024, 640, (c, w, h) => {
        c.fillStyle = '#0f1419';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#ffffff';
        font(c, 120, 900, F.black);
        c.textBaseline = 'alphabetic';
        c.fillText('TC', 40, 130);
        c.fillStyle = '#ff4d4d';
        font(c, 76, 900, F.sans);
        c.fillText('▼ 97.3%', 250, 120);
        c.fillStyle = 'rgba(255,255,255,.55)';
        font(c, 34, 600, F.sans);
        c.fillText('TOTAL COMP · 1Y', 44, 180);
        c.strokeStyle = 'rgba(255,255,255,.08)';
        c.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
          c.beginPath();
          c.moveTo(40, 220 + i * 90);
          c.lineTo(w - 30, 220 + i * 90);
          c.stroke();
        }
        const r = rng(5),
          pts = [];
        let y = 240;
        for (let x = 40; x <= w - 30; x += 14) {
          y += (x < 220 ? -2 : 7.5) + (r() - 0.5) * 26;
          if (x > 600 && x < 640) y += 40;
          pts.push([x, Math.min(Math.max(y, 230), 600)]);
        }
        const gr = c.createLinearGradient(0, 220, 0, 620);
        gr.addColorStop(0, 'rgba(255,77,77,.45)');
        gr.addColorStop(1, 'rgba(255,77,77,0)');
        c.fillStyle = gr;
        c.beginPath();
        c.moveTo(40, 620);
        for (const [x, yy] of pts) c.lineTo(x, yy);
        c.lineTo(w - 30, 620);
        c.fill();
        c.strokeStyle = '#ff4d4d';
        c.lineWidth = 9;
        c.lineJoin = 'round';
        c.beginPath();
        for (const [x, yy] of pts) c.lineTo(x, yy);
        c.stroke();
        const [lx, ly] = pts[pts.length - 1];
        c.fillStyle = '#ff4d4d';
        c.beginPath();
        c.arc(lx, ly, 14, 0, 7);
        c.fill();
      })
    );
  }
  function makeHomeOffice() {
    const g = new THREE.Group();
    g.name = 'homeOffice';
    const W = 12,
      D = 12,
      H = 9,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket();
    floor(g, W, D, TEX.planks(), 4, 0xffffff, 0.5);
    shell(B, W, D, H, {wall: 0xe8d9bf, back: 0xe8d9bf, ceil: 0xf6f2ea, base: 0xf4efe6});
    B.put(T.toy, BOX(W, 0.14, 0.12), 0, 3.0, -hz + 0.06, 0, 0, 0, 0xf4efe6);
    B.put(T.toy, BOX(0.12, 0.14, D), -hx + 0.06, 3.0, 0, 0, 0, 0, 0xf4efe6);
    B.put(T.soft, CYL(2.6, 2.6, 0.04, 40), 0.8, 0.02, -1.8, 0, 0, 0, 0x4f6d8f);
    B.put(T.soft, CYL(2.2, 2.2, 0.045, 40), 0.8, 0.025, -1.8, 0, 0, 0, 0x6b8cb0);
    // window (back wall) with daylight
    const wx = 2.2,
      wy = 6.2,
      ww = 4.2,
      wh = 3.4;
    decal(
      g,
      ww,
      wh,
      basic(
        cv(840, 720, (c, w, h) => {
          const gr = c.createLinearGradient(0, 0, 0, h);
          gr.addColorStop(0, '#79b8ef');
          gr.addColorStop(0.75, '#d6ecfb');
          gr.addColorStop(1, '#eef7fc');
          c.fillStyle = gr;
          c.fillRect(0, 0, w, h);
          c.fillStyle = 'rgba(255,255,255,.9)';
          for (const [x, y, s] of [
            [200, 150, 60],
            [620, 110, 45]
          ])
            for (let k = 0; k < 4; k++) {
              c.beginPath();
              c.arc(x + k * s * 0.5, y + (k % 2) * 12, s * (0.5 + (k % 2) * 0.15), 0, 7);
              c.fill();
            }
          c.fillStyle = '#c96f4a';
          c.beginPath();
          c.moveTo(380, 470);
          c.lineTo(560, 360);
          c.lineTo(740, 470);
          c.fill();
          c.fillStyle = '#f2e6d0';
          c.fillRect(410, 470, 300, 170);
          c.fillStyle = '#7fb5d6';
          c.fillRect(450, 510, 70, 60);
          c.fillRect(600, 510, 70, 60);
          c.fillStyle = '#5f9e46';
          for (const [x, y, s] of [
            [90, 470, 120],
            [250, 520, 90],
            [800, 490, 110]
          ]) {
            c.fillRect(x - 12, y, 24, 200);
            c.beginPath();
            c.arc(x, y, s, 0, 7);
            c.fill();
          }
          c.fillStyle = '#7cbf5a';
          c.fillRect(0, 630, w, 90);
        })
      ),
      wx,
      wy,
      -hz + 0.03
    );
    B.put(T.toy, RBOX(ww + 0.4, 0.25, 0.25, 0.06), wx, wy + wh / 2 + 0.1, -hz + 0.1, 0, 0, 0, 0xffffff);
    B.put(T.toy, RBOX(ww + 0.6, 0.2, 0.55, 0.06), wx, wy - wh / 2 - 0.1, -hz + 0.25, 0, 0, 0, 0xffffff);
    for (const sx of [-1, 1]) B.put(T.toy, RBOX(0.25, wh + 0.4, 0.25, 0.06), wx + sx * (ww / 2 + 0.1), wy, -hz + 0.1, 0, 0, 0, 0xffffff);
    B.put(T.toy, BOX(0.1, wh, 0.1), wx, wy, -hz + 0.08, 0, 0, 0, 0xffffff);
    B.put(T.toy, BOX(ww, 0.1, 0.1), wx, wy, -hz + 0.08, 0, 0, 0, 0xffffff);
    for (const sx of [-1, 1])
      for (let k = 0; k < 3; k++)
        B.put(T.soft, CYL(0.17, 0.22, wh + 1.6, 10), wx + sx * (ww / 2 + 0.35 + k * 0.27), wy - 0.3, -hz + 0.32, 0, 0, 0, 0x8fb0cf);
    B.put(T.metal, xf(CYL(0.05, 0.05, ww + 2.4, 8), 0, 0, 0, 0, 0, PI / 2), wx, wy + wh / 2 + 0.55, -hz + 0.32, 0, 0, 0, 0x3a3e45);
    // desk against back wall
    const dx = 0.8,
      dz = -hz + 1.2,
      DH = 3.15;
    B.put(T.wood, RBOX(5.4, 0.2, 2.1, 0.06), dx, DH - 0.1, dz);
    B.put(T.toy, RBOX(1.6, DH - 0.2, 1.9, 0.06), dx - 1.8, (DH - 0.2) / 2, dz, 0, 0, 0, 0xf1ece2);
    for (let k = 0; k < 3; k++) {
      B.put(T.toy, RBOX(1.4, 0.7, 0.06, 0.03), dx - 1.8, 0.45 + k * 0.8, dz + 0.97, 0, 0, 0, 0xe4ddd0);
      B.put(T.metal, RBOX(0.4, 0.06, 0.06, 0.02), dx - 1.8, 0.55 + k * 0.8, dz + 1.02, 0, 0, 0, 0x8c9198);
    }
    for (const sz of [-1, 1]) B.put(T.metal, RBOX(0.12, DH - 0.2, 0.12, 0.04), dx + 2.5, (DH - 0.2) / 2, dz + sz * 0.85, 0, 0, 0, 0x3a3e45);
    // laptop (faces +z, i.e. towards the seated dad / camera behind him)
    const lap = new THREE.Group();
    lap.position.set(dx, DH, dz + 0.3);
    g.add(lap);
    mesh(RBOX(1.9, 0.07, 1.25, 0.03), M(0xc9ccd2, {roughness: 0.35, metalness: 0.4}), lap, 0, 0.035, 0);
    const lid = new THREE.Group();
    lid.position.set(0, 0.07, -0.6);
    lid.rotation.x = -0.14;
    lap.add(lid);
    mesh(RBOX(1.9, 1.22, 0.05, 0.03), M(0xc9ccd2, {roughness: 0.35, metalness: 0.4}), lid, 0, 0.61, 0);
    const scr = mesh(PLANE(1.78, 1.1), lit(tcChartTex(), 1.0), lid, 0, 0.62, 0.03, 0, false);
    mesh(RBOX(1.6, 0.01, 0.6, 0.01), M(0x2a2d32), lap, 0, 0.075, 0.1);
    // mug "#1 DAD"
    const mugTex = cv(512, 128, (c, w, h) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#c62f2f';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      font(c, 84, 900, F.black);
      c.fillText('#1 DAD', w * 0.75, h / 2 + 4);
    });
    const mug = mesh(
      new THREE.CylinderGeometry(0.22, 0.2, 0.46, 24),
      [M(0xffffff, {map: mugTex, roughness: 0.35}), M(0x5a3a22), M(0xffffff, {roughness: 0.35})],
      g,
      dx - 1.35,
      DH + 0.23,
      dz + 0.5
    );
    mug.rotation.y = 0.1;
    B.put(T.toy, new THREE.TorusGeometry(0.13, 0.04, 8, 14), dx - 1.6, DH + 0.23, dz + 0.5, 0, 0, 0, 0xffffff);
    // sad desk plant + fallen leaf
    {
      const px = dx + 2.15,
        pz = dz - 0.35;
      B.put(T.toy, CYL(0.28, 0.2, 0.45, 14), px, DH + 0.22, pz, 0, 0, 0, 0xc8693e);
      B.put(T.toy, CYL(0.3, 0.3, 0.08, 14), px, DH + 0.45, pz, 0, 0, 0, 0xd57a4c);
      B.put(T.toy, xf(CYL(0.03, 0.03, 0.55, 6), 0, 0, 0, 0, 0, 0.35), px - 0.08, DH + 0.72, pz, 0, 0, 0, 0x8a7a3a);
      for (const [a, col, d] of [
        [0, 0xa69442, 1],
        [2.1, 0x8f7e36, 0.8],
        [4.0, 0xc2a85a, 0.9],
        [5.2, 0x7d6f30, 0.7]
      ]) {
        const geo = xf(SPH(0.2, 10, 6), 0, 0, 0, 0, 0, 0, 0.55, 0.25, 1.2);
        xf(geo, 0, 0, 0.18 * d, -0.9, 0, 0);
        xf(geo, px - 0.18 + Math.cos(a) * 0.05, DH + 0.88 - d * 0.25, pz + Math.sin(a) * 0.05, 0, a, 0);
        B.add(T.leaf, tint(geo, col));
      }
      B.put(T.leaf, xf(SPH(0.2, 10, 6), 0, 0, 0, 0, 0, 0, 0.55, 0.12, 1.1), px - 0.7, DH + 0.03, pz + 0.75, 0, 0.8, 0, 0x8f7e36);
    }
    // paper stack "BILLS", desk lamp, sticky notes
    B.put(T.soft, BOX(0.9, 0.2, 1.1), dx + 1.35, DH + 0.1, dz + 0.25, 0, -0.15, 0, 0xfbfbf7);
    decal(
      g,
      0.8,
      0.28,
      M(0xffffff, {
        map: labelTex('BILLS', {bg: '#fbfbf7', fg: '#c62f2f', w: 400, h: 140, size: 100, fam: F.hand, weight: 700}),
        roughness: 0.8
      }),
      dx + 1.35,
      DH + 0.205,
      dz + 0.25,
      -0.15,
      -PI / 2
    );
    B.put(T.toy, CYL(0.3, 0.35, 0.08, 16), dx - 2.3, DH + 0.04, dz - 0.4, 0, 0, 0, 0x2a2d32);
    B.put(T.toy, xf(CYL(0.04, 0.04, 1.3, 6), 0, 0, 0, 0, 0, 0.3), dx - 2.1, DH + 0.65, dz - 0.4, 0, 0, 0, 0x2a2d32);
    B.put(
      T.shade,
      new THREE.LatheGeometry(
        [
          [0.05, 0.35],
          [0.15, 0.3],
          [0.32, 0]
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        16
      ),
      dx - 1.85,
      DH + 1.05,
      dz - 0.3,
      0,
      0,
      -0.5,
      0x2a2d32
    );
    const notes = [
      ['401k??', '#ffe66d', -1.9, 5.3],
      ['SELL?', '#ff9ec7', -3.05, 4.7],
      ['call mom', '#9ee6ff', -2.0, 4.15]
    ];
    notes.forEach(
      ([t, col, x, y], i) =>
        (decal(
          g,
          0.75,
          0.75,
          M(0xffffff, {
            map: cv(256, 256, (c, w, h) => {
              c.fillStyle = col;
              c.fillRect(0, 0, w, h);
              c.fillStyle = 'rgba(0,0,0,.08)';
              c.fillRect(0, 0, w, 30);
              c.fillStyle = '#222';
              c.textAlign = 'center';
              c.textBaseline = 'middle';
              fit(c, t, w / 2, h / 2 + 10, w - 30, 80, 700, F.hand);
            }),
            roughness: 0.8
          }),
          x,
          y,
          -hz + 0.02 + i * 0.002
        ).rotation.z = (i - 1) * 0.12)
    );
    // bookshelf (left wall, facing +x)
    {
      const sx = -hx + 0.7,
        sz = -1.2;
      B.put(T.wood, BOX(0.12, 6.4, 3.4), -hx + 0.1, 3.2, sz);
      for (const s2 of [-1, 1]) B.put(T.wood, RBOX(1.3, 6.4, 0.14, 0.04), sx, 3.2, sz + s2 * 1.65);
      B.put(T.wood, RBOX(1.35, 0.2, 3.5, 0.05), sx, 6.45, sz);
      for (let k = 0; k < 5; k++) {
        const y = 0.3 + k * 1.4;
        B.put(T.wood, BOX(1.2, 0.1, 3.2), sx + 0.1, y, sz);
        if (k < 4) books(B, -1.5, 1.5, y + 0.05, 0, 0.9, 70 + k, PI / 2, sx + 0.15, sz);
      }
      trophy(B, sx + 0.2, 0.35 + 4 * 1.4 + 0.15 * 0.5, sz + 1.0, 0.5, 0xc0c5cc);
    }
    // filing cabinet + trash can with crumpled paper
    B.put(T.metal, RBOX(1.4, 2.2, 1.6, 0.06), hx - 1.0, 1.1, -hz + 1.0, 0, 0, 0, 0x7d8a96);
    for (let k = 0; k < 2; k++) B.put(T.metal, RBOX(0.6, 0.08, 0.06, 0.02), hx - 1.0, 1.5 - k * 0.9, -hz + 1.82, 0, 0, 0, 0xd0d4d9);
    B.put(T.toy, CYL(0.42, 0.34, 0.9, 16), hx - 2.3, 0.45, -hz + 2.6, 0, 0, 0, 0x3a3e45);
    for (let i = 0; i < 5; i++)
      B.put(
        T.soft,
        new THREE.IcosahedronGeometry(0.17, 0),
        hx - 2.3 + Math.cos(i * 1.7) * 0.18,
        0.92 + (i % 2) * 0.1,
        -hz + 2.6 + Math.sin(i * 1.7) * 0.18,
        i,
        i,
        0,
        0xf4f4f0
      );
    B.put(T.soft, new THREE.IcosahedronGeometry(0.16, 0), hx - 3.0, 0.16, -hz + 3.3, 1, 2, 0, 0xf4f4f0);
    // framed family photo (right wall)
    B.put(T.wood, RBOX(0.12, 1.8, 2.3, 0.04), hx - 0.06, 5.2, 0.5);
    decal(
      g,
      2.0,
      1.5,
      M(0xffffff, {
        map: cv(400, 300, (c, w, h) => {
          c.fillStyle = '#bfe1f5';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#86c06a';
          c.fillRect(0, 210, w, 90);
          for (const [x, s, col] of [
            [110, 1, '#2e86c1'],
            [200, 0.95, '#e86d8f'],
            [285, 0.65, '#f1c40f']
          ]) {
            c.fillStyle = '#f6c89a';
            c.fillRect(x - 22 * s, 230 - 150 * s, 44 * s, 44 * s);
            c.fillStyle = col;
            c.fillRect(x - 30 * s, 230 - 104 * s, 60 * s, 60 * s);
            c.fillStyle = '#2b4c8c';
            c.fillRect(x - 30 * s, 230 - 44 * s, 60 * s, 44 * s);
          }
        }),
        roughness: 0.5
      }),
      hx - 0.13,
      5.2,
      0.5,
      -PI / 2
    );
    // office chair (seat faces -z, towards the desk)
    const chairZ = dz + 2.3;
    officeChair(0x2a2d32, {seatH: 2.0, backH: 1.5, wide: 1.6}).to(B, dx, 0, chairZ, PI);
    // lights: warm lamp + cool window fill
    const L1 = new THREE.PointLight(0xffd29a, 9, 9, 1.4);
    L1.position.set(dx - 1.6, DH + 1.1, dz + 0.3);
    g.add(L1);
    const L2 = new THREE.PointLight(0xcfe4ff, 14, 14, 1.3);
    L2.position.set(wx, 6, -hz + 2.5);
    g.add(L2);
    B.put(T.strip, CYL(0.6, 0.6, 0.06, 20), 0, H - 0.03, 0);
    B.flush(g);
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      seat: V(dx, 2.0, chairZ),
      seatFacing: PI,
      screenPos: V(dx, DH + 0.7, dz - 0.2),
      laptop: lap,
      laptopScreen: scr,
      windowPos: V(wx, wy, -hz)
    };
    return g;
  }

  // ================================================================ KINDERGARTEN
  function alphabetTex() {
    return once('abc', () =>
      cv(2600, 128, (c, w, h) => {
        const cols = ['#e74c3c', '#f39c12', '#f1c40f', '#27ae60', '#2e86c1', '#8e44ad'];
        for (let i = 0; i < 26; i++) {
          const x = i * 100;
          c.fillStyle = cols[i % 6];
          rr(c, x + 6, 6, 88, 116, 14);
          c.fill();
          c.fillStyle = '#fff';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          font(c, 64, 900, F.kid);
          const L = String.fromCharCode(65 + i);
          c.fillText(L + L.toLowerCase(), x + 50, 68);
        }
      })
    );
  }
  function citationsTex() {
    return once('citeChart', () =>
      cv(1280, 880, (c, w, h) => {
        c.fillStyle = '#fffdf6';
        rr(c, 0, 0, w, h, 30);
        c.fill();
        c.fillStyle = '#2e86c1';
        rr(c, 0, 0, w, 170, [30, 30, 0, 0]);
        c.fill();
        c.fillStyle = '#ffffff';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.letterSpacing = '10px';
        font(c, 128, 900, F.kid);
        c.fillText('CITATIONS', w / 2, 92);
        c.letterSpacing = '0px';
        const names = [
            ['KEVIN', 9],
            ['AVA', 2],
            ['LEO', 1],
            ['MIA', 3],
            ['SAM', 1],
            ['ZOE', 2]
          ],
          rowH = (h - 190) / names.length;
        names.forEach(([n, k], i) => {
          const y = 180 + i * rowH;
          c.fillStyle = i % 2 ? '#fff5d6' : '#ffffff';
          c.fillRect(10, y, w - 20, rowH);
          c.strokeStyle = '#e0cfa0';
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(10, y + rowH);
          c.lineTo(w - 10, y + rowH);
          c.moveTo(300, y);
          c.lineTo(300, y + rowH);
          c.stroke();
          c.fillStyle = ['#c0392b', '#e74c3c', '#27ae60', '#8e44ad', '#f39c12', '#2e86c1'][i];
          c.textAlign = 'left';
          font(c, 72, 900, F.kid);
          c.fillText(n, 34, y + rowH / 2 + 4);
          for (let s = 0; s < k; s++) goldStar(c, 370 + s * 104, y + rowH / 2, 42);
        });
        c.strokeStyle = '#2e86c1';
        c.lineWidth = 10;
        rr(c, 5, 5, w - 10, h - 10, 28);
        c.stroke();
      })
    );
  }
  function drawingsTex() {
    return once('drawings', () =>
      cv(1024, 256, c => {
        const pages = [
          x => {
            c.fillStyle = '#f7d038';
            c.beginPath();
            c.arc(x + 190, 60, 36, 0, 7);
            c.fill();
            c.fillStyle = '#e74c3c';
            c.beginPath();
            c.moveTo(x + 40, 140);
            c.lineTo(x + 110, 80);
            c.lineTo(x + 180, 140);
            c.fill();
            c.fillStyle = '#2e86c1';
            c.fillRect(x + 55, 140, 110, 80);
            c.fillStyle = '#27ae60';
            c.fillRect(x, 220, 256, 36);
          },
          x => {
            c.strokeStyle = '#2e86c1';
            c.lineWidth = 6;
            c.beginPath();
            c.moveTo(x + 40, 40);
            c.lineTo(x + 40, 200);
            c.lineTo(x + 230, 200);
            c.stroke();
            c.strokeStyle = '#e74c3c';
            c.beginPath();
            for (let k = 0; k < 180; k += 6) c.lineTo(x + 46 + k, 60 + 130 * (1 - Math.exp(-k / 40)));
            c.stroke();
            c.fillStyle = '#222';
            font(c, 34, 700, F.kid);
            c.fillText('LOSS', x + 120, 50);
            c.fillText('GO DOWN', x + 70, 240);
          },
          x => {
            c.fillStyle = '#9b59b6';
            c.beginPath();
            c.moveTo(x + 128, 30);
            c.lineTo(x + 170, 160);
            c.lineTo(x + 86, 160);
            c.fill();
            c.fillStyle = '#f39c12';
            c.beginPath();
            c.moveTo(x + 100, 160);
            c.lineTo(x + 128, 220);
            c.lineTo(x + 156, 160);
            c.fill();
            c.fillStyle = '#222';
            font(c, 48, 900, F.kid);
            c.fillText('AGI', x + 20, 60);
          },
          x => {
            c.fillStyle = '#f6c89a';
            c.fillRect(x + 98, 40, 60, 60);
            c.fillStyle = '#27ae60';
            c.fillRect(x + 88, 100, 80, 70);
            c.fillStyle = '#2b4c8c';
            c.fillRect(x + 88, 170, 80, 50);
            c.fillStyle = '#222';
            font(c, 30, 700, F.kid);
            c.fillText('ME + MY', x + 10, 30);
            goldStar(c, x + 210, 120, 30);
          }
        ];
        pages.forEach((p, i) => {
          const x = i * 256;
          c.fillStyle = '#ffffff';
          c.fillRect(x, 0, 256, 256);
          c.strokeStyle = '#ddd';
          c.lineWidth = 4;
          c.strokeRect(x + 2, 2, 252, 252);
          c.save();
          c.beginPath();
          c.rect(x, 0, 256, 256);
          c.clip();
          c.textAlign = 'left';
          c.textBaseline = 'alphabetic';
          p(x);
          c.restore();
        });
      })
    );
  }
  function starGeo(r = 0.25, d = 0.06) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = PI / 2 + (i * PI) / 5,
        rr2 = i % 2 ? r * 0.45 : r;
      if (i) s.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
      else s.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
    }
    return new THREE.ExtrudeGeometry(s, {depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1});
  }
  function makeKindergarten() {
    const g = new THREE.Group();
    g.name = 'kindergarten';
    const W = 16,
      D = 12,
      H = 9,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket(),
      r = rng(17);
    floor(g, W, D, TEX.lino(), 2, 0xffffff, 0.5);
    shell(B, W, D, H, {wall: 0xf8e4a2, back: 0xf8e4a2, ceil: 0xfbf8f0, base: 0x6aa6d6});
    for (const [w, x, z, ry] of [
      [W, 0, -hz + 0.06, 0],
      [D, -hx + 0.06, 0, PI / 2],
      [D, hx - 0.06, 0, PI / 2]
    ]) {
      B.put(T.shell, BOX(w, 3, 0.1), x, 1.5, z, 0, ry, 0, 0xa6d0ec);
      B.put(T.toy, BOX(w, 0.16, 0.16), x, 3.05, z, 0, ry, 0, 0xffffff);
    }
    // alphabet border (back + side walls)
    const abc = M(0xffffff, {map: alphabetTex(), roughness: 0.7});
    decal(g, W - 0.4, 0.8, abc, 0, H - 0.9, -hz + 0.05);
    for (const sx of [-1, 1]) decal(g, D - 0.4, 0.8, abc, sx * (hx - 0.05), H - 0.9, 0, (-sx * PI) / 2);
    // CITATIONS chart (back wall) + overflowing 3D gold stars for KEVIN
    const chW = 6.4,
      chH = 4.4,
      chX = -1.2,
      chY = 5.3;
    decal(g, chW, chH, M(0xffffff, {map: citationsTex(), roughness: 0.6}), chX, chY, -hz + 0.15);
    const SG = [],
      last = chY + chH / 2 - (237.5 / 880) * chH;
    for (let i = 0; i < 7; i++) {
      const t = i / 6,
        x = chX + chW / 2 + 0.35 + i * 0.62,
        y = last + Math.pow(t, 1.6) * 1.25 + (i % 2) * 0.08;
      SG.push(xf(starGeo(0.26, 0.05), x, y, -hz + 0.1, 0, 0, (i - 3) * 0.15));
    }
    for (const s of SG) B.add(T.gold, tint(s, 0xf6c331));
    B.put(T.toy, RBOX(chW + 0.24, chH + 0.24, 0.06, 0.03), chX, chY, -hz + 0.11, 0, 0, 0, 0x2e86c1);
    // kid drawings taped up (back wall, right)
    const DR = M(0xffffff, {map: drawingsTex(), roughness: 0.8}),
      drw = [];
    [
      [5.0, 5.9, 0.1],
      [6.6, 5.2, -0.08],
      [5.4, 4.0, -0.12],
      [6.9, 3.95, 0.1]
    ].forEach(([x, y, rz], i) => {
      const geo = uvRect(PLANE(1.25, 1.25), i / 4, 0, (i + 1) / 4, 1);
      xf(geo, x, y, -hz + 0.06, 0, 0, rz);
      drw.push(geo);
      B.put(T.soft, BOX(0.3, 0.08, 0.01), x, y + 0.6, -hz + 0.075, 0, 0, rz, 0xfff5b8);
    });
    B.add(DR, merge(drw));
    // cubbies (left wall)
    {
      const cx = -hx + 0.7,
        cz = -0.5;
      B.put(T.wood, RBOX(1.3, 3.6, 5.4, 0.06), cx, 1.8, cz);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++)
          B.put(
            T.toy,
            RBOX(0.9, 0.9, 1.1, 0.12),
            cx + 0.35,
            0.65 + j * 1.15,
            cz - 1.95 + i * 1.3,
            0,
            0,
            0,
            [0xe74c3c, 0xf1c40f, 0x2e86c1, 0x27ae60, 0x9b59b6, 0xf39c12][(i + j * 2) % 6]
          );
      B.put(T.toy, RBOX(0.7, 0.25, 1.0, 0.06), cx + 0.1, 3.73, cz - 1.5, 0, 0, 0, 0x2e86c1);
      B.put(T.toy, SPH(0.38, 14, 10), cx + 0.2, 4.05, cz + 1.2, 0, 0, 0, 0xe74c3c);
    }
    // window (right wall)
    decal(g, 4.8, 3.2, basic(TEX.cityView(720, 480, 12)), hx - 0.05, 5.3, -1.0, -PI / 2);
    for (const sz of [-1, 1]) B.put(T.toy, RBOX(0.3, 3.6, 0.3, 0.08), hx - 0.15, 5.3, -1 + sz * 2.5, 0, 0, 0, 0xffffff);
    for (const sy of [-1, 1]) B.put(T.toy, RBOX(0.3, 0.3, 5.3, 0.08), hx - 0.15, 5.3 + sy * 1.75, -1, 0, 0, 0, 0xffffff);
    B.put(T.toy, BOX(0.12, 3.2, 0.1), hx - 0.1, 5.3, -1, 0, 0, 0, 0xffffff);
    // rug with coloured squares
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        B.put(
          T.soft,
          RBOX(1.6, 0.05, 1.6, 0.02),
          -4.8 + i * 1.62 + 4.8 - 2.4,
          0.025,
          4.2 + j * 1.62 - 1.62,
          0,
          0,
          0,
          [0xe74c3c, 0xf1c40f, 0x2e86c1, 0x27ae60, 0x9b59b6][(i + j) % 5]
        );
    // tiny desks + chairs (kids face +z, chart behind them)
    const deskSpots = [],
      DH = 2.5,
      SH = 1.45;
    const tops = [0xe74c3c, 0xf1c40f, 0x2e86c1, 0x27ae60, 0xf39c12, 0x9b59b6];
    let di = 0;
    for (const z of [-1.6, 1.9])
      for (const x of [-4.4, 0, 4.4]) {
        const P = new Piece(),
          col = tops[di];
        P.put(T.toy, RBOX(2.6, 0.14, 1.5, 0.06), 0, DH - 0.07, 0, 0, 0, 0, col);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) P.put(T.metal, CYL(0.06, 0.06, DH - 0.14, 8), sx * 1.15, (DH - 0.14) / 2, sz * 0.6, 0, 0, 0, 0xb6bcc4);
        // chair behind the desk (kid faces +z)
        const cz = -1.2;
        P.put(T.toy, RBOX(1.2, 0.14, 1.1, 0.06), 0, SH - 0.07, cz, 0, 0, 0, tops[(di + 2) % 6]);
        P.put(T.toy, RBOX(1.2, 0.9, 0.12, 0.06), 0, SH + 0.55, cz - 0.55, -0.1, 0, 0, tops[(di + 2) % 6]);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            P.put(T.metal, CYL(0.05, 0.05, SH - 0.14, 6), sx * 0.5, (SH - 0.14) / 2, cz + sz * 0.45, 0, 0, 0, 0xb6bcc4);
        // crayons + paper
        P.put(T.soft, BOX(0.9, 0.015, 1.15), -0.3, DH + 0.01, 0.05, 0, 0.15 * (di % 2 ? 1 : -1), 0, 0xffffff);
        for (let k = 0; k < 4; k++) {
          const cr = [0xe74c3c, 0x2e86c1, 0x27ae60, 0xf1c40f, 0x9b59b6][(k + di) % 5],
            a = r() * PI;
          P.put(
            T.toy,
            xf(CYL(0.05, 0.05, 0.5, 8), 0, 0, 0, 0, 0, PI / 2),
            0.6 + (r() - 0.5) * 0.3,
            DH + 0.05,
            -0.4 + k * 0.25,
            0,
            a,
            0,
            cr
          );
        }
        P.to(B, x, 0, z, 0);
        deskSpots.push(V(x, SH, z + cz));
        di++;
      }
    // crayon box on one desk
    B.put(T.toy, RBOX(0.6, 0.5, 0.25, 0.04), 4.4 + 0.8, DH + 0.25, -1.6 - 0.35, 0, 0, 0, 0xf1c40f);
    for (let k = 0; k < 6; k++)
      B.put(
        T.toy,
        CYL(0.04, 0.04, 0.3, 6),
        4.4 + 0.58 + k * 0.085,
        DH + 0.55,
        -1.6 - 0.35,
        0,
        0,
        0,
        [0xe74c3c, 0x2e86c1, 0x27ae60, 0x9b59b6, 0xf39c12, 0x111111][k]
      );
    // teacher's apple + star pennant string across top
    plant(B, hx - 1.2, -hz + 1.2, 1.0, 21, {pot: 0xe74c3c});
    for (const [x, z] of [
      [-4, -2],
      [4, -2],
      [0, 2]
    ])
      B.put(T.strip, RBOX(3, 0.06, 1.2, 0.02), x, H - 0.03, z);
    for (const [x, z] of [
      [-4, 1],
      [4, 1]
    ]) {
      const L = new THREE.PointLight(0xfff0d6, 10, 13, 1.4);
      L.position.set(x, 7, z);
      g.add(L);
    }
    B.flush(g);
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      deskSpots,
      deskFacing: 0,
      chartPos: V(chX, chY, -hz + 0.06),
      kevinStarRow: V(chX + chW / 2, last, -hz + 0.15)
    };
    return g;
  }

  // ================================================================ BIG CHECK
  function numWords(n) {
    const a = [
      '',
      'ONE',
      'TWO',
      'THREE',
      'FOUR',
      'FIVE',
      'SIX',
      'SEVEN',
      'EIGHT',
      'NINE',
      'TEN',
      'ELEVEN',
      'TWELVE',
      'THIRTEEN',
      'FOURTEEN',
      'FIFTEEN',
      'SIXTEEN',
      'SEVENTEEN',
      'EIGHTEEN',
      'NINETEEN'
    ];
    const t = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
    const h = x => {
      let s = '';
      if (x >= 100) {
        s += a[(x / 100) | 0] + ' HUNDRED ';
        x %= 100;
      }
      if (x >= 20) {
        s += t[(x / 10) | 0] + ' ';
        x %= 10;
      }
      if (x) s += a[x] + ' ';
      return s;
    };
    if (!isFinite(n) || n <= 0) return '';
    let s = '',
      i = 0;
    const sc = ['', 'THOUSAND ', 'MILLION ', 'BILLION ', 'TRILLION '];
    while (n > 0 && i < sc.length) {
      const c = n % 1000;
      if (c) s = h(c) + sc[i] + s;
      n = Math.floor(n / 1000);
      i++;
    }
    return s.trim();
  }
  function checkCanvas(amount) {
    return cv(2048, 922, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#e9f6ec');
      g.addColorStop(1, '#d6eedd');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(40,120,80,.10)';
      c.lineWidth = 2;
      for (let k = 0; k < 40; k++) {
        c.beginPath();
        for (let x = 0; x <= w; x += 16) c.lineTo(x, 60 + k * 22 + Math.sin(x * 0.01 + k * 0.5) * 14);
        c.stroke();
      }
      c.strokeStyle = '#2f7a52';
      c.lineWidth = 16;
      c.strokeRect(24, 24, w - 48, h - 48);
      c.lineWidth = 4;
      c.strokeRect(48, 48, w - 96, h - 96);
      c.fillStyle = '#1f5a3c';
      spark(c, 140, 140, 46, '#1f5a3c', 14);
      font(c, 70, 900, F.sans);
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.fillText('BANK OF COMPUTE', 210, 144);
      font(c, 44, 700, F.sans);
      c.textAlign = 'right';
      c.fillText('No. 000001', w - 90, 120);
      c.fillText('DATE: TODAY', w - 90, 180);
      c.textAlign = 'left';
      c.fillStyle = '#244a36';
      font(c, 64, 800, F.sans);
      c.fillText('PAY TO THE ORDER OF:', 90, 330);
      c.fillStyle = '#10213a';
      font(c, 150, 400, F.hand);
      c.fillText('YOU', 870, 320);
      c.strokeStyle = '#244a36';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(850, 395);
      c.lineTo(1340, 395);
      c.stroke();
      // amount box
      c.fillStyle = '#ffffff';
      rr(c, 1380, 236, 590, 180, 18);
      c.fill();
      c.strokeStyle = '#2f7a52';
      c.lineWidth = 8;
      c.stroke();
      c.fillStyle = '#10213a';
      c.textAlign = 'center';
      fit(c, amount, 1675, 330, 540, 130, 900, F.sans);
      const num = Number(String(amount).replace(/[^0-9.]/g, '')),
        words = numWords(Math.floor(num));
      c.textAlign = 'left';
      c.fillStyle = '#10213a';
      fit(c, (words ? words + ' DOLLARS' : String(amount)) + ' ⁄⁄⁄', 110, 520, 1700, 72, 400, F.hand);
      c.strokeStyle = '#244a36';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(90, 565);
      c.lineTo(w - 90, 565);
      c.stroke();
      c.fillStyle = '#244a36';
      font(c, 54, 700, F.sans);
      c.fillText('MEMO:', 90, 730);
      c.fillStyle = '#10213a';
      font(c, 76, 400, F.hand);
      c.fillText('signing bonus', 290, 722);
      c.strokeStyle = '#244a36';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(280, 770);
      c.lineTo(900, 770);
      c.moveTo(1180, 770);
      c.lineTo(w - 100, 770);
      c.stroke();
      c.strokeStyle = '#10213a';
      c.lineWidth = 7;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(1220, 740);
      for (let k = 0; k < 26; k++) c.lineTo(1240 + k * 24, 720 + Math.sin(k * 1.3) * 34 - (k < 4 ? k * 6 : 0));
      c.stroke();
      c.fillStyle = '#244a36';
      font(c, 36, 700, F.sans);
      c.textAlign = 'center';
      c.fillText('AUTHORIZED SIGNATURE', 1560, 820);
      c.textAlign = 'left';
      font(c, 40, 600, F.mono);
      c.fillText('⑆000000001⑆ 0123456789⑈ 0001', 90, 850);
    });
  }
  function makeBigCheck(amountText = '$100,000,000') {
    const g = new THREE.Group();
    g.name = 'bigCheck';
    const W = 4,
      H = 1.8,
      T = MAT();
    const back = mesh(RBOX(W + 0.06, H + 0.06, 0.06, 0.02), M(0xf4f4f0, {roughness: 0.7}), g, 0, H / 2, 0);
    const cache2 = new Map(),
      mat = M(0xffffff, {roughness: 0.55});
    const face = mesh(PLANE(W, H), mat, g, 0, H / 2, 0.032, 0, false);
    const setAmount = t => {
      let tx = cache2.get(t);
      if (!tx) {
        tx = checkCanvas(t);
        cache2.set(t, tx);
      }
      mat.map = tx;
      mat.needsUpdate = true;
    };
    setAmount(amountText);
    g.userData = {setAmount, size: V(W, H, 0.06), center: V(0, H / 2, 0), face};
    return g;
  }

  // ================================================================ LAB EXTERIOR
  function facadeTex() {
    return once('facade', () =>
      cv(1536, 1024, (c, w, h) => {
        const r = rng(101),
          floors = 5,
          fh = h / floors,
          bayW = w / 12;
        for (let f = 0; f < floors; f++) {
          const y0 = f * fh,
            gr = c.createLinearGradient(0, y0, 0, y0 + fh);
          gr.addColorStop(0, f === floors - 1 ? '#4f6f86' : '#8fb6d4');
          gr.addColorStop(0.55, f === floors - 1 ? '#3c566b' : '#5e83a3');
          gr.addColorStop(1, '#3e5a74');
          c.fillStyle = gr;
          c.fillRect(0, y0, w, fh);
          if (f === floors - 1) {
            // lobby: warm interior across the middle
            const lg = c.createLinearGradient(0, y0, 0, y0 + fh);
            lg.addColorStop(0, '#f3dcb6');
            lg.addColorStop(1, '#d8b98e');
            c.fillStyle = lg;
            c.fillRect(bayW * 3, y0 + 4, bayW * 6, fh - 4);
            c.fillStyle = 'rgba(255,248,230,.6)';
            for (let k = 0; k < 5; k++) c.fillRect(bayW * 3.3 + k * bayW * 1.2, y0 + 14, bayW * 0.7, 6);
            c.fillStyle = 'rgba(70,52,36,.45)';
            rr(c, bayW * 4.6, y0 + fh * 0.6, bayW * 2.8, fh * 0.4, 12);
            c.fill();
          } else
            for (let b = 0; b < 12; b++) {
              if (r() < 0.3) {
                c.fillStyle = `rgba(255,232,190,${0.18 + r() * 0.18})`;
                c.fillRect(b * bayW + 4, y0 + fh * 0.3, bayW - 8, fh * 0.7);
              }
            }
          c.fillStyle = 'rgba(255,255,255,.12)';
          for (let k = 0; k < 4; k++) {
            const x = r() * w;
            c.beginPath();
            c.moveTo(x, y0 + fh);
            c.lineTo(x + 140, y0);
            c.lineTo(x + 220, y0);
            c.lineTo(x + 80, y0 + fh);
            c.fill();
          }
          c.fillStyle = 'rgba(232,237,241,.7)';
          for (let b = 0; b <= 12; b++) c.fillRect(b * bayW - 2, y0, 4, fh);
          c.fillStyle = 'rgba(30,45,60,.5)';
          c.fillRect(0, y0 + fh - 10, w, 10);
        }
      })
    );
  }
  function pavingTex() {
    return once('paving', () =>
      cv(
        256,
        256,
        (c, w, h) => {
          const r = rng(111);
          for (let i = 0; i < 2; i++)
            for (let j = 0; j < 4; j++) {
              const t = 0.92 + r() * 0.1;
              c.fillStyle = `rgb(${(222 * t) | 0},${(216 * t) | 0},${(206 * t) | 0})`;
              c.fillRect(i * 128 + (j % 2) * 64 - 64, j * 64, 128, 64);
              c.fillRect(i * 128 + (j % 2) * 64 + 192, j * 64, 128, 64);
            }
          c.strokeStyle = 'rgba(0,0,0,.12)';
          c.lineWidth = 3;
          for (let j = 0; j < 4; j++) {
            c.beginPath();
            c.moveTo(0, j * 64);
            c.lineTo(w, j * 64);
            c.stroke();
            for (let i = 0; i < 3; i++) {
              const x = i * 128 + (j % 2) * 64;
              c.beginPath();
              c.moveTo(x, j * 64);
              c.lineTo(x, j * 64 + 64);
              c.stroke();
            }
          }
          noise(c, w, h, r, 500, 0.05, 2);
        },
        true
      )
    );
  }
  function makeLabExterior() {
    const g = new THREE.Group();
    g.name = 'labExterior';
    const W = 30,
      H = 20,
      D = 14,
      T = MAT(),
      B = new Bucket(),
      r = rng(9);
    // plaza
    const pv = scaleUV(PLANE(56, 20), 56 / 4, 20 / 4);
    xf(pv, 0, 0, 10, -PI / 2);
    mesh(pv, M(0xffffff, {map: pavingTex(), roughness: 0.8}), g, 0, 0, 0, 0, false);
    // glass volume: front + sides share the facade texture
    const FM = M(0xffffff, {map: facadeTex(), roughness: 0.18, emissive: 0xffffff, emissiveMap: facadeTex(), emissiveIntensity: 0.18});
    mesh(PLANE(W, H), FM, g, 0, H / 2, -0.15, 0, false);
    for (const sx of [-1, 1]) mesh(uvRect(PLANE(D, H), 0, 0, D / W, 1), FM, g, (sx * W) / 2, H / 2, -D / 2, (sx * PI) / 2, false);
    B.put(T.toy, BOX(W - 0.2, H - 0.2, D - 0.4), 0, H / 2, -D / 2 - 0.2, 0, 0, 0, 0x5e7183);
    // white frame: slab bands, corner columns, roof parapet, fins
    for (let f = 1; f <= 4; f++) B.put(T.toy, RBOX(W + 0.4, 0.22, 0.35, 0.06), 0, f * 4, 0.05, 0, 0, 0, 0xeef0f2);
    for (const sx of [-1, 1]) B.put(T.toy, RBOX(0.6, H + 0.3, 0.6, 0.1), sx * (W / 2 + 0.05), (H + 0.3) / 2, 0, 0, 0, 0, 0xf6f6f3);
    B.put(T.toy, RBOX(W + 0.8, 0.7, D + 0.4, 0.12), 0, H + 0.2, -D / 2 + 0.1, 0, 0, 0, 0xf6f6f3);
    for (let i = 2; i < 12; i += 2) {
      const x = -W / 2 + (i * W) / 12,
        low = Math.abs(x) > 8;
      B.put(
        T.toy,
        RBOX(0.12, H - (low ? 4.1 : 8.1), 1.0, 0.04),
        x,
        (low ? 4.1 : 8.1) + (H - (low ? 4.1 : 8.1)) / 2,
        0.4,
        0,
        0,
        0,
        0xf6f6f3
      );
    }
    // wood-slat soffit under the canopy line, lobby columns
    for (const sx of [-1, 1]) B.put(T.toy, CYL(0.22, 0.22, 4, 14), sx * 7.5, 2, 0.6, 0, 0, 0, 0xf6f6f3);
    // entrance canopy + doors
    B.put(T.toy, RBOX(11, 0.45, 4.2, 0.12), 0, 4.6, 2.0, 0, 0, 0, 0xf4f3ef);
    B.put(T.strip, BOX(10, 0.04, 3.6), 0, 4.36, 2.1);
    for (const x of [-3.4, -1.15, 1.15, 3.4]) {
      B.put(T.metal, RBOX(0.14, 4.1, 0.14, 0.04), x, 2.05, 0.05, 0, 0, 0, 0x2a2e33);
    }
    B.put(T.metal, RBOX(7, 0.16, 0.16, 0.04), 0, 4.1, 0.05, 0, 0, 0, 0x2a2e33);
    mesh(PLANE(6.8, 4.0), T.glass, g, 0, 2.0, 0.02, 0, false).renderOrder = 3;
    for (const x of [-0.12, 0.12]) B.put(T.metal, RBOX(0.06, 1.4, 0.1, 0.03), x, 2.0, 0.14, 0, 0, 0, 0xd8dbe0);
    B.put(T.soft, RBOX(4, 0.03, 2.2, 0.01), 0, 0.015, 1.4, 0, 0, 0, 0x34383e);
    // sign above canopy (big, minimal, glowing letters on a dark band)
    B.put(T.toy, RBOX(15.4, 2.2, 0.3, 0.08), 0, 6.3, 0.35, 0, 0, 0, 0x1d2228);
    const SM = M(0xffffff, {
      map: signTex(),
      transparent: true,
      emissive: 0xfff2dc,
      emissiveMap: signTex(),
      emissiveIntensity: 1.1,
      roughness: 0.5
    });
    decal(g, 14, 2.2, SM, 0, 6.3, 0.52).renderOrder = 2;
    // monument sign (stone block, dark letters)
    const MX = -9,
      MZ = 8.4;
    B.put(T.toy, RBOX(6.4, 1.8, 1.1, 0.1), MX, 0.9, MZ, 0, 0.25, 0, 0xd9d4ca);
    decal(
      g,
      6.0,
      1.15,
      M(0xffffff, {
        map: cv(1600, 300, (c, w, h) => {
          c.clearRect(0, 0, w, h);
          c.fillStyle = '#23272d';
          spark(c, 130, h / 2, 82, '#23272d', 26);
          c.textBaseline = 'middle';
          c.letterSpacing = '22px';
          fit(c, 'FRONTIER LAB', 260, h / 2 + 6, 1320, 190, 600, F.sans);
        }),
        transparent: true,
        roughness: 0.6
      }),
      MX + Math.sin(0.25) * 0.56,
      0.95,
      MZ + Math.cos(0.25) * 0.56,
      0.25
    ).renderOrder = 2;
    // planters with trees + hedges, benches
    for (const x of [-13, -5.8, 5.8, 13]) {
      B.put(T.toy, RBOX(5, 1.2, 1.8, 0.15), x, 0.6, 4.2, 0, 0, 0, 0xcfcac0);
      B.put(T.leaf, RBOX(4.6, 0.4, 1.4, 0.18), x, 1.3, 4.2, 0, 0, 0, 0x5c9e47);
      for (const dx of [-1.3, 1.3]) {
        B.put(T.toy, CYL(0.12, 0.16, 3, 8), x + dx, 2.5, 4.2, 0, 0, 0, 0x6b4a2e);
        for (let k = 0; k < 4; k++)
          B.put(
            T.leaf,
            new THREE.IcosahedronGeometry(0.95 + r() * 0.3, 1),
            x + dx + (r() - 0.5) * 0.8,
            4.4 + (r() - 0.5) * 0.7,
            4.2 + (r() - 0.5) * 0.6,
            r(),
            r(),
            0,
            [0x3f8f3a, 0x4fa446, 0x5cb54e][k % 3]
          );
      }
    }
    for (const x of [-16.5, 9.5, 16.5]) {
      B.put(T.wood, RBOX(3.2, 0.25, 1.0, 0.08), x, 1.3, 8.5);
      for (const dx of [-1.2, 1.2]) B.put(T.toy, RBOX(0.25, 1.2, 0.9, 0.05), x + dx, 0.6, 8.5, 0, 0, 0, 0x34383e);
    }
    // bollard lights
    for (const x of [-3.6, 3.6])
      for (const z of [5.5, 9.5]) {
        B.put(T.toy, CYL(0.16, 0.16, 1.1, 10), x, 0.55, z, 0, 0, 0, 0x34383e);
        B.put(T.strip, CYL(0.15, 0.15, 0.18, 10), x, 0.95, z);
      }
    B.flush(g);
    g.userData = {
      size: V(W, H, D),
      front: 'z=0',
      signPos: V(0, 6.3, 0.55),
      monumentPos: V(-9, 0.95, 9.0),
      entrancePos: V(0, 0, 1.5),
      doorCenter: V(0, 2, 0.05)
    };
    return g;
  }

  // ================================================================ POLITE AI SCREEN
  function screenCanvas(face, lines) {
    return cv(768, 816, (c, w, h) => {
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#1f2a44');
      bg.addColorStop(1, '#141a2b');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      const cx = w / 2,
        cy = 250;
      const glow = c.createRadialGradient(cx, cy, 20, cx, cy, 300);
      glow.addColorStop(0, 'rgba(255,214,160,.38)');
      glow.addColorStop(1, 'rgba(255,214,160,0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      c.save();
      c.shadowColor = 'rgba(255,220,170,.95)';
      c.shadowBlur = 36;
      c.fillStyle = c.strokeStyle = '#fff4e0';
      c.lineCap = 'round';
      c.lineJoin = 'round';
      const eye = (x, wink) => {
        if (wink) {
          c.lineWidth = 26;
          c.beginPath();
          c.moveTo(x - 46, cy - 50);
          c.quadraticCurveTo(x, cy - 100, x + 46, cy - 50);
          c.stroke();
        } else {
          rr(c, x - 34, cy - 130, 68, 120, 34);
          c.fill();
        }
      };
      eye(cx - 120, false);
      eye(cx + 120, face === 'wink');
      if (face === 'talk') {
        c.beginPath();
        c.moveTo(cx - 90, cy + 40);
        c.lineTo(cx + 90, cy + 40);
        c.quadraticCurveTo(cx + 90, cy + 150, cx, cy + 150);
        c.quadraticCurveTo(cx - 90, cy + 150, cx - 90, cy + 40);
        c.fill();
      } else {
        c.lineWidth = 26;
        c.beginPath();
        c.arc(cx, cy - 10, 120, 0.22 * PI, 0.78 * PI);
        c.stroke();
      }
      c.restore();
      // cheeks
      c.fillStyle = 'rgba(255,140,140,.25)';
      for (const sx of [-1, 1]) {
        c.beginPath();
        c.ellipse(cx + sx * 205, cy + 50, 42, 24, 0, 0, 7);
        c.fill();
      }
      // text card
      const L = (Array.isArray(lines) ? lines : String(lines || '').split('\n')).filter(l => l !== undefined);
      if (L.length && L.some(l => l)) {
        c.fillStyle = 'rgba(255,255,255,.95)';
        rr(c, 40, 470, w - 80, h - 510, 34);
        c.fill();
        c.fillStyle = '#1b2236';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        let size = 84;
        font(c, size, 700, F.sans);
        const maxW = w - 140,
          boxH = h - 560;
        let wrapped = L.flatMap(l => wrapLines(c, l, maxW));
        while (size > 24 && (wrapped.length * size * 1.18 > boxH || wrapped.some(l => c.measureText(l).width > maxW))) {
          size -= 3;
          font(c, size, 700, F.sans);
          wrapped = L.flatMap(l => wrapLines(c, l, maxW));
        }
        const cy2 = 470 + (h - 510) / 2;
        wrapped.forEach((l, i) => c.fillText(l, w / 2, cy2 + (i - (wrapped.length - 1) / 2) * size * 1.18));
      }
    });
  }
  function makePoliteScreen() {
    const g = new THREE.Group();
    g.name = 'politeScreen';
    const T = MAT(),
      B = new Bucket(),
      SW = 1.7,
      SH = 1.81,
      cy = 2.05;
    B.put(T.toy, RBOX(1.7, 0.22, 1.1, 0.1), 0, 0.11, 0, 0, 0, 0, 0xf4f3ef);
    B.put(T.toy, RBOX(0.32, 1.1, 0.26, 0.1), 0, 0.75, -0.05, 0, 0, 0, 0xe3e1db);
    B.put(T.toy, RBOX(SW + 0.3, SH + 0.3, 0.28, 0.2, 3), 0, cy, 0, 0, 0, 0, 0xf7f6f2);
    B.put(T.toy, RBOX(SW + 0.06, SH + 0.06, 0.05, 0.05), 0, cy, 0.12, 0, 0, 0, 0x10141f);
    B.put(M(0xffd8a8, {emissive: 0xffc890, emissiveIntensity: 1.6}), RBOX(SW * 0.5, 0.05, 0.05, 0.02), 0, cy - SH / 2 - 0.09, 0.14);
    B.flush(g);
    const cache3 = new Map(),
      mat = M(0x000000, {emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.35});
    const screen = mesh(PLANE(SW, SH), mat, g, 0, cy, 0.15, 0, false);
    const st = {face: 'smile', lines: []};
    const redraw = () => {
      const k = st.face + '|' + st.lines.join('\n');
      let t = cache3.get(k);
      if (!t) {
        t = screenCanvas(st.face, st.lines);
        cache3.set(k, t);
      }
      mat.map = t;
      mat.emissiveMap = t;
      mat.needsUpdate = true;
    };
    const setText = lines => {
      st.lines = Array.isArray(lines) ? lines : String(lines ?? '').split('\n');
      redraw();
    };
    const setFace = f => {
      st.face = f;
      redraw();
    };
    redraw();
    const glow = new THREE.PointLight(0xffd6a8, 3, 5, 1.6);
    glow.position.set(0, cy, 0.9);
    g.add(glow);
    g.userData = {setText, setFace, screen, screenCenter: V(0, cy, 0.15), size: V(SW + 0.3, cy + SH / 2 + 0.15, 1.1), glow};
    return g;
  }

  // ================================================================ OFFER LETTER
  function makeOfferLetter() {
    const g = new THREE.Group();
    g.name = 'offerLetter';
    const W = 0.9,
      H = 1.2;
    const t = once('offer', () =>
      cv(900, 1200, (c, w, h) => {
        c.fillStyle = '#fffdf8';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#23272d';
        spark(c, 80, 78, 30, '#23272d', 10);
        c.textBaseline = 'middle';
        font(c, 40, 600, F.sans);
        c.letterSpacing = '6px';
        c.fillText('FRONTIER LAB', 130, 82);
        c.letterSpacing = '0px';
        c.fillStyle = '#c9a23a';
        c.fillRect(50, 130, w - 100, 6);
        c.fillStyle = '#10213a';
        c.textAlign = 'center';
        fit(c, 'OFFER LETTER', w / 2, 240, w - 90, 116, 900, F.black);
        c.textAlign = 'left';
        c.fillStyle = '#555';
        font(c, 34, 500, F.sans);
        c.fillText('Dear New Grad,', 60, 340);
        c.fillStyle = '#10213a';
        font(c, 44, 600, F.sans);
        c.fillText('Base:', 60, 460);
        c.fillStyle = '#1f7a45';
        fit(c, '$40,000,000', 190, 460, w - 240, 84, 900, F.black);
        c.fillStyle = '#10213a';
        font(c, 44, 600, F.sans);
        c.fillText('Title:', 60, 590);
        font(c, 54, 800, F.sans);
        c.fillStyle = '#10213a';
        c.fillText('Teach the AI', 200, 590);
        c.fillText('to do your job', 200, 656);
        c.fillStyle = '#d7d7d2';
        for (let i = 0; i < 5; i++) c.fillRect(60, 770 + i * 44, i === 4 ? 420 : w - 120, 14);
        c.strokeStyle = '#1d2a6b';
        c.lineWidth = 6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(80, 1080);
        for (let k = 0; k < 18; k++) c.lineTo(100 + k * 18, 1060 + Math.sin(k * 1.4) * 24);
        c.stroke();
        c.strokeStyle = '#999';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(60, 1110);
        c.lineTo(420, 1110);
        c.moveTo(480, 1110);
        c.lineTo(w - 60, 1110);
        c.stroke();
        c.fillStyle = '#777';
        font(c, 28, 600, F.sans);
        c.fillText('HIRING MANAGER', 60, 1140);
        c.fillText('SIGN HERE', 480, 1140);
      })
    );
    const geo = new THREE.PlaneGeometry(W, H, 12, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / (W / 2);
      p.setZ(i, -0.035 * x * x);
    }
    geo.computeVertexNormals();
    const front = mesh(geo, M(0xffffff, {map: t, roughness: 0.75}), g, 0, H / 2, 0, 0, true);
    const back = mesh(geo, M(0xf3f1ea, {roughness: 0.8, side: THREE.BackSide}), g, 0, H / 2, 0, 0, true);
    g.userData = {size: V(W, H, 0), center: V(0, H / 2, 0), front};
    return g;
  }

  // ================================================================ ONESIE BADGE
  function makeOnesieBadge(text = 'h-index: 3', {size = 0.8} = {}) {
    const g = new THREE.Group();
    g.name = 'onesieBadge';
    const t = once('badge' + text, () =>
      cv(512, 512, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = '#ffffff';
        rr(c, 12, 12, w - 24, h - 24, 70);
        c.fill();
        c.lineWidth = 22;
        c.strokeStyle = '#4fa3d9';
        rr(c, 30, 30, w - 60, h - 60, 56);
        c.stroke();
        c.fillStyle = '#1b2a4a';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        const parts = String(text).split(':');
        if (parts.length === 2) {
          fit(c, parts[0].trim() + ':', w / 2, 175, w - 110, 110, 900, F.kid);
          c.fillStyle = '#e8735a';
          fit(c, parts[1].trim(), w / 2, 345, w - 120, 210, 900, F.black);
        } else {
          const L = wrapLines((font(c, 110, 900, F.kid), c), text, w - 120);
          const s = Math.min(130, 360 / L.length);
          L.forEach((l, i) => fit(c, l, w / 2, h / 2 + (i - (L.length - 1) / 2) * s * 1.1, w - 110, s, 900, F.kid));
        }
      })
    );
    const m = new THREE.Mesh(
      PLANE(size, size),
      M(0xffffff, {map: t, transparent: true, alphaTest: 0.4, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2})
    );
    m.position.z = 0.01;
    m.receiveShadow = true;
    g.add(m);
    g.userData = {size, center: V(0, 0, 0)};
    return g;
  }

  return {
    makeLabOffice,
    makeKevinOffice,
    makeQuantRoom,
    makeCoin,
    makeHomeOffice,
    makeKindergarten,
    makeBigCheck,
    makeLabExterior,
    makePoliteScreen,
    makeOfferLetter,
    makeOnesieBadge
  };
}
