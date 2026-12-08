import * as THREE from 'three/webgpu';
import { Fn, vec4, uniform, mix, normalize, smoothstep, positionLocal, cameraPosition } from 'three/tsl';
import { shaftNodes } from './lightShafts.js';
import { farPlaneDome } from '../sky/dome.js';

// Backdrop drawn behind everything while the camera is underwater: the water
// column itself, with shafts, instead of a flat background colour.
export class UnderwaterVolume extends THREE.Mesh {
  constructor(sky, bed) {
    const uUwColor = uniform(new THREE.Color());
    const { shaftLight } = shaftNodes(sky.uniforms, bed);
    // (positionLocal read in the fragment stage is interpolated from the vertices)
    const vDir = positionLocal;
    const material = new THREE.NodeMaterial();
    material.vertexNode = farPlaneDome();
    material.fragmentNode = Fn(() => {
      const d = normalize(vDir).toVar();
      // darker looking down into the depths, lighter toward the surface
      const col = uUwColor.mul(mix(0.35, 1.25, smoothstep(-0.6, 0.5, d.y))).toVar();
      col.addAssign(uUwColor.mul(3.5).mul(shaftLight(cameraPosition, cameraPosition.add(d.mul(45.0)))));
      return vec4(col, 1.0);
    })();
    material.side = THREE.BackSide;
    material.depthWrite = false;
    super(new THREE.SphereGeometry(500, 32, 16), material);
    this.uniforms = { uUwColor };
    this.frustumCulled = false;
    this.renderOrder = -1;
  }
}
