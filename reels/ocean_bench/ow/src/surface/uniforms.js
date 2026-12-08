import * as THREE from 'three/webgpu';
import { uniform, texture } from 'three/tsl';
import { shoreWaveUniforms } from '../surf/shoreWaves.js';
import { blankTexture, blankFloatTexture } from '../core/textures.js';

// Interaction uniforms (wakes now; shoreline terrain and surf join with their ports),
// shared by the ocean, the probe and the wake simulation. Off until Wakes fills them in.
export function surfaceUniforms() {
  return {
    uWake: texture(blankTexture()),
    uWakeRect: uniform(new THREE.Vector4(0, 0, 1, 1)),
    uWakeOn: uniform(0),
    // the island (Shore.js): r ground height (m), g signed distance to the shoreline
    // (m, + offshore), b woodland; and the surf simulation (Surf.js), its state and face
    // velocities side by side in one float texture (2N x N, read with texel loads)
    // (an atlas: these maps in its left half, the shore-wave travel field, shoreWaves.js, in
    // its right half, Shore.js; a half texel of one half, in uv, for clamping into a half)
    uTerrain: texture(blankTexture()),
    uTerrainRect: uniform(new THREE.Vector4(0, 0, 1, 1)),
    uTerrainTexel: uniform(0.5),
    uShore: uniform(0),
    uSwe: texture(blankFloatTexture()),
    uSweRect: uniform(new THREE.Vector4(0, 0, 1, 1)),
    uSweOn: uniform(0),
    uSweN: uniform(1),
    uSweTime: uniform(0),
    // the procedural shore waves ('waves' surf mode), shoreWaves.js
    ...shoreWaveUniforms(),
  };
}
