import * as THREE from 'three/webgpu';
import { Fn, int, ivec2, instanceIndex, instancedArray, packHalf2x16, texture, textureStore, unpackHalf2x16, vec4 } from 'three/tsl';

// Mip chains built by compute (WebGPU). three.js generates a render target's mips with a
// render pass per level, and on Apple GPUs every render pass costs about 70 us whatever
// its size: a 256^2 texture's 8 levels took ~0.6 ms a frame. Here the levels are compute
// dispatches, which all go in one compute pass.
//
// Each level is the 2x2 box average of the level above (the filter three.js's generator
// applies). The levels are also kept in a storage buffer (a "pyramid", levels one after
// the other), which the next level reads, as half floats like the texture holds them.

// Where each level starts in a pyramid of an N x N base (offset[levels] = its length).
export function pyramidOffsets(N) {
  const levels = Math.log2(N) + 1;
  const offset = [0];
  for (let k = 1; k <= levels; k++) offset.push(offset[k - 1] + (N >> (k - 1)) ** 2);
  return offset;
}

export const toHalf = (v) => vec4(unpackHalf2x16(packHalf2x16(v.xy)), unpackHalf2x16(packHalf2x16(v.zw)));

// A storage texture (rgba16float) with a full mip chain, filtered like a render target's.
export function mipStorageTexture(N, { wrap = THREE.RepeatWrapping, mip = true } = {}) {
  const t = new THREE.StorageTexture(N, N);
  t.type = THREE.HalfFloatType;
  t.format = THREE.RGBAFormat;
  t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = wrap;
  t.generateMipmaps = mip;
  t.mipmapsAutoUpdate = false;   // (the kernels below write them)
  return t;
}

// The kernels for levels 1.. of N x N fields [{ tex, pyr }] whose level 0 is already in
// both tex and pyr (pyr from pyramidBuffer). One kernel per level, all fields at once.
export function pyramidBuffer(N) {
  return instancedArray(pyramidOffsets(N).at(-1), 'vec4');
}
export function mipKernels(fields, N) {
  const offset = pyramidOffsets(N), levels = offset.length - 1, kernels = [];
  for (let k = 1; k < levels; k++) {
    const M = N >> k, P = 2 * M;
    kernels.push(Fn(() => {
      const i = int(instanceIndex).toVar();
      const x = i.mod(M).toVar(), y = i.div(M).toVar();
      const src = int(offset[k - 1]).add(y.mul(2 * P)).add(x.mul(2)).toVar();
      for (const { tex, pyr } of fields) {
        const v = pyr.element(src).add(pyr.element(src.add(1))).add(pyr.element(src.add(P))).add(pyr.element(src.add(P + 1))).mul(0.25).toVar();
        textureStore(tex, ivec2(x, y), v).setMipLevel(k);
        pyr.element(i.add(offset[k])).assign(toHalf(v));
      }
    })().compute(M * M));
  }
  return kernels;
}

// A mip-mapped copy of a render target's texture (N x N), rebuilt by update() after each
// render into it: .texture is what shaders sample.
export class TextureMips {
  constructor(renderer, source, N, { wrap = THREE.RepeatWrapping } = {}) {
    this.renderer = renderer;
    this.texture = mipStorageTexture(N, { wrap });
    const field = { tex: this.texture, pyr: pyramidBuffer(N) };
    const src = texture(source);
    const copy = Fn(() => {
      const i = int(instanceIndex).toVar();
      const p = ivec2(i.mod(N), i.div(N)).toVar();
      const v = src.load(p).toVar();
      textureStore(field.tex, p, v);
      field.pyr.element(i).assign(toHalf(v));
    })().compute(N * N);
    this.kernels = [copy, ...mipKernels([field], N)];
  }

  update() {
    this.renderer.compute(this.kernels);
  }
}
