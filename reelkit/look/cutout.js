// reelkit/look/cutout.js — opt-in "paper-cutout" look for the 3D sets, so they match the flat cutout characters
// (reelkit/cutout/chars.js). Nothing changes for a reel that doesn't call it.
//
//   import {applyCutout} from '/reelkit/look/cutout.js';
//   const E = await createReel({...});
//   const LOOK = await applyCutout(E, {ink: 1, paper: .5});      // once, after createReel, before E.run
//   // per shot (reset after every frame):  LOOK.set({drift: 0, ink: .6, sat: .9})
//
// What it does, every frame, inside composer.render:
//   - toon shading: MeshStandard/Phong/Lambert -> MeshToonMaterial (3 bands), cached per material, swapped back after the frame
//   - full-res ink outline (depth silhouettes + normal creases, lifted from look/pixel.js) drawn in display space after
//     OutputPass; the line "boils" (sample offsets change ~8x a second) so it reads hand-drawn; fades with distance
//   - slight desaturation + warm paper tint + static paper-fibre grain (screen space)
//   - DOF off (sharp, flat), bloom scaled down, CSS film grain hidden
//   - "never still" camera: a slow push + sway + tiny roll on top of whatever the shot set (pure function of T; the camera is
//     put back after the render). LOOK.set({drift: 0}) for a locked frame, or use neverStill() yourself.
// Cutout characters are billboarded before the prepass so their alpha-cut silhouettes get the same ink and hide set lines behind them.
//
// Options (all optional; LOOK.set() takes the same keys for one frame):
//   ink 1         outline strength 0..1          px 2.2     line half-width in screen px at 1080 wide
//   crease .55    crease line strength           fade [70, 260]  outline fades out between these view distances
//   inkColor '#1c1622'                           boil true  wobble the line sample positions (8 Hz)
//   toon true     toon-shade the set             bands 3    toonLo .5 (darkest band)   toonFill 7 (ambient for toon, x env)
//   sat .86       saturation                     warm .4    paper tint amount          paper .55 (grain 0..1)
//   post true     posterize the set a little (levels 14; 0 = off)
//   bloom .4      multiplier on the look's bloom (0 = off)       dof false (true keeps the engine DOF)
//   drift 1       never-still camera amount (0 = off)            driftSeed 0
import {frameCutouts, noRand} from '/reelkit/cutout/chars.js';

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform sampler2D tNormal;
uniform vec2 res; uniform float cNear; uniform float cFar;
uniform float ink; uniform float crease; uniform float px; uniform vec2 fade; uniform vec3 inkCol;
uniform float sat; uniform float warm; uniform float paper; uniform float levels; uniform float boil; uniform int dbg;
varying vec2 vUv;
float vz(vec2 uv){
  float d = texture2D(tDepth, uv).r;
  return (cNear * cFar) / ((cFar - cNear) * d - cFar) * -1.0;
}
vec3 nr(vec2 uv){ return texture2D(tNormal, uv).rgb * 2.0 - 1.0; }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main(){
  vec2 uv = vUv;
  vec3 c = texture2D(tDiffuse, uv).rgb;
  if (dbg == 1){ gl_FragColor = vec4(vec3(fract(vz(uv) / 20.0)), 1.0); return; }
  // ---- grade: posterize, desaturate, warm paper tint
  if (levels > 1.0) c = mix(c, floor(c * levels + 0.5) / levels, 0.5);
  float g = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(g), c, sat);
  c = mix(c, c * vec3(1.04, 1.0, 0.9) + vec3(0.03, 0.02, 0.0), warm);
  // ---- ink: 8 taps at radius px (boiled), depth silhouette + normal crease
  vec2 tx = 1.0 / res;
  float z = vz(uv);
  vec3 n = nr(uv);
  float dE = 0.0, nE = 0.0;
  for (int i = 0; i < 8; i++){
    float a = float(i) * 0.7853982 + boil * 6.2831;
    float r = px * (0.85 + 0.3 * h21(vec2(float(i), boil * 17.0) + floor(uv * res / 24.0)));
    vec2 o = vec2(cos(a), sin(a)) * r * tx;
    float zn = vz(uv + o);
    // near side only: this pixel is in front of the neighbour by a margin that grows with distance
    if (zn - z > 0.05 * z + 0.25) dE = 1.0;
    else if (abs(zn - z) < 0.05 * z + 0.25){
      vec3 nn = nr(uv + o);
      if (distance(n, nn) > 0.5) nE = max(nE, 1.0);
    }
  }
  float far = 1.0 - smoothstep(fade.x, fade.y, z);
  vec3 lineC = mix(inkCol, c * 0.25, 0.25);
  c = mix(c, lineC, max(dE * ink, nE * crease * 0.85) * far);
  // ---- paper grain (static, screen space): fibres + speckle, multiplied
  vec2 sp = uv * res;
  float fib = vnoise(sp * vec2(0.012, 0.05)) * 0.6 + vnoise(sp * vec2(0.05, 0.012)) * 0.4;
  float spk = h21(floor(sp / 1.5));
  float grain = (fib - 0.5) * 0.10 + (spk - 0.5) * 0.05;
  c *= 1.0 + grain * paper;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export const CUTOUT_LOOK_DEFAULTS = {
  ink: 1,
  crease: 0.55,
  px: 2.2,
  fade: [70, 260],
  inkColor: '#1c1622',
  boil: true,
  toon: true,
  bands: 3,
  toonLo: 0.5,
  toonFill: 7,
  sat: 0.86,
  warm: 0.4,
  paper: 0.55,
  post: 14,
  bloom: 0.4,
  dof: false,
  drift: 1,
  driftSeed: 0
};

/**
 * neverStill(E, T, o): a gentle push + sway + roll on top of the camera the shot set (call at the end of a shot, or let
 * applyCutout do it). Pure function of T. o: {amount 1, push .05 (share of the look distance per 2 s), sway .012, roll .006, seed}
 */
export function neverStill(E, T, o = {}) {
  const {THREE, camera, camLook} = E;
  const k = o.amount ?? 1;
  if (!k) return;
  const sd = o.seed ?? 0;
  const info = E.shotAt(T);
  const lt = info ? info.lt : T;
  const d = camera.position.distanceTo(camLook);
  const fwd = new THREE.Vector3().subVectors(camLook, camera.position).normalize();
  const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd);
  // push in along the view (eases in, never stops), sway on two incommensurate sines
  const push = (o.push ?? 0.05) * d * k * (lt / 2) * (1 - Math.exp(-lt * 1.5));
  const sw = (o.sway ?? 0.012) * d * k;
  const sx = Math.sin(T * 0.63 + sd) * 0.7 + Math.sin(T * 1.37 + 2 * sd) * 0.3;
  const sy = Math.sin(T * 0.51 + 1.3 + sd) * 0.6 + Math.sin(T * 1.11 + 3 * sd) * 0.4;
  camera.position.addScaledVector(fwd, push).addScaledVector(right, sx * sw).addScaledVector(up, sy * sw * 0.6);
  const look = camLook.clone().addScaledVector(right, sx * sw * 0.35);
  camera.lookAt(look);
  camera.rotateZ((o.roll ?? 0.006) * k * Math.sin(T * 0.7 + sd));
  camera.updateMatrixWorld(true);
}

export async function applyCutout(E, opts = {}) {
  const {THREE, renderer, scene, camera, composer, bokeh, W, H} = E;
  const {ShaderPass} = await import('three/addons/postprocessing/ShaderPass.js');
  const {OutputPass} = await import('three/addons/postprocessing/OutputPass.js');
  const {UnrealBloomPass} = await import('three/addons/postprocessing/UnrealBloomPass.js');
  const base = {...CUTOUT_LOOK_DEFAULTS, ...opts};
  if (bokeh && !base.dof) bokeh.enabled = false;
  const bloom = composer.passes.find(p => p instanceof UnrealBloomPass);
  if (bloom) {
    if (!base.bloom) bloom.enabled = false;
    else bloom.strength *= base.bloom;
    bloom.threshold = Math.max(bloom.threshold, 0.95); // paper whites (eyes, rims) must not halo; lamps still glow
  }
  const gEl = document.getElementById('grain');
  if (gEl) gEl.style.display = 'none';

  // ---- normal + depth prepass (full res)
  const NRT = new THREE.WebGLRenderTarget(W, H, {depthTexture: new THREE.DepthTexture(W, H)});
  const normalMat = new THREE.MeshNormalMaterial();
  // cutout parts: alpha-cut normal material (so their silhouettes, not their rectangles, write depth)
  const cutPre = new WeakMap();
  const CUT_FRAG = `uniform sampler2D map; varying vec2 vUv; varying vec3 vN;
    void main(){ if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, 1.0); }`;
  const CUT_VERT = `varying vec2 vUv; varying vec3 vN;
    void main(){ vUv = uv; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const preOf = m => {
    let p = cutPre.get(m);
    if (!p) {
      p = noRand(() => new THREE.ShaderMaterial({uniforms: {map: {value: null}}, vertexShader: CUT_VERT, fragmentShader: CUT_FRAG, side: THREE.DoubleSide}));
      cutPre.set(m, p);
    }
    p.uniforms.map.value = m.map;
    return p;
  };

  const U = {
    tDiffuse: {value: null},
    tDepth: {value: NRT.depthTexture},
    tNormal: {value: NRT.texture},
    res: {value: new THREE.Vector2(W, H)},
    cNear: {value: camera.near},
    cFar: {value: camera.far},
    ink: {value: 1},
    crease: {value: 0.5},
    px: {value: 2},
    fade: {value: new THREE.Vector2(70, 260)},
    inkCol: {value: new THREE.Color()},
    sat: {value: 0.86},
    warm: {value: 0.04},
    paper: {value: 0.5},
    levels: {value: 14},
    boil: {value: 0},
    dbg: {value: 0}
  };
  const pass = new ShaderPass(new THREE.ShaderMaterial({uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false}));
  const oi = composer.passes.findIndex(p => p instanceof OutputPass);
  composer.insertPass(pass, oi >= 0 ? oi + 1 : composer.passes.length);

  // ---- toon materials (same approach as look/pixel.js)
  const toonOf = new WeakMap();
  const amb = new THREE.AmbientLight(0xffffff, 0);
  const grads = {};
  const gradMap = (bands, lo) => {
    const k = bands + '|' + lo;
    if (grads[k]) return grads[k];
    const d = new Uint8Array(bands * 4);
    for (let i = 0; i < bands; i++) {
      const v = Math.round(255 * (lo + ((1 - lo) * i) / (bands - 1)));
      d.set([v, v, v, 255], i * 4);
    }
    const t = noRand(() => new THREE.DataTexture(d, bands, 1, THREE.RGBAFormat));
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return (grads[k] = t);
  };
  const KEYS = ['color', 'map', 'emissive', 'emissiveMap', 'emissiveIntensity', 'transparent', 'opacity', 'alphaTest', 'alphaMap', 'side', 'vertexColors', 'depthWrite', 'depthTest', 'blending', 'fog', 'visible', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'name'];
  function toonify(bands, lo) {
    const gm = gradMap(bands, lo);
    const swap = m => {
      if (!m || !(m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial)) return m;
      if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || m.userData.noToon) return m;
      let t = toonOf.get(m);
      if (!t) {
        t = noRand(() => new THREE.MeshToonMaterial({gradientMap: gm}));
        for (const k of KEYS) {
          const v = m[k];
          if (v === undefined) continue;
          if (v && (v.isColor || v.isVector2)) t[k].copy(v);
          else t[k] = v;
        }
        toonOf.set(m, t);
      }
      t.gradientMap = gm;
      t.color.copy(m.color);
      if (m.emissive) t.emissive.copy(m.emissive);
      t.emissiveIntensity = m.emissiveIntensity ?? 1;
      t.opacity = m.opacity;
      t.visible = m.visible;
      t.map = m.map;
      return t;
    };
    const restore = [];
    scene.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      const t = Array.isArray(m) ? m.map(swap) : swap(m);
      if (t !== m) {
        restore.push([o, m]);
        o.material = t;
      }
    });
    return restore;
  }

  // ---- prepass: per-object material swap (cutouts alpha-cut, everything else normals); skip glows/sprites/transparent
  function prepass() {
    const swapped = [],
      hid = [];
    scene.traverse(o => {
      if (!o.visible) return;
      if (o.isSprite || o.isPoints || o.isLine) {
        o.visible = false;
        hid.push(o);
        return;
      }
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (o.userData.cutout) {
        swapped.push([o, o.material]);
        o.material = preOf(m);
        return;
      }
      if (m && (m.transparent || m.depthWrite === false || m.blending === THREE.AdditiveBlending)) {
        o.visible = false;
        hid.push(o);
        return;
      }
      swapped.push([o, o.material]);
      o.material = normalMat;
    });
    const bg = scene.background,
      fog = scene.fog,
      prev = renderer.getRenderTarget(),
      cc = renderer.getClearColor(new THREE.Color()),
      ca = renderer.getClearAlpha();
    scene.background = null;
    scene.fog = null;
    renderer.setRenderTarget(NRT);
    renderer.setClearColor(0x8080ff, 1);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(prev);
    renderer.setClearColor(cc, ca);
    scene.background = bg;
    scene.fog = fog;
    for (const [o, m] of swapped) o.material = m;
    for (const o of hid) o.visible = true;
  }

  let over = {};
  const S = () => ({...base, ...over});
  const render0 = composer.render.bind(composer);
  composer.render = function (dt) {
    const s = S();
    const T = E.T;
    const keepPos = camera.position.clone(),
      keepQ = camera.quaternion.clone();
    if (s.drift) neverStill(E, T, {amount: s.drift, seed: s.driftSeed});
    frameCutouts(camera, T);
    U.ink.value = s.ink;
    U.crease.value = s.crease;
    U.px.value = (s.px * W) / 1080;
    U.fade.value.set(...s.fade);
    U.inkCol.value.set(s.inkColor);
    U.sat.value = s.sat;
    U.warm.value = s.warm;
    U.paper.value = s.paper;
    U.levels.value = s.post || 0;
    U.boil.value = s.boil ? (Math.floor(T * 8) % 4) * 0.137 : 0;
    U.dbg.value = s.debug === 'depth' ? 1 : 0;
    U.cNear.value = camera.near;
    U.cFar.value = camera.far;
    let restore = [];
    if (s.toon) {
      restore = toonify(s.bands, s.toonLo);
      amb.intensity = (scene.environment ? scene.environmentIntensity ?? 1 : 0) * s.toonFill;
      if (amb.intensity > 0) scene.add(amb);
    }
    prepass();
    const r = render0(dt);
    for (const [o, m] of restore) o.material = m;
    if (amb.parent) scene.remove(amb);
    camera.position.copy(keepPos);
    camera.quaternion.copy(keepQ);
    camera.updateMatrixWorld(true);
    over = {};
    return r;
  };
  return {
    opts: base,
    pass,
    set(o) {
      Object.assign(over, o);
    }
  };
}
