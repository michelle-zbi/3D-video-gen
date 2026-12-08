import { If, float, int, ivec2, vec2, vec4, abs, clamp, floor, fract, min, mix, smoothstep } from 'three/tsl';

// ---------------------------------------------------------------------------------------
// The island and its surf, shared by the water surface, the buoyancy probe, the wakes and
// the terrain. `surface`: surfaceUniforms() (Ocean.js).
//   terrainAt(xz)     (ground height, signed distance to the shoreline), (-1000, 1000) off
//   terrainUV(xz)     where xz's ground maps are in the terrain atlas (b woodland, a shelter)
//   waveScale(depth)  how much of the wind waves survive at that water depth
//   sweFade(xz)       1 inside the surf simulation's square, fading to 0 at its edge
//   sweSmooth(xz)     { s: state (depth, wetness, foam, surface height), grad: ∇η }
//   surfAt(xz)        (surface height, foam) of the simulated surf, faded at the edge
//   surfShade(xz)     { v: (foam, depth), slope: ∇η } for shading, faded at the edge
//   flowAt(xz)        the water's velocity (m/s, x and z)
//   rippleSlope(tex, xz, vel, g)  ripples on thin running water, carried by the flow
export function shoreNodes(surface) {
  const S = surface;
  // (the terrain texture is an atlas, Shore.js: these maps are its left half, a half texel
  // in from the edges so the right half never bleeds in)
  const terrainUV = (xz) => {
    const uv = xz.sub(S.uTerrainRect.xy).div(S.uTerrainRect.zw);
    return vec2(clamp(uv.x, S.uTerrainTexel, float(1).sub(S.uTerrainTexel)).mul(0.5), uv.y);
  };
  const terrainAt = (xz) => S.uShore.greaterThan(0.5).select(S.uTerrain.sample(terrainUV(xz)).level(0).rg, vec2(-1000.0, 1000.0));

  // Wind waves only give way to the simulated swell in the last few metres of depth,
  // where they are depth-limited (H < ~0.8 d) and broken up by the surf.
  const waveScale = (depth) => mix(0.3, 1.0, smoothstep(0.4, 3.0, depth)).mul(smoothstep(-0.2, 0.9, depth));

  const sweFade = (xz) => {
    const uv = xz.sub(S.uSweRect.xy).div(S.uSweRect.zw).toVar();
    const e = min(uv, uv.oneMinus());
    return S.uSweOn.greaterThan(0.5).select(smoothstep(0.0, 0.04, min(e.x, e.y)), 0.0);
  };
  // texel loads of the packed simulation: state in the left half, velocities in the right
  const nI = () => int(S.uSweN);
  const stateLoad = (ix, iy) => {
    const hi = nI().sub(1);
    return S.uSwe.load(ivec2(clamp(ix, 0, hi), clamp(iy, 0, hi)));
  };
  const velLoad = (ix, iy) => {
    const hi = nI().sub(1);
    return S.uSwe.load(ivec2(clamp(ix, 0, hi).add(nI()), clamp(iy, 0, hi)));
  };
  const cellCoord = (xz) => xz.sub(S.uSweRect.xy).div(S.uSweRect.zw).mul(S.uSweN).sub(0.5);

  // Smooth sample of the simulation from one 4×4 block of texels: the state filtered
  // with a cubic B-spline (so thresholded foam has no bilinear diamonds), and the
  // gradient of the surface height (central differences, interpolated bilinearly, so the
  // shading of the bores is continuous across cells).
  const bspline = (t) => {
    const u = t.oneMinus();
    return [u.mul(u).mul(u).div(6.0), t.mul(t).mul(t.mul(3.0).sub(6.0)).add(4.0).div(6.0),
      u.mul(u).mul(u.mul(3.0).sub(6.0)).add(4.0).div(6.0), t.mul(t).mul(t).div(6.0)];
  };
  const sweSmooth = (xz) => {
    const g = cellCoord(xz).toVar();
    const fl = floor(g);
    const i = ivec2(fl).sub(1).toVar();
    const f = g.sub(fl).toVar();
    const t = [];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) t.push(stateLoad(i.x.add(x), i.y.add(y)).toVar());
    const wx = bspline(f.x), wy = bspline(f.y);
    let s = vec4(0.0);
    for (let y = 0; y < 4; y++) s = s.add(t[y * 4].mul(wx[0]).add(t[y * 4 + 1].mul(wx[1])).add(t[y * 4 + 2].mul(wx[2])).add(t[y * 4 + 3].mul(wx[3])).mul(wy[y]));
    const k = S.uSweN.mul(0.5).div(S.uSweRect.z);
    const gc = (c) => vec2(t[c + 1].a.sub(t[c - 1].a), t[c + 4].a.sub(t[c - 4].a));
    const grad = mix(mix(gc(5), gc(6), f.x), mix(gc(9), gc(10), f.x), f.y).mul(k);
    return { s, grad };
  };

  // Simulated swell and surf: (surface height, foam). Where the sand is dry the surface
  // is tucked just under it, so the water's edge is wherever the simulation puts it.
  const surfAt = (xz) => {
    const out = vec2(0.0).toVar();
    const fade = sweFade(xz).toVar();
    If(fade.greaterThan(0.0), () => {
      const { s } = sweSmooth(xz);
      const sv = s.toVar();
      // the tuck under dry sand, and the froth that rides on a breaking front
      const h = sv.a.sub(smoothstep(0.0, 0.3, sv.r).oneMinus().mul(0.2))
        .add(smoothstep(0.75, 1.15, sv.b).mul(smoothstep(0.1, 0.4, sv.r)).mul(0.15)).toVar();
      If(sv.r.lessThan(0.002), () => { h.assign(min(h, 0.0)); });
      out.assign(vec2(h, sv.b).mul(fade));
    });
    return out;
  };
  // The same for shading: (foam, depth), and the slope of the simulated surface.
  const surfShade = (xz) => {
    const v = vec2(0.0).toVar(), slope = vec2(0.0).toVar();
    const fade = sweFade(xz).toVar();
    If(fade.greaterThan(0.0), () => {
      const { s, grad } = sweSmooth(xz);
      v.assign(vec2(s.b, s.r).mul(fade));
      slope.assign(grad.mul(fade));
    });
    return { v, slope };
  };
  // Velocities, breaking intensity and roller energy (Surf.js packed right half), bilinear.
  const velAt4 = (xz) => {
    const g = cellCoord(xz).toVar();
    const fl = floor(g);
    const i = ivec2(fl).toVar();
    const f = g.sub(fl).toVar();
    const a = velLoad(i.x, i.y), b = velLoad(i.x.add(1), i.y);
    const c = velLoad(i.x, i.y.add(1)), d = velLoad(i.x.add(1), i.y.add(1));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  };
  // Water velocity from the simulation (m/s, x and z), averaged from the cell faces.
  const flowAt = (xz) => {
    const g = cellCoord(xz).toVar();
    const fl = floor(g);
    const i = ivec2(fl).toVar();
    const f = g.sub(fl).toVar();
    const a = velLoad(i.x, i.y).rg, b = velLoad(i.x.add(1), i.y).rg;
    const c = velLoad(i.x, i.y.add(1)).rg, d = velLoad(i.x.add(1), i.y.add(1)).rg;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  };
  // Slope of small ripples on thin, running water, carried along by the flow (two
  // staggered phases of texture advection, as for the foam). g: gradients of xz.
  const rippleSlope = (tex, xz, vel, g) => {
    const T = 1.6, e = 0.08;
    const ph0 = fract(S.uSweTime.div(T)), ph1 = fract(S.uSweTime.div(T).add(0.5));
    const w0 = abs(ph0.mul(2.0).sub(1.0)).oneMinus();
    let sl = vec2(0.0);
    [[ph0, w0], [ph1, w0.oneMinus()]].forEach(([ph, w], k) => {
      const p = xz.sub(vel.mul(ph).mul(T)).mul(0.7).add(k * 13.7).toVar();
      const gs = { x: g.x.mul(0.7), y: g.y.mul(0.7) };
      const at = (o) => tex.sample(p.add(o)).grad(gs.x, gs.y).r;
      const h0 = at(vec2(0.0));
      sl = sl.add(vec2(at(vec2(e, 0.0)).sub(h0), at(vec2(0.0, e)).sub(h0)).div(e).mul(w));
    });
    return sl.mul(0.15);
  };
  return { terrainAt, terrainUV, waveScale, sweFade, sweSmooth, surfAt, surfShade, flowAt, velAt4, rippleSlope, stateLoad, velLoad };
}
