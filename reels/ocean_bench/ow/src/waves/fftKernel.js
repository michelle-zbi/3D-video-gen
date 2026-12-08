import { PI, cmul } from '../core/tsl.js';
import { cos, float, sin, vec2, vec4 } from 'three/tsl';

// One radix-2/4 FFT stage (OceanSimulation.fftKernel), called with `this` the simulation.

// One radix-R Stockham stage of the inverse FFT along rows (horizontal) or columns:
// out[o] = sum_q w^(q (k + r Ns)) in[j + q N/R], k = o mod Ns, r = (o / Ns) mod R,
// j = (o / (R Ns)) Ns + k. Both complex sequences of a texel share the twiddles.
export function fftKernel(src, dst, Ns, R, horizontal) {
  const N = this.N, stride = N / R;
  return this.pass(dst, (c, x, y) => {
    const o = horizontal ? x : y;
    const k = o.mod(Ns).toVar();
    const r = o.div(Ns).mod(R).toVar();
    const j = o.div(R * Ns).mul(Ns).add(k).toVar();
    const at = (idx) => (horizontal ? this.load(src, c, idx, y) : this.load(src, c, x, idx));
    const acc = at(j).toVar();
    for (let q = 1; q < R; q++) {
      const v = at(j.add(q * stride)).toVar();
      // exact integer phase, then the angle: keeps the twiddles accurate at any N
      const a = float(k.add(r.mul(Ns)).mul(q).mod(R * Ns)).mul((2 * PI) / (R * Ns)).toVar();
      const tw = vec2(cos(a), sin(a)).toVar();
      acc.addAssign(vec4(cmul(tw, v.xy), cmul(tw, v.zw)));
    }
    return acc;
  });
}
