import { G, RHO, RHO_AIR, smooth } from './floatConstants.js';
import * as THREE from 'three/webgpu';

// One floating object's step: buoyancy, added mass, drag, the water carrying it and the
// wind (Floaters.float), called with `this` the Floaters.

export function float(f, dt, samples, k, wind) {
  const m = f.mesh, p = m.position;
  const sx = samples[k + 1], sz = samples[k + 2];
  const H = samples[k] - this.ownWaves(f, samples[k]);
  f.age += dt;
  // the probe reads back asynchronously: a sample may repeat for a frame or two, so
  // take the rate of change of the surface from fresh samples only
  if (f.lastH === null) { f.lastH = H; f.lastT = f.age; }
  else if (f.fresh) {
    const span = Math.max(f.age - f.lastT, dt);
    // the height is read where the object is; take its own motion over the slope out
    const etaT = Math.max(-6, Math.min(6, (H - f.lastH) / span - (f.vel.x * sx + f.vel.z * sz)));
    // and its acceleration, with the mean squares of both (their ratio is w^2 of the waves here)
    const etaTT = Math.max(-40, Math.min(40, (etaT - f.etaT) / span));
    f.etaTT = (f.etaTT ?? 0) + (etaTT - (f.etaTT ?? 0)) * 0.5;
    const km = 1 - Math.exp(-span / 5);
    f.msV = (f.msV ?? 0) + (etaT * etaT - (f.msV ?? 0)) * km;
    f.msA = (f.msA ?? 0) + (etaTT * etaTT - (f.msA ?? 0)) * km;
    f.etaT = etaT;
    f.lastH = H; f.lastT = f.age;
  }

  // ---- heave ----
  const bottom = p.y + f.base;
  const top = bottom + f.height;
  const imm = THREE.MathUtils.clamp(H - bottom, 0, f.height);
  const wasIn = f.imm > 0;
  // added mass ~0.6 of the displaced water's mass (as for a floating box or cylinder)
  const added = 0.6 * RHO * f.area * imm;
  const M = f.mass + added;
  // slamming: the water swept into motion on the way in takes its share of the
  // momentum, and the energy that goes is what throws up the splash
  let slam = 0;
  if (added > f.added && f.vy < 0) {
    const v0 = f.vy;
    f.vy *= (f.mass + f.added) / M;
    slam = 0.5 * (f.mass + f.added) * v0 * v0 - 0.5 * M * f.vy * f.vy;
  }
  if (!wasIn && imm > 0) this.entry(f, H);
  if (slam > 0 && f.entering > 0) f.slamEnergy += slam;
  f.added = added;
  f.imm = imm;
  let a = (RHO * G * f.area * imm) / M - (f.mass * G) / M;
  // Once a wave runs right over the object (a nearly neutral one like a pineapple goes
  // awash), the waterline model above sees no more of it. What it misses is the wave's
  // dynamic pressure gradient across the body, rho V a_w (Froude-Krylov), plus the
  // added mass's share, with a_w the water's vertical acceleration (the surface's,
  // decaying as exp(-k z) with depth, k = w^2 / g of the waves here): under water the
  // object moves with the water's orbits instead of sinking through them.
  const under = Math.max(H - top, 0);
  if (under > 0 && f.msV > 1e-6) {
    const kw = Math.min(f.msA / f.msV, 400) / G;
    a += (((RHO * f.area * f.height + added) / M) * f.etaTT * Math.exp(-kw * (under + 0.5 * f.height))) * smooth(0, 0.1 * f.height, under);
  }
  // radiation damping at the natural frequency (the waves it makes are mostly there).
  // The Haskind relation B = rho w^3 A^2 / 2g is the long-wave limit and an upper bound
  // for a body this size (k R ~ 0.7 at its heave frequency); diffraction theory for a
  // floating hemisphere (Hulme 1982) gives about 0.45 of it there.
  const wn = Math.sqrt((RHO * G * f.area) / (f.mass + 0.6 * RHO * f.area * f.height * f.fill));
  const kn = (wn * wn) / G;
  const B = 0.45 * (RHO * wn * wn * wn * f.area * f.area) / (2 * G) * Math.exp(-kn * kn * f.sigma2) * smooth(0, 0.3, imm / f.height);
  f.vy += a * dt;
  // form drag (Cd ~1 for a flat bottom, or the body's own Cd A) on the motion relative to the surface, and the
  // radiation damping, both implicit so a hard splash-down can't overshoot
  const w = f.vy - f.etaT * (imm > 0 ? 1 : 0);
  const cq = (0.5 * (f.dragArea ?? 1.0 * f.area) * RHO * Math.abs(w)) * (imm > 0 ? 1 : 0);
  const wNew = w / (1 + ((cq + B) * dt) / M);
  f.vy += wNew - w;
  f.radiated = (f.radiated || 0) + B * wNew * wNew * dt;   // J, for checking against the field
  p.y += f.vy * dt;
  // fully under: the surface feels the volume less the deeper it is
  const depth = Math.max(H - top, 0);
  f.volume = f.area * imm * Math.exp(-depth / (f.width * 0.5));
  // the air cavity torn open behind a hard-hitting object displaces water just as the
  // object does, until it closes (and throws up the rebound jet)
  if (f.cavity) {
    f.cavity.t += dt;
    const c = f.cavity, u = c.t / c.T;
    if (u >= 1) f.cavity = null;
    else f.volume += c.V * Math.sin(Math.PI * u);
  }
  if (f.mesh.visible && this.coupled(p)) {
    const dV = f.volume - (f.sentVolume ?? 0);
    if (dV !== 0) f.hist.push([this.frame, dV, this.T[(this.frame - 1) & 1023]]);
    f.sentVolume = f.volume;
  } else { f.hist.length = 0; f.sentVolume = f.volume; }

  // ---- carried by the water ----
  const wet = smooth(0, 0.25, imm / f.height);
  if (wet > 0.02) {
    // orbital velocity: the water's acceleration integrated along the object's path.
    // The slope seen along that path has a small mean (the object doesn't follow the
    // water exactly) and long swell is badly served by a leaky integral; integrated, both
    // carry the object off at up to ~0.5 m/s. So only the slope's swings drive it, and
    // it forgets within a few seconds: it rides wind sea and wake waves, not the swell
    const km = 1 - Math.exp(-dt / 4);
    f.meanSlope.x += (sx - f.meanSlope.x) * km;
    f.meanSlope.y += (sz - f.meanSlope.y) * km;
    const leak = Math.exp(-dt / 3);
    f.orbit.x = (f.orbit.x - G * (sx - f.meanSlope.x) * dt) * leak;
    f.orbit.y = (f.orbit.y - G * (sz - f.meanSlope.y) * dt) * leak;
    // Stokes drift of the wind sea at the surface, ~1.3 % of the wind speed downwind
    // (fully developed seas, e.g. Ardhuin et al. 2009), building up over ~10 s
    const kd = 1 - Math.exp(-dt / 10);
    f.drift.x += (0.013 * wind.x - f.drift.x) * kd;
    f.drift.y += (0.013 * wind.y - f.drift.y) * kd;
  } else if (f.orbit.lengthSq() + f.drift.lengthSq() > 0) {
    // airborne: the water's velocity becomes the object's own
    f.rel.add(f.orbit).add(f.drift);
    f.orbit.set(0, 0);
    f.drift.set(0, 0);
  }
  // own motion through the water: wind on the freeboard against form drag below
  const freeboard = f.height - imm;
  const ws = wind.length();
  const Mh = f.mass + 0.5 * RHO * f.area * imm;
  const aw = (0.5 * RHO_AIR * (1.0 * f.width * freeboard + (f.windArea || 0)) * ws) / Mh;   // times wind vector
  f.rel.x += aw * wind.x * dt;
  f.rel.y += aw * wind.y * dt;
  const cd = (0.5 * 1.05 * RHO * f.width * imm) / Mh;
  f.rel.multiplyScalar(1 / (1 + cd * f.rel.length() * dt + 0.05 * wet * dt));
  // keep the scene together: a soft tether beyond 55 m from the middle
  const rc = Math.hypot(p.x, p.z);
  if (rc > 55) { f.rel.x -= p.x * 0.02 * dt; f.rel.y -= p.z * 0.02 * dt; }
  f.vel.set(f.rel.x + (f.orbit.x + f.drift.x) * wet, f.vy, f.rel.y + (f.orbit.y + f.drift.y) * wet);
  p.x += f.vel.x * dt;
  p.z += f.vel.z * dt;
  const ground = this.groundAt(p.x, p.z) - f.base;
  if (p.y < ground) { p.y = ground; f.vy = Math.max(f.vy, 0); f.rel.multiplyScalar(Math.exp(-8 * dt)); f.orbit.multiplyScalar(Math.exp(-8 * dt)); }

  // ---- white water and splash ----
  if (f.entering > 0) {
    f.entering -= dt;
    if (f.entering <= 0) this.splashOut(f);
  }
  f.splash *= Math.exp(-dt / 0.35);
  if (f.ring) { f.ring.t += dt; if (f.ring.t > 6) f.ring = null; }
  // ---- the waterline: slaps, spray, a foam collar, wetting ----
  // Relative motion of object and water where they meet: heave against the surface's
  // own rise and fall, and the object's motion through the water.
  const piercing = imm > 0 && top > H;
  const relH = f.rel.length();
  const un = Math.hypot(w, relH);
  f.sinceEntry = (f.sinceEntry ?? 9) + dt;
  if (this.splash && piercing && f.sinceEntry > 0.8) {
    // Slaps come and go with the waves: a Poisson rate rising with how hard the water
    // meets the side (nothing below ~0.35 m/s, a few a second at 1 m/s). The water
    // thrown up leaves at ~1-2.5 times that speed (a jet squeezed out along the face),
    // so calm water gives nothing, a gale spray metres high.
    const ex = un - 0.35;
    if (ex > 0 && this.rand() < 4 * ex * dt) {
      // which face: the one the water is running at (the object's own motion, and the
      // waves coming from upwind); a slam down sprays all round
      const ws = wind.length() || 1;
      let ax = f.rel.x - (wind.x / ws) * 0.6, az = f.rel.y - (wind.y / ws) * 0.6;
      const al = Math.hypot(ax, az) || 1;
      ax /= al; az /= al;
      const all = -w > relH + 0.5;
      this.splash.slap(p.x, H, p.z, f.width * 0.5, ax, az, un, all);
    }
  }
  // foam collar: churned up round the waterline in proportion to the relative motion,
  // heavier for hard slams and for objects ploughing through the water
  const churn = 1.2 * Math.max(un - 0.2, 0) ** 1.5 + Math.max(Math.abs(w) - 1.0, 0) * 0.6 + Math.max(relH - 1.2, 0) * 0.5;
  f.churn = piercing ? churn : 0;
  // wetting: the water runs up the side by its stagnation head (relative speed^2 / 2g)
  // and the side stays dark until it drains and dries (~0.1 m/s)
  const reach = H + (un * un) / (2 * G) - p.y;
  f.wetRel = Math.max((f.wetRel ?? reach) - 0.1 * dt, reach);
  if (f.wetU) f.wetU.value = p.y + f.wetRel;
  f.sx = sx; f.sz = sz; f.wet = wet; f.H = H;
  f.active = Math.abs(f.volume - (f.prevVolume ?? f.volume)) > 2e-4 * dt * 60 || f.rel.length() > 0.05 || f.splash > 0.01 || f.churn > 0 || !!f.ring;
  f.prevVolume = f.volume;
}
