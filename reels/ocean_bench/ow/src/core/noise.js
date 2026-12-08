import { Fn, float, vec2, dot, floor, fract, max, min, sin } from 'three/tsl';

// ---------------------------------------------------------------------------------------
// Bubble foam: the network of films between packed bubbles. Worley's cellular noise
// (Worley 1996) gives the distance to the nearest cell border, F2 - F1, which is 0 on the
// border and ~0.5 at a cell's centre; foam fills each cell from its rims inward as it
// gets denser. Returns F2 - F1 at p (cells ~1 unit across).
const cellHash = (p) => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453));
export const cellEdge = Fn(([p]) => {
  const i = floor(p).toVar(), f = fract(p).toVar();
  const f1 = float(8).toVar(), f2 = float(8).toVar();
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const r = vec2(x, y).add(cellHash(i.add(vec2(x, y)))).sub(f);
    const d = dot(r, r).toVar();
    f2.assign(min(f2, max(d, f1)));
    f1.assign(min(f1, d));
  }
  return f2.sqrt().sub(f1.sqrt());
}).setLayout({ name: 'cellEdge', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });
