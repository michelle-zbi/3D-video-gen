import { If, float, vec2, vec3, vec4, abs, length, max, min, mix, normalize, smoothstep, sqrt, Discard } from 'three/tsl';
import { gradients } from '../core/sampling.js';
import { rainRings } from './rain.js';
import { ripples } from './ripples.js';

// The FFT cascades' derivatives at the fragment.
export function sampleDerivatives(fr) {
  const { cas, vUndisp } = fr;
  const xz = vUndisp;
  // screen-space gradients for texture lookups inside data-dependent branches below
  const gxz = gradients(xz);
  const d0 = cas.deriv[0].sample(xz.div(cas.uL.x)).toVar();
  const d1 = cas.deriv[1].sample(xz.div(cas.uL.y)).toVar();
  const d2 = cas.deriv[2].sample(xz.div(cas.uL.z)).toVar();
  return { xz, gxz, d0, d1, d2 };
}

// The surface's slope and normals: the FFT waves (damped near the island), the surf, the
// rock patches, the wakes and the rain rings.
export function surfaceSlope(fr) {
  const { u, wakeSlope, shore, sw, rp, W, d0, d1, d2, ds, gxz, vShoreNG, xz } = fr;
  // near the island: the wind waves die out in the shallows and the simulated surf
  // (Surf.js) takes over: its slope, foam and depth
  // (the island's maps here: height, coast distance, woodland/reef, shelter depth)
  // (fr.trA0: the region split's own lookup of it, material.js)
  const trA = fr.trA0 || sw.shoreSample(xz).toVar();
  const tr = trA.xy;
  const scaleS = shore.waveScale(tr.x.negate()).toVar();
  // 'waves' surf mode: each FFT cascade fades by depth on its own (shoreWaves.js) and the
  // procedural shore breakers add their slope, foam and lip (cell: this pixel's footprint)
  const damp = sw.cascadeDamp(tr.x.negate()).toVar();
  // (wind whitecaps give way to the shore breakers' own foam in the surf zone)
  const scale = W ? damp.y.mul(smoothstep(1.5, 5.0, tr.x.negate())) : scaleS;
  const fwX = abs(gxz.x).add(abs(gxz.y));

  const zero = float(0);
  // (the pixel's footprint for band-limiting the trains: the geometric mean of its two
  // sides, not the longer one, which at a grazing view from afar is metres long along
  // the line of sight and would fade the breakers' shading out entirely)
  // (fr.sea, the open-sea region of the 'waves' surface (material.js): beyond the shore
  // waves' reach, so they are what sw.waves returns there, nothing)
  const sws = W && !fr.sea ? sw.waves(xz, sqrt(length(gxz.x).mul(length(gxz.y))).add(1e-4), vShoreNG, { sh: trA, lipNear: sw.lipCover(xz).toVar() })
    : W ? { disp: vec3(0.0).toVar(), slope: vec2(0.0).toVar(), foam: float(0).toVar(), residual: float(0).toVar(), lip: float(0).toVar(), front: float(0).toVar(),
      breaking0: float(0).toVar(), dir: vec2(0.0, -1.0).toVar(), wave0: vec4(0.0, 1.0, 1.0, 0.0).toVar() }
    : { slope: vec2(0.0), foam: zero, residual: zero, lip: zero, front: zero, breaking0: zero, dir: vec2(0.0, -1.0), wave0: vec4(0.0, 1.0, 1.0, 0.0) };
  // the rock patch here (RockPatch.js): w = how much of the surface is its (none in the
  // open-sea region, which lies outside every patch)
  const RP = W && rp && !fr.sea ? rp.sample(xz, { slope: true }) : null;
  // a face that steep is falling or slamming water: aerated, white, never glass
  const faceW = RP ? smoothstep(0.3, 0.8, length(RP.slope)).mul(smoothstep(0.03, 0.15, RP.depth)).mul(RP.w).toVar() : null;
  // (a near-vertical step in the patch's surface, water pouring off a rock or slamming
  // into its face, is shaded at most ~27 degrees steep: steeper, the refracted view runs
  // sideways through metres of water and the face goes dark from above; the white water
  // hides the rest)
  const rpS = RP ? length(RP.slope).toVar() : null;
  const shoreSlope = RP ? mix(sws.slope, RP.slope.mul(min(float(1.0), float(0.5).div(max(rpS, 1e-4)))), RP.w).toVar() : sws.slope;
  if (RP) { sws.lip.mulAssign(RP.w.oneMinus()); sws.front.mulAssign(RP.w.oneMinus()); }
  const surfR = W ? { v: vec2(0.0), slope: vec2(0.0) } : shore.surfShade(xz);
  const surf = surfR.v, surfSlope = surfR.slope;
  // where the simulation has the sand dry, leave it to the terrain: the waterline then
  // follows the simulation per pixel instead of the coarse surface mesh
  if (!W) If(surf.y.lessThan(0.015).and(shore.sweFade(xz).greaterThan(0.999)), () => { Discard(); });
  const dsW = d0.mul(damp.x).add(d1.mul(damp.y)).add(d2.mul(damp.z)).toVar();
  const slopeFFT = W ? vec2(dsW.x.div(max(dsW.z.add(1.0), 0.2)), dsW.y.div(max(dsW.w.add(1.0), 0.2)))
    : vec2(ds.x.div(max(ds.z.add(1.0), 0.2)), ds.y.div(max(ds.w.add(1.0), 0.2))).mul(scaleS);
  const slope = slopeFFT.add(surfSlope).add(shoreSlope).add(wakeSlope(xz, 0.45)).toVar();
  // the wind ripples below the shortest cascade, where the pixel resolves them (damped
  // like that cascade near the shore and in a wake's slick)
  const rip = ripples(fr);
  const ripW = (W ? damp.z : scaleS).mul(fr.slick.oneMinus()).toVar();
  slope.addAssign(rip.rippleSlope.mul(ripW));
  const rippleRes = rip.rippleRes.mul(ripW);
  // rain rings, while a pixel still resolves their ~1.7 cm wavelength (fading out as
  // the pixel footprint grows past half of it)
  If(u.rain.uCell.greaterThan(0.0), () => {
    const pxR = max(length(gxz.x), length(gxz.y));
    const lam = float(2 * Math.PI).div(u.rain.uK);
    const fadeR = smoothstep(lam.mul(0.6), lam.mul(0.25), pxR).mul(u.uUnder.oneMinus());
    If(fadeR.greaterThan(0.0), () => { slope.addAssign(rainRings(xz, u.uTime, u.rain).mul(fadeR)); });
  });
  const N = normalize(vec3(slope.x.negate(), 1.0, slope.y.negate())).toVar();
  // A smoother normal for looking through the surface (seabed, objects): the shortest
  // waves are far smaller than the refracted footprint and only add noise there; they
  // stay in N for the reflection and the sun glints.
  const dsS = d0.mul(damp.x).add(d1.mul(damp.y)).toVar();
  const slopeS = (W ? vec2(dsS.x.div(max(dsS.z.add(1.0), 0.2)), dsS.y.div(max(dsS.w.add(1.0), 0.2)))
    : vec2(d0.x.add(d1.x).div(max(d0.z.add(d1.z).add(1.0), 0.2)), d0.y.add(d1.y).div(max(d0.w.add(d1.w).add(1.0), 0.2))).mul(scaleS)).add(surfSlope)
  // (the shore waves' slope capped for the look-through: on a steep breaker face over the
  // reef the refracted ray would run metres sideways through the water and turn the
  // face into a dark blot from above)
  .add(shoreSlope.mul(min(float(1).div(max(length(shoreSlope), 1e-4)).mul(0.35), 1.0)));
  const Ns = normalize(vec3(slopeS.x.negate(), 1.0, slopeS.y.negate())).toVar();
  return { rippleRes, trA, tr, scaleS, damp, scale, fwX, zero, sws, RP, faceW, rpS, shoreSlope, surfR, surf, surfSlope, dsW, slopeFFT, slope, N, dsS, slopeS, Ns };
}
