import { If, float, step, vec2, vec3, vec4, dot, length, max, min, mix, normalize, smoothstep, sqrt } from 'three/tsl';
import { beckmannAniso, fresnelWater, smithVis } from '../optics/brdf.js';
import { glitter } from './glitter.js';

// Seen from above: the sky and the objects mirrored in the surface, and the sun's glitter.
export function reflectionAndGlint(fr) {
  const { u, s, skyN, reflTex, Bw, L, N, R, Tw, V, a, ac, au, dist, envRad, gxz, sunRad, sunUp, vWorld, xz } = fr;
  const NoV = max(dot(N, V), 1e-4).toVar();
  const F = fresnelWater(NoV);

  // (the environment map is refreshed a face a frame: a lightning flash's glow on the
  // cloud base is added here directly)
  const flashR = skyN.flashGlow(vWorld, R, false).mul(max(s.uCloudCover, s.uOvercast));
  const refl = mix(skyN.seaFogSky(envRad.add(flashR), vWorld, R), u.uSkyOverride.rgb, u.uSkyOverride.w).toVar();
  // boats and floating objects mirrored in the surface: looked up where the flat sea
  // point lands in the mirrored camera's image, shifted by the waves' slope
  If(u.uReflOn.greaterThan(0.5), () => {
    const clip = u.uReflVP.mul(vec4(vWorld.x, 0.0, vWorld.z, 1.0)).toVar();
    const ndc = clip.xy.div(clip.w);
    const ruv = vec2(ndc.x.mul(0.5).add(0.5), ndc.y.mul(-0.5).add(0.5)).add(N.xz.mul(vec2(0.07, -0.07))).toVar();
    const e = min(ruv, ruv.oneMinus());
    const o = reflTex.sample(ruv).toVar();
    refl.assign(mix(refl, o.rgb, o.a.mul(smoothstep(0.0, 0.03, min(e.x, e.y))).mul(step(0.0, clip.w))));
  });


  const H = normalize(L.add(V));
  const NoL = max(dot(N, L), 0.0).toVar();
  const NoH = max(dot(N, H), 0.0);
  const Fs = fresnelWater(dot(H, V));
  const auG = sqrt(au.mul(au).add(u.uGlitterWiden)), acG = sqrt(ac.mul(ac).add(u.uGlitterWiden));
  const Dsun = beckmannAniso(dot(H, Tw), dot(H, Bw), NoH, auG, acG).toVar();
  const spec = sunRad.mul(Dsun).mul(smithVis(NoV, NoL, a)).mul(Fs).mul(NoL).mul(sunUp).toVar();
  // (the glitter: sparkles instead of a smooth sheen where the facets are few; not
  // right under the camera, where the waves themselves are resolved)
  If(dot(spec, vec3(1.0)).greaterThan(0.02).and(u.uGlint.greaterThan(0.0)), () => {
    const foot = max(length(gxz.x), length(gxz.y));
    const gm = glitter(xz, foot, Dsun, NoH, max(dot(V, H), 0.0), u.uTime);
    spec.mulAssign(mix(1.0, gm, u.uGlint.mul(smoothstep(1.0, 6.0, dist))));
  });
  return { NoV, F, flashR, refl, H, NoL, NoH, Fs, auG, acG, Dsun, spec };
}

// Seen from above: the water body, the reflection and the glitter together.
export function composeAbove(fr) {
  const { u, W, F, body, col, dist, refl, spec, vth } = fr;
  // body is water-leaving radiance (transmission through the surface included)
  // ('waves' mode: the thin wash is churned and aerated, so it mirrors only a dim,
  // broken sky; and at the waterline the film vanishes into the sand, no mirror or
  // glint seam where the mesh cuts it)
  const reflW = W ? mix(0.45, 1.0, smoothstep(0.08, 0.8, vth)) : float(1);
  const filmW = W ? smoothstep(0.0, dist.mul(5e-4).add(0.12), vth) : float(1);
  col.assign(body.add(refl.mul(F).mul(reflW).mul(u.uNoReflection.oneMinus()).add(spec).mul(filmW)));
  return { reflW, filmW };
}
