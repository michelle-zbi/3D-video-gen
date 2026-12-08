import * as THREE from 'three/webgpu';
import { Fn, Loop, float, vec2, vec3, vec4, uniform, uniformArray, instancedArray, instanceIndex, length, max } from 'three/tsl';
import { cascadeUniforms } from '../waves/sample.js';
import { surfaceUniforms } from '../surface/uniforms.js';
import { surfaceNodes } from '../wakes/wakeSampling.js';
import { shoreNodes } from '../surf/shoreField.js';
import { shoreWaveNodes } from '../surf/shoreWaves.js';

const MAX_PROBES = 32;

// Samples the exact GPU wave field at a few world positions and reads them back.
// Because waves also move sideways, a fixed-point iteration finds the undisplaced
// point whose displaced position lands on the probe. One compute thread per probe
// writes (height, slope x, slope z) to a small storage buffer, read back without
// stalling the GPU (renderer.getArrayBufferAsync). Boat wakes and the rings floating
// objects make are included, and near the island the simulated surf (Surf.js) with the
// wind waves damped in the shallows.
export class BuoyancyProbe {
  constructor(renderer, sim, surface = surfaceUniforms()) {
    this.renderer = renderer;
    this.max = MAX_PROBES;
    this.positions = Array.from({ length: MAX_PROBES }, () => new THREE.Vector2());
    this.out = new Float32Array(MAX_PROBES * 4);
    const cas = cascadeUniforms(sim);
    const { wakeAt, wakeSlope } = surfaceNodes(surface);
    const shore = shoreNodes(surface);
    const sw = shoreWaveNodes(surface);
    const wavesOn = surface.uWavesOn.greaterThan(0.5);
    const scaleAt = (xz) => shore.waveScale(shore.terrainAt(xz).x.negate());
    // near the island: the procedural shore waves ('waves' surf mode, shoreWaves.js; a 0.5 m
    // cell, about a hull's sampling) or the simulated surf (Surf.js)
    const disp = (xz, f) => wavesOn.select(
      cas.oceanDisp(xz, f.mul(sw.cascadeDamp(shore.terrainAt(xz).x.negate()))).add(sw.waves(xz, 0.5, null, { shading: false }).disp),
      cas.oceanDisp(xz, f).mul(scaleAt(xz)).add(vec3(0.0, shore.surfAt(xz).x, 0.0))).add(vec3(0.0, wakeAt(xz).r, 0.0));
    const probes = uniformArray(this.positions, 'vec2');
    this.cam = uniform(new THREE.Vector3());
    this.result = instancedArray(MAX_PROBES, 'vec4');
    this.kernel = Fn(() => {
      const p = probes.element(instanceIndex).toVar();
      const f = cas.cascadeFade(length(p.sub(this.cam.xz))).toVar();
      const x = vec2(p).toVar();
      Loop(4, () => { x.assign(p.sub(disp(x, f).xz)); });
      const d = disp(x, f);
      // the slope of the same surface disp() moves: in 'waves' mode the open-sea cascades
      // damped as there plus the shore waves' slope, else the scaled sea plus the solver's
      // (adding both, and scaling where disp damps, tilted floaters near shore wrongly)
      const fw = wavesOn.select(f.mul(sw.cascadeDamp(shore.terrainAt(x).x.negate())), f);
      const ds = cas.oceanDeriv(x, fw).toVar();
      const slope = vec2(ds.x.div(max(ds.z.add(1.0), 0.2)), ds.y.div(max(ds.w.add(1.0), 0.2))).mul(wavesOn.select(float(1.0), scaleAt(x)))
        .add(wavesOn.select(sw.waves(x, 0.5, null, { shading: false }).slope, shore.surfShade(x).slope)).add(wakeSlope(x, 0.6));
      this.result.element(instanceIndex).assign(vec4(d.y, slope, 1.0));
    })().compute(MAX_PROBES);
  }

  // Returns [height, slopeX, slopeZ, _] * MAX_PROBES from the latest finished readback
  // (one or two frames old, which is invisible here). Never waits for the GPU.
  sample(cameraPosition) {
    if (this.pending) return this.out;
    this.dispatch(cameraPosition);
    this.pending = this.read().finally(() => { this.pending = null; });
    return this.out;
  }

  // Same, but waits for this frame's values (deterministic; used by the harness).
  async sampleNow(cameraPosition) {
    if (this.pending) await this.pending;
    this.dispatch(cameraPosition);
    await this.read();
    return this.out;
  }

  dispatch(cameraPosition) {
    this.cam.value.copy(cameraPosition);
    this.renderer.compute(this.kernel);
  }

  async read() {
    const buf = await this.renderer.getArrayBufferAsync(this.result.value);
    this.out.set(new Float32Array(buf, 0, MAX_PROBES * 4));
  }
}
