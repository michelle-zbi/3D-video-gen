import { If, float, vec3, clamp, dot, max, mix, pow, smoothstep } from 'three/tsl';

// Seen from above: the light leaving the water body.
export function waterBody(fr) {
  const { u, bed, W, L, N, V, amb, flashAmb, sunRad, sunUp, sws, vHeight, wake, aged } = fr;
  // water body: water-leaving radiance from its IOPs (waterOptics.js: Lee et al.
  // semi-analytic model), already transmitted through the surface; plus the glow of
  // thin crests backlit by the sun, coloured by the water's single-scattering albedo
  const h = max(vHeight, 0.0);
  const sss = pow(max(dot(L, V.negate()), 0.0), 4.0).mul(pow(dot(L, N).mul(-0.5).add(0.5), 3.0));
  const water = bed.water;
  const ambEd = mix(amb, u.uEdSky.xyz.div(Math.PI).add(flashAmb), u.uEdSky.w.mul(u.uSkyOverride.w.oneMinus()));
  const ed = water.irradiance(sunRad.mul(sunUp), L, ambEd).toVar();
  // the skylight's share of E_d (all of it under a cloud's shadow)
  const skyShare = clamp(ambEd.g.mul(Math.PI).div(max(ed.g, 1e-6)), 0.0, 1.0).toVar();
  const body = water.deep(V, L, ed)
    .add(water.u.scatterRGB.mul(sunRad).mul(sunUp).mul(sss.mul(h).mul(0.35).mul(u.uSSS))).toVar();
  // thin breaking lips (shore waves): sunlight through about a metre of water glows
  // turquoise, strongest looking into the sun
  if (W) body.addAssign(sunRad.mul(sunUp).mul(water.transmit(2.0)).mul(sws.lip.mul(0.1)
    .mul(pow(max(dot(L, V.negate()), 0.0), 3.0).mul(2.5).add(0.3))));
  // (stylised, storms: the sky's light through the thin top of a big crest, seen from
  // its side or against the light, glows the water's colour)
  If(u.uCrestGlow.greaterThan(0.0), () => {
    const crest = smoothstep(0.6, 3.0, h).mul(float(1).sub(max(dot(N, V), 0.0)).add(0.25));
    body.addAssign(water.u.scatterRGB.mul(ambEd).mul(crest.mul(u.uCrestGlow)));
  });
  // fine bubbles stirred into a boat's wake (and, in a storm, under the whitecaps' foam)
  // scatter light back up: paler, greener water
  const aerated = vec3(0.30, 0.52, 0.50).mul(amb.mul(0.45).add(sunRad.mul(sunUp).mul(0.05)));
  body.assign(mix(body, aerated, smoothstep(0.0, 0.6, wake.g.add(aged.mul(u.uFoamAerate))).mul(0.5)));
  return { h, sss, water, ambEd, ed, skyShare, body, aerated };
}

// The bed pass's share of waterBody (material.js 'bed'): the light reaching the water
// (the same E_d, sky share and water as waterBody), and the body the look-through replaces.
export function bedLight(fr) {
  const { u, bed, amb, flashAmb, sunRad, sunUp, L } = fr;
  const water = bed.water;
  const ambEd = mix(amb, u.uEdSky.xyz.div(Math.PI).add(flashAmb), u.uEdSky.w.mul(u.uSkyOverride.w.oneMinus()));
  const ed = water.irradiance(sunRad.mul(sunUp), L, ambEd).toVar();
  const skyShare = clamp(ambEd.g.mul(Math.PI).div(max(ed.g, 1e-6)), 0.0, 1.0).toVar();
  return { water, ambEd, ed, skyShare, body: vec3(0.0).toVar() };
}
