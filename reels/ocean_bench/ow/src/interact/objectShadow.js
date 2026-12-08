import { If, float, step, vec2, vec3, vec4, min, mix, refract, smoothstep } from 'three/tsl';

export function objectShadow(fr) {
  const { u, shadowTex, L } = fr;
  // Boats and floating objects shade the bed: follow the refracted sun ray from the
  // bed point up to the surface, then look up the objects' footprint toward the sun.
  const objShade = (hit, bd) => {
    const sunShade = float(1).toVar();
    If(u.uShadowOn.greaterThan(0.5), () => {
      const Ts = refract(L.negate(), vec3(0.0, 1.0, 0.0), 1.0 / 1.333).toVar();
      const S = hit.sub(Ts.mul(hit.y.div(min(Ts.y, -0.05))));
      const sc = u.uShadowVP.mul(vec4(S.x, 0.0, S.z, 1.0)).toVar();
      const suv = vec2(sc.x.mul(0.5).add(0.5), sc.y.mul(-0.5).add(0.5)).toVar();
      const inside = step(0.0, min(min(suv.x, suv.y), min(suv.x.oneMinus(), suv.y.oneMinus())));
      // (softened with depth: the sun is a disc and the water scatters)
      sunShade.assign(float(1).sub(shadowTex.sample(suv).a.mul(inside).mul(mix(0.85, 0.5, smoothstep(2.0, 15.0, bd)))));
    });
    return sunShade;
  };
  return { objShade };
}
