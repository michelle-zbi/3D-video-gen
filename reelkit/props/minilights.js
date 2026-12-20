// reelkit/props/minilights.js — Christmas mini-light strands with per-bulb control (reels/deadbulb, 2026-12-20).
// Hand-built because the one catalog light run (polyfork roofline-string-light-run) is a single mesh: no single dark bulb,
// no knot. Works in any look; in the cutout look the lit bulbs bloom (colour > 1, toneMapped off).
//
//   import {makeStrand, makeKnot} from '/reelkit/props/minilights.js';
//   const S = makeStrand(E, {points: [V(..), V(..), ..], n: 24, bulb: .35});   // a strand along a curve (world or parent units)
//   S.set({lit: false, out: [7]});          // all dark, bulb 7 burnt black (per frame; pure function of the args)
//   S.set({lit: true, out: [7], hole: [3]});   // lit, 7 burnt, 3 missing (empty socket)
//   S.bulbs[i].g                            // each bulb's group (world pos via getWorldPosition)
//   const K = makeKnot(E, {r: 1.6, n: 60, seed: 4});   // tangled ball of the same strand (attic knot; scale it up for the Milky Way)
//   K.set({lit: true, k: 1})                // same set() as a strand
import * as THREE from 'three';

const COLS = [0xe8312a, 0x2fae4a, 0x2f6ee8, 0xf2b41c, 0xe8702a, 0xc23ad8];

function mats(E) {
  if (E.__miniMats) return E.__miniMats;
  const lit = COLS.map(c => {
    const m = new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(2.4), toneMapped: false});
    m.userData.noToon = true;
    return m;
  });
  const dead = COLS.map(c => new THREE.MeshStandardMaterial({color: new THREE.Color(c).lerp(new THREE.Color(0x30343a), 0.62).multiplyScalar(0.6), roughness: 0.3, metalness: 0.05}));
  const burnt = new THREE.MeshStandardMaterial({color: 0x1a1614, roughness: 0.5});
  const base = new THREE.MeshStandardMaterial({color: 0x1f5a2a, roughness: 0.6});
  const wire = new THREE.MeshStandardMaterial({color: 0x1d4a24, roughness: 0.7});
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const halo = COLS.map(c => {
    const m = new THREE.SpriteMaterial({map: glowTex, color: c, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false});
    return m;
  });
  return (E.__miniMats = {lit, dead, burnt, base, wire, halo});
}

const BULB_GEO = (() => {
  // a C7/mini bulb: a stretched teardrop pointing +y from the socket
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, y = t * 1.0;
    const r = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.34 * (1 - 0.55 * t) + (t < 0.08 ? 0.14 : 0);
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  return new THREE.LatheGeometry(pts, 14);
})();
const BASE_GEO = new THREE.CylinderGeometry(0.17, 0.15, 0.28, 10);

function makeBulb(M, ci, size) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(BASE_GEO, M.base);
  base.position.y = 0.06;
  const glass = new THREE.Mesh(BULB_GEO, M.dead[ci]);
  glass.position.y = 0.18;
  const halo = new THREE.Sprite(M.halo[ci]);
  halo.scale.setScalar(1.6);
  halo.position.y = 0.62;
  g.add(base, glass, halo);
  g.scale.setScalar(size);
  return {g, glass, base, halo, ci};
}

function strandFrom(E, curve, {n, bulb, wireR, segs, droop = 0, outward}) {
  const M = mats(E);
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, wireR, 6, false), M.wire);
  g.add(tube);
  const bulbs = [];
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const b = makeBulb(M, i % COLS.length, bulb);
    // bulbs hang off the wire: perpendicular to the tangent, toward `outward(p, i)` (default: down, then alternate)
    let dir = outward ? outward(p, i, tan) : new THREE.Vector3(0, -1, 0);
    dir = dir.clone().sub(tan.clone().multiplyScalar(dir.dot(tan))).normalize();
    if (!isFinite(dir.x) || dir.lengthSq() < 0.5) dir.set(0, -1, 0);
    q.setFromUnitVectors(up, dir);
    b.g.quaternion.copy(q);
    b.g.position.copy(p);
    g.add(b.g);
    bulbs.push(b);
  }
  const api = {
    g,
    tube,
    bulbs,
    curve,
    // lit: on/off, k: 0..1 brightness fade (lit only), out: burnt bulb indices, hole: missing bulbs (socket only), halo: show halos
    set({lit = false, out = [], hole = [], halo = true, only = null} = {}) {
      bulbs.forEach((b, i) => {
        const isOut = out.includes(i), isHole = hole.includes(i);
        const on = lit && !isOut && !isHole && (!only || only(i));
        b.glass.visible = !isHole;
        b.glass.material = isOut ? M.burnt : on ? M.lit[b.ci] : M.dead[b.ci];
        b.halo.visible = on && halo;
      });
      return api;
    },
    world(i, v = new THREE.Vector3()) {
      bulbs[i].g.updateWorldMatrix(true, false);
      return bulbs[i].g.localToWorld(v.set(0, 0.6, 0));
    }
  };
  g.userData.strand = api;
  return api.set();
}

/** A strand along a curve through `points` (CatmullRom). */
export function makeStrand(E, {points, n = 20, bulb = 0.35, wireR = 0.035, outward, closed = false} = {}) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.3);
  return strandFrom(E, curve, {n, bulb, wireR, segs: Math.max(40, n * 6), outward});
}

/** A tangled ball of strand (the attic knot). Deterministic from seed. r = ball radius, turns = how many loops. */
export function makeKnot(E, {r = 1.6, n = 70, turns = 9, seed = 4, bulb = 0.32, wireR = 0.04} = {}) {
  const pts = [];
  const N = turns * 14;
  const h = k => {
    const x = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const f = [0, 1, 2].map(a => [1 + h(a + 1) * 2.2, 1.3 + h(a + 5) * 2.7, h(a + 9) * 6.3, h(a + 13) * 6.3]);
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2 * turns * 0.25;
    const v = new THREE.Vector3(
      Math.sin(t * f[0][0] + f[0][2]) + 0.6 * Math.sin(t * f[0][1] + f[0][3]),
      Math.sin(t * f[1][0] + f[1][2]) + 0.6 * Math.sin(t * f[1][1] + f[1][3]),
      Math.sin(t * f[2][0] + f[2][2]) + 0.6 * Math.sin(t * f[2][1] + f[2][3])
    );
    v.multiplyScalar(r / 1.6);
    // squash a little so it sits like a heap
    v.y *= 0.78;
    pts.push(v);
  }
  // two loose tails (one ends in the plug)
  const tail = pts[pts.length - 1].clone();
  pts.push(tail.clone().add(new THREE.Vector3(r * 0.5, -r * 0.2, r * 0.4)), tail.clone().add(new THREE.Vector3(r * 1.1, -r * 0.6, r * 0.7)));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const center = new THREE.Vector3();
  const api = strandFrom(E, curve, {
    n,
    bulb,
    wireR,
    segs: N * 4,
    outward: p => p.clone().sub(center).normalize()
  });
  // plug at the loose end
  const plug = new THREE.Group();
  const pm = new THREE.MeshStandardMaterial({color: 0x2a6a32, roughness: 0.6});
  plug.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.2), pm));
  const pr = new THREE.MeshStandardMaterial({color: 0xd8c27a, metalness: 0.8, roughness: 0.3});
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.1), pr);
    p.position.set(s * 0.08, -0.35, 0);
    plug.add(p);
  }
  plug.position.copy(curve.getPointAt(1));
  plug.scale.setScalar(r / 1.6);
  api.g.add(plug);
  api.plug = plug;
  return api;
}
