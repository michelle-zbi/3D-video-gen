import { Fn, float, vec2, dot, floor, fract, mix, sin } from 'three/tsl';

// value noise from a sin hash, for the streaky turbulence
const hash = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
export const vnoise = Fn(([p]) => {
  const i = floor(p).toVar(), f0 = fract(p);
  const f = f0.mul(f0).mul(f0.mul(-2.0).add(3.0)).toVar();
  return mix(mix(hash(i), hash(i.add(vec2(1, 0))), f.x), mix(hash(i.add(vec2(0, 1))), hash(i.add(vec2(1, 1))), f.x), f.y);
}).setLayout({ name: 'wakeNoise', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });
