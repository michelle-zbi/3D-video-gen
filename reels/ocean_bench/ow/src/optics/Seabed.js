import * as THREE from 'three/webgpu';
import { Fn, vec3, vec4, uniform, varying, length, exp, mix, normalize, smoothstep, positionLocal, cameraPosition } from 'three/tsl';
import { skyNodes } from '../sky/skyNodes.js';
import { seabedNodes } from './seabedNodes.js';
import { shaftNodes } from './lightShafts.js';

// A sand floor for shallow presets, seen from underwater.
// From above, the surface shader traces the seabed analytically instead.
export class Seabed extends THREE.Mesh {
  constructor(sky, bed) {
    const u = {
      uDepth: uniform(5),
      uUwColor: uniform(new THREE.Color()),
      uUwDensity: uniform(0.06),
      uCenter: uniform(new THREE.Vector3()),
    };
    const s = sky.uniforms;
    const skyN = skyNodes(s), bedN = seabedNodes(bed), { shaftLight } = shaftNodes(s, bed);
    const wp = positionLocal.add(u.uCenter);
    // the same undulating floor the surface shader looks through (nodes.js seabedDepthAt)
    const world = vec3(wp.x, bedN.seabedDepthAt(wp.xz, u.uDepth).negate(), wp.z);
    const vWorld = varying(world);
    const material = new THREE.NodeMaterial();
    material.positionNode = world;
    material.fragmentNode = Fn(() => {
      const L = normalize(s.uSunDir);
      const sunUp = smoothstep(-0.05, 0.15, L.y);
      const amb = skyN.skyColor(vec3(0.0, 1.0, 0.0)).mul(0.55).add(s.uHorizon.mul(0.45));
      const col = bedN.seabedLit(vWorld.xz, vWorld.y.negate(), s.uSunColor.mul(s.uSunIntensity), amb, sunUp).toVar();
      const dist = length(cameraPosition.sub(vWorld));
      col.assign(mix(col, u.uUwColor, exp(dist.negate().mul(u.uUwDensity)).oneMinus()));
      col.addAssign(u.uUwColor.mul(3.5).mul(shaftLight(cameraPosition, vWorld)));
      return vec4(col, 1.0);
    })();
    // 4 m cells: enough for the gentle bathymetry
    super(new THREE.PlaneGeometry(1600, 1600, 400, 400).rotateX(-Math.PI / 2), material);
    this.uniforms = u;
    this.frustumCulled = false;
  }
  update(camera, depth, uwColor, uwDensity) {
    const u = this.uniforms;
    u.uCenter.value.set(Math.round(camera.position.x), 0, Math.round(camera.position.z));
    u.uDepth.value = depth;
    u.uUwColor.value.copy(uwColor);
    u.uUwDensity.value = uwDensity;
  }
}
