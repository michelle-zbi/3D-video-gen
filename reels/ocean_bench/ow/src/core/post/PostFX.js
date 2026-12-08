// Camera finishing: what turns the scene's HDR radiance into a frame that reads as filmed.
//
// Adapted from Ultra-Water's src/engine/PostFX.js (Humpalumps, MIT, 2026; see NOTICE),
// ported from GLSL to TSL so it runs on WebGPU and on three's WebGL 2 fallback, and fitted to
// this app's physically pre-exposed scene (Sky.js: radiance = cd/m^2 x uExposure).
//
// Per frame, after the scene is drawn into a 4x MSAA half-float target:
//  1. Metering (2 small passes): the frame -> 32 x 32 of centre-weighted log2 luminance
//     (each texel 4 x 4 taps over its footprint; highlights clamped so glints and the sun
//     don't pump it) -> 1 x 1 mean, turned into a camera exposure and adapted over time in
//     log space, like an eye: faster to bright (~0.35 s) than to dark (~1.5 s). The meter puts
//     the log-average at middle grey, scaled by the eye's adaptation key (Krawczyk et al.
//     2005) relative to daylight so dusk and night stay darker, as we perceive them. The
//     state is the absolute exposure (log2, in 1/(cd/m^2)), so changes of the scene's
//     pre-exposure don't make it jump. In the render harness (?shot) it snaps every frame,
//     so stills are reproducible.
//  2. Bloom and glare (dual filter, Jimenez 2014 / Martin 2015): a half-resolution prefilter of
//     the light a pixel scatters - a fraction of what is above a threshold given in stops over
//     middle grey on the exposed frame (it scales with the exposure, as a lens' glare scales
//     with what reaches the sensor), plus a small fraction of all of it (veiling glare) -
//     13-tap downsamples to 1/64 and 9-tap tent upsamples summed back up. The composite adds
//     the halo and takes the same light out of the source pixel, so bloom spreads energy
//     instead of adding it. (Ultra-Water's Karis average is left out: it would keep sparse
//     glints out of the halo while the composite still took their light away.)
//  3. Composite: exposure (the GUI value is compensation in EV), bloom, optional natural
//     vignetting (cos^4 falloff of the lens, off by default), tone mapping (AgX with a look,
//     ACES or Neutral), sRGB encoding and a TPDF dither of +-1 LSB before the 8-bit store, which
//     breaks up banding in the sky and the water gradients.
import * as THREE from 'three/webgpu';
import {
  Fn, uniform, texture, uv, vec2, vec3, vec4, float, exp2, log2, log, clamp, max, min, dot, mix, pow, fract, smoothstep,
  select, mat3, screenCoordinate, acesFilmicToneMapping, neutralToneMapping, sRGBTransferOETF, Loop, exp, floor, If,
} from 'three/tsl';

const LEVELS = 6;
const METER = 32;
const LUMA = vec3(0.2126, 0.7152, 0.0722);

const rt = (w, h, opts = {}) => new THREE.RenderTarget(w, h, {
  type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false,
  minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...opts,
});

// The adapted exposure, shared with materials that must stay put on screen whatever the
// exposure (boats.js spray): log2 of the absolute exposure in r. A 1 x 1 placeholder until
// the first metered frame.
const placeholder = new THREE.DataTexture(new Float32Array([-12, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
placeholder.needsUpdate = true;
const stateTex = texture(placeholder, vec2(0.5, 0.5));
const uPreExposure = uniform(1);   // the scene's pre-exposure (Sky uExposure)
const uCompensation = uniform(1);  // 2^EV
const uAuto = uniform(1);
// total exposure applied to the HDR frame (scene units -> exposed)
export const cameraExposure = select(uAuto.greaterThan(0.5), exp2(stateTex.r).div(uPreExposure), float(1)).mul(uCompensation);

// AgX (Sobotka; Filament/Blender, as three's agxToneMapping) with a look in the encoded
// domain: power (contrast) and saturation, as Ultra-Water's.
const agxLook = Fn(([c, look, maxEv]) => {
  const LIN_SRGB_TO_REC2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
  const REC2020_TO_LIN_SRGB = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
  const INSET = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const OUTSET = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  const MIN_EV = -12.47393, MAX_EV = 4.026069, GREY = Math.log2(0.18);
  const e = log2(max(INSET.mul(LIN_SRGB_TO_REC2020.mul(c)), 1e-10)).toVar();
  // white point (maxEv, stops over grey) moved for the highlights only: above middle grey
  // the log range is squeezed so the same encoded value is reached maxEv rather than 4.03
  // stops up; middle grey and everything below stay on Sobotka's AgX
  e.assign(select(e.greaterThan(GREY), e.sub(GREY).mul(float(MAX_EV - GREY).div(maxEv.sub(GREY))).add(GREY), e));
  const x = clamp(e.sub(MIN_EV).div(MAX_EV - MIN_EV), 0, 1).toVar();
  const x2 = x.mul(x), x4 = x2.mul(x2);
  // the default contrast curve (6th-order fit)
  const y = x4.mul(x2).mul(15.5).sub(x4.mul(x).mul(40.14)).add(x4.mul(31.96)).sub(x2.mul(x).mul(6.868)).add(x2.mul(0.4298)).add(x.mul(0.1191)).sub(0.00232).toVar();
  y.assign(pow(max(y, 0), vec3(look.x)));
  const l = dot(y, LUMA);
  y.assign(mix(vec3(l), y, look.y));
  return clamp(REC2020_TO_LIN_SRGB.mul(pow(max(OUTSET.mul(y), 0), vec3(2.2))), 0, 1);
});

// AgX's inset matrix and log encoding take bright, saturated light (the sky round the sun,
// a sunset) toward white faster than film does: sunsets go beige and the sky by the sun grey.
// In the highlights, blend toward a hue-preserving mapping of the same curve (the input's
// chromaticity scaled so its largest channel lands where AgX puts a grey of that value),
// weighted by how bright the AgX result is; mids and shadows keep plain AgX.
const agxRestore = Fn(([c, look, amount, from, maxEv]) => {
  const agx = agxLook(c, look, maxEv).toVar();
  const m = max(max(c.r, c.g), max(c.b, 1e-6));
  const tm = agxLook(vec3(m), look, maxEv).x;
  const hp = c.mul(tm.div(m));
  // (the sun's disc and the brightest glints still go to white, as on film)
  const w = smoothstep(from, 0.95, dot(agx, LUMA)).mul(amount).mul(smoothstep(8, 64, m).oneMinus());
  return mix(agx, hp, w);
});

// Hash without Sine (Dave Hoskins, MIT), as in Ultra-Water
const hash33 = Fn(([p0]) => {
  const p = fract(p0.mul(vec3(0.1031, 0.1030, 0.0973))).toVar();
  p.addAssign(dot(p, p.yxz.add(33.33)));
  return fract(p.xxy.add(p.yxx).mul(p.zyx));
});

// The scene drawn at a lower resolution than the screen (PostFX.scale < 1), upscaled in the
// composite: Catmull-Rom (bicubic, sharper than bilinear) from 9 bilinear taps (the
// weights of each 4 x 4 row folded into 3 taps, as in Jimenez's filmic SMAA), clamped
// to the range of the five central taps so a bright glint or the sun's disc can't ring
// into a dark halo (the HDR frame's contrasts are far beyond the filter's overshoot).
const sampleCatmullRom = (tex, p0, texel) => {
  const size = vec2(1).div(texel);
  const sp = p0.mul(size);
  const t1 = floor(sp.sub(0.5)).add(0.5);
  const f = sp.sub(t1);
  const w0 = f.mul(f.mul(f.mul(-0.5).add(1.0)).sub(0.5));
  const w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1.0);
  const w2 = f.mul(f.mul(f.mul(-1.5).add(2.0)).add(0.5));
  const w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
  const w12 = w1.add(w2);
  const t0 = t1.sub(1).mul(texel), t3 = t1.add(2).mul(texel), t12 = t1.add(w2.div(w12)).mul(texel);
  const tap = (x, y) => tex.sample(vec2(x, y)).level(0).rgb;
  const c = tap(t12.x, t12.y).toVar(), n = tap(t12.x, t0.y).toVar(), s = tap(t12.x, t3.y).toVar();
  const w = tap(t0.x, t12.y).toVar(), e = tap(t3.x, t12.y).toVar();
  const r = tap(t0.x, t0.y).mul(w0.x).add(n.mul(w12.x)).add(tap(t3.x, t0.y).mul(w3.x)).mul(w0.y)
    .add(w.mul(w0.x).add(c.mul(w12.x)).add(e.mul(w3.x)).mul(w12.y))
    .add(tap(t0.x, t3.y).mul(w0.x).add(s.mul(w12.x)).add(tap(t3.x, t3.y).mul(w3.x)).mul(w3.y));
  const lo = min(min(min(c, n), min(s, w)), e), hi = max(max(max(c, n), max(s, w)), e);
  return clamp(r, lo, hi);
};

export class PostFX {
  params = {
    autoExposure: true,
    compensation: 0,        // EV
    // (+0.25 EV calibration: with the sky's real ambient (Sky.readAmbient, now in the harness
    // too) the scene meter reads the daytime sky ~0.6 EV brighter than its old CPU estimate,
    // and frames came out ~10 % darker and greyer than the look was tuned at)
    calibrationEV: 0.25,
    keyValue: 0.2,          // the metered log-average lands here (about middle grey)
    adaptUp: 3,             // 1/s, scene got brighter (exposure falls)
    adaptDown: 0.7,         // 1/s, scene got darker
    meterWeight: 0.35,      // how far (in log) the view meter moves the exposure off the scene meter
    range: 3,               // and at most this many stops
    bloom: 0.4,             // fraction of the light above the threshold spread into the halo
    glare: 0.03,            // fraction of all light spread (veiling glare)
    bloomThreshold: 2,      // stops over middle grey (exposed); AgX reaches white ~4 stops over
    bloomKnee: 1,           // stops
    bloomClamp: 64,         // exposed luminance cap of what blooms (fireflies, the sun disc)
    vignette: 0,            // 0-1: amount of the lens' cos^4 falloff
    tint: [1, 1, 1],        // colour grade: linear gains before tone mapping
    toneMapping: 'AgX',
    // AgX look (in its encoded domain, as Blender's 'Punchy'): base AgX greys bright skies
    // and sunsets more than film does. Tuned toward the owner's reference beach footage
    // (three.js, likely Water Pro): airy, soft contrast, moderate saturation.
    contrast: 1.2,
    saturation: 1.36,
    restore: 0.35,          // hue-preserving share in the highlights (agxRestore)
    restoreFrom: 0.45,      // from this linear output luminance up
    // AgX's white point above middle grey, highlights only (Sobotka's is 4.03 log2 exposed,
    // 6.5 stops over grey). 2.5 keeps the sky round the sun and sunlit cloud bright and
    // coloured instead of AgX's grey; Shoreline keeps 4.03, which matches the reference
    // beach footage's soft highlights (presets: agxWhiteEV)
    whiteEV: 2.5,
    // with the sun low (sunElevation under ~15 deg, eased) the look moves to these: sunsets
    // and golden hour keep their warmth (a 'punchy' AgX look plus more highlight hue)
    // (and AgX's white point comes down to 2.5 stops: at 4 the sky round a low sun went to
    // a flat beige haze as it climbed)
    // (and a third of a stop down: the auto exposure meters a low sun's bright sky and sea
    // up to a milky cream; held back, the sky and water keep their depth and colour)
    lowSun: { contrast: 1.38, saturation: 1.5, restore: 0.8, whiteEV: 2.5, exposureEV: -0.35 },
    sunElevation: 45,       // deg, set by the app (main.js applyLook)
  };

  // deterministic: frames that depend only on the scene (no TAA-style jitter or frame
  // counter, the exposure snapped instead of adapting): the render harness (main.js, ?shot)
  // samples: the scene target's MSAA (4; the phone profile takes 2)
  constructor(renderer, { deterministic = false, samples = 4 } = {}) {
    this.renderer = renderer;
    this.deterministic = deterministic;
    const p = this.params;
    this.hdr = rt(1, 1, { depthBuffer: true, samples });
    this.levels = Array.from({ length: LEVELS }, () => rt(1, 1));
    this.meterRT = rt(METER, METER);
    this.state = [0, 1].map(() => rt(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this._cur = 0;
    this._snap = true;
    // The scene's resolution as a fraction of the drawing buffer's (each axis), for a
    // dynamic resolution: the composite upscales it to the screen, which keeps its
    // full resolution (as do the tone mapping, dither and anything drawn over it).
    this.scale = 1;
    this._frame = 0;

    // uniforms
    this.u = {
      jitter: uniform(new THREE.Vector2(0.5, 0.5)),
      meterMax: uniform(16),
      k: uniform(new THREE.Vector2(1, 1)),
      key: uniform(0.18), range: uniform(3), weight: uniform(0.5),
      thr: uniform(1), knee: uniform(0.5), clampL: uniform(64), bloom: uniform(0.4), glare: uniform(0.03),
      vignette: uniform(0), tint: uniform(new THREE.Vector3(1, 1, 1)), tanHalf: uniform(new THREE.Vector2(1, 1)), upscale: uniform(0),
      look: uniform(new THREE.Vector2(1, 1)), restore: uniform(0.35), restoreFrom: uniform(0.45), maxEv: uniform(2.5), frame: uniform(0),
      texel: Array.from({ length: LEVELS + 1 }, () => uniform(new THREE.Vector2(1, 1))),
    };
    this.uPreExposure = uPreExposure;
    this.uCompensation = uCompensation;
    this.uAuto = uAuto;
    const u = this.u;
    const quad = (node, blending) => {
      const m = new THREE.NodeMaterial();
      m.fragmentNode = node;
      m.depthTest = false; m.depthWrite = false;
      if (blending) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendEquation = THREE.AddEquation; }
      return new THREE.QuadMesh(m);
    };

    // ---- metering: HDR -> METER x METER of (w log2 L, w) ----
    const hdrTex = texture(this.hdr.texture);
    this.meterPass = quad(Fn(() => {
      const p0 = uv();
      const acc = float(0).toVar();
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const o = vec2(i, j).add(u.jitter).mul(0.25).sub(0.5).div(METER);
        const c = max(hdrTex.sample(p0.add(o)).rgb, 0);
        acc.addAssign(log2(clamp(dot(c, LUMA), 6.1e-5, u.meterMax)));
      }
      // centre-weighted (Gaussian, sigma half the half-frame)
      const d = p0.mul(2).sub(1);
      const w = exp(dot(d, d).mul(-2));
      return vec4(acc.div(16).mul(w), w, 0, 1);
    })());

    // ---- adaptation: METER x METER -> 1 x 1 (log2 absolute exposure), eased from the last ----
    const meterTex = texture(this.meterRT.texture);
    this.prevTex = texture(this.state[0].texture, vec2(0.5, 0.5));
    const prevTex = this.prevTex;
    this.adaptPass = quad(Fn(() => {
      const s = vec2(0).toVar();
      Loop(16, 16, ({ i, j }) => {
        s.addAssign(meterTex.sample(vec2(float(i), float(j)).add(0.5).div(16)).level(0).xy);
      });
      const mean = s.x.div(max(s.y, 1e-6));              // log2 of the exposed log-average
      const Labs = exp2(mean).div(uPreExposure);          // cd/m^2
      const keyOf = (L) => float(1.03).sub(float(2).div(log(L.add(1)).div(Math.LN10).add(2)));
      const keyDay = 1.03 - 2 / (2 + Math.log10(2501));
      // exposure that takes the log-average to middle grey (x the eye's key), absolute
      const target = log2(u.key.mul(keyOf(Labs)).div(keyDay)).sub(mean).toVar();
      // partly trust the view: a camera's average meter alone renders a bright beach or a
      // dark sea from above mid-grey; the eye (and a good evaluative meter) keeps some of the
      // scene's real brightness, so move only part of the way off the scene's incident-light
      // pre-exposure (Sky.computeExposure)
      target.assign(clamp(target.mul(u.weight), u.range.negate(), u.range).add(log2(uPreExposure)));
      const prev = prevTex.r;
      const k = select(target.lessThan(prev), u.k.x, u.k.y);
      const st = mix(prev, target, k).toVar();
      // NaN / first frame guard
      st.assign(select(st.equal(st).and(prev.greaterThan(-60)), st, target));
      return vec4(st, mean, 0, 1);
    })());

    // ---- bloom ----
    // The light a pixel scatters into the halo (exposed units): a fraction `bloom` of what is
    // above the threshold (soft knee) plus a fraction `glare` of all of it (the lens' veiling
    // glare, ~1-4 % for real lenses, which lifts the shadows next to bright areas), capped at
    // clampL (fireflies, the sun disc).
    const scatter = (c) => {
      const l = max(dot(c, LUMA), 1e-4);
      const cc = c.mul(min(1, u.clampL.div(l)));
      const lc = min(l, u.clampL);
      const q = clamp(lc.sub(u.thr).add(u.knee), 0, u.knee.mul(2));
      return cc.mul(max(q.mul(q).div(u.knee.mul(4)), lc.sub(u.thr)).div(lc).mul(u.bloom).add(u.glare));
    };
    const down = (src, texel, prefilter) => Fn(() => {
      const p0 = uv();
      const ex = cameraExposure;
      const tap = (x, y) => {
        const c = src.sample(p0.add(vec2(x, y).mul(texel))).rgb;
        return prefilter ? scatter(max(c, 0).mul(ex)) : c;
      };
      const a = tap(-2, 2), b = tap(0, 2), c = tap(2, 2), d = tap(-2, 0), e = tap(0, 0), f = tap(2, 0);
      const g = tap(-2, -2), h = tap(0, -2), i = tap(2, -2), j = tap(-1, 1), k = tap(1, 1), l = tap(-1, -1), m = tap(1, -1);
      // 13 taps as five overlapping 2 x 2 boxes (Jimenez 2014); energy-preserving weights
      const r = j.add(k).add(l).add(m).mul(0.125)
        .add(a.add(b).add(d).add(e).add(b.add(c).add(e).add(f)).add(d.add(e).add(g).add(h)).add(e.add(f).add(h).add(i)).mul(0.03125));
      return vec4(r, 1);
    })();
    const up = (src, texel) => Fn(() => {
      const p0 = uv();
      const t = (x, y, w) => src.sample(p0.add(vec2(x, y).mul(texel))).rgb.mul(w);
      const s = t(-1, -1, 1).add(t(0, -1, 2)).add(t(1, -1, 1)).add(t(-1, 0, 2)).add(t(0, 0, 4)).add(t(1, 0, 2)).add(t(-1, 1, 1)).add(t(0, 1, 2)).add(t(1, 1, 1));
      return vec4(s.div(16), 1);
    })();
    const L = this.levels;
    this.downPasses = L.map((_, i) => quad(i === 0 ? down(hdrTex, u.texel[0], true) : down(texture(L[i - 1].texture), u.texel[i], false)));
    // up i: level i+1 (coarser) added onto level i
    this.upPasses = L.slice(0, -1).map((_, i) => quad(up(texture(L[i + 1].texture), u.texel[i + 2]), true));

    // ---- composite ----
    const bloomTex = texture(L[0].texture);
    const composite = (mode) => Fn(() => {
      const p0 = uv();
      const c = vec3(0).toVar();
      If(u.upscale.greaterThan(0.5), () => { c.assign(sampleCatmullRom(hdrTex, p0, u.texel[0])); }).Else(() => { c.assign(hdrTex.sample(p0).rgb); });
      c.mulAssign(cameraExposure);
      // bloom and glare: the halo gains what the source pixel loses (sum of LEVELS levels, each a
      // full copy of the prefiltered light, hence the division)
      const b = bloomTex.sample(p0).rgb.div(LEVELS);
      c.assign(max(c.add(b).sub(scatter(c)), 0));
      // natural vignetting: cos^4 of the angle off axis (tan from the frame position)
      const t = p0.mul(2).sub(1).mul(u.tanHalf);
      const ct2 = float(1).div(dot(t, t).add(1));
      c.mulAssign(mix(1, ct2.mul(ct2), u.vignette));
      // a colour grade's tint (linear gains, 1 = none; the storm presets cool theirs)
      c.mulAssign(u.tint);
      const tm = mode === 'ACES' ? acesFilmicToneMapping(c, float(1)) : mode === 'Neutral' ? neutralToneMapping(c, float(1)) : agxRestore(c, u.look, u.restore, u.restoreFrom, u.maxEv);
      const o = sRGBTransferOETF(tm);
      // TPDF dither, +-1 LSB of an 8-bit store
      const fc = vec3(screenCoordinate.xy, u.frame);
      const n = hash33(fc).add(hash33(fc.add(vec3(0, 0, 17))));
      return vec4(o.add(n.sub(1).div(255)), 1);
    })();
    this.compPasses = { AgX: quad(composite('AgX')), ACES: quad(composite('ACES')), Neutral: quad(composite('Neutral')) };
    this._size = new THREE.Vector2();
  }

  // The next frame meters from scratch instead of easing (new scene, preset, resize).
  snap() { this._snap = true; }

  // The target the scene renders into (sized to the drawing buffer, times scale).
  target() {
    const s = this.renderer.getDrawingBufferSize(this._size);
    const k = Math.min(Math.max(this.scale, 0.1), 1);
    const w = Math.max(1, Math.round(s.x * k)), h = Math.max(1, Math.round(s.y * k));
    this.u.upscale.value = w < s.x || h < s.y ? 1 : 0;
    if (this.hdr.width !== w || this.hdr.height !== h) {
      this.hdr.setSize(w, h);
      this._haloClear = false;
      this.u.texel[0].value.set(1 / w, 1 / h);
      let lw = w, lh = h;
      for (let i = 0; i < LEVELS; i++) {
        lw = Math.max(1, Math.floor(lw / 2)); lh = Math.max(1, Math.floor(lh / 2));
        this.levels[i].setSize(lw, lh);
        this.u.texel[i + 1].value.set(1 / lw, 1 / lh);
      }
    }
    return this.hdr;
  }

  // Meter, bloom and composite this.hdr to the screen. dt: seconds since the last frame;
  // camera: for the vignette's field angle; preExposure: the scene's (Sky uExposure).
  render(dt, camera, preExposure) {
    const r = this.renderer, p = this.params, u = this.u;
    dt = dt > 0 ? Math.min(dt, 1) : 0;
    this._frame = (this._frame + 1) & 255;
    uPreExposure.value = preExposure;
    const tLow = THREE.MathUtils.smoothstep(15 - (p.sunElevation ?? 45), 0, 12);
    uCompensation.value = Math.pow(2, p.compensation + (p.calibrationEV ?? 0) + tLow * (p.lowSun.exposureEV ?? 0));
    uAuto.value = p.autoExposure ? 1 : 0;
    const prevTarget = r.getRenderTarget(), prevClear = r.autoClear;
    r.autoClear = false;

    if (p.autoExposure) {
      const f = this.deterministic ? 0 : this._frame;
      // R2 sequence jitter of the metering grid (fixed in the harness)
      u.jitter.value.set(this.deterministic ? 0.5 : (f * 0.7548776662466927) % 1, this.deterministic ? 0.5 : (f * 0.5698402909980532) % 1);
      u.meterMax.value = 16;
      r.setRenderTarget(this.meterRT); this.meterPass.render(r);
      const snap = this._snap || this.deterministic;
      u.k.value.set(snap ? 1 : 1 - Math.exp(-dt * p.adaptUp), snap ? 1 : 1 - Math.exp(-dt * p.adaptDown));
      u.key.value = p.keyValue;
      u.range.value = p.range;
      u.weight.value = p.meterWeight;
      this.prevTex.value = this.state[this._cur].texture;
      this._cur ^= 1;
      r.setRenderTarget(this.state[this._cur]); this.adaptPass.render(r);
      stateTex.value = this.state[this._cur].texture;
      this._snap = false;
    } else this._snap = true;

    const ln2 = Math.LN2;
    const thr = 0.18 * Math.pow(2, p.bloomThreshold);
    u.thr.value = thr;
    u.knee.value = Math.max(thr * (1 - Math.exp(-p.bloomKnee * ln2)), 1e-4);
    u.clampL.value = p.bloomClamp;
    u.bloom.value = p.bloom;
    u.glare.value = p.glare;
    if (p.bloom > 0 || p.glare > 0) {
      for (let i = 0; i < LEVELS; i++) { r.setRenderTarget(this.levels[i]); this.downPasses[i].render(r); }
      for (let i = LEVELS - 2; i >= 0; i--) { r.setRenderTarget(this.levels[i]); this.upPasses[i].render(r); }
      this._haloClear = false;
    } else if (!this._haloClear) {
      // bloom and glare off (the phone profile): no passes, and the halo the composite adds
      // cleared once, so the last one drawn doesn't stay on the screen
      const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
      r.setRenderTarget(this.levels[0]); r.setClearColor(0x000000, 1); r.clear(true, false, false);
      r.setClearColor(cc, ca);
      this._haloClear = true;
    }

    const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (camera.zoom || 1);
    u.tanHalf.value.set(ty * camera.aspect, ty);
    u.vignette.value = p.vignette;
    u.tint.value.fromArray(p.tint ?? [1, 1, 1]);
    // low-sun look: eased in between 15 and 3 deg of sun elevation
    const t = THREE.MathUtils.smoothstep(15 - (p.sunElevation ?? 45), 0, 12);
    const ls = p.lowSun;
    u.look.value.set(THREE.MathUtils.lerp(p.contrast, ls.contrast, t), THREE.MathUtils.lerp(p.saturation, ls.saturation, t));
    u.restore.value = THREE.MathUtils.lerp(p.restore, ls.restore, t);
    u.restoreFrom.value = p.restoreFrom;
    u.maxEv.value = THREE.MathUtils.lerp(p.whiteEV, Math.min(p.whiteEV, ls.whiteEV ?? p.whiteEV), t);
    u.frame.value = this.deterministic ? 0 : this._frame;
    r.setRenderTarget(null);
    (this.compPasses[p.toneMapping] ?? this.compPasses.AgX).render(r);
    r.setRenderTarget(prevTarget);
    r.autoClear = prevClear;
  }
}
