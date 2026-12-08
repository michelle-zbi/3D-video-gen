import * as THREE from 'three/webgpu';
import { Fn, If, texture, screenCoordinate, float, ivec2, vec2, vec4, floor, fract, log, max, min, mix, smoothstep } from 'three/tsl';
import { vnoise } from './shoreWaves.js';
import { ZONE, RockPatch } from './RockPatch.js';

// Local shallow-water patches round the surf rocks (the reef off the beach and the islet):
// what the big waves do when they reach a rock. The procedural shore waves (shoreWaves.js)
// pass straight through the scanned rocks; here, on a fine grid (0.4-0.5 m cells) round
// each rock, with the rock's real height (the scanned rock meshes rasterised into the
// bed, on top of the island's ground), the nonlinear shallow-water equations take over:
// a wave steepens and stands up against the rock face and partly reflects, green water
// pours over the top (overwash), drains off the sides and the back in cascades, and the
// churned water streams off downstream in a foam plume.
//
// Forcing: each patch is driven at its edges by the analytic shore waves: a relaxation
// zone (Mayer et al. 1998; Jacobsen et al. 2012) ~5 m wide along all four edges blends the
// surface and the flow toward them (u = c eta / (h + eta) along the fronts' direction, the
// shallow-water Riemann invariant of a progressive wave), which makes the waves come in and
// also absorbs what the rock reflects, so the patch's edge is invisible.
//
// Scheme: the solver of the 'solver' surf mode (Surf.js, after Chentanez & Müller 2010),
// staggered grid (depth at cell centres, velocities on faces), momentum-conserving
// advection of the velocities (Stelling & Duinmeijer 2003: a bore keeps its speed and
// height as it runs up a face; the semi-Lagrangian step lost momentum at every front),
// pressure gradient -g grad(eta), implicit Manning friction (rougher on
// the rock), wetting and drying (a face only passes water where the surface stands above
// both grounds), upwind fluxes with the outflow limited so no cell goes negative (mass is
// conserved exactly), and an eddy viscosity on breaking fronts (Kennedy et al. 2000:
// d eta/dt > 0.3 sqrt(g d)). Hydrostatic: the patch is less than a wavelength across, so
// the waves have no room to over-steepen before they reach the rock.
// Whitewater (foam, advected with the flow) is made where the water dissipates energy:
//   * breaking fronts (the eddy viscosity's bores), in proportion to d eta/dt;
//   * the work of the bottom stress over the rough rock, D_f = g n^2 |u|^3 / d^(1/3) per
//     unit density (Manning, with the boulders' macro-roughness): thin, fast water running
//     over and off the rock (overwash, cascades) is churned white;
//   * impact: water driven into a rising face, w_b = u . grad(b) (the vertical velocity the
//     bed forces on it), the slam that whitens the face.
// Dense froth collapses within seconds, a thin film lingers (as in Surf.js).
//
// WebGPU only (the fields are storage buffers, read directly by the water's surface shader,
// which spares it a texture binding); on the WebGL 2 fallback the shore waves stay as they are.
//
// Fields per patch (vec4 per cell):
//   state  r depth d (m)  g wetness 0..1  b foam  a surface eta = bed + d
//   vel    r u on the +x face  g w on the +z face (m/s)  b breaking/impact 0..1  a eta of the previous step
//   ana    the analytic shore waves at the cell centre: r eta, g u, b w (only in the edge zone)
//   bed    r bed height (m: ground or rock top)  g rock 0..1  b ground height (no rocks)  a near-rock weight 0..1
//   out    what the surface reads, two vec4 per cell: (d, wetness, foam, eta), (u, w, impact, near)


// The patches, and the surface's view of them. patches: { name: { center: [x, z] (m),
// size: [w, d] (m), dx: cell (m) } } (the demo's island: demo/scene/island.js).
export class RockPatches {
  constructor(renderer, surface, noiseNode, patches) {
    this.enabled = renderer.backend.isWebGPUBackend === true;
    this.renderer = renderer;
    // (the rocks' material reads their wetness from here: Rocks.js)
    if (this.enabled) RockPatches.current = this;
    // one float texture for both patches' published state (see RockPatch.row)
    const dims = Object.values(patches).map(({ size, dx }) => [Math.round(size[0] / dx), Math.round(size[1] / dx)]);
    this.atlas = new THREE.RenderTarget(Math.max(...dims.map(([nx]) => 2 * nx)), dims.reduce((s, [, ny]) => s + ny, 0), {
      type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false,
    });
    this.atlasTex = texture(this.atlas.texture);
    let row = 0;
    this.list = this.enabled ? Object.entries(patches).map(([name, cfg], k) => { const P = new RockPatch(renderer, surface, noiseNode, name, cfg, null, row); row += dims[k][1]; return P; }) : [];
    if (this.enabled) {
      const m = new THREE.NodeMaterial();
      m.fragmentNode = Fn(() => {
        const p = ivec2(screenCoordinate.xy).toVar();
        const c = vec4(0.0).toVar();
        for (const P of this.list) {
          If(p.y.greaterThanEqual(P.row).and(p.y.lessThan(P.row + P.ny)).and(p.x.lessThan(2 * P.nx)), () => {
            const y = p.y.sub(P.row), x = p.x.mod(P.nx), right = p.x.greaterThanEqual(P.nx);
            c.assign(P.out.element(y.mul(P.nx).add(x).mul(2).add(right.select(1, 0))));
          });
        }
        return c;
      })();
      m.depthTest = m.depthWrite = false;
      this.packQuad = new THREE.QuadMesh(m);
    }
    this.byName = Object.fromEntries(this.list.map((p) => [p.name, p]));
    this.frustum = new THREE.Frustum();
    this.m = new THREE.Matrix4();
    this.lastSteps = 0;
  }

  // Rasterise the rocks into the beds once the scans are in (terrain.rocks.loaded).
  setTerrain(terrain) {
    for (const p of this.list) p.buildBed(terrain);
  }

  // Each frame: step the patches whose rock is in view (and within ~400 m) up to shore
  // time t. on: the shore waves are showing.
  update(t, camera, on) {
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.m);
    let steps = 0;
    for (const p of this.list) {
      const vis = on && this.frustum.intersectsBox(p.box) && p.box.distanceToPoint(camera.position) < 400;
      steps += p.update(t, vis);
    }
    this.lastSteps = steps;
    if (steps && this.packQuad) {
      const prev = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(this.atlas);
      this.packQuad.render(this.renderer);
      this.renderer.setRenderTarget(prev);
    }
  }

  // The momentum-flux peaks into the rocks since the last call, read back from the GPU:
  // [{ key, pi, bx, by, q, x, z, eta, nx, nz, un, d }] (q > 0.5 only; key = pi * 1e6 + block).
  // Await it (the harness, deterministic) or let poll() hand over the last finished
  // readback a frame late. (Every patch's reduction is dispatched before any readback is
  // awaited, so they all see this frame's state; awaiting one before dispatching the next
  // ran the second against a later frame.)
  async impacts() {
    const run = this.list.map((P, pi) => [P, pi]).filter(([P]) => P.running);
    for (const [P] of run) P.reduce();
    const bufs = await Promise.all(run.map(([P]) => this.renderer.getArrayBufferAsync(P.blocks.value)));
    const out = [];
    run.forEach(([P, pi], r) => {
      const a = new Float32Array(bufs[r]);
      for (let b = 0; b < P.nbx * P.nby; b++) {
        const q = a[b * 8];
        if (!(q > 0.5)) continue;
        out.push({ key: pi * 1e6 + b, pi, bx: b % P.nbx, by: Math.floor(b / P.nbx), q, x: a[b * 8 + 1], z: a[b * 8 + 2], eta: a[b * 8 + 3], nx: a[b * 8 + 4], nz: a[b * 8 + 5], un: a[b * 8 + 6], d: a[b * 8 + 7] });
      }
    });
    return out;
  }

  // The last finished readback, or null when none has finished since the last call.
  poll() {
    if (!this.pending) {
      this.pending = this.impacts().then((e) => { this.ready_ = e; this.pending = null; });
    }
    const e = this.ready_ || null;
    this.ready_ = null;
    return e;
  }

  stats() {
    return { steps: this.lastSteps, patches: this.list.map((p) => ({ name: p.name, cells: p.nx * p.ny, dx: p.dx, on: p.u.on.value, tris: p.tris })) };
  }

  // The surface's lookup (inside an Fn): at world xz, from whichever patch covers it,
  //   eta (m), depth (m: the water over the bed, 0 on dry cells), foam, vel (m/s, x z), wet,
  //   dryT (s since the water last covered it, 0 under water, 1e3 away from a patch),
  //   impact, w: how much of the surface is
  //   the patch's (0 outside, near its edge or away from the rock), slope: grad eta (with
  //   slope: true, a smooth gradient from a 4 x 4 block of cells), wetF: the bilinear weight of
  //   the wet cells round the point (the waterline on the rock is where it crosses 1/2).
  sample(xz, { slope = false } = {}) {
    const r = {
      eta: float(0).toVar(), depth: float(1).toVar(), foam: float(0).toVar(), vel: vec2(0.0).toVar(),
      wet: float(0).toVar(), dryT: float(1e3).toVar(), impact: float(0).toVar(), w: float(0).toVar(), slope: vec2(0.0).toVar(), wetF: float(1).toVar(), near: float(0).toVar(),
    };
    for (const P of this.list) {
      const NX = P.nx, NY = P.ny, dx = P.dx;
      const c = xz.sub(P.originU).div(dx).toVar();
      If(P.u.on.greaterThan(0.5).and(c.x.greaterThan(2.0)).and(c.y.greaterThan(2.0)).and(c.x.lessThan(NX - 2)).and(c.y.lessThan(NY - 2)), () => {
        const g = c.sub(0.5).toVar();
        const i = ivec2(floor(g)).toVar(), f = fract(g).toVar();
        const st = (px, py) => this.atlasTex.load(ivec2(px, py.add(P.row)));
        const vl = (px, py) => this.atlasTex.load(ivec2(px.add(NX), py.add(P.row)));
        const s00 = st(i.x, i.y).toVar(), s10 = st(i.x.add(1), i.y).toVar(), s01 = st(i.x, i.y.add(1)).toVar(), s11 = st(i.x.add(1), i.y.add(1)).toVar();
        const v00 = vl(i.x, i.y).toVar(), v10 = vl(i.x.add(1), i.y).toVar(), v01 = vl(i.x, i.y.add(1)).toVar(), v11 = vl(i.x.add(1), i.y.add(1)).toVar();
        const s = mix(mix(s00, s10, f.x), mix(s01, s11, f.x), f.y).toVar();
        const v = mix(mix(v00, v10, f.x), mix(v01, v11, f.x), f.y).toVar();
        // the surface over dry cells is their bed: average eta over the wet corners only, so
        // the waterline on the rock is where the water thins out, not a ramp up its face
        // (each corner's weight eased in with its depth, not switched at 1 cm: a binary
        // wet/dry per cell drew the water's cut over a just-awash rock as 0.45 m squares,
        // seen through the water at a low sun as square patches on the stone)
        const wt = (q, a) => smoothstep(0.004, 0.03, q.r).mul(a);
        const w00 = wt(s00, f.x.oneMinus().mul(f.y.oneMinus())), w10 = wt(s10, f.x.mul(f.y.oneMinus())), w01 = wt(s01, f.x.oneMinus().mul(f.y)), w11 = wt(s11, f.x.mul(f.y));
        const ws = w00.add(w10).add(w01).add(w11).toVar();
        const etaW = s00.a.mul(w00).add(s10.a.mul(w10)).add(s01.a.mul(w01)).add(s11.a.mul(w11)).div(max(ws, 1e-5));
        r.eta.assign(ws.greaterThan(1e-4).select(etaW, s.a));
        r.wetF.assign(ws);
        r.near.assign(v.w);
        r.depth.assign(s.r);
        r.wet.assign(s.g);
        // seconds since the water last covered it (the wetness decays with an 8 s e-fold
        // once the water has gone: RockPatch.js): 0 under water
        r.dryT.assign(s.r.greaterThan(0.003).select(0.0, log(max(s.g, 1e-4)).mul(-8.0)));
        r.foam.assign(s.b);
        r.vel.assign(v.xy);
        r.impact.assign(v.z);
        const e = min(min(c.x, float(NX).sub(c.x)), min(c.y, float(NY).sub(c.y))).mul(dx);
        // (over a ragged band ~13 m wide, so where the patch's foam and the shore waves' differ
        // there is no straight seam along the patch's edge)
        const jit = vnoise(xz.mul(0.09)).mul(0.6).add(vnoise(xz.mul(0.31).add(3.7)).mul(0.4)).sub(0.5).mul(11.0);
        r.w.assign(smoothstep(ZONE * 0.7, ZONE * 3.2, e.add(jit)));
        if (slope) {
          // grad eta: central differences at the four corners, bilinear between them (wet
          // neighbours only, so a dry rock's top doesn't tilt the water beside it)
          const etaAt = (px, py) => st(px, py).toVar();
          const gradAt = (px, py, s0) => {
            const xm = etaAt(px.sub(1), py), xp = etaAt(px.add(1), py), zm = etaAt(px, py.sub(1)), zp = etaAt(px, py.add(1));
            const pick = (q) => q.r.greaterThan(0.01).select(q.a, s0.a);
            return vec2(pick(xp).sub(pick(xm)), pick(zp).sub(pick(zm))).mul(0.5 / dx);
          };
          const g00 = gradAt(i.x, i.y, s00), g10 = gradAt(i.x.add(1), i.y, s10), g01 = gradAt(i.x, i.y.add(1), s01), g11 = gradAt(i.x.add(1), i.y.add(1), s11);
          r.slope.assign(mix(mix(g00, g10, f.x), mix(g01, g11, f.x), f.y));
        }
      });
    }
    return r;
  }
}
