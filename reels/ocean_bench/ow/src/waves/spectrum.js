import { CM, KM } from './spectrumCPU.js';
import { G, PI, cmul, cmulI } from '../core/tsl.js';
import { clamp, cos, dot, exp, float, int, length, log, max, normalize, pow, select, sin, smoothstep, sqrt, tanh, uint, vec2, vec4 } from 'three/tsl';
import { pickCascade } from './pick.js';

// The initial spectrum and its time evolution (OceanSimulation.initKernel, spectrumKernel),
// called with `this` the simulation.

// Elfouhaily et al. 1997 unified directional spectrum plus JONSWAP swell, times a
// seeded Gaussian per mode.
export function initKernel() {
  const { u, N } = this;
  const pick = pickCascade;
  const omega = (k) => sqrt(k.mul(G).mul(k.div(KM).mul(k.div(KM)).add(1.0)));
  const pcg = (v) => {
    const state = v.mul(uint(747796405)).add(uint(2891336453)).toVar();
    const word = state.shiftRight(state.shiftRight(uint(28)).add(uint(4))).bitXor(state).mul(uint(277803737)).toVar();
    return word.shiftRight(uint(22)).bitXor(word);
  };
  // PCG hash (Jarzynski & Olano 2020) seeded from the texel and the cascade, then
  // Box-Muller. (The cascade goes into the seed, golden-ratio spaced: without it mode
  // (n, m) drew the same number in every band, so the bands were scaled copies of each
  // other, correlated and visibly self-similar. Cascade 0 keeps its old field.)
  const gauss = (cx, cy, c) => {
    const s = pcg(uint(cx).add(pcg(uint(cy).add(pcg(uint(u.seed).add(uint(c).mul(uint(0x9e3779b9)))))))).toVar();
    s.assign(pcg(s));
    const u1 = max(float(s).div(4294967295.0), 1e-7).toVar();
    s.assign(pcg(s));
    const u2 = float(s).div(4294967295.0).toVar();
    const r = sqrt(log(u1).mul(-2.0));
    return vec2(cos(u2.mul(2 * PI)), sin(u2.mul(2 * PI))).mul(r);
  };
  const waveVector = (cx, cy, L) => {
    const n = select(cx.lessThan(N / 2), cx, cx.sub(N));
    const m = select(cy.lessThan(N / 2), cy, cy.sub(N));
    return vec2(float(n), float(m)).mul(float(2 * PI).div(L));
  };
  // Swell: a JONSWAP spectrum (gamma 3.3) in wavenumber, S(w) dw/dk with w = sqrt(g k),
  // spread as cos^2s of half the angle from its direction. Long-travelled swell is much
  // more narrowly spread than a wind sea (s ~ 20-75). Its scale is set on the CPU so that
  // its significant height comes out as asked (see OceanCascade.setParams).
  const swellSpectrum = (K, k, scale) => {
    const kk = max(k, 1e-6);
    const w = sqrt(kk.mul(G)), wp = sqrt(u.swell.y.mul(G));
    const sigma = select(w.lessThanEqual(wp), 0.07, 0.09);
    const r = exp(w.sub(wp).mul(w.sub(wp)).negate().div(sigma.mul(wp).mul(sigma.mul(wp)).mul(2.0)));
    const Sw = pow(w, -5.0).mul(exp(pow(wp.div(w), 4.0).mul(-1.25))).mul(pow(3.3, r));
    const Fk = Sw.mul(G).div(w.mul(2.0));
    const cosT = clamp(dot(K.div(kk), u.swell.zw), -1.0, 1.0);
    const D = u.swellNs.mul(pow(max(cosT.add(1.0).mul(0.5), 0.0), u.swellS)); // cos^2s(theta/2)
    return select(scale.lessThanEqual(0.0).or(k.lessThan(1e-6)), 0.0, scale.mul(Fk).mul(D).div(kk));
  };
  const amplitude = (K, L, kMin, kMax, amp, swellScale) => {
    const k = length(K).toVar();
    const dk = float(2 * PI).div(L);
    const swell = swellSpectrum(K, k, swellScale).toVar();
    const kk = max(k, 1e-6);
    const U10 = max(length(u.wind), 0.5);
    const Omega = u.omega; // inverse wave age: 0.84 fully developed, 2-5 young wind sea
    const kp = Omega.div(U10).mul(Omega.div(U10)).mul(G).toVar();
    const c = omega(kk).div(kk).toVar();
    const cp = omega(kp).div(kp).toVar();

    const Lpm = exp(kp.div(kk).mul(kp.div(kk)).mul(-1.25)).toVar();
    const gamma = 1.7;
    const sigma = pow(Omega, -3.0).mul(4.0).add(1.0).mul(0.08);
    const sq = sqrt(kk.div(kp)).sub(1.0);
    const Gamma = exp(sq.mul(sq).negate().div(sigma.mul(sigma).mul(2.0)));
    const Jp = pow(gamma, Gamma);
    const Fp = Lpm.mul(Jp).mul(exp(Omega.negate().div(Math.sqrt(10)).mul(sqrt(kk.div(kp)).sub(1.0))));
    const alphap = sqrt(Omega).mul(0.006);
    const Bl = alphap.mul(0.5).mul(cp).div(c).mul(Fp);

    const z0 = U10.mul(U10).mul(0.000037).div(G).mul(pow(U10.div(cp), 0.9));
    const uStar = U10.mul(0.41).div(log(float(10.0).div(z0))).toVar();
    const lnu = log(uStar.div(CM));
    const alpham = select(uStar.lessThan(CM), lnu.add(1.0), lnu.mul(3.0).add(1.0)).mul(0.01);
    const Fm = exp(kk.div(KM).sub(1.0).mul(kk.div(KM).sub(1.0)).mul(-0.25));
    const Bh = alpham.mul(0.5).mul(CM).div(c).mul(Fm).mul(Lpm);

    const a0 = Math.log(2.0) / 4.0;
    const am = uStar.mul(0.13 / CM);
    const Delta = tanh(pow(c.div(cp), 2.5).mul(4.0).add(a0).add(am.mul(pow(float(CM).div(c), 2.5))));

    const cosPhi = dot(normalize(u.wind), K.div(kk)).toVar();
    const S = pow(kk, -4.0).mul(1.0 / (2.0 * PI)).mul(Bl.add(Bh)).mul(Delta.mul(cosPhi.mul(cosPhi).mul(2.0).sub(1.0)).add(1.0)).toVar();
    // waves travelling against the wind are much weaker in real seas
    S.assign(select(cosPhi.lessThan(0.0), S.mul(u.opposing), S));

    // (|gauss|^2 averages 2, and each mode pairs with its mirror, which together double the
    // variance; the directional weighting with `opposing` keeps 1 + opposing of 2 halves:
    // divided out, the sea's variance is that of the spectrum, Elfouhaily's Hs)
    const full = sqrt(max(S, 0.0).mul(amp).mul(amp).div(u.opposing.add(1.0).mul(2.0)).add(swell.div(2.0))).mul(dk);
    const outside = k.lessThan(1e-6).or(k.lessThan(kMin)).or(k.greaterThanEqual(kMax));
    return select(outside, sqrt(swell.div(2.0)).mul(dk), full);
  };

  return this.pass(this.h0, (c, x, y) => {
    const L = pick(u.L, c).toVar(), kMin = pick(u.kMin, c), kMax = pick(u.kMax, c);
    const amp = pick(u.amp, c).toVar(), sws = pick(u.swellScale, c).toVar();
    const xm = int(N).sub(x).mod(N), ym = int(N).sub(y).mod(N);
    const h0 = gauss(x, y, c).mul(amplitude(waveVector(x, y, L), L, kMin, kMax, amp, sws)).toVar();
    const h0m = gauss(xm, ym, c).mul(amplitude(waveVector(xm, ym, L), L, kMin, kMax, amp, sws)).toVar();
    return vec4(h0, h0m.x, h0m.y.negate());
  });
}

// h(k, t) and the choppy displacement spectra, packed as (Dx + iH, Dz).
export function spectrumKernel() {
  const { u, N } = this;
  return this.pass(this.bufA, (c, x, y) => {
    const L = pickCascade(u.L, c);
    const n = select(x.lessThan(N / 2), x, x.sub(N));
    const m = select(y.lessThan(N / 2), y, y.sub(N));
    const K = vec2(float(n), float(m)).mul(float(2 * PI).div(L)).toVar();
    const k = length(K).toVar();
    const h0 = this.load(this.h0, c, x, y).toVar();
    const ph = sqrt(k.mul(G).mul(k.div(KM).mul(k.div(KM)).add(1.0))).mul(u.time).toVar();
    const e = vec2(cos(ph), sin(ph)).toVar();
    const h = cmul(h0.xy, e).add(cmul(h0.zw, vec2(e.x, e.y.negate()))).toVar();
    const kn = select(k.greaterThan(1e-6), K.div(max(k, 1e-6)), vec2(0.0)).toVar();
    // choppy displacement x' = x - lambda * k/|k| * A sin(kx): i * k/|k| * h
    const ih = cmulI(h).toVar();
    // (the dominant waves' chop scaled by chopLong, 1 by default: sharper big crests
    // without sharpening the shorter waves riding on them; the extra chop fades out from
    // the spectral peak k_p = g (Omega / U10)^2 to 3 k_p. On every wave it made the
    // 40-100 m waves into rows of sharp ridges with flat troughs, a corduroy)
    const U10 = max(length(u.wind), 0.5);
    const kp = u.omega.div(U10).mul(u.omega.div(U10)).mul(G);
    const ch = u.chop.mul(u.chopLong.sub(1.0).mul(float(1).sub(smoothstep(kp, kp.mul(3.0), k))).add(1.0));
    const hx = ih.mul(kn.x).mul(ch), hz = ih.mul(kn.y).mul(ch);
    return vec4(hx.add(ih), hz);
  });
}
