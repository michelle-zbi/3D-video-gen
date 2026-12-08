import * as THREE from 'three/webgpu';
import { uniform, texture } from 'three/tsl';
import { WaterOptics } from './WaterOptics.js';

// Sand, caustics and light shafts (nodes.js seabedNodes / shaftNodes read these).
export function seabedUniforms({ noise, caustics }) {
  return {
    uNoise: texture(noise),
    // wave caustics (Caustics.js): the 1.5 m plane, and the 4 m / 10 m planes (r, g)
    uCaustics: texture(caustics.texture),
    uCausticsDeep: texture(caustics.textureDeep),
    uCausticL: uniform(caustics.L),
    uCausticSun: caustics.uniforms.uSunDir,
    // contrast (1 = physical, 0 = off): the GUI's 'Caustics'
    uCausticAmount: caustics.uniforms.uStrength,
    uSand: uniform(new THREE.Color(0.85, 0.75, 0.55)),
    uAbsorb: uniform(new THREE.Vector3(0.35, 0.07, 0.05)),
    uShafts: uniform(1),
    // test hook (harness/physics): w = 1 replaces the sea floor's albedo by a uniform rgb
    uAlbedoOverride: uniform(new THREE.Vector4(0.5, 0.5, 0.5, 0)),
    // the water body's optics (waterOptics.js); main.js sets its water type
    water: new WaterOptics(),
  };
}
