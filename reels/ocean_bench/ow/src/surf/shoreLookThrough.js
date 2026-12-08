import { If, Loop, float, ivec2, vec2, vec3, vec4, abs, clamp, dot, exp, floor, fract, Break, max, min, mix, refract, smoothstep, screenUV } from 'three/tsl';
import { smoothstepDown } from '../core/tsl.js';
import { sampleAt } from '../core/sampling.js';
import { SAND_TILE } from './sandTile.js';

// Seen from above near the island: the refracted view marched down to the terrain, and the
// sand, reef and water column it sees.
// The refracted view's march down to the terrain: { T, t, found }.
export function marchShore(fr) {
  const { shore, Ns, V, vWorld } = fr;
  // Shoreline: march the refracted ray down to the island's terrain (growing steps,
  // then bisection).
  const T = refract(V.negate(), Ns, 1.0 / 1.333).toVar();
  T.y.assign(min(T.y, -0.03));
  const t = float(0).toVar(), stepLen = float(0.3).toVar(), prevT = float(0).toVar();
  const found = float(0).toVar();
  Loop(30, () => {
    prevT.assign(t);
    t.addAssign(stepLen);
    const p = vWorld.add(T.mul(t)).toVar();
    If(p.y.lessThan(shore.terrainAt(p.xz).x), () => { found.assign(1.0); Break(); });
    stepLen.mulAssign(1.17);
  });
  If(found.greaterThan(0.5), () => {
    Loop(5, () => {
      const mid = prevT.add(t).mul(0.5).toVar();
      const p = vWorld.add(T.mul(mid));
      If(p.y.lessThan(shore.terrainAt(p.xz).x), () => { t.assign(mid); }).Else(() => { prevT.assign(mid); });
    });
  });
  return { T, t, found };
}

// The sand, reef and water column the refracted view sees (body), where the march hit.
export function shoreLookThrough(fr) {
  const { bed, surface, bedN, shore, W, L, Ns, V, ambEd, bedT, body, dist, ed, gbed, objShade, skyShare, sunRad, sunUp, turb, vWorld, water, bubW } = fr;
  const { T, t, found } = marchShore(fr);
  If(found.greaterThan(0.5), () => {
    const hit = vWorld.add(T.mul(t)).toVar();
    bedT.assign(t);
    // the water column over the sand, for the optics (Lee et al. shallow model)
    const bd = max(vWorld.y.sub(hit.y), 0.0).toVar();
    // The sand under the water (the same bottom albedo as the shallow presets'), the
    // caustics focusing the direct sun, blurred into their average by churned water,
    // distance and depth.
    // (the depth planes soften them with depth; churned water and distance fade the
    // net into its mean: past ~15 m the cells are a few pixels and read as noise)
    const cfade = max(turb, smoothstep(15.0, 70.0, dist)).toVar();
    // (looked up only where they show: fully faded, past 70 m or in churned water, the
    // lookup's two mip-blurred taps would be mixed away)
    const caus = float(1.0).toVar();
    If(cfade.lessThan(1.0), () => { caus.assign(mix(bedN.causticAt(hit.xz, bd, gbed), 1.0, cfade)); });
    const sunE = sunRad.mul(sunUp).mul(max(L.y, 0.0));
    // 'waves' mode: the photographed sand (shoreTextures.js): its brightness and its
    // ripples, which catch the refracted sun on their lee and stoss sides; and the
    // sand gets darker towards the waterline as on the beach (water in the pores,
    // albedo ~ squared), so the water's edge meets the wet sand without a seam
    let lightF, albedo;
    if (W) {
      const q = float(1 / SAND_TILE);
      const sandK = surface.uSand.sample(hit.xz.mul(q)).grad(gbed.x.mul(q), gbed.y.mul(q)).toVar();
      const nb = sandK.gb.mul(2.0).sub(1.0).mul(0.8);
      const Ls = refract(L.negate(), vec3(0.0, 1.0, 0.0), 1.0 / 1.333).negate().toVar();
      // (irradiance per unit of horizontal area on the rippled height field: 1 +
      // grad h . L_xz / L_y, which averages to 1 over the ripples)
      const rip = clamp(dot(nb, Ls.xz).div(max(Ls.y, 0.2)).add(1.0), 0.35, 1.8);
      lightF = sunE.mul(objShade(hit, bd)).mul(mix(1.0, caus, bed.uCausticAmount)).mul(rip).add(ed.sub(sunE)).div(max(ed, 1e-6));
      const alb0 = bedN.seabedAlbedo(hit.xz, bd, gbed, { sparse: true }).mul(mix(1.0, sandK.r.mul(2.0), 0.3)).toVar();
      // the reef's rock: dark, weedy, algae-green near the surface
      // (in ragged boulders and slabs with sand between them, not a soft blot: the
      // atlas's 2 m mask broken up by the noise at boulder scale)
      const reefM0 = max(surface.uTerrain.sample(shore.terrainUV(hit.xz)).level(0).b.negate(), 0.0);
      const bould = sampleAt(bed.uNoise, hit.xz, gbed, 0.17, 0.61).r.mul(0.55).add(sampleAt(bed.uNoise, hit.xz, gbed, 0.5, 0.27).r.mul(0.45));
      // (the boulders' sand gaps wide enough that, under the metre or two of water a breaker
      // piles onto the reef, the shelf doesn't read as one dark stain)
      // (and the shelf's top, a few dm under a draining sheet, mostly bare rock)
      const reefM = smoothstep(0.45, 0.9, reefM0.mul(smoothstep(1.0, 0.2, bd).mul(0.3).add(0.85)).add(bould.sub(0.5).mul(1.6)));
      // (dark wet basalt, as the boulders and the drained shelf (demo rocks.js, terrain.js):
      // the pale limestone it had read through a few cm of water as a cream plate between them)
      const rockC = mix(vec3(0.085, 0.09, 0.09), vec3(0.19, 0.185, 0.17), sandK.r.mul(0.6).add(bould.mul(0.4)))
        .mul(mix(vec3(1.0), vec3(0.85, 1.0, 0.9), smoothstepDown(2.0, 0.3, bd)));
      // (and no darker than the wet basalt above water: under water it read as flat olive paint)
      alb0.assign(mix(alb0, rockC, reefM));
      const wetF = mix(alb0.mul(0.8).add(0.06), vec3(1.0), smoothstep(0.0, 0.25, bd));
      albedo = alb0.mul(wetF).mul(lightF);
    } else {
      lightF = sunE.mul(objShade(hit, bd)).mul(mix(1.0, caus, bed.uCausticAmount)).add(ed.sub(sunE)).div(max(ed, 1e-6));
      albedo = bedN.seabedAlbedo(hit.xz, bd, gbed).mul(lightF);
    }
    body.assign(water.shallow(V, L, ed, bd, albedo, skyShare));
    // churned water: bubbles and sand in suspension scatter back paler, greener light
    // ('waves': sand stirred up by the bores; it scatters back as much light as the
    // clear shallows show, so the water goes sandy-green, never darker)
    const murk = W ? body.mul(vec3(1.12, 1.04, 0.8)).toVar()
      : vec3(0.22, 0.52, 0.48).mul(ambEd.mul(0.45).add(sunRad.mul(sunUp).mul(0.05 / Math.PI)));
    body.assign(mix(body, murk, turb.mul(exp(t.mul(-0.45).mul(turb)).oneMinus().mul(0.8).add(0.2)).mul(W ? 0.6 : 1.0)));
    // round the rocks, water full of bubbles: they scatter the light back bright and
    // turquoise (the clear water's blue-green, lifted by the white of the bubbles) and veil
    // the rock under it, the cyan glow under and between the whitewater in the refs
    if (bubW) {
      const aerC = vec3(0.16, 0.62, 0.62).mul(ambEd.mul(0.55).add(sunRad.mul(sunUp).mul(max(L.y, 0.0)).mul(0.14)));
      body.assign(mix(body, aerC, bubW.mul(exp(t.mul(-1.2)).oneMinus().mul(0.55).add(0.35)).mul(0.85)));
    }
  });
  return { found, t };
}

// The same seen through a lower-resolution pass (Ocean.renderBed: shoreLookThrough's body
// per texel, a = the path length t, -1 where the ray found no ground): the march is redone
// here at full resolution (cheap), and the four nearest texels are blended bilinearly,
// each weighted by how close its path length is to this pixel's (a joint bilateral
// upsample), so a submerged rock's outline stays as sharp as the pixel's own march.
export function shoreLookThroughLow(fr) {
  const { bedT, body, bedTex, bedSize } = fr;
  const { t, found } = marchShore(fr);
  If(found.greaterThan(0.5), () => {
    bedT.assign(t);
    const p = screenUV.mul(bedSize).sub(0.5);
    const i = floor(p).toVar(), f = fract(p).toVar();
    const tol = t.mul(0.04).add(0.04);
    const acc = vec3(0.0).toVar(), wS = float(0).toVar();
    for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const q = bedTex.load(ivec2(clamp(i.add(vec2(ox, oy)), vec2(0.0), bedSize.sub(1.0)))).toVar();
      const bil = (ox ? f.x : f.x.oneMinus()).mul(oy ? f.y : f.y.oneMinus());
      const d = abs(q.a.sub(t)).div(tol);
      const w = bil.add(1e-3).mul(exp(d.mul(d).negate()).add(1e-4)).mul(q.a.greaterThanEqual(0.0).select(1.0, 0.0));
      acc.addAssign(q.rgb.mul(w)); wS.addAssign(w);
    }
    If(wS.greaterThan(0.0), () => { body.assign(acc.div(wS)); });
  });
}
