import { Fn, If, Loop, float, clamp, exp, Break, max, min, mix, smoothstep, sqrt, log, log2, exp2, floor } from 'three/tsl';
import { hash12 } from '../surf/shoreWaves.js';

// Poisson count with mean lam from one uniform number u: the inverse CDF for small means,
// the logistic approximation of the normal for large ones (after Ultra-Water, MIT).
const poisson = Fn(([lam, u]) => {
  const n = float(0).toVar();
  If(lam.greaterThan(6.0), () => {
    n.assign(max(lam.add(sqrt(lam).mul(log(u.div(float(1).sub(u)))).div(1.702)), 0.0));
  }).Else(() => {
    const p = exp(lam.negate()).toVar(), F = float(0).toVar();
    F.assign(p);
    Loop(14, () => {
      If(u.lessThanEqual(F), () => { Break(); });
      n.addAssign(1.0);
      p.mulAssign(lam.div(n));
      F.addAssign(p);
    });
  });
  return n;
});
// Sun glitter as a finite number of facets (after Ultra-Water's glints, MIT): the lobe D is
// the density of facet slopes that mirror the sun; per cell of about the pixel's footprint
// the expected number of them is lam = facet density x cell area x D x (the sun's solid
// angle / 4 V.H). A Poisson draw over lam scales the smooth lobe (mean 1, so the energy is
// kept): dense cells near the lobe's core stay smooth, sparse ones break into points of
// light, each cell crossfading between draws so they twinkle. Two cell sizes round the
// footprint, blended, so the grain doesn't pop as the camera moves.
const GLINT_FACETS = 2e4;   // per m^2 (calibration, as Ultra-Water)
export const glitter = (xz, foot, D, NoH, VoH, time) => {
  const lf = log2(max(foot, 1e-3)).add(1.0).toVar();
  const l0 = floor(lf);
  const per = D.mul(NoH).mul(GLINT_FACETS * 6.8e-5).div(max(VoH, 0.05).mul(4.0)).toVar();
  const m = float(0).toVar();
  for (let j = 0; j < 2; j++) {
    const l = l0.add(j), sz = exp2(l);
    const cell = floor(xz.div(sz));
    const lam = per.mul(sz).mul(sz).toVar();
    const tt = time.mul(3.0).add(hash12(cell.add(l.mul(17.17))).mul(64.0)).toVar();
    const it = floor(tt);
    const n0 = poisson(lam, clamp(hash12(cell.mul(1.31).add(it.mul(3.7))), 1e-4, 0.9999));
    const n1 = poisson(lam, clamp(hash12(cell.mul(1.31).add(it.add(1.0).mul(3.7))), 1e-4, 0.9999));
    const w = j === 0 ? float(1).sub(lf.sub(l0)) : lf.sub(l0);
    m.addAssign(w.mul(min(mix(n0, n1, smoothstep(0.0, 1.0, tt.sub(it))).div(max(lam, 1e-4)), 30.0)));
  }
  return m;
};
