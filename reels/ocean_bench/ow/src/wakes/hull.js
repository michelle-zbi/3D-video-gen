// The wake field's limits and the hull forcing's constants.

export const MAX_BOATS = 8;
// Floating objects (crates, buoys) that force the field, see BODY below and floaters.js.
export const MAX_BODIES = 24;
export const BODY_RING = 3;
// The depth the hull forcing is attenuated for, all hulls together (see hullForcing);
// boats.js corrects each hull's strength for its own draft.
export const WAKE_DRAFT = 0.5;

// Volume under hullHead() for a unit head and unit half length and half beam, so a
// hull's pressure head can be set from its displacement.
export const HULL_AREA = (() => {
  const sm = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  let s = 0; const d = 0.01;
  for (let u = -1.2; u <= 1.2; u += d) for (let v = -1.2; v <= 1.2; v += d) {
    const taper = 1 - sm(0, 1, u) * 0.85;
    const e = Math.hypot(u, v / Math.max(taper, 0.15));
    s += (1 - sm(0.5, 1, e)) * d * d;
  }
  return s;
})();
