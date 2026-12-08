import { If, Loop, float, max, min, mix, refract, smoothstep } from 'three/tsl';
import { gradients } from '../core/sampling.js';

// Seen from above: where the refracted view meets the bed.
export function refractedBed(fr) {
  const { u, surface, Ns, V, tr, vWorld } = fr;
  const bedT = float(1e9).toVar(); // path length to the seabed through the water
  // gradients of where the refracted ray meets the nominal seabed plane, taken out
  // here (outside the branches) for the sand, weed and caustic lookups
  const Tn = refract(V.negate(), Ns, 1.0 / 1.333);
  // (the plane: the nominal seabed, or near the island the ground under this point)
  const bedY = surface.uShore.greaterThan(0.5).select(min(tr.x, vWorld.y.sub(0.05)), u.uDepth.negate());
  const gbed = gradients(vWorld.add(Tn.mul(bedY.sub(vWorld.y).div(min(Tn.y, -0.02)))).xz);
  return { bedT, Tn, bedY, gbed };
}

export function seabedLookThrough(fr) {
  const { u, bed, bedN, L, Ns, V, bedT, body, dist, ed, gbed, objShade, skyShare, sunRad, sunUp, vWorld, water } = fr;
  // Shallow water: trace the refracted ray to the undulating seabed (start at the
  // nominal plane, then a few fixed-point steps; the floor is gentle, so it converges).
  const T = refract(V.negate(), Ns, 1.0 / 1.333).toVar();
  If(T.y.lessThan(-0.02), () => {
    const t = u.uDepth.negate().sub(vWorld.y).div(T.y).toVar();
    const bd = float(u.uDepth).toVar();
    Loop(3, () => {
      bd.assign(bedN.seabedDepthAt(vWorld.add(T.mul(t)).xz, u.uDepth));
      t.assign(max(bd.negate().sub(vWorld.y).div(T.y), 0.0));
    });
    bedT.assign(t);
    const hit = vWorld.add(T.mul(t)).toVar();
    const sunShade = objShade(hit, bd);
    // the bottom's albedo, with the caustics focusing the direct sun (their average
    // far away and at grazing angles, where the network is below a pixel); the water
    // column over it from its IOPs (Lee et al. 1998 shallow-water model, depth bd);
    // the shadows of objects take the direct sun off
    // (their contrast falls with depth: the light fluctuations' coefficient of variation
    // drops from ~0.5 a metre down to ~0.1-0.2 at 8-10 m in clear water (Darecki et al.
    // 2011), the short waves that focus near the surface blurring out with forward
    // scattering; e-folding ~5 m. Softer with depth too (forward scattering, ~1.5 cm per
    // metre), and gone past ~40 m or at a grazing view, where the network would only
    // read as a web drawn over the sea)
    const causK = float(1).sub(max(smoothstep(8.0, 40.0, dist), float(1).sub(smoothstep(0.15, 0.45, V.y)))).mul(bd.div(-5.0).exp());
    const caus = mix(1.0, bedN.causticAt(hit.xz, bd, gbed, bd.mul(0.015)), causK);
    const sunE = sunRad.mul(sunUp).mul(max(L.y, 0.0));
    const lightF = sunE.mul(sunShade).mul(mix(1.0, caus, bed.uCausticAmount)).add(ed.sub(sunE)).div(max(ed, 1e-6));
    const albedo = bedN.seabedAlbedo(hit.xz, bd, gbed).mul(lightF);
    body.assign(water.shallow(V, L, ed, bd, albedo, skyShare));
  });
}
