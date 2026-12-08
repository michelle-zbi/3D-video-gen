import { CLOUD_TYPES, MOON_E, SUN_E, cloudSigma, turbidityToHaze } from './constants.js';
import * as THREE from 'three/webgpu';
import { cpuTransmittance } from './atmosphere/model.js';
import { whiteBalanceGains } from '../optics/whiteBalance.js';

// The sky's look and exposure (Sky.applyLook, lookSignature, computeExposure, ambientAbs,
// skyStats), called with `this` the Sky.

// The values of every uniform, as one string: applyLook re-renders the sky (LUTs, cube,
// environment) only when one of them changed.
export function lookSignature() {
  return Object.values(this.uniforms).map((n) => {
    const v = n?.value;
    return v?.toArray ? v.toArray().join(',') : typeof v === 'number' ? v : '';
  }).join('|');
}

// Physical inputs (presets.js) -> light in scene units. A preset gives only the sun's
// position, the air's turbidity, the cloud cover and type and whether it is night; this
// computes the sun's colour and illuminance at the sea, the sky's radiance and the camera
// exposure, and writes the derived values back into `p` (sunIntensity, sunColor, zenith,
// horizon) for the rest of the app (water ambient, lights, underwater colour).
//
// Units: every radiance in the scene is luminance (cd/m^2, rgb) times the camera's
// exposure (uExposure), i.e. pre-exposed as in Frostbite (Lagarde & de Rousiers 2014),
// so that both noon (~1e4 cd/m^2) and moonlight (~1e-3) fit in half floats; the camera
// (PostFX.js) then meters the view on the GPU, adds the user's compensation and tone maps.
export function applyLook(p) {
  this.params = p;
  const u = this.uniforms;
  const before = this.lookSignature();
  const cover = p.clouds ?? 0.35;
  u.uCloudCover.value = cover;
  const haze = turbidityToHaze(p.turbidity ?? 2);
  if (Math.abs(haze - u.uHaze.value) > 1e-6) { u.uHaze.value = haze; this.luts.staticDone = false; }
  const night = p.night ? 1 : 0;
  u.uNight.value = night;
  const type = CLOUD_TYPES[p.cloudType ?? 'cumulus'] ?? CLOUD_TYPES.cumulus;
  u.uCloudBase.value = p.cloudBase ?? type.base;
  u.uCloudThick.value = p.cloudThickness ?? type.thick;
  u.uCloudSigma.value = cloudSigma(p.cloudLWC ?? type.lwc, p.cloudDroplet ?? type.reff);
  // a full deck reads as one sheet; broken cloud keeps the clear sky between
  const ov = THREE.MathUtils.smoothstep(cover, 0.62, 1.0);
  u.uOvercast.value = ov;
  // clouds drift with the wind aloft
  const wd = THREE.MathUtils.degToRad(p.windDirection ?? 30);
  // (cloudDrift: an artistic speed-up, e.g. for a time-lapse)
  const ws = (2 + (p.windSpeed ?? 6) * 0.5) * (p.cloudDrift ?? 1);
  u.uCloudWind.value.set(Math.cos(wd) * ws, Math.sin(wd) * ws);
  // the true angular radius of the sun (0.2666 deg) or moon (0.259 deg)
  // (sunSize: an artistic scale on the disc, 1 = true size)
  p.sunDisc = (night ? 0.259 : 0.2666) * (p.sunSize ?? 1);
  // Refraction near the horizon lifts the disc's lower limb more than its upper one: a
  // setting or rising sun is squashed to ~0.8 of its width, round again by ~5 degrees
  u.uSunFlat.value = 1 - 0.2 * Math.exp(-Math.max(p.sunElevation, 0) / 1.5);
  u.uSunGain.value = p.sunDiscGain ?? 1;
  p.stars = night ? 1 : 0;
  u.uSunDisc.value = Math.cos(THREE.MathUtils.degToRad(p.sunDisc));
  u.uStars.value = p.stars;

  // direct light at the sea: top-of-atmosphere illuminance x transmittance
  const sinE = Math.sin(THREE.MathUtils.degToRad(p.sunElevation));
  const T = cpuTransmittance(sinE, haze);
  const Esrc = night ? MOON_E * (p.moonPhase ?? 1) : SUN_E;
  // the deck's base (overcast): sunlight diffusely transmitted through it, two-stream
  // T_d = 1 / (1 + 3/4 (1 - g) tau), g = 0.86 for droplets; it covers ~60% of its
  // thickness at full density
  const tau = u.uCloudSigma.value * u.uCloudThick.value * 0.6;
  const Td = 1 / (1 + 0.75 * (1 - 0.86) * tau);
      // what the deck transmits is what falls on its top: direct sun plus the clear sky's
  // diffuse light above it (bluish), diffusely transmitted (spectrally flat: droplets
  // are much larger than the wavelength)
  const EdRGB = this._amb?.EdRGB ?? [0.008, 0.012, 0.02];
  const deck = T.map((t, i) => (Esrc * Td * (t * Math.max(sinE, 0.02) + EdRGB[i])) / Math.PI);
  this._phys = { sinE, T, Esrc, Td, deck, ov, night };
  this.computeExposure(false);
  // (a look change that leaves the sky as it was, e.g. bloom or the water type, no longer
  // re-renders it: that cost a LUT render, a readback, the cube and a PMREM rebuild)
  if (this.lookSignature() !== before || !this._looked) this.dirty = true;
  this._looked = true;
}

// Exposure: a reflected-light meter (ISO 100, K = 12.5: EV100 = log2(L * 100 / 12.5))
// with the saturation-based exposure 1 / (1.2 * 2^EV100) (Lagarde & de Rousiers 2014).
// It meters the scene average the light implies: half sky (its mean luminance,
// E_diffuse / pi, or the deck's), half sea (~10% of the sky, plus sunlight on whitecaps
// and glitter ~ 0.5% of the direct illuminance / pi). PostFX.js then meters the frame the
// camera actually sees and adapts to it over time. Either way the eye's adaptation key
// (Krawczyk et al. 2005, a = 1.03 - 2 / (2 + log10(L + 1))) relative to daylight keeps
// dusk and night darker, as we perceive them, instead of metering them up to daylight.
export function computeExposure(notify = true) {
  const ph = this._phys, p = this.params;
  if (!ph) return;
  const u = this.uniforms;
  const Tl = 0.2126 * ph.T[0] + 0.7152 * ph.T[1] + 0.0722 * ph.T[2];
  const vis = this.sunVisibilityMean ?? 1 - 0.9 * ph.ov;
  const EdUnit = this._amb ? this._amb.EdUnit : 0.1 * Math.pow(Math.max(ph.sinE, 0), 0.6) + 0.002;
  const deckL = 0.2126 * ph.deck[0] + 0.7152 * ph.deck[1] + 0.0722 * ph.deck[2];
  // starlight + airglow on a moonless night: ~2e-4 cd/m^2
  const Lsky = THREE.MathUtils.lerp((ph.Esrc * EdUnit) / Math.PI, deckL * 1.09, ph.ov) + 2e-4;
  const Lsea = 0.1 * Lsky + (0.005 * ph.Esrc * Tl * Math.max(ph.sinE, 0) * vis) / Math.PI;
  const L = 0.5 * Lsky + 0.5 * Lsea;
  let ev = Math.log2((L * 100) / 12.5);
  const Lm = (12.5 / 100) * Math.pow(2, ev);
  const key = (l) => 1.03 - 2 / (2 + Math.log10(l + 1));
  // saturation-based exposure for this scene-level meter (the pre-exposure, and the
  // whole exposure in 'fixed' mode and in the render harness, whose frames must not wait
  // on GPU readbacks); the view meter (PostFX.js, on the GPU) refines it
  const X = (1 / (1.2 * Math.pow(2, ev))) * (key(Lm) / key(2500));
  this.ev100 = ev;
  // the render harness (?shot=) times single frames: update the values quietly there
  // instead of re-lighting the whole scene (cube map, environment) inside a timed frame
  if (this.deterministic) notify = false;
  // re-light the scene (main.js applyLook) only for a visible change
  if (notify && !this._ambChanged && this._X && Math.abs(Math.log2(X / this._X)) < 0.1) return;
  this._ambChanged = false;
  this._X = X;
  u.uExposure.value = X;
  u.uSunE.value = ph.Esrc * X;
  // white balance: chromatic adaptation to the light falling on the scene
  const EdRGB = this._amb?.EdRGB ?? [0.008, 0.012, 0.02];
  // falling on the camera from all round (scalar irradiance, what an eye or a camera
  // looking about adapts to): the sun at normal incidence plus twice the horizontal
  // diffuse irradiance (an isotropic sky gives 2 pi L on a sphere vs pi L on a plane)
  const illum = ph.T.map((t, i) => {
    const clear = ph.Esrc * (t * (ph.sinE > -0.005 ? 1 : 0) * vis + 2 * EdRGB[i]);
    return clear + (2 * Math.PI * ph.deck[i] * 1.09 - clear) * ph.ov;
  });
  // (golden hour: the eye, and a photographer, keep the low sun's warmth instead of
  // neutralising it; the adaptation eases from whiteBalanceLowSun x the strength with the
  // sun on the horizon to the full strength by ~15 deg, so a sunrise stays golden as it
  // climbs instead of greying out by 6-8 deg)
  const elev = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(ph.sinE, -1, 1)));
  const lowWB = THREE.MathUtils.lerp(p.whiteBalanceLowSun ?? 0.5, 1, THREE.MathUtils.smoothstep(elev, 4, 25));
  const wb = whiteBalanceGains(illum, Lm / 0.18 * 0.2, (p.whiteBalance ?? 1) * lowWB);
  this.wb = wb;
  u.uWB.value.set(...wb.gains);
  u.uDeck.value.setRGB(...ph.deck.map((v, i) => v * X * wb.gains[i]));
  // the rest of the app reads these (scene units = pre-exposed, white-balanced)
  let Tg = ph.T.map((t, i) => t * wb.gains[i]);
  if (ph.night) {
    // moonlight seen by rods: grey-blue (as atmosphere() does for the sky)
    const l = 0.2126 * Tg[0] + 0.7152 * Tg[1] + 0.0722 * Tg[2];
    Tg = Tg.map((t, i) => t + (l * [0.55, 0.72, 1.15][i] - t) * 0.75);
  }
  const Tm = Math.max(...Tg, 1e-6);
  p.sunIntensity = ph.Esrc * Tm * X;
  p.sunColor = Tg.map((t) => t / Tm);
  const amb = this.ambientAbs();
  p.zenith = amb.zenith.map((v, i) => v * X * wb.gains[i]);
  p.horizon = amb.horizon.map((v, i) => v * X * wb.gains[i]);
  u.uSunIntensity.value = p.sunIntensity;
  u.uSunColor.value.setRGB(...p.sunColor);
  u.uZenith.value.setRGB(...p.zenith);
  u.uHorizon.value.setRGB(...p.horizon);
  if (notify) { this.dirty = true; this.onLookChange?.(); }
}

// Zenith and mean low-sky luminance (cd/m^2, rgb) for the water's ambient light: from
// the sky-view LUT once it has been read back, else a rough clear-sky estimate.
export function ambientAbs() {
  const ph = this._phys, u = this.uniforms;
  const a = this._amb ?? { zen: [0.004, 0.009, 0.022], hor: [0.03, 0.04, 0.05] };
  const conv = (c, up) => {
    let [r, g, b] = c.map((v) => v * ph.Esrc);
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b, n = ph.night * 0.75;
    r += (l * 0.55 - r) * n; g += (l * 0.72 - g) * n; b += (l * 1.15 - b) * n;
    const f = ((1 + 2 * up) / 3) * 1.4;
    return [r, g, b].map((v, i) => v + (ph.deck[i] * f - v) * ph.ov);
  };
  return { zenith: conv(a.zen, 1), horizon: conv(a.hor, 0.1) };
}

// Reference numbers of the model (for checking against measurements): zenith luminance
// (cd/m^2), luminance at 5 deg elevation 90 and 180 deg from the sun, and the diffuse
// horizontal illuminance (lux), for the current sun.
export function skyStats() {
  const a = this._amb, E = this._phys?.Esrc ?? SUN_E;
  if (!a) return null;
  const Y = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return { zenith: Y(a.zen) * E, at5deg90: Y(a.side90) * E, at5deg180: Y(a.anti) * E, at5degSun: Y(a.toSun) * E, diffuseLux: a.EdUnit * E, ev100: this.ev100 };
}
