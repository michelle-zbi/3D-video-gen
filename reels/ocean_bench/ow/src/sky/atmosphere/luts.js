import * as THREE from 'three/webgpu';
import { Fn, If, Loop, float, vec2, vec3, vec4, uv, texture, clamp, dot, exp, max, normalize, sqrt, length, acos, cos, sin } from 'three/tsl';
import { PI, RG, RT, H_RT, MIE_G, medium, raySphere, rayleighPhase, miePhase, transmittanceUV } from './model.js';

// ---------------------------------------------------------------------------------------
// The three LUT passes

function quadPass(fragmentNode) {
  const m = new THREE.NodeMaterial();
  m.fragmentNode = fragmentNode;
  m.depthTest = false;
  m.depthWrite = false;
  return new THREE.QuadMesh(m);
}

function lutTarget(w, h) {
  const rt = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
  rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
  rt.texture.generateMipmaps = false;
  return rt;
}

export class AtmosphereLUTs {
  // `u`: Sky.uniforms (uSunDir, uHaze, uViewH)
  constructor(u) {
    this.u = u;
    this.transmittance = lutTarget(256, 64);
    this.multiScatter = lutTarget(32, 32);
    this.skyView = lutTarget(192, 108);
    const tT = texture(this.transmittance.texture);
    const tMS = texture(this.multiScatter.texture);
    this.tTransmittance = tT;
    this.tSkyView = texture(this.skyView.texture);
    const haze = u.uHaze;

    const sampleT = (r, mu) => tT.sample(transmittanceUV(r, mu)).level(0).rgb;
    // the sun is hidden below the planet's horizon
    const sunShadow = (r, mu) => mu.lessThan(sqrt(max(float(1).sub(float(RG * RG).div(r.mul(r))), 0.0)).negate()).select(0.0, 1.0);

    // -- transmittance --
    this.passT = quadPass(Fn(() => {
      const x = uv();
      const rho = x.y.mul(H_RT);
      const r = sqrt(rho.mul(rho).add(RG * RG)).toVar();
      const dMin = float(RT).sub(r), dMax = rho.add(H_RT);
      const d = dMin.add(x.x.mul(dMax.sub(dMin)));
      const mu = clamp(d.equal(0.0).select(float(1), float(H_RT * H_RT).sub(rho.mul(rho)).sub(d.mul(d)).div(r.mul(2.0).mul(d))), -1.0, 1.0).toVar();
      const ro = vec3(0.0, r, 0.0), rd = vec3(sqrt(max(float(1).sub(mu.mul(mu)), 0.0)), mu, 0.0);
      const tMax = max(raySphere(ro, rd, RT), 0.0).toVar();
      const od = vec3(0.0).toVar();
      const N = 40;
      Loop(N, ({ i }) => {
        const t = float(i).add(0.5).div(N).mul(tMax);
        const h = length(ro.add(rd.mul(t))).sub(RG);
        od.addAssign(medium(h, haze).ext.mul(tMax.div(N)));
      });
      return vec4(exp(od.negate()), 1.0);
    })());

    // -- multiple scattering (Hillaire 2020, section 5.5) --
    this.passMS = quadPass(Fn(() => {
      const x = uv();
      const muS = x.x.mul(2.0).sub(1.0);
      const r = float(RG + 0.01).add(x.y.mul(RT - RG - 0.02)).toVar();
      const ro = vec3(0.0, r, 0.0);
      const sunDir = vec3(sqrt(max(float(1).sub(muS.mul(muS)), 0.0)), muS, 0.0).toVar();
      const L2 = vec3(0.0).toVar(), fms = vec3(0.0).toVar();
      const SQ = 8, STEPS = 20;
      Loop(SQ * SQ, ({ i }) => {
        const a = float(i.mod(SQ)).add(0.5).div(SQ);
        const b = float(i.div(SQ)).add(0.5).div(SQ);
        const theta = a.mul(2 * PI), phi = acos(float(1).sub(b.mul(2.0)));
        const rd = vec3(cos(theta).mul(sin(phi)), cos(phi), sin(theta).mul(sin(phi))).toVar();
        const tG = raySphere(ro, rd, RG).toVar();
        const tTop = raySphere(ro, rd, RT);
        const tMax = tG.greaterThan(0.0).select(tG, tTop).toVar();
        const dt = tMax.div(STEPS);
        const T = vec3(1.0).toVar(), L = vec3(0.0).toVar(), F = vec3(0.0).toVar();
        Loop(STEPS, ({ i: k }) => {
          const p = ro.add(rd.mul(float(k).add(0.3).mul(dt))).toVar();
          const pr = length(p).toVar();
          const up = p.div(pr);
          const mus = dot(up, sunDir);
          const m0 = medium(pr.sub(RG), haze);
          // Hillaire's approximation treats the light between scattering events as
          // isotropic; aerosol scatters strongly forward. Delta-Eddington scaling (Joseph
          // et al. 1976) moves the forward peak f = g^2 of the Mie phase function into the
          // unscattered beam: sigma_s' = sigma_s (1 - f), sigma_e' = sigma_e - f sigma_s.
          // Without it the multiple scattering came out 30-40% above a Monte Carlo
          // reference at turbidity 3 (with the full transport correction 1 - g, ~25% below).
          const f = MIE_G * MIE_G;
          const m = { scat: m0.rayS.add(m0.mieS.mul(1 - f)), ext: m0.ext.sub(m0.mieS.mul(f)) };
          const sunT = sampleT(pr, mus).mul(sunShadow(pr, mus));
          const stepT = exp(m.ext.mul(dt).negate()).toVar();
          const S = m.scat.mul(sunT).mul(1 / (4 * PI));
          const ext = max(m.ext, vec3(1e-6));
          L.addAssign(T.mul(S.sub(S.mul(stepT)).div(ext)));
          F.addAssign(T.mul(m.scat.sub(m.scat.mul(stepT)).div(ext)));
          T.mulAssign(stepT);
        });
        // light reflected by the ground (sea, albedo ~0.1)
        If(tG.greaterThan(0.0), () => {
          const p = ro.add(rd.mul(tG));
          const n = normalize(p);
          const mus = dot(n, sunDir);
          L.addAssign(T.mul(sampleT(float(RG), mus)).mul(max(mus, 0.0)).mul(0.1 / PI));
        });
        L2.addAssign(L.div(SQ * SQ));
        fms.addAssign(F.div(SQ * SQ));
      });
      return vec4(L2.div(max(vec3(1.0).sub(fms), vec3(1e-3))), 1.0);
    })());

    // -- sky view --
    const viewR = float(RG).add(u.uViewH);
    const sampleMS = (r, mus) => tMS.sample(vec2(mus.mul(0.5).add(0.5), r.sub(RG).div(RT - RG))).level(0).rgb;
    this.passSV = quadPass(Fn(() => {
      const x = uv();
      const r = viewR.toVar();
      const vHor = sqrt(max(r.mul(r).sub(RG * RG), 0.0));
      const beta = acos(clamp(vHor.div(r), -1.0, 1.0)).toVar();
      const zh = float(PI).sub(beta).toVar();
      const vz = float(0).toVar();
      If(x.y.lessThan(0.5), () => {
        const c = float(1).sub(x.y.mul(2.0));
        vz.assign(zh.mul(float(1).sub(c.mul(c))));
      }).Else(() => {
        const c = x.y.mul(2.0).sub(1.0);
        vz.assign(zh.add(beta.mul(c.mul(c))));
      });
      const cx = x.x.mul(x.x);
      const lv = cx.mul(2.0).sub(1.0).negate().toVar(); // cos(view azimuth - sun azimuth)
      const sunY = this.u.uSunDir.y;
      const sunDir = vec3(sqrt(max(float(1).sub(sunY.mul(sunY)), 0.0)), sunY, 0.0).toVar();
      const sz = sin(vz);
      const rd = vec3(sz.mul(lv), cos(vz), sz.mul(sqrt(max(float(1).sub(lv.mul(lv)), 0.0)))).toVar();
      const ro = vec3(0.0, r, 0.0);
      const tG = raySphere(ro, rd, RG).toVar();
      const tTop = raySphere(ro, rd, RT);
      const tMax = tG.greaterThan(0.0).select(tG, tTop).toVar();
      const nu = dot(rd, sunDir).toVar();
      const pR = rayleighPhase(nu), pM = miePhase(nu);
      const T = vec3(1.0).toVar(), L = vec3(0.0).toVar();
      const N = 96;
      const tPrev = float(0).toVar();
      Loop(N, ({ i }) => {
        const f1 = float(i).add(1.0).div(N);
        const t1 = tMax.mul(f1.mul(f1)).toVar();
        const dt = t1.sub(tPrev).toVar();
        const t = tPrev.add(dt.mul(0.3));
        tPrev.assign(t1);
        const p = ro.add(rd.mul(t)).toVar();
        const pr = length(p).toVar();
        const mus = dot(p.div(pr), sunDir).toVar();
        const m = medium(pr.sub(RG), haze);
        const sunT = sampleT(pr, mus).mul(sunShadow(pr, mus));
        const S = sunT.mul(m.rayS.mul(pR).add(vec3(m.mieS.mul(pM)))).add(sampleMS(pr, mus).mul(m.scat));
        const stepT = exp(m.ext.mul(dt).negate()).toVar();
        const ext = max(m.ext, vec3(1e-6));
        L.addAssign(T.mul(S.sub(S.mul(stepT)).div(ext)));
        T.mulAssign(stepT);
      });
      return vec4(L, 1.0);
    })());
    this.staticDone = false;
  }

  // Transmittance and multiple scattering depend only on the atmosphere (haze); the sky
  // view also on the sun and the viewer's altitude.
  render(renderer, { all = false } = {}) {
    const prev = renderer.getRenderTarget();
    if (all || !this.staticDone) {
      renderer.setRenderTarget(this.transmittance); this.passT.render(renderer);
      renderer.setRenderTarget(this.multiScatter); this.passMS.render(renderer);
      this.staticDone = true;
    }
    renderer.setRenderTarget(this.skyView); this.passSV.render(renderer);
    renderer.setRenderTarget(prev);
  }
}
