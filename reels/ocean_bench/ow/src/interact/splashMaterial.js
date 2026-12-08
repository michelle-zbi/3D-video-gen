import * as THREE from 'three/webgpu';
import { Fn, Discard, float, vec2, vec3, vec4, uniform, attribute, varying, select, abs, clamp, dot, exp, floor, fract, length, max, min, mix, normalize, pow, sin, smoothstep, step, instanceIndex, positionGeometry, cameraPosition, cameraViewMatrix, cameraProjectionMatrix } from 'three/tsl';
import { renderHeight } from '../core/renderSize.js';

// Each droplet clump is an instanced quad (corner -1..1) around its world position,
// stretched along its motion as seen on screen (the streak it leaves in an exposure of
// ~1/40 s). A clump is not a blob: real spray is a scatter of separate drops, mostly
// small and mostly clear (drop refs: rock-water-4, the Lysekil splash), so the quad is
// drawn as drops placed by a hash on a grid, each of a random size (many small, a few
// large: a size spectrum close to the exponential one measured for splash drops,
// Villermaux 2007). The nearer the clump, the finer its grid, so a drop is never more than
// a few pixels across: no big round dots. Clumps under a few pixels fall back to their
// average coverage, and none is drawn under ~1.6 px across: tiny or distant drops thin out
// instead of flickering.
// A drop is a ball lens (Garg & Nayar 2004): it shows the environment refracted through
// it, much as the sky and sea round it look (so most of a drop is near the background's
// colour, not white), a bright Fresnel rim, and a sharp glint of the sun: reflected on the
// side toward the sun, and refracted (far brighter) when the drop is between the eye and
// the sun. Mist (a clump spawned with a negative size) is a soft, faint, forward-
// scattering veil instead.
export const hash21 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
export function splashMaterial(sky, { puff = false } = {}) {
  const s = sky.uniforms;
  // pixels per metre at 1 m from the camera
  const uScale = uniform(400).onRenderUpdate(({ renderer, camera }) =>
    camera.isPerspectiveCamera ? renderHeight(renderer) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) : 400);
  const uExposure = uniform(1 / 40);
  const iPos = attribute('iPos', 'vec3'), iVel = attribute('iVel', 'vec3'), iData = attribute('iData', 'vec2');
  const corner = positionGeometry.xy;
  const c = cameraViewMatrix.mul(vec4(iPos, 1.0));
  const v = cameraViewMatrix.mul(vec4(iVel, 0.0)).xyz;
  const depth = max(c.z.negate(), 0.3);
  const mist = iData.x.lessThan(0.0);
  const r0 = abs(iData.x).mul(0.5);
  const px = r0.mul(uScale).div(depth);   // clump radius in pixels
  const grow = max(1.0, float(0.8).div(max(px, 1e-4)));
  const r = r0.mul(grow);
  // stretch along the motion as seen on screen
  const l = length(v.xy);
  const dir = select(l.greaterThan(1e-4), v.xy.div(max(l, 1e-4)), vec2(0.0, 1.0));
  // (in the puff pool the lumps, clumps over ~0.3 m, are torn sheets of water: drawn out
  // along their motion into streaks, as the jets of a plume read in photographs, not balls)
  const half = r.add(l.mul(0.5).mul(uExposure).mul(puff ? select(r0.greaterThan(0.14), 5.0, 1.0) : 1.0));
  const perp = vec2(dir.y.negate(), dir.x);
  const offset = dir.mul(corner.y).mul(half).add(perp.mul(corner.x).mul(r));
  const vUv = varying(corner);
  const vPx = varying(px.mul(grow));
  // drops across the clump: a cell ~4 px, 3 to 10 cells
  const vN = varying(clamp(floor(px.mul(grow).mul(2.0).div(4.0)), 3.0, 10.0));
  const vSeed = varying(float(instanceIndex).mul(0.6180339));
  const vMist = varying(select(mist, float(1), float(0)));
  // (the clump's radius, m: in the puff pool only the big ones are lumps of froth)
  const vR0 = varying(r0);
  // (fast drops are smeared over more pixels: fainter, as a camera records them)
  const vAlpha = varying(select(iData.y.greaterThan(0.0),
    iData.y.div(grow).mul(r.div(half).mul(0.7).add(0.3)).mul(float(1).sub(smoothstep(90.0, 180.0, depth))), 0.0));
  // the sun's direction on screen, in the quad's frame (x across the motion, y along it)
  const sv = cameraViewMatrix.mul(vec4(s.uSunDir, 0.0)).xyz;
  const svl = max(length(sv.xy), 1e-4);
  const vSun = varying(vec2(dot(sv.xy, perp), dot(sv.xy, dir)).div(svl));
  // (and in 3D, z toward the eye: a lump's light on its own round side)
  const vSun3 = varying(vec3(dot(sv.xy, perp), dot(sv.xy, dir), sv.z));
  const vWorld = varying(iPos);
  const m = new THREE.NodeMaterial();
  m.vertexNode = cameraProjectionMatrix.mul(vec4(c.xy.add(offset), c.z, c.w));
  m.fragmentNode = Fn(() => {
    const r2 = dot(vUv, vUv);
    Discard(r2.greaterThan(1.0).or(vAlpha.lessThanEqual(0.0)));
    const sunUp = smoothstep(-0.05, 0.15, s.uSunDir.y);
    const view = normalize(vWorld.sub(cameraPosition));
    const cosS = max(dot(view, s.uSunDir), 0.0);
    const sunL = s.uSunColor.mul(s.uSunIntensity).mul(sunUp);
    // the environment a drop shows: the sky's mean radiance, a little darker (the sea below
    // fills part of its view)
    const skyCol = s.uZenith.mul(0.55).add(s.uHorizon.mul(0.65)).mul(vec3(0.85, 0.9, 0.97));
    let puffOut = null;
    if (puff) {
      const q = vUv.mul(0.5).add(0.5).mul(3.0);
      const cell0 = floor(q), fq = fract(q);
      // whitewater thrown up by a breaker, a clump of aerated water and froth, read as a
      // dense, lumpy white blob with a soft edge, not as separate drops; sunlit on the side
      // facing the sun, and glowing forward-scattering between the eye and a low sun
      // (a blob reaches up to ~0.65 of a cell from its centre: each cell's own and its
      // neighbours' blobs are all drawn, as blobs clipped at their cell's edge showed as
      // pale squares, against dark rock at a low sun most)
      let blobs = float(0);
      for (const [ox, oy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cell = cell0.add(vec2(ox, oy));
        const h1 = hash21(cell.add(vSeed)), h2 = hash21(cell.add(vSeed.mul(1.7)).add(13.1)), h3 = hash21(cell.add(vSeed.mul(2.3)).add(71.7));
        const ctr = vec2(h1, h2).mul(0.5).add(0.25).add(vec2(ox, oy));
        const d = length(fq.sub(ctr)).div(h3.mul(0.22).add(0.12));
        blobs = max(blobs, float(1).sub(smoothstep(0.5, 1.15, d.mul(0.6))).mul(step(0.18, h3)));
      }
      // (a soft core, its blobs only modulating it: drawn as hard-edged blobs, overlapping
      // lumps outlined a plume in round bumps, popcorn)
      const lump = exp(r2.mul(-2.4)).mul(blobs.mul(0.5).add(0.5)).mul(float(1).sub(smoothstep(0.7, 1.0, r2))).mul(1.15);
      // a lump is a ball of froth: lit on its sun side, its shadow side blue-grey with the
      // sky (wrapped a little: light scatters through it), and against the light glowing
      // through its thin edge (forward scattering, strongest at the rim)
      const nrm = vec3(vUv.x, vUv.y, float(1).sub(min(r2, 1.0)).sqrt());
      const lam = clamp(dot(nrm, vSun3).mul(0.75).add(0.25), 0.0, 1.0);
      const edge = smoothstep(0.2, 0.9, r2);
      const fwd = pow(cosS, 6.0).mul(edge.mul(1.2).add(0.4));
      const amb = skyCol.mul(nrm.y.mul(0.25).add(0.85));
      const col = amb.mul(1.05).add(sunL.mul(lam.mul(0.85).add(fwd).add(0.08)));
      puffOut = vec4(col.mul(1.15), lump.mul(vAlpha).mul(0.62));
    }
    // mist: a soft veil of fine drops, lit by the sky and strongly forward-scattering
    const mistA = exp(r2.mul(-3.0)).mul(vAlpha);
    const mistCol = skyCol.mul(1.15).add(sunL.mul(pow(cosS, 4.0).mul(0.6).add(0.08)));
    // drops: one per cell, at a random spot, of a random size (mostly small), some cells empty
    const q = vUv.mul(0.5).add(0.5).mul(vN);
    const cell = floor(q);
    const h1 = hash21(cell.add(vSeed)), h2 = hash21(cell.add(vSeed.mul(1.7)).add(13.1)), h3 = hash21(cell.add(vSeed.mul(2.3)).add(71.7));
    const rd = h3.mul(h3).mul(h3).mul(0.26).add(0.09);
    const ctr = vec2(h1, h2).mul(float(0.8).sub(rd.mul(2.0))).add(rd).add(0.1);
    const bv = fract(q).sub(ctr).div(rd);   // in the drop: -1..1
    const d = length(bv);
    const inDrop = float(1).sub(smoothstep(0.8, 1.0, d)).mul(step(0.3, hash21(cell.add(vSeed.mul(0.7)).add(3.1))));
    // the body: the refracted background, faint; the rim: the sky reflected at grazing
    // incidence (Fresnel), a thin bright ring
    const rim = smoothstep(0.55, 0.9, d);
    const bodyA = inDrop.mul(rim.mul(0.5).add(0.38));
    const bodyCol = skyCol.mul(rim.mul(0.45).add(0.9));
    // the sun's glints: reflected, a small spot toward the sun's side; refracted, on the far
    // side, and blazing when the drop is nearly between the eye and the sun
    const gR = exp(length(bv.sub(vSun.mul(0.5))).pow(2.0).mul(-28.0));
    const gT = exp(length(bv.add(vSun.mul(0.35))).pow(2.0).mul(-22.0));
    const glint = gR.mul(0.6).add(gT.mul(pow(cosS, 3.0)).mul(3.0)).mul(inDrop);
    const ga = min(glint, 1.0);
    const beadA = bodyA.add(ga.mul(float(1).sub(bodyA)));
    const beadCol = bodyCol.mul(bodyA).mul(float(1).sub(ga)).add(sunL.mul(0.6).add(skyCol).mul(glint)).div(max(beadA, 1e-3));
    // under ~3 px a clump's drops can't be told apart: a speck (its drops' mean coverage
    // gathered to its core: a soft disc the clump's size read as a blurry polka dot), lit
    // as the drops are on average
    const soft = float(1).sub(smoothstep(0.12, 0.5, r2.sqrt())).mul(0.85);
    const softCol = skyCol.mul(1.15).add(sunL.mul(pow(cosS, 4.0).mul(0.5).add(0.1)));
    const k = smoothstep(2.5, 6.0, vPx);
    const dropA = mix(soft, beadA, k);
    const dropCol = mix(softCol, beadCol, k);
    const isMist = vMist.greaterThan(0.5);
    const dropOut = vec4(select(isMist, mistCol, dropCol), select(isMist, mistA, dropA.mul(vAlpha)));
    // (in the puff pool, the fine spray a slam or a lip tears off, clumps under ~0.3 m, and
    // the mist are drops and a veil, not lumps: drawn as lumps they fell on the rocks as
    // white popcorn and hung over the water as grey smoke)
    return puffOut ? select(vR0.greaterThan(0.14).and(isMist.not()), puffOut, dropOut) : dropOut;
  })();
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  return m;
}
