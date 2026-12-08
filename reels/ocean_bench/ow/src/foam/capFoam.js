import { If, float, vec2, abs, clamp, dFdx, dFdy, dot, length, max, mix, smoothstep, sqrt } from 'three/tsl';
import { sampleAt } from '../core/sampling.js';
import { foamLighting } from './foamLighting.js';

// Whitecaps drawn like the surf's whitewater, for the storm presets (Ocean uCapStyle > 0;
// elsewhere the whitecaps keep their own flat shading in foamShading.js). Coverage is
// thresholded by how fresh the foam is, on a billow field drawn out downwind: a fresh
// breaker is solid, billowed froth with a soft, ragged edge; as it ages holes open in it
// and it thins into the lace of the wind-streaked foam pattern (foamPattern.js, already
// line-integrated along the wind and drifting with it). It is lit by the surf foam's own
// lighting (foamLighting.js): billows bump the normal and shade their creases, thin foam
// takes the water's colour, backlit foam glows. The billows are metre-sized lumps, the
// scale of storm breakers: finer foam makes the big waves read small.
// (The surf's photographed foam texture was tried first: minified on the long swell faces
// at a grazing view, its lace thresholded into hatching however it was filtered.)
export function capFoam(fr) {
  const { u, bed, xz, gxz, windDir, capFresh, aged, bub, fp } = fr;
  const side = vec2(windDir.y.negate(), windDir.x);
  // the billow field: noise stretched 2:1 along the wind, drifting with the surface, at
  // two scales (lumps ~3 m and ~1 m)
  const q = xz.sub(u.uWindDrift.mul(u.uTime)).toVar();
  const toW = (v, a) => vec2(dot(v, windDir).mul(a * 0.35), dot(v, side).mul(a));
  const g = (a) => ({ x: toW(gxz.x, a), y: toW(gxz.y, a) });
  const n1 = sampleAt(bed.uNoise, toW(q, 0.09), g(0.09), 1.0, 0.41).r;
  const n2 = sampleAt(bed.uNoise, toW(q, 0.3), g(0.3), 1.0, 0.77).r;
  const billow = clamp(n1.mul(0.6).add(n2.mul(0.4)).sub(0.5).mul(2.2).add(0.5), 0.0, 1.0).toVar();
  // (crisp, broken edges: finer noise (~0.4 m, stretched downwind) and the lace cut into
  // the billows, thresholded over a pixel's width of the field itself (its screen
  // derivative), so the edge is as sharp as the pixel allows and never aliases: the
  // noise is mip-filtered by the footprint)
  const n3 = sampleAt(bed.uNoise, toW(q, 0.9), g(0.9), 1.0, 0.19).r;
  const sp = billow.mul(0.5).add(bub.mul(0.3)).add(n3.mul(0.2)).toVar();
  const fwS = max(abs(dFdx(sp)).add(abs(dFdy(sp))).mul(0.75), 0.004);
  // pixel footprint: its geometric mean (the long side, metres along the line of sight at a
  // grazing view, would blur every cap into its mean) and the long side, for the edges
  const pxm = sqrt(length(gxz.x).mul(length(gxz.y))).toVar();
  const pxL = max(length(gxz.x), length(gxz.y));
  const w = fwS.toVar();
  // freshness: the actively breaking foam, and the film it leaves
  const f = clamp(capFresh.mul(1.3), 0.0, 1.0).toVar();
  const a = clamp(aged.mul(1.2), 0.0, 1.0).toVar();
  // fresh: nearly solid, eroding through holes as it ages, a soft ragged edge
  const t0 = f.mul(-1.1).add(0.85);
  const sc = smoothstep(t0.sub(w), t0.add(w), sp).mul(smoothstep(0.0, 0.3, f)).toVar();
  // a fringe of lace inside the edge: holes open through it toward the rim, so a patch
  // never reads as a cut-out (crisp holes, the same pixel-wide antialiasing)
  const lv0 = bub.mul(0.6).add(n3.mul(0.4)).toVar();
  const fwH = max(abs(dFdx(lv0)).add(abs(dFdy(lv0))).mul(0.75), 0.004);
  const fringe = float(1).sub(smoothstep(0.0, 0.22, sp.sub(t0)));
  const hole = float(1).sub(smoothstep(float(0.42).sub(fwH), float(0.42).add(fwH), lv0.add(fringe.oneMinus().mul(0.3))));
  sc.mulAssign(float(1).sub(hole.mul(fringe)));
  // thinning: the wind-streaked lace, where there is a good deal of film
  // (a net of lines along the lace's contours, crisp, the holes between them clear)
  const lv = bub.mul(0.7).add(n3.mul(0.3)).toVar();
  const fwL = max(abs(dFdx(lv)).add(abs(dFdy(lv))).mul(0.75), 0.004);
  const ridgeL = float(1).sub(abs(lv.sub(0.5)).mul(2.0));
  const tl = a.mul(-0.35).add(0.92);
  sc.assign(max(sc, smoothstep(tl.sub(fwL.mul(2.0)), tl.add(fwL.mul(2.0)), ridgeL).mul(smoothstep(0.3, 0.75, a)).mul(0.8)));
  // far off, where the billows are under a few pixels, their mean coverage
  const far = smoothstep(0.15, 0.6, pxm);
  sc.assign(mix(sc, smoothstep(0.1, 0.6, f).mul(0.8).add(smoothstep(0.4, 0.9, a).mul(0.12)), far));
  const cover = clamp(sc, 0.0, 1.0).toVar();
  If(cover.greaterThan(0.0), () => {
    // the billows' bump: the gradient of the billow field (lumps lit on their sunward or
    // skyward side, creases shaded), fading out where a pixel no longer resolves them
    const e = 0.35;
    const bx = sampleAt(bed.uNoise, toW(q.add(vec2(e, 0.0)), 0.09), g(0.09), 1.0, 0.41).r;
    const bz = sampleAt(bed.uNoise, toW(q.add(vec2(0.0, e)), 0.09), g(0.09), 1.0, 0.41).r;
    const bump = float(1).sub(smoothstep(0.05, 0.25, pxm));
    const fn = vec2(bx.sub(n1), bz.sub(n1)).mul(-16.0).mul(bump);
    // (u.uCapLight: stylised, under a storm's dim deck dense froth still reads white)
    // (fh: the froth's height for its crease shading, which is what shapes it under an
    // overcast sky, where the sun's term is ~0: the billows and the finer lumps, stretched)
    const fh = clamp(billow.mul(0.5).add(n3.mul(0.5)).sub(0.5).mul(2.4).add(0.55), 0.0, 1.0);
    foamLighting({ ...fr, ambEd: fr.ambEd.mul(u.uCapLight), cover, pat: sp, fh: mix(0.6, fh, bump), dens: f, fn });
  });
  return { capCover: cover };
}
