// sets/room.js — interior building blocks (from six7.html / door.html).
//   room(E, x, {w,d,h,floor,floorC,wall,wallTex}) -> Group at (x,0,0): floor + back/side walls + skirting, OPEN toward +z (camera side)
//   doorLeaf(E, parent, x, z, {color,w,h,knob}) -> hinged door Group against a back wall (rotate .rotation.y to open); userData {K, lever}
//   windowOn(E, parent, x, y, z, ry, w, h, map) -> framed window with a canvas-texture view (default: night sky)
//   lightMats(E) -> shared emissive materials {porchOn, porchOff, lampOn} (cached per engine)
export function lightMats(E) {
  if (E._lightMats) return E._lightMats;
  const {THREE} = E;
  return (E._lightMats = {
    porchOn: new THREE.MeshStandardMaterial({color: 0xfff0c0, emissive: 0xffb050, emissiveIntensity: 4}),
    porchOff: new THREE.MeshStandardMaterial({color: 0x4a4a44, roughness: 0.5}),
    lampOn: new THREE.MeshStandardMaterial({color: 0xfff0c0, emissive: 0xffc070, emissiveIntensity: 5})
  });
}
export function room(E, x, {w = 26, d = 22, h = 13, floor = 'wood_floor', floorC = 0xb98a5a, wall = 0xe9dccb, wallTex = 'plaster'} = {}) {
  const {THREE, scene, mesh, box, PM} = E;
  const g = new THREE.Group();
  g.position.set(x, 0, 0);
  scene.add(g);
  const f = mesh(new THREE.PlaneGeometry(w, d), PM(floor, floorC, {repeat: [w / 8, d / 8]}), g, 0, 0.08, 0, false);
  f.rotation.x = -Math.PI / 2;
  const wm = PM(wallTex, wall, {repeat: [w / 10, h / 10], tint: wall});
  box(w, h, 0.4, wm, g, 0, h / 2, -d / 2);
  box(0.4, h, d, wm, g, -w / 2, h / 2, 0);
  box(0.4, h, d, wm, g, w / 2, h / 2, 0);
  box(w, 0.5, 0.5, 0xf4f0e6, g, 0, 0.25, -d / 2 + 0.3);
  for (const s of [-1, 1]) box(0.5, 0.5, d, 0xf4f0e6, g, s * (w / 2 - 0.3), 0.25, 0);
  g.userData.dims = {w, d, h};
  return g;
}
export function doorLeaf(E, parent, x, z, {color = 0xf2efe8, w = 4.4, h = 8.8} = {}) {
  const {THREE, mesh, rbox, M} = E;
  const D = new THREE.Group();
  D.position.set(x - w / 2, 0, z);
  parent.add(D);
  const dm = M(color, {roughness: 0.6});
  rbox(w, h, 0.3, dm, D, w / 2, h / 2 + 0.25, 0, 0.05);
  for (const [y, hh] of [
    [h * 0.72, h * 0.36],
    [h * 0.28, h * 0.38]
  ])
    (rbox(w * 0.36, hh, 0.1, dm, D, w * 0.28, y, 0.17, 0.04), rbox(w * 0.36, hh, 0.1, dm, D, w * 0.72, y, 0.17, 0.04));
  const tr = M(0xf4f4f0);
  rbox(0.4, h + 0.6, 0.3, tr, parent, x - w / 2 - 0.2, (h + 0.6) / 2, z, 0.05);
  rbox(0.4, h + 0.6, 0.3, tr, parent, x + w / 2 + 0.2, (h + 0.6) / 2, z, 0.05);
  rbox(w + 0.8, 0.4, 0.3, tr, parent, x, h + 0.6, z, 0.05);
  const K = new THREE.Group();
  K.position.set(w - 0.55, 4.3, 0.25);
  D.add(K);
  const gold = M(0xd8b048, {metalness: 0.8, roughness: 0.3});
  mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.12, 14), gold, K, 0, 0, 0).rotation.x = Math.PI / 2;
  const lever = rbox(0.9, 0.18, 0.18, gold, K, -0.35, 0, 0.18, 0.06);
  D.userData = {K, lever};
  return D;
}
export function nightWinTex(E) {
  if (E._winTex) return E._winTex;
  return (E._winTex = E.cv(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#05081a');
    gr.addColorStop(1, '#1c2a4a');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(180,200,255,.18)';
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(80 + i * 120, 330 + (i % 2) * 20, 90, 28, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = '#0a0e18';
    g.fillRect(0, 360, w, h);
  }));
}
export function dayWinTex(E) {
  if (E._dayWin) return E._dayWin;
  return (E._dayWin = E.cv(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#5aa8f0');
    gr.addColorStop(1, '#d8efff');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a8a3a';
    g.fillRect(0, 200, w, 56);
  }));
}
export function windowOn(E, parent, x, y, z, ry = 0, w = 6, h = 5.4, map = nightWinTex(E)) {
  const {THREE, mesh, rbox, M} = E;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map}), g, 0, 0, 0, false);
  const tr = M(0xf4f4f0);
  for (const [a, b, c, d] of [
    [w + 0.5, 0.4, 0, h / 2],
    [w + 0.5, 0.4, 0, -h / 2],
    [0.4, h + 0.4, w / 2, 0],
    [0.4, h + 0.4, -w / 2, 0],
    [0.2, h, 0, 0],
    [w, 0.2, 0, 0]
  ])
    rbox(a, b, b > a ? 0.312 : 0.3, tr, g, c, d, 0.05, 0.04); // uprights a hair deeper: faces in the same plane render black in Blender
  return g;
}
