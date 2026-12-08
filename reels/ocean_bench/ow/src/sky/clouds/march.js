import { Fn, If, Loop, Break, float, vec3, vec4, clamp, dot, exp, max, min, mix, normalize, pow, sqrt, smoothstep } from 'three/tsl';
import { PI, RAY_S, MIE_E, LUM } from '../atmosphere/model.js';

// ---------------------------------------------------------------------------------------
// Cloud layer. `u`: Sky.uniforms; `atmo`: atmosphereNodes(u).

const SHAPE_TILE = 5200; // m per base-shape tile (~1.3 km cells)
const DETAIL_TILE = 480;
const WEATHER_TILE = 36000;
const R_EARTH = 6360000; // m

export function cloudNodes(u, atmo) {
  const tShape = u.tShape, tDetail = u.tDetail, tWeather = u.tWeather;
  const wind = u.uCloudWind.mul(u.uCloudTime);
  // height above the sea of a point at offset s from the viewer at height y0, on the
  // curved Earth (the drop of the surface below the tangent plane is |s.xz|^2 / 2R)
  const heightOf = (y0, s) => y0.add(s.y).add(dot(s.xz, s.xz).div(2 * R_EARTH));
  // distance from height y0 along a ray with vertical component mu to the shell at height
  // H (above the viewer), in a form free of float cancellation
  const toShell = (y0, mu, H) => {
    const C = H.sub(y0).mul(H.add(y0).add(2 * R_EARTH));
    const b = float(R_EARTH).add(y0).mul(mu);
    return C.div(b.add(sqrt(b.mul(b).add(C))));
  };

  // density at p (m, world), `detail`: include the erosion octave
  const density = (p, h01, detail) => {
    const q = p.add(vec3(wind.x, 0.0, wind.y));
    const wm = tWeather.sample(q.xz.div(WEATHER_TILE)).level(0).toVar();
    // coverage: the preset's cover, modulated by the weather map
    const cov = clamp(u.uCloudCover.mul(0.7).add(wm.r.sub(0.5).mul(0.9)).add(0.5), 0.0, 1.0).toVar();
    // cumulus profile: a flat base, rounded top; how tall each cell grows varies (G)
    const top = mix(0.45, 1.0, wm.g).mul(mix(0.85, 1.0, u.uOvercast));
    const prof = smoothstep(0.0, 0.07, h01).mul(float(1).sub(smoothstep(top.mul(0.45), top, h01)));
    const sh = tShape.sample(q.div(SHAPE_TILE).add(vec3(0.0, h01.mul(0.08), 0.0))).level(0).toVar();
    const lowF = sh.g.mul(0.625).add(sh.b.mul(0.25)).add(sh.a.mul(0.125));
    const base = clamp(sh.r.sub(lowF.oneMinus()).div(lowF), 0.0, 1.0).mul(prof);
    const d = clamp(base.sub(cov.oneMinus()).div(max(cov, 0.05)), 0.0, 1.0).mul(cov).toVar();
    if (detail) If(d.greaterThan(0.0), () => {
      const dn = tDetail.sample(q.div(DETAIL_TILE).add(vec3(wind.x, 0.0, wind.y).div(-4000.0))).level(0);
      const hf = dn.r.mul(0.625).add(dn.g.mul(0.25)).add(dn.b.mul(0.125));
      // wispy toward the base, billowy higher up
      const mod = mix(hf, hf.oneMinus(), clamp(h01.mul(4.0), 0.0, 1.0)).mul(0.5);
      d.assign(clamp(d.sub(mod).div(float(1).sub(mod)), 0.0, 1.0));
    });
    return d;
  };

  const hg = (c, g) => float(1 - g * g).div(pow(max(float(1 + g * g).sub(c.mul(2 * g)), 1e-4), 1.5)).mul(1 / (4 * PI));

  // March the layer from ro along rd (normalised). Returns (in-scattered light, transmittance).
  // `steps` primary samples, `lsteps` light samples; jitter in [0, 1).
  const march = Fn(([ro, rd, steps, lsteps, jitter]) => {
    const res = vec4(0.0, 0.0, 0.0, 1.0).toVar();
    If(u.uCloudCover.greaterThan(0.005).and(rd.y.greaterThan(-0.02)), () => {
      const base = u.uCloudBase, thick = u.uCloudThick;
      const y0 = ro.y.toVar();
      const tA = toShell(y0, rd.y, base).toVar();
      const tB = toShell(y0, rd.y, base.add(thick)).toVar();
      If(tB.greaterThan(0.0).and(y0.lessThan(base)), () => {
        const t0 = max(tA, 0.0).toVar();
        const t1 = min(tB, t0.add(16000.0)).toVar();
        const dist = max(t1.sub(t0), 1.0);
        const dt = dist.div(float(steps)).toVar();
        const L = normalize(u.uSunDir).toVar();
        const mu = dot(rd, L).toVar();
        // dual-lobe phase: strong forward (silver lining), a little back-scatter
        const sunUp = smoothstep(-0.1, 0.05, L.y);
        // sunlight at the layer (pre-exposed illuminance, reddened by the air below it)
        const sunCol = atmo.sunTransmittance(base.add(thick.mul(0.5))).mul(u.uSunE).mul(u.uWB).mul(sunUp).toVar();
        // light from the whole sky dome: the zenith and the low sky all round
        const e = 0.17, c = Math.sqrt(1 - e * e);
        const ring = atmo.atmosphere(vec3(c, e, 0.0)).add(atmo.atmosphere(vec3(-c, e, 0.0)))
          .add(atmo.atmosphere(vec3(0.0, e, c))).add(atmo.atmosphere(vec3(0.0, e, -c))).mul(0.25);
        const dome = atmo.atmosphere(vec3(0.0, 1.0, 0.0)).mul(0.4).add(ring.mul(0.6));
        const ambTop = dome.toVar();
        const ambBot = ambTop.mul(0.35).add(u.uDeck.mul(0.05)).toVar();
        const sigma = u.uCloudSigma;
        const T = float(1).toVar(), col = vec3(0.0).toVar(), depthW = float(0).toVar(), wsum = float(0).toVar();
        const t = t0.add(dt.mul(jitter)).toVar();
        Loop(steps, () => {
          const sOff = rd.mul(t).toVar();
          const p = ro.add(sOff).toVar();
          const h01 = heightOf(y0, sOff).sub(base).div(thick).toVar();
          If(h01.greaterThan(0.0).and(h01.lessThan(1.0)), () => {
            const d = density(p, h01, true).toVar();
            If(d.greaterThan(0.002), () => {
              // light march toward the sun through the cloud
              const od = float(0).toVar();
              const ls = float(60.0).toVar();
              const lo = sOff.toVar();
              Loop(lsteps, () => {
                lo.addAssign(L.mul(ls));
                const lh = heightOf(y0, lo).sub(base).div(thick);
                If(lh.lessThan(1.0), () => {
                  od.addAssign(density(ro.add(lo), clamp(lh, 0.0, 1.0), false).mul(ls));
                });
                ls.mulAssign(1.9);
              });
              const tau = od.mul(sigma).toVar();
              // Wrenninge multiple-scattering octaves: each weaker, less directional and
              // less attenuated
              const sunL = hg(mu, 0.75).mul(0.65).add(hg(mu, -0.2).mul(0.35)).mul(exp(tau.negate()))
                .add(hg(mu, 0.4).mul(0.6).add(0.1 / PI).mul(0.6).mul(exp(tau.mul(-0.25))))
                .add(float(0.4 / (4 * PI)).mul(exp(tau.mul(-0.0625))));
              // powder: the inside of a dense cloud facing away from the sun is darker
              const powder = mix(float(1).sub(exp(d.mul(sigma).mul(-160.0))).mul(1.6), 1.0, mu.mul(0.5).add(0.5).mul(0.6).add(0.2));
              const amb = mix(ambBot, ambTop, pow(h01, 0.6)).mul(float(1).sub(d.mul(0.4)));
              // in-scattering (single-scattering albedo of water droplets ~1): sun x phase
              // (with the octaves standing in for higher orders) + isotropic sky light.
              // uCloudMS: energy the 3-octave series leaves out of an optically thick
              // cloud (it converges to ~1/(1 - 0.5) of the first order; the rest of the
              // diffusion is not modelled), fixed once against the cloud albedo of
              // thick cumulus (~0.7-0.8 seen from the sunlit side).
              const S = sunCol.mul(sunL).mul(min(powder, 1.0)).mul(u.uCloudMS).add(amb).mul(d.mul(sigma));
              const ext = d.mul(sigma);
              const st = exp(ext.mul(dt).negate());
              col.addAssign(T.mul(S.sub(S.mul(st)).div(max(ext, 1e-6))));
              depthW.addAssign(t.mul(T.mul(st.oneMinus())));
              wsum.addAssign(T.mul(st.oneMinus()));
              T.mulAssign(st);
            });
          });
          If(T.lessThan(0.02), () => { Break(); });
          t.addAssign(dt);
        });
        // by moonlight the eye sees no colour (as atmosphere())
        const cl = dot(col, LUM);
        col.assign(mix(col, vec3(cl).mul(vec3(0.55, 0.72, 1.15)), u.uNight.mul(0.75)));
        // (lightning lighting the deck from inside is added on the dome: Sky.js)
        // Aerial perspective: the air between us and the cloud dims it (blue most) and adds
        // the sky's own light, so far clouds sink into the horizon haze. Extinction of the
        // air at the cloud's mean height (m^-1), over the mean depth of what we saw.
        const dMean = wsum.greaterThan(1e-4).select(depthW.div(max(wsum, 1e-4)), t0);
        const ext = vec3(...RAY_S).mul(0.9e-3).add(float(MIE_E * 0.6e-3).mul(u.uHaze)).mul(u.uCloudAP);
        const Tair = exp(ext.mul(dMean).negate()).toVar();
        Tair.assign(mix(Tair, vec3(dot(Tair, LUM)), u.uNight)); // no colour by moonlight
        const lT = dot(Tair, LUM);
        const a = T.oneMinus();
        const skyBehind = atmo.atmosphere(rd);
        res.assign(vec4(col.mul(Tair).add(skyBehind.mul(a).mul(vec3(lT).sub(Tair))), float(1).sub(a.mul(lT))));
      });
    });
    return res;
  });

  // Fraction of sunlight getting through the cloud layer to the sea at p0 (m): the same
  // curved layer and the same fade into the haze as the dome's clouds, so the glitter
  // shows wherever the sun disc does.
  const shadow = Fn(([p0]) => {
    const L = normalize(u.uSunDir).toVar();
    const vis = float(1).toVar();
    If(L.y.greaterThan(-0.02).and(u.uCloudCover.greaterThan(0.005)), () => {
      const base = u.uCloudBase, thick = u.uCloudThick;
      const y0 = max(p0.y, 0.0);
      const tA = toShell(y0, L.y, base).toVar();
      const tB = toShell(y0, L.y, base.add(thick));
      const len = min(tB.sub(tA), 8000.0).toVar();
      // Penumbra: the sun is a 0.53 deg disc, so a cloud edge at distance t casts a soft
      // edge t * 0.0093 wide (~200 m at sunset). Four rays across it, perpendicular to the
      // sun in the horizontal plane (where low-sun shadows are long and thin).
      const side = normalize(vec3(L.z.negate(), 0.0, L.x).add(vec3(1e-5, 0.0, 0.0))).toVar();
      const w = tA.mul(0.0093).toVar();
      const N = 10;
      const T = float(0).toVar();
      Loop(4, ({ i: k }) => {
        const off = side.mul(w.mul(float(k).sub(1.5).div(3.0)));
        const od = float(0).toVar();
        Loop(N, ({ i }) => {
          const so = L.mul(tA.add(float(i).add(0.5).div(N).mul(len)));
          const h01 = heightOf(y0, so).sub(base).div(thick);
          od.addAssign(density(p0.add(so).add(off), clamp(h01, 0.0, 1.0), false).mul(len.div(N)));
        });
        // direct beam: Beer-Lambert through the droplets
        T.addAssign(exp(od.mul(u.uCloudSigma).negate()).mul(0.25));
      });
      // match the dome near the horizon, where the farthest clouds sink into the air's
      // glow (the haze's own dimming of the sun is in its transmittance)
      const fh = float(1).sub(exp(tA.div(-60000.0)));
      vis.assign(mix(T, 1.0, fh));
    });
    return vis;
  });

  return { march, shadow, density };
}

export { LUM };
