// plate.js: a still of a real place behind our characters ("background plate"), with the camera matched to the camera the
// still was shot with. Plates come from reelkit/plate.mjs (Slop New York = real Manhattan) and are listed in
// reels/<story>/plates.json: {key: {pos, look, fov, ...}} in metres.
//
//   import {makePlates} from '/reelkit/sets/plate.js';
//   const PL = await makePlates(E, {story: 'santacon', origin: [621.9, 600]});     // origin = the plate-frame (x, z) that maps to our (0, 0)
//   in a shot:  PL.use('ave_n', {fov: 50, yaw: -4, pitch: 2, focus: [621, 590]});  // shows the plate, sets the camera, aims the sun + shadow catcher
//               put(YOU, ...PL.W(621, 592), 0); PL.contact(YOU);
//
// How it works: the still is a quad far away (D units) along the plate camera's axis, sized to the plate's field of view.
// Our camera sits exactly where the plate camera was, so it may rotate (yaw/pitch, degrees) and zoom (fov) freely: from a
// fixed position that is free of parallax. It must not move. Keep fov + |yaw|, |pitch| inside the plate's fov.
// Layering is one-way: our meshes always draw in front of the plate. A ShadowMaterial ground plane takes sun shadows and
// contact() adds a soft blob under a character.
const K_DEFAULT = 3.4; // world units per metre (makeChar is 5.9 tall = 1.75 m)

export async function makePlates(E, {story, origin = [0, 0], K = K_DEFAULT, D = 820, gain = 1.12, shadow = 0.42, only} = {}) {
  const {THREE, scene, camera, V} = E;
  const dir = story.includes('/') ? story : `/reels/${story}`;
  const all = await (await fetch(`${dir}/plates.json`)).json();
  const keys = Object.keys(all).filter(k => !only || only.includes(k));
  const loader = new THREE.TextureLoader();
  const P = {};
  const toW = (m, y = 0) => V((m[0] - origin[0]) * K, (m.length > 2 ? m[1] : y) * K, (m[m.length - 1] - origin[1]) * K);
  await Promise.all(
    keys.map(async k => {
      const c = all[k], tex = await loader.loadAsync(`${dir}/plates/${k}.jpg`);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const fov = c.fov || 70, h = 2 * D * Math.tan(THREE.MathUtils.degToRad(fov / 2)), w = (h * 9) / 16;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map: tex, fog: false, depthWrite: false, color: new THREE.Color(gain, gain, gain)}));
      const pos = toW(c.pos), look = toW(c.look), ax = look.clone().sub(pos).normalize();
      m.position.copy(pos).addScaledVector(ax, D);
      m.lookAt(pos);
      m.renderOrder = -10;
      m.castShadow = m.receiveShadow = false;
      m.name = 'plate:' + k;
      scene.add(m);
      E.transient(m);
      P[k] = {mesh: m, pos, ax, fov, yaw0: Math.atan2(ax.x, ax.z), pitch0: Math.asin(ax.y), sun: c.sun || [0.45, 1, -0.35]};
    })
  );
  // shadow catcher (y = 0) + blobs
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({opacity: shadow, fog: false}));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = 0.01;
  catcher.receiveShadow = true;
  catcher.name = 'plate:catcher';
  scene.add(catcher);
  E.transient(catcher);
  const blobTex = E.cv(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(0,0,0,1)');
    r.addColorStop(0.45, 'rgba(0,0,0,.55)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  });
  const blobs = new Map();
  function contact(c, {r = 2.9, opacity = 0.6} = {}) {
    const g = c.g || c;
    let b = blobs.get(g);
    if (!b) {
      b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: blobTex, transparent: true, depthWrite: false, fog: false}));
      b.rotation.x = -Math.PI / 2;
      b.renderOrder = -5;
      scene.add(b);
      E.transient(b);
      blobs.set(g, b);
    }
    const s = r * g.scale.x;
    b.scale.set(s, s * 0.8, 1);
    b.position.set(g.position.x, 0.03, g.position.z);
    b.rotation.z = g.rotation.y;
    b.material.opacity = opacity;
    b.visible = true;
    return b;
  }
  const SC = E.sun.shadow.camera, sc0 = {left: SC.left, right: SC.right, top: SC.top, bottom: SC.bottom, near: SC.near, far: SC.far};
  const fog0 = [scene.fog.near, scene.fog.far];
  let active = null;
  // restore the engine's own sun frustum + fog on frames that use no plate (E.beforeRender runs just before the composer)
  E.beforeRender(() => {
    const on = active;
    active = null;
    if (on) return;
    if (SC.right !== sc0.right) {
      Object.assign(SC, sc0);
      SC.updateProjectionMatrix();
    }
    if (scene.fog.near === 1e5) restoreFog();
  });
  /** Show plate `key` and set the camera. yaw/pitch: degrees off the plate axis (+yaw = right, +pitch = up). focus: plate-frame [x, z]
   *  (metres) the shadows should be sharpest around (default 10 m ahead). range: half-size of the sun shadow box in metres. */
  function use(key, {fov, yaw = 0, pitch = 0, focus, range = 26, fogOff = true} = {}) {
    const p = P[key];
    if (!p) throw new Error('plate.js: no plate "' + key + '" (plates.json has: ' + Object.keys(P).join(', ') + ')');
    active = key;
    p.mesh.visible = true;
    catcher.visible = true;
    const y = p.yaw0 - THREE.MathUtils.degToRad(yaw), t = p.pitch0 + THREE.MathUtils.degToRad(pitch);
    const d = V(Math.sin(y) * Math.cos(t), Math.sin(t), Math.cos(y) * Math.cos(t));
    E.cam(p.pos.clone(), p.pos.clone().addScaledVector(d, 100), fov ?? p.fov * 0.8);
    const f = focus ? toW(focus) : V(p.pos.x + p.ax.x * 10 * K, 0, p.pos.z + p.ax.z * 10 * K);
    f.y = 0;
    E.sun.target.position.copy(f);
    E.sun.position.copy(f).add(V(p.sun[0], p.sun[1], p.sun[2]).normalize().multiplyScalar(260));
    const r = range * K;
    Object.assign(SC, {left: -r, right: r, top: r, bottom: -r, near: 1, far: 700});
    SC.updateProjectionMatrix();
    if (fogOff) {
      scene.fog.near = 1e5;
      scene.fog.far = 1e6;
    }
    return p;
  }
  function restoreFog() {
    scene.fog.near = fog0[0];
    scene.fog.far = fog0[1];
  }
  return {
    P,
    K,
    use,
    contact,
    catcher,
    restoreFog,
    /** plate-frame metres -> our world [x, z] (spread into put(c, ...PL.W(mx, mz), ry)) */
    W: (mx, mz) => [(mx - origin[0]) * K, (mz - origin[1]) * K],
    /** plate-frame metres -> Vector3 */
    V3: (mx, my, mz) => V((mx - origin[0]) * K, my * K, (mz - origin[1]) * K)
  };
}
