import * as THREE from 'three/webgpu';
import { Fn, If, float, ivec2, vec2, vec3, vec4, uniform, clamp, cos, dot, exp, floor, length, max, min, mix, normalize, pow, select, sin, smoothstep, sqrt, step, screenCoordinate } from 'three/tsl';
import { Grid } from '../core/grid.js';
import { G } from '../core/tsl.js';
import { shoreNodes } from './shoreField.js';
import { NWAVES, swellSpectrum } from './swellSpectrum.js';
import { turbulence } from './surfNoise.js';

// Surf near the beach from a nonlinear shallow-water simulation. Swell is generated at
// the offshore edge and everything after that comes out of the equations: waves slow
// down and bunch up as the water shoals (Green's law), crests overtake troughs and
// steepen into bores, the bores run up the beach and drain back, and the sand stays
// wet for a while after.
//
// Scheme: staggered grid (depth at cell centres, velocities on cell faces), as in
// Chentanez & Müller 2010. Each step
//   1. velocity: semi-Lagrangian advection (u·∇u), pressure gradient -g∇η, Manning
//      bottom friction, and an eddy viscosity in breaking regions;
//   2. depth: upwind flux divergence, with outflow limited so no cell goes negative
//      (mass is conserved exactly, so set-up and run-up are honest).
// Breaking. The shallow-water equations have no dispersion, so every wave steepens into
// a grid-scale front long before a real one would break; a front-steepness test alone
// (Kennedy et al. 2000: ∂η/∂t > 0.25-0.65 √(g d)) then fires several metres too deep.
// As in the hybrid Boussinesq/shallow-water models (Tonelli & Petti 2009; Kazolea et al.
// 2014) a wave breaks where it is both steep (∂η/∂t > uBreak √(g d)) and high for the
// depth: H/d above the breaker index (McCowan 1894: 0.78), with H the local wave height
// from a running envelope of the surface (env below; it reads a passing wave ~10 % low,
// so it switches on over 0.64-0.76 of it).
// There an eddy viscosity ν = δ² d ∂η/∂t (Kennedy et al.) dissipates the bore's energy
// and whitewater is produced in proportion to ∂η/∂t. Foam is carried by the flow; dense
// froth collapses within a couple of seconds and leaves a thin film that lingers, so
// breaker lines, bores and foam trails all come out of the simulation.
//
// Offshore boundary: a relaxation zone (Mayer et al. 1998; Jacobsen et al. 2012) blends
// both the surface height and the velocity toward the linear swell (see swellSpectrum);
// it makes the waves and also absorbs what the beach reflects. The other edges are walls.
//
// The passes run on the Grid helper (gpgpu.js): compute on WebGPU, fragment passes on
// the WebGL 2 fallback. Cell (x, y) is world (rect.x + (x + 0.5) dx, rect.y + (y + 0.5) dx);
// the +y (+z) edge faces open water.
//
// state  r: water depth d (m)  g: wetness  b: foam  a: surface height η = ground + d
// vel    r: u on the +x face  g: w on the +z face (m/s)  b: breaking intensity  a: η at the previous step
// env    r: running crest height  g: running trough height  b: mean surface (set-up), all η
//        (m), the crest and trough relaxing to the mean over two periods; a: roller energy E_r/ρ
// packed (what the surface samples): state | (u, w, breaking intensity, roller energy)

const ZONE = 44;      // width of the relaxation zone (cells)
const DRY = 0.004;    // thinnest water a face passes (m)
const D_REF = 0.1;    // reference roller dissipation for foam (m³/s³ = W/m² per unit density; ~100 W/m²)

export class Surf {
  // rect: [minX, minZ, size]; the +z edge faces open water.
  // boundDepth: still-water depth of the offshore relaxation zone (m), for the bound wave.
  constructor(renderer, surface, { rect = [-192, -318, 384], n = 384, boundDepth = 30 } = {}) {
    this.renderer = renderer;
    this.surface = surface;
    this.n = n;
    this.step = 1 / 60;
    this.rect = new THREE.Vector4(rect[0], rect[1], rect[2], rect[2]);
    this.swellParams = { hs: 1.25, tp: 10, meanDeg: 6 };   // at the offshore edge, uSwell = 1
    this.waves = swellSpectrum(this.swellParams);
    this.time = 0;
    this.acc = 0;
    const grid = this.grid = new Grid(renderer, n, n);
    const N = n, DX = rect[2] / n, DT = this.step;
    const u = this.u = {
      time: uniform(0),
      swell: uniform(1),
      manning: uniform(0.025),   // Manning's n for sand (0.02-0.03)
      brk: uniform(0.25),        // steep front: ∂η/∂t > brk √(g d)
      gamma: uniform(0.78),      // breaker index: H/d at which waves break
      foamLife: uniform(14),
      foamRate: uniform(2.0),    // foam per s at the reference roller dissipation D_REF
      // test hooks (harness/physics): 0 switches the offshore relaxation zone off (a closed
      // basin); hump (x, z, radius, height) starts the water with a Gaussian mound
      relax: uniform(1),
      boundOn: uniform(1),       // 0 leaves the bound long wave out (comparison runs)
      beta: uniform(0.1),        // roller dissipation coefficient (front slope sin β; Deigaard 1989, Nairn et al. 1990: ~0.1)
      hump: uniform(new THREE.Vector4(0, 0, 1, 0)),
    };
    const { terrainAt } = shoreNodes(surface);
    const f = this.f = { state: [grid.field(), grid.field()], vel: [grid.field(), grid.field()], env: [grid.field(), grid.field()] };
    // how much of a cell is breaking: steep front and H/d past the breaker index
    // (etaT: ∂η/∂t, d: depth, eta: surface, e: env; H/d with d the depth under the mean surface)
    const breaking = (etaT, d, eta, e) => {
      const H = e.r.sub(e.g), dm = max(e.b.sub(eta.sub(d)), 0.05);
      return smoothstep(u.brk, u.brk.mul(2.0), etaT.div(sqrt(max(d, 0.05).mul(G))))
        .mul(smoothstep(u.gamma.mul(0.82), u.gamma.mul(0.98), H.div(dm)));
    };

    const clampI = (v) => clamp(v, 0, N - 1);
    const worldAt = (c) => vec2(rect[0], rect[1]).add(c.mul(DX));   // c in cell units
    // The bound long wave under the wave groups (Longuet-Higgins & Stewart 1962, 1964): the
    // groups' radiation stress S_xx' = (2n - 1/2) E' depresses the mean surface under high
    // waves, η_b = -S_xx' / (ρ (g d - c_g²)), with E' the fluctuating part of ½ρg|A|², the
    // squared complex envelope of the swell; it travels with the groups (u_b = c_g η_b / d).
    // Released at the break point it becomes free infragravity energy (surf beat), which
    // drives much of the run-up on gentle beaches. Coefficients at the zone's depth.
    const bound = (() => {
      const d0 = boundDepth, tp = this.swellParams.tp;
      const w = 2 * Math.PI / tp;
      let k = (w * w) / G;
      for (let i = 0; i < 60; i++) k = (w * w) / (G * Math.tanh(k * d0));
      const n = 0.5 * (1 + (2 * k * d0) / Math.sinh(2 * k * d0)), cg = (n * w) / k;
      const md = this.swellParams.meanDeg * Math.PI / 180;
      return { gain: -(G * (2 * n - 0.5)) / (2 * (G * d0 - cg * cg)), vel: cg / d0, dir: [Math.sin(md), -Math.cos(md)] };
    })();
    this.bound = bound;
    const sumA2 = this.waves.reduce((acc, w) => acc + w.a * w.a, 0);
    // The incoming swell as linear long waves in the local depth: (η, u, w), plus the bound
    // long wave of its groups.
    const swellAt = (c, depth) => {
      const xz = worldAt(c).toVar();
      const h = max(depth, 1.0);
      const cel = sqrt(h.mul(G)).toVar();
      let s = vec3(0.0), C = float(0), S = float(0);
      for (const w of this.waves) {
        const dx = Math.sin(w.dir), dz = -Math.cos(w.dir);
        const omega = 2 * Math.PI / w.t;
        const k = float(omega).div(cel);
        const ph = k.mul(dot(xz, vec2(dx, dz))).sub(u.time.mul(omega)).add(w.phase).toVar();
        const eta = sin(ph).mul(w.a);
        C = C.add(cos(ph).mul(w.a));
        S = S.add(eta);
        s = s.add(vec3(eta, eta.mul(cel).div(h).mul(dx), eta.mul(cel).div(h).mul(dz)));
      }
      s = s.mul(u.swell);
      const etaB = C.mul(C).add(S.mul(S)).sub(sumA2).mul(bound.gain).mul(u.swell.mul(u.swell)).mul(u.boundOn);
      s = s.add(vec3(etaB, etaB.mul(bound.vel * bound.dir[0]), etaB.mul(bound.vel * bound.dir[1])));
      // ramp up from still water so the start does not launch a solitary wave
      return s.mul(smoothstep(0.0, 8.0, u.time));
    };
    // Relaxation weight: 1 at the offshore edge, 0 at the inner edge of the zone.
    const relaxWeight = (c) => {
      const x = clamp(c.y.sub(N - ZONE).div(ZONE), 0.0, 1.0);
      return exp(pow(x, 3.5)).sub(1.0).div(Math.E - 1.0).mul(u.relax);
    };

    // One step's passes, reading set k and writing set 1 - k.
    const makeStep = (k) => {
      const S0 = f.state[k], V0 = f.vel[k], S1 = f.state[1 - k], V1 = f.vel[1 - k], E0 = f.env[k], E1 = f.env[1 - k];
      const envAt = (px, py) => grid.load(E0, clampI(px), clampI(py));

      // ---- pass 1: new face velocities from the current state
      const velPass = grid.pass(V1, (x, y) => {
        const stateAt = (px, py) => grid.load(S0, clampI(px), clampI(py));
        const velAt = (px, py) => grid.load(V0, clampI(px), clampI(py));
        // face velocities, zero outside the domain (walls)
        const uFace = (px, py) => select(px.lessThan(0).or(px.greaterThanEqual(N - 1)).or(py.lessThan(0)).or(py.greaterThanEqual(N)), 0.0, velAt(px, py).r);
        const wFace = (px, py) => select(py.lessThan(0).or(py.greaterThanEqual(N - 1)).or(px.lessThan(0)).or(px.greaterThanEqual(N)), 0.0, velAt(px, py).g);
        // bilinear samples of the staggered components at a point in cell units
        const bil = (face, c, off) => {
          const g = c.sub(off).toVar();
          const fl = floor(g);
          const i = ivec2(fl).toVar(), fr = g.sub(fl).toVar();
          return mix(mix(face(i.x, i.y), face(i.x.add(1), i.y), fr.x), mix(face(i.x, i.y.add(1)), face(i.x.add(1), i.y.add(1)), fr.x), fr.y);
        };
        // Kennedy et al. breaking intensity at a cell (0..1) and its eddy viscosity (m²/s)
        const breakingAt = (px, py) => {
          const s = stateAt(px, py).toVar();
          const d = s.r;
          const etaT = s.a.sub(velAt(px, py).a).div(DT).toVar();
          const B = breaking(etaT, d, s.a, envAt(px, py));
          const nu = B.mul(1.44).mul(d).mul(max(etaT, 0.0));   // δ = 1.2 m
          return select(d.lessThan(0.05), vec2(0.0), vec2(B, min(nu, 0.2 * DX * DX / DT)));
        };

        const s = stateAt(x, y).toVar();
        const sx = stateAt(x.add(1), y).toVar(), sz = stateAt(x, y.add(1)).toVar();
        const b = s.a.sub(s.r), bx = sx.a.sub(sx.r), bz = sz.a.sub(sz.r);
        const c0 = vec2(float(x), float(y));
        const bk = breakingAt(x, y).toVar();
        const bkx = breakingAt(x.add(1), y), bkz = breakingAt(x, y.add(1));

        // ---- u on the +x face, at (i + 1, j + 0.5)
        const fu = c0.add(vec2(1.0, 0.5)).toVar();
        const uOld = uFace(x, y).toVar();
        const wAvg = wFace(x, y).add(wFace(x, y.sub(1))).add(wFace(x.add(1), y)).add(wFace(x.add(1), y.sub(1))).mul(0.25).toVar();
        const uN = bil(uFace, fu.sub(vec2(uOld, wAvg).mul(DT / DX)), vec2(1.0, 0.5)).toVar();
        uN.subAssign(sx.a.sub(s.a).mul(DT * G / DX));
        const nuU = bk.y.add(bkx.y).mul(0.5);
        uN.addAssign(nuU.mul(DT / (DX * DX)).mul(uFace(x.add(1), y).add(uFace(x.sub(1), y)).add(uFace(x, y.add(1))).add(uFace(x, y.sub(1))).sub(uOld.mul(4.0))));
        // depth over the face: water can only pass where the surface stands above both grounds
        const hu = max(s.a, sx.a).sub(max(b, bx)).toVar();

        // ---- w on the +z face, at (i + 0.5, j + 1)
        const fw = c0.add(vec2(0.5, 1.0)).toVar();
        const wOld = wFace(x, y).toVar();
        const uAvg = uFace(x, y).add(uFace(x.sub(1), y)).add(uFace(x, y.add(1))).add(uFace(x.sub(1), y.add(1))).mul(0.25).toVar();
        const wN = bil(wFace, fw.sub(vec2(uAvg, wOld).mul(DT / DX)), vec2(0.5, 1.0)).toVar();
        wN.subAssign(sz.a.sub(s.a).mul(DT * G / DX));
        const nuW = bk.y.add(bkz.y).mul(0.5);
        wN.addAssign(nuW.mul(DT / (DX * DX)).mul(wFace(x.add(1), y).add(wFace(x.sub(1), y)).add(wFace(x, y.add(1))).add(wFace(x, y.sub(1))).sub(wOld.mul(4.0))));
        const hw = max(s.a, sz.a).sub(max(b, bz)).toVar();

        // Manning bottom friction, implicit so thin swash stays stable
        const gn2 = u.manning.mul(u.manning).mul(G);
        uN.divAssign(gn2.mul(DT).mul(length(vec2(uN, wAvg))).div(pow(max(hu, 0.02), 1.333)).add(1.0));
        wN.divAssign(gn2.mul(DT).mul(length(vec2(uAvg, wN))).div(pow(max(hw, 0.02), 1.333)).add(1.0));
        If(hu.lessThan(DRY), () => { uN.assign(0.0); });
        If(hw.lessThan(DRY), () => { wN.assign(0.0); });
        // keep the explicit step stable in the thinnest swash
        uN.assign(clamp(uN, -12.0, 12.0));
        wN.assign(clamp(wN, -12.0, 12.0));

        // offshore relaxation zone: blend toward the incoming swell
        const ru = relaxWeight(fu).toVar(), rw = relaxWeight(fw).toVar();
        If(ru.greaterThan(0.0), () => { uN.assign(mix(uN, swellAt(fu, b.add(bx).mul(-0.5)).y, ru)); });
        If(rw.greaterThan(0.0), () => { wN.assign(mix(wN, swellAt(fw, b.add(bz).mul(-0.5)).z, rw)); });

        If(x.greaterThanEqual(N - 1), () => { uN.assign(0.0); });
        If(y.greaterThanEqual(N - 1), () => { wN.assign(0.0); });
        return vec4(uN, wN, bk.x, s.a);
      });

      // ---- pass 2: new depth (and foam, wetness) from the new velocities
      const statePass = grid.pass(S1, (x, y) => {
        const stateAt = (px, py) => grid.load(S0, clampI(px), clampI(py));
        const velAt = (px, py) => grid.load(V1, clampI(px), clampI(py));
        const uFace = (px, py) => select(px.lessThan(0).or(px.greaterThanEqual(N - 1)).or(py.lessThan(0)).or(py.greaterThanEqual(N)), 0.0, velAt(px, py).r);
        const wFace = (px, py) => select(py.lessThan(0).or(py.greaterThanEqual(N - 1)).or(px.lessThan(0)).or(px.greaterThanEqual(N)), 0.0, velAt(px, py).g);
        // upwind fluxes on the four faces of a cell, outward positive: (+x, -x, +z, -z)
        const rawFlux = (px, py) => {
          const d = stateAt(px, py).r.toVar();
          const ue = uFace(px, py).toVar(), uw = uFace(px.sub(1), py).toVar();
          const wn = wFace(px, py).toVar(), ws = wFace(px, py.sub(1)).toVar();
          return vec4(
            select(ue.greaterThan(0.0), ue.mul(d), ue.mul(stateAt(px.add(1), py).r)),
            select(uw.lessThan(0.0), uw.negate().mul(d), uw.negate().mul(stateAt(px.sub(1), py).r)),
            select(wn.greaterThan(0.0), wn.mul(d), wn.mul(stateAt(px, py.add(1)).r)),
            select(ws.lessThan(0.0), ws.negate().mul(d), ws.negate().mul(stateAt(px, py.sub(1)).r)));
        };
        // fraction of its outflow a cell can deliver without going below zero depth
        const outScale = (px, py) => {
          const q = max(rawFlux(px, py), 0.0);
          const out = q.x.add(q.y).add(q.z).add(q.w).mul(DT / DX).toVar();
          const d = stateAt(px, py).r;
          return select(out.greaterThan(d), d.div(max(out, 1e-12)), 1.0);
        };

        const s = stateAt(x, y).toVar();
        const b = s.a.sub(s.r).toVar();
        const q = rawFlux(x, y).toVar();
        // outflow is scaled by this cell's limiter, inflow by the upwind neighbour's
        const sc = outScale(x, y);
        const nb = vec4(outScale(x.add(1), y), outScale(x.sub(1), y), outScale(x, y.add(1)), outScale(x, y.sub(1)));
        const lim = mix(nb, vec4(sc), step(0.0, q));
        const d = max(s.r.sub(dot(q.mul(lim), vec4(1.0)).mul(DT / DX)), 0.0).toVar();

        // offshore relaxation zone
        const c = vec2(float(x), float(y)).add(0.5).toVar();
        const r = relaxWeight(c).toVar();
        If(r.greaterThan(0.0), () => { d.assign(mix(d, max(swellAt(c, b.negate()).x.sub(b), 0.0), r)); });

        // foam: carried by the flow (semi-Lagrangian), made where the water breaks
        const vel = vec2(uFace(x, y).add(uFace(x.sub(1), y)).mul(0.5), wFace(x, y).add(wFace(x, y.sub(1))).mul(0.5));
        const g = c.sub(vel.mul(DT / DX)).sub(0.5).toVar();
        const fl = floor(g);
        const i = ivec2(fl).toVar(), fr = g.sub(fl).toVar();
        const foamAt = (px, py) => stateAt(px, py).b;
        const foam = mix(mix(foamAt(i.x, i.y), foamAt(i.x.add(1), i.y), fr.x), mix(foamAt(i.x, i.y.add(1)), foamAt(i.x.add(1), i.y.add(1)), fr.x), fr.y).toVar();
        // Whitewater is made where the surface roller dissipates energy (it is the roller's
        // turbulence that entrains the air): aeration in proportion to the roller's
        // dissipation rate D_r = 2 g β E_r / c (per unit density, W/m² / ρ), which covers
        // the bore face from the break point to the shore, as long as the roller lives.
        const Er = envAt(x, y).a;
        const Dr = Er.mul(u.beta.mul(2 * G)).div(sqrt(max(s.r, 0.05).mul(G)));
        // a breaking front churns the water unevenly, so it lays foam down in clumps; the
        // flow then shears the clumps out into streaks
        const clump = turbulence(vec3(worldAt(c).mul(0.3), u.time.mul(0.8)));
        foam.addAssign(u.foamRate.mul(DT).mul(Dr.div(D_REF)).mul(clump.mul(1.2).add(0.4)));
        // dense foam collapses quickly (bubbles coalesce and burst), a thin lacy film lingers
        foam.divAssign(float(1.0).div(u.foamLife).add(foam.mul(0.12)).mul(DT).add(1.0));
        // foam left on the sand soaks away quickly
        foam.mulAssign(mix(Math.exp(-DT * 1.5), 1.0, smoothstep(0.0, 0.03, d)));
        foam.assign(min(foam, 1.3).mul(r.oneMinus()));

        const wetness = max(s.g.mul(Math.exp(-DT / 25)), smoothstep(0.003, 0.03, d));
        return vec4(d, wetness, foam, b.add(d));
      });
      // ---- pass 3: the wave envelope: crest and trough held and relaxed toward the mean
      // over 20 s (two swell periods: between crests the held height has lost ~20 %, so
      // H is read within ~10 %), the mean over 30 s
      // a: the surface roller's energy E_r / ρ (m³/s²; Svendsen 1984, Nairn et al. 1990):
      //   ∂E_r/∂t + ∇·(c E_r) = D_w - D_r,  D_r = 2 g β E_r / c,
      // fed by the wave energy breaking removes, D_w, carried shoreward with the bore at
      // c = √(g d) along the flow, and dissipating into turbulence (and foam, above).
      // D_w is the bore's: a breaking front loses g c H³ / (4 d) per unit crest length
      // (the hydraulic jump; Battjes & Janssen 1978 per wave), spread over the front's
      // cells (breaking intensity B, ~2 cells wide). That is what the solver removes
      // there: the eddy viscosity ν = δ² d ∂η/∂t (velocity pass) plus the dissipation of
      // the shock-capturing flux at the front; the viscous term alone, ν d |∇u + ∇uᵀ|²/2,
      // is only a small part of it at this resolution.
      const envPass = grid.pass(E1, (x, y) => {
        const st = grid.load(S1, x, y).toVar();
        const eta = st.a;
        const e = grid.load(E0, x, y).toVar();
        const mean = mix(e.b, eta, DT / 30).toVar();
        const crest = max(eta, mix(e.r, mean, DT / 20));
        const trough = min(eta, mix(e.g, mean, DT / 20));
        // the breaking dissipation at this cell (as in the velocity pass)
        const V = (px, py) => grid.load(V1, clampI(px), clampI(py));
        const d = st.r.toVar();
        const etaT = eta.sub(grid.load(S0, x, y).a).div(DT);
        const H = max(crest.sub(trough), 0.0);
        const dm = max(mean.sub(eta.sub(d)), 0.05);
        const Dw = V(x, y).b.mul(G).mul(sqrt(dm.mul(G))).mul(H.mul(H).mul(H)).div(dm.mul(4.0 * 2 * DX)).mul(step(0.0, etaT));
        // roller carried with the bore: semi-Lagrangian at the wave speed, up the beach
        // (refraction turns the surf-zone crests parallel to the depth contours, so the
        // bores run up the slope of the ground; the flow itself swings seaward under the
        // troughs and would carry the roller out)
        const gb = (px, py) => { const q = grid.load(S1, clampI(px), clampI(py)); return q.a.sub(q.r); };
        const slope = vec2(gb(x.add(2), y).sub(gb(x.sub(2), y)), gb(x, y.add(2)).sub(gb(x, y.sub(2)))).toVar();
        const c = sqrt(max(d, 0.05).mul(G)).toVar();
        const dir = select(length(slope).greaterThan(1e-3), normalize(slope.add(vec2(1e-6, 0.0))), vec2(0.0));
        const g = vec2(float(x), float(y)).sub(dir.mul(c).mul(DT / DX)).toVar();
        const fl = floor(g);
        const i = ivec2(fl).toVar(), fr = g.sub(fl).toVar();
        const ea = (px, py) => grid.load(E0, clampI(px), clampI(py)).a;
        const Er = mix(mix(ea(i.x, i.y), ea(i.x.add(1), i.y), fr.x), mix(ea(i.x, i.y.add(1)), ea(i.x.add(1), i.y.add(1)), fr.x), fr.y).toVar();
        // source, then implicit decay; the roller collapses in the thin swash and is not
        // made in the relaxation zone
        Er.assign(Er.add(Dw.mul(DT)).div(u.beta.mul(2 * G * DT).div(c).add(1.0)));
        Er.mulAssign(smoothstep(0.02, 0.1, d).mul(relaxWeight(vec2(float(x), float(y)).add(0.5)).oneMinus()));
        return vec4(crest, trough, mean, Er);
      });
      return [velPass, statePass, envPass];
    };
    this.steps = [makeStep(0), makeStep(1)];
    this.cur = 0;

    // still water over the terrain, and no flow
    this.init = [0, 1].map((k) => [
      grid.pass(f.state[k], (x, y) => {
        const xz = worldAt(vec2(float(x), float(y)).add(0.5)).toVar();
        const bb = terrainAt(xz).x.toVar();
        const r2 = dot(xz.sub(u.hump.xy), xz.sub(u.hump.xy)).div(u.hump.z.mul(u.hump.z));
        const d = max(bb.negate().add(u.hump.w.mul(exp(r2.negate()))), 0.0);
        return vec4(d, step(0.01, d), 0.0, bb.add(d));
      }),
      grid.pass(f.vel[k], (x, y) => vec4(0.0, 0.0, 0.0, grid.load(f.state[k], x, y).a)),
      grid.pass(f.env[k], (x, y) => { const a = grid.load(f.state[k], x, y).a; return vec4(a, a, a, 0.0); }),
    ]);

    // What the surface samples: state | velocities side by side in one float texture
    // (2N x N), a fragment pass on both backends.
    this.packed = new THREE.RenderTarget(2 * N, N, {
      type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthBuffer: false, generateMipmaps: false,
    });
    this.pack = [0, 1].map((k) => {
      const quad = grid.quad(Fn(() => {
        const p = ivec2(screenCoordinate.xy).toVar();
        const left = p.x.lessThan(N);
        const q = max(p.x.sub(N), 0);
        // (velocities, breaking intensity, roller energy)
        return select(left, grid.load(f.state[k], min(p.x, N - 1), p.y), vec4(grid.load(f.vel[k], q, p.y).rgb, grid.load(f.env[k], q, p.y).a));
      })());
      return () => { renderer.setRenderTarget(this.packed); quad.render(renderer); };
    });

    surface.uSweRect.value.copy(this.rect);
    surface.uSweN.value = N;
  }

  set swell(v) { this.u.swell.value = v; }

  set enabled(on) {
    this.surface.uSweOn.value = on ? 1 : 0;
    if (on) this.reset();
  }
  get enabled() { return this.surface.uSweOn.value > 0.5; }

  // Start from still water and run ~25 s so the surf is already rolling in.
  reset(warmup = 1500) {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    this.cur = 0;
    this.grid.run(this.init[0]);
    this.time = 0;
    this.acc = 0;
    for (let i = 0; i < warmup; i++) this.simStep();
    this.publish();
    r.setRenderTarget(prev);
  }

  // One step (two passes; one GPU call, since the time uniform changes per step).
  simStep() {
    this.u.time.value = this.time;
    this.grid.run(this.steps[this.cur]);
    this.cur = 1 - this.cur;
    this.time += this.step;
  }

  publish() {
    this.pack[this.cur]();
    this.surface.uSwe.value = this.packed.texture;
    this.surface.uSweTime.value = this.time;
  }

  update(dt) {
    if (!this.enabled) return;
    const prev = this.renderer.getRenderTarget();
    this.acc += dt;
    let steps = 0;
    while (this.acc >= this.step && steps < 4) { this.acc -= this.step; this.simStep(); steps++; }
    if (steps === 4) this.acc = 0;
    if (steps) this.publish();
    this.renderer.setRenderTarget(prev);
  }

  // The packed state and velocities read back (Float32Array, 2N x N x 4, row y = cell y),
  // for the physics checks.
  async read() {
    const N = this.n;
    return this.renderer.readRenderTargetPixelsAsync(this.packed, 0, 0, 2 * N, N);
  }
}
