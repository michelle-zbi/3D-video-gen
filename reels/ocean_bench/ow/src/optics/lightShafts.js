import { Fn, If, Loop, float, vec2, vec3, dot, exp, fract, length, max, min, normalize, pow, refract, screenCoordinate } from 'three/tsl';
import { rot } from '../core/tsl.js';

// ---------------------------------------------------------------------------------------
// Light shafts: march along the view ray; at each sample, follow the refracted sun
// ray back up to the surface and read the (blurred) caustics there. Bright where
// the surface focuses light, dark where it spreads it. `u`: Sky.uniforms, `bed`:
// seabedUniforms() (the caustics texture node and its tile size).
export function shaftNodes(u, bed) {
  // interleaved gradient noise (Jimenez 2014) dithers the march start per pixel
  const ign = (p) => fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189));
  const shaftMarch = Fn(([ro, p, dither]) => {
    const acc = float(0).toVar();
    const Tsun = refract(normalize(u.uSunDir).negate(), vec3(0.0, 1.0, 0.0), 1.0 / 1.333).toVar();
    If(Tsun.y.lessThanEqual(-0.05), () => {
      const dir0 = p.sub(ro);
      const len = min(length(dir0), 45.0).toVar();
      const dir = normalize(dir0).toVar();
      Loop(14, ({ i }) => {
        const t = float(i).add(dither).div(14.0).mul(len).toVar();
        const q = ro.add(dir.mul(t)).toVar();
        If(q.y.lessThanEqual(0.0), () => {
          const s = q.y.div(Tsun.y).toVar();
          const xz = q.xz.sub(Tsun.xz.mul(s)).toVar();
          // (the 4 m plane's net, blurred: shafts are broad; xz is already the entry point)
          const c = bed.uCausticsDeep.sample(xz.div(bed.uCausticL)).level(2.0).r;
          const c2 = bed.uCausticsDeep.sample(rot(xz).div(bed.uCausticL.mul(1.07)).add(0.37)).level(2.0).r;
          acc.addAssign(max(min(c, c2).sub(0.55), 0.0).mul(exp(s.mul(-0.09))).mul(exp(t.mul(-0.045))));
        });
      });
      const phase = pow(max(dot(dir, Tsun.negate()), 0.0), 5.0).mul(2.0).add(0.25);
      acc.assign(acc.div(14.0).mul(phase).mul(bed.uShafts));
    });
    return acc;
  });
  const shaftLight = (ro, p) => shaftMarch(ro, p, ign(screenCoordinate.xy));
  return { shaftLight };
}
