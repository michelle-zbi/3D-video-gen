// sets/splat.js — a captured Gaussian splat scene (.ply/.splat/.spz/.ksplat/.sog) as a set, via Spark (sparkjs.dev, MIT).
//   const SP = await makeSplat(E, {url: '/assets/splats/fountain_place.splat', position: [-600, 0, 0], rotation: [0, 0, 0], scale: 3.4});
//   put(YOU, SP.X + 2, SP.Z + 5, 0);   // characters stand on the splat's ground (y = position.y when the file is levelled)
//
// Prepare big captures first: `python3 reelkit/tools/splat_prep.py in.ply out.splat --level --center X,Z --radius R --max N`
// levels the ground to y=0 (+Y up), centres a spot at the origin, crops and drops SH (≈8x smaller). Units stay as
// captured; `scale` turns them into world units (a makeChar is 5.9 tall ≈ 1.75 m, so metres -> ~3.4).
//
// Splats composite with normal meshes: Spark draws them in the transparent pass, depth-tested against our opaque
// meshes (characters occlude the splat; splats in front of a character cover it). They don't write depth and
// ignore three.js lights/fog. A ShadowMaterial ground plane ("catcher") takes the characters' sun shadows.
//
// Determinism: Spark sorts splats back-to-front in a web worker after each camera move. We turn its auto update
// off and register an E.beforeRender hook that regenerates + sorts for the exact final camera of the frame and
// awaits the sort before composer.render(), so renderAt(T) returns a promise and every frame is a pure function of T.
//
// Handles: SPLAT (SplatMesh), G (group: position/rotation/scale), SPARK (SparkRenderer, shared), X, Y, Z,
//          catcher (shadow plane mesh), contact(char, {r, opacity}) (soft blob under the feet, per frame), show(on), stats()
import {SparkRenderer, SplatMesh} from '/node_modules/@sparkjsdev/spark/dist/spark.module.js';

function sparkFor(E) {
  if (E.__spark) return E.__spark;
  const {THREE, scene, camera, renderer, bokeh, W, H} = E;
  const SPARK = new SparkRenderer({renderer, autoUpdate: false, enableLod: false, sortRadial: true});
  SPARK.renderOrder = 10;
  scene.add(SPARK);
  const ST = {sorts: 0, lastSortMs: 0, meshes: [], aperture: 0.15}; // aperture: lens diameter in world units (0 = all sharp)
  // DOF: BokehPass renders a depth pass with an override material, which would draw the splat quads as garbage, and
  // splats write no depth, so they'd read as "infinitely far" and get max blur. During that pass we hide the splats
  // and put an invisible plane at the focus distance behind everything in focus, so splat pixels get no bokeh blur;
  // Spark's own per-splat depth of field (focalDistance/apertureAngle, set per frame below) blurs them correctly.
  const FOCUS = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
  FOCUS.visible = false;
  FOCUS.frustumCulled = false;
  scene.add(FOCUS);
  if (bokeh) {
    const r = bokeh.render.bind(bokeh);
    bokeh.render = (...a) => {
      const v = SPARK.visible,
        fd = camera.position.distanceTo(E.camLook);
      SPARK.visible = false;
      FOCUS.visible = v && ST.meshes.length > 0;
      if (FOCUS.visible) {
        const d = camera.getWorldDirection(new THREE.Vector3());
        FOCUS.position.copy(camera.position).addScaledVector(d, fd);
        FOCUS.quaternion.copy(camera.quaternion);
        const h = 2 * fd * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.2;
        FOCUS.scale.set(h * camera.aspect, h, 1);
        FOCUS.updateMatrixWorld(true);
      }
      r(...a);
      SPARK.visible = v;
      FOCUS.visible = false;
    };
  }
  const tick = () => new Promise(r => setTimeout(r, 0));
  E.beforeRender(async () => {
    if (!ST.meshes.some(m => m.visible && m.parent && isShown(m))) return;
    const t0 = performance.now();
    const fd = camera.position.distanceTo(E.camLook); // splat depth of field, focused where the engine's DOF focuses
    SPARK.focalDistance = fd;
    SPARK.apertureAngle = ST.aperture > 0 ? 2 * Math.atan(ST.aperture / 2 / Math.max(2, fd)) : 0;
    SPARK.renderSize.set(W, H); // composer target size (same in every worker, draft or not)
    camera.updateMatrixWorld(true);
    await SPARK.update({scene, camera}); // regenerate for this camera + kick a sort
    // a sort may still be in flight (driveSort returns early when one is running): wait until the display
    // accumulator is sorted for exactly this view
    const want = camera.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < 2000; i++) {
      if (!SPARK.sorting && SPARK.sortDirty) await SPARK.driveSort();
      if (!SPARK.sorting && !SPARK.sortDirty && SPARK.display === SPARK.current && SPARK.sortedCenter.distanceTo(want) < 1e-3) break;
      await tick();
    }
    ST.sorts++;
    ST.lastSortMs = performance.now() - t0;
  });
  const isShown = o => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  return (E.__spark = {SPARK, ST});
}

export async function makeSplat(
  E,
  {
    url,
    position = [0, 0, 0],
    rotation = [0, 0, 0],
    scale = 1,
    catcher = true,
    catcherSize = 80,
    shadowOpacity = 0.6,
    opacity = 1,
    aperture,
    onProgress
  } = {}
) {
  const {THREE, scene} = E;
  const {SPARK, ST} = sparkFor(E);
  if (aperture !== undefined) ST.aperture = aperture; // shared by all splats
  const G = new THREE.Group();
  G.position.set(...position);
  G.rotation.set(...rotation);
  G.scale.setScalar(scale);
  scene.add(G);
  const SPLAT = new SplatMesh({url, lod: false, onProgress});
  SPLAT.opacity = opacity;
  G.add(SPLAT);
  await SPLAT.initialized;
  ST.meshes.push(SPLAT);
  let plane = null;
  if (catcher) {
    // invisible ground that only shows the sun shadows of our characters (drawn after the splats)
    plane = new THREE.Mesh(
      new THREE.PlaneGeometry(catcherSize, catcherSize),
      new THREE.ShadowMaterial({opacity: shadowOpacity, depthWrite: false})
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(position[0], position[1] + 0.01, position[2]);
    plane.receiveShadow = true;
    plane.renderOrder = 20;
    scene.add(plane);
  }
  // soft contact shadow under a character's feet (ambient occlusion the splat can't give us); call it in the shot
  const blobTex = E.cv(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(0,0,0,1)');
    r.addColorStop(0.45, 'rgba(0,0,0,.55)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  });
  const blobs = new Map();
  function contact(c, {r = 2.6, opacity = 0.55, y = position[1]} = {}) {
    let b = blobs.get(c);
    if (!b) {
      b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: blobTex, transparent: true, depthWrite: false}));
      b.rotation.x = -Math.PI / 2;
      b.renderOrder = 21;
      scene.add(b);
      E.transient(b);
      blobs.set(c, b);
    }
    const s = r * c.g.scale.x;
    b.scale.set(s, s * 0.8, 1);
    b.position.set(c.g.position.x, y + 0.02, c.g.position.z);
    b.rotation.z = c.g.rotation.y;
    b.material.opacity = opacity;
    b.visible = true;
    return b;
  }
  return {
    SPLAT,
    G,
    SPARK,
    X: position[0],
    Y: position[1],
    Z: position[2],
    catcher: plane,
    contact,
    show(on) {
      G.visible = on;
      if (plane) plane.visible = on;
    },
    stats: () => ({...ST, meshes: ST.meshes.length})
  };
}
