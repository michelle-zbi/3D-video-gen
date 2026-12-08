import * as THREE from 'three/webgpu';
import { dot } from 'three/tsl';

// ---------------------------------------------------------------------------------------
// Noise volumes for the clouds, built once on the CPU (tiling in every axis).

function hash3(i, j, k, s) {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// 1 - F1 Worley noise with `cells` cells per tile
function worleyGrid(cells, seed) {
  const pts = new Float32Array(cells * cells * cells * 3);
  for (let k = 0; k < cells; k++) for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const o = ((k * cells + j) * cells + i) * 3;
    pts[o] = i + hash3(i, j, k, seed);
    pts[o + 1] = j + hash3(i, j, k, seed + 1);
    pts[o + 2] = k + hash3(i, j, k, seed + 2);
  }
  return (x, y, z) => {
    // x, y, z in [0, 1)
    const px = x * cells, py = y * cells, pz = z * cells;
    const ci = Math.floor(px), cj = Math.floor(py), ck = Math.floor(pz);
    let d2 = 9;
    for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = ci + di, j = cj + dj, k = ck + dk;
      const wi = ((i % cells) + cells) % cells, wj = ((j % cells) + cells) % cells, wk = ((k % cells) + cells) % cells;
      const o = ((wk * cells + wj) * cells + wi) * 3;
      const fx = pts[o] + (i - wi) - px, fy = pts[o + 1] + (j - wj) - py, fz = pts[o + 2] + (k - wk) - pz;
      const q = fx * fx + fy * fy + fz * fz;
      if (q < d2) d2 = q;
    }
    return 1 - Math.min(Math.sqrt(d2), 1);
  };
}

// tiling gradient (Perlin) noise with `period` lattice cells per tile, in [-1, 1]
function perlinTiled(period, seed) {
  const grad = (i, j, k) => {
    const h = Math.floor(hash3(((i % period) + period) % period, ((j % period) + period) % period, ((k % period) + period) % period, seed) * 12);
    const g = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]][h];
    return g;
  };
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y, z) => {
    const px = x * period, py = y * period, pz = z * period;
    const i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz);
    const fx = px - i, fy = py - j, fz = pz - k;
    let n = 0;
    const u = fade(fx), v = fade(fy), w = fade(fz);
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, d = (c >> 2) & 1;
      const g = grad(i + a, j + b, k + d);
      const dot = g[0] * (fx - a) + g[1] * (fy - b) + g[2] * (fz - d);
      n += dot * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
    }
    return n;
  };
}

function tex3D(data, size) {
  const t = new THREE.Data3DTexture(data, size, size, size);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.generateMipmaps = false;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

const remap = (v, a, b, c, d) => c + ((v - a) / (b - a)) * (d - c);

export function makeCloudNoise() {
  // base shape, 64^3: R Perlin-Worley, GBA Worley at 4, 8, 16 cells per tile
  const S = 64;
  const shape = new Uint8Array(S * S * S * 4);
  const w4 = worleyGrid(4, 11), w8 = worleyGrid(8, 23), w16 = worleyGrid(16, 37);
  const p1 = perlinTiled(4, 5), p2 = perlinTiled(8, 6), p3 = perlinTiled(16, 7);
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = x / S, fy = y / S, fz = z / S;
    const a = w4(fx, fy, fz), b = w8(fx, fy, fz), c = w16(fx, fy, fz);
    const wf = a * 0.625 + b * 0.25 + c * 0.125;
    const pf = (p1(fx, fy, fz) * 0.6 + p2(fx, fy, fz) * 0.28 + p3(fx, fy, fz) * 0.12) * 0.75 + 0.5;
    const pw = Math.min(Math.max(remap(pf, wf - 1, 1, 0, 1), 0), 1);
    const o = ((z * S + y) * S + x) * 4;
    shape[o] = pw * 255; shape[o + 1] = a * 255; shape[o + 2] = b * 255; shape[o + 3] = c * 255;
  }
  // detail, 32^3: Worley at 4, 8, 16 cells per tile
  const D = 32;
  const detail = new Uint8Array(D * D * D * 4);
  const d4 = worleyGrid(4, 101), d8 = worleyGrid(8, 113), d16 = worleyGrid(16, 127);
  for (let z = 0; z < D; z++) for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
    const fx = x / D, fy = y / D, fz = z / D;
    const o = ((z * D + y) * D + x) * 4;
    detail[o] = d4(fx, fy, fz) * 255; detail[o + 1] = d8(fx, fy, fz) * 255; detail[o + 2] = d16(fx, fy, fz) * 255; detail[o + 3] = 255;
  }
  // weather map, 128^2: R where the clouds are (Perlin fbm), G how tall they grow
  const W = 128;
  const weather = new Uint8Array(W * W * 4);
  const q1 = perlinTiled(4, 41), q2 = perlinTiled(8, 42), q3 = perlinTiled(16, 43), q4 = perlinTiled(3, 44);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const fx = x / W, fy = y / W;
    const n = q1(fx, fy, 0.3) * 0.55 + q2(fx, fy, 0.3) * 0.3 + q3(fx, fy, 0.3) * 0.15;
    const o = (y * W + x) * 4;
    weather[o] = Math.min(Math.max(n * 0.9 + 0.5, 0), 1) * 255;
    weather[o + 1] = Math.min(Math.max(q4(fx, fy, 0.7) * 0.8 + 0.5, 0), 1) * 255;
    weather[o + 2] = 0; weather[o + 3] = 255;
  }
  const wt = new THREE.DataTexture(weather, W, W, THREE.RGBAFormat);
  wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
  wt.minFilter = wt.magFilter = THREE.LinearFilter;
  wt.needsUpdate = true;
  return { shape: tex3D(shape, S), detail: tex3D(detail, D), weather: wt };
}
