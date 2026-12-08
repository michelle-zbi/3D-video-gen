// Microfacet terms of the water surface (TSL).
import { float, clamp, exp, max, sqrt } from 'three/tsl';

// Anisotropic Beckmann distribution for a half vector with components (ht, hb, hn) along
// the two roughness axes and the normal: a Gaussian pdf of facet slopes (ht/hn, hb/hn)
// with variances au^2/2, ac^2/2, which is what Cox & Munk (1954) measured for the sea
// surface (GGX's long tails would widen the glitter beyond their slope variance).
export const beckmannAniso = (ht, hb, hn, au, ac) => {
  const h2 = max(hn.mul(hn), 1e-6).toVar();
  const e = ht.mul(ht).div(au.mul(au)).add(hb.mul(hb).div(ac.mul(ac))).div(h2);
  return exp(e.negate()).div(au.mul(ac).mul(h2).mul(h2).mul(Math.PI));
};

// Unpolarised Fresnel reflectance of water (n = 1.333) seen from air, exact (no Schlick).
export const fresnelWater = (cosI) => {
  const n = 1.333;
  const c = clamp(cosI, 0.0, 1.0);
  const cosT = sqrt(max(float(1).sub(float(1).sub(c.mul(c)).div(n * n)), 0.0)).toVar();
  const rs = c.sub(cosT.mul(n)).div(c.add(cosT.mul(n)));
  const rp = c.mul(n).sub(cosT).div(c.mul(n).add(cosT));
  return rs.mul(rs).add(rp.mul(rp)).mul(0.5);
};
export const smithVis = (NoV, NoL, a) => {
  const a2 = a.mul(a);
  const gv = NoL.mul(sqrt(NoV.mul(NoV).mul(a2.oneMinus()).add(a2)));
  const gl = NoV.mul(sqrt(NoL.mul(NoL).mul(a2.oneMinus()).add(a2)));
  return float(0.5).div(max(gv.add(gl), 1e-5));
};
