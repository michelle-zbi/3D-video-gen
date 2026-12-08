import * as THREE from 'three/webgpu';
import { Fn, If, Discard, float, vec2, vec3, vec4, clamp, length, wgslFn } from 'three/tsl';
import { surfaceVertex } from './displacement.js';
import { sampleDerivatives, surfaceSlope } from './slope.js';
import { wakeShading } from '../wakes/wakeShading.js';
import { surfaceLighting } from '../sky/lighting.js';
import { whitecaps } from '../foam/whitecaps.js';
import { solverFoam } from '../surf/solverFoam.js';
import { wakeFoam } from '../foam/wakeFoam.js';
import { shoreFoamSources } from '../surf/foamSources.js';
import { surfaceRoughness } from '../optics/roughness.js';
import { reflectionAndGlint, composeAbove } from './shadeAbove.js';
import { waterBody, bedLight } from './waterBody.js';
import { refractedBed, seabedLookThrough } from '../optics/lookThrough.js';
import { objectShadow } from '../interact/objectShadow.js';
import { shoreLookThrough, shoreLookThroughLow } from '../surf/shoreLookThrough.js';
import { objectRefraction } from '../interact/objectRefraction.js';
import { waterlineBlend } from '../surf/waterline.js';
import { foamShading } from '../foam/foamShading.js';
import { capFoam } from '../foam/capFoam.js';
import { shoreFoamPattern } from '../foam/shoreFoam.js';
import { shoreDebugViews } from '../surf/debugViews.js';
import { aerialPerspective } from '../sky/aerial.js';
import { underside } from '../optics/underside.js';

// The surface material (Ocean.js): the vertex stage, then the fragment stage's blocks in a
// fixed order. Each block takes the frame `fr` (the shader's shared nodes `ctx`, the
// varyings, and every value an earlier block returned) and returns its own values, which
// later blocks read; blocks that only assign to existing variables return nothing.
// The order of the calls is the order of the generated shader code: keep it.
// ctx: { u, sim, sky, bed, surface, cas, s, skyN, bedN, shaftLight, wakeAt, wakeSlope,
// shore, sw, rp, foamTex, envRef, objTex, reflTex, shadowTex }; W: the procedural shore
// waves' variant ('waves' surf mode) or the open sea and surf simulation's.
// cap: compile the storm whitecaps (capFoam.js) in; a variant of its own so the other
// presets' shader stays exactly as it was.
// pass: null, the surface; 'bed', the lower-resolution pass of the seabed seen through the
// shallows (Ocean.renderBed: rgb the water-leaving light over the bed, a the refracted
// path length or -1); 'low', the surface reading that pass instead of shading the bed itself.
// region ('waves' only): null, the whole surface; 'sea', only the open sea beyond the shore
// waves' reach, compiled without the shore waves, the rock patches and the shore foam; 'shore',
// the rest (see seaRegion). The two are drawn as two meshes of the same grid (Ocean.js): the
// open sea's pixels run the smaller pipeline, and come out the same.
export function makeSurfaceMaterial(ctx, W, cap = false, pass = null, region = null) {
  const vf = { ...ctx, W };
  // ---- vertex: displaced radial grid ----
  Object.assign(vf, surfaceVertex(vf));
  const { u, surface, wp0, disp } = vf;

  const material = new THREE.NodeMaterial();
  material.positionNode = wp0.add(disp);
  material.side = THREE.DoubleSide;
  material.alphaToCoverage = pass !== 'bed';

  // (the harness's timing hooks, harness/perf-variants.mjs: globalThis.__owSkip.look,
  // .foampat leave those blocks out of a material built while they are set)
  const SK = globalThis.__owSkip || {};
  const shade = (fr) => {
    Object.assign(fr, sampleDerivatives(fr));
    Object.assign(fr, wakeShading(fr));
    Object.assign(fr, surfaceSlope(fr));
    Object.assign(fr, surfaceLighting(fr));
    // ---- foam: one model for whitecaps, boat wakes and surf ----
    if (pass === 'bed') {
      // (the bed pass: only what the look-through reads; the foam, gloss and the water
      // body's own light are the surface's)
      Object.assign(fr, shoreFoamSources(fr));
      Object.assign(fr, bedLight(fr));
      Object.assign(fr, refractedBed(fr));
      Object.assign(fr, objectShadow(fr));
      const { found, t } = shoreLookThrough(fr);
      return vec4(fr.body, found.greaterThan(0.5).select(t, -1.0));
    }
    Object.assign(fr, whitecaps(fr));
    solverFoam(fr);
    wakeFoam(fr);
    Object.assign(fr, shoreFoamSources(fr));
    Object.assign(fr, surfaceRoughness(fr));
    If(u.uUnder.lessThan(0.5), () => {
      // ---------------- seen from above ----------------
      Object.assign(fr, reflectionAndGlint(fr));
      Object.assign(fr, waterBody(fr));
      Object.assign(fr, refractedBed(fr));
      Object.assign(fr, objectShadow(fr));
      If(surface.uShore.greaterThan(0.5), () => {
        if (SK.look) return;
        if (pass === 'low') shoreLookThroughLow(fr); else shoreLookThrough(fr);
      }).ElseIf(u.uDepth.greaterThan(0.0), () => {
        seabedLookThrough(fr);
      });
      objectRefraction(fr);
      waterlineBlend(fr);
      Object.assign(fr, composeAbove(fr));
      Object.assign(fr, foamShading(fr));
      if (cap) capFoam(fr);
      // (none in the open sea: no shore foam reaches it)
      if (!fr.sea && !SK.foampat) shoreFoamPattern(fr);
      // (the debug views only when asked for, surface.debugViews: main.js ?shoredebug)
      if (surface.debugViews !== false) shoreDebugViews(fr);
      Object.assign(fr, aerialPerspective(fr));
    }).Else(() => {
      // ---------------- seen from below (Snell's window) ----------------
      underside(fr);
    });

    // (a sun glint off a near-mirror facet can exceed the half-float range of the target:
    // Inf there tone-maps to black and odd hues)
    // (and never negative: a negative channel tone-maps to a saturated, wrong hue)
    return vec4(clamp(fr.col, vec3(0.0), vec3(6e4)), fr.edgeA);
  };
  material.fragmentNode = Fn(() => {
    if (!W || !region || pass === 'bed') return shade({ ...vf });
    // The region split: each 2 x 2 quad of pixels goes whole to one of the two pipelines (the
    // other discards it and skips its shading), so the derivatives inside stay those of four
    // pixels that all ran.
    const trA0 = vf.sw.shoreSample(vf.vUndisp).toVar();
    const inSea = quadAll({ s: seaRegion(vf, vf.vUndisp, trA0) }).greaterThan(0.5);
    const keep = region === 'sea' ? inSea : inSea.not();
    const out = vec4(0.0).toVar();
    If(keep.not(), () => { Discard(); });
    If(keep, () => { out.assign(shade({ ...vf, trA0, sea: region === 'sea' })); });
    return out;
  })();
  return material;
}

// 1 if all four pixels of this one's 2 x 2 quad have s = 1 (s 0 or 1): fine derivatives
// along x pair it with its row's neighbour, then along y with the other row's pair.
// (Called where the control flow is uniform, at the top of the fragment stage.)
const quadAll = wgslFn(`fn owQuadAll(s: f32) -> f32 {
  let a = s * (1.0 - abs(dpdxFine(s)));
  return a * (1.0 - abs(dpdyFine(a)));
}`);

// The open sea, for the region split (1 there, else 0): where the shore waves are nothing
// (shoreWaves.js: their envelope is 0 from 180 m off the coast), outside every rock patch
// (RockPatches.sample: 0 outside its cells) and beyond the rocks' churned skirts
// (foamSources.js), so the shore foam is nothing too. There the 'sea' pipeline, compiled
// without them, computes what the full one does.
// trA: shoreSample(xz) (ground height, coast distance, ...).
function seaRegion(fr, xz, trA) {
  const { rp, surface } = fr;
  let sea = trA.y.greaterThanEqual(180.0);
  for (const P of rp?.list ?? []) {
    const c = xz.sub(P.originU).div(P.dx);
    sea = sea.and(c.x.lessThanEqual(2.0).or(c.y.lessThanEqual(2.0)).or(c.x.greaterThanEqual(P.nx - 2)).or(c.y.greaterThanEqual(P.ny - 2)));
  }
  const R = surface.shoreRocks;
  if (R) for (const rk of [R.islet, R.reef]) sea = sea.and(length(xz.sub(vec2(rk.x, rk.z))).greaterThanEqual(rk.r * 2.5 + 16));
  return sea.select(float(1.0), float(0.0));
}
