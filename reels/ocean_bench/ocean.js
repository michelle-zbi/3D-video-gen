// Open Water (the owner's MIT three.js ocean, vendored read-only in ./ow, see ow/SOURCE.txt) as a
// reel backdrop: a WebGPU canvas over the engine's WebGL one, an HDRI sky, and every frame a pure
// function of T.
//
//   const OC = await makeOcean({hdri: '/assets/hdri/x.hdr', preset: {...}});
//   OC.scene.add(myObjects);                       // boats, characters (three.module.js objects work as-is)
//   const sea = await OC.prepare(T, camera, [[x, z], ...]);   // sim at T, probe heights at those points
//   ... pose things from sea ...
//   OC.render(camera);
//
// Determinism (render_fast renders frames out of order across workers):
//  * waves: OceanSimulation's spectrum evolves analytically from sim.time, set to T each frame;
//  * whitecap foam is the one stateful part of the sim (a ping-pong buffer that accumulates and
//    decays): its injection gain is 0, so the buffer stays at zero and nothing carries over;
//  * the sky is set up once at load (ambient readback awaited), then never updated per frame;
//    Sky and PostFX run in their `deterministic` mode (no async light readbacks, exposure snaps
//    every frame, fixed dither);
//  * no splashes, spray, wakes, floaters, weather, caustics or surf (all stateful or unused);
//  * the probe readback is awaited (sampleNow), so boat poses come from this frame's sea.
import * as THREE from 'three/webgpu';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {OceanSimulation} from './ow/src/waves/OceanSimulation.js';
import {Ocean} from './ow/src/surface/Ocean.js';
import {seabedUniforms} from './ow/src/optics/seabedUniforms.js';
import {surfaceUniforms} from './ow/src/surface/uniforms.js';
import {Sky} from './ow/src/sky/Sky.js';
import {SkyIrradiance} from './ow/src/sky/SkyIrradiance.js';
import {Caustics} from './ow/src/optics/Caustics.js';
import {BuoyancyProbe} from './ow/src/interact/Buoyancy.js';
import {PostFX} from './ow/src/core/post/PostFX.js';
import {makeNoise} from './ow/src/core/noiseTexture.js';

const W = 1080, H = 1920;
const DT = 1 / 30;

export async function makeOcean(opts = {}) {
  const P = {
    // 'Golden Hour' / 'Sunset' (demo/presets.js) style inputs; the sun comes from the HDRI
    water: 'open ocean', turbidity: 2.4, cloudType: 'cumulus', clouds: 0,
    windSpeed: 5, windDirection: 160, opposing: 0.3, seaAge: 0.84, seabedDepth: 0, fog: 0.0001,
    toneMapping: 'AgX', agxWhiteEV: 2.5, bloom: 0.4, glare: 0.03, vignette: 0,
    waveHeight: 1, choppiness: 1, whitecaps: 0, foamLifetime: 4, shortWaves: 1, seed: 1,
    exposureEV: 0, hdriGain: 1, sunGain: 1,
    ...(opts.preset || {}),
  };
  const timings = {};
  const t0 = performance.now();

  // ---------- renderer (its own canvas over the engine's WebGL one) ----------
  const canvas = document.createElement('canvas');
  canvas.id = 'gpu';
  canvas.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px`;
  const gl = document.getElementById('gl');
  gl.style.visibility = 'hidden';
  gl.parentNode.insertBefore(canvas, gl.nextSibling);
  const adapter = navigator.gpu ? await navigator.gpu.requestAdapter({powerPreference: 'high-performance'}) : null;
  if (!adapter) throw new Error('ocean_bench needs WebGPU (navigator.gpu)');
  const requiredLimits = {maxSampledTexturesPerShaderStage: Math.min(adapter.limits.maxSampledTexturesPerShaderStage, 32)};
  const renderer = new THREE.WebGPURenderer({canvas, antialias: false, powerPreference: 'high-performance', requiredLimits, trackTimestamp: !!opts.gpuTime});
  await renderer.init();
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const postfx = new PostFX(renderer, {deterministic: true});
  const scene = new THREE.Scene();
  const owCam = new THREE.PerspectiveCamera(50, W / H, 0.05, 30000);

  // ---------- ocean ----------
  const noise = makeNoise();
  const sim = new OceanSimulation(renderer);
  const sky = new Sky({deterministic: true});
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyIrr = new SkyIrradiance(sky);
  const caustics = new Caustics(renderer, sim.cascades[2]);
  const bed = seabedUniforms({noise, caustics});
  const surface = surfaceUniforms();
  surface.quality = {foam: 'high', bed: 'full', split: true};
  surface.uShoreNoise.value = noise;
  const ocean = new Ocean(sim, sky, bed, surface);
  scene.add(ocean);
  const probe = new BuoyancyProbe(renderer, sim, surface);

  // lights for the objects (as demo/main.js + look.js applyLight)
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, {left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 200});
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x0a2030, 0.6);
  scene.add(hemi);

  // ---------- the HDRI: sun direction and sky irradiance measured on the CPU ----------
  const hdr = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(opts.hdri);
  timings.hdriLoad = performance.now() - t0;
  const {width: HW, height: HH, data: HD} = hdr.image;
  let best = -1, bi = 0;
  const lums = new Float32Array(HW * HH);
  for (let i = 0; i < HW * HH; i++) { const l = 0.2126 * HD[i * 4] + 0.7152 * HD[i * 4 + 1] + 0.0722 * HD[i * 4 + 2]; lums[i] = l; if (l > best) { best = l; bi = i; } }
  // equirect pixel -> direction, as three's equirectUv (flipY: row 0 is the top, v = 1)
  const dirOf = (px, py) => { const u = (px + .5) / HW, v = 1 - (py + .5) / HH; const phi = (u - .5) * 2 * Math.PI, lat = (v - .5) * Math.PI;
    return new THREE.Vector3(Math.cos(phi) * Math.cos(lat), Math.sin(lat), Math.sin(phi) * Math.cos(lat)); };
  // the sun: the luminance-weighted centre of the pixels within 50% of the peak
  const sd = new THREE.Vector3();
  for (let py = 0; py < HH; py++) for (let px = 0; px < HW; px++) { const l = lums[py * HW + px]; if (l > best * .5) sd.addScaledVector(dirOf(px, py), l); }
  sd.normalize();
  if (opts.sunDir) sd.copy(opts.sunDir).normalize();
  const sunElev = THREE.MathUtils.radToDeg(Math.asin(sd.y)), sunAz = THREE.MathUtils.radToDeg(Math.atan2(sd.x, sd.z));
  // diffuse sky irradiance on a horizontal plane (sun disc clipped to the 99.5th percentile)
  const sorted = Float32Array.from(lums).sort(); const clip = sorted[Math.floor(sorted.length * .995)];
  const Ehdr = [0, 0, 0];
  for (let py = 0; py < HH / 2; py++) {
    const lat = (1 - (py + .5) / HH - .5) * Math.PI, dw = (2 * Math.PI / HW) * (Math.PI / HH) * Math.cos(lat), cy = Math.sin(lat);
    for (let px = 0; px < HW; px++) { const i = py * HW + px, k = lums[i] > clip ? clip / lums[i] : 1; for (let c = 0; c < 3; c++) Ehdr[c] += HD[i * 4 + c] * k * cy * dw; }
  }

  // ---------- the physical sky's look for that sun (look.js applyLook / applyLight) ----------
  const wind = new THREE.Vector2();
  function applyWaves() {
    const a = THREE.MathUtils.degToRad(P.windDirection);
    wind.set(Math.cos(a), Math.sin(a)).multiplyScalar(P.windSpeed);
    sim.setParams({wind, amplitude: P.waveHeight, choppiness: P.choppiness, longChop: 1, opposing: P.opposing, seaAge: P.seaAge, seed: P.seed,
      whitecaps: P.whitecaps, foamGain: 0, foamDecay: 1 / Math.max(P.foamLifetime, .5), shortWaves: P.shortWaves, peakWavelength: 0,
      swellHeight: P.swellHeight ?? 0, swellWavelength: P.swellWavelength ?? 60, swellDirection: P.swellDirection ?? P.windDirection, swellSpread: 40});
  }
  const uwColor = new THREE.Color();
  function applyLook() {
    const u = sky.uniforms;
    P.sunElevation = sunElev; P.sunAzimuth = sunAz;
    sky.mode = 'lite';
    sky.setSun(sunElev, sunAz);
    sky.applyLook(P);
    u.uSunIntensity.value = P.sunIntensity; u.uSunColor.value.setRGB(...P.sunColor);
    u.uZenith.value.setRGB(...P.zenith); u.uHorizon.value.setRGB(...P.horizon);
    u.uStars.value = P.stars; u.uCloudCover.value = P.clouds; u.uSunDisc.value = Math.cos(THREE.MathUtils.degToRad(P.sunDisc));
    const o = ocean.uniforms;
    o.uFog.value = P.fog; o.uFoamGlow.value = 1; o.uGlitterWiden.value = P.glitterWiden ?? 0; o.uFoamWarm.value = 0; o.uDepth.value = P.seabedDepth;
    o.uCrestGlow.value = 0; o.uFoamAerate.value = 0; o.uCrestFoam.value = 0; ocean.setCapStyle(false); o.uCapLight.value = 1;
    u.uHorizonGlow.value.set(1, 1, 1, 0);
    const pf = postfx.params;
    pf.toneMapping = P.toneMapping; pf.whiteEV = P.agxWhiteEV; pf.autoExposure = P.exposureMode !== 'fixed'; pf.compensation = P.exposureEV;
    pf.bloom = P.bloom; pf.glare = P.glare; pf.vignette = P.vignette; pf.tint = P.lookTint ?? [1, 1, 1];
    if (P.lookContrast != null) pf.contrast = P.lookContrast; if (P.lookSaturation != null) pf.saturation = P.lookSaturation;
    pf.sunElevation = sunElev;
    const water = bed.water.set(P.water);
    bed.uAbsorb.value.fromArray(water.kdRGB(sunElev));
    // applyLight
    const sunUp = THREE.MathUtils.smoothstep(u.uSunDir.value.y, -0.05, 0.15);
    const amb = new THREE.Color(...P.horizon).lerp(new THREE.Color(...P.zenith), 0.6);
    const uw = water.underwater();
    const EdTot = amb.clone().multiplyScalar(Math.PI).add(new THREE.Color(...P.sunColor).multiplyScalar(P.sunIntensity * sunUp * Math.max(u.uSunDir.value.y, 0)));
    uwColor.setRGB(...uw.color).multiply(EdTot);
    o.uUwColor.value.copy(uwColor); o.uUwDensity.value = uw.density;
    sun.color.setRGB(...P.sunColor);
    sun.intensity = P.sunIntensity * 0.6 * sunUp * P.sunGain;
    sun.position.copy(u.uSunDir.value).multiplyScalar(100);
    hemi.color.copy(amb); hemi.intensity = 0.25 + 0.35 * sunUp;
  }
  applyWaves();
  // settle the sky: LUTs, the ambient readback (it moves the exposure), the look again, until stable
  owCam.position.set(0, 2, 0); owCam.updateMatrixWorld();
  for (let i = 0; i < 4; i++) {
    applyLook();
    if (!sky.dirty && i > 0) break;
    sky.update(renderer, owCam, 0);
    if (sky.ambientPending) await sky.ambientPending;
  }
  // the physical sky's own irradiance at this sun, in scene units: what the HDRI is scaled to
  scene.environment = sky.buildEnvironment(renderer, pmrem);
  const Eow = await skyIrr.measure(renderer);
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const k = lum(Eow) / lum(Ehdr) * P.hdriGain;
  for (let i = 0; i < HD.length; i++) if ((i & 3) !== 3) HD[i] *= k;
  hdr.needsUpdate = true;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const envRT = pmrem.fromEquirectangular(hdr);
  scene.environment = envRT.texture;
  scene.background = hdr;
  ocean.setEnvironment(envRT.texture);
  ocean.uniforms.uEdSky.value.set(Ehdr[0] * k, Ehdr[1] * k, Ehdr[2] * k, 1);
  timings.setup = performance.now() - t0;

  // ---------- per frame ----------
  let lastSim = null;
  async function prepare(T, camera, points = []) {
    syncCam(camera);
    // the spectrum at T (analytic in time); foam stays empty (gain 0), so no history matters
    sim.time = T - DT; sim.update(DT);
    surface.uShoreTime.value = T;
    lastSim = T;
    probe.positions[0].set(owCam.position.x, owCam.position.z);
    points.forEach(([x, z], i) => probe.positions[i + 1].set(x, z));
    const s = await probe.sampleNow(owCam.position);
    return points.map((_, i) => ({h: s[(i + 1) * 4], sx: s[(i + 1) * 4 + 1], sz: s[(i + 1) * 4 + 2]}));
  }
  function syncCam(camera) {
    camera.updateMatrixWorld();
    owCam.position.copy(camera.position); owCam.quaternion.copy(camera.quaternion);
    owCam.fov = camera.fov; owCam.aspect = W / H; owCam.near = Math.max(camera.near, 0.05); owCam.far = 30000; owCam.updateProjectionMatrix(); owCam.updateMatrixWorld();
  }
  const exclude = [];
  function render(camera, T) {
    syncCam(camera);
    ocean.update(owCam, T, false);
    scene.updateMatrixWorld();
    // objects behind the surface and mirrored in it (boat, characters)
    ocean.renderBehind(renderer, scene, owCam, exclude, false);
    const target = postfx.target();
    renderer.setRenderTarget(target);
    renderer.render(scene, owCam);
    postfx.render(DT, owCam, sky.uniforms.uExposure.value);
  }
  async function gpuFinish() { await renderer.backend.device.queue.onSubmittedWorkDone(); }
  return {THREE, renderer, scene, camera: owCam, ocean, sim, sky, postfx, probe, sun, hemi, P, render, prepare, gpuFinish, timings,
    sunDir: sd, sunElev, sunAz, hdrScale: k, Ehdr, Eow, canvas};
}
