import { If, float, vec2, clamp, log2, max, length, smoothstep } from 'three/tsl';

// Wind ripples: the capillary-gravity waves 1-9 cm long that cover a sea in any wind
// above a breeze. The shortest cascade (11.3 m, 4.4 cm texels) resolves waves down to
// 8.8 cm; everything shorter is sub-grid roughness (OceanSimulation.subgridSlopes), which
// is right for the glitter far away but leaves the water near the camera smooth and
// glossy, like gel. At 9 m/s the band just below the cascade (1.1-8.8 cm) holds about
// 0.02 of the Cox-Munk mean-square slope of 0.05: two fifths of the surface's slope.
// Here that band is drawn where a pixel resolves it: the shortest cascade's own slope
// texture, shrunk RIPPLE_SCALE times (two copies at slightly different scales and
// angles, so neither the 1.4 m tile nor the cascade's pattern repeats visibly, drifting
// downwind at the ripples' phase speed), each band-passed to its three shortest octaves
// (the texture minus its 8x8-texel mean), scaled to the spectrum's variance in that band
// (sim.u.rippleAmp). The same texture is already bound: no new sampler.
// Returns the slope to add and `res`, the fraction of the band this pixel resolves (1
// up close, 0 once the footprint passes 8 detail texels, ~5 cm): the shading takes
// res x rippleVar out of the sub-grid roughness, so the total slope variance, and with
// it the glitter's width (Cox & Munk 1954), stays the same at every distance.
const COPIES = [
  { s: 6.8, ang: 0.35, speed: 0.24, off: [0.13, 0.71] },
  { s: 9.4, ang: -0.28, speed: 0.31, off: [0.57, 0.29] },
];
export const RIPPLE_SCALE = 8;
export function ripples(fr) {
  const { u, sim, cas, xz, gxz, windDir } = fr;
  const N = sim.N;
  const slope = vec2(0.0).toVar();
  // the footprint in texels of the (geometric-mean scale) detail copy
  const px = max(length(gxz.x), length(gxz.y));
  const texel = cas.uL.z.div(N * RIPPLE_SCALE);
  const pxT = px.div(texel).toVar();
  const res = clamp(float(1).sub(log2(max(pxT, 1.0)).div(3.0)), 0.0, 1.0).toVar();
  If(res.greaterThan(0.0), () => {
    // each copy: half the band's variance
    const amp = sim.u.rippleAmp.mul(Math.SQRT1_2);
    for (const c of COPIES) {
      const ca = Math.cos(c.ang), sa = Math.sin(c.ang);
      // rotate world -> texture: p' = R p
      const rot = (v) => vec2(v.x.mul(ca).sub(v.y.mul(sa)), v.x.mul(sa).add(v.y.mul(ca)));
      const k = float(c.s).div(cas.uL.z);
      const p = xz.sub(windDir.mul(u.uTime.mul(c.speed))).sub(u.uWindDrift.mul(u.uTime));
      const uv = rot(p).mul(k).add(vec2(...c.off)).toVar();
      const gx = rot(gxz.x).mul(k), gy = rot(gxz.y).mul(k);
      const fine = cas.deriv[2].sample(uv).grad(gx, gy).xy;
      // (the low-pass: the same lookup with its footprint widened to 8 texels)
      const m = max(float(8).div(max(pxT.mul(c.s / RIPPLE_SCALE), 1e-3)), 1.0);
      const coarse = cas.deriv[2].sample(uv).grad(gx.mul(m), gy.mul(m)).xy;
      const d = fine.sub(coarse);
      // back to world axes: R^T d
      slope.addAssign(vec2(d.x.mul(ca).add(d.y.mul(sa)), d.y.mul(ca).sub(d.x.mul(sa))).mul(amp));
    }
    // (the mips already thin the band out as the footprint grows; this only takes the
    // last of it out smoothly)
    slope.mulAssign(smoothstep(0.0, 0.35, res));
  });
  return { rippleSlope: slope, rippleRes: res };
}
