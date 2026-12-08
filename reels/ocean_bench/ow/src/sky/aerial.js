import { vec3, exp, mix, cameraPosition } from 'three/tsl';

export function aerialPerspective(fr) {
  const { u, s, skyN, col, dist, vWorld } = fr;
  // aerial perspective toward the horizon colour
  const hz = vec3(s.uHorizon);
  col.assign(mix(col, hz, exp(dist.negate().mul(u.uFog)).oneMinus()));
  col.assign(skyN.seaFog(col, cameraPosition, vWorld));
  return { hz };
}
