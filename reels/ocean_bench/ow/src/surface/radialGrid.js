import * as THREE from 'three/webgpu';

// Radial grid: dense near the camera, exponentially sparser outward (a cheap continuous LOD).
// Between r1 and r2, where the near-shore breakers are usually seen, the rings grow by qs
// (radial spacing 3 % of the radius, angular 1.6 %), elsewhere by q (4.7 %, as before):
// the breakers are displaced on this grid, and on cells three times longer than wide their
// crests showed its facets. GRID.cell(r): the (longer) cell side at radius r, for
// band-limiting.
export const GRID = { segments: 384, r0: 0.4, r1: 8, r2: 400, rMax: 25000, q: 1.047, qs: 1.03 };
export function radialGrid({ segments, r0, r1, r2, rMax, q, qs } = GRID) {
  const radii = [];
  for (let r = r0; r < rMax * q; r *= r >= r1 && r < r2 ? qs : q) radii.push(r);
  const pos = [0, 0, 0];
  for (const r of radii) {
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
  }
  const rings = radii.length;
  const idx = [];
  const ring = (i, j) => 1 + i * segments + (j % segments);
  for (let j = 0; j < segments; j++) idx.push(0, ring(0, j + 1), ring(0, j));
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = ring(i, j), a1 = ring(i, j + 1), b = ring(i + 1, j), b1 = ring(i + 1, j + 1);
      idx.push(a, b1, b, a, a1, b1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}
GRID.cell = (r) => r.mul(r.greaterThanEqual(GRID.r1).and(r.lessThan(GRID.r2)).select(GRID.qs - 1, GRID.q - 1));
