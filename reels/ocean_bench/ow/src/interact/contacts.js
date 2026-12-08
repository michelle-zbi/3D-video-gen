import { RHO } from './floatConstants.js';



// Boats shoving the floating objects and the objects bumping each other (Floaters.contacts,
// outline, shove, impulse, bump), called with `this` the Floaters.

// ---- contacts ----
export function contacts(dt, boats) {
  for (const b of boats) this.shove(b, dt);
  const L = this.list;
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) this.bump(L[i], L[j]);
}

// Waterline outline of a hull in its own frame: u forward, v to starboard. Full
// amidships, rounded at the stern and fining to the bow.
export function outline(b) {
  if (b._outline && b._outline.L === b.L && b._outline.B === b.B) return b._outline.pts;
  const hl = b.L / 2, hb = b.B / 2, pts = [];
  // superellipse |u/hl|^p + |v/hb|^q = 1, p = 1.8 forward of amidships and 4 aft
  const N = 48;
  for (let k = 0; k < N; k++) {
    const t = (k / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const p = c > 0 ? 1.8 : 4, q = 2.5;
    pts.push([hl * Math.sign(c) * Math.pow(Math.abs(c), 2 / p), hb * Math.sign(s) * Math.pow(Math.abs(s), 2 / q)]);
  }
  b._outline = { L: b.L, B: b.B, pts };
  return pts;
}

export function shove(b, dt) {
  const fx = Math.cos(b.heading), fz = -Math.sin(b.heading);
  const sx = Math.sin(b.heading), sz = Math.cos(b.heading);   // starboard
  const c = b.wl ? (b.wl.x0 + b.wl.x1) / 2 : 0;
  const cx = b.x + fx * c, cz = b.z + fz * c;
  const prev = this.boatPose.get(b) || { cx, cz, heading: b.heading };
  this.boatPose.set(b, { cx, cz, heading: b.heading });
  const pts = this.outline(b);
  const reach = b.L / 2 + 3;
  for (const f of this.list) {
    const p = f.mesh.position;
    const dx = p.x - cx, dz = p.z - cz;
    if (dx * dx + dz * dz > reach * reach || f.imm <= 0) continue;
    const u = dx * fx + dz * fz, v = dx * sx + dz * sz;
    // nearest point of the outline and whether the object's centre is inside it
    let best = Infinity, nu = 0, nv = 0, inside = false;
    for (let k = 0, j = pts.length - 1; k < pts.length; j = k++) {
      const [au, av] = pts[j], [bu, bv] = pts[k];
      if ((bv > v) !== (av > v) && u < ((au - bu) * (v - bv)) / (av - bv) + bu) inside = !inside;
      const eu = bu - au, ev = bv - av;
      const t = Math.max(0, Math.min(1, ((u - au) * eu + (v - av) * ev) / (eu * eu + ev * ev)));
      const qu = au + eu * t, qv = av + ev * t;
      const d2 = (u - qu) * (u - qu) + (v - qv) * (v - qv);
      if (d2 < best) { best = d2; nu = qu; nv = qv; }
    }
    const dist = Math.sqrt(best);
    const sd = inside ? -dist : dist;
    if (sd >= f.radius) continue;
    // outward normal (hull frame), from the outline toward the object
    let gu = u - nu, gv = v - nv;
    const gl = Math.hypot(gu, gv) || 1;
    gu /= gl; gv /= gl;
    if (inside) { gu = -gu; gv = -gv; }
    const nx = fx * gu + sx * gv, nz = fz * gu + sz * gv;
    // the hull's velocity at the contact point, from its pose last frame
    const qx = cx + fx * nu + sx * nv, qz = cz + fz * nu + sz * nv;
    const pfx = Math.cos(prev.heading), pfz = -Math.sin(prev.heading), psx = Math.sin(prev.heading), psz = Math.cos(prev.heading);
    const px0 = prev.cx + pfx * nu + psx * nv, pz0 = prev.cz + pfz * nu + psz * nv;
    const bvx = (qx - px0) / dt, bvz = (qz - pz0) / dt;
    // push the object clear, then a collision impulse against the (much heavier) hull
    const pen = f.radius - sd;
    p.x += nx * pen; p.z += nz * pen;
    this.impulse(f, nx, nz, bvx, bvz, -nx * f.radius, -nz * f.radius, Infinity);
  }
}

// Impulse on f from a contact with normal n (pointing at f) against something moving
// at (ox, oz) with mass mo; (rx, rz) contact point from f's centre.
export function impulse(f, nx, nz, ox, oz, rx, rz, mo) {
  const vx = f.vel.x, vz = f.vel.z;
  const vn = (vx - ox) * nx + (vz - oz) * nz;
  if (vn >= 0) return 0;
  const m = f.mass + 0.5 * RHO * f.area * f.imm;
  const mr = mo === Infinity ? m : (m * mo) / (m + mo);
  const e = 0.25;   // wood on wood/hull, in water
  const jn = -(1 + e) * vn * mr;   // N s
  // friction along the contact turns the object
  const tx = -nz, tz = nx;
  const vt = (vx - ox) * tx + (vz - oz) * tz;
  const jt = -Math.sign(vt) * Math.min(0.4 * jn, Math.abs(vt) * mr);
  const Jx = jn * nx + jt * tx, Jz = jn * nz + jt * tz;
  f.rel.x += Jx / m;
  f.rel.y += Jz / m;
  f.vel.x += Jx / m;
  f.vel.z += Jz / m;
  // yaw (about +y): r x J
  f.yawRate += (rz * Jx - rx * Jz) / (f.inertia * 1.5);
  return jn;
}

export function bump(a, b) {
  const pa = a.mesh.position, pb = b.mesh.position;
  const dx = pb.x - pa.x, dz = pb.z - pa.z, dy = pb.y - pa.y;
  const r = a.radius + b.radius;
  const d2 = dx * dx + dz * dz;
  if (d2 > r * r || d2 < 1e-8 || Math.abs(dy) > (a.height + b.height) * 0.5) return;
  const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = r - d;
  const ma = a.mass, mb = b.mass;
  pa.x -= nx * pen * mb / (ma + mb); pa.z -= nz * pen * mb / (ma + mb);
  pb.x += nx * pen * ma / (ma + mb); pb.z += nz * pen * ma / (ma + mb);
  // b against a moving at a's velocity, then a gets the opposite
  const before = b.rel.clone();
  const jn = this.impulse(b, nx, nz, a.vel.x, a.vel.z, -nx * b.radius, -nz * b.radius, ma);
  if (jn > 0) {
    const mA = a.mass + 0.5 * RHO * a.area * a.imm, mB = b.mass + 0.5 * RHO * b.area * b.imm;
    const Jx = (b.rel.x - before.x) * mB, Jz = (b.rel.y - before.y) * mB;
    a.rel.x -= Jx / mA; a.rel.y -= Jz / mA;
    a.yawRate += (nz * a.radius * -Jx - nx * a.radius * -Jz) / (a.inertia * 1.5);
  }
}
