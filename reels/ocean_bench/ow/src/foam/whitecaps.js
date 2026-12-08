import { If, float, vec2, vec4, abs, clamp, dFdx, dFdy, dot, length, max, min, mix, select, smoothstep, sqrt } from 'three/tsl';
import { foamPattern } from './foamPattern.js';
import { sampleAt, sampleBspline } from '../core/sampling.js';
import { cellEdge } from '../core/noise.js';

export function whitecaps(fr) {
  const { u, sim, bed, surface, cas, shore, foamTex, W, dist, gxz, scale, slope, surf, wake, windDir, xz, d0 } = fr;
  // ---- foam: one model for whitecaps, boat wakes and surf ----
  // Each source gives "fresh" foam (an actively breaking crest, bore or propeller churn:
  // thick, opaque, a little raised) and "aged" foam (the bubble film it leaves, which
  // thins out into lace and streaks the water shows through). Only whitecaps so far:
  // wakes and surf come with their simulations.
  // Whitecaps (OceanSimulation.js; r fresh, b aged).
  // (the 73 m cascade's 0.29 m texels B-spline filtered: bilinear and thresholded into
  // whitecaps they showed plates; the 11 m cascade's 4 cm texels are fine as they are)
  const f1 = sampleBspline(foamTex[0], xz.div(cas.uL.y), { x: gxz.x.div(cas.uL.y), y: gxz.y.div(cas.uL.y) }, sim.cascades[1].N).toVar();
  const f2 = foamTex[1].sample(xz.div(cas.uL.z)).toVar();
  // (stylised, storms: uCrestFoam > 0 whitens the crests of the big waves themselves. The
  // simulated foam comes from the folds of the 73 m and 11 m cascades only; the longest
  // waves' crests, where the Jacobian of their own displacement is low, break too in a
  // full gale: fresh white water on the sharpest, broken up by drifting lumps, and a film
  // round them)
  const crestF = float(0).toVar(), crestA = float(0).toVar();
  If(u.uCrestFoam.greaterThan(0.0), () => {
    const J0 = d0.z.add(1.0).mul(d0.w.add(1.0));
    const crestLumps = bed.uNoise.sample(xz.sub(u.uWindDrift.mul(u.uTime)).mul(0.05).add(0.37)).r;
    // (a crest breaks in places, a few metres to tens of metres along it at a time, never
    // all along: an even white line on every crest read as stripes from a low camera)
    const crestSeg = bed.uNoise.sample(xz.sub(u.uWindDrift.mul(u.uTime)).mul(0.16).add(0.83)).r;
    const segs = smoothstep(0.45, 0.72, crestSeg.mul(0.6).add(crestLumps.mul(0.4)));
    crestF.assign(smoothstep(0.22, 0.45, J0.oneMinus().add(crestLumps.sub(0.5).mul(0.35))).mul(segs).mul(u.uCrestFoam).mul(scale));
    crestA.assign(smoothstep(0.06, 0.36, J0.oneMinus().add(crestLumps.sub(0.5).mul(0.3))).mul(segs.mul(0.7).add(0.3)).mul(u.uCrestFoam).mul(scale).mul(0.55));
  });
  const cap0 = f1.r.add(f2.r.mul(0.5)).mul(scale).mul(u.uFoamOpacity).toVar();
  const capFresh = select(u.uCrestFoam.greaterThan(0.0), cap0.add(crestF), cap0);
  // boat wakes (Wakes.js): fresh white water (> 1: an active source, e.g. right astern;
  // the aged film sits at or below 1) is mottled, never a block: big lumps of churn
  // with darker water between them, drifting with the water
  const lumps = bed.uNoise.sample(xz.sub(u.uWindDrift.mul(u.uTime)).mul(0.11).add(0.71)).r;
  const wakeFresh = smoothstep(1.05, 1.6, wake.b).mul(0.6).mul(smoothstep(0.3, 0.65, lumps.add(wake.b.sub(1.0).mul(0.25))));
  // (the surf's own foam is drawn separately below, from the simulation's fields)
  // (open-sea whitecaps in light to fresh winds, i.e. not the storm presets' capFoam and
  // not a near gale's, which keep this shared path: drawn on their own below; the shared
  // path then draws only the wakes)
  const openSea = u.uCapStyle.lessThan(0.5).select(float(1).sub(smoothstep(10.5, 13.5, length(sim.u.wind))), 0.0).toVar();
  const fresh = max(capFresh.mul(openSea.oneMinus()), wakeFresh).toVar();
  // a film never covers everything: cap it so the pattern always leaves holes
  const aged0 = f1.b.add(f2.b.mul(0.4)).mul(scale).mul(u.uFoamOpacity).toVar();
  const aged = min(max(select(u.uCrestFoam.greaterThan(0.0), aged0.add(crestA), aged0), 0.0), 0.95).toVar();
  const agedW = aged.mul(openSea.oneMinus()).toVar();
  // the surf's flow, its roller and the water's depth there
  const sv = vec4(0.0).toVar();
  if (!W) If(surface.uSweOn.greaterThan(0.5), () => { sv.assign(shore.velAt4(xz)); });
  // the lace pattern: streaks drawn out along the wind, drifting with it
  const detail = smoothstep(15.0, 60.0, dist).oneMinus().toVar();
  const fp = vec2(0.5).toVar();
  const cellW = float(1).toVar();   // whitecap bubble cells (cellEdge), 1 = none
  // pixel footprint in metres, for anti-aliasing the cell rims
  const px = max(length(gxz.x), length(gxz.y)).toVar();
  If(fresh.add(capFresh).add(aged).add(wake.b).add(surf.x).greaterThan(0.01), () => {
    // streaks drawn out along the water's flow in the surf, along the wind elsewhere
    If(surf.x.greaterThan(0.02), () => {
      // (the texture's drift speed capped: the swash runs at several m/s, and advecting
      // the pattern that fast over the 3 s phases, or stretching it that far, smears it into
      // combs; the stretch reads at about walking pace)
      const v = sv.xy, sp = length(v);
      fp.assign(foamPattern(bed.uNoise, xz, v.mul(min(sp, 0.6).div(max(sp, 1e-4))), detail, surface.uSweTime, gxz));
    }).Else(() => {
      fp.assign(foamPattern(bed.uNoise, xz, u.uWindDrift, detail, u.uTime, gxz));
      // bubble cells ~0.6 m across, drawn out a little downwind and drifting with it
      const wd = windDir, ws = vec2(wd.y.negate(), wd.x);
      const q = xz.sub(u.uWindDrift.mul(u.uTime)).toVar();
      cellW.assign(cellEdge(vec2(dot(q, wd).mul(0.7), dot(q, ws)).mul(1.6).add(vec2(fp.x, fp.y).mul(0.8))));
    });
  });
  const bub = fp.x;
  // fresh foam: solid with a soft, bubbly edge, its surface textured by the packed
  // bubbles (rims brighter than the cells' middles)
  // A breaking crest spills down its forward face: the white water lies on the downwind
  // side of the crest (surface sloping down along the wind), little on its back. Its edge
  // is sharp (the aerated water ends abruptly), ragged at the scale of the bubbles: a
  // threshold on the bubble-modulated field, as narrow as the pixel allows.
  const front = smoothstep(-0.02, 0.2, dot(slope, windDir).negate());
  // (forward-face weighting in strong wind, where breakers are large and plunge/spill
  // down the face; small whitecaps in moderate wind barely have a face)
  const gusty = smoothstep(10.0, 16.0, length(sim.u.wind));
  const freshF = fresh.mul(mix(1.0, mix(0.45, 1.15, front), gusty)).mul(fresh.greaterThan(0.0).select(1.0, 0.0));
  const fv = freshF.mul(bub.mul(1.3).add(0.12)).add(freshF.mul(0.1).mul(fp.y)).toVar();
  const fw = max(abs(dFdx(fv)).add(abs(dFdy(fv))).mul(0.7), 0.004);
  const solid = smoothstep(float(0.16).sub(fw), float(0.16).add(fw), fv)
    .mul(float(0.82).add(float(0.18).mul(float(1).sub(smoothstep(0.05, 0.35, cellW))))).toVar();
  // aged foam: a film that only survives on the ridges of the pattern as it thins
  const thr = float(0.15).add(bub.oneMinus()).add(float(0.5).sub(fp.y).mul(0.18));
  const streak = smoothstep(thr.sub(0.03), thr.add(0.07), agedW).mul(smoothstep(0.38, 0.62, fp.y.add(bub.mul(0.3))));
  // old foam is a net of bubble films: within the lace, the cells' middles open into
  // holes and only their rims stay, wider where there is more foam
  const rim = agedW.mul(bub.mul(0.8).add(0.5)).mul(0.3).add(0.04).toVar();
  const aa = px.mul(1.6 * 1.5);
  const rims = float(1).sub(smoothstep(rim.sub(aa), rim.add(0.08).add(aa), cellW));
  // (round each whitecap, where it is thinning out, a fringe of the film it leaves)
  const film = max(streak.mul(mix(1.0, rims, 0.8)), smoothstep(0.05, 0.16, fv).mul(0.6).mul(mix(1.0, rims, 0.5))).toVar();
  // In a gale (Beaufort 8 and up) the foam is "blown in well-marked streaks along the
  // direction of the wind": thin white lanes metres to tens of metres long and a few tens
  // of centimetres wide, a few metres apart, denser where the crests have left more film.
  // Drawn as the ridges of noise stretched along the wind (ridge = 1 - |2n - 1|, thin
  // where it is near 1), two families (main lanes ~4 m apart, finer ones ~1.3 m), torn
  // up along their length, drifting with the surface. Where a pixel spans more than a
  // lane's width they fade to their mean cover (filtered noise flattens to 0.5, which
  // would turn every ridge on).
  const windy = smoothstep(11.0, 18.0, length(sim.u.wind)).toVar();
  const lanes = float(0).toVar();
  If(windy.greaterThan(0.0), () => {
    const q = xz.sub(u.uWindDrift.mul(u.uTime)).toVar();
    const sideW = vec2(windDir.y.negate(), windDir.x);
    const toS = (v, a, c) => vec2(dot(v, windDir).mul(a), dot(v, sideW).mul(c));
    const ga = (a, c) => ({ x: toS(gxz.x, a, c), y: toS(gxz.y, a, c) });
    const ridge = (n) => float(1).sub(abs(n.mul(2.0).sub(1.0)));
    const n1 = sampleAt(bed.uNoise, toS(q, 0.003, 0.035), ga(0.003, 0.035), 1.0, 0.31).r;
    const n2 = sampleAt(bed.uNoise, toS(q, 0.007, 0.11), ga(0.007, 0.11), 1.0, 0.67).r;
    // (torn: along-wind breaks every few metres, and the bubble pattern within)
    const tear = sampleAt(bed.uNoise, toS(q, 0.05, 0.5), ga(0.05, 0.5), 1.0, 0.13).r;
    const torn = smoothstep(0.3, 0.6, tear.mul(0.75).add(bub.mul(0.35)));
    // where there is more film the lanes are wider: width in metres. Each lane is the
    // n = 0.5 contour of its noise, drawn at that width: the distance to the contour in
    // pixels is |n - 0.5| / |screen gradient of n| (an isoline; a threshold on the noise
    // value instead made broad smears wherever the noise lay flat near 0.5), and the
    // lane's width in pixels its width in metres over the pixel's footprint across the
    // wind. Under ~1 px wide a lane fades to its mean cover.
    const cov = clamp(aged.mul(0.9).add(0.18), 0.0, 0.6).toVar();
    const pxC = max(max(abs(dot(gxz.x, sideW)), abs(dot(gxz.y, sideW))), 1e-4);
    const iso = (n, widthM, spacing) => {
      const g = max(abs(dFdx(n)).add(abs(dFdy(n))), 1e-5);
      const dpx = abs(n.sub(0.5)).div(g);
      const half = widthM.div(pxC).mul(0.5);
      const line = float(1).sub(smoothstep(half.sub(0.5), half.add(0.5), dpx));
      return mix(line, widthM.div(spacing), float(1).sub(smoothstep(0.6, 1.5, half.mul(2.0))));
    };
    const l1 = iso(n1, cov.mul(0.3).add(0.08), 3.7);
    const l2 = iso(n2, cov.mul(0.12).add(0.04), 1.2).mul(0.6);
    // (made of bubbles: close up, scraps of foam along the lane, not a smooth ribbon;
    // further off, where the scraps are sub-pixel, their mean)
    const scraps = mix(smoothstep(0.32, 0.62, bub.mul(0.8).add(fp.y.mul(0.35))), 0.55, smoothstep(0.02, 0.08, px));
    lanes.assign(max(l1, l2).mul(torn).mul(scraps).mul(windy).mul(scale).mul(smoothstep(0.0, 0.15, aged.add(0.03))));
    // the film itself is torn into streaks too
    film.assign(film.mul(mix(1.0, torn.mul(0.6).add(0.4), windy)));
  });
  const white0 = max(solid, film.mul(mix(0.42, 0.55, windy))).toVar();
  const white1 = select(windy.greaterThan(0.0), max(white0, lanes.mul(0.9)), white0).toVar();
  // (storm presets, uCapStyle: the fresh caps and their lace are drawn by capFoam.js like
  // the surf's whitewater; this keeps only the wind's streaks)
  // (and the lanes thinned out where the caps' own foam lies thick: there they drew
  // rows of parallel dotted lines through it)
  const white = select(u.uCapStyle.greaterThan(0.5), max(film.mul(0.3), lanes.mul(0.9).mul(float(1).sub(smoothstep(0.25, 0.6, aged.add(capFresh)).mul(0.9)))), white1).toVar();
  // Open-sea whitecaps (Open Sea, Golden Hour...). The simulation's fields are weak at
  // moderate wind (fresh mostly 0.05-0.3 where a crest breaks, the film it leaves 0.02-0.5),
  // and drawn through the thresholds above, tuned for wakes and gales, each whitecap
  // showed as a grey haze round a white speck. Here: the breaking crest (stage A) is
  // dense white water at its heart, breaking up toward its edge (a threshold on the
  // freshness modulated by the lace, as sharp as the pixel allows); the film it leaves
  // behind (stage B) is the lace streaked downwind (foamPattern.js), cut at a level set by
  // how much film there is: thick, a dense net of strands; thin, a few strands trailing
  // off. The strands are opaque bubble films, the holes between them clear. Far off,
  // where the lace is below a pixel, their mean cover.
  // (seen side-on, a whitecap is not a flat film: the breaking crest stands a few tens of
  // centimetres proud of the water and its foam covers more of the view than its plan
  // area; from above it is its plan area, which is what the Monahan coverage measures)
  const side = float(1).sub(smoothstep(0.12, 0.55, fr.V.y)).toVar();
  const capN = smoothstep(mix(0.05, 0.035, side), mix(0.32, 0.24, side), capFresh).toVar();
  const lace = bub.mul(0.85).add(fp.y.mul(0.15)).toVar();
  const cv = capN.mul(lace.mul(0.9).add(0.45)).toVar();
  const cw = max(abs(dFdx(cv)).add(abs(dFdy(cv))).mul(0.7), 0.004);
  // (far off, the filtered field's peaks are averaged down and a threshold drops whole
  // whitecaps: there, a soft ramp of it, the cover a pixel holds. The footprint's
  // geometric mean: its long side is metres along the line of sight at a grazing view)
  const pxm = sqrt(length(gxz.x).mul(length(gxz.y))).toVar();
  const farC = smoothstep(0.04, 0.4, pxm).toVar();
  const capA = mix(smoothstep(mix(0.53, 0.42, side).sub(cw), mix(0.53, 0.42, side).add(cw), cv)
    .mul(float(0.85).add(float(0.15).mul(float(1).sub(smoothstep(0.05, 0.35, cellW))))), smoothstep(0.18, 0.65, capN).mul(0.85), farC).toVar();
  const aN = smoothstep(0.06, 0.5, aged).toVar();
  const thrO = float(0.56).sub(aN.mul(0.3)).sub(side.mul(0.05)).toVar();   // (the lace: mean ~0.3, ridges ~0.6)
  const lw = max(abs(dFdx(lace)).add(abs(dFdy(lace))).mul(0.8), 0.02);
  const strands = smoothstep(thrO.sub(lw), thrO.add(lw), lace).mul(smoothstep(0.06, 0.14, aged));
  // (the lace is resolved while a pixel is under ~10 cm, from above out to ~100 m)
  // (far off, the strands' mean: their cover x opacity, next to nothing where the film is thin)
  const capB = mix(strands.mul(aN.mul(0.3).add(0.6)), aN.mul(aN).mul(0.3), smoothstep(0.04, 0.25, pxm)).toVar();
  // (the crest's own fringe: lace round its edge as it thins)
  const capFringe = smoothstep(0.25, 0.45, cv).mul(smoothstep(thrO.sub(0.15).sub(lw), thrO.sub(0.15).add(lw), lace)).mul(0.85);
  const capCover = max(max(capA, capB), capFringe).mul(openSea).toVar();
  white.assign(max(white, capCover));
  solid.assign(max(solid, capA.mul(openSea)));
  return { capA, capB, capCover, openSea, lanes, crestF, crestA, f1, f2, capFresh, lumps, wakeFresh, fresh, aged, sv, detail, fp, cellW, px, bub, front, gusty, freshF, fv, fw, solid, thr, streak, rim, aa, rims, film, windy, white };
}
