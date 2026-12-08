import { vec3, dot, floor, fract, mix, smoothstep } from 'three/tsl';

// value noise for the clumps of whitewater a breaking front lays down
const hash31 = (p) => {
  const q = fract(p.mul(vec3(0.1031, 0.1030, 0.0973))).toVar();
  q.addAssign(dot(q, q.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};
const vnoise3 = (p) => {
  const i = floor(p).toVar(), fr = fract(p).toVar();
  const f = fr.mul(fr).mul(fr.mul(-2.0).add(3.0)).toVar();
  const h = (x, y, z) => hash31(i.add(vec3(x, y, z)));
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), f.x), mix(h(0, 1, 0), h(1, 1, 0), f.x), f.y),
    mix(mix(h(0, 0, 1), h(1, 0, 1), f.x), mix(h(0, 1, 1), h(1, 1, 1), f.x), f.y), f.z);
};
export const turbulence = (p) => smoothstep(0.3, 0.75, vnoise3(p).mul(0.65).add(vnoise3(p.mul(2.3).add(5.1)).mul(0.35)));
