import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { Grid } from '../core/grid.js';
import { spreadIntegral, elfouhaily } from './spectrumCPU.js';
import { calibratedOffset } from '../foam/calibration.js';
import { OceanCascade } from './OceanCascade.js';
import { pickCascade } from './pick.js';
import { initKernel, spectrumKernel } from './spectrum.js';
import { fftKernel } from './fftKernel.js';
import { foamKernel } from '../foam/whitecapSim.js';
import { bakePasses, bakeKernels } from './bake.js';

// GPU FFT ocean, ported from David Li's "waves" (MIT, 2014) to Three.js, here as TSL
// passes for WebGPURenderer (compute on WebGPU, fragment passes on the WebGL 2
// fallback; see gpgpu.js).
//
// Changes from the original:
//  * Multiple cascades (Crest-style wavelength bands) instead of one 250 m patch,
//    so tiling is hidden and detail goes down to ~10 cm.
//  * Deterministic, time-based phases from a seeded Gaussian spectrum
//    (h0 e^{iwt} + conj(h0(-k)) e^{-iwt}), so two clients with the same seed and
//    clock see identical waves. The original integrated random phases per frame.
//  * Fixed two spectrum bugs from the original: the JONSWAP peak-sharpening term
//    divided by 2 and then multiplied by sigma^2, and the dispersion relation in
//    the phase shader read k*k/KM*KM instead of (k/KM)^2.
//  * Derivative and Jacobian passes for normals and persistent whitecap foam.
//
// GPU layout: every per-texel stage is one pass over all three cascades at once, on a
// 3N x N grid (gpgpu.js) with one N x N tile per cascade. Each stage is a TSL function
// of (cascade, x, y) returning the texel's new value.
// The FFT is a radix-4 Stockham (Van Loan, "Computational Frameworks for the FFT",
// 1992): N = 256 takes 4 passes per direction instead of 8 radix-2 ones. A frame is
// 10 passes: spectrum, 8 FFT stages, foam. The results are then baked into mip-mapped,
// anisotropically filtered half-float textures (one small fragment pass per texture)
// because the surface shader needs hardware filtering and mips.

// Three bands chosen so their repeat lengths don't line up (hides tiling). Each band hands
// over at the next cascade's first full ring of lattice modes (|k| = 2 x 2pi/L): below it
// the coarser cascade's dense lattice carries the waves, so no wavelength falls between
// the two (a cut at 2pi/48 left 37-48 m waves out of both).
const ring = (L) => (4 * Math.PI) / L;
export const DEFAULT_CASCADES = [
  { L: 1600, kMin: 0, kMax: ring(73) },
  { L: 73, kMin: ring(73), kMax: ring(11.3) },
  { L: 11.3, kMin: ring(11.3), kMax: 1e9 },
];

export class OceanSimulation {
  constructor(renderer, { N = 256, cascades = DEFAULT_CASCADES } = {}) {
    if (cascades.length !== 3) throw new Error('OceanSimulation: three cascades expected');
    this.renderer = renderer;
    this.N = N;
    // (on WebGPU the cascades' textures are storage textures, written by compute: bake.js)
    const storage = renderer.backend.isWebGPUBackend === true;
    this.cascades = cascades.map((c) => new OceanCascade(renderer, { N, ...c, storage }));
    this.time = 0;
    this.dirty = true;
    this.swell = { height: 0, wavelength: 60, direction: 0, spread: 40, kp: (2 * Math.PI) / 60 };

    const c = this.cascades;
    const v3 = (f) => new THREE.Vector3(f(c[0]), f(c[1]), f(c[2]));
    this.u = {
      L: uniform(v3((x) => x.L)),
      kMin: uniform(v3((x) => x.kMin)),
      kMax: uniform(v3((x) => x.kMax)),
      amp: uniform(new THREE.Vector3(1, 1, 1)),
      swellScale: uniform(new THREE.Vector3()),
      threshold: uniform(new THREE.Vector3(0.4, 0.4, 0.4)),
      wind: uniform(new THREE.Vector2(10, 10)),
      opposing: uniform(0.3),
      omega: uniform(0.84),
      seed: uniform(1),
      swell: uniform(new THREE.Vector4(0, 0.1, 1, 0)), // (unused, peak wavenumber, direction xz)
      swellS: uniform(40),
      swellNs: uniform(1),
      time: uniform(0),
      chop: uniform(1.2),
      chopLong: uniform(1),   // multiplier on the longest cascade's chop (swellChop)
      dt: uniform(0.016),
      gain: uniform(1.5),
      decay: uniform(0.35),
      drift: uniform(new THREE.Vector2()),
      // slope variance below the simulation's resolution, (upwind, crosswind): subgridSlopes
      subgrid: uniform(new THREE.Vector2(0.01, 0.008)),
      // the wind ripples' share of it, (upwind, crosswind), and their amplitude on the
      // shortest cascade's texture (subgridSlopes, surface/ripples.js)
      rippleVar: uniform(new THREE.Vector2(0.004, 0.003)),
      rippleAmp: uniform(1),
    };

    this.grid = new Grid(renderer, 3 * N, N);
    // h0 (h0(k), conj h0(-k)); two complex sequences per texel (Dx + iH, Dz) ping-ponged
    // through the FFT; whitecap foam ping-ponged from frame to frame
    this.h0 = this.field();
    this.bufA = this.field();
    this.bufB = this.field();
    this.foamBuf = [this.field(), this.field()];
    this.foamFlip = 0;

    this.kInit = this.initKernel();
    this.kSpectrum = this.spectrumKernel();
    // radix-4 stages while they fit, then one radix-2 if needed (N a power of 2)
    const stages = [];
    for (let Ns = 1; Ns < N; Ns *= (N / Ns) % 4 === 0 ? 4 : 2) stages.push([Ns, (N / Ns) % 4 === 0 ? 4 : 2]);
    this.kFFT = [];
    let src = this.bufA, dst = this.bufB;
    for (const horizontal of [true, false]) for (const [Ns, R] of stages) {
      this.kFFT.push(this.fftKernel(src, dst, Ns, R, horizontal));
      [src, dst] = [dst, src];
    }
    this.result = src; // (Dx, H, Dz, ~0) after the inverse transform
    this.kFoam = [this.foamKernel(this.foamBuf[0], this.foamBuf[1]), this.foamKernel(this.foamBuf[1], this.foamBuf[0])];
    if (storage) {
      // (for each side of the foam ping-pong, the kernels in order, as Grid.run takes them)
      const k = bakeKernels.call(this);
      const run = (kernel) => Object.assign(() => renderer.compute(kernel), { kernel });
      this.bakeRuns = [0, 1].map((side) => [...k.level0.map((l) => run(l[side])), ...k.mips.map(run)]);
    } else this.bake = this.bakePasses();
  }

  // A vec4 per texel of all three cascades: one 3N x N grid, a tile per cascade.
  field() {
    return this.grid.field();
  }
  // Texel (x, y) of cascade c of a field (ints, already wrapped into 0..N-1).
  load(f, c, x, y) {
    return this.grid.load(f, c.mul(this.N).add(x), y);
  }
  // A pass that writes body(c, x, y) to every texel of field `out`. Returns run().
  pass(out, body) {
    const N = this.N;
    return this.grid.pass(out, (gx, gy) => body(gx.div(N).toVar(), gx.mod(N).toVar(), gy));
  }

  // The value of a vec3 uniform for cascade c (waves/pick.js).
  static pick(v, c) {
    return pickCascade(v, c);
  }

  // (waves/spectrum.js)
  initKernel(...args) { return initKernel.apply(this, args); }

  // (waves/spectrum.js)
  spectrumKernel(...args) { return spectrumKernel.apply(this, args); }

  // (waves/fftKernel.js)
  fftKernel(...args) { return fftKernel.apply(this, args); }

  // (foam/whitecapSim.js)
  foamKernel(...args) { return foamKernel.apply(this, args); }

  // (waves/bake.js)
  bakePasses(...args) { return bakePasses.apply(this, args); }

  // p.shortWaves (default 1) scales the shortest cascade (waves under ~6 m). The
  // measured slope budget of the physical spectrum puts 55-75% of the surface's slope
  // variance in that band at any wind (the saturation range), which is right for open
  // water seen up close; < 1 stands for a surface where short waves are suppressed
  // (sheltered water, natural surface films, short waves riding on a swell).
  // peakWavelength (m), if given, sets the wind sea's peak instead of seaAge: inverse
  // wave age Omega = U10 sqrt(k_p / g).
  setParams(p) {
    const u = this.u;
    if (p.shortWaves !== undefined) this.shortWaves = p.shortWaves;
    if (p.amplitude !== undefined) this.amplitude = p.amplitude;
    if (p.wind) u.wind.value.copy(p.wind);
    if (p.opposing !== undefined) u.opposing.value = p.opposing;
    if (p.seaAge !== undefined) u.omega.value = p.seaAge;
    if (p.peakWavelength > 0) {
      const U = Math.max(u.wind.value.length(), 0.5);
      u.omega.value = THREE.MathUtils.clamp(U * Math.sqrt((2 * Math.PI) / p.peakWavelength / 9.81), 0.84, 5);
    }
    let swell = null;
    if (p.swellHeight !== undefined || p.swellWavelength !== undefined || p.swellDirection !== undefined || p.swellSpread !== undefined) {
      const sw = this.swell;
      if (p.swellHeight !== undefined) sw.height = p.swellHeight;
      if (p.swellWavelength !== undefined) sw.wavelength = p.swellWavelength;
      if (p.swellDirection !== undefined) sw.direction = p.swellDirection;
      if (p.swellSpread !== undefined) sw.spread = p.swellSpread;
      sw.kp = (2 * Math.PI) / sw.wavelength;
      const a = THREE.MathUtils.degToRad(sw.direction);
      u.swell.value.set(0, sw.kp, Math.cos(a), Math.sin(a));
      u.swellS.value = sw.spread;
      // integral of cos^2s(theta/2) over the circle is 2 sqrt(pi) G(s+1/2) / G(s+1)
      u.swellNs.value = 1 / spreadIntegral(sw.spread);
      swell = sw;
    }
    if (p.seed !== undefined) u.seed.value = p.seed;
    if (p.choppiness !== undefined) u.chop.value = p.choppiness;
    if (p.longChop !== undefined) u.chopLong.value = p.longChop;
    if (p.foamGain !== undefined) u.gain.value = p.foamGain * 2.5;
    if (p.foamDecay !== undefined) u.decay.value = p.foamDecay;

    const longest = Math.max(...this.cascades.map((c) => c.L)), shortest = Math.min(...this.cascades.map((c) => c.L));
    for (const c of this.cascades) {
      // (each mode and its mirror both add the spectrum's variance, hence the 1/2 in
      // swellScale: measured Hs matches the requested one to within 1%)
      const q = { wind: p.wind, amplitude: p.amplitude, foamOffset: this.foamOffset(p.whitecaps), swell, carriesSwell: c.L === longest };
      if (c.L === shortest && this.amplitude !== undefined) q.amplitude = this.amplitude * (this.shortWaves ?? 1);
      c.setParams(q);
    }
    const c = this.cascades;
    u.amp.value.set(c[0].amplitude, c[1].amplitude, c[2].amplitude);
    u.swellScale.value.set(c[0].swellScale, c[1].swellScale, c[2].swellScale);
    u.threshold.value.set(c[0].foamThreshold, c[1].foamThreshold, c[2].foamThreshold);
    u.drift.value.copy(c[0].drift);
    this.dirty = true;
    this.subgridSlopes();
  }

  // Breaking-threshold offset that gives the observed active-whitecap coverage for this
  // wind and sea state: W = 3.84e-6 U^3.41 (Monahan & O'Muircheartaigh 1980), times
  // `whitecaps` (1 = that law). See FOAM_CALIBRATION.
  foamOffset(whitecaps = this.whitecaps ?? 1) {
    this.whitecaps = whitecaps;
    if (this.foamOffsetOverride !== undefined) return this.foamOffsetOverride;
    return calibratedOffset(this.u.wind.value.length(), this.u.omega.value, whitecaps);
  }

  update(dt) {
    this.time += dt;
    const r = this.renderer, u = this.u;
    const prev = r.getRenderTarget();
    u.time.value = this.time;
    u.dt.value = Math.min(dt, 0.1);
    const f = this.foamFlip;
    // (WebGPU: the baking into the cascades' textures and their mips joins the same
    // compute pass)
    this.grid.run([...(this.dirty ? [this.kInit] : []), this.kSpectrum, ...this.kFFT, this.kFoam[f], ...(this.bakeRuns ? this.bakeRuns[1 - f] : [])]);
    this.dirty = false;
    this.foamFlip = 1 - f;
    if (this.bakeRuns) return;

    for (const p of this.bake) {
      r.setRenderTarget(p.cascade.displacement);
      p.disp.render(r);
      r.setRenderTarget(p.cascade.derivatives);
      p.deriv.render(r);
      if (p.foam) {
        r.setRenderTarget(p.cascade.foam);
        p.foam[1 - f].render(r);
      }
    }
    r.setRenderTarget(prev);
  }

  // Slope variance of the spectrum beyond the shortest wave the cascades resolve (cascade
  // 2's Nyquist, k = pi N / L, ~71 rad/m) up to capillary scales, upwind and crosswind:
  // what the shading adds as sub-grid roughness. Integrated from the same Elfouhaily et al.
  // (1997) model the GPU evaluates, split by its spreading contrast Delta(k) (cos 2phi
  // spreading: <cos^2> = (1 + Delta/2) / 2). Resolved plus this matches Cox & Munk (1954).
  subgridSlopes() {
    const w = this.u.wind.value, U = Math.max(w.length(), 0.5), Om = this.u.omega.value;
    const k0 = (Math.PI * this.N) / Math.min(...this.cascades.map((c) => c.L)), k1 = 8000, n = 2000;
    const amp2 = (this.amplitude ?? 1) ** 2 * (this.shortWaves ?? 1) ** 2;
    // slope variance (upwind, crosswind) of the spectrum between wavenumbers ka and kb
    const band = (ka, kb) => {
      let up = 0, cross = 0;
      for (let i = 0; i < n; i++) {
        const k = ka * (kb / ka) ** ((i + 0.5) / n), dk = (k * Math.log(kb / ka)) / n;
        const { B, Delta } = elfouhaily(k, U, Om);
        const s = (B / k) * dk * amp2;   // k^2 x the omnidirectional spectrum k^-3 B
        up += s * 0.5 * (1 + Delta / 2);
        cross += s * 0.5 * (1 - Delta / 2);
      }
      return [up, cross];
    };
    const [up, cross] = band(k0, k1);
    this.u.subgrid.value.set(up, cross);
    // the wind ripples (surface/ripples.js): the three octaves just below the shortest
    // cascade (wavelengths ~1.1-8.8 cm), drawn near the camera as a copy of that cascade
    // shrunk RIPPLE_SCALE times and band-passed to its own three shortest octaves. Its
    // amplitude makes the copy carry the slope variance the spectrum has there; that
    // variance (rippleVar) leaves the sub-grid roughness wherever the ripples are drawn.
    const r = band(k0, k0 * 8), c2 = band(k0 / 8, k0);
    this.u.rippleVar.value.set(r[0], r[1]);
    this.u.rippleAmp.value = Math.sqrt((r[0] + r[1]) / Math.max(c2[0] + c2[1], 1e-9));
  }

}
