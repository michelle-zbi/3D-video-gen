import * as THREE from 'three/webgpu';
import { float, vec2, uniform, texture, textureLoad, clamp } from 'three/tsl';
import { shoreWaveNodes } from '../surf/shoreWaves.js';
import { EnvNodes } from '../core/EnvNodes.js';
import { skyNodes } from '../sky/skyNodes.js';
import { shaftNodes } from '../optics/lightShafts.js';
import { seabedNodes } from '../optics/seabedNodes.js';
import { surfaceNodes } from '../wakes/wakeSampling.js';
import { shoreNodes } from '../surf/shoreField.js';
import { cascadeUniforms } from '../waves/sample.js';
import { surfaceUniforms } from './uniforms.js';
import { radialGrid } from './radialGrid.js';
import { makeSurfaceMaterial } from './material.js';
import { renderBehind, ensurePasses } from '../interact/ObjectPasses.js';

// (The 'waves' surf mode's shading here, the shore foam, breaking lips, thin wash and
// waterline, is adapted from Ultra-Water's src/water/OceanSurface.js,
// https://github.com/Humpalumps/Ultra-Water, MIT, Copyright (c) 2026 Humpalumps; see NOTICE.)


export class Ocean extends THREE.Mesh {
  constructor(sim, sky, bed, surface = surfaceUniforms()) {
    const u = {
      uCenter: uniform(new THREE.Vector3()),
      uUwColor: uniform(new THREE.Color(0.0, 0.05, 0.07)),
      uUwDensity: uniform(0.06),
      uFog: uniform(0.00006),
      uDepth: uniform(0),
      uFoamOpacity: uniform(1),
      // sun glitter as discrete facets (0 = the smooth lobe; Ultra-Water's default 0.6)
      uGlint: uniform(0.8),
      // artistic (1 / 0 physical): the backlit glow of foam looking towards a low sun, and
      // extra slope variance widening the sun's glitter path (radians^2)
      uFoamGlow: uniform(1), uGlitterWiden: uniform(0),
      // artistic (0 physical): the shore foam's sky light warmed towards the sun's colour
      uFoamWarm: uniform(0),
      uWindDrift: uniform(new THREE.Vector2(0.3, 0)),
      uUnder: uniform(0),
      // test hook (harness/physics): w = 1 replaces the sky the water sees (reflection and
      // ambient) by a uniform radiance rgb
      uSkyOverride: uniform(new THREE.Vector4(1, 1, 1, 0)),
      // test hook: 1 leaves the mirrored sky (and objects) out, to measure the water body
      uNoReflection: uniform(0),
      uObjOn: uniform(0),
      uReflOn: uniform(0),
      uReflVP: uniform(new THREE.Matrix4()),     // the mirrored camera's view-projection
      uShadowOn: uniform(0),
      uShadowVP: uniform(new THREE.Matrix4()),   // the sun's orthographic view-projection
      uTime: uniform(0),
      uSSS: uniform(1),
      // stylised (0 = physical; the storm presets): the crests' green glow in diffuse light
      // (sky light through the thin tops of big waves), and the turquoise of water stirred
      // full of bubbles under the whitecaps' foam
      uCrestGlow: uniform(0), uFoamAerate: uniform(0),
      // stylised (0 = off): the crests of the longest waves break white too (whitecaps.js)
      uCrestFoam: uniform(0),
      // 1: whitecaps drawn like the surf's whitewater (capFoam.js), the storm presets
      uCapStyle: uniform(0), uCapLight: uniform(1),
      // the sky's diffuse irradiance at the sea (scene units; main.js from Sky.skyStats);
      // w = 0: fall back to pi x the ambient radiance
      uEdSky: uniform(new THREE.Vector4(0, 0, 0, 0)),
      // rain rings (Weather.js fills these in; uCell 0 = no rain)
      rain: {
        uCell: uniform(0), uPeriod: uniform(1), uSpeed: uniform(0.23), uK: uniform(370),
        uLife: uniform(0.25), uSlope: uniform(0.3),
      },
    };
    const cas = cascadeUniforms(sim);
    const s = sky.uniforms;
    const skyN = skyNodes(s);
    const bedN = seabedNodes(bed);
    const { shaftLight } = shaftNodes(s, bed);
    const { wakeAt, wakeSlope } = surfaceNodes(surface);
    const shore = shoreNodes(surface);
    const sw = shoreWaveNodes(surface, bed.uNoise);
    // the rock patches' shallow-water surf round the reef and the islet (RockPatch.js), or null
    const rp = surface.rockPatch || null;
    // (the 1600 m cascade's foam is left out: its 6 m texels only ever added soft grey plates)
    const foamTex = [1, 2].map((i) => texture(sim.cascades[i].foam.texture));
    const envRef = { nodes: new EnvNodes() };   // the sky's PMREM lookup (built with the shader), swapped when it is rebuilt (setEnvironment)

    // The objects' pre-passes (renderBehind), packed side by side in one texture to spare
    // the surface shader a sampler: left half, what lies behind the surface (rgb colour,
    // a: view depth in m, 1e4 where empty); right half, the objects in the sea's mirror
    // (rgb, a: coverage).
    const objPacked = new THREE.RenderTarget(2, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const packed = texture(objPacked.texture);
    const halfTexel = uniform(0.5);   // half a texel of the packed width, in uv (renderBehind)
    const objTex = { sample: (uv) => packed.sample(vec2(clamp(uv.x, 0.0, 1.0).mul(0.5).min(float(0.5).sub(halfTexel)), uv.y)) };
    const reflTex = { sample: (uv) => packed.sample(vec2(clamp(uv.x, 0.0, 1.0).mul(0.5).add(0.5).max(float(0.5).add(halfTexel)), uv.y)) };
    // Objects' footprint seen from the sun (a: coverage), for their shadow on the seabed
    const shadowTarget = new THREE.RenderTarget(1024, 1024, { depthBuffer: true });
    const shadowTex = texture(shadowTarget.texture);

    // The surface material, in two variants: W = false for the open sea and the surf
    // simulation (Surf.js), W = true for the procedural shore waves (shoreWaves.js). Each
    // compiles only its own surf code (setSurfMode swaps them), so neither pays in registers
    // for the other's.
    // Optionally (surface.quality.bed 'half', ?seabed=half) the seabed seen through the island's
    // shallows is shaded at half the scene's resolution (renderBed; the surface upsamples it
    // edge-aware): ~1 ms of ~10-15 at 1512 x 850, but its caustics come out visibly softer
    // up close, so per pixel is the default.
    const bedLow = surface.quality?.bed === 'half';
    const bedTarget = new THREE.RenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    // (read texel by texel, without a sampler (nearest filtering): the surface shader has used all 16)
    const bedTex = textureLoad(bedTarget.texture);
    const bedSize = uniform(new THREE.Vector2(2, 2));
    const ctx = { u, sim, sky, bed, surface, cas, s, skyN, bedN, shaftLight, wakeAt, wakeSlope, shore, sw, rp, foamTex, envRef, objTex, reflTex, shadowTex, bedTex, bedSize };
    const makeMaterial = (W, cap = false, pass = bedLow ? 'low' : null, region = null) => makeSurfaceMaterial(ctx, W, cap, pass, region);
    // The 'waves' surface in two regions (surface.quality.split, default on; ?split=0 off): the
    // open sea beyond the shore waves' reach drawn by a pipeline compiled without them, the
    // rock patches and the shore foam (material.js seaRegion), the rest by the full one. Two
    // draws of the same grid, each discarding the other's pixels: the same picture, and the
    // open sea's pixels no longer pay for the shore's shading.
    const split = surface.quality?.split !== false;

    super(radialGrid(), makeMaterial(false));
    this.makeMaterial = makeMaterial;
    this.split = split;
    this.materials = { solver: this.material, waves: null, cap: null, wavesSea: null };
    // the open sea's draw: a mesh of the same grid, shown with the 'waves' surface
    this.seaMesh = new THREE.Mesh(this.geometry, this.material);
    this.seaMesh.frustumCulled = false;
    this.seaMesh.renderOrder = 1;
    this.seaMesh.visible = false;
    this.add(this.seaMesh);
    this._waves = false; this._cap = false;
    this.sunDir = s.uSunDir;
    this.envRef = envRef;
    this.sim = sim;
    this.uniforms = u;
    this.surface = surface;
    this.objPacked = objPacked;
    this.halfTexel = halfTexel;
    this.shadowTarget = shadowTarget;
    this.bedLow = bedLow;
    this.bedTarget = bedTarget;
    this.bedSize = bedSize;
    this.bedMaterials = new Map();
    this.frustumCulled = false;
    this.renderOrder = 1;
  }

  // Pre-passes of the objects in the water (interact/ObjectPasses.js).
  renderBehind(...args) { return renderBehind.apply(this, args); }

  // Targets and materials for renderBehind, made the first time something is in the water.
  ensurePasses() { return ensurePasses.call(this); }

  // Surface material for the surf mode: true, the procedural shore waves; false, the open
  // sea and the surf simulation. (The shore-waves variant is built the first time.)
  setSurfMode(waves) {
    this._waves = waves;
    this._pick();
  }

  // The storm whitecaps (capFoam.js, uniforms.uCapStyle): the open sea's material with them
  // compiled in, built the first time a preset asks for them (this.onMaterial(material), if
  // set, is called with it: the scene's fog hook, as for the first material).
  setCapStyle(on) {
    this._cap = on;
    this.uniforms.uCapStyle.value = on ? 1 : 0;
    this._pick();
  }

  _pick() {
    const m = this.materials;
    if (this._waves && !m.waves) {
      m.waves = this.makeMaterial(true, false, undefined, this.split ? 'shore' : null);
      if (this.split) m.wavesSea = this.makeMaterial(true, false, undefined, 'sea');
      this.setEnvironment(this.env);
    }
    if (!this._waves && this._cap && !m.cap) { m.cap = this.makeMaterial(false, true); this.onMaterial?.(m.cap); this.setEnvironment(this.env); }
    this.material = this._waves ? m.waves : this._cap ? m.cap : m.solver;
    this.seaMesh.visible = this._waves && this.split;
    if (m.wavesSea) this.seaMesh.material = m.wavesSea;
  }

  // The lower-resolution pass of the seabed under the shallows (material.js 'bed'), before
  // the scene is drawn into its w x h target: the surface alone, at half its resolution.
  renderBed(renderer, camera, w, h, underwater) {
    if (!this.bedLow || this.surface.uShore.value < 0.5 || underwater || !this.visible) return;
    const bw = Math.max(Math.round(w / 2), 1), bh = Math.max(Math.round(h / 2), 1);
    if (this.bedTarget.width !== bw || this.bedTarget.height !== bh) this.bedTarget.setSize(bw, bh);
    this.bedSize.value.set(bw, bh);
    const main = this.material;
    let m = this.bedMaterials.get(main);
    if (!m) { m = this.makeMaterial(main === this.materials.waves, main === this.materials.cap, 'bed'); this.bedMaterials.set(main, m); this.setEnvironment(this.env); }
    const prevTarget = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
    const prevColor = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    this.material = m;
    // (the bed pass shades the whole surface itself: the open sea's mesh stays out of it)
    const seaShown = this.seaMesh.visible;
    this.seaMesh.visible = false;
    renderer.setRenderTarget(this.bedTarget);
    renderer.setClearColor(0x000000, -1);
    renderer.autoClear = true;
    renderer.render(this, camera);
    renderer.setClearColor(prevColor, prevAlpha);
    renderer.autoClear = prevAuto;
    renderer.setRenderTarget(prevTarget);
    this.material = main;
    this.seaMesh.visible = seaShown;
  }

  // The sky's environment map was rebuilt (main.js, after sky.buildEnvironment).
  setEnvironment(env) {
    this.env = env;
    if (env) for (const n of this.envRef.nodes) n.value = env;
  }

  update(camera, time, underwater) {
    const u = this.uniforms;
    // the foam pattern drifts and streaks along the wind (OceanCascade.drift)
    u.uWindDrift.value.copy(this.sim.cascades[1].drift).multiplyScalar(2.0);
    // snap the grid centre to limit vertex swimming as the camera moves
    u.uCenter.value.set(Math.round(camera.position.x), 0, Math.round(camera.position.z));
    u.uTime.value = time;
    u.uUnder.value = underwater ? 1 : 0;
    // the open sea's draw only when some of it can be in view (surface.shoreCore: a disk
    // where none of it lies)
    if (this._waves && this.split) this.seaMesh.visible = !this.allInShoreCore(camera);
  }

  // True when every bit of water the camera can see lies inside surface.shoreCore ({ x, z, r }:
  // a disk wholly in the shore region), so the open sea's draw would discard all of it. The
  // water in view lies within the frustum between y = -6 and +6 m (the waves' reach), its grid
  // up to ~25 m from where it is drawn (the waves' horizontal push; the classification is at
  // the undisplaced grid point): the corners of that slab's cut through the frustum, within
  // r - 25 m of the centre, put all of it (a convex hull) inside the disk.
  allInShoreCore(camera) {
    const C = this.surface.shoreCore;
    if (!C || !(C.r > 0)) return false;
    camera.updateMatrixWorld();
    const o = camera.position, d = this._d || (this._d = new THREE.Vector3());
    const R = C.r - 25, inside = (x, z) => Math.hypot(x - C.x, z - C.z) <= R;
    if (o.y < -6 || (o.y <= 6 && !inside(o.x, o.z))) return false;
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      d.set(x, y, 0.5).unproject(camera).sub(o).normalize();
      if (d.y > -1e-3) return false;
      for (const h of [-6, 6]) {
        if (o.y <= h) continue;
        const t = (h - o.y) / d.y;
        if (!inside(o.x + d.x * t, o.z + d.z * t)) return false;
      }
    }
    return true;
  }
}
