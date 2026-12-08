import { Fn, int, ivec2, instanceIndex, screenCoordinate, textureStore, vec4 } from 'three/tsl';
import { mipKernels, pyramidBuffer, toHalf } from '../core/mipChain.js';

// The cascades' output textures: displacement, derivatives and foam with their mips
// (OceanSimulation.bakePasses), called with `this` the simulation.

// Fragment passes that copy the results into filterable textures: displacement,
// derivatives (central differences over two texels) and foam, per cascade. The texel
// index comes from the fragment position, which three.js orients the same way on both
// backends, so texel (x, y) is sampled at uv = (x + 0.5, y + 0.5) / N everywhere.
//
// Which cascades' foam is baked: all three (the shading samples 1 and 2; the physics
// suite reads cascade 0's slope statistics from its alpha).
export const FOAM_CASCADES = [true, true, true];

// The derivatives at texel (x, y) of a cascade: central differences over two texels,
// (dH/dx, dH/dz, dDx/dx, dDz/dz).
function derivAt(at, f, x, y, L, N) {
  const r = at(f, x, y, 1, 0).toVar(), l = at(f, x, y, -1, 0).toVar();
  const up = at(f, x, y, 0, 1).toVar(), d = at(f, x, y, 0, -1).toVar();
  const h = (2 * L) / N;
  return vec4(r.y.sub(l.y), up.y.sub(d.y), r.x.sub(l.x), up.z.sub(d.z)).div(h);
}

export function bakePasses() {
  const N = this.N;
  const passes = [];
  this.cascades.forEach((cascade, ci) => {
    const xy = () => {
      const p = screenCoordinate.xy;
      return { x: int(p.x).toVar(), y: int(p.y).toVar() };
    };
    const at = (f, x, y, dx = 0, dy = 0) => this.load(f, int(ci), x.add(dx + N).mod(N), y.add(dy + N).mod(N));
    const disp = Fn(() => {
      const { x, y } = xy();
      return vec4(at(this.result, x, y).xyz, 1.0);
    });
    const deriv = Fn(() => {
      const { x, y } = xy();
      return derivAt(at, this.result, x, y, cascade.L, N);
    });
    const foam = (f) => Fn(() => {
      const { x, y } = xy();
      return at(f, x, y);
    });
    const mat = (node) => this.grid.quad(node());
    passes.push({
      cascade,
      disp: mat(disp),
      deriv: mat(deriv),
      foam: FOAM_CASCADES[ci] ? [mat(foam(this.foamBuf[0])), mat(foam(this.foamBuf[1]))] : null,
    });
  });
  return passes;
}

// The same on WebGPU, as compute kernels that all go to the GPU in one compute pass
// (OceanSimulation.update): per cascade, one kernel writes level 0 of the displacement,
// derivatives and foam storage textures, then the mips are built by compute
// (core/mipChain.js) instead of three.js's render pass per level and texture.
// Returns { level0: [cascade][foam ping-pong side], mips: [kernels] }.
export function bakeKernels() {
  const N = this.N;
  const level0 = [], mips = [];
  this.cascades.forEach((cascade, ci) => {
    const withFoam = FOAM_CASCADES[ci];
    // (derivatives, foam): textures and their pyramids
    const fields = [cascade.derivatives.texture, ...(withFoam ? [cascade.foam.texture] : [])].map((tex) => ({ tex, pyr: pyramidBuffer(N) }));
    const at = (f, x, y, dx = 0, dy = 0) => this.load(f, int(ci), x.add(dx + N).mod(N), y.add(dy + N).mod(N));
    level0.push([0, 1].map((side) => Fn(() => {
      const i = int(instanceIndex).toVar();
      const x = i.mod(N).toVar(), y = i.div(N).toVar();
      const p = ivec2(x, y);
      textureStore(cascade.displacement.texture, p, vec4(at(this.result, x, y).xyz, 1.0));
      const values = [derivAt(at, this.result, x, y, cascade.L, N), ...(withFoam ? [at(this.foamBuf[side], x, y)] : [])];
      fields.forEach(({ tex, pyr }, k) => {
        const v = values[k].toVar();
        textureStore(tex, p, v);
        pyr.element(i).assign(toHalf(v));
      });
    })().compute(N * N)));
    mips.push(...mipKernels(fields, N));
  });
  return { level0, mips };
}
