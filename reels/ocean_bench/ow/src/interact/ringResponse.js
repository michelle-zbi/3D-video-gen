import { G, smooth, RING } from './floatConstants.js';

// Bessel J0 (Abramowitz & Stegun 9.4.1 / 9.4.3)
function j0(x) {
  const ax = Math.abs(x);
  if (ax < 3) {
    const y = (x / 3) ** 2;
    return 1 + y * (-2.2499997 + y * (1.2656208 + y * (-0.3163866 + y * (0.0444479 + y * (-0.0039444 + y * 0.00021)))));
  }
  const y = 3 / ax;
  const f = 0.79788456 + y * (-0.00000077 + y * (-0.0055274 + y * (-0.00009512 + y * (0.00137237 + y * (-0.00072805 + y * 0.00014476)))));
  const t = ax - 0.78539816 + y * (-0.04166397 + y * (-0.00003954 + y * (0.00262573 + y * (-0.00054125 + y * (-0.00029333 + y * 0.00013558)))));
  return (f * Math.cos(t)) / Math.sqrt(ax);
}

// The wake field's answer, on the ring it reads a body's water level from, to a unit
// step in that body's immersed volume (Cauchy-Poisson for a Gaussian patch): the volume
// put in as a hump of free waves that then disperses, every mode at its own sqrt(g k).
//   G(tau) = 1/2pi Int exp(-k^2 s^2 / 2) cos(sqrt(g k) tau) J0(k R) damp(k, tau) k dk
// The field is linear and stepped exactly, so this is what the body's own waves add to
// what the probe reads; taking it out leaves the sea and everyone else's waves.
const responses = new Map();
export function ringResponse(s2, cell) {
  const key = `${s2.toFixed(4)}:${cell}`;
  if (responses.has(key)) return responses.get(key);
  const R = RING * Math.sqrt(s2), kNyq = Math.PI / cell, dk = kNyq / 600;
  const DT = 1 / 240, N = 4 * 240;
  const table = new Float32Array(N + 1);
  for (let j = 1; j <= 600; j++) {
    const k = (j - 0.5) * dk, q = k / kNyq;
    if (q > 1) break;
    const w = Math.sqrt(G * k);
    const a = (Math.exp(-0.5 * k * k * s2) * j0(k * R) * k * dk * (1 - smooth(0.92, 1, q))) / (2 * Math.PI);
    const g = 0.02 + 6 * q ** 8;   // Wakes.js EVOLVE damping
    for (let n = 0; n <= N; n++) table[n] += a * Math.cos(w * n * DT) * Math.exp(-g * n * DT);
  }
  const r = { table, DT, N };
  responses.set(key, r);
  return r;
}
