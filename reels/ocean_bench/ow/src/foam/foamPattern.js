import { If, float, vec2, abs, clamp, dot, fract, length, mix, smoothstep } from 'three/tsl';
import { sampleAt } from '../core/sampling.js';

// ---------------------------------------------------------------------------------------
// Foam texture that moves with the water and is drawn out into streaks along it.
// Line-integral convolution of a noise texture along the flow (streaks), carried by the
// flow with two staggered phases of texture advection (it drifts with the water and
// never stretches without bound). Returns (lace 0..1, fine bubbles 0..1).
// `tex` is a texture node, `g` optional gradients of xz (see gradients), the rest nodes.
// Line-integral convolution of the noise texture along dir (streaks of length ~len).
// g: gradients of p.
export const licNoise = (tex, p, dir, len, g) => {
  // two lookups at unrelated scales and angles so the noise texture's lattice never shows
  let s = float(0);
  for (let k = 0; k < 5; k++) {
    const q = p.add(dir.mul(k - 2).mul(len));
    s = s.add(sampleAt(tex, q, g, 0.23).r.mul(0.55)).add(sampleAt(tex, q, g, 0.41, 0.37, true).r.mul(0.45));
  }
  return s.mul(0.2);
};
export function foamPattern(tex, xz, vel, detail, time, g) {
  const sp = length(vel).toVar();
  const dir = sp.greaterThan(0.05).select(vel.div(sp), vec2(0.0, 1.0)).toVar();
  const len = smoothstep(0.1, 1.5, sp).mul(1.1).add(0.25).toVar();
  const T = 3.0;
  const ph0 = fract(time.div(T)), ph1 = fract(time.div(T).add(0.5));
  const p0 = xz.sub(vel.mul(ph0).mul(T)).toVar(), p1 = xz.sub(vel.mul(ph1).mul(T)).add(17.3).toVar();
  const w0 = float(1).sub(abs(ph0.mul(2.0).sub(1.0))).toVar();
  const w1 = float(1).sub(w0);
  // where the flow is steady and fast (wind drift, rip currents) the bubbles are also
  // sheared out: squeeze the pattern along the flow so its features become streaks
  const shear = smoothstep(0.3, 1.2, sp).mul(0.7);
  p0.subAssign(dir.mul(dot(p0, dir)).mul(shear));
  p1.subAssign(dir.mul(dot(p1, dir)).mul(shear));
  // (both phases share xz's gradients, squeezed the same way)
  const sq = (v) => v.sub(dir.mul(dot(v, dir)).mul(shear));
  const gs = g ? { x: sq(g.x), y: sq(g.y) } : null;
  const n0 = (scale, offset = 0, o = null) => sampleAt(tex, o ? p0.add(o) : p0, gs, scale, offset).r;
  const n1 = (scale, offset = 0, o = null) => sampleAt(tex, o ? p1.add(o) : p1, gs, scale, offset).r;
  const lic = (p, dir, len) => licNoise(tex, p, dir, len, gs);
  const l = lic(p0, dir, len).mul(w0).add(lic(p1, dir, len).mul(w1)).toVar();
  const fine = n0(0.9).mul(w0).add(n1(0.9).mul(w1));
  // big patches of thicker and thinner foam on top of the streaks
  const big = n0(0.045).mul(w0).add(n1(0.045).mul(w1));
  // averaging flattens the noise; stretch it back to full range
  l.assign(clamp(l.mul(0.7).add(big.mul(0.3)).sub(0.5).mul(3.2).add(0.5), 0.0, 1.0));
  // close up: fine fibres, thin streaks drawn out along the flow, cut into the lace
  If(detail.greaterThan(0.01), () => {
    let fib = float(0);
    for (let k = 0; k < 4; k++) {
      const o = dir.mul((k - 1.5) * 0.35).mul(len);
      fib = fib.add(n0(1.3, 0, o).mul(w0)).add(n1(1.3, 0, o).mul(w1));
    }
    const fibC = clamp(fib.mul(0.25).sub(0.5).mul(3.0).add(0.5), 0.0, 1.0);
    // a net of bubble rims: ridges of two noise octaves leave rounded holes between them
    const m1 = n0(0.8, 3.7).mul(w0).add(n1(0.8, 3.7).mul(w1));
    const m2 = n0(2.1, -1.3).mul(w0).add(n1(2.1, -1.3).mul(w1));
    const net = smoothstep(0.45, 0.85, float(1).sub(abs(m1.mul(0.6).add(m2.mul(0.4)).mul(2.0).sub(1.0))));
    l.assign(mix(l, l.mul(fibC.mul(0.65).add(0.35)).mul(net.mul(0.95).add(0.25)), detail));
  });
  return vec2(l, fine);
}
