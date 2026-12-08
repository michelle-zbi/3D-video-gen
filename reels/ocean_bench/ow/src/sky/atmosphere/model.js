// Physically based sky: Hillaire's atmosphere (2020) plus volumetric cumulus.
//
// Atmosphere: S. Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering
// Technique", EGSR 2020. Three small look-up tables, rendered with full-screen passes (so
// the same code runs on WebGPU and on the WebGL 2 fallback):
//   * transmittance (256 x 64): optical depth from a point to the top of the atmosphere,
//     parametrised as in Bruneton & Neyret 2008;
//   * multiple scattering (32 x 32): Hillaire's isotropic-transfer approximation of all
//     scattering orders above the first, per altitude and sun zenith angle;
//   * sky view (192 x 108): single + multiple scattering seen from the viewer, per view
//     zenith angle and azimuth relative to the sun, with the horizon-weighted latitude
//     mapping from the paper. Rebuilt when the sun moves.
// Rayleigh and Mie coefficients, scale heights and the ozone layer are the paper's Earth
// values; `haze` scales the Mie (aerosol) density, which sets how milky the horizon is.
//
// Clouds: a cumulus layer ray-marched through two tiling noise volumes, after Schneider
// & Vos, "The Real-time Volumetric Cloudscapes of Horizon Zero Dawn" (SIGGRAPH 2015) and
// Hillaire, "Physically Based Sky, Atmosphere and Cloud Rendering in Frostbite" (2016):
// a Perlin-Worley base shape cut by a coverage map and a cumulus height profile, eroded
// by Worley detail; lit by the sun through the cloud (a few light-march samples, Beer's
// law with the "powder" term), a dual-lobe Henyey-Greenstein phase function and
// Wrenninge's multiple-scattering octaves (Oz: The Great and Volumetric, 2013), plus sky
// light from above. The sun reaching the clouds is reddened by the atmosphere's own
// transmittance, so sunset clouds glow without any preset colour.
//
// Distances: km in the atmosphere code, metres in the cloud code (as the rest of the app).
//
// This module: the atmosphere's model (its media and their phase functions) and the
// transmittance on the CPU. The LUTs: luts.js; sampling them: sample.js; the clouds:
// ../clouds/noise.js and ../clouds/march.js.
import { float, vec2, vec3, abs, dot, exp, max, pow, sqrt } from 'three/tsl';

export const PI = Math.PI;
export const RG = 6360; // ground radius (km)
export const RT = 6460; // top of the atmosphere (km)
export const H_RT = Math.sqrt(RT * RT - RG * RG);
export const RAY_S = [5.802e-3, 13.558e-3, 33.1e-3]; // Rayleigh scattering (1/km), H = 8 km
// Aerosol (Mie): Hillaire's scattering/extinction per unit density (single-scattering
// albedo 0.9), scaled by `haze` (from turbidity, Sky.js). Scale height and asymmetry are
// set from validation against a Monte Carlo reference and the CIE clear sky (see the
// report in the commit): H = 1.5 km (marine boundary layer plus free-tropospheric
// aerosol, 1-2 km) and g = 0.75 (OPAC maritime/continental aerosol at 550 nm, 0.7-0.78;
// Hillaire's 0.8 over-concentrates the light around the sun and darkens the zenith).
export const MIE_H = 1.5;
export const MIE_S = 3.996e-3, MIE_E = 4.44e-3; // Mie scattering / extinction (1/km) per unit density
const OZONE = [0.65e-3, 1.881e-3, 0.085e-3]; // ozone absorption (1/km), tent at 25 km
export const MIE_G = 0.75;
export const LUM = vec3(0.2126, 0.7152, 0.0722);

// ---------------------------------------------------------------------------------------
// Atmosphere maths (pure node helpers; `haze` scales the Mie density)

export const medium = (h, haze) => {
  const rayD = exp(h.div(-8.0));
  const mieD = exp(h.div(-MIE_H)).mul(haze);
  const ozD = max(float(1).sub(abs(h.sub(25.0)).div(15.0)), 0.0);
  const rayS = vec3(...RAY_S).mul(rayD);
  const mieS = float(MIE_S).mul(mieD);
  const ext = rayS.add(float(MIE_E).mul(mieD)).add(vec3(...OZONE).mul(ozD));
  return { rayS, mieS, scat: rayS.add(mieS), ext };
};

// distance along the ray to the sphere of radius R (first hit in front), -1 if none
export const raySphere = (ro, rd, R) => {
  const b = dot(ro, rd);
  const c = dot(ro, ro).sub(R * R);
  const disc = b.mul(b).sub(c);
  const s = sqrt(max(disc, 0.0));
  const t0 = b.negate().sub(s), t1 = b.negate().add(s);
  return disc.lessThan(0.0).select(float(-1), t0.greaterThan(0.0).select(t0, t1.greaterThan(0.0).select(t1, float(-1))));
};

export const rayleighPhase = (c) => float(3 / (16 * PI)).mul(c.mul(c).add(1.0));
// Cornette-Shanks
export const miePhase = (c) => {
  const g2 = MIE_G * MIE_G;
  const k = 3 / (8 * PI) * (1 - g2) / (2 + g2);
  return float(k).mul(c.mul(c).add(1.0)).div(pow(float(1 + g2).sub(c.mul(2 * MIE_G)), 1.5));
};

// transmittance LUT parametrisation (Bruneton)
export const transmittanceUV = (r, mu) => {
  const rho = sqrt(max(r.mul(r).sub(RG * RG), 0.0));
  const disc = r.mul(r).mul(mu.mul(mu).sub(1.0)).add(RT * RT);
  const d = max(r.negate().mul(mu).add(sqrt(max(disc, 0.0))), 0.0);
  const dMin = float(RT).sub(r), dMax = rho.add(H_RT);
  return vec2(d.sub(dMin).div(dMax.sub(dMin)), rho.div(H_RT));
};

// CPU transmittance from sea level toward a sun elevation (the colour and strength of
// direct sunlight at the ground). Same model as the LUT, coarse integration.
export function cpuTransmittance(sinElev, haze = 1, heightKm = 0) {
  const r0 = RG + heightKm;
  if (sinElev < -Math.sqrt(1 - (RG / r0) ** 2) - 0.004) return [0, 0, 0];
  const mu = sinElev;
  const out = [0, 0, 0];
  const b = r0 * mu, c = r0 * r0 - RT * RT;
  const tMax = -b + Math.sqrt(Math.max(b * b - c, 0));
  const N = 200;
  const od = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N * tMax;
    const x = Math.sqrt(1 - mu * mu) * t, y = r0 + mu * t;
    const h = Math.hypot(x, y) - RG;
    const rd = Math.exp(-h / 8), md = Math.exp(-h / MIE_H) * haze, oz = Math.max(0, 1 - Math.abs(h - 25) / 15);
    for (let k = 0; k < 3; k++) od[k] += (RAY_S[k] * rd + MIE_E * md + OZONE[k] * oz) * tMax / N;
  }
  for (let k = 0; k < 3; k++) out[k] = Math.exp(-od[k]);
  return out;
}
