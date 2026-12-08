import * as THREE from 'three/webgpu';
import { swellShapeIntegral } from './spectrumCPU.js';
import { mipStorageTexture } from '../core/mipChain.js';

function makeTarget(N, { mip = false } = {}) {
  const rt = new THREE.RenderTarget(N, N, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    depthBuffer: false,
    generateMipmaps: mip,
  });
  return rt;
}

// The same as a texture the simulation writes from compute (WebGPU): a storage texture,
// its mips written by the simulation too (bake.js bakeKernels). Wrapped as { texture }
// like a render target (with its size), which is all its users read.
const makeStorage = (N, { mip = false } = {}) => ({ texture: mipStorageTexture(N, { mip }), width: N, height: N });

// One wavelength band: its parameters and the textures the shaders sample.
//   displacement (Dx, H, Dz, 1)
//   derivatives  (dH/dx, dH/dz, dDx/dx, dDz/dz), mip-mapped
//   foam         (fresh, squared x slope, aged, squared slope), mip-mapped
export class OceanCascade {
  constructor(renderer, { N = 256, L = 250, kMin = 0, kMax = 1e9, storage = false } = {}) {
    this.N = N;
    this.L = L;
    this.kMin = kMin;
    this.kMax = kMax;
    const make = storage ? makeStorage : makeTarget;
    this.displacement = make(N);
    this.derivatives = make(N, { mip: true });
    this.foam = make(N, { mip: true });
    const anis = renderer.getMaxAnisotropy ? renderer.getMaxAnisotropy() : 16;
    for (const t of [this.derivatives, this.foam]) t.texture.anisotropy = anis;
    // per-band parameters, packed into vec3 uniforms by OceanSimulation
    this.amplitude = 1;
    this.swellScale = 0;
    this.foamThreshold = 0.4;
    // surface drift that carries the foam (about 3% of the wind speed)
    this.drift = new THREE.Vector2();
  }

  // swellHeight: significant height (m, 0 = none); swellWavelength: peak wavelength (m);
  // swellDirection: direction it travels toward (degrees, as windDirection); swellSpread:
  // cos^2s exponent. Only the longest cascade carries swell (its fine wavenumber grid
  // resolves the narrow peak and spread). The shared terms (wind, sea age, swell shape)
  // are set on the simulation; this keeps what differs per band.
  setParams({ wind, amplitude, foamOffset, swell, carriesSwell }) {
    if (wind) { this.drift.copy(wind).multiplyScalar(0.03); this.wind = wind.length(); }
    if (amplitude !== undefined) this.amplitude = amplitude;
    if (swell) this.swellScale = carriesSwell && swell.height > 0 ? (swell.height / 4) ** 2 / (2 * swellShapeIntegral(swell.kp)) : 0;
    // The "coverage" knob (0..1.2) maps to the Jacobian at which crests start to break.
    // The short-wave cascade folds far more readily than the waves that make visible
    // whitecaps (its folds are ripples on the big crests), so it needs a deeper fold.
    // The Jacobian at which crests start to break: a shared offset calibrated against the
    // measured whitecap coverage (OceanSimulation.foamOffset). The short-wave cascade folds
    // far more readily than the waves that make visible whitecaps (its folds are ripples
    // on the big crests), so it needs a deeper fold; the longest one a shallower.
    if (foamOffset !== undefined) this.foamThreshold = 0.72 + foamOffset + (this.L > 500 ? 0.08 : this.L < 20 ? -0.29 : 0);
  }
}
