// reelkit/fastlook/poly.js: low-poly people and props. Few big flat facets, each a slightly different shade.
//   const K = makePoly(S);  const p = K.person({...}); p.pose({...})
// blend two poses; numbers and arrays mix, everything else switches halfway
export const mixPose = (a, b, k) => { const o = {...a}; for (const q in b) { const x = a[q], y = b[q]; o[q] = x === undefined || typeof y === 'string' ? (k > 0.5 ? y : x ?? y) : Array.isArray(y) ? (Array.isArray(x) ? y.map((v, i) => (Array.isArray(v) ? v.map((w, j) => x[i][j] + (w - x[i][j]) * k) : x[i] + (v - x[i]) * k)) : y) : Array.isArray(x) ? x.map(v => v + (y - v) * k) : x + (y - x) * k; } return o; };

export function makePoly(S, {jitter = 0.07} = {}) {
  const {THREE, group, V, lerp} = S;
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647), (seed - 1) / 2147483646);
  const mats = new Map();
  const matOf = (rough, glow) => {
    const k = rough + '|' + glow;
    if (!mats.has(k)) {
      const m = S.mat(0xffffff, 1, {rough, vertexColors: true, flatShading: true, side: THREE.DoubleSide});
      if (glow) (m.emissive = new THREE.Color(0xffffff)), (m.emissiveIntensity = 0), (m.onBeforeCompile = s => (s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb * ${glow.toFixed(2)};`))), (m.customProgramCacheKey = () => 'glow' + glow);
      mats.set(k, m);
    }
    return mats.get(k);
  };
  // geometry + colour -> faceted mesh. col: hex, or (centroid, normal) => hex
  function f(geo, col, parent, x = 0, y = 0, z = 0, {rough = 0.8, j = jitter, glow = 0, cast = true} = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, c = new Float32Array(p.count * 3), C = new THREE.Color();
    const a = V(0, 0, 0), b = V(0, 0, 0), d = V(0, 0, 0), n = V(0, 0, 0);
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); d.fromBufferAttribute(p, i + 2);
      if (typeof col === 'function') { n.copy(b).sub(a).cross(d.clone().sub(a)).normalize(); C.set(col(a.clone().add(b).add(d).divideScalar(3), n)); } else C.set(col);
      C.multiplyScalar(1 + (rnd() - 0.5) * 2 * j);
      for (let k = 0; k < 3; k++) C.toArray(c, (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, matOf(rough, glow));
    m.position.set(x, y, z);
    m.castShadow = cast && !glow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (w, h, d, col, p, x, y, z, o) => f(new THREE.BoxGeometry(w, h, d), col, p, x, y, z, o);
  const cyl = (a, b, h, n, col, p, x, y, z, o) => f(new THREE.CylinderGeometry(a, b, h, n), col, p, x, y, z, o);
  const ico = (r, d, col, p, x, y, z, sx = 1, sy = 1, sz = 1, o = {}) => { const m = f(new THREE.IcosahedronGeometry(r, d), col, p, x, y, z, o); m.scale.set(sx, sy, sz); return m; };
  const lathe = (pts, n, col, p, x, y, z, o) => f(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), n), col, p, x, y, z, o);
  const tri = (pts, faces, col, p, x = 0, y = 0, z = 0, o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat().flatMap(i => pts[i]), 3)); return f(g, col, p, x, y, z, o); };
  const flat = (pts, col, p, x, y, z, o) => { const s = new THREE.Shape(pts.map(q => new THREE.Vector2(...q))); return f(new THREE.ShapeGeometry(s), col, p, x, y, z, {j: 0.02, ...o}); };
  // rings of half outlines [y, z0, [x1,z1], [x2,z2] ..., zBack] mirrored into a closed skin
  function loft(rings, col, parent, {top, bottom, ...o} = {}) {
    const full = rings.map(([y, z0, ...r]) => { const zb = r.pop(); return [[0, y, z0], ...r.map(([x, z]) => [x, y, z]), [0, y, zb], ...r.slice().reverse().map(([x, z]) => [-x, y, z])]; });
    const pts = [], fc = [], n = full[0].length;
    full.forEach(r => pts.push(...r));
    for (let i = 0; i < full.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + ((k + 1) % n), c = a + n, d = b + n; (k < n / 2) ? fc.push([a, b, d], [a, d, c]) : fc.push([a, b, c], [b, d, c]); }
    const cap = (i, pt, up) => { const c = pts.push(pt) - 1; for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + ((k + 1) % n); fc.push(up ? [a, b, c] : [b, a, c]); } };
    if (top) cap(full.length - 1, top, true);
    if (bottom) cap(0, bottom, false);
    return tri(pts, fc, col, parent, 0, 0, 0, o);
  }

  const HEAD = [
    [-0.02, 0.44, [0.12, 0.43], [0.2, 0.28], [0.27, 0.02], [0.27, -0.2], -0.28],
    [0.1, 0.57, [0.17, 0.53], [0.33, 0.34], [0.42, 0.03], [0.4, -0.28], -0.42],
    [0.3, 0.57, [0.19, 0.55], [0.41, 0.36], [0.5, 0.04], [0.49, -0.36], -0.56],
    [0.48, 0.58, [0.2, 0.56], [0.45, 0.39], [0.54, 0.05], [0.54, -0.4], -0.64],
    [0.68, 0.57, [0.22, 0.55], [0.49, 0.41], [0.56, 0.06], [0.57, -0.43], -0.68],
    [0.85, 0.5, [0.24, 0.47], [0.47, 0.37], [0.55, 0.06], [0.58, -0.44], -0.7],
    [1.0, 0.61, [0.23, 0.59], [0.48, 0.42], [0.55, 0.05], [0.58, -0.44], -0.7],
    [1.22, 0.57, [0.21, 0.54], [0.44, 0.37], [0.51, 0.04], [0.54, -0.42], -0.64],
    [1.42, 0.38, [0.16, 0.36], [0.32, 0.24], [0.38, 0], [0.38, -0.3], -0.42]
  ];
  const grow = (R, k, y0 = 0.7, dz = 0) => R.map(([y, z0, ...r]) => { const zb = r.pop(); return [y0 + (y - y0) * k, z0 * k + dz, ...r.map(([x, z]) => [x * k, z * k + dz]), zb * k + dz]; });
  const sh = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

  function person(o) {
    const g = group(), body = group(g), head = group(body, 0, 2.75, 0.02), J = {};
    const {skin, hair, top} = o, fem = !!o.fem, w = fem ? 0.84 : 1;
    head.scale.setScalar(o.headScale ?? 1.22);
    // torso
    const T = [
      [-0.3, 0.52, [0.55, 0.45], [0.92, 0.1], [0.6, -0.42], -0.5],
      [0.55, 0.5, [0.52, 0.44], [fem ? 0.78 : 0.94, 0.06], [0.58, -0.4], -0.48],
      [1.35, fem ? 0.74 : 0.62, [0.58, fem ? 0.68 : 0.56], [1.1, 0.05], [0.7, -0.44], -0.52],
      [1.95, 0.52, [0.6, 0.47], [1.32, 0], [0.75, -0.42], -0.48],
      [2.3, 0.34, [0.45, 0.3], [1.14, -0.04], [0.6, -0.36], -0.4],
      [2.48, 0.18, [0.24, 0.12], [0.34, -0.06], [0.24, -0.26], -0.3]
    ].map(([y, z, ...r]) => { const b = r.pop(); return [y, z, ...r.map(([x, q]) => [x * w, q]), b]; });
    const chest = o.dress ? c => (c.y > 1.72 && c.z > -0.9 ? skin : top) : top;
    loft(T, chest, body, {bottom: [0, -0.35, 0]});
    cyl(0.25, 0.32, 0.6, 7, sh(skin, 0.86), body, 0, 2.62, -0.04);
    if (o.suit) {
      const z = 0.03;
      tri([[0, 0.75, 0.56 + z], [0.38, 2.42, 0.2 + z], [0, 2.3, 0.4 + z], [-0.38, 2.42, 0.2 + z], [0, 1.4, 0.6 + z]], [[0, 1, 4], [4, 1, 2], [0, 4, 3], [4, 2, 3]], 0xf4ead8, body);
      tri([[0, 0.85, 0.7 + z], [0.13, 1.1, 0.74 + z], [0.07, 2.2, 0.53 + z], [-0.07, 2.2, 0.53 + z], [-0.13, 1.1, 0.74 + z]], [[0, 1, 2], [0, 2, 3], [0, 3, 4]], o.tie ?? 0xd9a02e, body);
      box(0.2, 0.18, 0.14, o.tie ?? 0xd9a02e, body, 0, 2.27, 0.42);
      for (const s of [-1, 1]) tri([[s * 0.02, 0.7, 0.6 + z], [s * 0.3, 2.44, 0.26 + z], [s * 0.52, 2.38, 0.24 + z], [s * 0.66, 1.75, 0.55 + z], [s * 0.5, 1.68, 0.61 + z], [s * 0.56, 1.52, 0.62 + z]], [[0, 5, 4], [0, 4, 1], [4, 3, 1], [3, 2, 1]], sh(top, 1.35), body);
    }
    if (o.dress) for (const s of [-1, 1]) tri([[s * 0.4, 1.6, 0.68], [s * 0.54, 1.6, 0.66], [s * 0.48, 2.34, 0.3], [s * 0.38, 2.38, 0.28]], [[0, 1, 2], [0, 2, 3]], top, body);
    if (o.hoodie) { const h = f(new THREE.TorusGeometry(0.46, 0.2, 5, 9), top, body, 0, 2.42, -0.02); h.rotation.x = Math.PI / 2 - 0.25; for (const s of [-1, 1]) box(0.05, 0.7, 0.05, 0xf4ead8, body, s * 0.18, 1.9, 0.58).rotation.x = -0.3; }
    // head
    loft(HEAD, (c, n) => (c.y < 0.72 && c.y > 0.42 && Math.abs(c.x) > 0.24 && c.z > 0.36 ? o.cheek ?? sh(skin, 0.95) : c.y < 0.08 ? sh(skin, 0.85) : skin), head, {top: [0, 1.5, -0.05], bottom: [0, -0.05, 0.05]});
    tri([[0, 0.95, 0.56], [0, 0.61, 0.84], [0.14, 0.55, 0.57], [-0.14, 0.55, 0.57], [0, 0.52, 0.62]], [[0, 1, 2], [0, 3, 1], [1, 4, 2], [1, 3, 4]], sh(skin, 1.06), head);
    for (const s of [-1, 1]) { const e = tri([[0, 0.12, 0.1], [0.06, 0.2, -0.08], [0, -0.14, 0.05], [0.1, 0.02, -0.06]], [[0, 1, 3], [0, 3, 2], [1, 2, 3]], sh(skin, 0.92), head, s * 0.55, 0.7, 0); e.scale.set(s * 1.3, 1.2, 1.2); }
    J.eyes = [-1, 1].map(s => {
      const e = group(head, s * 0.27, 0.83, 0.5); e.rotation.y = s * 0.3; e.scale.setScalar(1.22);
      flat([[-0.17, 0], [-0.09, 0.085], [0.08, 0.09], [0.17, 0.01], [0.08, -0.07], [-0.08, -0.07]], 0xfaf6ee, e, 0, 0, 0.0, {rough: 0.4});
      const ir = group(e, 0, 0, 0.012);
      flat([0, 1, 2, 3, 4, 5].map(i => [Math.cos(i * 1.047) * 0.072, Math.sin(i * 1.047) * 0.078]), o.iris ?? 0x4a2f1c, ir, 0, 0, 0, {rough: 0.3});
      flat([0, 1, 2, 3].map(i => [Math.cos(i * 1.571) * 0.036, Math.sin(i * 1.571) * 0.036]), 0x120c0c, ir, 0, 0, 0.006, {rough: 0.2});
      flat([[0.012, 0.012], [0.042, 0.02], [0.03, 0.045]], 0xffffff, ir, 0, 0, 0.012, {glow: 0.6});
      const lid = tri([[-0.2, 0, 0.0], [-0.1, 0.0, 0.04], [0.09, 0.0, 0.04], [0.2, 0, 0.0], [0.1, 0.17, 0], [-0.1, 0.17, 0]], [[0, 1, 5], [1, 2, 4], [1, 4, 5], [2, 3, 4]], sh(o.lid ?? skin, o.lid ? 1 : 0.84), e, 0, 0, 0.012);
      const lash = tri([[-0.22, 0.01, 0.0], [-0.1, 0.0, 0.05], [0.09, 0.0, 0.05], [0.22, 0.01, 0.0], [0.1, 0.035, 0.05], [-0.1, 0.035, 0.05]], [[0, 1, 5], [1, 2, 4], [1, 4, 5], [2, 3, 4]], fem ? 0x1b1214 : sh(skin, 0.45), lid, 0, 0, 0.004);
      const b = tri([[-0.2, -0.03, 0], [-0.02, 0.03, 0.05], [0.2, -0.02, 0], [0.18, 0.05, 0.0], [-0.02, fem ? 0.075 : 0.115, 0.04], [-0.2, fem ? 0.02 : 0.05, 0]], [[0, 1, 4], [0, 4, 5], [1, 2, 3], [1, 3, 4]], sh(hair, 0.8), head, s * 0.27, 1.02, 0.62);
      b.rotation.y = s * 0.3;
      return {ir, lid, b, s};
    });
    const lip = o.lips ?? sh(skin, 0.62), dk = 0x3a1414, m = {};
    const mg = group(head, 0, 0.33, 0.585);
    const mk = k => (m[k] = group(mg));
    { const q = mk('smirk'); flat([[-0.17, -0.01], [0.02, -0.02], [0.2, 0.07], [0.04, 0.015], [-0.02, 0.01]], dk, q, 0, 0, 0.006); flat([[-0.17, -0.01], [-0.02, 0.01], [0.04, 0.015], [0.2, 0.07], [0.06, 0.06], [-0.03, 0.05]], lip, q, 0, 0, 0); flat([[-0.12, -0.02], [0.02, -0.02], [0.14, 0.03], [0.05, -0.07], [-0.06, -0.075]], sh(lip, 1.12), q, 0, 0, 0.003); }
    { const q = mk('smile'); flat([[-0.24, 0.07], [-0.1, 0.02], [0.1, 0.02], [0.24, 0.07], [0.12, -0.1], [-0.12, -0.1]], lip, q, 0, 0, 0); flat([[-0.19, 0.045], [-0.09, 0.01], [0.09, 0.01], [0.19, 0.045], [0.1, -0.055], [-0.1, -0.055]], 0xfaf6ee, q, 0, 0, 0.01); }
    { const q = mk('grit'); flat([[-0.25, 0.05], [-0.12, 0.1], [0.12, 0.1], [0.25, 0.05], [0.24, -0.09], [0.12, -0.12], [-0.12, -0.12], [-0.24, -0.09]], dk, q, 0, 0, 0); for (let i = 0; i < 5; i++) for (const r of [0, 1]) flat([[-0.036, -0.036], [0.036, -0.036], [0.036, 0.036], [-0.036, 0.036]], 0xfaf6ee, q, -0.164 + i * 0.082, r ? 0.036 : -0.046, 0.012, {j: 0.05}); }
    { const q = mk('flat'); flat([[-0.17, -0.02], [0, 0.0], [0.17, -0.02], [0.05, 0.05], [-0.05, 0.05]], lip, q, 0, 0, 0); flat([[-0.13, -0.02], [0, 0.0], [0.13, -0.02], [0.06, -0.07], [-0.06, -0.07]], sh(lip, 1.12), q, 0, 0, 0.003); }
    { const q = mk('talk'); flat([[-0.2, 0.07], [-0.08, 0.1], [0.08, 0.1], [0.2, 0.07], [0.13, -0.13], [-0.13, -0.13]], lip, q, 0, 0, 0); flat([[-0.16, 0.055], [-0.07, 0.075], [0.07, 0.075], [0.16, 0.055], [0.1, -0.1], [-0.1, -0.1]], dk, q, 0, 0, 0.008); flat([[-0.14, 0.055], [0.14, 0.055], [0.11, 0.015], [-0.11, 0.015]], 0xfaf6ee, q, 0, 0, 0.014); flat([[-0.07, -0.09], [0.07, -0.09], [0.05, -0.045], [-0.05, -0.045]], 0xc4524c, q, 0, 0, 0.014); }
    { const q = mk('oh'); const oct = (r, y) => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * 0.785 + 0.39) * r, Math.sin(i * 0.785 + 0.39) * r * y]); flat(oct(0.12, 1.15), lip, q, 0, -0.01, 0); flat(oct(0.08, 1.2), dk, q, 0, -0.01, 0.008); }
    { const q = mk('grin'); flat([[-0.2, -0.02], [0.0, -0.01], [0.17, 0.04], [0.3, 0.16], [0.24, -0.02], [0.08, -0.12], [-0.08, -0.11]], dk, q, 0, 0, 0); flat([[-0.17, -0.025], [0.0, -0.02], [0.16, 0.03], [0.26, 0.11], [0.21, -0.015], [0.07, -0.095], [-0.07, -0.09]], 0xfaf6ee, q, 0, 0, 0.008); for (let i = 0; i < 4; i++) flat([[0, 0], [0.01, 0], [0.01, 0.1], [0, 0.1]], 0xb9a99c, q, -0.08 + i * 0.075, -0.095 + i * 0.016, 0.012); }
    J.mouth = m;
    // hair
    const hp = {rough: 0.55, j: jitter * 1.5};
    if (o.hairStyle === 'quiff') {
      loft(grow(HEAD, 1.09, 0.9, -0.05).slice(4).map((r, i) => (i < 2 ? [r[0], 0.0, [0.3, 0.0], [0.5, 0.02], ...r.slice(4)] : i === 2 ? [r[0] + 0.12, 0.42, [0.24, 0.42], [0.47, 0.3], ...r.slice(4)] : r)), hair, head, {top: [0, 1.62, -0.05], ...hp});
      tri([[-0.5, 1.18, 0.42], [0.5, 1.24, 0.36], [-0.34, 1.42, 0.78], [0.12, 1.62, 0.84], [0.5, 1.6, 0.55], [-0.5, 1.6, 0.2], [0.1, 1.92, 0.42], [0.52, 1.72, 0.05], [-0.4, 1.6, -0.45], [0.35, 1.62, -0.5], [0.0, 1.22, 0.6]],
        [[0, 10, 2], [10, 3, 2], [10, 1, 3], [1, 4, 3], [2, 3, 6], [2, 6, 5], [0, 2, 5], [3, 4, 6], [4, 7, 6], [5, 6, 8], [6, 9, 8], [6, 7, 9], [1, 7, 4]], (c, n) => sh(hair, 0.95 + 0.35 * Math.max(0, c.y - 1.5)), head, 0, 0, 0, hp);
    } else if (o.hairStyle === 'bob') {
      const R = [[-0.12, -0.12, [0.42, -0.1], [0.72, 0.12], [0.82, -0.14], [0.62, -0.62], -0.78], [0.35, -0.1, [0.42, -0.08], [0.68, 0.22], [0.8, -0.1], [0.68, -0.66], -0.88], [0.9, 0.0, [0.4, 0.05], [0.58, 0.32], [0.72, -0.02], [0.7, -0.6], -0.88], [1.24, 0.6, [0.24, 0.6], [0.52, 0.42], [0.64, 0.0], [0.64, -0.5], -0.78], [1.52, 0.4, [0.2, 0.38], [0.4, 0.26], [0.44, 0], [0.44, -0.36], -0.5]];
      loft(R, hair, head, {top: [0, 1.66, -0.06], ...hp});
      const xs = [-0.56, -0.36, -0.12, 0.12, 0.36, 0.56], zf = x => 0.79 - 0.8 * x * x;
      const P = [], F = [];
      xs.forEach((x, i) => P.push([x * 0.95, 1.42, zf(x) - 0.12], [x, 1.03 + (i % 2) * 0.05, zf(x) + 0.015]));
      for (let i = 0; i < 5; i++) F.push([i * 2, i * 2 + 1, i * 2 + 3], [i * 2, i * 2 + 3, i * 2 + 2]);
      tri(P, F, hair, head, 0, 0, 0, hp);
    } else {
      loft(grow(HEAD, 1.09, 0.9, -0.05).slice(4).map((r, i) => (i < 2 ? [r[0], 0.0, [0.3, 0.0], [0.53, 0.1], ...r.slice(4)] : i === 2 ? [r[0] + 0.12, 0.45, [0.24, 0.42], [0.5, 0.3], ...r.slice(4)] : r)), hair, head, {top: [0, 1.62, -0.05], ...hp});
      ico(0.46, 1, hair, head, 0.04, 1.86, -0.18, 1.1, 0.95, 1, hp);
      cyl(0.27, 0.3, 0.14, 8, 0x2f8f8c, head, 0.02, 1.56, -0.14);
      for (const s of [-1, 1]) { tri([[0, 1.56, 0.42], [s * 0.3, 1.42, 0.62], [s * 0.6, 1.1, 0.42], [s * 0.64, 0.66, 0.24], [s * 0.6, 1.3, 0.1], [s * 0.2, 1.3, 0.64], [s * 0.5, 0.95, 0.46]], [[0, 5, 1], [5, 2, 1], [5, 6, 2], [6, 3, 2], [0, 1, 4], [1, 2, 4], [2, 3, 4]], hair, head, 0, 0, 0, hp); }
    }
    // limbs
    const UP = V(0, 1, 0);
    const limb = (r1, r2, col, n = 6) => { const m = cyl(r2, r1, 1, n, col, body, 0, 0, 0); return (a, b) => { const d = b.clone().sub(a), l = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); m.scale.set(1, l, 1); }; };
    const slv = o.dress ? skin : top, arms = {};
    for (const [k, s] of [['L', -1], ['R', 1]]) {
      const h = group(body);
      const palm = cyl(0.2, 0.15, 0.4, 7, skin, h, 0, 0, 0.1); palm.rotation.x = Math.PI / 2; palm.scale.set(1, 1, 0.52);
      if (o.suit) { const c = cyl(0.2, 0.21, 0.13, 7, 0xf4ead8, h, 0, 0, -0.13); c.rotation.x = Math.PI / 2; }
      const digit = (x, y, z, r, l) => { const a = group(h, x, y, z), m1 = cyl(r * 0.92, r, l, 5, skin, a, 0, 0, l / 2), b = group(a, 0, 0, l * 0.96), m2 = cyl(r * 0.7, r * 0.9, l * 0.85, 5, skin, b, 0, 0, l * 0.42); m1.rotation.x = m2.rotation.x = Math.PI / 2; return [a, b]; };
      const fing = [0, 1, 2, 3].map(i => digit(-0.138 + i * 0.092, 0, 0.27 - Math.abs(i - 1.5) * 0.035, 0.052, 0.18)), thumb = digit(-s * 0.15, -0.02, 0.06, 0.06, 0.17);
      arms[k] = {s, up: limb(fem ? 0.2 : 0.3, fem ? 0.17 : 0.24, slv), lo: limb(fem ? 0.17 : 0.24, fem ? 0.12 : 0.18, slv), el: ico(fem ? 0.18 : 0.25, 0, slv, body, 0, 0, 0), sh: ico(fem ? 0.27 : 0.4, 0, o.dress ? skin : top, body, s * 1.12 * w, 2.0, -0.04), h, fing, thumb};
    }
    const legs = o.legs ? [-1, 1].map(s => ({s, a: limb(0.36, 0.28, o.legs, 6), b: limb(0.26, 0.2, o.legs, 6), ft: box(0.34, 0.22, 0.72, o.shoe ?? 0x2a1d1a, body, 0, 0, 0)})) : [];
    const P = {g, body, head, arms, J, pose({lid = 0.35, gaze = [0, 0], brow = [0, 0], mouth = 'flat', head: hr = [0, 0, 0], L = [-1.1, 0.6, 1.1], R = [1.1, 0.6, 1.1], Lr = [0, 0, 0], Rr = [0, 0, 0], Lc = 0.3, Rc = 0.3, lean = 0, tilt = 0, legs: lg = [[-0.1, 0.1], [0.02, 1.65], [-1.75, 1.75]]} = {}) {
      head.rotation.set(...hr); body.rotation.x = lean; body.rotation.z = tilt;
      for (const e of J.eyes) { e.ir.position.x = gaze[0] * 0.075; e.ir.position.y = gaze[1] * 0.03; { const l = Array.isArray(lid) ? lid[e.s < 0 ? 0 : 1] : lid; e.lid.position.y = lerp(0.075, -0.05, l); e.lid.scale.y = 1 + Math.max(0, l - 0.6) * 0.9; } e.b.position.y = (o.browY ?? 1.03) + brow[0] * 0.08; e.b.rotation.z = e.s * brow[1]; }
      for (const k in J.mouth) J.mouth[k].visible = k === mouth;
      for (const [k, to, r, cu] of [['L', L, Lr, Lc], ['R', R, Rr, Rc]]) {
        const A = arms[k], a = V(A.s * 1.16 * w, 1.98, -0.04), t = V(...to), d = t.clone().sub(a), Ln = 1.12, len = Math.min(d.length(), 2 * Ln - 0.01); t.copy(a).addScaledVector(d.normalize(), len);
        const h = Math.sqrt(Ln * Ln - (len * len) / 4), out = V(A.s * 0.6, -1, -0.35); out.addScaledVector(d, -out.dot(d)).normalize();
        const e = a.clone().add(t).multiplyScalar(0.5).addScaledVector(out, h); A.up(a, e); A.lo(e, t); A.el.position.copy(e); A.h.position.copy(t); A.h.rotation.set(...r);
        A.fing.forEach(([a, b], i) => { a.rotation.set(cu * 1.45, (i - 1.5) * 0.1 * (1 - cu), 0); b.rotation.x = cu * 1.6; }); A.thumb[0].rotation.set(cu * 0.5, -A.s * lerp(0.85, 0.1, cu), 0); A.thumb[1].rotation.y = A.s * cu * 1.1;
      }
for (const l of legs) { const [h, k_, n] = lg, a = V(l.s * 0.42, ...h), k = V(l.s * 0.5, ...k_), an = V(l.s * 0.5, ...n); l.a(a, k); l.b(k, an); l.ft.position.set(an.x, an.y - 0.1, an.z + 0.2); }
    }};
    P.pose();
    return P;
  }

  // ---------- food and table things
  function lasagna(parent, x, y, z, s = 1) {
    const g = group(parent, x, y, z); g.scale.setScalar(s);
    lathe([[0, 0.02], [1.5, 0.02], [1.74, 0.14], [1.9, 0.56], [2.02, 0.56], [1.9, 0.02], [1.55, -0.02], [0, -0.02]], 14, 0x2b5d8c, g, 0, 0, 0, {rough: 0.4});
    for (const q of [-1, 1]) { const h = f(new THREE.TorusGeometry(0.3, 0.09, 5, 8), 0x2b5d8c, g, q * 2.1, 0.5, 0, {rough: 0.4}); h.rotation.x = Math.PI / 2; }
    cyl(1.8, 1.7, 0.2, 14, 0xc2331f, g, 0, 0.28, 0, {rough: 0.35, j: 0.02});
    for (let i = 0; i < 9; i++) ico(0.14 + rnd() * 0.1, 0, 0xd8452b, g, Math.cos(i * 2.4) * (0.4 + i * 0.14), 0.4, Math.sin(i * 2.4) * (0.4 + i * 0.14), 1.3, 0.5, 1, {rough: 0.35});
    const spots = [[0, 0]]; for (let i = 0; i < 6; i++) spots.push([Math.cos(i * 1.047 + 0.3) * 1.16, Math.sin(i * 1.047 + 0.3) * 1.16]);
    spots.forEach(([px, pz], k) => {
      const N = 27, P = [], F = [], H = 0.42;
      for (let i = 0; i <= N; i++) { const t = i / N, a = t * Math.PI * 4.4 + k, r = 0.06 + 0.45 * t, c = Math.cos(a), n = Math.sin(a), wob = (i % 2) * 0.05; P.push([c * r, 0, n * r], [c * r, H + wob, n * r], [c * (r - 0.075), H + wob, n * (r - 0.075)], [c * (r - 0.075), 0, n * (r - 0.075)]); }
      for (let i = 0; i < N; i++) { const a = i * 4, b = a + 4; F.push([a, a + 1, b + 1], [a, b + 1, b], [a + 1, a + 2, b + 2], [a + 1, b + 2, b + 1], [a + 2, a + 3, b + 3], [a + 2, b + 3, b + 2]); }
      const e = (N * 4); F.push([e, e + 1, e + 2], [e, e + 2, e + 3]);
      tri(P, F, (c, n) => (c.y > H - 0.02 ? 0xd98a35 : 0xf0c36c), g, px, 0.4, pz, {rough: 0.55, j: 0.1});
      cyl(0.33, 0.33, 0.2, 7, 0xc2331f, g, px, 0.5, pz, {rough: 0.4});
      for (let i = 0; i < 2; i++) { const a = i * 2.8 + k * 1.7; ico(0.115, 0, 0xfff6e2, g, px + Math.cos(a) * 0.2, 0.87, pz + Math.sin(a) * 0.2, 1.2, 0.5, 1, {rough: 0.4}); }
      if (k % 2 === 0) for (const q of [-1, 1]) { const l = tri([[0, 0, 0], [0.16, 0.06, 0.09], [0.36, 0.02, 0], [0.16, 0.06, -0.09], [0.17, 0, 0]], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], 0x3f8f3a, g, px, 0.94, pz, {j: 0.15}); l.rotation.set(0, k + q * 0.9 + 1, 0.2); }
    });
    return g;
  }
  const glass = (p, x, y, z, s = 1) => { const g = group(p, x, y, z); g.scale.setScalar(s); lathe([[0, 0.02], [0.36, 0], [0.05, 0.08], [0.045, 0.7], [0.3, 0.86], [0.42, 1.15], [0.34, 1.55]], 8, 0xe9f0f2, g, 0, 0, 0, {rough: 0.12, j: 0.12}); cyl(0.4, 0.28, 0.3, 8, 0x7c1730, g, 0, 1.03, 0, {rough: 0.2}); cyl(0.385, 0.405, 0.02, 8, 0x9c2340, g, 0, 1.2, 0, {rough: 0.2}); return g; };
  const bottle = (p, x, y, z, col = 0x2c4d33, lab = 0xf0e4c8, s = 1) => { const g = group(p, x, y, z); g.scale.setScalar(s); lathe([[0, 0], [0.24, 0], [0.24, 0.85], [0.09, 1.12], [0.09, 1.5], [0, 1.5]], 7, col, g, 0, 0, 0, {rough: 0.25}); cyl(0.25, 0.25, 0.4, 7, lab, g, 0, 0.45, 0); return g; };
  const plant = (p, x, y, z, s = 1) => { const g = group(p, x, y, z); g.scale.setScalar(s); cyl(0.42, 0.3, 0.7, 7, 0xb5603a, g, 0, 0.35, 0); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.35 + (i % 3) * 0.12; const l = tri([[0, 0, 0], [0.18, 0.75, 0.05], [0, 1.6, 0.35], [-0.18, 0.75, 0.05], [0, 0.8, -0.04]], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], i % 2 ? 0x3d7d4a : 0x2f6a45, g, 0, 0.65, 0, {j: 0.12}); l.rotation.set(0.25 + r * 0.7, a, 0, 'YXZ'); l.scale.setScalar(0.8 + (i % 4) * 0.12); } return g; };
  const candle = (p, x, y, z, s = 1) => { const g = group(p, x, y, z); g.scale.setScalar(s); cyl(0.13, 0.15, 0.8, 6, 0xf6ecd4, g, 0, 0.4, 0); const fl = f(new THREE.OctahedronGeometry(0.13), 0xffb52e, g, 0, 1.0, 0, {glow: 1.8, j: 0}); fl.scale.set(0.75, 1.7, 0.75); return g; };
  const lamp = (p, x, y, z, col = 0xc8392a, s = 1) => { const g = group(p, x, y, z); g.scale.setScalar(s); cyl(0.03, 0.03, 8, 5, 0x1a1418, g, 0, 4.4, 0, {cast: false}); f(new THREE.CylinderGeometry(0.22, 1.05, 0.75, 9, 1, true), col, g, 0, 0, 0, {rough: 0.5}); ico(0.26, 1, 0xffdf9a, g, 0, -0.25, 0, 1, 1, 1, {glow: 1.6}); return g; };
  return {f, box, cyl, ico, lathe, tri, flat, loft, person, lasagna, glass, bottle, plant, candle, lamp, sh, rnd};
}
