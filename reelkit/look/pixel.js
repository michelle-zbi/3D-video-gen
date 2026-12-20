// reelkit/look/pixel.js — opt-in "pixel look": the 3D scene rendered as crisp, low-res pixel art.
// Turned on by createReel({pixel: {...}}) (engine.js imports this file only then; without it the pipeline is unchanged).
//
//   createReel({..., pixel: true})                               // = the defaults below
//   createReel({..., pixel: {res: 270, palette: 'winter', outline: 1, dither: 0.5, shade: 'toon'}})
//
// What it does (all at the internal resolution, then a nearest-neighbour upscale to 1080x1920 in the last pass):
//   - composer runs at res x res*16/9 (270 -> 270x480, 4x4 screen pixels per art pixel), no MSAA, nearest filtering
//   - depth outline (dark, on the near side of a silhouette) + normal crease lines (lighter), one art pixel wide,
//     coloured from the pixel underneath (a darkened, hue-kept ink, not flat black), faded out with distance
//   - colour quantised to a curated palette (OKLab nearest) with optional 4x4 ordered dither between the two nearest entries
//   - DOF off, bloom off (or scaled), CSS film grain hidden (grain at screen res fights the big pixels)
//   - camera stabilised: yaw/pitch snapped to whole-pixel angles and position snapped to whole pixels at the look distance
//     (ortho: exactly), so slow moves step a pixel at a time instead of shimmering
//   - optional toon shading (MeshStandard -> MeshToon, 3 bands) so blocky characters read as sprites
//   - captions, OV overlays and the title are DOM/2D canvas over #gl, so they stay full-res and crisp
//
// Per shot (reset after every rendered frame): E.pixel.set({ortho: true, orthoZoom: 1.1, outline: .6, palette: 'cozy'})
//
// Options (all optional):
//   res        270      internal width in art pixels (W/res should be an integer: 540, 360, 270, 216, 180, 135)
//   palette    'winter' 'winter' | 'cozy' | 'holly' | null (null = per-channel posterize, see levels) | ['#rrggbb', ...]
//   levels     10       posterize levels per channel when palette is null
//   dither     0.6      0..1 ordered dither between the two nearest palette colours (0 = flat bands)
//   ditherSpan 0.16     only dither when those two colours are this close in OKLab (keeps hue-jumps clean)
//   outline    1        0..1 silhouette outline strength (depth edges)
//   outlineSide 'out'   'in' = ink the object's own edge pixel (thins it) | 'out' = ink the pixel just outside (a contour)
//   crease     0.45     0..1 crease line strength (normal edges inside a silhouette)
//   ink        0.28     how dark an outline pixel gets (multiplier on its own colour before quantising)
//   fade       [60,220] outline fades out between these view distances (world units)
//   shade      'toon'   'pbr' (unchanged materials) | 'toon' (MeshToonMaterial, 3 bands) | 'flat' (flatShading on)
//   bands      3        toon bands
//   toonFill   8        neutral ambient = environmentIntensity * this while toon is on (stands in for the IBL toon can't use)
//   toonLo     0.45     brightness of the darkest toon band (set once, first frame)
//   bloom      0        multiplier on the look's bloom strength (0 = bloom pass off)
//   snap       'auto'   ortho: camera snapped to whole art pixels + the remainder re-applied as a screen-res shift (no shimmer,
//                       smooth pans). true = also snap perspective cameras (yaw/pitch + position; measured: does not help)
//   ortho      false    render through an orthographic camera matching the perspective framing at the look point
//   orthoZoom  1        >1 = tighter ortho framing
//   sat        1.05     saturation before quantising
//   grain      false    keep the CSS film grain
//   steady     true     turn the camfx handheld wobble off (unless camfx.wobble is set): sway makes every pixel crawl
export const PIXEL_PALETTES = {
  // snowy night street, icy blues, pine, berries, candle gold, skin; a little purple/pink for neon windows
  winter: [
    '#0c0d1a', '#181a30', '#262b4d', '#36406b', '#4f5f8e', '#7488b8', '#a6badc', '#e3ecf6',
    '#2b2730', '#47414c', '#6b6470', '#948d96', '#bfb8bc', '#e4dfdc', '#fbf8f2',
    '#133530', '#215541', '#3b7a52', '#6fa462',
    '#44121f', '#7f1c30', '#bf2f3a', '#ea6455',
    '#3d2419', '#6a3d28', '#9f6339', '#d39a4d', '#f6d68b',
    '#fbe0c4', '#efc39c', '#d49a72', '#a86a4b', '#6e4130', '#dcbcaa', '#9e7a72',
    '#2c1845', '#4e2a7a', '#7a3fb3', '#a965e6', '#d59bff', '#ff79d2', '#ffc0e8'
  ],
  // warm farmhouse / harvest: browns, ochre, cream, sage, terracotta, plum, dusty sky
  cozy: [
    '#1f1a24', '#3a2a33', '#5c3d3a', '#85553f', '#b0764c', '#d9a066', '#f2cf96', '#fff4dc',
    '#243f2e', '#3c6a3a', '#6b9a45', '#a9c46a',
    '#263a5c', '#3e6a8f', '#6fa3bf', '#b6dbe0',
    '#6e2531', '#a83a3a', '#d9604a', '#f2956a',
    '#4a3060', '#7d5a9e', '#c08ad1', '#f2b8d4',
    '#f5d3b1', '#e0a882', '#b07454', '#74483a',
    '#574b56', '#7f7482', '#a89ea6', '#d4ccc6'
  ],
  // 20 colours, loud Christmas: holly red/green, gold, snow, navy night, skin
  holly: [
    '#120f1c', '#24223f', '#3b4170', '#6a7bb0', '#c5d3ea', '#fbfbf4',
    '#123b2a', '#1f6a3c', '#4fa04a',
    '#5a0f1e', '#a8182b', '#e8384a',
    '#7a4a1e', '#d79a2b', '#ffe07a',
    '#f2c8a0', '#c48660', '#6e4330',
    '#6a2f9a', '#ff7ac8'
  ]
};

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const MAXP = 48;
const FRAG = /* glsl */ `
uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform sampler2D tNormal;
uniform vec2 res; uniform float cNear; uniform float cFar; uniform bool ortho;
uniform float outline; uniform float crease; uniform float ink; uniform vec2 fade;
uniform vec3 pal[${MAXP}]; uniform vec3 palLab[${MAXP}]; uniform int palN; uniform float levels;
uniform float dither; uniform float ditherSpan; uniform float sat; uniform int dbg; uniform bool outer; uniform vec2 shift; uniform vec2 gridOff;
varying vec2 vUv;

float viewZ(ivec2 p){
  p = clamp(p, ivec2(0), ivec2(res) - 1);
  float d = texelFetch(tDepth, p, 0).r;
  if (ortho) return cNear + d * (cFar - cNear);
  return (cNear * cFar) / ((cFar - cNear) * d - cFar) * -1.0;
}
vec3 nrm(ivec2 p){ p = clamp(p, ivec2(0), ivec2(res) - 1); return texelFetch(tNormal, p, 0).rgb * 2.0 - 1.0; }
vec3 toLin(vec3 c){ return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 oklab(vec3 c){
  c = toLin(c);
  float l = 0.4122214708*c.r + 0.5363325363*c.g + 0.0514459929*c.b;
  float m = 0.2119034982*c.r + 0.6806995451*c.g + 0.1073969566*c.b;
  float s = 0.0883024619*c.r + 0.2817188376*c.g + 0.6299787005*c.b;
  l = pow(max(l, 0.0), 1.0/3.0); m = pow(max(m, 0.0), 1.0/3.0); s = pow(max(s, 0.0), 1.0/3.0);
  return vec3(0.2104542553*l + 0.7936177850*m - 0.0040720468*s,
              1.9779984951*l - 2.4285922050*m + 0.4505937099*s,
              0.0259040371*l + 0.7827717662*m - 0.8086757660*s);
}
float bayer(ivec2 p){
  int x = p.x & 3, y = p.y & 3;
  int b[16] = int[16](0,8,2,10, 12,4,14,6, 3,11,1,9, 15,7,13,5);
  return (float(b[y * 4 + x]) + 0.5) / 16.0;
}
void main(){
  ivec2 p = clamp(ivec2(floor(vUv * res + shift)), ivec2(0), ivec2(res) - 1);   // shift = sub-pixel camera remainder (ortho snap)
  vec3 c = texelFetch(tDiffuse, p, 0).rgb;
  // ---- outlines (depth = silhouette on the near side, normal = creases)
  float z = viewZ(p);
  vec3 n = nrm(p);
  if (dbg == 1){ gl_FragColor = vec4(vec3(fract(z / 10.0)), 1.0); return; }
  if (dbg == 2){ gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); return; }
  float dEdge = 0.0, nEdge = 0.0;
  ivec2 o4[4] = ivec2[4](ivec2(1,0), ivec2(-1,0), ivec2(0,1), ivec2(0,-1));
  float thr = 0.06 * z + 0.15;
  for (int i = 0; i < 4; i++){
    float zn = viewZ(p + o4[i]);
    float dz = zn - z;                       // > 0: the neighbour is farther away
    if (outer ? (-dz > 0.06 * zn + 0.15) : (dz > thr)) dEdge = 1.0;
    else if (abs(dz) < thr){
      vec3 nn = nrm(p + o4[i]);
      float nd = dot(n - nn, vec3(1.0, 1.0, 1.0));   // only one side of a crease draws it
      if (nd > 0.02 && distance(n, nn) > 0.45) nEdge = 1.0;
    }
  }
  float far = 1.0 - smoothstep(fade.x, fade.y, z);
  float g = dot(c, vec3(0.299, 0.587, 0.114));
  c = max(mix(vec3(g), c, sat), 0.0);
  vec3 sil = mix(c * ink, vec3(0.03, 0.03, 0.07), 0.3);   // silhouette ink: keeps the hue, drops the value
  vec3 cre = c * 0.62;                                     // crease: a softer line
  c = dEdge > 0.5 ? mix(c, sil, outline * far) : mix(c, cre, nEdge * crease * far);
  // ---- quantise
  ivec2 pw = p + ivec2(gridOff);   // dither phase locked to the snapped camera grid, so patterns move with the world
  float b = bayer(pw);
  if (palN > 0){
    vec3 L = oklab(clamp(c, 0.0, 1.0));
    float d1 = 1e9, d2 = 1e9; int i1 = 0, i2 = 0;
    for (int i = 0; i < ${MAXP}; i++){
      if (i >= palN) break;
      vec3 q = palLab[i] - L; q.yz *= 1.4;   // keep hue: skin stays skin under coloured light
      float d = dot(q, q);
      if (d < d1){ d2 = d1; i2 = i1; d1 = d; i1 = i; } else if (d < d2){ d2 = d; i2 = i; }
    }
    float t = sqrt(d1) / max(1e-5, sqrt(d1) + sqrt(d2));   // 0 = exactly c1, .5 = halfway
    vec3 q12 = palLab[i1] - palLab[i2];
    if (dot(q12, q12) > ditherSpan * ditherSpan) t = 0.0;  // only dither between neighbours on a ramp (no green specks in skin)
    // regular 2x2 patterns only (none / 1-in-4 grid / checker): reads as a deliberate texture, never as noise
    float tq = t * 2.0 * dither;
    int m2[4] = int[4](0, 2, 3, 1);
    float b2 = (float(m2[(pw.y & 1) * 2 + (pw.x & 1)]) + 0.5) / 4.0;   // 2x2 Bayer: <.5 = checker
    float th = tq < 0.55 ? 0.0 : (tq < 0.85 ? 0.25 : 0.5);
    c = (b2 < th) ? pal[i2] : pal[i1];
  } else {
    c = floor(c * (levels - 1.0) + mix(0.5, b, dither)) / (levels - 1.0);
  }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

const hex2rgb = h => {
  const v = parseInt(h.replace('#', ''), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
function oklab([r, g, b]) {
  const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  [r, g, b] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}

export const PIXEL_DEFAULTS = {
  res: 270,
  palette: 'winter',
  levels: 10,
  dither: 0.6,
  ditherSpan: 0.16,
  outline: 1,
  outlineSide: 'out',
  crease: 0.45,
  ink: 0.28,
  fade: [60, 220],
  shade: 'toon',
  bands: 3,
  toonLo: 0.45,
  toonFill: 8,
  bloom: 0,
  snap: 'auto',
  ortho: false,
  orthoZoom: 1,
  sat: 1.05,
  grain: false,
  steady: true
};

export async function applyPixel({THREE, ShaderPass, renderer, scene, camera, composer, bokeh, camLook, W, H, opts, reel = {}}) {
  const {UnrealBloomPass} = await import('three/addons/postprocessing/UnrealBloomPass.js');
  const base = {...PIXEL_DEFAULTS, ...(opts === true ? {} : opts)};
  const rw = Math.round(base.res),
    rh = Math.round((base.res * H) / W);
  if (W % rw) console.warn(`pixel: res ${rw} is not a divisor of ${W}; art pixels will be uneven`);

  // ---- composer at internal res, no MSAA, nearest sampling between passes
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
    rt.samples = 0;
    rt.texture.minFilter = rt.texture.magFilter = THREE.NearestFilter;
    rt.texture.generateMipmaps = false;
    rt.dispose();
  }
  composer.setSize(rw, rh);
  if (bokeh) bokeh.enabled = false;
  const bloom = composer.passes.find(p => p instanceof UnrealBloomPass);
  if (bloom) {
    if (!base.bloom) bloom.enabled = false;
    else bloom.strength *= base.bloom;
  }
  // handheld wobble re-rasterises every pixel every frame (static shots crawl): off unless the reel sets camfx.wobble itself.
  // engine.js reads opts.camfx after this hook. Cut settles and zoom kicks stay.
  if (base.steady !== false && reel && (reel.camfx || {}).wobble == null) reel.camfx = {...(reel.camfx || {}), wobble: 0};
  if (!base.grain) {
    const g = document.getElementById('grain');
    if (g) g.style.display = 'none';
  }

  // ---- normal + depth prepass target (same res)
  const NRT = new THREE.WebGLRenderTarget(rw, rh, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthTexture: new THREE.DepthTexture(rw, rh)
  });
  const normalMat = new THREE.MeshNormalMaterial();

  // ---- final pass: outline + quantise + nearest upscale (renders to the 1080x1920 canvas)
  const U = {
    tDiffuse: {value: null},
    tDepth: {value: NRT.depthTexture},
    tNormal: {value: NRT.texture},
    res: {value: new THREE.Vector2(rw, rh)},
    cNear: {value: camera.near},
    cFar: {value: camera.far},
    ortho: {value: false},
    outline: {value: 1},
    crease: {value: 0.5},
    ink: {value: 0.28},
    fade: {value: new THREE.Vector2(60, 220)},
    pal: {value: Array.from({length: MAXP}, () => new THREE.Vector3())},
    palLab: {value: Array.from({length: MAXP}, () => new THREE.Vector3())},
    palN: {value: 0},
    levels: {value: 10},
    dither: {value: 0.35},
    ditherSpan: {value: 0.16},
    sat: {value: 1.1},
    dbg: {value: 0},
    outer: {value: false},
    shift: {value: new THREE.Vector2()},
    gridOff: {value: new THREE.Vector2()}
  };
  const pass = new ShaderPass(
    new THREE.ShaderMaterial({uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false})
  );
  pass.setSize = () => {}; // stays a full-canvas pass
  composer.addPass(pass);

  const palCache = new Map();
  function setPalette(p) {
    const list = !p ? [] : Array.isArray(p) ? p : PIXEL_PALETTES[p] || (console.warn('pixel: unknown palette ' + p), []);
    const key = list.join();
    if (palCache.get('cur') === key) return;
    palCache.set('cur', key);
    list.slice(0, MAXP).forEach((h, i) => {
      const c = hex2rgb(h);
      U.pal.value[i].set(...c);
      U.palLab.value[i].set(...oklab(c));
    });
    U.palN.value = Math.min(MAXP, list.length);
  }

  // ---- toon / flat shading (materials swapped once each, cached)
  const toonOf = new WeakMap();
  const amb = new THREE.AmbientLight(0xffffff, 0);
  let gradMap = null;
  function toonify(bands, toonLo) {
    if (!gradMap) {
      const d = new Uint8Array(bands * 4);
      for (let i = 0; i < bands; i++) {
        const v = Math.round(255 * (toonLo + ((1 - toonLo) * i) / (bands - 1)));
        d.set([v, v, v, 255], i * 4);
      }
      gradMap = new THREE.DataTexture(d, bands, 1, THREE.RGBAFormat);
      gradMap.minFilter = gradMap.magFilter = THREE.NearestFilter;
      gradMap.needsUpdate = true;
    }
    const swap = m => {
      if (!m || !(m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial)) return m;
      if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || m.userData.noToon) return m;
      let t = toonOf.get(m);
      if (!t) {
        t = new THREE.MeshToonMaterial({gradientMap: gradMap});
        for (const k of ['color', 'map', 'emissive', 'emissiveMap', 'emissiveIntensity', 'transparent', 'opacity', 'alphaTest', 'alphaMap', 'side', 'vertexColors', 'depthWrite', 'depthTest', 'blending', 'fog', 'visible', 'clippingPlanes', 'clipShadows', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'normalMap', 'normalScale', 'name']) {
          const v = m[k];
          if (v === undefined) continue;
          if (v && v.isColor) t[k].copy(v);
          else if (v && v.isVector2) t[k].copy(v);
          else t[k] = v;
        }
        toonOf.set(m, t);
        toonOf.set(t, t);
      }
      // keep live tweaks made to the source material (shots change colour/emissive/opacity per frame)
      t.color.copy(m.color);
      t.emissive.copy(m.emissive || t.emissive);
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
  const flatSeen = new WeakSet();
  function flatten() {
    scene.traverse(o => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (m && !flatSeen.has(m) && 'flatShading' in m) {
          flatSeen.add(m);
          if (!m.flatShading) {
            m.flatShading = true;
            m.needsUpdate = true;
          }
        }
      }
    });
  }

  // ---- camera stabilisation + optional ortho
  const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, camera.near, camera.far);
  const _e = new THREE.Euler(0, 0, 0, 'YXZ'),
    _r = new THREE.Vector3(),
    _u = new THREE.Vector3(),
    _p = new THREE.Vector3(),
    _q = new THREE.Quaternion();
  function stabilise(c, S, artPx) {
    // artPx = world size of one art pixel at the look distance
    if (c.isPerspectiveCamera) {
      const ang = THREE.MathUtils.degToRad(c.fov) / rh;
      _e.setFromQuaternion(c.quaternion, 'YXZ');
      _e.x = Math.round(_e.x / ang) * ang;
      _e.y = Math.round(_e.y / ang) * ang;
      c.quaternion.setFromEuler(_e);
    }
    _r.set(1, 0, 0).applyQuaternion(c.quaternion);
    _u.set(0, 1, 0).applyQuaternion(c.quaternion);
    const x = c.position.dot(_r),
      y = c.position.dot(_u),
      sx = Math.round(x / artPx) * artPx - x,
      sy = Math.round(y / artPx) * artPx - y;
    c.position.addScaledVector(_r, sx).addScaledVector(_u, sy);
    U.gridOff.value.set(((Math.round(x / artPx) % 4) + 4) % 4, ((Math.round(y / artPx) % 4) + 4) % 4);
    return [-sx / artPx, -sy / artPx]; // remainder in art pixels, re-applied as a screen-res shift of the upscaled image
  }

  // ---- hide what must not draw outlines (sprites, points, lines, transparent / additive glows) during the prepass
  function prepassHide() {
    const hid = [];
    scene.traverse(o => {
      if (!o.visible) return;
      const m = o.material;
      const mm = Array.isArray(m) ? m[0] : m;
      if (o.isSprite || o.isPoints || o.isLine || (mm && (mm.transparent || mm.depthWrite === false || mm.blending === THREE.AdditiveBlending))) {
        o.visible = false;
        hid.push(o);
      }
    });
    return hid;
  }

  let over = {};
  const last = {};
  const S = () => ({...base, ...over});
  const renderOrig = composer.render.bind(composer);
  composer.render = function (dt) {
    const s = S();
    setPalette(s.palette);
    Object.assign(U.res.value, {x: rw, y: rh});
    U.outline.value = s.outline;
    U.crease.value = s.crease;
    U.ink.value = s.ink;
    U.fade.value.set(...s.fade);
    U.levels.value = s.levels;
    U.dither.value = s.dither;
    U.ditherSpan.value = s.ditherSpan;
    U.sat.value = s.sat;
    U.outer.value = s.outlineSide === 'out';
    U.dbg.value = {depth: 1, normal: 2}[s.debug] || 0;
    // camera for this frame
    const keepPos = camera.position.clone(),
      keepQ = camera.quaternion.clone();
    camera.updateMatrixWorld();
    const d = Math.max(0.5, camera.position.distanceTo(camLook));
    let rc = camera;
    U.shift.value.set(0, 0);
    U.gridOff.value.set(0, 0);
    if (s.ortho) {
      const hh = (d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / (s.orthoZoom || 1);
      Object.assign(ocam, {left: -hh * (W / H), right: hh * (W / H), top: hh, bottom: -hh, near: camera.near, far: camera.far});
      ocam.position.copy(camera.position);
      ocam.quaternion.copy(camera.quaternion);
      ocam.updateProjectionMatrix();
      rc = ocam;
      U.shift.value.set(0, 0);
      if (s.snap) U.shift.value.set(...stabilise(ocam, s, (2 * hh) / rh));
      ocam.updateMatrixWorld();
    } else if (s.snap === true) {
      U.shift.value.set(0, 0);
      stabilise(camera, s, (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / rh);
      camera.updateMatrixWorld();
    }
    U.ortho.value = !!rc.isOrthographicCamera;
    U.cNear.value = rc.near;
    U.cFar.value = rc.far;
    const swapped = [];
    if (rc !== camera)
      for (const p of composer.passes)
        if (p.camera === camera) {
          p.camera = rc;
          swapped.push(p);
        }
    // shading
    let restore = [];
    if (s.shade === 'toon') {
      restore = toonify(s.bands || 3, s.toonLo ?? 0.45);
      // toon materials get no image-based light: a neutral ambient stands in for the IBL so coloured point lights don't take over
      amb.intensity = (scene.environment ? scene.environmentIntensity ?? 1 : 0) * (s.toonFill ?? 8);
      if (amb.intensity > 0) scene.add(amb);
    }
    else if (s.shade === 'flat') flatten();
    // normal/depth prepass
    const hid = prepassHide();
    const om = scene.overrideMaterial,
      bg = scene.background,
      prevRT = renderer.getRenderTarget();
    scene.overrideMaterial = normalMat;
    scene.background = null;
    const cc = renderer.getClearColor(new THREE.Color()),
      ca = renderer.getClearAlpha();
    renderer.setRenderTarget(NRT);
    renderer.setClearColor(0x8080ff, 1);
    renderer.clear();
    renderer.render(scene, rc);
    renderer.setRenderTarget(prevRT);
    renderer.setClearColor(cc, ca);
    scene.overrideMaterial = om;
    scene.background = bg;
    for (const o of hid) o.visible = true;
    // beauty + post + pixel pass
    renderOrig(dt);
    for (const [o, m] of restore) o.material = m;
    if (amb.parent) scene.remove(amb);
    for (const p of swapped) p.camera = camera;
    camera.position.copy(keepPos);
    camera.quaternion.copy(keepQ);
    camera.updateMatrixWorld();
    over = {};
    last.shift = U.shift.value.toArray();
    last.cam = rc.position.toArray();
    last.hh = rc.top;
  };

  return {
    rw,
    rh,
    opts: base,
    pass,
    last, // debug: shift / camera of the last rendered frame
    palettes: PIXEL_PALETTES,
    // per-frame override, reset after each rendered frame: E.pixel.set({ortho: true, palette: 'cozy'})
    set(o) {
      Object.assign(over, o);
    }
  };
}
