// The sky's constants: the lite mode's panorama, sun and moon illuminance, cloud types,
// turbidity.
import { MIE_H } from './atmosphere/model.js';

// lite mode: the dome's panorama width (px per 360 deg) and how far the camera may
// move before the clouds are re-rendered from its new position (m)
export const LITE_W = 2048;
export const LITE_MOVE = 400;

// Physical light sources (illuminance at the top of the atmosphere, lux):
// the solar constant 1361 W/m^2 at ~93 lm/W, and the full moon (albedo 0.12; ~0.25 lux).
export const SUN_E = 127000;
export const MOON_E = 0.26;
// Cloud droplet optics: extinction = 3 LWC / (2 rho_w r_eff) (geometric optics, Q_ext = 2),
// so sigma (1/m) = 1.5 * LWC (g/m^3) / r_eff (um).
export const cloudSigma = (lwc, reff) => (1.5 * lwc) / reff;
// Cloud types (presets.js `cloudType`): liquid water content (g/m^3), effective droplet
// radius (um), base and thickness (m). Typical values from Miles et al. 2000 (marine
// stratocumulus and cumulus) and Pruppacher & Klett.
export const CLOUD_TYPES = {
  cumulus: { lwc: 0.45, reff: 9, base: 1200, thick: 1100 }, // fair-weather cumulus humilis/mediocris
  stratocumulus: { lwc: 0.35, reff: 10, base: 900, thick: 900 },
  nimbostratus: { lwc: 0.6, reff: 12, base: 700, thick: 2600 }, // rain-bearing deck
  cumulonimbus: { lwc: 1.0, reff: 13, base: 800, thick: 3000 },
};
// Aerosol: Linke-style turbidity T = (tau_R + tau_aerosol) / tau_R at 550 nm, with the
// Rayleigh optical depth of the atmosphere model (~0.108 at 550 nm). Converted to the scale
// on the Mie density (optical depth per unit density 4.44e-3/km x MIE_H).
export const turbidityToHaze = (T) => ((Math.max(T, 1) - 1) * 0.108) / (4.44e-3 * MIE_H);
