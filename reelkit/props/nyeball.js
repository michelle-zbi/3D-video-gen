// nyeball.js: a Times Square New Year's Eve ball whose outline is, for some reason, two lobes (reels/timessquare, 2026-12-27).
// Crystal facets, LED colours, a gold seam. The joke is the silhouette only: no skin tones, no anatomy.
//
//   const BALL = makeNYEBall(E, {r: 17});           // r = size in world units; origin = the collar it hangs from
//   BALL.g.position.set(x, y, z);                   // hangs down (-y) from the collar, about 2 r tall and 2.3 r wide
//   BALL.set(T, {cold: 0..1, warm: 0..1, swing: radians, glow: 1});
//     cold = shrivels up tight and small; warm = relaxes, hangs low, one side lower than the other.
// Three morph targets on one faceted sphere, so every state blends. A pure function of its arguments.
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const SHAPES = {
  // lobes: [x, y, radius, y stretch]; neck: [top y, radius at the top, radius at the bottom]
  base: {lobes: [[-0.5, -0.12, 0.6, 1.06], [0.5, -0.17, 0.62, 1.08]], neck: [0.86, 0.17, 0.42], k: 0.17, wrinkle: 0},
  cold: {lobes: [[-0.25, 0.3, 0.35, 1.0], [0.25, 0.28, 0.36, 1.0]], neck: [0.86, 0.2, 0.36], k: 0.08, wrinkle: 0.011},
  warm: {lobes: [[-0.5, -0.5, 0.6, 1.16], [0.5, -0.78, 0.63, 1.2]], neck: [0.86, 0.17, 0.4], k: 0.24, wrinkle: 0}
};
function sdf(s, x, y, z) {
  const [a, b] = s.lobes.map(([cx, cy, r, sy]) => Math.hypot(x - cx, (y - cy) / sy, z) - r);
  const cy = (s.lobes[0][1] + s.lobes[1][1]) / 2, t = Math.min(1, Math.max(0, (y - cy) / (s.neck[0] - cy)));
  const neck = Math.max(Math.hypot(x, z) - (s.neck[2] + (s.neck[1] - s.neck[2]) * t), y - s.neck[0], cy - y);
  return smin(smin(a, b, s.k), neck, 0.2) + s.wrinkle * Math.sin(y * 34 + Math.sin(x * 9) * 1.2);
}

export function makeNYEBall(E, {r = 17, detail = 17, palette = [0x5fb8ff, 0xcfeaff, 0x2f8cf0, 0xf4faff, 0xb48cff, 0x5fe0f0, 0xff9ad8], seam = 0xffc93a} = {}) {
  const {THREE, scene} = E, g = new THREE.Group(), body = new THREE.Group();
  scene.add(g);
  g.add(body);
  const src = new THREE.IcosahedronGeometry(1, detail), P = src.attributes.position, n = P.count;
  const center = {base: [0, -0.1], cold: [0, 0.34], warm: [0, -0.52]};
  const shape = key => {
    const s = SHAPES[key], c = center[key], out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const dx = P.getX(i), dy = P.getY(i), dz = P.getZ(i);
      let hit = 0;
      for (let t = 0.02; t < 2.4; t += 0.02) {
        if (sdf(s, dx * t, c[1] + dy * t, dz * t) > 0) {
          let a = t - 0.02, b = t;
          for (let j = 0; j < 9; j++) sdf(s, dx * (a + b) / 2, c[1] + dy * (a + b) / 2, dz * (a + b) / 2) > 0 ? (b = (a + b) / 2) : (a = (a + b) / 2);
          hit = a;
          break;
        }
      }
      out.set([dx * hit * r, (c[1] + dy * hit - 0.86) * r, dz * hit * r], i * 3);
    }
    return out;
  };
  const base = shape('base'), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
  geo.morphAttributes.position = ['cold', 'warm'].map(k => new THREE.BufferAttribute(shape(k), 3));
  const col = new Float32Array(n * 3), bary = new Float32Array(n * 3), seed = new Float32Array(n), C = new THREE.Color();
  for (let f = 0; f < n; f += 3) {
    const mx = (base[f * 3] + base[f * 3 + 3] + base[f * 3 + 6]) / 3 / r, h = E.hash(f * 0.37 + 5);
    const onSeam = Math.abs(mx) < 0.045;
    C.setHex(onSeam ? seam : palette[Math.floor(h * palette.length)]);
    for (let j = 0; j < 3; j++) {
      col.set([C.r, C.g, C.b], (f + j) * 3);
      bary.set([j === 0 ? 1 : 0, j === 1 ? 1 : 0, j === 2 ? 1 : 0], (f + j) * 3);
      seed[f + j] = onSeam ? 2 : E.hash(f * 1.7 + 11);
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aBary', new THREE.BufferAttribute(bary, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geo.computeVertexNormals();
  const U = {uT: {value: 0}, uGlow: {value: 1}};
  const mat = new THREE.MeshStandardMaterial({vertexColors: true, flatShading: true, roughness: 0.24, metalness: 0.35, envMapIntensity: 1.5});
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBary; attribute float aSeed; varying vec3 vBary; varying float vSeed;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBary = aBary; vSeed = aSeed;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uT, uGlow; varying vec3 vBary; varying float vSeed;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float mb = min(vBary.x, min(vBary.y, vBary.z)), edge = 1. - smoothstep(.0, .05, mb);
        float tw = pow(.5 + .5 * sin(uT * (2. + 5. * fract(vSeed * 7.3)) + vSeed * 40.), 10.);
        float seamF = step(1.5, vSeed);
        totalEmissiveRadiance += uGlow * (vColor.rgb * (.1 + .1 * mb + tw * 1.1 * (1. - seamF)) + seamF * vColor.rgb * .75);
        totalEmissiveRadiance *= mix(1., .35, edge); diffuseColor.rgb *= mix(1., .45, edge);`
      );
  };
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.frustumCulled = false;
  body.add(m);
  // collar and shackle on the pole
  const steel = E.M(0xc9ced6, {metalness: 0.9, roughness: 0.25});
  E.mesh(new THREE.CylinderGeometry(r * 0.24, r * 0.2, r * 0.16, 20), steel, body, 0, r * 0.05, 0);
  E.mesh(new THREE.TorusGeometry(r * 0.24, r * 0.035, 8, 24), steel, body, 0, r * 0.13, 0).rotation.x = Math.PI / 2;
  E.handmade(g, 'new year ball');
  return {
    g,
    body,
    mesh: m,
    r,
    set(T, {cold = 0, warm = 0, swing = 0, glow = 1} = {}) {
      m.morphTargetInfluences[0] = cold;
      m.morphTargetInfluences[1] = warm;
      U.uT.value = T;
      U.uGlow.value = glow;
      body.rotation.z = swing;
      g.visible = true;
    }
  };
}
