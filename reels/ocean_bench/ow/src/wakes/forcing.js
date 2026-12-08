import { Break, If, Loop, dot, exp, float, int, length, max, smoothstep, vec2 } from 'three/tsl';
import { MAX_BOATS, MAX_BODIES } from './hull.js';

// The wake field's forcing: the boats' hulls and the floating bodies as pressure heads.

// ---- pressure ----
// Pressure head of one hull at xz (m of water): the hull's draft over its waterplane,
// an ellipse that narrows to a fine bow and stays full to a square stern. The edge is
// smoothed over a few metres so the grid sees no sharp step.
export function makeHullHead() {
  return (xz, a, b) => {
    const rel = xz.sub(a.xy);
    const q = vec2(dot(rel, a.zw), dot(rel, vec2(a.w.negate(), a.z)));
    const uu = q.x.div(b.x);
    const taper = float(1).sub(smoothstep(0.0, 1.0, uu).mul(0.85));
    const e = length(vec2(uu, q.y.div(b.y.mul(max(taper, 0.15)))));
    return b.z.mul(float(1).sub(smoothstep(0.5, 1.0, e)));
  };
}

export function makePressureHead({ u, hullHead }) {
  return (xz) => {
    const p = float(0).toVar();
    Loop(MAX_BOATS, ({ i }) => {
      If(i.greaterThanEqual(int(u.count)), () => { Break(); });
      const a = u.hullA.element(i).toVar(), b = u.hullB.element(i).toVar();
      const d = xz.sub(a.xy);
      const reach = b.x.add(2.0);
      If(dot(d, d).lessThanEqual(reach.mul(reach)), () => { p.addAssign(hullHead(xz, a, b)); });   // else well clear of it
    });
    return p;
  };
}

// Floating objects (BODY): each is a round Gaussian pressure patch holding its immersed
// volume (Gaussian: its spectrum falls off smoothly, so even a 1.4 m crate on 0.5-1 m
// cells sends out clean rings). Its width is the footprint's own second moment, widened
// for the depth its volume sits at and for the grid (floaters.js and bodySigma2()).
export function makeBodyHead({ u }) {
  return (xz) => {
    const p = float(0).toVar();
    Loop(MAX_BODIES, ({ i }) => {
      If(i.greaterThanEqual(int(u.bodies)), () => { Break(); });
      const a = u.bodyA.element(i).toVar();
      const d = xz.sub(a.xy);
      const e = dot(d, d).mul(a.z).toVar();
      If(e.lessThan(12.0), () => { p.addAssign(a.w.mul(exp(e.negate()))); });
    });
    return p;
  };
}

// The pressure as the waves feel it (m, negative under a hull). A hull's displacement
// isn't all at the surface: it is spread over its draft, and a disturbance at depth z
// reaches the surface weakened by exp(-k z); averaged over a draft T (thin-ship
// theory) that is (1 - exp(-k T)) / (k T). The [1/6, 2/3, 1/6] filter used here has
// nearly that response for T = WAKE_DRAFT = 0.5 m on 1 m cells (0.85 vs 0.79 at
// k = 1 rad/m, 0.53 vs 0.63 at k = 2), so it does the job without a transform.
// (Most of the field is well clear of every hull: there the nine taps are skipped, as
// each would find no hull within reach.)
export function makeHullForcing({ pressureHead, cell, u }) {
  return (xz) => {
    const near = float(0).toVar();
    Loop(MAX_BOATS, ({ i }) => {
      If(i.greaterThanEqual(int(u.count)), () => { Break(); });
      const a = u.hullA.element(i), b = u.hullB.element(i);
      const d = xz.sub(a.xy);
      // (the taps lie within 1.5 cells of xz; pressureHead's reach is b.x + 2)
      const reach = b.x.add(2.0).add(cell.mul(1.5));
      If(dot(d, d).lessThanEqual(reach.mul(reach)), () => { near.assign(1); Break(); });
    });
    const p = float(0).toVar();
    If(near.greaterThan(0.5), () => {
      let sum = float(0);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const w = (i === 0 ? 2 / 3 : 1 / 6) * (j === 0 ? 2 / 3 : 1 / 6);
        sum = sum.add(pressureHead(xz.add(vec2(i, j).mul(cell))).mul(w));
      }
      p.assign(sum);
    });
    return p.negate().mul(u.ramp);
  };
}
