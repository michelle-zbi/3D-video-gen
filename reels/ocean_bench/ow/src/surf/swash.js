// Beach swash for the 'waves' surf mode: every bore reaching the waterline runs up the
// sand as a thin sheet and drains back, wetting the sand, which then drains and dries.
// Read by the island's ground (demo/scene/terrain.js), which draws the sheet, its foam and
// the wet sand. (Grew out of shoreWaves.js's swash(), adapted from Ultra-Water, MIT; see
// NOTICE.)
//
// Physics:
// - Ballistic swash (Shen & Meyer 1963; Peregrine & Williams 2001): the tip leaves the still
//   waterline and decelerates under gravity up the slope, so its height follows a parabola
//   in time, eta = R 4u(1 - u), u = time since the bore arrived over the swash duration
//   D = 1.3 T (longer than a wave period: each sheet slides up over the backwash of the one
//   before).
// - Run-up R: Stockdon et al. (2006) 2 % run-up for the swell, x 0.6 for a typical bore,
//   following the sets and the coast's exposure. It varies along the shore far more than a
//   smooth noise: Holland & Holman (1993) and others measure alongshore run-up variation of
//   tens of percent within a few wavelengths; the tip is a row of rounded tongues with sharp
//   cusps between them (swash cusps, spacing ~ 4-15 m on a reflective beach), new for every
//   bore, and the bore arrives along the shore with a jitter of a second or so, so the tip
//   is never one parallel line.
// - Wet sand: the sheet leaves a water film on the sand that drains into the pores within a
//   few seconds (glaze: a smooth mirror, roughening as it drains), and the sand stays darker
//   for tens of seconds while the pores empty (Lekner & Dorf 1988 for the darkening). The
//   last six bores are remembered, each with its own lobed reach, so the wetted edge is the
//   ragged envelope of recent run-ups, not one contour.
//
// swash(xz, hgt) returns { a: vec4(film m, foam 0..1, wet 0..1, rim 0..1),
//   b: vec4(glaze 0..1, seconds since the sand was last under the sheet, the top sheet's
//   phase u (0..1, the backwash past 0.5), the top sheet's tip height eta m), dir: the swash's shoreward direction (xz) }.
// Must be called inside an Fn.

import { If, float, vec2, vec4, clamp, distance, dot, exp, floor, fract, length, max, min, mix, smoothstep, sqrt, cameraPosition } from 'three/tsl';
import { smoothstepDown } from '../core/tsl.js';
import { hash12 } from './shoreWaves.js';

const TAU = 2 * Math.PI;
export const SWASH_D = 1.3;
// bores remembered for the wet sand (~ a minute at a 10 s swell)
const HISTORY = 6;
// glaze (film) and darkening (pore water) decay times, s
const T_GLAZE = 3.5, T_WET = 18.0;

export function swashNodes(S, sws, noiseTex = S.uShoreNoise) {
  const U = S.uShoreWave, T = S.uShoreTime;
  const tnoise = (p) => clamp(noiseTex.sample(p.mul(0.25)).level(0).r.sub(0.5).mul(2.5).add(0.5), 0.0, 1.0);
  const shoreDir = (tr) => tr.yz.div(max(length(tr.yz), 1e-4));
  const omega0 = () => sqrt(float(9.81 * TAU).div(U.y)).mul(U.z);

  // the reach of bore n along the shore, as a factor on the mean run-up: broad tongues, a
  // row of rounded lobes with cusps between them (their width drifting along the shore), and
  // the bore's own size
  const reach = (along, n) => {
    const big = tnoise(vec2(along.mul(0.022).add(hash12(vec2(n, 3.7)).mul(40.0)), n.mul(0.37)));
    const mid = tnoise(vec2(along.mul(0.06).add(n.mul(5.1)), n.mul(0.61).add(3.0)));
    const cell = along.mul(1 / 11).add(tnoise(vec2(along.mul(0.03), n.mul(0.29).add(11.0))).mul(2.0)).add(hash12(vec2(n, 8.1)).mul(10.0));
    const x = fract(cell).mul(2.0).sub(1.0);
    const lobe = sqrt(max(float(1).sub(x.mul(x)), 0.0));
    const cusp = mix(0.03, 0.12, tnoise(vec2(along.mul(0.02).add(n.mul(2.3)), 5.5)));
    return mix(0.75, 1.18, big.mul(0.75).add(mid.mul(0.25))).mul(float(1).sub(cusp.mul(lobe.oneMinus())))
      .mul(hash12(vec2(n, 1.3)).mul(0.2).add(0.9));
  };

  const swash = (xz, hgt) => {
    const a = vec4(0.0).toVar(), b = vec4(0.0, 1e4, 0.0, 0.0).toVar(), dirO = vec2(0.0, 1.0).toVar();
    If(S.uWavesOn.greaterThan(0.5).and(hgt.greaterThan(-0.3)).and(hgt.lessThan(U.x.mul(2.6))), () => {
      const sh = sws.shoreSample(xz).toVar();
      If(sh.y.lessThan(60.0), () => {
        const dir = shoreDir(sws.travelSample(xz)).toVar();
        dirO.assign(dir);
        const HL = U.x.div(0.68).mul(U.y);
        const R2 = sqrt(HL).mul(0.35 * 0.06).add(sqrt(HL.mul(0.563 * 0.06 * 0.06 + 0.004)).mul(0.5)).mul(1.1);
        const R0 = min(R2.mul(sws.exposure(dir)).mul(sws.group(xz)).div(0.75).mul(0.6), sh.w.mul(0.42).add(0.02).mul(1.6)).toVar();
        const w = omega0().toVar();
        const P = float(TAU).div(w).toVar();
        const cyc = w.mul(T).add(sws.noisePhase(xz)).div(TAU).toVar();
        const along = dot(xz, vec2(S.uSwellDir.y.negate(), S.uSwellDir.x)).toVar();
        const aa = distance(xz, cameraPosition.xz).mul(5e-5).add(0.004).toVar();
        // (a ragged wetted edge: the sand's height read with a few mm of fine noise, so the
        // edge of each sheet frays over tens of centimetres instead of tracing the contour)
        const hE = hgt.add(tnoise(xz.mul(0.9)).sub(0.5).mul(0.012)).add(tnoise(xz.mul(0.23).add(4.1)).sub(0.5).mul(0.03)).toVar();
        const th = float(-1).toVar(), foam = float(0).toVar(), rim = float(0).toVar(), back = float(0).toVar(), tip = float(0).toVar();
        const dry = float(1e4).toVar();
        If(R0.greaterThanEqual(0.02), () => {
          for (let k = 0; k < HISTORY; k++) {
            const n = floor(cyc).sub(k);
            // (each bore reaches the shore a little earlier here, later there)
            const jit = tnoise(vec2(along.mul(0.035).add(n.mul(1.7)), n.mul(0.43).add(9.0))).sub(0.5).mul(0.16);
            const u = fract(cyc).add(k).sub(jit).div(SWASH_D).toVar();
            const R = R0.mul(reach(along, n)).toVar();
            If(u.greaterThan(0.0), () => {
              const eta = R.mul(u.mul(4.0).mul(u.oneMinus())).toVar();
              const t1 = eta.sub(hE).toVar();
              if (k < 2) {
                If(u.lessThan(1.0), () => {
                  // the newer sheet lies on top
                  If(th.lessThan(0.0), () => { th.assign(t1); tip.assign(eta); back.assign(u); });
                  // foam: dense only in a thin band at the leading edge while it runs up (the
                  // bore's froth piles up at the tip), a sparse, patchy veil over the rest of
                  // the sheet that pops as it ages, and in the backwash the stranded remnants
                  // sliding back down (the ground breaks them into streaks)
                  const age = u.mul(1.15);
                  const fresh = float(1).sub(smoothstep(0.0, 1.0, age)).toVar();
                  const sheet = smoothstep(0.0, 0.012, t1).mul(mix(1.0, 0.5, smoothstep(0.03, 0.25, t1)));
                  // (the band: a metre or less wide, thicker here, thinner there along the tip)
                  const bw = tnoise(vec2(along.mul(0.17).add(n.mul(3.3)), n.mul(0.71).add(1.0))).toVar();
                  const band = smoothstep(0.002, 0.006, t1).mul(smoothstepDown(mix(0.012, 0.035, bw), 0.008, t1)).mul(smoothstepDown(0.6, 0.35, u)).mul(bw.mul(0.6).add(0.4));
                  const strand = sheet.mul(smoothstep(0.45, 0.65, u)).mul(smoothstepDown(1.0, 0.8, u)).mul(0.22);
                  foam.assign(max(foam, max(max(sheet.mul(fresh.mul(0.22).add(0.04)), band.mul(fresh.mul(0.5).add(0.5))), strand)
                    .mul(smoothstepDown(1.0, 0.8, u)).mul(k === 0 ? 1.0 : 0.6)));
                  // the tip's rim: a bright line of bubbles a few pixels wide while it runs up
                  if (k === 0) rim.assign(max(rim, smoothstep(aa.negate(), 0.0, t1).mul(smoothstepDown(aa.mul(2.0).add(0.004), 0.0, t1)).mul(smoothstepDown(0.48, 0.3, u))));
                });
              }
              // seconds since this bore's sheet last covered the sand here (0 under it); a bore
              // that hasn't reached here yet says nothing
              const r = clamp(hE.div(max(R, 1e-3)), 0.0, 1.0);
              const uRise = float(0.5).sub(sqrt(float(1).sub(r)).mul(0.5));
              const uPass = float(0.5).add(sqrt(float(1).sub(r)).mul(0.5));
              const d = t1.greaterThan(0.0).select(0.0, max(u.sub(uPass), 0.0).mul(SWASH_D).mul(P));
              // (a soft wetted edge: the last few cm of height a sheet reached dry first)
              If(hE.lessThan(R).and(u.greaterThan(uRise)), () => { dry.assign(min(dry, d.add(smoothstepDown(0.05, 0.0, R.sub(hE)).mul(25.0)))); });
            });
          }
        });
        // (the sheet's depth: a few centimetres, thinning to nothing at the tip)
        const thw = max(th, 0.0);
        // the darkening: full for a few seconds, then fading as the pores drain; the glaze:
        // the film of water on the surface, a mirror for the first seconds
        const wet = exp(dry.mul(-1 / T_WET));
        const glaze = exp(dry.mul(-1 / T_GLAZE));
        a.assign(vec4(thw.mul(0.06).div(thw.add(0.06)).mul(1.4), foam, wet, rim));
        b.assign(vec4(glaze, dry, back, tip));
      });
    });
    return { a, b, dir: dirO };
  };
  return { swash };
}
