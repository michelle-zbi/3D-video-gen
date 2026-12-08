import { If, vec3, max, mix, smoothstep } from 'three/tsl';
import { SAND_TILE } from './sandTile.js';

export function waterlineBlend(fr) {
  const { surface, bedN, shore, W, L, ambEd, body, dist, gW, sunRad, sunUp, vWorld, vth } = fr;
  // 'waves' mode: in the last few centimetres the water's colour fades into the wet
  // sand's as the terrain shades it (Shore.js: the same sand, wet ~ albedo squared,
  // lit by the sun and the sky), so the mesh's waterline leaves no seam against the
  // swash film beyond it
  if (W) If(vth.lessThan(dist.mul(5e-4).add(0.12)), () => {
    const q = 1 / SAND_TILE;
    const sk = surface.uSand.sample(vWorld.xz.mul(q)).grad(gW.x.mul(q), gW.y.mul(q));
    const sa = bedN.sandAlbedo(vWorld.xz, gW).mul(vec3(1.0, 0.97, 0.9)).mul(mix(1.0, sk.r.mul(2.0), 0.3)).toVar();
    // (the reef's rock, as the ground shades it where it breaks the surface)
    const reefE = max(surface.uTerrain.sample(shore.terrainUV(vWorld.xz)).level(0).b.negate(), 0.0);
    sa.assign(mix(sa, vec3(0.16, 0.17, 0.1), reefE));
    const edgeCol = sa.mul(sa.mul(0.8).add(0.06)).mul(sunRad.mul(sunUp).mul(max(L.y, 0.0)).div(Math.PI).add(ambEd));
    body.assign(mix(edgeCol, body, smoothstep(0.0, dist.mul(5e-4).add(0.12), vth)));
  });
}
