// the number of long-crested trains the swell is made of (Surf.js)
export const NWAVES = 10;

// The incoming swell as a sum of long-crested trains sampled from a narrow-banded
// directional spectrum (JONSWAP-like in period, cos²s in direction): the spread in
// period makes wave groups ("sets"), the spread in direction makes crests that vary
// along the beach, so the waves break in sections rather than as one line.
export function swellSpectrum({ hs = 1.25, tp = 10, spreadDeg = 14, meanDeg = 6, seed = 7 } = {}) {
  let r = seed;
  const rand = () => ((r = Math.imul(r ^ (r >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
  const waves = [];
  let energy = 0;
  for (let i = 0; i < NWAVES; i++) {
    const t = tp * (0.78 + 0.42 * (i + rand()) / NWAVES);         // periods 0.78-1.2 Tp
    const f = tp / t;
    const e = Math.exp(-1.25 * Math.pow(f, -4)) * Math.pow(f, -5) * Math.pow(3.3, Math.exp(-((f - 1) ** 2) / (2 * 0.08 ** 2)));
    const dir = (meanDeg + spreadDeg * (rand() + rand() + rand() - 1.5) * 1.15) * Math.PI / 180;
    waves.push({ t, e, dir, phase: rand() * Math.PI * 2 });
    energy += e;
  }
  // amplitudes so that Hs = 4 sqrt(Σ a²/2)
  const scale = (hs / 4) ** 2 * 2 / energy;
  return waves.map((w) => ({ ...w, a: Math.sqrt(w.e * scale) }));
}
