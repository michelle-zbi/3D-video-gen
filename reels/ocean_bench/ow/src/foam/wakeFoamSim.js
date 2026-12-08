import { BODY_RING, MAX_BOATS, MAX_BODIES } from '../wakes/hull.js';
import { Break, If, Loop, abs, clamp, cos, dot, exp, float, floor, int, inverseSqrt, ivec2, length, max, min, mix, pow, select, sin, smoothstep, sqrt, vec2, vec4 } from 'three/tsl';
import { G } from '../core/tsl.js';
import { vnoise } from '../wakes/noise.js';

// The wakes' foam and aeration: made by the hulls, the bodies and breaking, carried and
// decaying with the water (the wake field's foam pass).

// 4. Foam and aeration. Two populations, both carried by the water (they stay put in
// the world):
//   foam (b): white surface foam. Bubbles big enough to show white rise out in a few
//             seconds, so it fades fast.
//   aeration (g): the cloud of fine bubbles stirred into the water, which turns it a
//             pale milky green and lasts much longer, spreading as the turbulence does.
// Sources: the propeller race and the hull's turbulent boundary layer behind the stern
// (energy in ~ weight x speed^3), breaking crests, and the bow wave breaking against the
// hull. Turbulence is streaky, so the race is fed in uneven strands across the track.
export function makeFoamPass({ grid, cellXZ, u, load, clampC, inside, cell, shift, self }) {
  return (state, prev, next) => grid.pass(next, (x, y) => {
    const xz = cellXZ(x, y).toVar();
    const t = u.time;
    const wavesAt = (c) => load(state, clampC(c).x, clampC(c).y).r;
    // foam, aeration, splash foam
    const prevAt = (c) => select(inside(c), load(prev, clampC(c).x, clampC(c).y), vec4(0)).bga;
    const ic = ivec2(x, y);
    const waves = wavesAt(ic).toVar();
    // Under a floating object the surface is the object's bottom, and the free part there
    // holds its own pressure head. What it floats in (and what the buoyancy probe should
    // read) is the water level around it: blend in the mean on a ring just outside it.
    Loop(MAX_BODIES, ({ i }) => {
      If(i.greaterThanEqual(int(u.bodies)), () => { Break(); });
      const a = u.bodyA.element(i).toVar();
      const s = inverseSqrt(a.z.mul(2.0)).toVar();   // sigma (m)
      const d = xz.sub(a.xy).toVar();
      const r = length(d).toVar();
      If(r.lessThanEqual(s.mul(2.5)), () => {
        // a plane through the ring keeps the slope of longer waves running past (the
        // object's own rings are symmetric and drop out of it)
        const ring = float(0).toVar(), grad = vec2(0).toVar();
        for (let k = 0; k < 8; k++) {
          const e = vec2(Math.cos(k * 0.785398), Math.sin(k * 0.785398));
          const p = floor(a.xy.add(e.mul(s.mul(BODY_RING))).sub(u.rect.xy).div(cell));
          const w = wavesAt(ivec2(int(p.x), int(p.y))).toVar();
          ring.addAssign(w);
          grad.addAssign(e.mul(w));
        }
        const level = ring.mul(0.125).add(dot(grad.div(s.mul(4 * BODY_RING)), d));
        waves.assign(mix(waves, level, float(1).sub(smoothstep(s.mul(1.5), s.mul(2.5), r))));
      });
    });
    const steep = length(vec2(wavesAt(ic.add(ivec2(1, 0))).sub(wavesAt(ic.sub(ivec2(1, 0)))), wavesAt(ic.add(ivec2(0, 1))).sub(wavesAt(ic.sub(ivec2(0, 1)))))).div(cell.mul(2.0)).toVar();
    // Breaking crests. Wake waves start to spill well before the linear field's resolved
    // slope reaches Stokes' limit: the 1 m grid smooths a crest's sharp top, so its
    // resolved slope reads ~2/3 of the true one. Spilling (and foam) from a resolved slope
    // of ~0.08-0.1, i.e. a true steepness ak ~0.13-0.15 for the short, peaked bow waves.
    // It comes and goes along a crest. As the crest runs on, the foam it leaves lines up
    // along the divergent waves.
    const crest = smoothstep(0.0, 0.03, waves);
    const whitecap = smoothstep(0.08, 0.24, steep).mul(crest).toVar();
    If(whitecap.greaterThan(0.0), () => {
      whitecap.mulAssign(vnoise(xz.mul(0.5).add(vec2(t.mul(0.45), t.mul(-0.3)))).mul(vnoise(xz.mul(1.1).sub(t.mul(0.35)))).mul(1.5).add(0.25));
    });

    const race = float(0).toVar(), bow = float(0).toVar(), lines = float(0).toVar(), contact = float(0).toVar();
    Loop(MAX_BOATS, ({ i }) => {
      If(i.greaterThanEqual(int(u.count)), () => { Break(); });
      const a = u.hullA.element(i).toVar(), b = u.hullB.element(i).toVar();
      const fi = float(i);
      const rel = xz.sub(a.xy).toVar();
      const r2 = dot(rel, rel).toVar();
      const q = vec2(dot(rel, a.zw), dot(rel, vec2(a.w.negate(), a.z))).toVar();
      // Bow-wave breaking, tracked analytically rather than read off the grid (which
      // flattens a bow wave's sharp crest). The first divergent crest leaves each bow
      // shoulder along the Kelvin angle, 19.47 degrees, narrowing on the plane to
      // ~1 / (2 sqrt(2 pi) Fr) (Rabaud & Moisy 2013). How hard it breaks grows with the
      // length Froude number and with a bluff bow (beam over length), from Fr ~0.2. On the
      // plane the spray root along the wetted chines throws spray sheets that fall in a
      // white V along the same lines, starting further aft. The foam goes in where the
      // crest is breaking, fading over a few ship lengths (30-80 m) as it stops breaking.
      const Lw = b.x.mul(2.0).toVar();
      const Fr = b.w.div(sqrt(max(Lw, 1.0).mul(G))).toVar();
      const plane = smoothstep(4.0, 9.0, b.w).toVar();
      const brk = smoothstep(0.17, 0.4, Fr).mul(clamp(b.y.mul(3.5).div(b.x), 0.3, 1.4)).add(plane.mul(0.6)).toVar();
      const fade = clamp(Lw.mul(2.5), 20.0, 45.0).toVar();
      const reach = b.x.add(fade.mul(3.0));
      If(brk.greaterThan(0.01).and(r2.lessThan(reach.mul(reach))), () => {
        const ang = min(0.3398, float(0.1995).div(max(Fr, 0.05)));
        const ca = cos(ang), sa = sin(ang);
        const q0 = mix(vec2(b.x.mul(0.8), b.y.mul(0.55)), vec2(b.x.mul(0.1), b.y.mul(0.95)), plane).toVar();
        const sAft = q0.x.sub(q.x).toVar();
        If(sAft.greaterThan(0.0), () => {
          const d = abs(q.y).sub(q0.y).mul(ca).sub(sAft.mul(sa)).toVar();       // across the line
          const along = abs(q.y).sub(q0.y).mul(sa).add(sAft.mul(ca)).toVar();   // down the line
          const w = along.mul(0.01).add(0.35);
          // breaking comes and goes along the crest: broken into lengths, fixed in the water
          const bits = vnoise(xz.mul(0.35).add(fi.mul(3.7))).mul(vnoise(xz.mul(1.1).sub(fi.mul(1.9))).add(0.5)).mul(0.9).add(0.55);
          lines.addAssign(brk.mul(exp(along.negate().div(fade))).mul(exp(d.mul(d).div(w.mul(w)).negate())).mul(bits).mul(smoothstep(0.0, 2.0, along)));
        });
      });
      const near = b.x.add(6.0);
      If(r2.lessThanEqual(near.mul(near)), () => {   // the rest happens at the hull
        // The turbulent wake: the hull's boundary layer and (for a powered boat) the
        // propeller race shed just astern, about a beam wide. The energy going into
        // turbulence is the drag power, ~ weight x speed^3.
        const behind = smoothstep(b.x.negate().sub(1.5), b.x.negate().add(0.5), q.x).mul(float(1).sub(smoothstep(b.x.negate().add(0.5), b.x.negate().add(3.0), q.x)));
        const across = float(1).sub(smoothstep(b.y.mul(0.35), b.y.mul(1.05), abs(q.y)));
        const weight = b.x.mul(b.y).mul(b.z).mul(1.58);   // displaced volume (m^3), see HULL_AREA
        const power = clamp(weight.mul(b.w).mul(b.w).mul(b.w).div(550.0), 0.0, 2.0);
        const ba = behind.mul(across).toVar();
        // turbulence is streaky and lumpy: strands ~1 m apart that wander, cut into clumps
        // as eddies are shed (a few a second)
        If(ba.greaterThan(0.0), () => {
          const strand = vnoise(vec2(q.y.mul(1.1).add(fi.mul(13.0)), t.mul(0.3))).toVar();
          const clump = vnoise(vec2(q.y.mul(0.6).sub(fi.mul(5.0)), t.mul(1.3)));
          // a sailing ship has no propeller race, only its hull's turbulent boundary layer
          race.addAssign(ba.mul(power).mul(u.hullC.element(i).x.mul(0.65).add(0.35)).mul(strand.mul(strand).mul(strand).mul(2.2).add(0.15)).mul(clump.mul(1.4).add(0.3)));
        });
        // the bow wave curling over against the stem and shoulders, peeling off in strands
        const uu = q.x.div(b.x).toVar();
        const e = length(vec2(uu, q.y.div(b.y.mul(max(float(1).sub(smoothstep(0.0, 1.0, uu).mul(0.85)), 0.15)))));
        const rim = smoothstep(0.9, 1.02, e).mul(float(1).sub(smoothstep(1.05, 1.35, e))).mul(smoothstep(-0.3, 0.4, uu)).toVar();
        If(rim.greaterThan(0.0), () => {
          const peel = pow(vnoise(vec2(q.y.mul(2.2).add(fi.mul(7.0)), q.x.mul(0.3).add(t.mul(0.6)))), 2.0).mul(1.8).add(0.2);
          // (per square metre of track a faster hull spends less time over it: scale the rate
          // with speed so the white it leaves per metre doesn't thin out)
          bow.addAssign(rim.mul(smoothstep(0.08, 0.25, steep).add(smoothstep(0.17, 0.4, Fr)).add(plane)).mul(peel).mul(max(1.0, b.w.div(3.0))));
        });
        // Contact foam: all along the waterline of a moving hull the water is torn at the
        // hull's skin (the pressure gradient is steepest there and the boundary layer is
        // turbulent), leaving a thin white ring round it that streams aft.
        const ring = smoothstep(0.85, 1.0, e).mul(float(1).sub(smoothstep(1.0, 1.25, e))).toVar();
        If(ring.greaterThan(0.0), () => {
          const tear = vnoise(vec2(q.y.mul(1.7).sub(fi.mul(2.3)), q.x.mul(0.5).add(t.mul(0.9))));
          contact.addAssign(ring.mul(smoothstep(0.5, 2.5, b.w)).mul(tear.mul(1.2).add(0.4)));
        });
      });
    });

    // floating objects: the white water of a splash (spray falling back, the collapsing
    // cavity) and of a hull churning the surface, out to where the spray lands
    const bodyFoam = float(0).toVar(), bodyAir = float(0).toVar();
    Loop(MAX_BODIES, ({ i }) => {
      If(i.greaterThanEqual(int(u.bodies)), () => { Break(); });
      const bb = u.bodyB.element(i).toVar(), bc = u.bodyC.element(i).toVar();
      const fi = float(i);
      If(bb.x.add(bb.y).add(bc.y).greaterThan(0.0), () => {
        const r = length(xz.sub(u.bodyA.element(i).xy)).toVar();
        // the foam ring on the first crest running out from a splash, about a metre wide
        const rw = bc.x.mul(0.08).add(0.5);
        const dr = r.sub(bc.x);
        bodyFoam.addAssign(bc.y.mul(exp(dr.mul(dr).div(rw.mul(rw)).negate())).mul(vnoise(xz.mul(1.3).sub(fi.mul(5.1))).mul(1.2).add(0.4)));
        If(r.lessThanEqual(bb.w), () => {
          // heaviest in a ring just outside the object
          const shape = float(1).sub(smoothstep(bb.z.mul(0.4).add(bb.w.sub(bb.z).mul(0.5)), bb.w, r)).mul(smoothstep(0.0, bb.z, r).mul(0.45).add(0.55));
          // solid in the middle, broken into clots toward the edge
          const clots = mix(1.0, vnoise(xz.mul(1.7).add(fi.mul(7.3))).mul(vnoise(xz.mul(0.8).sub(fi.mul(3.1)).add(t.mul(0.2)))).mul(1.3).add(0.35), smoothstep(0.3, 1.0, r.div(bb.w)));
          bodyFoam.addAssign(bb.x.mul(shape).mul(clots));
          bodyAir.addAssign(bb.y.mul(shape));
        });
      });
    });

    const pc = ic.add(shift).toVar();
    // Carried downwind by the surface drift, and in turbulent water stirred by its eddies:
    // a divergence-free eddy velocity (curl of a noise stream function, eddies ~4 m across
    // turning over in ~20 s, ~0.3 m/s where the water is fully churned; the aeration marks
    // how turbulent the water still is). Stirring stretches the foam into marbled streaks
    // and frays the edges of the band. Fetched from upstream, bilinear between cells.
    const turb = smoothstep(0.05, 0.6, prevAt(pc).y).toVar();
    const eddy = vec2(0).toVar();
    If(turb.greaterThan(0.0), () => {
      const ep = xz.mul(0.25).add(vec2(t.mul(0.04), t.mul(-0.03))).toVar();
      const n0 = vnoise(ep).toVar();
      eddy.assign(vec2(vnoise(ep.add(vec2(0, 0.15))).sub(n0), n0.sub(vnoise(ep.add(vec2(0.15, 0))))).div(0.15).mul(0.25).mul(turb));
    });
    const up = u.drift.add(eddy).mul(u.dt).div(cell).negate().toVar();
    const fl = floor(up).toVar();
    const o0 = pc.add(ivec2(int(fl.x), int(fl.y))).toVar();
    const fr = up.sub(fl).toVar();
    const c = mix(mix(prevAt(o0), prevAt(o0.add(ivec2(1, 0))), fr.x), mix(prevAt(o0.add(ivec2(0, 1))), prevAt(o0.add(ivec2(1, 1))), fr.x), fr.y).toVar();
    const nb = prevAt(pc.add(ivec2(1, 0))).add(prevAt(pc.sub(ivec2(1, 0)))).add(prevAt(pc.add(ivec2(0, 1)))).add(prevAt(pc.sub(ivec2(0, 1)))).mul(0.25).toVar();
    // eddy diffusion (~0.4 m^2/s for the surface foam, ~1 m^2/s for the bubble cloud,
    // which the turbulence carries further) and bubble rise.
    // Two foam populations, because they last very differently:
    //  - a ship's wake (foam, aeration): the turbulence keeps fine bubbles in the water for
    //    ~50 s, and the film they feed thins over ~20 s, so lines of it trail a minute
    //    behind a ship;
    //  - a splash (splash foam): coarse bubbles from a short, violent entry. The dense white
    //    collapses within a second or two as they rise and burst, the lace left is gone in
    //    ~5-8 s, and a crate leaves nothing after ~10 s.
    const c2 = cell.mul(cell);
    const foam = mix(c.x, nb.x, clamp(u.dt.mul(1.6).div(c2), 0.0, 0.9)).mul(exp(u.dt.mul(-0.05))).toVar();
    const air = mix(c.y, nb.y, clamp(u.dt.mul(4.0).div(c2), 0.0, 0.9)).mul(exp(u.dt.mul(-0.02))).toVar();
    const spl = mix(c.z, nb.z, clamp(u.dt.mul(1.6).div(c2), 0.0, 0.9)).toVar();
    spl.assign(select(spl.greaterThan(1.0), spl.sub(1.0).mul(exp(u.dt.negate().div(0.6))).add(1.0), spl.mul(exp(u.dt.negate().div(2.2)))));
    // wakes breaking as they run into shallow water
    const depth = self.depthAt(xz).toVar();
    const surfBreak = smoothstep(0.3, 0.45, abs(waves).div(max(depth, 0.05))).mul(smoothstep(-0.1, 0.2, depth));
    // a breaker's foam lasts as long as the air it drives down: small crests (a crate's
    // rings, ripples) leave short-lived foam like a splash's, ship-sized ones (crests
    // ~0.1-0.3 m and up) long-lived lines
    const big = smoothstep(0.06, 0.2, waves).toVar();
    // (the race right astern is churned white water: fed hard enough to stay above 1, the
    // fresh level, over the first beam or two behind the transom)
    foam.addAssign(race.mul(3.0).add(bow.mul(4.0)).add(contact.mul(2.0)).add(surfBreak.mul(4.0)).mul(u.dt));
    // breaking crests lay lace, not churn: they fill the film up to ~1 but never past it
    foam.addAssign(whitecap.mul(2.0).mul(big).add(lines.mul(0.5)).mul(u.dt).mul(float(1).sub(smoothstep(0.6, 1.0, foam))));
    // above 1 the foam is fresh white water (an active source: the churn right astern); it
    // settles into the bubble film within a second or two (bright white only right astern)
    foam.assign(select(foam.greaterThan(1.0), foam.sub(1.0).mul(exp(u.dt.negate().div(0.7))).add(1.0), foam));
    air.addAssign(race.mul(1.6).add(whitecap.mul(0.7).mul(big)).add(bow.mul(0.6)).add(contact.mul(0.4)).add(lines.mul(0.3)).mul(u.dt));
    spl.addAssign(bodyFoam.add(bodyAir.mul(0.3)).mul(u.dt));
    // bow-wave lines and small breakers lay froth up to ~0.9; only a splash goes past it
    spl.addAssign(whitecap.mul(2.2).mul(big.oneMinus()).add(lines.mul(2.5)).mul(u.dt).mul(float(1).sub(smoothstep(0.5, 0.9, spl))));
    const wetness = smoothstep(-0.1, 0.5, depth);
    return vec4(waves, clamp(air.mul(wetness), 0.0, 1.0), clamp(foam.mul(wetness), 0.0, 1.6), clamp(spl.mul(wetness), 0.0, 1.6));
  });
}
