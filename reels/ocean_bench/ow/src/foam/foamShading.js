import { vec3, abs, clamp, cross, dFdx, dFdy, dot, max, mix, normalize, sign } from 'three/tsl';

export function foamShading(fr) {
  const { L, N, ambEd, body, bub, col, detail, film, fp, solid, sunRad, sunUp, vWorld, white } = fr;
  // Foam shading. Fresh foam is a lumpy layer of froth a few centimetres thick (bump
  // from screen-space derivatives, Mikkelsen 2010 surface gradients) lit by the sun;
  // the aged film is thinner, greyer and picks up the colour of the water under it.
  const froth = solid.mul(bub.mul(0.1).add(fp.y.mul(0.06))).add(film.mul(0.02).mul(bub)).mul(detail).toVar();
  const dpdx = dFdx(vWorld).toVar(), dpdy = dFdy(vWorld).toVar();
  const r1 = cross(dpdy, N).toVar(), r2 = cross(N, dpdx).toVar();
  const det = dot(dpdx, r1).toVar();
  const Nf = normalize(N.mul(abs(det)).sub(sign(det).mul(r1.mul(dFdx(froth)).add(r2.mul(dFdy(froth))))));
  // (lit by the sky's measured irradiance, ambEd: the sky colours alone, amb, are far
  // too bright in twilight and made the foam glow before sunrise)
  const lit = ambEd.mul(1.1).mul(bub.mul(0.25).add(0.75)).add(sunRad.mul(sunUp).mul(max(dot(Nf, L), 0.0)).mul(0.5)).toVar();
  const freshCol = vec3(0.78).mul(lit);
  const filmCol = mix(vec3(0.5, 0.6, 0.58).mul(lit), body.mul(1.6).add(lit.mul(0.2)), 0.4);
  const foamCol = mix(filmCol, freshCol, solid);
  col.assign(mix(col, foamCol, clamp(white, 0.0, 1.0)));
  return { froth, dpdx, dpdy, r1, r2, det, Nf, lit, freshCol, filmCol, foamCol };
}
