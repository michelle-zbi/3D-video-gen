// Textures for the shore foam and the beach, loaded at run time from their CC0 sources
// (credited in README.md), each packed into one RGBA8 texture so the surface shader
// spends one sampler on it:
//   foam  r lace (coverage, histogram-equalised: thresholding at x leaves 1 - x covered),
//         g billow height (equalised), ba billow normal (x, z; 0.5 = flat)
//         ambientCG "Foam 002" (CC0): its opacity, displacement and normal maps
//   sand  r albedo (0.5 = the texture's mean), gb ripple normal (x, z), a height
//         Poly Haven "Aerial Beach 01" (CC0, Rob Tuytel): diffuse, normal, displacement
// If a download fails (offline), the foam falls back to Ultra-Water's procedural lace and
// billow bake (src/water/bakeTextures.js, MIT, ported to JS here) and the sand to flat.

import * as THREE from 'three/webgpu';
import { unzipSync } from 'three/addons/libs/fflate.module.js';

export const FOAM_SOURCE = 'https://acg-download.struffelproductions.com/file/ambientCG-Web/download/Foam002_3nLb5dBa/Foam002_1K-JPG.zip';
const SAND_BASE = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/aerial_beach_01/aerial_beach_01_';

function rgbaTexture(data, size) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// decode an image (Blob) to raw RGBA bytes at size x size, no colour management
async function pixels(blob, size) {
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: size, resizeHeight: size, resizeQuality: 'high' });
  const c = new OffscreenCanvas(size, size);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  bmp.close?.();
  return g.getImageData(0, 0, size, size).data;
}

// histogram equalisation of channel ch of RGBA bytes: value -> its rank (CDF), 0..255
function equalise(src, ch) {
  const hist = new Float64Array(256), n = src.length / 4;
  for (let i = 0; i < n; i++) hist[src[i * 4 + ch]]++;
  const map = new Uint8Array(256);
  let acc = 0;
  for (let v = 0; v < 256; v++) { map[v] = Math.round(255 * Math.min(1, (acc + hist[v] * 0.5) / n)); acc += hist[v]; }
  return (i) => map[src[i * 4 + ch]];
}

export async function loadFoamTexture(size = 1024) {
  try {
    const res = await fetch(FOAM_SOURCE);
    if (!res.ok) throw new Error(res.status);
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()), { filter: (f) => /_(Opacity|Displacement|NormalGL)\.jpg$/.test(f.name) });
    const get = (m) => new Blob([Object.entries(files).find(([k]) => k.endsWith(`_${m}.jpg`))[1]], { type: 'image/jpeg' });
    const [op, disp, nrm] = await Promise.all([pixels(get('Opacity'), size), pixels(get('Displacement'), size), pixels(get('NormalGL'), size)]);
    const lace = equalise(op, 0), billow = equalise(disp, 0);
    const out = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      out[i * 4] = lace(i);
      out[i * 4 + 1] = billow(i);
      // OpenGL normal map: green up the image = towards -v = -z in world (uv = xz * scale)
      out[i * 4 + 2] = nrm[i * 4];
      out[i * 4 + 3] = 255 - nrm[i * 4 + 1];
    }
    return rgbaTexture(out, size);
  } catch (e) {
    console.warn('shore foam texture: download failed, using the procedural foam', e);
    return proceduralFoam(512);
  }
}

export async function loadSandTexture(size = 1024) {
  try {
    const blobs = await Promise.all(['diff', 'nor_gl', 'disp'].map(async (m) => {
      const r = await fetch(`${SAND_BASE}${m}_1k.jpg`);
      if (!r.ok) throw new Error(r.status);
      return r.blob();
    }));
    const [diff, nrm, disp] = await Promise.all(blobs.map((b) => pixels(b, size)));
    const n = size * size;
    let mean = 0;
    const lum = new Float32Array(n);
    for (let i = 0; i < n; i++) { lum[i] = 0.2126 * diff[i * 4] + 0.7152 * diff[i * 4 + 1] + 0.0722 * diff[i * 4 + 2]; mean += lum[i]; }
    mean /= n;
    const out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      out[i * 4] = Math.min(255, Math.round(127.5 * lum[i] / mean));
      out[i * 4 + 1] = nrm[i * 4];
      out[i * 4 + 2] = 255 - nrm[i * 4 + 1];
      out[i * 4 + 3] = disp[i * 4];
    }
    return rgbaTexture(out, size);
  } catch (e) {
    console.warn('sand texture: download failed, plain sand', e);
    return rgbaTexture(new Uint8Array([128, 128, 128, 128]), 1);
  }
}

// --- Ultra-Water's procedural foam (bakeTextures.js), on the CPU -------------------
// lace from three tileable voronoi scales, plus a "cauliflower" billow height (every
// voronoi cell bulges, creased where cells meet) and its normal.
function hash22(x, y) {
  let a = (x * 0.1031) % 1, b = (y * 0.103) % 1, c = (x * 0.0973) % 1;
  if (a < 0) a += 1; if (b < 0) b += 1; if (c < 0) c += 1;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  const fx = ((a + b) * c) % 1, fy = ((a + c) * b) % 1;
  return [fx < 0 ? fx + 1 : fx, fy < 0 ? fy + 1 : fy];
}
function voronoi(px, py, period) {
  const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
  let f1 = 8, f2 = 8;
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const [ox, oy] = hash22(((ix + x) % period + period) % period, ((iy + y) % period + period) % period);
    const d = Math.hypot(x + ox - fx, y + oy - fy);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return [f1, f2];
}
const sat = (x) => Math.min(1, Math.max(0, x));
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function billow(u, v) {
  const a = voronoi(u * 7 + 0.3, v * 7 + 0.3, 7), b = voronoi(u * 17 + 0.7, v * 17 + 0.7, 17), c = voronoi(u * 41 + 0.1, v * 41 + 0.1, 41);
  return 0.5 * Math.sqrt(sat((a[1] - a[0]) * 2.2)) + 0.32 * Math.sqrt(sat((b[1] - b[0]) * 2.2)) + 0.18 * Math.sqrt(sat((c[1] - c[0]) * 2.2));
}
export function proceduralFoam(size = 512) {
  const B = new Float32Array(size * size), lace = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = (i + 0.5) / size, v = (j + 0.5) / size, k = j * size + i;
    const a = voronoi(u * 9, v * 9, 9), b = voronoi(u * 23 + 0.5, v * 23 + 0.5, 23), c = voronoi(u * 61, v * 61, 61);
    const l = 1 - sstep(0, 0.22, a[1] - a[0]), fine = 1 - sstep(0, 0.16, b[1] - b[0]), bub = 1 - sstep(0.15, 0.55, c[0]);
    lace[k] = sat((l * 0.55 + fine * 0.3 + bub * 0.25 + (1 - a[0]) * 0.25) * 0.85);
    B[k] = billow(u, v);
  }
  const out = new Uint8Array(size * size * 4);
  const at = (i, j) => B[((j + size) % size) * size + ((i + size) % size)];
  const rank = (arr) => { const s = Float32Array.from(arr).sort(); return (x) => { let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] < x) lo = m + 1; else hi = m; } return Math.round(255 * lo / s.length); }; };
  const rl = rank(lace), rb = rank(B);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i;
    // billow gradient per texel -> a tangent normal, about as strong as the photo's
    const gx = (at(i + 1, j) - at(i - 1, j)) * 0.5 * 6, gz = (at(i, j + 1) - at(i, j - 1)) * 0.5 * 6;
    const inv = 1 / Math.hypot(gx, gz, 1);
    out[k * 4] = rl(lace[k]);
    out[k * 4 + 1] = rb(B[k]);
    out[k * 4 + 2] = Math.round(127.5 + 127.5 * -gx * inv);
    out[k * 4 + 3] = Math.round(127.5 + 127.5 * -gz * inv);
  }
  return rgbaTexture(out, size);
}
