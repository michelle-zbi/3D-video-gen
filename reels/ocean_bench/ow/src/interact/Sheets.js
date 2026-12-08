import * as THREE from 'three/webgpu';
import { Fn, Discard, float, vec2, vec3, vec4, uniform, attribute, varying, select, clamp, cos, cross, dot, exp, floor, fract, max, min, mix, normalize, pow, reflect, sin, smoothstep, positionGeometry, cameraPosition, cameraViewMatrix, cameraProjectionMatrix } from 'three/tsl';
import { skyNodes } from '../sky/skyNodes.js';
import { hash21 } from './splashMaterial.js';

// ---------------------------------------------------------------------------------------
// The sheets: the crown thrown up round the object as it goes in, and the rebound
// (Worthington) jet. Each is one instanced surface of revolution, grid (theta, s), whose
// shape is a streakline: the point at s is the water that left the base at time
// tau = (1 - s) min(age, emission time), flown ballistically (with a little air drag)
// since. So the rim (s = 1) is the first, fastest water, highest and furthest out, and
// the sheet runs down to the base where the slower water is still leaving: the same
// launch law the crown's drops are thrown with (Splash.emit), so the drops leave from
// the sheet's rim. Water that has fallen back below the surface is cut away.
// The sheet itself is thin, clear water (a few mm): it shows the sky reflected (Fresnel)
// and the view through it, streaked white where it is aerated (rim and base), and as it
// stretches it tears: holes open in it, and its rim breaks into fingers (Rayleigh-Plateau
// ligaments; Marmottant & Villermaux 2004, JFM 498): ~20-30 round the rim, as crowns
// from drops to bodies a metre across show, a little more on the bigger ones).
// Crown (kind 0): launch speed U = vIn (0.75 - 0.4 u) (1 + 0.18 n(theta)) at
// 72 - 26 u degrees, u = tau / emission time. Jet (kind 1): a column of radius Rj
// tapering to its tip, water leaving at V (1 - 0.7 u) straight up.
export const MAX_SHEETS = 12;
const NA = 96, NS = 24;
const vnoise2 = (p) => {
  const i = floor(p), f = fract(p);
  const w = f.mul(f).mul(f.mul(-2.0).add(3.0));
  return mix(mix(hash21(i), hash21(i.add(vec2(1, 0))), w.x), mix(hash21(i.add(vec2(0, 1))), hash21(i.add(vec2(1, 1))), w.x), w.y);
};
function sheetMaterial(sky, uTime) {
  const s = sky.uniforms;
  const sk = skyNodes(s);
  const iA = attribute('iA', 'vec4');   // x, water level y0, z, start time
  const iB = attribute('iB', 'vec4');   // vIn (crown) or V (jet) m/s, base radius R (m), kind, seed
  const iC = attribute('iC', 'vec4');   // emission time (s), jet radius (m), strength, unused
  const age = max(uTime.sub(iA.w), 0.0);
  const seed = iB.w;
  const jet = iB.z.greaterThan(0.5);
  const te = iC.x;
  const K = 0.4;   // air drag on the sheet (1/s)
  // position of the sheet at (theta, s)
  const at = (th, sv) => {
    const n1 = sin(th.mul(3.0).add(seed.mul(6.1))).mul(0.5).add(sin(th.mul(5.0).add(seed.mul(11.3))).mul(0.3)).add(sin(th.mul(11.0).add(seed.mul(2.9))).mul(0.2));
    const tau = float(1).sub(sv).mul(min(age, te));
    const u = tau.div(te);
    const dl = age.sub(tau);
    const E = float(1).sub(exp(dl.mul(-K))).div(K);
    // crown
    const U = iB.x.mul(float(0.75).sub(u.mul(0.4))).mul(n1.mul(0.18).add(1.0));
    const al = float(1.25).sub(u.mul(0.45)).add(n1.mul(0.08));
    const rC = iB.y.mul(1.05).add(U.mul(cos(al)).mul(E));
    const yC = U.mul(sin(al)).add(9.81 / K).mul(E).sub(dl.mul(9.81 / K));
    // jet: a column, thinning to its tip and wavering (it is unstable and breaks up)
    const V = iB.x.mul(float(1).sub(u.mul(0.7)));
    const yJ = V.mul(dl).sub(dl.mul(dl).mul(4.905));
    const rJ = iC.y.mul(float(1).sub(sv).mul(0.75).add(0.25)).mul(sin(sv.mul(17.0).add(seed.mul(5.0)).add(age.mul(9.0))).mul(0.2).add(1.0));
    const r = select(jet, rJ, rC);
    const y = select(jet, yJ, yC);
    return vec3(iA.x.add(cos(th).mul(r)), iA.y.add(y), iA.z.add(sin(th).mul(r)));
  };
  const th = positionGeometry.x.mul(2 * Math.PI), sv = positionGeometry.y;
  const p = at(th, sv);
  const pT = at(th.add(0.02), sv), pS = at(th, sv.add(0.01));
  const nrm = normalize(cross(pT.sub(p), pS.sub(p)));
  const vWorld = varying(p);
  const vN = varying(nrm);
  const vTh = varying(positionGeometry.x);
  const vS = varying(sv);
  const vRise = varying(p.y.sub(iA.y));
  const m = new THREE.NodeMaterial();
  m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p, 1.0)));
  m.fragmentNode = Fn(() => {
    // fallen back under the water: gone
    Discard(vRise.lessThan(-0.02));
    const V = normalize(cameraPosition.sub(vWorld)).toVar();
    const N0 = normalize(vN);
    const N = select(dot(N0, V).lessThan(0.0), N0.negate(), N0).toVar();
    const cosv = max(dot(N, V), 0.0);
    const F = float(0.02).add(pow(float(1).sub(cosv), 5.0).mul(0.98));
    const R = reflect(V.negate(), N);
    const L = normalize(s.uSunDir);
    const sunUp = smoothstep(-0.05, 0.15, L.y);
    const sunRad = s.uSunColor.mul(s.uSunIntensity).mul(sunUp);
    const refl = sk.skyClouds(null, R).add(sunRad.mul(pow(max(dot(R, L), 0.0), 300.0)).mul(0.4));
    const amb = s.uZenith.mul(0.55).add(s.uHorizon.mul(0.45));
    // aerated streaks along the flow (girl1 ref): white threads running up the sheet,
    // thickest at the rim, where it is tearing, and at the base, where it is churned
    const circ = vTh.mul(iB.y.mul(2 * Math.PI).mul(9.0).add(28.0).floor());   // ~30 streaks round, more on a big crown
    const along = vS.mul(3.0).sub(age.mul(2.0));
    const streak = smoothstep(0.5, 0.85, vnoise2(vec2(circ.add(seed.mul(17.0)), along)).mul(0.7).add(vnoise2(vec2(circ.mul(3.1), vS.mul(9.0))).mul(0.3)));
    const white = streak.mul(smoothstep(0.55, 1.0, vS).mul(0.7).add(0.25)).add(smoothstep(0.2, 0.0, vS).mul(0.6)).mul(iC.z).toVar();
    // tearing: holes open as the sheet stretches thin, the rim breaks into fingers
    const life = select(jet, float(0.9), te.add(iB.x.mul(0.08)));
    const tear = smoothstep(0.15, 1.0, age.div(life));
    const holes = vnoise2(vec2(vTh.mul(36.0), vS.mul(5.0).add(seed.mul(9.0))));
    const open = smoothstep(tear.mul(0.85).sub(0.2), tear.mul(0.85).sub(0.1), holes);
    Discard(open.lessThanEqual(0.0));
    const finger = sin(vTh.mul(iB.y.mul(8.0).add(20.0).floor().mul(2 * Math.PI)).add(seed)).mul(0.5).add(0.5);
    const edge = float(1).sub(select(jet, float(0.25), float(0.1).add(tear.mul(0.25))).mul(pow(finger, 3.0).oneMinus()));
    Discard(vS.greaterThan(edge));
    // torn up into drops (Splash.emit throws them) the sheet is gone well before its
    // water has fallen back
    const fade = float(1).sub(smoothstep(life.mul(0.3), life.mul(0.75), age)).mul(smoothstep(-0.02, 0.06, vRise)).mul(open);
    const whiteCol = amb.mul(1.1).add(sunRad.mul(max(dot(N, L), 0.0).mul(0.5).add(0.25)).mul(0.6));
    // the water itself: a faint blue-green from what it scatters
    const body = amb.mul(vec3(0.25, 0.42, 0.45));
    const clear = select(jet, float(0.3), float(0.1));
    const a = clamp(F.add(clear).add(white.mul(0.85)), 0.0, 1.0).mul(fade).mul(iC.z.mul(0.5).add(0.5));
    const col = refl.mul(F).add(body.mul(clear)).add(whiteCol.mul(white.mul(0.85))).div(max(F.add(clear).add(white.mul(0.85)), 1e-3));
    return vec4(col, a);
  })();
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  return m;
}

export class Sheets {
  constructor(sky, rand = Math.random) {
    this.rand = rand;
    this.time = 0;
    this.uTime = uniform(0);
    this.list = [];
    const pos = [], idx = [];
    for (let j = 0; j <= NS; j++) for (let i = 0; i <= NA; i++) pos.push(i / NA, j / NS, 0);
    for (let j = 0; j < NS; j++) for (let i = 0; i < NA; i++) {
      const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.A = new Float32Array(MAX_SHEETS * 4); this.B = new Float32Array(MAX_SHEETS * 4); this.C = new Float32Array(MAX_SHEETS * 4);
    this.aA = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage);
    this.aB = new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage);
    this.aC = new THREE.InstancedBufferAttribute(this.C, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.aA); g.setAttribute('iB', this.aB); g.setAttribute('iC', this.aC);
    g.instanceCount = 0;
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, sheetMaterial(sky, this.uTime));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  // kind 0 crown, 1 jet; speed: vIn or the jet's speed; start: delay (s)
  add({ x, y, z, speed, radius, kind = 0, te, jetR = 0, strength = 1, delay = 0, life }) {
    if (this.list.length >= MAX_SHEETS) this.list.shift();
    this.list.push({ x, y, z, t0: this.time + delay, speed, radius, kind, seed: this.rand() * 10, te, jetR, strength, end: this.time + delay + life });
  }

  update(dt) {
    this.time += dt;
    this.uTime.value = this.time;
    this.list = this.list.filter((s) => s.end > this.time);
    const n = this.list.length;
    this.list.forEach((s, i) => {
      this.A.set([s.x, s.y, s.z, s.t0], i * 4);
      this.B.set([s.speed, s.radius, s.kind, s.seed], i * 4);
      this.C.set([s.te, s.jetR, s.strength, 0], i * 4);
    });
    this.geometry.instanceCount = n;
    this.aA.needsUpdate = this.aB.needsUpdate = this.aC.needsUpdate = true;
    // a jet waiting for its cavity to close isn't drawn yet, but costs nothing
    this.mesh.visible = n > 0;
  }
}
