// The white mass a big wave throws up a rock face when it slams into it, part (b) of the
// rock lab, drawn with the surf's own spray pool (Splash with puff: true, shared with the
// breakers' lip bursts): lumpy clumps of aerated water thrown up the face (Splash.surfBurst)
// and the drops, ligaments and see-through mist round them (Splash.surge).
//
// Driven by the rock patches (RockPatch.js): each frame they report, per 8 x 8 block of
// cells, the strongest momentum flux into the rock, q = d u_n^2 (u_n the flow along the
// bed's rise on a steep face), where it is and which way the face looks. A block fires when
// q passes a threshold while rising; its height comes from the measure: the water is
// thrown up the face at u_n plus the head of the water behind it, which for these surging
// breakers on near-vertical faces is about 2-3 x the wave height (the run-up of a surging
// wave on a steep face, EurOtop's R2% bound of ~2.5 Hm0 on rough slopes, and the green-water
// jets measured on vertical walls, Bullock et al. 2007).
// Deterministic: its own seeded random numbers, and the events come from the simulation.

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class RockBurst {
  // spray: the surf's spray pool (a Splash made with puff: true)
  // plumes: the white plume off the face (Splash.plume); plumeN its particles at full strength
  constructor(spray, { seed = 7, plumes = true, plumeN = 2400 } = {}) {
    this.spray = spray;
    this.plumes = plumes;
    this.plumeN = plumeN;
    this.seed = seed;
    this.reset();
  }

  // start over (same seed): the harness's runs are then repeatable
  reset() {
    this.rand = mulberry32(this.seed);
    this.last = new Map();   // block key -> { t: time it last fired, pi, bx, by }
    this.prevQ = new Map();
    this.time = 0;
    this.fired = 0;
    this.log = [];
  }

  // events: [{ key, pi, bx, by, q, x, z, eta, nx, nz, un, d }] from RockPatches.impacts(),
  // or null when no readback finished this frame (poll)
  handle(events) {
    if (!events) return;
    for (const e of events) {
      const prev = this.prevQ.get(e.key) ?? 0;
      this.prevQ.set(e.key, e.q);
      if (e.q < 0.9 || e.q < prev * 1.05) continue;
      if (this.time - (this.last.get(e.key)?.t ?? -1e9) < 2.5) continue;
      // the neighbours of a block that just fired are the same slam
      let near = false;
      for (const l of this.last.values()) {
        if (this.time - l.t < 0.6 && l.pi === e.pi && Math.hypot(e.bx - l.bx, e.by - l.by) < 1.6) near = true;
      }
      if (near) continue;
      this.last.set(e.key, { t: this.time, pi: e.pi, bx: e.bx, by: e.by });
      this.fire(e);
    }
    // a block that dropped out of the readback (q under 0.5) starts from 0 again: a stale
    // high prevQ made its next slam's first frame fail the rising test
    const seen = new Set(events.map((e) => e.key));
    for (const k of this.prevQ.keys()) if (!seen.has(k)) this.prevQ.delete(k);
  }

  // one slam: H, how high the white water goes (m above the water there)
  fire(e) {
    const R = this.rand;
    const strength = Math.min(1, (e.q - 0.9) / 6);
    const H = Math.min(6, Math.max(1.6, (e.un * e.un) / (2 * 9.81) * 2.6 + e.d * 2.0) * (0.85 + 0.5 * strength));
    const w = 3 + 3.5 * strength;           // width of the face hit (m)
    // clumps up the face and over its top (n: into the rock); the splash-up's height is
    // 2.6 a + 0.3 in surfBurst
    // (fine: torn sheets of drops streaked by their motion, and the mist they shed drifting
    // off the top; the lumpy clumps of a plunging lip read here as cotton balls floating
    // free of the rock, Kalaloch's slams are a fan of spray, not lumps)
    this.spray.surfBurst(e.x - e.nx * 0.4, e.eta, e.z - e.nz * 0.4, e.nx, e.nz, (H - 0.3) / 2.6, w, R, 'drops');
    // and the slam's sheet: a vertical fan up the face, its mist drifting over the rock
    // (about twice the water of the torn spray alone; a slam on Kalaloch's basalt throws a
    // wall of white higher than the rock)
    this.spray.surfBurst(e.x - e.nx * 0.3, e.eta, e.z - e.nz * 0.3, e.nx, e.nz, (H * 1.1 - 0.3) / 2.6, w * 0.8, R, 'fan');
    // the drops and the mist, thrown back out over the water it came from
    this.spray.surge(e.x - e.nx * 0.5, e.eta, e.z - e.nz * 0.5, -e.nx, -e.nz, H / 5, w, R);
    // and the plume: the white mass thrown 3-8 m up the face (Splash.plume), as high as the
    // run-up H and higher for the strongest slams (the refs' plumes stand 2-4 x the wave)
    if (this.plumes) this.spray.plume(e.x - e.nx * 0.5, e.eta, e.z - e.nz * 0.5, e.nx, e.nz, Math.min(8, H * (0.8 + 1.05 * Math.sqrt(strength))), w * (0.6 + 0.5 * Math.sqrt(strength)), R, Math.round(this.plumeN * (0.12 + 0.88 * Math.sqrt(strength))), strength);
    this.log.push({ t: +this.time.toFixed(2), x: +e.x.toFixed(1), z: +e.z.toFixed(1), H: +H.toFixed(2), q: +e.q.toFixed(2), s: +strength.toFixed(2) });
    this.fired++;
  }

  update(dt) { this.time += dt; }
}
