// Wave-driven caustics by area-ratio splatting onto several depth planes.
// Adapted from Ultra-Water (src/water/Caustics.js, MIT, see NOTICE), itself after Evan
// Wallace's WebGL Water (MIT, 2011).
//
// A grid over the 11.3 m cascade's period is refracted through its slopes onto planes at
// three depths; every landed triangle adds (undisturbed area / landed area) to that
// depth's channel. The result (mipmapped, repeating every 11.3 m) is the direct-sun
// intensity relative to flat water at the slice depth, mean 1 by construction (the mesh
// is watertight, so the splatted energy is the tile's area): it multiplies direct sun.
// Two targets, sized by the sun-disc blur at each depth (~0.7 % of the depth): near R16F
// 512² (2.2 cm texels) with 1.5 m, deep RG16F 256² with 4 m and 10 m. Both are 4x MSAA:
// fold slivers are far thinner than a texel, and point-sampled they hit texel centres
// only now and then, so the lines would break into dots.
// The flat-water landing offset is subtracted, registering the pattern to the surface
// entry point of the sun ray: look up at entryXZ / L (see causticNodes in nodes.js).
//
// Contrast physics the lookup relies on: the focusing grows about linearly with depth
// until the first focus (so the net fades out towards the waterline), the deeper planes
// are focused by longer waves (coarser, broader cells), and past the deepest plane the
// pattern only blurs (one mip per doubling of depth).

import * as THREE from 'three/webgpu';
import { TextureMips } from '../core/mipChain.js';
import {
  Fn, float, vec2, vec3, vec4, uniform, texture, varying, positionGeometry,
  dFdx, dFdy, abs, max, min, clamp, floor, normalize, refract,
} from 'three/tsl';

const ETA = 1 / 1.333;
const MAX_RATIO = 16; // firefly clamp (energy above it is dropped)
const TARGETS = [
  { res: 512, format: THREE.RedFormat },
  { res: 256, format: THREE.RGFormat },
];
// Per slice: target + channel, grid cells per tile, and a margin of cells beyond each
// tile edge covering the largest landing offset (light refracted in from the next tile).
// Deeper slices are focused by longer waves, so they take coarser slope mips.
export const CAUSTIC_SLICES = [
  { depth: 1.5, target: 0, channel: 0, cells: 128, margin: 6 },
  { depth: 4, target: 1, channel: 0, cells: 64, margin: 7 },
  { depth: 10, target: 1, channel: 1, cells: 32, margin: 8 },
];
export const CAUSTIC_NEAR_RES = TARGETS[0].res;

export class Caustics {
  // alternate: one target a frame, the near and the deep in turn (the phone profile: half
  // the passes; each plane then moves at half the frame rate)
  constructor(renderer, cascade, { alternate = false } = {}) {
    this.renderer = renderer;
    this.alternate = alternate;
    this._turn = 0;
    this.cascade = cascade;
    this.L = cascade.L;
    const N = cascade.N;
    // On WebGPU the mips are built by compute from the rendered planes (core/mipChain.js:
    // three.js's generator takes a render pass per level, 19 here); the shaders sample
    // those copies (rgba, the caustics in .r / .rg as before).
    this.computeMips = renderer.backend.isWebGPUBackend === true;
    this.targets = TARGETS.map(({ res, format }) => new THREE.RenderTarget(res, res, {
      type: THREE.HalfFloatType, format, samples: 4,
      minFilter: this.computeMips ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
      depthBuffer: false, generateMipmaps: !this.computeMips,
    }));
    this.mips = this.computeMips ? this.targets.map((rt, i) => new TextureMips(renderer, rt.texture, TARGETS[i].res)) : null;
    const tex = (i) => (this.mips ? this.mips[i].texture : this.targets[i].texture);
    this.texture = tex(0);
    this.textureDeep = tex(1);

    // uStrength: the caustics' contrast (1 = physical; 0 = off). uSunDir: towards the sun.
    const u = (this.uniforms = {
      uStrength: uniform(1),
      uSunDir: uniform(new THREE.Vector3(0, 1, 0)),
    });
    const deriv = texture(cascade.derivatives.texture);

    // slope (dh/dx, dh/dz) of the choppy surface from the derivatives texture
    // (dH/dx, dH/dz, dDx/dx, dDz/dz)
    const slopeAt = (uv, lod) => {
      const d = deriv.sample(uv).level(lod);
      return d.xy.div(max(d.zw.add(1.0), vec2(0.2)));
    };
    // cubic B-spline from 4 bilinear taps (GPU Gems 2, ch. 20). The landed intensity goes
    // with the slope's derivative, which bilinear filtering makes piecewise constant:
    // every slope texel would land as its own bead (the old faceted net).
    const slopeBSpline = (uv, lod, size) => {
      const st = uv.mul(size).sub(0.5);
      const i = floor(st), f = st.sub(i);
      const f2 = f.mul(f), f3 = f2.mul(f);
      const w0 = float(1).sub(f.mul(3)).add(f2.mul(3)).sub(f3).div(6);
      const w1 = float(4).sub(f2.mul(6)).add(f3.mul(3)).div(6);
      const w2 = float(1).add(f.mul(3)).add(f2.mul(3)).sub(f3.mul(3)).div(6);
      const w3 = f3.div(6);
      const g0 = w0.add(w1), g1 = w2.add(w3);
      const h0 = i.sub(0.5).add(w1.div(g0)).div(size), h1 = i.add(1.5).add(w3.div(g1)).div(size);
      const a = slopeAt(h0, lod).mul(g0.x).add(slopeAt(vec2(h1.x, h0.y), lod).mul(g1.x));
      const b = slopeAt(vec2(h0.x, h1.y), lod).mul(g0.x).add(slopeAt(h1, lod).mul(g1.x));
      return a.mul(g0.y).add(b.mul(g1.y));
    };

    this.scenes = TARGETS.map(() => new THREE.Scene());
    for (const { depth, target, channel, cells, margin } of CAUSTIC_SLICES) {
      const res = TARGETS[target].res;
      const lod = Math.max(0, Math.log2(N / cells));
      const size = N / 2 ** lod;
      const span = cells + 2 * margin;
      const m = (margin - 1) / cells;
      // PlaneGeometry vertex: cell coords - span / 2; tile uv at texel centres of mip lod
      const t = positionGeometry.xy.add(0.5 * cells + 0.5).div(cells);
      const s = slopeBSpline(t, lod, size);
      const I = normalize(u.uSunDir).negate();
      const r = refract(I, normalize(vec3(s.x.negate(), 1.0, s.y.negate())), ETA);
      const rf = refract(I, vec3(0.0, 1.0, 0.0), ETA);
      const d = clamp(r.xz.div(max(r.y.negate(), 0.05)).sub(rf.xz.div(max(rf.y.negate(), 0.05))).mul(depth / this.L), -m, m);
      const p = t.add(d);
      const vOld = varying(t.mul(res));
      const material = new THREE.NodeMaterial();
      // (uv v = 0 is the top of a render target on both backends: v runs down in clip space)
      material.vertexNode = vec4(p.x.mul(2.0).sub(1.0), p.y.mul(-2.0).add(1.0), 0.0, 1.0);
      material.side = THREE.DoubleSide; // folds past the focus land flipped
      const mask = [0, 0, 0]; mask[channel] = 1;
      material.fragmentNode = Fn(() => {
        // raster space is the landed space at one texel per pixel, so the landed area is 1
        // and the ratio is the undisturbed area (in texels) per pixel
        const a = dFdx(vOld), b = dFdy(vOld);
        const k = min(abs(a.x.mul(b.y).sub(a.y.mul(b.x))), MAX_RATIO);
        return vec4(vec3(...mask).mul(k), 1.0);
      })();
      material.transparent = true;
      material.blending = THREE.CustomBlending;
      material.blendSrc = THREE.OneFactor;
      material.blendDst = THREE.OneFactor;
      material.blendSrcAlpha = THREE.OneFactor;
      material.blendDstAlpha = THREE.OneFactor;
      material.depthTest = false;
      material.depthWrite = false;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(span, span, span, span), material);
      mesh.frustumCulled = false;
      this.scenes[target].add(mesh);
    }
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._clear = new THREE.Color();
    this.flat = false;
  }

  // once per frame, after the simulation step; sunDir points towards the sun
  update(sunDir) {
    const up = sunDir.y > 0;
    if (!up && this.flat) return;
    this.flat = !up;
    this.uniforms.uSunDir.value.copy(sunDir);
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.getClearColor(this._clear);
    const prevAlpha = r.getClearAlpha();
    // (with the sun down: a flat 1, so nothing is redistributed)
    r.setClearColor(up ? 0x000000 : 0xffffff, 1);
    // (alternating: both targets on the first frame and when the sun sets or rises)
    const only = this.alternate && up && this._wasUp ? (this._turn ^= 1) : -1;
    this._wasUp = up;
    this.targets.forEach((rt, i) => {
      if (only >= 0 && i !== only) return;
      this.scenes[i].visible = up;
      r.setRenderTarget(rt);
      // (on WebGPU, with autoClear, render() clears in its own pass; a separate clear() is
      // another pass, on this 4x MSAA target. The WebGL 2 fallback's render() leaves this
      // multisampled target uncleared, so it keeps the clear.)
      if (!r.autoClear || !r.backend.isWebGPUBackend) r.clear(true, false, false);
      r.render(this.scenes[i], this.camera);
    });
    if (this.mips) r.compute(only >= 0 ? this.mips[only].kernels : [...this.mips[0].kernels, ...this.mips[1].kernels]);
    r.setRenderTarget(prev);
    r.setClearColor(this._clear, prevAlpha);
  }
}
