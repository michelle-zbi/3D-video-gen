// The wave spectrum's normalisations, on the CPU.

export const KM = 370.0;
export const CM = 0.23;

// Integral over k of the swell's 1-D JONSWAP shape (see swellSpectrum), so its scale
// can be set from a significant height: m0 = (Hs / 4)^2.
export function swellShapeIntegral(kp) {
  const g = 9.81, wp = Math.sqrt(g * kp);
  let sum = 0;
  const k0 = kp * 0.2, k1 = kp * 20, n = 4000;
  for (let i = 0; i < n; i++) {
    const k = k0 * Math.pow(k1 / k0, (i + 0.5) / n), dk = k * Math.log(k1 / k0) / n;
    const w = Math.sqrt(g * k), sigma = w <= wp ? 0.07 : 0.09;
    const r = Math.exp(-((w - wp) ** 2) / (2 * (sigma * wp) ** 2));
    const Sw = w ** -5 * Math.exp(-1.25 * (wp / w) ** 4) * 3.3 ** r;
    sum += Sw * g / (2 * w) * dk;
  }
  return sum;
}
export function spreadIntegral(s) {
  let sum = 0;
  const n = 720;
  for (let i = 0; i < n; i++) { const t = -Math.PI + (2 * Math.PI * (i + 0.5)) / n; sum += Math.pow(Math.cos(t / 2) ** 2, s) * (2 * Math.PI) / n; }
  return sum;
}


// Elfouhaily et al. (1997) omnidirectional curvature B(k) = Bl + Bh and spreading contrast
// Delta(k), as the initial-spectrum kernel evaluates them (CPU copy, for budgets).
export function elfouhaily(k, U10, Omega) {
  const G_ = 9.81;
  const om = (x) => Math.sqrt(G_ * x * (1 + (x / KM) ** 2));
  const kp = G_ * (Omega / U10) ** 2;
  const c = om(k) / k, cp = om(kp) / kp;
  const Lpm = Math.exp(-1.25 * (kp / k) ** 2);
  const sigma = 0.08 * (1 + 4 * Omega ** -3);
  const Gm = Math.exp(-((Math.sqrt(k / kp) - 1) ** 2) / (2 * sigma * sigma));
  const Fp = Lpm * 1.7 ** Gm * Math.exp((-Omega / Math.sqrt(10)) * (Math.sqrt(k / kp) - 1));
  const Bl = 0.5 * 0.006 * Math.sqrt(Omega) * (cp / c) * Fp;
  const z0 = ((3.7e-5 * U10 * U10) / G_) * (U10 / cp) ** 0.9;
  const us = (0.41 * U10) / Math.log(10 / z0);
  const am = 0.01 * (us < CM ? 1 + Math.log(us / CM) : 1 + 3 * Math.log(us / CM));
  const Bh = 0.5 * am * (CM / c) * Math.exp(-0.25 * (k / KM - 1) ** 2) * Lpm;
  const Delta = Math.tanh(Math.log(2) / 4 + 4 * (c / cp) ** 2.5 + 0.13 * (us / CM) * (CM / c) ** 2.5);
  return { B: Bl + Bh, Delta };
}
