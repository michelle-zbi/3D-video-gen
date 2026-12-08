import { vec2, vec4, clamp, min, smoothstep } from 'three/tsl';

// ---------------------------------------------------------------------------------------
// Interaction terms shared by the water surface, the buoyancy probe and the terrain.
// `surface`: surfaceUniforms() (Ocean.js).
//   uWake  r: free wake waves (m, the hull's own dip excluded), gb: (aeration + 0.05) x
//          the wake's direction as a doubled angle, a: foam (Wakes.js)
export function surfaceNodes(surface) {
  // wake field at xz, faded out at the edge of its square; 0 where there is none
  const wakeAt = (xz) => {
    const uv = xz.sub(surface.uWakeRect.xy).div(surface.uWakeRect.zw).toVar();
    const e = min(min(uv.x, uv.y), min(uv.x.oneMinus(), uv.y.oneMinus())).toVar();
    const on = surface.uWakeOn.greaterThan(0.5).and(e.greaterThanEqual(0.0));
    return on.select(surface.uWake.sample(clamp(uv, 0.0, 1.0)).level(0).mul(smoothstep(0.0, 0.04, e)), vec4(0.0));
  };
  // slope of the wake waves, central differences e metres apart
  const wakeSlope = (xz, e) => vec2(
    wakeAt(xz.add(vec2(e, 0))).r.sub(wakeAt(xz.sub(vec2(e, 0))).r),
    wakeAt(xz.add(vec2(0, e))).r.sub(wakeAt(xz.sub(vec2(0, e))).r),
  ).div(2 * e);
  return { wakeAt, wakeSlope };
}
