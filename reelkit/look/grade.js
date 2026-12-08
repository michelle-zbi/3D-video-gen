// reelkit/look/grade.js — colour grading + vignette + film grain as one three.js ShaderPass (after OutputPass, display space).
// Used by engine.js when createReel gets {grade}, {vignette} or {grain: {...}}; also importable on its own:
//   const G = makeGradePass(THREE, ShaderPass, {preset: 'warm', vignette: .5, grain: .05});  composer.addPass(G.pass);
//   G.set('dusk', .7)  per frame (mix .7 of the preset over neutral);  G.frame(T) seeds the grain from T.
//
// Grade model (per channel, display-referred sRGB 0..1):
//   white balance (temp, tint) -> lift/gamma/gain (ASC-CDL style: gain*(c + lift*(1-c)))^(1/gamma) -> contrast about .45
//   -> saturation (Rec.709 luma) -> split toning (shadows / highlights tint) -> optional LUT -> vignette -> grain
// Every parameter is a pure function of the options and T, so out-of-order frames are identical.

export const GRADE_PRESETS = {
  neutral: {},
  // golden afternoon: warmer whites, slightly lifted warm shadows, a touch more colour
  warm: {
    temp: 0.07,
    tint: 0.01,
    lift: [-0.008, -0.01, -0.004],
    gain: [1.04, 1.01, 0.96],
    contrast: 1.12,
    sat: 1.16,
    shadows: [-0.012, 0.0, 0.018],
    highlights: [0.035, 0.016, -0.02]
  },
  // sunset: orange highlights, violet shadows, a little darker overall
  dusk: {
    temp: 0.2,
    tint: 0.06,
    lift: [0.02, -0.005, 0.03],
    gain: [1.05, 0.93, 0.86],
    gamma: [1.0, 0.95, 0.95],
    contrast: 1.1,
    sat: 1.08,
    shadows: [0.03, -0.01, 0.05],
    highlights: [0.05, 0.01, -0.04]
  },
  // moonlight: cool, desaturated, blue-lifted blacks
  night: {
    temp: -0.22,
    tint: -0.02,
    lift: [-0.006, 0.008, 0.035],
    gain: [0.86, 0.93, 1.06],
    gamma: [0.95, 0.98, 1.05],
    contrast: 1.12,
    sat: 0.78,
    shadows: [-0.01, 0.004, 0.04],
    highlights: [-0.01, 0.01, 0.03]
  },
  // blockbuster teal & orange
  teal: {
    temp: 0.04,
    lift: [-0.01, 0.012, 0.025],
    gain: [1.05, 1.0, 0.95],
    contrast: 1.12,
    sat: 1.1,
    shadows: [-0.03, 0.012, 0.04],
    highlights: [0.045, 0.01, -0.03]
  },
  // TikTok pop: saturated and contrasty, neutral balance
  punchy: {contrast: 1.16, sat: 1.25, lift: [-0.01, -0.01, -0.01], gain: [1.03, 1.03, 1.03]},
  // gritty: bleach bypass
  bleach: {contrast: 1.25, sat: 0.55, lift: [0.01, 0.01, 0.012], gain: [1.02, 1.02, 1.0]}
};

const DEF = {
  temp: 0,
  tint: 0,
  lift: [0, 0, 0],
  gamma: [1, 1, 1],
  gain: [1, 1, 1],
  contrast: 1,
  sat: 1,
  shadows: [0, 0, 0],
  highlights: [0, 0, 0]
};
const VIG = {strength: 0, radius: 0.78, softness: 0.55, color: [0, 0, 0]};

const vert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = `
uniform sampler2D tDiffuse; varying vec2 vUv;
uniform vec3 wb, lift, gamma, gain, shadowsT, highT, vigCol; uniform float contrast, sat, vigStr, vigRad, vigSoft, grainAmt, grainSize, seed, lutMix;
uniform vec2 res; uniform bool useLut; uniform sampler3D lut; uniform float lutSize;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec4 src = texture2D(tDiffuse, vUv); vec3 c = src.rgb;
  c *= wb;
  c = gain * (c + lift * (1.0 - c));
  c = pow(max(c, 0.0), 1.0 / gamma);
  c = (c - .45) * contrast + .45;
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, sat);
  float sh = 1.0 - smoothstep(0.0, .55, l), hi = smoothstep(.45, 1.0, l);
  c += shadowsT * sh + highT * hi;
  c = clamp(c, 0.0, 1.0);
  if (useLut) { vec3 lc = texture(lut, c * ((lutSize - 1.0) / lutSize) + .5 / lutSize).rgb; c = mix(c, lc, lutMix); }
  vec2 q = vUv - .5; float d = length(q * vec2(1.0, 1.0)) * 1.41421;      // 0 centre .. 1 corner (elliptical on 9:16)
  float v = smoothstep(vigRad - vigSoft, vigRad + vigSoft * .35, d) * vigStr;
  c = mix(c, c * vigCol, v);
  if (grainAmt > 0.0) { vec2 g = floor(vUv * res / grainSize); float n = h12(g + seed * 17.13) + h12(g * 1.7 + seed * 3.7) - 1.0;
    c += n * grainAmt * (1.0 - .6 * l); }
  gl_FragColor = vec4(c, src.a);
}`;

export function makeGradePass(THREE, ShaderPass, o = {}) {
  const U = {
    tDiffuse: {value: null},
    wb: {value: new THREE.Vector3(1, 1, 1)},
    lift: {value: new THREE.Vector3()},
    gamma: {value: new THREE.Vector3(1, 1, 1)},
    gain: {value: new THREE.Vector3(1, 1, 1)},
    shadowsT: {value: new THREE.Vector3()},
    highT: {value: new THREE.Vector3()},
    contrast: {value: 1},
    sat: {value: 1},
    vigStr: {value: 0},
    vigRad: {value: VIG.radius},
    vigSoft: {value: VIG.softness},
    vigCol: {value: new THREE.Vector3()},
    grainAmt: {value: 0},
    grainSize: {value: 1.5},
    seed: {value: 0},
    res: {value: new THREE.Vector2(o.W || 1080, o.H || 1920)},
    useLut: {value: false},
    lut: {value: null},
    lutSize: {value: 2},
    lutMix: {value: 1}
  };
  const pass = new ShaderPass(
    new THREE.ShaderMaterial({uniforms: U, vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false})
  );
  const norm = p => (typeof p === 'string' ? GRADE_PRESETS[p] || (console.warn('grade: unknown preset ' + p), {}) : p || {});
  const vigOpt = v => (v === true ? {strength: 0.55} : typeof v === 'number' ? {strength: v} : v || {});
  const grainOpt = g => (typeof g === 'number' ? {amount: g} : g && typeof g === 'object' ? g : {amount: 0});
  const base = {grade: o.preset ?? 'neutral', vig: vigOpt(o.vignette), grain: grainOpt(o.grain)};

  // set the grade for this frame: preset name or {..} (merged over a preset via {preset:'warm', sat:1.3}); mix 0..1 from neutral
  function set(p = base.grade, mix = 1) {
    let g = norm(p);
    if (g.preset) g = {...norm(g.preset), ...g};
    const G = {...DEF, ...g},
      m = mix,
      L = (a, b) => a + (b - a) * m,
      L3 = (a, b, k) => [L(a[0], b[0]), L(a[1], b[1]), L(a[2], b[2])];
    // white balance: temp >0 warmer (more red, less blue), tint >0 more magenta
    const t = L(0, G.temp),
      ti = L(0, G.tint);
    U.wb.value.set(1 + t * 0.5, 1 - ti * 0.3, 1 - t * 0.5);
    U.lift.value.set(...L3(DEF.lift, G.lift));
    U.gamma.value.set(...L3(DEF.gamma, G.gamma));
    U.gain.value.set(...L3(DEF.gain, G.gain));
    U.shadowsT.value.set(...L3(DEF.shadows, G.shadows));
    U.highT.value.set(...L3(DEF.highlights, G.highlights));
    U.contrast.value = L(1, G.contrast);
    U.sat.value = L(1, G.sat);
  }
  function vignette(v = base.vig) {
    const V = {...VIG, ...vigOpt(v)};
    U.vigStr.value = V.strength;
    U.vigRad.value = V.radius;
    U.vigSoft.value = V.softness;
    U.vigCol.value.set(...V.color);
  }
  function grain(g = base.grain) {
    const G = {amount: 0, size: 1.5, ...grainOpt(g)};
    U.grainAmt.value = G.amount;
    U.grainSize.value = G.size;
  }
  // per-frame reset to the reel defaults + grain seed from T (30 fps steps, like the CSS grain)
  function frame(T) {
    set();
    vignette();
    grain();
    U.seed.value = Math.floor(T * 30) % 997;
  }
  // optional 3D LUT (.cube) via three's LUTCubeLoader, blended by mix
  async function lut(url, mix = 1) {
    const {LUTCubeLoader} = await import('three/addons/loaders/LUTCubeLoader.js');
    const r = await new LUTCubeLoader().loadAsync(url);
    U.lut.value = r.texture3D;
    U.lutSize.value = r.size;
    U.useLut.value = true;
    U.lutMix.value = mix;
  }
  frame(0);
  return {pass, uniforms: U, set, vignette, grain, frame, lut, base};
}
