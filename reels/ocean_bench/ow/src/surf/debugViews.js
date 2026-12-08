import { If, step, vec3 } from 'three/tsl';

// Debug views of the shore waves (?shoredebug=1, 2, 4).
export function shoreDebugViews(fr) {
  const { surface, W, bedT, col, shoreFoam, sws, turb, vth } = fr;
  // (debug: ?shoredebug=1 shows the shore waves' foam, residual lace, breaking)
  if (W) If(surface.uShoreDebug.greaterThan(0.5).and(surface.uShoreDebug.lessThan(1.5)), () => { col.assign(vec3(shoreFoam, sws.residual, sws.breaking0)); });
  // (?shoredebug=4: thresholds, readable through the exposure: r foam > 0.5, g foam >
  // 0.15, b breaking > 0.5)
  if (W) If(surface.uShoreDebug.greaterThan(3.5), () => { col.assign(vec3(step(0.5, shoreFoam), step(0.15, shoreFoam), step(0.5, sws.breaking0))); });
  if (W) If(surface.uShoreDebug.greaterThan(1.5).and(surface.uShoreDebug.lessThan(2.5)), () => { col.assign(vec3(turb, bedT.mul(0.1), vth.mul(0.3))); });
}
