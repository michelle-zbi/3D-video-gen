import * as THREE from 'three/webgpu';

// The height in pixels of what is being rendered: the current render target's, else the
// drawing buffer's. Sizes in pixels (particles, rain streaks) follow the scene's own
// resolution with it, also when the scene is drawn smaller than the screen (PostFX.scale).
const _size = new THREE.Vector2();
export function renderHeight(renderer) {
  const rt = renderer.getRenderTarget();
  return rt ? rt.height : renderer.getDrawingBufferSize(_size).y;
}
