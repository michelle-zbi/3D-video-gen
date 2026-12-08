// sf_props.js — Roblox-style San Francisco set dressing (downtown + landmarks).
// Usage: import {makeSF} from '/reelkit/props/sf_props.js';
//        const SF = makeSF(THREE, {RoundedBoxGeometry});
// Every maker returns a THREE.Group at the origin, standing on y=0, front facing +z, width along x.
// Vehicles: length along z, nose at +z. Units = studs (character ≈ 5.7 tall).
// Deterministic: all randomness is seeded and happens at build time.
// Geometry is merged per material wherever possible (one Mesh per material per maker call).

import {propKit} from './_kit.js';
export function makeSF(THREE, {RoundedBoxGeometry}) {
  const {rng, merge, xf} = propKit(THREE); // ./_kit.js
  // ================================================================ helpers
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({color: c, roughness: 0.85, metalness: 0, ...o});
  function cv(w, h, draw, repeat = false) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  // transform a geometry in place (Euler XYZ), returns it
  const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const RBOX = (w, h, d, r = 0.08, seg = 2) =>
    new RoundedBoxGeometry(w, h, d, seg, Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));
  const CYL = (rt, rb, h, seg = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
  const PLANE = (w, h) => new THREE.PlaneGeometry(w, h);
  // set a constant vertex colour on a geometry (for vertexColors materials)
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
  // remap uv to a sub-rectangle [u0,v0,u1,v1] of an atlas
  function uvRect(geo, u0, v0, u1, v1) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(u0, u1, uv.getX(i)), lerp(v0, v1, uv.getY(i)));
    return geo;
  }
  // world-space box projection of uvs. t = {su, sv, ou, ov, roof:[u,v]}
  function boxUV(g, t) {
    const p = g.attributes.position,
      n = g.attributes.normal,
      uv = g.attributes.uv;
    const su = t.su,
      sv = t.sv ?? t.su,
      ou = t.ou || 0,
      ov = t.ov || 0;
    for (let i = 0; i < p.count; i++) {
      const nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i),
        ax = Math.abs(nx),
        ay = Math.abs(ny),
        az = Math.abs(nz);
      let u, v;
      if (ay > ax && ay > az) {
        if (t.roof) {
          uv.setXY(i, t.roof[0], t.roof[1]);
          continue;
        }
        u = p.getX(i);
        v = p.getZ(i);
      } else if (ax > az) {
        u = nx > 0 ? -p.getZ(i) : p.getZ(i);
        v = p.getY(i);
      } else {
        u = nz > 0 ? p.getX(i) : -p.getX(i);
        v = p.getY(i);
      }
      uv.setXY(i, u * su + ou, v * sv + ov);
    }
    uv.needsUpdate = true;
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
    flush(parent, {cast = true, receive = true} = {}) {
      const out = [];
      for (const [mat, list] of this.map) {
        const g = merge(list);
        if (mat.userData.tri) boxUV(g, mat.userData.tri);
        g.computeBoundingSphere();
        g.computeBoundingBox();
        const m = new THREE.Mesh(g, mat);
        m.castShadow = mat.userData.noCast ? false : cast;
        m.receiveShadow = receive;
        parent.add(m);
        out.push(m);
      }
      this.map.clear();
      return out;
    }
  }
  const cache = {};
  const once = (k, f) => cache[k] || (cache[k] = f());
  const DS = THREE.DoubleSide;

  // ================================================================ downtown materials (shared, cached)
  // Facade tiles: 4 bays (3 units each) × 4 floors (4.2 each) = 12 × 16.8 units, ground floor = 8.
  const BAY = 3,
    FL = 4.2,
    GF = 8;
  function facadeTex(kind, seed) {
    const r = rng(seed),
      W = 256,
      H = 352,
      cw = 64,
      ch = 88;
    const lit = [];
    const draw = (c, emissive) => {
      if (emissive) {
        c.fillStyle = '#000';
        c.fillRect(0, 0, W, H);
      } else if (kind === 'curtain') {
        c.fillStyle = '#dfe5ea';
        c.fillRect(0, 0, W, H);
      } else {
        c.fillStyle = {brickRed: '#b4553f', brickBrown: '#8c5a43', stoneCream: '#e3d6bb', stoneGray: '#c4c2bc', ribbon: '#ecebe6'}[kind];
        c.fillRect(0, 0, W, H);
        if (kind.startsWith('brick')) {
          // mortar courses + a little colour variation
          for (let y = 0; y < H; y += 4) {
            c.fillStyle = `rgba(255,235,220,${0.05 + r() * 0.06})`;
            c.fillRect(0, y, W, 1);
          }
          for (let i = 0; i < 500; i++) {
            c.fillStyle = r() < 0.5 ? 'rgba(60,20,10,.10)' : 'rgba(255,200,170,.08)';
            c.fillRect(r() * W, r() * H, 6, 3);
          }
        } else
          for (let i = 0; i < 400; i++) {
            c.fillStyle = `rgba(0,0,0,${r() * 0.05})`;
            c.fillRect(r() * W, r() * H, 3, 3);
          }
      }
      for (let fy = 0; fy < 4; fy++)
        for (let bx = 0; bx < 4; bx++) {
          const x0 = bx * cw,
            y0 = fy * ch,
            idx = fy * 4 + bx;
          if (!emissive && lit[idx] === undefined) lit[idx] = r() < 0.08;
          const L = lit[idx];
          if (kind === 'curtain') {
            // full-height glass with light mullions, spandrel band
            const sh = 0.75 + r() * 0.25;
            if (emissive) continue;
            const g = c.createLinearGradient(x0, y0, x0 + cw, y0 + ch);
            g.addColorStop(0, `rgb(${(110 * sh) | 0},${(150 * sh) | 0},${(185 * sh) | 0})`);
            g.addColorStop(0.6, `rgb(${(70 * sh) | 0},${(100 * sh) | 0},${(135 * sh) | 0})`);
            g.addColorStop(1, `rgb(${(150 * sh) | 0},${(185 * sh) | 0},${(215 * sh) | 0})`);
            c.fillStyle = g;
            c.fillRect(x0 + 2, y0 + 2, cw - 4, ch - 18);
            c.fillStyle = '#9fb0c0';
            c.fillRect(x0, y0 + ch - 16, cw, 14); // spandrel
            c.fillStyle = 'rgba(255,255,255,.18)';
            c.beginPath();
            c.moveTo(x0 + 8, y0 + ch - 18);
            c.lineTo(x0 + 30, y0 + 2);
            c.lineTo(x0 + 42, y0 + 2);
            c.lineTo(x0 + 20, y0 + ch - 18);
            c.fill();
            c.fillStyle = '#e8edf2';
            c.fillRect(x0 + cw / 2 - 1, y0, 2, ch);
            continue;
          }
          if (kind === 'ribbon') {
            // continuous dark window band
            if (emissive) {
              if (L) {
                c.fillStyle = '#ffcf7a';
                c.fillRect(x0 + 6, y0 + 24, 22, 44);
              }
              continue;
            }
            const g = c.createLinearGradient(0, y0 + 22, 0, y0 + 70);
            g.addColorStop(0, '#5b7894');
            g.addColorStop(1, '#2c3f55');
            c.fillStyle = g;
            c.fillRect(x0, y0 + 22, cw, 48);
            if (L) {
              c.fillStyle = '#f2d49a';
              c.fillRect(x0 + 6, y0 + 24, 22, 44);
            }
            c.fillStyle = '#cfd3d6';
            c.fillRect(x0, y0 + 22, 3, 48);
            c.fillRect(x0 + 31, y0 + 22, 2, 48);
            continue;
          }
          // punched windows (brick / stone); stone gets arches on the top row of every tile
          const arch = kind.startsWith('stone') && fy === 0,
            wx = x0 + 17,
            ww = 30,
            wy = y0 + 18,
            wh = 56;
          const path = () => {
            c.beginPath();
            if (arch) {
              c.moveTo(wx, wy + wh);
              c.lineTo(wx, wy + 15);
              c.arc(wx + ww / 2, wy + 15, ww / 2, Math.PI, 0);
              c.lineTo(wx + ww, wy + wh);
              c.closePath();
            } else c.rect(wx, wy, ww, wh);
          };
          if (emissive) {
            if (L) {
              c.fillStyle = '#ffc870';
              path();
              c.fill();
            }
            continue;
          }
          // lintel / surround + sill
          c.fillStyle = kind.startsWith('brick') ? 'rgba(235,225,205,.9)' : 'rgba(255,255,255,.35)';
          if (!arch) c.fillRect(wx - 4, wy - 7, ww + 8, 7);
          else {
            c.beginPath();
            c.arc(wx + ww / 2, wy + 15, ww / 2 + 5, Math.PI, 0);
            c.lineTo(wx + ww + 5, wy + 15);
            c.fill();
          }
          c.fillStyle = 'rgba(240,235,225,.95)';
          c.fillRect(wx - 3, wy + wh, ww + 6, 4);
          c.fillStyle = 'rgba(0,0,0,.25)';
          c.fillRect(wx - 3, wy + wh + 4, ww + 6, 2);
          const g = c.createLinearGradient(wx, wy, wx + ww, wy + wh);
          if (L) {
            g.addColorStop(0, '#fff0c4');
            g.addColorStop(1, '#e9a854');
          } else {
            g.addColorStop(0, '#6f8fae');
            g.addColorStop(0.5, '#2d4258');
            g.addColorStop(1, '#4b6b8a');
          }
          c.fillStyle = g;
          path();
          c.fill();
          c.strokeStyle = '#f4f1ea';
          c.lineWidth = 2.5;
          path();
          c.stroke();
          c.beginPath();
          c.moveTo(wx, wy + wh * 0.5);
          c.lineTo(wx + ww, wy + wh * 0.5);
          c.moveTo(wx + ww / 2, wy + wh * 0.5);
          c.lineTo(wx + ww / 2, wy + wh);
          c.stroke();
        }
    };
    const map = cv(W, H, c => draw(c, false), true),
      em = cv(W, H, c => draw(c, true), true);
    return {map, em};
  }
  function DT() {
    return once('dt', () => {
      const tri = {su: 1 / (4 * BAY), sv: 1 / (4 * FL), ov: -GF / (4 * FL), roof: [0.001, 0.999]};
      const fac = (kind, seed, o = {}) => {
        const {map, em} = facadeTex(kind, seed);
        const m = M(0xffffff, {map, emissive: 0xffd08a, emissiveMap: em, emissiveIntensity: 0.4, ...o});
        m.userData.tri = tri;
        m.userData.noCast = true;
        return m;
      };
      const D = {
        brickRed: fac('brickRed', 3),
        brickBrown: fac('brickBrown', 5),
        stoneCream: fac('stoneCream', 7),
        stoneGray: fac('stoneGray', 9),
        ribbon: fac('ribbon', 11, {vertexColors: true}),
        curtain: fac('curtain', 13, {vertexColors: true, roughness: 0.35, metalness: 0.15}),
        roof: M(0x77797c, {roughness: 0.95}),
        trim: M(0xffffff, {vertexColors: true, roughness: 0.8}), // cornices, belts, pillars (tinted per building)
        metal: M(0x2c3035, {roughness: 0.5, metalness: 0.3}), // fire escapes, frames
        awning: null,
        store: null,
        sign: null,
        blade: null
      };
      D.roof.userData.noCast = true;
      // storefront glass, 10 units per tile horizontally
      const st = cv(
        512,
        256,
        (c, w, h) => {
          c.fillStyle = '#1d2733';
          c.fillRect(0, 0, w, h);
          for (let i = 0; i < 4; i++) {
            const x0 = i * 128;
            const g = c.createLinearGradient(x0, 0, x0 + 128, h);
            g.addColorStop(0, '#5d7d99');
            g.addColorStop(0.45, '#24364a');
            g.addColorStop(1, '#3a5672');
            c.fillStyle = g;
            c.fillRect(x0 + 6, 6, 116, h - 30);
            // interior hints: warm lights, shelves, a plant
            c.fillStyle = 'rgba(255,214,140,.45)';
            c.fillRect(x0 + 16, 22, 96, 6);
            c.fillStyle = 'rgba(255,230,180,.16)';
            c.fillRect(x0 + 12, 120, 104, 90);
            c.fillStyle = 'rgba(30,20,10,.35)';
            for (let s = 0; s < 3; s++) c.fillRect(x0 + 20, 140 + s * 24, 88, 5);
            c.fillStyle = 'rgba(255,255,255,.22)';
            c.beginPath();
            c.moveTo(x0 + 20, h - 24);
            c.lineTo(x0 + 70, 6);
            c.lineTo(x0 + 92, 6);
            c.lineTo(x0 + 42, h - 24);
            c.fill();
            c.fillStyle = '#c8ccd0';
            c.fillRect(x0, 0, 6, h);
            c.fillRect(x0, h - 24, 128, 24);
            c.fillRect(x0, 0, 128, 6);
          }
        },
        true
      );
      D.store = M(0xffffff, {map: st, roughness: 0.25, metalness: 0.1, emissive: 0xffe2b0, emissiveIntensity: 0.12, emissiveMap: st});
      // sign atlas: 12 signs, 512×64 each (8:1)
      const SIGNS = [
        ['CAFE', '#2f5d50', '#fff4d6'],
        ['DELI', '#b22b2b', '#ffffff'],
        ['PHARMACY', '#ffffff', '#1f6fb5'],
        ['COFFEE', '#3b2416', '#f5d9a8'],
        ['BANK', '#0f2f57', '#f2c94c'],
        ['PIZZA', '#e04a2a', '#fff6e0'],
        ['BOOKS', '#1e4d2b', '#f3ead2'],
        ['DIM SUM', '#c62f2f', '#ffd54a'],
        ['BURRITOS', '#f2b632', '#2b1d0e'],
        ['SHOES', '#111111', '#ffffff'],
        ['NOODLES', '#f6f1e4', '#b2222b'],
        ['MARKET', '#2d7d46', '#ffffff']
      ];
      const sg = cv(512, 64 * SIGNS.length, (c, w) => {
        SIGNS.forEach(([t, bg, fg], i) => {
          const y = i * 64;
          c.fillStyle = bg;
          c.fillRect(0, y, w, 64);
          c.strokeStyle = fg;
          c.globalAlpha = 0.55;
          c.lineWidth = 3;
          c.strokeRect(6, y + 6, w - 12, 52);
          c.globalAlpha = 1;
          c.fillStyle = fg;
          c.font = 'bold 44px "Arial Black", Helvetica, Arial, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(t, w / 2, y + 34, w - 40);
        });
      });
      D.sign = M(0xffffff, {map: sg, roughness: 0.6, emissive: 0xffffff, emissiveMap: sg, emissiveIntensity: 0.18});
      D.SIGNS = SIGNS.length;
      // vertical blade signs, 128×512 each
      const BL = [
        ['HOTEL', '#b3202a', '#ffe9a8'],
        ['BAR', '#14304f', '#7fe7ff'],
        ['CAFE', '#f2efe6', '#b3202a'],
        ['DINER', '#23784a', '#fff7d6']
      ];
      const bl = cv(128 * BL.length, 512, c => {
        BL.forEach(([t, bg, fg], i) => {
          const x = i * 128;
          c.fillStyle = bg;
          c.fillRect(x, 0, 128, 512);
          c.strokeStyle = fg;
          c.lineWidth = 5;
          c.strokeRect(x + 8, 8, 112, 496);
          c.fillStyle = fg;
          c.font = 'bold 76px "Arial Black", Helvetica, Arial, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          const n = t.length,
            step = Math.min(92, 470 / n);
          for (let k = 0; k < n; k++) c.fillText(t[k], x + 64, 256 + (k - (n - 1) / 2) * step);
        });
      });
      D.blade = M(0xffffff, {map: bl, roughness: 0.6, emissive: 0xffffff, emissiveMap: bl, emissiveIntensity: 0.35});
      D.BLADES = BL.length;
      // awning stripes (tinted by vertex colour)
      const aw = cv(
        128,
        16,
        c => {
          for (let i = 0; i < 8; i++) {
            c.fillStyle = i % 2 ? '#ffffff' : '#c9c9c9';
            c.fillRect(i * 16, 0, 16, 16);
          }
        },
        true
      );
      D.awning = M(0xffffff, {map: aw, vertexColors: true, roughness: 0.9, side: DS});
      return D;
    });
  }

  // ================================================================ DOWNTOWN BLOCK
  // A continuous street wall of attached buildings along x, facade at z=0, depth 20 (z -20..0).
  // length is rounded to a multiple of 3. Ground floor (storefronts, awnings, signs) is 8 tall; upper floors 4.2.
  // side: +1 / -1 just varies the lot sequence (use different sides of a street for variety).
  // userData: {length, depth:20, lots:[{x0,x1,h,type}]}  (x in group-local coordinates, centred on 0)
  // Shadows: only ground-floor parts (pillars, awnings, base) cast; tall bodies don't.
  const AWN = [0xc0392b, 0x1f5f46, 0x203d6b, 0x7a1f3d, 0xe27d2a, 0x197a7a, 0x333333, 0xb88a2b];
  function makeDowntownBlock(length = 90, {seed = 1, side = 1, maxStories = 25} = {}) {
    const D = DT(),
      r = rng(seed * 13 + (side < 0 ? 77 : 0));
    const g = new THREE.Group();
    g.name = 'downtownBlock';
    const L = Math.max(BAY * 3, Math.round(length / BAY) * BAY);
    const inner = new THREE.Group();
    inner.position.x = -L / 2;
    g.add(inner);
    const hi = new Bucket(),
      lo = new Bucket();
    const lots = [];
    let x = 0,
      prev = '';
    while (x < L - 0.01) {
      let type = r();
      type = type < 0.34 ? 'brick' : type < 0.58 ? 'stone' : type < 0.74 ? 'ribbon' : 'tower';
      if (type === 'tower' && prev === 'tower') type = 'brick';
      const [b0, b1] = {brick: [3, 6], stone: [3, 6], ribbon: [4, 7], tower: [5, 8]}[type];
      let w = (b0 + Math.floor(r() * (b1 - b0 + 1))) * BAY;
      if (L - x - w < 3 * BAY) w = L - x;
      const st =
        type === 'tower' ? 12 + Math.floor(r() * (maxStories - 11)) : type === 'ribbon' ? 8 + Math.floor(r() * 7) : 5 + Math.floor(r() * 6);
      lots.push({x0: x, x1: x + w, w, type, st, h: GF + st * FL});
      x += w;
      prev = type;
    }
    const shade = (c, k) => new THREE.Color(c).multiplyScalar(k);
    for (const lot of lots) {
      const {x0, w, h, type, st} = lot,
        cx = x0 + w / 2;
      const old = type === 'brick' || type === 'stone';
      const wall =
        type === 'brick'
          ? r() < 0.5
            ? D.brickRed
            : D.brickBrown
          : type === 'stone'
            ? r() < 0.5
              ? D.stoneCream
              : D.stoneGray
            : type === 'ribbon'
              ? D.ribbon
              : D.curtain;
      const wallTint =
        type === 'tower'
          ? [0xd6e6f5, 0xbfd9df, 0xe2e2e2, 0xc9d2e8, 0xe8dcc8][Math.floor(r() * 5)]
          : type === 'ribbon'
            ? [0xffffff, 0xeee3cf, 0xdfe6ea][Math.floor(r() * 3)]
            : 0xffffff;
      const body = xf(BOX(w, h, 20), cx, h / 2, -10);
      if (wall.vertexColors) tint(body, wallTint);
      hi.add(wall, body);
      // crown / setbacks
      let top = h;
      if (type === 'tower' && st >= 16 && r() < 0.6) {
        const h2 = 6 + r() * 12,
          w2 = w - 6;
        hi.add(wall, tint(xf(BOX(w2, h2, 14), cx, h + h2 / 2, -10), wallTint));
        top = h + h2;
        hi.add(D.roof, xf(BOX(w2 - 0.4, 0.3, 13.6), cx, top + 0.15, -10));
      }
      hi.add(D.roof, xf(BOX(w - 0.3, 0.3, 19.6), cx, h + 0.15, -10));
      if (type !== 'brick' && r() < 0.5) hi.add(D.roof, xf(BOX(Math.min(8, w * 0.4), 3, 6), cx + (r() - 0.5) * 3, top + 1.5, -12));
      if (type === 'tower' && r() < 0.3) hi.add(D.metal, xf(BOX(0.3, 10, 0.3), cx, top + 5, -10));
      // ground floor
      const baseCol = {brick: 0x5d4a40, stone: 0x8d877c, ribbon: 0xa3a39d, tower: 0x3b4047}[type];
      const trimCol = old ? (r() < 0.7 ? 0xece2c8 : 0x4a6556) : 0xd9dcdf;
      lo.add(D.trim, tint(xf(BOX(w, GF, 0.3), cx, GF / 2, 0.15), baseCol));
      for (const px of [x0 + 0.4, x0 + w - 0.4]) lo.add(D.trim, tint(xf(BOX(0.8, GF, 0.7), px, GF / 2, 0.35), shade(baseCol, 1.15)));
      lo.add(D.trim, tint(xf(BOX(w, 0.6, 0.9), cx, GF + 0.05, 0.45), trimCol));
      if (type === 'tower') {
        // tall lobby glass + canopy + sign
        const gw = w - 1.6,
          ge = xf(PLANE(gw, 6.6), cx, 0.3 + 3.3, 0.31);
        ge.attributes.uv.array.forEach((v, i, a) => {
          if (i % 2 === 0) a[i] = (v * gw) / 10;
        });
        lo.add(D.store, ge);
        lo.add(D.metal, xf(BOX(Math.min(10, w * 0.55), 0.3, 2.2), cx, 6.75, 1.1));
        const si = Math.floor(r() * D.SIGNS),
          sw = Math.min(7, w * 0.45);
        lo.add(D.sign, uvRect(xf(PLANE(sw, sw / 8), cx, 7.35, 0.32), 0, 1 - (si + 1) / D.SIGNS, 1, 1 - si / D.SIGNS));
      } else {
        const shops = w >= 15 ? 2 : 1,
          sw0 = (w - 0.8) / shops;
        for (let s = 0; s < shops; s++) {
          const sx0 = x0 + 0.4 + s * sw0,
            scx = sx0 + sw0 / 2,
            gw = sw0 - 0.8;
          const ge = xf(PLANE(gw, 5.6), scx, 0.3 + 2.8, 0.31);
          ge.attributes.uv.array.forEach((v, i, a) => {
            if (i % 2 === 0) a[i] = (v * gw) / 10;
          });
          lo.add(D.store, ge);
          if (s > 0) lo.add(D.trim, tint(xf(BOX(0.6, GF, 0.6), sx0, GF / 2, 0.3), shade(baseCol, 1.15)));
          const si = Math.floor(r() * D.SIGNS),
            sgw = Math.min(gw - 0.6, 7);
          lo.add(D.sign, uvRect(xf(PLANE(sgw, sgw / 8), scx, 7.3, 0.32), 0, 1 - (si + 1) / D.SIGNS, 1, 1 - si / D.SIGNS));
          if (r() < 0.7) {
            // awning
            const aw = gw + 0.2,
              ac = AWN[Math.floor(r() * AWN.length)],
              ang = Math.atan2(0.55, 1.6);
            const a1 = xf(BOX(aw, 0.06, 1.69), scx, 6.33, 1.1, ang, 0, 0),
              a2 = xf(BOX(aw, 0.42, 0.06), scx, 5.86, 1.92);
            for (const a of [a1, a2]) {
              a.attributes.uv.array.forEach((v, i, arr) => {
                if (i % 2 === 0) arr[i] = (v * aw) / 2;
              });
              lo.add(D.awning, tint(a, ac));
            }
          }
        }
      }
      // upper-floor details
      if (old) {
        hi.add(D.trim, tint(xf(BOX(w, 1.0, 0.25), cx, h - 1.5, 0.12), trimCol));
        hi.add(D.trim, tint(xf(BOX(w + 0.2, 0.7, 1.4), cx, h - 0.35, 0.6), trimCol));
        for (let bx = x0 + 0.75; bx < x0 + w; bx += 1.5) hi.add(D.trim, tint(xf(BOX(0.32, 0.75, 1.0), bx, h - 1.05, 0.5), trimCol));
        // pilaster strips between buildings
        hi.add(D.trim, tint(xf(BOX(0.5, h - GF - 1, 0.2), x0 + 0.25, (h + GF) / 2, 0.1), shade(trimCol, 0.92)));
      } else {
        hi.add(D.trim, tint(xf(BOX(w + 0.1, 0.6, 0.5), cx, h - 0.3, 0.2), trimCol));
      }
      if (type === 'brick' && r() < 0.85) {
        // fire escape spanning 2 bays
        const nb = w / BAY,
          b = Math.floor(r() * (nb - 1)),
          fx = x0 + b * BAY + 0.3,
          fw = 2 * BAY - 0.6,
          fcx = fx + fw / 2;
        for (let k = 0; k < st; k++) {
          const y = GF + k * FL + 0.45;
          hi.add(D.metal, xf(BOX(fw, 0.1, 1.3), fcx, y, 0.75));
          hi.add(D.metal, xf(BOX(fw, 0.08, 0.08), fcx, y + 1.05, 1.36));
          hi.add(D.metal, xf(BOX(fw, 0.06, 0.06), fcx, y + 0.55, 1.36));
          for (const ex of [fx, fx + fw]) {
            hi.add(D.metal, xf(BOX(0.08, 1.05, 0.08), ex, y + 0.52, 1.36));
            hi.add(D.metal, xf(BOX(0.07, 0.07, 1.3), ex, y + 1.05, 0.75));
          }
          for (let pp = 1; pp < 6; pp++) hi.add(D.metal, xf(BOX(0.04, 1.0, 0.04), fx + (fw * pp) / 6, y + 0.5, 1.36));
          if (k < st - 1) {
            const dx = fw - 1.4,
              ang = Math.atan2(FL, dx);
            hi.add(D.metal, xf(BOX(Math.hypot(dx, FL), 0.1, 0.6), fcx, y + FL / 2, 0.5, 0, 0, (k % 2 ? 1 : -1) * ang));
          }
        }
        hi.add(D.metal, xf(BOX(0.5, 2.4, 0.06), fx + fw - 0.6, GF - 0.7, 1.3));
      }
      if (old && r() < 0.4) {
        // vertical blade sign
        const bi = Math.floor(r() * D.BLADES),
          by = GF + 4.5,
          bz = 1.15,
          bxp = x0 + 1.2;
        hi.add(D.metal, xf(BOX(0.18, 5.2, 1.7), bxp, by, bz));
        for (const sgn of [1, -1])
          hi.add(
            D.blade,
            uvRect(xf(PLANE(1.5, 5.0), bxp + sgn * 0.1, by, bz, 0, (sgn * Math.PI) / 2, 0), bi / D.BLADES, 0, (bi + 1) / D.BLADES, 1)
          );
        hi.add(D.metal, xf(BOX(0.1, 0.1, 1.2), bxp, by + 2.7, 0.6));
      }
    }
    hi.flush(inner, {cast: false});
    lo.flush(inner, {cast: true});
    g.userData = {length: L, depth: 20, lots: lots.map(l => ({x0: l.x0 - L / 2, x1: l.x1 - L / 2, h: l.h, type: l.type}))};
    return g;
  }

  // ================================================================ SKYLINE
  // lofted rounded-square tower: rings = [[y, halfSize]], squircle exponent p
  function loft(rings, {N = 48, p = 4, uRep = 24, vS = 1 / 8.4} = {}) {
    const pos = [],
      uv = [],
      idx = [];
    rings.forEach(([y, s]) => {
      for (let k = 0; k <= N; k++) {
        const t = (k / N) * Math.PI * 2,
          c = Math.cos(t),
          sn = Math.sin(t),
          e = 2 / p;
        pos.push(s * Math.sign(c) * Math.pow(Math.abs(c), e), y, s * Math.sign(sn) * Math.pow(Math.abs(sn), e));
        uv.push((k / N) * uRep, y * vS);
      }
    });
    for (let j = 0; j < rings.length - 1; j++)
      for (let k = 0; k < N; k++) {
        const a = j * (N + 1) + k,
          b = a + 1,
          d = a + N + 1,
          c = d + 1;
        idx.push(a, c, b, a, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // Salesforce-Tower-like obelisk, ~132 tall, base 16 wide. Crown glows softly.
  function makeObelisk() {
    const g = new THREE.Group();
    g.name = 'obelisk';
    const tex = once('sfTex', () =>
      cv(
        256,
        256,
        (c, w, h) => {
          c.fillStyle = '#eceef0';
          c.fillRect(0, 0, w, h);
          for (let f = 0; f < 2; f++) {
            const y0 = f * 128,
              gr = c.createLinearGradient(0, y0 + 40, 0, y0 + 120);
            gr.addColorStop(0, '#a9bccd');
            gr.addColorStop(1, '#7a90a6');
            c.fillStyle = gr;
            c.fillRect(0, y0 + 44, w, 76);
            c.fillStyle = 'rgba(255,255,255,.55)';
            c.fillRect(0, y0 + 44, w, 4);
          }
          c.fillStyle = 'rgba(240,242,245,.8)';
          for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 5, h);
        },
        true
      )
    );
    const crownTex = once('sfCrown', () =>
      cv(
        128,
        128,
        (c, w, h) => {
          c.fillStyle = '#7d8a98';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#ffffff';
          for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 9, h);
          for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 7);
        },
        true
      )
    );
    const bodyM = M(0xffffff, {map: tex, roughness: 0.45, metalness: 0.1});
    const crownM = M(0xf4f6f8, {map: crownTex, emissive: 0xfff2d6, emissiveMap: crownTex, emissiveIntensity: 0.55, roughness: 0.5});
    const rings = [];
    for (const y of [0, 12, 30, 55, 80, 100, 112]) rings.push([y, 8 - 1.7 * Math.pow(y / 112, 1.35)]);
    const sTop = rings[rings.length - 1][1],
      cr = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      cr.push([112 + 20 * t, Math.max(0, sTop * Math.pow(Math.max(0, 1 - Math.pow(t, 2.3)), 0.55))]);
    }
    for (const [geo, mat] of [
      [loft(rings, {uRep: 28}), bodyM],
      [loft(cr, {uRep: 12, vS: 1 / 4}), crownM]
    ]) {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = false;
      m.receiveShadow = true;
      g.add(m);
    }
    const base = new THREE.Mesh(RBOX(19, 3, 19, 0.6), M(0x9aa0a6));
    base.position.y = 1.5;
    g.add(base);
    g.userData = {height: 132, halfWidth: 8};
    return g;
  }
  // Transamerica-Pyramid-like: white 4-sided pyramid (~92 tall incl. spire) with two side "wings".
  function makePyramid() {
    const g = new THREE.Group();
    g.name = 'pyramid';
    const tex = once('taTex', () => {
      const t = cv(
        128,
        128,
        (c, w, h) => {
          c.fillStyle = '#f3f1ea';
          c.fillRect(0, 0, w, h);
          for (let y = 0; y < 4; y++)
            for (let x = 0; x < 4; x++) {
              c.fillStyle = '#5d6e80';
              c.fillRect(x * 32 + 10, y * 32 + 9, 12, 16);
            }
        },
        true
      );
      t.repeat.set(28, 26);
      return t;
    });
    const white = M(0xffffff, {map: tex, roughness: 0.7}),
      plain = M(0xf3f1ea, {roughness: 0.7});
    const rb = 9,
      rt = 1.5,
      H = 72,
      hw = y => (rb + ((rt - rb) * y) / H) * Math.SQRT1_2;
    const body = new THREE.Mesh(xf(CYL(rt, rb, H, 4).rotateY(Math.PI / 4), 0, H / 2, 0), white);
    g.add(body);
    const B = new Bucket();
    B.add(plain, xf(CYL(0, rt, 20, 4).rotateY(Math.PI / 4), 0, H + 10, 0));
    for (const s of [-1, 1]) B.add(plain, xf(BOX(1.7, 24, 2.4), s * (hw(56) + 0.6), 44 + 12, 0)); // wings emerge from the faces
    B.add(M(0x8b9096), xf(BOX(15, 1.2, 15), 0, 0.6, 0));
    B.flush(g, {cast: false});
    body.castShadow = false;
    g.userData = {height: 92, halfWidth: hw(0)};
    return g;
  }
  // Dense downtown cluster ~width wide (default 160), z roughly -45..20. Obelisk at (obeliskX,-5) and pyramid
  // at (pyramidX, 22) (front row so it stays visible). Works as a far (150–250) or close (60–120) backdrop. castShadow false everywhere.
  // userData: {obelisk, pyramid} sub-groups.
  function makeSkyline({seed = 7, width = 160, count = 46, obeliskX = 0, pyramidX = -42} = {}) {
    const D = DT(),
      r = rng(seed),
      g = new THREE.Group();
    g.name = 'skyline';
    const B = new Bucket(),
      boxes = [
        [obeliskX, -5, 22, 22],
        [pyramidX, 16, 20, 30]
      ];
    const hit = (x, z, w, d) =>
      boxes.some(([bx, bz, bw, bd]) => Math.abs(x - bx) < (w + bw) / 2 + 1.5 && Math.abs(z - bz) < (d + bd) / 2 + 1.5);
    const wallFor = () => {
      const t = r();
      return t < 0.45 ? D.curtain : t < 0.68 ? D.ribbon : t < 0.82 ? D.stoneCream : t < 0.92 ? D.stoneGray : D.brickBrown;
    };
    const tints = {curtain: [0xd6e6f5, 0xbfd9df, 0xe8e8e8, 0xc9d2e8, 0xe8dcc8, 0xa9c4dc], ribbon: [0xffffff, 0xeee3cf, 0xdfe6ea, 0xf3e9d8]};
    let placed = 0;
    for (let tries = 0; tries < 2000 && placed < count; tries++) {
      const w = (3 + Math.floor(r() * 5)) * BAY,
        d = 9 + Math.floor(r() * 4) * 3;
      const x = (r() - 0.5) * (width - w),
        z = -45 + r() * 62;
      if (hit(x, z, w, d)) continue;
      boxes.push([x, z, w, d]);
      placed++;
      const f = Math.max(0, 1 - Math.abs(x - obeliskX * 0.5) / (width * 0.55));
      const h = 26 + 84 * Math.pow(f, 1.1) * (0.35 + 0.65 * r()) * (z > 5 ? 0.75 : 1);
      const wall = wallFor(),
        tl = wall === D.curtain ? tints.curtain : tints.ribbon,
        tc = tl[Math.floor(r() * tl.length)];
      const add = geo => {
        if (wall.vertexColors) tint(geo, tc);
        B.add(wall, geo);
      };
      add(xf(BOX(w, h, d), x, h / 2, z));
      let top = h;
      if (h > 55 && r() < 0.45) {
        const h2 = 8 + r() * 16;
        add(xf(BOX(w - 6, h2, d - 4), x, h + h2 / 2, z));
        top += h2;
        B.add(D.roof, xf(BOX(w - 6.2, 0.4, d - 4.2), x, top, z));
      }
      B.add(D.roof, xf(BOX(w - 0.2, 0.4, d - 0.2), x, h, z));
      const t2 = r();
      if (t2 < 0.12 && wall !== D.curtain) B.add(D.roof, xf(CYL(0, Math.min(w, d) * 0.55, 8, 4).rotateY(Math.PI / 4), x, top + 4, z));
      else if (t2 < 0.32) B.add(D.metal, xf(BOX(0.4, 8 + r() * 8, 0.4), x, top + 6, z));
      else if (t2 < 0.6) B.add(D.roof, xf(BOX(w * 0.4, 3, d * 0.4), x, top + 1.5, z));
    }
    B.flush(g, {cast: false, receive: true});
    const ob = makeObelisk();
    ob.position.set(obeliskX, 0, -5);
    g.add(ob);
    const py = makePyramid();
    py.position.set(pyramidX, 0, 22);
    g.add(py);
    g.traverse(o => {
      if (o.isMesh) o.castShadow = false;
    });
    g.userData = {obelisk: ob, pyramid: py, width};
    return g;
  }

  // ================================================================ GOLDEN GATE
  // ~272 long along x (anchorages at x=±132), towers at x=±75 (~70 tall), deck top y≈22.6, width ≈11 (z).
  // y=0 is the water line. castShadow false. userData: {deckY, towerX, towerTop}
  function makeGoldenGate() {
    const g = new THREE.Group();
    g.name = 'goldenGate';
    const flute = once('ggFlute', () =>
      cv(
        64,
        64,
        (c, w, h) => {
          c.fillStyle = '#ffffff';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#c9c9c9';
          c.fillRect(8, 0, 10, h);
          c.fillRect(40, 0, 10, h);
        },
        true
      )
    );
    const truss = once('ggTruss', () =>
      cv(
        128,
        64,
        (c, w, h) => {
          c.fillStyle = '#7a7a7a';
          c.fillRect(0, 0, w, h);
          c.strokeStyle = '#ffffff';
          c.lineWidth = 9;
          c.beginPath();
          c.moveTo(0, 4);
          c.lineTo(w, 4);
          c.moveTo(0, h - 4);
          c.lineTo(w, h - 4);
          c.moveTo(0, 4);
          c.lineTo(64, h - 4);
          c.lineTo(128, 4);
          c.moveTo(0, 0);
          c.lineTo(0, h);
          c.moveTo(64, 0);
          c.lineTo(64, h);
          c.stroke();
        },
        true
      )
    );
    const OR = 0xd8492f;
    const orange = M(OR, {map: flute, roughness: 0.7});
    orange.userData.tri = {su: 1 / 3};
    const orangeP = M(OR, {roughness: 0.7});
    const trussM = M(OR, {map: truss, roughness: 0.75});
    trussM.userData.tri = {su: 1 / 6, sv: 1 / 3, roof: [0.5, 0.02]};
    const conc = M(0xb9b4aa),
      road = M(0x55585c, {roughness: 0.9});
    const B = new Bucket();
    const DY = 22,
      TX = 75,
      TOP = 70,
      CZ = 5.6,
      AX = 132;
    for (const tx of [-TX, TX]) {
      B.add(conc, xf(RBOX(10, 5, 17, 0.6), tx, 2.5, 0));
      for (const z of [-CZ, CZ]) {
        const segs = [
          [4, 26, 3.8, 3.0],
          [26, 44, 3.3, 2.7],
          [44, 58, 2.9, 2.4],
          [58, TOP, 2.5, 2.1]
        ];
        for (const [y0, y1, wx, wz] of segs) B.add(orange, xf(BOX(wx, y1 - y0, wz), tx, (y0 + y1) / 2, z));
        B.add(orangeP, xf(BOX(2.9, 1.2, 2.5), tx, TOP + 0.6, z)); // saddle cap
      }
      for (const [y, hh] of [
        [30, 3.2],
        [45, 2.8],
        [58.5, 2.6],
        [68.5, 3.0]
      ]) {
        B.add(orange, xf(BOX(2.2, hh, 2 * CZ), tx, y, 0));
        B.add(orangeP, xf(BOX(1.0, hh * 0.55, 2 * CZ - 2.2), tx + 1.15, y - hh * 0.1, 0)); // deco step
        B.add(orangeP, xf(BOX(1.0, hh * 0.55, 2 * CZ - 2.2), tx - 1.15, y - hh * 0.1, 0));
      }
      // X bracing below the deck
      for (const s of [-1, 1]) B.add(orangeP, xf(BOX(0.9, Math.hypot(2 * CZ, 15), 0.9), tx, 12.5, 0, s * Math.atan2(2 * CZ, 15), 0, 0));
    }
    // deck
    B.add(road, xf(BOX(2 * AX, 0.5, 9.6), 0, DY + 0.35, 0));
    for (const z of [-4.9, 4.9]) B.add(trussM, xf(BOX(2 * AX, 2.6, 0.35), 0, DY - 1.0, z));
    B.add(orangeP, xf(BOX(2 * AX, 0.4, 9.8), 0, DY - 2.2, 0));
    for (const z of [-4.75, 4.75]) B.add(orangeP, xf(BOX(2 * AX, 0.7, 0.15), 0, DY + 0.95, z));
    // anchorages
    for (const s of [-1, 1]) B.add(conc, xf(RBOX(12, DY + 3, 16, 0.8), s * AX, (DY + 3) / 2, 0));
    // cables + hangers
    const cy = x => {
      const ax = Math.abs(x);
      if (ax <= TX) return DY + 2 + (TOP - DY - 2) * Math.pow(ax / TX, 2);
      const t = (ax - TX) / (AX - TX);
      return lerp(TOP, DY + 3, t) - 6 * Math.sin(Math.PI * t);
    };
    for (const z of [-CZ, CZ]) {
      const pts = [];
      for (let i = 0; i <= 120; i++) {
        const x = -AX + (2 * AX * i) / 120;
        pts.push(new THREE.Vector3(x, cy(x) + 0.5, z));
      }
      B.add(orangeP, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.45, 6, false));
      for (let x = -AX + 4; x < AX - 4; x += 3.2) {
        const top = cy(x),
          len = top - (DY + 0.8);
        if (len < 0.6 || Math.abs(Math.abs(x) - TX) < 2) continue;
        B.add(orangeP, xf(BOX(0.12, len, 0.12), x, DY + 0.8 + len / 2, z));
      }
    }
    B.flush(g, {cast: false});
    g.userData = {deckY: DY + 0.6, towerX: TX, towerTop: TOP, length: 2 * AX + 12};
    return g;
  }

  // ================================================================ HILLS
  // Backdrop ~400 wide (x), z -70..+70, front edge (z=+70) at y=0, peaks ~25–55. castShadow false.
  // userData.heightAt(x,z) -> local height.
  function makeHills({seed = 5, width = 400, houses = true} = {}) {
    const r = rng(seed),
      g = new THREE.Group();
    g.name = 'hills';
    const bumps = [];
    for (let i = 0; i < 16; i++) bumps.push([(r() - 0.5) * width * 1.1, -75 + r() * 75, 40 + r() * 60, 10 + r() * 26]);
    const D2 = 140;
    const H = (x, z) => {
      let h = 0;
      for (const [bx, bz, rad, hh] of bumps) {
        const d2 = ((x - bx) ** 2 + (z - bz) ** 2) / (rad * rad);
        h += hh * Math.exp(-d2);
      }
      h += 2.5 * Math.sin(x * 0.05 + seed) * Math.sin(z * 0.07);
      const t = Math.min(1, Math.max(0, (D2 / 2 - z) / 45));
      return Math.max(0, h * t * t * (3 - 2 * t));
    };
    const geo = new THREE.PlaneGeometry(width, D2, 110, 40);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position,
      col = new Float32Array(p.count * 3),
      c = new THREE.Color();
    const gold = new THREE.Color(0xc9b469),
      green = new THREE.Color(0x87964a),
      dark = new THREE.Color(0x5f7a3a);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        h = H(x, z);
      p.setY(i, h);
      const n = 0.5 + 0.5 * Math.sin(x * 0.031 + z * 0.047 + seed) * Math.cos(x * 0.017 - z * 0.029);
      c.copy(gold).lerp(green, n * 0.8);
      if (h < 8) c.lerp(dark, ((8 - h) / 8) * 0.5);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, M(0xffffff, {vertexColors: true, roughness: 0.95}));
    ground.receiveShadow = true;
    g.add(ground);
    // tree clumps
    const NT = 700,
      trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), M(0x3d6a33, {roughness: 0.9, flatShading: true}), NT);
    const o = new THREE.Object3D(),
      tc = new THREE.Color();
    let k = 0;
    for (let tries = 0; tries < 4000 && k < NT; tries++) {
      const x = (r() - 0.5) * width,
        z = -D2 / 2 + r() * (D2 - 20),
        h = H(x, z);
      const moist = Math.sin(x * 0.045 + 1.3 * seed) * Math.cos(z * 0.06 + seed);
      if (moist < 0.35 || h < 1) continue;
      const s = 1.2 + r() * 1.8;
      o.position.set(x, h + s * 0.15, z);
      o.scale.set(s, s * (0.8 + r() * 0.4), s);
      o.rotation.set(0, r() * 6, 0);
      o.updateMatrix();
      trees.setMatrixAt(k, o.matrix);
      trees.setColorAt(k, tc.setHSL(0.28 + r() * 0.06, 0.35 + r() * 0.15, 0.25 + r() * 0.1));
      k++;
    }
    trees.count = k;
    g.add(trees);
    if (houses) {
      const NH = 160,
        hm = new THREE.InstancedMesh(BOX(1, 1, 1).translate(0, 0.5, 0), M(0xffffff, {roughness: 0.8}), NH),
        pc = [0xf7e2b0, 0xf4c7c3, 0xcfe3f2, 0xd9f0d8, 0xf2f0ea, 0xe9d7f2, 0xf9f3c8];
      let j = 0;
      for (let tries = 0; tries < 5000 && j < NH; tries++) {
        const x = (r() - 0.5) * width * 0.9,
          z = -20 + r() * 70,
          h = H(x, z);
        if (h < 2 || h > 26 || Math.sin(x * 0.02 + seed) < -0.2) continue;
        o.position.set(x, h - 0.5, z);
        o.scale.set(2.2 + r() * 2, 2 + r() * 2, 2.5 + r() * 2);
        o.rotation.set(0, (r() - 0.5) * 0.3, 0);
        o.updateMatrix();
        hm.setMatrixAt(j, o.matrix);
        hm.setColorAt(j, tc.set(pc[Math.floor(r() * pc.length)]));
        j++;
      }
      hm.count = j;
      g.add(hm);
    }
    g.traverse(m => {
      if (m.isMesh) m.castShadow = false;
    });
    g.userData = {heightAt: H, width, depth: D2};
    return g;
  }

  // ================================================================ FOG BANK ("Karl")
  // Row of soft white sprites along x, centred on 0, ~15 tall (y 0..15). userData.sprites for animation
  // (each has userData.base position; drift with sprite.position.x = base.x + sin(t)...).
  function makeFogBank(width = 200, {seed = 3, opacity = 0.85, height = 15} = {}) {
    const r = rng(seed),
      g = new THREE.Group();
    g.name = 'fogBank';
    const tex = once('fogTex', () => {
      const t = cv(256, 256, (c, w, h) => {
        const rr = rng(99);
        for (let i = 0; i < 9; i++) {
          const x = 70 + rr() * 116,
            y = 90 + rr() * 80,
            rad = 50 + rr() * 50;
          const gr = c.createRadialGradient(x, y, 0, x, y, rad);
          gr.addColorStop(0, 'rgba(255,255,255,.55)');
          gr.addColorStop(0.6, 'rgba(255,255,255,.22)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = gr;
          c.fillRect(0, 0, w, h);
        }
      });
      return t;
    });
    const sprites = [];
    const n = Math.max(3, Math.ceil(width / 9));
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < n; i++) {
        const mat = new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          fog: false,
          opacity: opacity * (row ? 0.8 : 1),
          color: row ? 0xf4f7fa : 0xffffff
        });
        const s = new THREE.Sprite(mat);
        const sw = 22 + r() * 16,
          sh = height * (0.85 + r() * 0.35);
        s.scale.set(sw, sh, 1);
        s.position.set(
          -width / 2 + ((i + 0.5) * width) / n + (r() - 0.5) * 5,
          sh * 0.42 + row * height * 0.25,
          (row ? -6 : 0) + (r() - 0.5) * 4
        );
        s.userData.base = s.position.clone();
        s.renderOrder = 2;
        g.add(s);
        sprites.push(s);
      }
    g.userData = {sprites, width, height};
    return g;
  }

  // ================================================================ PALM (Canary Island date palm)
  // ~9.5 tall, trunk radius ~1.1 at base. userData.crown: local crown centre (for sway pivots: userData.fronds mesh).
  function makePalm({seed = 1, height = 1} = {}) {
    const r = rng(seed),
      g = new THREE.Group();
    g.name = 'palm';
    const bark = once('palmBark', () => {
      const t = cv(
        128,
        128,
        (c, w, h) => {
          c.fillStyle = '#8a6a48';
          c.fillRect(0, 0, w, h);
          for (let y = -32; y < h + 32; y += 32)
            for (let x = -32; x < w + 32; x += 32) {
              const ox = (y / 32) % 2 ? 16 : 0;
              c.fillStyle = '#6d5236';
              c.beginPath();
              c.moveTo(x + ox, y);
              c.lineTo(x + ox + 16, y + 16);
              c.lineTo(x + ox, y + 32);
              c.lineTo(x + ox - 16, y + 16);
              c.fill();
              c.fillStyle = '#a5845d';
              c.beginPath();
              c.moveTo(x + ox, y + 5);
              c.lineTo(x + ox + 11, y + 16);
              c.lineTo(x + ox, y + 27);
              c.lineTo(x + ox - 11, y + 16);
              c.fill();
            }
        },
        true
      );
      t.repeat.set(5, 7);
      return t;
    });
    const frondTex = once('palmFrond', () => {
      const t = cv(128, 512, (c, w, h) => {
        const rr = rng(5);
        c.clearRect(0, 0, w, h);
        for (let y = 30; y < h - 6; y += 7) {
          const len = (w / 2 - 4) * Math.sin(Math.PI * Math.min(1, ((h - y) / h) * 1.05)) ** 0.5;
          for (const s of [-1, 1]) {
            c.strokeStyle = `hsl(${95 + rr() * 20},${45 + rr() * 15}%,${26 + rr() * 14}%)`;
            c.lineWidth = 4;
            c.beginPath();
            c.moveTo(w / 2, y);
            c.lineTo(w / 2 + s * len, y - len * 0.55);
            c.stroke();
          }
        }
        c.strokeStyle = '#7b8a3a';
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(w / 2, 0);
        c.lineTo(w / 2, h);
        c.stroke();
      });
      t.anisotropy = 8;
      return t;
    });
    const trunkH = 6.6 * height;
    const prof = [
      [1.25, 0],
      [1.05, 0.5],
      [0.95, 1.4],
      [0.9, trunkH * 0.7],
      [0.98, trunkH - 0.9],
      [1.3, trunkH - 0.2],
      [1.25, trunkH + 0.3],
      [0.85, trunkH + 0.7],
      [0.3, trunkH + 0.85]
    ];
    const trunk = new THREE.Mesh(
      new THREE.LatheGeometry(
        prof.map(([x, y]) => new THREE.Vector2(x, y)),
        16
      ),
      M(0xffffff, {map: bark, roughness: 0.95})
    );
    trunk.castShadow = trunk.receiveShadow = true;
    g.add(trunk);
    // fronds: V-folded arching ribbons merged into one mesh
    const pos = [],
      uv = [],
      idx = [];
    const top = new THREE.Vector3(0, trunkH + 0.55, 0);
    const frond = (az, elev, droop, len, wid) => {
      const segs = 12,
        base = pos.length / 3;
      let px = 0.4,
        py = 0,
        a = elev;
      for (let i = 0; i <= segs; i++) {
        const s = i / segs,
          wv = wid * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08 + 0.04)), 0.6) * (1 - 0.25 * s),
          fold = wv * 0.28;
        if (i > 0) {
          a = elev - droop * s * s - 0.3 * s;
          px += (Math.cos(a) * len) / segs;
          py += (Math.sin(a) * len) / segs;
        }
        const ca = Math.cos(az),
          sa = Math.sin(az);
        for (const [lat, dy, u] of [
          [-wv / 2, -fold, 0],
          [0, 0, 0.5],
          [wv / 2, -fold, 1]
        ]) {
          // local (px, py+dy, lat) rotated about y by az
          pos.push(top.x + px * ca - lat * sa, top.y + py + dy, top.z - px * sa - lat * ca);
          uv.push(u, 1 - s);
        }
        if (i < segs) {
          const b = base + i * 3;
          idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5);
        }
      }
    };
    const NF = 14;
    for (let i = 0; i < NF; i++) frond((i / NF) * Math.PI * 2 + r() * 0.3, 0.55 + r() * 0.45, 1.2 + r() * 0.6, 4.8 + r() * 1.1, 1.9);
    for (let i = 0; i < 7; i++) frond((i / 7) * Math.PI * 2 + 0.3 + r() * 0.3, -0.05 + r() * 0.2, 1.0 + r() * 0.4, 4.2 + r() * 0.8, 1.7);
    for (let i = 0; i < 4; i++) frond((i / 4) * Math.PI * 2 + r(), 1.2, 0.9, 3.2, 1.4);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    fg.setIndex(idx);
    fg.computeVertexNormals();
    const fm = new THREE.Mesh(fg, M(0xffffff, {map: frondTex, alphaTest: 0.45, side: DS, roughness: 0.8}));
    fm.castShadow = true;
    fm.receiveShadow = true;
    g.add(fm);
    g.userData = {crown: top.clone(), fronds: fm, height: trunkH + 3};
    return g;
  }

  // ================================================================ STREET LAMP (ornate SF green)
  // ~7.0 tall. userData.light: local position of the lantern centre; userData.glass: the glowing material.
  function makeStreetLamp() {
    const g = new THREE.Group();
    g.name = 'streetLamp';
    const green = once('lampGreen', () => M(0x1f4733, {roughness: 0.45, metalness: 0.35}));
    const glass = M(0xfff1cf, {emissive: 0xffd58a, emissiveIntensity: 0.35, roughness: 0.2, transparent: true, opacity: 0.92});
    const B = new Bucket();
    B.add(green, xf(CYL(0.55, 0.68, 0.35, 8), 0, 0.175, 0));
    B.add(green, xf(CYL(0.4, 0.5, 1.1, 8), 0, 0.9, 0));
    B.add(green, xf(CYL(0.5, 0.5, 0.14, 8), 0, 1.5, 0));
    B.add(green, xf(CYL(0.3, 0.42, 0.3, 8), 0, 1.7, 0));
    B.add(green, xf(CYL(0.13, 0.18, 4.4, 10), 0, 4.0, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      B.add(green, xf(BOX(0.06, 3.6, 0.06), Math.cos(a) * 0.17, 3.8, Math.sin(a) * 0.17, 0, -a, 0));
    } // fluting
    for (const y of [2.1, 4.0, 5.9]) B.add(green, xf(CYL(0.22, 0.22, 0.12, 10), 0, y, 0));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      B.add(
        green,
        xf(
          new THREE.TorusGeometry(0.26, 0.045, 6, 12, Math.PI * 1.2),
          Math.cos(a) * 0.28,
          6.0,
          Math.sin(a) * 0.28,
          0,
          -a + Math.PI / 2,
          Math.PI / 2 + 0.3
        )
      );
    }
    B.add(green, xf(CYL(0.42, 0.16, 0.4, 8), 0, 6.3, 0));
    B.add(glass, xf(CYL(0.5, 0.32, 1.0, 6), 0, 7.0, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      B.add(green, xf(BOX(0.06, 1.05, 0.06), Math.cos(a) * 0.43, 7.0, Math.sin(a) * 0.43, 0, 0, -Math.cos(a) * 0.17));
    }
    B.add(green, xf(CYL(0.36, 0.58, 0.14, 6), 0, 7.55, 0));
    B.add(green, xf(new THREE.ConeGeometry(0.5, 0.45, 6), 0, 7.83, 0));
    B.add(green, xf(new THREE.SphereGeometry(0.1, 8, 6), 0, 8.12, 0));
    for (const m of B.flush(g)) m.geometry.scale(0.86, 0.86, 0.86);
    g.userData = {light: new THREE.Vector3(0, 6.0, 0), glass, height: 7.0};
    return g;
  }

  // ================================================================ text plate helper
  function textTex(key, w, h, bg, fg, text, font, border = null) {
    return once(key, () =>
      cv(w, h, c => {
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
        if (border) {
          c.strokeStyle = border;
          c.lineWidth = Math.max(3, h * 0.06);
          c.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16);
        }
        c.fillStyle = fg;
        c.font = font;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(text, w / 2, h * 0.54, w * 0.92);
      })
    );
  }
  function wheelSet(B, mat, hubMat, list, rad, wid) {
    for (const [x, y, z] of list) {
      B.add(mat, xf(CYL(rad, rad, wid, 18), x, y, z, 0, 0, Math.PI / 2));
      B.add(hubMat, xf(CYL(rad * 0.5, rad * 0.5, wid + 0.04, 12), x, y, z, 0, 0, Math.PI / 2));
    }
  }

  // ================================================================ CABLE CAR
  // Classic SF cable car, 9.3 long (z), 3.4 wide, roof top ≈6.1. Floor top y=1.2. Nose +z.
  // userData: {floorY, length, wheels:[] (none animated; static merged), grip: lever position}
  function makeCableCar() {
    const g = new THREE.Group();
    g.name = 'cableCar';
    const red = M(0xa3182a, {roughness: 0.45}),
      cream = M(0xf2e6c6, {roughness: 0.6}),
      gold = M(0xd8a531, {roughness: 0.35, metalness: 0.5});
    const wood = M(0x8a5a32, {roughness: 0.7}),
      brass = M(0xd2ab55, {roughness: 0.3, metalness: 0.7}),
      dark = M(0x1e1e22, {roughness: 0.7});
    const glass = M(0x3d5670, {roughness: 0.15, metalness: 0.1});
    const sign = M(0xffffff, {
      map: textTex('ccSign', 1024, 128, '#f3e8c8', '#7d1620', 'POWELL & HYDE', 'bold 92px Georgia, "Times New Roman", serif'),
      roughness: 0.6
    });
    const num = M(0xffffff, {map: textTex('ccNum', 128, 128, '#a3182a', '#f3d27a', '12', 'bold 86px Georgia, serif'), roughness: 0.5});
    const B = new Bucket();
    const L = 9.3,
      W = 3.4,
      HL = L / 2;
    // running gear
    B.add(dark, xf(BOX(2.8, 0.5, 7.6), 0, 0.75, 0));
    wheelSet(
      B,
      dark,
      gold,
      [
        [-1.2, 0.5, 2.8],
        [1.2, 0.5, 2.8],
        [-1.2, 0.5, -2.8],
        [1.2, 0.5, -2.8]
      ],
      0.5,
      0.3
    );
    B.add(wood, xf(RBOX(W, 0.25, L, 0.06), 0, 1.08, 0));
    for (const s of [-1, 1]) B.add(wood, xf(BOX(0.4, 0.1, 7.2), s * (W / 2 + 0.2), 0.78, 0));
    // enclosed centre cabin z -2.2..2.2
    B.add(red, xf(RBOX(W - 0.2, 1.5, 4.4, 0.1), 0, 1.95, 0));
    B.add(gold, xf(BOX(W - 0.14, 0.1, 4.46), 0, 2.45, 0));
    B.add(gold, xf(BOX(W - 0.14, 0.06, 4.46), 0, 1.4, 0));
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 5; i++) B.add(cream, xf(BOX(0.14, 2.3, 0.16), s * (W / 2 - 0.15), 3.85, -2.2 + i * 0.88));
      B.add(glass, xf(PLANE(4.4, 2.1), s * (W / 2 - 0.2), 3.85, 0, 0, (s * Math.PI) / 2, 0));
      B.add(cream, xf(BOX(0.16, 0.3, 4.4), s * (W / 2 - 0.15), 2.8, 0));
      B.add(cream, xf(BOX(0.12, 0.65, 4.5), s * (W / 2 - 0.12), 5.25, 0)); // letterboard
      B.add(sign, xf(PLANE(4.3, 0.54), s * (W / 2 - 0.05), 5.25, 0, 0, (s * Math.PI) / 2, 0));
      // cabin end walls with a window
      B.add(cream, xf(BOX(W - 0.3, 2.3, 0.12), 0, 3.85, s * 2.2));
      B.add(glass, xf(PLANE(1.6, 1.5), 0, 4.05, s * 2.27, 0, s > 0 ? 0 : Math.PI, 0));
    }
    // open sections (outward-facing benches + brass poles)
    for (const s of [-1, 1]) {
      const zc = s * 3.15;
      B.add(red, xf(RBOX(2.4, 0.75, 1.9, 0.06), 0, 1.6, zc));
      B.add(cream, xf(BOX(0.25, 1.2, 1.8), 0, 2.55, zc));
      for (const sx of [-1, 1]) B.add(wood, xf(RBOX(0.9, 0.14, 1.85, 0.04), sx * 0.62, 2.02, zc));
      for (const sx of [-1, 1])
        for (const z of [2.4, 3.3, 4.1]) B.add(brass, xf(CYL(0.055, 0.055, 3.95, 8), sx * (W / 2 - 0.12), 3.2, s * z));
      // end dash
      B.add(red, xf(RBOX(W - 0.2, 1.3, 0.18, 0.06), 0, 1.85, s * (HL - 0.1)));
      B.add(gold, xf(BOX(W - 0.1, 0.08, 0.22), 0, 2.4, s * (HL - 0.1)));
      B.add(num, xf(PLANE(0.6, 0.6), 0, 1.85, s * (HL - 0.005), 0, s > 0 ? 0 : Math.PI, 0));
      B.add(gold, xf(CYL(0.18, 0.18, 0.12, 12), 0.9, 2.1, s * (HL + 0.02), Math.PI / 2, 0, 0)); // lamp rim
      B.add(cream, xf(BOX(1.8, 0.5, 0.1), 0, 5.55, s * (HL + 0.05))); // roof destination board
      B.add(sign, xf(PLANE(1.7, 0.22), 0, 5.55, s * (HL + 0.11), 0, s > 0 ? 0 : Math.PI, 0));
    }
    // roof
    B.add(red, xf(RBOX(W + 0.2, 0.16, L + 0.2, 0.05), 0, 5.62, 0));
    B.add(cream, xf(RBOX(W + 0.1, 0.3, L + 0.1, 0.12), 0, 5.85, 0));
    B.add(cream, xf(RBOX(1.9, 0.35, 6.6, 0.14), 0, 6.1, 0));
    B.add(dark, xf(BOX(1.95, 0.12, 6.4), 0, 6.0, 0));
    // grip lever in front section
    B.add(dark, xf(BOX(0.12, 2.2, 0.12), 0.2, 2.2, 3.7, -0.15, 0, 0));
    B.flush(g);
    const lamp = new THREE.Mesh(CYL(0.13, 0.13, 0.1, 12), M(0xfff3c4, {emissive: 0xffe9a0, emissiveIntensity: 0.8}));
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0.9, 2.1, HL + 0.09);
    g.add(lamp);
    g.userData = {floorY: 1.2, length: L + 0.2, width: W + 0.4, grip: new THREE.Vector3(0.2, 3.3, 3.7)};
    return g;
  }

  // ================================================================ MUNI STREETCAR (F-line PCC style)
  // ~14 long (z), 3.4 wide, roof ≈5.6 (trolley pole to ≈9). Livery: 'green' (green/cream) or 'orange'.
  // userData: {floorY, length, pole (mesh), poleTip: local Vector3 of the trolley shoe}
  function makeMuniStreetcar({livery = 'green', number = '1062'} = {}) {
    const g = new THREE.Group();
    g.name = 'muniStreetcar';
    const lv = {green: [0x2f6b45, 0xefe6c8, 0x1e4630], orange: [0xe5762a, 0xf3e9d2, 0x9a3b16], red: [0xb02a2e, 0xf2e6c8, 0x6e1518]}[
      livery
    ] || [0x2f6b45, 0xefe6c8, 0x1e4630];
    const low = M(lv[0], {roughness: 0.45}),
      band = M(lv[1], {roughness: 0.55}),
      stripe = M(lv[2], {roughness: 0.5});
    const dark = M(0x1d1e22, {roughness: 0.7}),
      glass = M(0x2f4458, {roughness: 0.12, metalness: 0.15}),
      chrome = M(0xdfe3e8, {roughness: 0.25, metalness: 0.6});
    const dest = M(0xffffff, {
      map: textTex('scDest', 512, 96, '#111111', '#ffcc33', 'F  MARKET', 'bold 64px Helvetica, Arial, sans-serif'),
      emissive: 0xffffff,
      emissiveMap: textTex('scDest', 512, 96),
      emissiveIntensity: 0.45
    });
    const numM = M(0xffffff, {
      map: textTex(
        'scNum' + number,
        256,
        96,
        '#' + new THREE.Color(lv[1]).getHexString(),
        '#222222',
        number,
        'bold 70px Helvetica, Arial, sans-serif'
      )
    });
    const B = new Bucket();
    const L = 14,
      W = 3.4,
      HL = L / 2,
      R = 1.55;
    // stadium plan shape (x across, y = z along length)
    const plan = inset => {
      const s = new THREE.Shape(),
        w = W / 2 - inset,
        h = HL - R,
        rr = R - inset;
      s.moveTo(w, -h);
      s.lineTo(w, h);
      s.absellipse(0, h, w, rr, 0, Math.PI, false);
      s.lineTo(-w, -h);
      s.absellipse(0, -h, w, rr, Math.PI, 2 * Math.PI, false);
      return s;
    };
    const slab = (inset, y0, y1, mat, bevel = 0) => {
      const geo = new THREE.ExtrudeGeometry(plan(inset), {
        depth: y1 - y0,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 3,
        curveSegments: 14
      });
      geo.rotateX(-Math.PI / 2);
      B.add(mat, xf(geo, 0, y0, 0));
    };
    // NB: rotateX(-90°) maps shape y -> -z, symmetric so fine.
    slab(0, 0.9, 2.9, low);
    slab(-0.03, 2.05, 2.25, stripe);
    slab(0, 2.9, 3.05, band);
    slab(0.05, 3.05, 4.65, glass);
    slab(0, 4.65, 5.05, band);
    slab(0.12, 5.05, 5.3, band, 0.18);
    // window posts along the straight sides
    const hs = HL - R;
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 8; i++) B.add(band, xf(BOX(0.12, 1.62, 0.22), s * (W / 2 - 0.02), 3.85, -hs + (i * 2 * hs) / 8));
      B.add(numM, xf(PLANE(1.4, 0.52), s * (W / 2 + 0.02), 1.55, -hs + 1.6, 0, (s * Math.PI) / 2, 0));
      B.add(dark, xf(BOX(0.06, 1.9, 1.5), W / 2 + 0.01, 1.95, hs - 1.2)); // front door (right side)
    }
    // nose: windshield posts, headlight, destination sign, bumpers
    for (const s of [-1, 1]) {
      for (const a of [-0.9, 0, 0.9]) {
        const x = Math.sin(a) * (W / 2 - 0.03),
          z = s * (hs + Math.cos(a) * R - 0.03);
        B.add(band, xf(BOX(0.14, 1.62, 0.14), x, 3.85, z));
      }
      B.add(dest, xf(PLANE(1.6, 0.32), 0, 4.85, s * (HL + 0.01), 0, s > 0 ? 0 : Math.PI, 0));
      B.add(chrome, xf(RBOX(W - 0.5, 0.3, 0.4, 0.1), 0, 1.0, s * (HL - 0.05)));
      B.add(chrome, xf(CYL(0.22, 0.22, 0.12, 14), 0, 2.55, s * (HL + 0.02), Math.PI / 2, 0, 0));
    }
    // trucks + wheels
    for (const z of [-4, 4]) {
      B.add(dark, xf(BOX(2.6, 0.6, 3.2), 0, 0.6, z));
      wheelSet(
        B,
        dark,
        chrome,
        [
          [-1.15, 0.45, z - 1],
          [1.15, 0.45, z - 1],
          [-1.15, 0.45, z + 1],
          [1.15, 0.45, z + 1]
        ],
        0.45,
        0.3
      );
    }
    // roof gear: trolley base + resistor box
    B.add(dark, xf(BOX(1.4, 0.4, 3.0), 0, 5.5, -1));
    B.add(dark, xf(BOX(0.7, 0.35, 0.9), 0, 5.55, -4.6));
    B.flush(g);
    const head = new THREE.Mesh(CYL(0.16, 0.16, 0.06, 14), M(0xfff7d6, {emissive: 0xfff0b0, emissiveIntensity: 1}));
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 2.55, HL + 0.1);
    g.add(head);
    // trolley pole: from (0,5.7,-4.6) trailing back & up to the wire at y≈9.2
    const poleLen = 9.4,
      ang = Math.asin((9.2 - 5.75) / poleLen);
    const pole = new THREE.Mesh(CYL(0.05, 0.07, poleLen, 6).translate(0, poleLen / 2, 0), dark);
    pole.position.set(0, 5.75, -4.6);
    pole.rotation.x = -(Math.PI / 2 - ang);
    g.add(pole);
    const tip = new THREE.Vector3(0, 9.2, -4.6 - Math.cos(ang) * poleLen);
    g.userData = {floorY: 1.1, length: L, width: W, pole, poleTip: tip, wireY: 9.25};
    return g;
  }

  // ================================================================ PARKED CAR
  // Rounded hatchback, 4.5 long (z), 2.1 wide, 1.9 tall. Nose +z.
  function makeParkedCar({color = 0x3b7dd8, seed = 1} = {}) {
    const g = new THREE.Group();
    g.name = 'parkedCar';
    const paint = M(color, {roughness: 0.35, metalness: 0.2}),
      glass = M(0x26384a, {roughness: 0.1, metalness: 0.2});
    const dark = M(0x1c1c1f, {roughness: 0.8}),
      chrome = M(0xd5d9de, {roughness: 0.3, metalness: 0.6});
    const head = M(0xfff8e4, {emissive: 0xfff2c8, emissiveIntensity: 0.25, roughness: 0.2}),
      tail = M(0xd0222b, {emissive: 0x6a0b0f, emissiveIntensity: 0.4, roughness: 0.3});
    const B = new Bucket();
    B.add(paint, xf(RBOX(2.05, 0.82, 4.5, 0.32, 3), 0, 0.78, 0));
    B.add(glass, xf(RBOX(1.8, 0.78, 2.55, 0.26, 3), 0, 1.48, -0.35));
    B.add(paint, xf(RBOX(1.86, 0.16, 2.25, 0.08, 2), 0, 1.86, -0.4));
    for (const s of [-1, 1]) {
      B.add(paint, xf(BOX(0.1, 0.66, 0.14), s * 0.87, 1.5, 0.55));
      B.add(paint, xf(BOX(0.1, 0.66, 0.2), s * 0.86, 1.5, -1.55));
    }
    B.add(paint, xf(BOX(1.84, 0.66, 0.12), 0, 1.5, -1.6, 0.3, 0, 0));
    for (const s of [-1, 1]) {
      B.add(dark, xf(RBOX(2.1, 0.3, 0.3, 0.12), 0, 0.45, s * 2.2));
      B.add(head, xf(RBOX(0.45, 0.2, 0.1, 0.05), -0.65, 0.98, 2.24));
      B.add(head, xf(RBOX(0.45, 0.2, 0.1, 0.05), 0.65, 0.98, 2.24));
      B.add(tail, xf(RBOX(0.4, 0.22, 0.1, 0.05), s * 0.7, 1.0, -2.24));
      B.add(paint, xf(RBOX(0.12, 0.14, 0.26, 0.04), s * 1.05, 1.32, 0.75)); // mirrors
    }
    B.add(dark, xf(BOX(1.0, 0.22, 0.06), 0, 0.72, 2.26));
    wheelSet(
      B,
      dark,
      chrome,
      [
        [-0.9, 0.4, 1.45],
        [0.9, 0.4, 1.45],
        [-0.9, 0.4, -1.45],
        [0.9, 0.4, -1.45]
      ],
      0.4,
      0.32
    );
    B.flush(g);
    g.userData = {length: 4.5, width: 2.1, height: 1.94};
    return g;
  }

  // ================================================================ BRIDGE UNDERPASS
  // Concrete overpass section spanning x -12..12, deck slab y 8..9.2, parapets to ≈10.4, depth z -5..5.
  // Two thick pillars at x=±9.5 (footprint 2.4 × 3). userData: {clearance: 7.2, pillarX: 9.5}
  function makeBridgeUnderpass({width = 24, seed = 4} = {}) {
    const g = new THREE.Group();
    g.name = 'underpass';
    const tex = once('grime', () =>
      cv(
        512,
        512,
        (c, w, h) => {
          const r = rng(seed);
          c.fillStyle = '#bdb8ae';
          c.fillRect(0, 0, w, h);
          for (let i = 0; i < 2500; i++) {
            const v = r();
            c.fillStyle = v < 0.5 ? `rgba(70,65,55,${r() * 0.08})` : `rgba(255,255,250,${r() * 0.07})`;
            const s = 2 + r() * 10;
            c.fillRect(r() * w, r() * h, s, s);
          }
          for (let i = 0; i < 40; i++) {
            // drips from the top of each tile
            const x = r() * w,
              len = 60 + r() * 260,
              gr = c.createLinearGradient(0, 0, 0, len);
            gr.addColorStop(0, `rgba(60,55,45,${0.12 + r() * 0.15})`);
            gr.addColorStop(1, 'rgba(60,55,45,0)');
            c.fillStyle = gr;
            c.fillRect(x, 0, 3 + r() * 8, len);
          }
          const gb = c.createLinearGradient(0, h * 0.7, 0, h);
          gb.addColorStop(0, 'rgba(50,45,38,0)');
          gb.addColorStop(1, 'rgba(50,45,38,.35)');
          c.fillStyle = gb;
          c.fillRect(0, h * 0.7, w, h * 0.3);
          c.strokeStyle = 'rgba(80,75,65,.25)';
          c.lineWidth = 2;
          for (let y = 0; y < h; y += 128) {
            c.beginPath();
            c.moveTo(0, y);
            c.lineTo(w, y);
            c.stroke();
          } // form lines
        },
        true
      )
    );
    const conc = M(0xffffff, {map: tex, roughness: 0.95});
    conc.userData.tri = {su: 1 / 8, sv: 1 / 8, ov: 0};
    const darkC = M(0xffffff, {map: tex, color: 0x8f8a80, roughness: 0.95});
    darkC.userData.tri = {su: 1 / 8};
    const steel = M(0x6d7177, {roughness: 0.5, metalness: 0.4});
    const B = new Bucket(),
      W = width;
    for (const s of [-1, 1]) {
      B.add(conc, xf(RBOX(2.4, 6.4, 3.0, 0.25), s * 9.5, 3.2, 0));
      B.add(conc, xf(RBOX(3.4, 0.5, 3.8, 0.1), s * 9.5, 0.25, 0));
      B.add(conc, xf(BOX(3.4, 0.9, 10.4), s * 9.5, 6.8, 0)); // pier cap
    }
    for (const z of [-3.8, -1.3, 1.3, 3.8]) B.add(darkC, xf(BOX(W, 0.9, 0.7), 0, 7.65, z)); // girders
    B.add(conc, xf(BOX(W, 1.2, 10.4), 0, 8.7, 0)); // deck slab
    for (const z of [-4.95, 4.95]) {
      B.add(conc, xf(BOX(W, 1.2, 0.5), 0, 9.9, z)); // parapet
      B.add(steel, xf(BOX(W, 0.12, 0.12), 0, 11.0, z));
      for (let x = -W / 2 + 0.5; x <= W / 2; x += 2) B.add(steel, xf(BOX(0.1, 0.6, 0.1), x, 10.75, z));
    }
    B.flush(g);
    g.userData = {clearance: 7.2, pillarX: 9.5, deckTop: 9.3, width: W};
    return g;
  }

  // ================================================================ TRANSIT (subway) ENTRANCE
  // Sidewalk stair opening, 3.2 wide (x) × 7 long (z), open end at +z, stairs fake-descend toward -z.
  // Enclosure walls ~1 tall with rails; sign pylon "TRANSIT" (4.9 tall) at the open end, x=+2.3.
  function makeBartEntrance() {
    const g = new THREE.Group();
    g.name = 'transitEntrance';
    const stairs = once('stairsTex', () =>
      cv(128, 512, (c, w, h) => {
        for (let i = 0; i < 16; i++) {
          const y = i * 32,
            k = 1 - i / 16,
            v = Math.round(30 + 150 * k * k);
          c.fillStyle = `rgb(${v},${v},${v + 4})`;
          c.fillRect(0, y, w, 32);
          c.fillStyle = `rgb(${(v * 0.55) | 0},${(v * 0.55) | 0},${(v * 0.6) | 0})`;
          c.fillRect(0, y + 22, w, 10);
          c.fillStyle = 'rgba(240,200,60,.8)';
          c.fillRect(0, y + 1, w, 3);
        }
        const gr = c.createLinearGradient(0, h * 0.5, 0, 0);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(0,0,0,.6)');
        c.fillStyle = gr;
        c.fillRect(0, 0, w, h * 0.5);
      })
    );
    const signT = textTex('transitSign', 512, 256, '#0a5aa8', '#ffffff', 'TRANSIT', 'bold 120px Helvetica, Arial, sans-serif', '#ffffff');
    const granite = M(0x8e8c88, {roughness: 0.7}),
      steel = M(0xc9ced4, {roughness: 0.3, metalness: 0.6}),
      pylon = M(0x2a2d31, {roughness: 0.5, metalness: 0.3});
    const sign = M(0xffffff, {map: signT, emissive: 0xffffff, emissiveMap: signT, emissiveIntensity: 0.35, roughness: 0.4});
    const B = new Bucket(),
      W = 3.2,
      Lz = 7;
    const pit = new THREE.Mesh(xf(PLANE(W, Lz), 0, 0.04, 0, -Math.PI / 2, 0, 0), M(0xffffff, {map: stairs, roughness: 0.9}));
    pit.receiveShadow = true;
    g.add(pit);
    for (const s of [-1, 1]) {
      B.add(granite, xf(RBOX(0.4, 1.05, Lz + 0.4, 0.06), s * (W / 2 + 0.2), 0.52, -0.2));
      B.add(steel, xf(CYL(0.06, 0.06, Lz, 8), s * (W / 2 + 0.2), 1.85, 0, Math.PI / 2, 0, 0));
      for (let i = 0; i <= 4; i++) B.add(steel, xf(CYL(0.045, 0.045, 0.82, 6), s * (W / 2 + 0.2), 1.45, -Lz / 2 + (i * Lz) / 4));
    }
    B.add(granite, xf(RBOX(W + 0.8, 1.05, 0.4, 0.06), 0, 0.52, -Lz / 2 - 0.2));
    B.add(steel, xf(CYL(0.06, 0.06, W + 0.4, 8), 0, 1.85, -Lz / 2 - 0.2, 0, 0, Math.PI / 2));
    // pylon + sign
    const px = W / 2 + 0.2,
      pz = Lz / 2 + 0.1;
    B.add(pylon, xf(RBOX(0.3, 4.0, 0.3, 0.06), px, 2.0, pz));
    B.add(pylon, xf(RBOX(2.1, 1.15, 0.5, 0.08), px, 4.45, pz));
    for (const s of [-1, 1]) B.add(sign, xf(PLANE(1.95, 0.98), px, 4.45, pz + s * 0.26, 0, s > 0 ? 0 : Math.PI, 0));
    B.flush(g);
    g.userData = {width: W + 0.8, length: Lz + 0.4};
    return g;
  }

  // ================================================================ SMALL STREET PROPS
  // News box: 1.0 wide, 1.45 tall. color param.
  function makeNewsBox({color = 0x1f5fb0, label = 'DAILY NEWS'} = {}) {
    const g = new THREE.Group();
    g.name = 'newsBox';
    const paint = M(color, {roughness: 0.45, metalness: 0.2}),
      dark = M(0x26282c, {roughness: 0.6});
    const paper = M(0xffffff, {
      map: textTex('news' + label, 256, 256, '#f4f1e8', '#1a1a1a', label, 'bold 40px Georgia, serif'),
      roughness: 0.8
    });
    const B = new Bucket();
    B.add(dark, xf(BOX(0.12, 0.55, 0.12), -0.35, 0.27, 0));
    B.add(dark, xf(BOX(0.12, 0.55, 0.12), 0.35, 0.27, 0));
    B.add(paint, xf(RBOX(1.0, 0.95, 0.85, 0.06), 0, 1.0, 0));
    B.add(paint, xf(RBOX(1.06, 0.1, 0.9, 0.04), 0, 1.5, 0));
    B.add(dark, xf(BOX(0.75, 0.55, 0.04), 0, 1.08, 0.43));
    B.add(paper, xf(PLANE(0.68, 0.48), 0, 1.08, 0.456));
    B.add(dark, xf(BOX(0.3, 0.06, 0.06), 0, 0.75, 0.45));
    B.flush(g);
    g.userData = {height: 1.55};
    return g;
  }
  // Trash can: dark green, 1.0 × 1.6.
  function makeTrashCan() {
    const g = new THREE.Group();
    g.name = 'trashCan';
    const green = M(0x2f6a4c, {roughness: 0.5, metalness: 0.25}),
      dark = M(0x1a1b1e, {roughness: 0.7});
    const B = new Bucket();
    B.add(green, xf(RBOX(1.0, 1.35, 1.0, 0.18, 3), 0, 0.7, 0));
    B.add(green, xf(RBOX(1.12, 0.26, 1.12, 0.12, 3), 0, 1.45, 0));
    B.add(dark, xf(RBOX(0.6, 0.18, 0.08, 0.05), 0, 1.25, 0.54));
    B.add(dark, xf(BOX(0.9, 0.08, 0.9), 0, 0.04, 0));
    B.flush(g);
    g.userData = {height: 1.6};
    return g;
  }
  // Bus shelter: 8 wide (x), 2.6 deep, roof ≈6.6. Open side faces +z, bench inside, ad panel on the +x end.
  function makeBusStopShelter() {
    const g = new THREE.Group();
    g.name = 'busShelter';
    const frame = M(0x3a3f45, {roughness: 0.4, metalness: 0.5}),
      roof = M(0xdfe3e7, {roughness: 0.5});
    const glass = M(0xcfe4f0, {transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false});
    glass.userData.noCast = true;
    const ad = once('shelterAd', () =>
      cv(256, 512, (c, w, h) => {
        const gr = c.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#ff9a5a');
        gr.addColorStop(0.55, '#ffd27a');
        gr.addColorStop(0.56, '#2c6a9a');
        gr.addColorStop(1, '#174a72');
        c.fillStyle = gr;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#c0362c';
        c.fillRect(60, 120, 14, 170);
        c.fillRect(182, 120, 14, 170);
        c.fillRect(0, 250, w, 10);
        c.strokeStyle = '#c0362c';
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(0, 150);
        c.quadraticCurveTo(128, 260, 67, 125);
        c.moveTo(67, 125);
        c.quadraticCurveTo(128, 250, 189, 125);
        c.quadraticCurveTo(220, 200, w, 160);
        c.stroke();
        c.fillStyle = '#ffffff';
        c.font = 'bold 50px "Arial Black", Helvetica, sans-serif';
        c.textAlign = 'center';
        c.fillText('VISIT', w / 2, 370);
        c.fillText('THE BAY', w / 2, 430);
      })
    );
    const adM = M(0xffffff, {map: ad, emissive: 0xffffff, emissiveMap: ad, emissiveIntensity: 0.3, roughness: 0.4});
    const stopT = textTex('busStop', 512, 96, '#ffffff', '#c0362c', 'BUS STOP', 'bold 64px Helvetica, Arial, sans-serif');
    const B = new Bucket(),
      W = 8,
      D = 2.6;
    for (const x of [-W / 2 + 0.1, W / 2 - 0.1])
      for (const z of [-D / 2 + 0.1, D / 2 - 0.4]) B.add(frame, xf(BOX(0.14, 6.2, 0.14), x, 3.1, z));
    B.add(roof, xf(RBOX(W + 0.5, 0.3, D + 0.6, 0.1), 0, 6.4, 0.05, 0.04, 0, 0));
    B.add(frame, xf(BOX(W + 0.5, 0.2, 0.1), 0, 6.15, D / 2 + 0.32));
    B.add(M(0xffffff, {map: stopT, roughness: 0.5}), xf(PLANE(2.6, 0.48), 0, 6.15, D / 2 + 0.38));
    B.add(glass, xf(PLANE(W - 0.2, 5.0), 0, 3.2, -D / 2 + 0.1));
    B.add(glass, xf(PLANE(D - 0.5, 5.0), -W / 2 + 0.1, 3.2, -0.15, 0, Math.PI / 2, 0));
    B.add(frame, xf(BOX(0.25, 5.2, D - 0.4), W / 2 - 0.1, 3.2, -0.15));
    for (const s of [-1, 1]) B.add(adM, xf(PLANE(D - 0.7, 4.6), W / 2 - 0.1 + s * 0.14, 3.3, -0.15, 0, (s * Math.PI) / 2, 0));
    B.add(frame, xf(BOX(W - 0.2, 0.08, 0.08), 0, 0.5, -D / 2 + 0.1));
    B.add(M(0x8a8f96, {roughness: 0.4, metalness: 0.5}), xf(RBOX(4.5, 0.15, 0.8, 0.05), -0.8, 1.55, -0.6));
    for (const x of [-2.6, 1]) B.add(frame, xf(BOX(0.12, 1.5, 0.5), x, 0.78, -0.7));
    B.flush(g);
    g.userData = {width: W, depth: D, height: 6.6};
    return g;
  }

  // ================================================================ PAINTED LADIES
  // Terraced row of n Victorians, each 7 wide (x), body 10 deep (z -10..0), cornice ≈11.4, gable apex ≈13.6.
  // Facade plane at z=0; bay windows protrude to z≈1.4, stoop stairs to z≈2.3. Row centred on x=0, length n*7.
  // userData: {length, houseWidth:7, depth:10, frontZ:0, stoopDepth:2.3, doors:[local door positions]}
  const PAL = [
    [0xa8e6cf, 0x2f7d6d, 0x8fd8bd],
    [0xcdb8ea, 0x6a4a9c, 0xbba3e2],
    [0xfbe39a, 0x2f6f8f, 0xf5d77d],
    [0xf7ab95, 0x8e3b2e, 0xf29a82],
    [0xaed8f5, 0x2b4f86, 0x97caef],
    [0xf6c3d6, 0x8a3a62, 0xf0aec8]
  ];
  function LM() {
    return once('ladies', () => {
      const siding = cv(
        64,
        128,
        (c, w, h) => {
          for (let i = 0; i < 8; i++) {
            const gr = c.createLinearGradient(0, i * 16, 0, i * 16 + 16);
            gr.addColorStop(0, '#ffffff');
            gr.addColorStop(1, '#e2e2e2');
            c.fillStyle = gr;
            c.fillRect(0, i * 16, w, 16);
            c.fillStyle = '#b9b9b9';
            c.fillRect(0, i * 16 + 14, w, 2);
          }
        },
        true
      );
      const fish = cv(
        128,
        128,
        (c, w, h) => {
          c.fillStyle = '#ffffff';
          c.fillRect(0, 0, w, h);
          c.strokeStyle = '#b0b0b0';
          c.lineWidth = 3;
          for (let row = 0; row < 5; row++)
            for (let i = -1; i < 5; i++) {
              const x = i * 32 + (row % 2) * 16 + 16,
                y = row * 32;
              c.beginPath();
              c.arc(x, y, 16, 0, Math.PI);
              c.stroke();
            }
        },
        true
      );
      const win = curt =>
        cv(128, 256, (c, w, h) => {
          c.fillStyle = '#fbfaf5';
          c.fillRect(0, 0, w, h);
          for (const [y0, y1] of [
            [10, 124],
            [134, 246]
          ]) {
            const gr = c.createLinearGradient(0, y0, w, y1);
            gr.addColorStop(0, '#5b7fa3');
            gr.addColorStop(0.55, '#22354b');
            gr.addColorStop(1, '#4f7aa1');
            c.fillStyle = gr;
            c.fillRect(10, y0, 108, y1 - y0);
            if (curt) {
              c.fillStyle = 'rgba(250,246,236,.92)';
              c.fillRect(10, y0, 26, y1 - y0);
              c.fillRect(92, y0, 26, y1 - y0);
              c.fillRect(10, y0, 108, 14);
            }
            c.fillStyle = 'rgba(255,255,255,.2)';
            c.beginPath();
            c.moveTo(30, y1);
            c.lineTo(70, y0);
            c.lineTo(88, y0);
            c.lineTo(48, y1);
            c.fill();
          }
        });
      const door = cv(128, 256, (c, w, h) => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#9a9a9a';
        c.fillRect(18, 18, 92, 90);
        c.fillStyle = '#26384c';
        c.fillRect(26, 26, 76, 74);
        c.strokeStyle = '#b5b5b5';
        c.lineWidth = 6;
        c.strokeRect(22, 128, 36, 108);
        c.strokeRect(70, 128, 36, 108);
        c.fillStyle = '#e8c45a';
        c.beginPath();
        c.arc(100, 136, 6, 0, 7);
        c.fill();
      });
      const garage = cv(256, 256, (c, w, h) => {
        c.fillStyle = '#f5f2ea';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#c9c4b8';
        c.lineWidth = 4;
        for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) c.strokeRect(10 + k * 60, 10 + r * 60, 52, 52);
        c.fillStyle = '#c9c4b8';
        for (let r = 1; r < 4; r++) c.fillRect(0, r * 64 - 2, w, 4);
      });
      const tri = {su: 1 / 2.8};
      const L = {
        trim: M(0xfbfaf4, {roughness: 0.7}),
        stone: M(0xe7e3da),
        glassA: M(0xffffff, {map: win(false), roughness: 0.3}),
        glassB: M(0xffffff, {map: win(true), roughness: 0.3}),
        garage: M(0xffffff, {map: garage}),
        body: [],
        gable: [],
        accent: [],
        door: []
      };
      for (const [b, a, gc] of PAL) {
        const bm = M(b, {map: siding});
        bm.userData.tri = tri;
        L.body.push(bm);
        const gm = M(gc, {map: fish});
        gm.userData.tri = {su: 1 / 1.2};
        L.gable.push(gm);
        L.accent.push(M(a, {roughness: 0.6}));
        L.door.push(M(a, {map: door, roughness: 0.5}));
      }
      return L;
    });
  }
  function trapGeo(w0, w1, d, h) {
    const s = new THREE.Shape();
    s.moveTo(-w0 / 2, 0);
    s.lineTo(-w1 / 2, -d);
    s.lineTo(w1 / 2, -d);
    s.lineTo(w0 / 2, 0);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {depth: h, bevelEnabled: false});
    g.rotateX(-Math.PI / 2);
    return g;
  }
  function makePaintedLadies(n = 5, {seed = 1, garages = 0.6} = {}) {
    const L = LM(),
      r = rng(seed),
      g = new THREE.Group();
    g.name = 'paintedLadies';
    const B = new Bucket(),
      doors = [];
    const perm = [0, 1, 2, 3, 4, 5];
    for (let i = 5; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    for (let i = 0; i < n; i++) {
      const pi = perm[i % 6],
        ox = -n * 3.5 + 3.5 + i * 7,
        sg = r() < 0.5 ? 1 : -1,
        X = l => ox + sg * l;
      const body = L.body[pi],
        gable = L.gable[pi],
        acc = L.accent[pi],
        trim = L.trim;
      const glass = () => (r() < 0.45 ? L.glassB : L.glassA);
      const win = (x, y, z, ry, w, h) => {
        const o = d => [x + Math.sin(ry) * d, z + Math.cos(ry) * d];
        let [px, pz] = o(0.02);
        B.add(trim, xf(BOX(w + 0.3, h + 0.3, 0.1), px, y, pz, 0, ry, 0));
        [px, pz] = o(0.08);
        B.add(glass(), xf(PLANE(w, h), px, y, pz, 0, ry, 0));
        [px, pz] = o(0.12);
        B.add(trim, xf(BOX(w + 0.55, 0.22, 0.26), px, y + h / 2 + 0.26, pz, 0, ry, 0));
        B.add(trim, xf(BOX(w + 0.4, 0.14, 0.24), px, y - h / 2 - 0.18, pz, 0, ry, 0));
        B.add(acc, xf(BOX(w + 0.2, 0.14, 0.2), px, y + h / 2 + 0.45, pz, 0, ry, 0));
      };
      B.add(body, xf(BOX(7, 11.2, 10), ox, 5.6, -5));
      for (const y of [3, 6.8]) B.add(trim, xf(BOX(7.02, 0.26, 0.32), ox, y, 0.12));
      for (const l of [-3.32, 3.32]) B.add(trim, xf(BOX(0.36, 10.2, 0.34), ox + l, 5.1, 0.1));
      B.add(acc, xf(BOX(7, 0.75, 0.3), ox, 10.6, 0.12));
      for (let k = 0; k < 6; k++) B.add(trim, xf(BOX(0.22, 0.7, 0.55), ox - 3.1 + k * 1.24, 10.6, 0.3));
      B.add(trim, xf(BOX(7.3, 0.4, 0.95), ox, 11.15, 0.35));
      const tr = new THREE.Shape();
      tr.moveTo(-3.55, 0);
      tr.lineTo(3.55, 0);
      tr.lineTo(0, 1.9);
      tr.closePath();
      B.add(gable, xf(new THREE.ExtrudeGeometry(tr, {depth: 0.4, bevelEnabled: false}), ox, 11.35, -0.05));
      const ang = Math.atan2(1.9, 3.55),
        len = Math.hypot(3.55, 1.9) + 0.3;
      for (const s of [-1, 1]) B.add(trim, xf(BOX(len, 0.28, 0.6), ox + s * 1.775, 12.35, 0.3, 0, 0, -s * ang));
      B.add(acc, xf(CYL(0.42, 0.42, 0.12, 16), ox, 12.05, 0.4, Math.PI / 2, 0, 0));
      B.add(trim, xf(new THREE.TorusGeometry(0.45, 0.07, 6, 18), ox, 12.05, 0.46));
      B.add(trim, xf(BOX(0.25, 0.6, 0.25), ox, 13.5, 0.3));
      // bay window column
      const bx = X(-1.6);
      B.add(body, xf(trapGeo(3.0, 1.8, 1.15, 7.4), bx, 3.0, 0));
      for (const y of [3.0, 6.8]) B.add(trim, xf(trapGeo(3.3, 2.0, 1.32, 0.3), bx, y - 0.15, 0));
      B.add(trim, xf(trapGeo(3.4, 2.1, 1.42, 0.35), bx, 10.25, 0));
      for (const k of [-1, 0, 1]) B.add(trim, xf(BOX(0.25, 0.45, 0.9), bx + k * 0.9, 2.65, 0.45));
      const fa = Math.atan2(1.15, 0.6);
      for (const [y, h] of [
        [4.9, 2.5],
        [8.6, 2.4]
      ]) {
        win(bx, y, 1.15, 0, 1.25, h);
        win(bx + 1.2, y, 0.575, fa, 0.78, h);
        win(bx - 1.2, y, 0.575, -fa, 0.78, h);
      }
      // door column
      const dx = X(1.9);
      B.add(trim, xf(BOX(1.9, 3.3, 0.14), dx, 4.65, 0.07));
      B.add(L.door[pi], xf(PLANE(1.25, 2.45), dx, 4.28, 0.16));
      B.add(glass(), xf(PLANE(1.25, 0.5), dx, 5.95, 0.16));
      B.add(trim, xf(BOX(2.3, 0.3, 0.7), dx, 6.45, 0.3));
      for (const s of [-1, 1]) B.add(acc, xf(BOX(0.2, 0.5, 0.5), dx + s * 1.0, 6.1, 0.3));
      win(dx, 8.6, 0, 0, 1.3, 2.4);
      doors.push(new THREE.Vector3(dx, 3, 0.2));
      for (let k = 0; k < 6; k++) {
        const dd = (6 - k) * 0.38;
        B.add(L.stone, xf(BOX(1.8, (k + 1) * 0.5, dd), dx, (k + 1) * 0.25, dd / 2));
      }
      const sa = Math.atan2(3, 2.28),
        sl = Math.hypot(3, 2.28);
      for (const s of [-1, 1]) {
        B.add(trim, xf(BOX(0.14, 0.14, sl), dx + s * 0.95, 1.5 + 1.0, 1.14, sa, 0, 0));
        B.add(trim, xf(BOX(0.3, 1.4, 0.3), dx + s * 0.95, 0.7, 2.1));
        for (let k = 1; k < 5; k++) {
          const t = k / 5;
          B.add(trim, xf(BOX(0.06, 1.0, 0.06), dx + s * 0.95, 3 * t + 0.5, 2.28 * (1 - t)));
        }
      }
      if (r() < garages) {
        B.add(trim, xf(BOX(3.0, 2.65, 0.12), bx, 1.33, 0.06));
        B.add(L.garage, xf(PLANE(2.6, 2.35), bx, 1.2, 0.14));
      } else {
        win(bx - 0.7, 1.6, 0, 0, 0.9, 1.0);
        win(bx + 0.7, 1.6, 0, 0, 0.9, 1.0);
      }
    }
    B.flush(g);
    g.userData = {length: n * 7, houseWidth: 7, depth: 10, frontZ: 0, stoopDepth: 2.3, doors};
    return g;
  }

  return {
    makeDowntownBlock,
    makeSkyline,
    makeObelisk,
    makePyramid,
    makeGoldenGate,
    makeHills,
    makeFogBank,
    makePalm,
    makeStreetLamp,
    makeCableCar,
    makeMuniStreetcar,
    makeParkedCar,
    makeBridgeUnderpass,
    makeBartEntrance,
    makeNewsBox,
    makeTrashCan,
    makeBusStopShelter,
    makePaintedLadies
  };
}
