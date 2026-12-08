import { clamp, dot, exp, float, floor, int, max, vec2, vec4 } from 'three/tsl';
import { pickCascade } from '../waves/pick.js';

// The whitecap foam's simulation (OceanSimulation.foamKernel), called with `this` the
// simulation.

// Whitecap foam. A wave crest breaks where the surface folds over itself (the Jacobian
// of the horizontal displacement drops below a threshold); there foam is injected as
// fresh whitecap (r). Fresh foam is the actively breaking, aerated crest: it lives about
// a second, and what leaves it becomes aged foam (b), the thin bubble film that
// lingers and decays at the "fade rate". Both are carried downwind by the surface drift
// (about 3% of the wind speed) while the crests that made them run on ahead, so the
// film trails off behind each breaker in streaks along the wind.
//   r: fresh  g: squared x slope (dH/dx)^2  b: aged  a: squared slope |grad H|^2
// The g and a mip chains average the squared slopes, so at any mip level
// E[s^2] - |E[s]|^2 is the slope variance that level has averaged away, along x and in
// all: what the shading folds into its roughness, per axis (Toksvig 2005, LEAN mapping,
// Olano & Baker 2010).
export function foamKernel(prev, next) {
  const { u, N } = this;
  const disp = this.result;
  return this.pass(next, (c, x, y) => {
    const L = pickCascade(u.L, c).toVar();
    const D = (dx, dy) => this.load(disp, c, x.add(dx + N).mod(N), y.add(dy + N).mod(N)).toVar();
    const r = D(1, 0), l = D(-1, 0), up = D(0, 1), d = D(0, -1);
    const h = L.mul(2.0 / N);
    const jxx = r.x.sub(l.x).div(h).add(1.0);
    const jzz = up.z.sub(d.z).div(h).add(1.0);
    const jxz = up.x.sub(d.x).div(h);
    const jzx = r.z.sub(l.z).div(h);
    const J = jxx.mul(jzz).sub(jxz.mul(jzx)).toVar();
    // last frame's foam, fetched from upwind with bilinear filtering (wrapping)
    const p = vec2(float(x), float(y)).sub(u.drift.mul(u.dt).div(L.div(N))).toVar();
    const p0 = floor(p).toVar();
    const f = p.sub(p0).toVar();
    const ix = int(p0.x).mod(N).add(N).mod(N).toVar(), iy = int(p0.y).mod(N).add(N).mod(N).toVar();
    const ix1 = ix.add(1).mod(N), iy1 = iy.add(1).mod(N);
    const at = (xx, yy) => this.load(prev, c, xx, yy);
    const prevF = at(ix, iy).mul(f.x.oneMinus()).add(at(ix1, iy).mul(f.x)).mul(f.y.oneMinus())
      .add(at(ix, iy1).mul(f.x.oneMinus()).add(at(ix1, iy1).mul(f.x)).mul(f.y)).toVar();
    const thr = pickCascade(u.threshold, c);
    const inject = clamp(thr.sub(J).mul(u.gain), 0.0, 1.0);
    // fresh, actively breaking white water (stage A) lasts ~1 s before it thins into the
    // film (Monahan & Lu 1990)
    const keep = exp(u.dt.negate().div(1.0)).toVar();
    const fresh = max(prevF.x.mul(keep), inject);
    const aged = prevF.z.mul(exp(u.decay.negate().mul(u.dt))).add(prevF.x.mul(keep.oneMinus()).mul(0.7));
    const slope = vec2(r.y.sub(l.y), up.y.sub(d.y)).div(h);
    return vec4(clamp(fresh, 0.0, 1.0), slope.x.mul(slope.x), clamp(aged, 0.0, 1.0), dot(slope, slope));
  });
}
