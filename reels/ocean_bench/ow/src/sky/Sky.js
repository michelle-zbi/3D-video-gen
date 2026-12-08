import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, uniform, texture, texture3D, cubeTexture, max, normalize, dot, pow, fract, atan, asin, sin, cos, clamp, positionLocal, cameraPosition, screenUV, screenCoordinate, uv } from 'three/tsl';
import { skyNodes } from './skyNodes.js';
import { AtmosphereLUTs } from './atmosphere/luts.js';
import { atmosphereNodes } from './atmosphere/sample.js';
import { cloudNodes } from './clouds/march.js';
import { makeCloudNoise } from './clouds/noise.js';
import { farPlaneDome } from './dome.js';
import { LITE_W, LITE_MOVE } from './constants.js';
import { starsAndMoon } from './stars.js';
import { lookSignature, applyLook, computeExposure, ambientAbs, skyStats } from './exposure.js';
import { readAmbient, readSunVisibility } from './readback.js';

// The sky: physically based atmosphere (Atmosphere.js), volumetric cumulus, sun, moon and
// stars.
//   * dome (this.mesh): atmosphere, sun or moon disc and stars per pixel, with the clouds
//     ray-marched at half resolution (this.cloudRT) and composited over them;
//   * a 128^2 cube map of atmosphere + clouds (no sun disc), one face refreshed a frame,
//     that the water reflects (skyNodes().skyClouds) and that lights the floating objects
//     (buildEnvironment, PMREM);
//   * a cloud shadow map: the fraction of sunlight getting through the clouds onto the
//     sea around the camera (skyNodes().sunVisibility), so overcast and cloud shadows
//     dim the sun glitter;
//   * sky.sunVisibility: the same at the camera, for the lights of the objects.
// Call update(renderer, camera, time) once a frame before rendering the scene.
//
// Two modes (sky.mode, presets' `sky` param):
//   * 'full': as above, the clouds drift and are ray-marched every frame (~1.7 ms at
//     1280x720 for the dome's clouds, plus a cube face and the shadows every frame);
//   * 'lite' (the default): the same atmosphere and clouds rendered ONCE, when the light
//     or the camera's position changes (sky.dirty), into a 2048x512 panorama the dome just
//     looks up (plus the sun disc, stars, lightning and sea fog per pixel); the clouds
//     hold still. The water's reflection cube, the cloud shadows and the environment are
//     rendered at the same moments from the same clouds, so the water sees the same
//     radiance as in 'full' (same units, same exposure); per frame the sky costs a
//     texture lookup.
export class Sky {
  // deterministic: no asynchronous readbacks that change the light behind the frame's back
  // (cloud-shadow sun visibility, exposure notifications): the render harness (main.js, ?shot)
  constructor({ deterministic = false } = {}) {
    this.deterministic = deterministic;
    const t0 = performance.now();
    this.noise = makeCloudNoise();
    this.cube = new THREE.CubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cube.texture.minFilter = THREE.LinearFilter;
    this.cloudRT = new THREE.RenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
    this.cloudRT.texture.minFilter = this.cloudRT.texture.magFilter = THREE.LinearFilter;
    this.shadowRT = new THREE.RenderTarget(192, 192, { type: THREE.HalfFloatType, depthBuffer: false });
    this.shadowRT.texture.minFilter = this.shadowRT.texture.magFilter = THREE.LinearFilter;
    this.shadowRT.texture.wrapS = this.shadowRT.texture.wrapT = THREE.ClampToEdgeWrapping;

    // TSL uniform nodes; .value is set like a WebGL uniform
    this.uniforms = {
      uSunDir: uniform(new THREE.Vector3(0.3, 0.5, -0.8).normalize()),
      uSunColor: uniform(new THREE.Color(1, 0.95, 0.88)),
      uZenith: uniform(new THREE.Color(0.14, 0.36, 0.85)),
      uHorizon: uniform(new THREE.Color(0.62, 0.75, 0.9)),
      uSunIntensity: uniform(5),
      uStars: uniform(0),
      uSunDisc: uniform(Math.cos(THREE.MathUtils.degToRad(0.55))),
      // the disc's apparent shape and brightness: vertical/horizontal ratio (refraction
      // squashes a low sun) and an artistic gain on its radiance (1 physical)
      uSunFlat: uniform(1),
      uSunGain: uniform(1),
      uCloudCover: uniform(0.35),
      // clouds drift on their own clock (update() sets it from the simulation time)
      uCloudTime: uniform(0),
      // lightning (Weather.js), 0 most of the time: the luminance of the patch of cloud
      // base a stroke lights (pre-exposed), where (x, z, radius m), its colour, and the
      // illuminance the flash gives at the sea (pre-exposed)
      uFlash: uniform(0),
      uFlashPos: uniform(new THREE.Vector3(0, 0, 2000)),
      uFlashCol: uniform(new THREE.Color(1, 1, 1)),
      uFlashE: uniform(0),
      // rain veil (Weather.js): extinction of the drops too small to draw (1/m), and the
      // radius of the rain shaft round the camera (m)
      uRainExt: uniform(0),
      uRainR: uniform(2000),
      // stylised (w = 0: off; the storm presets): a band of light low on the horizon where
      // the cloud deck ends far off, seen through the haze: rgb its colour as a multiple of
      // the horizon sky's, w its strength, uGlowDir the horizontal direction (x, z) it lies in
      uHorizonGlow: uniform(new THREE.Vector4(1, 1, 1, 0)),
      uGlowDir: uniform(new THREE.Vector2(1, 0)),
      uSeaFog: uniform(0), // sea fog density at sea level (1/m), 0 = none
      uSeaFogH: uniform(25), // its scale height (m)
      // ---- atmosphere and clouds ----
      uHaze: uniform(1), // Mie (aerosol) density scale: 1 clear maritime air, 3+ hazy
      uViewH: uniform(0.02), // viewer altitude for the sky-view LUT (km)
      uSunE: uniform(1), // sun (or moon) illuminance at the top of the atmosphere, pre-exposed
      uWB: uniform(new THREE.Vector3(1, 1, 1)), // camera white-balance gains (linear RGB)
      uExposure: uniform(1), // camera exposure the radiances are pre-multiplied by (1/(cd/m^2))
      uNight: uniform(0), // 1: the light source is the moon
      uOvercast: uniform(0), // 0..1 how much of the sky is a uniform cloud deck
      uDeck: uniform(new THREE.Color(0.4, 0.42, 0.45)), // luminance of that deck's base, pre-exposed
      uCloudBase: uniform(1200),
      uCloudThick: uniform(1100),
      uCloudSigma: uniform(0.045), // extinction of the densest cloud (1/m)
      uCloudWind: uniform(new THREE.Vector2(4, 1.5)), // drift (m/s)
      uCloudMS: uniform(2.0), // multiple-scattering energy compensation (Atmosphere.js)
      uCloudAP: uniform(1), // strength of the aerial perspective on the clouds
      uShadowCenter: uniform(new THREE.Vector2()),
      uShadowSize: uniform(16000),
      // textures (nodes), shared by every material that draws the sky
      tShape: texture3D(this.noise.shape),
      tDetail: texture3D(this.noise.detail),
      tWeather: texture(this.noise.weather),
      tSkyCube: cubeTexture(this.cube.texture),
      uLite: uniform(0), // 1: the dome reads sky and clouds from the lite panorama (mode 'lite')
      tCloudShadow: texture(this.shadowRT.texture),
    };
    const u = this.uniforms;
    this.luts = new AtmosphereLUTs(u);
    u.tTransmittance = this.luts.tTransmittance;
    u.tSkyView = this.luts.tSkyView;
    const atmo = atmosphereNodes(u);
    const clouds = cloudNodes(u, atmo);
    const sky = skyNodes(u);
    this.t0 = t0;

    // ---- clouds for the dome, half resolution ----
    // per-pixel view ray from the main camera's basis (the quad has its own camera)
    this.cam = {
      pos: uniform(new THREE.Vector3()),
      fwd: uniform(new THREE.Vector3(0, 0, -1)),
      right: uniform(new THREE.Vector3(1, 0, 0)),
      up: uniform(new THREE.Vector3(0, 1, 0)),
    };
    const ign = (p) => fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189));
    const cm = new THREE.NodeMaterial();
    cm.fragmentNode = Fn(() => {
      const s = screenUV;
      const ndc = vec2(s.x.mul(2.0).sub(1.0), float(1).sub(s.y.mul(2.0)));
      const d = normalize(this.cam.fwd.add(this.cam.right.mul(ndc.x)).add(this.cam.up.mul(ndc.y))).toVar();
      return clouds.march(this.cam.pos, d, 44, 5, ign(screenCoordinate.xy));
    })();
    cm.depthTest = cm.depthWrite = false;
    this.cloudPass = new THREE.QuadMesh(cm);

    // ---- cloud shadow map ----
    const sm = new THREE.NodeMaterial();
    sm.fragmentNode = Fn(() => {
      const xz = uv().sub(0.5).mul(u.uShadowSize).add(u.uShadowCenter);
      return vec4(clouds.shadow(vec3(xz.x, 0.0, xz.y)), 0.0, 0.0, 1.0);
    })();
    sm.depthTest = sm.depthWrite = false;
    this.shadowPass = new THREE.QuadMesh(sm);

    // ---- cube map: atmosphere + clouds, no sun disc ----
    const cubeMat = new THREE.NodeMaterial();
    cubeMat.fragmentNode = Fn(() => {
      const d0 = normalize(positionLocal);
      const d = normalize(vec3(d0.x, max(d0.y, 0.0), d0.z)).toVar();
      const c = clouds.march(cameraPosition, d, 24, 3, ign(screenCoordinate.xy).mul(0.5).add(0.25)).toVar();
      const col = sky.skyColor(d).mul(c.a).add(c.rgb);
      return vec4(col, c.a.oneMinus());
    })();
    cubeMat.side = THREE.BackSide;
    cubeMat.depthWrite = false;
    cubeMat.depthTest = false;
    this.cubeScene = new THREE.Scene();
    this.cubeMesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), cubeMat);
    this.cubeMesh.frustumCulled = false;
    this.cubeScene.add(this.cubeMesh);
    this.cubeCamera = new THREE.CubeCamera(1, 100, this.cube);
    this.cubeScene.add(this.cubeCamera);

    // ---- lite mode: the dome's sky and clouds, once, into a panorama ----
    // The upper hemisphere, u = azimuth, v = (elevation / 90 deg)^0.75 (more texels toward
    // the horizon, where the clouds are small: ~12 px/deg at 5 deg up, 5.7 px/deg across),
    // seen from liteOrigin, at the dome's march quality. rgb: sky + clouds (no sun disc),
    // a: cloud opacity. Rendered only when the sky changes.
    this.liteRT = new THREE.RenderTarget(LITE_W, LITE_W / 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.liteRT.texture.minFilter = this.liteRT.texture.magFilter = THREE.LinearFilter;
    this.liteRT.texture.wrapS = THREE.RepeatWrapping;
    this.liteRT.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.liteOrigin = uniform(new THREE.Vector3());
    // the panorama's march steps (44; more for a thick deck, whose march dither otherwise
    // shows in it: presets liteSteps. Rendered once per change of light, so cheap)
    this.uLiteSteps = uniform(44, 'int');
    const liteMat = new THREE.NodeMaterial();
    liteMat.fragmentNode = Fn(() => {
      const az = uv().x.mul(2 * Math.PI);
      const el = pow(uv().y, 4 / 3).mul(Math.PI / 2);
      const d = vec3(cos(el).mul(sin(az)), sin(el), cos(el).mul(cos(az))).toVar();
      const c = clouds.march(this.liteOrigin, d, this.uLiteSteps, 5, ign(screenCoordinate.xy).mul(0.5).add(0.25)).toVar();
      const col = sky.skyColor(d).mul(c.a).add(c.rgb);
      return vec4(col, c.a.oneMinus());
    })();
    liteMat.depthTest = liteMat.depthWrite = false;
    this.litePass = new THREE.QuadMesh(liteMat);
    const tLite = texture(this.liteRT.texture);
    const liteUV = (d) => vec2(fract(atan(d.x, d.z).div(2 * Math.PI)), pow(asin(clamp(d.y, 0.0, 1.0)).div(Math.PI / 2), 0.75));

    // ---- the dome ----
    // (positionLocal read in the fragment stage is interpolated from the vertices)
    const vDir = positionLocal;
    const material = new THREE.NodeMaterial();
    material.vertexNode = farPlaneDome();
    const cloudTex = texture(this.cloudRT.texture);
    this.uCloudTexel = uniform(new THREE.Vector2(0.5, 0.5));
    material.fragmentNode = Fn(() => {
      const d0 = normalize(vDir);
      // below the horizon matches the fogged sea
      const d = normalize(vec3(d0.x, max(d0.y, 0.0), d0.z)).toVar();
      const col = sky.sunDisc(d).add(starsAndMoon(u, d)).toVar();
      // c: clouds in front of the sky (rgb: their light, a: transmittance)
      const c = vec4(0.0, 0.0, 0.0, 1.0).toVar();
      If(u.uLite.greaterThan(0.5), () => {
        // lite: sky + clouds from the panorama (alpha = cloud opacity)
        const s = tLite.sample(liteUV(d)).level(0);
        c.assign(vec4(s.rgb, s.a.oneMinus()));
      }).Else(() => {
        // tent-filtered upsampling of the half-resolution clouds (hides the march's dither)
        const o = this.uCloudTexel.mul(0.6);
        c.assign(cloudTex.sample(screenUV).mul(0.4)
          .add(cloudTex.sample(screenUV.add(o)).mul(0.15)).add(cloudTex.sample(screenUV.sub(o)).mul(0.15))
          .add(cloudTex.sample(screenUV.add(vec2(o.x, o.y.negate()))).mul(0.15)).add(cloudTex.sample(screenUV.add(vec2(o.x.negate(), o.y))).mul(0.15)));
        col.addAssign(sky.skyColor(d));
      });
      col.assign(col.mul(c.a).add(c.rgb));
      // lightning lights the cloud base from inside (the clouds, or the overcast deck)
      col.addAssign(sky.flashGlow(cameraPosition, d).mul(max(c.a.oneMinus(), u.uOvercast)));
      const out = sky.seaFogSky(col, cameraPosition, d).toVar();
      If(u.uHorizonGlow.w.greaterThan(0.0), () => { out.addAssign(sky.horizonGlow(d)); });
      return vec4(out, 1.0);
    })();
    material.side = THREE.BackSide;
    material.depthWrite = false;
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;

    this.mode = 'full';
    this.dirty = true;
    this.frame = 0;
    this.sunVisibility = 1;
    this._readPending = false;
    this._v = new THREE.Vector3();
  }

  // 'full' (clouds ray-marched every frame, drifting) or 'lite' (rendered once, static).
  set mode(m) {
    const lite = m === 'lite';
    if (this._mode === m) return;
    this._mode = lite ? 'lite' : 'full';
    this.uniforms.uLite.value = lite ? 1 : 0;
    this.dirty = true;
  }
  get mode() { return this._mode; }

  // Fraction of the sky covered by cloud (0 clear, 1 overcast).
  set cloudCover(v) { this.uniforms.uCloudCover.value = v; this.dirty = true; }
  get cloudCover() { return this.uniforms.uCloudCover.value; }

  setSun(elevationDeg, azimuthDeg) {
    const e = THREE.MathUtils.degToRad(elevationDeg);
    const a = THREE.MathUtils.degToRad(azimuthDeg);
    const d = this.uniforms.uSunDir.value, x = d.x, y = d.y, z = d.z;
    d.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize();
    // (re-render the sky only when the sun actually moved)
    if (d.x !== x || d.y !== y || d.z !== z) this.dirty = true;
  }

  // (sky/exposure.js)
  lookSignature(...args) { return lookSignature.apply(this, args); }

  // (sky/exposure.js)
  applyLook(...args) { return applyLook.apply(this, args); }

  // (sky/exposure.js)
  computeExposure(...args) { return computeExposure.apply(this, args); }

  // (sky/exposure.js)
  ambientAbs(...args) { return ambientAbs.apply(this, args); }

  // (sky/exposure.js)
  skyStats(...args) { return skyStats.apply(this, args); }

  // Per frame, before the scene renders: LUTs when the sun or air changed, the dome's
  // clouds every frame, the cube map and cloud shadows every few frames.
  update(renderer, camera, time) {
    const u = this.uniforms;
    const lite = this._mode === 'lite';
    const now = time ?? (performance.now() - this.t0) / 1000;
    // (lite: the clouds hold still between re-renders: updateLite moves the clock)
    if (!lite) u.uCloudTime.value = now;
    const prev = renderer.getRenderTarget();
    const viewH = THREE.MathUtils.clamp(camera.position.y / 1000, 0.002, 2);
    if (Math.abs(viewH - u.uViewH.value) > 0.05) { u.uViewH.value = viewH; this.dirty = true; }
    if (this.dirty) { this.luts.render(renderer); this.readAmbient(renderer); }
    if (lite) { this.updateLite(renderer, camera, prev, now); return; }

    // camera basis for the half-resolution cloud pass
    const c = this.cam;
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (camera.zoom || 1);
    const tx = ty * camera.aspect;
    c.pos.value.copy(camera.position);
    c.right.value.set(e[0], e[1], e[2]).normalize().multiplyScalar(tx);
    c.up.value.set(e[4], e[5], e[6]).normalize().multiplyScalar(ty);
    c.fwd.value.set(-e[8], -e[9], -e[10]).normalize();
    const size = renderer.getDrawingBufferSize(this._v2 || (this._v2 = new THREE.Vector2()));
    // half resolution, and no wider than 1024 px (hi-dpi screens)
    const scale = Math.min(0.5, 1024 / Math.max(size.x, 1));
    const w = Math.max(1, Math.ceil(size.x * scale)), h = Math.max(1, Math.ceil(size.y * scale));
    if (this.cloudRT.width !== w || this.cloudRT.height !== h) { this.cloudRT.setSize(w, h); this.uCloudTexel.value.set(1 / w, 1 / h); }
    const active = this.mesh.visible;
    if (active) { renderer.setRenderTarget(this.cloudRT); this.cloudPass.render(renderer); }

    // Cube map: all six faces when the sky changed or the camera jumped, otherwise one face
    // a frame as the clouds drift (a full refresh every 6 frames, ~1/6 of the cost each).
    // Cloud shadows with each full turn.
    const jumped = this._lastCube ? this._lastCube.distanceTo(camera.position) > 150 : true;
    this.cubeCamera.position.copy(camera.position);
    this.cubeMesh.position.copy(camera.position);
    this.cubeCamera.updateMatrixWorld();
    if (this.dirty || jumped) {
      this.cubeCamera.update(renderer, this.cubeScene);
      (this._lastCube || (this._lastCube = new THREE.Vector3())).copy(camera.position);
      this.cubeVersion = (this.cubeVersion || 0) + 1;
      this._face = 0;
    } else {
      const f = this._face;
      renderer.setRenderTarget(this.cube, f);
      renderer.render(this.cubeScene, this.cubeCamera.children[f]);
      this._face = (f + 1) % 6;
      if (this._face === 0) this._lastCube.copy(camera.position);
    }
    if (this.dirty || jumped || this._face === 0) {
      const snap = 500;
      u.uShadowCenter.value.set(Math.round(camera.position.x / snap) * snap, Math.round(camera.position.z / snap) * snap);
      renderer.setRenderTarget(this.shadowRT); this.shadowPass.render(renderer);
      this.readSunVisibility(renderer, camera);
    }
    renderer.setRenderTarget(prev);
    this.dirty = false;
    this.frame++;
  }

  // Lite mode, per frame: nothing unless the sky changed (dirty) or the camera moved far
  // enough for the clouds' parallax to show; then the dome's panorama, the water's cube and the
  // cloud shadows, all at once.
  updateLite(renderer, camera, prev, now) {
    const u = this.uniforms;
    const jumped = this._lastCube ? this._lastCube.distanceTo(camera.position) > LITE_MOVE : true;
    if (this.dirty || jumped) {
      // the clouds as they are now (they then hold still until the next re-render)
      u.uCloudTime.value = now;
      this.liteOrigin.value.copy(camera.position);
      renderer.setRenderTarget(this.liteRT); this.litePass.render(renderer);
      this.cubeCamera.position.copy(camera.position);
      this.cubeMesh.position.copy(camera.position);
      this.cubeCamera.updateMatrixWorld();
      this.cubeCamera.update(renderer, this.cubeScene);
      (this._lastCube || (this._lastCube = new THREE.Vector3())).copy(camera.position);
      this.cubeVersion = (this.cubeVersion || 0) + 1;
      this.liteRenders = (this.liteRenders || 0) + 1;
    }
    const snap = 500;
    const cx = Math.round(camera.position.x / snap) * snap, cz = Math.round(camera.position.z / snap) * snap;
    if (this.dirty || jumped || cx !== u.uShadowCenter.value.x || cz !== u.uShadowCenter.value.y) {
      u.uShadowCenter.value.set(cx, cz);
      renderer.setRenderTarget(this.shadowRT); this.shadowPass.render(renderer);
      this.readSunVisibility(renderer, camera);
    }
    renderer.setRenderTarget(prev);
    this.dirty = false;
    this.frame++;
  }

  // (sky/readback.js)
  readAmbient(...args) { return readAmbient.apply(this, args); }

  // (sky/readback.js)
  readSunVisibility(...args) { return readSunVisibility.apply(this, args); }

  // Environment map for the floating objects, rebuilt when the lighting changes.
  buildEnvironment(renderer, pmrem) {
    if (this.dirty || !this.cubeVersion) {
      // make sure the cube holds the current sky
      this.luts.render(renderer);
      this.cubeCamera.update(renderer, this.cubeScene);
      this.cubeVersion = (this.cubeVersion || 0) + 1;
    }
    // Rendered into the same PMREM target every time, so the environment stays the same
    // texture: a new one changes the scene's environment node, whose cache key is part of
    // every render object's, and three.js then rebuilds every material's shaders (about
    // 0.4 s on Shoreline at each change of look or preset).
    this.envRT = pmrem.fromCubemap(this.cube.texture, this.envRT ?? null);
    this.env = this.envRT.texture;
    return this.env;
  }
}
