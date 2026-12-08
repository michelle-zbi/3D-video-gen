// Open Water (the owner's MIT three.js ocean, vendored read-only in reels/ocean_bench/ow, see its SOURCE.txt) as a
// reel backdrop with SEVERAL looks in one page (sunset, dusk, night, dawn). Grown from reels/ocean_bench/ocean.js.
//
//   const OC = await makeOcean({looks: {sunset: {hdri, az, preset}, night: {...}}, preset: {...common}});
//   OC.scene.add(myObjects);
//   OC.useLook('night');                                   // per frame, before prepare(); cheap when unchanged
//   const sea = await OC.prepare(T, camera, [[x, z], ...]);
//   OC.render(camera, T);
//
// Looks: every look is settled once at load (physical sky LUTs, ambient readback awaited, sky irradiance measured, HDRI
// scaled to it) and snapshotted: the sky / ocean / seabed uniforms, PostFX params, the sun/hemi lights, the scaled HDRI.
// useLook() restores a snapshot, re-renders the sky LUTs and the shared PMREM target (same texture object, so no shader
// rebuild) and the wave spectrum for that look's wind. Every input is restored, so a frame depends only on its look, not
// on which look the page drew before (render_fast workers draw contiguous chunks; stills jump around).
// `az` rotates the HDRI about +y so its sun lands at that azimuth (deg, atan2(x, z)); the scene layout stays fixed.
// Determinism as in ocean_bench: waves analytic in T, foam injection 0, no async light readbacks after load.
import * as THREE from 'three/webgpu';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {OceanSimulation} from '/reels/ocean_bench/ow/src/waves/OceanSimulation.js';
import {Ocean} from '/reels/ocean_bench/ow/src/surface/Ocean.js';
import {seabedUniforms} from '/reels/ocean_bench/ow/src/optics/seabedUniforms.js';
import {surfaceUniforms} from '/reels/ocean_bench/ow/src/surface/uniforms.js';
import {Sky} from '/reels/ocean_bench/ow/src/sky/Sky.js';
import {SkyIrradiance} from '/reels/ocean_bench/ow/src/sky/SkyIrradiance.js';
import {Caustics} from '/reels/ocean_bench/ow/src/optics/Caustics.js';
import {BuoyancyProbe} from '/reels/ocean_bench/ow/src/interact/Buoyancy.js';
import {PostFX} from '/reels/ocean_bench/ow/src/core/post/PostFX.js';
import {makeNoise} from '/reels/ocean_bench/ow/src/core/noiseTexture.js';

const W = 1080, H = 1920;
const DT = 1 / 30;
const BASE = {
  water: 'open ocean', turbidity: 2.4, cloudType: 'cumulus', clouds: 0,
  windSpeed: 5, windDirection: 160, opposing: 0.3, seaAge: 0.84, seabedDepth: 0, fog: 0.0001,
  toneMapping: 'AgX', agxWhiteEV: 2.5, bloom: 0.4, glare: 0.03, vignette: 0,
  waveHeight: 1, choppiness: 1, whitecaps: 0, foamLifetime: 4, shortWaves: 1, seed: 1,
  exposureEV: 0, hdriGain: 1, sunGain: 1,
};

// snapshot / restore of uniform maps ({name: {value}}); textures are left alone
function snapU(U) { const o = {}; for (const [k, u] of Object.entries(U)) { if (!u || !('value' in u)) continue; const v = u.value;
  if (v && v.isTexture) continue; o[k] = v && typeof v.clone === 'function' ? v.clone() : v; } return o; }
function restU(U, o) { for (const [k, v] of Object.entries(o)) { const u = U[k]; if (!u) continue; if (v && typeof v.clone === 'function' && u.value && u.value.copy) u.value.copy(v); else u.value = v; } }

export async function makeOcean(opts = {}) {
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
  if (!adapter) throw new Error('funeralboat needs WebGPU (navigator.gpu)');
  const requiredLimits = {maxSampledTexturesPerShaderStage: Math.min(adapter.limits.maxSampledTexturesPerShaderStage, 32)};
  const renderer = new THREE.WebGPURenderer({canvas, antialias: false, powerPreference: 'high-performance', requiredLimits});
  await renderer.init();
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, {left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 300});
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x0a2030, 0.6);
  scene.add(hemi);

  const wind = new THREE.Vector2();
  function applyWaves(P) {
    const a = THREE.MathUtils.degToRad(P.windDirection);
    wind.set(Math.cos(a), Math.sin(a)).multiplyScalar(P.windSpeed);
    sim.setParams({wind, amplitude: P.waveHeight, choppiness: P.choppiness, longChop: 1, opposing: P.opposing, seaAge: P.seaAge, seed: P.seed,
      whitecaps: P.whitecaps, foamGain: 0, foamDecay: 1 / Math.max(P.foamLifetime, .5), shortWaves: P.shortWaves, peakWavelength: 0,
      swellHeight: P.swellHeight ?? 0, swellWavelength: P.swellWavelength ?? 60, swellDirection: P.swellDirection ?? P.windDirection, swellSpread: 40});
  }
  const uwColor = new THREE.Color();
  function applyLook(P, sunElev, sunAz) {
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

  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const LOOKS = {};
  let envRT = null;
  owCam.position.set(0, 2, 0); owCam.updateMatrixWorld();
  for (const [name, L] of Object.entries(opts.looks)) {
    const P = {...BASE, ...(opts.preset || {}), ...(L.preset || {})};
    const hdr = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(L.hdri);
    const {width: HW, height: HH} = hdr.image; let HD = hdr.image.data;
    let best = -1, bi = 0;
    const lumAt = (D, i) => 0.2126 * D[i * 4] + 0.7152 * D[i * 4 + 1] + 0.0722 * D[i * 4 + 2];
    for (let i = 0; i < HW * HH; i++) { const l = lumAt(HD, i); if (l > best) { best = l; bi = i; } }
    const dirOf = (px, py) => { const u = (px + .5) / HW, v = 1 - (py + .5) / HH; const phi = (u - .5) * 2 * Math.PI, lat = (v - .5) * Math.PI;
      return new THREE.Vector3(Math.cos(phi) * Math.cos(lat), Math.sin(lat), Math.sin(phi) * Math.cos(lat)); };
    const sunDirOf = () => { const sd = new THREE.Vector3(); for (let py = 0; py < HH; py++) for (let px = 0; px < HW; px++) { const l = lumAt(HD, py * HW + px); if (l > best * .5) sd.addScaledVector(dirOf(px, py), l); } return sd.normalize(); };
    let sd = sunDirOf();
    if (L.az != null) {   // rotate the panorama (column shift) so the sun sits at azimuth L.az
      const cur = Math.atan2(sd.x, sd.z), want = THREE.MathUtils.degToRad(L.az);
      // azimuth atan2(x,z) with x = cos(phi), z = sin(phi): az = atan2(cos phi, sin phi) = pi/2 - phi -> phi = pi/2 - az; u = phi/2pi + .5
      let dphi = (Math.PI / 2 - want) - (Math.PI / 2 - cur);
      const shift = Math.round(dphi / (2 * Math.PI) * HW);
      const ND = new Float32Array(HD.length);
      for (let py = 0; py < HH; py++) for (let px = 0; px < HW; px++) { const nx = ((px + shift) % HW + HW) % HW; const a = (py * HW + px) * 4, b = (py * HW + nx) * 4;
        ND[b] = HD[a]; ND[b + 1] = HD[a + 1]; ND[b + 2] = HD[a + 2]; ND[b + 3] = HD[a + 3]; }
      HD = hdr.image.data = ND; sd = sunDirOf();
    }
    if (L.sunElev != null) {   // override the sun's elevation for the physical sky (e.g. night: moon as a low 'sun')
      const az = Math.atan2(sd.x, sd.z), e = THREE.MathUtils.degToRad(L.sunElev); sd.set(Math.cos(e) * Math.sin(az), Math.sin(e), Math.cos(e) * Math.cos(az));
    }
    const sunElev = THREE.MathUtils.radToDeg(Math.asin(sd.y)), sunAz = THREE.MathUtils.radToDeg(Math.atan2(sd.x, sd.z));
    const lums = new Float32Array(HW * HH); for (let i = 0; i < HW * HH; i++) lums[i] = lumAt(HD, i);
    const sorted = Float32Array.from(lums).sort(); const clip = sorted[Math.floor(sorted.length * .995)];
    const Ehdr = [0, 0, 0];
    for (let py = 0; py < HH / 2; py++) {
      const lat = (1 - (py + .5) / HH - .5) * Math.PI, dw = (2 * Math.PI / HW) * (Math.PI / HH) * Math.cos(lat), cy = Math.sin(lat);
      for (let px = 0; px < HW; px++) { const i = py * HW + px, k = lums[i] > clip ? clip / lums[i] : 1; for (let c = 0; c < 3; c++) Ehdr[c] += HD[i * 4 + c] * k * cy * dw; }
    }
    applyWaves(P);
    sky.dirty = true;
    for (let i = 0; i < 4; i++) {
      applyLook(P, sunElev, sunAz);
      if (!sky.dirty && i > 0) break;
      sky.update(renderer, owCam, 0);
      if (sky.ambientPending) await sky.ambientPending;
    }
    scene.environment = sky.buildEnvironment(renderer, pmrem);
    const Eow = await skyIrr.measure(renderer);
    const k = lum(Eow) / lum(Ehdr) * P.hdriGain;
    for (let i = 0; i < HD.length; i++) if ((i & 3) !== 3) HD[i] *= k;
    hdr.needsUpdate = true;
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    LOOKS[name] = {P, hdr, sunElev, sunAz, sunDir: sd.clone(), k, Ehdr: Ehdr.map(x => x * k),
      sky: snapU(sky.uniforms), oc: snapU(ocean.uniforms), absorb: bed.uAbsorb.value.clone(), pf: JSON.parse(JSON.stringify(postfx.params)),
      sunC: sun.color.clone(), sunI: sun.intensity, sunP: sun.position.clone(), hemiC: hemi.color.clone(), hemiI: hemi.intensity};
    timings['look_' + name] = performance.now() - t0;
  }
  // after load: no more asynchronous light readbacks (they would land behind a frame's back)
  sky.readAmbient = () => {};
  envRT = pmrem.fromEquirectangular(LOOKS[Object.keys(LOOKS)[0]].hdr);
  scene.environment = envRT.texture;
  ocean.setEnvironment(envRT.texture);

  let cur = null;
  function useLook(name) {
    if (cur === name) return LOOKS[name];
    const L = LOOKS[name]; cur = name;
    restU(sky.uniforms, L.sky); restU(ocean.uniforms, L.oc); bed.uAbsorb.value.copy(L.absorb);
    Object.assign(postfx.params, JSON.parse(JSON.stringify(L.pf)));
    sun.color.copy(L.sunC); sun.intensity = L.sunI; sun.position.copy(L.sunP); hemi.color.copy(L.hemiC); hemi.intensity = L.hemiI;
    sky.luts.render(renderer);
    pmrem.fromEquirectangular(L.hdr, envRT);
    scene.background = L.hdr;
    ocean.uniforms.uEdSky.value.set(L.Ehdr[0], L.Ehdr[1], L.Ehdr[2], 1);
    applyWaves(L.P);
    return L;
  }
  timings.setup = performance.now() - t0;

  // ---------- per frame ----------
  async function prepare(T, camera, points = []) {
    syncCam(camera);
    sim.time = T - DT; sim.update(DT);
    surface.uShoreTime.value = T;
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
    ocean.renderBehind(renderer, scene, owCam, exclude, false);
    const target = postfx.target();
    renderer.setRenderTarget(target);
    renderer.render(scene, owCam);
    postfx.render(DT, owCam, sky.uniforms.uExposure.value);
  }
  async function gpuFinish() { await renderer.backend.device.queue.onSubmittedWorkDone(); }
  return {THREE, renderer, scene, camera: owCam, ocean, sim, sky, postfx, probe, sun, hemi, LOOKS, useLook, render, prepare, gpuFinish, timings, canvas, exclude,
    get look() { return cur; }};
}
