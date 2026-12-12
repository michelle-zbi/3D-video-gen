// reelkit/look/handmade.js — hand-built props are a last resort, and they get looked at before they are used.
//
//   const PIZZA = E.handmade(group, 'pizza');      // at build time: "nothing in the catalog fit, I built this one"
//   reelkit/lock.sh node reelkit/prop_preview.mjs <name>   -> reels/<name>/handmade.png: each one alone, 3/4 | front | top
//
// reelkit/asset_check.mjs reads the labels: a registered prop is a decision, an unregistered one that the catalog
// already has is reported as BUILT.
export function makeHandmade({THREE, renderer, scene, camera}) {
  const LIST = [];
  /** Register a hand-built prop (Object3D or character). Returns it. */
  function handmade(obj, label) {
    LIST.push({obj: obj.g || obj, label: label || obj.name || 'prop ' + (LIST.length + 1)});
    return obj;
  }
  const DIRS = [
    [1, 0.7, 1.4],
    [0, 0.15, 1],
    [0.01, 1, 0.3]
  ];
  let undo = null;
  /** Show prop i alone on grey from view v (0 three-quarter, 1 front, 2 top), neutral light. Returns {label, size}. */
  function view(i, v) {
    if (undo) undo();
    const {obj, label} = LIST[i],
      mine = new Set(),
      saved = [],
      hide = new THREE.MeshBasicMaterial({visible: false});
    obj.traverse(o => mine.add(o));
    for (let p = obj; p; p = p.parent) {
      saved.push([p, 'visible', p.visible]);
      p.visible = true;
    }
    scene.traverse(o => {
      if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && !mine.has(o)) {
        saved.push([o, 'material', o.material]);
        o.material = hide;
      }
    });
    scene.updateMatrixWorld(true);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.6),
      key = new THREE.DirectionalLight(0xffffff, 1.6),
      bg = scene.background,
      fog = scene.fog,
      box = new THREE.Box3().setFromObject(obj),
      c = box.getCenter(new THREE.Vector3()),
      size = box.getSize(new THREE.Vector3()),
      r = Math.max(size.length() / 2, 0.05),
      fov = 30,
      half = Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.min(1, camera.aspect)),
      d = new THREE.Vector3(...DIRS[v]).normalize().multiplyScalar((r / Math.sin(half)) * 1.1);
    scene.add(hemi, key);
    scene.background = new THREE.Color(0x9aa3ad);
    scene.fog = null;
    camera.up.set(0, 1, 0);
    camera.position.copy(c).add(d);
    camera.fov = fov;
    camera.near = Math.max(0.01, r / 50);
    camera.updateProjectionMatrix();
    camera.lookAt(c);
    key.position.copy(camera.position).add(new THREE.Vector3(r, r * 2, 0));
    key.target.position.copy(c);
    scene.add(key.target);
    scene.updateMatrixWorld(true);
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    undo = () => {
      for (const [o, k, val] of saved.reverse()) o[k] = val;
      scene.remove(hemi, key, key.target);
      scene.background = bg;
      scene.fog = fog;
      undo = null;
    };
    return {label, size: size.toArray().map(x => +x.toFixed(2))};
  }
  return {handmade, view, list: () => LIST.map(h => h.label), done: () => undo && undo()};
}
