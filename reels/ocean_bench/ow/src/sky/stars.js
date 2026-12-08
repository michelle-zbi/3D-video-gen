import { Fn, If, vec3, float, mix, length, smoothstep, pow, floor, fract } from 'three/tsl';

// Stars and the moon disc for the night sky (dome only).
export function starsAndMoon(u, d) {
  return Fn(() => {
    const col = vec3(0.0).toVar();
    If(u.uStars.greaterThan(0.0).and(d.y.greaterThan(0.0)), () => {
      // one candidate star per cell of a fine grid on the sphere
      const p = d.mul(260.0);
      const cell = floor(p);
      const h = starHash(cell);
      const h2 = starHash(cell.add(17.0));
      const off = vec3(starHash(cell.add(3.1)), starHash(cell.add(5.7)), starHash(cell.add(9.3)));
      const q = p.sub(cell.add(off.mul(0.7).add(0.15)));
      const r = length(q);
      const mag = pow(h2, 8.0).mul(5.0).add(0.08);
      const tint = mix(vec3(1.0, 0.82, 0.65), vec3(0.75, 0.85, 1.0), starHash(cell.add(7.7)));
      const star = smoothstep(0.17, 0.0, r).mul(h.greaterThan(0.988).select(1.0, 0.0)).mul(mag);
      // fewer near the horizon: more air to shine through
      // ~0.05 cd/m^2 for a typical naked-eye star smeared over a pixel (mag 0 ~ 2 cd/m^2)
      col.addAssign(tint.mul(star).mul(u.uStars).mul(0.05).mul(u.uExposure).mul(u.uWB).mul(smoothstep(0.0, 0.25, d.y)));
    });
    return col;
  })();
}

const starHash = Fn(([p0]) => {
  const p = fract(p0.mul(0.3183099).add(0.1)).mul(17.0).toVar();
  return fract(p.x.mul(p.y).mul(p.z).mul(p.x.add(p.y).add(p.z)));
}).setLayout({ name: 'starHash', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
