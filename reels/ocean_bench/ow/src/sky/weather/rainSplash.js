import * as THREE from 'three/webgpu';
import { Fn, Discard, float, vec2, vec3, vec4, uniform, varying, cross, exp, floor, fract, length, max, min, mix, normalize, select, smoothstep, sqrt, instanceIndex, positionGeometry, cameraPosition, cameraViewMatrix, cameraProjectionMatrix } from 'three/tsl';
import { cascadeUniforms } from '../../waves/sample.js';

// Rain hitting the sea, as seen from a few metres to a few tens: what a drop of 2-5 mm
// throws up where it lands. A drop at its terminal speed (We ~ 1000) makes a crown a
// couple of centimetres across that rises for ~20-40 ms, then a Worthington jet a few
// centimetres tall that pinches off a droplet and falls back over ~50-100 ms (Worthington
// 1908; Engel 1966; Prosperetti & Oguz 1993). Too small to resolve one by one past a few
// metres, but on a dark sea they show as a fizz of short-lived bright specks: the
// surface's grey stipple in heavy rain. (The rings they leave, rain.js, show only up close,
// where a pixel resolves their ~1.7 cm wavelength.)
// Each instance is one impact site that fires once per cycle at a random spot round the
// camera (a disc of radius R), riding the sea's displacement there; the number of sites in
// use follows the impact rate of the drops >= 1 mm (Weather.apply). The splash is drawn as
// an upright billboard: the crown (wide, low) turning into the jet (narrow, tall), never
// under ~1.3 px wide (its opacity scaled down to match, so far ones thin out, not flicker).
export function rainSplashes(sim, sky, r, { count = 8192, radius = 12 } = {}) {
  const s = sky.uniforms;
  const cas = cascadeUniforms(sim);
  const u = {
    uActive: uniform(0),     // sites in use
    uLife: uniform(0.12),    // s, crown + jet
    uPeriod: uniform(0.25),  // s, mean cycle of a site
    uR: uniform(radius),
    uGain: uniform(1),       // stylised opacity (presets rainLook.splash)
    uSize: uniform(1),       // stylised size (presets rainLook.splashSize)
  };
  const hash = (n) => fract(vec3(n, n.mul(1.618).add(0.31), n.mul(2.414).add(0.73)).mul(vec3(0.1031, 0.103, 0.0973)).mul(1013.0).sin().mul(43758.5453));
  const i = float(instanceIndex);
  const h0 = hash(i.mul(0.731).add(5.0));
  const per = u.uPeriod.mul(h0.x.mul(0.6).add(0.7));
  const ph = r.uTime.div(per).add(h0.y);
  const cycle = floor(ph);
  const age = fract(ph).mul(per);
  const h = hash(cycle.mul(13.17).add(i.mul(0.0137)));
  // where: uniform over the disc round the camera
  const rr = sqrt(h.x).mul(u.uR), th = h.y.mul(Math.PI * 2);
  const xz = r.uCam.xz.add(vec2(th.cos(), th.sin()).mul(rr));
  const base = vec3(xz.x, 0.0, xz.y).add(cas.oceanDisp(xz, vec3(1.0))).add(vec3(0.0, 0.004, 0.0));
  const t = age.div(u.uLife);   // 0..1 over its life
  const live = i.lessThan(u.uActive).and(t.lessThan(1.0));
  // size of the drop that made it (2-5 mm): the splash scales with it
  const D = h.z.mul(3.0).add(2.0).mul(1e-3).mul(u.uSize);
  // crown (t < 0.3): ~4-5 D across, ~3 D high; then the jet: ~1.5 D across, up to ~10 D tall,
  // sinking back
  const crown = float(1).sub(smoothstep(0.2, 0.35, t));
  const jetH = smoothstep(0.15, 0.45, t).mul(float(1).sub(smoothstep(0.55, 1.0, t)));
  const w = mix(D.mul(1.6), D.mul(4.5).mul(smoothstep(0.0, 0.12, t).mul(0.6).add(0.4)), crown);
  const hgt = max(D.mul(3.0).mul(crown), D.mul(10.0).mul(jetH));
  const toCam = normalize(cameraPosition.sub(base));
  const right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
  const depth = max(length(cameraPosition.sub(base)), 0.1);
  // never under ~1.3 px across: grown, its opacity scaled down by the area it gained
  const minW = depth.mul(r.uPxAngle).mul(1.3);
  const kw = max(minW.div(w), 1.0), kh = max(minW.div(max(hgt, 1e-4)), 1.0);
  const corner = positionGeometry.xy;   // x -1..1, y 0..1
  const pos = base.add(right.mul(corner.x).mul(w.mul(kw).mul(0.5))).add(vec3(0.0, 1.0, 0.0).mul(corner.y).mul(hgt.mul(kh)));
  const vUv = varying(corner);
  const vCrown = varying(crown);
  const vAlpha = varying(select(live.and(r.uCam.y.sub(base.y).greaterThan(0.0)),
    float(1).div(kw.mul(kh)).mul(u.uGain).mul(float(1).sub(smoothstep(u.uR.mul(0.6), u.uR, rr))).mul(smoothstep(0.0, 0.06, t)), 0.0));
  const m = new THREE.NodeMaterial();
  m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(pos, 1.0)));
  m.fragmentNode = Fn(() => {
    Discard(vAlpha.lessThanEqual(0.0));
    // the crown: a soft low dome, a little brighter round its rim; the jet: a soft column
    // tapering upward (both only a few pixels: no hard edges to alias)
    const x = vUv.x, y = vUv.y;
    const cup = float(1).sub(smoothstep(0.2, 1.0, length(vec2(x, y.sub(0.35).mul(1.5))))).mul(x.abs().mul(0.5).add(0.6));
    const col = float(1).sub(smoothstep(0.1, 1.0, x.abs().div(float(1).sub(y.mul(0.6))))).mul(float(1).sub(smoothstep(0.7, 1.0, y)));
    const a = mix(col, cup, vCrown).mul(vAlpha);
    // water seen against the dark sea: the sky refracted and reflected (as the rain's drops),
    // a little whiter (the crown's rim is aerated)
    const L = s.uZenith.mul(0.6).add(s.uHorizon.mul(0.4)).mul(r.uBright).mul(2.6).add(s.uFlashCol.mul(s.uFlashE.mul(1 / Math.PI)));
    return vec4(L, min(a, 1.0).mul(0.7));
  })();
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = count;
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  return { mesh, u, count, radius };
}
