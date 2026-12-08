import * as THREE from 'three/webgpu';

// GPU readbacks of the sky (Sky.readAmbient, readSunVisibility), called with `this` the Sky.

// Zenith and mean horizon colour of the physical sky, read back from the sky-view LUT
// when it changes: uZenith / uHorizon (the water's ambient light, spray, fog) then
// follow the sky instead of fixed preset colours.
export function readAmbient(renderer) {
  // (the render harness wants frames that depend only on the scene, not on when an
  // asynchronous readback lands: it awaits this.ambientPending before it renders the
  // frames it keeps. The CPU fallback in ambientAbs() knows nothing of twilight: before
  // sunrise it lit the foam and the sea's haze up to 40x too bright.)
  if (!renderer.readRenderTargetPixelsAsync) return;
  const rt = this.luts.skyView, W = rt.width, H = rt.height;
  const token = (this._ambToken = (this._ambToken || 0) + 1);
  this.ambientPending = renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, H).then((px) => {
    if (token !== this._ambToken) return;
    // half floats come back as uint16; rows come back flipped on the WebGL backend
    const flip = renderer.backend.isWebGLBackend === true;
    const f0 = px instanceof Uint16Array ? (i) => THREE.DataUtils.fromHalfFloat(px[i]) : (i) => px[i];
    const f = flip ? (i) => { const p = i >> 2, x = p % W, y = (p / W) | 0; return f0(((H - 1 - y) * W + x) * 4 + (i & 3)); } : f0;
    const at = (x, y) => { const i = (y * W + x) * 4; return [f(i), f(i + 1), f(i + 2)]; };
    const avgRow = (y) => {
      const acc = [0, 0, 0];
      const N = 24;
      for (let k = 0; k < N; k++) {
        // uniform in azimuth: x = sqrt((1 - cos(phi)) / 2)
        const phi = ((k + 0.5) / N) * Math.PI;
        const x = Math.min(W - 1, Math.round(Math.sqrt((1 - Math.cos(phi)) / 2) * (W - 1)));
        const c = at(x, y);
        for (let j = 0; j < 3; j++) acc[j] += c[j] / N;
      }
      return acc;
    };
    // rows: v = 0 zenith, v = 0.5 horizon
    // "horizon" for ambient light: a few degrees up, where most of the low sky's light
    // comes from (the last half degree is a thin band of extreme colour at sunset)
    const rowAt = (elevDeg) => Math.round(0.5 * (1 - Math.sqrt(Math.max(elevDeg, 0) / 90)) * (H - 1));
    const zen = avgRow(0), hor = [avgRow(rowAt(3)), avgRow(rowAt(8))].reduce((a, b) => a.map((v, i) => (v + b[i]) / 2));
    const colAt = (phiDeg) => Math.min(W - 1, Math.round(Math.sqrt((1 - Math.cos(THREE.MathUtils.degToRad(phiDeg))) / 2) * (W - 1)));
    // diffuse horizontal irradiance per unit top-of-atmosphere illuminance:
    // integral of L cos(theta) over the upper hemisphere (azimuth symmetric about the sun)
    let Ed = 0;
    const EdRGB = [0, 0, 0];
    const NZ = 24, NA = 24;
    for (let i = 0; i < NZ; i++) {
      const th = ((i + 0.5) / NZ) * (Math.PI / 2);
      const elev = 90 - THREE.MathUtils.radToDeg(th);
      const y = rowAt(elev);
      for (let j = 0; j < NA; j++) {
        const c = at(colAt(((j + 0.5) / NA) * 180), y);
        const wgt = Math.cos(th) * Math.sin(th) * (Math.PI / 2 / NZ) * (Math.PI / NA) * 2;
        Ed += (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) * wgt;
        for (let k = 0; k < 3; k++) EdRGB[k] += c[k] * wgt;
      }
    }
    const prevZ = this._amb?.zen;
    this._ambChanged = !prevZ || zen.some((v, i) => Math.abs(v - prevZ[i]) > 0.03 * Math.max(prevZ[i], 1e-6));
    this._amb = { zen, hor, EdUnit: Ed, EdRGB, side90: at(colAt(90), rowAt(5)), anti: at(colAt(180), rowAt(5)), toSun: at(colAt(0), rowAt(5)) };
    this.computeExposure(true);
  }).catch(() => {});
}

// Cloud shadow at the camera, read back asynchronously for the objects' sun light.
export function readSunVisibility(renderer, camera) {
  if (this.deterministic || this._readPending || !renderer.readRenderTargetPixelsAsync) return;
  const u = this.uniforms;
  const N = this.shadowRT.width;
  const x = THREE.MathUtils.clamp(Math.round(((camera.position.x - u.uShadowCenter.value.x) / u.uShadowSize.value + 0.5) * N), 0, N - 1);
  const y = THREE.MathUtils.clamp(Math.round(((camera.position.z - u.uShadowCenter.value.y) / u.uShadowSize.value + 0.5) * N), 0, N - 1);
  this._readPending = true;
  renderer.readRenderTargetPixelsAsync(this.shadowRT, 0, 0, N, N)
    .then((px) => {
      // half floats come back as uint16; rows flipped on the WebGL backend
      const flip = renderer.backend.isWebGLBackend === true;
      const f0 = px instanceof Uint16Array ? (i) => THREE.DataUtils.fromHalfFloat(px[i]) : (i) => px[i];
      const f = flip ? (i) => { const p = i >> 2, xx = p % N, yy = (p / N) | 0; return f0(((N - 1 - yy) * N + xx) * 4 + (i & 3)); } : f0;
      const at = f((y * N + x) * 4);
      // the mean over the ~4 km around the camera: the light the scene as a whole gets
      // (for exposure and white balance, which shouldn't jump as a cloud shadow passes)
      let sum = 0, n = 0;
      const r = Math.round(N / 8);
      for (let j = Math.max(y - r, 0); j <= Math.min(y + r, N - 1); j += 2) for (let i = Math.max(x - r, 0); i <= Math.min(x + r, N - 1); i += 2) { sum += f((j * N + i) * 4); n++; }
      if (Number.isFinite(at)) this.sunVisibility = THREE.MathUtils.clamp(at, 0, 1);
      const mean = THREE.MathUtils.clamp(sum / Math.max(n, 1), 0, 1);
      if (Number.isFinite(mean)) {
        const v0 = this.sunVisibilityMean;
        this.sunVisibilityMean = mean;
        if (v0 == null || Math.abs(mean - v0) > 0.05) this.computeExposure(true);
      }
    })
    .catch(() => {})
    .finally(() => { this._readPending = false; });
}
