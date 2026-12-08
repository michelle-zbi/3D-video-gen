import * as THREE from 'three/webgpu';
import { Fn, float, int, ivec2, vec2, vec3, vec4, texture, attribute, varyingProperty, abs, clamp, cross, dot, exp, max, mix, normalize, pow, reflect, round, step, fract, smoothstep, dFdx, dFdy, sign, If, sqrt, cameraPosition, length, pmremTexture, select } from 'three/tsl';
import { shoreWaveNodes } from './shoreWaves.js';
import { cascadeUniforms } from '../waves/sample.js';
import { skyNodes } from '../sky/skyNodes.js';
import { TAU, fresnelWater } from './lipConstants.js';

// The breaker lips' sheet material (BreakerLips.material).
// ---- GPU ----
export function lipMaterial({ surface, sim, sky, bed, ocean, dataTex, debugView = 0 }) {
  const S = surface, U = S.uShoreWave;
  const sw = shoreWaveNodes(surface, bed.uNoise);
  const cas = cascadeUniforms(sim);
  const D = texture(dataTex);
  const slot = attribute('aSlot', 'float'), uu = attribute('aU', 'float');
  const vN = varyingProperty('vec3', 'vLipN');
  const vW = varyingProperty('vec3', 'vLipW');
  const vA = varyingProperty('vec4', 'vLipA');   // u, fall s, collapse c, plunge
  const vB = varyingProperty('vec4', 'vLipB');   // amount, depth, H, along
  const vRoot = varyingProperty('vec2', 'vLipRoot');
  const vDir = varyingProperty('vec2', 'vLipDir');
  const m = new THREE.NodeMaterial();
  m.positionNode = Fn(() => {
    const k = int(slot);
    const t0 = D.load(ivec2(k, int(0))).toVar(), t1 = D.load(ivec2(k, int(1))).toVar(), t2 = D.load(ivec2(k, int(2))).toVar();
    const dir = normalize(t0.zw.add(vec2(0.0, 1e-5))).toVar();
    // Newton step onto the crest of the GPU's own phase (the travel map is half float there)
    const w = sqrt(float(9.81 * TAU).div(U.y)).mul(U.z);
    const xz0 = t0.xy;
    const sh0 = sw.shoreSample(xz0);
    const ph = w.mul(sw.travelSample(xz0).x.add(S.uShoreTime)).add(sw.noisePhase(xz0));
    const wrap = ph.sub(round(ph.div(TAU)).mul(TAU));
    const kk = w.div(sqrt(clamp(sh0.x.negate(), 0.3, 14.0).mul(9.81)));
    const xz = xz0.add(dir.mul(clamp(wrap.div(kk), -2.0, 2.0))).toVar();
    vRoot.assign(xz);
    vDir.assign(dir);
    // the surface there: shore waves (on the ocean grid's cell size at that range) and the
    // FFT cascades, as Ocean.js displaces its vertices
    const dc = length(xz.sub(cameraPosition.xz));
    const cell = dc.mul(select(dc.greaterThanEqual(8.0).and(dc.lessThan(400.0)), 0.03, 0.047));
    // the top of the water there: the main train's crest plus the other train, its roller
    // and the FFT waves shift it by some decimetres, so the highest of a few points across
    // it (a soft maximum, so it never jumps)
    const surfAt = (p) => {
      const shp = sw.shoreSample(p);
      const dp = shp.x.negate();
      const wv = sw.waves(p, cell, null, { shading: false, sh: shp });
      const dO = cas.oceanDisp(p, cas.cascadeFade(dc).mul(sw.cascadeDamp(dp)));
      return vec3(p.x, 0.0, p.y).add(dO.add(wv.disp.mul(vec3(smoothstep(0.05, 0.6, dp), 1.0, smoothstep(0.05, 0.6, dp)))));
    };
    const depth = sw.shoreSample(xz).x.negate().toVar();
    const P0 = vec3(0.0).toVar(), wsum = float(0).toVar();
    const Ps = [-1.6, -0.8, 0.0, 0.8, 1.6].map((o) => surfAt(xz.add(dir.mul(o))).toVar());
    const ymax = Ps.reduce((m, P) => max(m, P.y), float(-1e4)).toVar();
    for (const P of Ps) { const wgt = exp(P.y.sub(ymax).div(0.04)); P0.addAssign(P.mul(wgt)); wsum.addAssign(wgt); }
    P0.divAssign(wsum);
    // the curl, in the plane (forward, up)
    const Hb = t1.x, g = t1.y, s = t1.z, c = t1.w, pl = t2.x, amt = t2.y;
    const spill = mix(0.45, 1.0, pl);
    const throwL = Hb.mul(mix(0.4, 1.0, pl));
    const Lt = throwL.mul(s.mul(0.8).add(0.2)).mul(g).mul(c.mul(-0.3).add(1.0));
    const drop = Hb.mul(spill).mul(g.mul(0.12).add(s.mul(s).mul(0.88))).add(c.mul(0.3).mul(Hb));
    const rise = Hb.mul(0.15).mul(g).mul(s.mul(-0.35).add(1.0)).mul(spill);
    const back = Lt.mul(0.22).mul(pl).mul(s);
    const sink = c.mul(0.25).mul(Hb);
    const b0 = vec2(Hb.mul(-0.4).mul(g), Hb.mul(-0.2).mul(g)).mul(amt);
    const b1 = vec2(Lt.mul(0.38), rise).mul(amt);
    const b2 = vec2(Lt.add(Hb.mul(0.06).mul(g)), rise.sub(drop.mul(0.3))).mul(amt);
    const b3 = vec2(Lt.sub(back), drop.negate()).mul(amt);
    const bezAt = (u) => { const v = float(1).sub(u); return b0.mul(v.mul(v).mul(v)).add(b1.mul(v.mul(v).mul(u).mul(3.0))).add(b2.mul(v.mul(u).mul(u).mul(3.0))).add(b3.mul(u.mul(u).mul(u))); };
    // the sheet has a thickness: its outer face (aU 0..1, root to tip) and its inner face,
    // the roof of the tube (aU 1..2, tip back to root), offset inward by the thickness,
    // most at the root (where it is the crest itself), nothing at the tearing tip
    const inner = uu.greaterThan(1.0001);
    const u = inner.select(float(2).sub(uu), uu).toVar();
    const v = float(1).sub(u);
    const bezO = bezAt(u);
    const dB0 = b1.sub(b0).mul(v.mul(v).mul(3.0)).add(b2.sub(b1).mul(v.mul(u).mul(6.0))).add(b3.sub(b2).mul(u.mul(u).mul(3.0)));
    const t2d = normalize(dB0.add(vec2(1e-5, 0.0)));
    const n2d = vec2(t2d.y.negate(), t2d.x);   // outward (up at the root)
    const thickL = Hb.mul(0.16).mul(g).mul(amt).mul(pow(v, 1.3)).add(0.01);
    const bez = inner.select(bezO.sub(n2d.mul(thickL)), bezO);
    const dB = dB0;
    const F = vec3(dir.x, 0.0, dir.y), Tg = vec3(dir.y.negate(), 0.0, dir.x);
    const pos = P0.add(F.mul(bez.x)).add(vec3(0.0, bez.y.sub(sink.mul(amt)), 0.0));
    const dP = F.mul(dB.x).add(vec3(0.0, dB.y, 0.0)).add(F.mul(1e-5));
    vN.assign(normalize(cross(Tg, dP)).mul(inner.select(-1.0, 1.0)));
    vW.assign(pos);
    vA.assign(vec4(uu, s, c, pl));
    vB.assign(vec4(amt, depth, Hb, t2.z));
    return pos;
  })();

  // ---- shading: thin water, as the surface (Ocean.js) shades it, plus light through it ----
  const s = sky.uniforms;
  const skyN = skyNodes(s);
  const water = bed.water;
  const ou = ocean.uniforms;
  const toCam = cameraPosition.sub(vW);
  const N0 = normalize(vN);
  const Vn = normalize(toCam);
  const Nf = dot(N0, Vn).lessThan(0.0).select(N0.negate(), N0);
  const R0 = reflect(Vn.negate(), Nf);
  const Rv = vec3(R0.x, abs(R0.y), R0.z);
  const envNode = pmremTexture(ocean.env || sky.env, Rv, float(0.08));
  ocean.envRef.nodes.push(envNode);
  m.fragmentNode = Fn(() => {
    const inner = vA.x.greaterThan(1.0001), u = inner.select(float(2).sub(vA.x), vA.x).toVar();
    const sFall = vA.y, cCol = vA.z, pl = vA.w, amt = vB.x, depth = vB.y, Hb = vB.z;
    const dist = length(toCam).toVar();
    const V = toCam.div(dist).toVar();
    const N = Nf.toVar();
    const R = Rv;
    const L = normalize(s.uSunDir).toVar();
    const sunUp = smoothstep(-0.05, 0.15, L.y);
    const sunRad = s.uSunColor.mul(s.uSunIntensity).mul(exp(skyN.seaFogDepthInf(vW, L).negate())).mul(skyN.sunVisibility(vW)).toVar();
    // (as the surface, Ocean.js: a lightning flash's light, and the harness's sky override)
    const flashAmb = s.uFlashCol.mul(s.uFlashE.mul(1 / Math.PI)).toVar();
    const amb = mix(s.uZenith.mul(0.55).add(s.uHorizon.mul(0.45)).add(flashAmb), ou.uSkyOverride.rgb, ou.uSkyOverride.w);
    const ambEd = mix(amb, ou.uEdSky.xyz.div(Math.PI).add(flashAmb), ou.uEdSky.w.mul(ou.uSkyOverride.w.oneMinus())).toVar();
    const ed = water.irradiance(sunRad.mul(sunUp), L, ambEd).toVar();
    const NoV = max(dot(N, V), 1e-3);
    const F = fresnelWater(NoV);
    const refl = skyN.seaFogSky(envNode.rgb, vW, R);
    // a sun glint (GGX, a little rough)
    const Hh = normalize(L.add(V));
    const NoH = max(dot(N, Hh), 0.0), NoL = max(dot(N, L), 0.0);
    const a2 = float(0.012);
    const dd = NoH.mul(NoH).mul(a2.sub(1.0)).add(1.0);
    const spec = sunRad.mul(sunUp).mul(a2.div(dd.mul(dd).mul(Math.PI))).mul(fresnelWater(dot(Hh, V))).mul(NoL).mul(0.25).div(max(NoV, 0.2));
    // the water body: what the surface shows over the sand at this depth (Lee's shallow
    // model, as Ocean.js), churned a little
    const skyShare = clamp(ambEd.g.mul(Math.PI).div(max(ed.g, 1e-6)), 0.0, 1.0);
    // (a steep face is seen through metres of water, not down to the sand: mostly the
    // deep water's colour)
    const body = mix(water.deep(V, L, ed), water.shallow(V, L, ed, max(depth, 0.5), vec3(0.62, 0.57, 0.45), skyShare), 0.55).toVar();
    body.assign(mix(body, body.mul(vec3(1.12, 1.04, 0.8)), 0.3));
    // light through the sheet: thin water glows turquoise toward the sun (forward
    // scattering), dimmer where the sheet is thicker near its root
    const fwd = max(dot(L, V.negate()), 0.0);
    // which side of the sheet: the outside of the curl (its top and front), or the inside of
    // the tube, in the wave's own shadow
    const outside = dot(N0, V).greaterThan(0.0).select(1.0, 0.0);
    const thick = mix(2.2, 0.3, pow(u, 0.7)).mul(clamp(Hb.mul(0.5), 0.4, 1.5));
    // (the surface's own lip glow, Ocean.js, at about the same strength; brighter through
    // the thin sheet than through the crest)
    // (water's forward scattering is narrow: the glow is strong only within some tens of
    // degrees of the sun)
    const glow = sunRad.mul(sunUp).mul(water.transmit(thick.add(0.3))).mul(0.06)
      .mul(pow(fwd, 10.0).mul(4.0).add(pow(fwd, 3.0).mul(0.4)).add(0.02)).mul(smoothstep(0.1, 0.5, u));
    body.mulAssign(mix(0.6, 1.0, outside));
    // (a face turned down, the underside of the curl, mirrors the water below it, not the sky)
    const reflW = mix(refl, body.mul(1.3), smoothstep(0.0, 0.3, R0.y.negate()));
    // (and the sky behind the sheet, through it: the thin outer part turns turquoise)
    const skyThrough = amb.mul(water.transmit(thick.add(0.2))).mul(0.3).mul(smoothstep(0.25, 0.95, u));
    const col = body.add(glow).add(skyThrough).add(reflW.mul(F).add(spec).mul(mix(0.5, 1.0, outside))).toVar();
    // aerated water: the tip (the falling, tearing edge, ragged), the sheet from the tip back
    // as it lands, all of it as it collapses into the roller, and a spilling crest's small lip
    // (froth noise in a frame riding with the crest: along it, and across the sheet)
    // (on the sheet itself: along the crest, in world metres, and across the sheet, in
    // metres of sheet; so it is stretched neither down a steep sheet nor along the crest)
    const along = dot(vRoot, vec2(vDir.y.negate(), vDir.x));
    const q = vec2(along.mul(0.3), u.mul(Hb).mul(0.45).add(dot(vRoot, vDir).mul(0.3)));
    const n1 = bed.uNoise.sample(q).level(0).r.toVar();
    const n2 = bed.uNoise.sample(q.mul(3.1).add(vec2(0.37, 0.71))).level(0).r.toVar();
    const ragged = n1.sub(0.5).mul(0.25).add(n2.sub(0.5).mul(0.12));
    const edge = smoothstep(0.74, 0.95, u.add(ragged)).mul(mix(0.55, 1.0, sFall));
    const land = smoothstep(0.75, 1.0, sFall).mul(smoothstep(float(1.35).sub(sFall.mul(0.6)), float(1.5).sub(sFall.mul(0.6)), u.add(ragged)));
    // (collapsing, the froth spreads back from the tip over the sheet)
    const coll = smoothstep(0.0, 0.6, cCol).mul(smoothstep(float(0.95).sub(cCol), float(1.1).sub(cCol), u.add(ragged)));
    const white = max(max(edge, land), max(coll, float(1).sub(pl).mul(smoothstep(0.55, 0.95, u.add(ragged))).mul(0.9))).toVar();
    // froth: billows (the bubble noise as a height, bumping the normal and shading its
    // creases), solid where there is plenty of it, breaking into lace and soft translucent
    // edges where it thins
    const hb = n1.mul(0.45).add(n2.mul(0.55)).toVar();
    const solidC = smoothstep(0.42, 0.72, white.add(hb.sub(0.5).mul(0.6))).toVar();
    const laceL = smoothstep(0.62, 0.86, float(1).sub(abs(n2.sub(0.5)).mul(2.0)));
    const cover = max(solidC, laceL.mul(smoothstep(0.12, 0.45, white)).mul(0.75)).toVar();
    const froth = hb.mul(Hb.mul(0.06)).mul(cover);
    const dpdx = dFdx(vW), dpdy = dFdy(vW);
    const r1 = cross(dpdy, N), r2 = cross(N, dpdx);
    const det = dot(dpdx, r1);
    const Nb = normalize(N.mul(abs(det)).sub(sign(det).mul(r1.mul(dFdx(froth)).add(r2.mul(dFdy(froth)))))).toVar();
    const ao = mix(0.55, 1.0, smoothstep(0.2, 0.75, hb));
    // foam lit as the surface's whitewater (Ocean.js): sun on the billows, the sky,
    // and the forward-scattering glow of froth toward a low sun; lumpy (the bubble noise
    // shades it a little)
    const fl = dot(Nb, L);
    const flE = max(clamp(fl.mul(0.8).add(0.2), 0.0, 1.0), L.y.add(1.0).mul(0.45));
    const sunF = sunRad.mul(sunUp).mul(0.5);
    const litF = sunF.mul(flE.mul(0.85).add(0.15)).add(ambEd.mul(1.0 / 0.62)).toVar();
    const cosF = dot(L, V.negate());
    const hg = float(0.64 / (4.0 * Math.PI)).div(pow(float(1.36).sub(cosF.mul(1.2)), 1.5)).mul(4.0 * Math.PI / 6.25);
    litF.addAssign(sunF.mul(hg).mul(0.7).mul(smoothstep(-0.02, 0.06, L.y)).mul(ou.uFoamGlow));
    const Hf = normalize(L.add(V));
    const fc = vec3(0.95, 0.95, 0.94).mul(litF).mul(0.62).mul(ao).mul(mix(0.7, 1.0, outside))
      .add(sunF.mul(pow(max(dot(Nb, Hf), 0.0), 60.0)).mul(solidC).mul(0.3)).toVar();
    // (thin froth is a bubble film over the water: tinted by it, letting it show)
    fc.assign(mix(col.mul(0.4).add(fc.mul(0.75)), fc, solidC));
    col.assign(mix(col, fc, cover));
    // the inner face, the roof of the tube: shaded from the sky by the lip itself, lit by
    // what comes through it, turquoise, brighter through the thin outer part
    const tube = body.mul(0.45).add(sunRad.mul(sunUp).mul(water.transmit(mix(1.4, 0.4, u).add(0.3))).mul(0.04)
      .mul(pow(fwd, 4.0).mul(3.0).add(0.3)));
    If(inner, () => { col.assign(mix(tube, fc, cover)); });
    // aerial perspective, as the surface
    col.assign(mix(col, vec3(s.uHorizon), exp(dist.negate().mul(ou.uFog)).oneMinus()));
    col.assign(skyN.seaFog(col, cameraPosition, vW));
    // the root fades into the crest it leaves (no seam), the clear sheet is a touch
    // see-through, the tip tears into a ragged edge
    // (a thick sheet: nearly opaque, only its thin outer part lets a little through; the
    // root is under the crest's water, its last centimetres faded; the tip tears raggedly)
    const alpha = smoothstep(0.0, 0.05, u).mul(smoothstep(0.0, 0.12, amt)).mul(mix(0.97, 0.86, smoothstep(0.65, 1.0, u).mul(float(1).sub(solidC))))
      .mul(smoothstep(1.0, 0.9, u.add(n2.sub(0.5).mul(0.14)).add(n1.sub(0.5).mul(0.1))));
    // (debugView 1: normals, banded across the sheet; 2: the same drawn over everything)
    if (debugView) return vec4(N.mul(0.5).add(0.5).mul(mix(1.0, 0.3, step(0.5, fract(u.mul(5.0))))).mul(dot(vec3(s.uHorizon), vec3(0.6))), 1.0);
    return vec4(clamp(col, vec3(0.0), vec3(6e4)), alpha);
  })();
  m.transparent = true;
  m.depthWrite = true;
  m.side = THREE.DoubleSide;
  if (debugView === 2) m.depthTest = false;
  m.lights = false;
  m.fog = false;
  return m;
}
