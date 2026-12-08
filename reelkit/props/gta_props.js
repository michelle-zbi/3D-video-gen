// gta_props.js — bright Roblox-style sets + props for the "In this town, everybody is waiting for GTA 6" storytime reel.
// Usage: import {makeGta} from '/reelkit/props/gta_props.js';
//        const G = makeGta(THREE, {RoundedBoxGeometry});
//        PBR textures (opt-in): import {pbr} from '/assets/textures.js'; makeGta(THREE, {RoundedBoxGeometry}, {pbr: pbr.bind(null, THREE)})
//        const room = G.makeLivingRoom(); scene.add(room); room.userData.setTV('game');
// Conventions: every maker returns a THREE.Group at the origin, standing on y=0, front facing +z.
// Interiors are centred on the floor origin and OPEN on +z (no front wall, no ceiling).
// All userData spots are LOCAL: {x,y,z,ry} — y = surface the feet/hips rest on, ry = facing (0 faces +z, PI faces -z, PI/2 faces +x).
// Units = studs (adult R6 ≈ 5.9 tall; a sitting character's hip ≈ 2 above its feet; chair/couch sit-spot y ≈ 1.9).
// Deterministic: seeded RNG only, all randomness at build time.
// IP note: all game imagery is generic (neon sunset city, palms, plain Arial Black text). No logos, no console/controller branding.

import {propKit} from './_kit.js';
export function makeGta(THREE, {RoundedBoxGeometry}, {pbr: PX = null} = {}) {
  const {rng, cvs, scaleUV, noise, rr, merge, xf, tex, mesh} = propKit(THREE); // ./_kit.js
  // ================================================================ helpers
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({color: c, roughness: 0.66, metalness: 0, ...o});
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
  const _m = new THREE.Matrix4(),
    _q = new THREE.Quaternion(),
    _e = new THREE.Euler(),
    _p = new THREE.Vector3(),
    _s = new THREE.Vector3();
  function xfq(geo, pos, quat) {
    _m.compose(pos, quat, _s.set(1, 1, 1));
    geo.applyMatrix4(_m);
    return geo;
  }
  const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const RBOX = (w, h, d, r = 0.08, seg = 2) =>
    new RoundedBoxGeometry(w, h, d, seg, Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));
  const CYL = (rt, rb, h, seg = 16, open = false, ts = 0, tl = PI * 2) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, ts, tl);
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
      if (mat.userData.wuv) boxUV(geo, mat.userData.wuv);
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
      const out = [];
      for (const [mat, list] of this.map) {
        const g = merge(list);
        g.computeBoundingSphere();
        g.computeBoundingBox();
        const m = new THREE.Mesh(g, mat);
        m.castShadow = !mat.userData.noCast;
        m.receiveShadow = !mat.userData.noRecv;
        parent.add(m);
        out.push(m);
      }
      this.map.clear();
      return out;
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
  const rot = (ry, lx, lz) => [lx * Math.cos(ry) + lz * Math.sin(ry), -lx * Math.sin(ry) + lz * Math.cos(ry)]; // local (x,z) offset rotated by ry
  const spot = (x, y, z, ry = 0) => ({x, y, z, ry});
  // ---------------------------------------------------------------- optional PBR surface textures (3rd arg {pbr}). Without it nothing here runs.
  // boxUV: world-scale UVs — each vertex is projected on the plane its normal faces most (1 UV unit = t studs), so nothing stretches.
  function boxUV(geo, t) {
    const p = geo.attributes.position,
      n = geo.attributes.normal,
      uv = geo.attributes.uv;
    if (!uv || !n) return geo;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)),
        ay = Math.abs(n.getY(i)),
        az = Math.abs(n.getZ(i));
      if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i) / t, p.getZ(i) / t);
      else if (ax >= az) uv.setXY(i, p.getZ(i) / t, p.getY(i) / t);
      else uv.setXY(i, p.getX(i) / t, p.getY(i) / t);
    }
    uv.needsUpdate = true;
    return geo;
  }
  // cached PBR material whose bucket geometry gets world-scale UVs (tile = studs per texture repeat)
  const PXm = (name, tile, o = {}) =>
    once('px:' + name + ':' + tile + JSON.stringify(o), () => {
      const m = PX(name, o);
      m.userData.wuv = tile;
      return m;
    });
  // PBR floor plane (tile = studs per texture repeat)
  function pfloor(g, W, D, name, tile, o = {}) {
    const geo = scaleUV(PLANE(W, D), W / tile, D / tile);
    xf(geo, 0, 0, 0, -PI / 2);
    return mesh(geo, PX(name, o), g, 0, 0, 0, 0, false);
  }
  // a wobbly "lumpy" displacement that is a pure function of position (so seam/duplicate vertices move together)
  function lumpy(geo, amp, seed) {
    const p = geo.attributes.position,
      v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const L = v.length() || 1;
      const n =
        Math.sin(v.x * 2.1 + seed) * Math.cos(v.y * 1.7 - seed * 0.7) +
        Math.sin(v.z * 2.6 + seed * 1.3) * 0.7 +
        Math.sin((v.x + v.y + v.z) * 3.3 + seed * 2.1) * 0.4;
      v.multiplyScalar(1 + (amp * n) / 2.1);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // ---------------------------------------------------------------- canvas text helpers
  const F = {
    sans: '"Avenir Next","Helvetica Neue",Helvetica,Arial,sans-serif',
    black: '"Arial Black","Avenir Next",Arial,sans-serif',
    round: '"Arial Rounded MT Bold","Avenir Next",Arial,sans-serif',
    hand: '"Marker Felt","Chalkboard SE","Comic Sans MS",cursive',
    chalk: '"Chalkboard SE","Marker Felt","Comic Sans MS",cursive',
    mono: 'Menlo,Monaco,"Courier New",monospace',
    serif: 'Georgia,"Times New Roman",serif'
  };
  const font = (c, s, w, f) => {
    c.font = `${w} ${s}px ${f}`;
  };
  function fitSize(c, text, maxW, size, weight = '900', fam = F.black) {
    let s = size;
    font(c, s, weight, fam);
    while (s > 8 && c.measureText(text).width > maxW) {
      s -= 2;
      font(c, s, weight, fam);
    }
    return s;
  }
  // centred text with optional outline + drop shadow
  function txt(
    c,
    text,
    x,
    y,
    maxW,
    size,
    {weight = '900', fam = F.black, fill = '#fff', stroke = null, lw = 0, shadow = null, align = 'center', ls = 0} = {}
  ) {
    c.save();
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (ls) c.letterSpacing = ls + 'px';
    const s = fitSize(c, text, maxW, size, weight, fam);
    if (shadow) {
      c.fillStyle = shadow;
      c.fillText(text, x + s * 0.05, y + s * 0.07);
      if (stroke) {
        c.strokeStyle = shadow;
        c.lineWidth = lw;
        c.lineJoin = 'round';
        c.strokeText(text, x + s * 0.05, y + s * 0.07);
      }
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.lineJoin = 'round';
      c.strokeText(text, x, y);
    }
    c.fillStyle = fill;
    c.fillText(text, x, y);
    c.restore();
    return s;
  }
  function starPath(c, x, y, r, ri = r * 0.45, rot0 = -PI / 2) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot0 + (i * PI) / 5,
        r2 = i % 2 ? ri : r;
      c.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
    }
    c.closePath();
  }
  function cloud(c, x, y, s, col = 'rgba(255,255,255,.95)') {
    c.fillStyle = col;
    for (const [dx, dy, r] of [
      [0, 0, 0.5],
      [0.45, -0.18, 0.42],
      [0.85, 0, 0.4],
      [-0.4, 0.05, 0.36],
      [0.3, 0.12, 0.42]
    ]) {
      c.beginPath();
      c.arc(x + dx * s, y + dy * s, r * s, 0, 7);
      c.fill();
    }
  }
  // blocky R6 face (for screens / avatars)
  function blockFace(c, x, y, s, {skin = '#f6c89a', hair = '#3b2a20', shirt = '#2f6fe0', smile = true, eyes = 'open'} = {}) {
    c.fillStyle = shirt;
    rr(c, x - s * 0.75, y + s * 0.52, s * 1.5, s * 0.7, s * 0.12);
    c.fill();
    c.fillStyle = skin;
    rr(c, x - s * 0.5, y - s * 0.5, s, s, s * 0.18);
    c.fill();
    if (hair) {
      c.fillStyle = hair;
      rr(c, x - s * 0.53, y - s * 0.58, s * 1.06, s * 0.32, [s * 0.2, s * 0.2, s * 0.04, s * 0.04]);
      c.fill();
    }
    c.fillStyle = '#1b1b1b';
    if (eyes === 'open') {
      c.fillRect(x - s * 0.24, y - s * 0.1, s * 0.1, s * 0.17);
      c.fillRect(x + s * 0.14, y - s * 0.1, s * 0.1, s * 0.17);
    } else {
      c.fillRect(x - s * 0.27, y - s * 0.02, s * 0.16, s * 0.05);
      c.fillRect(x + s * 0.11, y - s * 0.02, s * 0.16, s * 0.05);
    }
    c.strokeStyle = '#1b1b1b';
    c.lineWidth = Math.max(2, s * 0.06);
    c.lineCap = 'round';
    c.beginPath();
    if (smile) c.arc(x, y + s * 0.1, s * 0.18, 0.15 * PI, 0.85 * PI);
    else {
      c.moveTo(x - s * 0.14, y + s * 0.24);
      c.lineTo(x + s * 0.14, y + s * 0.24);
    }
    c.stroke();
  }

  // ---------------------------------------------------------------- shared materials
  const MAT = () =>
    once('mats', () => {
      const T = {
        toy: VC({roughness: 0.6}), // painted plastic / lacquer
        soft: VC({roughness: 0.85}), // fabric, felt, paper
        metal: VC({roughness: 0.38, metalness: 0.45}), // frames, legs, chrome-ish
        black: M(0x1e2026, {roughness: 0.45, metalness: 0.35}), // lamp posts, wrought iron
        shell: VC({roughness: 0.86}), // walls / big street surfaces
        leaf: VC({roughness: 0.7}),
        glass: M(0xd6eef6, {transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false, side: DS}),
        bulb: M(0xfff3d6, {emissive: 0xffc27a, emissiveIntensity: 2.2}),
        wood: M(0xffffff, {map: TEX.wood(), roughness: 0.55}),
        planks: M(0xffffff, {map: TEX.wood(), roughness: 0.6, vertexColors: true})
      };
      if (PX) {
        // plaster walls (colour from vertex colours) + real wood grain
        T.shell = PX('plaster', {vertexColors: true, sat: 0, contrast: 0.2, normalScale: 0.8});
        T.shell.userData.wuv = 6;
        T.wood = PX('wood_floor', {tint: 0xe6ad6e, sat: 0.55, contrast: 0.85});
        T.wood.userData.wuv = 3.5;
      }
      T.shell.userData.noCast = true;
      T.glass.userData.noCast = true;
      T.bulb.userData.noCast = true;
      return T;
    });
  const basic = (map, o = {}) => new THREE.MeshBasicMaterial({map, ...o});
  const lit = (map, I = 0.95, o = {}) =>
    M(0xffffff, {map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: I, roughness: 0.4, ...o});
  const signMat = (map, I = 0.22) => M(0xffffff, {map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: I, roughness: 0.55});
  function decal(g, w, h, mat, x, y, z, ry = 0, rx = 0) {
    return mesh(xf(PLANE(w, h), 0, 0, 0, rx), mat, g, x, y, z, ry, false);
  }

  // ---------------------------------------------------------------- shared textures
  const TEX = {
    wood: () =>
      once('wood', () =>
        cv(
          512,
          512,
          (c, w, h) => {
            const r = rng(5);
            c.fillStyle = '#e0a868';
            c.fillRect(0, 0, w, h);
            for (let i = 0; i < 90; i++) {
              const y = r() * h,
                a = 0.04 + r() * 0.08;
              c.strokeStyle = r() < 0.6 ? `rgba(150,80,30,${a})` : `rgba(255,236,190,${a})`;
              c.lineWidth = 1 + r() * 4;
              c.beginPath();
              c.moveTo(0, y);
              for (let x = 0; x <= w; x += 32) c.lineTo(x, y + Math.sin(x * 0.02 + i) * 4);
              c.stroke();
            }
            noise(c, w, h, r, 900, 0.04, 2);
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
            // 4 honey planks across, staggered
            const r = rng(21),
              cols = ['#e3a35f', '#eeb06a', '#d8954f', '#e9aa62', '#dd9c58'];
            for (let i = 0; i < 4; i++) {
              let y = -r() * 256;
              while (y < h) {
                const L = 180 + r() * 200;
                c.fillStyle = cols[(r() * cols.length) | 0];
                c.fillRect(i * 128, y, 128, L);
                for (let k = 0; k < 9; k++) {
                  c.strokeStyle = `rgba(140,70,20,${0.05 + r() * 0.06})`;
                  c.lineWidth = 1 + r() * 2;
                  const x = i * 128 + 8 + r() * 112;
                  c.beginPath();
                  c.moveTo(x, y);
                  c.lineTo(x + (r() - 0.5) * 6, y + L);
                  c.stroke();
                }
                c.fillStyle = 'rgba(110,52,16,.4)';
                c.fillRect(i * 128, y, 128, 3);
                y += L;
              }
              c.fillStyle = 'rgba(110,52,16,.45)';
              c.fillRect(i * 128, 0, 3, h);
            }
          },
          true
        )
      ),
    tiles: (a, b, key) =>
      once('tiles' + key, () =>
        cv(
          256,
          256,
          (c, w, h) => {
            const r = rng(61);
            for (let i = 0; i < 2; i++)
              for (let j = 0; j < 2; j++) {
                c.fillStyle = (i + j) % 2 ? a : b;
                c.fillRect(i * 128, j * 128, 128, 128);
              }
            c.strokeStyle = 'rgba(0,0,0,.1)';
            c.lineWidth = 3;
            for (let i = 0; i <= 2; i++) {
              c.strokeRect(i * 128, 0, 0, h);
              c.strokeRect(0, i * 128, w, 0);
            }
            noise(c, w, h, r, 500, 0.04, 2);
          },
          true
        )
      ),
    sky: () =>
      once('skyWin', () =>
        cv(1024, 768, (c, w, h) => {
          // bright day view: sky, clouds, snowy peaks, hills, trees
          const r = rng(9),
            g = c.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, '#2f95f5');
          g.addColorStop(0.6, '#8fd0ff');
          g.addColorStop(1, '#d8f1ff');
          c.fillStyle = g;
          c.fillRect(0, 0, w, h);
          cloud(c, 190, 150, 110);
          cloud(c, 700, 110, 90);
          cloud(c, 930, 230, 70);
          const peaks = [
            [-60, 520, 300],
            [230, 330, 230],
            [480, 400, 210],
            [720, 300, 260],
            [1000, 420, 230]
          ];
          for (const [x, y, s] of peaks) {
            c.fillStyle = '#7d93b8';
            c.beginPath();
            c.moveTo(x - s, h * 0.82);
            c.lineTo(x, y);
            c.lineTo(x + s, h * 0.82);
            c.fill();
            c.fillStyle = '#62799f';
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(x + s, h * 0.82);
            c.lineTo(x + s * 0.2, h * 0.82);
            c.fill();
            c.fillStyle = '#ffffff';
            c.beginPath();
            c.moveTo(x - s * 0.32, y + s * 0.32 * 0.75);
            c.lineTo(x, y);
            c.lineTo(x + s * 0.32, y + s * 0.32 * 0.75);
            c.lineTo(x + s * 0.12, y + s * 0.2);
            c.lineTo(x - s * 0.05, y + s * 0.3);
            c.lineTo(x - s * 0.18, y + s * 0.19);
            c.fill();
          }
          c.fillStyle = '#62c552';
          c.beginPath();
          c.moveTo(0, h);
          c.lineTo(0, h * 0.78);
          for (let x = 0; x <= w; x += 32) c.lineTo(x, h * 0.76 + Math.sin(x * 0.008) * 26);
          c.lineTo(w, h);
          c.fill();
          c.fillStyle = '#48ad45';
          c.beginPath();
          c.moveTo(0, h);
          for (let x = 0; x <= w; x += 32) c.lineTo(x, h * 0.88 + Math.sin(x * 0.013 + 2) * 18);
          c.lineTo(w, h);
          c.fill();
          for (let i = 0; i < 9; i++) {
            const x = r() * w,
              y = h * (0.8 + r() * 0.1),
              s = 26 + r() * 22;
            c.fillStyle = '#7a4a2a';
            c.fillRect(x - 5, y, 10, s * 1.2);
            c.fillStyle = r() < 0.5 ? '#3a9a3e' : '#2f8a3b';
            c.beginPath();
            c.arc(x, y - s * 0.3, s, 0, 7);
            c.fill();
          }
          const hc = ['#ff6b5a', '#ffd23f', '#5cc9f5'];
          for (let i = 0; i < 3; i++) {
            const x = 160 + i * 300 + r() * 60,
              y = h * 0.84;
            c.fillStyle = hc[i];
            c.fillRect(x, y, 70, 46);
            c.fillStyle = '#c0392b';
            c.beginPath();
            c.moveTo(x - 8, y);
            c.lineTo(x + 35, y - 30);
            c.lineTo(x + 78, y);
            c.fill();
            c.fillStyle = '#bfe8ff';
            c.fillRect(x + 10, y + 12, 16, 14);
            c.fillRect(x + 44, y + 12, 16, 14);
          }
        })
      ),
    stone: () =>
      once('stone', () =>
        cv(
          512,
          512,
          (c, w, h) => {
            const r = rng(77);
            c.fillStyle = '#c4c8ce';
            c.fillRect(0, 0, w, h);
            for (let i = 0; i < 70; i++) {
              const x = r() * w,
                y = r() * h,
                R = 20 + r() * 70,
                g = c.createRadialGradient(x, y, 0, x, y, R);
              const d = r() < 0.5;
              g.addColorStop(0, d ? 'rgba(80,84,92,.16)' : 'rgba(255,255,255,.16)');
              g.addColorStop(1, 'rgba(0,0,0,0)');
              c.fillStyle = g;
              c.fillRect(x - R, y - R, 2 * R, 2 * R);
            }
            noise(c, w, h, r, 9000, 0.1, 2);
          },
          true
        )
      )
  };

  // ---------------------------------------------------------------- shared building blocks
  function floor(g, W, D, map, tile, color = 0xffffff, rough = 0.55, x = 0, z = 0) {
    const geo = scaleUV(PLANE(W, D), W / tile, D / tile);
    xf(geo, x, 0, z, -PI / 2);
    return mesh(geo, M(color, {map, roughness: rough}), g, 0, 0, 0, 0, false);
  }
  // back + side walls (no ceiling, no front) and baseboards into bucket B
  function shell(B, W, D, H, {wall = 0x9ad7ff, back = wall, left = wall, right = wall, base = 0xffffff, baseH = 0.45} = {}) {
    const T = MAT(),
      hx = W / 2,
      hz = D / 2;
    B.put(T.shell, BOX(W + 0.8, H, 0.4), 0, H / 2, -hz - 0.2, 0, 0, 0, back);
    B.put(T.shell, BOX(0.4, H, D), -hx - 0.2, H / 2, 0, 0, 0, 0, left);
    B.put(T.shell, BOX(0.4, H, D), hx + 0.2, H / 2, 0, 0, 0, 0, right);
    B.put(T.toy, BOX(W, baseH, 0.12), 0, baseH / 2, -hz + 0.06, 0, 0, 0, base);
    B.put(T.toy, BOX(0.12, baseH, D), -hx + 0.06, baseH / 2, 0, 0, 0, 0, base);
    B.put(T.toy, BOX(0.12, baseH, D), hx - 0.06, baseH / 2, 0, 0, 0, 0, base);
    // wall top caps (so the cut edge reads as a wall, not a paper sheet)
    B.put(T.toy, BOX(W + 0.9, 0.18, 0.5), 0, H + 0.09, -hz - 0.2, 0, 0, 0, base);
    for (const s of [-1, 1]) B.put(T.toy, BOX(0.5, 0.18, D), s * (hx + 0.2), H + 0.09, 0, 0, 0, 0, base);
    for (const s of [-1, 1]) B.put(T.toy, BOX(0.5, H, 0.18), s * (hx + 0.2), H / 2, hz - 0.09, 0, 0, 0, base);
  }
  // a window in a wall with a bright sky view. (x,y,z) = centre on the wall surface, ry = direction into the room.
  function addWindow(g, B, x, y, z, ry, w, h, {frame = 0xffffff, curtain = null, sill = true} = {}) {
    const T = MAT(),
      P = new Piece();
    const sky = once('skyMat', () => basic(TEX.sky()));
    const [dx, dz] = rot(ry, 0, 0.03);
    decal(g, w, h, sky, x + dx, y, z + dz, ry);
    P.put(T.toy, RBOX(w + 0.5, 0.28, 0.3, 0.06), 0, h / 2 + 0.1, 0.1, 0, 0, 0, frame);
    if (sill) P.put(T.toy, RBOX(w + 0.8, 0.2, 0.6, 0.06), 0, -h / 2 - 0.1, 0.25, 0, 0, 0, frame);
    else P.put(T.toy, RBOX(w + 0.5, 0.28, 0.3, 0.06), 0, -h / 2 - 0.1, 0.1, 0, 0, 0, frame);
    for (const s of [-1, 1]) P.put(T.toy, RBOX(0.28, h + 0.5, 0.3, 0.06), s * (w / 2 + 0.1), 0, 0.1, 0, 0, 0, frame);
    P.put(T.toy, BOX(0.12, h, 0.1), 0, 0, 0.08, 0, 0, 0, frame);
    P.put(T.toy, BOX(w, 0.12, 0.1), 0, h * 0.12, 0.08, 0, 0, 0, frame);
    if (curtain != null) {
      for (const s of [-1, 1])
        for (let k = 0; k < 3; k++) P.put(T.soft, CYL(0.2, 0.26, h + 1.4, 10), s * (w / 2 + 0.4 + k * 0.3), -0.2, 0.42, 0, 0, 0, curtain);
      P.put(T.metal, xf(CYL(0.06, 0.06, w + 2.6, 8), 0, 0, 0, 0, 0, PI / 2), 0, h / 2 + 0.6, 0.42, 0, 0, 0, 0xffffff);
    }
    P.to(B, x, y, z, ry);
  }
  // framed poster: canvas texture on a frame, (x,y,z) on wall surface, ry into room
  function poster(g, B, x, y, z, ry, w, h, map, frame = 0xffffff) {
    const T = MAT();
    const P = new Piece();
    P.put(T.toy, RBOX(w + 0.24, h + 0.24, 0.1, 0.04), 0, 0, 0.05, 0, 0, 0, frame);
    P.to(B, x, y, z, ry);
    const [dx, dz] = rot(ry, 0, 0.11);
    return decal(g, w, h, M(0xffffff, {map, roughness: 0.7}), x + dx, y, z + dz, ry);
  }
  function plant(B, x, z, s, seed, {pot = 0xff7a59, y = 0} = {}) {
    const T = MAT(),
      r = rng(seed);
    B.put(T.toy, RBOX(1.1 * s, 1.0 * s, 1.1 * s, 0.25 * s), x, y + 0.5 * s, z, 0, 0, 0, pot);
    B.put(T.soft, CYL(0.48 * s, 0.48 * s, 0.06, 14), x, y + 1.0 * s, z, 0, 0, 0, 0x5a3a24);
    const greens = [0x3fae45, 0x52c24c, 0x2f9a3d, 0x66cc55];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2 + r() * 0.5,
        h = (1.0 + r() * 1.2) * s,
        d = (0.3 + r() * 0.4) * s;
      B.put(
        T.leaf,
        xf(new THREE.IcosahedronGeometry(0.42 * s, 1), 0, 0, 0, 0, 0, 0, 1, 0.55, 1.25),
        x + Math.cos(a) * d,
        y + h + 0.8 * s,
        z + Math.sin(a) * d,
        r(),
        a,
        r() * 0.6,
        greens[i % 4]
      );
    }
  }
  function flowers(B, x, y, z, w, d, n, seed, cols = [0xff4f6d, 0xffd23f, 0xff8ad8, 0xffffff, 0xa66bff, 0xff8c2a]) {
    const T = MAT(),
      r = rng(seed);
    for (let i = 0; i < n; i++) {
      const fx = x + (r() - 0.5) * w,
        fz = z + (r() - 0.5) * d;
      B.put(T.leaf, xf(SPH(0.26, 8, 6), 0, 0, 0, 0, 0, 0, 1, 0.7, 1), fx, y + 0.12, fz, 0, 0, 0, r() < 0.5 ? 0x3fae45 : 0x2f9a3d);
      B.put(
        T.toy,
        new THREE.IcosahedronGeometry(0.15 + r() * 0.07, 0),
        fx + (r() - 0.5) * 0.2,
        y + 0.32 + r() * 0.15,
        fz + (r() - 0.5) * 0.2,
        r(),
        r(),
        0,
        cols[(r() * cols.length) | 0]
      );
    }
  }
  const glowTex = () =>
    once('glowTex', () =>
      cv(128, 128, (c, w, h) => {
        const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,240,200,1)');
        g.addColorStop(0.25, 'rgba(255,200,110,.55)');
        g.addColorStop(1, 'rgba(255,170,60,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      })
    );

  // ================================================================ GTA-reel extras (helpers)
  function halo(parent, x, y, z, s = 3.4, color = 0xffd38a) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex(),
        color,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.85
      })
    );
    sp.position.set(x, y, z);
    sp.scale.set(s, s, 1);
    sp.visible = false;
    sp.renderOrder = 5;
    parent.add(sp);
    return sp;
  }
  // wrap a paragraph (\n = hard break) into lines that fit maxW with the current font
  function wrapLines(c, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      const words = para.split(/\s+/).filter(Boolean);
      let line = '';
      for (const w of words) {
        const t = line ? line + ' ' + w : w;
        if (line && c.measureText(t).width > maxW) {
          out.push(line);
          line = w;
        } else line = t;
      }
      out.push(line);
    }
    return out;
  }
  // multi-line centred text block that shrinks until it fits maxW × maxH
  function textBlock(
    c,
    text,
    cx,
    cy,
    maxW,
    maxH,
    size,
    {weight = '900', fam = F.black, fill = '#fff', lh = 1.12, stroke = null, lw = 0, shadow = null} = {}
  ) {
    let s = size,
      lines;
    for (;;) {
      font(c, s, weight, fam);
      lines = wrapLines(c, text, maxW);
      const wm = Math.max(...lines.map(l => c.measureText(l).width));
      if ((lines.length * s * lh <= maxH && wm <= maxW) || s <= 10) break;
      s -= 4;
    }
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const y0 = cy - ((lines.length - 1) * s * lh) / 2;
    lines.forEach((l, i) => {
      const y = y0 + i * s * lh;
      if (shadow) {
        c.fillStyle = shadow;
        c.fillText(l, cx + s * 0.04, y + s * 0.06);
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = lw;
        c.lineJoin = 'round';
        c.strokeText(l, cx, y);
      }
      c.fillStyle = fill;
      c.fillText(l, cx, y);
    });
    c.restore();
    return s;
  }
  // wobbly marker loop around (x,y)
  function handCircle(c, x, y, rx, ry, seed, col = '#e3121b', lw = 14) {
    const r = rng(seed);
    c.save();
    c.strokeStyle = col;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {
      c.lineWidth = pass ? lw * 0.55 : lw;
      c.beginPath();
      const a0 = -PI * 0.65 + r() * 0.4,
        ph = r() * 6,
        turns = PI * 2 + 0.45 + r() * 0.2;
      for (let i = 0; i <= 72; i++) {
        const a = a0 + (i / 72) * turns,
          k = 1 + 0.045 * Math.sin(a * 3 + ph) + (i / 72) * 0.07 + pass * 0.03;
        const px = x + Math.cos(a) * rx * k,
          py = y + Math.sin(a) * ry * k + pass * 4;
        i ? c.lineTo(px, py) : c.moveTo(px, py);
      }
      c.stroke();
    }
    c.restore();
  }
  // big marker X over a box centred at (x,y)
  function handX(c, x, y, w, h, seed, col = '#e3121b', lw = 18) {
    const r = rng(seed);
    c.save();
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineCap = 'round';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(x - w / 2 + r() * 14, y + s * (-h / 2) + r() * 10);
      c.quadraticCurveTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 40, x + w / 2 - r() * 14, y - s * (-h / 2) + r() * 10);
      c.stroke();
    }
    c.restore();
  }
  // palm silhouette: trunk base (x,y), height hgt, lean (+ = right)
  function palm(c, x, y, hgt, lean, col) {
    c.save();
    c.fillStyle = col;
    c.strokeStyle = col;
    c.lineCap = 'round';
    const tx = x + lean * hgt,
      ty = y - hgt;
    c.lineWidth = hgt * 0.07;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + lean * hgt * 0.15, y - hgt * 0.55, tx, ty);
    c.stroke();
    for (let i = 0; i < 7; i++) {
      const a = -PI + (i / 6) * PI + (i % 2 ? 0.12 : -0.08),
        L = hgt * (0.42 + (i % 3) * 0.06);
      const ex = tx + Math.cos(a) * L,
        ey = ty + Math.sin(a) * L * 0.55 + L * 0.32;
      c.lineWidth = hgt * 0.035;
      c.beginPath();
      c.moveTo(tx, ty);
      c.quadraticCurveTo(tx + Math.cos(a) * L * 0.5, ty - L * 0.22, ex, ey);
      c.stroke();
      for (let k = 1; k < 7; k++) {
        const t = k / 7,
          px = tx + (ex - tx) * t,
          py = ty + (ey - ty) * t - Math.sin(t * PI) * L * 0.22;
        c.beginPath();
        c.ellipse(px, py + hgt * 0.025, hgt * 0.05, hgt * 0.016, a + 0.9, 0, 7);
        c.fill();
      }
    }
    c.beginPath();
    c.arc(tx, ty, hgt * 0.04, 0, 7);
    c.fill();
    c.restore();
  }
  // generic synthwave sunset city: sky gradient, striped sun, skyline, neon grid, palms (no game IP)
  function sunsetCity(c, w, h, seed = 3, {palms = true, grid = true} = {}) {
    const r = rng(seed),
      hor = h * 0.62;
    const g = c.createLinearGradient(0, 0, 0, hor);
    g.addColorStop(0, '#1d0b4e');
    g.addColorStop(0.35, '#6a1a8a');
    g.addColorStop(0.7, '#ff3c7e');
    g.addColorStop(1, '#ffb347');
    c.fillStyle = g;
    c.fillRect(0, 0, w, hor);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`;
      c.fillRect(r() * w, r() * hor * 0.35, 2 + r() * 2, 2 + r() * 2);
    }
    const sr = h * 0.3,
      sx = w * 0.5,
      sy = hor - h * 0.02,
      sg = c.createLinearGradient(0, sy - sr, 0, sy);
    sg.addColorStop(0, '#fff27a');
    sg.addColorStop(1, '#ff4fa0');
    c.save();
    c.beginPath();
    c.arc(sx, sy, sr, PI, 0);
    c.clip();
    c.fillStyle = sg;
    c.fillRect(sx - sr, sy - sr, sr * 2, sr);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 7; i++) {
      const yy = sy - sr * 0.5 + i * sr * 0.085;
      c.fillRect(sx - sr, yy, sr * 2, 3 + i * 2.2);
    }
    c.restore();
    // skyline
    const bcol = ['#2a0d52', '#341063', '#240a45'],
      wcol = ['#2ff3e0', '#ff5fd2', '#ffe066'];
    for (let layer = 0; layer < 2; layer++) {
      let x = -20;
      while (x < w) {
        const bw = w * (0.035 + r() * 0.05),
          bh = h * (layer ? 0.1 + r() * 0.22 : 0.16 + r() * 0.3),
          tall = r() < 0.15 ? h * 0.1 : 0;
        c.fillStyle = layer ? '#1a0838' : bcol[(r() * 3) | 0];
        c.fillRect(x, hor - bh - tall, bw, bh + tall + 2);
        if (tall && r() < 0.7) {
          c.fillRect(x + bw * 0.45, hor - bh - tall - h * 0.06, bw * 0.1, h * 0.06);
          c.fillStyle = '#ff3c3c';
          c.fillRect(x + bw * 0.43, hor - bh - tall - h * 0.065, bw * 0.14, h * 0.012);
        }
        if (!layer)
          for (let yy = hor - bh - tall + 10; yy < hor - 12; yy += 16)
            for (let xx = x + 6; xx < x + bw - 8; xx += 12)
              if (r() < 0.32) {
                c.fillStyle = wcol[(r() * 3) | 0];
                c.fillRect(xx, yy, 5, 7);
              }
        x += bw + (layer ? 0 : r() * 8);
      }
    }
    // ground / water with neon grid
    const gg = c.createLinearGradient(0, hor, 0, h);
    gg.addColorStop(0, '#2a0b4a');
    gg.addColorStop(1, '#0c0420');
    c.fillStyle = gg;
    c.fillRect(0, hor, w, h - hor);
    c.fillStyle = 'rgba(255,90,170,.45)';
    for (let i = 0; i < 8; i++) {
      const yy = hor + 6 + i * 9,
        ww = sr * (1.4 - i * 0.14);
      c.fillRect(sx - ww / 2, yy, ww, 3);
    }
    if (grid) {
      c.strokeStyle = 'rgba(47,243,224,.75)';
      c.lineWidth = 3;
      for (let i = 1; i < 9; i++) {
        const t = i / 9,
          yy = hor + (h - hor) * t * t;
        c.beginPath();
        c.moveTo(0, yy);
        c.lineTo(w, yy);
        c.stroke();
      }
      for (let i = -12; i <= 12; i++) {
        c.beginPath();
        c.moveTo(sx + i * w * 0.02, hor);
        c.lineTo(sx + i * w * 0.16, h);
        c.stroke();
      }
    }
    if (palms) {
      palm(c, w * 0.08, h, h * 0.62, 0.18, '#14052b');
      palm(c, w * 0.2, h, h * 0.44, 0.1, '#1d0838');
      palm(c, w * 0.93, h, h * 0.66, -0.2, '#14052b');
      palm(c, w * 0.8, h, h * 0.4, -0.1, '#1d0838');
    }
  }
  const neonPoster = () =>
    once('neonPoster', () =>
      cv(512, 720, (c, w, h) => {
        sunsetCity(c, w, h, 11, {grid: true});
        c.fillStyle = 'rgba(0,0,0,.25)';
        c.fillRect(0, 0, w, 150);
        txt(c, 'COMING SOON', w / 2, 80, w - 40, 76, {fill: '#ffffff', stroke: '#ff3c7e', lw: 6});
      })
    );
  const canMats = () =>
    once('gtaCans', () =>
      ['#7cff4f', '#ff3d8b', '#2fd0ff', '#ffb000'].map((col, i) => [
        M(0xffffff, {
          map: cv(256, 128, (c, w, h) => {
            c.fillStyle = col;
            c.fillRect(0, 0, w, h);
            c.fillStyle = '#111';
            c.fillRect(0, 0, w, 12);
            c.fillRect(0, h - 12, w, 12);
            c.save();
            c.translate(w / 2, h / 2 + 2);
            c.scale(0.5, 1);
            txt(c, 'ZAP!', 0, 0, 230, 84, {fill: '#111', stroke: '#fff', lw: 8});
            c.restore();
          }),
          roughness: 0.35,
          metalness: 0.2
        }),
        M(0xd8dde4, {roughness: 0.3, metalness: 0.6}),
        M(0xd8dde4, {roughness: 0.3, metalness: 0.6})
      ])
    );
  function can(parent, x, y, z, k, s = 1) {
    const m = new THREE.Mesh(CYL(0.16 * s, 0.16 * s, 0.46 * s, 16), canMats()[k % 4]);
    m.position.set(x, y + 0.23 * s, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const chipMat = k =>
    once('chips' + k, () =>
      M(0xffffff, {
        roughness: 0.5,
        metalness: 0.15,
        map: cv(256, 320, (c, w, h) => {
          const cols = [
            ['#e8433a', '#ffd23f'],
            ['#2f6fe0', '#ffffff'],
            ['#8a5cf0', '#7cff4f']
          ][k % 3];
          c.fillStyle = cols[0];
          c.fillRect(0, 0, w, h);
          c.fillStyle = 'rgba(255,255,255,.25)';
          for (let i = 0; i < 8; i++) c.fillRect(0, i * 40, w, 4);
          c.fillStyle = cols[1];
          c.beginPath();
          c.ellipse(w / 2, h * 0.62, 90, 60, -0.2, 0, 7);
          c.fill();
          txt(c, 'CHIPS', w / 2, h * 0.3, w - 30, 90, {fill: cols[1], stroke: '#111', lw: 10});
        })
      })
    );
  function chipBag(parent, x, y, z, ry, rx, k) {
    // puffy pillow bag ~1.0 × 1.25
    const geo = new RoundedBoxGeometry(1.0, 1.25, 0.34, 3, 0.15);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i),
        py = p.getY(i),
        pz = p.getZ(i);
      p.setZ(i, pz * (1 - Math.pow(Math.abs(py) / 0.625, 4) * 0.7) * (1 - Math.pow(Math.abs(px) / 0.5, 4) * 0.3));
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, chipMat(k));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0, 'YXZ');
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  // folding chair, seat top 1.9, faces +z (rotate PI to face -z)
  function foldChair(col) {
    const T = MAT(),
      P = new Piece();
    P.put(T.toy, RBOX(1.5, 0.18, 1.4, 0.06), 0, 1.81, 0, 0, 0, 0, col);
    P.put(T.toy, RBOX(1.5, 1.1, 0.16, 0.06), 0, 2.95, -0.68, -0.08, 0, 0, col);
    for (const sx of [-1, 1]) {
      P.put(T.metal, BOX(0.08, 1.8, 0.08), sx * 0.65, 0.9, 0.55, 0.12, 0, 0, 0x9aa3ad);
      P.put(T.metal, BOX(0.08, 3.4, 0.08), sx * 0.65, 1.7, -0.6, -0.04, 0, 0, 0x9aa3ad);
    }
    return P;
  }
  const brickTex = () =>
    once('gtaBrick', () =>
      cv(
        512,
        512,
        (c, w, h) => {
          const r = rng(17);
          c.fillStyle = '#efe2cc';
          c.fillRect(0, 0, w, h);
          const cols = ['#c8553d', '#d4613f', '#bb4a36', '#cf5a44', '#c24f3b'];
          for (let j = 0; j < 16; j++)
            for (let i = -1; i < 5; i++) {
              const x = i * 128 + (j % 2 ? 64 : 0),
                y = j * 32;
              c.fillStyle = cols[(r() * cols.length) | 0];
              c.fillRect(x + 3, y + 3, 122, 26);
            }
          noise(c, w, h, r, 1500, 0.06, 2);
        },
        true
      )
    );

  // ================================================================ LIVING ROOM (TV on the right wall)
  function tvDraw(c, w, h, mode, p = 0) {
    c.save();
    c.clearRect(0, 0, w, h);
    if (mode === 'loading') {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b0f24');
      g.addColorStop(1, '#1a0b2e');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      txt(c, 'LOADING...', w / 2, h * 0.4, w * 0.8, 210, {fill: '#ffffff'});
      const bw = w * 0.72,
        bh = 74,
        bx = (w - bw) / 2,
        by = h * 0.6,
        q = Math.max(0, Math.min(1, p));
      c.fillStyle = '#23264a';
      rr(c, bx, by, bw, bh, 37);
      c.fill();
      if (q > 0) {
        const bg = c.createLinearGradient(bx, 0, bx + bw, 0);
        bg.addColorStop(0, '#ff3c8e');
        bg.addColorStop(1, '#ffb347');
        c.fillStyle = bg;
        rr(c, bx + 8, by + 8, Math.max(58, (bw - 16) * q), bh - 16, 29);
        c.fill();
      }
      c.strokeStyle = '#ffffff';
      c.lineWidth = 6;
      rr(c, bx, by, bw, bh, 37);
      c.stroke();
      txt(c, Math.round(q * 100) + '%', w / 2, by + bh + 90, 400, 90, {fill: '#ffb347'});
    } else if (mode === 'game') {
      sunsetCity(c, w, h, 3);
    } else if (mode === 'title') {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ff2f8e');
      g.addColorStop(0.55, '#ff6a4d');
      g.addColorStop(1, '#ffb347');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,240,150,.35)';
      c.beginPath();
      c.arc(w / 2, h * 0.98, h * 0.42, 0, 7);
      c.fill();
      palm(c, w * 0.06, h, h * 0.55, 0.2, 'rgba(60,10,60,.55)');
      palm(c, w * 0.95, h, h * 0.6, -0.2, 'rgba(60,10,60,.55)');
      txt(c, 'GTA 6', w / 2, h * 0.47, w * 0.74, 400, {
        fill: '#ffffff',
        fam: '"Arial Black",Arial,sans-serif',
        shadow: 'rgba(90,0,50,.35)'
      });
    } else if (mode === 'countdown') {
      const g = c.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w * 0.7);
      g.addColorStop(0, '#2a0b4a');
      g.addColorStop(1, '#07061a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      txt(c, 'RELEASES IN', w / 2, h * 0.22, w * 0.7, 96, {fill: '#ff5fd2'});
      c.shadowColor = 'rgba(47,243,224,.9)';
      c.shadowBlur = 40;
      txt(c, '00:00:01', w / 2, h * 0.56, w * 0.92, 330, {fill: '#eafffd', fam: F.mono, weight: '700'});
      c.shadowBlur = 0;
    } else {
      // off: glossy black with a soft sheen
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#15171d');
      g.addColorStop(1, '#050608');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.07)';
      c.beginPath();
      c.moveTo(w * 0.1, 0);
      c.lineTo(w * 0.42, 0);
      c.lineTo(w * 0.2, h);
      c.lineTo(-w * 0.12, h);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,.04)';
      c.beginPath();
      c.moveTo(w * 0.5, 0);
      c.lineTo(w * 0.58, 0);
      c.lineTo(w * 0.36, h);
      c.lineTo(w * 0.28, h);
      c.fill();
    }
    c.restore();
  }
  const TV_LIGHT = {off: [0x000000, 0], loading: [0x7d86ff, 5], game: [0xff6aa8, 12], title: [0xff8a5c, 12], countdown: [0x5fe8ff, 8]};
  function makeLivingRoom() {
    const g = new THREE.Group();
    g.name = 'livingRoom';
    const W = 16,
      D = 14,
      H = 9,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket();
    if (PX) pfloor(g, W, D, 'wood_floor', 4, {tint: 0xe3a35f, sat: 0.6, contrast: 0.85, rough: 0.8});
    else floor(g, W, D, TEX.planks(), 4, 0xffffff, 0.55);
    shell(B, W, D, H, {back: 0xffb36b, left: 0xffcf86, right: 0x45b7c9, base: 0xffffff});
    B.put(T.toy, BOX(W, 0.16, 0.14), 0, 3.2, -hz + 0.07, 0, 0, 0, 0xffffff);
    B.put(T.toy, BOX(0.14, 0.16, D), -hx + 0.07, 3.2, 0, 0, 0, 0, 0xffffff);
    // window (back-left) + posters
    addWindow(g, B, -4.7, 5.3, -hz, 0, 3.4, 3.2, {curtain: 0xff5f8f});
    poster(g, B, 5.6, 5.5, -hz, 0, 2.1, 2.95, neonPoster(), 0x222034);
    const lvl = once('lvlUp', () =>
      cv(720, 440, (c, w, h) => {
        const gg = c.createLinearGradient(0, 0, w, h);
        gg.addColorStop(0, '#5b2bd6');
        gg.addColorStop(1, '#2fd0ff');
        c.fillStyle = gg;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#ff4f6d';
        const px = 22,
          hx0 = 70,
          hy0 = 130;
        ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'].forEach((row, j) =>
          [...row].forEach((b, i) => {
            if (b === '1') c.fillRect(hx0 + i * px, hy0 + j * px, px, px);
          })
        );
        txt(c, 'LEVEL', w * 0.62, h * 0.35, w * 0.55, 130, {fill: '#ffffff', stroke: '#1d0b4e', lw: 14});
        txt(c, 'UP!', w * 0.62, h * 0.7, w * 0.55, 160, {fill: '#ffd23f', stroke: '#1d0b4e', lw: 16});
      })
    );
    poster(g, B, -hx, 6.2, -0.45, PI / 2, 3.6, 2.2, lvl, 0xffffff);
    // TV on the right wall, facing -x
    const tz = -0.45,
      tY = 4.7,
      sW = 7.2,
      sH = (sW * 9) / 16;
    B.put(T.toy, RBOX(0.22, sH + 0.3, sW + 0.3, 0.06), hx - 0.13, tY, tz, 0, 0, 0, 0x101216);
    const tvC = cvs(1600, 900),
      tvT = tex(tvC),
      tvMat = basic(tvT, {toneMapped: false});
    const screen = decal(g, sW, sH, tvMat, hx - 0.25, tY, tz, -PI / 2);
    // media console under it + generic console box + soundbar + sub
    const cx = hx - 0.8;
    B.put(T.toy, RBOX(1.45, 1.5, 7.6, 0.1), cx, 0.95, tz, 0, 0, 0, 0xffffff);
    B.put(T.wood, RBOX(1.55, 0.14, 7.7, 0.05), cx, 1.75, tz);
    for (const s of [-1, 1])
      for (const z of [-3.5, 3.5]) B.put(T.metal, CYL(0.06, 0.04, 0.2, 8), cx + s * 0.55, 0.1, tz + z, 0, 0, 0, 0x333333);
    for (let i = 0; i < 3; i++) {
      const z = tz - 2.5 + i * 2.5;
      B.put(T.toy, RBOX(0.06, 1.2, 2.3, 0.03), cx - 0.73, 0.95, z, 0, 0, 0, [0xffd23f, 0x2fd0ff, 0xff5f8f][i]);
      B.put(T.metal, SPH(0.08, 8, 6), cx - 0.78, 1.2, z, 0, 0, 0, 0xffffff);
    }
    B.put(T.toy, RBOX(1.05, 0.36, 1.6, 0.06), cx - 0.05, 2.0, tz + 2.6, 0, 0, 0, 0x14161b); // console box
    B.put(T.toy, RBOX(1.07, 0.06, 1.62, 0.02), cx - 0.05, 2.0, tz + 2.6, 0, 0, 0, 0x2a2d35);
    B.put(T.toy, RBOX(0.42, 0.26, 4.6, 0.1), cx - 0.3, 1.95, tz, 0, 0, 0, 0x1b1d23); // soundbar
    B.put(T.toy, RBOX(1.1, 1.3, 1.1, 0.1), hx - 0.7, 0.65, tz + 4.6, 0, 0, 0, 0x1b1d23); // sub
    B.put(T.toy, CYL(0.38, 0.38, 0.04, 18), hx - 1.27, 0.7, tz + 4.6, 0, 0, PI / 2, 0x3a3d45);
    const led = mesh(BOX(0.02, 0.04, 1.2), basic(null, {color: 0x2ff3e0, toneMapped: false}), g, cx - 0.59, 2.0, tz + 2.6, 0, false);
    // couch facing +x (backrest toward -x)
    // seats 3.8 apart so seated R6 arms (4 wide) don't interpenetrate
    const ccx = -3.7,
      ccz = -0.45,
      SP = 3.8,
      P = new Piece(),
      cc = 0x2f6fe0,
      cl = 0x4f8cff,
      hl = SP * 1.5;
    P.put(T.soft, RBOX(2 * hl, 1.15, 2.7, 0.25), 0, 0.8, 0, 0, 0, 0, cc);
    for (let i = -1; i <= 1; i++) P.put(T.soft, RBOX(SP - 0.04, 0.55, 2.05, 0.22), i * SP, 1.63, 0.28, 0, 0, 0, cl);
    P.put(T.soft, RBOX(2 * hl, 2.4, 0.85, 0.3), 0, 2.0, -0.95, 0, 0, 0, cc);
    for (let i = -1; i <= 1; i++) P.put(T.soft, RBOX(SP - 0.12, 1.55, 0.55, 0.25), i * SP, 2.7, -0.38, -0.1, 0, 0, cl);
    for (const s of [-1, 1]) {
      P.put(T.soft, RBOX(0.75, 2.0, 2.7, 0.3), s * (hl + 0.37), 1.2, 0, 0, 0, 0, cc);
      P.put(T.toy, CYL(0.1, 0.07, 0.25, 8), s * (hl + 0.3), 0.12, 1.1, 0, 0, 0, 0x5a3a24);
      P.put(T.toy, CYL(0.1, 0.07, 0.25, 8), s * (hl + 0.3), 0.12, -1.1, 0, 0, 0, 0x5a3a24);
    }
    P.put(T.soft, RBOX(1.1, 1.1, 0.4, 0.2), -hl + 0.7, 2.25, -0.1, -0.2, 0.3, 0, 0xffd23f);
    P.put(T.soft, RBOX(1.0, 1.0, 0.38, 0.2), hl - 0.7, 2.2, -0.1, -0.2, -0.35, 0, 0xff5f8f);
    P.to(B, ccx, 0, ccz, PI / 2);
    const seats = [-SP, 0, SP].map(lx => {
      const [dx, dz] = rot(PI / 2, lx, 0.38);
      return spot(ccx + dx, 1.9, ccz + dz, PI / 2);
    });
    // rug + coffee table + snacks
    B.put(T.soft, RBOX(8.8, 0.05, 9.4, 0.02), -0.4, 0.025, tz, 0, 0, 0, 0xff8a3d);
    B.put(T.soft, RBOX(8.2, 0.06, 8.8, 0.02), -0.4, 0.03, tz, 0, 0, 0, 0xffd23f);
    B.put(T.soft, RBOX(6.6, 0.07, 7.2, 0.02), -0.4, 0.035, tz, 0, 0, 0, 0xff8a3d);
    const tx = 1.2,
      tH = 1.45;
    B.put(T.wood, RBOX(2.4, 0.2, 6.4, 0.08), tx, tH - 0.1, tz);
    B.put(T.toy, RBOX(2.2, 0.12, 6.2, 0.05), tx, 0.5, tz, 0, 0, 0, 0xffffff);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        B.put(T.toy, RBOX(0.22, tH - 0.2, 0.22, 0.06), tx + sx * 1.0, (tH - 0.2) / 2, tz + sz * 3.0, 0, 0, 0, 0xffffff);
    B.put(T.toy, CYL(0.55, 0.35, 0.35, 18), tx - 0.1, tH + 0.175, tz + 1.2, 0, 0, 0, 0xff5f8f);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        d = (i % 3) * 0.14;
      B.put(
        T.toy,
        xf(new THREE.CircleGeometry(0.12, 7), 0, 0, 0, -PI / 2 + 0.3, 0, 0),
        tx - 0.1 + Math.cos(a) * d,
        tH + 0.34 + (i % 2) * 0.03,
        tz + 1.2 + Math.sin(a) * d,
        0,
        a,
        0,
        0xffc94a
      );
    }
    controllerParts(new Piece()).to(B, tx - 0.45, tH + 0.1, tz - 0.4, -PI / 2 + 0.3);
    controllerParts(new Piece()).to(B, tx - 0.4, tH + 0.1, tz - 2.6, -PI / 2 - 0.4);
    chipBag(g, tx + 0.45, tH + 0.21, tz + 0.15, 0.4, -PI / 2 + 0.02, 0);
    chipBag(g, tx + 0.35, tH + 0.24, tz - 1.6, -0.7, -PI / 2 - 0.02, 1);
    chipBag(g, -1.4, 0.2, 3.4, 1.2, -PI / 2 + 0.02, 2);
    can(g, tx + 0.7, tH, tz - 2.7, 0);
    can(g, tx + 0.6, tH, tz + 2.3, 1);
    can(g, tx - 0.7, tH, tz + 0.6, 2);
    can(g, tx + 0.3, tH, tz + 2.9, 3);
    can(g, tx - 0.6, tH, tz - 1.5, 1);
    {
      const m = can(g, -0.9, 0.16, 2.6, 0);
      m.rotation.set(0, 0, PI / 2);
      m.position.y = 0.16;
    }
    {
      const m = can(g, 2.9, 0.16, 2.1, 2);
      m.rotation.set(PI / 2, 0, 0.6);
      m.position.y = 0.16;
    }
    // floor lamp (back-left) + plant (back-right)
    const lx = -6.9,
      lz = -hz + 1.0;
    B.put(T.toy, CYL(0.5, 0.55, 0.12, 18), lx, 0.06, lz, 0, 0, 0, 0x2a2d35);
    B.put(T.metal, CYL(0.06, 0.06, 5.6, 8), lx, 2.9, lz, 0, 0, 0, 0xd8dde4);
    const shade = M(0xfff0c8, {emissive: 0xffc070, emissiveIntensity: 0.9, roughness: 0.8, side: DS});
    shade.userData.noCast = true;
    B.put(shade, CYL(0.55, 0.85, 1.1, 20, true), lx, 6.05, lz);
    plant(B, 6.8, -hz + 0.95, 1.0, 7, {pot: 0xffd23f});
    // wall shelf (left wall, front) with game cases
    B.put(T.wood, RBOX(1.0, 0.12, 3.0, 0.04), -hx + 0.5, 4.6, 4.2);
    {
      const r = rng(31);
      for (let i = 0; i < 9; i++)
        B.put(
          T.toy,
          RBOX(0.75, 1.0, 0.16, 0.02),
          -hx + 0.5,
          5.18,
          3.0 + i * 0.27,
          0,
          0,
          (r() - 0.5) * 0.05,
          [0x2f6fe0, 0xe8433a, 0x2fb36b, 0x8a5cf0, 0xffd23f, 0x14161b][(r() * 6) | 0]
        );
    }
    B.flush(g);
    const tvLight = new THREE.PointLight(0xff6aa8, 0, 16, 1.2);
    tvLight.position.set(hx - 2.4, tY, tz);
    g.add(tvLight);
    const setTV = (mode = 'off', p = 0) => {
      if (!TV_LIGHT[mode]) mode = 'off';
      tvDraw(tvC.getContext('2d'), 1600, 900, mode, p);
      tvT.needsUpdate = true;
      const [col, I] = TV_LIGHT[mode];
      tvLight.color.set(col);
      tvLight.intensity = I;
      tvLight.visible = I > 0;
      g.userData.tvMode = mode;
    };
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      seats,
      setTV,
      tvLight,
      tvScreen: screen,
      tvMode: 'off',
      tvCenter: V(hx - 0.25, tY, tz),
      tvSize: {w: sW, h: sH},
      calendarSpot: {x: 1.3, y: 5, z: -hz + 0.1},
      coffeeTable: V(tx, tH, tz),
      consoleLed: led
    };
    setTV('off');
    return g;
  }

  // ================================================================ WALL CALENDAR
  function calDraw(c, w, h, state) {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#e3121b';
    c.fillRect(0, 0, w, 270);
    txt(c, 'GTA 6', w / 2, 98, w - 120, 130, {fill: '#ffffff'});
    txt(c, 'RELEASE DATE', w / 2, 210, w - 120, 92, {fill: '#ffffff'});
    // faint month grid
    const gx = 40,
      gy = 330,
      gw = w - 80,
      gh = h - 370,
      cw = gw / 7,
      ch = gh / 6;
    c.fillStyle = '#c9ccd6';
    font(c, 34, 800, F.sans);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach((d, i) => c.fillText(d, gx + cw * (i + 0.5), 300));
    c.strokeStyle = '#e6e8ee';
    c.lineWidth = 3;
    for (let i = 0; i <= 7; i++) {
      c.beginPath();
      c.moveTo(gx + i * cw, gy);
      c.lineTo(gx + i * cw, gy + gh);
      c.stroke();
    }
    for (let j = 0; j <= 6; j++) {
      c.beginPath();
      c.moveTo(gx, gy + j * ch);
      c.lineTo(gx + gw, gy + j * ch);
      c.stroke();
    }
    c.fillStyle = '#d2d5dd';
    font(c, 26, 700, F.sans);
    c.textAlign = 'left';
    c.textBaseline = 'top';
    for (let k = 0; k < 30; k++) {
      const i = (k + 3) % 7,
        j = ((k + 3) / 7) | 0;
      c.fillText(String(k + 1), gx + i * cw + 8, gy + j * ch + 6);
    }
    // handwriting
    const ink = '#1b2a6b',
      hand = '"Marker Felt","Comic Sans MS",cursive';
    const write = (s, y, size, maxW) => {
      const sz = txt(c, s, w / 2, y, maxW, size, {fill: ink, fam: hand, weight: '700'});
      font(c, sz, '700', hand);
      return [c.measureText(s).width, sz];
    };
    const [w0, s0] = write('2025', 470, 230, w - 200);
    if (state === 0) handCircle(c, w / 2, 470, w0 / 2 + 70, s0 * 0.62, 4);
    else handX(c, w / 2, 470, w0 + 80, s0 * 0.9, 5);
    if (state >= 1) {
      const [w1, s1] = write('MAY 26, 2026', 780, 120, w - 260);
      if (state === 1) handCircle(c, w / 2, 780, w1 / 2 + 40, s1 * 0.8, 6);
      else handX(c, w / 2, 780, w1 + 30, s1 * 1.05, 7);
    }
    if (state >= 2) {
      const [w2, s2] = write('NOV 19, 2026', 1085, 120, w - 260);
      handCircle(c, w / 2, 1085, w2 / 2 + 40, s2 * 0.8, 8);
    }
  }
  function makeCalendar() {
    const g = new THREE.Group();
    g.name = 'calendar';
    const T = MAT(),
      B = new Bucket();
    const W = 4,
      H = 5;
    B.put(T.soft, RBOX(W + 0.14, H + 0.14, 0.06, 0.02), 0, 0, -0.02, 0, 0, 0, 0x8a6a4a);
    for (let k = 0; k < 4; k++) B.put(T.soft, BOX(W - 0.02, 0.02, 0.03), 0, -H / 2 + 0.02 + k * 0.025, 0.025, 0, 0, 0, 0xf0f0f0);
    for (let i = 0; i < 11; i++)
      B.put(T.metal, new THREE.TorusGeometry(0.09, 0.022, 6, 14), -W / 2 + 0.3 + (i * (W - 0.6)) / 10, H / 2, 0.02, 0, PI / 2, 0, 0x9aa3ad);
    B.put(T.metal, CYL(0.05, 0.05, 0.2, 8), 0, H / 2 + 0.25, -0.02, PI / 2, 0, 0, 0x555555);
    B.put(T.metal, xf(new THREE.TorusGeometry(0.18, 0.02, 6, 16, PI), 0, 0, 0, 0, 0, 0), 0, H / 2 + 0.05, -0.02, 0, 0, 0, 0x9aa3ad);
    B.flush(g);
    const cC = cvs(1024, 1280),
      cT = tex(cC),
      face = decal(g, W, H, M(0xffffff, {map: cT, roughness: 0.75}), 0, 0, 0.045);
    const setState = n => {
      n = Math.max(0, Math.min(2, n | 0));
      calDraw(cC.getContext('2d'), 1024, 1280, n);
      cT.needsUpdate = true;
      g.userData.state = n;
    };
    g.userData = {size: V(W + 0.14, H + 0.5, 0.1), setState, face, state: 0};
    setState(0);
    return g;
  }

  // ================================================================ CONTROLLER (generic, unbranded)
  function controllerParts(P) {
    const T = MAT(),
      body = 0x2b2e37,
      dark = 0x17181d;
    P.put(T.toy, RBOX(0.5, 0.12, 0.3, 0.055), 0, 0, -0.03, 0, 0, 0, body);
    for (const s of [-1, 1])
      P.put(T.toy, xf(SPH(0.13, 16, 12), 0, 0, 0, 0, 0, 0, 1, 0.72, 1.55), s * 0.25, -0.008, 0.07, 0, -s * 0.38, 0, body);
    for (const s of [-1, 1]) P.put(T.toy, RBOX(0.15, 0.05, 0.07, 0.02), s * 0.18, 0.02, -0.175, 0, 0, 0, dark);
    // d-pad (left), face buttons (right)
    P.put(T.toy, BOX(0.12, 0.03, 0.04), -0.15, 0.06, -0.05, 0, 0, 0, dark);
    P.put(T.toy, BOX(0.04, 0.03, 0.12), -0.15, 0.06, -0.05, 0, 0, 0, dark);
    [
      [0, -0.045, 0x7cff4f],
      [0.045, 0, 0xff4f6d],
      [-0.045, 0, 0x2fd0ff],
      [0, 0.045, 0xffd23f]
    ].forEach(([dx, dz, col]) => P.put(T.toy, CYL(0.022, 0.022, 0.03, 12), 0.15 + dx, 0.065, -0.05 + dz, 0, 0, 0, col));
    // two sticks
    for (const s of [-1, 1]) {
      P.put(T.toy, CYL(0.05, 0.055, 0.03, 14), s * 0.085, 0.06, 0.06, 0, 0, 0, dark);
      P.put(T.toy, CYL(0.02, 0.02, 0.05, 8), s * 0.085, 0.09, 0.06, 0, 0, 0, dark);
      P.put(T.toy, CYL(0.048, 0.045, 0.025, 16), s * 0.085, 0.12, 0.06, 0, 0, 0, 0x3a3e48);
    }
    // small centre buttons + light
    for (const s of [-1, 1]) P.put(T.toy, RBOX(0.04, 0.02, 0.02, 0.008), s * 0.045, 0.062, -0.07, 0, 0, 0, 0x8a909c);
    P.put(T.toy, CYL(0.018, 0.018, 0.02, 10), 0, 0.062, -0.12, 0, 0, 0, 0x2ff3e0);
    return P;
  }
  function makeController() {
    const g = new THREE.Group();
    g.name = 'controller';
    const B = new Bucket();
    controllerParts(new Piece()).to(B);
    B.flush(g);
    g.userData = {size: V(0.82, 0.2, 0.5), top: 0.13, front: '+z (handles point toward +z, the player)'};
    return g;
  }

  // ================================================================ CLASSROOM
  function boardDraw(c, w, h, text) {
    const r = rng(42);
    c.fillStyle = '#2f5a3e';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const x = r() * w,
        y = r() * h,
        R = 60 + r() * 160,
        g = c.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, 'rgba(255,255,255,.06)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
    noise(c, w, h, r, 3000, 0.05, 2);
    textBlock(c, text, w / 2, h / 2 + 10, w - 180, h - 120, 230, {fam: F.chalk, weight: '700', fill: 'rgba(250,250,245,.95)'});
  }
  function makeClassroom() {
    const g = new THREE.Group();
    g.name = 'classroom';
    const W = 24,
      D = 18,
      H = 9,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket(),
      r = rng(73);
    if (PX) pfloor(g, W, D, 'tile', 3, {tint: 0xe4eaf4, sat: 0, contrast: 0.7, rough: 0.7});
    else floor(g, W, D, TEX.tiles('#e9eef6', '#d8e1ef', 'classFloor'), 3, 0xffffff, 0.5);
    shell(B, W, D, H, {back: 0xffe28a, left: 0x9ad7ff, right: 0x9ad7ff, base: 0x2f6fe0});
    // chalkboard
    const bx = 1.5,
      bY = 5.1,
      bW = 11,
      bH = 4;
    B.put(T.wood, RBOX(bW + 0.5, bH + 0.5, 0.2, 0.06), bx, bY, -hz + 0.1);
    B.put(T.wood, RBOX(bW + 0.3, 0.14, 0.45, 0.04), bx, bY - bH / 2 - 0.2, -hz + 0.3);
    for (let i = 0; i < 4; i++)
      B.put(
        T.toy,
        xf(CYL(0.04, 0.04, 0.4, 8), 0, 0, 0, 0, 0, PI / 2),
        bx - 4 + i * 0.55,
        bY - bH / 2 - 0.09,
        -hz + 0.32,
        0,
        0,
        0,
        [0xffffff, 0xffffff, 0xffd23f, 0xff8ad8][i]
      );
    B.put(T.toy, RBOX(0.9, 0.2, 0.35, 0.05), bx + 3.5, bY - bH / 2 - 0.03, -hz + 0.3, 0, 0, 0, 0x2a2d35);
    B.put(T.soft, BOX(0.85, 0.08, 0.3), bx + 3.5, bY - bH / 2 - 0.14, -hz + 0.3, 0, 0, 0, 0xd8d0c0);
    const bC = cvs(2048, 745),
      bT = tex(bC),
      boardM = M(0xffffff, {map: bT, roughness: 0.9, emissive: 0xffffff, emissiveMap: bT, emissiveIntensity: 0.12});
    decal(g, bW, bH, boardM, bx, bY, -hz + 0.21);
    const setBoard = (text = 'NO SCHOOL TODAY') => {
      boardDraw(bC.getContext('2d'), 2048, 745, String(text));
      bT.needsUpdate = true;
      g.userData.boardText = text;
    };
    // alphabet strip above the board
    const abc = once('abc', () =>
      cv(2048, 160, (c, w, h) => {
        const L = 'AaBbCcDdEeFfGgHhIiJjKkLlMm';
        const n = 13;
        for (let i = 0; i < n; i++) {
          c.fillStyle = ['#ff5f6d', '#ffd23f', '#5cc96b', '#37a8f0', '#a66bff'][i % 5];
          c.fillRect((i * w) / n, 0, w / n - 6, h);
          txt(c, L[i * 2] + L[i * 2 + 1], ((i + 0.5) * w) / n, h / 2 + 6, w / n - 20, 110, {
            fill: '#fff',
            stroke: '#1d2a50',
            lw: 8,
            fam: F.round
          });
        }
      })
    );
    decal(g, 13, 1.0, M(0xffffff, {map: abc, roughness: 0.8}), bx, 8.05, -hz + 0.03);
    // wall clock (back right)
    {
      const t = once('clockFace', () =>
        cv(256, 256, (c, w, h) => {
          c.fillStyle = '#fff';
          c.beginPath();
          c.arc(128, 128, 124, 0, 7);
          c.fill();
          c.fillStyle = '#222';
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * PI * 2;
            c.fillRect(128 + Math.sin(a) * 100 - 4, 128 - Math.cos(a) * 100 - 10, 8, 20);
          }
          c.strokeStyle = '#222';
          c.lineCap = 'round';
          c.lineWidth = 12;
          c.beginPath();
          c.moveTo(128, 128);
          c.lineTo(128, 60);
          c.stroke();
          c.lineWidth = 9;
          c.beginPath();
          c.moveTo(128, 128);
          c.lineTo(180, 150);
          c.stroke();
        })
      );
      B.put(T.toy, CYL(0.85, 0.85, 0.2, 28), 9.8, 6.8, -hz + 0.1, PI / 2, 0, 0, 0xe8433a);
      decal(g, 1.5, 1.5, M(0xffffff, {map: t, transparent: true}), 9.8, 6.8, -hz + 0.21);
    }
    // windows on the left wall
    for (const z of [-3.5, 3.5]) addWindow(g, B, -hx, 5.2, z, PI / 2, 4.0, 3.6, {sill: true});
    // posters on the right wall
    const pr = once('readPoster', () =>
      cv(440, 600, (c, w, h) => {
        c.fillStyle = '#ffd23f';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#e8433a';
        c.beginPath();
        c.moveTo(w / 2, 300);
        c.lineTo(80, 250);
        c.lineTo(80, 480);
        c.lineTo(w / 2, 530);
        c.lineTo(w - 80, 480);
        c.lineTo(w - 80, 250);
        c.fill();
        c.strokeStyle = '#fff';
        c.lineWidth = 8;
        c.beginPath();
        c.moveTo(w / 2, 300);
        c.lineTo(w / 2, 530);
        c.stroke();
        txt(c, 'READ!', w / 2, 140, w - 60, 150, {fill: '#2f6fe0', stroke: '#fff', lw: 12});
      })
    );
    poster(g, B, hx, 5.6, -3, -PI / 2, 2.2, 3.0, pr, 0xffffff);
    const mp = once('mathPoster', () =>
      cv(440, 600, (c, w, h) => {
        c.fillStyle = '#37a8f0';
        c.fillRect(0, 0, w, h);
        txt(c, '2+2=4', w / 2, 180, w - 60, 140, {fill: '#fff', stroke: '#1d2a50', lw: 12});
        txt(c, 'MATH', w / 2, 420, w - 60, 150, {fill: '#ffd23f', stroke: '#1d2a50', lw: 12});
      })
    );
    poster(g, B, hx, 5.6, 3, -PI / 2, 2.2, 3.0, mp, 0xffffff);
    // bookshelf (right back corner)
    B.put(T.toy, RBOX(1.4, 4.4, 3.6, 0.08), hx - 0.75, 2.2, -6.4, 0, 0, 0, 0xffffff);
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 9; i++)
        B.put(
          T.toy,
          RBOX(0.9, 0.9 + r() * 0.3, 0.26, 0.03),
          hx - 0.9,
          0.65 + k * 1.4 + 0.45,
          -7.8 + i * 0.33,
          0,
          0,
          (r() - 0.5) * 0.12,
          [0xe8433a, 0x2f6fe0, 0x2fb36b, 0xffd23f, 0x8a5cf0, 0xff8c2a][(r() * 6) | 0]
        );
    // teacher's desk (front-left) + office chair behind it facing +z
    const tdx = -6.5,
      tdz = -5.4,
      tdY = 3.4;
    B.put(T.wood, RBOX(4.8, 0.25, 2.3, 0.08), tdx, tdY - 0.125, tdz);
    B.put(T.toy, RBOX(4.6, tdY - 0.3, 0.2, 0.06), tdx, (tdY - 0.3) / 2 + 0.05, tdz + 1.0, 0, 0, 0, 0x8a5530);
    for (const s of [-1, 1]) B.put(T.toy, RBOX(1.3, tdY - 0.3, 2.0, 0.06), tdx + s * 1.65, (tdY - 0.3) / 2 + 0.05, tdz, 0, 0, 0, 0x9a6036);
    for (let k = 0; k < 3; k++) B.put(T.metal, SPH(0.07, 8, 6), tdx - 1.65, 0.8 + k * 0.9, tdz - 1.02, 0, 0, 0, 0xffd23f);
    const tcz = tdz - 1.55;
    B.put(T.toy, RBOX(1.7, 0.4, 1.6, 0.18), tdx, 1.7, tcz, 0, 0, 0, 0x2a2d35);
    B.put(T.toy, RBOX(1.7, 2.2, 0.35, 0.18), tdx, 3.1, tcz - 0.8, -0.08, 0, 0, 0x2a2d35);
    B.put(T.metal, CYL(0.1, 0.1, 1.3, 8), tdx, 0.85, tcz, 0, 0, 0, 0x9aa3ad);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      B.put(T.metal, xf(BOX(0.12, 0.1, 0.8), 0, 0, 0.4, 0, 0, 0), tdx, 0.2, tcz, 0, a, 0, 0x2a2d35);
      B.put(T.toy, SPH(0.1, 8, 6), tdx + Math.sin(a) * 0.8, 0.1, tcz + Math.cos(a) * 0.8, 0, 0, 0, 0x111111);
    }
    // tissue box, apple, papers, pencil cup on the desk
    B.put(T.toy, RBOX(0.8, 0.5, 0.45, 0.06), tdx + 1.4, tdY + 0.25, tdz + 0.3, 0, -0.2, 0, 0x37a8f0);
    for (let i = 0; i < 4; i++)
      B.put(
        T.toy,
        xf(SPH(0.08, 6, 4), 0, 0, 0, 0, 0, 0, 1, 1, 1),
        tdx + 1.2 + i * 0.14,
        tdY + 0.52,
        tdz + 0.33 + (i % 2) * 0.05,
        0,
        0,
        0,
        0xffffff
      );
    B.put(
      T.soft,
      lumpy(xf(SPH(0.18, 10, 8), 0, 0, 0, 0, 0, 0, 1.3, 1.6, 1), 0.2, 3),
      tdx + 1.38,
      tdY + 0.62,
      tdz + 0.29,
      0,
      -0.2,
      0,
      0xffffff
    );
    B.put(T.toy, xf(SPH(0.32, 16, 12), 0, 0, 0, 0, 0, 0, 1, 0.9, 1), tdx - 1.4, tdY + 0.3, tdz + 0.4, 0, 0, 0, 0xe8232a);
    B.put(T.toy, CYL(0.025, 0.03, 0.2, 6), tdx - 1.4, tdY + 0.64, tdz + 0.4, 0, 0, 0.2, 0x5a3a24);
    B.put(T.leaf, xf(SPH(0.11, 8, 6), 0, 0, 0, 0, 0, 0, 1.6, 0.3, 0.8), tdx - 1.28, tdY + 0.66, tdz + 0.4, 0, 0, -0.4, 0x3fae45);
    B.put(T.soft, BOX(1.0, 0.12, 0.75), tdx - 0.1, tdY + 0.06, tdz + 0.2, 0, 0.15, 0, 0xffffff);
    B.put(T.toy, CYL(0.18, 0.16, 0.45, 12), tdx + 0.3, tdY + 0.22, tdz - 0.6, 0, 0, 0, 0xffd23f);
    for (let i = 0; i < 4; i++)
      B.put(
        T.toy,
        CYL(0.025, 0.025, 0.55, 6),
        tdx + 0.3 + (i - 1.5) * 0.06,
        tdY + 0.5,
        tdz - 0.6,
        (i - 1.5) * 0.12,
        0,
        ((i % 2) - 0.5) * 0.2,
        [0xff8c2a, 0x2f6fe0, 0xe8433a, 0x2fb36b][i]
      );
    // student desks + chairs (students face -z, toward the board)
    const desks = [],
      cols = [-7.5, -2.5, 2.5, 7.5],
      rows = [-1.6, 2.6, 6.8],
      dY = 3.1;
    rows.forEach((z, ri) =>
      cols.forEach((x, ci) => {
        B.put(T.wood, RBOX(2.4, 0.16, 1.6, 0.05), x, dY - 0.08, z);
        B.put(T.toy, RBOX(2.2, 0.06, 1.4, 0.02), x, dY - 0.55, z, 0, 0, 0, 0x8a909c);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            B.put(T.metal, BOX(0.1, dY - 0.16, 0.1), x + sx * 1.05, (dY - 0.16) / 2, z + sz * 0.65, 0, 0, 0, 0x9aa3ad);
        const chz = z + 1.55,
          col = [0xff8c2a, 0x2fb36b, 0x37a8f0, 0xff4f6d, 0xffd23f, 0xa66bff][(ri * 4 + ci) % 6];
        foldChair(col).to(B, x, 0, chz, PI);
        desks.push({x, y: 1.9, z: chz, ry: PI, deskTop: dY, deskZ: z});
        if ((ri + ci) % 2 === 0) {
          B.put(T.toy, RBOX(0.9, 0.12, 1.15, 0.03), x - 0.4, dY + 0.06, z, 0, 0.2, 0, [0xe8433a, 0x2f6fe0, 0x8a5cf0][(ri + ci) % 3]);
        } else B.put(T.toy, CYL(0.04, 0.04, 0.9, 6), x + 0.3, dY + 0.04, z + 0.1, 0, 0.8, PI / 2, 0xffd23f);
      })
    );
    B.flush(g);
    const L1 = new THREE.PointLight(0xfff4e0, 20, 26, 1.1);
    L1.position.set(0, 8.5, 0);
    g.add(L1);
    setBoard();
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      setBoard,
      boardText: 'NO SCHOOL TODAY',
      boardCenter: V(bx, bY, -hz + 0.22),
      boardSize: {w: bW, h: bH},
      teacherSeat: spot(tdx, 1.9, tcz + 0.15, 0),
      teacherDesk: {x: tdx, z: tdz, top: tdY},
      desks,
      teacherStand: spot(bx - 3, 0, -hz + 1.6, 0)
    };
    return g;
  }

  // ================================================================ TOWN HALL
  function makeTownHall() {
    const g = new THREE.Group();
    g.name = 'townHall';
    const W = 30,
      D = 22,
      H = 12,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket();
    if (PX) pfloor(g, W, D, 'wood_floor', 4, {tint: 0xd9a066, sat: 0.45, contrast: 0.85, rough: 0.8});
    else floor(g, W, D, TEX.planks(), 4, 0xffffff, 0.55);
    shell(B, W, D, H, {back: 0xf3e2b8, left: 0xf6e9c8, right: 0xf6e9c8, base: 0x7a4a26});
    // wood wainscot
    B.put(T.wood, BOX(W, 3, 0.12), 0, 1.5, -hz + 0.06);
    for (const s of [-1, 1]) B.put(T.wood, BOX(0.12, 3, D), s * (hx - 0.06), 1.5, 0);
    B.put(T.toy, BOX(W, 0.2, 0.2), 0, 3.05, -hz + 0.1, 0, 0, 0, 0x7a4a26);
    for (const s of [-1, 1]) B.put(T.toy, BOX(0.2, 0.2, D), s * (hx - 0.1), 3.05, 0, 0, 0, 0, 0x7a4a26);
    for (const s of [-1, 1]) for (const z of [-4, 4]) addWindow(g, B, s * hx, 7.2, z, (-s * PI) / 2, 3.2, 4.4, {frame: 0xffffff});
    // stage
    const stH = 1.2,
      stZ0 = -hz,
      stZ1 = -5,
      stW = 24,
      stc = (stZ0 + stZ1) / 2;
    B.put(T.wood, RBOX(stW, stH, stZ1 - stZ0, 0.06), 0, stH / 2, stc);
    B.put(T.toy, RBOX(stW + 0.1, 0.25, 0.2, 0.05), 0, stH - 0.12, stZ1 + 0.02, 0, 0, 0, 0x7a2030);
    B.put(T.soft, BOX(stW - 0.4, 0.7, 0.06), 0, 0.5, stZ1 + 0.04, 0, 0, 0, 0x8a1f2e);
    for (let k = 0; k < 3; k++)
      B.put(T.wood, RBOX(2.6, (stH * (k + 1)) / 4, 0.6, 0.04), 0, (stH * (k + 1)) / 8, stZ1 + 0.3 + (2 - k) * 0.6);
    // red curtains at the stage sides
    for (const s of [-1, 1])
      for (let k = 0; k < 5; k++)
        B.put(T.soft, CYL(0.35, 0.45, H - 1, 10), s * (hx - 0.6 - k * 0.55), (H - 1) / 2, -hz + 0.9 + (k % 2) * 0.25, 0, 0, 0, 0xb3202f);
    // podium (stage left) with a mic
    const pdx = -7,
      pdz = -6.3;
    B.put(T.wood, RBOX(2.0, 3.1, 1.3, 0.08), pdx, stH + 1.55, pdz);
    B.put(T.wood, RBOX(2.3, 0.15, 1.6, 0.05), pdx, stH + 3.15, pdz - 0.05, 0.12, 0, 0);
    {
      const seal = once('seal', () =>
        cv(256, 256, (c, w, h) => {
          c.fillStyle = '#1d3a8a';
          c.beginPath();
          c.arc(128, 128, 124, 0, 7);
          c.fill();
          c.strokeStyle = '#ffd23f';
          c.lineWidth = 10;
          c.beginPath();
          c.arc(128, 128, 108, 0, 7);
          c.stroke();
          starPath(c, 128, 120, 70);
          c.fillStyle = '#ffd23f';
          c.fill();
          txt(c, 'TOWN', 128, 212, 150, 36, {fill: '#fff', fam: F.sans});
        })
      );
      decal(g, 1.2, 1.2, M(0xffffff, {map: seal, transparent: true, roughness: 0.5}), pdx, stH + 2.0, pdz + 0.66);
    }
    B.put(T.metal, xf(CYL(0.03, 0.03, 0.8, 6), 0, 0.4, 0, -0.6, 0, 0), pdx, stH + 3.2, pdz + 0.2, 0, 0, 0, 0x2a2d35);
    B.put(T.toy, SPH(0.12, 10, 8), pdx, stH + 3.55, pdz + 0.65, 0, 0, 0, 0x2a2d35);
    // banner + projector screen
    const bn = once('meetBanner', () =>
      cv(2560, 256, (c, w, h) => {
        c.fillStyle = '#d61f2c';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#ffffff';
        c.lineWidth = 10;
        c.strokeRect(18, 18, w - 36, h - 36);
        for (const x of [110, w - 110]) {
          starPath(c, x, h / 2, 56);
          c.fillStyle = '#ffd23f';
          c.fill();
        }
        txt(c, 'EMERGENCY TOWN MEETING', w / 2, h / 2 + 8, w - 420, 170, {fill: '#ffffff', stroke: '#7a0a10', lw: 10});
      })
    );
    decal(g, 20, 2.0, signMat(bn, 0.25), 0, 10.75, -hz + 0.08);
    for (const s of [-1, 1]) B.put(T.metal, CYL(0.04, 0.04, 0.4, 6), s * 9.6, 11.9, -hz + 0.08, 0, 0, 0, 0x555555);
    const scx = 2,
      scY = 6.6,
      scW = 11,
      scH = 6.19;
    B.put(T.toy, RBOX(scW + 0.5, scH + 0.5, 0.1, 0.04), scx, scY, -hz + 0.06, 0, 0, 0, 0x1b1d23);
    B.put(T.metal, xf(CYL(0.2, 0.2, scW + 1.2, 12), 0, 0, 0, 0, 0, PI / 2), scx, scY + scH / 2 + 0.45, -hz + 0.25, 0, 0, 0, 0xd8dde4);
    const sC = cvs(1600, 900),
      sT = tex(sC),
      sM = basic(sT, {toneMapped: false});
    decal(g, scW, scH, sM, scx, scY, -hz + 0.13);
    const setScreen = (text = 'HE HAS NEVER PLAYED GTA') => {
      const c = sC.getContext('2d');
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, 1600, 900);
      c.fillStyle = 'rgba(0,0,0,.05)';
      c.fillRect(0, 0, 1600, 18);
      textBlock(c, String(text), 800, 460, 1440, 760, 260, {fill: '#14161c'});
      sT.needsUpdate = true;
      g.userData.screenText = text;
    };
    // plants on stage
    plant(B, -10.5, -9.8, 1.0, 3, {pot: 0x2f6fe0, y: stH});
    plant(B, 10.8, -9.8, 1.0, 5, {pot: 0x2f6fe0, y: stH});
    // folding chairs facing the stage
    const seats = [],
      xs = [-11.2, -8.2, -5.2, -2.2, 2.2, 5.2, 8.2, 11.2],
      rowsZ = [-0.5, 3.5, 7.5];
    rowsZ.forEach((z, ri) =>
      xs.forEach((x, i) => {
        foldChair([0x2f6fe0, 0x37a8f0][(i + ri) % 2]).to(B, x, 0, z, PI);
        seats.push(spot(x, 1.9, z, PI));
      })
    );
    // projector cart in the aisle at the back
    B.put(T.toy, RBOX(1.4, 0.12, 1.0, 0.04), 0, 2.6, 9.6, 0, 0, 0, 0x2a2d35);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) B.put(T.metal, CYL(0.05, 0.05, 2.6, 6), sx * 0.6, 1.3, 9.6 + sz * 0.4, 0, 0, 0, 0x9aa3ad);
    B.put(T.toy, RBOX(1.0, 0.45, 0.8, 0.1), 0, 2.9, 9.6, 0, 0, 0, 0xf2f4f7);
    B.put(T.toy, CYL(0.15, 0.15, 0.1, 14), 0, 2.9, 9.18, PI / 2, 0, 0, 0x14161b);
    // coffee table by the right wall
    B.put(T.toy, RBOX(1.6, 0.14, 4.0, 0.05), hx - 1.3, 2.8, 4, 0, 0, 0, 0xffffff);
    B.put(T.soft, BOX(1.62, 2.4, 4.02), hx - 1.3, 1.5, 4, 0, 0, 0, 0x2f6fe0);
    B.put(T.metal, CYL(0.35, 0.35, 1.0, 14), hx - 1.3, 3.37, 3.0, 0, 0, 0, 0xd8dde4);
    for (let i = 0; i < 5; i++) B.put(T.toy, CYL(0.13, 0.1, 0.3, 10), hx - 1.4 + (i % 2) * 0.3, 3.02, 4.2 + i * 0.35, 0, 0, 0, 0xffffff);
    B.flush(g);
    const L1 = new THREE.PointLight(0xfff2dc, 34, 36, 1.1);
    L1.position.set(0, 10.5, 2);
    g.add(L1);
    setScreen();
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      seats,
      setScreen,
      screenText: 'HE HAS NEVER PLAYED GTA',
      screenCenter: V(scx, scY, -hz + 0.14),
      screenSize: {w: scW, h: scH},
      stageTop: stH,
      stageFrontZ: stZ1,
      podiumSpot: spot(pdx, stH, pdz - 1.25, 0),
      accusedSpot: spot(10.2, stH, -7.0, 0)
    };
    return g;
  }

  // ================================================================ PIZZA SHOP (exterior storefront)
  const pizzaInteriorTex = () =>
    once('pizzaInt', () =>
      cv(1024, 576, (c, w, h) => {
        const r = rng(23);
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#fff0c8');
        g.addColorStop(1, '#ffc87a');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 4; j++) {
            c.fillStyle = (i + j) % 2 ? '#ffffff' : '#e8433a';
            c.fillRect(i * 128, h - 120 + j * 30, 128, 30);
          }
        c.fillStyle = '#9a5a2a';
        c.fillRect(0, h - 190, w, 70);
        c.fillStyle = '#c8783a';
        c.fillRect(0, h - 200, w, 16);
        // pizza oven arch with glow
        c.fillStyle = '#b8552f';
        c.beginPath();
        c.arc(760, 300, 170, PI, 0);
        c.lineTo(930, 380);
        c.lineTo(590, 380);
        c.fill();
        const og = c.createRadialGradient(760, 320, 10, 760, 320, 110);
        og.addColorStop(0, '#fff3a0');
        og.addColorStop(0.5, '#ff9a2e');
        og.addColorStop(1, '#5a1a08');
        c.fillStyle = og;
        c.beginPath();
        c.arc(760, 330, 100, PI, 0);
        c.lineTo(860, 380);
        c.lineTo(660, 380);
        c.fill();
        // menu board
        c.fillStyle = '#20232b';
        rr(c, 60, 60, 420, 260, 16);
        c.fill();
        txt(c, 'MENU', 270, 110, 360, 64, {fill: '#ffd23f'});
        font(c, 34, 700, F.hand);
        c.fillStyle = '#ffffff';
        c.textAlign = 'left';
        ['CHEESE ..... $2', 'PEPPERONI .. $3', 'SUPREME .... $4'].forEach((s, i) => c.fillText(s, 90, 175 + i * 50));
        // pizzas on the counter
        for (const x of [130, 330]) {
          c.fillStyle = '#f2c46a';
          c.beginPath();
          c.ellipse(x, h - 205, 80, 22, 0, 0, 7);
          c.fill();
          c.fillStyle = '#e8433a';
          c.beginPath();
          c.ellipse(x, h - 207, 66, 16, 0, 0, 7);
          c.fill();
          c.fillStyle = '#b5202a';
          for (let k = 0; k < 6; k++) {
            c.beginPath();
            c.ellipse(x - 45 + r() * 90, h - 207 + (r() - 0.5) * 14, 9, 4, 0, 0, 7);
            c.fill();
          }
        }
        c.fillStyle = 'rgba(255,255,255,.35)';
        c.beginPath();
        c.moveTo(80, h);
        c.lineTo(330, 0);
        c.lineTo(400, 0);
        c.lineTo(150, h);
        c.fill();
      })
    );
  function makePizzaShop() {
    const g = new THREE.Group();
    g.name = 'pizzaShop';
    const W = 14,
      H = 10,
      Dp = 6,
      SW = 0.25,
      T = MAT(),
      B = new Bucket();
    // sidewalk + curb
    const walk = PX
      ? PXm('paving', 4, {tint: 0xf1e6cf, sat: 0.1, contrast: 0.9})
      : M(0xffffff, {map: TEX.tiles('#f4ead6', '#ece0c8', 'walk'), roughness: 0.85});
    B.put(walk, scaleUV(BOX(W + 4, SW, 5), (W + 4) / 2, 5 / 2), 0, SW / 2, 2.5);
    B.put(T.toy, BOX(W + 4, SW + 0.05, 0.3), 0, (SW + 0.05) / 2, 5.0, 0, 0, 0, 0xfafafa);
    // building box (brick) + parapet
    const brick = PX ? PXm('brick', 5, {tint: 0xd0634a, sat: 0.55, contrast: 0.9}) : M(0xffffff, {map: brickTex(), roughness: 0.85});
    B.put(brick, scaleUV(BOX(W, H, Dp), W / 4, H / 4), 0, H / 2, -Dp / 2);
    B.put(T.toy, RBOX(W + 0.3, 0.5, 0.7, 0.08), 0, H + 0.1, -0.1, 0, 0, 0, 0xf3ead8);
    B.put(T.toy, RBOX(W + 0.1, 0.9, 0.5, 0.1), 0, SW + 0.45, 0.2, 0, 0, 0, 0x1f8a4c);
    // shop window (left) + door (right)
    const wx = -2.7,
      wW = 6.4,
      wY = SW + 2.85,
      wH = 3.6;
    const winM = M(0xffffff, {
      map: pizzaInteriorTex(),
      emissive: 0xffffff,
      emissiveMap: pizzaInteriorTex(),
      emissiveIntensity: 0.35,
      roughness: 0.2
    });
    decal(g, wW, wH, winM, wx, wY, 0.03);
    B.put(T.toy, RBOX(wW + 0.5, 0.3, 0.4, 0.06), wx, wY + wH / 2 + 0.1, 0.15, 0, 0, 0, 0x1f8a4c);
    B.put(T.toy, RBOX(wW + 0.7, 0.3, 0.7, 0.06), wx, wY - wH / 2 - 0.1, 0.3, 0, 0, 0, 0x1f8a4c);
    for (const s of [-1, 0, 1])
      B.put(T.toy, RBOX(0.25, wH + 0.3, 0.35, 0.05), wx + s * (wW / 2 + 0.05), wY, 0.15, 0, 0, 0, s ? 0x1f8a4c : 0xffffff);
    const dx = 3.4,
      dW = 2.2,
      dH = 4.6;
    B.put(T.toy, RBOX(dW + 0.6, dH + 0.3, 0.3, 0.06), dx, SW + dH / 2 + 0.1, 0.1, 0, 0, 0, 0xffffff);
    B.put(T.toy, RBOX(dW, dH, 0.2, 0.06), dx, SW + dH / 2, 0.2, 0, 0, 0, 0xd8313c);
    decal(g, dW - 0.7, 2.2, winM, dx, SW + 3.0, 0.31);
    B.put(T.metal, xf(CYL(0.06, 0.06, 1.2, 8), 0, 0, 0, 0, 0, 0), dx - 0.75, SW + 2.2, 0.42, 0, 0, 0, 0xffd23f);
    for (const s of [-1, 1]) {
      B.put(T.black, RBOX(0.3, 0.6, 0.3, 0.08), dx + s * 1.75, SW + 4.0, 0.3);
      B.put(MAT().bulb, SPH(0.2, 10, 8), dx + s * 1.75, SW + 4.45, 0.35);
    }
    // striped awning across the ground floor
    const aw = awnMat('#e8433a'),
      aW = W - 1.2;
    B.put(aw, BOX(aW, 0.12, 2.2), 0, 5.55, 1.0, 0.32, 0, 0);
    B.put(aw, BOX(aW, 0.6, 0.07), 0, 4.95, 2.05);
    for (const s of [-1, 1]) B.put(T.black, BOX(0.06, 0.06, 2.2), s * (aW / 2 - 0.1), 5.35, 1.0, 0.32, 0, 0);
    // NOW HIRING banner (with grommets/ropes)
    const hire = once('hireBanner', () =>
      cv(2048, 256, (c, w, h) => {
        c.fillStyle = '#ffd23f';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#111';
        for (let i = 0; i < 40; i++) {
          c.fillRect(i * 52, 0, 26, 14);
          c.fillRect(i * 52 + 26, h - 14, 26, 14);
        }
        txt(c, 'NOW HIRING: 40 DRIVERS', w / 2, h / 2 + 6, w - 120, 168, {fill: '#d61f2c', stroke: '#ffffff', lw: 8});
      })
    );
    decal(g, 10, 1.25, M(0xffffff, {map: hire, roughness: 0.8, side: DS}), 0, 6.45, 0.06);
    for (const s of [-1, 1]) B.put(T.metal, SPH(0.08, 6, 4), s * 4.85, 6.45, 0.08, 0, 0, 0, 0xc0c0c0);
    // main sign with a crown
    const sign = once('pizzaSign', () =>
      cv(2048, 320, (c, w, h) => {
        c.fillStyle = '#d61f2c';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#ffffff';
        c.lineWidth = 14;
        rr(c, 20, 20, w - 40, h - 40, 30);
        c.stroke();
        for (const x of [140, w - 140]) {
          c.fillStyle = '#ffcf5a';
          c.beginPath();
          c.moveTo(x - 70, 80);
          c.lineTo(x + 70, 80);
          c.lineTo(x, 250);
          c.fill();
          c.fillStyle = '#c8783a';
          c.fillRect(x - 74, 70, 148, 22);
          c.fillStyle = '#b5202a';
          for (const [ox, oy] of [
            [-25, 115],
            [22, 130],
            [0, 180]
          ]) {
            c.beginPath();
            c.arc(x + ox, oy, 13, 0, 7);
            c.fill();
          }
        }
        txt(c, 'PIZZA PALACE', w / 2, h / 2 + 8, w - 380, 230, {fill: '#ffd23f', stroke: '#6a0a10', lw: 18, shadow: 'rgba(0,0,0,.3)'});
      })
    );
    B.put(T.toy, RBOX(12.4, 2.3, 0.35, 0.1), 0, 8.15, 0.15, 0, 0, 0, 0xffffff);
    decal(g, 12.0, 1.875, signMat(sign, 0.45), 0, 8.15, 0.33);
    {
      const P = new Piece();
      P.put(T.toy, RBOX(2.0, 0.35, 0.3, 0.06), 0, 0, 0, 0, 0, 0, 0xffd23f);
      for (const x of [-0.8, 0, 0.8]) {
        P.put(T.toy, new THREE.ConeGeometry(0.28, 0.7, 4), x, 0.5, 0, 0, PI / 4, 0, 0xffd23f);
        P.put(T.toy, SPH(0.12, 8, 6), x, 0.9, 0, 0, 0, 0, 0xe8433a);
      }
      P.to(B, 0, 9.45, 0.2);
    }
    // glowing OPEN sign in the window
    const open = once('openNeon', () =>
      cv(512, 224, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.fillStyle = 'rgba(18,10,30,.9)';
        rr(c, 14, 14, w - 28, h - 28, 40);
        c.fill();
        c.strokeStyle = '#3fd0ff';
        c.lineWidth = 12;
        c.shadowColor = '#3fd0ff';
        c.shadowBlur = 18;
        rr(c, 14, 14, w - 28, h - 28, 40);
        c.stroke();
        c.shadowColor = '#ff2a4a';
        c.shadowBlur = 26;
        txt(c, 'OPEN', w / 2, h / 2 + 6, w - 90, 150, {fill: '#ffe0e6', stroke: '#ff2a4a', lw: 10, fam: F.round});
        c.shadowBlur = 0;
      })
    );
    const openM = basic(open, {transparent: true, toneMapped: false, depthWrite: false});
    decal(g, 1.9, 0.83, openM, wx + 1.9, wY + 1.05, 0.08);
    halo(g, wx + 1.9, wY + 1.05, 0.2, 2.6).visible = true;
    // planters + sandwich board + trash can
    for (const x of [-6.6, 6.2]) {
      B.put(T.toy, RBOX(1.2, 1.0, 1.0, 0.12), x, SW + 0.5, 0.8, 0, 0, 0, 0x1f8a4c);
      B.put(T.leaf, lumpy(SPH(0.7, 12, 8), 0.15, x), x, SW + 1.4, 0.8, 0, 0, 0, 0x3aa845);
    }
    {
      const t = once('sliceBoard', () =>
        cv(320, 448, (c, w, h) => {
          c.fillStyle = '#20232b';
          c.fillRect(0, 0, w, h);
          c.strokeStyle = '#c8783a';
          c.lineWidth = 16;
          c.strokeRect(8, 8, w - 16, h - 16);
          txt(c, 'HOT', w / 2, 110, w - 50, 100, {fill: '#ffd23f', fam: F.hand});
          txt(c, 'SLICES', w / 2, 220, w - 50, 90, {fill: '#ffffff', fam: F.hand});
          txt(c, '$2', w / 2, 345, w - 50, 130, {fill: '#ff4f6d', fam: F.hand});
        })
      );
      const P = new Piece();
      P.put(T.wood, BOX(1.4, 2.0, 0.08), 0, 1.0, 0.25, -0.22, 0, 0);
      P.put(T.wood, BOX(1.4, 2.0, 0.08), 0, 1.0, -0.25, 0.22, 0, 0);
      P.to(B, -1.0, SW, 3.6, 0.3);
      const [ox, oz] = rot(0.3, 0, 0.32);
      const d = decal(g, 1.15, 1.6, M(0xffffff, {map: t, roughness: 0.8}), -1.0 + ox, SW + 1.0, 3.6 + oz, 0.3, -0.22);
    }
    B.put(T.toy, CYL(0.45, 0.4, 1.4, 14), 6.6, SW + 0.7, 3.9, 0, 0, 0, 0x2a7ab8);
    B.put(T.toy, CYL(0.5, 0.5, 0.15, 14), 6.6, SW + 1.45, 3.9, 0, 0, 0, 0x1f5f90);
    B.flush(g);
    g.userData = {
      size: V(W, H + 0.9, Dp + 5),
      frontZ: 0,
      sidewalkY: SW,
      sidewalkZ: [0, 5],
      doorSpot: spot(dx, SW, 1.1, 0),
      doorX: dx,
      windowCenter: V(wx, wY, 0.03)
    };
    return g;
  }
  const awnMat = col =>
    once('gawn' + col, () =>
      M(0xffffff, {
        roughness: 0.8,
        map: cv(
          256,
          64,
          (c, w, h) => {
            for (let i = 0; i < 8; i++) {
              c.fillStyle = i % 2 ? '#ffffff' : col;
              c.fillRect(i * 32, 0, 32, h);
            }
          },
          true
        )
      })
    );

  // ================================================================ SCOOTER (pizza delivery moped)
  function wheelGeo(R, w, tire = 0x1b1d22, hub = 0xd8dde4) {
    const parts = [
      tint(xf(new THREE.TorusGeometry(R - w * 0.35, w * 0.42, 10, 24), 0, 0, 0, 0, PI / 2, 0), tire),
      tint(xf(CYL(R * 0.62, R * 0.62, w * 0.8, 18), 0, 0, 0, 0, 0, PI / 2), hub),
      tint(xf(CYL(R * 0.2, R * 0.2, w * 1.05, 10), 0, 0, 0, 0, 0, PI / 2), 0xe8433a)
    ];
    for (let i = 0; i < 5; i++) parts.push(tint(xf(BOX(w * 0.9, R * 0.14, R * 1.2), 0, 0, 0, (i * PI) / 5, 0, 0), 0x9aa3ad));
    return merge(parts);
  }
  function makeScooter() {
    const g = new THREE.Group();
    g.name = 'scooter';
    const T = MAT(),
      B = new Bucket();
    const body = 0x57d6c6,
      cream = 0xfff3d6,
      R = 0.48,
      zr = -1.15,
      zf = 1.4;
    // rear body under the seat
    B.put(T.toy, RBOX(1.25, 1.1, 1.9, 0.45), 0, 1.25, -0.75, 0, 0, 0, body);
    B.put(T.toy, RBOX(1.1, 0.35, 1.5, 0.15), 0, 1.75, -0.6, 0, 0, 0, body);
    B.put(T.toy, RBOX(1.05, 0.3, 1.55, 0.14), 0, 2.25, -0.5, 0, 0, 0, 0x6a3a24); // seat (top 2.4)
    B.put(T.toy, RBOX(0.95, 0.45, 1.2, 0.14), 0, 1.98, -0.55, 0, 0, 0, body);
    // floorboard + front shield + steering column
    B.put(T.toy, RBOX(0.95, 0.2, 1.6, 0.08), 0, 0.55, 0.55, 0, 0, 0, cream);
    B.put(T.toy, RBOX(1.15, 2.3, 0.3, 0.14), 0, 1.6, 1.62, -0.18, 0, 0, body);
    B.put(T.toy, RBOX(0.9, 0.4, 0.5, 0.14), 0, 0.9, 1.45, 0, 0, 0, body);
    B.put(T.toy, CYL(0.11, 0.11, 1.0, 10), 0, 3.0, 1.62, -0.18, 0, 0, 0xd8dde4);
    B.put(T.toy, RBOX(0.7, 0.35, 0.4, 0.12), 0, 3.4, 1.6, 0, 0, 0, body);
    B.put(T.metal, xf(CYL(0.06, 0.06, 2.4, 10), 0, 0, 0, 0, 0, PI / 2), 0, 3.45, 1.5, 0, 0, 0, 0xd8dde4);
    for (const s of [-1, 1]) {
      B.put(T.toy, xf(CYL(0.1, 0.1, 0.45, 10), 0, 0, 0, 0, 0, PI / 2), s * 1.1, 3.45, 1.5, 0, 0, 0, 0x1b1d22);
      B.put(T.metal, CYL(0.03, 0.03, 0.55, 6), s * 0.45, 3.75, 1.55, 0, 0, s * 0.3, 0xd8dde4);
      B.put(T.metal, xf(CYL(0.16, 0.16, 0.05, 14), 0, 0, 0, PI / 2, 0, 0), s * 0.55, 4.02, 1.55, 0, 0, 0, 0xd8dde4);
    }
    B.put(MAT().bulb, xf(SPH(0.2, 12, 8), 0, 0, 0, 0, 0, 0, 1, 1, 0.6), 0, 3.42, 1.83);
    // front fork + fender, rear fender
    for (const s of [-1, 1]) B.put(T.metal, CYL(0.05, 0.05, 1.0, 6), s * 0.2, 0.85, zf + 0.05, -0.18, 0, 0, 0xd8dde4);
    B.put(T.toy, CYL(R + 0.1, R + 0.1, 0.5, 16, false, -PI * 0.35, PI * 0.7), 0, R, zf, 0, 0, PI / 2, body);
    B.put(T.toy, CYL(0.12, 0.12, 0.5, 10), 0, 1.05, zr - 0.1, 0, 0, PI / 2, 0x9aa3ad);
    B.put(T.toy, RBOX(0.3, 0.1, 0.6, 0.04), 0.45, 0.5, zr + 0.3, 0.5, 0, 0, 0xd8dde4); // kickstand-ish exhaust
    B.put(T.toy, RBOX(0.5, 0.2, 0.1, 0.05), 0, 1.0, -1.72, 0, 0, 0, 0xe8433a); // tail light
    // top box "PIZZA"
    const bxz = -1.55,
      bxY = 2.95,
      bW = 1.35,
      bH = 1.15,
      bD = 0.95;
    B.put(T.metal, RBOX(1.0, 0.12, 0.9, 0.04), 0, 2.32, bxz, 0, 0, 0, 0x2a2d35);
    B.put(T.toy, RBOX(bW, bH, bD, 0.12), 0, bxY, bxz, 0, 0, 0, 0xe8232a);
    B.put(T.toy, RBOX(bW + 0.06, 0.14, bD + 0.06, 0.05), 0, bxY + bH / 2 - 0.05, bxz, 0, 0, 0, 0xffffff);
    B.flush(g);
    const pz = once('pizzaBoxSign', () =>
      cv(512, 256, (c, w, h) => {
        c.fillStyle = '#e8232a';
        c.fillRect(0, 0, w, h);
        txt(c, 'PIZZA', w / 2, h / 2 + 8, w - 50, 170, {fill: '#ffffff', stroke: '#7a0a10', lw: 10});
      })
    );
    const pzM = M(0xffffff, {map: pz, roughness: 0.55});
    decal(g, bW - 0.12, (bW - 0.12) / 2, pzM, 0, bxY - 0.08, bxz - bD / 2 - 0.005, PI);
    for (const s of [-1, 1]) decal(g, bD - 0.1, (bD - 0.1) / 2, pzM, s * (bW / 2 + 0.005), bxY - 0.08, bxz, (s * PI) / 2);
    // wheels (spin around local x)
    const wg = wheelGeo(R, 0.34),
      wheels = [];
    for (const z of [zr, zf]) {
      const m = new THREE.Mesh(wg, T.toy);
      m.position.set(0, R, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      wheels.push(m);
    }
    g.userData = {
      seat: spot(0, 2.4, -0.35, 0),
      wheels,
      wheelRadius: R,
      handY: 3.45,
      handZ: 1.5,
      gripX: 1.1,
      footY: 0.65,
      boxCenter: V(0, bxY, bxz),
      size: V(2.6, 4.1, 3.75)
    };
    return g;
  }

  // ================================================================ PIZZA BOX
  const pizzaLogoTex = () =>
    once('pizzaLogo', () =>
      cv(512, 512, (c, w, h) => {
        const r = rng(9);
        c.fillStyle = '#fbf7ef';
        c.fillRect(0, 0, w, h);
        noise(c, w, h, r, 1500, 0.04, 2);
        c.strokeStyle = '#d61f2c';
        c.lineWidth = 14;
        c.beginPath();
        c.arc(w / 2, h / 2, 190, 0, 7);
        c.stroke();
        c.lineWidth = 5;
        c.beginPath();
        c.arc(w / 2, h / 2, 168, 0, 7);
        c.stroke();
        c.fillStyle = '#d61f2c';
        for (const x of [-60, 0, 60]) {
          c.beginPath();
          c.moveTo(w / 2 + x - 26, 175);
          c.lineTo(w / 2 + x, 120);
          c.lineTo(w / 2 + x + 26, 175);
          c.fill();
        }
        c.fillRect(w / 2 - 92, 170, 184, 20);
        txt(c, 'PIZZA', w / 2, 255, 300, 100, {fill: '#d61f2c'});
        txt(c, 'PALACE', w / 2, 345, 300, 76, {fill: '#d61f2c'});
      })
    );
  function makePizzaBox() {
    const g = new THREE.Group();
    g.name = 'pizzaBox';
    const T = MAT(),
      B = new Bucket();
    B.put(T.soft, RBOX(1.2, 0.18, 1.2, 0.025), 0, 0.09, 0, 0, 0, 0, 0xf6f0e2);
    B.flush(g);
    decal(g, 1.14, 1.14, M(0xffffff, {map: pizzaLogoTex(), roughness: 0.85}), 0, 0.181, 0, 0, -PI / 2);
    g.userData = {size: V(1.2, 0.18, 1.2), top: 0.18};
    return g;
  }

  // ================================================================ ICE-CREAM TRUCK
  function makeIceCreamTruck() {
    const g = new THREE.Group();
    g.name = 'iceCreamTruck';
    const T = MAT(),
      B = new Bucket();
    const pink = 0xffb8d2,
      mint = 0x9ef0d0,
      cream = 0xfff4dc,
      Z = 1.95;
    // chassis, cargo box, cab
    B.put(T.toy, RBOX(8.9, 0.6, 3.6, 0.15), 0, 1.0, 0, 0, 0, 0, 0x8a909c);
    const cbx = -1.15,
      cbW = 6.7,
      cbY = 3.95,
      cbH = 5.4;
    B.put(T.toy, RBOX(cbW, cbH, 2 * Z, 0.25), cbx, cbY, 0, 0, 0, 0, pink);
    B.put(T.toy, RBOX(cbW + 0.1, 0.35, 2 * Z + 0.1, 0.1), cbx, cbY + cbH / 2, 0, 0, 0, 0, cream);
    B.put(T.toy, RBOX(2.35, 3.4, 2 * Z - 0.2, 0.3), 3.35, 2.9, 0, 0, 0, 0, cream);
    B.put(T.toy, RBOX(1.1, 1.4, 2 * Z - 0.3, 0.25), 4.0, 1.9, 0, 0, 0, 0, cream);
    B.put(T.toy, RBOX(0.3, 0.5, 3.7, 0.1), 4.55, 1.2, 0, 0, 0, 0, 0xd8dde4);
    for (const s of [-1, 1]) {
      B.put(MAT().bulb, SPH(0.22, 10, 8), 4.52, 1.95, s * 1.3);
      B.put(T.metal, RBOX(0.1, 0.35, 0.2, 0.04), 3.0, 3.4, s * (Z + 0.05), 0, 0, 0, 0x2a2d35);
      B.put(T.metal, RBOX(0.08, 0.5, 0.35, 0.04), 3.0, 3.8, s * (Z + 0.25), 0, 0, 0, 0xd8dde4);
    }
    B.put(T.toy, RBOX(0.1, 0.6, 2.4, 0.04), 4.56, 1.9, 0, 0, 0, 0, 0x9aa3ad);
    // windshield + cab side windows
    const glassM = M(0x9fd8ff, {roughness: 0.1, metalness: 0.2});
    B.put(glassM, xf(PLANE(3.2, 1.5), 0, 0, 0, 0, PI / 2, 0), 4.53, 3.65, 0, 0, 0, 0.25);
    for (const s of [-1, 1]) B.put(glassM, xf(PLANE(1.5, 1.2), 0, 0, 0, 0, s < 0 ? PI : 0, 0), 3.3, 3.6, s * (Z - 0.09));
    // side art
    const sideT = once('icSide', () =>
      cv(1340, 1080, (c, w, h) => {
        c.fillStyle = '#ffb8d2';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#9ef0d0';
        c.beginPath();
        c.moveTo(0, h);
        c.lineTo(0, h * 0.9);
        for (let x = 0; x <= w; x += 20) c.lineTo(x, h * 0.9 + Math.sin(x * 0.03) * 12);
        c.lineTo(w, h);
        c.fill();
        c.fillStyle = '#fff4dc';
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(w, 0);
        for (let x = w; x >= 0; x -= 40) c.lineTo(x, 70 + ((x / 40) % 2 ? 30 : 0) + Math.sin(x) * 6);
        c.fill();
        const sp = [
          [110, 1010],
          [340, 1040],
          [600, 1005],
          [880, 1035],
          [1150, 1010]
        ];
        sp.forEach(([x, y], i) => {
          c.fillStyle = ['#ff5f8f', '#ffd23f', '#5fb8ff', '#a66bff', '#ff8c2a'][i];
          rr(c, x - 10, y - 4, 26, 10, 5);
          c.fill();
        });
        txt(c, 'ICE CREAM', w * 0.42, 845, w * 0.78, 170, {fill: '#ffffff', stroke: '#e0437a', lw: 18, fam: F.round});
        // cone doodles at right
        for (const [x, y, col] of [
          [1180, 330, '#ff7aa8'],
          [1180, 640, '#7ae0c0']
        ]) {
          c.fillStyle = '#e8b06a';
          c.beginPath();
          c.moveTo(x - 50, y);
          c.lineTo(x + 50, y);
          c.lineTo(x, y + 130);
          c.fill();
          c.fillStyle = col;
          c.beginPath();
          c.arc(x, y - 10, 58, 0, 7);
          c.fill();
          c.fillStyle = '#e8233a';
          c.beginPath();
          c.arc(x, y - 72, 14, 0, 7);
          c.fill();
        }
      })
    );
    const sideM = M(0xffffff, {map: sideT, roughness: 0.6});
    decal(g, cbW - 0.3, cbH - 0.3, sideM, cbx, cbY, Z + 0.01);
    decal(g, cbW - 0.3, cbH - 0.3, sideM, cbx, cbY, -Z - 0.01, PI);
    // serving window (+z side)
    const wx = -1.9,
      wy = 4.35,
      wW = 3.4,
      wH = 2.0;
    const inT = once('icInside', () =>
      cv(680, 400, (c, w, h) => {
        c.fillStyle = '#3a2a40';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#5a4060';
        c.fillRect(0, h * 0.55, w, 12);
        for (let i = 0; i < 9; i++) {
          const x = 40 + i * 72;
          c.fillStyle = '#e8b06a';
          c.beginPath();
          c.moveTo(x - 14, h * 0.55 - 4);
          c.lineTo(x + 14, h * 0.55 - 4);
          c.lineTo(x, h * 0.55 - 50);
          c.fill();
        }
        c.fillStyle = 'rgba(255,255,255,.08)';
        c.fillRect(0, 0, w, h * 0.2);
      })
    );
    decal(g, wW, wH, M(0xffffff, {map: inT, roughness: 0.9}), wx, wy, Z + 0.03);
    B.put(T.toy, RBOX(wW + 0.4, 0.25, 0.3, 0.06), wx, wy + wH / 2 + 0.05, Z + 0.1, 0, 0, 0, 0xffffff);
    B.put(T.toy, RBOX(wW + 0.6, 0.2, 0.9, 0.06), wx, wy - wH / 2 - 0.1, Z + 0.4, 0, 0, 0, 0xffffff);
    for (const s of [-1, 1]) B.put(T.toy, RBOX(0.25, wH + 0.3, 0.3, 0.06), wx + s * (wW / 2 + 0.07), wy, Z + 0.1, 0, 0, 0, 0xffffff);
    const aw = awnMat('#ff5f8f');
    B.put(aw, BOX(wW + 1.0, 0.1, 1.3), wx, wy + wH / 2 + 0.55, Z + 0.62, 0.45, 0, 0);
    B.put(aw, BOX(wW + 1.0, 0.4, 0.06), wx, wy + wH / 2 + 0.1, Z + 1.24);
    // the CLOSED sign hanging in the window
    const cl = once('closedSign', () =>
      cv(768, 384, (c, w, h) => {
        const r = rng(5);
        c.fillStyle = '#c99a5c';
        c.fillRect(0, 0, w, h);
        noise(c, w, h, r, 2500, 0.08, 3);
        c.strokeStyle = '#9a6a30';
        c.lineWidth = 8;
        c.strokeRect(8, 8, w - 16, h - 16);
        txt(c, 'CLOSED -', w / 2, 120, w - 70, 150, {fill: '#d61f2c', fam: F.hand, weight: '700'});
        txt(c, 'GONE GAMING', w / 2, 275, w - 60, 130, {fill: '#14161c', fam: F.hand, weight: '700'});
      })
    );
    decal(g, 2.3, 1.15, M(0xffffff, {map: cl, roughness: 0.9}), wx, wy - 0.1, Z + 0.12, 0, 0);
    for (const s of [-1, 1]) B.put(T.metal, CYL(0.012, 0.012, 0.45, 4), wx + s * 0.9, wy + 0.69, Z + 0.12, 0, 0, s * 0.35, 0x333333);
    // giant cone on the roof
    const top = cbY + cbH / 2 + 0.17,
      cnx = cbx - 0.4;
    B.put(T.toy, CYL(0.6, 0.8, 0.5, 16), cnx, top + 0.25, 0, 0, 0, 0, cream);
    const waffle = once('waffle', () =>
      M(0xffffff, {
        roughness: 0.7,
        map: cv(
          256,
          256,
          (c, w, h) => {
            c.fillStyle = '#e8b06a';
            c.fillRect(0, 0, w, h);
            c.strokeStyle = '#b87a3a';
            c.lineWidth = 8;
            for (let i = -8; i < 16; i++) {
              c.beginPath();
              c.moveTo(i * 32, 0);
              c.lineTo(i * 32 + h, h);
              c.stroke();
              c.beginPath();
              c.moveTo(i * 32, h);
              c.lineTo(i * 32 + h, 0);
              c.stroke();
            }
          },
          true
        )
      })
    );
    B.put(waffle, xf(new THREE.ConeGeometry(1.0, 2.4, 20), 0, 0, 0, PI, 0, 0), cnx, top + 1.5, 0);
    B.put(T.toy, lumpy(SPH(1.08, 20, 14), 0.08, 2), cnx, top + 2.85, 0, 0, 0, 0, 0xff8ab8);
    B.put(T.toy, lumpy(SPH(0.88, 18, 12), 0.08, 5), cnx, top + 3.95, 0, 0, 0, 0, 0x9ef0d0);
    B.put(T.toy, SPH(0.25, 12, 8), cnx, top + 4.9, 0, 0, 0, 0, 0xe8233a);
    B.put(T.toy, CYL(0.03, 0.03, 0.4, 6), cnx + 0.08, top + 5.2, 0, 0, 0, -0.3, 0x3a7a2a);
    // wheels
    const wg = wheelGeo(0.8, 0.55, 0x1b1d22, 0xffffff).rotateY(PI / 2),
      wheels = []; // axle along z: spin with rotation.z
    for (const x of [-3.0, 3.1])
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(wg, T.toy);
        m.position.set(x, 0.8, s * (Z - 0.2));
        m.castShadow = m.receiveShadow = true;
        g.add(m);
        wheels.push(m);
        B.put(T.toy, CYL(1.02, 1.02, 0.5, 18, true, PI / 2, PI), x, 0.9, s * (Z - 0.12), PI / 2, 0, 0, cream);
      }
    B.flush(g);
    g.userData = {
      size: V(9.0, top + 5.4, 2 * Z + 1.3),
      windowCenter: V(wx, wy, Z + 0.1),
      signCenter: V(wx, wy - 0.1, Z + 0.12),
      wheels,
      wheelAxis: 'z',
      wheelRadius: 0.8,
      front: '+x',
      servingSide: '+z'
    };
    return g;
  }

  // ================================================================ UTILITY POLE (+ transformer spark)
  function makeUtilityPole() {
    const g = new THREE.Group();
    g.name = 'utilityPole';
    const T = MAT(),
      B = new Bucket();
    const poleM = PX
      ? PX('wood_floor', {tint: 0x7a4a2c, sat: 0.4, contrast: 0.9, repeat: [0.6, 4]})
      : M(0xffffff, {map: TEX.wood(), color: 0x9a6a44, roughness: 0.8});
    const armM = PX ? PXm('wood_floor', 2.5, {tint: 0x7a4a2c, sat: 0.4, contrast: 0.9, rotate: PI / 2}) : poleM;
    B.put(poleM, CYL(0.24, 0.33, 12, 14), 0, 6, 0);
    B.put(T.toy, CYL(0.25, 0.25, 0.05, 14), 0, 12.0, 0, 0, 0, 0, 0x6a4a30);
    B.put(armM, BOX(5.2, 0.32, 0.32), 0, 11.2, 0);
    B.put(armM, BOX(3.2, 0.28, 0.28), 0, 9.9, 0);
    for (const s of [-1, 1]) B.put(T.metal, xf(BOX(0.08, 1.6, 0.08), 0, 0, 0, 0, 0, s * 0.8), s * 0.55, 10.6, 0.2, 0, 0, 0, 0x5a6270);
    const ins = [-2.3, -1.0, 1.0, 2.3].map(x => [x, 11.36]).concat([-1.3, 1.3].map(x => [x, 10.04]));
    for (const [x, y] of ins) {
      for (let k = 0; k < 3; k++)
        B.put(T.toy, CYL(0.15 - k * 0.02, 0.15 - k * 0.02, 0.09, 12), x, y + 0.05 + k * 0.12, 0, 0, 0, 0, 0x6fd3a0);
      B.put(T.metal, CYL(0.03, 0.03, 0.45, 6), x, y + 0.2, 0, 0, 0, 0, 0x9aa3ad);
    }
    // wire stubs running along ±z with a little sag
    const wireM = M(0x26282e, {roughness: 0.6});
    const seg = (a, b, rad) => {
      const d = b.clone().sub(a),
        geo = CYL(rad, rad, d.length() + rad, 5);
      geo.applyMatrix4(
        new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))
      );
      return xf(geo, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    };
    for (const [x, y] of ins)
      for (const s of [-1, 1]) {
        const n = 6,
          L = 5;
        for (let i = 0; i < n; i++) {
          const t0 = i / n,
            t1 = (i + 1) / n;
          B.put(wireM, seg(V(x, y + 0.42 - t0 * t0 * 0.9, s * t0 * L), V(x, y + 0.42 - t1 * t1 * 0.9, s * t1 * L), 0.035));
        }
      }
    // transformer can on +z side
    const tY = 8.3,
      tZ = 0.85;
    B.put(T.metal, RBOX(0.2, 1.6, 0.5, 0.04), 0, tY, 0.35, 0, 0, 0, 0x5a6270);
    B.put(T.metal, CYL(0.55, 0.55, 1.6, 18), 0, tY, tZ, 0, 0, 0, 0x9aa3ad);
    B.put(T.metal, CYL(0.6, 0.6, 0.12, 18), 0, tY + 0.84, tZ, 0, 0, 0, 0x7a8290);
    B.put(T.metal, CYL(0.6, 0.6, 0.12, 18), 0, tY - 0.78, tZ, 0, 0, 0, 0x7a8290);
    for (const s of [-1, 1]) {
      B.put(T.toy, CYL(0.07, 0.07, 0.35, 8), s * 0.25, tY + 1.05, tZ, 0, 0, 0, 0x6a7280);
      B.put(wireM, seg(V(s * 0.25, tY + 1.2, tZ), V(s * 1.3, 10.1, 0), 0.025));
    }
    for (let k = 0; k < 10; k++)
      B.put(
        T.metal,
        xf(CYL(0.035, 0.035, 0.6, 6), 0, 0, 0, 0, 0, PI / 2),
        k % 2 ? 0.3 : -0.3,
        3 + k * 0.6,
        0,
        0,
        k % 2 ? 0 : 0,
        0,
        0x7a8290
      );
    const danger = once('danger', () =>
      cv(256, 192, (c, w, h) => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#d61f2c';
        c.fillRect(0, 0, w, 70);
        txt(c, 'DANGER', w / 2, 38, w - 20, 52, {fill: '#fff'});
        txt(c, 'HIGH', w / 2, 105, w - 30, 46, {fill: '#14161c'});
        txt(c, 'VOLTAGE', w / 2, 155, w - 30, 46, {fill: '#14161c'});
      })
    );
    B.flush(g);
    decal(g, 0.7, 0.53, M(0xffffff, {map: danger, roughness: 0.6}), 0, 5.6, 0.31);
    // spark: glow sprite + jagged bolt variants (toneMapped false)
    const sparkG = new THREE.Group();
    sparkG.position.set(0, tY + 1.2, tZ);
    sparkG.visible = false;
    g.add(sparkG);
    const boltM = basic(null, {color: 0xeaf6ff, toneMapped: false}),
      r = rng(99),
      bolts = [];
    for (let v = 0; v < 6; v++) {
      const parts = [];
      for (let k = 0; k < 4; k++) {
        let p = new THREE.Vector3(0, 0, 0);
        const dir = new THREE.Vector3(r() - 0.5, r() * 0.9 - 0.2, r() - 0.5).normalize();
        for (let i = 0; i < 5; i++) {
          const q = p
            .clone()
            .addScaledVector(dir, 0.22)
            .add(new THREE.Vector3((r() - 0.5) * 0.25, (r() - 0.5) * 0.25, (r() - 0.5) * 0.25));
          const len = p.distanceTo(q);
          const geo = CYL(0.022, 0.022, len, 4);
          geo.applyMatrix4(
            new THREE.Matrix4().makeRotationFromQuaternion(
              new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), q.clone().sub(p).normalize())
            )
          );
          xf(geo, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
          parts.push(geo);
          p = q;
        }
      }
      const m = new THREE.Mesh(merge(parts), boltM);
      m.visible = false;
      m.renderOrder = 6;
      sparkG.add(m);
      bolts.push(m);
    }
    const sparkTex = once('sparkTex', () =>
      cv(128, 128, (c, w, h) => {
        const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(0.2, 'rgba(190,230,255,.85)');
        gr.addColorStop(0.5, 'rgba(90,160,255,.3)');
        gr.addColorStop(1, 'rgba(60,120,255,0)');
        c.fillStyle = gr;
        c.fillRect(0, 0, w, h);
      })
    );
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sparkTex,
        color: 0xffffff,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    );
    glow.renderOrder = 7;
    sparkG.add(glow);
    const core = new THREE.Mesh(SPH(0.12, 10, 8), basic(null, {color: 0xffffff, toneMapped: false}));
    sparkG.add(core);
    const hash = n => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const spark = (on, t = 0) => {
      sparkG.visible = !!on;
      if (!on) return;
      const f = Math.floor(t * 24),
        h = hash(f),
        vi = Math.floor(hash(f + 0.5) * 6) % 6;
      bolts.forEach((b, i) => {
        b.visible = i === vi || (h > 0.6 && i === (vi + 3) % 6);
      });
      const s = 1.2 + h * 2.6;
      glow.scale.set(s, s, 1);
      glow.material.opacity = 0.55 + h * 0.45;
      core.scale.setScalar(0.6 + h);
    };
    g.userData = {height: 12.1, spark, sparkGroup: sparkG, sparkPos: V(0, tY + 1.2, tZ), transformer: V(0, tY, tZ), crossbarY: 11.2};
    return g;
  }

  // ================================================================ CASH STACK
  const cashMats = () =>
    once('cashMats', () => {
      const top = cv(512, 256, (c, w, h) => {
        const r = rng(13);
        c.fillStyle = '#b9dca6';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#3e7a3a';
        c.lineWidth = 10;
        c.strokeRect(14, 14, w - 28, h - 28);
        c.lineWidth = 3;
        c.strokeRect(28, 28, w - 56, h - 56);
        c.fillStyle = '#e8f4dc';
        c.beginPath();
        c.ellipse(w * 0.3, h / 2, 62, 80, 0, 0, 7);
        c.fill();
        c.strokeStyle = '#3e7a3a';
        c.lineWidth = 4;
        c.stroke();
        c.fillStyle = '#5c8f55';
        c.beginPath();
        c.arc(w * 0.3, h / 2 - 18, 24, 0, 7);
        c.fill();
        c.beginPath();
        c.ellipse(w * 0.3, h / 2 + 38, 40, 26, 0, PI, 0);
        c.fill();
        for (const [x, y] of [
          [70, 62],
          [w - 70, h - 62]
        ])
          txt(c, '100', x, y, 100, 50, {fill: '#2e5e2a'});
        txt(c, '$', 70, h - 62, 60, 60, {fill: '#2e5e2a'});
        txt(c, '$', w - 70, 62, 60, 60, {fill: '#2e5e2a'});
        noise(c, w, h, r, 800, 0.05, 2);
        c.fillStyle = '#f2e6c4';
        c.fillRect(w / 2 - 50, 0, 100, h);
        c.fillStyle = '#c9a34a';
        c.fillRect(w / 2 - 50, 0, 6, h);
        c.fillRect(w / 2 + 44, 0, 6, h);
        c.save();
        c.translate(w / 2, h / 2);
        c.rotate(-PI / 2);
        txt(c, '$10,000', 0, 0, h - 30, 56, {fill: '#8a6a1a'});
        c.restore();
      });
      const side = cv(256, 64, (c, w, h) => {
        c.fillStyle = '#cfe6bf';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = 'rgba(60,110,60,.5)';
        c.lineWidth = 1.5;
        for (let y = 3; y < h; y += 4) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(w, y);
          c.stroke();
        }
        c.fillStyle = '#f2e6c4';
        c.fillRect(w / 2 - 25, 0, 50, h);
      });
      const end = cv(64, 64, (c, w, h) => {
        c.fillStyle = '#cfe6bf';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = 'rgba(60,110,60,.5)';
        c.lineWidth = 1.5;
        for (let y = 3; y < h; y += 4) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(w, y);
          c.stroke();
        }
      });
      const t = M(0xffffff, {map: top, roughness: 0.75}),
        s = M(0xffffff, {map: side, roughness: 0.8}),
        e = M(0xffffff, {map: end, roughness: 0.8});
      return [e, e, t, t, s, s]; // +x,-x,+y,-y,+z,-z
    });
  function makeCashStack(n = 12) {
    const g = new THREE.Group();
    g.name = 'cashStack';
    const r = rng(500 + n);
    const bw = 0.6,
      bh = 0.15,
      bd = 0.3;
    // pick base C×R so the pyramid (shrinking alternately) holds n bricks
    const dims = (C, R) => {
      const L = [];
      for (let i = 0; ; i++) {
        const c = C - Math.floor((i + 1) / 2),
          rr2 = R - Math.floor(i / 2);
        if (c < 1 || rr2 < 1) break;
        L.push([c, rr2]);
      }
      return L;
    };
    let C = 1,
      R = 1,
      k = 0;
    while (dims(C, R).reduce((a, [c, q]) => a + c * q, 0) < n) {
      if (k++ % 2) C++;
      else R++;
    }
    const pos = [];
    dims(C, R).forEach(([c, q], li) => {
      for (let j = 0; j < q; j++)
        for (let i = 0; i < c; i++)
          if (pos.length < n)
            pos.push([
              (i - (c - 1) / 2) * (bw + 0.02) + (r() - 0.5) * 0.08,
              bh / 2 + li * bh,
              (j - (q - 1) / 2) * (bd + 0.02) + (r() - 0.5) * 0.06,
              (r() - 0.5) * 0.25
            ]);
    });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(bw, bh, bd), cashMats(), pos.length),
      m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion();
    pos.forEach(([x, y, z, ry], i) => {
      q.setFromEuler(new THREE.Euler(0, ry, 0));
      im.setMatrixAt(i, m4.compose(V(x, y, z), q, V(1, 1, 1)));
    });
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    g.add(im);
    const layers = dims(C, R).length;
    g.userData = {
      count: pos.length,
      brick: V(bw, bh, bd),
      height: Math.min(layers, Math.ceil(n)) * bh,
      size: V(C * (bw + 0.02), layers * bh, R * (bd + 0.02))
    };
    return g;
  }

  // ================================================================ PTO JAR
  function makePtoJar() {
    const g = new THREE.Group();
    g.name = 'ptoJar';
    const T = MAT(),
      r = rng(808);
    const Rj = 0.56,
      Hb = 1.3;
    const prof = [
      [0, 0],
      [Rj - 0.06, 0],
      [Rj, 0.06],
      [Rj, Hb - 0.12],
      [Rj - 0.05, Hb - 0.02],
      [0.42, Hb + 0.06],
      [0.42, Hb + 0.14]
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const jarM = new THREE.MeshStandardMaterial({
      color: 0xcfe6ff,
      transparent: true,
      opacity: 0.28,
      roughness: 0.05,
      metalness: 0.1,
      depthWrite: false,
      side: DS
    });
    const jar = new THREE.Mesh(new THREE.LatheGeometry(prof, 36), jarM);
    jar.renderOrder = 3;
    g.add(jar);
    // rim highlights (thin opaque-ish rings)
    for (const y of [0.03, Hb - 0.1])
      mesh(
        new THREE.TorusGeometry(Rj - 0.01, 0.012, 6, 40),
        M(0xeaf6ff, {transparent: true, opacity: 0.6, depthWrite: false}),
        g,
        0,
        y,
        0
      ).rotation.x = PI / 2;
    // lid
    const B = new Bucket();
    B.put(T.metal, CYL(0.47, 0.47, 0.24, 32), 0, Hb + 0.24, 0, 0, 0, 0, 0xffc93a);
    B.put(T.toy, CYL(0.44, 0.47, 0.05, 32), 0, Hb + 0.38, 0, 0, 0, 0, 0xffd96a);
    B.put(T.toy, BOX(0.1, 0.02, 0.5), 0.2, Hb + 0.41, 0, 0, 0.3, 0, 0x2f6fe0);
    B.flush(g);
    // tokens
    const tok = CYL(0.075, 0.075, 0.03, 12),
      cols = [0xff4f6d, 0xffd23f, 0x2fb36b, 0x37a8f0, 0xa66bff, 0xff8c2a, 0xffffff],
      N = 420,
      perCol = Math.ceil(N / cols.length);
    const ims = cols.map(c => {
      const im = new THREE.InstancedMesh(tok, M(c, {roughness: 0.45}), perCol);
      im.count = 0;
      im.castShadow = false;
      im.receiveShadow = true;
      g.add(im);
      return im;
    });
    const m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    for (let i = 0; i < N; i++) {
      const a = r() * PI * 2,
        d = Math.sqrt(r()) * (Rj - 0.1),
        y = 0.06 + Math.pow(r(), 0.9) * 0.95;
      e.set((r() - 0.5) * 2.2, r() * 6, (r() - 0.5) * 2.2);
      q.setFromEuler(e);
      const im = ims[i % cols.length];
      im.setMatrixAt(im.count++, m4.compose(V(Math.cos(a) * d, y, Math.sin(a) * d), q, V(1, 1, 1)));
    }
    ims.forEach(im => {
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
    });
    // label wrapped on the front (+z)
    const lab = once('ptoLabel', () =>
      cv(1024, 520, (c, w, h) => {
        c.fillStyle = '#fffbea';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#e8433a';
        c.lineWidth = 14;
        c.strokeRect(14, 14, w - 28, h - 28);
        textBlock(c, 'VACATION DAYS', w / 2, 175, w - 90, 260, 150, {fill: '#e8433a'});
        txt(c, 'SAVED: 2 YEARS', w / 2, 400, w - 140, 96, {fill: '#1b2a6b', fam: F.hand, weight: '700'});
      })
    );
    const tl = 2.0,
      labGeo = CYL(Rj + 0.012, Rj + 0.012, 0.58, 32, true, -tl / 2, tl);
    mesh(labGeo, M(0xffffff, {map: lab, roughness: 0.8}), g, 0, 0.62, 0, 0, false);
    g.userData = {height: Hb + 0.41, radius: Rj, size: V(2 * Rj, Hb + 0.41, 2 * Rj), labelCenter: V(0, 0.62, Rj + 0.02)};
    return g;
  }

  return {
    makeLivingRoom,
    makeCalendar,
    makeController,
    makeClassroom,
    makeTownHall,
    makePizzaShop,
    makeScooter,
    makePizzaBox,
    makeIceCreamTruck,
    makeUtilityPole,
    makeCashStack,
    makePtoJar
  };
}
