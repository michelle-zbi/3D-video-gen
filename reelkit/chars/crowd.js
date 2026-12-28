// crowd.js: an instanced crowd of ordinary people in winter coats, same blocky R6 shape as makeChar (5.9 tall).
//   const CROWD = makeCrowd(E, {count: 2500, hats: .5});      // hats = share with a beanie, party hat or 2027 top hat
//   CROWD.layout((i, rnd) => ({x, z, ry, s}));                // or null to hide instance i
//   CROWD.show(T, {n, bob, turn, sway, dx, dz, lean, fn});    // a pure function of T; fn(i, p, T) may edit {x, y, z, ry}
//   makeCrowd(E, {count: 400, cast: [c1, c2, ...]});            // dress, pose and add hair to a dozen makeChar() people first:
//       every crowd member is then a copy of one of them, with real hair and clothes. For the Blender look and near crowds.
// (chars/santa.js has the SantaCon version of the same idea.)
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const COATS = [0x23262e, 0x6b2430, 0x2f4a6e, 0x6e5f4a, 0x39523f, 0x7a4a9a, 0xb9472f, 0xc9c4b8, 0x1b1d22, 0x3f7f8c, 0x4b3a63, 0x50555f];
const SKINS = [0xf6c89a, 0xd9a066, 0xf5cd30, 0x8d5a3b], HAIR = [0x2a1a10, 0x111111, 0x6a4526, 0xc9a05a];
function part(THREE, geo, x, y, z, color, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.rotateZ(rz);
  g.translate(x, y, z);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
function figure(THREE, coat, skin, hair, hat) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), P = (...a) => part(THREE, ...a), dark = new THREE.Color(coat).multiplyScalar(0.7).getHex(), g = [];
  g.push(P(B(0.98, 2, 1), -0.5, 1, 0, 0x2b3040), P(B(0.98, 2, 1), 0.5, 1, 0, 0x2b3040), P(B(2.1, 2.4, 1.2), 0, 2.85, 0, coat), P(B(0.1, 2.3, 1.24), 0, 2.85, 0, dark));
  for (const s of [-1, 1]) g.push(P(B(0.96, 1.7, 1), s * 1.52, 3.15, 0, coat), P(B(0.84, 0.45, 0.84), s * 1.52, 2.12, 0, dark));
  g.push(P(B(1.75, 0.5, 1.35), 0, 4.08, 0, hat ? 0xd8d2c4 : dark), P(B(1.6, 1.5, 1.5), 0, 4.85, 0, skin));
  for (const s of [-1, 1]) g.push(P(B(0.17, 0.3, 0.05), s * 0.33, 5.0, 0.77, 0x15151a)); // eyes, so a near figure is not blank
  g.push(P(B(0.6, 0.1, 0.05), 0, 4.55, 0.77, 0x5a2a20));
  g.push(P(B(1.72, 0.45, 1.6), 0, 5.55, -0.02, hair), P(B(1.72, 1.1, 0.4), 0, 5.05, -0.68, hair));
  if (hat === 'beanie') g.push(P(new THREE.CylinderGeometry(0.72, 0.98, 0.75, 10), 0, 5.85, 0, coat === 0xb9472f ? 0x2f4a6e : 0xb9472f), P(new THREE.SphereGeometry(0.24, 7, 5), 0, 6.35, 0, 0xf2efe6));
  if (hat === 'party') g.push(P(new THREE.ConeGeometry(0.6, 1.4, 10), 0.1, 6.4, 0, 0xe2b33c, -0.12), P(new THREE.SphereGeometry(0.18, 7, 5), 0.2, 7.1, 0, 0xff4fa0));
  if (hat === 'top') g.push(P(new THREE.CylinderGeometry(1.2, 1.2, 0.12, 14), 0, 5.8, 0, hair === 0x111111 ? 0xc4127a : 0x2a3fb0), P(new THREE.CylinderGeometry(0.78, 0.72, 1.25, 14), 0, 6.4, 0, hair === 0x111111 ? 0xc4127a : 0x2a3fb0), P(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 14), 0, 6.02, 0, 0xffd23a));
  return mergeGeometries(g);
}
// One posed character as a single geometry with a material per group, so it can be instanced. Hides the original.
function bake(THREE, c) {
  c.g.position.set(0, 0, 0);
  c.g.rotation.set(0, 0, 0);
  c.g.scale.setScalar(1);
  c.g.updateMatrixWorld(true);
  const byMat = new Map(), v = new THREE.Vector3();
  c.g.traverseVisible(o => {
    if (!o.isMesh) return;
    const src = o.geometry, mats = [o.material].flat(), n = (src.index || src.attributes.position).count;
    const flip = o.matrixWorld.determinant() < 0, nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (const {start, count, materialIndex} of Array.isArray(o.material) ? src.groups : [{start: 0, count: n, materialIndex: 0}]) {
      const m = mats[materialIndex];
      if (!m || !m.visible) continue;
      if (!byMat.has(m)) byMat.set(m, {position: [], normal: [], uv: []});
      const out = byMat.get(m), end = Math.min(n, start + count);
      for (let i = start; i < end; i++) {
        const t = flip ? i - (i % 3) + (2 - (i % 3)) : i, k = src.index ? src.index.getX(t) : t;
        o.getVertexPosition(k, v).applyMatrix4(o.matrixWorld);
        out.position.push(v.x, v.y, v.z);
        v.fromBufferAttribute(src.attributes.normal, k).applyMatrix3(nm).normalize();
        out.normal.push(v.x, v.y, v.z);
        out.uv.push(src.attributes.uv ? src.attributes.uv.getX(k) : 0, src.attributes.uv ? src.attributes.uv.getY(k) : 0);
      }
    }
  });
  const g = new THREE.BufferGeometry(), all = [...byMat.values()];
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(all.flatMap(a => a[k])), n));
  let at = 0;
  all.forEach((a, i) => (g.addGroup(at, a.position.length / 3, i), (at += a.position.length / 3)));
  c.g.visible = false;
  return [g, [...byMat.keys()]];
}
export function makeCrowd(E, {count = 2000, seed = 5, hats = 0.55, variants = 26, cast = null} = {}) {
  if (cast) variants = cast.length;
  const {THREE, scene} = E;
  const gen = s => () => ((s = (s * 16807) % 2147483647) / 2147483647), rnd = gen(seed), pick = a => a[Math.floor(rnd() * a.length)];
  const mat = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.85}), per = Math.ceil(count / variants), ims = [];
  for (let v = 0; v < variants; v++) {
    const im = cast ? new THREE.InstancedMesh(...bake(THREE, cast[v]), per) : new THREE.InstancedMesh(figure(THREE, COATS[v % COATS.length], SKINS[v % 4], pick(HAIR), rnd() < hats ? ['beanie', 'party', 'top', 'beanie'][Math.floor(rnd() * 4)] : null), mat, per);
    im.frustumCulled = im.castShadow = im.receiveShadow = false;
    im.name = 'crowd:people';
    scene.add(im);
    E.transient(im);
    ims.push(im);
  }
  const slots = [];
  for (const im of ims) for (let j = 0; j < per; j++) slots.push([im, j]);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const N = Math.min(count, slots.length), ph = Float32Array.from({length: N}, () => rnd() * 6.283), sp = Float32Array.from({length: N}, () => 0.8 + rnd() * 0.5);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), pos = new THREE.Vector3(), scl = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  let L = [];
  return {
    N,
    layout(fn) {
      const r = gen(seed * 7 + 1);
      L = Array.from({length: N}, (_, i) => fn(i, r));
      return this;
    },
    show(T, {n = N, bob = 0.12, turn = null, sway = 0.05, dx = 0, dz = 0, lean = 0, speed = 5.2, fn} = {}) {
      for (const im of ims) im.visible = true;
      for (let i = 0; i < slots.length; i++) {
        const [im, j] = slots[i], o = i < n ? L[i] : null;
        if (!o) {
          im.setMatrixAt(j, zero);
          continue;
        }
        const w = T * speed * sp[i] + ph[i], p = {x: o.x + dx, z: o.z + dz, ry: turn ?? o.ry ?? 0, y: (o.y || 0) + Math.abs(Math.sin(w)) * bob};
        if (fn && fn(i, p, T) === false) {
          im.setMatrixAt(j, zero);
          continue;
        }
        pos.set(p.x, p.y, p.z);
        q.setFromEuler(e.set(lean, p.ry, Math.sin(w * 0.5) * sway));
        im.setMatrixAt(j, m4.compose(pos, q, scl.setScalar(o.s ?? 1)));
      }
      for (const im of ims) im.instanceMatrix.needsUpdate = true;
    }
  };
}
