// Constants of the floating objects' physics.

export const G = 9.81, RHO = 1025, RHO_AIR = 1.2;
export const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export const RING = 3;   // Wakes.js BODY_RING
