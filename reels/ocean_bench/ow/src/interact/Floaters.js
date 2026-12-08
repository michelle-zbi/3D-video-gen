import * as THREE from 'three/webgpu';
import { uniform, vec4, mix, smoothstep, positionWorld, materialColor, materialRoughness } from 'three/tsl';
import { G, RHO, smooth } from './floatConstants.js';
import { ringResponse } from './ringResponse.js';
import { float } from './floatPhysics.js';
import { contacts, outline, shove, impulse, bump } from './contacts.js';

// Floating objects (crates, buoys, pineapples) and how they and the water act on each other.
//
// Vertical: buoyancy is rho g times the immersed volume, measured against the water the
// BuoyancyProbe reads at the object (ocean waves, surf and wake waves). Added mass makes
// the immersed part sluggish and takes its share of the momentum on the way in
// (slamming); quadratic drag acts on the motion relative to the water surface.
//
// Two-way coupling: each object forces the wake field (Wakes.js) as a pressure patch
// holding its immersed volume, measured against the water it floats in (sea plus
// everyone else's waves). A crate that rides the waves exactly makes no waves; a dropped
// one sends out the dispersive ring train, a bobbing buoy radiates rings, and waves
// running past an object that can't follow them are scattered. Back the other way, the
// probe reads boat wakes and other objects' rings, so they lift, tilt and carry it.
// Its own waves are taken out of what it reads: the field is linear and stepped
// exactly, so its own contribution is the convolution of its volume changes with the
// field's ring response (ringResponse). Feeding them back raw makes a delayed loop that
// pumps energy (measured: a released crate never settles). Instead the energy its
// waves carry away is its heave damping from theory, the Haskind relation for a small
// body, B = rho omega^3 A_w^2 / 2g, times the same Gaussian form factor exp(-k^2 s^2)
// the field radiates with, so the body loses what the field gains.
//
// Horizontal: a small floating body is carried by the water. Its acceleration is the
// water's, -g grad(eta) for deep-water waves (Froude-Krylov plus added mass, which
// balance for a floating body), which gives the orbital velocity of the wind sea and of
// wake waves running past; the surface Stokes drift of the wind sea is ~1.3 % of the
// wind speed. On top of that the object has its own motion through the water
// (from wind on its freeboard, boats shoving it, collisions), slowed by form drag. The
// wind against water drag balance gives the ~3-4 % leeway real drifting objects show.
//
// Contacts: boats shove objects aside (waterline outline of the hull with an impulse that
// also spins the object), and objects bump each other.

// The objects' specs (Floaters.add): shape 'box' (side) or 'cyl' (radius); height of the
// floating body; base: its bottom relative to the mesh origin; fill: fraction of its height
// under water at rest (the object's density over the water's); optional lean, dragArea,
// windArea. The demo's crate, buoy and pineapple: demo/scene/floaters.js.

class Floater {
  constructor(mesh, spec, rand) {
    Object.assign(this, spec);
    this.mesh = mesh;
    const box = spec.shape === 'box';
    this.area = box ? spec.side * spec.side : Math.PI * spec.radius * spec.radius;   // waterplane (m^2)
    this.width = box ? spec.side : 2 * spec.radius;
    this.radius = box ? spec.side * 0.56 : spec.radius;   // for contacts (between in- and circumscribed)
    this.mass = RHO * this.area * spec.height * spec.fill;
    this.inertia = box ? (this.mass * spec.side * spec.side) / 6 : (this.mass * spec.radius * spec.radius) / 2;   // about the vertical
    // the pressure patch's width: the footprint's variance per axis, widened for the
    // depth the displaced volume sits at (half the immersion at rest), as a disturbance
    // at depth z reaches the surface weakened by exp(-k z)
    const zc = 0.5 * spec.height * spec.fill;
    this.sigma2 = (box ? (spec.side * spec.side) / 12 : (spec.radius * spec.radius) / 4) + zc * zc;
    this.hist = [];          // own volume changes put into the wake field: [frame, dV, field time before]
    this.vy = 0;
    this.orbit = new THREE.Vector2();   // orbital velocity of the water here
    this.drift = new THREE.Vector2();   // Stokes drift measured here
    this.meanSlope = new THREE.Vector2();
    this.rel = new THREE.Vector2();     // own motion through the water
    this.vel = new THREE.Vector3();     // total, for anyone reading it
    this.yaw = rand() * Math.PI * 2;
    this.yawRate = (rand() - 0.5) * 0.2;
    this.up = new THREE.Vector3(0, 1, 0);
    this.imm = 0;            // immersion (m)
    this.added = 0;          // heave added mass (kg)
    this.lastH = null;       // last probe height, to tell fresh samples apart
    this.lastT = 0;
    this.age = 0;
    this.etaT = 0;           // d eta / dt at a fixed point (m/s)
    this.volume = 0;         // immersed volume as the wake field sees it (m^3)
    this.splash = 0;         // white water from a splash, decaying (0..1)
    this.splashR = 0;        // how far it spreads (m)
    this.churn = 0;          // white water from the object churning the surface (1/s)
    this.active = true;
    // how small it is next to a crate: scales the splash's white water and foam ring
    this.small = Math.min(1, this.width / 1.4);
    this.tilt = 0;           // lean about its own x axis (rad), for bodies that tip over (spec.lean)
    this.tiltRate = 0;
  }
}

export class Floaters {
  // splash: Splash (splash.js) or null; groundAt(x, z): sea bed height (m)
  // wakes: the Wakes field the objects force (to know whether it carries their waves)
  constructor(scene, { splash = null, wakes = null, groundAt = () => -1000, rand = Math.random } = {}) {
    this.scene = scene;
    this.wakes = wakes;
    this.frame = 0;
    this.T = new Float64Array(1024);   // wake field time after each frame's step
    this.probeLag = 2;                 // frames the probe's read-back trails (0 if synchronous; measured best)
    this.splash = splash;
    this.groundAt = groundAt;
    this.rand = rand;
    this.list = [];
    this.boatPose = new WeakMap();
    this._bodies = [];
    this._q = new THREE.Quaternion();
    this._yq = new THREE.Quaternion();
    this._v = new THREE.Vector3();
  }

  add(mesh, spec, { x = 0, z = 0, y } = {}) {
    const f = new Floater(mesh, spec, this.rand);
    this.wetten(f);
    // dropped from a height, or floating at rest
    mesh.position.set(x, y ?? -spec.base - spec.height * spec.fill, z);
    this.scene.add(mesh);
    this.list.push(f);
    return f;
  }

  // samples: the probe read-out, [height, slope x, slope z, _] per probe, object i at
  // probe first + i. wind: Vector2 (m/s). boats: Boat[] from boats.js.
  update(dt, samples, wind, boats = [], first = 1) {
    if (!(dt > 0)) return;
    // surface foam drifts with the wind drift of the surface water (Stokes drift plus the
    // wind-driven current, ~3 % of the wind)
    if (this.wakes?.foamDrift) this.wakes.foamDrift.copy(wind).multiplyScalar(0.03);
    // the wake field's clock: it steps once a frame, after this, by min(dt, 0.1)
    this.frame++;
    this.T[this.frame & 1023] = this.T[(this.frame - 1) & 1023] + Math.min(dt, 0.1);
    // a (re)started field takes the objects as already sitting in their dips
    if (this.wakes && this.wakes.age === 0) for (const f of this.list) { f.hist.length = 0; f.sentVolume = f.volume; }
    this.list.forEach((f, i) => this.float(f, dt, samples, (first + i) * 4, wind));
    this.contacts(dt, boats);
    for (const f of this.list) this.pose(f, dt);
  }

  // (interact/floatPhysics.js)
  float(...args) { return float.apply(this, args); }

  // The object meets the water: the splash is thrown up over the next ~0.1 s, from the
  // energy the slamming takes out (plus the drag of the first plunge).
  entry(f, H) {
    f.entering = 0.12;
    f.sinceEntry = 0;
    f.slamEnergy = 0;
    f.entryV = -f.vy;
    f.entryH = H;
  }

  splashOut(f) {
    const vIn = f.entryV;
    if (!(vIn > 1.2)) return;
    const E = Math.max(f.slamEnergy, 0.25 * f.mass * vIn * vIn);   // J
    // how far the white water spreads: the crown lands a few body sizes out, further
    // the harder the hit (cavity size ~ (E / rho g)^(1/4))
    const reach = Math.pow(E / (RHO * G), 0.25);
    f.splashR = f.width * 0.5 + 2 * reach;
    f.splash = Math.min(1, Math.max(0.15, vIn / 10));
    // the cavity: its volume ~ the energy over rho g times its depth (~ the object's
    // size); it closes after ~0.2-0.6 s, the faster the hit the deeper and later
    const T = Math.min(0.2 + 0.03 * vIn, 0.6);
    if (vIn > 3) f.cavity = { t: 0, T, V: Math.min((0.5 * E) / (RHO * G * f.width), 4 * f.area * f.height) };
    // the first crest of the ring waves carries a ring of foam out with it; for a patch
    // this size that crest runs out as r ~ g t^2 / 27 (measured, see the report)
    f.ring = { t: 0, A: f.splash * f.small };
    if (this.splash) this.splash.burst(f.mesh.position.x, f.entryH, f.mesh.position.z, { vIn, energy: E, radius: f.width * 0.5, jetDelay: T });
  }

  // What this object's own waves add to the probe's height (see ringResponse).
  ownWaves(f, raw) {
    // the probe reads back a frame or two late: a repeated value is the same old sample
    f.fresh = raw !== f.lastRaw;
    f.lastRaw = raw;
    if (f.fresh) f.sampleFrame = this.frame - 1 - this.probeLag;
    if (!f.hist.length || !this.wakes) return 0;
    const m = Math.max(f.sampleFrame ?? 0, 0);
    const resp = ringResponse(this.wakes.bodySigma2(f.sigma2), this.wakes.cell);
    const Tm = this.T[m & 1023];
    let own = 0;
    for (const [i, dV, T0] of f.hist) {
      if (i > m) break;
      const x = (Tm - T0) / resp.DT, n = Math.floor(x);
      if (n >= resp.N) continue;
      own += dV * (resp.table[n] + (resp.table[n + 1] - resp.table[n]) * (x - n));
    }
    // forget what has died away (4 s)
    while (f.hist.length && this.T[(this.frame - 1) & 1023] - f.hist[0][2] > resp.N * resp.DT) f.hist.shift();
    return own;
  }

  // Is the wake field running here, carrying this object's waves (and so its damping)?
  coupled(p) {
    const w = this.wakes;
    if (!w || w.surface.uWakeOn.value < 0.5) return false;
    const m = Math.min(p.x - w.origin.x, w.origin.x + w.size - p.x, p.z - w.origin.y, w.origin.y + w.size - p.z);
    return m > w.size * 0.1;
  }

  // Give the object's materials their own copy with a wet band: darker and glossier below
  // the highest the water has recently reached (world height uWetY).
  wetten(f) {
    const u = uniform(-1e9);
    f.wetU = u;
    const wetBand = smoothstep(u.sub(0.04), u.add(0.02), positionWorld.y).oneMinus();
    const done = new Map();
    f.mesh.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const m0 = o.material;
      if (!done.has(m0)) {
        const m = new THREE.MeshStandardNodeMaterial();
        for (const k of ['color', 'map', 'roughness', 'metalness', 'emissive', 'emissiveIntensity', 'emissiveMap', 'normalMap', 'normalScale', 'roughnessMap', 'metalnessMap', 'vertexColors', 'side', 'transparent', 'opacity', 'alphaTest']) {
          if (m0[k] === undefined) continue;
          m[k] = m0[k]?.isColor ? m0[k].clone() : m0[k];
        }
        m.colorNode = vec4(materialColor.rgb.mul(mix(1.0, 0.6, wetBand)), materialColor.a);
        m.roughnessNode = materialRoughness.mul(mix(1.0, 0.35, wetBand));
        done.set(m0, m);
      }
      o.material = done.get(m0);
    });
  }

  // (interact/contacts.js)
  contacts(...args) { return contacts.apply(this, args); }

  // (interact/contacts.js)
  outline(...args) { return outline.apply(this, args); }

  // (interact/contacts.js)
  shove(...args) { return shove.apply(this, args); }

  // (interact/contacts.js)
  impulse(...args) { return impulse.apply(this, args); }

  // (interact/contacts.js)
  bump(...args) { return bump.apply(this, args); }

  // Tilt to the local surface and turn.
  pose(f, dt) {
    const m = f.mesh;
    const wet = f.wet ?? 0;
    f.up.lerp(this._v.set(-(f.sx || 0), 1, -(f.sz || 0)).normalize(), 1 - Math.exp(-4 * wet * dt)).normalize();
    // turning in water is resisted by the water it drags round (on top of a slow drift)
    f.yawRate *= Math.exp(-(0.4 + 1.5 * Math.abs(f.yawRate)) * wet * dt);
    f.yaw += f.yawRate * dt;
    this._q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, f.up);
    this._yq.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, f.yaw);
    m.quaternion.copy(this._q).multiply(this._yq);
    if (f.lean !== undefined) {
      // a body that floats tipped over (a pineapple on its crown) tumbles freely in the
      // air and, once in the water, rights itself to its lean on whichever side it lands,
      // rocking a few times (righting period ~1 s, damping ratio ~0.3)
      f.tilt = Math.atan2(Math.sin(f.tilt), Math.cos(f.tilt));
      const target = f.tilt < 0 ? -f.lean : f.lean, wr = 6;
      f.tiltRate += (-wr * wr * (f.tilt - target) - 2 * 0.3 * wr * f.tiltRate) * wet * dt;
      f.tilt += f.tiltRate * dt;
      m.quaternion.multiply(this._yq.setFromAxisAngle(this._v.set(1, 0, 0), f.tilt));
    }
  }

  // What the wake field needs from each object (Wakes.setBodies).
  bodies() {
    this._bodies.length = 0;
    for (const f of this.list) {
      if (!f.mesh.visible) continue;
      this._bodies.push({
        x: f.mesh.position.x, z: f.mesh.position.z,
        volume: f.volume, sigma2: f.sigma2,
        foam: f.splash * 7 * f.small + f.churn, air: f.splash * 3.5 * Math.sqrt(f.small) + f.churn * 0.5,
        rIn: f.width * 0.5, rOut: f.splash > 0.01 ? Math.max(f.splashR, f.width * 0.5 + Math.min(1, f.width)) : f.width * 0.5 + Math.min(0.8, f.width * 0.6),
        ringR: f.ring ? f.width * 0.5 + (G * f.ring.t * f.ring.t) / 27 : 0,
        ringRate: f.ring ? f.ring.A * 1.2 * smooth(0.2, 0.6, f.ring.t) * Math.exp(-f.ring.t / 2) : 0,
        active: f.active,
      });
    }
    return this._bodies;
  }
}
