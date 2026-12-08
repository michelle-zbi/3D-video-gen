import { Fn, ivec2, length, max, mix, normalize, screenCoordinate, select, smoothstep, vec2, vec4 } from 'three/tsl';

// The wake field packed into the surface's texture (its compose pass).

// 6. What the surface samples (one texture, to spare the surface shader a sampler):
//   r: free waves (m)
//   gb: (aeration + 0.05) times the wake's direction as a doubled angle (cos 2t, sin 2t):
//       streaks have no front or back, and the doubled angle survives bilinear filtering
//   a: foam (ship wake, splash and breaking crests together; the surface tells the ship
//      wake's streaks from splash lace by the aeration, which only the turbulent wake has)
// A fragment pass on both backends, since it fills a filterable texture.
export function makeComposePass({ grid, load, u, surf, self }) {
  return (out, flow) => {
    const quad = grid.quad(Fn(() => {
      const p = ivec2(screenCoordinate.xy).toVar();
      const o = load(out, p.x, p.y).toVar();
      const fv = load(flow, p.x, p.y).xy.toVar();
      const fs = length(fv).toVar();
      const wd = select(length(u.drift).greaterThan(1e-4), normalize(u.drift), vec2(1, 0));
      const d = normalize(mix(wd, fv.div(max(fs, 1e-4)), smoothstep(0.02, 0.15, fs)).add(vec2(1e-4, 0))).toVar();
      const d2 = vec2(d.x.mul(d.x).sub(d.y.mul(d.y)), d.x.mul(d.y).mul(2.0));
      return vec4(o.r, d2.mul(o.g.add(0.05)), o.b.add(o.a));
    })());
    return () => { self.renderer.setRenderTarget(surf); quad.render(self.renderer); };
  };
}
