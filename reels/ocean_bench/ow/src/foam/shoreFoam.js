import { If, float, vec2, abs, clamp, dot, length, fract, max, min, mix, smoothstep, sqrt } from 'three/tsl';
import { vnoise, fmod } from '../surf/shoreWaves.js';
import { smoothstepDown } from '../core/tsl.js';
import { foamLighting } from './foamLighting.js';

export function shoreFoamPattern(fr) {
  const { u, surface, rp, W, L, N, RP, V, aa, ambEd, col, dist, f1, faceW, fp, gW, scale, shoreFoam, streak, sunRad, sunUp, sws, tr, vWorld, vth, xz } = fr;
  // Shore-wave foam ('waves' mode; after Ultra-Water): whitewater rides shoreward with
  // the bore on a world-space flow map at the phase speed, coverage eroding with age
  // from solid to holes to lace (thresholds on the foam texture's lace and billow
  // channels); lace left behind in the surf zone drifts shoreward; and patchy contact
  // foam where the water thins over the sand. Billows bump the normal and shade their
  // creases; thin foam is tinted by the water; backlit foam glows.
  // ('fast', surface.quality.foam: the same model with one octave per noise, one lace scale
  // and no broad tone tap; the default 'high' is the full pattern)
  const fast = surface.quality?.foam === 'fast';
  // a value noise of one or two octaves: fast keeps the first, renormalised
  const oct = (a, wa, b, wb) => (fast ? a : a.mul(wa).add(b().mul(wb)));
  if (W) If(shoreFoam.add(sws.residual).greaterThan(0.002), () => {
    const ft = surface.uShoreFoam;
    const fs = (uv, k) => ft.sample(uv).grad(gW.x.mul(k), gW.y.mul(k));
    const cover = float(0).toVar(), pat = float(0).toVar(), fh = float(0.5).toVar(), dens = float(0).toVar();
    const fn = vec2(0.0).toVar();
    // (the patterns are laid on the world's xz: on a steep breaker face that squeezes
    // metres of face into a few centimetres of xz and draws them out into vertical drips;
    // there the coordinate along the flow is unrolled down the face, minus the height)
    // (in the rock patch its own surface's slope: the shore waves' steep face isn't drawn
    // there, and unrolling by it laid the pattern along the patch's height contours, in rings)
    const slF = length(RP ? mix(sws.slope, RP.slope, RP.w) : sws.slope).toVar();
    const unroll = smoothstep(0.25, 0.9, slF).toVar();
    const T = u.uTime, wp = vWorld.xz.sub(sws.dir.mul(vWorld.y.mul(unroll)));
    // Coverage edges are antialiased over the pixel's footprint (the pattern runs
    // through its range over ~1/20 of a tile, so d pattern / d m ~ 20 x its scale):
    // never a hard threshold that steps from pixel to pixel
    const pxm = max(length(gW.x), length(gW.y)).toVar();
    const aa = (scale) => clamp(pxm.mul(float(scale).mul(20.0)), 0.02, 0.35);
    // the lace lies in patches and streaks, drifting shoreward, never as an even net
    // (in the rock patch, carried by its flow, at most at a brisk walk)
    const pw = RP ? RP.w.mul(RP.near).toVar() : float(0);
    // (at most half a metre a second: the flow round the rocks turns within a metre or two,
    // and the bubble pattern carried at more over the flow cycle was sheared into smeared,
    // swirly strokes; the foam's coverage itself moves at the water's speed, RockPatch.js)
    const pv = RP ? RP.vel.mul(min(float(1.0), float(0.5).div(max(length(RP.vel), 1e-3)))) : null;
    const drift = RP ? mix(sws.dir.mul(2.8), pv, RP.w) : sws.dir.mul(2.8);
    const patchR0 = smoothstep(0.35, 0.75, oct(vnoise(xz.mul(0.03).sub(drift.mul(T.mul(0.012)))), 0.7, () => vnoise(xz.mul(0.09).add(3.1)), 0.3));
    // and drawn out shoreward into streaks (a noise stretched ~6:1 along the flow)
    const sAlong = dot(wp, sws.dir), sAcross = dot(xz, vec2(sws.dir.y.negate(), sws.dir.x));
    const streak = smoothstep(0.3, 0.7, oct(vnoise(vec2(sAcross.mul(0.22), sAlong.mul(0.035).sub(T.mul(0.05)))), 0.7, () => vnoise(vec2(sAcross.mul(0.6), sAlong.mul(0.1)).add(7.3)), 0.3));
    const patchR = patchR0.mul(0.5).add(streak.mul(0.5)).toVar();
    // the aging foam never lies as an even field: it is carried shoreward in bands along the
    // shore that break up into holes, and torn across by the backwash and the feeder currents
    // of rips into streaks, so no two metres of the surf zone look alike (two value noises:
    // one stretched along the shore and drifting in with the bores, one stretched across it)
    const wq = wp.sub(sws.dir.mul(T.mul(0.9)));
    const blobN = oct(vnoise(wq.mul(0.11).add(17.0)), 0.65, () => vnoise(wq.mul(0.37).add(2.9)), 0.35);
    const bandN = vnoise(vec2(sAcross.mul(0.04), sAlong.mul(0.13).sub(T.mul(0.12))).add(17.0));
    const holeN = (fast ? blobN.mul(0.7).add(bandN.mul(0.3))
      : blobN.mul(0.55).add(bandN.mul(0.25)).add(vnoise(vec2(sAcross.mul(0.1), sAlong.mul(0.035).add(T.mul(0.01))).add(5.3)).mul(0.2))).toVar();
    If(shoreFoam.greaterThan(0.0), () => {
      // (FS: texture tiles per metre; the photo's bubble cells come out ~0.2 m)
      const FLOW_T = 2.5, FS = 0.28;
      // (the pattern's drift capped at a brisk walk: advected at the full phase speed of a
      // big breaker, 6-9 m/s, over the 2.5 s flow cycle, its two phases smeared it into
      // streaks along the flow, the vertical drips down the faces)
      const c0 = sws.wave0.z.div(max(sws.wave0.y, 1e-3));
      const vel0 = sws.dir.mul(min(c0, 2.5));
      const vel = RP ? mix(vel0, pv, RP.w) : vel0;
      const f0 = fract(T.div(FLOW_T)), f1 = fract(T.div(FLOW_T).add(0.5));
      const wb = abs(f0.mul(2.0).sub(1.0)).toVar();
      const b0 = fs(wp.sub(vel.mul(f0.mul(FLOW_T))).mul(FS), FS).toVar();
      const b1 = fs(wp.sub(vel.mul(f1.mul(FLOW_T))).mul(FS).add(0.43), FS).toVar();
      const sh_ = mix(b0.g, b1.g, wb).toVar();
      const sp = mix(b0.r, b1.r, wb).mul(0.3).add(sh_.mul(0.45)).add(fast ? float(0.125) : fs(wp.mul(0.023).add(0.5), 0.023).r.mul(0.25)).toVar();
      // the bore's leading edge is the densest, freshest froth
      const f = min(shoreFoam.add(sws.front.mul(0.8)), 1.0).toVar();
      const w = aa(FS).toVar();
      // fresh foam is nearly solid, eroding through holes as it ages ...
      // (a fresh bore, f > ~0.6, is solid white; holes open only as it thins)
      const t0 = f.mul(-1.5).add(1.05);
      const sc = smoothstep(t0.sub(w), t0.add(0.45).add(w), sp).mul(smoothstep(0.0, 0.4, f)).toVar();
      // ... and as it thins, a net of lace along the pattern's contours (the photo's
      // bright patches alone would erode into flecks), lines narrowing as it decays
      const ridge = abs(sp.sub(0.5)).mul(-2.0).add(1.0);
      const tl = f.mul(-0.45).add(1.0);
      sc.assign(max(sc, smoothstep(tl.sub(w.mul(2.0)), tl.add(0.06).add(w.mul(2.0)), ridge).mul(sqrt(f)).mul(mix(0.25, 0.85, patchR))));
      // a thin, patchy veil on the fresh bore only (an even sheet over the whole inner
      // surf zone reads as ice)
      sc.assign(max(sc, smoothstep(0.45, 0.9, f).mul(smoothstep(0.35, 0.7, sp)).mul(smoothstep(0.1, 0.5, vth)).mul(0.3)));
      // from afar, where the bubble pattern is under a pixel (its mips average to grey,
      // so every threshold on them comes out half-empty), the bore's mean coverage:
      // a fresh bore reads as a solid white band at any distance
      // (in streaks and patches as it ages, never an even sheet: the fresher, the more solid)
      // (and on a steep face too, where the pattern, laid flat on the world, would stretch
      // down the face into vertical drips: there its mean coverage, a soft sheet)
      sc.assign(mix(sc, smoothstep(0.08, 0.55, f).mul(mix(0.45, 0.95, smoothstep(0.3, 0.7, patchR.mul(0.6).add(f.mul(f).mul(0.7))))),
        max(smoothstep(0.04, 0.2, pxm), smoothstep(0.45, 0.9, slF))));
      // (holes open in the foam the bore leaves behind it; only its leading edge stays solid)
      // (round the rock the patch's own froth: its thick white stays whole, only its thinning
      // edge tears open, the holes carried with the patch's flow, not the shore waves')
      sc.mulAssign(mix(smoothstep(0.34, 0.6, holeN.add(f.mul(0.1))), 1.0, max(smoothstep(0.35, 0.85, sws.front), pw.mul(smoothstep(0.35, 0.8, f)).mul(RP ? smoothstep(0.03, 0.25, RP.depth) : 1.0))));
      pat.assign(sp); fh.assign(sh_); dens.assign(f);
      // Round the rocks the whitewater is never one even carpet (refs: Porto Moniz): solid
      // white masses where it is thick, marbled into streaks and lace with blue holes where it
      // thins, all drawn out along the flow. A domain-warped noise stretched 3:1 along the
      // swell, drifting with it: its big cells are the masses (and their height, so they are
      // lit on top and shadowed blue-grey in their hollows, foamLighting), the ridges of a
      // finer one the lace lines across the holes. The fresh bore and the slams stay solid.
      if (RP) If(pw.greaterThan(0.01), () => {
        const dA = sws.dir, dC = vec2(sws.dir.y.negate(), sws.dir.x);
        const q = xz.sub(dA.mul(T.mul(0.35))).toVar();
        const wv = vec2(vnoise(q.mul(0.3).add(1.3)), vnoise(q.mul(0.3).add(8.1))).sub(0.5).mul(3.2);
        const qa = q.add(wv).toVar();
        const sA = vec2(dot(qa, dA), dot(qa, dC)).toVar();
        const big = vnoise(sA.mul(vec2(0.16, 0.45))).mul(0.6).add(vnoise(sA.mul(vec2(0.42, 1.1)).add(4.2)).mul(0.4)).toVar();
        const lines = float(1).sub(abs(vnoise(sA.mul(vec2(0.7, 1.9)).add(9.0)).mul(2.0).sub(1.0)));
        const fresh = smoothstep(0.5, 0.95, sws.front);
        const th = mix(0.8, 0.42, f).toVar();
        const solidM = smoothstep(th.sub(0.07).sub(w), th.add(0.07).add(w), big);
        const laceM = smoothstep(0.8, 0.93, lines).mul(smoothstep(0.1, 0.5, f)).mul(smoothstep(th.sub(0.35), th, big));
        const marble = max(solidM, laceM.mul(0.85));
        sc.mulAssign(mix(1.0, mix(marble, 1.0, fresh), pw));
        fh.assign(mix(fh, smoothstep(th.sub(0.05), th.add(0.3), big).mul(0.7).add(sh_.mul(0.3)), pw));
      });
      fn.assign(mix(b0.ba, b1.ba, wb).mul(2.0).sub(1.0));
      cover.assign(sc);
    });
    If(sws.residual.greaterThan(0.0), () => {
      const fp = fract(T.div(8.0));
      // two cell sizes, blended by a slow noise, so the net never shows one repeating
      // scale; a mip or two softer than the pixel needs (contours of the finest detail
      // would be a speckle, not the metre-sized cells of a lace net)
      const sA = 0.06, sB = 0.032;
      const mS = fast ? float(0) : smoothstep(0.3, 0.7, vnoise(xz.mul(0.02).add(5.0))).toVar();
      const lace = (sc_, o) => mix(fs(wp.sub(drift.mul(fp)).mul(sc_).add(o), sc_ * 3).r,
        fs(wp.sub(drift.mul(fract(fp.add(0.5)))).mul(sc_).add(o + 0.5), sc_ * 3).r, abs(fp.mul(2.0).sub(1.0)));
      const rp = (fast ? lace(sA, 0.0) : mix(lace(sA, 0.0), lace(sB, 0.21), mS)).toVar();
      // (and contact foam where the water thins over the sand, mostly where the bores
      // arrive, broken into drifting patches so it never traces the waterline)
      const act = clamp(sws.residual.mul(1.5).add(shoreFoam), 0.0, 1.0);
      const patches = smoothstep(0.3, 0.6, oct(vnoise(xz.mul(0.7).add(sws.dir.mul(T.mul(0.4)))), 0.65, () => vnoise(xz.mul(2.3)), 0.35));
      const contact = smoothstepDown(0.2, 0.0, vth).mul(smoothstepDown(6.0, 2.0, tr.x.negate())).mul(act.mul(0.5)).mul(patches)
        .mul(smoothstep(0.03, 0.2, vth)).mul(smoothstep(300.0, 600.0, dist).oneMinus());
      // (old foam behind big breakers covers the surf zone more evenly)
    const res = max(sws.residual.mul(mix(patchR, patchR.mul(0.5).add(0.5), smoothstep(0.4, 1.0, sws.wave0.x))), contact).toVar();
      // a net of lines along the pattern's contours, wider where it is fresher
      const rr = abs(rp.sub(0.5)).mul(-2.0).add(1.0);
      const w = aa(fast ? sA / 3 : mix(sA, sB, mS).div(3.0)).mul(2.0);
      // (the lace ages since the last bore passed: its lines thin and, past about a quarter
      // of a period, it survives only in scattered patches and streaks, so the faces of the
      // next, unbroken swell are clear glassy water, not a grey net of cracks; the lines
      // are white films, thinner rather than greyer)
      const age = fmod(sws.wave0.w, 2 * Math.PI).toVar();
      const tl = res.mul(-0.3).add(1.04).add(age.mul(0.022));
      const rc = smoothstep(tl.sub(w), tl.add(0.04).add(w), rr).mul(min(sqrt(res).mul(1.4), 1.0))
        .toVar();
      const trail = max(smoothstepDown(1.6, 0.4, age).mul(smoothstep(0.5, 0.8, patchR)), smoothstep(0.85, 0.98, patchR0).mul(smoothstep(0.75, 0.95, streak)).mul(0.4)).toVar();
      // where there is a lot of it (behind big breakers), whole patches of foam, not
      // just the net's lines: eroding fields, holes opening as they age
      const tf = res.mul(-0.9).add(1.45);
      rc.assign(max(rc, smoothstep(tf.sub(w), tf.add(0.2).add(w), rp).mul(smoothstep(0.45, 0.85, res)).mul(0.9)));
      // from afar, where the pattern is finer than a pixel (its mips average to grey and
      // every threshold on them comes out empty), its mean coverage instead: the bands of
      // old foam stay visible from a distance, as in photographs of a surf zone
      const far = smoothstep(0.12, 0.5, pxm).toVar();
      // (in patches and streaks a few metres to tens of metres across, never an even
      // white sheet)
      const farPatch = smoothstep(0.35, 0.7, oct(vnoise(xz.mul(0.07).sub(drift.mul(T.mul(0.02)))), 0.6, () => vnoise(xz.mul(0.21).add(1.7)), 0.4));
      rc.assign(mix(rc, clamp(res.mul(0.8).sub(0.1), 0.0, 0.6).mul(farPatch.mul(0.75).add(0.25)), far));
      // and none on a steep face: the lace slides off it, and the texture, laid flat on
      // the world, would stretch down it into vertical drips
      rc.mulAssign(smoothstepDown(0.8, 0.35, slF));
      // (the patch's lace ages by its own clock, its foam field, not the shore waves' phase:
      // it streams on in the rock's lee long after the bore that made it has passed)
      rc.mulAssign(mix(trail, 1.0, pw));
      // (the old foam's holes and bands, holeN above)
      rc.mulAssign(smoothstep(0.3, 0.62, holeN.add(res.mul(0.12))));
      // (seen from afar it is whole fields of froth: dense, white)
      If(rc.greaterThanEqual(cover), () => { pat.assign(rp); fh.assign(0.5); fn.assign(vec2(0.0)); dens.assign(mix(res.mul(0.5), res.mul(1.2), far)); });
      cover.assign(max(cover, rc));
    });
    // foam rides the thin water too (the swash and the bores' last metres are white):
    // only where the film vanishes (under 2.5 cm the island's ground draws it, swash
    // foam and all) is it faded, over a band that widens with distance so the far
    // mesh's sliding waterline doesn't flicker
    // (the falling or slamming face in the rock patch: solid, dense white water)
    if (RP) { cover.assign(max(cover, faceW.mul(0.97))); dens.assign(max(dens, faceW)); }
    // (a coverage, never past 1: the residual of big breakers runs past 1 (shoreWaves.js),
    // and a weight over 1 extrapolates the mix past the foam colour, driving the warm
    // channels negative: saturated blue holes in the folded crests under a low sun)
    cover.assign(clamp(cover, 0.0, 1.0));
    cover.mulAssign(smoothstep(0.025, dist.mul(2e-4).add(0.035), vth));
    If(cover.greaterThan(0.0), () => {
      foamLighting({ ...fr, cover, pat, fh, dens, fn });
    });
  });
}
