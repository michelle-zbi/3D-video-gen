import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, float, int, vec2, vec4, ivec2, uniform, uniformArray, select, screenCoordinate, abs, clamp, cos, dot, exp, floor, inverseSqrt, length, max, min, mix, normalize, pow, sin, smoothstep, sqrt } from 'three/tsl';
import { cmul, cmulI, G, PI } from '../core/tsl.js';
import { Grid } from '../core/grid.js';
import { MAX_BOATS, MAX_BODIES, BODY_RING } from './hull.js';
import { vnoise } from './noise.js';
import { makeHullHead, makePressureHead, makeBodyHead, makeHullForcing } from './forcing.js';
import { makeFoamPass } from '../foam/wakeFoamSim.js';
import { makeFlowPass } from './flow.js';
import { makeComposePass } from './compose.js';

// Boat wakes from linear deep-water wave theory, solved exactly in Fourier space
// (Tessendorf's eWave, "an exponential solver on the iWave problem", 2014).
//
// The surface height h and the surface velocity potential phi obey
//   dh/dt = |k| phi,   dphi/dt = -g (h + p / (rho g))
// For a pressure that stays put over one step, every Fourier mode of (h - h_p, phi)
// just rotates at its own frequency omega = sqrt(g |k|), so a step is exact at any
// wavelength and any time step: long waves outrun short ones exactly as at sea and a
// moving hull leaves the true Kelvin pattern (a 19.5 degree V at displacement speeds,
// narrowing at planing speeds, transverse waves 2 pi v^2 / g apart) by itself.
//
// A hull is a moving pressure patch (Havelock): rho g times its draft over its
// waterplane, so with no motion the water just sits at the hull's waterline.
// h_p = -draft is the height the surface would settle to under that pressure. Its
// volume is the boat's weight in water (boats.js sets the head from that), so the
// size of the waves isn't a tuning knob: it follows from the hull's size, weight and
// speed. Nothing else is put in by hand.
//
// The state is the free waves xi = h - h_p and phi. Each frame: move xi to the new
// hull pressure (h is continuous, so xi += h_p(before) - h_p(now)) -> FFT (xi + i phi)
// -> rotate every mode -> inverse FFT. Mixed radix-4/2 Stockham FFTs (Van Loan 1992):
// 10 passes per transform at 512^2. Every pass runs on the grid of gpgpu.js (compute on
// WebGPU, fragment passes on the WebGL 2 fallback).
// A sponge layer round the edges and over land soaks up waves that would otherwise
// wrap round the periodic domain. Foam and the aerated water of the turbulent wake are
// carried in a second pass (see foamPass). When boats appear, the last few seconds of
// their tracks are replayed so their wakes are already formed (no start-up ring).
//
// Measured with one hull on a straight run (11 m x 3.8 m, 0.9 m draft): transverse
// waves 7.88 m apart at 3.5 m/s (2 pi v^2 / g = 7.85 m); a planing 8.5 m runabout at
// 10 m/s has its highest waves along a ~8.5 degree line, as Rabaud & Moisy (2013)
// find for Froude numbers above ~0.6, inside the 19.5 degree Kelvin wedge.
//
// Floating objects force the field the same way (BODY below): a crate or buoy is a
// pressure patch whose head is its immersion as it sees it, so the water under it is held
// at its bottom and every change of immersion (dropped in, bobbing out of step with the
// sea, waves running past it) sends out the waves it would at sea. The reaction comes
// back through the buoyancy probe, which reads these waves too, so the float's heave
// damping is the energy its waves carry away (see floaters.js).
//
// With no boat about, the field shrinks to 256^2 over 128 m (0.5 m cells): finer for the
// small rings round a crate, and a quarter of the cost.
//
// state:            r: free waves xi (m)  g: phi (m^2/s)  b: h_p used this step (m)
// foam (out):       r: free waves (m)  g: aeration 0..1  b: foam 0..1.6, above 1 fresh white water
//                   a: splash foam 0..1.6 (floating objects; short-lived)
// surface texture:  see composePass (sampled by wakeAt in Ocean.js)

export class Wakes {
  // size: metres covered; n: cells per side (a power of two). This is the field with
  // boats about; with only floating objects in the water it runs on `small`.
  // depthAt(xz): water depth node (m) for breaking in the shallows; open sea by default
  // (the shoreline terrain plugs in here).
  // rate: steps a second (0: one every frame); the phone profile steps at 30 Hz, each step
  // over the time since the last (the step is exact at any dt)
  constructor(renderer, surface, { n = 512, size = 512, small = [256, 128], depthAt = () => float(1000), rate = 0 } = {}) {
    this.rate = rate;
    this._owed = 0;
    this.renderer = renderer;
    this.surface = surface;
    this.big = [n, size];
    this.small = small;
    this.depthAt = depthAt;
    this.origin = new THREE.Vector2(NaN, NaN);
    this.hullA = Array.from({ length: MAX_BOATS }, () => new THREE.Vector4());
    this.hullB = Array.from({ length: MAX_BOATS }, () => new THREE.Vector4());
    this.hullC = Array.from({ length: MAX_BOATS }, () => new THREE.Vector4());
    this.bodyA = Array.from({ length: MAX_BODIES }, () => new THREE.Vector4());
    this.bodyB = Array.from({ length: MAX_BODIES }, () => new THREE.Vector4());
    this.bodyC = Array.from({ length: MAX_BODIES }, () => new THREE.Vector4());
    this.foamDrift = new THREE.Vector2();   // set by whoever knows the wind (floaters.js)
    this.u = {
      hullA: uniformArray(this.hullA, 'vec4'),   // x, z, forward.x, forward.z
      hullB: uniformArray(this.hullB, 'vec4'),   // half length, half beam, pressure head (m), speed (m/s)
      hullC: uniformArray(this.hullC, 'vec4'),   // propeller wash (0 none .. 1 a powered boat), unused x3
      count: uniform(0),
      bodyA: uniformArray(this.bodyA, 'vec4'),   // x, z, 1 / (2 sigma^2), peak head (m)
      bodyB: uniformArray(this.bodyB, 'vec4'),   // foam rate, aeration rate (1/s), splash radius inner, outer (m)
      bodyC: uniformArray(this.bodyC, 'vec4'),   // radius of the foam ring on the first ring wave (m), its foam rate
      bodies: uniform(0),
      rect: uniform(new THREE.Vector4(0, 0, size, size)),   // field origin xz, size xz (m)
      shift: uniform(new THREE.Vector2()),       // whole cells the field scrolled this step
      ramp: uniform(0),
      fresh: uniform(1),   // 1: the floating objects weren't in the last step's pressure
      dt: uniform(0),
      time: uniform(0),
      gamma: uniform(0.02),   // background damping (1/s)
      sponge: uniform(40),    // sponge width (m)
      drift: uniform(this.foamDrift),
    };
    this.configs = new Map();
    this.age = 0;
    this.time = 0;
    this.primeSeconds = 12;
    this.priming = null;
    this.bodiesIn = false;
    this.flowLive = false;
    this.configure(n, size);
  }

  // Switch to the field for n cells over size metres (built on first use, then kept),
  // starting from still water.
  configure(n, size) {
    if (this.n === n && this.size === size) return;
    const key = `${n}:${size}`;
    if (!this.configs.has(key)) this.configs.set(key, this.build(n));
    this.cfg = this.configs.get(key);
    this.n = n;
    this.size = size;
    this.cell = size / n;
    // the sponge takes up the last ~8 % of the field (40 m of the 512 m one)
    this.u.sponge.value = Math.min(40, size * 0.08);
    this.u.rect.value.set(0, 0, size, size);
    this.origin.set(NaN, NaN);
    this.clear();
  }

  // All fields and passes for an n x n field.
  // Build the field for n cells over size m ahead of its first use and compile its
  // kernels, so switching to it (the first boat appears: the big field) doesn't stall on
  // shader compilation. A dry run of every pass into the configuration's own fields, which
  // configure() clears before it is used; the active field is untouched.
  prepare(n = this.big[0], size = this.big[1]) {
    const key = `${n}:${size}`;
    if (!this.configs.has(key)) this.configs.set(key, this.build(n));
    const cfg = this.configs.get(key);
    if (cfg.prepared || cfg === this.cfg) return;
    const r = this.renderer, prev = r.getRenderTarget();
    const passes = [cfg.hp, ...cfg.flip.flatMap((p) => [p.prep, p.finish, p.foam, p.flow]), ...cfg.chain, ...cfg.compose.flat(), ...cfg.clear];
    cfg.grid.run(passes);
    r.setRenderTarget(prev);
    cfg.prepared = true;
  }

  build(n) {
    const grid = new Grid(this.renderer, n);
    const u = this.u;
    const f = {
      hp: grid.field(),
      state: [grid.field(), grid.field()],
      ping: grid.field('vec2'), pong: grid.field('vec2'),   // (xi + i phi through the FFTs)
      out: [grid.field(), grid.field()],
      flow: [grid.field(), grid.field()],
    };
    // what the surface samples: filtered half floats
    const surf = new THREE.RenderTarget(n, n, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, generateMipmaps: false,
    });
    const load = (fld, x, y) => grid.load(fld, x, y);
    const inside = (c) => c.x.greaterThanEqual(0).and(c.y.greaterThanEqual(0)).and(c.x.lessThan(n)).and(c.y.lessThan(n));
    const clampC = (c) => ivec2(clamp(c.x, 0, n - 1), clamp(c.y, 0, n - 1));
    const cellXZ = (x, y) => u.rect.xy.add(vec2(float(x), float(y)).add(0.5).div(n).mul(u.rect.zw));
    const cell = u.rect.z.div(n);
    const shift = ivec2(int(u.shift.x), int(u.shift.y));

    const hullHead = makeHullHead();
    const pressureHead = makePressureHead({ u, hullHead });
    const bodyHead = makeBodyHead({ u });
    const hullForcing = makeHullForcing({ pressureHead, cell, u });

    // 0. The hulls' pressure for this step, filtered once (prep and finish both need it).
    const hpPass = grid.pass(f.hp, (x, y) => vec4(hullForcing(cellXZ(x, y)), 0, 0, 1));

    // 1. Scroll the field to its new centre and move the free waves to the new pressure.
    const prepPass = (cur) => grid.pass(f.ping, (x, y) => {
      const c = ivec2(x, y).add(shift).toVar();
      const s = select(inside(c), load(cur, clampC(c).x, clampC(c).y), vec4(0)).toVar();
      const hp = load(f.hp, x, y).r;
      // objects already floating when the field (re)starts are already sitting in their dip
      const hb = bodyHead(cellXZ(x, y)).negate().mul(u.fresh.oneMinus());
      return vec4(s.r.add(s.b).sub(hp).sub(hb), s.g, 0, 0);   // xi + i phi
    });

    // One stage of a mixed radix-4/2 Stockham FFT (natural order in and out), gathering
    // form: each output picks up its R inputs. sign -1 forward, +1 inverse (unnormalised).
    const fftPass = (src, dst, Ns, R, horizontal, sign) => grid.pass(dst, (x, y) => {
      const o = horizontal ? x : y;
      const k = o.mod(Ns).toVar(), r = o.div(Ns).mod(R).toVar();
      const j = o.div(R * Ns).mul(Ns).add(k).toVar();
      const at = (idx) => (horizontal ? load(src, idx, y) : load(src, x, idx)).xy;
      const acc = at(j).toVar();
      for (let q = 1; q < R; q++) {
        const v = at(j.add(q * (n / R))).toVar();
        // exact integer phase, then the angle
        const a = float(k.add(r.mul(Ns)).mul(q).mod(R * Ns)).mul((sign * 2 * PI) / (R * Ns)).toVar();
        acc.addAssign(cmul(vec2(cos(a), sin(a)), v));
      }
      return vec4(acc, 0, 0);
    });

    // 2. Advance every mode by dt. xi and phi are both real, so their spectra are pulled
    // apart from the packed one using Z(-k) = conj of each.
    const evolvePass = (src, dst) => grid.pass(dst, (x, y) => {
      const z = load(src, x, y).xy.toVar();
      const zm = load(src, int(n).sub(x).mod(n), int(n).sub(y).mod(n)).xy;
      const zmc = vec2(zm.x, zm.y.negate()).toVar();
      const H = z.add(zmc).mul(0.5).toVar();                                   // spectrum of xi
      const F = vec2(z.y.sub(zmc.y), zmc.x.sub(z.x)).mul(0.5).toVar();         // spectrum of phi: (z - zmc) / 2i
      const m = vec2(float(select(x.lessThan(n / 2), x, x.sub(n))), float(select(y.lessThan(n / 2), y, y.sub(n))));
      const k = length(m.mul(float(2 * PI).div(u.rect.z))).toVar();
      const kNyq = float(PI * n).div(u.rect.z);
      const w = sqrt(k.mul(G)).toVar();
      const c = cos(w.mul(u.dt)).toVar(), s = sin(w.mul(u.dt)).toVar();
      const kw = select(k.greaterThan(0.0), k.div(max(w, 1e-6)).mul(s), 0.0);
      const wk = select(k.greaterThan(0.0), w.div(max(k, 1e-6)).mul(s), 0.0);
      // Waves a few cells long are barely resolved: let them die out instead of
      // aliasing, and drop the corners beyond the round Nyquist limit.
      const q = k.div(kNyq).toVar();
      const q2 = q.mul(q), q4 = q2.mul(q2);
      const damp = exp(u.dt.negate().mul(u.gamma.add(q4.mul(q4).mul(6.0)))).mul(float(1).sub(smoothstep(0.92, 1.0, q))).toVar();
      const H2 = H.mul(c).add(F.mul(kw)).mul(damp);
      const F2 = F.mul(c).sub(H.mul(wk)).mul(damp);
      return vec4(H2.add(cmulI(F2)), 0, 0);
    });

    // 3. Back in space: soak up waves at the edges, over land and where they break, and
    // keep the pressure used for this step for the next one.
    const finishPass = (src, next) => grid.pass(next, (x, y) => {
      const xz = cellXZ(x, y).toVar();
      const nn = n * n;
      const xiAt = (dx, dy) => load(src, clamp(x.add(dx), 0, n - 1), clamp(y.add(dy), 0, n - 1)).x.div(nn);
      const z = load(src, x, y).xy.div(nn).toVar();
      const xi = z.x, phi = z.y;
      const steep = length(vec2(xiAt(1, 0).sub(xiAt(-1, 0)), xiAt(0, 1).sub(xiAt(0, -1)))).div(cell.mul(2.0));
      // Crests break once the slope passes ~0.3 (wave steepness ak ~ 0.3, a little under
      // Stokes' limit). Linear waves don't know that, so the energy is taken out here.
      const breaking = smoothstep(0.25, 0.45, steep);
      // In shallow water they break once the wave height reaches ~0.8 of the depth
      // (|xi| ~ 0.4 d), and the last of them runs out in the swash.
      const depth = this.depthAt(xz).toVar();
      const surfBreak = smoothstep(0.3, 0.45, abs(xi).div(max(depth, 0.05)));
      const swash = float(1).sub(smoothstep(0.1, 0.6, depth));
      // sponge: waves die out over the last few tens of metres of the field rather than
      // wrapping round the periodic domain
      const uv = vec2(float(x), float(y)).add(0.5).div(n);
      const e = min(uv, uv.oneMinus()).mul(u.rect.zw);
      const edge = float(1).sub(smoothstep(0.0, u.sponge, min(e.x, e.y)));
      const keep = exp(edge.mul(edge).mul(2.5).add(swash.mul(6.0)).add(breaking.mul(3.0)).add(surfBreak.mul(3.0)).mul(u.dt).negate()).toVar();
      return vec4(xi.mul(keep), phi.mul(keep), load(f.hp, x, y).r.sub(bodyHead(xz)), 0);
    });

    const foamPass = makeFoamPass({ grid, cellXZ, u, load, clampC, inside, cell, shift, self: this });

    const flowPass = makeFlowPass({ grid, cellXZ, inside, load, clampC, shift, u });

    const composePass = makeComposePass({ grid, load, u, surf, self: this });

    // radix-4 stages while they fit, then one radix-2 if needed; the passes alternate
    // between ping and pong, so the chain is fixed: prep -> ping, forward FFT, evolve,
    // inverse FFT, finish
    const stages = [];
    const radix = (Ns) => ((n / Ns) % 4 === 0 ? 4 : 2);
    for (let Ns = 1; Ns < n; Ns *= radix(Ns)) stages.push([Ns, radix(Ns)]);
    const chain = [];
    let src = f.ping, dst = f.pong;
    const fft = (sign) => {
      for (const horizontal of [true, false]) for (const [Ns, R] of stages) {
        chain.push(fftPass(src, dst, Ns, R, horizontal, sign));
        [src, dst] = [dst, src];
      }
    };
    fft(-1);
    chain.push(evolvePass(src, dst));
    [src, dst] = [dst, src];
    fft(1);
    const zero = (fld) => grid.pass(fld, () => vec4(0));
    // index p: the state, foam and flow ping-pong (p = which one is current)
    const flip = [0, 1].map((p) => ({
      prep: prepPass(f.state[p]),
      finish: finishPass(src, f.state[1 - p]),
      foam: foamPass(f.state[1 - p], f.out[p], f.out[1 - p]),
      flow: flowPass(f.flow[p], f.flow[1 - p]),
    }));
    return {
      n, grid, surf, hp: hpPass, chain, flip,
      compose: [0, 1].map((o) => [0, 1].map((fl) => composePass(f.out[o], f.flow[fl]))),
      clear: [...f.state, ...f.out, ...f.flow].map(zero),
      cur: 0, out: 0, flow: 0,
    };
  }

  clear() {
    const r = this.renderer, cfg = this.cfg;
    const prev = r.getRenderTarget();
    cfg.grid.run(cfg.clear);
    const color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(cfg.surf);
    r.clear(true, false, false);
    r.setRenderTarget(prev);
    r.setClearColor(color, alpha);
    cfg.cur = cfg.out = cfg.flow = 0;
    this.age = 0;
    this.priming = null;
    this.bodiesIn = false;
    this.flowLive = false;
    this.surface.uWakeOn.value = 0;
  }

  // The field runs whenever something in the water forces it (boats, or floating objects
  // that move), so there is nothing to switch off: reset() restarts it from still water,
  // e.g. for a new scene.
  reset() {
    this.clear();
  }
  // (kept for old callers: it was always a reset, whatever the value; use reset())
  set enabled(on) {
    this.reset();
  }
  get enabled() {
    return this.surface.uWakeOn.value > 0.5 || !!this.priming;
  }

  // The width a body's patch gets in the field: its own plus the grid's share, as the
  // 3x3 filter gives the hulls.
  bodySigma2(sigma2) {
    return sigma2 + (this.cell * this.cell) / 3;
  }

  // bodies: [{ x, z, volume, sigma2, foam, air, rIn, rOut, ringR, ringRate }] from
  // floaters.js: immersed volume as a pressure patch (m^3), the variance of its footprint
  // (m^2), its foam and aeration sources (1/s, out to rOut m) and the foam ring riding
  // out on a splash's first ring wave (radius m, rate 1/s).
  setBodies(bodies) {
    const count = Math.min(bodies.length, MAX_BODIES);
    for (let i = 0; i < count; i++) {
      const b = bodies[i];
      const s2 = this.bodySigma2(b.sigma2);
      this.bodyA[i].set(b.x, b.z, 1 / (2 * s2), b.volume / (2 * Math.PI * s2));
      this.bodyB[i].set(b.foam || 0, b.air || 0, b.rIn || 1, b.rOut || 1);
      this.bodyC[i].set(b.ringR || 0, b.ringRate || 0, 0, 0);
    }
    this.u.bodies.value = count;
  }

  setHulls(hulls) {
    const count = Math.min(hulls.length, MAX_BOATS);
    for (let i = 0; i < count; i++) {
      const h = hulls[i];
      this.hullA[i].set(h.x, h.z, h.dirX, h.dirZ);
      this.hullB[i].set(h.halfLength, h.halfBeam, h.draft, h.speed);
      this.hullC[i].set(h.wash ?? 1, 0, 0, 0);
    }
    this.u.count.value = count;
  }

  // One exact step of dt for the hulls set with setHulls().
  step(dt, compose = true) {
    const u = this.u, cfg = this.cfg;
    this.age += dt;
    this.time += dt;
    // a hull's pressure is eased in over a couple of seconds the first time round
    const t = Math.min(this.age / 2, 1);
    u.ramp.value = t * t * (3 - 2 * t);
    u.fresh.value = this.bodiesIn ? 0 : 1;
    this.bodiesIn = u.bodies.value > 0;
    u.dt.value = dt;
    u.time.value = this.time;
    const p = cfg.flip[cfg.cur];
    const passes = [cfg.hp, p.prep, ...cfg.chain, p.finish, p.foam];
    cfg.cur = 1 - cfg.cur;
    cfg.out = cfg.cur;   // the foam ping-pongs in step with the state
    if (u.count.value > 0 || this.flowLive) {
      // (only while boats are about, and a minute after)
      this.flowLive = u.count.value > 0;
      passes.push(cfg.flip[cfg.flow].flow);
      cfg.flow = 1 - cfg.flow;
    }
    // (compose: false leaves out the shading pass; a track replay composes once at the end)
    if (compose) passes.push(cfg.compose[cfg.out][cfg.flow]);
    cfg.grid.run(passes);
    u.shift.value.set(0, 0);   // the scroll applies to the first step only
  }

  // hulls: [{ x, z, dirX, dirZ, halfLength, halfBeam, draft, speed, wash, past(t) }]; draft is
  // the hull's pressure head in metres of water, past(t) its pose t seconds ago.
  // bodies: floating objects, see setBodies(); body.active says it is stirring the water.
  update(dt, center, hulls, bodies = []) {
    if (!(dt > 0)) return;
    if (this.rate > 0) {
      this._owed += dt;
      if (this._owed < 0.95 / this.rate) return;
      dt = this._owed;
      this._owed = 0;
    }
    dt = Math.min(dt, 0.1);   // the step is exact at any dt; this just bounds a stall
    const [n, size] = hulls.length ? this.big : this.small;
    this.configure(n, size);
    const u = this.u;
    // keep the field centred on the view, snapped to whole cells so it doesn't smear
    const ox = Math.round(center.x / this.cell) * this.cell - this.size / 2;
    const oz = Math.round(center.z / this.cell) * this.cell - this.size / 2;
    if (Number.isNaN(this.origin.x) || this.age === 0) this.origin.set(ox, oz);
    u.shift.value.set(Math.round((ox - this.origin.x) / this.cell), Math.round((oz - this.origin.y) / this.cell));
    this.origin.set(ox, oz);
    u.rect.value.set(this.origin.x, this.origin.y, this.size, this.size);

    // Nothing to do while no boat is in the field, no floating object is stirring it and
    // the last waves have died away (the sponge and damping take them down within ~30 s):
    // stop stepping and leave a flat field. Coming back, a boat replays its track as if it
    // had just appeared, and objects already afloat start out sitting in their dips.
    const half = this.size / 2 - 20;
    const inField = (p) => Math.abs(p.x - center.x) < half && Math.abs(p.z - center.z) < half;
    const near = bodies.filter(inField);
    const busy = hulls.some(inField) || near.some((b) => b.active);
    this.idle = busy ? 0 : (this.idle ?? 0) + dt;
    if (this.idle > 30) {
      if (this.age > 0) this.clear();
      this.surface.uWakeRect.value.copy(u.rect.value);
      return;
    }

    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    this.setBodies(near);
    // Boats that have just appeared were already under way: replay the last few
    // seconds of their tracks so the scene starts with their wakes fully formed,
    // instead of every hull dropping into flat water and sending out a ring. The
    // replay is spread over a few frames (the wake stays hidden meanwhile) and runs
    // on until it has caught up with the boats.
    if (this.age === 0 && !this.priming && hulls.length && hulls.every((h) => h.past)) {
      this.priming = { t: -this.primeSeconds, clock: 0 };
    }
    if (this.priming) {
      const pr = this.priming;
      pr.clock += dt;
      const h = Math.min(0.1, 0.7 / Math.max(1, ...hulls.map((x) => x.speed)));
      for (let k = 0; k < 10 && pr.t < pr.clock - 1e-6; k++) {
        const step = Math.min(h, pr.clock - pr.t);
        pr.t += step;
        this.setHulls(hulls.map((hull) => hull.past(pr.clock - pr.t)));
        this.step(step, false);
      }
      // (one shading pass for the replayed steps: each step's own was overwritten unused)
      const cfg = this.cfg;
      cfg.grid.run([cfg.compose[cfg.out][cfg.flow]]);
      if (pr.t >= pr.clock - 1e-6) this.priming = null;
      this.surface.uWakeOn.value = this.priming ? 0 : 1;
    } else {
      this.setHulls(hulls);
      this.step(dt);
      this.surface.uWakeOn.value = 1;
    }
    r.setRenderTarget(prevTarget);
    this.surface.uWake.value = this.cfg.surf.texture;
    this.surface.uWakeRect.value.copy(u.rect.value);
  }
}
