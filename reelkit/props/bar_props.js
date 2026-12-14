// props/bar_props.js — drinks and bar-top pieces. Makers take the engine E and return a THREE.Group.

// Aperol-style spritz in a balloon wine glass (hand-built 2026-12-13 for reels/figuring: the catalog has only a plain
// low-poly wine glass and a martini "cocktail", Polyfork had no spritz). Clear lathe glass, orange drink that follows
// the bowl, ice cubes at the surface, an orange half-wheel on the rim, a black straw. 1.9 studs tall, origin at the foot.
//   const S = makeSpritz(E); S.userData.liq.visible = false   // an empty (finished) glass
export function makeSpritz(E, {drink = 0xff5a00, height = 1.9} = {}) {
  const {THREE, scene, mesh} = E;
  const G = new THREE.Group();
  scene.add(G);
  const k = height / 1.9;
  const bowl = [[0.05, 0.8], [0.3, 0.86], [0.47, 1.05], [0.54, 1.3], [0.51, 1.58], [0.43, 1.82], [0.4, 1.9]];
  const prof = [[0.0, 0.0], [0.36, 0.0], [0.36, 0.04], [0.06, 0.07], [0.045, 0.12], [0.045, 0.74], ...bowl];
  const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * k, y * k)), 28);
  const glassM = new THREE.MeshPhysicalMaterial({color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false});
  const glass = mesh(lathe(prof), glassM, G, 0, 0, 0);
  glass.castShadow = false;
  glass.renderOrder = 2;
  // rim highlight so the glass edge reads against a dark bar
  const rim = mesh(new THREE.TorusGeometry(0.4 * k, 0.014 * k, 6, 28), new THREE.MeshStandardMaterial({color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, transparent: true, opacity: 0.8}), G, 0, 1.9 * k, 0);
  rim.rotation.x = Math.PI / 2;
  const L = new THREE.Group();
  G.add(L);
  const top = 1.52; // drink surface
  const inner = bowl.filter(([, y]) => y < top).map(([r, y]) => [r * 0.94, y + 0.02]);
  const rTop = 0.515 * 0.94;
  const drinkM = new THREE.MeshStandardMaterial({color: drink, emissive: drink, emissiveIntensity: 0.22, roughness: 0.25});
  const liq = mesh(lathe([[0, 0.82], ...inner, [rTop, top], [0, top]]), drinkM, L, 0, 0, 0);
  liq.castShadow = false;
  const iceM = new THREE.MeshStandardMaterial({color: 0xfff3e6, roughness: 0.15, transparent: true, opacity: 0.75});
  for (const [x, z, r] of [[-0.18, 0.1, 0.4], [0.16, -0.12, 1.1], [0.05, 0.22, 2.0]]) {
    const c = mesh(new THREE.BoxGeometry(0.22 * k, 0.22 * k, 0.22 * k), iceM, L, x * k, (top + 0.03) * k, z * k);
    c.rotation.set(0.4, r, 0.3);
    c.castShadow = false;
  }
  // orange half-wheel tucked inside the rim
  const peel = new THREE.MeshStandardMaterial({color: 0xf08a1c, roughness: 0.6}), flesh = new THREE.MeshStandardMaterial({color: 0xffb347, emissive: 0xff8a1c, emissiveIntensity: 0.25, roughness: 0.5});
  const W = new THREE.Group();
  L.add(W);
  const w1 = mesh(new THREE.CylinderGeometry(0.3 * k, 0.3 * k, 0.05 * k, 20, 1, false, 0, Math.PI), peel, W, 0, 0, 0);
  const w2 = mesh(new THREE.CylinderGeometry(0.25 * k, 0.25 * k, 0.056 * k, 20, 1, false, 0, Math.PI), flesh, W, 0, 0, 0);
  for (const w of [w1, w2]) (w.rotation.x = Math.PI / 2), (w.rotation.z = -Math.PI / 2);
  W.position.set(-0.22 * k, (top + 0.02) * k, -0.08 * k);
  W.rotation.set(0, 0.5, 0.35);
  const straw = mesh(new THREE.CylinderGeometry(0.025 * k, 0.025 * k, 1.35 * k, 8), new THREE.MeshStandardMaterial({color: 0x15151a, roughness: 0.5}), L, 0.2 * k, 1.55 * k, 0.05 * k);
  straw.rotation.z = -0.3;
  G.userData.liq = L;
  return G;
}
