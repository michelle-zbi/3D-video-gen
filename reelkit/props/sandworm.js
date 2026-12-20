// Sandworm (hand-built: no catalog/Polyfork sandworm; the Sketchfab CC-BY ones need a login). Harvested from reels/dunesday (2026-12-17).
// A chain of ridged, tapering segments laid along a curve, with an open round mouth (three petal lips, two rings of teeth).
// One maker serves both sizes: the giant worm (r ~ 4) and the little heads on a popcorn bucket (r ~ .3).
//
//   import {makeSandworm, makeWormBucket, makeThumperBucket} from '/reelkit/props/sandworm.js';
//   const W = makeSandworm(E, {n: 16, r: 4, seg: 3.2});        // W.g (add to scene), W.mouth (group at the head)
//   W.pose(pts, {open: 1})   // pts: Vector3[] from head to tail (world or parent space, >= 2 points); open 0..1 opens the lips
//   W.along(curve, {open})   // or pass a THREE.Curve (t = 0 head .. 1 tail)
//
//   const B = makeWormBucket(E, {h: 1.6});   // the two-headed popcorn bucket; B.g, B.heads[2], B.aim(target|null, k, T)
//   const TB = makeThumperBucket(E, {h: 1.4}); // bucket with a thumper; TB.g, TB.thump(T, on)
export function makeSandworm(E, {n = 14, r = 1, seg = 0.8, taper = 0.45, color = 0xc9a06a, ridge = 0x9c7646, inner = 0x5a1e1a, teeth = 0xf2ead2, lips = 3, detail = 16} = {}) {
  const {THREE, mesh, M} = E;
  const g = new THREE.Group();
  const skin = M(color, {roughness: 0.85}), band = M(ridge, {roughness: 0.9});
  const SEG = [];
  for (let i = 0; i < n; i++) {
    const k = 1 - (taper * i) / Math.max(1, n - 1), rr = r * k;
    const s = new THREE.Group();
    g.add(s);
    mesh(new THREE.CylinderGeometry(rr, rr * 0.97, seg * 1.02, detail, 1), skin, s, 0, 0, 0);
    mesh(new THREE.CylinderGeometry(rr * 1.07, rr * 1.07, seg * 0.22, detail, 1), band, s, 0, seg * 0.36, 0); // ridge at the head side of each segment
    SEG.push({s, rr});
  }
  // mouth: a flared collar, a dark throat, two rings of teeth pointing inward, and petal lips that open
  const mouth = new THREE.Group();
  g.add(mouth);
  const R = r * 1.02;
  mesh(new THREE.CylinderGeometry(R * 1.12, R, seg * 0.5, detail, 1, true), skin, mouth, 0, seg * 0.25, 0).material.side = THREE.DoubleSide;
  const throat = mesh(new THREE.CircleGeometry(R * 0.98, detail), M(inner, {roughness: 0.7}), mouth, 0, -seg * 0.1, 0);
  throat.rotation.x = -Math.PI / 2;
  const tm = M(teeth, {roughness: 0.4});
  for (const [ring, cnt, y, len] of [[0.92, 18, seg * 0.35, 0.34], [0.7, 14, seg * 0.05, 0.28]])
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * Math.PI * 2 + ring;
      const t = mesh(new THREE.ConeGeometry(R * 0.07, R * len, 5), tm, mouth, Math.cos(a) * R * ring, y, Math.sin(a) * R * ring);
      t.rotation.set(0, -a, 0);
      t.rotateZ(Math.PI / 2 + 0.5); // point inward and a little up (out of the mouth)
    }
  // three petal lips: curved shells hinged at the rim; opening tilts each one outward around its own rim tangent
  const LIPS = [], hP = R * 1.25, y0 = seg * 0.5, len = ((Math.PI * 2) / lips) * 0.94;
  for (let i = 0; i < lips; i++) {
    const a = (i / lips) * Math.PI * 2 + Math.PI / 2;
    const pivot = new THREE.Group();
    mouth.add(pivot);
    pivot.position.set(Math.cos(a) * R * 1.1, y0, Math.sin(a) * R * 1.1);
    pivot.rotation.y = -a;
    const shell = mesh(new THREE.CylinderGeometry(R * 0.95, R * 1.1, hP, detail, 1, true, Math.PI / 2 - len / 2, len), skin.clone(), pivot, -R * 1.1, hP / 2, 0);
    shell.material.side = THREE.DoubleSide;
    for (let j = 1; j < 3; j++) {
      const rr = R * (1.1 - 0.05 * j);
      const rib = mesh(new THREE.TorusGeometry(rr * 1.02, R * 0.045, 5, 10, len), band, pivot, -R * 1.1, (hP * j) / 3, 0);
      rib.rotation.set(Math.PI / 2, 0, -Math.PI / 2 + len / 2);
    }
    LIPS.push(pivot);
  }
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), tmp = new THREE.Vector3();
  function placeAt(obj, p, dir) {
    obj.position.copy(p);
    q.setFromUnitVectors(up, tmp.copy(dir).normalize());
    obj.quaternion.copy(q);
  }
  // curve: t = 0 at the head
  function along(curve, {open = 1} = {}) {
    const L = curve.getLength(), total = n * seg;
    for (let i = 0; i < n; i++) {
      const t = Math.min(1, ((i + 0.5) * seg) / Math.max(L, total));
      const p = curve.getPointAt(t), d = curve.getTangentAt(t).negate(); // segment y axis points toward the head
      placeAt(SEG[i].s, p, d);
    }
    const p0 = curve.getPointAt(0), d0 = curve.getTangentAt(0).negate();
    placeAt(mouth, p0.clone().addScaledVector(d0.clone().normalize(), seg * 0.25), d0);
    LIPS.forEach(h => (h.rotation.z = -(0.08 + 1.05 * open)));
  }
  function pose(pts, o) {
    along(new THREE.CatmullRomCurve3(pts.length > 1 ? pts : [pts[0], pts[0].clone().add(new THREE.Vector3(0, -1, 0))]), o);
  }
  // default pose: rising straight up from the origin, mouth open
  pose([new THREE.Vector3(0, n * seg, 0), new THREE.Vector3(0, 0, 0)], {open: 0.8});
  return {g, mouth, SEG, pose, along, r, seg, n};
}

// the striped AMC-style tub with two worm heads coming up out of the popcorn
export function makeWormBucket(E, {h = 1.6, r = 0.75} = {}) {
  const {THREE, mesh, M, cv, hash} = E;
  const g = new THREE.Group();
  const tex = cv(256, 128, (c, W, H) => {
    c.fillStyle = '#c99a5c';
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) {
      c.fillStyle = i % 2 ? '#a8783e' : '#d9b27a';
      c.fillRect(0, (i * H) / 9, W, H / 18);
    }
  });
  const tub = mesh(new THREE.CylinderGeometry(r, r * 0.78, h, 24, 1, true), new THREE.MeshStandardMaterial({map: tex, roughness: 0.7, side: THREE.DoubleSide}), g, 0, h / 2, 0);
  mesh(new THREE.TorusGeometry(r, 0.06, 8, 24), M(0x8a5f2e, {roughness: 0.6}), g, 0, h, 0).rotation.x = Math.PI / 2;
  mesh(new THREE.CircleGeometry(r * 0.78, 20), M(0x8a5f2e), g, 0, 0.02, 0).rotation.x = -Math.PI / 2;
  // popcorn heap
  const km = M(0xfff2cf, {roughness: 0.9}), km2 = M(0xf6d98c, {roughness: 0.9}), geo = new THREE.IcosahedronGeometry(0.09, 0);
  for (let i = 0; i < 70; i++) {
    const a = hash(31 + i) * Math.PI * 2, d = Math.sqrt(hash(47 + i * 1.3)) * r * 0.92;
    const k = mesh(geo, i % 3 ? km : km2, g, Math.cos(a) * d, h - 0.05 + (1 - d / r) * 0.28 + hash(i * 3.1) * 0.06, Math.sin(a) * d, false);
    k.rotation.set(i, i * 2, 0);
  }
  const heads = [-1, 1].map(s => {
    const w = makeSandworm(E, {n: 6, r: 0.26, seg: 0.24, taper: 0.1, detail: 12});
    g.add(w.g);
    w.side = s;
    return w;
  });
  tub.userData.tub = true;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // aim: k 0..1 blends from the rest pose (heads arch up and out) to bending toward `target` (a point in bucket space)
  function aim(target = null, k = 0, T = 0, {open = 0.6, sway = 1} = {}) {
    for (const w of heads) {
      const s = w.side, base = V(s * r * 0.45, h - 0.1, 0);
      const wob = Math.sin(T * 2.1 + s) * 0.06 * sway;
      let head = V(s * (r * 0.85 + 0.2) + wob, h + 1.0, -0.55);  // mouths lean toward -z (the viewer when the bucket is in a lap facing the screen... and the camera)
      let mid = V(s * r * 0.7, h + 0.75, -0.15);
      if (target && k > 0) {
        const tgt = target.clone().add(V(s * 0.18, 0, 0));
        head = head.lerp(tgt, k);
        mid = mid.lerp(base.clone().lerp(tgt, 0.5).add(V(0, 0.55, 0)), k);
      }
      w.pose([head, mid, base], {open});
    }
  }
  aim(null, 0, 0);
  return {g, heads, aim, h, r};
}

// a plain tub with a thumper: a post with a weighted collar that hammers up and down
export function makeThumperBucket(E, {h = 1.4, r = 0.62} = {}) {
  const {THREE, mesh, M, cv} = E;
  const g = new THREE.Group();
  const tex = cv(256, 64, (c, W, H) => {
    c.fillStyle = '#3b3f46';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#d9a441';
    c.fillRect(0, H * 0.42, W, H * 0.16);
  });
  mesh(new THREE.CylinderGeometry(r, r * 0.8, h, 20, 1, true), new THREE.MeshStandardMaterial({map: tex, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide}), g, 0, h / 2, 0);
  mesh(new THREE.CircleGeometry(r * 0.8, 20), M(0x2a2c30), g, 0, 0.02, 0).rotation.x = -Math.PI / 2;
  const km = M(0xfff2cf, {roughness: 0.9}), geo = new THREE.IcosahedronGeometry(0.08, 0);
  for (let i = 0; i < 40; i++) {
    const a = i * 2.39, d = Math.sqrt((i + 0.5) / 40) * r * 0.9;
    mesh(geo, km, g, Math.cos(a) * d, h + 0.02 + (1 - d / r) * 0.18, Math.sin(a) * d, false).rotation.set(i, i, 0);
  }
  const steel = M(0x9aa1aa, {metalness: 0.8, roughness: 0.3});
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 10), steel, g, 0, h + 0.75, 0);
  for (const a of [0, 2.1, 4.2]) {
    const leg = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6), steel, g, Math.cos(a) * 0.22, h + 0.2, Math.sin(a) * 0.22);
    leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
  }
  const hammer = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 14), M(0xd9a441, {metalness: 0.6, roughness: 0.35}), g, 0, h + 1.2, 0);
  mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10), M(0xff4a2a, {emissive: 0xff4a2a, emissiveIntensity: 1.5}), hammer, 0, 0.2, 0);
  function thump(T, on = true, rate = 4.5) {
    const ph = (T * rate) % 1;
    hammer.position.y = h + 0.55 + (on ? 0.85 * (ph < 0.75 ? ph / 0.75 : 1 - (ph - 0.75) / 0.25) : 0.85);
    return on && ph > 0.97 ? 1 : 0; // 1 on the impact frame
  }
  thump(0, false);
  return {g, hammer, thump};
}
