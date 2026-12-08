import * as THREE from 'three/webgpu';
import { vec3, uniform, texture, smoothstep } from 'three/tsl';

// Displacement lookup shared by the surface and the buoyancy probe.
export function cascadeUniforms(sim) {
  const c = sim.cascades;
  const disp = c.map((x) => texture(x.displacement.texture));
  const deriv = c.map((x) => texture(x.derivatives.texture));
  const uL = uniform(new THREE.Vector3(c[0].L, c[1].L, c[2].L));
  const uFade = uniform(new THREE.Vector3(12000, 1800, 260));
  const cascadeFade = (dist) => vec3(1.0).sub(smoothstep(uFade.mul(0.4), uFade, vec3(dist)));
  const oceanDisp = (xz, f) =>
    disp[0].sample(xz.div(uL.x)).level(0).xyz.mul(f.x)
      .add(disp[1].sample(xz.div(uL.y)).level(0).xyz.mul(f.y))
      .add(disp[2].sample(xz.div(uL.z)).level(0).xyz.mul(f.z));
  // filtered sum of the three cascades' derivatives, each faded with distance
  const oceanDeriv = (xz, f) =>
    deriv[0].sample(xz.div(uL.x)).level(0).mul(f.x)
      .add(deriv[1].sample(xz.div(uL.y)).level(0).mul(f.y))
      .add(deriv[2].sample(xz.div(uL.z)).level(0).mul(f.z));
  return { disp, deriv, uL, uFade, cascadeFade, oceanDisp, oceanDeriv };
}
