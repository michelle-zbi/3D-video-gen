// huss_props.js — bright Roblox-style small-town sets + props for the "Huss Valley" hustle-culture storytime reel.
// Usage: import {makeHuss} from '/reelkit/props/huss_props.js';
//        const H = makeHuss(THREE, {RoundedBoxGeometry});
//        PBR textures (opt-in): import {pbr} from '/assets/textures.js'; makeHuss(THREE, {RoundedBoxGeometry}, {pbr: pbr.bind(null, THREE)})
//        const street = H.makeMainStreet({length: 90}); scene.add(street);
// Conventions: every maker returns a THREE.Group at the origin, standing on y=0, front facing +z
// (the street runs along z instead). Interiors are centred on the floor origin and OPEN on +z (no front wall, no ceiling).
// All userData spots are LOCAL: {x,y,z,ry} — y = surface the feet/hips rest on, ry = facing (0 faces +z, PI faces -z, PI/2 faces +x).
// Units = studs (adult R6 ≈ 5.7 tall; a sitting character's hip ≈ 2 above its feet).
// Deterministic: seeded RNG only, all randomness at build time.

import {propKit} from './_kit.js';
export function makeHuss(THREE, {RoundedBoxGeometry}, {pbr: PX = null} = {}) {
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

  // ================================================================ LAMP POST + ROUND TREE
  // Classic black town lamp post (lantern top ≈ 8.4). Lantern centre at (0, 7.25, 0).
  function lampParts(P, glass) {
    const T = MAT(),
      K = T.black;
    P.put(K, CYL(0.5, 0.62, 0.45, 8), 0, 0.225, 0);
    P.put(K, CYL(0.34, 0.46, 0.9, 8), 0, 0.9, 0);
    P.put(K, CYL(0.4, 0.4, 0.12, 8), 0, 1.4, 0);
    P.put(K, CYL(0.12, 0.16, 5.0, 10), 0, 3.9, 0);
    for (const y of [2.2, 5.6]) P.put(K, CYL(0.2, 0.2, 0.12, 10), 0, y, 0);
    P.put(K, CYL(0.34, 0.14, 0.35, 8), 0, 6.45, 0);
    P.put(K, CYL(0.42, 0.42, 0.1, 4, false, PI / 4), 0, 6.65, 0);
    P.put(glass, CYL(0.46, 0.32, 1.15, 4, false, PI / 4), 0, 7.25, 0);
    for (let i = 0; i < 4; i++) {
      const a = PI / 4 + (i * PI) / 2;
      P.put(K, BOX(0.07, 1.2, 0.07), Math.sin(a) * 0.4, 7.25, Math.cos(a) * 0.4, 0, 0, 0);
    }
    P.put(K, CYL(0.62, 0.62, 0.1, 4, false, PI / 4), 0, 7.86, 0);
    P.put(K, new THREE.ConeGeometry(0.6, 0.5, 4, 1, false, PI / 4), 0, 8.15, 0);
    P.put(K, SPH(0.11, 8, 6), 0, 8.45, 0);
    return P;
  }
  const lampGlass = () => M(0xfff3d6, {emissive: 0xffc870, emissiveIntensity: 0.15, roughness: 0.25});
  function lampSet(glass, halos, on) {
    glass.emissiveIntensity = on ? 2.6 : 0.15;
    glass.color.set(on ? 0xfff6dc : 0xfff3d6);
    for (const h of halos) h.visible = on;
  }
  function halo(parent, x, y, z, s = 3.4) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex(),
        color: 0xffd38a,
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
  function makeLampPost() {
    const g = new THREE.Group();
    g.name = 'lampPost';
    const glass = lampGlass(),
      B = new Bucket();
    lampParts(new Piece(), glass).to(B);
    B.flush(g);
    const halos = [halo(g, 0, 7.25, 0)];
    const setOn = on => lampSet(glass, halos, !!on);
    g.userData = {setOn, light: V(0, 7.25, 0), glass, height: 8.55};
    return g;
  }
  let treeCount = 0;
  function treeParts(B, x, y, z, s, seed) {
    const T = MAT(),
      r = rng(seed * 31 + 7);
    const greens = [
      [0x4cbf4a, 0x3aa845, 0x62d052],
      [0x3fb34f, 0x58c84a, 0x2f9e45],
      [0x7bd04a, 0x5cbf3f, 0x4aa83e]
    ][seed % 3];
    B.put(T.toy, CYL(0.24 * s, 0.38 * s, 4.2 * s, 9), x, y + 2.1 * s, z, 0, 0, 0, 0x8a5530);
    B.put(T.toy, xf(CYL(0.1 * s, 0.16 * s, 1.4 * s, 7), 0, 0.7 * s, 0, 0, 0, 0.9), x + 0.15 * s, y + 3.3 * s, z, 0, r() * 6, 0, 0x8a5530);
    const lobes = [
      [0, 5.6, 0, 1.95],
      [-1.25, 4.9, 0.35, 1.45],
      [1.15, 5.0, -0.35, 1.5],
      [0.15, 6.85, 0.1, 1.3],
      [0.2, 5.2, 1.0, 1.25]
    ];
    lobes.forEach(([lx, ly, lz, R], i) => {
      const geo = lumpy(SPH(R * s, 16, 12), 0.12, seed * 3 + i);
      B.put(T.leaf, geo, x + lx * s, y + ly * s, z + lz * s, 0, r() * 6, 0, greens[i % 3]);
    });
  }
  // cartoon round-canopy tree, ≈7.9*s tall, canopy ≈4.8*s wide; seed varies the green
  function makeRoundTree(s = 1, seed = null) {
    const g = new THREE.Group();
    g.name = 'roundTree';
    const B = new Bucket();
    treeParts(B, 0, 0, 0, s, seed == null ? treeCount++ : seed);
    B.flush(g);
    g.userData = {height: 8.2 * s, radius: 2.5 * s};
    return g;
  }

  // ================================================================ MAIN STREET
  const SHOPS = [
    // name, sign bg, sign fg
    ['GRIND COFFEE', '#1d4e89', '#ffd23f'],
    ['PROTEIN WORLD', '#e8433a', '#ffffff'],
    ['HUSTLE GYM', '#151a2e', '#7cff4f'],
    ['CO-WORKING 24/7', '#ffffff', '#2f6fe0'],
    ['HUSS VALLEY BANK', '#0f6a3e', '#ffe08a'],
    ['SIDE HUSTLE SUPPLY', '#ff8c2a', '#ffffff'],
    ['CRYPTO ATM', '#3b1f7a', '#ffcc00'],
    ['MEAL PREP', '#2fb36b', '#ffffff']
  ];
  const signAtlas = () =>
    once('signAtlas', () =>
      cv(2048, 8 * 384, c => {
        SHOPS.forEach(([name, bg, fg], i) => {
          const y0 = i * 384,
            w = 2048,
            h = 384;
          c.fillStyle = bg;
          c.fillRect(0, y0, w, h);
          c.strokeStyle = fg;
          c.globalAlpha = 0.55;
          c.lineWidth = 12;
          rr(c, 22, y0 + 22, w - 44, h - 44, 30);
          c.stroke();
          c.globalAlpha = 1;
          for (const sx of [90, w - 90]) {
            starPath(c, sx, y0 + h / 2, 42);
            c.fillStyle = fg;
            c.fill();
          }
          const dark = bg === '#ffffff';
          txt(c, name, w / 2, y0 + h / 2 + 8, w - 300, 250, {
            fill: fg,
            stroke: dark ? '#0d2a66' : 'rgba(0,0,0,.55)',
            lw: dark ? 6 : 16,
            ls: 4
          });
        });
      })
    );
  const shopInteriorTex = () =>
    once('shopInt', () =>
      cv(512, 512, (c, w, h) => {
        const r = rng(41);
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#fff1c9');
        g.addColorStop(1, '#ffd38a');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        const cols = ['#e8433a', '#2f6fe0', '#ffd23f', '#2fb36b', '#a66bff', '#ff8ad8', '#ff8c2a', '#1fb5a8'];
        for (let s = 0; s < 3; s++) {
          const y = 150 + s * 120;
          c.fillStyle = '#ffffff';
          c.fillRect(0, y, w, 12);
          for (let x = 10; x < w - 30;) {
            const bw = 24 + r() * 40,
              bh = 40 + r() * 50;
            c.fillStyle = cols[(r() * cols.length) | 0];
            rr(c, x, y - bh, bw, bh, 6);
            c.fill();
            x += bw + 6 + r() * 10;
          }
        }
        c.fillStyle = '#ffffff';
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.arc(90 + i * 165, 40, 22, 0, 7);
          c.fill();
        }
        c.fillStyle = 'rgba(255,255,255,.35)';
        c.beginPath();
        c.moveTo(60, h);
        c.lineTo(260, 0);
        c.lineTo(330, 0);
        c.lineTo(130, h);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,.2)';
        c.beginPath();
        c.moveTo(300, h);
        c.lineTo(470, 0);
        c.lineTo(500, 0);
        c.lineTo(330, h);
        c.fill();
      })
    );
  const glassUpTex = () =>
    once('glassUp', () =>
      cv(256, 256, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#bfe9ff');
        g.addColorStop(0.5, '#6fc0f5');
        g.addColorStop(1, '#3d8fe0');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(255,255,255,.5)';
        c.beginPath();
        c.moveTo(30, h);
        c.lineTo(150, 0);
        c.lineTo(200, 0);
        c.lineTo(80, h);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,.3)';
        c.beginPath();
        c.moveTo(150, h);
        c.lineTo(240, 0);
        c.lineTo(256, 0);
        c.lineTo(170, h);
        c.fill();
      })
    );
  const awningMat = col =>
    once('awn' + col, () =>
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
  const asphaltTex = () =>
    once('asphalt', () =>
      cv(
        256,
        256,
        (c, w, h) => {
          const r = rng(3);
          c.fillStyle = '#505869';
          c.fillRect(0, 0, w, h);
          noise(c, w, h, r, 4000, 0.12, 2);
        },
        true
      )
    );

  function shopFront(
    P,
    {
      w = 9,
      h = 11.8,
      col,
      trim = 0xffffff,
      door = 0x2f6fe0,
      sign,
      awn,
      style = 0,
      r,
      winUp,
      winShop,
      signM,
      roof = 0xc0392b,
      wallM = null,
      roofM = null
    }
  ) {
    const T = MAT(),
      WM = wallM || T.toy,
      RM = roofM || T.toy;
    P.put(WM, BOX(w - 0.04, h + 0.6, 8), 0, h / 2 - 0.3, -4, 0, 0, 0, col);
    for (const s of [-1, 1]) P.put(T.toy, RBOX(0.55, h - 0.3, 0.4, 0.08), s * (w / 2 - 0.28), (h - 0.3) / 2, 0.12, 0, 0, 0, trim);
    P.put(T.toy, RBOX(w - 0.4, 0.7, 0.3, 0.06), 0, 0.35, 0.1, 0, 0, 0, 0x3a4a6a);
    // shop windows + door (ground floor)
    for (const s of [-1, 1]) {
      const x = s * 2.55;
      P.put(winShop, PLANE(2.9, 4.0), x, 3.0, 0.07);
      P.put(T.toy, RBOX(3.3, 0.25, 0.32, 0.05), x, 5.1, 0.12, 0, 0, 0, trim);
      P.put(T.toy, RBOX(3.4, 0.3, 0.5, 0.05), x, 0.9, 0.2, 0, 0, 0, trim);
      for (const e of [-1, 1]) P.put(T.toy, RBOX(0.22, 4.2, 0.3, 0.05), x + e * 1.55, 3.0, 0.12, 0, 0, 0, trim);
      P.put(T.toy, BOX(0.1, 4.0, 0.1), x, 3.0, 0.12, 0, 0, 0, trim);
    }
    P.put(T.toy, RBOX(1.9, 5.8, 0.2, 0.06), 0, 2.9, 0.04, 0, 0, 0, door);
    P.put(winShop, PLANE(1.2, 2.2), 0, 4.0, 0.16);
    P.put(T.metal, SPH(0.13, 10, 8), 0.62, 2.8, 0.2, 0, 0, 0, 0xffd23f);
    P.put(T.toy, RBOX(2.5, 0.3, 0.35, 0.06), 0, 5.95, 0.12, 0, 0, 0, trim);
    for (const e of [-1, 1]) P.put(T.toy, RBOX(0.25, 6.0, 0.3, 0.05), e * 1.1, 3.0, 0.1, 0, 0, 0, trim);
    // awning
    const aw = awningMat(awn),
      aW = w - 0.7;
    P.put(aw, BOX(aW, 0.12, 2.15), 0, 6.15, 1.02, 0.26, 0, 0);
    P.put(aw, BOX(aW, 0.55, 0.07), 0, 5.62, 2.08);
    for (const s of [-1, 1]) P.put(T.black, BOX(0.06, 0.06, 2.1), s * (aW / 2 - 0.1), 6.0, 1.05, 0.26, 0, 0);
    // sign board
    P.put(T.toy, RBOX(w - 0.9, 1.85, 0.3, 0.08), 0, 7.35, 0.16, 0, 0, 0, trim);
    P.put(signM, uvRect(PLANE(w - 1.2, 1.6), 0, 1 - (sign + 1) / 8, 1, 1 - sign / 8), 0, 7.35, 0.32);
    // upper windows
    for (let i = -1; i <= 1; i++) {
      const x = i * 2.75,
        y = 9.6;
      P.put(T.toy, RBOX(1.95, 2.35, 0.2, 0.06), x, y, 0.06, 0, 0, 0, trim);
      P.put(winUp, PLANE(1.6, 2.0), x, y, 0.17);
      P.put(T.toy, BOX(0.09, 2.0, 0.06), x, y, 0.19, 0, 0, 0, trim);
      P.put(T.toy, BOX(1.6, 0.09, 0.06), x, y + 0.2, 0.19, 0, 0, 0, trim);
      P.put(T.toy, RBOX(2.25, 0.18, 0.45, 0.05), x, y - 1.25, 0.22, 0, 0, 0, trim);
      if ((i + style) % 2 === 0) {
        // flower box
        P.put(T.toy, RBOX(1.8, 0.42, 0.42, 0.08), x, y - 1.56, 0.3, 0, 0, 0, 0xff7a59);
        for (let k = 0; k < 5; k++)
          P.put(
            T.toy,
            new THREE.IcosahedronGeometry(0.17, 0),
            x - 0.7 + k * 0.35,
            y - 1.25,
            0.32 + (k % 2) * 0.08,
            k,
            k,
            0,
            [0xff4f6d, 0xffd23f, 0xffffff, 0xff8ad8, 0xa66bff][k]
          );
      }
    }
    // cornice + roofline
    P.put(T.toy, RBOX(w + 0.15, 0.55, 0.75, 0.1), 0, h - 0.3, 0.15, 0, 0, 0, trim);
    P.put(T.toy, RBOX(w - 0.6, 0.22, 0.28, 0.06), 0, h - 1.0, 0.1, 0, 0, 0, trim);
    if (style === 0) {
      P.put(WM, BOX(w - 0.1, 0.9, 0.45), 0, h + 0.45, -0.1, 0, 0, 0, col);
      P.put(T.toy, RBOX(w + 0.1, 0.25, 0.6, 0.06), 0, h + 0.95, -0.1, 0, 0, 0, trim);
    } else if (style === 1) {
      const sh = new THREE.Shape([new THREE.Vector2(-4, 0), new THREE.Vector2(4, 0), new THREE.Vector2(0, 3.2)]);
      const gab = new THREE.ExtrudeGeometry(sh, {depth: w - 0.2, bevelEnabled: false});
      xf(gab, 0, 0, -(w - 0.2) / 2);
      xf(gab, 0, 0, 0, 0, PI / 2, 0);
      P.put(WM, gab, 0, h - 0.05, -4, 0, 0, 0, col);
      const L = Math.hypot(4, 3.2) + 0.5,
        a = Math.atan2(3.2, 4);
      P.put(RM, RBOX(w + 0.5, 0.3, L, 0.08), 0, h + 1.6 + 0.15, -2, a, 0, 0, roof);
      P.put(RM, RBOX(w + 0.5, 0.3, L, 0.08), 0, h + 1.6 + 0.15, -6, -a, 0, 0, roof);
      P.put(T.toy, RBOX(1.0, 1.8, 1.0, 0.08), w * 0.28, h + 2.8, -5, 0, 0, 0, 0xd35454);
    } else {
      P.put(WM, BOX(w - 0.1, 0.7, 0.45), 0, h + 0.35, -0.1, 0, 0, 0, col);
      P.put(WM, RBOX(3.6, 1.5, 0.5, 0.1), 0, h + 1.0, -0.05, 0, 0, 0, col);
      P.put(T.toy, RBOX(3.9, 0.25, 0.65, 0.06), 0, h + 1.8, -0.05, 0, 0, 0, trim);
      P.put(T.toy, CYL(0.45, 0.45, 0.2, 20), 0, h + 1.0, 0.25, PI / 2, 0, 0, trim);
    }
  }

  function makeMainStreet({length = 90, night = false} = {}) {
    const g = new THREE.Group();
    g.name = 'mainStreet';
    const L = length,
      SW = 0.35,
      T = MAT(),
      B = new Bucket(),
      r = rng(1234);
    // ground + road
    if (PX)
      mesh(
        scaleUV(xf(PLANE(170, L + 120), 0, 0, 0, -PI / 2), 170 / 5, (L + 120) / 5),
        PX('grass', {tint: 0x5ec04f, sat: 0.45, contrast: 0.7, normalScale: 0.4}),
        g,
        0,
        -0.03,
        0,
        0,
        false
      );
    else mesh(xf(PLANE(170, L + 120), 0, 0, 0, -PI / 2), M(0x5ec04f, {roughness: 0.95}), g, 0, -0.03, 0, 0, false);
    const road = PX
      ? PXm('asphalt', 4, {tint: 0x4f5768, sat: 0, contrast: 1.5, normalScale: 1})
      : M(0xffffff, {map: asphaltTex(), roughness: 0.9});
    road.userData.noCast = true;
    B.put(road, scaleUV(xf(PLANE(10.4, L), 0, 0, 0, -PI / 2), 10.4 / 6, L / 6), 0, 0.005, 0);
    const paint = M(0xffffff, {roughness: 0.7});
    paint.userData.noCast = true;
    const yel = M(0xffcf1f, {roughness: 0.7});
    yel.userData.noCast = true;
    for (let z = -L / 2 + 1.5; z < L / 2 - 1.5; z += 6)
      if (Math.abs(z + 1.5) > 4.2) B.put(yel, xf(PLANE(0.28, 3), 0, 0, 0, -PI / 2), 0, 0.02, z + 1.5);
    for (const s of [-1, 1]) B.put(paint, xf(PLANE(0.2, L), 0, 0, 0, -PI / 2), s * 4.55, 0.02, 0);
    for (let x = -4.2; x <= 4.21; x += 1.2) B.put(paint, xf(PLANE(0.7, 3.6), 0, 0, 0, -PI / 2), x, 0.025, 0);
    for (const s of [-1, 1]) B.put(paint, xf(PLANE(4.4, 0.35), 0, 0, 0, -PI / 2), s * 2.4, 0.025, -s * 2.6);
    // sidewalks: tiled walk (|x| 5..9) + brick apron (|x| 9..11.5) + curb
    const walk = PX
      ? PXm('paving', 4, {tint: 0xf1e6cf, sat: 0.1, contrast: 0.9})
      : M(0xffffff, {map: TEX.tiles('#f4ead6', '#ece0c8', 'walk'), roughness: 0.85});
    const brick = PX
      ? PXm('brick', 4, {tint: 0xe4735a, sat: 0.45, contrast: 0.85})
      : M(0xffffff, {map: TEX.tiles('#e8785c', '#df6b52', 'brick'), roughness: 0.85});
    for (const s of [-1, 1]) {
      B.put(walk, scaleUV(BOX(3.75, SW, L), 2, L / 2), s * 7.125, SW / 2, 0);
      B.put(brick, scaleUV(BOX(2.6, SW, L), 2, L / 1.3), s * 10.3, SW / 2, 0);
      B.put(T.toy, BOX(0.28, SW + 0.03, L), s * 5.14, (SW + 0.03) / 2, 0, 0, 0, 0xfafafa);
    }
    // shops
    const winUp = M(0xffffff, {map: glassUpTex(), roughness: 0.2, metalness: 0.1});
    const sTex = shopInteriorTex();
    const winShop = M(0xffffff, {map: sTex, emissive: 0xffffff, emissiveMap: sTex, emissiveIntensity: 0.25, roughness: 0.25});
    const signM = signMat(signAtlas(), 0.25);
    const facade = [0xff7a59, 0x37a8f0, 0xffcc33, 0x5cc96b, 0xa46be8, 0x26b8a5, 0xf2578f, 0xff9a2e];
    const trims = [0xffffff, 0xfff3d6, 0xffffff, 0xfde8ff];
    const awns = ['#e8433a', '#2f6fe0', '#2fb36b', '#ff8c2a', '#a66bff', '#f2578f', '#1fb5a8'];
    const doors = [0x2f6fe0, 0xe8433a, 0x2fb36b, 0xffd23f, 0x7a4fd6, 0xff7a59];
    const n = Math.max(1, Math.round(L / 9)),
      w = L / n,
      shops = [];
    for (const side of [-1, 1])
      for (let i = 0; i < n; i++) {
        const k = i + (side > 0 ? 3 : 0),
          z = -L / 2 + w * (i + 0.5);
        const P = new Piece(),
          h = 11.4 + r() * 1.1,
          sign = (i * 3 + (side > 0 ? 5 : 0)) % 8;
        shopFront(P, {
          w: w - 0.02,
          h,
          col: facade[(k * 3 + (side > 0 ? 1 : 0)) % 8],
          trim: trims[k % 4],
          door: doors[k % 6],
          sign,
          awn: awns[(k * 2 + 1) % 7],
          style: (k * 7 + (side > 0 ? 1 : 0)) % 3,
          r,
          winUp,
          winShop,
          signM,
          roof: [0xc0392b, 0x2a7ab8, 0x2f8f5a][k % 3],
          ...(PX
            ? {
                wallM:
                  (i + (side > 0 ? 1 : 0)) % 2
                    ? PXm('siding', 2.5, {vertexColors: true, sat: 0, contrast: 2, normalScale: 1.2, rotate: PI / 2})
                    : PXm('brick', 5, {vertexColors: true, sat: 0.25, contrast: 0.9}),
                roofM: PXm('shingles', 3, {vertexColors: true, sat: 0, contrast: 0.8})
              }
            : {})
        });
        P.to(B, side * 11.5, SW - 0.001, z, (-side * PI) / 2);
        shops.push({name: SHOPS[sign][0], side, z, door: V(side * 11.3, SW, z)});
      }
    // lamp posts + trees on the curb strip (|x|≈5.6); planters on the brick apron at party walls. |x| 6..9 stays clear.
    const glass = lampGlass(),
      halos = [],
      lamps = [];
    for (const side of [-1, 1]) {
      for (let z = -L / 2 + 5; z < L / 2 - 2; z += 15) {
        lampParts(new Piece(), glass).to(B, side * 5.65, SW, z);
        halos.push(halo(g, side * 5.65, SW + 7.25, z));
        lamps.push(V(side * 5.65, SW + 7.25, z));
      }
      for (let z = -L / 2 + 12.5; z < L / 2 - 2; z += 15)
        if (Math.abs(z) > 4) treeParts(B, side * 5.6, SW, z + (side > 0 ? 0 : 0), 0.82, (Math.round(z) + side * 5 + 50) % 7);
      for (let i = 1; i < n; i += 2) {
        const z = -L / 2 + w * i;
        B.put(T.toy, RBOX(1.1, 1.0, 2.4, 0.12), side * 10.35, SW + 0.5, z, 0, 0, 0, 0x2fb5e8);
        B.put(T.soft, BOX(0.9, 0.1, 2.2), side * 10.35, SW + 1.0, z, 0, 0, 0, 0x5a3a24);
        flowers(B, side * 10.35, SW + 1.0, z, 0.8, 2.1, 9, i * 13 + side * 3 + 40);
      }
      // a couple of hydrants + benches on the curb strip
      for (const z of [-L / 4 + 3, L / 4 + 1]) {
        B.put(T.toy, CYL(0.25, 0.3, 1.0, 10), side * 5.65, SW + 0.5, z, 0, 0, 0, 0xe8433a);
        B.put(T.toy, SPH(0.26, 10, 6), side * 5.65, SW + 1.0, z, 0, 0, 0, 0xe8433a);
        B.put(T.toy, xf(CYL(0.1, 0.1, 0.8, 8), 0, 0, 0, 0, 0, PI / 2), side * 5.65, SW + 0.7, z, 0, 0, 0, 0xffd23f);
      }
    }
    B.flush(g);
    const setWindows = mode => {
      if (mode === 'glow') {
        winUp.color.set(0xffe2a8);
        winUp.emissive.set(0xffb347);
        winUp.emissiveIntensity = 1;
        winShop.color.set(0xffffff);
        winShop.emissive.set(0xffffff);
        winShop.emissiveIntensity = 1.1;
      } else if (mode === 'dark') {
        winUp.color.set(0x2a3e78);
        winUp.emissive.set(0x000000);
        winShop.color.set(0x23305e);
        winShop.emissive.set(0x000000);
      } else {
        winUp.color.set(0xffffff);
        winUp.emissive.set(0x000000);
        winShop.color.set(0xffffff);
        winShop.emissive.set(0xffffff);
        winShop.emissiveIntensity = 0.25;
      }
    };
    const setLamps = on => lampSet(glass, halos, !!on);
    const setNight = (isNight, {windows = 'dark'} = {}) => {
      setWindows(isNight ? windows : 'day');
      setLamps(isNight);
      g.userData.night = !!isNight;
    };
    g.userData = {
      setNight,
      setWindows,
      setLamps,
      sidewalkX: 7.5,
      sidewalkY: SW,
      roadHalfWidth: 5,
      shopFrontX: 11.5,
      crosswalkZ: 0,
      length: L,
      lamps,
      shops,
      night
    };
    setNight(night);
    return g;
  }

  // ================================================================ TOWN SIGN
  const townSignTex = () =>
    once('townSign', () =>
      cv(1536, 576, (c, w, h) => {
        const r = rng(8);
        const cols = ['#d98a3a', '#e3964a', '#cf7f32', '#e79f52'];
        for (let i = 0; i < 6; i++) {
          c.fillStyle = cols[i % 4];
          c.fillRect(0, (i * h) / 6, w, h / 6);
          c.fillStyle = 'rgba(110,50,10,.35)';
          c.fillRect(0, ((i + 1) * h) / 6 - 5, w, 5);
          for (let k = 0; k < 12; k++) {
            c.strokeStyle = `rgba(120,60,20,${0.05 + r() * 0.08})`;
            c.lineWidth = 2 + r() * 3;
            const y = (i * h) / 6 + 8 + r() * (h / 6 - 16);
            c.beginPath();
            c.moveTo(0, y);
            for (let x = 0; x <= w; x += 64) c.lineTo(x, y + Math.sin(x * 0.01 + k) * 3);
            c.stroke();
          }
        }
        c.strokeStyle = '#7a3b10';
        c.lineWidth = 18;
        rr(c, 22, 22, w - 44, h - 44, 34);
        c.stroke();
        c.strokeStyle = '#ffd23f';
        c.lineWidth = 6;
        rr(c, 44, 44, w - 88, h - 88, 24);
        c.stroke();
        txt(c, 'WELCOME TO', w / 2, 112, 900, 96, {fill: '#ffffff', stroke: '#5a2a08', lw: 16});
        txt(c, 'HUSS VALLEY', w / 2, 282, w - 400, 230, {fill: '#ffd23f', stroke: '#4a1f05', lw: 26, shadow: 'rgba(60,20,0,.45)'});
        c.fillStyle = '#e8433a';
        rr(c, w / 2 - 430, 392, 860, 132, 24);
        c.fill();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 7;
        rr(c, w / 2 - 418, 404, 836, 108, 18);
        c.stroke();
        txt(c, 'POP: GRINDING', w / 2, 461, 780, 92, {fill: '#ffffff', stroke: '#7a1010', lw: 10});
        for (const x of [140, w - 140]) {
          c.fillStyle = '#5a7fb8';
          c.beginPath();
          c.moveTo(x - 80, 170);
          c.lineTo(x, 70);
          c.lineTo(x + 80, 170);
          c.fill();
          c.fillStyle = '#fff';
          c.beginPath();
          c.moveTo(x - 28, 105);
          c.lineTo(x, 70);
          c.lineTo(x + 28, 105);
          c.lineTo(x + 8, 98);
          c.lineTo(x - 8, 110);
          c.fill();
        }
      })
    );
  // Big wooden welcome sign: ≈13 wide, top ≈8.3, posts at x=±5.4, flower bed in front (z≈.9)
  function makeTownSign() {
    const g = new THREE.Group();
    g.name = 'townSign';
    const T = MAT(),
      B = new Bucket();
    for (const s of [-1, 1]) {
      B.put(T.toy, CYL(0.38, 0.42, 8.2, 12), s * 5.5, 4.1, -0.05, 0, 0, 0, 0xa0582a);
      B.put(T.toy, new THREE.ConeGeometry(0.48, 0.55, 12), s * 5.5, 8.47, -0.05, 0, 0, 0, 0x8a4a22);
    }
    B.put(T.toy, RBOX(12.1, 4.75, 0.4, 0.12), 0, 5.55, 0, 0, 0, 0, 0x9a5226);
    B.put(T.toy, RBOX(12.8, 0.3, 0.9, 0.1), 0, 8.05, 0, 0, 0, 0, 0x2f8f5a);
    B.put(T.toy, RBOX(12.5, 0.25, 0.7, 0.08), 0, 3.1, 0.05, 0, 0, 0, 0x7a3b10);
    // flower bed
    B.put(T.toy, RBOX(13, 0.8, 2.2, 0.15), 0, 0.4, 0.8, 0, 0, 0, 0xf0e2c4);
    B.put(T.soft, BOX(12.6, 0.1, 1.8), 0, 0.82, 0.8, 0, 0, 0, 0x5a3a24);
    flowers(B, 0, 0.82, 0.8, 12.2, 1.6, 46, 77);
    for (const s of [-1, 1]) B.put(T.leaf, lumpy(SPH(0.9, 12, 8), 0.15, s + 4), s * 6.6, 0.9, 0.6, 0, 0, 0, 0x3aa845);
    B.flush(g);
    decal(g, 11.6, 4.35, signMat(townSignTex(), 0.12), 0, 5.55, 0.205);
    g.userData = {size: V(13, 8.5, 2.2), boardCenter: V(0, 5.55, 0.21)};
    return g;
  }

  // ================================================================ MOUNTAINS (backdrop)
  function makeMountains({radius = 220, seed = 3, count = 26} = {}) {
    const g = new THREE.Group();
    g.name = 'mountains';
    const r = rng(seed),
      parts = [];
    const green = [new THREE.Color(0x58b04a), new THREE.Color(0x46a046), new THREE.Color(0x6cc055)],
      rock = [new THREE.Color(0x7d8fc4), new THREE.Color(0x6a7db5), new THREE.Color(0x8b9bd0)],
      snow = new THREE.Color(0xf7faff),
      haze = new THREE.Color(0xa9d4f5);
    const one = (ang, R, h, rad, hazeK) => {
      let geo = new THREE.ConeGeometry(rad, h, 7, 4);
      const p = geo.attributes.position,
        v = new THREE.Vector3();
      const sd = r() * 100;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const t = (v.y + h / 2) / h;
        if (t > 0.02 && t < 0.98) {
          const k = Math.sin(v.x * 0.13 + sd) * Math.cos(v.z * 0.11 + sd * 0.7) + Math.sin(v.y * 0.2 + sd * 1.3) * 0.5;
          v.x *= 1 + k * 0.13;
          v.z *= 1 + k * 0.13;
          v.y += k * h * 0.04;
        }
        p.setXYZ(i, v.x, v.y, v.z);
      }
      geo = geo.toNonIndexed();
      geo.computeVertexNormals();
      const pa = geo.attributes.position,
        col = new Float32Array(pa.count * 3),
        c = new THREE.Color(),
        snowLine = 0.68 + r() * 0.08;
      for (let f = 0; f < pa.count; f += 3) {
        const cy = (pa.getY(f) + pa.getY(f + 1) + pa.getY(f + 2)) / 3,
          t = (cy + h / 2) / h,
          jit = Math.sin(f * 1.7 + sd) * 0.06;
        if (t + jit > snowLine) c.copy(snow);
        else if (t + jit > 0.38) c.copy(rock[f % 3]);
        else c.copy(green[f % 3]);
        c.lerp(haze, hazeK);
        for (let k = 0; k < 3; k++) {
          col[(f + k) * 3] = c.r;
          col[(f + k) * 3 + 1] = c.g;
          col[(f + k) * 3 + 2] = c.b;
        }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      xf(geo, Math.sin(ang) * R, h / 2 - 2, Math.cos(ang) * R, 0, r() * PI, 0);
      parts.push(geo);
    };
    for (let i = 0; i < count; i++) {
      const a = ((i + r() * 0.5) / count) * PI * 2,
        h = 40 + r() * 35;
      one(a, radius * (0.95 + r() * 0.1), h, h * (0.8 + r() * 0.25), 0.08);
    }
    for (let i = 0; i < Math.round(count * 0.7); i++) {
      const a = ((i + 0.5 + r() * 0.5) / Math.round(count * 0.7)) * PI * 2,
        h = 70 + r() * 20;
      one(a, radius * 1.3, h, h * (0.85 + r() * 0.25), 0.28);
    }
    const m = new THREE.Mesh(merge(parts), M(0xffffff, {vertexColors: true, flatShading: true, roughness: 0.92}));
    m.geometry.computeBoundingSphere();
    m.castShadow = false;
    m.receiveShadow = false;
    g.add(m);
    g.userData = {radius};
    return g;
  }

  // ================================================================ BEDROOM
  const SEG = {
    0: 'abcdef',
    1: 'bc',
    2: 'abged',
    3: 'abgcd',
    4: 'fgbc',
    5: 'afgcd',
    6: 'afgedc',
    7: 'abc',
    8: 'abcdefg',
    9: 'abcfgd',
    '-': 'g',
    ' ': ''
  };
  function seg7(c, ch, x, y, w, h, on, off) {
    const t = w * 0.19,
      segs = SEG[ch] ?? '',
      hh = h / 2;
    const S = {
      a: [x + t * 0.7, y, w - t * 1.4, t],
      d: [x + t * 0.7, y + h - t, w - t * 1.4, t],
      g: [x + t * 0.7, y + hh - t / 2, w - t * 1.4, t],
      f: [x, y + t * 0.7, t, hh - t * 0.9],
      b: [x + w - t, y + t * 0.7, t, hh - t * 0.9],
      e: [x, y + hh + t * 0.2, t, hh - t * 0.9],
      c: [x + w - t, y + hh + t * 0.2, t, hh - t * 0.9]
    };
    for (const k of 'abcdefg') {
      const [sx, sy, sw, sh] = S[k];
      c.fillStyle = segs.includes(k) ? on : off;
      rr(c, sx, sy, sw, sh, t * 0.45);
      c.fill();
    }
  }
  function clockCanvas(c, w, h, str) {
    c.fillStyle = '#080808';
    c.fillRect(0, 0, w, h);
    const s = String(str);
    if (/^[0-9: -]+$/.test(s)) {
      const digits = s.replace(':', '').slice(-4).padStart(4, ' '),
        colon = s.includes(':');
      const cw = 112,
        chh = 210,
        gap = 24,
        colW = 44,
        tw = cw * 4 + gap * 3 + colW + gap;
      let x = (w - tw) / 2;
      const y = (h - chh) / 2;
      c.shadowColor = 'rgba(255,40,30,.9)';
      c.shadowBlur = 22;
      for (let i = 0; i < 4; i++) {
        seg7(c, digits[i], x, y, cw, chh, '#ff2a1a', 'rgba(255,40,20,.07)');
        x += cw + gap;
        if (i === 1) {
          c.fillStyle = colon ? '#ff2a1a' : 'rgba(255,40,20,.07)';
          for (const dy of [-0.22, 0.22]) {
            c.beginPath();
            c.arc(x + colW / 2 - gap / 2, y + chh / 2 + dy * chh, 13, 0, 7);
            c.fill();
          }
          x += colW;
        }
      }
      c.shadowBlur = 0;
    } else {
      c.shadowColor = 'rgba(255,40,30,.9)';
      c.shadowBlur = 20;
      txt(c, s, w / 2, h / 2 + 6, w - 40, 170, {fill: '#ff2a1a', fam: F.mono, weight: '700'});
      c.shadowBlur = 0;
    }
    c.fillStyle = 'rgba(255,40,20,.85)';
    c.beginPath();
    c.arc(30, 40, 8, 0, 7);
    c.fill();
    font(c, 22, 700, F.sans);
    c.textAlign = 'left';
    c.fillText('PM', 44, 48);
  }
  const posterTex = {
    rise: () =>
      once('pRise', () =>
        cv(720, 440, (c, w, h) => {
          const g = c.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, '#ff5f6d');
          g.addColorStop(1, '#ffc371');
          c.fillStyle = g;
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#fff3a0';
          c.beginPath();
          c.arc(w / 2, h + 30, 210, PI, 0);
          c.fill();
          c.strokeStyle = 'rgba(255,243,160,.8)';
          c.lineWidth = 14;
          for (let i = 0; i < 9; i++) {
            const a = PI + ((i + 0.5) / 9) * PI;
            c.beginPath();
            c.moveTo(w / 2 + Math.cos(a) * 240, h + 30 + Math.sin(a) * 240);
            c.lineTo(w / 2 + Math.cos(a) * 330, h + 30 + Math.sin(a) * 330);
            c.stroke();
          }
          txt(c, 'RISE &', w / 2, 120, w - 80, 150, {fill: '#ffffff', stroke: '#8a1030', lw: 16});
          txt(c, 'GRIND', w / 2, 275, w - 60, 190, {fill: '#ffffff', stroke: '#8a1030', lw: 18});
        })
      ),
    noDays: () =>
      once('pNoDays', () =>
        cv(440, 600, (c, w, h) => {
          c.fillStyle = '#1b2a6b';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#ffd23f';
          c.beginPath();
          c.moveTo(250, 18);
          c.lineTo(150, 300);
          c.lineTo(230, 300);
          c.lineTo(180, 582);
          c.lineTo(310, 250);
          c.lineTo(225, 250);
          c.lineTo(290, 18);
          c.fill();
          c.globalAlpha = 0.25;
          c.fillRect(0, 0, w, h);
          c.globalAlpha = 1;
          c.fillStyle = 'rgba(27,42,107,.55)';
          c.fillRect(0, 0, w, h);
          ['NO', 'DAYS', 'OFF'].forEach((t, i) =>
            txt(c, t, w / 2, 110 + i * 190, w - 50, 170, {fill: i === 1 ? '#ff4f6d' : '#ffd23f', stroke: '#0a1240', lw: 14})
          );
        })
      )
  };
  function makeBedroom() {
    const g = new THREE.Group();
    g.name = 'bedroom';
    const W = 14,
      D = 12,
      H = 9,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket();
    if (PX) pfloor(g, W, D, 'carpet', 3, {tint: 0xeadcc4, sat: 0, contrast: 0.6});
    else floor(g, W, D, TEX.planks(), 4, 0xffffff, 0.55);
    shell(B, W, D, H, {back: 0x7cc4f5, left: 0x9fd6ff, right: 0x9fd6ff, base: 0xffffff});
    B.put(T.toy, BOX(W, 0.16, 0.14), 0, 3.4, -hz + 0.07, 0, 0, 0, 0xffffff);
    for (const s of [-1, 1]) B.put(T.toy, BOX(0.14, 0.16, D), s * (hx - 0.07), 3.4, 0, 0, 0, 0, 0xffffff);
    // bed: back-left, head at the back wall (-z), foot toward +z
    const bx = -3.6,
      bw = 4.2,
      bz0 = -hz + 0.1,
      bz1 = 0.75,
      bl = bz1 - bz0,
      bzc = (bz0 + bz1) / 2;
    B.put(T.toy, RBOX(bw + 0.5, 4.4, 0.45, 0.2), bx, 2.2, bz0 + 0.2, 0, 0, 0, 0x2f6fe0);
    B.put(T.toy, RBOX(bw + 0.1, 0.32, 0.5, 0.12), bx, 4.42, bz0 + 0.2, 0, 0, 0, 0xffd23f);
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.ExtrudeGeometry(
        (() => {
          const s = new THREE.Shape();
          for (let k = 0; k < 10; k++) {
            const a = PI / 2 + (k * PI) / 5,
              r2 = k % 2 ? 0.13 : 0.3;
            k ? s.lineTo(Math.cos(a) * r2, Math.sin(a) * r2) : s.moveTo(Math.cos(a) * r2, Math.sin(a) * r2);
          }
          return s;
        })(),
        {depth: 0.06, bevelEnabled: false}
      );
      B.put(T.toy, geo, bx - 1.3 + i * 1.3, 3.55, bz0 + 0.43, 0, 0, 0, 0xffd23f);
    }
    B.put(T.toy, RBOX(bw + 0.5, 1.6, 0.35, 0.15), bx, 0.8, bz1 - 0.1, 0, 0, 0, 0x2f6fe0);
    B.put(T.toy, RBOX(bw + 0.2, 0.6, bl - 0.6, 0.1), bx, 0.75, bzc, 0, 0, 0, 0x2a5ac8);
    B.put(T.soft, RBOX(bw, 0.75, bl - 0.7, 0.25), bx, 1.5, bzc, 0, 0, 0, 0xffffff);
    // fluffy blanket (quilted puffs) — covers from ~1.3 below the pillow to the foot, spills over the sides
    const blz0 = bz0 + 1.75,
      blz1 = bz1 - 0.25;
    B.put(T.soft, RBOX(bw + 0.3, 0.3, blz1 - blz0, 0.14), bx, 1.95, (blz0 + blz1) / 2, 0, 0, 0, 0xffb02e);
    for (const s of [-1, 1])
      B.put(T.soft, RBOX(0.3, 0.85, blz1 - blz0, 0.13), bx + s * (bw / 2 + 0.08), 1.55, (blz0 + blz1) / 2, 0, 0, 0, 0xffb02e);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 5; j++)
        B.put(
          T.soft,
          xf(SPH(0.62, 12, 8), 0, 0, 0, 0, 0, 0, 1, 0.22, 1),
          bx - 1.35 + i * 1.35,
          2.07,
          blz0 + 0.55 + j * ((blz1 - blz0 - 1.1) / 4),
          0,
          0,
          0,
          [0xffc24a, 0xffb02e][(i + j) % 2]
        );
    B.put(T.soft, RBOX(bw + 0.32, 0.36, 0.7, 0.16), bx, 2.04, blz0, 0, 0, 0, 0xfff6e6);
    B.put(T.soft, RBOX(2.7, 0.5, 1.15, 0.24), bx, 2.05, bz0 + 0.95, -0.12, 0, 0, 0xfdf7ff);
    // nightstand + alarm clock
    const nx = -0.45,
      nz = -hz + 0.85;
    B.put(T.toy, RBOX(1.6, 2.25, 1.4, 0.1), nx, 1.125, nz, 0, 0, 0, 0xff7a59);
    B.put(T.toy, RBOX(1.75, 0.14, 1.55, 0.06), nx, 2.3, nz, 0, 0, 0, 0xffffff);
    B.put(T.toy, RBOX(1.3, 0.6, 0.06, 0.05), nx, 1.5, nz + 0.7, 0, 0, 0, 0xffd0c0);
    B.put(T.metal, SPH(0.08, 8, 6), nx, 1.5, nz + 0.76, 0, 0, 0, 0xffd23f);
    const cy = 2.37 + 0.44,
      cz = nz + 0.15;
    B.put(T.toy, RBOX(1.55, 0.88, 0.62, 0.16), nx, cy, cz, 0, 0, 0, 0xe8433a);
    for (const s of [-1, 1]) {
      B.put(T.metal, SPH(0.2, 12, 8), nx + s * 0.55, cy + 0.5, cz - 0.05, 0, 0, 0, 0xffd23f);
      B.put(T.toy, BOX(0.1, 0.3, 0.1), nx + s * 0.55, 2.42, cz, 0, 0, 0, 0x222222);
    }
    const clkC = cvs(640, 300),
      clkT = tex(clkC),
      clkMat = basic(clkT, {toneMapped: false});
    const face = mesh(PLANE(1.3, 0.61), clkMat, g, nx, cy, cz + 0.315, 0, false);
    const setClock = s => {
      clockCanvas(clkC.getContext('2d'), 640, 300, s);
      clkT.needsUpdate = true;
    };
    setClock('3:59');
    // window, posters, rug, dresser, door, dumbbells
    addWindow(g, B, 4.0, 5.4, -hz, 0, 3.6, 3.6, {curtain: 0xffd23f});
    poster(g, B, bx, 6.9, -hz, 0, 3.6, 2.2, posterTex.rise(), 0xffffff);
    poster(g, B, -0.42, 6.45, -hz, 0, 1.9, 2.6, posterTex.noDays(), 0xffd23f);
    B.put(T.soft, RBOX(6.2, 0.06, 4.4, 0.03), 2.6, 0.03, 2.2, 0, 0, 0, 0x8a5cf0);
    B.put(T.soft, RBOX(5.6, 0.07, 3.8, 0.03), 2.6, 0.035, 2.2, 0, 0, 0, 0xb59bff);
    B.put(T.soft, RBOX(4.4, 0.08, 2.6, 0.03), 2.6, 0.04, 2.2, 0, 0, 0, 0xffd23f);
    {
      const dx = hx - 1.0,
        dz = -3.2;
      B.put(T.toy, RBOX(1.7, 3.2, 3.0, 0.1), dx, 1.6, dz, 0, 0, 0, 0xffffff);
      for (let k = 0; k < 3; k++) {
        B.put(T.toy, RBOX(0.08, 0.85, 2.7, 0.04), dx - 0.86, 0.6 + k * 1.0, dz, 0, 0, 0, [0x2fb36b, 0x37a8f0, 0xff8ad8][k]);
        B.put(T.metal, SPH(0.1, 8, 6), dx - 0.92, 0.6 + k * 1.0, dz, 0, 0, 0, 0xffd23f);
      }
      B.put(T.toy, RBOX(0.9, 0.2, 0.9, 0.05), dx, 3.3, dz - 0.7, 0, 0, 0, 0x2fb36b);
      B.put(T.toy, CYL(0.35, 0.35, 0.6, 14), dx, 3.6, dz + 0.6, 0, 0, 0, 0xffd23f);
    }
    {
      const dz = 3.0;
      B.put(T.toy, RBOX(0.2, 7.0, 3.2, 0.06), hx - 0.05, 3.5, dz, 0, 0, 0, 0xffffff);
      B.put(T.toy, RBOX(0.18, 6.6, 2.8, 0.1), hx - 0.12, 3.35, dz, 0, 0, 0, 0x37a8f0);
      B.put(T.metal, SPH(0.15, 10, 8), hx - 0.26, 3.4, dz - 1.1, 0, 0, 0, 0xffd23f);
    }
    for (const z of [3.9, 4.4]) {
      B.put(T.metal, xf(CYL(0.06, 0.06, 0.9, 8), 0, 0, 0, 0, 0, PI / 2), 5.4, 0.22, z, 0, 0, 0, 0x888888);
      for (const s of [-1, 1])
        B.put(T.toy, xf(CYL(0.22, 0.22, 0.16, 12), 0, 0, 0, 0, 0, PI / 2), 5.4 + s * 0.4, 0.22, z, 0, 0, 0, 0xe8433a);
    }
    B.flush(g);
    const L1 = new THREE.PointLight(0xfff0d8, 10, 16, 1.2);
    L1.position.set(0, 7.5, 0);
    g.add(L1);
    const hipZ = -1.75,
      surf = 2.15;
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      setClock,
      clockFace: face,
      clockPos: V(nx, cy, cz + 0.32),
      // lying on the back: hip point on the blanket; head toward the pillow (-z), face up.
      // To lay a feet-origin R6 rig: obj.rotation.set(-PI/2, bedLie.ry, 0, 'YXZ'); obj.position.set(root.x, root.y, root.z)
      bedLie: {x: bx, y: surf, z: hipZ, ry: 0, head: '-z', rx: -PI / 2, rotOrder: 'YXZ', root: {x: bx, y: surf + 0.5, z: hipZ + 2}},
      floorSpot: spot(2.6, 0, 2.2, PI / 2), // on the rug, body along x (camera at +z sees the push-ups in profile)
      bed: {x: bx, z: bzc, width: bw, length: bl, top: surf},
      windowPos: V(4.0, 5.4, -hz)
    };
    return g;
  }

  // ================================================================ TREADMILL DESK
  function zoomTex() {
    return once('zoom', () =>
      cv(1280, 768, (c, w, h) => {
        c.fillStyle = '#16171b';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#24262c';
        c.fillRect(0, 0, w, 54);
        c.fillStyle = '#ff3b3b';
        c.beginPath();
        c.arc(30, 27, 10, 0, 7);
        c.fill();
        font(c, 28, 700, F.sans);
        c.fillStyle = '#fff';
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        c.fillText('REC   Q3 ALL-HANDS SYNC', 50, 28);
        c.textAlign = 'right';
        c.fillText('06:02 AM', w - 20, 28);
        const names = ['Chad (CEO)', 'Priya', 'Mike', 'Jen', 'Raj', 'Tom', 'Sara', 'Dev', 'You'];
        const bgs = ['#3a6fd8', '#8a5cf0', '#2fb36b', '#ff8c2a', '#e8433a', '#1fb5a8', '#f2578f', '#ffcc33', '#37a8f0'];
        const skins = ['#f6c89a', '#c98a5a', '#ffd9b3', '#8d5a3a', '#e8b080', '#f6c89a', '#ffd9b3', '#c98a5a', '#f6c89a'];
        const hairs = ['#3b2a20', '#111111', '#e0b040', '#4a2a1a', '#111111', '#a04a20', '#2a1a10', null, '#3b2a20'];
        const cw = (w - 40) / 3,
          ch = (h - 54 - 40) / 3;
        for (let i = 0; i < 9; i++) {
          const x = 10 + (i % 3) * (cw + 10),
            y = 64 + ((i / 3) | 0) * (ch + 10);
          const gr = c.createLinearGradient(x, y, x, y + ch);
          gr.addColorStop(0, bgs[i]);
          gr.addColorStop(1, '#1e2230');
          c.fillStyle = gr;
          rr(c, x, y, cw, ch, 14);
          c.fill();
          c.save();
          rr(c, x, y, cw, ch, 14);
          c.clip();
          blockFace(c, x + cw / 2, y + ch * 0.44, ch * 0.5, {
            skin: skins[i],
            hair: hairs[i],
            shirt: ['#ffffff', '#222', '#2f6fe0', '#e8433a', '#2fb36b', '#ffd23f', '#8a5cf0', '#ff8c2a', '#111'][i],
            smile: i !== 4,
            eyes: i === 6 ? 'closed' : 'open'
          });
          c.restore();
          c.fillStyle = 'rgba(0,0,0,.65)';
          font(c, 34, 700, F.sans);
          const tw = c.measureText(names[i]).width;
          rr(c, x + 10, y + ch - 52, tw + 56, 42, 8);
          c.fill();
          c.fillStyle = i === 3 ? '#ff4b4b' : '#ffffff';
          c.beginPath();
          c.roundRect(x + 22, y + ch - 42, 12, 20, 6);
          c.fill();
          c.fillStyle = '#fff';
          c.textAlign = 'left';
          c.fillText(names[i], x + 44, y + ch - 30);
          if (i === 0) {
            c.strokeStyle = '#2bff5e';
            c.lineWidth = 9;
            rr(c, x + 3, y + 3, cw - 6, ch - 6, 12);
            c.stroke();
          }
        }
      })
    );
  }
  function makeTreadmillDesk() {
    const g = new THREE.Group();
    g.name = 'treadmillDesk';
    const T = MAT(),
      B = new Bucket();
    const beltY = 0.62,
      bz0 = -2.0,
      bz1 = 3.5,
      bL = bz1 - bz0,
      bzc = (bz0 + bz1) / 2;
    // base frame + side rails (wide enough that a blocky R6's arms clear the handrails)
    B.put(T.toy, RBOX(3.3, 0.45, bL + 0.6, 0.1), 0, 0.3, bzc, 0, 0, 0, 0x2a2f3a);
    for (const s of [-1, 1]) B.put(T.toy, RBOX(0.45, 0.2, bL + 0.5, 0.06), s * 1.42, 0.58, bzc, 0, 0, 0, 0x1fb5a8);
    B.put(T.toy, RBOX(4.9, 0.95, 1.0, 0.25), 0, 0.5, bz0 - 0.55, 0, 0, 0, 0x1fb5a8);
    for (const s of [-1, 1]) B.put(T.toy, xf(CYL(0.18, 0.18, 0.3, 10), 0, 0, 0, 0, 0, PI / 2), s * 1.6, 0.2, bz1 + 0.2, 0, 0, 0, 0x111111);
    // uprights + console + handrails
    const ux = 2.2;
    for (const s of [-1, 1]) {
      B.put(T.metal, xf(CYL(0.1, 0.12, 3.0, 10), 0, 0, 0, -0.12, 0, 0), s * ux, 2.3, bz0 - 0.5, 0, 0, 0, 0xd8dde4);
      B.put(T.metal, xf(CYL(0.07, 0.07, 2.2, 10), 0, 0, 0, PI / 2, 0, 0), s * ux, 3.35, bz0 + 0.5, 0, 0, 0, 0xd8dde4);
      B.put(T.toy, RBOX(0.22, 0.22, 1.2, 0.1), s * ux, 3.35, bz0 + 1.0, 0, 0, 0, 0x222831);
    }
    B.put(T.metal, xf(CYL(0.07, 0.07, 2 * ux, 10), 0, 0, 0, 0, 0, PI / 2), 0, 3.35, bz0 - 0.5, 0, 0, 0, 0xd8dde4);
    B.put(T.toy, RBOX(2.6, 0.55, 0.8, 0.15), 0, 3.55, bz0 - 0.55, -0.5, 0, 0, 0x2a2f3a);
    // belt (scrolling texture)
    const beltC = cvs(256, 256),
      bc = beltC.getContext('2d');
    bc.fillStyle = '#1b1d22';
    bc.fillRect(0, 0, 256, 256);
    const br = rng(4);
    noise(bc, 256, 256, br, 1500, 0.12, 2);
    bc.fillStyle = '#3a3f4a';
    for (let i = 0; i < 4; i++) bc.fillRect(0, i * 64 + 28, 256, 8);
    bc.fillStyle = '#ffd23f';
    bc.fillRect(0, 0, 256, 3);
    const beltT = tex(beltC, true);
    beltT.repeat.set(1, bL / 2.2);
    mesh(xf(PLANE(2.4, bL), 0, 0, 0, -PI / 2), M(0xffffff, {map: beltT, roughness: 0.9}), g, 0, beltY, bzc, 0, false);
    B.put(T.toy, CYL(0.22, 0.22, 2.45, 14), 0, beltY - 0.22, bz1, 0, 0, PI / 2, 0x111111);
    // standing desk over the front of the treadmill
    const dY = 4.1,
      dz = -1.55;
    B.put(T.wood, RBOX(6.6, 0.18, 2.1, 0.06), 0, dY - 0.09, dz);
    B.put(T.toy, RBOX(6.62, 0.08, 2.12, 0.03), 0, dY - 0.2, dz, 0, 0, 0, 0xff7a59);
    for (const s of [-1, 1]) {
      B.put(T.toy, RBOX(0.35, dY - 0.3, 0.35, 0.08), s * 2.95, (dY - 0.3) / 2, dz, 0, 0, 0, 0xff7a59);
      B.put(T.toy, RBOX(0.45, 0.2, 1.9, 0.08), s * 2.95, 0.1, dz, 0, 0, 0, 0x2a2f3a);
      B.put(T.toy, RBOX(0.3, 0.12, 1.9, 0.05), s * 2.95, dY - 0.3, dz, 0, 0, 0, 0x2a2f3a);
    }
    // monitor
    const mY = dY + 2.0,
      mz = dz - 0.65;
    B.put(T.toy, RBOX(4.3, 2.65, 0.22, 0.08), 0, mY, mz, 0, 0, 0, 0x16181d);
    B.put(T.toy, RBOX(0.35, 1.2, 0.25, 0.06), 0, dY + 0.55, mz - 0.12, 0, 0, 0, 0x2a2f3a);
    B.put(T.toy, RBOX(1.3, 0.08, 0.8, 0.04), 0, dY + 0.04, mz, 0, 0, 0, 0x2a2f3a);
    mesh(PLANE(4.05, 2.43), basic(zoomTex(), {toneMapped: false}), g, 0, mY, mz + 0.115, 0, false);
    // keyboard, mug, sticky note
    B.put(T.toy, RBOX(2.0, 0.1, 0.65, 0.04), -0.2, dY + 0.05, dz + 0.5, 0, 0, 0, 0xf2f4f7);
    B.put(T.toy, RBOX(1.8, 0.04, 0.5, 0.02), -0.2, dY + 0.1, dz + 0.5, 0, 0, 0, 0xc9ced6);
    B.put(T.toy, RBOX(0.3, 0.1, 0.45, 0.1), 1.3, dY + 0.05, dz + 0.5, 0, 0, 0, 0xf2f4f7);
    B.put(T.toy, CYL(0.25, 0.22, 0.5, 16), -1.9, dY + 0.25, dz + 0.3, 0, 0, 0, 0x2f6fe0);
    B.put(T.toy, new THREE.TorusGeometry(0.14, 0.045, 8, 14), -2.16, dY + 0.25, dz + 0.3, 0, 0, PI / 2, 0x2f6fe0);
    B.put(T.soft, CYL(0.21, 0.21, 0.03, 16), -1.9, dY + 0.49, dz + 0.3, 0, 0, 0, 0x3a1e0a);
    B.flush(g);
    const update = (t, speed = 2.4) => {
      beltT.offset.y = (((t * speed) / bL) * beltT.repeat.y) % 1;
    };
    g.userData = {
      update,
      stand: spot(0, beltY, 0.55, PI),
      screenCenter: V(0, mY, mz + 0.12),
      beltTop: beltY,
      beltZ: [bz0, bz1],
      size: V(6.6, mY + 1.35, bL + 1.6)
    };
    return g;
  }

  // ================================================================ CRIB (+ tiny LinkedIn laptop)
  function linkedinTex() {
    return once('linkedin', () =>
      cv(960, 620, (c, w, h) => {
        c.fillStyle = '#f3f2ef';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, w, 64);
        c.fillStyle = '#0a66c2';
        rr(c, 16, 10, 44, 44, 8);
        c.fill();
        c.fillStyle = '#fff';
        font(c, 34, 900, F.sans);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('in', 38, 34);
        c.fillStyle = '#e8eef5';
        rr(c, 76, 14, 300, 36, 18);
        c.fill();
        c.fillStyle = '#5e6b78';
        font(c, 22, 600, F.sans);
        c.textAlign = 'left';
        c.fillText('Search jobs', 96, 33);
        c.fillStyle = '#ffffff';
        rr(c, 24, 80, w - 48, h - 100, 18);
        c.fill();
        const g = c.createLinearGradient(0, 80, w, 260);
        g.addColorStop(0, '#0a66c2');
        g.addColorStop(1, '#5aa9f0');
        c.fillStyle = g;
        rr(c, 24, 80, w - 48, 170, [18, 18, 0, 0]);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,.25)';
        font(c, 46, 900, F.black);
        c.textAlign = 'right';
        c.fillText('FUTURE UNICORN', w - 50, 170);
        const ax = 160,
          ay = 250,
          R = 105;
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(ax, ay, R + 12, 0, 7);
        c.fill();
        c.save();
        c.beginPath();
        c.arc(ax, ay, R, 0, 7);
        c.clip();
        c.fillStyle = '#bfe3ff';
        c.fillRect(ax - R, ay - R, 2 * R, 2 * R);
        blockFace(c, ax, ay - 2, 120, {skin: '#ffd9b3', hair: null, shirt: '#8fe3c4'});
        c.restore();
        c.lineWidth = 34;
        c.strokeStyle = '#2fa84f';
        c.beginPath();
        c.arc(ax, ay, R - 4, PI * 0.12, PI * 0.88);
        c.stroke();
        c.save();
        c.fillStyle = '#ffffff';
        font(c, 21, 900, F.sans);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        {
          const label = '#OPENTOWORK',
            Rt = R - 4;
          let tot = 0;
          for (const ch of label) tot += c.measureText(ch).width + 1;
          let a = PI / 2 + tot / 2 / Rt;
          for (const ch of label) {
            const cw2 = c.measureText(ch).width + 1;
            a -= cw2 / 2 / Rt;
            c.save();
            c.translate(ax, ay);
            c.rotate(a - PI / 2);
            c.fillText(ch, 0, Rt);
            c.restore();
            a -= cw2 / 2 / Rt;
          }
        }
        c.restore();
        c.textAlign = 'left';
        c.fillStyle = '#191919';
        font(c, 64, 800, F.sans);
        c.fillText('Baby Brother', 60, 410);
        c.fillStyle = '#333';
        font(c, 38, 500, F.sans);
        c.fillText('Seeking Series A | 0 yrs exp', 60, 465);
        c.fillStyle = '#666';
        font(c, 26, 500, F.sans);
        c.fillText('Crib, Huss Valley · 500+ connections', 60, 510);
        c.fillStyle = '#0a66c2';
        rr(c, 60, 538, 200, 52, 26);
        c.fill();
        c.fillStyle = '#fff';
        font(c, 28, 700, F.sans);
        c.textAlign = 'center';
        c.fillText('Connect', 160, 565);
        c.strokeStyle = '#0a66c2';
        c.lineWidth = 3;
        rr(c, 280, 538, 200, 52, 26);
        c.stroke();
        c.fillStyle = '#0a66c2';
        c.fillText('Message', 380, 565);
        c.fillStyle = '#e6f4ea';
        rr(c, 560, 290, 340, 120, 14);
        c.fill();
        c.textAlign = 'left';
        c.fillStyle = '#1d7a3a';
        font(c, 28, 800, F.sans);
        c.fillText('Open to work', 580, 330);
        c.fillStyle = '#333';
        font(c, 22, 500, F.sans);
        c.fillText('Founder, CEO, Nap Lead', 580, 370);
      })
    );
  }
  function makeCrib() {
    const g = new THREE.Group();
    g.name = 'crib';
    const T = MAT(),
      B = new Bucket();
    const L = 4.6,
      D = 2.7,
      mt = 1.75,
      hl = L / 2,
      hd = D / 2;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        B.put(T.toy, RBOX(0.32, sz < 0 ? 4.0 : 3.0, 0.32, 0.1), sx * hl, sz < 0 ? 2.0 : 1.5, sz * hd, 0, 0, 0, 0xffffff);
        B.put(T.toy, SPH(0.24, 12, 8), sx * hl, sz < 0 ? 4.08 : 3.08, sz * hd, 0, 0, 0, 0xffd23f);
      }
    B.put(T.toy, RBOX(L, 0.35, D, 0.1), 0, 1.1, 0, 0, 0, 0, 0xffffff);
    B.put(T.soft, RBOX(L - 0.3, 0.42, D - 0.3, 0.15), 0, 1.5, 0, 0, 0, 0, 0xbfe3ff);
    B.put(T.soft, RBOX(L - 0.3, 0.06, D - 0.3, 0.03), 0, mt - 0.02, 0, 0, 0, 0, 0xe4f3ff);
    const pas = [0x9be7c4, 0xffb3d1, 0xfff0a0, 0xb8d8ff];
    const rail = (z, top, ryy = 0, len = L) => {
      // slats + top rail along x (or z when ryy)
      const n = Math.round(len / 0.32);
      const P = new Piece();
      P.put(T.toy, RBOX(len, 0.2, 0.26, 0.08), 0, top, 0, 0, 0, 0, 0xffffff);
      P.put(T.toy, RBOX(len, 0.16, 0.2, 0.06), 0, 1.3, 0, 0, 0, 0, 0xffffff);
      for (let i = 1; i < n; i++)
        P.put(T.toy, CYL(0.06, 0.06, top - 1.3, 8), -len / 2 + (i * len) / n, (top + 1.3) / 2, 0, 0, 0, 0, pas[i % 4]);
      return P;
    };
    rail(0, 3.7).to(B, 0, 0, -hd);
    rail(0, 2.35).to(B, 0, 0, hd);
    for (const s of [-1, 1]) rail(0, 2.9, 0, D).to(B, s * hl, 0, 0, PI / 2);
    // mobile on the back-left post
    B.put(T.metal, CYL(0.05, 0.05, 2.1, 8), -hl, 5.0, -hd, 0, 0, 0, 0xffffff);
    B.put(T.metal, xf(CYL(0.04, 0.04, 1.4, 8), 0, 0, 0, 0, 0, PI / 2), -hl + 0.7, 6.0, -hd, 0, 0, 0, 0xffffff);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2,
        x = -hl + 1.4 + Math.cos(a) * 0.6,
        z = -hd + Math.sin(a) * 0.6;
      B.put(T.metal, CYL(0.015, 0.015, 0.7, 4), x, 5.65, z, 0, 0, 0, 0xffffff);
      B.put(T.toy, i % 2 ? SPH(0.18, 10, 8) : new THREE.OctahedronGeometry(0.22), x, 5.25, z, 0, a, 0, pas[i]);
    }
    B.put(T.metal, xf(CYL(0.04, 0.04, 1.3, 8), 0, 0, 0, PI / 2, 0, 0), -hl + 1.4, 6.0, -hd + 0.0, 0, 0, 0, 0xffffff);
    // ABC blocks under the laptop + a loose one
    const blkT = once('abcBlock', () =>
      cv(256, 256, (c, w, h) => {
        c.fillStyle = '#fff';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#2f6fe0';
        c.lineWidth = 18;
        c.strokeRect(9, 9, w - 18, h - 18);
        txt(c, 'A', w / 2, h / 2 + 8, 200, 180, {fill: '#e8433a', fam: F.round});
      })
    );
    const blkM = M(0xffffff, {map: blkT, roughness: 0.6});
    const lx = 0.75,
      lz = 0.2;
    for (const [x, z, ry] of [
      [lx - 0.3, lz, 0.1],
      [lx + 0.32, lz + 0.05, -0.08],
      [-1.7, 0.85, 0.6]
    ])
      B.put(blkM, RBOX(0.56, 0.56, 0.56, 0.05), x, mt + 0.28, z, 0, ry, 0);
    B.flush(g);
    const lap = new THREE.Group();
    lap.position.set(lx, mt + 0.56, lz);
    lap.rotation.y = -0.3;
    g.add(lap);
    const al = M(0xd5d8de, {roughness: 0.35, metalness: 0.4});
    mesh(RBOX(1.45, 0.06, 0.95, 0.03), al, lap, 0, 0.03, 0);
    mesh(RBOX(1.25, 0.01, 0.45, 0.01), M(0x2a2d32), lap, 0, 0.065, 0.12);
    const lid = new THREE.Group();
    lid.position.set(0, 0.06, -0.46);
    lid.rotation.x = -0.18;
    lap.add(lid);
    mesh(RBOX(1.45, 0.97, 0.04, 0.02), al, lid, 0, 0.485, 0);
    const scr = mesh(PLANE(1.36, 0.88), basic(linkedinTex(), {toneMapped: false}), lid, 0, 0.49, 0.022, 0, false);
    g.updateMatrixWorld(true);
    const sc = new THREE.Vector3(0, 0.49, 0.03);
    scr.parent.localToWorld(sc);
    g.worldToLocal(sc);
    g.userData = {babySpot: spot(-0.85, mt, -0.1, 0.35), screenCenter: sc, laptop: lap, mattressTop: mt, size: V(L + 0.3, 4.3, D + 0.3)};
    return g;
  }

  // ================================================================ COFFEE SHOP
  const grindSignTex = () =>
    once('grindSign', () =>
      cv(1600, 280, (c, w, h) => {
        c.fillStyle = '#1d4e89';
        rr(c, 0, 0, w, h, 60);
        c.fill();
        c.strokeStyle = '#ffd23f';
        c.lineWidth = 14;
        rr(c, 20, 20, w - 40, h - 40, 44);
        c.stroke();
        // cup icon
        const cx = 150,
          cy = 150;
        c.fillStyle = '#ffffff';
        rr(c, cx - 60, cy - 50, 120, 100, [6, 6, 40, 40]);
        c.fill();
        c.strokeStyle = '#fff';
        c.lineWidth = 16;
        c.beginPath();
        c.arc(cx + 66, cy - 6, 26, -PI / 2, PI / 2);
        c.stroke();
        c.strokeStyle = '#ffd23f';
        c.lineWidth = 8;
        for (const dx of [-25, 0, 25]) {
          c.beginPath();
          c.moveTo(cx + dx, cy - 70);
          c.quadraticCurveTo(cx + dx + 14, cy - 90, cx + dx, cy - 110);
          c.stroke();
        }
        txt(c, 'GRIND COFFEE', w / 2 + 90, h / 2 + 6, w - 380, 190, {fill: '#ffd23f', stroke: '#0a2347', lw: 14, ls: 6});
      })
    );
  const menuTex = () =>
    once('menu', () =>
      cv(1000, 560, (c, w, h) => {
        const r = rng(19);
        c.fillStyle = '#1f2b26';
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 30; i++) {
          c.fillStyle = `rgba(255,255,255,${r() * 0.04})`;
          c.beginPath();
          c.arc(r() * w, r() * h, 40 + r() * 120, 0, 7);
          c.fill();
        }
        txt(c, 'ESPRESSO', w / 2, 80, w - 80, 104, {fill: '#ffd23f', fam: F.chalk, weight: '700'});
        c.strokeStyle = 'rgba(255,255,255,.7)';
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(220, 145);
        c.lineTo(w - 220, 145);
        c.stroke();
        const rows = [
          ['1 SHOT', '$3', '#ffffff'],
          ['2 SHOT', '$5', '#ffffff'],
          ['IV DRIP', '$99', '#ff8ad8']
        ];
        rows.forEach(([a, b, col], i) => {
          const y = 230 + i * 112;
          txt(c, a, 70, y, 560, 86, {fill: col, fam: F.chalk, weight: '700', align: 'left'});
          txt(c, b, w - 70, y, 260, 86, {fill: '#7cff9a', fam: F.chalk, weight: '700', align: 'right'});
          c.fillStyle = 'rgba(255,255,255,.5)';
          for (let x = 470; x < w - 230; x += 26) {
            c.beginPath();
            c.arc(x, y + 20, 5, 0, 7);
            c.fill();
          }
        });
      })
    );
  const noChairsTex = () =>
    once('noChairs', () =>
      cv(1300, 240, (c, w, h) => {
        c.fillStyle = '#ffd23f';
        rr(c, 0, 0, w, h, 40);
        c.fill();
        c.strokeStyle = '#e8433a';
        c.lineWidth = 14;
        rr(c, 16, 16, w - 32, h - 32, 30);
        c.stroke();
        txt(c, 'NO CHAIRS. NO WAITING.', w / 2, h / 2 + 6, w - 90, 130, {fill: '#e8433a', stroke: '#ffffff', lw: 8});
      })
    );
  function makeCoffeeShop() {
    const g = new THREE.Group();
    g.name = 'coffeeShop';
    const W = 20,
      D = 14,
      H = 9,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket(),
      r = rng(23);
    if (PX) {
      const t = TEX.tiles('#ff9a5c', '#fff1dc', 'coffeeFloor').clone();
      t.repeat.set(2, 2);
      pfloor(g, W, D, 'checker', 4.8, {map: t, rough: 0.7});
    } /* keep the orange checker; PBR adds grout + sheen */ else
      floor(g, W, D, TEX.tiles('#ff9a5c', '#fff1dc', 'coffeeFloor'), 2.4, 0xffffff, 0.5);
    shell(B, W, D, H, {back: 0x1fa39a, left: 0xffcf4d, right: 0xffcf4d, base: 0xffffff});
    // subway-tile wainscot on the back wall
    B.put(T.toy, BOX(W, 3.6, 0.1), 0, 1.8, -hz + 0.05, 0, 0, 0, 0xfff8ec);
    for (let y = 0.5; y < 3.6; y += 0.45) B.put(T.toy, BOX(W, 0.05, 0.05), 0, y, -hz + 0.11, 0, 0, 0, 0xe6dccb);
    // signs
    B.put(T.toy, RBOX(11.0, 2.3, 0.12, 0.2), 1.9, 7.25, -hz + 0.06, 0, 0, 0, 0xffd23f);
    decal(g, 10.6, 1.86, signMat(grindSignTex(), 0.3), 1.9, 7.25, -hz + 0.14);
    poster(g, B, -6.3, 6.1, -hz, 0, 4.6, 2.6, menuTex(), 0xb8743a);
    // hanging sign (on chains from above)
    const hsx = 0,
      hsz = 2.2,
      hsy = 8.3;
    B.put(T.toy, RBOX(6.6, 1.45, 0.14, 0.1), hsx, hsy, hsz, 0, 0, 0, 0xe8433a);
    decal(g, 6.4, 1.2, signMat(noChairsTex(), 0.2), hsx, hsy, hsz + 0.075);
    for (const s of [-1, 1]) B.put(T.black, CYL(0.035, 0.035, H + 1.5 - hsy - 0.72, 6), hsx + s * 2.8, (H + 1.5 + hsy + 0.72) / 2, hsz);
    // front counter
    const cz = -2.6,
      cH = 3.3,
      cL = 16;
    B.put(T.toy, RBOX(cL, cH - 0.2, 1.6, 0.1), 0, (cH - 0.2) / 2, cz, 0, 0, 0, 0xff6b4a);
    for (let x = -cL / 2 + 0.8; x < cL / 2 - 0.5; x += 1.6)
      B.put(T.toy, RBOX(0.9, cH - 1.1, 0.08, 0.05), x + 0.4, (cH - 0.2) / 2 + 0.1, cz + 0.82, 0, 0, 0, 0xff8a6a);
    B.put(T.toy, RBOX(cL, 0.3, 0.1, 0.05), 0, 0.25, cz + 0.82, 0, 0, 0, 0x1fa39a);
    B.put(T.wood, RBOX(cL + 0.3, 0.22, 1.9, 0.06), 0, cH - 0.1, cz);
    // espresso machine (front faces the barista; logo plate faces customers)
    {
      const ex = 4.0,
        ez = cz - 0.15,
        y = cH;
      B.put(T.metal, RBOX(2.8, 1.6, 1.2, 0.12), ex, y + 0.8, ez, 0, 0, 0, 0xd9dee5);
      B.put(T.toy, RBOX(2.9, 0.3, 1.3, 0.1), ex, y + 1.7, ez, 0, 0, 0, 0xe8433a);
      B.put(T.toy, RBOX(2.4, 0.5, 0.08, 0.06), ex, y + 1.0, ez + 0.62, 0, 0, 0, 0xe8433a);
      for (const dx of [-0.7, 0.7]) {
        B.put(T.metal, CYL(0.13, 0.13, 0.35, 12), ex + dx, y + 0.5, ez - 0.65, 0, 0, 0, 0x333333);
        B.put(T.toy, xf(CYL(0.05, 0.05, 0.7, 8), 0, 0, 0, PI / 2, 0, 0), ex + dx, y + 0.35, ez - 1.0, 0, 0, 0, 0x222222);
      }
      for (let i = 0; i < 5; i++) B.put(T.toy, CYL(0.17, 0.14, 0.3, 14), ex - 0.9 + i * 0.45, y + 2.0, ez, 0, 0, 0, 0xffffff);
      B.put(T.metal, xf(CYL(0.04, 0.04, 0.8, 8), 0, 0, 0, 0.5, 0, 0), ex + 1.25, y + 0.9, ez - 0.7, 0, 0, 0, 0xcfd4da);
      B.put(T.metal, CYL(0.45, 0.38, 0.9, 14), ex - 1.85, y + 0.45, ez - 0.1, 0, 0, 0, 0x2a2f3a);
      B.put(T.toy, new THREE.ConeGeometry(0.42, 0.7, 14), ex - 1.85, y + 1.3, ez - 0.1, PI, 0, 0, 0x8a5530);
    }
    {
      const t = cv(512, 128, (c, w, h) => {
        c.fillStyle = '#e8433a';
        c.fillRect(0, 0, w, h);
        txt(c, 'GRIND', w / 2, h / 2 + 4, w - 40, 100, {fill: '#fff'});
      });
      decal(g, 2.3, 0.46, M(0xffffff, {map: t, roughness: 0.4}), 4.0, cH + 1.0, cz - 0.15 + 0.665);
    }
    // cups, register, tip jar, pastry case
    for (let i = 0; i < 4; i++)
      for (let k = 0; k <= (i % 2) + 2; k++)
        B.put(
          T.toy,
          CYL(0.24, 0.2, 0.36, 14),
          -3.6 + i * 0.55,
          cH + 0.2 + k * 0.3,
          cz + 0.3,
          0,
          0,
          0,
          [0xffffff, 0x1fa39a, 0xffffff, 0xffd23f][i]
        );
    B.put(T.toy, RBOX(1.1, 0.5, 0.9, 0.08), 0.7, cH + 0.25, cz - 0.1, 0, 0, 0, 0x2a2f3a);
    B.put(T.toy, RBOX(1.0, 0.7, 0.1, 0.05), 0.7, cH + 0.85, cz - 0.35, -0.3, 0, 0, 0x2a2f3a);
    B.put(T.glass, CYL(0.32, 0.32, 0.7, 16), 1.8, cH + 0.35, cz + 0.3);
    {
      const t = cv(256, 96, (c, w, h) => {
        c.fillStyle = '#fff';
        c.fillRect(0, 0, w, h);
        txt(c, 'TIPS', w / 2, h / 2 + 3, w - 20, 70, {fill: '#2fb36b'});
      });
      decal(g, 0.55, 0.2, M(0xffffff, {map: t}), 1.8, cH + 0.35, cz + 0.63);
      for (let i = 0; i < 4; i++)
        B.put(T.soft, BOX(0.3, 0.02, 0.15), 1.8 + (i - 1.5) * 0.1, cH + 0.05 + i * 0.06, cz + 0.3, 0, i, 0, 0x5cc96b);
    }
    {
      const px = -6.0;
      B.put(T.toy, RBOX(3.0, 0.2, 1.3, 0.05), px, cH + 0.1, cz, 0, 0, 0, 0xffffff);
      B.put(T.glass, BOX(3.0, 1.1, 1.3), px, cH + 0.75, cz);
      B.put(T.toy, RBOX(3.1, 0.12, 1.4, 0.05), px, cH + 1.35, cz, 0, 0, 0, 0xffffff);
      for (let i = 0; i < 5; i++) {
        B.put(T.toy, new THREE.TorusGeometry(0.2, 0.1, 8, 16), px - 1.1 + i * 0.55, cH + 0.3, cz + 0.2, PI / 2, 0, 0, 0xe0a060);
        B.put(
          T.toy,
          xf(new THREE.TorusGeometry(0.2, 0.07, 8, 16), 0, 0, 0, PI / 2, 0, 0, 1, 1, 0.6),
          px - 1.1 + i * 0.55,
          cH + 0.36,
          cz + 0.2,
          0,
          0,
          0,
          [0xff8ad8, 0x7a4a2a, 0xffd23f, 0xff8ad8, 0x8fe3c4][i]
        );
      }
      for (let i = 0; i < 4; i++)
        B.put(T.toy, xf(SPH(0.22, 10, 6), 0, 0, 0, 0, 0, 0, 1.6, 0.7, 1), px - 0.9 + i * 0.6, cH + 0.85, cz - 0.25, 0, 0.3, 0, 0xf0b050);
    }
    // back counter + shelves with coffee bags
    B.put(T.toy, RBOX(cL - 2, 3.0, 1.2, 0.08), 0, 1.5, -hz + 0.7, 0, 0, 0, 0x1f7f78);
    B.put(T.wood, RBOX(cL - 1.8, 0.18, 1.35, 0.05), 0, 3.08, -hz + 0.7);
    for (const y of [4.3, 5.3]) {
      B.put(T.wood, RBOX(6.4, 0.16, 0.8, 0.04), 4.6, y, -hz + 0.4);
      for (let i = 0; i < 7; i++)
        B.put(
          T.soft,
          RBOX(0.6, 0.55 + (i % 2) * 0.1, 0.45, 0.12),
          2.0 + i * 0.86,
          y + 0.37,
          -hz + 0.4,
          0,
          0,
          0,
          [0xe8433a, 0x2f6fe0, 0xffd23f, 0x2fb36b, 0xa66bff, 0xff8c2a, 0xff8ad8][(i + (y > 5 ? 3 : 0)) % 7]
        );
    }
    for (let i = 0; i < 3; i++) {
      B.put(T.metal, CYL(0.35, 0.35, 1.0, 14), -6 + i * 1.1, 3.67, -hz + 0.7, 0, 0, 0, 0xcfd4da);
      B.put(T.toy, new THREE.ConeGeometry(0.33, 0.5, 14), -6 + i * 1.1, 4.42, -hz + 0.7, PI, 0, 0, 0x2a2f3a);
    }
    // windows + door on the side walls, plants at the back corners
    addWindow(g, B, -hx, 4.8, 1.8, PI / 2, 5.0, 3.8, {frame: 0xffffff});
    addWindow(g, B, hx, 4.8, 2.6, -PI / 2, 4.0, 3.8, {frame: 0xffffff});
    {
      const P = new Piece();
      P.put(T.toy, RBOX(3.0, 7.3, 0.2, 0.06), 0, 3.65, 0.05, 0, 0, 0, 0xffffff);
      P.put(T.toy, RBOX(2.6, 7.0, 0.16, 0.1), 0, 3.5, 0.12, 0, 0, 0, 0x2f6fe0);
      P.put(T.metal, SPH(0.14, 10, 8), 1.0, 3.4, 0.25, 0, 0, 0, 0xffd23f);
      P.to(B, hx, 0, -3.6, -PI / 2);
    }
    plant(B, -hx + 1.0, -hz + 1.0 + 1.3, 1.1, 5, {pot: 0xffd23f});
    plant(B, hx - 1.0, -hz + 1.3, 1.1, 6, {pot: 0x2f6fe0});
    // wall sconces
    for (const x of [-hx, hx])
      for (const z of [-4.8]) {
        const s = Math.sign(x);
        B.put(T.toy, RBOX(0.2, 0.6, 0.4, 0.08), x - s * 0.1, 6.3, z, 0, 0, 0, 0xffd23f);
        B.put(T.bulb, SPH(0.25, 12, 8), x - s * 0.35, 6.6, z);
      }
    B.flush(g);
    const L1 = new THREE.PointLight(0xffe6c0, 14, 20, 1.2);
    L1.position.set(0, 7.5, 0);
    g.add(L1);
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      baristaSpot: spot(-0.9, 0, -4.45, 0),
      runLaneZ: 3.6,
      counter: {z: cz, top: cH, frontZ: cz + 0.8, x: [-cL / 2, cL / 2]},
      laneX: [-hx + 0.5, hx - 0.5]
    };
    return g;
  }

  // ================================================================ ESPRESSO CUP (≈0.5 across, 0.27 tall; origin = saucer bottom)
  function makeEspressoCup() {
    const g = new THREE.Group();
    g.name = 'espressoCup';
    const white = M(0xffffff, {roughness: 0.3});
    mesh(
      new THREE.LatheGeometry(
        [
          [0, 0],
          [0.2, 0],
          [0.25, 0.035],
          [0.25, 0.045],
          [0.2, 0.03],
          [0, 0.03]
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        24
      ),
      white,
      g
    );
    mesh(
      new THREE.LatheGeometry(
        [
          [0, 0.03],
          [0.085, 0.03],
          [0.12, 0.07],
          [0.14, 0.2],
          [0.145, 0.24],
          [0.13, 0.24],
          [0.122, 0.21],
          [0, 0.21]
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        24
      ),
      white,
      g
    );
    const coffee = mesh(
      new THREE.CircleGeometry(0.125, 24),
      M(0x4a2511, {
        roughness: 0.3,
        map: cv(64, 64, (c, w, h) => {
          const gr = c.createRadialGradient(32, 32, 4, 32, 32, 32);
          gr.addColorStop(0, '#5a2e12');
          gr.addColorStop(0.7, '#8a4a1e');
          gr.addColorStop(1, '#c78a4a');
          c.fillStyle = gr;
          c.fillRect(0, 0, w, h);
        })
      }),
      g,
      0,
      0.215,
      0,
      0,
      false
    );
    coffee.rotation.x = -PI / 2;
    mesh(new THREE.TorusGeometry(0.05, 0.016, 8, 14), white, g, 0.155, 0.14, 0).rotation.set(0, 0, 0);
    g.userData = {size: V(0.5, 0.26, 0.5), rimY: 0.24};
    return g;
  }

  // ================================================================ STATUE (Mr. Dale)
  const plaqueTex = () =>
    once('plaque', () =>
      cv(900, 560, (c, w, h) => {
        const gr = c.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, '#8a5a1e');
        gr.addColorStop(0.5, '#6b4214');
        gr.addColorStop(1, '#8a5a1e');
        c.fillStyle = gr;
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#e9c46a';
        c.lineWidth = 12;
        rr(c, 22, 22, w - 44, h - 44, 18);
        c.stroke();
        for (const [x, y] of [
          [50, 50],
          [w - 50, 50],
          [50, h - 50],
          [w - 50, h - 50]
        ]) {
          c.fillStyle = '#e9c46a';
          c.beginPath();
          c.arc(x, y, 10, 0, 7);
          c.fill();
        }
        const o = {fill: '#ffe39a', shadow: 'rgba(30,15,0,.8)', fam: F.serif, weight: '900'};
        txt(c, 'MR. DALE', w / 2, 140, w - 120, 150, o);
        txt(c, 'TOOK A LUNCH BREAK', w / 2, 300, w - 110, 74, o);
        txt(c, 'NEVER FORGET', w / 2, 430, w - 200, 86, o);
      })
    );
  const warnTex = () =>
    once('warn', () =>
      cv(640, 480, (c, w, h) => {
        c.fillStyle = '#ffd21f';
        rr(c, 0, 0, w, h, 34);
        c.fill();
        c.strokeStyle = '#111';
        c.lineWidth = 22;
        rr(c, 22, 22, w - 44, h - 44, 22);
        c.stroke();
        c.fillStyle = '#111';
        c.beginPath();
        c.moveTo(w / 2, 62);
        c.lineTo(w / 2 + 130, 290);
        c.lineTo(w / 2 - 130, 290);
        c.closePath();
        c.lineJoin = 'round';
        c.lineWidth = 20;
        c.strokeStyle = '#111';
        c.stroke();
        c.fill();
        c.fillStyle = '#ffd21f';
        rr(c, w / 2 - 13, 125, 26, 100, 10);
        c.fill();
        c.beginPath();
        c.arc(w / 2, 257, 15, 0, 7);
        c.fill();
        txt(c, 'WARNING', w / 2, 380, w - 90, 116, {fill: '#111'});
      })
    );
  // Seated blocky man eating a sandwich on a tall pedestal. Total ≈11 tall; pedestal 4.6 base; warning sign at x≈3.9.
  function makeStatue() {
    const g = new THREE.Group();
    g.name = 'statue';
    const B = new Bucket(),
      T = MAT();
    const stone = PX ? PXm('stone', 3, {tint: 0xe2e5ea, sat: 0, contrast: 0.7}) : M(0xe2e5ea, {map: TEX.stone(), roughness: 0.9});
    const fig = PX ? PXm('concrete', 4, {tint: 0xdfe2e7, sat: 0, contrast: 0.6}) : stone;
    let SM = stone; // PBR: figure in smooth cast stone, plinth in block stone
    const S = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => B.put(SM, geo, x, y, z, rx, ry, rz);
    S(RBOX(4.6, 0.5, 4.6, 0.08), 0, 0.25, 0);
    S(RBOX(4.0, 0.4, 4.0, 0.08), 0, 0.7, 0);
    S(RBOX(3.2, 4.0, 3.2, 0.1), 0, 2.9, 0);
    S(RBOX(3.8, 0.5, 3.8, 0.1), 0, 5.15, 0);
    S(RBOX(3.5, 0.2, 3.5, 0.06), 0, 1.05, 0);
    S(RBOX(3.5, 0.2, 3.5, 0.06), 0, 4.75, 0);
    const top = 5.4,
      seatTop = top + 2.0,
      bz = -0.75;
    S(RBOX(2.6, 2.0, 1.8, 0.1), 0, top + 1.0, bz);
    // figure
    SM = fig;
    S(RBOX(2, 2, 1, 0.06), 0, seatTop + 1.0, bz);
    S(RBOX(0.5, 0.9, 0.1, 0.03), 0, seatTop + 1.35, bz + 0.53);
    for (const s of [-1, 1]) {
      S(RBOX(0.98, 1, 2.1, 0.06), s * 0.5, seatTop + 0.5, bz + 0.55);
      S(RBOX(0.98, 1.95, 1, 0.06), s * 0.5, seatTop - 0.5, bz + 1.1);
      S(RBOX(1.0, 0.35, 1.25, 0.08), s * 0.5, seatTop - 1.45, bz + 1.22);
    }
    S(RBOX(1.0, 2, 1, 0.06), -1.5, seatTop + 1.0, bz + 0.05, -0.35, 0, 0);
    const head = V(0, seatTop + 2.0 + 0.68, bz);
    S(RBOX(1.38, 1.32, 1.32, 0.32, 3), head.x, head.y, head.z);
    S(RBOX(1.42, 0.35, 1.38, 0.15), 0, head.y + 0.55, bz - 0.03);
    for (const s of [-1, 1]) S(RBOX(0.14, 0.26, 0.08, 0.03), s * 0.27, head.y + 0.12, bz + 0.67);
    // right arm raised forward: shoulder → hand holding a triangle sandwich up near the mouth (face stays visible)
    const sh = V(1.5, seatTop + 1.75, bz),
      hand = V(1.3, head.y - 0.3, bz + 1.75),
      d = hand.clone().sub(sh).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), d);
    B.add(fig, xfq(RBOX(1.0, 2.0, 1.0, 0.06), sh.clone().addScaledVector(d, 0.78), q));
    const sw = hand
        .clone()
        .addScaledVector(d, 0.3)
        .add(V(-0.2, 0.2, 0)),
      sq = new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2 - 0.15, 0, 0.3));
    for (const [dz2, R, hh] of [
      [-0.26, 0.62, 0.26],
      [0, 0.68, 0.2],
      [0.26, 0.62, 0.26]
    ])
      B.add(fig, xfq(xf(CYL(R, R, hh, 3, false, PI), 0, dz2, 0), sw, sq));
    // plaque + flowers + warning sign
    B.put(T.metal, RBOX(2.7, 1.75, 0.1, 0.04), 0, 3.0, 1.62, 0, 0, 0, 0xa8742a);
    flowers(B, -1.4, 1.2, 2.05, 0.8, 0.5, 5, 31);
    flowers(B, 1.4, 1.2, 2.05, 0.8, 0.5, 5, 32);
    const wx = 3.9,
      wz = 1.1,
      wry = -0.25;
    B.put(T.metal, CYL(0.08, 0.08, 4.6, 10), wx, 2.3, wz - 0.24, 0, 0, 0, 0x9aa3ad);
    B.put(T.toy, CYL(0.3, 0.35, 0.2, 10), wx, 0.1, wz - 0.24, 0, 0, 0, 0x6a737d);
    B.put(T.toy, RBOX(2.25, 1.72, 0.08, 0.1), wx, 4.0, wz - 0.1, 0, wry, 0, 0x222222);
    B.flush(g);
    decal(
      g,
      2.55,
      1.6,
      M(0xffffff, {
        map: plaqueTex(),
        roughness: 0.4,
        metalness: 0.15,
        emissive: 0xffffff,
        emissiveMap: plaqueTex(),
        emissiveIntensity: 0.12
      }),
      0,
      3.0,
      1.675
    );
    const [ox, oz] = rot(wry, 0, 0.05);
    decal(g, 2.15, 1.62, signMat(warnTex(), 0.15), wx + ox, 4.0, wz - 0.1 + oz, wry);
    g.userData = {height: head.y + 0.9, plaqueCenter: V(0, 3.0, 1.68), warningCenter: V(wx, 4.0, wz - 0.05), size: V(4.6, 11.0, 4.6)};
    return g;
  }

  // ================================================================ SMOOTHIE (≈0.95 tall incl. straw; origin = cup bottom)
  function makeSmoothie() {
    const g = new THREE.Group();
    g.name = 'smoothie';
    const cupT = cv(256, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#ff9ac8');
      gr.addColorStop(1, '#ff5fa2');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffffff';
      rr(c, 60, 44, 136, 46, 23);
      c.fill();
      txt(c, 'GAINZ', 128, 68, 120, 34, {fill: '#ff3d8b'});
      c.fillStyle = 'rgba(255,255,255,.35)';
      c.fillRect(20, 0, 14, h);
    });
    mesh(CYL(0.2, 0.15, 0.55, 20), [M(0xffffff, {map: cupT, roughness: 0.35}), M(0xff6faa, {roughness: 0.4}), M(0xff6faa)], g, 0, 0.275, 0);
    mesh(CYL(0.215, 0.215, 0.04, 20), M(0xffffff, {roughness: 0.2}), g, 0, 0.56, 0);
    mesh(
      new THREE.SphereGeometry(0.205, 20, 10, 0, PI * 2, 0, PI / 2),
      M(0xffd6ea, {transparent: true, opacity: 0.55, roughness: 0.1}),
      g,
      0,
      0.575,
      0,
      0,
      false
    );
    mesh(xf(SPH(0.17, 14, 8), 0, 0, 0, 0, 0, 0, 1, 0.55, 1), M(0xff8cc0, {roughness: 0.7}), g, 0, 0.6, 0);
    const strT = cv(64, 256, (c, w, h) => {
      for (let i = 0; i < 16; i++) {
        c.fillStyle = i % 2 ? '#ffffff' : '#ff2f7d';
        c.beginPath();
        c.moveTo(0, i * 16);
        c.lineTo(w, i * 16 - 8);
        c.lineTo(w, i * 16 + 8);
        c.lineTo(0, i * 16 + 16);
        c.fill();
      }
    });
    const straw = mesh(CYL(0.025, 0.025, 0.45, 10), M(0xffffff, {map: strT, roughness: 0.4}), g, 0.04, 0.74, 0);
    straw.rotation.z = -0.22;
    g.userData = {height: 0.95, gripY: 0.3};
    return g;
  }

  // ================================================================ HACKATHON GYM
  function gymFloorTex(W, D, linesOnly = false) {
    // linesOnly: transparent court markings for the PBR floor
    return once(linesOnly ? 'gymLines' : 'gymFloor', () =>
      cv(2048, Math.round((2048 * D) / W), (c, w, h) => {
        const r = rng(88),
          ppu = w / W,
          cols = ['#eab774', '#e3ac68', '#efc184', '#e6b26e', '#dca462'];
        if (!linesOnly) {
          const bh = 0.5 * ppu;
          for (let y = 0; y < h; y += bh) {
            let x = -r() * 300;
            while (x < w) {
              const L = 150 + r() * 260;
              c.fillStyle = cols[(r() * cols.length) | 0];
              c.fillRect(x, y, L, bh);
              c.fillStyle = 'rgba(120,60,10,.25)';
              c.fillRect(x, y, 2, bh);
              x += L;
            }
            c.fillStyle = 'rgba(120,60,10,.18)';
            c.fillRect(0, y, w, 1.5);
          }
          noise(c, w, h, r, 6000, 0.035, 2);
        }
        const X = u => w / 2 + u * ppu,
          Y = v => h / 2 + v * ppu; // court units (x along W, v along D)
        const cw = 28,
          cd = 16;
        // painted keys
        c.fillStyle = 'rgba(47,111,224,.85)';
        for (const s of [-1, 1]) c.fillRect(s < 0 ? X(-cw / 2) : X(cw / 2 - 5.8), Y(-2.4), 5.8 * ppu, 4.8 * ppu);
        c.fillStyle = 'rgba(232,67,58,.85)';
        c.beginPath();
        c.arc(X(0), Y(0), 2.0 * ppu, 0, 7);
        c.fill();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 0.13 * ppu;
        c.strokeRect(X(-cw / 2), Y(-cd / 2), cw * ppu, cd * ppu);
        c.beginPath();
        c.moveTo(X(0), Y(-cd / 2));
        c.lineTo(X(0), Y(cd / 2));
        c.stroke();
        c.beginPath();
        c.arc(X(0), Y(0), 2.0 * ppu, 0, 7);
        c.stroke();
        for (const s of [-1, 1]) {
          c.strokeRect(s < 0 ? X(-cw / 2) : X(cw / 2 - 5.8), Y(-2.4), 5.8 * ppu, 4.8 * ppu);
          c.beginPath();
          c.arc(X(s * (cw / 2 - 5.8)), Y(0), 1.8 * ppu, 0, 7);
          c.stroke();
          c.beginPath();
          c.arc(X(s * (cw / 2 - 1.6)), Y(0), 7.0 * ppu, s < 0 ? -PI / 2 : PI / 2, s < 0 ? PI / 2 : PI * 1.5);
          c.stroke();
        }
        c.fillStyle = '#ffffff';
        font(c, 1.6 * ppu, 900, F.black);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('HV', X(0), Y(0.1));
      })
    );
  }
  const bannerTex = () =>
    once('hackBanner', () =>
      cv(3000, 240, (c, w, h) => {
        const gr = c.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, '#6a2cf0');
        gr.addColorStop(0.5, '#e83a8f');
        gr.addColorStop(1, '#ff8c2a');
        c.fillStyle = gr;
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#ffd23f';
        c.lineWidth = 10;
        c.strokeRect(14, 14, w - 28, h - 28);
        c.fillStyle = '#ffffff';
        for (const x of [40, w - 40])
          for (const y of [40, h - 40]) {
            c.beginPath();
            c.arc(x, y, 12, 0, 7);
            c.fill();
          }
        txt(c, 'HUSS VALLEY HACKATHON — 24 HRS', w / 2, h / 2 + 8, w - 160, 170, {fill: '#ffffff', stroke: '#2a0a5a', lw: 14, ls: 4});
      })
    );
  function bigScreenCanvas(c, w, h, mode) {
    if (mode === 'gobed') {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#0b1438');
      gr.addColorStop(1, '#14204f');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
      const r = rng(5);
      for (let i = 0; i < 70; i++) {
        c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`;
        c.beginPath();
        c.arc(r() * w, r() * h * 0.55, 1.5 + r() * 3, 0, 7);
        c.fill();
      }
      c.fillStyle = 'rgba(255,255,255,.75)';
      font(c, 34, 700, F.sans);
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText('9:41', 40, 40);
      c.textAlign = 'right';
      c.fillText('▮▮▮  100%', w - 40, 40);
      const mx = w / 2,
        my = 230;
      c.fillStyle = '#ffe48a';
      c.shadowColor = 'rgba(255,228,138,.8)';
      c.shadowBlur = 50;
      c.beginPath();
      c.arc(mx, my, 120, 0, 7);
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#0f1a45';
      c.beginPath();
      c.arc(mx + 62, my - 46, 112, 0, 7);
      c.fill();
      for (const [x, y, s] of [
        [mx + 190, 140, 22],
        [mx - 210, 200, 16],
        [mx + 240, 300, 12]
      ]) {
        starPath(c, x, y, s);
        c.fillStyle = '#ffe48a';
        c.fill();
      }
      const bw = 1150,
        bh = 300,
        bx = (w - bw) / 2,
        by = 470;
      c.shadowColor = 'rgba(80,140,255,.7)';
      c.shadowBlur = 60;
      c.fillStyle = '#4c7dff';
      rr(c, bx, by, bw, bh, bh / 2);
      c.fill();
      c.shadowBlur = 0;
      const g2 = c.createLinearGradient(0, by, 0, by + bh);
      g2.addColorStop(0, 'rgba(255,255,255,.25)');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g2;
      rr(c, bx + 10, by + 8, bw - 20, bh * 0.5, bh / 2);
      c.fill();
      txt(c, 'GO TO BED', w / 2, by + bh / 2 + 10, bw - 140, 200, {fill: '#ffffff'});
    } else if (mode === 'winner') {
      const gr = c.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w * 0.7);
      gr.addColorStop(0, '#ffe066');
      gr.addColorStop(1, '#ff7a1a');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 0.25;
      c.fillStyle = '#fff';
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * PI * 2;
        c.beginPath();
        c.moveTo(w / 2, h / 2);
        c.lineTo(w / 2 + Math.cos(a) * w, h / 2 + Math.sin(a) * w);
        c.lineTo(w / 2 + Math.cos(a + 0.1) * w, h / 2 + Math.sin(a + 0.1) * w);
        c.fill();
      }
      c.globalAlpha = 1;
      const r = rng(12),
        cols = ['#e8433a', '#2f6fe0', '#2fb36b', '#a66bff', '#ff4fa0', '#1fb5a8', '#ffffff'];
      for (let i = 0; i < 260; i++) {
        c.save();
        c.translate(r() * w, r() * h);
        c.rotate(r() * 6);
        c.fillStyle = cols[(r() * cols.length) | 0];
        c.fillRect(-14, -7, 28, 14);
        c.restore();
      }
      txt(c, 'WINNER', w / 2, h / 2 - 10, w - 200, 380, {fill: '#ffffff', stroke: '#b3360a', lw: 30, shadow: 'rgba(120,30,0,.5)'});
      starPath(c, w / 2, 130, 70);
      c.fillStyle = '#fff3a0';
      c.fill();
      c.lineWidth = 8;
      c.strokeStyle = '#b3360a';
      c.stroke();
      txt(c, 'HUSS VALLEY HACKATHON', w / 2, h - 110, w - 400, 80, {fill: '#ffffff', stroke: '#b3360a', lw: 12});
    } else {
      // logo
      const gr = c.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#3a12a8');
      gr.addColorStop(1, '#c2187a');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,.08)';
      c.lineWidth = 2;
      for (let x = 0; x < w; x += 60) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, h);
        c.stroke();
      }
      for (let y = 0; y < h; y += 60) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
      const cx = w / 2,
        cy = 330,
        R = 210;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = PI / 6 + (i * PI) / 3;
        c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      }
      c.closePath();
      c.fillStyle = '#ffd23f';
      c.fill();
      c.lineWidth = 16;
      c.strokeStyle = '#fff';
      c.stroke();
      txt(c, '</>', cx, cy + 10, 340, 190, {fill: '#3a12a8'});
      txt(c, 'HUSS VALLEY', w / 2, 640, w - 300, 150, {fill: '#ffffff', stroke: '#1a0650', lw: 12});
      txt(c, 'HACKATHON · 24 HRS', w / 2, 790, w - 400, 96, {fill: '#ffd23f', stroke: '#1a0650', lw: 10});
    }
  }
  function codeTex(k) {
    return once('code' + k, () =>
      cv(512, 320, (c, w, h) => {
        const r = rng(100 + k);
        c.fillStyle = ['#1e1f2b', '#0d1117', '#16213e', '#1b1b2f'][k];
        c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(255,255,255,.1)';
        c.fillRect(0, 0, w, 26);
        for (let d = 0; d < 3; d++) {
          c.fillStyle = ['#ff5f57', '#febc2e', '#28c840'][d];
          c.beginPath();
          c.arc(16 + d * 18, 13, 6, 0, 7);
          c.fill();
        }
        const cols = ['#c792ea', '#82aaff', '#c3e88d', '#f78c6c', '#89ddff', '#ffcb6b', '#ff5370'];
        for (let l = 0; l < 13; l++) {
          c.fillStyle = 'rgba(255,255,255,.25)';
          c.fillRect(8, 40 + l * 21, 18, 9);
          let x = 38 + ((l * 7 + k) % 4) * 22;
          const n = 1 + ((r() * 5) | 0);
          for (let t = 0; t < n && x < w - 30; t++) {
            const wd = 20 + r() * 80;
            c.fillStyle = cols[(r() * cols.length) | 0];
            rr(c, x, 38 + l * 21, wd, 12, 5);
            c.fill();
            x += wd + 10;
          }
        }
      })
    );
  }
  function laptopTextCanvas(text) {
    return cv(512, 320, (c, w, h) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#e9edf3';
      c.fillRect(0, 0, w, 26);
      for (let d = 0; d < 3; d++) {
        c.fillStyle = ['#ff5f57', '#febc2e', '#28c840'][d];
        c.beginPath();
        c.arc(16 + d * 18, 13, 6, 0, 7);
        c.fill();
      }
      c.fillStyle = '#111';
      font(c, 64, 700, F.mono);
      c.textAlign = 'left';
      c.textBaseline = 'top';
      const cw = c.measureText('j').width,
        per = Math.max(1, Math.floor((w - 30) / cw));
      const s = String(text),
        lines = [];
      for (const para of s.split('\n')) for (let i = 0; i < Math.max(1, para.length); i += per) lines.push(para.slice(i, i + per));
      lines.slice(0, 4).forEach((ln, i) => c.fillText(ln, 16, 40 + i * 70));
    });
  }
  function makeHackathonGym() {
    const g = new THREE.Group();
    g.name = 'hackathonGym';
    const W = 34,
      D = 24,
      H = 14,
      hx = W / 2,
      hz = D / 2,
      T = MAT(),
      B = new Bucket(),
      r = rng(55);
    if (PX) {
      pfloor(g, W, D, 'gym_floor', 5, {tint: 0xe8b574, sat: 0.5, contrast: 0.8, rough: 0.55});
      mesh(
        xf(PLANE(W, D), 0, 0, 0, -PI / 2),
        M(0xffffff, {
          map: gymFloorTex(W, D, true),
          transparent: true,
          roughness: 0.35,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        }),
        g,
        0,
        0.005,
        0,
        0,
        false
      );
    } else mesh(xf(PLANE(W, D), 0, 0, 0, -PI / 2), M(0xffffff, {map: gymFloorTex(W, D), roughness: 0.35}), g, 0, 0, 0, 0, false);
    const blockT = once('gymBlocks', () =>
      cv(
        512,
        512,
        (c, w, h) => {
          const rr2 = rng(51);
          c.fillStyle = '#e9e4d6';
          c.fillRect(0, 0, w, h);
          for (let j = 0; j < 8; j++)
            for (let i = -1; i < 5; i++) {
              const x = i * 128 + (j % 2 ? 64 : 0),
                y = j * 64,
                t = 0.96 + rr2() * 0.06;
              c.fillStyle = `rgb(${(250 * t) | 0},${(246 * t) | 0},${(232 * t) | 0})`;
              rr(c, x + 3, y + 3, 122, 58, 6);
              c.fill();
            }
        },
        true
      )
    );
    const wallM = PX
      ? PX('painted_brick', {tint: 0xf3eedf, sat: 0, contrast: 0.6, normalScale: 0.7})
      : M(0xffffff, {map: blockT, roughness: 0.9});
    wallM.userData.noCast = true;
    if (PX) wallM.userData.wuv = 3.5;
    B.put(wallM, scaleUV(BOX(W + 0.8, H, 0.4), (W + 0.8) / 8, H / 8), 0, H / 2, -hz - 0.2);
    for (const s of [-1, 1]) B.put(wallM, scaleUV(BOX(0.4, H, D), D / 8, H / 8), s * (hx + 0.2), H / 2, 0);
    // school-colour stripe + baseboard + caps
    B.put(T.toy, BOX(W, 3.2, 0.1), 0, 1.6, -hz + 0.05, 0, 0, 0, 0x2a62d6);
    B.put(T.toy, BOX(W, 0.35, 0.12), 0, 3.35, -hz + 0.06, 0, 0, 0, 0xffd23f);
    for (const s of [-1, 1]) {
      B.put(T.toy, BOX(0.1, 3.2, D), s * (hx - 0.05), 1.6, 0, 0, 0, 0, 0x2a62d6);
      B.put(T.toy, BOX(0.12, 0.35, D), s * (hx - 0.06), 3.35, 0, 0, 0, 0, 0xffd23f);
    }
    B.put(T.toy, BOX(W + 0.9, 0.2, 0.5), 0, H + 0.1, -hz - 0.2, 0, 0, 0, 0xffffff);
    for (const s of [-1, 1]) {
      B.put(T.toy, BOX(0.5, 0.2, D), s * (hx + 0.2), H + 0.1, 0, 0, 0, 0, 0xffffff);
      B.put(T.toy, BOX(0.5, H, 0.2), s * (hx + 0.2), H / 2, hz - 0.1, 0, 0, 0, 0xffffff);
    }
    // clerestory windows (high on side walls)
    for (const s of [-1, 1]) for (const z of [-7, 0, 7]) addWindow(g, B, s * hx, 11.6, z, (-s * PI) / 2, 4.6, 2.4, {sill: false});
    // banner + giant screen + stage
    const scrW = 14,
      scrH = 7.875,
      scrY = 7.55,
      scrZ = -hz + 0.12;
    decal(g, 28, 2.24, signMat(bannerTex(), 0.3), 0, 12.65, -hz + 0.06);
    B.put(T.toy, RBOX(scrW + 0.6, scrH + 0.6, 0.25, 0.12), 0, scrY, -hz + 0.02, 0, 0, 0, 0x14161c);
    const scrC = cvs(1600, 900),
      scrT = tex(scrC),
      scrMat = basic(scrT, {toneMapped: false});
    mesh(PLANE(scrW, scrH), scrMat, g, 0, scrY, scrZ + 0.04, 0, false);
    const setScreen = mode => {
      bigScreenCanvas(scrC.getContext('2d'), 1600, 900, mode);
      scrT.needsUpdate = true;
      g.userData.screenMode = mode;
    };
    const stZ0 = -hz,
      stZ1 = -7.4,
      stH = 1.0;
    B.put(T.toy, RBOX(17, stH, stZ1 - stZ0, 0.08), 0, stH / 2, (stZ0 + stZ1) / 2, 0, 0, 0, 0x2a2f45);
    B.put(T.toy, RBOX(17.1, 0.12, stZ1 - stZ0 + 0.1, 0.04), 0, stH, (stZ0 + stZ1) / 2, 0, 0, 0, 0x5a3cc8);
    for (const s of [-1, 1])
      for (let k = 0; k < 2; k++)
        B.put(
          T.toy,
          RBOX(2.2, (stH * (k + 1)) / 3, 0.7, 0.05),
          s * 7.2,
          (stH * (k + 1)) / 6,
          stZ1 + 0.35 + (1 - k) * 0.7,
          0,
          0,
          0,
          0x5a3cc8
        );
    B.put(T.toy, RBOX(1.8, 3.4, 1.2, 0.1), -5.6, stH + 1.7, -9.6, 0, 0.25, 0, 0x5a3cc8);
    B.put(T.toy, RBOX(2.0, 0.14, 1.4, 0.05), -5.6, stH + 3.45, -9.6, -0.25, 0.25, 0, 0xffd23f);
    // scoreboard clock (back wall, right)
    const sbX = 12.2,
      sbY = 8.6;
    B.put(T.toy, RBOX(7.0, 3.6, 0.5, 0.15), sbX, sbY, -hz + 0.25, 0, 0, 0, 0x16181d);
    B.put(T.toy, RBOX(7.2, 0.4, 0.6, 0.1), sbX, sbY + 1.95, -hz + 0.3, 0, 0, 0, 0xe8433a);
    const clkC = cvs(800, 400),
      clkT = tex(clkC),
      clkMat = basic(clkT, {toneMapped: false});
    mesh(PLANE(6.6, 3.3), clkMat, g, sbX, sbY, -hz + 0.51, 0, false);
    const setClock = s => {
      const c = clkC.getContext('2d');
      c.fillStyle = '#050505';
      c.fillRect(0, 0, 800, 400);
      c.fillStyle = '#ffb000';
      font(c, 50, 900, F.sans);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('HACK CLOCK', 400, 52);
      c.shadowColor = 'rgba(255,60,30,.9)';
      c.shadowBlur = 24;
      txt(c, String(s), 400, 240, 740, 220, {fill: '#ff3b1f', fam: F.mono, weight: '700'});
      c.shadowBlur = 0;
      clkT.needsUpdate = true;
    };
    // basketball hoop on the right wall (facing -x)
    {
      const P = new Piece(),
        hy = 9.6;
      P.put(T.toy, RBOX(6.0, 3.6, 0.2, 0.1), 0, hy + 1.6, 1.6, 0, 0, 0, 0xffffff);
      P.put(T.toy, RBOX(2.2, 1.5, 0.05, 0.02), 0, hy + 1.0, 1.72, 0, 0, 0, 0xe8433a);
      P.put(T.toy, RBOX(1.9, 1.2, 0.07, 0.02), 0, hy + 1.0, 1.73, 0, 0, 0, 0xffffff);
      P.put(T.metal, RBOX(0.3, 0.3, 1.5, 0.05), 0, hy + 1.6, 0.75, 0, 0, 0, 0x5a6270);
      P.put(T.metal, new THREE.TorusGeometry(0.8, 0.06, 8, 24), 0, hy, 2.55, PI / 2, 0, 0, 0xff6a1a);
      P.put(T.soft, CYL(0.78, 0.5, 1.2, 12, true), 0, hy - 0.6, 2.55, 0, 0, 0, 0xffffff);
      P.put(T.soft, RBOX(7.0, 3.2, 0.4, 0.2), 0, 1.6, 0.2, 0, 0, 0, 0x2a62d6);
      P.to(B, hx, 0, 0, -PI / 2);
    }
    // bleachers along the left wall, facing +x
    for (let k = 0; k < 5; k++) {
      const x = -hx + 0.9 + (4 - k) * 1.35,
        y = 0.55 + k * 0.9;
      B.put(T.toy, RBOX(1.4, y, 13, 0.05), x, y / 2, 3.6, 0, 0, 0, 0xc9ced6);
      B.put(T.toy, RBOX(1.2, 0.22, 13.2, 0.08), x - 0.05, y + 0.11, 3.6, 0, 0, 0, [0x2a62d6, 0xffd23f][k % 2]);
    }
    for (const z of [10.2]) B.put(T.metal, xf(CYL(0.06, 0.06, 7.4, 8), 0, 0, 0, 0, 0, -0.6), -hx + 4.4, 3.8, z, 0, 0, 0, 0xb9bec5);
    // energy-drink can pyramid (back-left corner, ≥ 6.6 tall)
    {
      const cr = 0.22,
        ch = 0.62,
        rows = 11,
        px = -12.8,
        pz = -9.6,
        cols = ['#7cff4f', '#ff3d8b', '#2fd0ff', '#ff8c2a'];
      const canMats = cols.map((col, i) =>
        once('can' + i, () => [
          M(0xffffff, {
            map: cv(256, 128, (c, w, h) => {
              c.fillStyle = col;
              c.fillRect(0, 0, w, h);
              c.fillStyle = '#111';
              c.fillRect(0, 0, w, 14);
              c.fillRect(0, h - 14, w, 14);
              c.save();
              c.translate(w / 2, h / 2 + 2);
              c.scale(0.5, 1);
              txt(c, 'GRND', 0, 0, 230, 80, {fill: '#111', stroke: '#fff', lw: 8});
              c.restore();
            }),
            roughness: 0.35,
            metalness: 0.2
          }),
          M(0xd8dde4, {roughness: 0.3, metalness: 0.6}),
          M(0xd8dde4, {roughness: 0.3, metalness: 0.6})
        ])
      );
      const can = CYL(cr, cr, ch, 16, false, PI);
      const lists = [[], [], [], []];
      for (let layer = 0; layer < 2; layer++)
        for (let j = 0; j < rows - layer; j++) {
          const n = rows - layer - j;
          for (let i = 0; i < n; i++)
            lists[(i + j * 2 + layer) % 4].push([
              px + (i - (n - 1) / 2) * (2 * cr + 0.015),
              ch / 2 + j * (ch + 0.005),
              pz - layer * (2 * cr)
            ]);
        }
      lists.forEach((L, k) => {
        const im = new THREE.InstancedMesh(can, canMats[k], L.length);
        const m4 = new THREE.Matrix4();
        L.forEach(([x, y, z], i) => im.setMatrixAt(i, m4.makeTranslation(x, y, z)));
        im.castShadow = true;
        im.receiveShadow = true;
        im.computeBoundingSphere();
        g.add(im);
      });
      B.put(T.toy, RBOX(5.6, 0.1, 1.4, 0.03), px, 0.05, pz - 0.2, 0, 0, 0, 0x14161c);
    }
    // judges' table (front-left of stage) — judges face -z, toward the stage
    const chair = col => {
      const P = new Piece(); // folding chair, seat top 1.9, faces +z (rotate PI to face -z)
      P.put(T.toy, RBOX(1.5, 0.18, 1.4, 0.06), 0, 1.81, 0, 0, 0, 0, col);
      P.put(T.toy, RBOX(1.5, 1.1, 0.16, 0.06), 0, 2.95, -0.68, -0.08, 0, 0, col);
      for (const sx of [-1, 1]) {
        P.put(T.metal, BOX(0.08, 1.8, 0.08), sx * 0.65, 0.9, 0.55, 0.12, 0, 0, 0x9aa3ad);
        P.put(T.metal, BOX(0.08, 3.4, 0.08), sx * 0.65, 1.7, -0.6, -0.04, 0, 0, 0x9aa3ad);
      }
      return P;
    };
    const table = (len, top = 0xf4f6fa, skirt = null) => {
      const P = new Piece();
      P.put(T.toy, RBOX(len, 0.2, 2.4, 0.06), 0, 2.9, 0, 0, 0, 0, top);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) P.put(T.metal, BOX(0.12, 2.8, 0.12), sx * (len / 2 - 0.4), 1.4, sz * 0.95, 0, 0, 0, 0x9aa3ad);
      if (skirt != null) P.put(T.soft, BOX(len, 2.2, 0.06), 0, 1.75, -1.18, 0, 0, 0, skirt);
      return P;
    };
    const jx = -8.2,
      jz = -4.6;
    table(7, 0xffffff, 0xe8433a).to(B, jx, 0, jz);
    {
      const t = cv(1024, 256, (c, w, h) => {
        c.fillStyle = '#e8433a';
        c.fillRect(0, 0, w, h);
        txt(c, 'JUDGES', w / 2, h / 2 + 6, w - 80, 190, {fill: '#ffffff', ls: 10});
      });
      decal(g, 5.6, 1.4, M(0xffffff, {map: t, roughness: 0.8}), jx, 1.9, jz - 1.22, PI);
    }
    const judges = [];
    for (let i = 0; i < 3; i++) {
      const x = jx - 2.3 + i * 2.3,
        z = jz + 1.9;
      chair(0xe8433a).to(B, x, 0, z, PI);
      judges.push(spot(x, 1.9, z, PI));
      B.put(T.soft, BOX(0.9, 0.02, 1.2), x, 3.01, jz + 0.2, 0, 0, 0, 0xffffff);
      B.put(T.toy, CYL(0.12, 0.12, 0.5, 10), x + 0.7, 3.25, jz, 0, 0, 0, 0x7cff4f);
    }
    // three rows of hacker tables (right of centre), chairs on +z side facing the laptops (-z)
    const seats = [],
      laptops = [],
      tx = 3.2,
      tLen = 14.4,
      rowsZ = [-1.6, 3.6, 8.8];
    rowsZ.forEach((z, ri) => {
      table(tLen, 0xf4f6fa, [0x2a62d6, 0x8a5cf0, 0x1fa39a][ri]).to(B, tx, 0, z);
      B.put(T.toy, RBOX(tLen - 0.4, 0.12, 0.3, 0.04), tx, 3.06, z - 0.95, 0, 0, 0, 0x2a2f3a);
      for (let i = 0; i < 5; i++) {
        const x = tx - tLen / 2 + 1.44 + i * 2.88,
          sz = z + 1.85;
        chair([0xff8c2a, 0x2fb36b, 0x37a8f0, 0xff4f6d, 0xffd23f][(i + ri) % 5]).to(B, x, 0, sz, PI);
        seats.push(spot(x, 1.9, sz, PI));
        const lap = new THREE.Group();
        lap.position.set(x, 3.0, z + 0.15);
        g.add(lap);
        const al = once('lapAl', () => M(0xc9ccd2, {roughness: 0.35, metalness: 0.4}));
        mesh(RBOX(1.7, 0.07, 1.15, 0.03), al, lap, 0, 0.035, 0);
        const lid = new THREE.Group();
        lid.position.set(0, 0.07, -0.56);
        lid.rotation.x = -0.2;
        lap.add(lid);
        mesh(RBOX(1.7, 1.12, 0.05, 0.03), al, lid, 0, 0.56, 0);
        const def = once('codeMat' + ((i + ri * 2) % 4), () => lit(codeTex((i + ri * 2) % 4), 1.0));
        const scr = mesh(PLANE(1.58, 0.99), def, lid, 0, 0.57, 0.03, 0, false);
        laptops.push({group: lap, screen: scr, def});
        // a can + snack on the table
        if ((i + ri) % 2 === 0)
          B.put(T.toy, CYL(0.13, 0.13, 0.4, 12), x + 1.05, 3.2, z + 0.5, 0, 0, 0, [0x7cff4f, 0xff3d8b, 0x2fd0ff][(i + ri) % 3]);
      }
      // pizza boxes
      B.put(T.soft, RBOX(1.3, 0.14, 1.3, 0.03), tx + tLen / 2 - 0.5, 3.08, z - 0.6, 0, 0.2, 0, 0xffffff);
      B.put(T.soft, RBOX(1.3, 0.14, 1.3, 0.03), tx + tLen / 2 - 0.5, 3.23, z - 0.6, 0, -0.1, 0, 0xfff3d6);
    });
    // EXIT doors (right wall, back) + exit sign
    {
      const P = new Piece();
      P.put(T.toy, RBOX(4.6, 7.4, 0.2, 0.06), 0, 3.7, 0.05, 0, 0, 0, 0xffffff);
      for (const s of [-1, 1]) {
        P.put(T.toy, RBOX(2.05, 7.0, 0.16, 0.06), s * 1.06, 3.5, 0.14, 0, 0, 0, 0x2a62d6);
        P.put(T.metal, BOX(1.6, 0.14, 0.14), s * 1.06, 3.4, 0.3, 0, 0, 0, 0xd8dde4);
      }
      P.put(T.toy, RBOX(1.8, 0.7, 0.2, 0.05), 0, 8.0, 0.15, 0, 0, 0, 0xe8433a);
      P.to(B, hx, 0, -8.6, -PI / 2);
      const t = cv(256, 96, (c, w, h) => {
        c.fillStyle = '#e8433a';
        c.fillRect(0, 0, w, h);
        txt(c, 'EXIT', w / 2, h / 2 + 4, w - 30, 74, {fill: '#fff'});
      });
      decal(g, 1.6, 0.58, lit(t, 0.8), hx - 0.26, 8.0, -8.6, -PI / 2);
    }
    B.flush(g);
    const L1 = new THREE.PointLight(0xfff2dc, 30, 34, 1.1);
    L1.position.set(0, 11, 0);
    g.add(L1);
    const setLaptopText = (i, text) => {
      const L = laptops[i];
      if (!L) return;
      if (text == null) {
        L.screen.material = L.def;
        return;
      }
      const key = 'lt:' + text;
      L.screen.material = once(key, () => lit(laptopTextCanvas(text), 0.9));
    };
    setScreen('logo');
    setClock('HOUR 12');
    g.userData = {
      size: V(W, H, D),
      open: '+z',
      seats,
      judges,
      laptops,
      setLaptopText,
      setScreen,
      setClock,
      stageSpot: spot(0, stH, -8.4, 0),
      stageTop: stH,
      wallSpot: spot(hx - 1.2, 0, 8.6, PI / 2), // facing the bare right wall (+x)
      sleepSpot: {x: -6.4, y: 0, z: 8.6}, // floor beside the left end of the front table (bag along z)
      screenCenter: V(0, scrY, scrZ + 0.04),
      canPyramid: V(-12.8, 0, -9.6)
    };
    return g;
  }

  // ================================================================ SLEEPING BAG (≈1.4 x 0.6 x 2.6; along z, opening + pillow at +z)
  function makeSleepingBag() {
    const g = new THREE.Group();
    g.name = 'sleepingBag';
    const T = MAT(),
      B = new Bucket();
    const outer = 0xff6a1a,
      lining = 0x2fd0ff,
      Lz = 2.4;
    B.put(T.soft, RBOX(1.4, 0.22, Lz, 0.1), 0, 0.11, 0, 0, 0, 0, outer);
    const n = 6,
      z0 = -Lz / 2 + 0.05,
      z1 = 0.45,
      step = (z1 - z0) / n;
    for (let i = 0; i < n; i++)
      B.put(T.soft, RBOX(1.36, 0.4, step + 0.06, 0.18, 3), 0, 0.3, z0 + step * (i + 0.5), 0, 0, 0, i % 2 ? outer : 0xff7f30);
    B.put(T.soft, RBOX(1.25, 0.04, Lz / 2 - 0.3, 0.02), 0, 0.225, (z1 + Lz / 2) / 2 - 0.05, 0, 0, 0, lining);
    B.put(T.soft, RBOX(1.38, 0.2, 0.55, 0.1), 0, 0.38, z1 + 0.2, -0.35, 0, 0, lining);
    B.put(T.metal, BOX(0.04, 0.05, Lz - 0.2), 0.69, 0.25, 0, 0, 0, 0, 0xd8dde4);
    B.put(T.soft, RBOX(1.05, 0.3, 0.6, 0.15, 3), 0, 0.4, Lz / 2 - 0.35, 0, 0, 0, 0xffffff);
    B.flush(g);
    g.userData = {length: Lz, headSpot: V(0, 0.45, Lz / 2 - 0.4), topY: 0.5, opening: '+z'};
    return g;
  }

  // ================================================================ SLEEP MASK (fits a 1.6-wide head; origin = head centre at eye level, patch on +z)
  function makeSleepMask({headW = 1.6} = {}) {
    const g = new THREE.Group();
    g.name = 'sleepMask';
    const satin = M(0x15151a, {roughness: 0.28, metalness: 0.15});
    const hw = headW / 2,
      o = hw + 0.04,
      rad = 0.3;
    const sh = new THREE.Shape();
    sh.moveTo(-o + rad, -o);
    sh.lineTo(o - rad, -o);
    sh.quadraticCurveTo(o, -o, o, -o + rad);
    sh.lineTo(o, o - rad);
    sh.quadraticCurveTo(o, o, o - rad, o);
    sh.lineTo(-o + rad, o);
    sh.quadraticCurveTo(-o, o, -o, o - rad);
    sh.lineTo(-o, -o + rad);
    sh.quadraticCurveTo(-o, -o, -o + rad, -o);
    const i0 = hw - 0.005,
      hole = new THREE.Path();
    hole.moveTo(-i0 + rad, -i0);
    hole.lineTo(i0 - rad, -i0);
    hole.quadraticCurveTo(i0, -i0, i0, -i0 + rad);
    hole.lineTo(i0, i0 - rad);
    hole.quadraticCurveTo(i0, i0, i0 - rad, i0);
    hole.lineTo(-i0 + rad, i0);
    hole.quadraticCurveTo(-i0, i0, -i0, i0 - rad);
    hole.lineTo(-i0, -i0 + rad);
    hole.quadraticCurveTo(-i0, -i0, -i0 + rad, -i0);
    sh.holes.push(hole);
    const strap = new THREE.ExtrudeGeometry(sh, {depth: 0.14, bevelEnabled: false, curveSegments: 6});
    xf(strap, 0, 0, -0.07);
    xf(strap, 0, 0.14, 0, PI / 2, 0, 0);
    mesh(strap, satin, g);
    mesh(RBOX(headW * 0.92, 0.52, 0.12, 0.06, 3), satin, g, 0, 0.02, hw + 0.06);
    for (const s of [-1, 1]) mesh(xf(SPH(0.24, 14, 10), 0, 0, 0, 0, 0, 0, 1.25, 0.8, 0.35), satin, g, s * 0.34, 0.02, hw + 0.11);
    const lash = M(0xff8ad8, {roughness: 0.5});
    for (const s of [-1, 1]) {
      const arc = new THREE.TorusGeometry(0.16, 0.022, 6, 14, PI);
      const m = mesh(arc, lash, g, s * 0.34, 0.06, hw + 0.2, 0, false);
      m.rotation.z = PI;
    }
    g.userData = {headWidth: headW, eyeY: 0};
    return g;
  }

  // ================================================================ BIG CHECK (≈5 x 2.4, origin bottom-centre, face +z)
  const WORDS = {
    '$1,000,000': 'ONE MILLION AND 00/100',
    $100: 'ONE HUNDRED AND 00/100',
    '$1,000': 'ONE THOUSAND AND 00/100',
    '$10,000': 'TEN THOUSAND AND 00/100',
    '$100,000': 'ONE HUNDRED THOUSAND AND 00/100',
    '$10,000,000': 'TEN MILLION AND 00/100',
    $1: 'ONE AND 00/100'
  };
  function checkCanvas(c, w, h, amount, payee) {
    const gr = c.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#e9fff3');
    gr.addColorStop(1, '#d4f1ff');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(47,111,224,.08)';
    c.lineWidth = 3;
    for (let x = -h; x < w; x += 26) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + h, h);
      c.stroke();
    }
    c.fillStyle = '#0f6a3e';
    c.fillRect(0, 0, w, 190);
    c.fillStyle = '#ffd23f';
    c.fillRect(0, 190, w, 12);
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.moveTo(70, 160);
    c.lineTo(130, 50);
    c.lineTo(190, 160);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(108, 90);
    c.lineTo(130, 50);
    c.lineTo(152, 90);
    c.fill();
    txt(c, 'HUSS VALLEY BANK', 240, 100, 1200, 120, {fill: '#ffffff', align: 'left'});
    txt(c, 'No. 0001', w - 60, 70, 400, 50, {fill: '#ffe08a', align: 'right', fam: F.sans, weight: '700'});
    txt(c, 'DATE: TODAY', w - 60, 140, 500, 54, {fill: '#ffffff', align: 'right', fam: F.sans, weight: '700'});
    c.fillStyle = '#334';
    font(c, 54, 700, F.sans);
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText('PAY TO THE', 60, 300);
    c.fillText('ORDER OF', 60, 360);
    txt(c, payee, 420, 335, 900, 140, {fill: '#111', align: 'left', fam: F.hand, weight: '700'});
    c.strokeStyle = '#334';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(400, 405);
    c.lineTo(1380, 405);
    c.stroke();
    c.fillStyle = '#fff';
    c.strokeStyle = '#0f6a3e';
    c.lineWidth = 8;
    rr(c, 1420, 240, 520, 170, 16);
    c.fill();
    c.stroke();
    txt(c, amount, 1680, 330, 480, 130, {fill: '#0f6a3e'});
    txt(c, WORDS[amount] || `*** ${amount} ***`, 60, 520, 1450, 80, {fill: '#111', align: 'left', fam: F.hand, weight: '700'});
    c.beginPath();
    c.moveTo(60, 575);
    c.lineTo(1500, 575);
    c.stroke();
    txt(c, 'DOLLARS', 1530, 540, 400, 60, {fill: '#334', align: 'left', fam: F.sans, weight: '700'});
    c.fillStyle = '#334';
    font(c, 46, 700, F.sans);
    c.textAlign = 'left';
    c.fillText('FOR: SHIPPING IT', 60, 720);
    c.strokeStyle = '#1d3d9a';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(1300, 740);
    for (let i = 0; i < 26; i++) c.lineTo(1300 + i * 22, 720 - Math.sin(i * 1.3) * 30 - (i % 3) * 6);
    c.stroke();
    c.strokeStyle = '#334';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(1280, 770);
    c.lineTo(1920, 770);
    c.stroke();
    font(c, 40, 700, F.mono);
    c.fillStyle = '#334';
    c.fillText('|: 0001 |: 123456789 |: 1000000', 60, 860);
  }
  function makeBigCheck(amount = '$1,000,000', payee = 'THE KID') {
    const g = new THREE.Group();
    g.name = 'bigCheck';
    const W = 5,
      H = 2.4;
    mesh(RBOX(W + 0.08, H + 0.08, 0.08, 0.03), M(0xf4f4f0, {roughness: 0.7}), g, 0, H / 2, 0);
    const C = cvs(2000, 960),
      t = tex(C),
      mat = M(0xffffff, {map: t, roughness: 0.55, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.1});
    const face = mesh(PLANE(W, H), mat, g, 0, H / 2, 0.042, 0, false);
    let cur = {amount, payee};
    const draw = () => {
      checkCanvas(C.getContext('2d'), 2000, 960, cur.amount, cur.payee);
      t.needsUpdate = true;
    };
    const setAmount = a => {
      cur.amount = String(a);
      draw();
    };
    const setPayee = p => {
      cur.payee = String(p);
      draw();
    };
    draw();
    g.userData = {setAmount, setPayee, size: V(W, H, 0.08), center: V(0, H / 2, 0), face};
    return g;
  }

  return {
    makeMainStreet,
    makeTownSign,
    makeMountains,
    makeBedroom,
    makeTreadmillDesk,
    makeCrib,
    makeCoffeeShop,
    makeEspressoCup,
    makeStatue,
    makeSmoothie,
    makeHackathonGym,
    makeSleepingBag,
    makeSleepMask,
    makeBigCheck,
    makeRoundTree,
    makeLampPost
  };
}
