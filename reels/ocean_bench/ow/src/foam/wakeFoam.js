import { If, float, vec2, clamp, dot, max, mix, smoothstep } from 'three/tsl';
import { licNoise } from './foamPattern.js';
import { sampleAt } from '../core/sampling.js';
import { cellEdge } from '../core/noise.js';

export function wakeFoam(fr) {
  const { u, bed, bub, detail, fp, gxz, px, wake, wakeDir, wakeLong, white, xz } = fr;
  // Wake foam. Two kinds (Wakes.js): the ship's wake foam (wakeLong), long-lived, lies in
  // long thin streaks and bubble lines along the track (the turbulence draws it out along
  // the flow); splash and breaking-crest foam (wake.a) is lace. Coverage, not opacity, is
  // what the field holds: thin foam is sparse lines, and older, thinner foam is fainter.
  If(wake.b.greaterThan(0.06), () => {
    // the way the wake runs here (the hulls' heading, carried with the water)
    const side = vec2(wakeDir.y.negate(), wakeDir.x);
    // Bubble lines are irregular: they meander (displaced across the track by a slow
    // noise), vary in spacing and width (two scales of streak), and in brightness and
    // length (a coarse modulation along and across).
    const p = xz.sub(u.uWindDrift.mul(u.uTime)).toVar();
    const pm = p.add(side.mul(sampleAt(bed.uNoise, p, gxz, 0.021, 0.13).r.sub(0.5).mul(4.0))).toVar();
    const gm = (k) => ({ x: gxz.x.mul(k), y: gxz.y.mul(k) });
    const st1 = licNoise(bed.uNoise, pm.mul(1.5), wakeDir, 1.2, gm(1.5));
    const st2 = licNoise(bed.uNoise, pm.mul(0.55).add(5.3), wakeDir, 2.6, gm(0.55));
    const st = clamp(st1.mul(0.5).add(st2.mul(0.5)).sub(0.5).mul(3.0).add(0.5), 0.0, 1.0)
      .mul(sampleAt(bed.uNoise, p, gxz, 0.06, 0.41).r.mul(0.9).add(0.55));
    // (capped so the streaks never close up into sheets; solid white is only the fresh
    // churn right astern, above)
    const covL = smoothstep(0.04, 0.9, wakeLong).mul(0.65);
    const lines = smoothstep(covL.oneMinus().sub(0.3), covL.oneMinus().add(0.3), st.mul(bub.mul(0.5).add(0.75)));
    white.assign(max(white, lines.mul(lines).mul(mix(0.3, 0.85, smoothstep(0.1, 1.0, wakeLong)))));
    // The churned water close astern is a mass of packed bubbles: white cellular foam
    // (cellEdge), its cells drawn out a little along the track. How much of each cell
    // the films fill follows the foam amount, so the fresh churn (foam > 1) is nearly
    // solid and it opens into a net and then scattered rims as the foam ages.
    const along = dot(p, wakeDir), acrossT = dot(p, side);
    // (warped by the noise so the cells are irregular, never a tiled glaze)
    const warp = vec2(sampleAt(bed.uNoise, p, gxz, 0.31, 0.17).r, sampleAt(bed.uNoise, p, gxz, 0.31, 0.61).r).sub(0.5).mul(1.4);
    const cp = vec2(along.mul(0.55), acrossT).add(warp).toVar();
    // fresh churn is fine, dense bubbles; as it ages the bubbles coalesce and burst and
    // the net opens into larger, irregular cells
    const young = smoothstep(0.7, 1.3, wakeLong).toVar();
    const cellA = mix(cellEdge(cp.mul(0.9).add(3.1)), cellEdge(cp.mul(1.8)), young), cellB = cellEdge(cp.mul(4.1).add(7.7));
    // film width (0.5 fills the cell), patchy: denser and thinner clumps
    const patch = sampleAt(bed.uNoise, p, gxz, 0.085, 0.29).r;
    const fill = smoothstep(0.15, 1.25, wakeLong).mul(patch.mul(0.9).add(0.3)).mul(0.5).toVar();
    // rims at least a pixel wide (the cells' footprint from the gradients taken outside
    // the branch), so thin films never shimmer; and thin nets barely show
    const aaA = px.mul(mix(0.9, 1.8, young).mul(1.5)), aaB = px.mul(4.1 * 1.5);
    const net = max(
      float(1).sub(smoothstep(fill.mul(0.7).sub(aaA), fill.add(0.04).add(aaA), cellA)),
      float(1).sub(smoothstep(fill.mul(0.6).sub(aaB), fill.mul(0.9).add(0.04).add(aaB), cellB)).mul(smoothstep(0.25, 0.45, fill)).mul(young),
    ).mul(smoothstep(0.06, 0.2, fill));
    white.assign(max(white, net.mul(mix(0.5, 0.95, smoothstep(0.3, 1.2, wakeLong))).mul(detail.mul(0.4).add(0.6))));
    // lace for the splash and breaking-crest foam: soft froth, not plates (a wide edge,
    // never more than ~60 % cover, edges eaten by the fine bubbles)
    const covS = smoothstep(0.04, 0.9, wake.a).mul(0.6).toVar();
    const lace = smoothstep(covS.oneMinus().sub(0.3), covS.oneMinus().add(0.25), bub.mul(fp.y.mul(0.6).add(0.7)));
    white.assign(max(white, lace.mul(lace).mul(mix(0.3, 0.85, covS.div(0.6)))));
  });
}
