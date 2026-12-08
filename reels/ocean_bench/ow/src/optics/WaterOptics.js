// Water optics from inherent optical properties (IOPs).
//
// The colour of the water body, how light fades with depth, and how much of the seabed
// shows through all follow from two numbers per wavelength: the absorption a(λ) and the
// backscattering bb(λ) of the water and what is in it. They are built here from
//   * pure sea water: absorption, Pope & Fry (1997), 400-700 nm; scattering, Zhang, Hu &
//     He (2009) at T = 20 °C, S = 35 PSU (half of it backwards, b_b = b/2);
//   * particles covarying with phytoplankton (Case 1): a_p = A(λ) Chl^E(λ) (Bricaud et
//     al. 1998; their particulate fit, pigments plus detritus), particulate
//     backscatter b_bp = 0.416 Chl^0.766 [0.002 + 0.01 (0.5 - 0.25 log10 Chl)(λ/550)^ν]
//     (Morel & Maritorena 2001, after Loisel & Morel 1998);
//   * CDOM: a_g(440) exp(-S (λ - 440)), S ~ 0.014 /nm open ocean, ~0.017-0.018 coastal;
//   * suspended sediment (non-algal particles): a_nap(443) exp(-0.011 (λ - 443)) (Babin
//     et al. 2003) and b_bp,nap(550) (550/λ)^η.
// From them, Lee et al.'s semi-analytic model (1998, 1999):
//   u = bb / (a + bb)
//   deep water, below the surface:  r_dp = (0.084 + 0.17 u) u
//   shallow:  r = r_dp (1 - exp(-(Dd + DuC) κ H)) + ρ/π exp(-(Dd + DuB) κ H),  κ = a + bb
//             Dd = 1 / cos θw (sun, in water), DuC = 1.03 √(1 + 2.4u) / cos θv,w,
//             DuB = 1.04 √(1 + 5.4u) / cos θv,w (view, in water)
//   above the surface:  R_rs = 0.52 r / (1 - 1.7 r)   [1/sr]
// and the water-leaving radiance L_w = R_rs E_d. With E_d in lux and the sky in cd/m²
// (the physical-sky branch's pre-exposed units) L_w comes out in cd/m², pre-exposed too;
// with the older relative units it stays consistent with them.
//
// Spectral sampling: six 50 nm bands (400-700 nm) carried as two vec3s on the GPU and
// turned into linear sRGB with the CIE 1931 observer (Wyman, Sloan & Shirley 2013 fit)
// under a D65-like (6504 K) illuminant, normalised so a flat spectrum is grey. The seabed
// albedo comes in as linear RGB from the shader and is spread over the bands.

import * as THREE from 'three/webgpu';
import { float, vec3, uniform, exp, sqrt, max, min, mix, clamp } from 'three/tsl';

// ---------------------------------------------------------------------------------------
// Data

// Pope & Fry (1997) pure water absorption (1/m), 400-700 nm every 5 nm.
const AW = [0.00663, 0.0053, 0.00473, 0.00444, 0.00454, 0.00478, 0.00495, 0.0053, 0.00635, 0.00751, 0.00922, 0.00962, 0.00979, 0.01011, 0.0106, 0.0114, 0.0127, 0.0136, 0.015, 0.0173, 0.0204, 0.0256, 0.0325, 0.0396, 0.0409, 0.0417, 0.0434, 0.0452, 0.0474, 0.0511, 0.0565, 0.0596, 0.0619, 0.0642, 0.0695, 0.0772, 0.0896, 0.11, 0.1351, 0.1672, 0.2224, 0.2577, 0.2644, 0.2678, 0.2755, 0.2834, 0.2916, 0.3012, 0.3108, 0.325, 0.34, 0.371, 0.41, 0.429, 0.439, 0.448, 0.465, 0.486, 0.516, 0.559, 0.624];
// Bricaud et al. (1998) a_p = A Chl^E (1/m), 400-700 nm every 10 nm (Ocean Optics Web Book
// file AEmidUVabs, as used by HydroLight's Case 1 model; A(440) = 0.052, E(440) = 0.635).
const BA = [0.0433, 0.0467, 0.0495, 0.0513, 0.052, 0.0479, 0.0446, 0.0415, 0.0377, 0.0341, 0.0288, 0.0232, 0.0189, 0.016, 0.0137, 0.0118, 0.01, 0.009, 0.0088, 0.0089, 0.0085, 0.0085, 0.009, 0.0093, 0.0097, 0.0103, 0.0133, 0.0199, 0.0183, 0.0087, 0.0039];
const BE = [0.7026, 0.6882, 0.6712, 0.6543, 0.635, 0.6151, 0.6124, 0.6129, 0.6065, 0.62, 0.6557, 0.706, 0.7551, 0.792, 0.8218, 0.8385, 0.8413, 0.8364, 0.8276, 0.8117, 0.8049, 0.8248, 0.8438, 0.8455, 0.8374, 0.8142, 0.823, 0.8177, 0.8352, 0.9314, 1.0132];

const lerpTable = (tab, l0, step, l) => {
  const x = Math.min(Math.max((l - l0) / step, 0), tab.length - 1);
  const i = Math.min(Math.floor(x), tab.length - 2), f = x - i;
  return tab[i] * (1 - f) + tab[i + 1] * f;
};
export const aWater = (l) => lerpTable(AW, 400, 5, l);
const bricaudA = (l) => lerpTable(BA, 400, 10, l);
const bricaudE = (l) => lerpTable(BE, 400, 10, l);

// Zhang, Hu & He (2009) total scattering of pure sea water (1/m); T in °C, S in PSU.
// (Port of their betasw_ZHH2009.m: density and concentration fluctuations, Quan & Fry
// refractive index, UNESCO density, Millero compressibility.)
export function bSeawater(lnm, T = 20, S = 35) {
  const delta = 0.039, Tk = T + 273.15, Na = 6.0221417930e23, Kbz = 1.3806503e-23, M0 = 18e-3;
  const lum = lnm / 1000;
  const nAir = 1 + (5792105 / (238.0185 - 1 / lum ** 2) + 167917 / (57.362 - 1 / lum ** 2)) * 1e-8;
  const nRel = 1.31405 + (1.779e-4 - 1.05e-6 * T + 1.6e-8 * T * T) * S - 2.02e-6 * T * T + (15.868 + 0.01155 * S - 0.00423 * T) / lnm - 4382 / lnm ** 2 + 1.1455e6 / lnm ** 3;
  const nsw = nRel * nAir;
  const dnds = (1.779e-4 - 1.05e-6 * T + 1.6e-8 * T * T + 0.01155 / lnm) * nAir;
  const kw = 19652.21 + 148.4206 * T - 2.327105 * T ** 2 + 1.360477e-2 * T ** 3 - 5.155288e-5 * T ** 4;
  const a0 = 54.6746 - 0.603459 * T + 1.09987e-2 * T ** 2 - 6.167e-5 * T ** 3;
  const b0 = 7.944e-2 + 1.6483e-2 * T - 5.3009e-4 * T ** 2;
  const betaT = (1 / (kw + a0 * S + b0 * S ** 1.5)) * 1e-5;
  const rhoW = 999.842594 + 6.793952e-2 * T - 9.09529e-3 * T ** 2 + 1.001685e-4 * T ** 3 - 1.120083e-6 * T ** 4 + 6.536332e-9 * T ** 5;
  const rho = rhoW + (8.24493e-1 - 4.0899e-3 * T + 7.6438e-5 * T ** 2 - 8.2467e-7 * T ** 3 + 5.3875e-9 * T ** 4) * S
    + (-5.72466e-3 + 1.0227e-4 * T - 1.6546e-6 * T ** 2) * S ** 1.5 + 4.8314e-4 * S * S;
  const dlna = (-5.58651e-4 + 2.40452e-7 * T - 3.12165e-9 * T ** 2 + 2.40808e-11 * T ** 3)
    + 1.5 * (1.79613e-5 - 9.9422e-8 * T + 2.08919e-9 * T ** 2 - 1.39872e-11 * T ** 3) * Math.sqrt(S)
    + 2 * (-2.31065e-6 - 1.37674e-9 * T - 1.93316e-11 * T ** 2) * S;
  const n2 = nsw * nsw;
  const pmh = (n2 - 1) * (1 + (2 / 3) * (n2 + 2) * (nsw / 3 - 1 / (3 * nsw)) ** 2);
  const lm = lnm * 1e-9, cab = (6 + 6 * delta) / (6 - 7 * delta);
  const bdf = (Math.PI ** 2 / 2) * lm ** -4 * Kbz * Tk * betaT * pmh ** 2 * cab;
  const flu = (S * M0 * dnds ** 2) / rho / -dlna / Na;
  const bcf = 2 * Math.PI ** 2 * lm ** -4 * n2 * flu * cab;
  return ((8 * Math.PI) / 3) * (bdf + bcf) * ((2 + delta) / (1 + delta));
}

// Seabed albedo spectra (400-700 nm every 50 nm). Representative values for bright
// carbonate sand and darker quartz sand, in the range of measured reef and coastal bottom
// reflectances (e.g. Hochberg et al. 2003); used for validation and as the default bottom.
export const SAND = {
  carbonate: [0.24, 0.29, 0.33, 0.36, 0.39, 0.41, 0.42],
  quartz: [0.15, 0.19, 0.23, 0.27, 0.3, 0.32, 0.33],
};
export const sandAlbedo = (l, kind = 'carbonate') => lerpTable(SAND[kind], 400, 50, l);

// ---------------------------------------------------------------------------------------
// Water types. chl: chlorophyll a (mg/m^3); cdom: a_g(440) (1/m) and its slope S (1/nm);
// nap: non-algal particle absorption at 443 nm (1/m) and backscatter at 550 nm (1/m) with
// spectral exponent eta. Values follow the usual optical classes: oligotrophic gyres
// Chl ~0.03-0.1, open ocean ~0.1-0.3, mesotrophic/upwelling ~1, coastal 1-5 with
// CDOM and sediment; carbonate lagoons are clear but rich in bright, backscattering silt.
export const WATER_TYPES = {
  'pure sea water': { chl: 0, cdom: 0, cdomSlope: 0.014, napA: 0, napBb: 0, napEta: 1 },
  'clear oceanic': { chl: 0.05, cdom: 0.008, cdomSlope: 0.014, napA: 0, napBb: 0, napEta: 1 },
  'open ocean': { chl: 0.2, cdom: 0.02, cdomSlope: 0.014, napA: 0.002, napBb: 0, napEta: 1 },
  mesotrophic: { chl: 1, cdom: 0.05, cdomSlope: 0.015, napA: 0.005, napBb: 0.001, napEta: 1 },
  coastal: { chl: 2, cdom: 0.2, cdomSlope: 0.017, napA: 0.05, napBb: 0.01, napEta: 0.8 },
  'turbid coastal': { chl: 4, cdom: 0.5, cdomSlope: 0.018, napA: 0.3, napBb: 0.06, napEta: 0.6 },
  'tropical lagoon': { chl: 0.15, cdom: 0.02, cdomSlope: 0.015, napA: 0.005, napBb: 0.006, napEta: 1 },
  'turbid lagoon': { chl: 1, cdom: 0.1, cdomSlope: 0.016, napA: 0.08, napBb: 0.03, napEta: 0.7 },
};

// a, bb (1/m) at wavelength l (nm) for a water description (a WATER_TYPES entry, or a
// name, with optional overrides).
export function resolveWater(w) {
  if (typeof w === 'string') return { ...WATER_TYPES[w] };
  const base = w?.type ? WATER_TYPES[w.type] : WATER_TYPES['clear oceanic'];
  return { ...base, ...w };
}
export function iop(w, l) {
  const chl = Math.max(w.chl ?? 0, 0);
  const aph = chl > 0 ? bricaudA(l) * chl ** bricaudE(l) : 0;
  const ag = (w.cdom ?? 0) * Math.exp(-(w.cdomSlope ?? 0.014) * (l - 440));
  const anap = (w.napA ?? 0) * Math.exp(-0.011 * (l - 443));
  let bbp = 0;
  if (chl > 0) {
    const lc = Math.log10(chl);
    const nu = chl < 2 ? 0.5 * (lc - 0.3) : 0;
    bbp = 0.416 * chl ** 0.766 * (0.002 + 0.01 * (0.5 - 0.25 * lc) * (l / 550) ** nu);
  }
  const bbnap = (w.napBb ?? 0) * (550 / l) ** (w.napEta ?? 1);
  const a = aWater(l) + aph + ag + anap;
  const bb = 0.5 * bSeawater(l) + bbp + bbnap;
  return { a, bb, aw: aWater(l), aph, ag, anap, bbw: 0.5 * bSeawater(l), bbp: bbp + bbnap };
}

// Lee et al. (1998/1999) reflectance; mu: cos of the sun's in-water zenith, muV: cos of
// the in-water view angle; H: depth (m, Infinity for deep), rho: bottom albedo.
export function leeRrs(a, bb, { mu = 1, muV = 1, H = Infinity, rho = 0 } = {}) {
  const k = a + bb, u = bb / k;
  const rdp = (0.084 + 0.17 * u) * u;
  let r = rdp;
  if (Number.isFinite(H)) {
    const Dd = 1 / mu, DuC = (1.03 * Math.sqrt(1 + 2.4 * u)) / muV, DuB = (1.04 * Math.sqrt(1 + 5.4 * u)) / muV;
    r = rdp * (1 - Math.exp(-(Dd + DuC) * k * H)) + (rho / Math.PI) * Math.exp(-(Dd + DuB) * k * H);
  }
  return { u, rdp, r, Rrs: (0.52 * r) / (1 - 1.7 * r) };
}

// Diffuse attenuation of downwelling irradiance (1/m), Lee, Du & Arnone (2005):
// Kd = (1 + 0.005 θs) a + 4.18 (1 - 0.52 exp(-10.8 a)) bb, θs the sun's zenith in air (deg).
export const kdLee2005 = (a, bb, sunZenithDeg = 30) => (1 + 0.005 * sunZenithDeg) * a + 4.18 * (1 - 0.52 * Math.exp(-10.8 * a)) * bb;

// In-water cosine of a direction whose cosine above the surface is c (Snell, n = 1.34).
export const inWaterCos = (c) => Math.sqrt(1 - (1 - Math.min(c * c, 1)) / (1.34 * 1.34));

// ---------------------------------------------------------------------------------------
// Colour: CIE 1931 2° observer (multi-lobe Gaussian fit, Wyman, Sloan & Shirley 2013,
// JCGT 2(2)) -> XYZ -> linear sRGB (IEC 61966-2-1), illuminant ~D65 (Planck, 6504 K).
const g = (l, mu, s1, s2) => Math.exp(-0.5 * ((l - mu) / (l < mu ? s1 : s2)) ** 2);
export const cmf = (l) => [
  1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2),
  0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1),
  1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8),
];
const XYZ2RGB = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]];
const planck = (l, T = 6504) => { const x = l * 1e-9; return 1 / (x ** 5 * (Math.exp(1.4388e-2 / (x * T)) - 1)); };
export const rgbBar = (l) => { const c = cmf(l); return XYZ2RGB.map((r) => r[0] * c[0] + r[1] * c[1] + r[2] * c[2]); };

// Linear sRGB of a reflectance-like spectrum f(l) (400-700 nm), normalised so f = 1 -> (1,1,1).
export function spectrumToRGB(f, step = 5) {
  const acc = [0, 0, 0], white = [0, 0, 0];
  for (let l = 400; l <= 700; l += step) {
    const s = planck(l), rb = rgbBar(l), v = f(l);
    for (let c = 0; c < 3; c++) { acc[c] += s * rb[c] * v; white[c] += s * rb[c]; }
  }
  return acc.map((v, c) => v / white[c]);
}

// The six bands and the 3 x 6 band -> RGB matrix (columns: a band's share of R, G, B).
export const BANDS = [425, 475, 525, 575, 625, 675];
export const BAND_RGB = (() => {
  const white = [0, 0, 0], M = BANDS.map(() => [0, 0, 0]);
  for (let l = 400; l <= 700; l += 1) {
    const b = Math.min(5, Math.floor((l - 400) / 50)), s = planck(l), rb = rgbBar(l);
    for (let c = 0; c < 3; c++) { M[b][c] += s * rb[c]; white[c] += s * rb[c]; }
  }
  return M.map((col) => col.map((v, c) => v / white[c]));
})();
export const bandsToRGB = (x) => [0, 1, 2].map((c) => x.reduce((s, v, b) => s + v * BAND_RGB[b][c], 0));

// Band means of a and bb (5 nm sampling inside each 50 nm band).
export function bandIOPs(w) {
  return BANDS.map((lc) => {
    let a = 0, bb = 0, n = 0;
    for (let l = lc - 22.5; l <= lc + 22.5; l += 5) { const q = iop(w, l); a += q.a; bb += q.bb; n++; }
    return { a: a / n, bb: bb / n };
  });
}

// ---------------------------------------------------------------------------------------
// GPU side: the hooks Ocean.js calls.
export class WaterOptics {
  constructor() {
    this.u = {
      aA: uniform(new THREE.Vector3()), aB: uniform(new THREE.Vector3()),
      bbA: uniform(new THREE.Vector3()), bbB: uniform(new THREE.Vector3()),
      MA: uniform(new THREE.Matrix3()), MB: uniform(new THREE.Matrix3()),
      scatterRGB: uniform(new THREE.Color()),   // single-scattering colour u = bb/(a+bb), RGB
    };
    const M = BAND_RGB;
    // RGB = MA (bands 0-2) + MB (bands 3-5); Matrix3.set takes rows
    this.u.MA.value.set(M[0][0], M[1][0], M[2][0], M[0][1], M[1][1], M[2][1], M[0][2], M[1][2], M[2][2]);
    this.u.MB.value.set(M[3][0], M[4][0], M[5][0], M[3][1], M[4][1], M[5][1], M[3][2], M[4][2], M[5][2]);
    this.set('clear oceanic');
  }

  // water: a WATER_TYPES name, or { type, chl, cdom, cdomSlope, napA, napBb, napEta }.
  set(water) {
    const w = resolveWater(water);
    this.water = w;
    const b = bandIOPs(w);
    this.bands = b;
    this.u.aA.value.set(b[0].a, b[1].a, b[2].a);
    this.u.aB.value.set(b[3].a, b[4].a, b[5].a);
    this.u.bbA.value.set(b[0].bb, b[1].bb, b[2].bb);
    this.u.bbB.value.set(b[3].bb, b[4].bb, b[5].bb);
    this.u.scatterRGB.value.setRGB(...bandsToRGB(b.map((q) => q.bb / (q.a + q.bb))).map((v) => Math.max(v, 0)));
    return this;
  }

  // CPU helpers (presets, underwater fog, harness)
  // Deep-water R_rs as linear RGB (1/sr), seen at nadir.
  deepRrsRGB() { return bandsToRGB(this.bands.map((q) => leeRrs(q.a, q.bb).Rrs)).map((v) => Math.max(v, 0)); }
  // Diffuse attenuation K_d (1/m) per RGB channel for the sun at elevDeg (band-mean, then RGB).
  kdRGB(elevDeg = 60) {
    return bandsToRGB(this.bands.map((q) => kdLee2005(q.a, q.bb, 90 - elevDeg))).map((v) => Math.max(v, 0.005));
  }
  // Colour (RGB radiance per unit downwelling irradiance) and density (1/m) of the water
  // column seen from inside it, for the underwater fog: horizontal radiance ~ the deep
  // reflectance's in-water value, density the green channel's attenuation.
  underwater() {
    const rdp = bandsToRGB(this.bands.map((q) => leeRrs(q.a, q.bb).rdp)).map((v) => Math.max(v, 0));
    const k = bandsToRGB(this.bands.map((q) => q.a + q.bb));
    return { color: rdp, density: Math.max(k[1], 0.01) };
  }

  // ---- TSL hooks ----
  toRGB(xA, xB) { return max(this.u.MA.mul(xA).add(this.u.MB.mul(xB)), vec3(0.0)); }
  // E_d above the surface: direct sun (sunRad = normal irradiance, already x sunUp and any
  // shadowing) on the horizontal plus the sky, pi x its mean radiance (amb).
  irradiance(sunRad, L, amb) { return sunRad.mul(max(L.y, 0.0)).add(amb.mul(Math.PI)); }
  // cos of the in-water angles from the above-water cosines
  static cw(c) { return sqrt(float(1).sub(float(1).sub(min(c.mul(c), 1.0)).div(1.34 * 1.34))); }

  // R_rs per band pair for depth H (H < 0: optically deep), rhoA/B the bottom albedo bands.
  rrs(muS, muV, H, rhoA, rhoB) {
    const u = this.u;
    const band = (a, bb, rho) => {
      const k = a.add(bb).toVar();
      const uu = bb.div(k).toVar();
      const rdp = uu.mul(0.084).add(uu.mul(uu).mul(0.17)).toVar();
      const Dd = float(1).div(muS);
      const DuC = sqrt(uu.mul(2.4).add(1.0)).mul(1.03).div(muV);
      const DuB = sqrt(uu.mul(5.4).add(1.0)).mul(1.04).div(muV);
      const Hc = max(H, 0.0);
      const shallow = rdp.mul(float(1).sub(exp(Dd.add(DuC).mul(k).mul(Hc).negate())))
        .add(rho.mul(1 / Math.PI).mul(exp(Dd.add(DuB).mul(k).mul(Hc).negate())));
      const r = H.lessThan(0.0).select(rdp, shallow).toVar();
      // (Lee et al. 1999's above-surface conversion, 0.52 r / (1 - 1.7 r), has a pole at
      // r = 0.59, which a bright caustic focus over shallow sand reaches: past r = 0.4 it is
      // continued along its tangent, so those pixels stay bright instead of turning Inf/NaN)
      return r.lessThan(0.4).select(r.mul(0.52).div(float(1).sub(r.mul(1.7))), r.sub(0.4).mul(0.52 / 0.1024).add(0.208 / 0.32));
    };
    return { A: band(u.aA, u.bbA, rhoA), B: band(u.aB, u.bbB, rhoB) };
  }

  // Water-leaving radiance of optically deep water: R_rs E_d (RGB). V: unit vector to the
  // eye, L: unit vector to the sun, ed: irradiance().
  deep(V, L, ed) {
    const r = this.rrs(WaterOptics.cw(max(L.y, 0.05)), WaterOptics.cw(max(V.y, 0.05)), float(-1), vec3(0), vec3(0));
    return this.toRGB(r.A, r.B).mul(ed);
  }

  // Water-leaving radiance over a bottom at vertical depth H (m) with linear-RGB albedo
  // `albedo` (texture, weed, caustic focusing folded in by the caller).
  // diffuse: the fraction of E_d that is skylight (0..1). Diffuse light crosses the water
  // column on slanted paths: its downwelling path factor D_d = 1/mu_d with mu_d ~ 0.83 in
  // water (K_d of diffuse light ~1.2 x that of an overhead beam; Kirk 2011, Mobley 1994),
  // blended with the sun's 1/cos(theta_w) by their shares of E_d.
  shallow(V, L, ed, H, albedo, diffuse = 0) {
    const rhoA = vec3(albedo.z, albedo.z, albedo.y), rhoB = vec3(albedo.y, albedo.x, albedo.x);
    const muS = float(1).div(mix(float(1).div(WaterOptics.cw(max(L.y, 0.05))), 1.2, diffuse));
    const r = this.rrs(muS, WaterOptics.cw(max(V.y, 0.05)), H, rhoA, rhoB);
    return this.toRGB(r.A, r.B).mul(ed);
  }

  // Transmittance (RGB) of a path of length d through the water, diffuse attenuation
  // (a + bb per metre): for objects seen through the surface and light reaching them.
  transmit(d) {
    const u = this.u;
    return clamp(this.toRGB(exp(u.aA.add(u.bbA).mul(d).negate()), exp(u.aB.add(u.bbB).mul(d).negate())), 0.0, 1.0);
  }
}
