import { exp, length, mix, normalize, smoothstep, cameraPosition } from 'three/tsl';

// The view, the sun and the sky light at a surface point.
export function surfaceLighting(fr) {
  const { u, s, skyN, vWorld } = fr;
  const toCam = cameraPosition.sub(vWorld);
  const dist = length(toCam).toVar();
  const V = toCam.div(dist).toVar();
  const L = normalize(s.uSunDir).toVar();
  const sunUp = smoothstep(-0.05, 0.15, L.y).toVar();
  // sunlight is dimmed by the sea fog between here and the sun
  const sunRad = s.uSunColor.mul(s.uSunIntensity).mul(exp(skyN.seaFogDepthInf(vWorld, L).negate())).mul(skyN.sunVisibility(vWorld)).toVar();
  // sky light: the zenith and horizon radiance the sky computes for the scene (Sky.js),
  // not per-pixel LUT lookups (the surface shader is at the 16-texture limit)
  // (plus a lightning flash's light: illuminance E from all round is radiance E / pi)
  const flashAmb = s.uFlashCol.mul(s.uFlashE.mul(1 / Math.PI)).toVar();
  const amb = mix(s.uZenith.mul(0.55).add(s.uHorizon.mul(0.45)).add(flashAmb), u.uSkyOverride.rgb, u.uSkyOverride.w).toVar();
  return { toCam, dist, V, L, sunUp, sunRad, flashAmb, amb };
}
