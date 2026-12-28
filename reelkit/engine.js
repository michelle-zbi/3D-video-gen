// reelkit/engine.js — shared engine for vertical 1080x1920 storytime reels (three.js).
// A reel is just a story module: cast + sets + shots. See reelkit/docs/ENGINE.md.
//
//   import {createReel} from '/reelkit/engine.js';
//   const E = await createReel({story:'steal', look:'day', captions:{hi:/^(car|steal)$/i, style:'lower'},
//                               camfx:{whip:.28}, flash:new Set(['stars'])});
//   const {THREE, V, vl, cam, fr, mood, makeChar, face, put, OV} = E;
//   ... build sets (reelkit/sets/*.js) and cast ...
//   await E.run({shotName(lt, f, T){...}, ...}, {reset(T, info){...}, after(lt, T, ln, idx){...}});
//
// Deterministic: Math.random is seeded at createReel(); everything in renderAt is a pure function of T
// (render_fast splits frames across parallel Chrome workers).
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {makeHuss} from './props/huss_props.js';
import {cutTime, shotAt} from './timing.mjs';
import {loadAsset} from '../assets/assets.js';
import {pbr, texturesReady} from '../assets/textures.js';
import {makeDetail} from './chars/chars_detail.js';
import {makeOverlay} from './overlay.js';
import {makeCamFX} from './camfx.js';
import {makeGradePass, GRADE_PRESETS} from './look/grade.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {makeSubject} from './look/subject.js';
import {makeHandmade} from './look/handmade.js';

const W = 1080,
  H = 1920;
// caption styles: 'lower' = reels/steal (small rounded lowercase, yellow keyword), 'caps' = reels/six7, reels/door (big Arial Black caps, red keyword)
const CAPTION_STYLES = {
  lower: {
    css: `left:60px;right:60px;top:1010px;font:800 78px/1.05 "Arial Rounded MT Bold",Arial,sans-serif;-webkit-text-stroke:9px #000;text-shadow:0 5px 0 rgba(0,0,0,.3)`,
    hi: '#ffd23a',
    lead: 0.1,
    tail: 0.1,
    pop: 0.85,
    xf: s => s.toLowerCase()
  },
  caps: {
    css: `left:40px;right:40px;top:1230px;font:900 96px/1.05 "Arial Black","Arial Rounded MT Bold",Arial,sans-serif;-webkit-text-stroke:13px #000;text-shadow:0 7px 0 rgba(0,0,0,.35)`,
    hi: '#ff2b3a',
    lead: 0.04,
    tail: 0.12,
    pop: 0.8,
    xf: s => s.toUpperCase()
  }
};
// per-look defaults (initial sky/fog, IBL, DOF, bloom) — copied from steal.html (day) and six7.html (night)
const LOOKS = {
  day: {sky: 'day', fog: [0xbfe3ff, 200, 700], env: 0.25, dof: {aperture: 0.002, maxblur: 0.006}, bloom: [0.25, 0.4, 0.9], mood: 'day'},
  night: {sky: 'night', fog: [0x141c30, 30, 170], env: 0.12, dof: {aperture: 0.003, maxblur: 0.008}, bloom: [0.35, 0.4, 0.85], mood: 'dusk'}
};

function injectDOM(titleHTML = '') {
  if (document.getElementById('gl')) return;
  const st = document.createElement('style');
  st.textContent = `html,body{margin:0;background:#000;overflow:hidden}
 #gl{position:absolute;left:0;top:0}
 #ui{position:absolute;left:0;top:0;width:1080px;height:1920px;pointer-events:none}
 #word{position:absolute;text-align:center;color:#fff;paint-order:stroke fill}
 #vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 46%,rgba(0,0,0,0) 46%,rgba(0,0,0,.62) 100%)}
 #grain{position:absolute;inset:0;width:1080px;height:1920px;opacity:.13;mix-blend-mode:overlay}
 #black{position:absolute;inset:0;background:#000;opacity:0}
 #flash{position:absolute;inset:0;background:#c00010;opacity:0;mix-blend-mode:multiply}
 #title{position:absolute;left:0;right:0;top:230px;text-align:center;font:900 76px/1.08 "Arial Black",Arial;color:#fff;-webkit-text-stroke:12px #000;paint-order:stroke fill;opacity:0}
 #title b{color:#ff2b3a;font-size:100px}
 #gl.sepia{filter:sepia(.85) contrast(1.1) brightness(.95)}
 #gl.gray{filter:grayscale(1) contrast(1.15)}`;
  document.head.appendChild(st);
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<canvas id="gl" width="1080" height="1920"></canvas>
<div id="ui"><canvas id="grain" width="540" height="960"></canvas><div id="vig"></div><div id="flash"></div><div id="wflash" style="position:absolute;inset:0;background:#dfe8ff;opacity:0"></div>
<div id="title">${titleHTML}</div>
<div id="word"></div><div id="black"></div></div>`
  );
}

// timing fallbacks so a fresh story renders before any voice exists
async function loadJSON(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}
async function loadLines(story) {
  try {
    const r = await fetch(story + '/lines.txt');
    if (!r.ok) return null;
    return (await r.text())
      .split('\n')
      .filter(l => l.trim() && !l.startsWith('#'))
      .map(l => {
        const i = l.indexOf('|');
        return {shot: l.slice(0, i).trim(), text: l.slice(i + 1).trim()};
      });
  } catch {
    return null;
  }
}
function estimateTiming(lines, wps = 3.6) {
  let t = 0.25;
  const out = lines.map(l => {
    const d = Math.max(1.1, l.text.split(/\s+/).length / wps);
    const o = {shot: l.shot, text: l.text, start: +t.toFixed(3), end: +(t + d).toFixed(3)};
    t += d + 0.12;
    return o;
  });
  return {total: +(t + 1.5).toFixed(3), lines: out};
}

export async function createReel(opts = {}) {
  const {story = null, look = 'day', seed = 1234567, title = ''} = opts;
  const LK = {...(LOOKS[look] || LOOKS.day), ...(opts.post || {})};
  injectDOM(title);
  {
    let s = seed;
    Math.random = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }
  const hash = n => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const $ = id => document.getElementById(id);

  // ---------- timing + captions
  const SD = story && (story.includes('/') ? story : '/reels/' + story); // 'steal' -> /reels/steal (a path is used as-is)
  let timing = opts.timing || (SD && (await loadJSON(SD + '/timing.json')));
  const lines = SD ? await loadLines(SD) : null;
  if (!timing) timing = lines ? estimateTiming(lines) : {total: 4, lines: [{shot: '__default', text: '', start: 0, end: 4}]};
  window.TOTAL = timing.total;
  const SH = {};
  timing.lines.forEach((l, i) => {
    SH[l.shot] = {...l, i};
    l.cut = cutTime(timing.lines, i);
  }); // reelkit/timing.mjs
  const CO = opts.captions || {};
  const CS = {...(CAPTION_STYLES[CO.style || 'lower'] || CAPTION_STYLES.lower)};
  const LEAD = CO.lead ?? CS.lead,
    TAIL = CO.tail ?? CS.tail,
    HI = CO.hi || /^$/,
    MAP = CO.map || {};
  const xf = CO.case === 'none' ? s => s : CS.xf;
  let vj = story && CO.enabled !== false ? await loadJSON(SD + '/voice.json') : null;
  let WORDS;
  if (vj)
    WORDS = vj.segments
      .flatMap(s => s.words)
      .map(w => {
        let t = w.word.trim().replace(/[.,!?;"]+$/, '');
        t = MAP[t] ?? MAP[t.toLowerCase()] ?? t;
        t = xf(t);
        return {w: t, s: w.start, e: w.end, y: HI.test(t)};
      });
  else if (CO.enabled !== false)
    WORDS = timing.lines.flatMap(l => {
      // no whisper yet: spread lines.txt words evenly over each line
      const ws = (l.text || '').split(/\s+/).filter(Boolean),
        d = (l.end - l.start) / Math.max(1, ws.length);
      return ws.map((w, i) => {
        let t = w.replace(/[.,!?;"]+$/, '');
        t = xf(MAP[t] ?? t);
        return {w: t, s: l.start + i * d, e: l.start + (i + 1) * d - 0.02, y: HI.test(t)};
      });
    });
  else WORDS = [];
  const wordEl = $('word');
  wordEl.style.cssText = CS.css + (CO.css ? ';' + CO.css : '');
  const capTop0 = wordEl.style.top;
  const hiCol = CO.color || CS.hi;
  {
    const st = document.createElement('style');
    st.textContent = `#word.y{color:${hiCol}}`;
    document.head.appendChild(st);
  }

  // ---------- renderer, scene, lights
  const renderer = new THREE.WebGLRenderer({canvas: $('gl'), antialias: true, preserveDrawingBuffer: true});
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, W / H, 0.05, 900);
  function cv(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const grad = (a, b, c) =>
    cv(4, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, a);
      gr.addColorStop(0.55, b);
      gr.addColorStop(1, c);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
  const SKY = {
    day: grad('#1565e0', '#4fa3f5', '#bfe3ff'),
    dusk: grad('#2a2a6a', '#c0607a', '#ffb070'),
    night: grad('#03050f', '#0b1430', '#1b2748')
  };
  scene.background = SKY[LK.sky];
  scene.fog = new THREE.Fog(...LK.fog);
  const hemi = new THREE.HemisphereLight(0xd6ecff, 0x5b8a2a, 1.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  sun.shadow.blurSamples = 16;
  Object.assign(sun.shadow.camera, {left: -35, right: 35, top: 35, bottom: -35, near: 1, far: 200});
  scene.add(sun, sun.target);
  renderer.localClippingEnabled = true;

  // ---------- geometry helpers
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({color: c, roughness: 0.8, metalness: 0, ...o});
  function mesh(geo, mat, parent, x = 0, y = 0, z = 0, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    (parent || scene).add(m);
    return m;
  }
  const box = (w, h, d, m, p, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m.isMaterial ? m : M(m), p, x, y, z);
  const rbox = (w, h, d, m, p, x, y, z, r = 0.12) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), m.isMaterial ? m : M(m), p, x, y, z);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const L = THREE.MathUtils.lerp;
  const vl = (a, b, t) => {
    t = Math.min(1, Math.max(0, t));
    t = t * t * (3 - 2 * t);
    return a.clone().lerp(b, t);
  };
  const A = (id, o) => loadAsset(THREE, GLTFLoader, id, o);
  const PM = (name, color, o = {}) => {
    const t = pbr(THREE, name, o);
    return t ? new THREE.MeshStandardMaterial({...t, color: o.tint ?? color, roughness: o.rough ?? 0.85}) : M(color);
  };
  const lw = (g, x, y, z) => g.localToWorld(V(x, y, z));
  async function at(g, id, o, x, y, z, ry = 0) {
    const m = await A(id, o);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    g.add(m);
    return m;
  }
  const group = (parent = scene, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  // fixed set of practical point lights (count never changes -> no shader recompiles)
  const PL = [0, 1, 2].map(() => {
    const l = new THREE.PointLight(0xffb060, 0, 30, 1.6);
    scene.add(l);
    return l;
  });
  function lights(...a) {
    PL.forEach((l, i) => {
      const s = a[i];
      if (!s) {
        l.intensity = 0;
        return;
      }
      l.position.copy(s.p);
      l.intensity = s.i;
      l.color.setHex(s.c ?? 0xffb060);
      l.distance = s.d ?? 30;
    });
  }
  const glowTex = cv(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,220,150,1)');
    gr.addColorStop(0.25, 'rgba(255,190,110,.45)');
    gr.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  function glow(parent, x, y, z, s = 5) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false})
    );
    sp.position.set(x, y, z);
    sp.scale.set(s, s, 1);
    parent.add(sp);
    return sp;
  }

  // ---------- CHARACTERS (Roblox R6, big heads)
  const faceCache = {};
  function faceTex(type, skin, dark) {
    const k = type + skin + (dark ? 1 : 0);
    if (faceCache[k]) return faceCache[k];
    if (type === 'creepy' || type === 'creepy2')
      return (faceCache[k] = cv(256, 256, g => {
        const ink = dark ? '#f4f4f4' : '#1b1b1b';
        g.fillStyle = dark ? '#000' : skin;
        g.fillRect(0, 0, 256, 256);
        for (const x of [84, 172]) {
          g.fillStyle = '#fff';
          g.beginPath();
          g.ellipse(x, 100, type === 'creepy2' ? 30 : 24, type === 'creepy2' ? 30 : 26, 0, 0, 7);
          g.fill();
          g.strokeStyle = dark ? '#fff' : '#1b1b1b';
          g.lineWidth = 5;
          g.stroke();
          g.fillStyle = '#000';
          g.beginPath();
          g.arc(x, 100, dark ? 0 : 5, 0, 7);
          g.fill();
        }
        g.fillStyle = dark ? '#fff' : '#3a0808';
        g.beginPath();
        g.moveTo(26, 138);
        g.quadraticCurveTo(128, 262, 230, 138);
        g.quadraticCurveTo(128, 196, 26, 138);
        g.fill();
        g.fillStyle = dark ? '#000' : '#f4f0e0';
        g.beginPath();
        g.moveTo(34, 142);
        g.quadraticCurveTo(128, 200, 222, 142);
        g.quadraticCurveTo(128, 220, 34, 142);
        g.fill();
        g.strokeStyle = dark ? '#fff' : '#3a0808';
        g.lineWidth = 3;
        for (let i = 1; i < 14; i++) {
          const x = 34 + i * 13.4;
          g.beginPath();
          g.moveTo(x, 140 + Math.sin((i / 14) * Math.PI) * 40);
          g.lineTo(x, 160 + Math.sin((i / 14) * Math.PI) * 45);
          g.stroke();
        }
        g.strokeStyle = ink;
        g.lineWidth = 7;
        g.beginPath();
        g.arc(26, 138, 8, Math.PI * 0.6, Math.PI * 1.6);
        g.arc(230, 138, 8, Math.PI * 1.4, Math.PI * 0.4);
        g.stroke();
      }));
    return (faceCache[k] = cv(256, 256, g => {
      g.fillStyle = skin;
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#1b1b1b';
      g.strokeStyle = '#1b1b1b';
      g.lineCap = 'round';
      g.lineWidth = 11;
      const eye = (x, y) => {
        g.beginPath();
        g.ellipse(x, y, 11, 19, 0, 0, 7);
        g.fill();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(x - 3, y - 7, 4, 0, 7);
        g.fill();
        g.fillStyle = '#1b1b1b';
      };
      if (type === 'closed' || type === 'sleep' || type === 'bliss') {
        for (const x of [88, 168]) {
          g.beginPath();
          g.arc(
            x,
            type === 'bliss' ? 118 : 104,
            16,
            type === 'bliss' ? Math.PI * 1.1 : 0.1 * Math.PI,
            type === 'bliss' ? Math.PI * 1.9 : 0.9 * Math.PI
          );
          g.stroke();
        }
      } else if (type === 'tired') {
        eye(90, 116);
        eye(166, 116);
        g.fillStyle = skin;
        g.fillRect(60, 86, 220, 26);
        g.strokeStyle = '#1b1b1b';
        g.lineWidth = 8;
        g.beginPath();
        g.moveTo(70, 112);
        g.lineTo(110, 112);
        g.moveTo(146, 112);
        g.lineTo(186, 112);
        g.stroke();
        g.strokeStyle = 'rgba(90,60,120,.5)';
        g.lineWidth = 6;
        g.beginPath();
        g.arc(90, 138, 18, 0.2, Math.PI - 0.2);
        g.arc(166, 138, 18, 0.2, Math.PI - 0.2);
        g.stroke();
        g.strokeStyle = '#1b1b1b';
      } else if (type === 'angry') {
        eye(90, 114);
        eye(166, 114);
        g.lineWidth = 9;
        g.beginPath();
        g.moveTo(70, 86);
        g.lineTo(106, 100);
        g.stroke();
        g.beginPath();
        g.moveTo(186, 86);
        g.lineTo(150, 100);
        g.stroke();
      } else if (type === 'sad') {
        eye(90, 112);
        eye(166, 112);
        g.lineWidth = 8;
        g.beginPath();
        g.moveTo(68, 94);
        g.lineTo(104, 80);
        g.stroke();
        g.beginPath();
        g.moveTo(188, 94);
        g.lineTo(152, 80);
        g.stroke();
      } else if (type === 'intense') {
        eye(90, 112);
        eye(166, 112);
        g.lineWidth = 10;
        g.beginPath();
        g.moveTo(66, 84);
        g.lineTo(108, 96);
        g.moveTo(190, 84);
        g.lineTo(148, 96);
        g.stroke();
      } else (eye(90, 110), eye(166, 110));
      g.lineWidth = 10;
      if (type === 'smile' || type === 'closed' || type === 'bliss') {
        g.beginPath();
        g.arc(128, 146, 40, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
      } else if (type === 'grin' || type === 'intense') {
        g.fillStyle = '#5a1a1a';
        g.beginPath();
        g.arc(128, 150, 36, 0, Math.PI);
        g.fill();
        g.fillStyle = '#fff';
        g.fillRect(100, 150, 56, 9);
      } else if (type === 'shout') {
        g.fillStyle = '#5a1a1a';
        g.beginPath();
        g.ellipse(128, 168, 30, 34, 0, 0, 7);
        g.fill();
        g.fillStyle = '#e86a7a';
        g.beginPath();
        g.ellipse(128, 186, 18, 10, 0, 0, 7);
        g.fill();
      } else if (type === 'sad') {
        g.beginPath();
        g.arc(128, 190, 30, 1.2 * Math.PI, 1.8 * Math.PI);
        g.stroke();
      } else if (type === 'shock') {
        g.fillStyle = '#4a1414';
        g.beginPath();
        g.ellipse(128, 170, 18, 24, 0, 0, 7);
        g.fill();
      } else if (type === 'sleep') {
        g.fillStyle = '#4a1414';
        g.beginPath();
        g.ellipse(128, 168, 12, 14, 0, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(140,200,255,.9)';
        g.beginPath();
        g.ellipse(160, 182, 9, 13, 0, 0, 7);
        g.fill();
      } else if (type === 'angry' || type === 'tired') {
        g.beginPath();
        g.moveTo(104, 172);
        g.lineTo(152, 168);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,120,120,.22)';
      g.beginPath();
      g.arc(62, 150, 16, 0, 7);
      g.arc(194, 150, 16, 0, 7);
      g.fill();
    }));
  }
  const CH = [];
  const SKIN = {YEL: 0xf5cd30, PALE: 0xf6c89a, TAN: 0xd9a066, BRN: 0x8d5a3b};
  const hex = c => '#' + new THREE.Color(c).getHexString();
  function makeChar(o) {
    const c = {o};
    const g = (c.g = new THREE.Group());
    g.rotation.order = 'YXZ';
    scene.add(g);
    CH.push(c);
    c.skin = o.skin ?? SKIN.PALE;
    const skinM = M(c.skin),
      shirtM = (c.shirtM = M(o.shirt)),
      pantsM = (c.pantsM = M(o.pants));
    skinM.userData.real = 'toy_skin'; // userData.real is read only by the Blender renderer (reelkit/real/)
    shirtM.userData.real = pantsM.userData.real = 'fabric';
    c.root = new THREE.Group();
    g.add(c.root);
    c.torso = rbox(2, 2, 1, shirtM, c.root, 0, 3, 0, 0.1);
    c.headPivot = new THREE.Group();
    c.headPivot.position.set(0, 4, 0);
    c.root.add(c.headPivot);
    c.faceM = new THREE.MeshStandardMaterial({map: faceTex('smile', hex(c.skin)), roughness: 0.8});
    c.faceM.userData.real = 'toy_skin';
    c.head = mesh(new RoundedBoxGeometry(1.35, 1.3, 1.3, 4, 0.32), [skinM, skinM, skinM, skinM, c.faceM, skinM], c.headPivot, 0, 0.8, 0);
    c.head.scale.setScalar(1.22);
    c.headGroup = new THREE.Group();
    c.headGroup.position.set(0, 0.8, 0);
    c.headGroup.scale.setScalar(1.22);
    c.headPivot.add(c.headGroup);
    const hc = M(o.hairColor ?? 0x2a1a10);
    hc.userData.real = 'toy_hair';
    if (o.hair === 'messy') {
      rbox(1.5, 0.45, 1.46, hc, c.headGroup, 0, 0.62, -0.02, 0.15);
      for (const [x, z, r] of [
        [-0.5, 0.5, 0.5],
        [-0.1, 0.6, 0.15],
        [0.35, 0.55, -0.35],
        [0.6, 0.3, -0.7],
        [-0.62, 0.1, 0.8],
        [-0.3, -0.3, 0.6],
        [0.35, -0.3, -0.5],
        [0, 0.1, 0]
      ]) {
        const s = rbox(0.5, 0.65, 0.5, hc, c.headGroup, x, 0.82, z, 0.12);
        s.rotation.set(r * 0.4, 0, r);
      }
      rbox(1.5, 0.9, 0.35, hc, c.headGroup, 0, 0.2, -0.6, 0.12);
      rbox(1.2, 0.32, 0.3, hc, c.headGroup, -0.1, 0.42, 0.62, 0.1);
      for (const sx of [-1, 1]) rbox(0.3, 0.8, 1, hc, c.headGroup, sx * 0.68, 0.2, -0.05, 0.1);
    } else if (o.hair === 'spiky') {
      rbox(1.5, 0.45, 1.45, hc, c.headGroup, 0, 0.62, -0.02, 0.15);
      for (const [x, z, r] of [
        [-0.45, 0.45, 0.4],
        [0, 0.55, 0.2],
        [0.45, 0.45, -0.3],
        [-0.3, -0.2, 0.6],
        [0.35, -0.25, -0.5],
        [0, 0.1, 0]
      ]) {
        const s = rbox(0.55, 0.7, 0.55, hc, c.headGroup, x, 0.85, z, 0.12);
        s.rotation.set(r * 0.5, 0, r);
      }
      rbox(1.48, 0.9, 0.35, hc, c.headGroup, 0, 0.2, -0.6, 0.12);
    } else if (o.hair === 'long') {
      rbox(1.5, 0.45, 1.48, hc, c.headGroup, 0, 0.6, 0, 0.15);
      rbox(1.5, 1.6, 0.4, hc, c.headGroup, 0, -0.2, -0.58, 0.12);
      for (const sx of [-1, 1]) rbox(0.3, 1.3, 1.2, hc, c.headGroup, sx * 0.7, 0, -0.05, 0.1);
    } else if (o.hair === 'pony') {
      rbox(1.5, 0.45, 1.48, hc, c.headGroup, 0, 0.6, 0, 0.15);
      const p = rbox(0.45, 1.2, 0.45, hc, c.headGroup, 0, 0.1, -0.85, 0.15);
      p.rotation.x = 0.3;
    } else if (o.hair === 'bun') {
      rbox(1.48, 0.4, 1.45, hc, c.headGroup, 0, 0.6, 0, 0.15);
      mesh(new THREE.SphereGeometry(0.42, 14, 10), hc, c.headGroup, 0, 0.95, -0.3);
      rbox(1.48, 0.7, 0.3, hc, c.headGroup, 0, 0.25, -0.6, 0.1);
    } else if (o.hair === 'short') {
      rbox(1.48, 0.4, 1.46, hc, c.headGroup, 0, 0.62, -0.02, 0.15);
      rbox(1.48, 0.6, 0.3, hc, c.headGroup, 0, 0.3, -0.6, 0.1);
    } else if (o.hair === 'slick') {
      rbox(1.5, 0.42, 1.5, hc, c.headGroup, 0, 0.64, -0.04, 0.18);
      rbox(1.5, 0.7, 0.32, hc, c.headGroup, 0, 0.3, -0.6, 0.1);
      const q = rbox(1.3, 0.3, 0.4, hc, c.headGroup, 0, 0.86, 0.45, 0.14);
      q.rotation.x = -0.4;
    } else if (o.hair === 'cap') {
      rbox(1.5, 0.5, 1.5, M(o.capColor ?? 0xc4281c), c.headGroup, 0, 0.68, 0, 0.15);
      box(1.2, 0.1, 0.7, o.capColor ?? 0xc4281c, c.headGroup, 0, 0.48, 0.9);
    }
    if (o.headband) {
      box(1.56, 0.22, 1.56, o.headband, c.headGroup, 0, 0.42, 0);
    }
    if (o.beard) {
      const bm = M(o.beard);
      rbox(1.42, 0.75, 0.5, bm, c.headGroup, 0, -0.42, 0.48, 0.12);
      rbox(1.42, 0.5, 1.2, bm, c.headGroup, 0, -0.45, 0, 0.12);
    }
    if (o.glasses) {
      const gm = M(0x111111);
      for (const sx of [-0.32, 0.32]) box(0.42, 0.3, 0.06, gm, c.headGroup, sx, 0.05, 0.68);
      box(0.2, 0.06, 0.06, gm, c.headGroup, 0, 0.1, 0.68);
    }
    const limb = (m, x, y) => {
      const p = new THREE.Group();
      p.position.set(x, y, 0);
      c.root.add(p);
      rbox(1, 2, 1, m, p, 0, -1, 0, 0.1);
      return p;
    };
    c.RA = limb(o.armSkin === false ? shirtM : skinM, 1.5, 4);
    c.LA = limb(o.armSkin === false ? shirtM : skinM, -1.5, 4);
    c.RL = limb(pantsM, 0.5, 2);
    c.LL = limb(pantsM, -0.5, 2);
    if (o.sleeves) {
      for (const a of [c.RA, c.LA])
        rbox(1.04, o.sleeves === true ? 0.9 : o.sleeves, 1.04, shirtM, a, 0, -(o.sleeves === true ? 0.9 : o.sleeves) / 2, 0, 0.08);
    }
    if (o.shoes) {
      for (const l of [c.RL, c.LL]) rbox(1.04, 0.35, 1.1, M(o.shoes), l, 0, -1.85, 0.04, 0.1);
    }
    if (o.hood) {
      rbox(1.6, 0.5, 0.7, shirtM, c.root, 0, 4.05, -0.45, 0.2);
    }
    if (o.scale) g.scale.setScalar(o.scale);
    c.baseScale = o.scale || 1;
    return c;
  }
  // dark silhouette with glowing painted face (six7 "him")
  function makeShadow(o = {}) {
    const c = makeChar({skin: 0x050505, hair: 'none', shirt: 0x16161c, pants: 0x101014, sleeves: true, scale: 1.4, ...o});
    c.dark = true;
    c.faceM.emissive = new THREE.Color(0xffffff);
    c.faceM.emissiveIntensity = 1.6;
    c.faceM.color.setHex(0x000000);
    for (const a of [c.RA, c.LA]) a.scale.y = 1.35;
    return c;
  }
  const shirtTex = (base, draw) =>
    cv(256, 256, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      draw(g, w, h);
    });
  function setShirtMap(c, t) {
    c.shirtM.map = t;
    c.shirtM.color.setHex(0xffffff);
    c.shirtM.needsUpdate = true;
  }
  function face(c, t) {
    c.faceM.map = faceTex(t, hex(c.skin), c.dark);
    c.faceM.emissiveMap = c.dark ? c.faceM.map : null;
    c.faceM.needsUpdate = true;
  }
  function resetChar(c) {
    c.g.visible = false;
    c.g.position.set(0, 0, 0);
    c.g.rotation.set(0, 0, 0);
    c.root.position.set(0, 0, 0);
    c.root.rotation.set(0, 0, 0);
    for (const l of [c.RA, c.LA, c.RL, c.LL]) l.rotation.set(0, 0, 0);
    c.RA.rotation.z = 0.1;
    c.LA.rotation.z = -0.1;
    c.headPivot.rotation.set(0, 0, 0);
    face(c, 'smile');
  }
  function put(c, x, z, ry = 0, y = 0) {
    c.g.visible = true;
    c.g.position.set(x, y, z);
    c.g.rotation.set(0, ry, 0);
  }
  function putS(c, s, dy = 0) {
    put(c, s.p.x, s.p.z, s.ry, s.p.y + dy);
  }
  const D = makeDetail(THREE, {RoundedBoxGeometry, hires: !!opts.hires});
  // phone (in hand) — shared by holdPhone/phoneEar
  const PHONE = new THREE.Group();
  rbox(0.7, 1.4, 0.12, 0x15151a, PHONE, 0, 0, 0, 0.08);
  const PHS = mesh(
    new THREE.PlaneGeometry(0.62, 1.28),
    new THREE.MeshBasicMaterial({color: 0x9fd0ff, toneMapped: false}),
    PHONE,
    0,
    0,
    0.065,
    false
  );
  scene.add(PHONE);
  PHONE.visible = false;
  // ---------- poses
  const P = {
    walk(c, t, amp = 0.7, speed = 7) {
      const s = Math.sin(t * speed) * amp;
      c.RA.rotation.x = s;
      c.LA.rotation.x = -s;
      c.RL.rotation.x = -s;
      c.LL.rotation.x = s;
      c.root.position.y = Math.abs(Math.cos(t * speed)) * 0.1;
    },
    run(c, t, ph = 0) {
      const w = t * 15 + ph,
        s = Math.sin(w);
      c.RA.rotation.x = -0.35 - s * 1.25;
      c.LA.rotation.x = -0.35 + s * 1.25;
      c.RA.rotation.z = 0.18;
      c.LA.rotation.z = -0.18;
      c.RL.rotation.x = s * 1.15 - 0.15;
      c.LL.rotation.x = -s * 1.15 - 0.15;
      c.root.rotation.x = 0.32;
      c.root.position.y = 0.15 + Math.abs(Math.cos(w)) * 0.35;
      c.headPivot.rotation.x = -0.25;
    },
    idle(c, t, ph = 0) {
      c.root.position.y = Math.sin(t * 2 + ph) * 0.03;
      c.headPivot.rotation.y = Math.sin(t * 0.8 + ph) * 0.08;
    },
    sit(c) {
      c.RL.rotation.x = -Math.PI / 2;
      c.LL.rotation.x = -Math.PI / 2;
    },
    type(c, t) {
      c.RA.rotation.x = -1.05 + Math.sin(t * 28) * 0.07;
      c.LA.rotation.x = -1.05 + Math.sin(t * 28 + 1.7) * 0.07;
      c.RA.rotation.z = -0.15;
      c.LA.rotation.z = 0.15;
    },
    cheer(c, t, ph = 0) {
      c.RA.rotation.set(0, 0, 2.5 + Math.sin(t * 10 + ph) * 0.25);
      c.LA.rotation.set(0, 0, -2.5 - Math.sin(t * 10 + ph) * 0.25);
      c.root.position.y = Math.abs(Math.sin(t * 10 + ph)) * 0.4;
    },
    pushup(c, t) {
      const th = 1.05 + (0.5 - 0.5 * Math.cos(t * 7)) * 0.17;
      c.g.rotation.x = th;
      c.RA.rotation.x = c.LA.rotation.x = -th;
      c.RA.rotation.z = c.LA.rotation.z = 0;
      c.headPivot.rotation.x = -0.5;
    },
    lieBack(c, surfaceY) {
      c.g.rotation.x = -Math.PI / 2;
      c.g.position.y = surfaceY + 0.5;
      c.RA.rotation.z = 0.15;
      c.LA.rotation.z = -0.15;
    },
    seat(c, p, ry) {
      put(c, p.x, p.z, ry, p.y - 2);
      P.sit(c);
      D.sync(c);
    },
    crossArms(c) {
      c.RA.rotation.set(-1.45, 0, -0.75);
      c.LA.rotation.set(-1.45, 0, 0.75);
    },
    point(c, arm = 'RA') {
      c[arm].rotation.set(-1.65, 0, arm === 'RA' ? 0.12 : -0.12);
    },
    wave(c, t, arm = 'RA') {
      c[arm].rotation.set(0, 0, (arm === 'RA' ? 1 : -1) * (2.5 + Math.sin(t * 12) * 0.35));
    },
    knockA(c, t) {
      const k = Math.max(0, Math.sin(t * 9));
      c.RA.rotation.set(-1.5 - k * 0.5, 0, 0.1);
    },
    holdPhone(c) {
      c.RA.rotation.set(-1.25, 0, -0.45);
      PHONE.visible = true;
      const h = c.RA.localToWorld(V(-0.1, -2.1, 0.35));
      PHONE.position.copy(h);
      PHONE.quaternion.copy(c.g.quaternion);
      PHONE.rotateX(-0.5);
    },
    phoneEar(c) {
      c.RA.rotation.set(-2.5, 0, -0.7);
      PHONE.visible = true;
      const h = c.RA.localToWorld(V(0, -2.1, 0));
      PHONE.position.copy(h);
      PHONE.quaternion.copy(c.g.quaternion);
      PHONE.rotateY(Math.PI / 2);
    },
    sixSeven(c, T, sp = 9) {
      const s = Math.sin(T * sp);
      c.RA.rotation.set(-1.3 + s * 0.45, 0, -0.12);
      c.LA.rotation.set(-1.3 - s * 0.45, 0, 0.12);
      c.root.position.y = Math.abs(s) * 0.04;
    }
  };
  const hp = c => c.headGroup.getWorldPosition(V(0, 0, 0));

  // ---------- camera
  const S = {TT: 0, shake: 0, PHT: '6:02', AMPM: 'PM'};
  const camLook = new THREE.Vector3();
  function cam(pos, look, fov = 70) {
    camLook.copy(look);
    camera.position.copy(pos);
    if (S.shake > 0) {
      camera.position.x += (hash(S.TT * 60) - 0.5) * S.shake;
      camera.position.y += (hash(S.TT * 60 + 3) - 0.5) * S.shake;
    }
    camera.lookAt(look);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    sun.target.position.copy(look);
    sun.position.copy(look).add(V(-30, 60, 25));
  }
  const FOV = 70,
    TANF = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const SIZES = {
    wide: {v: 4.2, y: 0.75},
    full: {v: 2.35, y: 0.78},
    med: {v: 1.6, y: 0.72},
    close: {v: 1.0, y: 0.8},
    xclose: {v: 0.55, y: 0.86}
  };
  function fr(t, size, yaw = 0, o = {}) {
    let p, ry, Hh;
    if (t.g) {
      p = t.g.position.clone();
      ry = t.g.rotation.y;
      Hh = (o.H || 5.9) * t.g.scale.y;
    } else {
      p = t.p.clone();
      ry = t.ry || 0;
      Hh = t.H || 5.9;
    }
    const Sz = SIZES[size];
    let d = (Sz.v * Hh) / (2 * TANF);
    d *= 1 - (o.push || 0) * (o.f ?? 0);
    const a = ry + yaw;
    const look = V(p.x + (o.dx || 0), p.y + Sz.y * Hh + (o.dy || 0), p.z + (o.dz || 0));
    cam(V(look.x + Math.sin(a) * d, look.y + (o.up || 0), look.z + Math.cos(a) * d), look, o.fov || FOV);
  }
  // ---------- moods
  function mood(m) {
    lights();
    scene.fog.color.setHex(0x141c30);
    scene.fog.near = 30;
    scene.fog.far = 170;
    scene.background = SKY.night;
    renderer.toneMappingExposure = 1;
    if (m === 'day') {
      scene.background = SKY.day;
      scene.fog.color.setHex(0xbfe3ff);
      scene.fog.near = 200;
      scene.fog.far = 600;
      sun.color.setHex(0xfff4e0);
      sun.intensity = 2.6;
      hemi.intensity = 1.25;
      hemi.color.setHex(0xd6ecff);
      hemi.groundColor.setHex(0x5b8a2a);
    }
    if (m === 'dusk') {
      scene.background = SKY.dusk;
      scene.fog.color.setHex(0xc07a7a);
      scene.fog.near = 80;
      scene.fog.far = 320;
      sun.color.setHex(0xffa070);
      sun.intensity = 1.6;
      hemi.intensity = 0.8;
      hemi.color.setHex(0xffb0a0);
      hemi.groundColor.setHex(0x3a3050);
    }
    if (m === 'night') {
      sun.color.setHex(0x8fa8ff);
      sun.intensity = 0.8;
      hemi.intensity = 0.55;
      hemi.color.setHex(0x6a7fd0);
      hemi.groundColor.setHex(0x101420);
    }
    if (m === 'dead') {
      scene.fog.color.setHex(0x1a2236);
      scene.fog.near = 6;
      scene.fog.far = 95;
      sun.color.setHex(0x8fa8ff);
      sun.intensity = 0.35;
      hemi.intensity = 0.32;
      hemi.color.setHex(0x6a7fd0);
      hemi.groundColor.setHex(0x0a0c14);
      renderer.toneMappingExposure = 1.05;
    }
    if (m === 'inside') {
      sun.color.setHex(0x8fa8ff);
      sun.intensity = 0.25;
      hemi.intensity = 0.3;
      hemi.color.setHex(0x7a88c0);
      hemi.groundColor.setHex(0x1a1a22);
    }
    if (m === 'indoorday') {
      scene.background = SKY.day;
      sun.color.setHex(0xfff4e0);
      sun.intensity = 2;
      hemi.intensity = 1.1;
      hemi.color.setHex(0xfff2e0);
      hemi.groundColor.setHex(0x6a5a4a);
    }
  }

  // ---------- overlay helpers (2D canvas over the frame: OV.ctx)
  const ui = $('ui');
  const OV = makeOverlay(ui);
  const ox = () => OV.ctx;
  const ease = x => {
    x = Math.min(1, Math.max(0, x));
    return 1 - (1 - x) ** 3;
  };
  const popS = (lt, d = 0.25) => {
    const x = Math.min(1, Math.max(0, lt / d));
    return x <= 0 ? 0 : 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
  };
  function txt(
    s,
    x,
    y,
    size,
    fill,
    {stroke = '#000', sw = size * 0.16, align = 'center', font = '"Arial Black",Arial', weight = 900} = {}
  ) {
    const g = ox();
    g.font = `${weight} ${size}px ${font}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    if (sw) {
      g.strokeStyle = stroke;
      g.lineWidth = sw;
      g.strokeText(s, x, y);
    }
    g.fillStyle = fill;
    g.fillText(s, x, y);
  }
  function sc(x, y, s, a, fn) {
    const g = ox();
    g.save();
    g.globalAlpha = a;
    g.translate(x, y);
    g.scale(s, s);
    g.translate(-x, -y);
    fn(g);
    g.restore();
  }
  function panel(g, x, y, w, h, r = 26, fill = 'rgba(12,15,22,.92)') {
    g.save();
    g.shadowColor = 'rgba(0,0,0,.5)';
    g.shadowBlur = 30;
    g.shadowOffsetY = 10;
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
    g.restore();
  }
  function clockOV(s, lt, {y = 600, flick = false} = {}) {
    if (lt < 0) return;
    sc(540, y, popS(lt), 1, g => {
      panel(g, 300, y - 100, 480, 200, 24, '#060606');
      g.strokeStyle = '#2a0a0a';
      g.lineWidth = 6;
      g.beginPath();
      g.roundRect(306, y - 94, 468, 188, 20);
      g.stroke();
      if (!flick || hash(Math.floor(S.TT * 12)) > 0.25) {
        g.save();
        g.shadowColor = '#ff2020';
        g.shadowBlur = 30;
        txt(s, 520, y + 4, 130, '#ff2a2a', {sw: 0, font: '"Courier New",monospace', weight: 700});
        g.restore();
        txt(S.AMPM, 700, y + 52, 34, '#ff2a2a', {sw: 0});
      }
    });
  }
  function stamp(label, lt) {
    if (lt < 0) return;
    sc(540, 560, popS(lt), 1, g => {
      panel(g, 240, 470, 600, 180, 26, 'rgba(10,10,14,.9)');
      txt(label, 540, 560, 84, '#fff', {sw: 0});
    });
    if (lt > 0.35)
      sc(820, 470, popS(lt - 0.35, 0.18) * 1.0, 1, g => {
        txt('✗', 820, 470, 230, '#ff2b3a', {sw: 16, stroke: '#fff'});
      });
  }
  function stampPass(lt, label = 'PASSED ✓', color = '#1fa84f') {
    if (lt < 0) return;
    sc(540, 560, popS(lt, 0.18) * (1 + 0.4 * Math.max(0, 1 - lt * 6)), 1, g => {
      g.save();
      g.translate(540, 560);
      g.rotate(-0.12);
      g.strokeStyle = color;
      g.lineWidth = 16;
      g.strokeRect(-330, -110, 660, 220);
      txt(label, 0, 0, 130, color, {sw: 0});
      g.restore();
    });
  }
  function bigCard(t1, t2, lt, {y = 560, color = '#b3101e'} = {}) {
    if (lt < 0) return;
    sc(540, y, popS(lt, 0.3), 1, g => {
      g.font = '900 92px "Arial Black",Arial';
      const w = Math.max(g.measureText(t1).width + 120, 600);
      panel(g, 540 - w / 2, y - 110, w, t2 ? 250 : 200, 30, color);
      txt(t1, 540, y - (t2 ? 30 : 0), 92, '#fff', {sw: 0});
      if (t2) txt(t2, 540, y + 70, 44, 'rgba(255,255,255,.9)', {sw: 0});
    });
  }
  // phone UI: messages or incoming call, centred big
  function phoneUI({contact = 'Mom', msgs = [], typing = false, call = false, lt = 9, buzz = 0, avatar = '#c86', time = S.PHT}) {
    const g = ox();
    const x = 170,
      y = 250,
      w = 740,
      h = 1040;
    const bx = buzz ? Math.sin(S.TT * 90) * buzz * 10 : 0;
    g.save();
    g.translate(bx, 0);
    sc(540, y + h / 2, popS(lt, 0.22), 1, () => {
      panel(g, x - 18, y - 18, w + 36, h + 36, 80, '#0c0c0e');
      g.fillStyle = call ? '#101418' : '#000';
      g.beginPath();
      g.roundRect(x, y, w, h, 64);
      g.fill();
      g.fillStyle = '#0c0c0e';
      g.beginPath();
      g.roundRect(x + w / 2 - 110, y + 18, 220, 52, 26);
      g.fill();
      txt(time, x + 90, y + 46, 34, '#fff', {sw: 0, font: 'Arial', weight: 700});
      if (call) {
        g.fillStyle = avatar;
        g.beginPath();
        g.arc(540, y + 330, 110, 0, 7);
        g.fill();
        txt(contact[0], 540, y + 336, 110, '#fff', {sw: 0});
        txt(contact, 540, y + 520, 74, '#fff', {sw: 0, font: 'Arial', weight: 700});
        txt('incoming call…', 540, y + 590, 38, '#aab', {sw: 0, font: 'Arial', weight: 400});
        for (const [cx, c, ic] of [
          [x + 170, '#ff3b30', '✕'],
          [x + w - 170, '#34c759', '✆']
        ]) {
          const s = 1 + 0.08 * Math.sin(S.TT * 10);
          g.fillStyle = c;
          g.beginPath();
          g.arc(cx, y + h - 180, 72 * s, 0, 7);
          g.fill();
          txt(ic, cx, y + h - 178, 64, '#fff', {sw: 0});
        }
      } else {
        g.fillStyle = '#1c1c1e';
        g.fillRect(x, y + 80, w, 150);
        g.fillStyle = avatar;
        g.beginPath();
        g.arc(540, y + 130, 40, 0, 7);
        g.fill();
        txt(contact[0], 540, y + 132, 40, '#fff', {sw: 0});
        txt(contact, 540, y + 200, 30, '#fff', {sw: 0, font: 'Arial', weight: 600});
        let yy = y + 290;
        g.font = '600 40px Arial';
        for (const m of msgs) {
          if (m.at != null && lt < m.at) continue;
          const s = m.at != null ? popS(lt - m.at, 0.2) : 1;
          if (m.time) {
            txt(m.time, 540, yy, 24, '#8e8e93', {sw: 0, font: 'Arial', weight: 600});
            yy += 50;
          }
          const lines = [];
          let cur = '';
          for (const wd of m.text.split(' ')) {
            const t = cur ? cur + ' ' + wd : wd;
            g.font = '600 40px Arial';
            if (g.measureText(t).width > 440) {
              lines.push(cur);
              cur = wd;
            } else cur = t;
          }
          lines.push(cur);
          g.font = '600 40px Arial';
          const bw = Math.max(...lines.map(l => g.measureText(l).width)) + 56,
            bh = lines.length * 50 + 34;
          const bxp = m.me ? x + w - 40 - bw : x + 40;
          sc(m.me ? bxp + bw : bxp, yy + bh / 2, s, 1, () => {
            g.fillStyle = m.me ? '#0a84ff' : m.red ? '#3a0a0e' : '#2c2c2e';
            g.beginPath();
            g.roundRect(bxp, yy, bw, bh, 30);
            g.fill();
            lines.forEach((l, i) => {
              g.fillStyle = m.red ? '#ff4d5a' : '#fff';
              g.font = '600 40px Arial';
              g.textAlign = 'left';
              g.textBaseline = 'middle';
              g.fillText(l, bxp + 28, yy + 17 + 25 + i * 50);
            });
          });
          yy += bh + 22;
          if (m.read && lt > (m.at ?? 0) + 0.4) {
            txt(m.read, x + w - 50, yy, 24, '#8e8e93', {sw: 0, font: 'Arial', weight: 600, align: 'right'});
            yy += 40;
          }
        }
        if (typing) {
          g.fillStyle = '#2c2c2e';
          g.beginPath();
          g.roundRect(x + 40, yy, 150, 76, 38);
          g.fill();
          for (let i = 0; i < 3; i++) {
            g.fillStyle = `rgba(200,200,210,${0.4 + 0.6 * Math.max(0, Math.sin(S.TT * 8 - i * 0.8))})`;
            g.beginPath();
            g.arc(x + 80 + i * 35, yy + 38, 11, 0, 7);
            g.fill();
          }
        }
      }
    });
    g.restore();
  }
  function peephole(r = 470, cx = 540, cy = 820) {
    const g = ox();
    g.save();
    g.fillStyle = '#000';
    g.beginPath();
    g.rect(0, 0, W, H);
    g.arc(cx, cy, r, 0, Math.PI * 2, true);
    g.fill('evenodd');
    const gr = g.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.8, 'rgba(0,0,0,.35)');
    gr.addColorStop(1, 'rgba(0,0,0,.95)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, r, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(120,140,170,.25)';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(cx, cy, r - 3, 0, 7);
    g.stroke();
    g.restore();
  }
  function sweat(x, y, lt) {
    const k = (lt * 1.4) % 1;
    sc(x, y + k * 60, 1, 1 - k, g => {
      g.fillStyle = '#7fd0ff';
      g.strokeStyle = '#123';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x, y - 34);
      g.quadraticCurveTo(x + 26, y + 6, x, y + 20);
      g.quadraticCurveTo(x - 26, y + 6, x, y - 34);
      g.fill();
      g.stroke();
    });
  }
  function endCard(lt, {l1 = 'WOULD YOU HAVE', l2 = 'OPENED THE DOOR?', cta = 'PART 2? 👇'} = {}) {
    const g = ox();
    g.fillStyle = `rgba(0,0,0,${Math.min(0.55, lt * 1.5)})`;
    g.fillRect(0, 0, W, H);
    sc(540, 640, popS(lt, 0.3), 1, () => {
      txt(l1, 540, 560, 80, '#fff', {sw: 12});
      txt(l2, 540, 670, 92, '#ff2b3a', {sw: 13});
    });
    if (lt > 0.6 && cta)
      sc(540, 1560, popS(lt - 0.6), 1, () => {
        panel(g, 300, 1490, 480, 140, 70, '#ff2b3a');
        txt(cta, 540, 1562, 64, '#fff', {sw: 0});
      });
  }
  function sirenTint(T, a = 0.18) {
    const g = ox();
    const on = Math.floor(T * 8) % 2;
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, on ? `rgba(255,30,30,${a})` : 'rgba(0,0,0,0)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0)');
    gr.addColorStop(1, on ? 'rgba(0,0,0,0)' : `rgba(40,90,255,${a})`);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  function notes(lt, x, y) {
    for (let i = 0; i < 6; i++) {
      const l = (lt * 0.9 + i / 6) % 1;
      sc(x + Math.sin(l * 7 + i) * 60, y - l * 420, 1, 1 - l, () =>
        txt(i % 2 ? '♪' : '♫', x + Math.sin(l * 7 + i) * 60 + (i - 3) * 30, y - l * 420, 90, ['#ff7ab8', '#4fb3ff', '#ffd23a'][i % 3], {
          sw: 8
        })
      );
    }
  }
  function zzz(lt, x, y) {
    for (let i = 0; i < 3; i++) {
      const l = (lt * 0.7 + i / 3) % 1;
      sc(x + l * 80, y - l * 200, 0.6 + l * 0.6, 1 - l, () => txt('Z', x + l * 80, y - l * 200, 90, '#fff', {sw: 10, stroke: '#1f2f5a'}));
    }
  }
  function whiteIn(lt, d = 0.35) {
    if (lt < d) {
      ox().fillStyle = `rgba(255,255,255,${1 - lt / d})`;
      ox().fillRect(0, 0, W, H);
    }
  }
  const grainC = $('grain').getContext('2d');
  const GID = grainC.createImageData(540, 960);
  function grain(T) {
    const d = GID.data,
      s = Math.floor(T * 30) * 7919;
    for (let i = 0; i < 540 * 960; i++) {
      const v = hash(i * 0.0137 + s) * 255;
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
      d[i * 4 + 3] = 255;
    }
    grainC.putImageData(GID, 0, 0);
  }
  if (opts.grain === false) $('grain').style.display = 'none';

  // ---------- post-processing
  {
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = LK.env;
  }
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, {samples: 4, type: THREE.HalfFloatType}));
  composer.setSize(W, H);
  composer.addPass(new RenderPass(scene, camera));
  if (LK.n8ao) {
    // opt-in ambient occlusion (importmap needs "n8ao" + "postprocessing", see mars.html)
    const {N8AOPass} = await import('n8ao');
    const AO = new N8AOPass(scene, camera, W, H);
    Object.assign(AO.configuration, {
      aoRadius: 2.4,
      distanceFalloff: 1.4,
      intensity: 1.8,
      gammaCorrection: false,
      halfRes: true,
      denoiseRadius: 12,
      transparencyAware: true,
      ...(LK.n8ao === true ? {} : LK.n8ao)
    });
    AO.setQualityMode('Medium');
    composer.addPass(AO);
  }
  const DOF = {...LK.dof};
  const bokeh = new BokehPass(scene, camera, {focus: 10, aperture: DOF.aperture, maxblur: DOF.maxblur});
  composer.addPass(bokeh);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), ...LK.bloom));
  composer.addPass(new OutputPass());
  // opt-in grade/vignette/film grain pass (display space, after OutputPass). Without these options the pipeline is unchanged.
  const shaderGrain = opts.grain && typeof opts.grain !== 'boolean';
  const GR =
    opts.grade || opts.vignette != null || shaderGrain || opts.lut
      ? makeGradePass(THREE, ShaderPass, {W, H, preset: opts.grade, vignette: opts.vignette ?? 0, grain: shaderGrain ? opts.grain : 0})
      : null;
  if (GR) {
    composer.addPass(GR.pass);
    if (opts.lut) await GR.lut(opts.lut.url || opts.lut, opts.lut.mix ?? 1);
  }
  if (opts.vignette != null) $('vig').style.display = 'none'; // shader vignette replaces the CSS one
  if (shaderGrain) $('grain').style.display = 'none'; // shader grain replaces the CSS one
  const CF = opts.camfx || {};
  const FX = makeCamFX({flashEl: $('wflash'), blurEl: CF.whip ? $('gl') : null, ...CF});
  if (CF.kicks !== false) FX.kicks = WORDS.filter(w => w.y).map(w => w.s - LEAD);
  const FLASH = opts.flash instanceof Set ? opts.flash : new Set(opts.flash || []);

  // objects hidden at the start of every frame (props register here; shots switch on what they need)
  const TRANSIENT = [];
  const transient = (...objs) => {
    for (const o of objs) {
      TRANSIENT.push(o);
      o.visible = false;
    }
    return objs[0];
  };
  // async hooks awaited after the shot/camera are final and before composer.render (see sets/splat.js)
  const PRE = [];
  const beforeRender = fn => {
    PRE.push(fn);
    return fn;
  };
  const HP = makeHuss(THREE, {RoundedBoxGeometry}, {pbr: pbr.bind(null, THREE)});
  // E.subject(obj, 'label') in a shot = what the narration is about; E.outline(obj) = toon outline (look/subject.js)
  const SUBJ = makeSubject({THREE, renderer, scene, camera, composer, W, H, wordEl});
  // E.handmade(obj, 'label') = a prop built by hand because nothing in the catalog fit (look/handmade.js, prop_preview.mjs)
  const HM = makeHandmade({THREE, renderer, scene, camera});

  let warned = false;
  const warnGR = () => {
    if (!warned) console.warn('E.grade/E.vignette need createReel({grade}) or {vignette}');
    warned = true;
  };
  const E = {
    THREE,
    RoundedBoxGeometry,
    GLTFLoader,
    W,
    H,
    $,
    renderer,
    scene,
    camera,
    composer,
    bokeh,
    DOF,
    FX,
    OV,
    D,
    HP,
    PHONE,
    PHS,
    SKY,
    sun,
    hemi,
    PL,
    timing,
    SH,
    WORDS,
    LEAD,
    S,
    hash,
    cv,
    grad,
    M,
    mesh,
    box,
    rbox,
    V,
    L,
    vl,
    A,
    at,
    PM,
    pbr,
    lw,
    group,
    glow,
    glowTex,
    lights,
    faceTex,
    makeChar,
    makeShadow,
    CH,
    SKIN,
    ...SKIN,
    hex,
    face,
    resetChar,
    put,
    putS,
    shirtTex,
    setShirtMap,
    hp,
    ...P,
    P,
    cam,
    fr,
    SIZES,
    mood,
    camLook,
    transient,
    beforeRender,
    captionTop: px => (S.capTop = px),
    subject: SUBJ.subject,
    outline: SUBJ.outline,
    handmade: HM.handmade,
    handmadeList: HM.list,
    handmadeView: HM.view,
    ox,
    ease,
    popS,
    txt,
    sc,
    panel,
    clockOV,
    stamp,
    stampPass,
    bigCard,
    phoneUI,
    peephole,
    sweat,
    endCard,
    sirenTint,
    notes,
    zzz,
    whiteIn,
    grain,
    // grading: E.grade('dusk', .8) / E.grade({preset: 'warm', sat: 1.3}) / E.vignette(.6) inside a shot; reset to the createReel defaults every frame
    GR,
    GRADE_PRESETS,
    grade: (p, mix = 1) => (GR ? GR.set(p, mix) : warnGR()),
    vignette: v => (GR ? GR.vignette(v) : warnGR()),
    title: $('title'),
    gl: $('gl'),
    flashEl: $('flash'),
    black: $('black'),
    wordEl,
    get T() {
      return S.TT;
    },
    set shake(v) {
      S.shake = v;
    },
    get shake() {
      return S.shake;
    },
    // idx of the shot at time T, its line, local time and 0..1 progress
    shotAt: T => shotAt(timing, T),
    idxOf: name => timing.lines.findIndex(l => l.shot === name),
    async run(shots, {reset = null, after = null} = {}) {
      if (!shots.__default)
        shots.__default = () => {
          mood(LK.mood);
          cam(V(0, 10, -30), V(0, 3, 0));
        };
      window.renderAt = function (T) {
        S.TT = T;
        SUBJ.frame();
        FX.sub(null);
        S.capTop = null;
        PHONE.scale.setScalar(1);
        S.shake = 0;
        camera.up.set(0, 1, 0);
        CH.forEach(c => {
          resetChar(c);
          c.g.scale.setScalar(c.baseScale);
          D.sync(c);
        });
        PHONE.visible = false;
        for (const o of TRANSIENT) o.visible = false;
        E.title.style.opacity = 0;
        E.gl.className = '';
        E.flashEl.style.opacity = 0;
        E.black.style.opacity = 0;
        if (GR) GR.frame(T);
        const info = E.shotAt(T),
          {idx, ln, lt, f} = info;
        if (reset) reset(T, info);
        scene.updateMatrixWorld(true);
        OV.begin();
        (shots[ln.shot] || shots.__default)(lt, f, T);
        if (S.shake > 0) {
          camera.position.x += (hash(T * 60) - 0.5) * S.shake;
          camera.position.y += (hash(T * 60 + 3) - 0.5) * S.shake;
        }
        FX.apply(camera, T, lt, idx);
        FX.flash(lt, FLASH.has(ln.shot));
        if (after) after(lt, T, ln, idx);
        if (window.__camOverride) window.__camOverride(T); // reelkit/player.html free camera (never set in renders)
        scene.updateMatrixWorld(true);
        wordEl.style.top = S.capTop == null ? capTop0 : S.capTop + 'px';
        let cw = null;
        for (const w of WORDS) if (T >= w.s - LEAD && T < w.e + TAIL) cw = w;
        if (cw) {
          const pop = Math.min(1, (T - cw.s + LEAD) / 0.08);
          wordEl.textContent = cw.w;
          wordEl.className = cw.y ? 'y' : '';
          wordEl.style.transform = `scale(${CS.pop + (1 - CS.pop) * pop})`;
        } else wordEl.textContent = '';
        if (opts.grain !== false && !shaderGrain) grain(T);
        const fd = camera.position.distanceTo(camLook);
        bokeh.uniforms.focus.value = fd;
        bokeh.uniforms.aperture.value = (DOF.aperture / Math.max(2, fd)) * 6;
        bokeh.uniforms.maxblur.value = DOF.maxblur;
        // async pre-render hooks (E.beforeRender, e.g. splat sorting) make renderAt return a promise; page.evaluate awaits it
        const finish = () => {
          composer.render();
          OV.end();
          return true;
        };
        return PRE.length ? Promise.all(PRE.map(fn => fn(T))).then(finish) : finish();
      };
      window.__E = E; // reelkit/player.html reads timing/camera through this
      window.subjectStats = SUBJ.measure; // reelkit/subject_check.mjs
      await texturesReady();
      window.ready = true;
    }
  };
  return E;
}
