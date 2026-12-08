import { If, float, vec2, vec3, vec4, abs, clamp, dFdx, dFdy, exp, max, min, mix, select, smoothstep, cameraPosition, cameraViewMatrix, screenUV } from 'three/tsl';

export function objectRefraction(fr) {
  const { u, bed, objTex, Ns, V, bedT, body, dist, turb, vWorld } = fr;
  // Objects behind the surface (a hull below the waterline, a crate's underside):
  // sampled from the pre-pass at the refracted screen position and attenuated over
  // their real distance behind the surface, like the seabed.
  If(u.uObjOn.greaterThan(0.5), () => {
    const suv = screenUV;
    const surfZ = cameraViewMatrix.mul(vec4(vWorld, 1.0)).z.negate().toVar();
    const zObj0 = objTex.sample(suv).a.toVar();
    // the offset grows with how far behind the surface the object is (a thin layer of
    // water barely bends the view). (Screen y points down here, up in GLSL: hence +off.y.)
    const off = Ns.xz.mul(0.03).mul(clamp(zObj0.sub(surfZ).mul(0.5), 0.0, 1.0)).div(max(surfZ.mul(0.05), 1.0));
    const ruv = suv.add(off).toVar();
    const zObj = objTex.sample(ruv).a.toVar();
    // never pull in something in front of the surface
    If(zObj.lessThan(surfZ).or(zObj.greaterThan(9e3).and(zObj0.lessThan(9e3))), () => { ruv.assign(suv); zObj.assign(zObj0); });
    // (antialiased: the pre-pass is half the screen's resolution without MSAA, and a
    // hard in-front-of-the-bed test per pixel drew every submerged rock's outline as a
    // staircase of 2 px steps; four taps a pixel apart give the object's coverage, and the
    // colour and depth are averaged over the taps that hit it, so the edge texels' blend
    // with the empty background, black at 1e4 m, never darkens or misplaces it)
    const pxs = vec2(abs(dFdx(screenUV.x)), abs(dFdy(screenUV.y))).mul(0.75).toVar();
    const cov = float(0).toVar(), zS = float(0).toVar(), cS = vec3(0.0).toVar();
    for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const q = objTex.sample(ruv.add(pxs.mul(vec2(ox, oy)))).toVar();
      const pth = q.a.sub(surfZ).mul(dist).div(max(surfZ, 1e-3));
      const ok = select(q.a.greaterThan(surfZ).and(q.a.lessThan(9e3)).and(pth.lessThan(bedT)), 1.0, 0.0);
      cov.addAssign(ok);
      zS.addAssign(q.a.mul(ok));
      cS.addAssign(q.rgb.mul(ok));
    }
    If(cov.greaterThan(0.0), () => {
      const zA = zS.div(cov).toVar();
      const path = zA.sub(surfZ).mul(dist).div(max(surfZ, 1e-3)).toVar();
      const e = min(ruv, ruv.oneMinus());
      const edge = smoothstep(0.0, 0.03, min(e.x, e.y)).mul(cov.mul(0.25));
      // the light reaching a submerged surface has itself come down through the water
      // (above-water lighting in the pre-pass, so dim it by the depth of the point)
      const objPos = cameraPosition.sub(V.mul(dist).mul(zA).div(max(surfZ, 1e-3)));
      const below = max(objPos.y.negate(), 0.0).toVar();
      const obj = cS.div(cov).mul(bed.water.transmit(below.mul(1.5).add(path.mul(0.3)))).mul(mix(0.8, 0.45, smoothstep(0.0, 1.5, below)));
      const att = bed.water.transmit(path).mul(exp(path.mul(-0.45).mul(turb))).toVar();
      body.assign(mix(body, obj.mul(att).add(body.mul(att.oneMinus())), edge));
    });
  });
}
