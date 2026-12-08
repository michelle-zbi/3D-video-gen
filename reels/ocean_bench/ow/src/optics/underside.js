import { If, vec3, clamp, dot, exp, max, min, mix, normalize, smoothstep, sqrt, cameraPosition } from 'three/tsl';

// Seen from below: Snell's window, the mirrored water column, foam and light shafts.
export function underside(fr) {
  const { u, bed, s, shaftLight, rp, F, Tup, V, col, dist, envRad, n2, sunRad, vWorld, white } = fr;
  // ---------------- seen from below (Snell's window) ----------------
  // Normals are flattened a little: from below, full-strength wave normals
  // shatter Snell's window into noise.
  const I = V.negate();
  // what the inside of the surface mirrors: the darker water column below
  const mirrored = u.uUwColor.mul(0.5);
  const cosI = max(dot(I.negate(), n2), 0.0).toVar();
  const sinT = sqrt(max(cosI.mul(cosI).oneMinus(), 0.0)).mul(1.333).toVar();
  If(sinT.greaterThanEqual(1.0), () => {
    col.assign(mirrored);
  }).Else(() => {
    // Fresnel for water-to-air, rising smoothly to 1 at the critical angle
    const cosT = sqrt(sinT.mul(sinT).oneMinus()).toVar();
    const rs = cosI.mul(1.333).sub(cosT).div(cosI.mul(1.333).add(cosT));
    const rp = cosI.sub(cosT.mul(1.333)).div(cosI.add(cosT.mul(1.333)));
    const F = clamp(rs.mul(rs).add(rp.mul(rp)).mul(0.5), 0.0, 1.0);
    // light through the window is attenuated on its way down to the eye
    const Td = normalize(Tup);
    const disc = smoothstep(s.uSunDisc.sub(0.00004), s.uSunDisc, dot(Td, s.uSunDir));
    const through = envRad.add(sunRad.mul(disc).mul(40.0)).mul(exp(bed.uAbsorb.negate().mul(min(dist, 30.0)).mul(0.5)));
    col.assign(mix(through, mirrored, F));
  });
  col.assign(mix(col, vec3(0.85).mul(u.uUwColor.mul(3.0).add(sunRad.mul(0.05))), white.mul(0.6)));
  col.assign(mix(col, u.uUwColor, exp(dist.negate().mul(u.uUwDensity)).oneMinus()));
  col.addAssign(u.uUwColor.mul(3.5).mul(shaftLight(cameraPosition, vWorld)));
}
