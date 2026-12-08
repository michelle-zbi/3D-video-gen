// One rock patch: a shallow-water simulation round a rock in the surf (see RockPatches.js).
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, instanceIndex, float, int, ivec2, vec2, vec4, uniform, instancedArray, abs, clamp, dot, exp, floor, length, max, min, mix, pow, select, smoothstep, sqrt, step } from 'three/tsl';
import { Grid } from '../core/grid.js';
import { shoreWaveNodes } from './shoreWaves.js';

const G = 9.81;
export const ZONE = 5;         // relaxation zone width (m)
const DRY = 0.004;      // thinnest water a face passes (m)
const DT = 1 / 60;      // time step (s): CFL ~0.35 for the gravity waves in 6 m of water on 0.45 m cells
const D_REF = 0.25;     // reference rock dissipation for foam (m^3/s^3 per unit density)


export class RockPatch {
  constructor(renderer, surface, noiseNode, name, { center, size, dx }, atlas, row) {
    this.name = name;
    this.renderer = renderer;
    const NX = this.nx = Math.round(size[0] / dx), NY = this.ny = Math.round(size[1] / dx);
    this.dx = dx;
    this.origin = [center[0] - NX * dx / 2, center[1] - NY * dx / 2];
    this.box = new THREE.Box3(new THREE.Vector3(this.origin[0], -6, this.origin[1]), new THREE.Vector3(this.origin[0] + NX * dx, 14, this.origin[1] + NY * dx));
    // (foamLife: how long the thin film lasts, x its ~12 s; a rough sea's whitewater, fed by
    // slam after slam and wind-whipped, lies round the rocks as a lasting field)
    const u = this.u = { time: uniform(0), on: uniform(0), foamLife: uniform(1) };
    const grid = this.grid = new Grid(renderer, NX, NY);
    const f = this.f = { state: [grid.field(), grid.field()], vel: [grid.field(), grid.field()], ana: grid.field() };
    this.bedData = new Float32Array(NX * NY * 4);
    this.bed = instancedArray(this.bedData, 'vec4');
    this.out = instancedArray(NX * NY * 2, 'vec4');
    // (copied each frame by a fragment pass into the patches' shared float render target,
    // rows row.. of it, state in the left half, flow in the right: what the surface and the
    // rocks read. Bound straight into the render passes, a storage buffer or a storage
    // texture rewritten by compute every frame cost 4-9 ms a frame here on Metal; a render
    // target filled by a fragment pass, as the FFT's and Surf.js's are, doesn't)
    this.row = row;
    this.originU = vec2(this.origin[0], this.origin[1]);

    // the analytic shore waves at this patch's own time (its substeps)
    const sw = shoreWaveNodes({ ...surface, uShoreTime: u.time }, noiseNode);
    const cx = (v) => clamp(v, 0, NX - 1), cy = (v) => clamp(v, 0, NY - 1);
    const worldAt = (c) => this.originU.add(c.mul(dx));       // c in cell units (continuous)
    const bedAt = (px, py) => this.bed.element(cy(py).mul(NX).add(cx(px)));
    // distance (m) from a point (cell units) to the patch's edge, and the zone's weight there
    const edgeDist = (c) => min(min(c.x, float(NX).sub(c.x)), min(c.y, float(NY).sub(c.y))).mul(dx);
    const relaxW = (c) => {
      const t = clamp(float(1).sub(edgeDist(c).div(ZONE)), 0.0, 1.0);
      return exp(pow(t, 3.5)).sub(1.0).div(Math.E - 1.0);
    };

    // ---- the analytic waves at the cell centres (all = true: everywhere, for the start)
    const anaPass = (all) => grid.pass(f.ana, (x, y) => {
      const c = vec2(float(x), float(y)).add(0.5).toVar();
      const r = vec4(0.0).toVar();
      const inZone = all ? null : edgeDist(c).lessThan(ZONE + 2 * dx);
      // (all: the whole patch, for the start and for the breaking gate every step)
      const body = () => {
        const xz = worldAt(c).toVar();
        const o = sw.waves(xz, dx, null, { shading: true });
        const eta = o.disp.y.toVar();
        const h = max(o.depth, 0.3).toVar();
        // a progressive wave's flow: u = c eta / (h + eta) along its direction
        const sp = sqrt(h.mul(G)).mul(eta).div(max(h.add(eta), 0.3)).toVar();
        r.assign(vec4(eta, o.dir.mul(sp), o.breaking0));
      };
      if (all) body(); else If(inZone, body);
      return r;
    });
    const anaAll = anaPass(true);
    const anaAt = (px, py) => grid.load(f.ana, cx(px), cy(py));

    const makeStep = (k) => {
      const S0 = f.state[k], V0 = f.vel[k], S1 = f.state[1 - k], V1 = f.vel[1 - k];
      // ---- new face velocities
      const velPass = grid.pass(V1, (x, y) => {
        const stateAt = (px, py) => grid.load(S0, cx(px), cy(py));
        const velAt = (px, py) => grid.load(V0, cx(px), cy(py));
        const uFace = (px, py) => select(px.lessThan(0).or(px.greaterThanEqual(NX - 1)).or(py.lessThan(0)).or(py.greaterThanEqual(NY)), 0.0, velAt(px, py).r);
        const wFace = (px, py) => select(py.lessThan(0).or(py.greaterThanEqual(NY - 1)).or(px.lessThan(0)).or(px.greaterThanEqual(NX)), 0.0, velAt(px, py).g);
        const bil = (face, c, off) => {
          const g = c.sub(off).toVar();
          const fl = floor(g);
          const i = ivec2(fl).toVar(), fr = g.sub(fl).toVar();
          return mix(mix(face(i.x, i.y), face(i.x.add(1), i.y), fr.x), mix(face(i.x, i.y.add(1)), face(i.x.add(1), i.y.add(1)), fr.x), fr.y);
        };
        // breaking (a steep front: d eta/dt > 0.3 sqrt(g d)) and its eddy viscosity
        // nu = delta^2 d eta/dt (Kennedy et al. 2000; delta ~ 1 m)
        const breakingAt = (px, py) => {
          const s = stateAt(px, py).toVar();
          const d = s.r;
          const etaT = s.a.sub(velAt(px, py).a).div(DT).toVar();
          const B = smoothstep(0.3, 0.6, etaT.div(sqrt(max(d, 0.05).mul(G))));
          const nu = B.mul(1.0).mul(max(etaT, 0.0));
          return select(d.lessThan(0.05), vec2(0.0), vec2(B, min(nu, 0.05 * dx * dx / DT)));
        };
        // face fluxes q = u d_upwind, and their average at a cell centre
        const dAt = (px, py) => stateAt(px, py).r;
        const qX = (px, py) => { const v = uFace(px, py); return v.mul(select(v.greaterThan(0.0), dAt(px, py), dAt(px.add(1), py))); };
        const qZ = (px, py) => { const v = wFace(px, py); return v.mul(select(v.greaterThan(0.0), dAt(px, py), dAt(px, py.add(1)))); };
        const QX = (px, py) => qX(px.sub(1), py).add(qX(px, py)).mul(0.5);
        const QZ = (px, py) => qZ(px, py.sub(1)).add(qZ(px, py)).mul(0.5);
        const s = stateAt(x, y).toVar();
        const sx = stateAt(x.add(1), y).toVar(), sz = stateAt(x, y.add(1)).toVar();
        const b = s.a.sub(s.r), bx = sx.a.sub(sx.r), bz = sz.a.sub(sz.r);
        const c0 = vec2(float(x), float(y));
        const bk = breakingAt(x, y).toVar();
        const bkx = breakingAt(x.add(1), y), bkz = breakingAt(x, y.add(1));

        // u on the +x face, at (i + 1, j + 0.5)
        const fu = c0.add(vec2(1.0, 0.5)).toVar();
        const uOld = uFace(x, y).toVar();
        const wAvg = wFace(x, y).add(wFace(x, y.sub(1))).add(wFace(x.add(1), y)).add(wFace(x.add(1), y.sub(1))).mul(0.25).toVar();
        // momentum-conserving advection (Stelling & Duinmeijer 2003): the along-face term
        // from the upwinded momentum flux, so a bore keeps its speed and height as it runs
        // up a face and over a step (the semi-Lagrangian form lost momentum at every front
        // and the water piled up short of the rock); the cross term upwinded
        const advU = (Qa, Ua, Qb, Ub, vOld, hb) => Qb.mul(Ub).sub(Qa.mul(Ua)).sub(vOld.mul(Qb.sub(Qa))).div(max(hb, 0.05).mul(dx));
        const Qxa = QX(x, y).toVar(), Qxb = QX(x.add(1), y).toVar();
        const hbU = sx.r.add(s.r).mul(0.5);
        const uN = uOld.sub(advU(Qxa, select(Qxa.greaterThan(0.0), uFace(x.sub(1), y), uOld), Qxb, select(Qxb.greaterThan(0.0), uOld, uFace(x.add(1), y)), uOld, hbU).mul(DT)).toVar();
        uN.subAssign(wAvg.mul(select(wAvg.greaterThan(0.0), uOld.sub(uFace(x, y.sub(1))), uFace(x, y.add(1)).sub(uOld))).mul(DT / dx));
        uN.subAssign(sx.a.sub(s.a).mul(DT * G / dx));
        const nuU = bk.y.add(bkx.y).mul(0.5);
        uN.addAssign(nuU.mul(DT / (dx * dx)).mul(uFace(x.add(1), y).add(uFace(x.sub(1), y)).add(uFace(x, y.add(1))).add(uFace(x, y.sub(1))).sub(uOld.mul(4.0))));
        const hu = max(s.a, sx.a).sub(max(b, bx)).toVar();

        // w on the +z face, at (i + 0.5, j + 1)
        const fw = c0.add(vec2(0.5, 1.0)).toVar();
        const wOld = wFace(x, y).toVar();
        const uAvg = uFace(x, y).add(uFace(x.sub(1), y)).add(uFace(x, y.add(1))).add(uFace(x.sub(1), y.add(1))).mul(0.25).toVar();
        const Qza = QZ(x, y).toVar(), Qzb = QZ(x, y.add(1)).toVar();
        const hbW = sz.r.add(s.r).mul(0.5);
        const wN = wOld.sub(advU(Qza, select(Qza.greaterThan(0.0), wFace(x, y.sub(1)), wOld), Qzb, select(Qzb.greaterThan(0.0), wOld, wFace(x, y.add(1))), wOld, hbW).mul(DT)).toVar();
        wN.subAssign(uAvg.mul(select(uAvg.greaterThan(0.0), wOld.sub(wFace(x.sub(1), y)), wFace(x.add(1), y).sub(wOld))).mul(DT / dx));
        wN.subAssign(sz.a.sub(s.a).mul(DT * G / dx));
        const nuW = bk.y.add(bkz.y).mul(0.5);
        wN.addAssign(nuW.mul(DT / (dx * dx)).mul(wFace(x.add(1), y).add(wFace(x.sub(1), y)).add(wFace(x, y.add(1))).add(wFace(x, y.sub(1))).sub(wOld.mul(4.0))));
        const hw = max(s.a, sz.a).sub(max(b, bz)).toVar();

        // Manning friction, implicit (sand 0.025; the boulders' macro-roughness 0.04: at 0.05 a
        // set wave's sheet stalled on the tops instead of running over and off them)
        const rk = bedAt(x, y).g.toVar();
        const mnU = mix(0.025, 0.04, max(rk, bedAt(x.add(1), y).g)), mnW = mix(0.025, 0.04, max(rk, bedAt(x, y.add(1)).g));
        uN.divAssign(mnU.mul(mnU).mul(G * DT).mul(length(vec2(uN, wAvg))).div(pow(max(hu, 0.02), 1.333)).add(1.0));
        wN.divAssign(mnW.mul(mnW).mul(G * DT).mul(length(vec2(uAvg, wN))).div(pow(max(hw, 0.02), 1.333)).add(1.0));
        If(hu.lessThan(DRY), () => { uN.assign(0.0); });
        If(hw.lessThan(DRY), () => { wN.assign(0.0); });
        uN.assign(clamp(uN, -12.0, 12.0));
        wN.assign(clamp(wN, -12.0, 12.0));

        // edge zones: toward the analytic waves
        const ru = relaxW(fu).mul(0.3).toVar(), rw = relaxW(fw).mul(0.3).toVar();
        If(ru.greaterThan(0.0), () => { uN.assign(mix(uN, anaAt(x, y).g.add(anaAt(x.add(1), y).g).mul(0.5), ru)); });
        If(rw.greaterThan(0.0), () => { wN.assign(mix(wN, anaAt(x, y).b.add(anaAt(x, y.add(1)).b).mul(0.5), rw)); });
        If(x.greaterThanEqual(NX - 1), () => { uN.assign(0.0); });
        If(y.greaterThanEqual(NY - 1), () => { wN.assign(0.0); });
        return vec4(uN, wN, bk.x, s.a);
      });

      // ---- new depth, foam and wetness from the new velocities
      const statePass = grid.pass(S1, (x, y) => {
        const stateAt = (px, py) => grid.load(S0, cx(px), cy(py));
        const velAt = (px, py) => grid.load(V1, cx(px), cy(py));
        const uFace = (px, py) => select(px.lessThan(0).or(px.greaterThanEqual(NX - 1)).or(py.lessThan(0)).or(py.greaterThanEqual(NY)), 0.0, velAt(px, py).r);
        const wFace = (px, py) => select(py.lessThan(0).or(py.greaterThanEqual(NY - 1)).or(px.lessThan(0)).or(px.greaterThanEqual(NX)), 0.0, velAt(px, py).g);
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
        const outScale = (px, py) => {
          const q = max(rawFlux(px, py), 0.0);
          const o = q.x.add(q.y).add(q.z).add(q.w).mul(DT / dx).toVar();
          const d = stateAt(px, py).r;
          return select(o.greaterThan(d), d.div(max(o, 1e-12)), 1.0);
        };
        const vFace = (px, py) => wFace(px, py).add(wFace(px, py.sub(1))).mul(0.5);
        const uC = (px, py) => uFace(px, py).add(uFace(px.sub(1), py)).mul(0.5);
        const s = stateAt(x, y).toVar();
        const bd = bedAt(x, y).toVar();
        const b = bd.r;
        const q = rawFlux(x, y).toVar();
        const sc = outScale(x, y);
        const nb = vec4(outScale(x.add(1), y), outScale(x.sub(1), y), outScale(x, y.add(1)), outScale(x, y.sub(1)));
        const lim = mix(nb, vec4(sc), step(0.0, q));
        const d = max(s.r.sub(dot(q.mul(lim), vec4(1.0)).mul(DT / dx)), 0.0).toVar();
        const c = vec2(float(x), float(y)).add(0.5).toVar();
        const r = relaxW(c).toVar();
        If(r.greaterThan(0.0), () => { d.assign(mix(d, max(anaAt(x, y).r.sub(b), 0.0), r)); });

        // foam: carried by the flow (semi-Lagrangian), made where the water dissipates
        const vel = vec2(uFace(x, y).add(uFace(x.sub(1), y)).mul(0.5), wFace(x, y).add(wFace(x, y.sub(1))).mul(0.5)).toVar();
        const g = c.sub(vel.mul(DT / dx)).sub(0.5).toVar();
        const fl = floor(g);
        const i = ivec2(fl).toVar(), fr = g.sub(fl).toVar();
        const foamAt = (px, py) => stateAt(px, py).b;
        // (Catmull-Rom, clamped to the four nearest cells' range: a bilinear lookup blurs the
        // foam by ~half a cell every step and smeared the lee's streaks into a haze; the
        // clamp keeps it from ringing past what is there)
        const cr = (a, b, c, e, t) => {
          const t2 = t.mul(t), t3 = t2.mul(t);
          return b.mul(2.0).add(c.sub(a).mul(t)).add(a.mul(2.0).sub(b.mul(5.0)).add(c.mul(4.0)).sub(e).mul(t2)).add(b.mul(3.0).sub(a).sub(c.mul(3.0)).add(e).mul(t3)).mul(0.5);
        };
        const row = (py) => cr(foamAt(i.x.sub(1), py), foamAt(i.x, py), foamAt(i.x.add(1), py), foamAt(i.x.add(2), py), fr.x);
        const f00 = foamAt(i.x, i.y), f10 = foamAt(i.x.add(1), i.y), f01 = foamAt(i.x, i.y.add(1)), f11 = foamAt(i.x.add(1), i.y.add(1));
        const foam = clamp(cr(row(i.y.sub(1)), row(i.y), row(i.y.add(1)), row(i.y.add(2)), fr.y),
          min(min(f00, f10), min(f01, f11)), max(max(f00, f10), max(f01, f11))).toVar();
        // foam is a surface tracer, conserved as it is carried: d f/dt = -f div(u). Where the
        // flow converges (behind a rock, where two streams meet, along an eddy's rim) it
        // piles into lines and streaks; where it spreads (over the crest, off a face) it
        // thins into lace (the semi-Lagrangian step alone carries it without this term)
        const divU = uFace(x, y).sub(uFace(x.sub(1), y)).add(wFace(x, y)).sub(wFace(x, y.sub(1))).div(dx).toVar();
        foam.mulAssign(clamp(divU.mul(-DT).add(1.0), 0.9, 1.1));
        const wetC = step(0.02, d).toVar();
        // breaking fronts
        // (the analytic waves say whether the incoming wave is a broken bore here: then
        // every rising front of the patch's own is whitewater, not just the steepest)
        const etaT = b.add(d).sub(s.a).div(DT);
        // (near the rock only: further out the shore waves' own whitewater is drawn, and the
        // patch's would only mark out its square)
        const bore = anaAt(x, y).a.mul(smoothstep(0.1, 0.35, etaT.div(sqrt(max(d, 0.05).mul(G))))).mul(bd.a);
        const brk = max(velAt(x, y).b, bore).toVar();
        // the bottom stress's work over the rock: D_f = g n^2 |u|^3 / d^(1/3)
        const sp = length(vel);
        // (it whitens the surface where the water is thin: under a metre or more of water the
        // turbulence stays below)
        const Df = bd.g.mul(0.05 * 0.05 * G).mul(sp.mul(sp).mul(sp)).div(pow(max(d, 0.02), 0.3333)).mul(smoothstep(1.2, 0.3, d));
        // impact: water driven square into a steep face (the flow's component along the
        // bed's rise), the slam that whitens it
        const gb = vec2(bedAt(x.add(1), y).r.sub(bedAt(x.sub(1), y).r), bedAt(x, y.add(1)).r.sub(bedAt(x, y.sub(1)).r)).mul(0.5 / dx).toVar();
        const gl = length(gb);
        const un = dot(vel, gb.div(max(gl, 1e-4)));
        const impact = smoothstep(1.2, 3.5, un).mul(smoothstep(0.4, 1.2, gl)).toVar();
        // falling water: where the surface itself drops steeply (a sheet pouring off a rock
        // or through a gap between two) and runs fast, it tumbles and takes in air
        const eA = (px, py) => { const q = stateAt(px, py); return q.r.greaterThan(0.02).select(q.a, s.a); };
        const ge = vec2(eA(x.add(1), y).sub(eA(x.sub(1), y)), eA(x, y.add(1)).sub(eA(x, y.sub(1)))).mul(0.5 / dx);
        const fall = smoothstep(0.2, 0.7, length(ge)).mul(smoothstep(0.4, 1.6, sp));
        // overwash: green water running over a rock's top or down its face in a thin, fast
        // sheet is torn and aerated through its whole depth (white water, not a clear film:
        // the sheet's turbulent boundary layer reaches the surface once d < ~0.5-1 m at a few
        // m/s); strongest on the rock (bd.g) above the still water
        const over = bd.g.mul(smoothstep(-0.3, 0.3, b)).mul(smoothstep(0.02, 0.07, d)).mul(smoothstep(1.6, 0.4, d)).mul(smoothstep(0.5, 2.0, sp))
          // (and the surge itself: water rising fast over the rock, the front of the
          // overwash, boils white before it runs)
          .add(bd.g.mul(smoothstep(-0.6, 0.2, b)).mul(smoothstep(0.3, 1.2, etaT)).mul(smoothstep(1.8, 0.6, d)));
        // shear: where the flow tears past a rock's flank its edge rolls up into eddies (a
        // shear layer, |curl u| at speed), stirring air in along the rock's sides and the
        // wake behind it; only near the rock (bd.a), and only where the water runs fast
        const vor = vFace(x.add(1), y).sub(vFace(x.sub(1), y)).sub(uC(x, y.add(1)).sub(uC(x, y.sub(1)))).div(2 * dx);
        const shear = smoothstep(0.8, 3.0, abs(vor)).mul(smoothstep(0.8, 2.5, sp)).mul(bd.a).mul(smoothstep(0.08, 0.4, d));
        const src = brk.mul(2.0).add(Df.div(D_REF).mul(0.8)).add(impact.mul(4.5)).add(fall.mul(5.0)).add(over.mul(4.0)).add(shear.mul(1.2)).mul(wetC);
        foam.addAssign(src.mul(DT));
        // dense froth collapses quickly (a burst breaks into lace within seconds, the
        // bubbles' rise time); the thin film left is stabilised by surfactants and lingers
        // ~10-15 s as lace and streaks in the lee (foam half-lives in the surf, Callaghan
        // et al. 2012: 3-20 s)
        foam.divAssign(float(1 / 12).add(foam.mul(0.9)).div(u.foamLife).mul(DT).add(1.0));
        // what is left on dry rock drains away
        foam.mulAssign(mix(Math.exp(-DT * 2.0), 1.0, smoothstep(0.0, 0.03, d)));
        foam.assign(min(foam, 1.5).mul(r.oneMinus()));
        // the rock stays wet for a while after the water leaves it
        const wet = max(s.g.mul(Math.exp(-DT / 8)), smoothstep(0.003, 0.03, d));
        return vec4(d, wet, foam, b.add(d));
      });
      // ---- what the surface reads: state, and the cell-centred flow with the impact
      const pubPass = (() => {
        const kernel = Fn(() => {
          const i = int(instanceIndex).toVar();
          const x = i.mod(NX).toVar(), y = i.div(NX).toVar();
          const s = grid.load(S1, x, y).toVar();
          const v = (px, py) => grid.load(V1, cx(px), cy(py));
          const uc = v(x, y).r.add(select(x.greaterThan(0), v(x.sub(1), y).r, 0.0)).mul(0.5);
          const wc = v(x, y).g.add(select(y.greaterThan(0), v(x, y.sub(1)).g, 0.0)).mul(0.5);
          this.out.element(i.mul(2)).assign(s);
          // momentum flux into the rock: d u_n^2 (m^3/s^2) with u_n the flow along the bed's
          // rise, where the face is steep (the measure the impact bursts are driven by)
          const gb = vec2(bedAt(x.add(1), y).r.sub(bedAt(x.sub(1), y).r), bedAt(x, y.add(1)).r.sub(bedAt(x, y.sub(1)).r)).mul(0.5 / dx).toVar();
          const gl = length(gb);
          const un = max(dot(vec2(uc, wc), gb.div(max(gl, 1e-4))), 0.0);
          const flux = s.r.mul(un).mul(un).mul(smoothstep(0.4, 1.2, gl));
          const vo = vec4(uc, wc, flux, bedAt(x, y).a).toVar();
          this.out.element(i.mul(2).add(1)).assign(vo);
        })().compute(NX * NY);
        const run = () => renderer.compute(kernel);
        run.kernel = kernel;
        return run;
      })();
      return { step: [anaAll, velPass, statePass], pub: pubPass };
    };
    const sets = [makeStep(0), makeStep(1)];
    this.steps = sets.map((q) => q.step);
    // (publish set k reads state 1 - k: after a step the newest state is state[cur], so
    // pubs[1 - cur] publishes it)
    this.pubs = sets.map((q) => q.pub);
    this.cur = 0;

    // start: the analytic waves over the bed, their flow on the faces
    this.init = [
      anaAll,
      grid.pass(f.state[0], (x, y) => {
        const b = bedAt(x, y).r.toVar();
        const d = max(anaAt(x, y).r.sub(b), 0.0);
        return vec4(d, step(0.01, d), 0.0, b.add(d));
      }),
      grid.pass(f.vel[0], (x, y) => {
        const s = grid.load(f.state[0], x, y).toVar();
        const dx_ = grid.load(f.state[0], cx(x.add(1)), y).r, dz_ = grid.load(f.state[0], x, cy(y.add(1))).r;
        const uu = select(min(s.r, dx_).greaterThan(DRY), anaAt(x, y).g.add(anaAt(x.add(1), y).g).mul(0.5), 0.0);
        const ww = select(min(s.r, dz_).greaterThan(DRY), anaAt(x, y).b.add(anaAt(x, y.add(1)).b).mul(0.5), 0.0);
        return vec4(uu, ww, 0.0, s.a);
      }),
    ];
    // ---- impacts: per 8 x 8 block of cells, where the momentum flux into the rock is
    // strongest (out's flux, published each frame): (q, x, z, eta), (n.x, n.z, u_n, d)
    const BS = 8, NBX = this.nbx = Math.ceil(NX / BS), NBY = this.nby = Math.ceil(NY / BS);
    this.blocks = instancedArray(NBX * NBY * 2, 'vec4');
    const reduce = Fn(() => {
      const bi = int(instanceIndex).toVar();
      const bx = bi.mod(NBX).toVar(), by = bi.div(NBX).toVar();
      const best = float(0).toVar(), bc = ivec2(0).toVar();
      Loop({ start: 0, end: BS, type: 'int', name: 'jj' }, ({ jj: j }) => {
        Loop({ start: 0, end: BS, type: 'int', name: 'ii' }, ({ ii: i }) => {
          const x = cx(bx.mul(BS).add(i)), y = cy(by.mul(BS).add(j));
          const q = this.out.element(y.mul(NX).add(x).mul(2).add(1)).z;
          If(q.greaterThan(best), () => { best.assign(q); bc.assign(ivec2(x, y)); });
        });
      });
      const s = this.out.element(bc.y.mul(NX).add(bc.x).mul(2)).toVar();
      const v = this.out.element(bc.y.mul(NX).add(bc.x).mul(2).add(1)).toVar();
      const gb = vec2(bedAt(bc.x.add(1), bc.y).r.sub(bedAt(bc.x.sub(1), bc.y).r), bedAt(bc.x, bc.y.add(1)).r.sub(bedAt(bc.x, bc.y.sub(1)).r)).toVar();
      const nrm = gb.div(max(length(gb), 1e-5)).toVar();
      const xz = worldAt(vec2(float(bc.x), float(bc.y)).add(0.5));
      this.blocks.element(bi.mul(2)).assign(vec4(best, xz, s.a));
      this.blocks.element(bi.mul(2).add(1)).assign(vec4(nrm, dot(v.xy, nrm), s.r));
    })().compute(NBX * NBY);
    this.reduce = () => renderer.compute(reduce);
    this.ready = false;   // the bed has been built
    this.running = false;
    this.done = 0;        // steps taken since the start
    this.t0 = 0;
  }

  // The bed: the island's ground (terrain.heightAt) with the scanned rocks (Rocks.js
  // instanced meshes) rasterised on top (their highest surface over each cell centre).
  buildBed(terrain) {
    const { nx: NX, ny: NY, dx, origin } = this;
    // (the ground as drawn, when the terrain can say: terrain.meshHeightAt)
    const gAt = terrain.meshHeightAt ? (x, z) => terrain.meshHeightAt(x, z) : (x, z) => terrain.heightAt(x, z);
    const ground = new Float32Array(NX * NY), top = new Float32Array(NX * NY).fill(-1e9);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) ground[j * NX + i] = gAt(origin[0] + (i + 0.5) * dx, origin[1] + (j + 0.5) * dx);
    const m = new THREE.Matrix4(), v = new THREE.Vector3(), sph = new THREE.Sphere();
    const x0 = origin[0], z0 = origin[1], x1 = x0 + NX * dx, z1 = z0 + NY * dx;
    let tris = 0;
    terrain.rocks?.traverse((mesh) => {
      if (!mesh.isInstancedMesh) return;
      const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
      g.computeBoundingSphere();
      const nv = pos.count, wp = new Float32Array(nv * 3);
      for (let n = 0; n < mesh.count; n++) {
        mesh.getMatrixAt(n, m);
        sph.copy(g.boundingSphere).applyMatrix4(m);
        if (sph.center.x + sph.radius < x0 || sph.center.x - sph.radius > x1 || sph.center.z + sph.radius < z0 || sph.center.z - sph.radius > z1) continue;
        for (let q = 0; q < nv; q++) { v.fromBufferAttribute(pos, q).applyMatrix4(m); wp[q * 3] = v.x; wp[q * 3 + 1] = v.y; wp[q * 3 + 2] = v.z; }
        const nt = idx ? idx.count / 3 : nv / 3;
        for (let t = 0; t < nt; t++) {
          const a = idx ? idx.getX(3 * t) : 3 * t, b = idx ? idx.getX(3 * t + 1) : 3 * t + 1, c = idx ? idx.getX(3 * t + 2) : 3 * t + 2;
          const ax = (wp[a * 3] - x0) / dx - 0.5, az = (wp[a * 3 + 2] - z0) / dx - 0.5, ay = wp[a * 3 + 1];
          const bx = (wp[b * 3] - x0) / dx - 0.5, bz = (wp[b * 3 + 2] - z0) / dx - 0.5, by = wp[b * 3 + 1];
          const cxx = (wp[c * 3] - x0) / dx - 0.5, cz = (wp[c * 3 + 2] - z0) / dx - 0.5, cyy = wp[c * 3 + 1];
          const den = (bz - cz) * (ax - cxx) + (cxx - bx) * (az - cz);
          if (Math.abs(den) < 1e-9) continue;
          const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cxx))), i1 = Math.min(NX - 1, Math.floor(Math.max(ax, bx, cxx)));
          const j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), j1 = Math.min(NY - 1, Math.floor(Math.max(az, bz, cz)));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const l1 = ((bz - cz) * (i - cxx) + (cxx - bx) * (j - cz)) / den, l2 = ((cz - az) * (i - cxx) + (ax - cxx) * (j - cz)) / den, l3 = 1 - l1 - l2;
            if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
            const y = l1 * ay + l2 * by + l3 * cyy, k = j * NX + i;
            if (y > top[k]) top[k] = y;
          }
          tris++;
        }
      }
    });
    // rock: under a rock, or steep ground (the islet's boulder slopes), or the reef's shelf
    const bed = new Float32Array(NX * NY), rock = new Float32Array(NX * NY), mask = new Float32Array(NX * NY);
    for (let k = 0; k < bed.length; k++) {
      const onRock = top[k] > ground[k] + 0.05;
      bed[k] = onRock ? top[k] : ground[k];
      rock[k] = onRock ? 1 : 0;
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, H = (p, q) => ground[Math.min(NY - 1, Math.max(0, q)) * NX + Math.min(NX - 1, Math.max(0, p))];
      const sl = Math.hypot(H(i + 1, j) - H(i - 1, j), H(i, j + 1) - H(i, j - 1)) / (2 * dx);
      rock[k] = Math.max(rock[k], Math.min(1, Math.max(0, (sl - 0.15) / 0.2)), ground[k] > -1.2 ? 1 : 0);
      mask[k] = bed[k] > -1.0 ? 1 : 0;
    }
    // near the rock: where the patch is drawn instead of the analytic waves (the shallows
    // and the rocks, widened ~8 m and blurred)
    const blur = (src, r) => {
      const tmp = new Float32Array(src.length), dst = new Float32Array(src.length);
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { let s = 0; for (let o = -r; o <= r; o++) s += src[j * NX + Math.min(NX - 1, Math.max(0, i + o))]; tmp[j * NX + i] = s / (2 * r + 1); }
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { let s = 0; for (let o = -r; o <= r; o++) s += tmp[Math.min(NY - 1, Math.max(0, j + o)) * NX + i]; dst[j * NX + i] = s / (2 * r + 1); }
      return dst;
    };
    const R = Math.round(4 / dx);
    const near = blur(blur(mask, R), R);
    const D = this.bedData;
    for (let k = 0; k < bed.length; k++) {
      const q = Math.min(1, Math.max(0, (near[k] - 0.01) / 0.15));
      D[k * 4] = bed[k]; D[k * 4 + 1] = rock[k]; D[k * 4 + 2] = ground[k]; D[k * 4 + 3] = q * q * (3 - 2 * q);
    }
    this.bed.value.needsUpdate = true;
    this.ready = true;
    this.tris = tris;
    return this;
  }

  // Run up to shore time t (fixed steps of DT from where it started); `visible`: the rock is
  // in view. Restarts from the analytic waves when it comes back into view.
  update(t, visible) {
    const on = this.ready && visible;
    if (!on) { this.running = false; this.u.on.value = 0; return 0; }
    let fresh = false;
    if (!this.running || t < this.t0 + this.done * DT - 1) {
      fresh = true;
      this.running = true;
      this.t0 = t;
      this.done = 0;
      this.cur = 0;
      this.u.time.value = t;
      this.grid.run(this.init);
    }
    const due = Math.floor((t - this.t0) / DT + 1e-6);
    let n = 0;
    const passes = [];
    while (this.done < due && n < 8) {
      this.done++;
      n++;
      this.u.time.value = this.t0 + this.done * DT;
      this.grid.run(this.steps[this.cur]);
      this.cur = 1 - this.cur;
    }
    if (this.done < due) this.done = due;   // (a slow frame doesn't buy itself more steps)
    if (n || fresh) this.pubs[1 - this.cur]();
    this.u.on.value = 1;
    return n;
  }
}
