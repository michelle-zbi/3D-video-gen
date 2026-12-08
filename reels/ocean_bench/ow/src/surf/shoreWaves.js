// Procedural shore breakers on a precomputed travel-time field, and the beach swash
// they drive: the near-shore surface of the 'waves' surf mode (the 'solver' mode is
// Surf.js). Shared by the water surface (vertex and fragment), the buoyancy probe and
// the island's ground, so they all agree.
//
// Adapted from Ultra-Water (https://github.com/Humpalumps/Ultra-Water, MIT, Copyright (c)
// 2026 Humpalumps; see NOTICE): shoreWaves(), SHORE_GLSL and SWASH_GLSL in
// src/water/OceanSurface.js, ported from GLSL to TSL. Hash: Dave Hoskins, "Hash without
// Sine" (MIT). Changes: our island's swell (period instead of deep-water wavelength,
// direction from the preset), the maps read from the terrain atlas (Shore.js), the
// sdf-gradient gate baked into the shoaling channel, no surf-rock terms.
//
// Physics (as in Ultra-Water): the phase is w (tau + t) with tau the shallow-water travel
// time from the coast (eikonal, c = sqrt(g d)), so fronts slow down, bunch up and refract
// over the bathymetry; local wavenumber k = w / sqrt(g d); amplitude by Green's law and
// ray-tube shoaling (baked); breaking limited to 0.42 d (H/d = 0.84, McCowan's 0.78 plus
// the crest-trough asymmetry of the profile), with the shelter depth remembering bars a
// wave already broke on; a plunging lean round the break point that shares a no-fold
// budget with the Gerstner pinch; each train band-limited to the sampling interval.

import * as THREE from 'three/webgpu';
import { If, float, vec2, vec3, vec4, ivec2, uniform, texture, abs, acos, clamp, cos, distance, dot, exp, floor, fract, length, max, min, mix, pow, sin, smoothstep, sqrt, cameraPosition } from 'three/tsl';
import { smoothstepDown } from '../core/tsl.js';

const PI = Math.PI, TAU = 2 * Math.PI;


function blank(data, type) {
  const t = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat, type);
  t.needsUpdate = true;
  return t;
}

// The swell the shore waves carry, the surf mode switch and the shore textures. Part of
// surfaceUniforms() (Ocean.js).
export function shoreWaveUniforms() {
  return {
    uWavesOn: uniform(0),            // 1: procedural shore waves (and the island shown)
    // amplitude (m), deep-water wavelength of the main train (m), speed factor, steepness
    // (Ultra-Water's uShoreWave); main.js sets it from the preset's swell
    uShoreWave: uniform(new THREE.Vector4(0.7, 156, 1, 1)),
    uSwellDir: uniform(new THREE.Vector2(0.1, -0.99)),   // propagation direction (xz)
    uShoreTime: uniform(0),
    uShoreDebug: uniform(0),
    uLipOn: uniform(0),              // 1: the breaker lips are drawn (BreakerLips.js)
    // where a lip is drawn now or was a moment ago, 0..1 (r), on a window of the island's map
    // grid round the camera (BreakerLips.js), and that window: origin x, z (m), 1 / size (1/m), texels
    uLipCover: texture(blank(new Uint8Array([0, 0, 0, 0]), THREE.UnsignedByteType)),
    uLipCoverRect: uniform(new THREE.Vector4(0, 0, 1e-6, 2)),   // w: the window's size in texels
    uShoreNoise: texture(blank(new Uint8Array([128, 128, 128, 255]), THREE.UnsignedByteType)),
    // foam: r lace (coverage by erosion), g billow height, ba billow normal (x, z), RGBA8
    uShoreFoam: texture(blank(new Uint8Array([128, 128, 128, 128]), THREE.UnsignedByteType)),
    // sand: r albedo (0.5 = mean), gb ripple normal (x, z), a height, RGBA8
    uSand: texture(blank(new Uint8Array([128, 128, 128, 128]), THREE.UnsignedByteType)),
  };
}

// CPU mirror of the main train's phase at a point, for effects timed to the crests (the
// spray off the rocks, main.js): travel(x, z) -> tau (s) from the baked map, noise: the
// noise texture's RGBA bytes (size x size, repeat), U: uShoreWave, t: shore time.
export function shorePhaseCPU(tau, x, z, noise, size, U, t) {
  const tex = (u, v) => {
    const fx = ((u * size - 0.5) % size + size) % size, fy = ((v * size - 0.5) % size + size) % size;
    const i0 = Math.floor(fx), j0 = Math.floor(fy), tx = fx - i0, ty = fy - j0, i1 = (i0 + 1) % size, j1 = (j0 + 1) % size;
    const at = (i, j) => noise[(j * size + i) * 4] / 255;
    return (at(i0, j0) * (1 - tx) + at(i1, j0) * tx) * (1 - ty) + (at(i0, j1) * (1 - tx) + at(i1, j1) * tx) * ty;
  };
  const tn = (px, pz) => Math.min(1, Math.max(0, (tex(px * 0.25, pz * 0.25) - 0.5) * 2.5 + 0.5));
  const nph = tn(x * 0.0042, z * 0.0042) * 9 + tn(x * 0.011 + 7, z * 0.011 + 7) * 2.5;
  const grp = tn(x * 0.004 + t * 0.021, z * 0.004 - t * 0.017) * 0.8 + 0.35;
  const w = Math.sqrt(9.81 * TAU / U.y) * U.z;
  return { phase: w * (tau + t) + nph, group: grp };
}

// CPU mirror of tnoise() (shoreWaveNodes): the noise texture's r channel (RGBA bytes,
// size x size, repeat, bilinear at level 0) as a smooth noise ~0..1 with a lattice of one
// unit of p. For the breaker lips' crest finder (BreakerLips.js).
export function cpuNoise(noise, size) {
  return (px, pz) => {
    const fx = (((px * 0.25) * size - 0.5) % size + size) % size, fy = (((pz * 0.25) * size - 0.5) % size + size) % size;
    const i0 = Math.floor(fx), j0 = Math.floor(fy), tx = fx - i0, ty = fy - j0, i1 = (i0 + 1) % size, j1 = (j0 + 1) % size;
    const r0 = j0 * size, r1 = j1 * size;
    const v = (noise[(r0 + i0) * 4] * (1 - tx) + noise[(r0 + i1) * 4] * tx) * (1 - ty) + (noise[(r1 + i0) * 4] * (1 - tx) + noise[(r1 + i1) * 4] * tx) * ty;
    return Math.min(1, Math.max(0, (v / 255 - 0.5) * 2.5 + 0.5));
  };
}

// fmod with floor (WGSL's % truncates towards zero)
export const fmod = (x, y) => x.sub(floor(x.div(y)).mul(y));

// Hoskins' hash12 and a value noise on it
export const hash12 = (p) => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar();
  p3.addAssign(dot(p3, p3.yzx.add(33.33)));
  return fract(p3.x.add(p3.y).mul(p3.z));
};
export const vnoise = (p) => {
  const i = floor(p).toVar(), f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0)).toVar();
  return mix(mix(hash12(i), hash12(i.add(vec2(1, 0))), u.x), mix(hash12(i.add(vec2(0, 1))), hash12(i.add(1.0)), u.x), u.y);
};

// `S`: surfaceUniforms() (Ocean.js). The island's maps live in one atlas (Shore.js):
// left half (ground height, signed coast distance, woodland, shelter depth), right half
// (travel time, propagation direction, shoaling).
// noiseTex: the scene's tileable noise texture node (main.js makeNoise; e.g. seabedUniforms
// uNoise), for the smooth noises: a texture tap each instead of a value noise. Defaults to
// S.uShoreNoise (set by main.js).
export function shoreWaveNodes(S, noiseTex = S.uShoreNoise) {
  const U = S.uShoreWave, T = S.uShoreTime;
  const terrainUV = (xz) => xz.sub(S.uTerrainRect.xy).div(S.uTerrainRect.zw);
  // (a half texel in from each half's edges, so the halves never bleed into each other)
  const half = (uv, right) => vec2(clamp(uv.x, S.uTerrainTexel, float(1).sub(S.uTerrainTexel)).mul(0.5).add(right ? 0.5 : 0.0), uv.y);
  const shoreSample = (xz) => S.uShore.greaterThan(0.5).select(S.uTerrain.sample(half(terrainUV(xz), false)).level(0), vec4(-1000.0, 1000.0, 0.0, 6.0));
  const travelSample = (xz) => S.uTerrain.sample(half(terrainUV(xz), true)).level(0);

  // phase offset along the coast, the slowly drifting sets, and how much of the swell a
  // coast facing dir receives
  // smooth noise ~0..1 with a lattice of one unit of p (the texture's 4-cell octave; the
  // spread of its octave sum stretched back to about the full range)
  const tnoise = (p) => clamp(noiseTex.sample(p.mul(0.25)).level(0).r.sub(0.5).mul(2.5).add(0.5), 0.0, 1.0);
  const noisePhase = (xz) => tnoise(xz.mul(0.0042)).mul(9.0).add(tnoise(xz.mul(0.011).add(7.0)).mul(2.5));
  // (sets: the wave groups' envelope, 0.35-1.15 of the train's amplitude, mean about the
  // same as before; the set waves are the ones that break big on the bar and the reef)
  const group = (xz) => tnoise(xz.mul(0.004).add(vec2(T.mul(0.021), T.mul(-0.017)))).mul(0.8).add(0.35);
  const exposure = (dir) => mix(0.25, 1.0, smoothstep(-0.3, 0.7, dot(dir, S.uSwellDir)));
  const shoreDir = (tr) => tr.yz.div(max(length(tr.yz), 1e-4));
  const omega = (i) => sqrt(float(9.81 * TAU).div(U.y.mul(i === 0 ? 1.0 : 0.61))).mul(U.z);

  // FFT cascade weights by water depth (1600 m, 73 m, 11 m cascades): the long swell is
  // replaced by the shore waves in the shallows; the wind chop survives almost to the
  // beach, and the shortest waves, which hardly feel the bottom, nearly all the way.
  const cascadeDamp = (depth) => vec3(
    smoothstep(2.0, 26.0, depth),
    smoothstep(0.0, 2.0, depth).mul(mix(0.55, 1.0, smoothstep(0.0, 10.0, depth))),
    // (the shortest, under ~11 m, barely feel the bottom: they ride on to the waterline and
    // carry the glitter there)
    smoothstep(0.0, 0.3, depth).mul(mix(0.9, 1.0, smoothstep(0.0, 4.0, depth))),
  );

  // Travelling breakers at undisplaced xz. cell: sampling interval (m); trains only a
  // few cells long fade out instead of aliasing. Must be called inside an Fn.
  // Returns nodes: disp (vec3), slope (vec2), foam, wave0 (a, k, w, phase of the main
  // train), breaking0, dir, lip, residual, front, depth.
  // ng: optional (noisePhase, group) at xz, e.g. interpolated from the vertices (both vary
  // over tens of metres) to spare the fragment stage three value noises
  // shading: false computes the surface only (disp, slope), for the vertex stage and the
  // probe. noise(p): optional cheaper smooth noise in 0..1 (a texture tap) for the peeling.
  // sh: shoreSample(xz) if the caller already has it
  // lipNear: how much of a breaker lip (BreakerLips.js) is drawn here, 0..1 (the surface's
  // fragment stage passes lipCover(xz); elsewhere 0)
  const waves = (xz, cell, ng = null, { shading = true, noise = tnoise, sh: sh0 = null, lipNear = float(0) } = {}) => {
    const o = {
      disp: vec3(0.0).toVar(), slope: vec2(0.0).toVar(), foam: float(0.0).toVar(), wave0: vec4(0.0, 1.0, 1.0, 0.0).toVar(),
      breaking0: float(0.0).toVar(), dir: vec2(0.0, -1.0).toVar(), lip: float(0.0).toVar(), residual: float(0.0).toVar(),
      front: float(0.0).toVar(),
    };
    const sh = (sh0 || shoreSample(xz)).toVar();
    const depth = sh.x.negate().toVar();
    o.depth = depth;
    const env = smoothstepDown(180.0, 70.0, sh.y).mul(smoothstep(-0.9, 0.5, depth)).toVar();
    If(env.greaterThan(0.0).and(S.uWavesOn.greaterThan(0.5)).and(U.x.greaterThan(0.0)), () => {
      const tr = travelSample(xz).toVar();
      const dir = shoreDir(tr).toVar();
      o.dir.assign(dir);
      // coasts facing the swell get the big sets, lee shores only small ones
      env.mulAssign(exposure(dir));
      const shoal = tr.w;
      const cel = sqrt(clamp(depth, 0.3, 14.0).mul(9.81)).toVar();
      // dissipation memory: a wave that already broke over a bar or reef (shelter depth S)
      // reaches here at most 0.42 S high; once it runs into water much deeper than S it
      // re-forms as unbroken swell instead of breaking again on every inner bar and flat
      const Sd = sh.w;
      // reef rock under this point (the atlas's b channel is negative there): an exposed
      // breaker slams onto the shelf and piles up into a white, plunging crest over it
      const rock = max(sh.z.negate(), 0.0).mul(smoothstep(0.5, 2.0, Sd)).toVar();
      const amax = min(max(depth, 0.0), Sd).mul(0.42).add(smoothstep(0.5, 2.0, Sd).mul(0.14)).add(rock.mul(0.3)).add(0.02).toVar();
      const gate = smoothstepDown(1.4, 1.05, depth.div(max(Sd, 0.05))).toVar();
      const nph = (ng ? ng.x : noisePhase(xz)).toVar();
      const grp = (ng ? ng.y : group(xz)).toVar();
      const pinch = float(0.85).toVar();   // total horizontal compression allowed (Jacobian stays > 0.15)
      // the profile c^P: narrower crests, flatter troughs (P 1.6), peaking up as the wave
      // nears breaking (P up to 2.4: near-breaking crests stand ~0.65 H above the still
      // water level and the trough flattens, cf. the cnoidal and solitary limits)
      for (let i = 0; i < 2; i++) {
        const w = omega(i).toVar();
        const k = w.div(cel).toVar();
        const a = min(U.x.mul(i === 0 ? 1.0 : 0.45).mul(env).mul(shoal).mul(grp), amax.mul(i === 0 ? 1.0 : 0.5)).toVar();
        const ph = w.mul(tr.x.add(T)).add(nph.mul(i === 0 ? 1.0 : 1.37)).add(i * 2.1).toVar();
        const c = cos(ph).mul(0.5).add(0.5).toVar();
        const s = sin(ph).toVar();
        const rel = a.div(max(depth, 0.05)).toVar();
        const P = smoothstep(0.12, 0.3, rel).mul(max(gate, rock)).mul(0.8).add(1.6).toVar();
        const cp = pow(max(c, 0.0), P.sub(1.0)).toVar();
        // plunging only around the break point; the inner surf zone runs as a bore
        const pitch = float(0.0).toVar();
        const kc = k.mul(cell).div(TAU);
        if (i === 0) {
          pitch.assign(U.w.mul(2.0).mul(a).mul(max(smoothstep(0.16, 0.28, rel).mul(smoothstep(0.4, 0.6, rel).oneMinus()), rock)).mul(max(gate, rock)));
          // a heightfield can't overhang: the lean (up to 1.08 pitch k of compression just
          // ahead of the crest) and both trains' Gerstner pinch share one budget, so the
          // surface never folds over into a glassy fin
          pitch.assign(min(pitch, float(0.35).div(k.mul(1.08))));
          // the lean is a c^6 pulse ~0.1 wavelength wide: on cells coarser than that it
          // only folds triangles into flickering slivers along the crest
          pitch.mulAssign(smoothstep(0.03, 0.1, kc).oneMinus());
          pinch.subAssign(pitch.mul(k).mul(1.08));
        }
        const qak = min(pinch, U.w.mul(a).mul(k).mul(8.0)).toVar();
        pinch.subAssign(qak);
        const c5 = c.mul(c).mul(c).mul(c).mul(c).toVar();
        // a crest only a cell or two long would be resampled differently every frame as
        // the camera-centred grid slides, and the waterline would warp and flash
        const bl = smoothstep(0.1, 0.3, kc).oneMinus().toVar();
        const push = bl.mul(qak.div(k).mul(s).add(pitch.mul(c5).mul(c))).toVar();
        o.disp.addAssign(vec3(dir.x.mul(push), bl.mul(a).mul(cp.mul(c).mul(2.0).sub(P.sub(1.6).mul(-0.168).add(0.78))), dir.y.mul(push)));
        o.slope.addAssign(dir.mul(bl.mul(a).mul(k).mul(P).mul(cp).mul(s)
          .div(max(float(1).sub(qak.mul(cos(ph))).add(pitch.mul(k).mul(c5).mul(s).mul(3.0)), 0.2))));
        if (i === 0) {
          // the roller of a broken wave: a mound of aerated whitewater riding the front of
          // the crest (~0.3 a high; Svendsen 1984 gives roller areas ~0.9 H^2), so the bore
          // stands up as a white wall instead of a smooth crest with paint on it
          const psiV = fmod(ph.add(PI), TAU).sub(PI);
          const q = psiV.add(0.15);
          const roller = bl.mul(a).mul(0.45).mul(smoothstep(0.26, 0.38, rel)).mul(max(gate, rock)).mul(smoothstep(0.03, 0.2, a)).mul(exp(q.mul(q).mul(-5.0))).toVar();
          o.disp.y.addAssign(roller);
          o.slope.addAssign(dir.mul(roller.mul(q).mul(10.0).mul(k)));
        }
        if (!shading) continue;
        // sections of each crest break early or late (peeling), new layout every wave
        const cycle = floor(ph.add(PI).div(TAU));
        const pq = xz.mul(0.03).add(vec2(cycle.mul(7.3), cycle.mul(3.1).add(i * 31.0)));
        const early = (noise ? noise(pq) : vnoise(pq)).toVar();
        // too little height left to whiten anything (lagoon ripples, lee shores)
        const energy = smoothstep(0.03, 0.2, a).toVar();
        const breaking = max(smoothstep(early.mul(0.14).add(0.12), early.mul(0.2).add(0.3), rel).mul(gate), rock).mul(energy).toVar();
        // whitewater: on the crest and trailing behind it once the wave is near breaking.
        // An established bore (rel > 0.4) drags a long spilling sheet over its back face;
        // small breakers spilling over bars get a wider, fainter tail instead of a bright
        // line along every crest.
        const psi = fmod(ph.add(PI), TAU).sub(PI).toVar();
        const big = smoothstep(0.2, 0.5, a).toVar();
        // (a bore drags a broad white wake: its roller sheds froth for metres behind it)
        const tail = max(exp(max(psi, 0.0).mul(mix(mix(0.45, 1.0, big), 0.3, smoothstep(0.26, 0.38, rel))).negate()),
          smoothstep(0.3, 0.55, rel).mul(smoothstepDown(2.4, 0.3, psi)).mul(0.65));
        // (a breaking crest is always a dense white bore, small ones a little less so)
        // Once broken (a bore, rel past ~0.3) the whole front face is a tumbling white roller,
        // not just the crest; at the break point itself the face stays clear green and only
        // the lip whitens.
        // (where a breaker lip is drawn, BreakerLips.js, the main train's crest stays clear
        // while it is thrown: the whitewater builds up as it lands; where none is, near or
        // far, the breaker whitens as before)
        const fb = (i === 0 ? mix(breaking, pow(breaking, 6.0), S.uLipOn.mul(lipNear)) : breaking).toVar();
        const bore = smoothstep(0.26, 0.38, rel).mul(fb);
        o.foam.addAssign(fb.mul(smoothstep(mix(mix(-0.7, -0.35, big), -1.1, bore), 0.0, psi)).mul(tail).mul(mix(0.8, 1.15, big)));
        if (i === 0) {
          o.wave0.assign(vec4(a, k, w, ph));
          o.breaking0.assign(breaking);
          o.lip.assign(breaking.mul(c5).mul(smoothstepDown(0.6, -0.2, psi)));
          // the bore's leading edge, just behind its crest (densest, freshest froth)
          o.front.assign(fb.mul(smoothstep(-0.5, 0.0, psi)).mul(exp(max(psi, 0.0).mul(-2.5))));
          // (the lace outlives single crests: no peeling, or it would pop between waves)
          // (big breakers leave a broad, lasting field of foam behind them: a surf zone under a
          // big swell is white with old bores, not just lines at the crests)
          o.residual.assign(max(smoothstep(0.18, 0.4, rel).mul(gate), rock).mul(exp(fmod(ph, TAU).mul(-0.45)).mul(0.6).add(0.2)).mul(energy)
            .mul(smoothstep(0.4, 1.2, a).mul(1.2).add(1.0)));
        }
      }
    });
    return o;
  };

  // Beach swash: every bore reaching the waterline runs up the sand as a thin sheet and
  // drains back. Ballistic swash (Shen & Meyer 1963; Peregrine & Williams 2001): the tip
  // leaves the still waterline at u0 and decelerates under gravity along the slope, so its
  // height follows a parabola in time, eta = R 4u(1 - u), u = time since the bore arrived
  // over the swash duration; the uprush and the backwash take about as long. The duration
  // is longer than a wave period (D = 1.3 T), so each new sheet slides up over the thin
  // backwash of the one before: two layers, each with its own edge. The tip is scalloped:
  // rounded lobes with cusps between them (~9 m apart along the shore, shifting from one
  // bore to the next). The film thins toward the tip; the bore's foam rides in a band a
  // little behind it, the very edge is clear water with a thin meniscus rim.
  // Returns (film thickness m, foam 0..1, wetness 0..1, rim 0..1) at ground height hgt.
  // Must be called inside an Fn.
  const SWASH_D = 1.3;
  const swash = (xz, hgt) => {
    const out = vec4(0.0).toVar();
    If(S.uWavesOn.greaterThan(0.5).and(hgt.greaterThan(-0.3)).and(hgt.lessThan(U.x.mul(2.6))), () => {
      const sh = shoreSample(xz).toVar();
      If(sh.y.lessThan(60.0), () => {
        const dir = shoreDir(travelSample(xz)).toVar();
        // run-up of what's left of the breakers: lagoon and lee beaches only lap
        // Stockdon et al. (2006) 2 % run-up on a beach of slope b = 0.06 for the swell
        // (Hs = U.x / 0.68, deep-water wavelength U.y): R2 = 1.1 (0.35 b sqrt(H L) +
        // sqrt(H L (0.563 b^2 + 0.004)) / 2), ~0.9 m for Hs 1.25 m, Tp 10 s; each bore's
        // run-up R0 follows its set (group / 0.75) and the coast's exposure, and is capped by
        // what the breakers sheltered by a reef or bar can still carry (x 0.6: R2 is the 2 %
        // exceedance level, a typical bore's reach is lower)
        const HL = U.x.div(0.68).mul(U.y);
        const R2 = sqrt(HL).mul(0.35 * 0.06).add(sqrt(HL.mul(0.563 * 0.06 * 0.06 + 0.004)).mul(0.5)).mul(1.1);
        const R0 = min(R2.mul(exposure(dir)).mul(group(xz)).div(0.75).mul(0.6), sh.w.mul(0.42).add(0.02).mul(1.6)).toVar();
        const w = omega(0).toVar();
        const cyc = w.mul(T).add(noisePhase(xz)).div(TAU).toVar();
        // (along the shore: from the swell's direction, which is smooth, not the baked
        // propagation direction, whose texel-to-texel turns jumped the lobes about)
        const along = dot(xz, vec2(S.uSwellDir.y.negate(), S.uSwellDir.x)).toVar();
        const aa = distance(xz, cameraPosition.xz).mul(5e-5).add(0.004).toVar();
        const wet = float(0).toVar(), th = float(-1).toVar(), foam = float(0).toVar(), rim = float(0).toVar();
        If(R0.greaterThanEqual(0.02), () => {
          // the current bore (k = 0) and the previous one still draining (k = 1)
          for (let k = 0; k < 2; k++) {
            const n = floor(cyc).sub(k);
            const u = fract(cyc).add(k).div(SWASH_D).toVar();
            // a lobed tip: tongues of irregular width and reach (a few to ~15 m), new for
            // every bore; smooth noise along the shore, not a repeating scallop
            const ln = tnoise(vec2(along.mul(0.045).add(hash12(vec2(n, 3.7)).mul(40.0)), n.mul(0.37))).mul(0.7)
              .add(tnoise(vec2(along.mul(0.14).add(n.mul(5.1)), n.mul(0.61).add(3.0))).mul(0.3));
            const R = R0.mul(ln.mul(0.25).add(0.86)).mul(hash12(vec2(n, 1.3)).mul(0.3).add(0.85)).toVar();
            const eta = R.mul(u.mul(4.0).mul(u.oneMinus())).toVar();
            const t1 = eta.sub(hgt).toVar();
            If(u.lessThan(1.0), () => {
              // the newer sheet lies on top: its film counts where it is; the older one shows
              // only where the newer hasn't reached
              If(th.lessThan(0.0), () => { th.assign(t1); });
              // foam: the bore's froth rides up on the sheet, densest in a band just behind
              // the tip and thinning towards the sea; it ages as the sheet slows (popping into
              // ever sparser lace), and in the backwash it is left stranded and slides back
              // down in remnants
              const age = u.mul(1.15).toVar();
              const fresh = float(1).sub(smoothstep(0.0, 1.0, age)).toVar();
              const sheet = smoothstep(0.0, 0.015, t1).mul(mix(1.0, 0.45, smoothstep(0.04, 0.3, t1)));
              const band = smoothstep(0.004, 0.02, t1).mul(smoothstepDown(0.12, 0.05, t1));
              foam.assign(max(foam, max(sheet.mul(fresh.mul(0.18).add(0.04)), band.mul(fresh)).mul(smoothstepDown(1.0, 0.75, u)).mul(k === 0 ? 1.0 : 0.6)));
              // (smoothstepDown takes the high edge first: (hi, lo, x) falls from 1 below lo
              // to 0 above hi; the swash's calls had them the other way round, which made
              // them rise instead: rim and foam over the whole sheet, the 'beige rope')
              // the tip's foam rim: a bright, lobed line of bubbles at the leading edge,
              // crisp at any distance (a few pixels wide), while the sheet runs up and
              // fading as it stalls and drains
              // (only on the running-up front: a film this thin over a flat beach at the end of the
              // backwash spans metres, and the rim there lit whole patches)
              rim.assign(max(rim, smoothstep(aa.negate(), 0.0, t1).mul(smoothstepDown(aa.mul(2.0).add(0.004), 0.0, t1)).mul(smoothstepDown(0.48, 0.3, u)).mul(k === 0 ? 1.0 : 0.0)));
              // wet since the backwash uncovered this height (or still under water)
              const uPass = float(0.5).add(sqrt(max(float(1).sub(hgt.div(max(R, 1e-3))), 0.0)).mul(0.5));
              const dry = max(u.sub(uPass), 0.0).mul(SWASH_D * TAU).div(w);
              // (the edge of the sand a sheet wetted is soft, a few cm of height, i.e. tens of cm
              // up the beach: the drained sheet thins out to nothing there)
              wet.assign(max(wet, t1.greaterThan(0.0).select(1.0, smoothstepDown(R.add(0.03), R.sub(0.03), hgt).mul(exp(dry.div(-5.0))))));
            });
          }
          // reached by bigger sets
          wet.assign(max(wet, smoothstepDown(R0.mul(1.6), R0, hgt).mul(0.5)));
        });
        // (the sheet's depth: a few centimetres, thinning to nothing at the tip; eta - hgt is
        // how far below the tip's height the sand is, not how deep the water is: the bore
        // collapses into a thin lens as it runs up)
        const thw = max(th, 0.0);
        out.assign(vec4(thw.mul(0.06).div(thw.add(0.06)).mul(1.4), foam, wet, rim));
      });
    });
    return out;
  };

  // where a breaker lip is drawn (or was, a moment ago) at xz, 0..1 (BreakerLips.js); 0
  // with the lips off. (Bilinear from four texel loads: the surface's fragment stage has no
  // sampler to spare, and loads are safe inside branches.)
  const lipCover = (xz) => {
    const R = S.uLipCoverRect, Wn = R.w;
    const f = xz.sub(R.xy).mul(R.z).mul(Wn).sub(0.5).toVar();
    const i0 = clamp(floor(f), vec2(0.0), vec2(Wn.sub(2.0))).toVar();
    const t = clamp(f.sub(i0), 0.0, 1.0).toVar();
    const ld = (dx, dy) => S.uLipCover.load(ivec2(i0.add(vec2(dx, dy)))).r;
    return mix(mix(ld(0, 0), ld(1, 0), t.x), mix(ld(0, 1), ld(1, 1), t.x), t.y).mul(S.uLipOn);
  };

  return { shoreSample, travelSample, waves, swash, cascadeDamp, noisePhase, group, exposure, lipCover };
}
