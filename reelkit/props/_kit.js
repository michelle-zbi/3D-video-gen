// reelkit/props/_kit.js — helpers every procedural prop pack shares (were copied into comp/gta/huss/sf_props.js).
//   import {propKit} from './_kit.js';   inside a pack factory:  const {mesh, merge, xf, tex, rng, ...} = propKit(THREE);
// rng = seeded mulberry32 (deterministic across render workers); merge = concatenate BufferGeometries (position/normal/uv/color);
// xf = apply a transform to a geometry; tex = sRGB CanvasTexture; cvs/rr/noise = 2D canvas helpers; mesh = shadow-casting Mesh.
export function propKit(THREE) {
  const _m = new THREE.Matrix4(),
    _q = new THREE.Quaternion(),
    _e = new THREE.Euler(),
    _p = new THREE.Vector3(),
    _s = new THREE.Vector3();
  function rng(seed) {
    // mulberry32
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function cvs(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  function scaleUV(geo, su, sv = su) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    return geo;
  }
  function noise(c, w, h, r, n, a, sz = 3) {
    for (let i = 0; i < n; i++) {
      c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * a})` : `rgba(255,255,255,${r() * a})`;
      c.fillRect(r() * w, r() * h, sz, sz);
    }
  }
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
  }
  function merge(list) {
    const parts = list.map(g => (g.index ? g.toNonIndexed() : g));
    let n = 0;
    for (const p of parts) n += p.attributes.position.count;
    const hasCol = parts.some(p => p.attributes.color);
    const pos = new Float32Array(n * 3),
      nor = new Float32Array(n * 3),
      uv = new Float32Array(n * 2),
      col = hasCol ? new Float32Array(n * 3) : null;
    let o = 0;
    for (const p of parts) {
      const c = p.attributes.position.count;
      pos.set(p.attributes.position.array, o * 3);
      if (p.attributes.normal) nor.set(p.attributes.normal.array, o * 3);
      if (p.attributes.uv) uv.set(p.attributes.uv.array, o * 2);
      if (col) {
        if (p.attributes.color) col.set(p.attributes.color.array, o * 3);
        else col.fill(1, o * 3, (o + c) * 3);
      }
      o += c;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }
  function xf(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    geo.applyMatrix4(_m);
    return geo;
  }
  function tex(c, repeat = false) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  function mesh(geo, mat, parent, x = 0, y = 0, z = 0, ry = 0, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = cast;
    m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  return {rng, cvs, scaleUV, noise, rr, merge, xf, tex, mesh};
}
