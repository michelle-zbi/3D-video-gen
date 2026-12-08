import { If, float, vec2, vec3, clamp, dFdx, dFdy, dot, exp, length, max, min, mix, normalize, refract, sin, smoothstep, log2 } from 'three/tsl';
import { CAUSTIC_SLICES, CAUSTIC_NEAR_RES } from './Caustics.js';
import { sampleAt } from '../core/sampling.js';

// ---------------------------------------------------------------------------------------
// Sand + caustics, used by the refracted seabed in the surface shader and by the seabed
// mesh. `bed`: seabedUniforms() (Ocean.js). `g`: optional gradients of xz (see gradients).
export function seabedNodes(bed) {
  const noise = (xz, g, scale, offset = 0) => sampleAt(bed.uNoise, xz, g, scale, offset).r;
  // Wave caustics (Caustics.js) on a bottom point xz at `depth` metres under the surface:
  // the direct-sun multiplier, mean ~1. The pattern is looked up where the sun ray reaching
  // xz entered the surface, blended between the 1.5 / 4 / 10 m planes by depth (deeper:
  // broader, softer cells), faded out towards zero depth (a film of water focuses next to
  // nothing), and mip-blurred by the pixel's footprint on the bottom plus `blurM` metres
  // (forward scattering, the sun disc) so it never aliases into a faceted net.
  // `g`: gradients of xz (see gradients), or null for implicit ones.
  const D0 = CAUSTIC_SLICES[0].depth, D1 = CAUSTIC_SLICES[1].depth, D2 = CAUSTIC_SLICES[2].depth;
  const causticAt = (xz, depth0, g, blurM = 0) => {
    const depth = float(depth0);
    const rs = refract(normalize(bed.uCausticSun).negate(), vec3(0.0, 1.0, 0.0), 1.0 / 1.333);
    const entry = xz.add(rs.xz.mul(depth).div(min(rs.y, -0.05)));
    const uv = entry.div(bed.uCausticL);
    const gx = g ? g.x : dFdx(xz), gy = g ? g.y : dFdy(xz);
    const foot = max(max(length(gx), length(gy)), 1e-4).add(depth.mul(0.012)).add(blurM);
    const lod = max(log2(foot.mul(bed.uCausticL.reciprocal().mul(CAUSTIC_NEAR_RES))), 0.0).toVar();
    const near = bed.uCaustics.sample(uv).level(lod).r;
    // (deep texels are 2x the near ones; past the deepest plane one mip blurrier per doubling)
    const deep = bed.uCausticsDeep.sample(uv).level(max(lod.sub(1.0), 0.0).add(log2(max(depth.div(D2), 1.0)))).rg;
    const v = depth.lessThan(D1).select(
      mix(near, deep.r, clamp(depth.sub(D0).div(D1 - D0), 0.0, 1.0)),
      mix(deep.r, deep.g, clamp(depth.sub(D1).div(D2 - D1), 0.0, 1.0)));
    return mix(1.0, v, clamp(depth.div(D0), 0.0, 1.0));
  };

  const sandAlbedo = (xz, g) => {
    const n = noise(xz, g, 0.031).mul(0.55).add(noise(xz, g, 0.23).mul(0.3)).add(noise(xz, g, 1.7).mul(0.15));
    return bed.uSand.mul(mix(0.62, 1.12, n));
  };
  // Bathymetry for the shallow presets: a shelf at about the nominal depth d0 round the
  // scene, undulating by ~±40% over tens of metres (broad hollows and shoals from
  // low-frequency noise, plus long sand ridges a few tens of metres apart), whose ragged
  // edge 200-350 m out drops away to deep water over a couple of hundred metres, so the
  // floor fades into open-ocean blue instead of showing to the horizon. Shared by the
  // surface shader's look-through, the underwater seabed mesh (vertex displacement) and
  // the albedo, so they all agree. Level 0 lookups so it also works in vertex shaders.
  const seabedDepthAt = (xz, d0) => {
    const n = bed.uNoise.sample(xz.mul(0.006).add(0.13)).level(0).r.mul(0.65)
      .add(bed.uNoise.sample(xz.mul(0.019).add(0.57)).level(0).r.mul(0.35)).toVar();
    const ridge = sin(dot(xz, vec2(0.19, 0.12)).add(n.mul(12.0)));
    const v = n.sub(0.5).mul(2.4).add(ridge.mul(0.3));
    const shelf = max(d0.mul(v.mul(0.4).add(1.0)), 0.8);
    const edge = bed.uNoise.sample(xz.mul(0.0021).add(0.43)).level(0).r;
    const r = length(xz).add(edge.sub(0.5).mul(260.0));
    return shelf.add(smoothstep(230.0, 480.0, r).mul(70.0));
  };
  // The sea floor: sand with patches of dark seaweed and rock where it is deep enough
  // that the waves don't scour it bare. The patches are what give clear shallows their
  // mottled turquoise-and-ink look.
  // sparse: (the island's shallows) seagrass only in scattered patches past ~4 m with soft,
  // textured fringes, and no rock: the inner shallows stay clean sand
  const seabedAlbedo = (xz, depth, g, { sparse = false } = {}) => {
    const sand = sandAlbedo(xz, g).toVar();
    let alb;
    if (sparse) {
      // (no weed above 3.5 m of water: its four noise taps only where it can grow; with
      // explicit gradients g the taps don't need the whole quad, else they stay outside)
      const weedOn = smoothstep(3.5, 7.0, depth).toVar();
      const body = () => {
        const n1 = noise(xz, g, 0.045, 0.71), n2 = noise(xz, g, 0.13, 0.2), n3 = noise(xz, g, 0.29).toVar();
        const wv = n1.mul(0.65).add(n2.mul(0.35));
        const weed = smoothstep(0.6, 0.74, wv.add(noise(xz, g, 1.3, 0.11).sub(0.5).mul(0.12))).mul(weedOn).mul(0.75);
        const weedCol = mix(vec3(0.1, 0.12, 0.05), vec3(0.2, 0.2, 0.09), n3);
        sand.assign(mix(sand, weedCol, weed.mul(smoothstep(0.2, 0.6, n3.add(0.3)))));
      };
      if (g) If(weedOn.greaterThan(0.0), body); else body();
      alb = sand;
    } else {
      // (weed in clumps a few metres across, not broad ink blotches)
      const n1 = noise(xz, g, 0.045, 0.71), n2 = noise(xz, g, 0.13, 0.2).toVar();
      const n3 = noise(xz, g, 0.29).toVar(), n4 = noise(xz, g, 0.019, 0.37);
      const wv = n1.mul(0.65).add(n2.mul(0.35));
      const weed = smoothstep(0.56, 0.64, wv).mul(smoothstep(1.0, 3.0, depth));
      const rock = smoothstep(0.66, 0.71, n4.mul(0.6).add(n2.mul(0.4))).mul(smoothstep(0.6, 1.8, depth));
      const weedCol = mix(vec3(0.05, 0.07, 0.03), vec3(0.13, 0.12, 0.05), n3);
      const rockCol = mix(vec3(0.16, 0.15, 0.13), vec3(0.32, 0.29, 0.24), n3);
      sand.assign(mix(sand, weedCol, weed.mul(smoothstep(0.2, 0.6, n3.add(0.3)))));
      alb = mix(sand, rockCol, rock);
    }
    return bed.uAlbedoOverride ? mix(alb, bed.uAlbedoOverride.xyz, bed.uAlbedoOverride.w) : alb;
  };

  // Light arriving at the seabed at depth d below the surface, then its albedo response.
  const seabedLit = (xz, depth, sunRad, amb, sunUp, g) => {
    const transmit = exp(bed.uAbsorb.negate().mul(depth));
    const c = mix(1.0, causticAt(xz, depth, g), bed.uCausticAmount);
    const light = sunRad.mul(sunUp).mul(c).mul(0.55).add(amb.mul(0.35)).mul(transmit);
    return seabedAlbedo(xz, depth, g).mul(light);
  };
  return { causticAt, sandAlbedo, seabedDepthAt, seabedAlbedo, seabedLit };
}
