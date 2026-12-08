import * as THREE from 'three/webgpu';

// Camera white balance as chromatic adaptation (CAT02, von Kries in its LMS space) from
// the scene illuminant to D65 (the sRGB white), applied as diagonal gains in linear RGB like
// a camera's raw white balance (exact for the illuminant itself, and it commutes with the
// surfaces' reflectances). Degree of adaptation: CIECAM02's D for the adapting luminance
// La, times a factor for the illuminant's colour temperature (adaptation is less complete
// the further the light is from daylight, ~0.6 at 3800 K, ~0.35 at 3000 K: Zhai & Luo 2018), times the
// user's strength. Luminance is preserved.
const RGB2XYZ = [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]];
const CAT02 = [[0.7328, 0.4296, -0.1624], [-0.7036, 1.6975, 0.0061], [0.003, 0.0136, 0.9834]];
const mv = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const inv3 = (m) => {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A, -(b * i - c * h), b * f - c * e], [B, a * i - c * g, -(a * f - c * d)], [C, -(a * h - b * g), a * e - b * d]].map((r) => r.map((x) => x / det));
};
const XYZ2RGB = inv3(RGB2XYZ), CAT02i = inv3(CAT02);
export function whiteBalanceGains(illum, La, strength = 1) {
  const e = illum.map((v) => Math.max(v, 1e-9));
  const XYZ = mv(RGB2XYZ, e);
  const sum = XYZ[0] + XYZ[1] + XYZ[2], x = XYZ[0] / sum, y = XYZ[1] / sum;
  const n = (x - 0.332) / (0.1858 - y);
  const cct = 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33; // McCamy 1992
  const mired = 1e6 / Math.max(cct, 1000);
  // complete near daylight (6500 K, 153 mired), less so for warm or very blue light
  const dC = mired > 153 ? THREE.MathUtils.clamp(1 - ((mired - 153) / 247) * 0.9, 0.35, 1) : THREE.MathUtils.clamp(1 - ((153 - mired) / 70) * 0.4, 0.6, 1);
  const D = THREE.MathUtils.clamp((1 - (1 / 3.6) * Math.exp((-La - 42) / 92)) * dC * strength, 0, 1);
  const lmsW = mv(CAT02, XYZ);
  const lmsR = mv(CAT02, mv(RGB2XYZ, [XYZ[1], XYZ[1], XYZ[1]]));
  const adapted = mv(XYZ2RGB, mv(CAT02i, lmsW.map((v, i) => v * (D * (lmsR[i] / v) + 1 - D))));
  let gains = adapted.map((v, i) => Math.max(v, 1e-6) / e[i]);
  const Y0 = XYZ[1], Y1 = mv(RGB2XYZ, e.map((v, i) => v * gains[i]))[1];
  gains = gains.map((g) => (g * Y0) / Y1);
  return { gains, cct, D };
}
