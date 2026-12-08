// Plain-JS optics shared by the shaders' setup code and the physics checks
// (harness/physics), which import this file directly.

export const WATER_IOR = 1.333;

// Unpolarised Fresnel reflectance of water seen from air (Born & Wolf), exact.
export function fresnelWater(cosI, n = WATER_IOR) {
  const c = Math.min(Math.max(cosI, 0), 1);
  const cosT = Math.sqrt(Math.max(1 - (1 - c * c) / (n * n), 0));
  const rs = (c - n * cosT) / (c + n * cosT), rp = (n * c - cosT) / (n * c + cosT);
  return 0.5 * (rs * rs + rp * rp);
}
