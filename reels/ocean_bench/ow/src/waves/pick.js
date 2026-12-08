import { select } from 'three/tsl';

// The value of a vec3 uniform for cascade c.
export function pickCascade(v, c) {
  return select(c.equal(0), v.x, select(c.equal(1), v.y, v.z));
}
