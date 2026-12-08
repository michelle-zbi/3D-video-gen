// chars/legwear.js — swappable legwear + belly gags for makeChar rigs (built for reels/foodcoma, 2026-11-25).
//   import {addLegwear, addBelly, glaze} from '/reelkit/chars/legwear.js';
//   const LW = addLegwear(E, c, {jeans: 0x3d5a8a, sweats: 0x9a9aa2});   // both built once, toggled per frame
//   LW.set('jeans' | 'sweats' | 'off')   // call every frame (in a shot or reset); 'off' = the char's own pants
//   LW.button  — the jeans' waist button (a Mesh on c.root; hide it once it "shoots off"; world pos via LW.buttonW())
//   LW.front(z) — push the jeans' waist front (+ button) out to local z (use B.frontZ(1.92) under a belly)
//   LW.stretch(k) — sweatpants waistband stretch 0..1 (the "infinite room" gag: band widens + bulges)
//   const B = addBelly(E, c, {shirt: <Material|hex>, skin: hex});
//   B.frontZ(y) — local z of the belly front at root height y
//   B.set(size 0..1.4, rideUp 0..1)  // 0 hides it; rideUp lifts the shirt cover so the bare belly + belly button show
//   glaze(E, c, on, {tint: 0xa0521c, mix: .55}) — roast-glaze every material of a char (glossy clearcoat, orange-brown); off restores
// Everything is a pure function of the arguments you pass that frame (render_fast renders frames out of order).
export function addLegwear(E, c, {jeans = 0x3d5a8a, sweats = 0x9a9aa2} = {}) {
  const {THREE, cv, rbox, M, mesh, box, hash} = E;
  const limb = p => p.children.find(ch => ch.isMesh && !ch.userData.detail);
  const legs = [c.RL, c.LL].map(limb);
  const orig = legs.map(m => m.material);
  // denim: twill diagonal + a lighter fade + seams
  const denim = cv(256, 256, (g, w, h) => {
    const col = new THREE.Color(jeans);
    g.fillStyle = `rgb(${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0})`;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.07)';
    g.lineWidth = 2;
    for (let i = -h; i < w; i += 6) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + h, h);
      g.stroke();
    }
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.5, 'rgba(220,235,255,.14)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(230,170,70,.75)';
    g.setLineDash([6, 5]);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(16, 0);
    g.lineTo(16, h);
    g.moveTo(w - 16, 0);
    g.lineTo(w - 16, h);
    g.stroke();
  });
  const heather = cv(256, 256, (g, w, h) => {
    const col = new THREE.Color(sweats);
    g.fillStyle = `rgb(${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0})`;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = hash(i) > 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)';
      g.fillRect(hash(i + 1) * w, hash(i + 2) * h, 2, 5);
    }
  });
  const JM = new THREE.MeshStandardMaterial({map: denim, roughness: 0.85}),
    SM = new THREE.MeshStandardMaterial({map: heather, roughness: 1});
  const SMd = M(new THREE.Color(sweats).multiplyScalar(0.82).getHex(), {roughness: 1});
  const J = new THREE.Group(),
    S = new THREE.Group();
  c.root.add(J);
  c.root.add(S);
  J.userData.detail = S.userData.detail = true;
  const JL = [c.RL, c.LL].map(l => {
    const g = new THREE.Group();
    g.userData.detail = true;
    l.add(g);
    return g;
  });
  const SL = [c.RL, c.LL].map(l => {
    const g = new THREE.Group();
    g.userData.detail = true;
    l.add(g);
    return g;
  });
  // jeans: waistband, belt loops, fly seam, front pockets, rolled hem; the button
  const band = new THREE.MeshStandardMaterial({map: denim, roughness: 0.8, color: 0xd8e0f0});
  rbox(2.08, 0.26, 1.08, band, J, 0, 1.9, 0, 0.05);
  for (const x of [-0.75, -0.25, 0.25, 0.75]) rbox(0.09, 0.3, 0.05, band, J, x, 1.9, 0.55, 0.02);
  box(0.04, 0.5, 0.02, M(0xd8a040), J, 0.12, 1.55, 0.515);
  for (const sx of [-1, 1]) {
    const p = mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 16, Math.PI / 2), M(0xd8a040), J, sx * 0.62, 1.78, 0.51);
    p.rotation.z = sx > 0 ? Math.PI / 2 : Math.PI;
  }
  JL.forEach(g => rbox(1.07, 0.22, 1.07, band, g, 0, -1.78, 0, 0.05));
  const FRONT = rbox(1.5, 0.3, 0.14, band, c.root, 0, 1.92, 0.5, 0.05);
  FRONT.userData.detail = true; // waist front panel (moves out under a belly)
  const button = mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.07, 16),
    M(0xc8b070, {metalness: 0.85, roughness: 0.25}),
    c.root,
    0,
    1.92,
    0.57
  );
  button.rotation.x = Math.PI / 2;
  // sweatpants: ribbed waistband, drawstrings with aglets, cuffs, slouch folds
  const rib = cv(64, 64, (g, w, h) => {
    g.fillStyle = '#888';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) {
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(x, 0, 2, h);
    }
  });
  const RB = new THREE.MeshStandardMaterial({map: rib, color: new THREE.Color(sweats).multiplyScalar(1.05), roughness: 1});
  const WB = new THREE.Group();
  S.add(WB);
  WB.position.set(0, 1.95, 0);
  rbox(2.1, 0.32, 1.1, RB, WB, 0, 0, 0, 0.08);
  for (const sx of [-1, 1]) {
    const s = rbox(0.05, 0.55, 0.05, M(0xf2f2f2), WB, sx * 0.14, -0.32, 0.58, 0.02);
    s.rotation.z = sx * 0.12;
    rbox(0.07, 0.1, 0.07, M(0x666666, {metalness: 0.5}), WB, sx * 0.17, -0.6, 0.58, 0.02);
  }
  SL.forEach(g => {
    rbox(1.0, 0.32, 1.0, RB, g, 0, -1.78, 0, 0.1);
    for (const y of [-0.6, -1.2]) rbox(1.06, 0.06, 1.06, SMd, g, 0, y, 0, 0.03);
  });
  let mode = '';
  function set(m) {
    mode = m;
    J.visible = m === 'jeans';
    JL.forEach(g => (g.visible = m === 'jeans'));
    S.visible = m === 'sweats';
    SL.forEach(g => (g.visible = m === 'sweats'));
    legs.forEach((l, i) => (l.material = m === 'jeans' ? JM : m === 'sweats' ? SM : orig[i]));
    button.visible = m === 'jeans';
    FRONT.visible = m === 'jeans';
    front(0.5);
    WB.scale.set(1, 1, 1);
  }
  function front(z = 0.5) {
    FRONT.position.z = z;
    button.position.z = z + 0.08;
    WB.position.z = Math.max(0, z - 0.5);
  }
  function stretch(k) {
    WB.scale.set(1 + 0.35 * k, 1 + 0.25 * k, 1 + 0.6 * k);
  }
  const buttonW = () => c.root.localToWorld(button.position.clone());
  set('off');
  return {set, stretch, front, button, buttonW, mode: () => mode, JM, SM};
}

export function addBelly(E, c, {shirt = null, skin = null} = {}) {
  const {THREE, mesh, M} = E;
  const g = new THREE.Group();
  g.userData.detail = true;
  g.position.set(0, 2.62, 0.3);
  c.root.add(g);
  const skinM = M(skin ?? c.skin, {roughness: 0.7});
  const shirtM = shirt ? (shirt.isMaterial ? shirt : M(shirt)) : c.torso.material;
  const ball = mesh(new THREE.SphereGeometry(1, 32, 20), skinM, g, 0, 0, 0);
  ball.scale.set(1, 0.9, 0.9);
  const nav = mesh(new THREE.SphereGeometry(0.07, 10, 8), M(0x6a3a2a, {roughness: 0.9}), ball, 0, -0.32, 0.94);
  nav.scale.set(1, 1.4, 0.5);
  const capP = new THREE.Group();
  g.add(capP);
  capP.position.set(0, 0.2, -0.5); // the shirt cover pivots up around a point behind the top of the belly
  const cap = mesh(new THREE.SphereGeometry(1.035, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.7), shirtM, capP, 0, -0.2, 0.5);
  cap.scale.set(1, 0.9, 0.9);
  const hem = mesh(new THREE.TorusGeometry(0.83, 0.045, 6, 40), shirtM, cap, 0, -0.6, 0);
  hem.rotation.x = Math.PI / 2;
  let S = 0;
  // local (root) z of the belly's front surface at root height y (for pushing a waistband out under it)
  function frontZ(y) {
    if (S <= 0.01) return 0.5;
    const ry = (0.8 + 0.35 * S) * 0.9,
      rz = (0.25 + 0.95 * S) * 0.9,
      cy = 2.55 + 0.05 * S,
      cz = 0.35 + 0.05 * S;
    const q = (y - cy) / ry;
    return Math.max(0.5, cz + rz * Math.sqrt(Math.max(0, 1 - q * q)) + 0.02);
  }
  function set(size = 1, rideUp = 0) {
    S = size;
    g.visible = size > 0.01;
    if (!g.visible) return;
    g.scale.set(0.85 + 0.5 * size, 0.8 + 0.35 * size, 0.25 + 0.95 * size);
    g.position.set(0, 2.55 + 0.05 * size, 0.35 + 0.05 * size);
    capP.rotation.x = -0.75 * rideUp;
  }
  set(0);
  return {g, set, frontZ, ball, cap};
}

const _glz = new WeakMap();
export function glaze(E, c, on, {tint = 0xa0521c, mix = 0.55} = {}) {
  const {THREE} = E;
  if (!on && !_glz.has(c)) return;
  if (!_glz.has(c)) {
    const rec = [];
    c.g.traverse(o => {
      if (!o.isMesh) return;
      const one = m => {
        if (m === c.faceM || !m || !m.isMaterial) return m;
        if (m.color && m.color.getHSL({}).l < 0.12) return m; // keep hair/dark trims matte
        const p = new THREE.MeshPhysicalMaterial({
          map: m.map || null,
          color: (m.color ? m.color.clone() : new THREE.Color(0xffffff)).lerp(new THREE.Color(tint), mix),
          roughness: 0.12,
          metalness: 0.05,
          clearcoat: 1,
          clearcoatRoughness: 0.04,
          sheen: 0,
          transparent: m.transparent,
          opacity: m.opacity
        });
        p.color.multiplyScalar(1.1);
        return p;
      };
      rec.push({o, orig: o.material, gl: Array.isArray(o.material) ? o.material.map(one) : one(o.material)});
    });
    _glz.set(c, rec);
  }
  for (const r of _glz.get(c)) r.o.material = on ? r.gl : r.orig;
}
