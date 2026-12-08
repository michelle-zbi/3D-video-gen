import { If, clamp, max, mix, smoothstep, sqrt } from 'three/tsl';
import { sampleAt } from '../core/sampling.js';

export function solverFoam(fr) {
  const { bed, W, bub, fp, front, gxz, solid, surf, sv, white, xz } = fr;
  // Surf foam (Surf.js), structured by the simulation's fields: a bright band of thick
  // froth where the bore's roller dissipates (D_r = 2 g beta E_r / c), its back edge torn
  // by the lace; behind it the foam the bores left (state b) as a marbled network of
  // patches and streaks drawn out along the flow (the LIC lace, foamPattern), which
  // opens and thins as the foam decays. No cell texture: nothing repeats at a fixed
  // spatial frequency.
  if (!W) If(surf.x.add(sv.w).greaterThan(0.005), () => {
    const Dr = sv.w.mul(2 * 9.81 * 0.1).div(sqrt(max(surf.y, 0.05).mul(9.81)));
    const front = smoothstep(0.06, 0.5, Dr).toVar();
    // big patches: thicker and thinner foam, several metres across
    const patch = sampleAt(bed.uNoise, xz, gxz, 0.07, 0.53).r;
    const dens = surf.x.mul(patch.mul(0.9).add(0.55)).toVar();
    const cov = clamp(dens.mul(0.7), 0.0, 0.9);
    const net = bub.mul(0.75).add(fp.y.mul(0.25));
    const lace = smoothstep(cov.oneMinus().sub(0.1), cov.oneMinus().add(0.1), net).toVar();
    const band = front.mul(smoothstep(0.1, 0.4, bub.add(front.mul(0.6))));
    white.assign(max(white, max(band.mul(fp.y.mul(0.15).add(0.85)), lace.mul(mix(0.35, 0.85, smoothstep(0.2, 1.0, surf.x))))));
    // (surf foam is thick: drawn as froth, not the thin film whitecaps leave, except
    // where it has thinned out)
    solid.assign(max(solid, max(band, lace.mul(smoothstep(0.15, 0.7, surf.x)))));
  });
}
