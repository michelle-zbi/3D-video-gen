import { Fn, If, float, vec2, vec3, abs, cross, dot, exp, length, max, min, mix, normalize, pow, sqrt, smoothstep, step } from 'three/tsl';
import { atmosphereNodes } from './atmosphere/sample.js';
import { smoothstepDown } from '../core/tsl.js';

// ---------------------------------------------------------------------------------------
// Sky shared by the sky dome, the water reflections, the seabed and the underwater view.
// The sky itself is built in Sky.js / Atmosphere.js (physical atmosphere, volumetric
// clouds); these helpers sample what it rendered, through the texture nodes it keeps in
// Sky.uniforms:
//   skyColor(d)        clear-sky radiance (atmosphere LUT, overcast veil, lightning)
//   skyClouds(o, d)    sky + clouds as seen from the camera (the cube map; for reflections)
//   cloudsAt(o, d)     the same, alpha = cloud cover in that direction
//   skyWithSun(d)      sky + clouds + the sun (or moon) disc where the clouds let it through
//   sunDisc(d)         the sun or moon disc alone (radiance)
//   sunVisibility(p)   fraction of direct sunlight reaching world point p through the
//                      clouds (cloud shadows; ~0 under an overcast deck)
// `o` and `oct` are kept for the old call signatures and ignored.

// `u` is Sky.uniforms (TSL uniform and texture nodes).
export function skyNodes(u) {
  const atmo = atmosphereNodes(u);
  const skyColor = (d) => atmo.atmosphere(d);
  // Lightning (Weather.js): the patch of cloud base a stroke lights from inside, seen
  // from ro along d. The deck is the plane y = uCloudBase; the glow is a Gaussian patch
  // round the stroke (uFlashPos: x, z, radius) whose centre luminance is uFlash
  // (cd/m^2, pre-exposed and white-balanced, the colour of the flash).
  // (Storm look: the glow is broken up by the cloud base's own density (the clouds' shape
  // and detail noise where the ray meets the base: thicker cloud scatters more of the light
  // back down), its edge warped so it is never a perfect ellipse, with a long soft tail;
  // and the channel lights the rain column under the base round it. A plain Gaussian on
  // the base plane read as one flat ellipse.)
  // (cloudy = false, for the water's reflection: no cloud-noise lookups, whose two 3D
  // samplers pushed the shore-waves surface shader past its sampler limit; the mirror
  // breaks the glow up anyway)
  const flashGlow = (ro, d, cloudy = true) => flashGlowFn(ro, d, cloudy);
  const flashGlowFn = (ro0, d0, cloudy) => Fn(([ro, d]) => {
    const out = vec3(0.0).toVar();
    If(u.uFlash.greaterThan(0.0), () => {
      const base = u.uCloudBase;
      const t = base.sub(ro.y).div(max(d.y, 0.02));
      const hit = ro.xz.add(d.xz.mul(t)).toVar();
      const rel = hit.sub(u.uFlashPos.xy).div(u.uFlashPos.z).toVar();
      const n1 = cloudy ? u.tShape.sample(vec3(hit.x.div(2600.0), 0.13, hit.y.div(2600.0))).level(0).r : float(0.5);
      const n2 = cloudy ? u.tDetail.sample(vec3(hit.x.div(650.0), 0.37, hit.y.div(650.0))).level(0).r : float(0.5);
      const dens = smoothstep(0.2, 0.85, n1.mul(0.65).add(n2.mul(0.35)));
      const r2 = dot(rel, rel).mul(n1.sub(0.5).mul(0.9).add(1.0)).toVar();
      const patch = exp(r2.negate()).mul(0.7).add(float(0.3).div(r2.mul(2.5).add(1.0)));
      const deck = patch.mul(mix(0.3, 1.5, dens)).mul(smoothstep(-0.02, 0.03, d.y));
      // the rain column round the channel, from the base down to the sea
      const hl = max(length(d.xz), 1e-3);
      const dh = d.xz.div(hl);
      const to = u.uFlashPos.xy.sub(ro.xz);
      const along = dot(to, dh);
      const perp = abs(dh.x.mul(to.y).sub(dh.y.mul(to.x))).div(u.uFlashPos.z.mul(0.3));
      const y = ro.y.add(d.y.mul(along).div(hl));
      const column = exp(perp.mul(perp).negate()).mul(smoothstep(0.0, base.mul(0.4), y)).mul(float(1).sub(smoothstep(base.mul(0.9), base.mul(1.1), y)))
        .mul(step(0.0, along)).mul(n2.mul(0.6).add(0.4)).mul(0.45);
      out.assign(u.uFlashCol.mul(u.uFlash).mul(deck.add(column)));
    });
    return out;
  })(ro0, d0);
  const cubeAt = (d) => u.tSkyCube.sample(vec3(d.x, max(d.y, 0.0), d.z)).level(0);
  const skyClouds = (o, d) => cubeAt(d).rgb;
  const cloudsAt = (o, d) => cubeAt(d);

  const sunDisc = Fn(([d]) => {
    const L = normalize(u.uSunDir).toVar();
    const mu = dot(d, L);
    const k = max(float(1).sub(u.uSunDisc), 1e-7).toVar();
    // (angle / disc radius)^2, the vertical stretched by 1 / uSunFlat (a low sun squashed)
    const x = float(1).sub(mu).div(k).toVar();
    If(u.uSunFlat.lessThan(0.999).and(mu.greaterThan(0.0)), () => {
      const rgt = normalize(cross(L, vec3(0.0, 1.0, 0.001)));
      const upv = cross(rgt, L);
      const r0 = sqrt(k.mul(2.0));
      const qx = dot(d, rgt).div(r0), qy = dot(d, upv).div(r0.mul(u.uSunFlat));
      x.assign(qx.mul(qx).add(qy.mul(qy)));
    });
    const disc = smoothstepDown(1.0, 0.7, x).toVar();
    const col = vec3(0.0).toVar();
    If(disc.greaterThan(0.0).or(u.uNight.greaterThan(0.0)), () => {
      // the disc's radiance is its illuminance at the ground over its solid angle
      // (2 pi (1 - cos r)); capped below the half-float limit
      const E = u.uSunColor.mul(u.uSunIntensity).toVar();
      const Ld = min(E.div(k.mul(2 * Math.PI)), vec3(6.0e4));
      // sun: limb darkening (Neckel & Labs, ~0.4 at the limb in the visible)
      const limb = float(1).sub(sqrt(max(float(1).sub(x), 0.0)).oneMinus().mul(0.6));
      // moon: grey maria (the darker basalt plains, ~60% of the highlands' albedo)
      const right = normalize(cross(L, vec3(0.0, 1.0, 0.001))).toVar();
      const up2 = cross(right, L);
      const r = sqrt(k.mul(2.0));
      const q = vec2(dot(d, right), dot(d, up2)).div(r);
      const n = u.tWeather.sample(q.mul(0.09).add(vec2(0.31, 0.57))).level(0).r;
      const maria = mix(1.15, 0.7, smoothstep(0.5, 0.62, n));
      col.assign(Ld.mul(mix(limb, maria, u.uNight)).mul(disc).mul(mix(u.uSunGain, 1.0, u.uNight)));
      // the moon's corona: forward scattering in thin haze around it (the sun's aureole
      // is in the atmosphere LUT)
      const th2 = float(1).sub(mu).mul(2.0);
      col.addAssign(E.mul(u.uNight).mul(exp(th2.mul(-2.0e4)).mul(30.0).add(exp(th2.mul(-600.0)).mul(1.5))));
    });
    return col;
  });

  const skyWithSun = (d) => {
    const c = cubeAt(d);
    return c.rgb.add(sunDisc(d).mul(c.a.oneMinus()));
  };

  const sunVisibility = (p) => u.tCloudShadow.sample(p.xz.sub(u.uShadowCenter).div(u.uShadowSize).add(0.5)).level(0).r;

  // ---- sea fog ----
  // Fog whose density falls off exponentially with height above the sea (advection fog
  // lies in a layer tens of metres thick). Optical depth along a ray is integrated in
  // closed form. The fog scatters skylight, and toward the sun it glows (forward
  // scattering), so looking into the sun the fog is bright and away from it grey.
  // (stylised, storms: the light of a far break in the deck, low on the horizon and spread
  // through the haze round its azimuth: uHorizonGlow, off at w = 0. Added by the sky dome
  // alone, behind everything else, so the sea in front of it stays dark)
  const horizonGlow = (dir) => {
    const h = dir.xz.div(max(length(dir.xz), 1e-4));
    const az = smoothstep(0.4, 1.0, dot(h, u.uGlowDir));
    // (soft and broken, never an even stripe: the light comes through gaps of varying width
    // under the deck's ragged edge, so it varies along the horizon and rises unevenly)
    const n = u.tWeather.sample(vec2(h.x.mul(0.45).add(0.13), h.y.mul(0.45).add(dir.y.mul(1.5)).add(0.61))).level(0).r;
    const n2 = u.tWeather.sample(vec2(h.x.mul(1.7).add(0.71), h.y.mul(1.7).add(0.29))).level(0).g;
    const gaps = smoothstep(0.35, 0.75, n.mul(0.7).add(n2.mul(0.3)));
    const el = exp(max(dir.y, 0.0).div(gaps.mul(0.05).add(0.012).negate()));
    return u.uHorizon.mul(u.uHorizonGlow.rgb).mul(az.mul(az).mul(el).mul(gaps.mul(0.85).add(0.15)).mul(u.uHorizonGlow.w));
  };
  const fogInscatter = Fn(([dir]) => {
    const L = normalize(u.uSunDir);
    const mu = max(dot(dir, L), 0.0);
    const sunUp = smoothstep(-0.05, 0.2, L.y);
    const grey = mix(u.uHorizon, vec3(dot(u.uHorizon, vec3(0.333))), 0.45);
    return grey.mul(0.95)
      .add(u.uSunColor.mul(u.uSunIntensity).mul(sunUp).mul(pow(mu, 8.0).mul(0.1).add(0.015)))
      // lit by a lightning flash too: an optically thick veil under illuminance E has
      // radiance ~ E / pi (single-scattering albedo of fog and rain ~1)
      .add(u.uFlashCol.mul(u.uFlashE.mul(1 / Math.PI)));
  });

  // Rain veil (Weather.js): the drops too small to draw as streaks scatter light like a
  // fog of uniform density uRainExt (1/m) below the cloud base, inside the rain shaft
  // round the camera (radius uRainR).
  const rainDepth = (ro, dir, len) => {
    const hd = max(length(dir.xz), 1e-3);
    const inShaft = min(len, u.uRainR.div(hd));
    const belowBase = max(u.uCloudBase.sub(ro.y), 0.0).div(max(dir.y, 1e-3));
    return u.uRainExt.mul(min(inShaft, belowBase));
  };
  const seaFogDepth = Fn(([ro, p]) => {
    const od = float(0).toVar();
    If(u.uRainExt.greaterThan(0.0), () => {
      const len = length(p.sub(ro));
      od.assign(rainDepth(ro, p.sub(ro).div(max(len, 1e-4)), len));
    });
    If(u.uSeaFog.greaterThan(0.0), () => {
      const len = length(p.sub(ro));
      const H = u.uSeaFogH;
      const y0 = max(ro.y, 0.0), y1 = max(p.y, 0.0);
      const dy = y1.sub(y0);
      const e0 = exp(y0.negate().div(H));
      const flat = e0.mul(len);
      const slant = len.mul(H).mul(e0.sub(exp(y1.negate().div(H)))).div(dy);
      od.addAssign(u.uSeaFog.mul(abs(dy).lessThan(0.01).select(flat, slant)));
    });
    return od;
  });

  // For a ray that never ends (the sky).
  const seaFogDepthInf = Fn(([ro, dir]) => {
    const y0 = max(ro.y, 0.0);
    return u.uSeaFog.greaterThan(0.0).select(u.uSeaFog.mul(u.uSeaFogH).mul(exp(y0.negate().div(u.uSeaFogH))).div(max(dir.y, 0.0025)), 0.0)
      .add(u.uRainExt.greaterThan(0.0).select(rainDepth(ro, dir, 1e9), 0.0));
  });

  const seaFog = (col, ro, p) => {
    const od = seaFogDepth(ro, p);
    return od.greaterThan(0.0).select(mix(col, fogInscatter(normalize(p.sub(ro))), float(1).sub(exp(od.negate()))), col);
  };
  const seaFogSky = (col, ro, dir) => {
    const od = seaFogDepthInf(ro, dir);
    return od.greaterThan(0.0).select(mix(col, fogInscatter(dir), float(1).sub(exp(od.negate()))), col);
  };

  return { horizonGlow, skyColor, flashGlow, fogInscatter, seaFogDepth, seaFogDepthInf, seaFog, seaFogSky, cloudsAt, skyClouds, skyWithSun, sunDisc, sunVisibility, atmosphere: atmo };
}
