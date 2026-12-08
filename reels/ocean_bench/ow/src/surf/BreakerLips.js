import * as THREE from 'three/webgpu';
import { step } from 'three/tsl';
import { cpuNoise } from './shoreWaves.js';
import { TAU, NMAX, M, MC, K, DS, RANGE, FADE0, ONSET, COVER_R, COVER_TAU, COVER_W, sstep } from './lipConstants.js';
import { lipMaterial } from './lipMaterial.js';

// Curling lips on the shore breakers ('waves' surf mode): a thin sheet of water thrown
// forward off each breaking crest near the camera, so the breakers pitch and plunge instead
// of only rising into a bump (the water surface is a height field and can't overturn).
//
// CPU, every frame (update): the main train's crests are found as the isolines
// w (tau + t) + noisePhase = 2 pi n of the shore model's phase (shoreWaves.js) on the
// island's map grid round the camera (marching squares), chained into polylines and
// resampled every metre. For each crest point the breaking intensity of that crest (n) is
// followed back along its ray (seaward, against the propagation direction) to where it
// reached 0.5: the onset of breaking. Since tau is the travel time, the crest passed that
// point exactly (tau_o - tau) + (nph_o - nph) / w seconds ago: the lip's age, with the
// shore model's peeling noise (each section of a crest breaks early or late) carried over,
// so the curl runs along the wave. From the age: the lip grows as the face steepens, is
// thrown, lands (a surf burst where it lands, Splash.surfBurst) and collapses into the
// roller and the foam the surface already draws. Active runs of crest points become strips
// of slots in a small float texture (one gap slot between strips).
//
// GPU (vertex stage): each slot is a column of vertices across the lip. The crest point is
// refined onto the rendered crest with a Newton step on the GPU's own phase, and the
// surface's displacement there (shore waves, FFT cascades) is the sheet's root, so it
// leaves the crest the surface draws. The cross-section is a cubic Bezier curl in the plane
// of the propagation direction: the jet leaves the crest top, arcs forward and down toward
// the trough, its tip curling back under as it falls.
//
// Geometry after plunging-breaker jets: the jet leaves near the crest at about the phase
// speed and falls ballistically, landing ahead of the crest by about 0.5-1 x the breaker
// height (Peregrine 1983, "Breaking waves on beaches", Ann. Rev. Fluid Mech. 15;
// Longuet-Higgins 1982, "Parametric solutions for breaking waves", JFM 121, whose
// overturning jets are near-parabolic); fall time ~ sqrt(2 H / g). Breaker type from the
// surf-similarity (Iribarren) number xi = tan(beta) / sqrt(H0 / L0) (Battjes 1974):
// spilling under ~0.5 (a small, foamy lip), plunging 0.5-3.3 (a full curl). The idea of a
// parametric breaker shape attached to detected wave fronts and animated through stages
// follows Thuerey et al. 2007, "Real-time Breaking Waves for Shallow Water Simulations"
// (Pacific Graphics); no code from it.


export class BreakerLips extends THREE.Mesh {
  // terrain: the island (Shore.js); surface: surfaceUniforms(); sim: the ocean simulation;
  // sky, bed: Sky and seabedUniforms(); ocean: the Ocean (its fog and environment map);
  // noise: the scene's noise texture (makeNoise); onLand(x, y, z, dx, dz, a): a lip landed.
  // debugView: 1 draws the sheet's normals, banded across it; 2 the same over everything.
  constructor({ terrain, surface, sim, sky, bed, ocean, noise, onLand = null, debugView = 0 }) {
    const data = new Float32Array(NMAX * 3 * 4);
    const dataTex = new THREE.DataTexture(data, NMAX, 3, THREE.RGBAFormat, THREE.FloatType);
    dataTex.minFilter = dataTex.magFilter = THREE.NearestFilter;
    dataTex.generateMipmaps = false;
    dataTex.needsUpdate = true;

    // ---- geometry: NMAX columns of M vertices, quads between neighbouring columns ----
    // aU: 0..1 the outer face, root to tip; 1..2 the inner face, tip back to the root
    const slotA = new Float32Array(NMAX * K), uA = new Float32Array(NMAX * K);
    for (let k = 0; k < NMAX; k++) for (let j = 0; j < K; j++) { slotA[k * K + j] = k; uA[k * K + j] = j < M ? j / (M - 1) : 1 + (j - M + 1) / MC; }
    const idx = new Uint32Array((NMAX - 1) * (K - 1) * 6);
    let q = 0;
    for (let k = 0; k < NMAX - 1; k++) for (let j = 0; j < K - 1; j++) {
      const a = k * K + j, b = (k + 1) * K + j;
      idx[q++] = a; idx[q++] = b; idx[q++] = b + 1;
      idx[q++] = a; idx[q++] = b + 1; idx[q++] = a + 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NMAX * K * 3), 3));
    geo.setAttribute('aSlot', new THREE.BufferAttribute(slotA, 1));
    geo.setAttribute('aU', new THREE.BufferAttribute(uA, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setDrawRange(0, 0);

    const material = BreakerLips.material({ surface, sim, sky, bed, ocean, dataTex, debugView });
    super(geo, material);
    this.frustumCulled = false;
    // after the water (1), before the spray (2): the spray thrown off a lip draws over it
    this.renderOrder = 1.5;
    this.data = data;
    this.dataTex = dataTex;
    this.terrain = terrain;
    this.surface = surface;
    this.onLand = onLand;
    this.tn = cpuNoise(noise.image.data, noise.image.width);
    this.fired = new Map();
    this.stats = { points: 0, slots: 0, ms: 0 };
    this.enabled = true;
    const n = terrain.n;
    this.phi = new Float32Array(n * n);
    this.cyc = new Float32Array(n * n);
    this.nph = new Float32Array(n * n).fill(NaN);
    this.edgeSeg = new Int32Array(2 * n * n).fill(-1);
    this.nodeM = new Int32Array(n * n).fill(-(2 ** 30));
    this.nodeT = new Float64Array(n * n);
    this.nodeSlope = new Float32Array(n * n).fill(NaN);
    this.edgeSeg2 = new Int32Array(2 * n * n).fill(-1);
    // where the lips are drawn: the latest mark (amount, time) per map node, and the window
    // of it round the camera that the surface's shader reads (surface.uLipCover)
    this.covA = new Float32Array(n * n);
    this.covT = new Float64Array(n * n).fill(-1e9);
    this.coverData = new Uint8Array(COVER_W * COVER_W * 4);
    const coverTex = new THREE.DataTexture(this.coverData, COVER_W, COVER_W, THREE.RGBAFormat, THREE.UnsignedByteType);
    // (read with texel loads, bilinear in the shader: shoreWaves.js lipCover)
    coverTex.minFilter = coverTex.magFilter = THREE.NearestFilter;
    coverTex.wrapS = coverTex.wrapT = THREE.ClampToEdgeWrapping;
    coverTex.generateMipmaps = false;
    coverTex.needsUpdate = true;
    this.coverTex = coverTex;
    if (surface.uLipCover) surface.uLipCover.value = coverTex;
  }

  // How much of a lip is drawn at (x, z) at time t, or was a moment ago (0..1): the mark of
  // the nearest map node. The surf bursts (demo/scene/surfBursts.js) give way to the lips
  // by it.
  cover(x, z, t) {
    if (!this.visible && !this.coverLive) return 0;
    const T = this.terrain, N = T.n, cell = T.cell;
    const i = Math.round((x - T.origin[0]) / cell), j = Math.round((z - T.origin[1]) / cell);
    if (i < 0 || j < 0 || i >= N || j >= N) return 0;
    const k = j * N + i;
    return this.covA[k] * Math.exp(-Math.max(t - this.covT[k], 0) / COVER_TAU);
  }

  // mark the nodes round (x, z) as covered by a lip of amount a at time t
  mark(x, z, a, t) {
    const T = this.terrain, N = T.n, cell = T.cell, covA = this.covA, covT = this.covT;
    const fi = (x - T.origin[0]) / cell, fj = (z - T.origin[1]) / cell;
    const ic = Math.round(fi), jc = Math.round(fj), R2 = (COVER_R + 0.5) ** 2;
    for (let j = jc - COVER_R; j <= jc + COVER_R; j++) for (let i = ic - COVER_R; i <= ic + COVER_R; i++) {
      if (i < 0 || j < 0 || i >= N || j >= N || (i - fi) ** 2 + (j - fj) ** 2 > R2) continue;
      const k = j * N + i;
      const cur = covA[k] * Math.exp(-Math.max(t - covT[k], 0) / COVER_TAU);
      if (a >= cur) { covA[k] = a; covT[k] = t; }
    }
  }

  // the window of the marks round the camera into surface.uLipCover
  writeCover(t, cx, cz) {
    const T = this.terrain, N = T.n, cell = T.cell, [x0, z0] = T.origin, W = COVER_W;
    const iw = Math.round((cx - x0) / cell) - W / 2, jw = Math.round((cz - z0) / cell) - W / 2;
    const d = this.coverData, covA = this.covA, covT = this.covT;
    let live = false;
    for (let v = 0; v < W; v++) {
      const j = jw + v;
      for (let u = 0; u < W; u++) {
        const i = iw + u, o = (v * W + u) * 4;
        let c = 0;
        // (the window's border stays 0: clamped lookups beyond it read no lip)
        if (u > 0 && v > 0 && u < W - 1 && v < W - 1 && i >= 0 && j >= 0 && i < N && j < N) {
          const k = j * N + i, age = t - covT[k];
          if (age < COVER_TAU * 6) c = covA[k] * Math.exp(-Math.max(age, 0) / COVER_TAU);
        }
        const b = Math.round(Math.min(c, 1) * 255);
        if (b) live = true;
        d[o] = b;
      }
    }
    this.coverLive = live;
    this.coverTex.needsUpdate = true;
    // texel (u, v) is centred on node (iw + u, jw + v)
    this.surface.uLipCoverRect.value.set(x0 + (iw - 0.5) * cell, z0 + (jw - 0.5) * cell, 1 / (W * cell), W);
  }

  // ---- CPU: the shore model's fields at a point (bilinear on the map grid) ----
  // Fills `o` with tau, dir, depth, the main train's amplitude a and breaking intensity of
  // crest n there (shoreWaves.js waves(), i = 0).
  sample(x, z, n, grp, o) {
    const T = this.terrain, N = T.n, cell = T.cell;
    const fx = Math.min(Math.max((x - T.origin[0]) / cell, 0), N - 1.001), fz = Math.min(Math.max((z - T.origin[1]) / cell, 0), N - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const k00 = j * N + i, k10 = k00 + 1, k01 = k00 + N, k11 = k01 + 1;
    const w00 = (1 - tx) * (1 - tz), w10 = tx * (1 - tz), w01 = (1 - tx) * tz, w11 = tx * tz;
    const bl = (f) => f[k00] * w00 + f[k10] * w10 + f[k01] * w01 + f[k11] * w11;
    const tr = T.shoreMap.travel;
    const bl4 = (c) => tr[k00 * 4 + c] * w00 + tr[k10 * 4 + c] * w10 + tr[k01 * 4 + c] * w01 + tr[k11 * 4 + c] * w11;
    const depth = -bl(T.heights), sdf = bl(T.coastDist), Sd = bl(T.shoreMap.shelter), b = bl(T.atlasB);
    o.tau = bl4(0);
    let dx = bl4(1), dz = bl4(2);
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    o.dx = dx; o.dz = dz; o.depth = depth;
    const tn = this.tn;
    o.nph = tn(x * 0.0042, z * 0.0042) * 9 + tn(x * 0.011 + 7, z * 0.011 + 7) * 2.5;
    const U = this.surface.uShoreWave.value, sd = this.surface.uSwellDir.value;
    const exposure = 0.25 + 0.75 * sstep(-0.3, 0.7, dx * sd.x + dz * sd.y);
    const env = (1 - sstep(70, 180, sdf)) * sstep(-0.9, 0.5, depth) * exposure;
    const rock = Math.max(-b, 0) * sstep(0.5, 2, Sd);
    const amax = Math.min(Math.max(depth, 0), Sd) * 0.42 + sstep(0.5, 2, Sd) * 0.14 + rock * 0.3 + 0.02;
    const gate = 1 - sstep(1.05, 1.4, depth / Math.max(Sd, 0.05));
    const a = Math.min(U.x * env * bl4(3) * grp, amax);
    const rel = a / Math.max(depth, 0.05);
    const early = tn(x * 0.03 + n * 7.3, z * 0.03 + n * 3.1);
    o.a = a;
    o.rock = rock;
    o.B = Math.max(sstep(early * 0.14 + 0.12, early * 0.2 + 0.3, rel) * gate, rock) * sstep(0.03, 0.2, a);
    // (none inside a rock patch, past its edge zone: there the patch's own water breaks on
    // the rocks, and a lip drawn over it from the analytic crest showed as a thin ribbon
    // lying straight across the patch's whitewater)
    if (this.exclude) for (const { center: [px, pz], size: [sx, sz] } of this.exclude) {
      const e = Math.min(sx / 2 - Math.abs(x - px), sz / 2 - Math.abs(z - pz));
      if (e > 6) o.B *= 1 - sstep(6, 11, e);
    }
    return o;
  }

  // ---- CPU: crests, lip states, slots ----
  update(t, dt, camera) {
    const t0 = performance.now();
    const S = this.surface, U = S.uShoreWave.value, T = this.terrain;
    this.geometry.setDrawRange(0, 0);
    this.visible = false;
    S.uLipOn.value = this.enabled && S.uWavesOn.value > 0.5 ? 1 : 0;
    if (!this.enabled || S.uWavesOn.value < 0.5 || U.x <= 0 || !T.visible) return;
    const N = T.n, cell = T.cell, [x0, z0] = T.origin, tr = T.shoreMap.travel, H = T.heights;
    const w = Math.sqrt(9.81 * TAU / U.y) * U.z;
    // (a new swell: the cached onsets are stale)
    const key = `${U.x},${U.y},${U.z},${S.uSwellDir.value.x},${S.uSwellDir.value.y}`;
    if (key !== this.key) { this.key = key; this.nodeM.fill(-(2 ** 30)); }
    const cx = camera.position.x, cz = camera.position.z, R = RANGE + 4;
    const i0 = Math.max(0, Math.floor((cx - R - x0) / cell)), i1 = Math.min(N - 1, Math.ceil((cx + R - x0) / cell));
    const j0 = Math.max(0, Math.floor((cz - R - z0) / cell)), j1 = Math.min(N - 1, Math.ceil((cz + R - z0) / cell));
    if (i1 - i0 < 2 || j1 - j0 < 2) return;
    const phi = this.phi, nph = this.nph, tn = this.tn, cyc = this.cyc;
    // the phase at the nodes (NaN outside the surf band: dry, deep or far from any coast)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * N + i, d = -H[k];
      const ddx = x0 + i * cell - cx, ddz = z0 + j * cell - cz;
      if (ddx * ddx + ddz * ddz > R * R) { phi[k] = NaN; cyc[k] = -1e9; continue; }
      if (d < -0.2 || d > 10 || T.coastDist[k] > 180 || !(tr[k * 4] > -5)) { phi[k] = NaN; cyc[k] = -1e9; continue; }
      if (Number.isNaN(nph[k])) { const x = x0 + i * cell, z = z0 + j * cell; nph[k] = tn(x * 0.0042, z * 0.0042) * 9 + tn(x * 0.011 + 7, z * 0.011 + 7) * 2.5; }
      phi[k] = w * (tr[k * 4] + t) + nph[k];
      cyc[k] = Math.floor(phi[k] / TAU);
    }
    const tA = performance.now();
    // the crossing of a crest (phi = 2 pi m) on each grid edge, at most one per edge (the
    // phase changes by well under pi across a cell). Edge ids: 2k horizontal (k, k + 1),
    // 2k + 1 vertical (k, k + N).
    const ex = [], ez = [], em = [];   // crossing point and crest number per segment end
    const segA = [], segB = [], segM = [];
    const edgeSeg = this.edgeSeg, edgeSeg2 = this.edgeSeg2, touched = [];
    const edgeCross = (ka, kb) => {
      const pa = phi[ka], pb = phi[kb];
      const lo = Math.min(pa, pb), hi = Math.max(pa, pb);
      const m = Math.ceil(lo / TAU);
      if (m * TAU > hi || hi - lo > 3) return null;
      return { m, f: (m * TAU - pa) / (pb - pa) };
    };
    const pts = new Map();   // edge id -> point index
    const pointOf = (e, ka, kb, c) => {
      let p = pts.get(e);
      if (p !== undefined) return p;
      const ia = ka % N, ja = (ka - ia) / N, ib = kb % N, jb = (kb - ib) / N;
      p = ex.length;
      ex.push(x0 + (ia + (ib - ia) * c.f) * cell); ez.push(z0 + (ja + (jb - ja) * c.f) * cell); em.push(c.m);
      pts.set(e, p);
      return p;
    };
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const k = j * N + i;
      // (most cells hold no crest: the four corners in the same wave cycle)
      const c0 = cyc[k];
      if (c0 === cyc[k + 1] && c0 === cyc[k + N] && c0 === cyc[k + N + 1]) continue;
      if (Number.isNaN(phi[k]) || Number.isNaN(phi[k + 1]) || Number.isNaN(phi[k + N]) || Number.isNaN(phi[k + N + 1])) continue;
      // edges: bottom (k, k+1), right (k+1, k+1+N), top (k+N, k+N+1), left (k, k+N)
      const E = [[2 * k, k, k + 1], [2 * (k + 1) + 1, k + 1, k + 1 + N], [2 * (k + N), k + N, k + N + 1], [2 * k + 1, k, k + N]];
      const hits = [];
      for (const [e, ka, kb] of E) { const c = edgeCross(ka, kb); if (c) hits.push([e, ka, kb, c]); }
      if (hits.length !== 2 && hits.length !== 4) continue;
      const pairs = hits.length === 2 ? [[0, 1]] : [[0, 1], [2, 3]];
      for (const [u, v] of pairs) {
        if (hits[u][3].m !== hits[v][3].m) continue;
        const pa = pointOf(hits[u][0], hits[u][1], hits[u][2], hits[u][3]), pb = pointOf(hits[v][0], hits[v][1], hits[v][2], hits[v][3]);
        const s = segA.length;
        segA.push(pa); segB.push(pb); segM.push(hits[u][3].m);
        for (const e of [hits[u][0], hits[v][0]]) {
          if (edgeSeg[e] < 0) { edgeSeg[e] = s; touched.push(e); } else edgeSeg2[e] = s;
        }
      }
    }
    // chain the segments into polylines through their shared edges
    const ptEdge = new Int32Array(ex.length);
    for (const [e, p] of pts) ptEdge[p] = e;
    const used = new Uint8Array(segA.length);
    const other = (e, s) => (edgeSeg[e] === s ? edgeSeg2[e] : edgeSeg[e]);
    const lines = [];
    const walk = (s0, at0) => {
      const out = [];
      let cur = s0, at = at0;
      for (;;) {
        const nx = other(ptEdge[at], cur);
        if (nx < 0 || used[nx]) break;
        used[nx] = 1;
        at = segA[nx] === at ? segB[nx] : segA[nx];
        out.push(at);
        cur = nx;
      }
      return out;
    };
    for (let s0 = 0; s0 < segA.length; s0++) {
      if (used[s0]) continue;
      used[s0] = 1;
      const back = walk(s0, segA[s0]), fwd = walk(s0, segB[s0]);
      const line = back.reverse().concat([segA[s0], segB[s0]], fwd);
      if (line.length >= 3) lines.push({ p: line, m: segM[s0] });
    }
    for (const e of touched) { edgeSeg[e] = -1; edgeSeg2[e] = -1; }

    const tB = performance.now();
    // resample and evaluate the lips
    const o = { }, o2 = {};
    const data = this.data;
    let slot = 0, points = 0;
    const Tpre = 0.55, Tcol = 1.5;
    const hs = U.x / 0.68, L0 = U.y;
    const grpAt = (x, z) => tn(x * 0.004 + t * 0.021, z * 0.004 - t * 0.017) * 0.8 + 0.35;
    const lands = [];
    this.debugRecs = [];   // (lips.debug = true: the crest points and their states, for inspection)
    // When crest m began to break on the ray through node k (absolute time; +Infinity: not
    // within reach ahead, -Infinity: long before it got here). Following the ray seaward
    // (against the propagation) to where its breaking intensity was still under 0.5, or
    // shoreward to where it will reach 0.5; crest m passes a point at
    // (2 pi m - nph) / w - tau. A property of the crest and the node alone (the sets' slow
    // drift frozen when first asked), so it is cached per node until the next crest.
    const nodeM = this.nodeM, nodeT = this.nodeT, nodeSlope = this.nodeSlope;
    const onsetAt = (k, m) => {
      if (nodeM[k] === m) return nodeT[k];
      const i = k % N, j = (k - i) / N, x = x0 + i * cell, z = z0 + j * cell;
      const grp = grpAt(x, z);
      const st = this.sample(x, z, m, grp, o);
      let res = Infinity;
      const crossT = (q) => (m * TAU - q.nph) / w - q.tau;
      if (st.a > 0.1) {
        const tc = crossT(st), dx = st.dx, dz = st.dz, step = 1.5;
        let px = x, pz = z, pB = st.B, pTau = st.tau, pNph = st.nph;
        const seaward = st.B >= ONSET;
        res = seaward ? -Infinity : Infinity;
        for (let it = 0; it < (seaward ? 14 : 8); it++) {
          const qx = seaward ? px - dx * step : px + dx * step, qz = seaward ? pz - dz * step : pz + dz * step;
          const q = this.sample(qx, qz, m, grp, o2);
          if (seaward ? q.B < ONSET : q.B >= ONSET) {
            const f = (pB - ONSET) / (pB - q.B);
            res = (m * TAU - (pNph + (q.nph - pNph) * f)) / w - (pTau + (q.tau - pTau) * f);
            break;
          }
          // (the depth stop applies shoreward only)
          if (seaward ? tc - crossT(q) > 3.2 : (crossT(q) - tc > 2.2 || q.depth < 0.05)) break;
          px = qx; pz = qz; pB = q.B; pTau = q.tau; pNph = q.nph;
        }
      }
      if (Number.isNaN(nodeSlope[k])) {
        // the bed slope along the ray, for the Iribarren number
        const d1 = -T.heightAt(x - st.dx * 4, z - st.dz * 4), d2 = -T.heightAt(x + st.dx * 4, z + st.dz * 4);
        nodeSlope[k] = Math.max((d1 - d2) / 8, 0);
      }
      nodeM[k] = m;
      nodeT[k] = res;
      return res;
    };
    // the age of the lip of crest m at (x, z) (s since its onset), null where there is none
    const pointAge = (x, z, m, r) => {
      const fx = (x - x0) / cell, fz = (z - z0) / cell;
      const i = Math.min(Math.max(Math.floor(fx), 0), N - 2), j = Math.min(Math.max(Math.floor(fz), 0), N - 2), tx = fx - i, tz = fz - j;
      const k = j * N + i;
      const a = onsetAt(k, m), b = onsetAt(k + 1, m), c = onsetAt(k + N, m), d = onsetAt(k + N + 1, m);
      if (!Number.isFinite(a + b + c + d)) return null;
      r.slope = (nodeSlope[k] * (1 - tx) + nodeSlope[k + 1] * tx) * (1 - tz) + (nodeSlope[k + N] * (1 - tx) + nodeSlope[k + N + 1] * tx) * tz;
      return t - ((a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz);
    };
    const put = (k, v) => {
      const b = k * 4;
      data[b] = v[0]; data[b + 1] = v[1]; data[b + 2] = v[2]; data[b + 3] = v[3];
      data[(NMAX + k) * 4] = v[4]; data[(NMAX + k) * 4 + 1] = v[5]; data[(NMAX + k) * 4 + 2] = v[6]; data[(NMAX + k) * 4 + 3] = v[7];
      data[(2 * NMAX + k) * 4] = v[8]; data[(2 * NMAX + k) * 4 + 1] = v[9]; data[(2 * NMAX + k) * 4 + 2] = v[10]; data[(2 * NMAX + k) * 4 + 3] = v[11];
    };
    for (const { p, m } of lines) {
      // resample at DS
      const L = [0];
      for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(ex[p[i]] - ex[p[i - 1]], ez[p[i]] - ez[p[i - 1]]));
      const total = L[L.length - 1];
      if (total < 4) continue;
      const nS = Math.floor(total / DS) + 1;
      const off = (total - (nS - 1) * DS) / 2;
      const rec = [];
      let seg = 1;
      for (let q = 0; q < nS; q++) {
        const s = off + q * DS;
        while (seg < p.length - 1 && L[seg] < s) seg++;
        const f = (s - L[seg - 1]) / Math.max(L[seg] - L[seg - 1], 1e-6);
        const x = ex[p[seg - 1]] + (ex[p[seg]] - ex[p[seg - 1]]) * f, z = ez[p[seg - 1]] + (ez[p[seg]] - ez[p[seg - 1]]) * f;
        const dc = Math.hypot(x - cx, z - cz);
        const lod = 1 - sstep(FADE0, RANGE, dc);
        rec.push({ x, z, s, lod, amt: 0, age: null });
      }
      // lip states
      for (const r of rec) {
        if (r.lod <= 0) continue;
        r.age = pointAge(r.x, r.z, m, r);
        if (r.age === null || r.age < -Tpre - 0.05 || r.age > 3.2) { r.age = null; continue; }
        const st = this.sample(r.x, r.z, m, grpAt(r.x, r.z), o);
        r.st = { dx: st.dx, dz: st.dz, a: st.a, depth: st.depth, rock: st.rock };
      }
      for (const r of rec) {
        if (!r.st || r.age === null) continue;
        const Hb = Math.min(Math.max(1.8 * r.st.a, 0.15), 4);
        const Tthrow = 1.0 * Math.sqrt(2 * Hb / 9.81);
        const age = r.age;
        const g = sstep(-Tpre, 0.15 * Tthrow, age);
        const s = Math.min(Math.max(age / Tthrow, 0), 1);
        const c = Math.min(Math.max((age - Tthrow) / Tcol, 0), 1);
        // Iribarren number from the bed slope: plunging (1) or spilling (0)
        const xi = r.slope / Math.sqrt(Math.max(hs, 0.05) / L0);
        const plunge = Math.max(sstep(0.3, 0.8, xi), Math.min(r.st.rock * 2, 1));
        r.amt = g * (1 - sstep(0.35, 1, c)) * r.lod;
        r.v = [Hb, g, s, c, plunge, Tthrow];
        // spray torn off the tip as it is thrown (a small burst at the crest, mid-throw)
        if (age >= Tthrow * 0.45 && age - dt < Tthrow * 0.45 && r.amt > 0.3 && plunge > 0.3 && this.onLand) {
          const key = `s${Math.floor(r.x / 6)},${Math.floor(r.z / 6)},${m}`;
          if (!this.fired.has(key)) { this.fired.set(key, t); lands.push([r.x + r.st.dx * Hb * 0.4, r.st.a * 1.3, r.z + r.st.dz * Hb * 0.4, r.st.dx, r.st.dz, r.st.a * 0.35]); }
        }
        // the lip lands: a burst of whitewater where it hits the trough ahead
        if (age >= Tthrow * 0.97 && age - dt < Tthrow * 0.97 && r.amt > 0.2 && this.onLand) {
          const throwL = Hb * (0.4 + 0.6 * plunge);
          const lx = r.x + r.st.dx * throwL, lz = r.z + r.st.dz * throwL;
          const key = `${Math.floor(lx / 4.5)},${Math.floor(lz / 4.5)},${m}`;
          if (!this.fired.has(key)) { this.fired.set(key, t); lands.push([lx, 0.15 + r.st.a * 0.8, lz, r.st.dx, r.st.dz, r.st.a * (0.5 + 0.5 * plunge)]); }
        }
      }
      // smooth the states along the crest (~3 m): no steps where a section's lip begins
      {
        const n = rec.length, K5 = [1, 2, 3, 2, 1];
        const A = new Float32Array(n), V = new Float32Array(n * 5), has = new Uint8Array(n);
        for (let q = 0; q < n; q++) { A[q] = rec[q].amt; if (rec[q].v) { has[q] = 1; for (let c = 0; c < 5; c++) V[q * 5 + c] = rec[q].v[c]; } }
        const A2 = new Float32Array(n), V2 = new Float32Array(n * 5), h2 = new Uint8Array(n);
        for (let pass = 0; pass < 2; pass++) {
          for (let q = 0; q < n; q++) {
            let wa = 0, sa = 0, wv = 0, s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
            for (let d = -2; d <= 2; d++) {
              const j = q + d;
              if (j < 0 || j >= n) continue;
              const kw = K5[d + 2];
              wa += kw; sa += kw * A[j];
              if (has[j]) { wv += kw; const o5 = j * 5; s0 += kw * V[o5]; s1 += kw * V[o5 + 1]; s2 += kw * V[o5 + 2]; s3 += kw * V[o5 + 3]; s4 += kw * V[o5 + 4]; }
            }
            A2[q] = sa / wa;
            h2[q] = wv > 0 ? 1 : 0;
            if (wv > 0) { const o5 = q * 5; V2[o5] = s0 / wv; V2[o5 + 1] = s1 / wv; V2[o5 + 2] = s2 / wv; V2[o5 + 3] = s3 / wv; V2[o5 + 4] = s4 / wv; }
          }
          A.set(A2); V.set(V2); has.set(h2);
        }
        for (let q = 0; q < n; q++) { rec[q].amt = A[q]; if (has[q]) rec[q].v = [V[q * 5], V[q * 5 + 1], V[q * 5 + 2], V[q * 5 + 3], V[q * 5 + 4], 1]; }
      }
      if (this.debug) this.debugRecs.push({ m, pts: rec.map((r) => [r.x, r.z, r.st ? r.st.a : -1, r.age === null ? null : r.age, r.amt]) });
      // taper towards a polyline's ends (where it leaves the window or the surf band)
      for (let q = 0; q < rec.length; q++) rec[q].amt *= sstep(0, 3, Math.min(rec[q].s - rec[0].s, rec[rec.length - 1].s - rec[q].s));
      // (where the lip is drawn: the surface's whitewater and the surf bursts give way to it)
      for (const r of rec) if (r.amt > 0.02) this.mark(r.x, r.z, Math.min(r.amt, 1), t);
      // runs of active points, each with an idle point (amt 0) at either end, then a gap
      // slot (a copy of the last): the quads to and from it have no area
      let q = 0;
      while (q < rec.length) {
        while (q < rec.length && !(rec[q].amt > 1e-3)) q++;
        if (q >= rec.length) break;
        const start = Math.max(q - 1, 0);
        while (q < rec.length && rec[q].amt > 1e-3) q++;
        const end = Math.min(q, rec.length - 1);
        if (slot + (end - start + 2) >= NMAX) break;
        let last = null;
        for (let k = start; k <= end; k++) {
          const r = rec[k];
          const amt = k === start || k === end ? 0 : r.amt;
          const st = r.st || rec[Math.min(Math.max(k, start + 1), end - 1)].st || { dx: 0, dz: -1, depth: 2 };
          const v = r.v || [1, 0, 0, 0, 0, 1];
          last = [r.x, r.z, st.dx, st.dz, v[0], v[1], v[2], v[3], v[4], amt, r.s, st.depth];
          put(slot++, last);
          points++;
        }
        put(slot++, last);
      }
    }
    // forget old landings
    if (this.fired.size > 2000) for (const [k, tf] of this.fired) if (t - tf > 6) this.fired.delete(k);
    for (const l of lands) this.onLand(...l);
    this.writeCover(t, cx, cz);
    if (slot > 1) {
      this.dataTex.needsUpdate = true;
      this.geometry.setDrawRange(0, (slot - 1) * (K - 1) * 6);
      this.visible = true;
    }
    this.stats = { points, slots: slot, lines: lines.length, ms: performance.now() - t0, msPhase: tA - t0, msCrest: tB - tA };
  }

  // ---- GPU ---- (surf/lipMaterial.js)
  static material(o) { return lipMaterial(o); }
}
