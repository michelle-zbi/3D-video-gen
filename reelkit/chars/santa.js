// santa.js: SantaCon costumes for makeChar characters, and the instanced crowd that goes behind them.
//
//   import {makeSanta, makeMrsClaus, makeSantaCrowd} from '/reelkit/chars/santa.js';
//   const KYLE = makeSanta(E, {skin: E.SKIN.PALE});                 // red suit, white beard + trim, belt, hat
//   const MRS = makeMrsClaus(E, {hairColor: 0x3a2a1a});             // red mini dress, hat, glossy black "pleather" legs, no coat
//   const CROWD = makeSantaCrowd(E, {count: 4000, mrs: .3});        // one InstancedMesh each for Santas and Mrs. Clauses
//   CROWD.layout(i => ({x, z, ry, s}));                             // once (or per shot): where instance i stands; return null to hide it
//   in a shot: CROWD.show(T, {n: 4000, bob: .25, turn: angleOrNull, sway: .1});   // a pure function of T
//
// The crowd figure is the same blocky R6 shape as makeChar (5.9 tall), merged into one geometry with vertex colours.
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const RED = 0xc8102e, WHITE = 0xf4f4f0, BLACK = 0x141414, GOLD = 0xe2b33c;

/** Santa hat on a makeChar head (kept on c.hat so a shot can hide or tilt it). */
export function addSantaHat(E, c, {color = RED} = {}) {
  const {THREE, M, mesh} = E;
  const g = new THREE.Group();
  c.headGroup.add(g);
  mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 18), M(WHITE, {roughness: 1}), g, 0, 0.66, 0);
  const cone = mesh(new THREE.ConeGeometry(0.66, 1.15, 18), M(color), g, -0.1, 1.3, -0.08);
  cone.rotation.z = 0.22;
  cone.rotation.x = -0.12;
  mesh(new THREE.SphereGeometry(0.21, 12, 8), M(WHITE, {roughness: 1}), g, -0.36, 1.82, -0.18);
  c.hat = g;
  return g;
}

/** makeChar in a Santa suit. opts are makeChar opts (skin, scale, ...); beard: false for a bare chin. */
export function makeSanta(E, o = {}) {
  const {M, rbox, box} = E;
  const c = E.makeChar({skin: E.SKIN.PALE, hair: 'none', shirt: RED, pants: RED, sleeves: 1.6, shoes: BLACK, beard: o.beard === false ? undefined : WHITE, ...o, beard: o.beard === false ? undefined : (o.beard ?? WHITE)});
  const w = M(WHITE, {roughness: 1});
  rbox(2.08, 0.34, 1.08, M(BLACK), c.torso, 0, -0.55, 0, 0.06); // belt
  box(0.5, 0.42, 0.1, M(GOLD, {metalness: 0.6, roughness: 0.35}), c.torso, 0, -0.55, 0.56); // buckle
  rbox(0.34, 1.5, 1.1, w, c.torso, 0, 0.3, 0.02, 0.06); // fur strip down the front
  rbox(2.1, 0.3, 1.1, w, c.torso, 0, -0.9, 0, 0.06); // jacket hem
  for (const a of [c.RA, c.LA]) rbox(1.1, 0.3, 1.1, w, a, 0, -1.55, 0, 0.06); // cuffs
  for (const l of [c.RL, c.LL]) rbox(1.08, 0.28, 1.08, w, l, 0, -1.45, 0, 0.06); // boot tops
  addSantaHat(E, c);
  return c;
}

/** Mrs. Claus on a night out: red mini dress with white trim, Santa hat, glossy black pleather legs, bare arms. */
export function makeMrsClaus(E, o = {}) {
  const {THREE, M, rbox} = E;
  const c = E.makeChar({skin: E.SKIN.PALE, hair: 'long', hairColor: 0x4a3020, shirt: RED, pants: BLACK, shoes: BLACK, ...o});
  c.pantsM.roughness = 0.16; // pleather: a hard shiny highlight
  c.pantsM.metalness = 0.35;
  c.pantsM.envMapIntensity = 1.6;
  const w = M(WHITE, {roughness: 1});
  rbox(2.3, 0.95, 1.3, M(RED), c.root, 0, 1.75, 0, 0.12); // skirt
  rbox(2.36, 0.3, 1.36, w, c.root, 0, 1.32, 0, 0.08); // skirt trim
  rbox(2.08, 0.28, 1.08, w, c.torso, 0, 0.82, 0, 0.06); // neckline trim
  rbox(2.06, 0.26, 1.06, M(BLACK), c.torso, 0, -0.5, 0, 0.05); // belt
  addSantaHat(E, c);
  return c;
}

// ---------- instanced crowd
function part(THREE, geo, x, y, z, color, rot) {
  const g = geo.toNonIndexed();
  if (rot) g.rotateZ(rot);
  g.translate(x, y, z);
  const col = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
function figure(THREE, kind, skin) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), P = (...a) => part(THREE, ...a);
  const g = [];
  if (kind === 'santa') {
    g.push(P(B(1, 2, 1), -0.5, 1, 0, RED), P(B(1, 2, 1), 0.5, 1, 0, RED), P(B(2.02, 0.4, 1.04), 0, 0.2, 0, BLACK)); // legs, boots
    g.push(P(B(2, 2, 1), 0, 3, 0, RED), P(B(2.06, 0.32, 1.06), 0, 2.45, 0, BLACK), P(B(0.34, 1.4, 1.06), 0, 3.3, 0.02, WHITE));
    g.push(P(B(1, 1.6, 1), -1.5, 3.2, 0, RED), P(B(1, 1.6, 1), 1.5, 3.2, 0, RED), P(B(0.9, 0.5, 0.9), -1.5, 2.2, 0, skin), P(B(0.9, 0.5, 0.9), 1.5, 2.2, 0, skin));
    g.push(P(B(1.6, 1.5, 1.5), 0, 4.8, 0, skin), P(B(1.66, 0.8, 0.6), 0, 4.3, 0.55, WHITE), P(B(1.66, 0.55, 1.4), 0, 4.25, 0, WHITE)); // head, beard
  } else {
    g.push(P(B(1, 2, 1), -0.5, 1, 0, BLACK), P(B(1, 2, 1), 0.5, 1, 0, BLACK)); // pleather legs
    g.push(P(B(2, 2, 1), 0, 3, 0, RED), P(B(2.3, 0.9, 1.3), 0, 1.8, 0, RED), P(B(2.36, 0.28, 1.36), 0, 1.38, 0, WHITE), P(B(2.08, 0.26, 1.08), 0, 3.82, 0, WHITE));
    g.push(P(B(1, 2, 1), -1.5, 3, 0, skin), P(B(1, 2, 1), 1.5, 3, 0, skin));
    g.push(P(B(1.6, 1.5, 1.5), 0, 4.8, 0, skin), P(B(1.8, 1.9, 0.45), 0, 4.5, -0.72, 0x4a3020), P(B(1.82, 0.5, 1.6), 0, 5.5, -0.02, 0x4a3020)); // head, long hair
  }
  g.push(P(new THREE.CylinderGeometry(0.95, 0.95, 0.34, 10), 0, 5.62, 0, WHITE), P(new THREE.ConeGeometry(0.78, 1.3, 10), -0.1, 6.4, -0.05, RED, 0.2), P(new THREE.SphereGeometry(0.24, 8, 6), -0.42, 6.98, -0.05, WHITE));
  return mergeGeometries(g);
}

export function makeSantaCrowd(E, {count = 2000, mrs = 0.3, seed = 5, skins = [0xf6c89a, 0xd9a066, 0xf5cd30, 0x8d5a3b]} = {}) {
  const {THREE, scene} = E;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const nM = Math.round(count * mrs), nS = count - nM;
  const mat = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.85});
  const groups = [];
  // a few skin tones per kind = a few InstancedMeshes; instances are dealt round-robin
  const kinds = [];
  for (const [kind, n] of [['santa', nS], ['mrs', nM]]) {
    const per = Math.ceil(n / skins.length);
    for (let k = 0; k < skins.length && n > 0; k++) {
      const im = new THREE.InstancedMesh(figure(THREE, kind, skins[k]), mat, per);
      im.castShadow = false;
      im.receiveShadow = false;
      im.frustumCulled = false;
      im.name = 'crowd:' + kind;
      scene.add(im);
      E.transient(im);
      kinds.push({im, per});
    }
  }
  // instance i -> (mesh, slot), shuffled so Santas and Mrs. Clauses mix
  const slots = [];
  for (const k of kinds) for (let j = 0; j < k.per; j++) slots.push([k.im, j]);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const N = Math.min(count, slots.length), ph = new Float32Array(N), sp = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    ph[i] = rnd() * 6.283;
    sp[i] = 0.8 + rnd() * 0.5;
  }
  let L = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), scl = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    N,
    /** fn(i, rnd) -> {x, z, ry = 0, s = 1} or null (hidden). Deterministic: rnd is this crowd's own seeded generator. */
    layout(fn) {
      let t = seed * 7 + 1;
      const r = () => ((t = (t * 16807) % 2147483647) / 2147483647);
      L = [];
      for (let i = 0; i < N; i++) L.push(fn(i, r));
      return this;
    },
    /** Draw the first n instances at time T. bob: hop height. turn: yaw every figure faces (null = its own ry). sway: side lean.
     *  dx/dz: offset added to every figure (a marching crowd). fn(i, o, T) may edit {x, z, ry, y} per figure. */
    show(T, {n = N, bob = 0.22, turn = null, sway = 0.06, dx = 0, dz = 0, fn} = {}) {
      for (const k of kinds) k.im.visible = true;
      for (let i = 0; i < N; i++) {
        const [im, j] = slots[i], o = L[i];
        if (i >= n || !o) {
          im.setMatrixAt(j, zero);
          continue;
        }
        const w = T * 5.2 * sp[i] + ph[i], p = {x: o.x + dx, z: o.z + dz, ry: turn ?? o.ry ?? 0, y: Math.abs(Math.sin(w)) * bob};
        if (fn) fn(i, p, T);
        pos.set(p.x, p.y, p.z);
        q.setFromAxisAngle(up, p.ry + Math.sin(w * 0.5) * sway);
        scl.setScalar(o.s ?? 1);
        im.setMatrixAt(j, m4.compose(pos, q, scl));
      }
      for (const k of kinds) k.im.instanceMatrix.needsUpdate = true;
    }
  };
}
