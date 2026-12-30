// chars_detail.js — sculpted hair + real clothing pieces for the makeChar() R6 rig (gta.html etc.).
// Usage:  import {makeDetail} from '/reelkit/chars/chars_detail.js';
//         const D=makeDetail(THREE,{RoundedBoxGeometry});
//         const c=makeChar({...,hair:'none'});  D.addHair(c,'wavy',0x6b4a2b);  D.addOutfit(c,'suit',{jacket:0x2b2b33});
//         D.addShoes(c,0x1a1a1a); ... after posing each frame (sit/run) call D.sync(c) if the char wears a dress/apron.
// Rig space: c.root -> torso 2x2x1 at y 3 (front z=+.5); c.headGroup (head-local, head box 1.35x1.3x1.3 at origin, face +z);
// limbs pivot at shoulder/hip, 1x2x1 box hanging to y -2. Everything here is deterministic (seeded RNG, no Math.random).
export function makeDetail(THREE, {RoundedBoxGeometry, hires = false}) {
  // hires: 4x texture resolution, finer weave/strands, fabric sheen + hair sheen (opt-in, for 4K renders)
  const HR = hires ? 4 : 1;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, t) => {
    t = clamp((t - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hashStr = s => {
    let h = 2166136261;
    for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  };

  // ---------------------------------------------------------------- canvas textures
  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
  }
  // height canvas -> tangent-space normal map (wraps at edges)
  function normalFromHeight(hc, strength = 2) {
    const w = hc.width,
      h = hc.height,
      src = hc.getContext('2d').getImageData(0, 0, w, h).data;
    const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    return canvas(w, h, g => {
      const img = g.createImageData(w, h),
        d = img.data;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const dx = (H(x + 1, y) - H(x - 1, y)) * strength,
            dy = (H(x, y + 1) - H(x, y - 1)) * strength;
          const l = Math.hypot(dx, dy, 1),
            i = (y * w + x) * 4;
          d[i] = ((-dx / l) * 0.5 + 0.5) * 255;
          d[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
          d[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
          d[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    });
  }
  function tex(cnv, srgb, rx = 1, ry = 1) {
    const t = new THREE.CanvasTexture(cnv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const TX = {};
  // hair strands: grooves run along canvas Y (= along the lock), several strands across X (= around the lock)
  function hairTextures() {
    if (TX.hair) return TX.hair;
    const R = rng(77);
    const S = 256 * HR,
      NB = hires ? 12 : 7;
    const hgt = canvas(S, S, (g, w, h) => {
      g.fillStyle = '#888';
      g.fillRect(0, 0, w, h);
      for (let k = 0; k < NB; k++) {
        const x0 = ((k + 0.5) / NB) * w + (R() - 0.5) * 8 * HR; // strand bundles: bright ridge, dark groove
        for (let y = 0; y < h; y++) {
          const x = x0 + Math.sin((y / h) * TAU * 2 + k) * 3 * HR;
          const gr = g.createLinearGradient(x - w / (2 * NB), 0, x + w / (2 * NB), 0);
          gr.addColorStop(0, 'rgba(0,0,0,.55)');
          gr.addColorStop(0.35, 'rgba(255,255,255,.35)');
          gr.addColorStop(0.5, 'rgba(255,255,255,.6)');
          gr.addColorStop(0.65, 'rgba(255,255,255,.35)');
          gr.addColorStop(1, 'rgba(0,0,0,.55)');
          g.fillStyle = gr;
          g.fillRect(x - w / (2 * NB), y, w / NB, 1);
        }
      }
      for (let i = 0; i < 260 * HR * HR; i++) {
        const x = R() * w,
          y = R() * h,
          l = (20 + R() * 60) * HR;
        g.strokeStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${hires ? 0.14 : 0.18})`;
        g.lineWidth = (1 + R() * 1.5) * (hires ? 1.3 : 1);
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + (R() - 0.5) * 6 * HR, y + l / 2, x + (R() - 0.5) * 4 * HR, y + l);
        g.stroke();
      }
    });
    const alb = canvas(S, S, (g, w, h) => {
      const d = hgt.getContext('2d').getImageData(0, 0, w, h);
      const o = g.createImageData(w, h);
      for (let i = 0; i < d.data.length; i += 4) {
        const v = 175 + d.data[i] * 0.32;
        o.data[i] = o.data[i + 1] = o.data[i + 2] = Math.min(255, v);
        o.data[i + 3] = 255;
      }
      g.putImageData(o, 0, 0);
    });
    return (TX.hair = {map: tex(alb, true), normal: tex(normalFromHeight(hgt, 3.2), false)});
  }
  function buzzTextures() {
    if (TX.buzz) return TX.buzz;
    const R = rng(31);
    const S = 256 * HR;
    const hgt = canvas(S, S, (g, w, h) => {
      g.fillStyle = '#777';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 5000 * HR * HR; i++) {
        g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.3)';
        g.fillRect(R() * w, R() * h, 1 + R() * 2, 2 + R() * 3);
      }
    });
    const alb = canvas(S, S, (g, w, h) => {
      g.drawImage(hgt, 0, 0);
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(0, 0, w, h);
    });
    return (TX.buzz = {map: tex(alb, true, 4, 4), normal: tex(normalFromHeight(hgt, 2.5), false, 4, 4)});
  }
  // plain weave: alternating over/under threads
  function weaveNormal() {
    if (TX.weave) return TX.weave;
    const hgt = canvas(128 * HR, 128 * HR, (g, w, h) => {
      const n = hires ? 40 : 16,
        s = w / n;
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const cx = Math.floor(x / s),
            cy = Math.floor(y / s),
            fx = (x % s) / s,
            fy = (y % s) / s;
          const horiz = (cx + cy) % 2 === 0;
          const across = horiz ? fy : fx,
            along = horiz ? fx : fy;
          const v =
            Math.sin(across * Math.PI) *
            (0.75 + 0.25 * Math.sin(along * Math.PI)) *
            (hires ? 0.85 + 0.15 * Math.sin(x * 1.7 + y * 0.3) : 1);
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255;
          img.data[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    });
    return (TX.weave = tex(normalFromHeight(hgt, 1.6), false, 9, 9));
  }
  function ribNormal() {
    if (TX.rib) return TX.rib;
    const hgt = canvas(64, 64, (g, w, h) => {
      for (let x = 0; x < w; x++) {
        const v = (Math.sin((x / w) * TAU * 8) * 0.5 + 0.5) * 255;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x, 0, 1, h);
      }
    });
    return (TX.rib = tex(normalFromHeight(hgt, 3), false, 3, 1));
  }

  // ---------------------------------------------------------------- materials
  const matCache = new Map();
  function plastic(color, o = {}) {
    return new THREE.MeshStandardMaterial({color, roughness: 0.6, metalness: 0, ...o});
  }
  function cloth(color, o = {}) {
    const k = 'c' + color + JSON.stringify(o);
    if (matCache.has(k)) return matCache.get(k);
    const m = hires
      ? new THREE.MeshPhysicalMaterial({
          color,
          roughness: 0.72,
          metalness: 0,
          map: fuzzMap(),
          normalMap: weaveNormal(),
          normalScale: new THREE.Vector2(0.45, 0.45),
          sheen: 0.7,
          sheenRoughness: 0.75,
          sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.5),
          ...o
        })
      : new THREE.MeshStandardMaterial({
          color,
          roughness: 0.66,
          metalness: 0,
          normalMap: weaveNormal(),
          normalScale: new THREE.Vector2(0.22, 0.22),
          ...o
        });
    m.userData.real = 'fabric'; // read only by the Blender renderer (reelkit/real/)
    matCache.set(k, m);
    return m;
  }
  // subtle fibre/colour variation for fabric albedo (hires only)
  function fuzzMap() {
    if (TX.fuzz) return TX.fuzz;
    const R = rng(91);
    const c = canvas(512, 512, (g, w, h) => {
      g.fillStyle = '#f4f4f4';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26000; i++) {
        g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.045)' : 'rgba(255,255,255,.06)';
        g.fillRect(R() * w, R() * h, 1 + R() * 3, 1);
      }
      for (let i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(0,0,0,.025)';
        g.beginPath();
        g.ellipse(R() * w, R() * h, 20 + R() * 60, 10 + R() * 30, R() * 3, 0, TAU);
        g.fill();
      }
    });
    return (TX.fuzz = tex(c, true, 3, 3));
  }
  function ribbed(color) {
    const k = 'r' + color;
    if (matCache.has(k)) return matCache.get(k);
    const m = new THREE.MeshStandardMaterial({color, roughness: 0.7, normalMap: ribNormal(), normalScale: new THREE.Vector2(0.8, 0.8)});
    m.userData.real = 'fabric';
    matCache.set(k, m);
    return m;
  }
  const metal = (color, r = 0.32) => plastic(color, {metalness: 0.75, roughness: r});
  function liftDark(color, minL) {
    const c = new THREE.Color(color),
      h = {};
    c.getHSL(h);
    if (h.l < minL) c.setHSL(h.h, h.s, minL);
    return c;
  }
  function hairMats(color) {
    const t = hairTextures();
    const c = liftDark(color, 0.1);
    const Mat = hires ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const sh = hires ? {sheen: 0.3, sheenRoughness: 0.55, sheenColor: c.clone().lerp(new THREE.Color(0xfff2e0), 0.3)} : {};
    const lock = new Mat({
      color: c,
      roughness: hires ? 0.5 : 0.56,
      map: t.map,
      normalMap: t.normal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      ...sh
    });
    const base = new Mat({
      color: c.clone().multiplyScalar(0.72),
      roughness: 0.6,
      map: t.map,
      normalMap: t.normal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      ...sh
    });
    return {lock, base};
  }

  // ---------------------------------------------------------------- geometry helpers
  function M(geo, mat, parent, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.detail = true;
    if (parent) parent.add(m);
    return m;
  }
  const rb = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  // extruded 2D polygon (xy), extruded toward +z by depth, softly bevelled
  function ext(pts, depth = 0.04, bev = 0.012, curveSeg = 1) {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: bev > 0,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 2,
      curveSegments: curveSeg
    });
    return g;
  }
  function extShape(shape, depth = 0.04, bev = 0.012) {
    return new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bev > 0,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 2,
      curveSegments: 10
    });
  }
  const mirror = pts => pts.map(([x, y]) => [-x, y]).reverse();

  // tapered tube along points. rFn(t)->radius, flat = thickness/width ratio, oriented so the flat side faces away from `center`
  function lockGeo(pts, rFn, {radial = 10, seg = 0, flat = 0.7, center = V3(0, 0, 0), vRep = 1} = {}) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    const len = curve.getLength();
    const n = seg || clamp(Math.round(len * 34), 12, 90);
    const fr = curve.computeFrenetFrames(n, false);
    const pos = [],
      uv = [],
      idx = [];
    const out = V3(0, 0, 0),
      side = V3(0, 0, 0),
      tmp = V3(0, 0, 0);
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        P = curve.getPointAt(t),
        T = fr.tangents[i];
      const r = rFn(t);
      out.copy(P).sub(center);
      out.addScaledVector(T, -out.dot(T));
      if (out.lengthSq() < 1e-6) out.copy(fr.normals[i]);
      out.normalize();
      side.crossVectors(T, out).normalize();
      for (let j = 0; j <= radial; j++) {
        const a = (j / radial) * TAU;
        tmp
          .copy(P)
          .addScaledVector(out, Math.cos(a) * r * flat)
          .addScaledVector(side, Math.sin(a) * r);
        pos.push(tmp.x, tmp.y, tmp.z);
        uv.push(j / radial, t * len * vRep);
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < radial; j++) {
        const a = i * (radial + 1) + j,
          b = a + radial + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // radius profile: rounded root, body with optional waves, tapered/rounded tip
  const prof =
    (r0, {tip = 0.25, root = 0.06, wave = 0, waves = 3, end = 0.15} = {}) =>
    t => {
      const a = Math.sqrt(clamp(t / root, 0, 1));
      const b = t > 1 - end ? Math.sqrt(clamp((1 - t) / end, 0, 1)) : 1;
      const taper = 1 - (1 - tip) * t;
      return r0 * Math.max(0.02, a * b * taper * (1 + wave * Math.sin(t * Math.PI * waves * 2)));
    };

  // ---------------------------------------------------------------- head-hugging hair surface (superellipsoid around the rounded head)
  const SH = {a: 0.745, b: 0.74, c: 0.745, cy: 0, p: 4};
  function surfDir(d, s = SH) {
    const k = Math.pow(
      Math.pow(Math.abs(d.x / s.a), s.p) + Math.pow(Math.abs(d.y / s.b), s.p) + Math.pow(Math.abs(d.z / s.c), s.p),
      1 / s.p
    );
    return d
      .clone()
      .divideScalar(k)
      .add(V3(0, s.cy, 0));
  }
  function surfNormal(P, s = SH) {
    const x = P.x,
      y = P.y - s.cy,
      z = P.z,
      p = s.p;
    return V3(
      (Math.sign(x) * Math.pow(Math.abs(x / s.a), p - 1)) / s.a,
      (Math.sign(y) * Math.pow(Math.abs(y / s.b), p - 1)) / s.b,
      (Math.sign(z) * Math.pow(Math.abs(z / s.c), p - 1)) / s.c
    ).normalize();
  }
  const dirOf = (th, az) => V3(Math.sin(th) * Math.sin(az), Math.cos(th), Math.sin(th) * Math.cos(az));
  // polar angle th where the surface at azimuth az reaches height y
  function thAt(az, y, s = SH) {
    let lo = 0,
      hi = Math.PI;
    for (let i = 0; i < 30; i++) {
      const m = (lo + hi) / 2;
      if (surfDir(dirOf(m, az), s).y > y) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  }
  // point on the hair surface at azimuth az (0 = front/+z, +pi/2 = +x) and height y, pushed out by off
  function S(az, y, off = 0, s = SH) {
    const P = surfDir(dirOf(thAt(az, y, s), az), s);
    return P.add(surfNormal(P, s).multiplyScalar(off));
  }
  function shellGeo(hairY, {s = SH, segA = 72, segT = 22, off = 0, bump = null} = {}) {
    const pos = [],
      uv = [],
      idx = [];
    for (let i = 0; i <= segT; i++)
      for (let j = 0; j <= segA; j++) {
        const az = (j / segA) * TAU,
          te = thAt(az, hairY(az), s);
        const t = i / segT;
        const th = Math.max(0.001, t * te);
        const d = dirOf(th, az);
        let P = surfDir(d, s);
        const N = surfNormal(P, s);
        let o = off + (bump ? bump(th, az) : 0);
        if (i === segT) o -= 0.03;
        P.addScaledVector(N, o);
        pos.push(P.x, P.y, P.z);
        uv.push((j / segA) * 10, t * 2.2);
      }
    // inner lip so the edge looks thick
    const base = pos.length / 3;
    for (let j = 0; j <= segA; j++) {
      const k = (segT * (segA + 1) + j) * 3;
      const P = V3(pos[k], pos[k + 1], pos[k + 2]);
      const c = V3(0, P.y, 0);
      P.lerp(c, 0.09);
      P.y += 0.02;
      pos.push(P.x, P.y, P.z);
      uv.push((j / segA) * 10, 2.3);
    }
    for (let i = 0; i < segT; i++)
      for (let j = 0; j < segA; j++) {
        const a = i * (segA + 1) + j,
          b = a + segA + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    for (let j = 0; j < segA; j++) {
      const a = segT * (segA + 1) + j,
        b = base + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // hairline: y as a function of azimuth (front fy, sides sy, back by)
  const hairline = (fy, sy, by) => az => {
    const c = Math.cos(az);
    return c >= 0 ? sy + (fy - sy) * Math.pow(c, 1.5) : sy + (by - sy) * Math.pow(-c, 1.2);
  };
  // a curl at the end of a point list: keeps rolling in the plane of (last tangent, outward normal)
  function curlEnd(pts, {rad = 0.09, turns = 0.7, dir = -1, steps = 8, shrink = 0.8} = {}) {
    const P = pts[pts.length - 1],
      T = P.clone()
        .sub(pts[pts.length - 2])
        .normalize();
    let N = V3(P.x, 0, P.z).normalize();
    N.addScaledVector(T, -N.dot(T)).normalize();
    const Nd = N.clone().multiplyScalar(dir);
    const C = P.clone().addScaledVector(Nd, rad);
    const u = P.clone().sub(C);
    for (let i = 1; i <= steps; i++) {
      const a = (i / steps) * turns * TAU,
        r = 1 - ((1 - shrink) * i) / steps;
      const v = u
        .clone()
        .multiplyScalar(Math.cos(a) * r)
        .addScaledVector(T, Math.sin(a) * rad * r);
      pts.push(C.clone().add(v));
    }
    return pts;
  }

  // ---------------------------------------------------------------- registry / cleanup
  function reg(c) {
    return c.detail || (c.detail = {hair: null, outfit: [], acc: {}, swaps: []});
  }
  function dispose(o) {
    if (!o) return;
    o.parent && o.parent.remove(o);
  }
  function clearLegacyHair(c) {
    const o = c.o || {};
    const hc = o.hairColor ?? 0x2a1a10;
    const capC = o.capColor ?? 0xc4281c;
    for (const ch of [...c.headGroup.children]) {
      if (ch.userData.detail || !ch.material || Array.isArray(ch.material)) continue;
      const hex = ch.material.color.getHex();
      const isHair =
        (hex === new THREE.Color(hc).getHex() && ch.position.y > -0.3) ||
        (o.hair === 'cap' && hex === new THREE.Color(capC).getHex()) ||
        (o.headband && hex === new THREE.Color(o.headband).getHex());
      if (isHair) c.headGroup.remove(ch);
    }
  }
  function limbMesh(p) {
    return p.children.find(ch => ch.isMesh && !ch.userData.detail);
  }
  function clearLegacyClothes(c) {
    for (const a of [c.RA, c.LA])
      for (const ch of [...a.children]) if (ch.isMesh && !ch.userData.detail && ch !== limbMesh(a)) a.remove(ch);
    for (const ch of [...c.root.children])
      if (
        ch.isMesh &&
        !ch.userData.detail &&
        ch !== c.torso &&
        Math.abs(ch.position.z + 0.45) < 0.01 &&
        Math.abs(ch.position.y - 4.05) < 0.01
      )
        c.root.remove(ch); // makeChar hood
  }
  function swapMat(c, mesh, mat) {
    const R = reg(c);
    if (!R.swaps.find(s => s.mesh === mesh)) R.swaps.push({mesh, mat: mesh.material});
    mesh.material = mat;
  }
  function group(c, parent, bucket = 'outfit') {
    const g = new THREE.Group();
    g.userData.detail = true;
    parent.add(g);
    const R = reg(c);
    if (bucket === 'outfit') R.outfit.push(g);
    return g;
  }

  // ================================================================ HAIR
  function addHair(c, style = 'wavy', color = 0x5a3a22, opt = {}) {
    clearLegacyHair(c);
    const R = reg(c);
    dispose(R.hair);
    const G = new THREE.Group();
    G.userData.detail = true;
    G.name = 'hair:' + style;
    c.headGroup.add(G);
    R.hair = G;
    const mats = hairMats(color);
    const rnd = rng(hashStr(style) ^ (opt.seed ?? 1));
    const shell = (hl, o = {}) => M(shellGeo(hl, o), mats.base, G);
    const lock = (pts, r, o = {}) =>
      M(
        lockGeo(pts, typeof r === 'function' ? r : prof(r, o), {
          flat: o.flat ?? 0.72,
          center: o.center ?? V3(0, -0.1, 0),
          radial: o.radial ?? 8,
          vRep: o.vRep ?? 1.2
        }),
        o.mat ?? mats.lock,
        G
      );
    // path along the surface from (az0,y0) to (az1,y1), with growing offset and lateral wave
    const path = (az0, y0, az1, y1, {n = 9, off0 = 0.05, off1 = 0.05, waveA = 0, waveN = 2, below = null} = {}) => {
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const az = az0 + (az1 - az0) * t + Math.sin(t * Math.PI * waveN) * waveA;
        pts.push(S(az, y0 + (y1 - y0) * t, off0 + (off1 - off0) * t));
      }
      if (below) for (const [y, off] of below) pts.push(S(az1, y, off));
      return pts;
    };
    // path over the head: bezier of directions from (az0,y0) to (az1,y1) bowed toward the crown by `lift`; off can be a function of t
    const arc = (az0, y0, az1, y1, {n = 10, off = null, off0 = 0.08, off1 = 0.08, lift = 0.5, waveA = 0, waveN = 2} = {}) => {
      const dA = S(az0, y0).normalize(),
        dB = S(az1, y1).normalize();
      const dM = dA
        .clone()
        .add(dB)
        .add(V3(0, lift * 2, 0))
        .normalize();
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const d = dA
          .clone()
          .multiplyScalar((1 - t) * (1 - t))
          .addScaledVector(dM, 2 * t * (1 - t))
          .addScaledVector(dB, t * t);
        if (waveA) {
          const sd = V3(-d.z, 0, d.x).normalize();
          d.addScaledVector(sd, Math.sin(t * Math.PI * waveN) * waveA);
        }
        d.normalize();
        const P = surfDir(d);
        pts.push(P.add(surfNormal(P).multiplyScalar(off ? off(t) : off0 + (off1 - off0) * t)));
      }
      return pts;
    };
    switch (style) {
      case 'wavy': {
        // voluminous swept waves, curls tucked under at the ends (Roblox "classic brown hair")
        const hl = hairline(0.38, 0.0, -0.3);
        shell(hl, {off: 0.03});
        const nF = 8;
        for (let i = 0; i < nF; i++) {
          const u = -1 + (2 * i) / (nF - 1),
            az = u * 0.82;
          const pts = arc(u * 0.5 + 2.6, 0.72, az, 0.42, {n: 10, off0: 0.13, off1: 0.14, lift: 0.5, waveA: 0.06});
          pts.push(S(az * 1.05, 0.35, 0.17));
          curlEnd(pts, {rad: 0.065, turns: 0.62, dir: -1, steps: 9});
          lock(pts, 0.17 + rnd() * 0.02, {wave: 0.1, waves: 2.5, tip: 0.6, flat: 0.5});
        }
        const nS = 16;
        for (let i = 0; i < nS; i++) {
          const az = 1.0 + ((TAU - 2.0) * i) / (nS - 1);
          const bot = hl(az) - 0.16;
          const pts = arc(az + 0.9, 0.72, az, hl(az) + 0.08, {n: 10, off0: 0.12, off1: 0.11, lift: 0.4, waveA: 0.08});
          pts.push(S(az + 0.04, bot, 0.13));
          curlEnd(pts, {rad: 0.07, turns: 0.62, dir: -1, steps: 9});
          lock(pts, 0.17 + rnd() * 0.02, {wave: 0.1, waves: 3, tip: 0.55, flat: 0.5});
        }
        for (let i = 0; i < 6; i++) {
          const az = (i / 6) * TAU;
          lock(arc(az, 0.74, az + 1.6, 0.6, {n: 8, off0: 0.15, off1: 0.13, lift: 0.3}), 0.16, {wave: 0.08, tip: 0.5, flat: 0.5});
        } // crown swirl
        break;
      }
      case 'swept': {
        // side part on the wearer's left, fringe swept across
        const hl = hairline(0.4, 0.04, -0.3);
        shell(hl, {off: 0.03});
        for (let i = 0; i < 9; i++) {
          const t = i / 8;
          const az1 = -0.95 + t * 1.25;
          const pts = arc(1.25, 0.66 - t * 0.05, az1, 0.42 - 0.05 * (1 - t), {
            n: 10,
            off0: 0.1,
            off1: 0.15 + 0.04 * Math.sin(t * Math.PI),
            lift: 0.25
          });
          pts.push(S(az1 - 0.2, 0.33 + 0.04 * t, 0.17));
          curlEnd(pts, {rad: 0.05, turns: 0.3, dir: 1, steps: 4});
          lock(pts, 0.16, {wave: 0.07, tip: 0.35, flat: 0.5});
        }
        for (let i = 0; i < 15; i++) {
          const az = 1.1 + ((TAU - 2.2) * i) / 14;
          const pts = arc(1.25 + (az - 1.1) * 0.2, 0.7, az, hl(az) - 0.02, {n: 9, off0: 0.08, off1: 0.09, lift: 0.3, waveA: 0.04});
          pts.push(S(az + 0.05, hl(az) - 0.14, 0.1));
          lock(pts, 0.15, {wave: 0.06, tip: 0.35, flat: 0.5});
        }
        break;
      }
      case 'slick': {
        // combed straight back with pompadour volume at the front
        const hl = hairline(0.42, 0.05, -0.38);
        shell(hl, {off: 0.03});
        const n = 11;
        for (let i = 0; i < n; i++) {
          const u = -1 + (2 * i) / (n - 1);
          const az = u * 1.0;
          const pts = arc(az, 0.42, Math.PI - u * 1.1, hl(Math.PI) + 0.08, {
            n: 14,
            off: t => 0.08 + 0.13 * Math.sin(Math.PI * Math.min(1, t * 2.6)) * (1 - t) - 0.03 * t,
            lift: 1.6
          });
          lock(pts, 0.17, {flat: 0.42, wave: 0.05, waves: 2, tip: 0.55, root: 0.1});
        }
        for (const sx of [-1, 1])
          for (let i = 0; i < 3; i++) {
            const az = sx * (1.25 + i * 0.25);
            lock(
              arc(az, 0.5 - i * 0.12, sx * (Math.PI - 0.7 + i * 0.2), hl(Math.PI - 0.6) + 0.06, {n: 8, off0: 0.06, off1: 0.05, lift: 0.3}),
              0.15,
              {flat: 0.42, tip: 0.5}
            );
          }
        break;
      }
      case 'messy': {
        // chunky tufts pointing every way + droopy fringe
        const hl = hairline(0.4, 0.05, -0.28);
        shell(hl, {off: 0.03, bump: (th, az) => 0.025 * Math.sin(az * 7) * Math.sin(th * 5)});
        for (let i = 0; i < 20; i++) {
          const az = (i * 2.39996) % TAU,
            y = 0.5 + rnd() * 0.24;
          const P = S(az, y, 0.04);
          const N = surfNormal(P)
            .multiplyScalar(0.7)
            .add(V3((rnd() - 0.5) * 0.6, 0.55, (rnd() - 0.3) * 0.5))
            .normalize();
          const L = 0.22 + rnd() * 0.12;
          const bend = V3(Math.sin(az) * 0.35 + (rnd() - 0.5) * 0.2, -0.6, Math.cos(az) * 0.35);
          const pts = [0, 0.33, 0.66, 1].map(t =>
            P.clone()
              .addScaledVector(N, L * t)
              .addScaledVector(bend, t * t * L)
          );
          lock(pts, 0.16 + rnd() * 0.03, {tip: 0.4, end: 0.15, flat: 0.65});
        }
        for (let i = 0; i < 7; i++) {
          const u = -1 + (2 * i) / 6,
            az = u * 0.8;
          const pts = arc(az * 0.4 + 3, 0.73, az + (rnd() - 0.5) * 0.2, 0.4, {n: 9, off0: 0.14, off1: 0.15, lift: 0.5});
          pts.push(S(az + u * 0.15, 0.27 + rnd() * 0.06, 0.18));
          lock(pts, 0.16, {tip: 0.25, end: 0.1, flat: 0.55});
        }
        for (const sx of [-1, 1])
          for (let i = 0; i < 4; i++) {
            const az = sx * (1.3 + i * 0.35);
            const pts = arc(az * 0.5, 0.72, az, hl(az) - 0.02, {n: 7, off0: 0.12, off1: 0.1, lift: 0.3});
            pts.push(S(az + sx * 0.15, hl(az) - 0.12, 0.12));
            lock(pts, 0.15, {tip: 0.3, flat: 0.55});
          }
        break;
      }
      case 'curly': {
        const hl = hairline(0.4, -0.02, -0.36);
        const s2 = {...SH, a: 0.8, b: 0.8, c: 0.8};
        shell(hl, {off: 0.02, s: s2});
        const N = 190;
        for (let i = 0; i < N; i++) {
          const yy = 1 - ((i + 0.5) / N) * 2;
          const r = Math.sqrt(Math.max(0, 1 - yy * yy));
          const a = i * 2.39996;
          const d = V3(r * Math.sin(a), yy, r * Math.cos(a));
          const P0 = surfDir(d, s2);
          const az = Math.atan2(d.x, d.z);
          if (P0.y < hl(az) + 0.02) continue;
          const Nn = surfNormal(P0, s2);
          const C = P0.clone().addScaledVector(Nn, 0.07);
          let T = V3(0, -1, 0).addScaledVector(Nn, Nn.y);
          if (T.lengthSq() < 0.01) T = V3(Math.cos(a), 0, Math.sin(a)).addScaledVector(Nn, -Nn.y);
          T.normalize();
          const B = V3().crossVectors(T, Nn).normalize();
          const coil = [];
          const turns = 1.25,
            rr = 0.085;
          for (let k = 0; k <= 18; k++) {
            const q = k / 18,
              an = q * turns * TAU + i;
            coil.push(
              C.clone()
                .addScaledVector(T, (q - 0.5) * 0.16)
                .addScaledVector(Nn, Math.cos(an) * rr * 0.7)
                .addScaledVector(B, Math.sin(an) * rr)
            );
          }
          M(
            lockGeo(coil, prof(0.065, {tip: 0.7, root: 0.08, end: 0.12}), {
              radial: 7,
              flat: 1,
              center: C.clone().addScaledVector(Nn, -0.3),
              seg: 22
            }),
            mats.lock,
            G
          );
        }
        break;
      }
      case 'afro': {
        const s2 = {a: 1.0, b: 0.95, c: 0.95, cy: 0.25, p: 2.5};
        const hl = hairline(0.42, -0.1, -0.45);
        const bump = (th, az) => 0.035 * Math.sin(az * 9 + th * 3) * Math.sin(th * 8) + 0.02 * Math.sin(az * 17) * Math.cos(th * 13);
        shell(az => Math.max(hl(az), -0.25), {s: s2, off: 0, bump});
        const R2 = rng(5);
        const bz = buzzTextures();
        const puff = new THREE.MeshStandardMaterial({
          color: liftDark(color, 0.12),
          roughness: 0.72,
          normalMap: bz.normal,
          normalScale: new THREE.Vector2(1.4, 1.4)
        });
        const Nb = 320;
        for (let i = 0; i < Nb; i++) {
          const yy = 1 - ((i + 0.5) / Nb) * 2;
          const r = Math.sqrt(1 - yy * yy);
          const a = i * 2.39996;
          const d = V3(r * Math.sin(a), yy, r * Math.cos(a));
          const P = surfDir(d, s2);
          const az = Math.atan2(d.x, d.z);
          if (P.y < Math.max(hl(az), -0.25) + 0.06) continue;
          const sp = M(new THREE.IcosahedronGeometry(0.1 + R2() * 0.05, 1), puff, G);
          sp.position.copy(P).addScaledVector(surfNormal(P, s2), -0.02);
          sp.rotation.set(i, i * 2, 0);
          sp.scale.set(1, 0.8, 1);
        }
        break;
      }
      case 'bob': {
        const hl = hairline(0.4, -0.42, -0.48);
        shell(hl, {off: 0.03});
        for (let i = 0; i < 8; i++) {
          const u = -1 + (2 * i) / 7,
            az = u * 0.78;
          const pts = arc(az * 0.3 + 3, 0.73, az, 0.38, {n: 9, off0: 0.12, off1: 0.13, lift: 0.5});
          pts.push(S(az, 0.29, 0.14));
          lock(pts, 0.17, {flat: 0.45, tip: 0.9, end: 0.06});
        } // bangs
        for (let i = 0; i < 22; i++) {
          const az = 0.8 + ((TAU - 1.6) * i) / 21;
          const pts = arc(az * 0.4 + 1.9, 0.72, az, 0.05, {n: 9, off0: 0.11, off1: 0.12, lift: 0.35});
          pts.push(S(az, -0.2, 0.13), S(az, -0.38, 0.14));
          curlEnd(pts, {rad: 0.06, turns: 0.3, dir: -1, steps: 5});
          lock(pts, 0.17, {flat: 0.48, tip: 0.8, wave: 0.03, end: 0.08});
        }
        break;
      }
      case 'ponytail':
      case 'bun': {
        const hl = hairline(0.42, 0.02, -0.25);
        shell(hl, {off: 0.03});
        const isBun = style === 'bun';
        const tie = isBun ? V3(0, 0.66, -0.52) : V3(0, 0.3, -0.82);
        const n = 15;
        for (let i = 0; i < n; i++) {
          const u = -1 + (2 * i) / (n - 1),
            az = u * 2.0;
          const pts = arc(az, hl(az) + 0.03, Math.PI - u * 0.5, isBun ? 0.62 : 0.32, {
            n: 11,
            off0: 0.06,
            off1: 0.08,
            lift: 1.2 * (1 - Math.abs(u) * 0.6)
          });
          pts.push(tie.clone().lerp(pts[pts.length - 1], 0.35));
          lock(pts, 0.15, {flat: 0.42, tip: 0.7});
        }
        M(
          new THREE.TorusGeometry(isBun ? 0.2 : 0.13, 0.055, 8, 18),
          plastic(opt.tieColor ?? 0xd03050),
          G,
          tie.x,
          tie.y,
          tie.z - 0.02
        ).rotation.x = isBun ? Math.PI / 2 - 0.5 : 0;
        if (!isBun) {
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * TAU,
              dx = Math.cos(a) * 0.06,
              dz = Math.sin(a) * 0.05;
            const pts = [];
            for (let j = 0; j <= 9; j++) {
              const t = j / 9;
              pts.push(
                V3(
                  dx * (1 + t) + Math.sin(t * 5 + k) * 0.06 * t,
                  tie.y + 0.02 - t * 1.05,
                  tie.z - 0.06 + dz - Math.sin(t * Math.PI * 0.8) * 0.28 - t * 0.04
                )
              );
            }
            lock(pts, 0.14, {tip: 0.2, wave: 0.14, waves: 2, flat: 0.8, center: V3(0, -0.3, tie.z + 0.3)});
          }
        } else {
          const pts = [];
          for (let j = 0; j <= 50; j++) {
            const t = j / 50,
              a = t * TAU * 2.4,
              r = 0.28 * (1 - t * 0.65);
            pts.push(V3(Math.cos(a) * r, tie.y + 0.12 + t * 0.26, tie.z - 0.12 + Math.sin(a) * r * 0.9));
          }
          lock(pts, 0.15, {tip: 0.55, flat: 0.9, center: V3(0, tie.y - 0.5, tie.z - 0.1), vRep: 2});
        }
        break;
      }
      case 'buzz': {
        // close crop: one tight shell with a fine stubble texture + short sideburns
        const bz = buzzTextures();
        const m = new THREE.MeshStandardMaterial({
          color: liftDark(color, 0.11),
          roughness: 0.78,
          map: bz.map,
          normalMap: bz.normal,
          normalScale: new THREE.Vector2(0.6, 0.6)
        });
        M(shellGeo(hairline(0.46, 0.02, -0.4), {off: -0.012}), m, G);
        for (const sx of [-1, 1]) M(rb(0.03, 0.22, 0.16, 0.012), m, G, sx * 0.676, -0.03, 0.3);
        break;
      }
      case 'long_wavy': {
        const hl = hairline(0.38, 0.08, -0.2);
        shell(hl, {off: 0.03});
        for (const sx of [-1, 1])
          for (let i = 0; i < 4; i++) {
            const az = sx * (0.15 + i * 0.22);
            const pts = arc(sx * 0.05, 0.74, az + sx * 0.35, 0.4, {n: 9, off0: 0.12, off1: 0.14, lift: 0.4});
            pts.push(S(az + sx * 0.55, 0.2, 0.15));
            lock(pts, 0.16, {wave: 0.08, tip: 0.5, flat: 0.5});
          } // curtain fringe from a centre part
        const n = 19;
        for (let i = 0; i < n; i++) {
          const az = 1.0 + ((TAU - 2.0) * i) / (n - 1);
          const side = Math.sin(az);
          const pts = arc(az * 0.2 + (az > Math.PI ? 0.5 : -0.5) + Math.PI * 0.5 * Math.sign(side), 0.73, az, hl(az), {
            n: 8,
            off0: 0.12,
            off1: 0.12,
            lift: 0.3
          });
          const P = pts[pts.length - 1];
          const backZ = Math.min(P.z, -0.5) - 0.06 * Math.abs(Math.cos(az));
          for (let k = 1; k <= 6; k++) {
            const t = k / 6,
              y = P.y - t * (P.y + 1.55);
            const w = Math.sin(t * Math.PI * 2.2 + i) * 0.07;
            pts.push(V3(P.x * (1 - 0.2 * t) + side * w, y, P.z + (backZ - P.z) * smooth(0, 0.5, t) - Math.abs(w) * 0.5));
          }
          lock(pts, 0.17, {wave: 0.12, waves: 3.5, tip: 0.4, flat: 0.5});
        }
        break;
      }
      default:
        break;
    }
    return G;
  }

  // ================================================================ CLOTHES
  const TZ = 0.5; // torso front plane
  const front = (geo, mat, g, x = 0, y = 0, dz = 0.006) => M(geo, mat, g, x, y, TZ + dz);
  const button = (mat, g, x, y, z = TZ + 0.03, r = 0.045) => {
    const b = M(new THREE.CylinderGeometry(r, r, 0.03, 14), mat, g, x, y, z);
    b.rotation.x = Math.PI / 2;
    return b;
  };
  function sleeves(c, mat, {len = 1.62, cuff = null, cuffLen = 0.14, band = null, puff = false} = {}) {
    for (const a of [c.RA, c.LA]) {
      const g = group(c, a);
      const L = Math.min(len, 1.9);
      M(rb(1.06, L, 1.06, 0.1), mat, g, 0, -L / 2 + 0.02, 0);
      if (puff) {
        M(rb(1.18, 0.55, 1.18, 0.24), mat, g, 0, -0.24, 0);
      }
      if (band) M(rb(1.09, 0.12, 1.09, 0.05), band, g, 0, -L + 0.06, 0);
      if (cuff) M(rb(1.03, cuffLen, 1.03, 0.04), cuff, g, 0, -L - cuffLen / 2 + 0.03, 0);
    }
  }
  function pants(c, color, {stripe = null} = {}) {
    const m = cloth(color);
    for (const l of [c.RL, c.LL]) {
      const lm = limbMesh(l);
      if (lm) swapMat(c, lm, m);
      if (stripe) {
        const g = group(c, l);
        const sx = l === c.RL ? 0.505 : -0.505;
        M(new THREE.BoxGeometry(0.02, 1.9, 0.12), plastic(stripe), g, sx, -1, 0);
      }
    }
  }
  function shirtCollar(g, mat, {y = 3.985, spread = 0.26, len = 0.3} = {}) {
    for (const sx of [-1, 1]) {
      const pts = [
        [0, 0],
        [sx * spread, 0],
        [sx * (spread * 0.55), -len]
      ];
      const m = M(ext(sx > 0 ? pts : pts.reverse(), 0.03, 0.01), mat, g, sx * 0.05, y, TZ + 0.035);
      m.rotation.y = sx * 0.12;
    }
  }
  function tie(g, mat, {top = 3.93, bot = 2.75, w = 0.24} = {}) {
    M(
      ext(
        [
          [-0.09, 0],
          [0.09, 0],
          [0.065, -0.15],
          [-0.065, -0.15]
        ],
        0.05,
        0.012
      ),
      mat,
      g,
      0,
      top,
      TZ + 0.04
    );
    const b = M(
      ext(
        [
          [-0.06, 0],
          [0.06, 0],
          [w / 2, -(top - 0.15 - bot) + 0.14],
          [0, -(top - 0.15 - bot)],
          [-w / 2, -(top - 0.15 - bot) + 0.14]
        ],
        0.035,
        0.01
      ),
      mat,
      g,
      0,
      top - 0.14,
      TZ + 0.03
    );
    b.rotation.x = -0.03;
    M(
      new THREE.BoxGeometry(0.015, top - bot - 0.35, 0.01),
      plastic(new THREE.Color(mat.color).multiplyScalar(0.7)),
      g,
      0,
      (top + bot) / 2 - 0.1,
      TZ + 0.085
    );
  }
  function vee(g, mat, {top = 3.99, bot = 2.95, w = 0.44} = {}) {
    front(
      ext(
        [
          [-w, top],
          [w, top],
          [0, bot]
        ],
        0.01,
        0
      ),
      mat,
      g,
      0,
      0,
      0.002
    );
  }
  function torsoShell(c, g, mat, {w = 2.07, h = 2.04, d = 1.07, y = 3} = {}) {
    return M(rb(w, h, d, 0.12), mat, g, 0, y, 0);
  }
  function rimRib(g, mat, y, h = 0.2) {
    M(rb(2.06, h, 1.06, 0.06), mat, g, 0, y, 0);
  }
  function setTorso(c, mat) {
    swapMat(c, c.torso, mat);
  }
  function armsSkin(c) {
    for (const a of [c.RA, c.LA]) {
      const lm = limbMesh(a);
      if (lm && c.skin != null) swapMat(c, lm, plastic(c.skin, {roughness: 0.8}));
    }
  }

  function addOutfit(c, kind, col = {}) {
    removeOutfit(c);
    clearLegacyClothes(c);
    const g = group(c, c.root);
    g.name = 'outfit:' + kind;
    const white = cloth(col.shirt ?? 0xf4f4f0);
    switch (kind) {
      case 'suit': {
        const J = cloth(col.jacket ?? 0x2a2c36),
          Jd = cloth(new THREE.Color(col.jacket ?? 0x2a2c36).multiplyScalar(0.78).getHex());
        setTorso(c, J);
        vee(g, white, {bot: 2.92, w: 0.42});
        shirtCollar(g, white);
        tie(g, plastic(col.tie ?? 0x8a1c24, {roughness: 0.45}), {bot: 2.95});
        for (const sx of [-1, 1]) {
          // lapels: upper collar + lapel with a notch, raised and tilted
          const lap = [
            [0.43, 3.99],
            [0.62, 3.99],
            [0.66, 3.6],
            [0.56, 3.56],
            [0.74, 3.42],
            [0.12, 2.9],
            [0.03, 2.88],
            [0.36, 3.6]
          ];
          const pts = sx > 0 ? lap : mirror(lap);
          const m = M(ext(pts, 0.045, 0.014), Jd, g, 0, 0, TZ + 0.012);
          m.rotation.y = sx * -0.06;
          const up = [
            [0.42, 4.0],
            [0.6, 4.0],
            [0.63, 3.64],
            [0.52, 3.62]
          ];
          M(ext(sx > 0 ? up : mirror(up), 0.04, 0.01), J, g, 0, 0, TZ + 0.05);
          M(
            ext(
              sx > 0
                ? [
                    [0.5, 2.36],
                    [0.9, 2.36],
                    [0.9, 2.28],
                    [0.5, 2.28]
                  ]
                : mirror([
                    [0.5, 2.36],
                    [0.9, 2.36],
                    [0.9, 2.28],
                    [0.5, 2.28]
                  ]),
              0.03,
              0.01
            ),
            Jd,
            g,
            0,
            0,
            TZ + 0.01
          );
        }
        const bm = plastic(col.button ?? 0x15151a, {roughness: 0.35});
        button(bm, g, 0, 2.62);
        button(bm, g, 0, 2.28);
        M(new THREE.BoxGeometry(0.016, 0.8, 0.01), plastic(0x0e0e12), g, 0, 2.43, TZ + 0.006); // front closing seam
        M(new THREE.BoxGeometry(0.016, 0.25, 0.01), plastic(0x0e0e12), g, 0, 2.12, TZ + 0.006);
        M(
          ext(
            [
              [0.56, 3.18],
              [0.9, 3.18],
              [0.9, 3.11],
              [0.56, 3.11]
            ],
            0.03,
            0.008
          ),
          Jd,
          g,
          0,
          0,
          TZ + 0.01
        ); // breast welt
        const ps = plastic(col.pocket ?? 0xf2f2f2, {roughness: 0.5});
        M(
          ext(
            [
              [0.6, 3.18],
              [0.67, 3.32],
              [0.73, 3.2],
              [0.8, 3.34],
              [0.86, 3.18]
            ],
            0.03,
            0.006
          ),
          ps,
          g,
          0,
          0,
          TZ + 0.02
        );
        sleeves(c, J, {len: 1.64, cuff: white, cuffLen: 0.12});
        for (const a of [c.RA, c.LA]) {
          const sx = a === c.RA ? 1 : -1;
          const ag = group(c, a);
          for (let i = 0; i < 3; i++) button(bm, ag, sx * 0.54, -1.5 + i * 0.11, 0, 0.03).rotation.set(0, 0, Math.PI / 2);
        }
        pants(c, col.pants ?? col.jacket ?? 0x2a2c36);
        break;
      }
      case 'waistcoat': {
        setTorso(c, white);
        const W = cloth(col.vest ?? 0x3b3f4a);
        const sh = torsoShell(c, g, W, {h: 1.84, y: 2.98});
        vee(g, white, {top: 3.91, bot: 3.0, w: 0.5});
        shirtCollar(g, white);
        tie(g, plastic(col.tie ?? 0x23305a, {roughness: 0.45}), {bot: 3.05, w: 0.2});
        M(
          ext(
            [
              [-0.12, 2.08],
              [0.12, 2.08],
              [0, 1.92]
            ],
            0.03,
            0.01
          ),
          W,
          g,
          -0.18,
          0,
          TZ + 0.02
        );
        M(
          ext(
            [
              [-0.12, 2.08],
              [0.12, 2.08],
              [0, 1.92]
            ],
            0.03,
            0.01
          ),
          W,
          g,
          0.18,
          0,
          TZ + 0.02
        );
        const bm = metal(col.button ?? 0xc9a64a);
        for (let i = 0; i < 4; i++) button(bm, g, 0, 2.86 - i * 0.22, TZ + 0.05, 0.04);
        for (const sx of [-1, 1])
          M(
            new THREE.BoxGeometry(0.4, 0.05, 0.03),
            cloth(new THREE.Color(col.vest ?? 0x3b3f4a).multiplyScalar(0.7).getHex()),
            g,
            sx * 0.55,
            2.45,
            TZ + 0.045
          );
        M(
          new THREE.BoxGeometry(0.4, 0.05, 0.03),
          cloth(new THREE.Color(col.vest ?? 0x3b3f4a).multiplyScalar(0.7).getHex()),
          g,
          0.55,
          3.25,
          TZ + 0.045
        );
        const ch = M(new THREE.TorusGeometry(0.28, 0.012, 6, 20, Math.PI), metal(0xd4b24c), g, 0.4, 2.85, TZ + 0.06);
        ch.rotation.z = Math.PI; // watch chain
        sleeves(c, white, {len: 1.7, cuff: white, cuffLen: 0.12});
        pants(c, col.pants ?? 0x2b2b33);
        break;
      }
      case 'fleecevest': {
        // grey fleece zip vest over a button-down (the midtown finance uniform). col: vest, shirt, pants, zip
        setTorso(c, white);
        const vc = col.vest ?? 0x8d9299;
        const W = cloth(vc, {roughness: 1}),
          Wd = cloth(new THREE.Color(vc).multiplyScalar(0.62).getHex()),
          Wm = cloth(new THREE.Color(vc).multiplyScalar(0.86).getHex(), {roughness: 1});
        torsoShell(c, g, W, {h: 2.06, y: 3});
        vee(g, white, {top: 4.0, bot: 3.5, w: 0.36});
        shirtCollar(g, white);
        for (const sx of [-1, 1]) M(new THREE.BoxGeometry(0.42, 0.2, 0.05), Wm, g, sx * 0.34, 3.86, TZ + 0.05).rotation.z = sx * 0.5; // stand collar, open
        M(new THREE.BoxGeometry(0.07, 1.5, 0.03), Wd, g, 0, 2.75, TZ + 0.05); // zip
        M(new THREE.BoxGeometry(0.09, 0.16, 0.04), metal(col.zip ?? 0xc9ced6), g, 0, 3.46, TZ + 0.07); // zip pull
        M(new THREE.BoxGeometry(0.56, 0.5, 0.025), Wm, g, 0.55, 3.2, TZ + 0.045); // chest pocket panel (wearer's left)
        M(new THREE.BoxGeometry(0.5, 0.045, 0.03), Wd, g, 0.55, 3.42, TZ + 0.055); // its zip
        M(new THREE.BoxGeometry(0.22, 0.11, 0.03), plastic(0x1d2026, {roughness: 0.5}), g, 0.55, 3.6, TZ + 0.05); // small label patch, no text
        for (const sx of [-1, 1]) M(new THREE.BoxGeometry(0.045, 0.5, 0.03), Wd, g, sx * 0.62, 2.42, TZ + 0.055).rotation.z = sx * -0.3; // hand pockets
        M(rb(2.09, 0.12, 1.09, 0.05), Wd, g, 0, 2.03, 0); // hem binding
        for (const sx of [-1, 1]) M(new THREE.BoxGeometry(0.05, 1.0, 1.09), Wd, g, sx * 1.025, 3.5, 0); // armhole binding
        sleeves(c, white, {len: 1.7, cuff: white, cuffLen: 0.12});
        pants(c, col.pants ?? 0x8a7a5c);
        break;
      }
      case 'police': {
        const sc = col.shirt ?? 0x2c3e66;
        const Sm = cloth(sc),
          Sd = cloth(new THREE.Color(sc).multiplyScalar(0.75).getHex());
        setTorso(c, Sm);
        shirtCollar(g, Sd, {spread: 0.3, len: 0.28});
        vee(g, Sd, {bot: 3.7, w: 0.2});
        tie(g, plastic(col.tie ?? 0x111418, {roughness: 0.45}), {top: 3.92, bot: 3.0, w: 0.18});
        M(new THREE.BoxGeometry(0.1, 1.0, 0.015), Sd, g, 0, 2.5, TZ + 0.01);
        const bm = plastic(0x111111, {roughness: 0.4});
        for (let i = 0; i < 3; i++) button(bm, g, 0, 2.85 - i * 0.3, TZ + 0.03, 0.03);
        for (const sx of [-1, 1]) {
          M(
            ext(
              [
                [-0.22, 0],
                [0.22, 0],
                [0.22, -0.12],
                [0, -0.16],
                [-0.22, -0.12]
              ],
              0.03,
              0.01
            ),
            Sd,
            g,
            sx * 0.52,
            3.28,
            TZ + 0.012
          );
          button(bm, g, sx * 0.52, 3.18, TZ + 0.05, 0.025);
          M(new THREE.BoxGeometry(0.5, 0.05, 0.22), Sd, g, sx * 0.75, 4.02, 0);
        } // epaulets on the shoulder tops
        const badge = new THREE.Shape();
        badge.moveTo(0, 0.17);
        badge.lineTo(0.13, 0.1);
        badge.lineTo(0.13, -0.04);
        badge.quadraticCurveTo(0.1, -0.14, 0, -0.19);
        badge.quadraticCurveTo(-0.1, -0.14, -0.13, -0.04);
        badge.lineTo(-0.13, 0.1);
        badge.closePath();
        const gold = metal(col.badge ?? 0xe0b84a, 0.28);
        M(extShape(badge, 0.035, 0.012), gold, g, 0.52, 3.55, TZ + 0.03);
        button(plastic(0x1f2f5a), g, 0.52, 3.55, TZ + 0.075, 0.05);
        M(new THREE.BoxGeometry(0.32, 0.06, 0.02), metal(0xd8d8e0), g, -0.52, 3.42, TZ + 0.02); // name tag
        sleeves(c, Sm, {len: 1.7, cuff: Sd, cuffLen: 0.1});
        for (const a of [c.RA, c.LA]) {
          const sx = a === c.RA ? 1 : -1;
          const ag = group(c, a);
          const p = M(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 18), plastic(0xd9b44a), ag, sx * 0.54, -0.45, 0);
          p.rotation.z = Math.PI / 2;
          const q = M(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 18), plastic(0x1d2a4a), ag, sx * 0.555, -0.45, 0);
          q.rotation.z = Math.PI / 2;
        }
        pants(c, col.pants ?? 0x1c2540, {stripe: col.stripe ?? 0xd9b44a});
        addBelt(c, col.belt ?? 0x111111, {holster: true, buckle: 0xd8d8d8});
        if (col.cap !== false) addCap(c, 'police', {color: col.capColor ?? 0x1c2540, badge: col.badge ?? 0xe0b84a});
        break;
      }
      case 'hoodie': {
        const hc = col.hoodie ?? 0x3d7bd9;
        const Hm = cloth(hc),
          Hd = cloth(new THREE.Color(hc).multiplyScalar(0.8).getHex());
        const rib = ribbed(new THREE.Color(hc).multiplyScalar(0.9).getHex());
        setTorso(c, Hm);
        const hoodPts = [];
        for (let i = 0; i <= 16; i++) {
          const a = -1.85 + (3.7 * i) / 16;
          hoodPts.push(
            V3(
              Math.sin(a) * 0.62,
              4.06 + 0.05 * Math.cos(a),
              -0.08 + Math.cos(a) * -0.42 + (Math.abs(a) > 1.3 ? (Math.abs(a) - 1.3) * 0.45 : 0)
            )
          );
        }
        M(
          lockGeo(hoodPts, t => 0.2 * (1 - 0.3 * Math.pow(Math.abs(t - 0.5) * 2, 3)), {flat: 0.8, center: V3(0, 3.5, 0), radial: 14}),
          Hm,
          g
        );
        M(rb(1.3, 0.62, 0.3, 0.14), Hm, g, 0, 3.72, -0.56);
        M(
          ext(
            [
              [-0.5, 0],
              [0.5, 0],
              [0, -0.35]
            ],
            0.1,
            0.04
          ),
          Hm,
          g,
          0,
          3.44,
          -0.66
        ).rotation.y = Math.PI;
        front(
          ext(
            [
              [-0.3, 4.0],
              [0.3, 4.0],
              [0.2, 3.86],
              [0, 3.8],
              [-0.2, 3.86]
            ],
            0.01,
            0
          ),
          plastic(0x1b1b1f),
          g,
          0,
          0,
          0.001
        ); // neck opening shadow
        const sm = plastic(col.strings ?? 0xf2f2f2, {roughness: 0.5});
        for (const sx of [-1, 1]) {
          const pts = [
            V3(sx * 0.2, 3.97, TZ + 0.05),
            V3(sx * 0.22, 3.7, TZ + 0.06),
            V3(sx * (0.2 + 0.03 * sx), 3.45, TZ + 0.06),
            V3(sx * 0.24, 3.25, TZ + 0.07)
          ];
          M(
            lockGeo(pts, () => 0.028, {radial: 8, flat: 1}),
            sm,
            g
          );
          M(
            new THREE.CylinderGeometry(0.034, 0.03, 0.12, 10),
            plastic(0xbfbfbf, {metalness: 0.5, roughness: 0.35}),
            g,
            sx * 0.24,
            3.19,
            TZ + 0.07
          );
          M(new THREE.TorusGeometry(0.04, 0.014, 6, 12), metal(0xc8c8c8), g, sx * 0.2, 3.95, TZ + 0.035);
        }
        const pk = [
          [-0.62, 2.22],
          [0.62, 2.22],
          [0.44, 2.92],
          [-0.44, 2.92]
        ];
        front(ext(pk, 0.04, 0.015), Hd, g, 0, 0, 0.004);
        for (const sx of [-1, 1]) {
          const e = [
            [sx * 0.62, 2.22],
            [sx * 0.44, 2.92],
            [sx * 0.4, 2.92],
            [sx * 0.55, 2.26]
          ];
          front(ext(sx > 0 ? e.reverse() : e, 0.05, 0.006), plastic(new THREE.Color(hc).multiplyScalar(0.45)), g, 0, 0, 0.03);
        }
        rimRib(g, rib, 2.1, 0.2);
        sleeves(c, Hm, {len: 1.62, cuff: rib, cuffLen: 0.2});
        pants(c, col.pants ?? 0x33343c);
        if (col.print) addPrint(c, g, col.print, {y: 3.35, size: 0.7});
        break;
      }
      case 'tshirt_print':
      case 'tshirt': {
        const tc = col.shirt ?? 0xf2f2f2;
        const Tm = cloth(tc);
        setTorso(c, Tm);
        const nk = M(
          new THREE.TorusGeometry(0.33, 0.045, 8, 24, Math.PI),
          ribbed(new THREE.Color(tc).multiplyScalar(0.85).getHex()),
          g,
          0,
          4.0,
          0.14
        );
        nk.rotation.x = Math.PI / 2;
        nk.scale.set(1, 1.1, 1);
        if (col.print) addPrint(c, g, col.print, {y: 3.0, size: col.printSize ?? 1.3});
        sleeves(c, Tm, {len: 0.78, band: ribbed(new THREE.Color(tc).multiplyScalar(0.9).getHex())});
        pants(c, col.pants ?? 0x3d5a8a);
        break;
      }
      case 'tank': {
        const tc = col.shirt ?? 0xf2f2f2;
        const Tm = cloth(tc);
        setTorso(c, Tm);
        armsSkin(c);
        const sk = plastic(c.skin ?? 0xf6c89a, {roughness: 0.8});
        const scoop = [];
        for (let i = 0; i <= 12; i++) {
          const a = Math.PI + (Math.PI * i) / 12;
          scoop.push([Math.cos(a) * 0.4, 4.0 + Math.sin(a) * 0.42]);
        }
        front(ext(scoop, 0.008, 0), sk, g, 0, 0, 0.001);
        for (const sx of [-1, 1]) {
          const arm = [
            [sx * 0.66, 4.0],
            [sx * 1.0, 4.0],
            [sx * 1.0, 3.3]
          ];
          for (let i = 1; i < 6; i++) {
            const t = i / 6;
            arm.push([sx * (1 - 0.34 * Math.sin((t * Math.PI) / 2)), 3.3 + 0.7 * (1 - Math.cos((t * Math.PI) / 2))]);
          }
          front(ext(sx > 0 ? arm.reverse() : arm, 0.008, 0), sk, g, 0, 0, 0.001);
          const bk = M(ext(sx > 0 ? [...arm] : [...arm].reverse(), 0.008, 0), sk, g, 0, 0, -TZ - 0.009);
          M(new THREE.BoxGeometry(0.34, 0.01, 1.0), sk, g, sx * 0.83, 4.003, 0);
        }
        if (col.print) addPrint(c, g, col.print, {y: 3.0, size: 1.1});
        pants(c, col.pants ?? 0x3d5a8a);
        break;
      }
      case 'cardigan': {
        setTorso(c, cloth(col.shirt ?? 0xf0ece0));
        const cc = col.cardigan ?? 0x7a4a3a;
        const Cm = cloth(cc),
          rib = ribbed(new THREE.Color(cc).multiplyScalar(0.88).getHex());
        for (const sx of [-1, 1]) {
          const p = [
            [sx * 0.17, 2.0],
            [sx * 1.035, 2.0],
            [sx * 1.035, 3.99],
            [sx * 0.45, 3.99],
            [sx * 0.17, 3.2]
          ];
          M(ext(sx > 0 ? p.reverse() : p, 0.035, 0.012), Cm, g, 0, 0, TZ + 0.004);
          const band = [
            [sx * 0.17, 2.0],
            [sx * 0.27, 2.0],
            [sx * 0.27, 3.22],
            [sx * 0.52, 3.99],
            [sx * 0.43, 3.99],
            [sx * 0.17, 3.24]
          ];
          M(ext(sx > 0 ? band.reverse() : band, 0.05, 0.01), rib, g, 0, 0, TZ + 0.01);
          M(
            ext(
              [
                [-0.22, 0],
                [0.22, 0],
                [0.22, 0.36],
                [-0.22, 0.36]
              ],
              0.03,
              0.012
            ),
            Cm,
            g,
            sx * 0.62,
            2.15,
            TZ + 0.05
          );
          M(new THREE.BoxGeometry(0.46, 0.06, 0.02), rib, g, sx * 0.62, 2.51, TZ + 0.085);
        }
        const back = M(rb(2.07, 2.0, 0.3, 0.1), Cm, g, 0, 3.0, -0.4);
        for (const sx of [-1, 1]) M(rb(0.3, 2.0, 1.07, 0.1), Cm, g, sx * 0.9, 3.0, 0);
        const bm = plastic(col.button ?? 0xe8dcc0, {roughness: 0.35});
        for (let i = 0; i < 5; i++) button(bm, g, -0.22, 2.25 + i * 0.22, TZ + 0.075, 0.035);
        rimRib(g, rib, 2.07, 0.16);
        sleeves(c, Cm, {len: 1.66, cuff: rib, cuffLen: 0.16});
        pants(c, col.pants ?? 0x5a5a62);
        break;
      }
      case 'apron': {
        if (col.under !== false) {
          setTorso(c, cloth(col.shirt ?? 0xf2f2f2));
          sleeves(c, cloth(col.shirt ?? 0xf2f2f2), {len: 0.8});
          pants(c, col.pants ?? 0x2b2b33);
        }
        const ac = col.apron ?? 0x2f6d4a;
        const A = cloth(ac),
          Ad = cloth(new THREE.Color(ac).multiplyScalar(0.75).getHex());
        front(
          ext(
            [
              [-0.5, 3.9],
              [0.5, 3.9],
              [0.6, 2.9],
              [0.75, 2.0],
              [-0.75, 2.0],
              [-0.6, 2.9]
            ],
            0.03,
            0.012
          ),
          A,
          g
        );
        M(rb(2.07, 0.1, 1.07, 0.04), Ad, g, 0, 2.92, 0); // waist tie around the body
        const bow = M(new THREE.TorusGeometry(0.1, 0.035, 8, 14), Ad, g, -0.12, 2.92, -0.56);
        const bow2 = M(new THREE.TorusGeometry(0.1, 0.035, 8, 14), Ad, g, 0.12, 2.92, -0.56);
        for (const sx of [-1, 1]) M(new THREE.BoxGeometry(0.08, 0.3, 0.02), Ad, g, sx * 0.46, 4.02, TZ - 0.06).rotation.x = -0.6; // neck strap
        front(
          ext(
            [
              [-0.32, 2.2],
              [0.32, 2.2],
              [0.32, 2.6],
              [-0.32, 2.6]
            ],
            0.03,
            0.01
          ),
          Ad,
          g,
          0,
          0,
          0.045
        );
        M(new THREE.BoxGeometry(0.012, 0.38, 0.01), plastic(0x0f0f0f), g, 0, 2.4, TZ + 0.09);
        const skirt = new THREE.Group();
        skirt.position.set(0, 2.02, 0);
        skirt.userData.detail = true;
        g.add(skirt);
        reg(c).skirt = skirt;
        M(
          ext(
            [
              [-0.75, 0],
              [0.75, 0],
              [0.78, -1.0],
              [-0.78, -1.0]
            ],
            0.03,
            0.012
          ),
          A,
          skirt,
          0,
          0,
          TZ + 0.04
        );
        M(
          ext(
            [
              [-0.7, -0.86],
              [0.7, -0.86],
              [0.7, -0.82],
              [-0.7, -0.82]
            ],
            0.012,
            0
          ),
          Ad,
          skirt,
          0,
          0,
          TZ + 0.085
        );
        break;
      }
      case 'dress': {
        const dc = col.dress ?? 0xd0405a;
        const Dm = cloth(dc),
          Dd = cloth(new THREE.Color(dc).multiplyScalar(0.8).getHex());
        setTorso(c, Dm);
        armsSkin(c);
        const sk = plastic(c.skin ?? 0xf6c89a, {roughness: 0.8});
        const scoop = [];
        for (let i = 0; i <= 12; i++) {
          const a = Math.PI + (Math.PI * i) / 12;
          scoop.push([Math.cos(a) * 0.36, 4.0 + Math.sin(a) * 0.3]);
        }
        front(ext(scoop, 0.008, 0), sk, g, 0, 0, 0.001);
        M(rb(2.08, 0.2, 1.08, 0.06), cloth(col.sash ?? 0xf4f0e6), g, 0, 2.62, 0);
        const sashM = cloth(col.sash ?? 0xf4f0e6);
        for (const sx of [-1, 1]) {
          const l = M(new THREE.TorusGeometry(0.1, 0.04, 8, 16), sashM, g, 0.45 + sx * 0.1, 2.64, TZ + 0.1);
          l.scale.set(1.1, 0.7, 0.6);
          l.rotation.z = sx * 0.3;
          M(new THREE.BoxGeometry(0.06, 0.22, 0.03), sashM, g, 0.45 + sx * 0.05, 2.5, TZ + 0.1).rotation.z = sx * 0.25;
        }
        M(rb(0.09, 0.11, 0.07, 0.02), sashM, g, 0.45, 2.63, TZ + 0.12);
        const skirt = new THREE.Group();
        skirt.position.set(0, 2.55, 0);
        skirt.userData.detail = true;
        skirt.userData.kind = 'dress';
        g.add(skirt);
        reg(c).skirt = skirt;
        const prof2 = [];
        for (let i = 0; i <= 12; i++) {
          const t = i / 12;
          prof2.push(new THREE.Vector2(1.0 + 0.42 * Math.pow(t, 1.3), -t * 1.55));
        }
        const lg = new THREE.LatheGeometry(prof2, 48);
        const p = lg.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i),
            y = p.getY(i),
            z = p.getZ(i);
          const a = Math.atan2(z, x);
          const t = -y / 1.55;
          const k = 1 + 0.045 * t * Math.sin(a * 12);
          p.setXYZ(i, x * k * 1.04, y, z * k * 0.6);
        }
        lg.computeVertexNormals();
        const sm = M(
          lg,
          new THREE.MeshStandardMaterial({
            color: dc,
            roughness: 0.66,
            normalMap: weaveNormal(),
            normalScale: new THREE.Vector2(0.35, 0.35),
            side: THREE.DoubleSide
          }),
          skirt
        );
        const hem = M(new THREE.TorusGeometry(1.0, 0.04, 6, 48), Dd, skirt, 0, -1.53, 0);
        hem.rotation.x = Math.PI / 2;
        hem.scale.set(1.42 * 1.04, 1.42 * 0.6, 1);
        sleeves(c, Dm, {len: 0.5, puff: true});
        for (const l of [c.RL, c.LL]) {
          const lm = limbMesh(l);
          if (lm) swapMat(c, lm, col.legs != null ? cloth(col.legs) : plastic(c.skin ?? 0xf6c89a, {roughness: 0.8}));
        }
        const lap = new THREE.Group();
        lap.visible = false;
        lap.userData.detail = true;
        g.add(lap);
        reg(c).lap = lap; // used by sync() when seated
        M(rb(2.12, 0.12, 1.4, 0.05), Dm, lap, 0, 2.54, 0.62);
        M(rb(2.12, 0.62, 0.1, 0.05), Dm, lap, 0, 2.26, 1.33);
        M(new THREE.BoxGeometry(2.0, 0.05, 0.02), Dd, lap, 0, 1.97, 1.385);
        break;
      }
      default:
        break;
    }
    return g;
  }
  function removeOutfit(c) {
    const R = reg(c);
    R.outfit.forEach(dispose);
    R.outfit = [];
    R.skirt = null;
    R.lap = null;
    for (const s of R.swaps) s.mesh.material = s.mat;
    R.swaps = [];
  }
  function addPrint(c, g, print, {y = 3, size = 1.2} = {}) {
    const t = print.isTexture ? print : new THREE.CanvasTexture(print);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({
      map: t,
      transparent: true,
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      depthWrite: false
    });
    const asp = t.image && t.image.height ? t.image.height / t.image.width : 1;
    return front(new THREE.PlaneGeometry(size, size * asp), m, g, 0, y, 0.052);
  }
  // keep dress/apron skirts out of the legs when sitting/running; call after posing
  function sync(c) {
    const R = c.detail;
    const s = R && R.skirt;
    if (!s) return;
    const a = c.RL.rotation.x,
      b = c.LL.rotation.x;
    const seated = Math.max(a, b) < -1;
    if (s.userData.kind === 'dress') {
      s.visible = !seated;
      if (R.lap) R.lap.visible = seated;
      s.rotation.x = 0;
      return;
    }
    s.rotation.x = seated ? Math.min(a, b) * 0.92 : 0;
  }

  // ================================================================ ACCESSORIES
  function acc(c, name, parent) {
    const R = reg(c);
    dispose(R.acc[name]);
    const g = new THREE.Group();
    g.userData.detail = true;
    g.name = name;
    (parent || c.root).add(g);
    return (R.acc[name] = g);
  }
  function addShoes(c, color = 0x1a1a1a, {style = 'dress', sole} = {}) {
    for (const l of [c.RL, c.LL])
      for (const ch of [...l.children]) if (ch.isMesh && !ch.userData.detail && Math.abs(ch.position.y + 1.85) < 0.01) l.remove(ch);
    const R = reg(c);
    (R.shoes || []).forEach(dispose);
    R.shoes = [];
    const up = plastic(color, {roughness: style === 'dress' ? 0.3 : 0.55});
    const so = plastic(sole ?? (style === 'sneaker' ? 0xf4f4f4 : 0x141414), {roughness: 0.7});
    for (const l of [c.RL, c.LL]) {
      const g = new THREE.Group();
      g.userData.detail = true;
      l.add(g);
      R.shoes.push(g);
      if (style === 'boot') {
        M(rb(1.08, 0.7, 1.12, 0.12), up, g, 0, -1.62, 0.03);
        M(rb(1.1, 0.16, 1.22, 0.05), so, g, 0, -1.94, 0.07);
        continue;
      }
      M(rb(1.07, 0.34, 1.12, 0.12), up, g, 0, -1.78, 0.04);
      const toe = M(new THREE.SphereGeometry(0.5, 20, 10, 0, TAU, 0, Math.PI / 2), up, g, 0, -1.92, 0.34);
      toe.scale.set(1.06, 0.5, 0.58);
      M(rb(1.1, style === 'sneaker' ? 0.16 : 0.1, 1.3, 0.04), so, g, 0, style === 'sneaker' ? -1.94 : -1.97, 0.1);
      if (style === 'sneaker') {
        for (let i = 0; i < 3; i++)
          M(new THREE.BoxGeometry(0.36, 0.04, 0.06), plastic(0xffffff), g, 0, -1.58 - i * 0.06, 0.42 + i * 0.1).rotation.x = -0.6;
        for (const sx of [-1, 1]) {
          const s = M(new THREE.BoxGeometry(0.02, 0.08, 0.5), plastic(0xffffff), g, sx * 0.54, -1.8, 0.05);
          s.rotation.x = -0.35;
        }
      } else
        M(new THREE.BoxGeometry(0.6, 0.02, 0.3), plastic(new THREE.Color(color).multiplyScalar(0.6)), g, 0, -1.6, 0.32).rotation.x = -0.3;
    }
  }
  function addBelt(c, color = 0x1a1410, {buckle = 0xd0b060, holster = false, y = 2.08} = {}) {
    const g = acc(c, 'belt', c.root);
    M(rb(2.08, 0.2, 1.08, 0.05), plastic(color, {roughness: 0.45}), g, 0, y, 0);
    const bk = metal(buckle);
    M(rb(0.3, 0.2, 0.05, 0.02), bk, g, 0, y, 0.545);
    M(rb(0.18, 0.1, 0.06, 0.02), plastic(color), g, 0, y, 0.56);
    for (const sx of [-1, 1])
      M(new THREE.BoxGeometry(0.06, 0.22, 0.03), plastic(new THREE.Color(color).multiplyScalar(0.7)), g, sx * 0.7, y, 0.545);
    if (holster) {
      const h = group(c, c.LL, 'acc');
      reg(c).acc.holster && dispose(reg(c).acc.holster);
      reg(c).acc.holster = h;
      M(rb(0.18, 0.55, 0.4, 0.05), plastic(0x0e0e0e, {roughness: 0.4}), h, -0.6, -0.3, 0.05);
      M(rb(0.16, 0.28, 0.16, 0.05), plastic(0x2a2a2a, {roughness: 0.35}), h, -0.6, 0.02, -0.05);
      M(rb(0.2, 0.08, 0.44, 0.03), plastic(0x222222), h, -0.6, -0.1, 0.05);
    }
    return g;
  }
  function addCap(c, kind = 'police', {color = 0x1c2540, badge = 0xe0b84a, lift = 0} = {}) {
    const g = acc(c, 'cap', c.headGroup);
    g.position.y = lift;
    const m = cloth(color);
    const blk = plastic(0x0b0b0e, {roughness: 0.2});
    if (kind === 'police') {
      const band = M(new THREE.CylinderGeometry(0.79, 0.79, 0.3, 40), m, g, 0, 0.64, 0);
      band.scale.set(1, 1, 0.98);
      M(new THREE.CylinderGeometry(0.79 * 1.005, 0.79 * 1.005, 0.07, 40), blk, g, 0, 0.56, 0).scale.set(1, 1, 0.98);
      const top = M(new THREE.CylinderGeometry(0.98, 0.8, 0.2, 40), m, g, 0, 0.88, -0.04);
      top.scale.set(1, 1, 0.96);
      M(new THREE.CylinderGeometry(0.96, 0.98, 0.05, 40), m, g, 0, 1.0, -0.04);
      const visor = M(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 32, 1, false, -Math.PI / 2, Math.PI), blk, g, 0, 0.52, 0.55);
      visor.scale.set(1.15, 1, 0.75);
      visor.rotation.x = 0.28;
      const sh = new THREE.Shape();
      sh.moveTo(0, 0.16);
      sh.lineTo(0.13, 0.06);
      sh.lineTo(0.11, -0.1);
      sh.lineTo(0, -0.16);
      sh.lineTo(-0.11, -0.1);
      sh.lineTo(-0.13, 0.06);
      sh.closePath();
      M(extShape(sh, 0.03, 0.012), metal(badge, 0.28), g, 0, 0.72, 0.77);
      M(new THREE.BoxGeometry(1.2, 0.03, 0.02), metal(badge), g, 0, 0.58, 0.785);
    } else {
      const dome = M(new THREE.SphereGeometry(0.8, 32, 14, 0, TAU, 0, Math.PI / 2), m, g, 0, 0.5, -0.02);
      dome.scale.set(1, 0.75, 1);
      const brim = M(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 32, 1, false, -Math.PI / 2, Math.PI), m, g, 0, 0.52, 0.62);
      brim.scale.set(1.1, 1, 0.9);
      M(new THREE.SphereGeometry(0.07, 10, 8), m, g, 0, 1.1, -0.02);
    }
    return g;
  }
  function addGlasses(c, style = 'round', {color = 0x111111, lens} = {}) {
    const g = acc(c, 'glasses', c.headGroup);
    const fm = style === 'aviator' ? metal(0xd2b25a, 0.25) : plastic(color, {roughness: 0.3});
    const lm = new THREE.MeshStandardMaterial({
      color: lens ?? (style === 'shades' || style === 'aviator' ? 0x15181f : 0xcfe6ff),
      roughness: 0.08,
      metalness: 0.2,
      transparent: style !== 'shades' && style !== 'aviator',
      opacity: 0.35
    });
    const z = 0.68,
      y = 0.1;
    for (const sx of [-1, 1]) {
      const x = sx * 0.3;
      if (style === 'round') {
        M(new THREE.TorusGeometry(0.17, 0.03, 8, 28), fm, g, x, y, z);
        M(new THREE.CircleGeometry(0.16, 24), lm, g, x, y, z - 0.005);
      } else if (style === 'aviator') {
        const r = M(new THREE.TorusGeometry(0.18, 0.022, 8, 28), fm, g, x, y, z);
        r.scale.set(1.1, 0.95, 1);
        const l = M(new THREE.CircleGeometry(0.175, 24), lm, g, x, y - 0.01, z - 0.004);
        l.scale.set(1.1, 0.95, 1);
      } else {
        const w = style === 'shades' ? 0.46 : 0.4,
          h = style === 'shades' ? 0.26 : 0.28;
        const s = new THREE.Shape();
        s.moveTo(-w / 2, -h / 2);
        s.lineTo(w / 2, -h / 2);
        s.lineTo(w / 2, h / 2);
        s.lineTo(-w / 2, h / 2);
        s.closePath();
        if (style !== 'shades') {
          const hole = new THREE.Path();
          hole.moveTo(-w / 2 + 0.05, -h / 2 + 0.05);
          hole.lineTo(-w / 2 + 0.05, h / 2 - 0.05);
          hole.lineTo(w / 2 - 0.05, h / 2 - 0.05);
          hole.lineTo(w / 2 - 0.05, -h / 2 + 0.05);
          hole.closePath();
          s.holes.push(hole);
        }
        M(extShape(s, 0.035, 0.01), style === 'shades' ? plastic(0x0a0a0a, {roughness: 0.12, metalness: 0.3}) : fm, g, x, y, z - 0.02);
        if (style !== 'shades') M(new THREE.PlaneGeometry(w - 0.08, h - 0.08), lm, g, x, y, z - 0.005);
      }
      M(new THREE.BoxGeometry(0.03, 0.04, 0.32), fm, g, sx * 0.68, y + 0.05, 0.53);
    }
    M(new THREE.BoxGeometry(0.2, 0.04, 0.03), fm, g, 0, y + 0.06, z + 0.005);
    return g;
  }
  function addWatch(c, {band = 0x222222, face = 0xeaeaea, arm = 'LA'} = {}) {
    const g = acc(c, 'watch', c[arm]);
    const sx = arm === 'RA' ? 1 : -1;
    M(rb(1.05, 0.13, 1.05, 0.04), plastic(band, {roughness: 0.4}), g, 0, -1.55, 0);
    const f = M(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 20), metal(0xc8c8cc), g, 0, -1.55, 0.53);
    f.rotation.x = Math.PI / 2;
    const d = M(new THREE.CircleGeometry(0.13, 20), plastic(face, {roughness: 0.2}), g, 0, -1.55, 0.565);
    return g;
  }
  function addHeadset(c, {color = 0x1d1d22, accent = 0x37d67a, mic = true} = {}) {
    const g = acc(c, 'headset', c.headGroup);
    const m = plastic(color, {roughness: 0.4}),
      a = plastic(accent, {roughness: 0.4});
    const arc = [];
    for (let i = 0; i <= 16; i++) {
      const t = -Math.PI / 2 + (Math.PI * i) / 16;
      arc.push(V3(Math.sin(t) * 0.86, 0.05 + Math.cos(t) * 0.95, -0.02));
    }
    M(
      lockGeo(arc, () => 0.06, {radial: 8, flat: 0.5, center: V3(0, 0, 0)}),
      m,
      g
    );
    for (const sx of [-1, 1]) {
      const cup = M(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 24), m, g, sx * 0.8, 0.02, 0);
      cup.rotation.z = Math.PI / 2;
      const ring = M(new THREE.TorusGeometry(0.27, 0.03, 8, 24), a, g, sx * 0.89, 0.02, 0);
      ring.rotation.y = Math.PI / 2;
    }
    if (mic) {
      M(
        lockGeo([V3(-0.86, -0.05, 0.1), V3(-0.82, -0.28, 0.4), V3(-0.55, -0.4, 0.68), V3(-0.25, -0.38, 0.76)], () => 0.025, {
          radial: 6,
          flat: 1
        }),
        m,
        g
      );
      M(new THREE.SphereGeometry(0.06, 12, 8), a, g, -0.24, -0.38, 0.76);
    }
    return g;
  }

  return {
    addHair,
    addOutfit,
    removeOutfit,
    addShoes,
    addBelt,
    addCap,
    addGlasses,
    addWatch,
    addHeadset,
    sync,
    HAIR_STYLES: ['wavy', 'swept', 'curly', 'slick', 'messy', 'bob', 'ponytail', 'bun', 'buzz', 'long_wavy', 'afro'],
    OUTFITS: ['suit', 'waistcoat', 'fleecevest', 'police', 'hoodie', 'tshirt_print', 'tank', 'cardigan', 'apron', 'dress'],
    _util: {rng, cloth, plastic, hairMats, S, lockGeo, weaveNormal, fuzzMap}
  };
}
