import { Break, If, Loop, abs, dot, exp, float, int, ivec2, length, select, smoothstep, vec2, vec4 } from 'three/tsl';
import { MAX_BOATS } from './hull.js';

// The wake field's surface drift (its flow pass).

// 5. Which way the wake's foam lies: the hulls' heading, laid down in their turbulent
// wake and carried with the water like the foam (the surface shades its streaks along
// it). rg: direction weighted by how much wake there is; it keeps for ~60 s.
export function makeFlowPass({ grid, cellXZ, inside, load, clampC, shift, u }) {
  return (prev, next) => grid.pass(next, (x, y) => {
    const xz = cellXZ(x, y).toVar();
    const flowAt = (c) => select(inside(c), load(prev, clampC(c).x, clampC(c).y), vec4(0)).xy;
    const pc = ivec2(x, y).add(shift).toVar();
    const fv = flowAt(pc).mul(0.5).add(flowAt(pc.add(ivec2(1, 0))).add(flowAt(pc.sub(ivec2(1, 0)))).add(flowAt(pc.add(ivec2(0, 1)))).add(flowAt(pc.sub(ivec2(0, 1)))).mul(0.125)).toVar();
    fv.mulAssign(exp(u.dt.negate().div(60.0)));
    Loop(MAX_BOATS, ({ i }) => {
      If(i.greaterThanEqual(int(u.count)), () => { Break(); });
      const a = u.hullA.element(i).toVar(), b = u.hullB.element(i).toVar();
      const rel = xz.sub(a.xy).toVar();
      const reach = b.x.add(4.0);
      If(dot(rel, rel).lessThanEqual(reach.mul(reach)), () => {
        const q = vec2(dot(rel, a.zw), dot(rel, vec2(a.w.negate(), a.z))).toVar();
        // along the hull and just astern, out to a beam and a half
        const on = smoothstep(b.x.negate().sub(3.0), b.x.negate(), q.x).mul(float(1).sub(smoothstep(b.x.mul(0.5), b.x, q.x))).mul(float(1).sub(smoothstep(b.y, b.y.mul(1.6), abs(q.y))));
        fv.addAssign(a.zw.mul(on).mul(u.dt).mul(3.0));
      });
    });
    const l = length(fv);
    return vec4(select(l.greaterThan(1.0), fv.div(l), fv), 0, 1);
  });
}
