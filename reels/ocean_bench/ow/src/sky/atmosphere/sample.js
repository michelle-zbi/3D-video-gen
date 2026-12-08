import { float, vec2, vec3, clamp, dot, max, mix, sqrt, length, acos } from 'three/tsl';
import { PI, RG, LUM, transmittanceUV } from './model.js';

// ---------------------------------------------------------------------------------------
// Sampling helpers shared by every material that shows the sky. `u`: Sky.uniforms (which
// carries the LUT texture nodes).

export function atmosphereNodes(u) {
  const viewR = float(RG).add(u.uViewH);
  // Sky-view LUT lookup for a world direction (y up)
  const skyViewUV = (d) => {
    const r = viewR;
    const vHor = sqrt(max(r.mul(r).sub(RG * RG), 0.0));
    const beta = acos(clamp(vHor.div(r), -1.0, 1.0));
    const zh = float(PI).sub(beta);
    const vz = acos(clamp(d.y, -1.0, 1.0));
    const above = vz.lessThan(zh);
    const ca = sqrt(max(float(1).sub(vz.div(zh)), 0.0));
    const vA = float(1).sub(ca).mul(0.5);
    const vB = sqrt(max(vz.sub(zh).div(beta), 0.0)).mul(0.5).add(0.5);
    const dh = d.xz, sh = u.uSunDir.xz;
    const lv = dot(dh, sh).div(max(length(dh).mul(length(sh)), 1e-5));
    const ux = sqrt(clamp(lv.negate().mul(0.5).add(0.5), 0.0, 1.0));
    // keep half a texel clear of the edges (the LUT has no wrap)
    return vec2(clamp(ux, 0.5 / 192, 1 - 0.5 / 192), clamp(above.select(vA, vB), 0.5 / 108, 1 - 0.5 / 108));
  };
  // Sky radiance for direction d: the LUT (luminance per unit top-of-atmosphere
  // illuminance) times uSunE, the sun's (or moon's) illuminance at the top of the
  // atmosphere, pre-exposed (cd/m^2 x camera exposure, see Sky.applyLook). Two
  // adjustments on top of the single + multiple scattering model:
  //   * night: below ~0.01 cd/m^2 the eye's rods take over (Purkinje shift): no colour, a
  //     little blue;
  //   * overcast: under a closed deck the air is lit by the deck, not the sun: blend to
  //     the deck's own luminance (uDeck, from its diffuse transmission, Sky.applyLook).
  const atmosphere = (d) => {
    const L = u.tSkyView.sample(skyViewUV(d)).level(0).rgb.mul(u.uSunE).mul(u.uWB).toVar();
    const lum = dot(L, LUM);
    L.assign(mix(L, vec3(lum).mul(vec3(0.55, 0.72, 1.15)), u.uNight.mul(0.75)));
    const up = max(d.y, 0.0);
    // a deck is brighter overhead than toward the horizon (thicker slant path) by ~2:1
    // (CIE overcast sky, (1 + 2 sin h) / 3)
    const deck = u.uDeck.mul(up.mul(2.0).add(1.0).div(3.0).mul(1.4));
    return mix(L, deck, u.uOvercast);
  };
  // Sunlight arriving at height y (m) above the sea, as a fraction of the top-of-atmosphere
  // illuminance (the atmosphere's transmittance, zero once the sun has set at that height).
  const sunTransmittance = (yMeters) => {
    const r = float(RG).add(max(yMeters, 0.0).div(1000.0));
    const muS = u.uSunDir.y;
    const T = u.tTransmittance.sample(transmittanceUV(r, muS)).level(0).rgb;
    const shadow = muS.lessThan(sqrt(max(float(1).sub(float(RG * RG).div(r.mul(r))), 0.0)).negate()).select(0.0, 1.0);
    return T.mul(shadow);
  };
  return { skyViewUV, atmosphere, sunTransmittance };
}
