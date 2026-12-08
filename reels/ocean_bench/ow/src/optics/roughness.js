import { vec2, vec3, abs, clamp, cross, dot, max, mix, normalize, reflect, refract, sqrt, pmremTexture } from 'three/tsl';

// The surface's unresolved roughness, its mirror and refraction directions, and the sky's
// environment map looked up with them.
export function surfaceRoughness(fr) {
  const { u, sim, sky, s, envRef, N, V, d1, d2, f1, f2, slick } = fr;
  const col = vec3(0).toVar();

  // sun glitter: GGX with alpha^2 ~ mean-square slope. The slope variance the mips have
  // averaged away at this pixel (foam alpha holds the mipmapped s^2, OceanSimulation.js;
  // minus the squared mipmapped mean slope from the derivatives) widens the highlight
  // into a sheen instead of aliasing into glitter noise.
  // (the 1600 m cascade's share is small, and the surface shader is at the 16-texture
  // limit, so its foam texture isn't sampled)
  const lostVar = max(f1.a.sub(dot(d1.xy, d1.xy)), 0.0).add(max(f2.a.sub(dot(d2.xy, d2.xy)), 0.0)).mul(slick.oneMinus()).toVar();
  // its share along x (foam g holds E[(dH/dx)^2]): a view at a grazing angle averages
  // the slopes mostly along the view, so the lobe widens that way
  const lostX = clamp(max(f1.g.sub(d1.x.mul(d1.x)), 0.0).add(max(f2.g.sub(d2.x.mul(d2.x)), 0.0)).mul(slick.oneMinus()), 0.0, lostVar).toVar();
  // Roughness from the slopes the surface has but this pixel doesn't resolve: below the
  // simulation (sub-grid: the spectrum's tail beyond the shortest cascade,
  // OceanSimulation.subgridSlopes) and averaged away by the mips over this pixel's
  // footprint (lostVar: LEAN-style, so distant waves widen the lobe instead of
  // shimmering), plus the sun's angular radius. Per axis, Beckmann alpha^2 = 2 sigma^2
  // (upwind and crosswind for the sub-grid part; the rest split evenly).
  const sunR = s.uSunDisc.clamp(-1.0, 1.0).acos();
  // (minus the wind ripples' band where the surface draws them, surface/ripples.js)
  const sub = max(sim.u.subgrid.sub(sim.u.rippleVar.mul(fr.rippleRes)), sim.u.subgrid.mul(0.1)).mul(slick.oneMinus());
  // mip-lost variance turned into the wind's frame (cross terms neglected)
  const wd2 = normalize(sim.u.wind.add(vec2(1e-4, 0.0)));
  const cx = wd2.x.mul(wd2.x), cz = wd2.y.mul(wd2.y);
  const lostZ = lostVar.sub(lostX);
  const lostU = lostX.mul(cx).add(lostZ.mul(cz)), lostC = lostX.mul(cz).add(lostZ.mul(cx));
  const sun2 = sunR.mul(sunR);
  const au = sqrt(sub.x.add(lostU).mul(2.0).add(sun2)).toVar(), ac = sqrt(sub.y.add(lostC).mul(2.0).add(sun2)).toVar();
  const a = sqrt(au.mul(ac)).toVar();
  const wv = normalize(vec3(sim.u.wind.x, 0.0, sim.u.wind.y).add(vec3(1e-4, 0.0, 0.0)));
  const Tw = normalize(wv.sub(N.mul(dot(wv, N)))), Bw = cross(N, Tw);
  const R0 = reflect(V.negate(), N).toVar();
  const R = vec3(R0.x, abs(R0.y), R0.z).toVar();
  // From below, the sky through Snell's window: the refracted ray up (normals flattened
  // a little: full-strength wave normals shatter the window into noise).
  const n2 = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.35)).negate().toVar();
  const Tup = refract(V.negate(), n2, 1.333).toVar();
  // The sky and clouds the surface shows, one lookup for both views: the sky's
  // environment map (Sky.buildEnvironment, GGX-prefiltered PMREM), from above in the
  // mirror direction at the same roughness as the sun glint (reflections blur exactly
  // as much as the slopes this pixel doesn't resolve), from below along the window.
  const above = u.uUnder.lessThan(0.5);
  const envNode = pmremTexture(sky.env, above.select(R, normalize(Tup.add(vec3(0.0, 1e-4, 0.0)))),
    above.select(sqrt(sqrt(max(au.mul(ac).sub(sunR.mul(sunR)), 1e-6))), 0.08));
  envRef.nodes.push(envNode);
  const envRad = envNode.rgb.toVar();
  return { col, lostVar, lostX, sunR, sub, wd2, cx, cz, lostZ, lostU, lostC, sun2, au, ac, a, wv, Tw, Bw, R0, R, n2, Tup, above, envNode, envRad };
}
