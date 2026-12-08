import { Fn, If, distance, vec2, vec3, varying, length, max, min, mix, smoothstep, cameraPosition, positionLocal } from 'three/tsl';
import { smoothstepDown } from '../core/tsl.js';
import { GRID } from './radialGrid.js';

// The surface mesh's vertex stage: the radial grid displaced by the FFT waves, the surf
// and the wakes, and the varyings the fragment stage reads.
export function surfaceVertex(fr) {
  const { u, cas, wakeAt, shore, sw, rp, W } = fr;
  // ---- vertex: displaced radial grid ----
  const wp0 = positionLocal.add(u.uCenter);
  const fade = cas.cascadeFade(length(wp0.xz.sub(cameraPosition.xz)));
  // FFT waves (damped in the shallows near the island) plus the surf and the boat wakes'
  // free waves. Surf: the procedural shore breakers (shoreWaves.js, band-limited to this
  // grid's local cell size) or the simulation (Surf.js).
  // (an Fn, as the surf lookups branch)
  const disp = Fn(() => {
    const xz = wp0.xz;
    const d = vec3(0.0).toVar();
    const depth = shore.terrainAt(xz).x.negate().toVar();
    if (W) {
      const cell = GRID.cell(max(length(positionLocal.xz), 0.4));
      const w = sw.waves(xz, cell, null, { shading: false });
      // (the shore waves' horizontal push fades out over the last decimetres of depth:
      // on a steep beach face it would slide vertices up and down the slope and the
      // waterline would come out jagged)
      const push = smoothstep(0.05, 0.6, depth);
      const dO = cas.oceanDisp(xz, fade.mul(sw.cascadeDamp(depth))).toVar();
      d.assign(dO.add(w.disp.mul(vec3(push, 1.0, push))));
      // water can't drain below the bed: a trough over a bar or a flat just under sea
      // level only thins the water (the clearance grows with distance, as the depth
      // buffer's precision falls off)
      const p = xz.add(d.xz);
      const bedP = shore.terrainAt(p).x.toVar();
      If(d.y.lessThan(bedP.add(0.04)), () => {
        const dc = distance(p, cameraPosition.xz);
        // (except in the last few decimetres of the beach face, where a trough really
        // drains the sand: there the water goes under it and the ground draws the wet
        // film, rather than a film of water a few centimetres deep whose depth the
        // triangles between vertices make jagged)
        const floor_ = mix(bedP.sub(0.03), bedP.add(0.04).add(dc.mul(dc).mul(2e-7)), smoothstepDown(-0.08, -0.35, bedP));
        // (a smooth maximum, so the surface eases onto the bed instead of kinking at every
        // vertex where the clamp starts)
        const fl = min(floor_, 0.0).toVar(), kk = 0.06, dd = fl.sub(d.y);
        d.y.assign(dd.greaterThan(kk).select(fl, dd.lessThan(-kk).select(d.y, d.y.add(dd.add(kk).mul(dd.add(kk)).div(4 * kk)))));
      });
      // and above the still waterline it stays under the sand: the run-up is the ground's
      // swash film (Shore.js). A crest left standing over dry ground at a vertex here and
      // there would cut the beach in a sawtooth along the grid's triangles.
      If(bedP.greaterThan(0.0), () => { d.y.assign(min(d.y, bedP.sub(0.03))); });
      // Near the waterline the mesh is lifted just over the ground and the fragment
      // stage cuts the edge per pixel from the breakers' own height (Ocean fragment:
      // vth): where two piecewise-linear surfaces this close cross, the depth test drew
      // the waterline as stair-steps along the grid's cells, and clamped vertices stood
      // up as vertical walls of foam.
      If(bedP.greaterThan(-0.6).and(bedP.lessThan(0.3)), () => {
        const dc = distance(p, cameraPosition.xz);
        d.y.assign(max(d.y, bedP.add(0.05).add(dc.mul(dc).mul(2e-7))));
      });
      // round the rocks the patch's surface takes over (RockPatch.js): its water stands
      // against the faces and runs over and off them; where it is dry the surface tucks
      // under the rock (the fragment stage cuts the waterline per pixel)
      if (rp) {
        const P = rp.sample(xz);
        If(P.w.greaterThan(0.0), () => {
          const chop = smoothstep(0.1, 0.8, P.depth);
          // (the tuck only where the cell is dry: smoothstepDown(0, 0.02, d) is 0 when dry and
          // 1 under water, which sank all the patch's water 0.3 m below its own level, under
          // the shelf's ground wherever it ran thinner than that: the bare shelf showed through
          // as sea floor, cut along the water's triangles)
          const etaR = P.eta.sub(smoothstep(0.0, 0.02, P.depth).oneMinus().mul(0.3));
          d.assign(mix(d, dO.mul(chop).add(vec3(0.0, etaR, 0.0)), P.w));
        });
      }
    } else {
      d.assign(cas.oceanDisp(xz, fade).mul(shore.waveScale(depth)).add(vec3(0.0, shore.surfAt(xz).x, 0.0)));
    }
    return d.add(vec3(0.0, wakeAt(xz).r, 0.0));
  })();
  const vUndisp = varying(wp0.xz, 'vUndisp');
  // (the shore waves' slowly varying phase offset and sets, from the vertices)
  const vShoreNG = W ? varying(Fn(() => vec2(sw.noisePhase(wp0.xz), sw.group(wp0.xz)))(), 'vShoreNG') : null;
  const vHeight = varying(disp.y, 'vHeight');
  const vWorld = varying(wp0.add(disp), 'vWorld');
  return { wp0, fade, disp, vUndisp, vShoreNG, vHeight, vWorld };
}
