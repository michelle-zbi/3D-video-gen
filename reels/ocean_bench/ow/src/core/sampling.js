// Texture lookups with explicit gradients.
import * as THREE from 'three/webgpu';
import { vec2, dFdx, dFdy, floor, fract, length, log2, max } from 'three/tsl';
import { rot } from './tsl.js';

// Screen-space gradients of a 2-D coordinate, { x: d/dx, y: d/dy }. Mip selection from
// implicit derivatives is undefined inside data-dependent branches (three.js switches
// WGSL's uniformity check off, and Metal then picks blurry mips: foam and seabed came
// out smeared), so code that samples inside such a branch takes the gradients outside
// it and passes them down.
export const gradients = (p) => ({ x: dFdx(p), y: dFdy(p) });
// The mip level the hardware picks for an isotropic lookup with gradients g of the uv
// (times the texture's size n): log2 of the longer footprint axis, in texels. Shared by
// every lookup with the same gradients (a scale only adds log2(scale)).
const lodCache = new WeakMap();
const lodOf = (g, n) => {
  let m = lodCache.get(g);
  if (!m) lodCache.set(g, m = new Map());
  if (!m.has(n)) m.set(n, log2(max(max(length(g.x), length(g.y)).mul(n), 1e-8)).toVar());
  return m.get(n);
};
// (an explicit level instead of explicit gradients where the result is the same: a
// mipmapped texture without anisotropic filtering. On Apple GPUs a gradient lookup runs at
// a fraction of a plain one's rate, and the surface shader makes over a hundred of them)
const levelOk = (tex) => {
  const t = tex.value;
  return !!t?.image?.width && t.image.width === t.image.height && (t.anisotropy ?? 1) <= 1
    && t.minFilter === THREE.LinearMipmapLinearFilter && t.generateMipmaps !== false;
};
// tex at (rot(p) or p) * scale + offset, with explicit gradients when g is given
export const sampleAt = (tex, p, g, scale, offset = 0, rotated = false) => {
  const r = rotated ? rot : (v) => v;
  const uv = r(p).mul(scale).add(offset);
  if (g && levelOk(tex)) return tex.sample(uv).level(lodOf(g, tex.value.image.width).add(Math.log2(scale)));
  return g ? tex.sample(uv).grad(r(g.x).mul(scale), r(g.y).mul(scale)) : tex.sample(uv);
};


// Cubic B-spline filtered lookup of an N x N texture from 4 bilinear taps (Sigg &
// Hadwiger 2005), with explicit gradients g of uv so mips still follow the footprint.
// Smooths the bilinear diamonds and plates thresholded foam shows on coarse targets.
export const sampleBspline = (tex, uv, g, N) => {
  const x = uv.mul(N).sub(0.5).toVar();
  const i = floor(x), f = fract(x).toVar();
  const f2 = f.mul(f), f3 = f2.mul(f), u = f.oneMinus();
  const w0 = u.mul(u).mul(u).div(6.0), w1 = f3.mul(0.5).sub(f2).add(2 / 3);
  const w2 = f3.mul(-0.5).add(f2.mul(0.5)).add(f.mul(0.5)).add(1 / 6), w3 = f3.div(6.0);
  const g0 = w0.add(w1).toVar(), g1 = w2.add(w3).toVar();
  const h0 = i.sub(0.5).add(w1.div(g0)).div(N).toVar(), h1 = i.add(1.5).add(w3.div(g1)).div(N).toVar();
  const at = (px, py) => tex.sample(vec2(px, py)).grad(g.x, g.y);
  return at(h0.x, h0.y).mul(g0.x).add(at(h1.x, h0.y).mul(g1.x)).mul(g0.y)
    .add(at(h0.x, h1.y).mul(g0.x).add(at(h1.x, h1.y).mul(g1.x)).mul(g1.y));
};
