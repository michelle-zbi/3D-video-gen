import { atan, cos, sin, vec2, vec4, dot, length, max, mix, normalize, sign, smoothstep } from 'three/tsl';

// The boat wakes at the fragment (Wakes.js), unpacked, and the slick they leave.
export function wakeShading(fr) {
  const { u, wakeAt, d0, d1, d2, xz } = fr;
  // The turbulent wake of a boat (and the water round a splash) is a slick: the
  // turbulence and the bubbles' surfactant damp the short waves, so from a distance a
  // ship's track reads as a smooth, glassy band ("Kelvin wake slick"). Damp the shortest
  // cascade (waves under 6 m) and the sub-pixel roughness by the aeration.
  // Wakes.js packs the wake into one texture: r waves, gb (aeration + 0.05) x the wake's
  // direction as a doubled angle, a foam. Foam in the turbulent (aerated) wake of a ship
  // is drawn as streaks along it; elsewhere (splashes, breaking crests) as lace.
  // Unpacked here into wake = (waves, aeration, all foam, lace foam).
  const wk = wakeAt(xz).toVar();
  const wkLen = length(wk.gb).toVar();
  const wkD2 = wk.gb.div(max(wkLen, 1e-4));
  const wkAng = atan(wkD2.y, wkD2.x).mul(0.5);
  const wakeDir0 = vec2(cos(wkAng), sin(wkAng)).toVar();
  // where neighbouring cells disagree the filtered direction shrinks: fall back to the wind
  const windDir = u.uWindDrift.div(max(length(u.uWindDrift), 1e-3)).toVar();
  const wakeDir = normalize(mix(windDir.mul(sign(dot(windDir, wakeDir0).add(1e-4))), wakeDir0, smoothstep(0.025, 0.045, wkLen)).add(vec2(1e-4, 0.0))).toVar();
  const foamAll = max(wk.a, 0.0).toVar();
  const aer = max(wkLen.sub(0.05), 0.0).toVar();
  const shipFrac = smoothstep(0.04, 0.3, aer).toVar();
  const wake = vec4(wk.r, aer, foamAll, foamAll.mul(shipFrac.oneMinus())).toVar();
  const wakeLong = foamAll.mul(shipFrac).toVar();
  const slick = smoothstep(0.03, 0.45, wake.g).mul(0.7).toVar();
  d2.mulAssign(slick.oneMinus());
  const ds = d0.add(d1).add(d2);
  return { wk, wkLen, wkD2, wkAng, wakeDir0, windDir, wakeDir, foamAll, aer, shipFrac, wake, wakeLong, slick, ds };
}
