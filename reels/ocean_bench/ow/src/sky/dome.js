import { vec4, positionLocal, cameraProjectionMatrix, cameraViewMatrix } from 'three/tsl';

// Vertex position for a dome around the camera: rotation only, pinned to the far plane.
export const farPlaneDome = () => {
  const p = cameraProjectionMatrix.mul(vec4(cameraViewMatrix.mul(vec4(positionLocal, 0.0)).xyz, 1.0));
  return p.xyww;
};
