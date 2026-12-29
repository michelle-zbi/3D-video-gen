// reelkit/fastlook/stage.js: two fast render looks that share one scene.
//   'teardown' : a deadpan product teardown. Everything is matte grey; the one coloured thing is what the joke is about.
//   'ink'      : a printed satirical cartoon. Flat inks, engraved shading, wobbly outlines, 12 drawings a second.
// Both draw the geometry once per frame and do the look in one full-screen shader, so they are cheap without a GPU.
//   const S = await createStage({look: 'ink'}); S.mesh(geo, S.mat(0xd8412f, 'accent'), parent, x, y, z)
//   S.run({total, words, cuts, draw(T) {...}})      -> window.renderAt / window.ready (works with render_fast.mjs, stills.js)
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const W = 1080, H = 1920;
export const ACCENT = 0xec2113;

const QUAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// ---------- teardown: ambient occlusion + depth of field + soft vignette from one colour/depth pair
const TEAR_FS = `
precision highp float; varying vec2 vUv;
uniform sampler2D tC, tD; uniform vec2 px; uniform float near, far, focus, blur, seed, tanF;
float lz(vec2 u){ float d = texture2D(tD, u).x; return near * far / (far - d * (far - near)); }
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float z = lz(vUv), a = h(gl_FragCoord.xy) * 6.283, occ = 0., cr = 0.;
  float R = .34 / (z * tanF);                       // world radius -> screen
  float coc = clamp(abs(z - focus) / z * blur, 0., 1.);
  vec3 c = texture2D(tC, vUv).rgb; float w = 1.;
  for (int i = 0; i < 10; i++) {
    float fi = float(i), r = sqrt((fi + .5) / 10.), th = a + fi * 2.39996;
    vec2 d = vec2(cos(th), sin(th)) * r;
    // opposite taps: occluded when their mean is nearer than the centre (flat slopes cancel out)
    vec2 o = d * R * vec2(1., float(${W}) / float(${H})) * .5;
    float dz = z - .5 * (lz(vUv + o) + lz(vUv - o));
    occ += smoothstep(.015, .2, dz) * (1. - smoothstep(.25, .7, dz));
    if (coc > .04) {
      vec2 u = vUv + d * coc * 20. * px; float zz = lz(u);
      float k = zz > z - .3 ? 1. : clamp(abs(zz - focus) / zz * blur, 0., 1.);
      c += texture2D(tC, u).rgb * k; w += k;
    }
  }
  c /= w;
  c *= 1. - .85 * occ / 10.;
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);        // filmic curve
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  vec2 q = vUv - vec2(.5, .52); c *= 1. - .55 * smoothstep(.32, .85, length(q * vec2(.95, 1.)));
  c += (h(gl_FragCoord.xy + seed) - .5) * .022;
  gl_FragColor = vec4(c, 1.);
}`;

// ---------- ink: outlines from ids/normals/depth, engraved lines whose width follows the tone, off-register colour, paper
const INK_FS = `
precision highp float; varying vec2 vUv;
uniform sampler2D tC, tN; uniform vec2 px; uniform float seed;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float diff(vec4 a, vec4 b){
  float id = step(.5, abs(a.w - b.w));
  float nr = smoothstep(.55, .95, length(a.xy - b.xy));
  float dz = smoothstep(.05, .1, abs(a.z - b.z) / max(min(a.z, b.z), .1));
  return max(id, max(nr * .85, dz));
}
float edge(vec2 u, float r){
  float e = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 s = (vec2(i == 0 || i == 3 ? -.33 : .33, i < 2 ? -.33 : .33)) * px, a = vec2(r, r) * px, b = vec2(r, -r) * px;
    e += max(diff(texture2D(tN, u + s + a), texture2D(tN, u + s - a)), diff(texture2D(tN, u + s + b), texture2D(tN, u + s - b)));
  }
  return e * .25;
}
// one set of engraved strokes: width grows as the tone drops
float strokes(vec2 p, float ang, float gap, float tone){
  vec2 d = vec2(cos(ang), sin(ang)); float bend = (n(p * .012 + seed) - .5) * 5.;
  float v = abs(fract((dot(p, d) + bend) / gap) - .5) * gap;
  float wd = tone * gap * .5 * (.8 + .4 * n(p * .05 + 9.));
  return wd < .35 ? 0. : 1. - smoothstep(wd - .8, wd + .8, v);
}
void main(){
  vec2 p = vUv * vec2(${W}., ${H}.);
  vec2 wob = (vec2(n(p * .018 + seed), n(p * .018 + seed + 40.)) - .5) * 5. * px;
  vec2 u = vUv + wob;
  vec4 c = texture2D(tC, u + vec2(3.5, -3.) * px);               // colour plate, slightly off register
  float L = texture2D(tC, u).a;
  vec3 paper = vec3(.965, .915, .80) * (1. - .05 * n(p * .5) - .035 * n(p * .06));
  vec3 col = pow(c.rgb, vec3(1. / 2.2));
  col = mix(col, vec3(dot(col, vec3(.3, .59, .11))), .06) * mix(vec3(1.), paper, .75);
  // a second, darker plate for the shadow side, printed as dots at its border
  float sh = 1. - smoothstep(.36, .5, L);
  vec2 g = mat2(.866, .5, -.5, .866) * p / 11.; float dot_ = length(fract(g) - .5);
  float ben = 1. - smoothstep(-.06, .06, dot_ - .72 * (1. - smoothstep(.40, .74, L)));
  col = mix(col, col * vec3(.62, .60, .78), max(sh, ben) * .9);
  vec3 ink = vec3(.085, .075, .16);
  float t1 = 1. - smoothstep(.10, .56, L), t2 = 1. - smoothstep(.02, .30, L);
  float k = max(strokes(p, .92, 10., t1 * .62), strokes(p, 2.35, 10., t2 * .62));
  float pressure = .8 + .9 * n(p * .009 + seed * .3);
  float e = max(edge(u, 1.5 * pressure), .9 * edge(u + 1.5 * px, 1. * pressure));
  k = max(k, smoothstep(.1, .62, e));
  k *= .94 + .06 * n(p * .9);
  col = mix(col, ink, clamp(k, 0., 1.));
  vec2 q = vUv - .5; col = mix(col, col * vec3(.82, .74, .62), smoothstep(.42, .75, length(q)) * .6);
  gl_FragColor = vec4(col, 1.);
}`;

export async function createStage({look = 'teardown', ss = look === 'ink' ? 1.35 : 1, color = false} = {}) {
  const INK = look === 'ink', color_ = color; // color: true = the teardown renderer with real colours
  const css = document.createElement('style');
  css.textContent = `
@font-face{font-family:Slab;src:url(/reelkit/fastlook/fonts/alfa-slab-one-latin-400-normal.woff2)}
@font-face{font-family:Mono;src:url(/reelkit/fastlook/fonts/jetbrains-mono-latin-700-normal.woff2)}
@font-face{font-family:Grot;src:url(/reelkit/fastlook/fonts/archivo-black-latin-400-normal.woff2)}
html,body{margin:0;background:#000;overflow:hidden} canvas{position:absolute;left:0;top:0;width:${W}px;height:${H}px}`;
  document.head.appendChild(css);
  const gl = document.createElement('canvas'), ov = document.createElement('canvas');
  ov.width = W;
  ov.height = H;
  document.body.append(gl, ov);
  const g2 = ov.getContext('2d');
  await Promise.all(['Slab', 'Mono', 'Grot'].map(f => document.fonts.load(`40px ${f}`, 'Ag9')));

  const renderer = new THREE.WebGLRenderer({canvas: gl, antialias: false, preserveDrawingBuffer: true});
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, W / H, 0.5, 80);
  const key = new THREE.DirectionalLight(0xffffff, INK ? 2.2 : 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = INK ? 1.5 : 5;
  Object.assign(key.shadow.camera, {left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50});
  const fill = new THREE.HemisphereLight(0xffffff, INK ? 0x777777 : 0x55585e, INK ? 1.1 : 0.55);
  scene.add(key, key.target, fill);
  let rim = null;
  if (!INK) {
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.3;
    rim = new THREE.DirectionalLight(0xffffff, 1.5);
    scene.add(rim, rim.target);
  }

  // ---------- materials. mat(inkColour, grey 0..1 | 'accent', opts): ink uses the colour, teardown the grey or the accent
  let ids = 0;
  const greyOf = v => new THREE.Color().setScalar(Math.pow(v, 2.2));
  function mat(color, grey = 0.6, o = {}) {
    const {id, map = null, rough = 0.5, metal = 0, flat = 0, glow = 0, ...rest} = o;
    if (!INK) {
      const acc = grey === 'accent';
      const m = new THREE.MeshStandardMaterial({color: color_ ? (map && !o.tint ? 0xffffff : color) : acc ? ACCENT : map && !o.tint ? 0xffffff : greyOf(grey), map, roughness: rough, metalness: metal, ...rest});
      if (glow) (m.emissive.setHex(color_ ? color : 0xffffff), (m.emissiveIntensity = glow));
      m.userData.grey = grey;
      return m;
    }
    const m = new THREE.MeshLambertMaterial({color: map && !o.tint ? 0xffffff : color, map, ...rest});
    m.blending = THREE.NoBlending;
    const u = {uId: {value: id ?? ++ids}, uFlat: {value: glow ? 1 : flat}};
    m.userData.u = u;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vNn; varying float vZz;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvNn = normalize(normalMatrix * objectNormal); vZz = -mvPosition.z;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nlayout(location = 1) out highp vec4 gN; uniform float uId, uFlat; varying vec3 vNn; varying float vZz;')
        .replace(
          '#include <dithering_fragment>',
          `float li = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(1.)) / max(dot(diffuseColor.rgb, vec3(1.)), .02);
           gl_FragColor = vec4(diffuseColor.rgb, mix(clamp(li, 0., 1.), 1., uFlat));
           gN = vec4(normalize(vNn).xy * (gl_FrontFacing ? 1. : -1.), vZz, uId);`
        );
    };
    m.customProgramCacheKey = () => 'ink';
    return m;
  }
  const nextId = () => ++ids;
  function mesh(geo, m, parent = scene, x = 0, y = 0, z = 0, {cast = true} = {}) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = cast;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  const group = (p = scene, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };
  const sph = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1, seg = 32) => {
    const o = mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), m, p, x, y, z);
    o.scale.set(sx, sy, sz);
    return o;
  };
  const cyl = (a, b, h, m, p, x, y, z, seg = 48) => mesh(new THREE.CylinderGeometry(a, b, h, seg), m, p, x, y, z);
  const rbox = (w, h, d, r, m, p, x, y, z) => mesh(new RoundedBoxGeometry(w, h, d, 4, r), m, p, x, y, z);
  const cap = (r, l, m, p, x, y, z) => mesh(new THREE.CapsuleGeometry(r, l, 8, 20), m, p, x, y, z);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const tex = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  // ---------- targets + the one full-screen pass
  const tw = Math.round(W * ss), th = Math.round(H * ss);
  const rt = new THREE.WebGLRenderTarget(tw, th, {type: THREE.HalfFloatType, count: INK ? 2 : 1, samples: INK ? 0 : 4});
  if (!INK) rt.depthTexture = new THREE.DepthTexture(tw, th, THREE.FloatType);
  else rt.textures[1].minFilter = rt.textures[1].magFilter = THREE.NearestFilter;
  const U = {
    tC: {value: rt.textures[0]}, tN: {value: rt.textures[1]}, tD: {value: rt.depthTexture}, px: {value: new THREE.Vector2(1 / W, 1 / H)}, seed: {value: 0},
    near: {value: camera.near}, far: {value: camera.far}, focus: {value: 10}, blur: {value: 1.6}, tanF: {value: 1}
  };
  const qs = new THREE.Scene(), qc = new THREE.Camera();
  qs.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({uniforms: U, vertexShader: QUAD_VS, fragmentShader: INK ? INK_FS : TEAR_FS, depthTest: false, depthWrite: false, toneMapped: false})));

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = x => ((x = clamp(x)), x * x * (3 - 2 * x));
  const back = x => ((x = clamp(x)), 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2));
  const lerp = THREE.MathUtils.lerp;
  function cam(pos, look, fov = 32) {
    camera.position.copy(pos);
    camera.fov = fov;
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    U.focus.value = pos.distanceTo(look);
    U.tanF.value = 2 * Math.tan((fov * Math.PI) / 360);
  }
  const light = (from, at) => {
    key.position.copy(at).add(from);
    key.target.position.copy(at);
    if (rim) (rim.position.copy(at).add(V(-from.x * 1.2, 5, -9)), rim.target.position.copy(at));
  };
  const proj = v => {
    const q = v.clone().project(camera);
    return [(q.x * 0.5 + 0.5) * W, (0.5 - q.y * 0.5) * H];
  };

  // ---------- captions and callouts
  function caption(words, T, y) {
    let c = null;
    for (const w of words) if (T >= w.t) c = w;
    if (!c || !c.w) return;
    const s = 0.82 + 0.18 * back((T - c.t) / 0.12), t = c.w.toUpperCase();
    g2.save();
    g2.translate(W / 2, y);
    g2.scale(s, s);
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    g2.lineJoin = 'round';
    if (INK) {
      g2.rotate(((Math.floor(c.t * 97) % 5) - 2) * 0.012);
      g2.font = '132px Slab';
      g2.lineWidth = 26;
      g2.strokeStyle = g2.fillStyle = '#16132a';
      g2.strokeText(t, 7, 9);
      g2.strokeText(t, 0, 0);
      g2.fillStyle = c.hi ? '#f3b32b' : '#fbf1d6';
      g2.fillText(t, 0, 0);
    } else {
      g2.font = '118px Grot';
      g2.lineWidth = 16;
      g2.strokeStyle = 'rgba(14,15,17,.92)';
      g2.strokeText(t, 0, 0);
      g2.fillStyle = c.hi ? (color_ ? '#ffcf3a' : '#ff4636') : '#fff';
      g2.fillText(t, 0, 0);
    }
    g2.restore();
  }
  // leader line from a 3D point to a printed label; k 0..1 draws it on
  function callout(p, x, y, title, sub, k, right = true) {
    if (k <= 0) return;
    const [px, py] = proj(p), e = ease(k * 1.6), dir = right ? 1 : -1;
    g2.save();
    g2.strokeStyle = g2.fillStyle = '#f4f5f7';
    g2.lineWidth = 5;
    g2.beginPath();
    g2.arc(px, py, 8 * e, 0, 7);
    g2.fill();
    g2.beginPath();
    g2.moveTo(px, py);
    g2.lineTo(lerp(px, x, e), lerp(py, y, e));
    g2.stroke();
    g2.globalAlpha = clamp(k * 3 - 1.2);
    g2.textAlign = right ? 'left' : 'right';
    g2.font = '700 54px Mono';
    const tw_ = Math.max(g2.measureText(title).width, 60);
    g2.beginPath();
    g2.moveTo(x, y);
    g2.lineTo(x + dir * tw_, y);
    g2.stroke();
    g2.shadowColor = 'rgba(0,0,0,.7)';
    g2.shadowBlur = 12;
    g2.fillText(title, x, y - 18);
    if (sub) ((g2.font = '700 27px Mono'), (g2.fillStyle = '#c3c7ce'), g2.fillText(sub, x, y + 36));
    g2.restore();
  }

  function run({total, loop = 0, words = [], capY = () => 1330, draw}) {
    window.TOTAL = total;
    window.renderAt = T => {
      if (loop) T %= total; // repeat the scene to time a full-length render
      const t = INK ? Math.floor(T * 12 + 1e-4) / 12 : T; // drawings are held on twos
      g2.clearRect(0, 0, W, H);
      U.seed.value = INK ? Math.floor(t * 6 + 1e-4) * 3.17 : (T * 60) % 97; // the line boils at 6 a second
      draw(t);
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(qs, qc);
      caption(words, T, capY(T));
      return true;
    };
    window.ready = true;
  }
  return {THREE, INK, fillLight: fill, rim, W, H, scene, camera, renderer, U, g2, key, fill, mat, nextId, mesh, group, sph, cyl, rbox, cap, V, tex, cam, light, proj, clamp, ease, back, lerp, callout, run, greyOf};
}
