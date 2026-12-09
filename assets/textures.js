// assets/textures.js — CC0 PBR surface textures (Poly Haven, see textures/LICENSES.md) for the toy-town sets.
//
//   import {pbr, texturesReady} from './assets/textures.js';
//   const brick = pbr(THREE, 'brick', {repeat: [4, 3], tint: 0xff7a59});
//   await texturesReady();               // before rendering the first frame you care about
//
//   // or bind once and hand it to a props factory:
//   const P = pbr.bind(null, THREE);     // P('asphalt', {...})
//   const H = makeHuss(THREE, {RoundedBoxGeometry}, {pbr: P});
//
// Names: brick painted_brick siding asphalt paving concrete plaster wood_floor gym_floor carpet tile checker
//        grass stone corrugated shingles   (folders under ./textures/<name>/{diff,nor,rough}.jpg, 1k)
//
// Options:
//   repeat=[u,v]      texture repeat (textures are cloned per distinct repeat/rotate; the image is shared)
//   tint              colour. When given, the albedo becomes a *detail map*: desaturated (sat), contrast-softened
//                     (contrast) and normalised so its average is exactly `tint` — the palette stays as bright as
//                     the flat colour was, the texture only adds grain/mortar/plank lines.
//   vertexColors      true → detail mode like `tint`, but the colour comes from the geometry's vertex colours.
//   sat=.35           albedo saturation kept in detail mode (0 = pure grey detail, 1 = original hue).
//   contrast=.8       albedo contrast around its mean (1 = original, <1 = softer / more toy-like).
//   normalScale=.6    normal map strength.
//   rough             roughness multiplier for the roughness map (default 1).
//   rotate=0          texture rotation in radians (e.g. PI/2 turns vertical planks into horizontal siding).
//   anything else (side, transparent, metalness, ...) is passed to MeshStandardMaterial.
// Textures load asynchronously; materials are usable immediately and fill in when the images arrive.

const BASE = new URL('./textures/', import.meta.url).href;
export const TEXTURE_NAMES = ['brick', 'painted_brick', 'siding', 'asphalt', 'paving', 'concrete', 'plaster', 'wood_floor',
  'gym_floor', 'carpet', 'tile', 'checker', 'grass', 'stone', 'corrugated', 'shingles', 'sand'];

const images = new Map();   // url -> Promise<HTMLImageElement>
const sets = new Map();     // key -> {diff, nor, rough, users:[], ready:Promise}
const pending = new Set();

function loadImage(url) {
  if (!images.has(url)) images.set(url, new Promise((res, rej) => {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => res(im); im.onerror = () => rej(new Error('texture load failed: ' + url)); im.src = url;
  }));
  return images.get(url);
}

// sRGB <-> linear lookup
const S2L = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; S2L[i] = c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
const L2S = new Uint8ClampedArray(4096); for (let i = 0; i < 4096; i++) { const l = i / 4095; L2S[i] = Math.round(255 * (l <= .0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - .055)); }
const enc = (l) => L2S[Math.max(0, Math.min(4095, (l * 4095) | 0))];

// detail map: hue kept by `sat`, luminance ratio to the mean softened by `contrast`, mean luminance pinned to 0.5 (linear)
function processAlbedo(img, sat, contrast, normalise) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', {willReadFrequently: true}); ctx.drawImage(img, 0, 0);
  const id = ctx.getImageData(0, 0, w, h), d = id.data, n = w * h;
  let sum = 0; for (let i = 0; i < d.length; i += 4) sum += .2126 * S2L[d[i]] + .7152 * S2L[d[i + 1]] + .0722 * S2L[d[i + 2]];
  const m = Math.max(1e-4, sum / n), target = normalise ? .5 : m;
  for (let i = 0; i < d.length; i += 4) {
    const r = S2L[d[i]], g = S2L[d[i + 1]], b = S2L[d[i + 2]], l = Math.max(1e-4, .2126 * r + .7152 * g + .0722 * b);
    let k = 1 + contrast * (l / m - 1); k = Math.max(.12, Math.min(1.95, k));
    const s = k * target / l; // scale so the pixel's luminance becomes k*target
    d[i] = enc((l + sat * (r - l)) * s); d[i + 1] = enc((l + sat * (g - l)) * s); d[i + 2] = enc((l + sat * (b - l)) * s);
  }
  ctx.putImageData(id, 0, 0); return c;
}

function getSet(THREE, name, sat, contrast, detail) {
  const process = detail || sat != null || contrast != null;
  const S = sat ?? .35, C = contrast ?? .8;
  const key = process ? `${name}|${S}|${C}|${detail ? 1 : 0}` : name;
  if (sets.has(key)) return sets.get(key);
  const mk = (cs) => { const t = new THREE.Texture(); t.colorSpace = cs; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const set = {diff: mk(THREE.SRGBColorSpace), nor: mk(THREE.NoColorSpace), rough: mk(THREE.NoColorSpace), users: []};
  const url = (m) => `${BASE}${name}/${m}.jpg`;
  const fill = (slot, image) => { set[slot].image = image; set[slot].needsUpdate = true; for (const u of set.users) if (u.slot === slot) { u.tex.needsUpdate = true; } };
  set.ready = Promise.all([
    loadImage(url('diff')).then(im => fill('diff', process ? processAlbedo(im, S, C, detail) : im)),
    loadImage(url('nor')).then(im => fill('nor', im)),
    loadImage(url('rough')).then(im => fill('rough', im)),
  ]);
  pending.add(set.ready); set.ready.finally(() => pending.delete(set.ready));
  sets.set(key, set); return set;
}

function view(set, slot, repeat, rotate) {
  const base = set[slot];
  if (repeat[0] === 1 && repeat[1] === 1 && !rotate) return base;
  const k = `_v${slot}|${repeat[0]}|${repeat[1]}|${rotate}`;
  if (set[k]) return set[k];
  const t = base.clone(); t.repeat.set(repeat[0], repeat[1]); t.rotation = rotate;
  set.users.push({slot, tex: t}); return (set[k] = t);
}

export function pbr(THREE, name, {repeat = [1, 1], tint, normalScale = .6, rough, sat, contrast, rotate = 0, vertexColors = false, ...rest} = {}) {
  if (!TEXTURE_NAMES.includes(name)) throw new Error('pbr: unknown texture ' + name);
  const rep = typeof repeat === 'number' ? [repeat, repeat] : repeat;
  const detail = tint !== undefined || vertexColors;
  const set = getSet(THREE, name, sat, contrast, detail);
  const color = new THREE.Color(tint ?? 0xffffff); if (detail) color.multiplyScalar(2); // detail map averages 0.5 linear
  const mat = new THREE.MeshStandardMaterial({
    color, vertexColors, metalness: 0, roughness: rough ?? 1,
    map: view(set, 'diff', rep, rotate), normalMap: view(set, 'nor', rep, rotate), roughnessMap: view(set, 'rough', rep, rotate),
    normalScale: new THREE.Vector2(normalScale, normalScale), ...rest,
  });
  mat.name = 'pbr:' + name; mat.userData.pbr = name;
  return mat;
}

// Resolves once every texture requested so far has loaded (call it again after building more sets).
export function texturesReady() { return Promise.all([...pending]).then(() => undefined); }

// Convenience: pbr bound to THREE, with .ready() attached.
export function bindPbr(THREE) { const f = (name, o) => pbr(THREE, name, o); f.ready = texturesReady; return f; }
