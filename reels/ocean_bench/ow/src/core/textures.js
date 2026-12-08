// 1x1 stand-in textures for bindings that are filled in later.
import * as THREE from 'three/webgpu';

export function blankTexture() {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.needsUpdate = true;
  return t;
}

// (a 32-bit float stand-in for the surf texture: its binding is unfilterable from the start)
export function blankFloatTexture() {
  const t = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
