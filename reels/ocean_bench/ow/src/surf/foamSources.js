import { If, float, vec2, abs, clamp, dFdx, dFdy, dot, exp, fract, length, max, min, mix, smoothstep, Discard } from 'three/tsl';
import { vnoise, fmod } from './shoreWaves.js';
import { smoothstepDown } from '../core/tsl.js';
import { gradients } from '../core/sampling.js';

// The surf zone's turbidity, the water's thickness over the sand and the waterline's
// coverage, and the shore waves', rock patches' and rocks' foam.
export function shoreFoamSources(fr) {
  const { u, surface, shore, W, RP, faceW, surf, sws, tr, vWorld, xz } = fr;
  // bubbles and stirred-up sand cloud the water where it has broken
  const turb = smoothstep(0.0, 0.3, surf.x).toVar();
  // 'waves' mode: the water's vertical thickness over the sand here, and the surf-zone
  // turbidity: sand stirred up under and behind the bores clouds the water a little
  // (never white: bubbles are the foam layer's job); the thin wash settles clear again
  // (the water's depth over the ground per pixel: 'waves' mode from the breakers' own
  // height at this point, not the interpolated mesh, so the waterline is a smooth curve;
  // above the still waterline the run-up is the ground's swash film, Shore.js)
  const g0 = shore.terrainAt(xz).x.toVar();
  const vth = (W ? g0.greaterThan(0.0).select(0.0, max(sws.disp.y.sub(g0), 0.0))
    : max(vWorld.y.sub(shore.terrainAt(vWorld.xz).x), 0.0)).toVar();
  // (in the rock patch the water's thickness is its own depth, not the shore waves': a surge
  // draining off the shelf thins to nothing where the patch says so, and the foam, the film's
  // reflection and the waterline's tint thin out with it; the shore waves' height there
  // stood a metre over the drained shelf and drew its foam as a solid plate;
  // and where their trough had drained the shelf but the patch still had water, the surface
  // was cut away and the bare shelf showed as a plate)
  if (RP) vth.assign(mix(vth, RP.depth, RP.w));
  // (in the last centimetre the island's ground draws the edge itself, swash film and
  // all: per pixel, so the waterline follows the smooth ground, not where the water's
  // and the ground's triangles happen to cut each other)
  // (antialiased: the edge's coverage over the pixel's footprint, alpha to coverage
  // on the 4x MSAA scene target)
  const edgeA = (W ? clamp(vth.sub(0.02).div(max(abs(dFdx(vth)).add(abs(dFdy(vth))), 1e-4)), 0.0, 1.0).max(u.uUnder) : float(1)).toVar();
  if (W) If(edgeA.lessThanEqual(0.0), () => { Discard(); });
  // (and on the rocks, where the patch's water thins out to nothing)
  // (per pixel, where the wet cells' weight falls below a half: the surface between the last
  // wet and the first dry cell is the drop that tucks it under the rock, never drawn)
  // (as a coverage over the pixel's footprint, not a discard: a discard kills all of the
  // pixel's MSAA samples and drew the waterline round every awash rock as a staircase)
  if (RP) If(RP.w.greaterThan(0.5).and(u.uUnder.lessThan(0.5)), () => {
    const cw = clamp(RP.wetF.sub(0.5).div(max(abs(dFdx(RP.wetF)).add(abs(dFdy(RP.wetF))), 1e-4)).add(0.5), 0.0, 1.0);
    const cd = clamp(RP.depth.sub(0.015).div(max(abs(dFdx(RP.depth)).add(abs(dFdy(RP.depth))), 1e-4)).add(0.5), 0.0, 1.0);
    edgeA.assign(min(edgeA, min(cw, cd)));
    If(edgeA.lessThanEqual(0.0), () => { Discard(); });
  });
  const gW = gradients(vWorld.xz);
  const shoreFoam = clamp(sws.foam, 0.0, 1.0).toVar();
  const aer = float(0).toVar();
  // (bubbles mixed down into the water round the rocks by the slams and the overwash:
  // shoreLookThrough clouds the water there turquoise-white, refs: Porto Moniz)
  const bubW = float(0).toVar();
  // the patch's whitewater: fresh froth where it is thick, lace as it thins. Away from
  // the rock (near: 0) the patch's bores are the shore waves' own, so their whitewater
  // stays, and the surf bands run on through the patch instead of ending at it
  if (RP) {
    const wf = RP.w.mul(RP.near).toVar();
    // (fresh froth from ~0.35: the field's thin film, 0.05-0.3, is lace, the residual's net,
    // streaming in the lee for the ~10 s it lasts, RockPatch.js)
    // (a draining sheet a few cm thin can't hold a dense froth: its foam is torn into lace and
    // patches with the rock showing between them, so under ~0.2 m the field's froth goes over
    // to the lace, broken up by a noise carried with the flow)
    const thin = smoothstep(0.02, 0.22, RP.depth).toVar();
    // (carried with the flow over a bounded 1.6 s cycle, two phases crossfaded: advected by
    // vel * time without bound, the noise was stretched without limit wherever the flow
    // varied and drew the foam as smeared, swirly paint strokes)
    const TC = 1.6, tc0 = fract(u.uTime.div(TC)), tc1 = fract(u.uTime.div(TC).add(0.5));
    const tvel = RP.vel.mul(min(float(1.0), float(2.0).div(max(length(RP.vel), 1e-3))));
    const tearN = (ph, o) => vnoise(xz.sub(tvel.mul(ph.mul(TC))).mul(1.6).add(float(o))).mul(0.6).add(vnoise(xz.sub(tvel.mul(ph.mul(TC))).mul(4.3).add(float(o + 1.3))).mul(0.4));
    const tear = smoothstep(0.35, 0.75, mix(tearN(tc0, 0.0), tearN(tc1, 5.7), abs(tc0.mul(2.0).sub(1.0))));
    const pf = smoothstep(0.3, 0.95, RP.foam).mul(RP.w).mul(mix(tear.mul(0.6), 1.0, thin)), pr = clamp(RP.foam.mul(1.6), 0.0, 1.0).mul(RP.w).mul(mix(tear.mul(0.5).add(0.3), 1.0, thin));
    shoreFoam.assign(max(mix(shoreFoam, pf, wf), pf));
    sws.residual.assign(max(mix(sws.residual, pr, wf), pr));
    shoreFoam.assign(max(shoreFoam, faceW));
    // green water running fast over the rock, a metre or less deep, is aerated through its
    // depth (the overwash's boundary layer reaches the surface): milky, streaked white,
    // never a clear pane over the stone
    aer.assign(smoothstep(0.8, 2.4, length(RP.vel)).mul(smoothstep(1.6, 0.3, RP.depth)).mul(smoothstep(0.0, 0.03, RP.depth)).mul(RP.near).mul(RP.w));
    sws.residual.assign(max(sws.residual, aer.mul(0.55)));
    bubW.assign(max(aer, smoothstep(0.0, 0.35, RP.foam).mul(RP.w)).mul(smoothstep(0.0, 0.06, RP.depth)));
  }
  // The rocks in the surf (the islet, the reef; after Ultra-Water's surf rock): each
  // crest slams into one and leaves a churned skirt that streams off into its lee and
  // fades until the next; noise thresholded by how fresh the hit is, so a slam is a
  // dense burst that tears into lace as it ages, never a solid ring
  // (surface.shoreRocks: { islet: { x, z, r }, reef: { x, z, r } }, the demo's island.js)
  const SHORE_ROCKS = surface.shoreRocks;
  // (the open-sea region, fr.sea, lies beyond every rock's skirt)
  if (W && SHORE_ROCKS && !fr.sea) {
    const hit = exp(fmod(sws.wave0.w, 2 * Math.PI).mul(-0.4)).toVar();
    for (const rk of [SHORE_ROCKS.islet, SHORE_ROCKS.reef]) {
      const rdv = vWorld.xz.sub(vec2(rk.x, rk.z));
      const rl = length(rdv).toVar();
      If(rl.lessThan(rk.r * 2.5 + 16), () => {
        const churn = vnoise(xz.mul(0.55).sub(sws.dir.mul(u.uTime.mul(0.9)))).mul(0.6).add(vnoise(xz.mul(1.9).add(u.uTime.mul(0.35))).mul(0.4));
        const lee = max(dot(rdv, sws.dir).div(max(rl, 1e-3)), 0.0);
        const reach = lee.mul(10.0).add(3.0).mul(hit.mul(0.7).add(0.3)).add(rk.r);
        // (the reef is mostly awash: its skirt is a band round it, not a sheet over it)
        const ring = smoothstepDown(reach, rk.r * 0.95, rl).mul(rk === SHORE_ROCKS.reef ? smoothstep(rk.r * 0.45, rk.r * 0.95, rl) : 1.0);
        const skirt = ring.mul(smoothstep(hit.mul(ring).mul(-0.3).add(0.62), hit.mul(ring).mul(-0.3).add(0.85), churn))
          .mul(mix(0.45, 0.9, hit)).mul(smoothstep(0.0, 0.3, surface.uShoreWave.x)).mul(smoothstep(0.03, 0.2, sws.wave0.x));
        // (the islet's churned collar stays in part over the patch's own: a seaward beach of sand
        // makes few slams, but the collar of churned water round a rocky islet is real)
        const sk = RP ? skirt.mul(RP.w.mul(rk === SHORE_ROCKS.islet ? 0.45 : 0.9).oneMinus()) : skirt;
        shoreFoam.assign(max(shoreFoam, sk.mul(hit)));
        sws.residual.assign(max(sws.residual, sk.mul(0.8)));
      });
    }
  }
  if (W) {
    // (and some sand is always in suspension where the waves stir the bottom)
    const t = clamp(sws.residual.mul(0.8).add(shoreFoam.mul(0.6)).add(smoothstep(0.05, 0.3, sws.wave0.x).mul(0.2)), 0.0, 1.0).mul(smoothstepDown(5.0, 1.0, tr.x.negate())).mul(smoothstep(0.1, 0.8, vth));
    turb.assign(max(t, aer.mul(0.85)));
    If(t.greaterThan(0.0), () => { turb.mulAssign(vnoise(xz.mul(0.08).sub(sws.dir.mul(u.uTime.mul(0.3)))).mul(0.4).add(0.6)); });
  }
  return { turb, g0, vth, edgeA, gW, shoreFoam, bubW };
}
