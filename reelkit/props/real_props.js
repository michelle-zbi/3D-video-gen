// reelkit/props/real_props.js — small realistic (PBR, metre-scale) props for style: realistic reels (first used by reels/lastslice, 2026-11-25).
// Procedural where no CC0 scan exists (Poly Haven has no fork/napkin/Tupperware). Everything is in METRES, origin at the
// bottom centre (flat props lie on y=0), front = +z. Use them with reelkit/sets/real_dining.js.
//   import * as RP from '/reelkit/props/real_props.js';
//   await RP.loadCutlery(E);             // once (makeRealDining does it): real modelled fork/knife/spoons from assets/turbosquid/cutlery
//   const f = RP.makeFork(E);            // 19 cm silver dinner fork lying flat, tines toward -z (handle toward +z); lofted fallback if not loaded
//   const s = RP.makeSpoon(E, {tea});    // tablespoon (or teaspoon) once loadCutlery ran (else a fork)
//   const k = RP.makeKnife(E);           // 22 cm dinner knife, blade toward -z;  RP.makeServer(E) = pie server
//   const n = RP.makeNapkin(E, {color}); // folded linen napkin
//   const c = RP.makeTaper(E, {h: .2}); c.set(k) burns down (1 = full, 0 = stub); c.flicker(T); c.flame (sprite), c.tip() world pos
//   const t = RP.makeTupperware(E);      // clear tub + lid + masking-tape label; t.lid, t.write(k) writes "PIE" + two underlines (0..1)
//   RP.sitOn(obj, y, THREE)              // drop any object so its bbox bottom sits at y (parent space; parent unrotated/unscaled)
//   RP.crumbs(E, {n, r, seed, color})    // little crust crumbs (group of irregular bits)
//   const d = RP.makePieDish(E, {r: .135, depth: .042, color}); d.floor = inner floor height; d.leftovers (crust ring + crumbs, toggle with .visible)

export const SILVER = THREE => new THREE.MeshPhysicalMaterial({color: 0xd8d8d6, metalness: 1, roughness: 0.12, envMapIntensity: 1});
// polished metal only reads as metal when it mirrors a bright room: give it the scene HDRI at full strength (the scene's
// environmentIntensity is low for the wood/linen), picked up on first render so it follows setMood()
function mirrorEnv(mesh, k = 0.6) {
  mesh.onBeforeRender = (r, scene) => {
    const m = mesh.material,
      env = scene.environment;
    if (env && m.envMap !== env) {
      m.envMap = env;
      m.envMapIntensity = k;
      m.needsUpdate = true;
    }
  };
  return mesh;
}

let _B3 = null; // THREE.Box3, captured from the first maker call (or pass THREE to sitOn)
export function sitOn(obj, y = 0, THREE = null) {
  const Box3 = THREE ? THREE.Box3 : _B3;
  obj.updateMatrixWorld(true);
  const B = new Box3().setFromObject(obj, true);
  let minY = B.min.y;
  if (obj.parent) {
    obj.parent.updateMatrixWorld(true);
    minY -= obj.parent.matrixWorld.elements[13];
  } // parent space (unrotated, unscaled parents)
  obj.position.y += y - minY;
  return obj;
}

function extrudeFlat(THREE, shape, depth, mat, bevel = 0.0012) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0); // shape XY -> lies flat in XZ (shape +y = world -z), bottom at y=0
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---------- cutlery: lofted solids (smooth rounded cross-sections, real thickness taper and the side-view S-bend of real
// flatware) instead of flat cut-outs. loft(rows): each row {z, x, w, h, y} = centre-x, full width, thickness, bottom height.
const lerpKeys = (K, u) => {
  for (let i = 1; i < K.length; i++)
    if (u <= K[i][0]) {
      const [u0, a] = K[i - 1],
        [u1, b] = K[i],
        t = (u - u0) / (u1 - u0 || 1);
      const s = t * t * (3 - 2 * t);
      return a + (b - a) * s;
    }
  return K[K.length - 1][1];
};
function loft(THREE, rows, {seg = 20, n = 3.2, dish = 0} = {}) {
  // superellipse ring per row; dish = how much the edges curl up (spoon-like bowl)
  const pos = [],
    idx = [],
    R = rows.length;
  for (const r of rows)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2,
        c = Math.cos(a),
        sn = Math.sin(a);
      const ex = Math.sign(c) * Math.abs(c) ** (2 / n),
        ey = Math.sign(sn) * Math.abs(sn) ** (2 / n);
      pos.push(r.x + (ex * r.w) / 2, r.y + r.h / 2 + (ey * r.h) / 2 + dish * (r.dish || 0) * ex * ex, r.z);
    }
  for (let i = 0; i < R - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j,
        b = i * seg + ((j + 1) % seg),
        c = a + seg,
        d = b + seg;
      idx.push(a, c, b, b, c, d);
    }
  const cap = (i, flip) => {
    const ci = pos.length / 3,
      r = rows[i];
    pos.push(r.x, r.y + r.h / 2, r.z);
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j,
        b = i * seg + ((j + 1) % seg);
      flip ? idx.push(ci, b, a) : idx.push(ci, a, b);
    }
  };
  cap(0, true);
  cap(R - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const rowsFrom = (N, z0, z1, f) =>
  Array.from({length: N}, (_, i) => {
    const u = i / (N - 1);
    return {z: z0 + (z1 - z0) * u, ...f(u)};
  });
const roundEnd = (u, r) => (u < r ? Math.sqrt(Math.max(0, 1 - ((r - u) / r) ** 2)) : 1); // circular end cap on a width profile
function cutlery(THREE, parts, mat, len, len0) {
  const g = new THREE.Group(),
    m = mat || SILVER(THREE);
  for (const geo of parts) {
    const me = mirrorEnv(new THREE.Mesh(geo, m));
    me.castShadow = me.receiveShadow = true;
    g.add(me);
  }
  g.scale.setScalar(len / len0);
  g.userData.len = len;
  return g;
}

// ---------- modelled cutlery (TurboSquid "cutlery", downloaded manually, not in this repo; subdivided, ~7-13k tris each). Exported so
// the length runs along z with the business end (tines / blade / bowl) toward -z and the thin axis up: same frame as the lofted ones.
const CUT = {};
export async function loadCutlery(E) {
  if (CUT.ready) return CUT.ready;
  const {THREE} = E;
  _B3 = THREE.Box3;
  CUT.ready = (async () => {
    const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
    const gl = new GLTFLoader();
    await Promise.all(
      ['fork', 'knife', 'tablespoon', 'teaspoon'].map(async n => {
        try {
          const g = (await gl.loadAsync(`/assets/turbosquid/cutlery/${n}.glb`)).scene;
          let geo = null;
          g.updateMatrixWorld(true);
          g.traverse(m => {
            if (m.isMesh && !geo) geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
          });
          geo.computeBoundingBox();
          const b = geo.boundingBox,
            c = b.getCenter(new THREE.Vector3());
          geo.translate(-c.x, -b.min.y, -c.z);
          const L = b.max.z - b.min.z;
          geo.scale(1 / L, 1 / L, 1 / L);
          geo.computeVertexNormals(); // unit length
          CUT[n] = geo;
        } catch (e) {
          console.warn('real_props: no modelled', n, e.message);
        }
      })
    );
  })();
  return CUT.ready;
}
function modelled(E, n, len, mat) {
  const {THREE} = E;
  const me = mirrorEnv(new THREE.Mesh(CUT[n], mat || SILVER(THREE)));
  me.castShadow = me.receiveShadow = true;
  const g = new THREE.Group();
  g.add(me);
  g.scale.setScalar(len);
  g.userData.len = len;
  return g;
}
export function makeSpoon(E, {tea = false, len, mat} = {}) {
  const n = tea ? 'teaspoon' : 'tablespoon';
  return CUT[n] ? modelled(E, n, len ?? (tea ? 0.14 : 0.2), mat) : makeFork(E, {len, mat});
}

export function makeFork(E, {len = 0.19, mat} = {}) {
  if (CUT.fork) return modelled(E, 'fork', len, mat);
  const {THREE} = E;
  _B3 = THREE.Box3;
  // body: handle end (z=+.095) -> tine roots (z=-.047); u = 0 at the handle end
  const W = [
    [0, 0.0185],
    [0.1, 0.021],
    [0.4, 0.0155],
    [0.6, 0.0082],
    [0.7, 0.0095],
    [0.86, 0.022],
    [1, 0.0255]
  ];
  const Hk = [
    [0, 0.0019],
    [0.15, 0.0026],
    [0.55, 0.0036],
    [0.7, 0.003],
    [0.9, 0.002],
    [1, 0.0018]
  ];
  const Y = [
    [0, 0.0062],
    [0.2, 0.0046],
    [0.5, 0.0026],
    [0.66, 0.0012],
    [0.85, 0],
    [1, 0.0004]
  ];
  const body = loft(
    THREE,
    rowsFrom(90, 0.095, -0.049, u => ({
      x: 0,
      w: lerpKeys(W, u) * roundEnd(u, 0.055),
      h: lerpKeys(Hk, u) * (0.35 + 0.65 * roundEnd(u, 0.03)),
      y: lerpKeys(Y, u),
      dish: u > 0.72 ? (u - 0.72) / 0.28 : 0
    })),
    {seg: 28, dish: 0.0011}
  );
  // four tines: taper, rounded points, curling up toward the tips; outer ones lean in a touch
  const parts = [body],
    gap = 0.0029,
    tw = (0.0255 - 3 * gap) / 4;
  for (let i = 0; i < 4; i++) {
    const x0 = -0.0255 / 2 + tw / 2 + i * (tw + gap),
      lean = (i - 1.5) * -0.0006;
    parts.push(
      loft(
        THREE,
        rowsFrom(26, -0.044, -0.095, u => ({
          x: x0 + lean * u * u,
          w: tw * (1 - 0.45 * u) * roundEnd(1 - u, 0.09),
          h: 0.0018 * (1 - 0.35 * u) * (0.4 + 0.6 * roundEnd(1 - u, 0.05)),
          y: 0.0004 + 0.0048 * u * u,
          dish: Math.abs(i - 1.5) / 1.5
        })),
        {seg: 16, dish: 0.0008}
      )
    );
  }
  return cutlery(THREE, parts, mat, len, 0.19);
}

export function makeKnife(E, {len = 0.22, mat} = {}) {
  if (CUT.knife) return modelled(E, 'knife', len, mat);
  const {THREE} = E;
  _B3 = THREE.Box3;
  // handle (u 0..0.48, chunky, rounded), bolster, then a thin blade with a curved belly; x shifts so the edge is straight
  const W = [
    [0, 0.017],
    [0.12, 0.0185],
    [0.45, 0.0145],
    [0.5, 0.0085],
    [0.56, 0.0175],
    [0.85, 0.0185],
    [1, 0.006]
  ];
  const Hk = [
    [0, 0.006],
    [0.4, 0.0068],
    [0.47, 0.0058],
    [0.52, 0.0045],
    [0.58, 0.0024],
    [1, 0.0012]
  ];
  const Y = [
    [0, 0.001],
    [0.45, 0.0008],
    [0.55, 0],
    [1, 0]
  ];
  const body = loft(
    THREE,
    rowsFrom(110, 0.11, -0.11, u => {
      const w = lerpKeys(W, u) * roundEnd(u, 0.04) * roundEnd(1 - u, 0.07);
      return {x: 0, w, h: lerpKeys(Hk, u) * (0.4 + 0.6 * roundEnd(u, 0.025)), y: lerpKeys(Y, u)};
    }),
    {seg: 26, n: 3}
  );
  return cutlery(THREE, [body], mat, len, 0.22);
}

export function makeServer(E, {len = 0.25, mat} = {}) {
  // pie server: handle + neck that steps down + wedge blade
  const {THREE} = E;
  _B3 = THREE.Box3;
  const W = [
    [0, 0.016],
    [0.1, 0.018],
    [0.45, 0.012],
    [0.5, 0.009],
    [0.55, 0.016],
    [0.7, 0.058],
    [0.78, 0.06],
    [1, 0.004]
  ];
  const Hk = [
    [0, 0.0045],
    [0.45, 0.0055],
    [0.55, 0.0028],
    [0.65, 0.0016],
    [1, 0.0012]
  ];
  const Y = [
    [0, 0.012],
    [0.4, 0.009],
    [0.52, 0.004],
    [0.6, 0],
    [1, 0]
  ];
  const body = loft(
    THREE,
    rowsFrom(110, 0.125, -0.125, u => ({
      x: 0,
      w: lerpKeys(W, u) * roundEnd(u, 0.05) * roundEnd(1 - u, 0.03),
      h: lerpKeys(Hk, u),
      y: lerpKeys(Y, u),
      dish: u > 0.6 ? 1 : 0
    })),
    {seg: 26, dish: 0.0012}
  );
  return cutlery(THREE, [body], mat, len, 0.25);
}

function linenTex(E, color) {
  return E.cv(256, 256, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const x = (i * 97.13) % w,
        y = (i * 57.71) % h;
      g.fillStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},.05)`;
      g.fillRect(x, y, 1 + (i % 3), 1);
    }
    g.strokeStyle = 'rgba(0,0,0,.06)';
    for (let y = 0; y < h; y += 3) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
  });
}
export function makeNapkin(E, {color = '#b0472f', w = 0.12, d = 0.2} = {}) {
  const {THREE} = E;
  _B3 = THREE.Box3;
  const mat = new THREE.MeshStandardMaterial({map: linenTex(E, color), roughness: 0.95});
  const g = new THREE.Group();
  const a = new THREE.Mesh(new E.RoundedBoxGeometry(w, 0.006, d, 2, 0.0025), mat);
  a.position.y = 0.003;
  a.castShadow = a.receiveShadow = true;
  g.add(a);
  const b = new THREE.Mesh(new E.RoundedBoxGeometry(w * 0.96, 0.005, d * 0.55, 2, 0.0022), mat);
  b.position.set(0, 0.008, -d * 0.2);
  b.rotation.x = 0.04;
  b.castShadow = b.receiveShadow = true;
  g.add(b);
  return g;
}

let _flameTex = null;
function flameTex(E) {
  if (_flameTex) return _flameTex;
  _flameTex = E.cv(64, 128, (g, w, h) => {
    const gr = g.createRadialGradient(32, 84, 2, 32, 76, 40);
    gr.addColorStop(0, 'rgba(255,255,235,1)');
    gr.addColorStop(0.25, 'rgba(255,214,120,.95)');
    gr.addColorStop(0.6, 'rgba(255,140,40,.45)');
    gr.addColorStop(1, 'rgba(255,90,10,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(32, 6);
    g.bezierCurveTo(52, 50, 54, 110, 32, 120);
    g.bezierCurveTo(10, 110, 12, 50, 32, 6);
    g.fill();
  });
  return _flameTex;
}
export function makeTaper(E, {h = 0.2, r = 0.0105, color = 0xf3ead8, light = false} = {}) {
  const {THREE} = E;
  _B3 = THREE.Box3;
  const g = new THREE.Group();
  const wax = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.55,
    sheen: 0.4,
    sheenColor: new THREE.Color(0xfff1d8),
    emissive: 0x2a1505,
    emissiveIntensity: 0.25
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 1, 24), wax);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const drip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, r * 0.18, 6, 20), wax);
  drip.rotation.x = Math.PI / 2;
  g.add(drip);
  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0009, 0.0009, 0.012, 5),
    new THREE.MeshStandardMaterial({color: 0x161009, roughness: 0.9})
  );
  g.add(wick);
  const flame = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: flameTex(E),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      fog: false,
      toneMapped: false
    })
  );
  flame.scale.set(0.016, 0.034, 1);
  g.add(flame);
  const halo = E.glow(g, 0, 0, 0, 0.09);
  halo.material.opacity = 0.35;
  const pl = light ? new THREE.PointLight(0xffb35c, 0, 1.6, 2) : null;
  if (pl) g.add(pl);
  let H = h;
  const api = {
    g,
    body,
    flame,
    halo,
    light: pl,
    h,
    set(k) {
      H = Math.max(0.012, h * k);
      body.scale.y = H;
      body.position.y = H / 2;
      drip.position.y = H - 0.002;
      wick.position.y = H + 0.005;
      flame.position.y = H + 0.018;
      halo.position.y = H + 0.016;
      if (pl) pl.position.y = H + 0.03;
    },
    flicker(T, amp = 1) {
      const f = 1 + amp * (0.06 * Math.sin(T * 23.1) + 0.04 * Math.sin(T * 37.7 + 1.3) + 0.03 * Math.sin(T * 61.3));
      flame.scale.set(0.016 * f, 0.034 * (2 - f) * f, 1);
      halo.material.opacity = 0.32 * f;
      return f;
    },
    lit(on) {
      flame.visible = halo.visible = on;
      if (pl) pl.visible = on;
    },
    tip() {
      return g.localToWorld(new THREE.Vector3(0, H + 0.018, 0));
    }
  };
  api.set(1);
  return api;
}

export function makeTupperware(E, {w = 0.17, d = 0.12, h = 0.065, text = 'PIE'} = {}) {
  const {THREE} = E;
  _B3 = THREE.Box3;
  const g = new THREE.Group();
  const plastic = new THREE.MeshPhysicalMaterial({
    color: 0xdfe8ee,
    roughness: 0.22,
    metalness: 0,
    transparent: true,
    opacity: 0.3,
    clearcoat: 0.6,
    clearcoatRoughness: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const tub = new THREE.Mesh(new E.RoundedBoxGeometry(w, h, d, 3, 0.012), plastic);
  tub.position.y = h / 2;
  tub.renderOrder = 2;
  g.add(tub);
  const lidTex = E.cv(256, 256, (cx, w, h) => {
    cx.fillStyle = '#2f72c0';
    cx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      cx.fillStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},.06)`;
      cx.fillRect((i * 73.1) % w, (i * 31.7) % h, 2, 2);
    }
    cx.strokeStyle = 'rgba(255,255,255,.16)';
    cx.lineWidth = 3;
    for (const k of [10, 22]) cx.strokeRect(k, k, w - 2 * k, h - 2 * k);
  });
  const lidM = new THREE.MeshPhysicalMaterial({
    map: lidTex,
    color: 0xffffff,
    roughness: 0.35,
    transparent: true,
    opacity: 0.9,
    clearcoat: 0.5,
    envMapIntensity: 0.6
  });
  const lid = new THREE.Group();
  const lp = new THREE.Mesh(new E.RoundedBoxGeometry(w + 0.008, 0.012, d + 0.008, 3, 0.005), lidM);
  lp.castShadow = true;
  lid.add(lp);
  const rim = new THREE.Mesh(new E.RoundedBoxGeometry(w - 0.02, 0.004, d - 0.02, 2, 0.002), lidM);
  rim.position.y = 0.007;
  lid.add(rim);
  lid.position.y = h + 0.005;
  g.add(lid);
  // masking-tape label on the lid; write(k) reveals the marker strokes (precomputed states, no per-frame canvas work)
  const N = 16,
    states = [];
  const draw = k =>
    E.cv(256, 96, (c, W, H) => {
      c.fillStyle = '#cdbf98';
      c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(120,90,40,.12)';
      for (let i = 0; i < 40; i++) c.fillRect((i * 37) % W, (i * 19) % H, 6, 1);
      c.strokeStyle = '#151515';
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.lineWidth = 7;
      const strokes = [
        [
          [52, 70],
          [52, 20],
          [80, 20],
          [84, 34],
          [80, 46],
          [52, 46]
        ],
        [
          [112, 20],
          [112, 70]
        ],
        [
          [178, 20],
          [146, 20],
          [146, 70],
          [178, 70]
        ],
        [
          [146, 45],
          [172, 45]
        ],
        [
          [40, 80],
          [205, 78]
        ],
        [
          [44, 89],
          [200, 87]
        ]
      ];
      let budget = k * strokes.length;
      for (const s of strokes) {
        if (budget <= 0) break;
        const f = Math.min(1, budget);
        budget -= 1;
        c.beginPath();
        c.moveTo(...s[0]);
        const segs = s.length - 1,
          upto = f * segs;
        for (let i = 1; i <= Math.ceil(upto); i++) {
          const t = Math.min(1, upto - (i - 1));
          c.lineTo(s[i - 1][0] + (s[i][0] - s[i - 1][0]) * t, s[i - 1][1] + (s[i][1] - s[i - 1][1]) * t);
        }
        c.stroke();
      }
    });
  for (let i = 0; i <= N; i++) states.push(draw(i / N));
  const labM = new THREE.MeshStandardMaterial({map: states[N], roughness: 0.95, envMapIntensity: 0.3});
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.72, w * 0.27), labM);
  lab.rotation.x = -Math.PI / 2;
  lab.position.y = 0.0105;
  lid.add(lab);
  return {
    g,
    tub,
    lid,
    label: lab,
    write(k) {
      labM.map = states[Math.round(Math.min(1, Math.max(0, k)) * N)];
    }
  };
}

export function crumbs(E, {n = 7, r = 0.012, seed = 1, color = 0xa86a32, size = 0.0035} = {}) {
  const {THREE} = E;
  _B3 = THREE.Box3;
  const g = new THREE.Group();
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const mat = new THREE.MeshStandardMaterial({color, roughness: 0.9});
  const jam = new THREE.MeshStandardMaterial({color: 0x6a1410, roughness: 0.35});
  for (let i = 0; i < n; i++) {
    const geo = new THREE.SphereGeometry(size * (0.5 + rnd() * 0.7), 7, 5);
    const m = new THREE.Mesh(geo, i % 4 === 3 ? jam : mat);
    const a = rnd() * 6.283,
      d = Math.sqrt(rnd()) * r;
    m.position.set(Math.cos(a) * d, size * 0.3, Math.sin(a) * d);
    m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    m.scale.set(0.8 + rnd() * 0.6, 0.55 + rnd() * 0.3, 0.7 + rnd() * 0.5);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

export function makePieDish(
  E,
  {r = 0.135, depth = 0.042, color = 0x5a6b7a, glass = false, leftovers = true, seed = 3, smear = false} = {}
) {
  const {THREE} = E;
  _B3 = THREE.Box3;
  const g = new THREE.Group();
  // glazed ceramic pie dish with a fluted rim (lathe profile: outer base -> wall -> rim -> inner wall -> floor)
  const pts = [
    [0, 0],
    [r * 0.78, 0],
    [r * 0.8, 0.004],
    [r * 0.96, 0.034],
    [r * 1.06, 0.036],
    [r * 1.07, 0.041],
    [r * 1.0, 0.042],
    [r * 0.9, 0.012],
    [r * 0.82, 0.007],
    [0, 0.007]
  ].map(([x, y]) => new THREE.Vector2(x, (y * depth) / 0.042));
  const geo = new THREE.LatheGeometry(pts, 72);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      rr = Math.hypot(x, z);
    if (rr > r * 1.03) {
      const a = Math.atan2(z, x),
        k = 1 + 0.02 * Math.cos(a * 24);
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
  }
  geo.computeVertexNormals();
  // stoneware glaze: mottled colour + iron speckles (planar UVs from x/z) so macro shots of the floor aren't a flat colour
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (r * 2.3), 0.5 + p.getZ(i) / (r * 2.3));
  const c0 = new THREE.Color(color),
    hex = k => '#' + c0.clone().multiplyScalar(k).getHexString();
  const glaze = glass
    ? null
    : E.cv(1024, 1024, (cx, w, h) => {
        cx.fillStyle = hex(1);
        cx.fillRect(0, 0, w, h);
        let q = seed * 4999 + 7;
        const rn = () => (q = (q * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 260; i++) {
          const x = rn() * w,
            y = rn() * h,
            rr = 20 + rn() * 90,
            gr = cx.createRadialGradient(x, y, 0, x, y, rr);
          const k = 0.8 + rn() * 0.4;
          gr.addColorStop(0, hex(k) + '55');
          gr.addColorStop(1, hex(k) + '00');
          cx.fillStyle = gr;
          cx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
        }
        for (let i = 0; i < 9000; i++) {
          const x = rn() * w,
            y = rn() * h,
            d = rn();
          cx.fillStyle = d < 0.75 ? `rgba(30,22,16,${0.25 + rn() * 0.45})` : `rgba(255,248,230,${0.15 + rn() * 0.3})`;
          cx.beginPath();
          cx.arc(x, y, 0.6 + rn() * 1.6, 0, 7);
          cx.fill();
        }
        cx.strokeStyle = 'rgba(20,20,20,.07)';
        cx.lineWidth = 1;
        for (let i = 0; i < 120; i++) {
          cx.beginPath();
          let x = rn() * w,
            y = rn() * h;
          cx.moveTo(x, y);
          for (let k = 0; k < 5; k++) {
            x += (rn() - 0.5) * 60;
            y += (rn() - 0.5) * 60;
            cx.lineTo(x, y);
          }
          cx.stroke();
        }
      });
  const mat = glass
    ? new THREE.MeshPhysicalMaterial({
        color: 0xe4eee8,
        roughness: 0.06,
        metalness: 0,
        transparent: true,
        opacity: 0.26,
        clearcoat: 1,
        envMapIntensity: 1.6,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    : new THREE.MeshPhysicalMaterial({
        map: glaze,
        roughness: 0.42,
        clearcoat: 0.5,
        clearcoatRoughness: 0.3,
        envMapIntensity: 0.6,
        side: THREE.DoubleSide
      });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = !glass;
  m.receiveShadow = true;
  if (glass) m.renderOrder = 2;
  g.add(m);
  const api = {g, dish: m, r, floor: 0.0075 * Math.min(1, depth / 0.042 + 0.3), leftovers: null};
  if (leftovers) {
    const lg = new THREE.Group();
    g.add(lg);
    api.leftovers = lg;
    const crust = new THREE.MeshStandardMaterial({color: 0x8f5a2c, roughness: 0.9}),
      jam = new THREE.MeshStandardMaterial({color: 0x5a120e, roughness: 0.3});
    // stuck crust along the wall (broken arcs) + a jam smear on the floor + crumbs
    let s = seed * 7919;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 6; i++) {
      const a0 = rnd() * 6.28,
        rr = r * (0.8 + rnd() * 0.08); // broken crust stuck near the wall
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.0045 + rnd() * 0.003, 7, 5), crust);
      c.position.set(Math.cos(a0) * rr, api.floor + 0.002, Math.sin(a0) * rr);
      c.scale.set(1.5 + rnd(), 0.5, 0.7 + rnd() * 0.4);
      c.rotation.y = -a0;
      c.castShadow = true;
      lg.add(c);
    }
    if (smear) {
      const sm = new THREE.Mesh(new THREE.CircleGeometry(r * 0.18, 18), jam);
      sm.rotation.x = -Math.PI / 2;
      sm.position.set(r * 0.25, api.floor + 0.0004, -r * 0.2);
      sm.scale.set(1, 0.4, 1);
      lg.add(sm);
    }
    const cr = crumbs(E, {n: 10, r: r * 0.75, seed, size: 0.0032});
    cr.position.y = api.floor;
    lg.add(cr);
  }
  return api;
}
