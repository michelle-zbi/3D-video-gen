// Grid passes for the simulations (ocean FFT, boat wakes): a vec4 per cell of a W x H
// grid, updated by passes written once as a TSL function of the cell (x, y) that returns
// the cell's new value.
//  * WebGPU: each pass is a compute dispatch, fields are storage buffers.
//  * WebGL 2 fallback: each pass is a fragment pass, fields are float render targets.
//    three.js can emulate compute on WebGL with transform feedback (one instanced point
//    per thread, buffer reads through texture copies), but that is several times slower
//    than plain fragment passes there.
// Cells are only read with integer loads (no filtering), so both behave the same.

import * as THREE from 'three/webgpu';
import { Fn, int, ivec2, texture, instancedArray, instanceIndex, screenCoordinate } from 'three/tsl';

export class Grid {
  constructor(renderer, width, height = width) {
    this.renderer = renderer;
    this.width = width;
    this.height = height;
    this.compute = renderer.backend.isWebGPUBackend === true;
  }

  // A vec4 per cell. type 'vec2': a field that only ever holds two values (half the
  // memory traffic on WebGPU; the WebGL 2 fallback keeps RGBA targets). Its passes still
  // return a vec4, of which .xy is kept.
  field(type = 'vec4') {
    const { width, height } = this;
    if (this.compute) return { buf: instancedArray(width * height, type), type };
    const rt = new THREE.RenderTarget(width, height, {
      type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthBuffer: false, generateMipmaps: false,
    });
    return { rt, tex: texture(rt.texture) };
  }

  // Cell (x, y) of a field (int nodes, inside the grid).
  load(f, x, y) {
    return f.buf ? f.buf.element(y.mul(this.width).add(x)) : f.tex.load(ivec2(x, y));
  }

  // A pass that writes body(x, y) to every cell of field `out`. Returns run().
  pass(out, body) {
    const { width, height, renderer: r } = this;
    if (this.compute) {
      const kernel = Fn(() => {
        const i = int(instanceIndex).toVar();
        const v = body(i.mod(width).toVar(), i.div(width).toVar());
        out.buf.element(i).assign(out.type === 'vec2' ? v.xy : v);
      })().compute(width * height);
      const run = () => r.compute(kernel);
      run.kernel = kernel;
      return run;
    }
    const quad = this.quad(Fn(() => {
      // three.js orients fragment positions and texel loads alike on both backends
      const p = ivec2(screenCoordinate.xy).toVar();
      return body(p.x, p.y);
    })());
    return () => { r.setRenderTarget(out.rt); quad.render(r); };
  }

  // Run several passes in order. On WebGPU consecutive compute passes go to the GPU in
  // one call (one compute pass, one submit: each dispatch's writes are visible to the
  // next), which saves the per-call CPU cost of dozens of small dispatches a frame.
  // (The fragment passes of the WebGL fallback switch the render target: it is restored
  // afterwards, so callers don't inherit the last pass's target.)
  run(passes) {
    let batch = [];
    const prev = this.compute ? null : this.renderer.getRenderTarget();
    const flush = () => { if (batch.length) this.renderer.compute(batch); batch = []; };
    for (const p of passes) {
      if (p.kernel) batch.push(p.kernel);
      else { flush(); p(); }
    }
    flush();
    if (!this.compute) this.renderer.setRenderTarget(prev);
  }

  // A fullscreen fragment pass with the given output node.
  quad(node) {
    const m = new THREE.NodeMaterial();
    m.fragmentNode = node;
    m.depthTest = m.depthWrite = false;
    return new THREE.QuadMesh(m);
  }
}
