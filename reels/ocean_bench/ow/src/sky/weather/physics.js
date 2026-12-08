// The weather's physics: the rain's drop spectrum and fall speeds, the rain rings'
// capillary-gravity waves, the lightning flash.

export const N0 = 8000;              // Marshall-Palmer intercept, m^-3 mm^-1
export const D_MAX = 6;              // largest stable raindrop (mm)
export const mpLambda = (R) => 4.1 * Math.pow(Math.max(R, 1e-3), -0.21); // mm^-1
export const terminalSpeed = (D) => Math.max(9.65 - 10.3 * Math.exp(-0.6 * D), 0); // m/s, D in mm
// capillary-gravity waves on sea water
const GAMMA = 0.074, RHO = 1025, G = 9.81;
export const ringK = Math.sqrt((RHO * G) / GAMMA);                    // 1/m, lambda_m ~ 1.7 cm
export const ringSpeed = Math.sqrt(2 * Math.sqrt((G * GAMMA) / RHO)); // c_min, m/s
export const Q_V = 3e7;              // luminous energy of a return stroke (lm s)
export const TAU = 0.055;            // its decay (s)
export const FLASH_COL = [0.86, 0.92, 1.0];   // bluish-white (N II and H-alpha lines + continuum), luminance 0.93

// integral of f over [a, b] (Simpson, n even)
function simpson(f, a, b, n = 200) {
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return (s * h) / 3;
}

// Marshall-Palmer spectrum quantities for rain rate R (mm/h).
export function rainSpectrum(R) {
  const L = mpLambda(R);
  const N = (D) => N0 * Math.exp(-L * D);
  return {
    Lambda: L,
    // drops per m^3 with diameter in [a, b]
    count: (a, b = D_MAX) => (N0 / L) * (Math.exp(-L * a) - Math.exp(-L * b)),
    // extinction (1/m) of drops in [a, b], Q_ext = q
    extinction: (a, b, q = 1) => q * (Math.PI / 4) * simpson((D) => N(D) * D * D, a, b) * 1e-6,
    // impacts per m^2 per s of drops in [a, b]
    impactRate: (a, b = D_MAX) => simpson((D) => N(D) * terminalSpeed(D), a, b),
    // rain rate (mm/h) carried by drops in [a, b]
    rate: (a = 0, b = D_MAX) => simpson((D) => N(D) * (Math.PI / 6) * D ** 3 * 1e-9 * terminalSpeed(D), a, b) * 1000 * 3600,
  };
}


export const mix2 = (a, b, t) => a.add(b.sub(a).mul(t));
