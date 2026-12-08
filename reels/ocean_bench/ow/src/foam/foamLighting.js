import { If, float, step, vec3, clamp, dot, max, min, mix, normalize, pow, smoothstep } from 'three/tsl';

// The shore foam's light: billows bump the normal and shade their creases, thin foam is
// tinted by the water under it, dense foam is a bright diffuse white, and backlit foam glows.
export function foamLighting(fr) {
  const { u, surface, L, N, V, ambEd, col, cover, dens, fh, fn, pat, sunRad, sunUp } = fr;
  // billows bump the normal (whitewater is lumpy, thin lace lies flat) and shade
  // their creases; thin foam is a bubble film tinted by the water under it and lets
  // the water show through; dense foam is a bright diffuse white with a little
  // sheen on the bubble tops
  const fN = normalize(N.add(vec3(fn.x, 0.0, fn.y).mul(dens.mul(1.5).add(0.3)))).toVar();
  const fl = dot(fN, L);
  const ao = mix(0.25, 1.0, smoothstep(0.1, 0.85, fh)).toVar();
  const solidF = smoothstep(0.25, 0.9, dens.mul(fh.mul(0.7).add(0.55))).toVar();
  // (foam is white: thin lace a touch cooler where the water shows through its films)
  const fAlb = mix(vec3(0.84, 0.9, 0.92), vec3(0.95, 0.95, 0.93), max(solidF, smoothstep(0.3, 0.9, pat).mul(0.5)));
  // (dense whitewater in sunlight is the brightest thing in a photograph of surf, as bright
  // as the spray thrown off it: its sunlit tops get more, its thin lace less)
  const sunF = sunRad.mul(sunUp).mul(mix(0.5, 0.78, solidF)).toVar();
  // (sky light: the measured irradiance / pi, scaled by 1 / 0.62 to cancel the
  // lit-albedo factor below, so a white Lambertian foam returns the sky's mean radiance)
  // (dense whitewater is lumpy: its billows catch a low sun far better than a flat
  // sheet; a field of hemispherical bumps gets (1 + sin e) / 2 of the normal flux
  // per unit of horizontal area, taken here at 60 %)
  const flE = mix(clamp(fl.mul(0.8).add(0.2), 0.0, 1.0), max(clamp(fl.mul(0.8).add(0.2), 0.0, 1.0), L.y.add(1.0).mul(0.3)), solidF);
  // (a gentle tint: a third of the way from white to the sun's hue, same luminance)
  const lumW = vec3(0.2126, 0.7152, 0.0722);
  const sunHue = sunRad.div(max(dot(sunRad, lumW), 1e-6));
  const tint = mix(vec3(1.0), min(sunHue, vec3(3.0)), 0.33).toVar();
  const ambF = mix(ambEd, tint.mul(dot(ambEd, lumW).div(max(dot(tint, lumW), 1e-6))), u.uFoamWarm.mul(smoothstep(-0.03, 0.02, L.y)));
  const litF = sunF.mul(flE.mul(0.85).add(0.15)).mul(mix(ao, 1.0, 0.15)).add(ambF.mul(1.0 / 0.62).mul(mix(ao, 1.0, 0.4))).toVar();
  // Foam is a strongly forward-scattering froth: looking towards a low sun, light
  // through the bubble films and the spray on top makes whitewater glow, the
  // silver-gold of backlit surf (a broad Henyey-Greenstein lobe, g = 0.6; thin foam
  // passes more of it than packed froth). Physically motivated, pushed a little for
  // the look.
  const cosF = dot(L, V.negate());
  const hg = float(0.64 / (4.0 * Math.PI)).div(pow(float(1.36).sub(cosF.mul(1.2)), 1.5)).mul(4.0 * Math.PI / 6.25);
  litF.addAssign(sunF.mul(hg).mul(mix(0.9, 0.45, solidF)).mul(smoothstep(-0.02, 0.06, L.y)).mul(u.uFoamGlow));
  const Hf = normalize(L.add(V));
  const fc = fAlb.mul(litF).mul(0.62).add(sunF.mul(pow(max(dot(fN, Hf), 0.0), 90.0)).mul(smoothstep(0.55, 0.85, fh).mul(solidF).mul(0.5)));
  // (lines of lace are opaque films; only their antialiased edges blend)
  const colW = vec3(col).toVar();
  col.assign(mix(col, fc, cover.mul(mix(0.85, 1.0, solidF))));
  If(surface.uShoreDebug.greaterThan(2.5).and(surface.uShoreDebug.lessThan(3.5)), () => { col.assign(vec3(step(0.5, cover), step(0.5, solidF), step(dot(colW, vec3(0.33)), dot(fc, vec3(0.33))))); });
}
