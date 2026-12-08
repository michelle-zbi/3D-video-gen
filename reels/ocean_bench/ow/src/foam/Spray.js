import * as THREE from 'three/webgpu';
import {
  Fn, If, Discard, float, int, ivec2, vec2, vec3, vec4, uniform, varying, dot, exp, floor, fract, length, log, max, min, mix,
  pow, select, sin, smoothstep, sqrt, instanceIndex, positionGeometry, cameraViewMatrix, cameraProjectionMatrix, texture,
} from 'three/tsl';
import { Grid } from '../core/grid.js';
import { cascadeUniforms } from '../waves/sample.js';

// Spindrift (spume): in strong wind the air tears drops off the crests of breaking waves
// and blows them downwind in low, streaming veils.
//
// Physics:
//  * Onset. Spume drops (r0 >= 20 um) are only torn off once the 10 m wind passes a
//    threshold of 8-11 m/s (Monahan et al. 1983; Andreas et al. 1995; as summarised in
//    Andreas, Jones & Fairall 2010, JGR 115, C12065): production ramps in over 9-11 m/s.
//  * Production. The spray generation function Andreas (2002) recommends for spume
//    (Fairall et al. 1994, merged with Monahan et al. 1986) scales with wind like the
//    whitecap fraction, W ~ U10^3.41 (Monahan & O'Muircheartaigh 1980): a fixed number of
//    drops per m^2 of sea per second ~ W(U). Here: each slot of the pool looks at a random
//    spot once per cycle and is emitted there with a probability proportional to the
//    stage-A (fresh) foam the simulation has there, scaled with wind so that the emission
//    rate per m^2 of sea follows W(U) (physics check 12).
//  * Flight. Each particle is a clump of drops of one radius r0 (30-400 um, a steep
//    power law as dF/dr0 at large radii), launched from the crest at about half the crest
//    wind speed and 0.5-2 m/s upward, then ballistic with drag toward the local wind
//    (neutral log profile, Charnock roughness): dv/dt = (U(z) - v) / tau - g, with the
//    drop's response time tau = rho_w d^2 / (18 mu (1 + 0.15 Re^0.687)) (Stokes with the
//    Schiller-Naumann correction). Clumps spread (grow, thin) as they fly, and land back
//    on the sea.
// State lives in grid fields (gpgpu.js: compute on WebGPU, fragment passes on WebGL):
// position + age, velocity + drop radius.

const RHO_W = 1025, MU_AIR = 1.8e-5, RHO_AIR = 1.22, KAPPA = 0.41;
export const SPUME_ONSET = [9, 11]; // m/s, ramp of the production

// Friction velocity and roughness for U10 (Charnock, alpha 0.011).
export function charnock(U10) {
  let us = 0.035 * U10;
  for (let i = 0; i < 30; i++) us = (KAPPA * U10) / Math.log(10 / Math.max((0.011 * us * us) / 9.81, 1e-6));
  return { us, z0: Math.max((0.011 * us * us) / 9.81, 1e-6) };
}

export class Spray {
  constructor(renderer, sim, sky, { width = 256, height = 128, area = 140, member = 8 } = {}) {
    this.renderer = renderer;
    this.sim = sim;
    const grid = this.grid = new Grid(renderer, width, height);
    this.count = width * height;
    this.member = member;
    const s = sky.uniforms;
    const cas = cascadeUniforms(sim);
    const foam1 = texture(sim.cascades[1].foam.texture), foam2 = texture(sim.cascades[2].foam.texture);
    const u = this.uniforms = {
      uTime: uniform(0),
      uDt: uniform(1 / 60),
      uWind: uniform(new THREE.Vector2()),
      uUstar: uniform(0.5),
      uZ0: uniform(1e-3),
      uOn: uniform(0),          // production ramp (onset)
      uProb: uniform(0.35),     // emission probability per unit fresh foam per cycle (update)
      uOrigin: uniform(new THREE.Vector2()),
      uArea: uniform(area),
      uScale: uniform(400),
      // stylised (1 = as measured): the veils' opacity (presets sprayLook)
      uGain: uniform(1),
    };

    // fields: position + age (a < 0: not in flight), velocity + radius (m); ping-pong
    const P = [grid.field(), grid.field()], V = [grid.field(), grid.field()];
    this.P = P; this.V = V;

    const hash = (n) => fract(vec3(n, n.mul(1.618).add(0.31), n.mul(2.414).add(0.73)).mul(vec3(0.1031, 0.103, 0.0973)).mul(1013.0).sin().mul(43758.5453));
    const hash1 = (n) => fract(n.mul(0.1031).add(0.11).sin().mul(43758.5453));
    // wind at height z (log profile), along the wind
    const windAt = (z) => {
      const ws = max(length(u.uWind), 1e-3);
      const U = u.uUstar.div(KAPPA).mul(log(max(z, u.uZ0.mul(1.5)).div(u.uZ0)));
      return u.uWind.div(ws).mul(max(U, 0.0));
    };
    // one step of particle i (stream i / member): returns { p: vec4, v: vec4 }
    const stepAt = (pf, vf, x, y) => {
      const i = y.mul(width).add(x).toVar();
      const stream = float(i.div(member)).toVar();
      const k = float(i.mod(member)).toVar();
      const per = hash1(stream.add(7.7)).mul(1.2).add(1.2);              // cycle 1.2-2.4 s
      const ph = u.uTime.div(per).add(hash1(stream.add(3.3)));
      const cycle = floor(ph).toVar();
      const age = fract(ph).mul(per);
      const p0 = grid.load(pf, x, y).toVar(), v0 = grid.load(vf, x, y).toVar();
      const outP = vec4(0.0).toVar(), outV = vec4(0.0).toVar();
      // a new cycle began this step: look at a random spot, emit if a crest is breaking
      const fresh = age.lessThan(u.uDt);
      const h = hash(cycle.mul(17.31).add(stream.mul(0.137))).toVar();
      const xz = u.uOrigin.add(h.xy.sub(0.5).mul(u.uArea)).toVar();
      const foamA = foam1.sample(xz.div(cas.uL.y)).level(0).r.add(foam2.sample(xz.div(cas.uL.z)).level(0).r.mul(0.5));
      const breaking = smoothstep(0.08, 0.24, foamA);
      const emit = h.z.lessThan(breaking.mul(u.uProb).mul(u.uOn));
      // launch: the members of a stream leave the crest one after another
      const hk = hash(stream.mul(5.1).add(k.mul(1.37)).add(cycle.mul(0.71))).toVar();
      const base = vec3(xz.x, 0.0, xz.y).add(cas.oceanDisp(xz, vec3(1.0))).add(vec3(0.0, 0.15, 0.0));
      const ws = max(length(u.uWind), 1e-3);
      const wd = u.uWind.div(ws);
      const side = vec2(wd.y.negate(), wd.x);
      // (along the breaking crest, which lies across the wind, a metre or two either way)
      const off = wd.mul(hk.y.sub(0.5).mul(0.6)).add(side.mul(hk.x.sub(0.5).mul(3.0)));
      const startP = vec4(base.add(vec3(off.x, hk.y.mul(0.1), off.y)), hk.z.mul(-0.3));   // (staggered start)
      const Uc = windAt(float(0.5)).mul(0.5);
      const startV = vec3(Uc.x, hk.z.mul(1.5).add(0.5), Uc.y);
      // radius: dF/dr0 ~ r0^-2.8 above ~30 um (inverse CDF), capped at 400 um
      const r0 = min(float(30e-6).mul(pow(float(1).sub(hk.x.mul(0.97)), float(-1 / 1.8))), 400e-6);
      If2(fresh, () => {
        outP.assign(select(emit, startP, vec4(0.0, -100.0, 0.0, -1.0)));
        outV.assign(vec4(startV, select(emit, r0, 0.0)));
      }, () => {
        // in flight: drag toward the wind at its height, gravity
        const alive = p0.w.greaterThan(-0.5).and(v0.w.greaterThan(0.0));
        const t1 = p0.w.add(u.uDt);
        const go = t1.greaterThan(0.0);
        const d = v0.w.mul(2.0);
        const wz = windAt(p0.y.sub(cas.oceanDisp(p0.xz, vec3(1.0)).y).add(0.05));
        const rel = vec3(wz.x, 0.0, wz.y).sub(v0.xyz).toVar();
        const Re = length(rel).mul(d).mul(RHO_AIR / MU_AIR);
        const tau = d.mul(d).mul(RHO_W / (18 * MU_AIR)).div(pow(Re, 0.687).mul(0.15).add(1.0));
        // implicit drag (stable for tau << dt)
        const a = u.uDt.div(tau.add(u.uDt));
        const vn = v0.xyz.add(rel.mul(a)).sub(vec3(0.0, u.uDt.mul(9.81), 0.0));
        const pn = p0.xyz.add(vn.mul(u.uDt));
        // lands where it meets the water again
        const landed = pn.y.lessThan(cas.oceanDisp(pn.xz, vec3(1.0)).y).and(t1.greaterThan(0.1));
        const ok = alive.and(landed.not());
        outP.assign(select(ok, vec4(select(go, pn, p0.xyz), t1), vec4(0.0, -100.0, 0.0, -1.0)));
        outV.assign(select(ok, vec4(select(go, vn, v0.xyz), v0.w), vec4(0.0)));
      });
      return { p: outP, v: outV };
    };
    // two pass pairs (A -> B, B -> A)
    this.passes = [0, 1].map((f) => {
      const src = f, dst = 1 - f;
      return [
        grid.pass(P[dst], (x, y) => stepAt(P[src], V[src], x, y).p),
        grid.pass(V[dst], (x, y) => stepAt(P[src], V[src], x, y).v),
      ];
    });
    this.flip = 0;

    // ---- drawing: a soft billboard per clump ----
    const corner = positionGeometry.xy;
    this.meshes = [0, 1].map((f) => {
      const idx = int(instanceIndex);
      const x = idx.mod(width), y = idx.div(width);
      const p = grid.load(P[f], x, y), v = grid.load(V[f], x, y);
      const age = p.w;
      const on = age.greaterThan(0.0).and(v.w.greaterThan(0.0));
      const c = cameraViewMatrix.mul(vec4(p.xyz, 1.0));
      const depth = max(c.z.negate(), 0.3);
      // a clump spreads as it flies (turbulent dispersion ~ 0.3 m/s, faster in the gusts
      // over a breaking crest: a veil a metre or two across within a second)
      const size = float(0.3).add(age.mul(0.9)).mul(v.w.div(150e-6).sqrt().mul(0.5).add(0.5));
      // (fades in over its first 0.15 s: a clump torn off a crest starts as a thin sheet,
      // not a dot; and fades out with distance before its sprites get small)
      const vAlpha = varying(select(on, exp(age.mul(-1.2)).mul(smoothstep(0.0, 0.15, age)).mul(float(1).sub(smoothstep(50.0, 95.0, depth))).mul(smoothstep(3.0, 10.0, depth)), 0.0));
      const vUv = varying(corner);
      const vv = cameraViewMatrix.mul(vec4(v.xyz, 0.0)).xyz;
      const l = length(vv.xy);
      // drawn out along its motion (a clump is a trail of drops torn off one after
      // another, and the wind combs it into streaks), 2:1 to 4:1: rounder, the sprites
      // read as soft blobs of smoke
      const stretch = min(l.mul(0.12).add(1.0), 3.0);
      const vSeed = varying(fract(float(idx).mul(0.6180339)).mul(40.0));
      const vSpread = varying(float(1).div(stretch.add(1.0)));
      const m = new THREE.NodeMaterial();
      const dir = select(l.greaterThan(1e-4), vv.xy.div(max(l, 1e-4)), vec2(0.0, 1.0));
      const half = size.mul(stretch.add(1.0));
      const off = dir.mul(corner.y).mul(half).add(vec2(dir.y.negate(), dir.x).mul(corner.x).mul(size));
      m.vertexNode = cameraProjectionMatrix.mul(vec4(c.xy.add(off), c.z, c.w));
      m.fragmentNode = Fn(() => {
        const r2 = dot(vUv, vUv);
        Discard(r2.greaterThan(1.0).or(vAlpha.lessThanEqual(0.0)));
        // (a soft veil: Gaussian to the sprite's rim, no visible edge)
        // (combed by the wind: fine streaks along its motion, of uneven strength, so a veil
        // reads as torn spray and not a puff)
        const sx = vUv.x.mul(3.5).add(vSeed);
        const comb = sin(sx.mul(2.1)).mul(0.5).add(sin(sx.mul(4.7).add(1.3)).mul(0.3)).add(sin(sx.mul(9.3).add(vSeed.mul(0.37))).mul(0.2)).mul(0.5).add(0.5);
        const streaks = mix(float(1), comb.mul(comb).mul(2.2), 0.75);
        const a = exp(r2.mul(-3.5)).sub(exp(-3.5)).mul(vAlpha).mul(0.13).mul(vSpread).mul(u.uGain).mul(streaks);
        // drops scatter the sky's light (and the sun's, forward): a white mist, as bright as
        // the sky's mean (the sky colours greyed: a cloud of drops scatters all colours alike)
        const sunUp = smoothstep(-0.05, 0.15, s.uSunDir.y);
        const sky = s.uZenith.mul(0.4).add(s.uHorizon.mul(0.8)).mul(1.2);
        const col = mix(sky, vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))), 0.7).add(s.uSunColor.mul(s.uSunIntensity).mul(sunUp).mul(0.15))
          .add(s.uFlashCol.mul(s.uFlashE.mul(1 / Math.PI)));
        return vec4(col, a);
      })();
      m.transparent = true;
      m.depthWrite = false;
      m.side = THREE.DoubleSide;
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.instanceCount = this.count;
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      return mesh;
    });
    this.object = new THREE.Group();
    this.object.add(...this.meshes);
    this.time = 0;
    this.enabled = true;
  }

  // wind: Vector2 (m/s). Once a frame after the ocean simulation.
  update(dt, camera, wind, underwater = false) {
    const u = this.uniforms;
    const U = wind.length();
    u.uOn.value = this.enabled ? THREE.MathUtils.smoothstep(U, SPUME_ONSET[0], SPUME_ONSET[1]) : 0;
    // Emissions per m^2 of sea must follow the generation function, ~W(U) ~ U^3.41. They are
    // placed on actively breaking crests, whose area in this simulation grows as ~U^2.1
    // (measured by physics check 12 at a fixed emission probability), so the rate per unit
    // breaking area rises as U^1.3 (re-measure if the foam model or its calibration change).
    // (this.rate: stylised, 1 as measured; presets sprayLook.rate)
    u.uProb.value = Math.min(0.35 * Math.pow(Math.max(U, 1) / 18, 1.32) * (this.rate ?? 1), 1);
    const active = u.uOn.value > 0 && !underwater && camera.position.y < 150;
    this.meshes.forEach((m) => (m.visible = false));
    if (!active && !this._was) return;
    this._was = active;
    this.time += dt;
    u.uTime.value = this.time;
    u.uDt.value = Math.max(dt, 1e-4);
    u.uWind.value.copy(wind);
    const { us, z0 } = charnock(Math.max(U, 0.5));
    u.uUstar.value = us; u.uZ0.value = z0;
    // emit around where the camera looks, a little upwind so the spray blows into view
    if (camera) {
      const dir = camera.getWorldDirection(this._d || (this._d = new THREE.Vector3()));
      const ahead = Math.min(40, Math.max(10, camera.position.y * 3));
      const wn = U > 0.01 ? 1 / U : 0;
      u.uOrigin.value.set(camera.position.x + dir.x * ahead - wind.x * wn * 8, camera.position.z + dir.z * ahead - wind.y * wn * 8);
    }
    this.grid.run(this.passes[this.flip]);
    this._ran = true;
    this.flip = 1 - this.flip;
    this.meshes[this.flip].visible = active;
  }

  // Physics suite: the current particle state (position+age, velocity+radius), 8 floats each.
  async read() {
    const f = this.flip, r = this.renderer, g = this.grid;
    if (!this._ran) return { p: new Float32Array(this.count * 4), v: new Float32Array(this.count * 4) };
    const get = async (fld) => (fld.buf ? new Float32Array(await r.getArrayBufferAsync(fld.buf.value))
      : Float32Array.from(await r.readRenderTargetPixelsAsync(fld.rt, 0, 0, g.width, g.height)));
    return { p: await get(this.P[f]), v: await get(this.V[f]) };
  }
}

const If2 = (cond, a, b) => { If(cond, a).Else(b); };
