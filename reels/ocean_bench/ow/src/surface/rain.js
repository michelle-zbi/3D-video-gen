import { float, vec2, vec3, dot, exp, floor, fract, length, max, sin, sqrt, step } from 'three/tsl';

// ---------------------------------------------------------------------------------------
// Rain rings: each drop that hits the water sends out a ring of capillary-gravity ripples.
// Near the wavelength of minimum phase speed (lambda_m = 2 pi sqrt(gamma / (rho g)) ~ 1.7 cm,
// c_min ~ 0.23 m/s) phase and group velocity coincide, so the ring's crests travel with
// its envelope as one crisp circle expanding at c_min: that is the ring drawn here
// (Weather.js computes lambda_m and c_min from the dispersion relation
// omega^2 = g k + gamma k^3 / rho). Drops land at random: a jittered grid of cells (two
// staggered layers), each cell one impact per period, so the impact rate is
// 2 / (cell^2 period) per m^2. Returns the slope (d eta/dx, d eta/dz) the rings add.
// `r`: { uCell (m, 0 = no rain), uPeriod (s), uSpeed (m/s), uK (1/m), uLife (s), uSlope }.
const hash3 = (p) => {
  // (Hoskins' hash without sine: the same on every GPU)
  const p3 = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.103, 0.0973))).toVar();
  p3.addAssign(dot(p3, p3.yzx.add(33.33)));
  return fract(vec3(p3.x.add(p3.y).mul(p3.z), p3.x.add(p3.z).mul(p3.y), p3.y.add(p3.z).mul(p3.x)));
};
export function rainRings(xz, time, r) {
  const slope = vec2(0.0).toVar();
  const w = float(2 * Math.PI).div(r.uK).mul(0.55);   // envelope half-width: about one wavelength
  for (let layer = 0; layer < 2; layer++) {
    const q = xz.div(r.uCell).add(layer * 0.5).toVar();
    const c0 = floor(q).toVar();
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const c = c0.add(vec2(ox, oy));
      const h = hash3(c.add(layer * 37.0));
      const age = fract(time.div(r.uPeriod).add(h.z)).mul(r.uPeriod);
      const centre = c.add(h.xy.mul(0.8).add(0.1));
      const dv = q.sub(centre).mul(r.uCell);
      const rr = max(length(dv), 1e-4);
      const x = rr.sub(r.uSpeed.mul(age));
      const env = exp(x.mul(x).div(w.mul(w)).negate());
      // amplitude: viscous decay and the ring's spreading (energy over 2 pi r)
      const a = r.uSlope.mul(exp(age.div(r.uLife).negate())).div(sqrt(rr.div(0.02).add(1.0))).mul(step(age, r.uLife.mul(3.0)));
      slope.addAssign(dv.div(rr).mul(a.mul(env).mul(sin(r.uK.mul(x)))));
    }
  }
  return slope;
}
