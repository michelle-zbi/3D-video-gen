import * as THREE from 'three/webgpu';
import { floor, length, max } from 'three/tsl';
import { splashMaterial } from './splashMaterial.js';
import { Sheets } from './Sheets.js';

// Spray thrown up where an object hits the water. A pool of droplets on the CPU
// (ballistic, with air drag), drawn as small billboards stretched along their motion
// (the streak a drop leaves in ~1/40 s); each stands for a clump of drops or a piece of
// ligament. All of it scales with the impact speed vIn and
// the energy E the slam takes out (floaters.js); one droplet clump per ~9 J.
//   crown  a sheet thrown up and out round the rim as the object goes in, steep and
//          fast at first, lower and slower as the plunge slows (~0.15 s); its rim
//          breaks into ligaments (fingers) that shed the fastest drops
//   sheet  flat, fast spray squirted sideways from under a flat face
//   jet    the rebound (Worthington) jet when the air cavity behind the object
//          closes, a few hundred ms later: a narrow column that falls back in drops
//   spray  small bursts when a floating object slams back down (secondary splashes)
// Droplets die when they fall back to the water level.

export class Splash {
  // rand: the random-number source (the harness passes a seeded one, so its runs repeat)
  constructor(sky, { max = 8000, puff = false, rand = Math.random } = {}) {
    this.max = max;
    this.rand = rand;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.data = new Float32Array(max * 2);   // size, alpha (0 = dead)
    this.drag = new Float32Array(max);       // 1/s
    this.grav = new Float32Array(max).fill(1);   // gravity share (mist hangs in the air)
    this.op = new Float32Array(max).fill(1);     // opacity (a mist is thin)
    this.floor = new Float32Array(max);      // water level it falls back to
    this.life = new Float32Array(max);
    this.fade = new Float32Array(max);       // 1/s: how fast a clump thins out
    this.next = 0;
    this.live = 0;
    this.pending = [];   // emissions spread over time (crown, jet)
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3);
    this.aVel = new THREE.InstancedBufferAttribute(this.vel, 3);
    this.aData = new THREE.InstancedBufferAttribute(this.data, 2);
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iVel', this.aVel);
    g.setAttribute('iData', this.aData);
    g.instanceCount = 0;
    this.geometry = g;
    this.points = new THREE.Mesh(g, splashMaterial(sky, { puff }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.points.visible = false;
    this.sheets = new Sheets(sky, rand);
    this.impacts = [];
    this.object = new THREE.Group();
    this.object.add(this.points, this.sheets.mesh);
  }

  // (size < 0: a puff of mist, drawn as a soft veil rather than drops; splashMaterial)
  spawn(x, y, z, vx, vy, vz, size, drag, floor, fade = 0.35, grav = 1, op = 1) {
    if (!(Math.abs(size) > 0)) return;
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.data[i * 2] = size;
    this.data[i * 2 + 1] = 1;
    this.drag[i] = drag;
    this.grav[i] = grav;
    this.op[i] = op;
    this.floor[i] = floor;
    this.life[i] = 0;
    this.fade[i] = fade;
    this.geometry.instanceCount = Math.max(this.geometry.instanceCount, i + 1);
  }

  // An object of the given radius (m) hit the water level y at (x, z) at vIn (m/s),
  // losing energy E (J) to the water. jetDelay: when its cavity closes (s).
  // Objects smaller than a crate (radius under 0.7 m) throw smaller clumps, each
  // carrying less energy (as the clump's mass, ~size^3), so a small splash still shows.
  burst(x, y, z, { vIn, energy, radius, jetDelay = 0.4 }) {
    const k = Math.min(Math.max(radius / 0.7, 0.18), 1);
    const n = Math.min(Math.round(energy / (9 * k * k * k)), this.max * 0.6);
    if (n < 6) return;
    // How long the crown is fed: while the object's leading face sinks its own size, the
    // water it pushes aside goes up the sheet; it slows as the plunge decelerates. Taken as
    // ~0.6 of the free-fall time over the object's diameter, sqrt(2 D / g) (0.23 s for a
    // crate, 0.07 s for a pineapple): Froude scaling, as the sheet is driven by inertia
    // and gravity (We = rho v^2 D / sigma is ~1e5 for both, so surface tension only
    // decides how the rim breaks up, not the sheet's size).
    const te = 0.6 * Math.sqrt((4 * radius) / 9.81);
    const strength = Math.min(1, Math.max(0.35, vIn / 8));
    // Small objects throw lower crowns than vIn alone says: their sheet is thinner and
    // tears into drops sooner, so it loses its speed to the break-up early. An empirical
    // size factor, (R / 0.7 m)^0.3 (a pineapple's crown ~0.3 m high at 6 m/s, a crate's
    // ~2-3 m at 11 m/s), matched by eye to footage of stones and fruit dropped in.
    const sz = Math.min(1, Math.max(0.4, Math.pow(radius / 0.7, 0.3)));
    vIn *= sz;
    // for the surface (Ocean.js splashRipples): the short ring waves, and where the spray
    // comes back down (out to ~the rim drops' reach, U^2 sin 2a / g less some air drag)
    if (this.impacts.length >= 8) this.impacts.shift();
    this.impacts.push({ x, z, t0: this.sheets.time, strength, L: radius, drops: Math.min(1, vIn / 6), rIn: radius * 1.1, rOut: radius + Math.min(0.28 * vIn * vIn / 9.81, 5) + 0.3 });
    // the sheet lives until its rim has fallen back: ~2 U sin(a) / g
    this.sheets.add({ x, y, z, speed: vIn, radius, kind: 0, te, strength, life: te + (1.5 * vIn * 0.75) / 9.81 + 0.15 });
    // ligaments: the crown's rim breaks into fingers (as the sheet's, sheetMaterial)
    const fingers = Array.from({ length: Math.round(20 + 8 * radius) }, () => this.rand() * Math.PI * 2);
    this.pending.push({ t: 0, kind: 'crown', dur: te, age: 0, x, y, z, vIn, n: Math.round(n * 0.88), radius, fingers, k });
    if (vIn > 3) {
      // the jet thrown up when the air cavity pinches off (Worthington jet; Gekle &
      // Gordillo 2010, JFM 663): taken as leaving at 0.6 vIn, so it stands about a third
      // as high as the object fell, from a cavity neck ~ a quarter of the object across
      const V = 0.6 * vIn;
      this.sheets.add({ x, y, z, speed: V, radius, kind: 1, te: 0.25, jetR: 0.22 * radius, strength: 1, delay: jetDelay, life: 0.25 + (2 * V) / 9.81 });
      this.pending.push({ t: jetDelay, kind: 'jet', dur: 0.3, age: 0, x, y, z, vIn: V / 0.8, n: n - Math.round(n * 0.88), radius, k });
    }
    this.points.visible = true;
  }

  // A floating object that bobbed up out of the water slamming back down at w (m/s): a
  // small crown of its own (the same sheet, slower and lower) and a few drops off its rim.
  slam(x, y, z, radius, w) {
    const te = 0.6 * Math.sqrt((4 * radius) / 9.81);
    this.sheets.add({ x, y, z, speed: w, radius, kind: 0, te, strength: Math.min(1, w / 8), life: te + (1.5 * w * 0.75) / 9.81 + 0.15 });
    const k = Math.min(Math.max(radius / 0.7, 0.18), 1);
    const fingers = Array.from({ length: Math.max(8, Math.round(2 * Math.PI * radius * 3.5)) }, () => this.rand() * Math.PI * 2);
    this.pending.push({ t: 0, kind: 'crown', dur: te, age: 0, x, y, z, vIn: w, n: Math.min(Math.round(40 * radius * w * w * k), 400), radius, fingers, k });
    this.points.visible = true;
  }

  // A small burst where a floating object slams back down at w (m/s) through the surface.
  spray(x, y, z, radius, w) {
    const n = Math.min(Math.round(12 * radius * (w - 1) * (w - 1)), 200);
    const R = this.rand;
    for (let k = 0; k < n; k++) {
      const a = R() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const r0 = radius * (0.9 + 0.3 * R());
      this.spawn(x + ca * r0, y + 0.05, z + sa * r0, ca * w * (0.3 + 0.5 * R()), w * (0.4 + 0.8 * R()), sa * w * (0.3 + 0.5 * R()), 0.06 + 0.1 * R(), 0.5 + R(), y - 0.3);
    }
    if (n) this.points.visible = true;
  }

  // A wave slapping the side of a floating object (or the object slamming down) at a
  // relative speed un (m/s): a small sheet thrown up off the face toward (ax, az), or all
  // round for a slam. Size and count scale with un^2 (the energy of the slap).
  slap(x, y, z, radius, ax, az, un, all) {
    const R = this.rand;
    const k = Math.min(Math.max(radius / 0.7, 0.3), 1);
    const n = Math.min(Math.round((6 + 12 * radius * un * un) * k), all ? 60 : 90);
    for (let k = 0; k < n; k++) {
      let a;
      if (all) a = R() * Math.PI * 2;
      else a = Math.atan2(az, ax) + (R() - 0.5) * 1.6;
      const ca = Math.cos(a), sa = Math.sin(a);
      const sp = un * (1.5 + 2.5 * R());   // slamming jets leave faster than the face meets the water
      const elev = 0.9 + 0.5 * R();   // steep: a sheet running up the face
      this.spawn(x + ca * radius * (0.95 + 0.1 * R()), y + 0.03, z + sa * radius * (0.95 + 0.1 * R()),
        ca * sp * Math.cos(elev), sp * Math.sin(elev), sa * sp * Math.cos(elev), (0.035 + 0.06 * R() * Math.min(un, 2)) * Math.sqrt(k), 0.6 + 1.2 * R(), y - 0.2);
    }
    this.points.visible = true;
  }

  // Surf hitting a rock face (the shore waves' crest reaching the islet or the reef):
  // (x, y, z) the foot of the face at the water, (nx, nz) its outward normal (towards the
  // sea), a the crest's amplitude (m), w the width of face hit (m). The water shoots up
  // the face as a sheet that breaks into ligaments and a cloud of drops, mm to cm, on
  // ballistic arcs over a second or two, densest at the core and thinning to scattered
  // beads at the edges, plus a fine mist that hangs, drifts and fades. The rise follows
  // the impact: v0 = sqrt(2 g H), with H ~ 2.5 x the wave height for a breaker slamming
  // into a steep face, so a set wave throws spray several metres up and a small one only
  // splashes. (Drops drawn as in Ultra-Water's Spray.js: never under ~1.6 px, faded by
  // their coverage instead, so distant ones don't flicker.)
  // rand: optional random-number source (deterministic runs: the rock lab's bursts)
  surge(x, y, z, nx, nz, a, w = 3, rand = null) {
    const H = Math.min(Math.max(5 * a, 0.25), 7);
    const n = Math.min(Math.round(900 * Math.min(a / 0.7, 1.4) ** 2 * (w / 3)), this.max * 0.25);
    if (n < 10) return;
    this.pending.push({ t: 0, kind: 'surge', dur: 0.35, age: 0, x, y, z, nx, nz, v0: Math.sqrt(2 * 9.81 * H), n, w, rand });
    this.points.visible = true;
  }

  // A plunging breaker's lip landing (the shore waves' break point, main.js surfBursts; surfBurst):
  // (x, y, z) the crest, (dx, dz) the direction the wave runs (shoreward), a its amplitude,
  // w the stretch of crest. The lip's impact throws a splash-up about as high as the wave
  // (Peregrine 1983: the splash-up rises to ~the breaker height) of clumped, aerated
  // water, plus spray drifting off its top: big white clumps, read from far off as a burst
  // of whitewater, not the fine drops a rock face sheds.
  // (rand: optional random-number source, for repeatable runs: the rock lab's bursts)
  // fine: torn spray and mist instead of clumps of froth (the breaker lips' tip and landing,
  // BreakerLips.js): more, smaller drops drawn out into streaks, and a faint drifting mist
  surfBurst(x, y, z, dx, dz, a, w = 5, rand = null, fine = false) {
    const n = Math.min(Math.round(200 * Math.min(a / 0.6, 1.8) * (w / 5) * (fine ? 1.5 : 1)), fine === 'fan' ? 900 : fine ? 600 : 450);
    if (n < 8) return;
    this.pending.push({ t: 0, kind: 'burst', dur: 0.6, age: 0, x, y, z, nx: dx, nz: dz, v0: Math.sqrt(2 * 9.81 * Math.min(2.6 * a + 0.3, 5)), n, w, rand, fine });
    this.points.visible = true;
  }

  // The plume a set wave throws up a rock's seaward face (RockBurst.js): the defining moment
  // of waves on rocks (refs: Porto Moniz, Austevoll, Kalaloch). Not a few drops but a white
  // mass: the green water hitting the face turns into a sheet that shoots 3-8 m straight up,
  // fans out and tears into lumps, drops and a drifting mist, then falls back as rain on the
  // foam. Particles stand for clouds of drops (optically thick: white, self-shadowed, glowing
  // against the light), from metre-sized lumps at the core to fine drops round its edge and
  // mist puffs hanging off its top. (x, y, z) the face, (nx, nz) into the rock, H its height
  // (m), w the width of face hit (m). n: particles (quality: the pool's size caps it)
  // (k 0..1: how hard the slam; a light one throws drops, not lumps or mist: lumps of a
  // small slam floated over the rocks as cotton balls)
  plume(x, y, z, nx, nz, H, w = 4, rand = null, n = 2400, k = 1) {
    n = Math.min(n, Math.round(this.max * 0.3));
    // (its jets: the sheet tears into a few fingers that shoot out of the mass, so its
    // outline is ragged, never a smooth column or a ball)
    const R = rand || this.rand, fingers = [];
    for (let i = 0; i < 9; i++) fingers.push({ fan: (R() - 0.5) * 1.1, lean: 0.05 + 0.35 * R(), sp: 0.8 + 0.4 * R(), off: (R() - 0.5) * 1.2 });
    this.pending.push({ t: 0, kind: 'plume', dur: 0.55, age: 0, x, y, z, nx, nz, v0: Math.sqrt(2 * 9.81 * H), H, n, w, rand, fingers, k: Math.min(Math.max((k - 0.1) / 0.5, 0), 1) });
    this.points.visible = true;
  }

  emitPlume(j, count) {
    const R = j.rand || this.rand, g = () => R() + R() + R() - 1.5;
    const s = Math.min(j.age / j.dur, 1);
    const tx = -j.nz, tz = j.nx;
    for (let k = 0; k < count; k++) {
      // the sheet rises from a line along the face, densest where the crest hits square on
      // (most of it in the fingers, the rest the mass between them)
      const f = R() < 0.6 ? j.fingers[(R() * j.fingers.length) | 0] : null;
      const off = f ? (f.off + g() * 0.15) * j.w : g() * 0.75 * j.w, core = Math.exp(-((off / (0.55 * j.w)) ** 2));
      const x = j.x + tx * off + j.nx * (R() - 0.6) * 0.8, z = j.z + tz * off + j.nz * (R() - 0.6) * 0.8;
      // the first water up is the fastest; off the core it rises less
      const v = j.v0 * (1 - 0.35 * s) * (0.5 + 0.5 * core) * (f ? f.sp * (0.85 + 0.3 * R()) : 0.6 + 0.45 * R());
      // near vertical, leaning a little over the rock (the crest's momentum) and fanning out
      // sideways as it rises
      const lean = f ? f.lean + 0.06 * g() : 0.12 + 0.18 * R(), fan = f ? f.fan + 0.12 * g() : g() * 0.35 + off / j.w * 0.25;
      const vx = (j.nx * lean + tx * fan) * v, vz = (j.nz * lean + tz * fan) * v, vy = v;
      const kind = R();
      if (kind < 0.42 * j.k) {
        // lumps of the torn sheet: white masses (drawn as lumps of froth, splashMaterial)
        // (see-through toward its edges and in the fingers: only the core is solid white)
        this.spawn(x, j.y + 0.2 * R(), z, vx, vy, vz, 0.45 + 0.7 * R() * (0.4 + 0.6 * core), 0.3 + 0.35 * R(), j.y - 0.4, 0.6 + 0.3 * R(), 1, f ? 0.45 + 0.3 * core : 0.55 + 0.45 * core);
      } else if (kind < 0.86 || j.k < 0.5) {
        // drops round its edge, thrown highest and farthest, streaked by their motion
        // (small: at 20-40 m a clump over ~0.1 m is drawn as a soft white disc, popcorn)
        // (a fringe: the fastest drops fly out past the mass, the spiky edge of the refs' plumes)
        const fr = 1.15 + 0.4 * R();
        this.spawn(x, j.y + 0.3 * R(), z, vx * fr * 1.2, vy * fr, vz * fr * 1.2, 0.03 + 0.05 * R() * R(), 0.15 + 0.25 * R(), j.y - 0.4, 0.4, 1, 0.75);
      } else {
        // mist: the finest drops braked at once, a veil hanging along the column and drifting
        // off over the rock with the wind, thinning over a few seconds
        const hh = j.H * (0.25 + 0.75 * R()) * (0.6 + 0.4 * core);
        this.spawn(x, j.y + hh * 0.5, z, vx * 0.25 + j.nx * 0.6, vy * 0.35, vz * 0.25 + j.nz * 0.6, -(1.2 + 2.0 * R()) * (0.6 + 0.4 * j.H / 6), 1.4 + R(), j.y - 3, 1.1, 0.12, (0.06 + 0.06 * R()) * j.k);
      }
    }
  }

  emitBurst(j, count) {
    const R = j.rand || this.rand, g = () => R() + R() + R() - 1.5;
    const s = Math.min(j.age / j.dur, 1);
    const tx = -j.nz, tz = j.nx;
    for (let k = 0; k < count; k++) {
      const off = g() * 0.7 * j.w;
      const x = j.x + tx * off + j.nx * (R() - 0.3) * 1.2, z = j.z + tz * off + j.nz * (R() - 0.3) * 1.2;
      const v = j.v0 * (1 - 0.4 * s) * (0.5 + 0.6 * R());
      if (j.fine === 'fan') {
        // a slam on a rock face (RockBurst): a sheet thrown up the face, standing near
        // vertical and fanning out sideways as it rises (the face's own width and the
        // water's sideways speed), torn into drops; its fine end hangs as mist and drifts
        // over the rock with the wind
        const elev = 1.12 + 0.38 * R(), ho = v * Math.cos(elev), fan = g() * 1.4;
        // (no mist: from above, the puffs and veils it shed sat on the water as grey smoke
        // and soft dots; the drops alone read as the torn sheet)
        this.spawn(x, j.y, z, j.nx * ho + tx * (fan * v * 0.22), v * Math.sin(elev) * 1.1, j.nz * ho + tz * (fan * v * 0.22), 0.04 + 0.12 * R() * R(), 0.25 + 0.35 * R(), j.y - 1.5, 0.5, 1, 0.85);
      } else if (j.fine) {
        const elev = 0.7 + 0.7 * R(), ho = v * Math.cos(elev);
        // ('drops': a rock slam's, RockBurst.js, without the mist puffs)
        if (j.fine === 'drops' || R() < 0.92) {
          // torn spray: small, fast drops (streaked by their motion)
          this.spawn(x, j.y, z, j.nx * ho * 1.2 + tx * g() * 0.8, v * Math.sin(elev) * 1.1, j.nz * ho * 1.2 + tz * g() * 0.8, (j.fine === 'drops' ? 0.04 + 0.1 * R() * R() : 0.07 + 0.16 * R() * R()), 0.25 + 0.4 * R(), j.y - 1.5, 0.45, 1, 0.8);
        } else {
          // mist: a faint, slow veil drifting shoreward off the top
          this.spawn(x, j.y + 0.4 * R(), z, j.nx * (0.8 + R()), v * (0.25 + 0.3 * R()), j.nz * (0.8 + R()), 0.45 + 0.5 * R(), 1.6 + R(), j.y - 2.5, 0.6, 0.12, 0.09);
        }
      } else if (R() < 0.8) {
        // clumps of aerated water thrown up and forward over the lip
        const elev = 0.9 + 0.5 * R(), ho = v * Math.cos(elev);
        this.spawn(x, j.y, z, j.nx * ho + tx * g() * 0.6, v * Math.sin(elev), j.nz * ho + tz * g() * 0.6, 0.3 + 0.45 * R(), 0.4 + 0.6 * R(), j.y - 1.2, 0.6);
      } else {
        // spray and mist off the top, hanging and drifting shoreward
        this.spawn(x, j.y + 0.3 * R(), z, j.nx * (0.6 + R()), v * (0.5 + 0.4 * R()), j.nz * (0.6 + R()), 0.35 + 0.6 * R(), 1.2 + 0.8 * R(), j.y - 2.5, 0.5 + 0.3 * R(), 0.08, 0.2);
      }
    }
  }

  emit(j, count) {
    if (j.kind === 'surge') { this.emitSurge(j, count); return; }
    if (j.kind === 'burst') { this.emitBurst(j, count); return; }
    if (j.kind === 'plume') { this.emitPlume(j, count); return; }
    const R = this.rand;
    // how far through its emission this burst is: the crown starts steep and fast and
    // slumps as the plunge slows (the sheet's launch law, sheetMaterial); the jet starts
    // with its fastest, thinnest tip
    const s = Math.min(j.age / j.dur, 1);
    for (let k = 0; k < count; k++) {
      if (j.kind === 'crown') {
        // most drops leave from the rim's fingers (ligaments pinching off), the rest
        // as a fine spray off the sheet and, low and fast, squirted out from under the face
        const lig = R() < 0.55;
        const a = lig ? j.fingers[(R() * j.fingers.length) | 0] + (R() - 0.5) * 0.08 : R() * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const sheet = !lig && R() < 0.35;
        const r0 = j.radius * (1.0 + 0.1 * R());
        const speed = j.vIn * (sheet ? 0.55 + 0.5 * R() : (0.75 - 0.4 * s) * (0.75 + 0.3 * R()) * (lig ? 1.05 : 0.9));
        // launch angle above horizontal: the crown wall ~60-75 degrees, the sheet ~10
        const elev = sheet ? 0.12 + 0.2 * R() : (1.25 - 0.45 * s) + (R() - 0.5) * 0.25;
        const up = speed * Math.sin(elev), out = speed * Math.cos(elev);
        // clumps of drops: ligament drops are the biggest (~ the rim's thickness)
        const size = sheet ? 0.04 + 0.06 * R() : lig ? 0.06 + 0.12 * R() * R() : 0.04 + 0.08 * R();
        const drag = sheet ? 1.2 + 1.5 * R() : 0.3 + 0.9 * R();
        this.spawn(j.x + ca * r0, j.y + 0.05 * j.k, j.z + sa * r0, ca * out, up, sa * out, size * j.k, drag, j.y - 0.6);
        // and the finest drops, a mist torn off the sheet: braked at once by the air, it
        // hangs over the splash, drifts and thins out within a second or two
        if (R() < 0.08) {
          const ms = 0.1 + 0.12 * R();
          this.spawn(j.x + ca * r0 * 1.2, j.y + 0.2 * j.k + 0.5 * R() * j.k, j.z + sa * r0 * 1.2, ca * out * 0.3, up * 0.35, sa * out * 0.3, -(0.5 + 0.7 * R()) * j.k, 2.5 + R(), j.y - 1, 0.9, 0.08, ms * 0.35);
        }
      } else {
        // the jet: a narrow column, fastest first, that frays and breaks into drops; its
        // tip throws the biggest ones
        const a = R() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const r0 = j.radius * 0.2 * Math.sqrt(R());
        const tip = s < 0.15;
        const up = j.vIn * (0.8 - 0.5 * s) * (0.8 + 0.2 * R());
        const side = (tip ? 0.8 : 0.35) * R();
        const size = tip ? 0.06 + 0.08 * R() : 0.03 + 0.05 * R();
        this.spawn(j.x + ca * r0, j.y + 0.1 * j.k, j.z + sa * r0, ca * side, up, sa * side, size * j.k, 0.1 + 0.4 * R(), j.y - 0.6);
      }
    }
  }

  emitSurge(j, count) {
    const R = j.rand || this.rand, g = () => R() + R() + R() - 1.5;   // ~normal, sd 0.5
    const s = Math.min(j.age / j.dur, 1);
    const tx = -j.nz, tz = j.nx;   // along the face
    for (let k = 0; k < count; k++) {
      // across the face: concentrated at the core (where the crest hits square on)
      const off = g() * 0.6 * j.w;
      const core = Math.exp(-((off / (0.5 * j.w)) ** 2));
      const x = j.x + tx * off, z = j.z + tz * off;
      const kind = R();
      // the first water is the fastest; off the core it rises less
      const v = j.v0 * (1 - 0.45 * s) * (0.55 + 0.45 * core) * (0.75 + 0.35 * R());
      if (kind < 0.62) {
        // drops off the sheet: steep, a little out to sea, spreading as they rise
        const elev = 1.2 + 0.3 * R(), az = g() * 0.5;
        const ho = v * Math.cos(elev), ca = Math.cos(az), sa = Math.sin(az);
        const dx = j.nx * ca + tx * sa, dz = j.nz * ca + tz * sa;
        this.spawn(x, j.y + 0.2 * R(), z, dx * ho, v * Math.sin(elev), dz * ho, 0.03 + 0.05 * R() * R(), 0.25 + 0.5 * R(), j.y - 0.3, 0.5);
      } else if (kind < 0.75) {
        // ligaments pinching off the sheet's rim: the biggest drops, highest
        const elev = 1.3 + 0.2 * R();
        this.spawn(x, j.y + 0.3, z, j.nx * v * Math.cos(elev), v * 1.05 * Math.sin(elev), j.nz * v * Math.cos(elev), 0.06 + 0.07 * R(), 0.15 + 0.2 * R(), j.y - 0.3, 0.4);
      } else {
        // mist: fine droplets, strongly braked, that hang over the rock and drift off,
        // fading within a couple of seconds
        const up = v * (0.3 + 0.5 * R());
        this.spawn(x + j.nx * R(), j.y + 0.3 + R() * 0.8 * (j.v0 * j.v0 / 19.6), z + j.nz * R(),
          j.nx * (0.4 + 0.8 * R()) + tx * g(), up * 0.4, j.nz * (0.4 + 0.8 * R()) + tz * g(), 0.02 + 0.03 * R(), 3 + 3 * R(), j.y - 0.3, 1.2 + 0.8 * R());
      }
    }
  }

  // Fill Ocean.uniforms.impact (the surface's splash ripples); kField: the wake field's
  // highest wavenumber (1/m).
  setRipples(imp, kField) {
    const T = this.sheets.time;
    this.impacts = this.impacts.filter((m) => T - m.t0 < 8);
    imp.count.value = this.impacts.length;
    imp.kField.value = kField;
    this.impacts.forEach((m, i) => {
      imp.a.array[i].set(m.x, m.z, T - m.t0, m.strength);
      imp.b.array[i].set(m.L, m.drops, m.rIn, m.rOut);
    });
  }

  update(dt) {
    this.sheets.update(dt);
    if (!this.points.visible) return;
    for (let k = this.pending.length - 1; k >= 0; k--) {
      const j = this.pending[k];
      j.t -= dt;
      if (j.t > 0) continue;
      // spread the emission evenly over its duration
      const left = Math.max(j.dur - j.age, 1e-3);
      const count = Math.round(j.n * Math.min(1, dt / left));
      this.emit(j, count);
      j.n -= count;
      j.age += dt;
      if (j.n <= 0 || j.age >= j.dur) this.pending.splice(k, 1);
    }
    let live = 0, top = 0;
    const P = this.pos, V = this.vel, D = this.data;
    const n = this.geometry.instanceCount;
    for (let i = 0; i < n; i++) {
      if (D[i * 2 + 1] <= 0) continue;
      const f = Math.exp(-this.drag[i] * dt);
      V[i * 3] *= f; V[i * 3 + 2] *= f;
      V[i * 3 + 1] = V[i * 3 + 1] * f - 9.81 * this.grav[i] * dt;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      this.life[i] += dt;
      // clumps spread a little and thin out as they fly
      D[i * 2] *= 1 + 0.15 * dt;
      const fall = P[i * 3 + 1] < this.floor[i] && V[i * 3 + 1] < 0;
      D[i * 2 + 1] = fall || this.life[i] > 4 ? 0 : Math.exp(-this.life[i] * this.fade[i]) * this.op[i];
      if (D[i * 2 + 1] > 0) { live++; top = i + 1; }
    }
    this.live = live;
    if (!this.pending.length && this.next <= top) this.geometry.instanceCount = top;
    // (uploaded only when they change, and only the live part: three.js re-uploads a
    // DynamicDrawUsage buffer every frame whether or not it changed, 20000 drops' worth)
    const top3 = Math.max(top, 1);
    for (const [at, k] of [[this.aPos, 3], [this.aVel, 3], [this.aData, 2]]) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, top3 * k);
      at.needsUpdate = true;
    }
    this.points.visible = live > 0 || this.pending.length > 0;
    if (!this.points.visible) { this.next = 0; this.geometry.instanceCount = 0; }
  }
}
