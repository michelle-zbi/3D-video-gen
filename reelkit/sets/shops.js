// sets/shops.js — main-street shop row at dusk (six7.html) centred at x (default -200): road at z=20, sidewalk z=7.5,
// four brick shops along z=-5 with lit windows, neon signs, awnings and roll-down shutters, dark alley between shop 3 and 4.
//   const SH = makeShops(E);  SH.SHUT[i].scale.y = 0.02 (open) .. 1 (closed)   SH.lit() = dusk + warm practicals
// Handles: SHOPS group, X, SHUT[4] (shutter meshes, pivot at top), SHOPX[4] (local x of each shop), lit()
export function makeShops(
  E,
  {
    x = -200,
    shops = [
      [-23, 'DINER', '#ff4d6a', 0xa03a3a],
      [-8, 'MINI MART', '#7dff8a', 0x6a7a8a],
      [7, 'BARBER', '#5ff2ff', 0x3a5a7a],
      [24, 'ARCADE', '#ffd23a', 0x5a3a7a]
    ],
    alley = true
  } = {}
) {
  const {THREE, scene, mesh, box, rbox, M, PM, pbr, cv, hash, lw, lights, mood} = E;
  const SHOPS = new THREE.Group();
  SHOPS.position.set(x, 0, 0);
  scene.add(SHOPS);
  const SHUT = [];
  const r = mesh(new THREE.PlaneGeometry(260, 16), PM('asphalt', 0x3a3d44, {repeat: [36, 2]}), SHOPS, 0, 0.05, 20, false);
  r.rotation.x = -Math.PI / 2;
  rbox(260, 0.35, 9, PM('concrete', 0xb8b8b4, {repeat: [40, 2]}), SHOPS, 0, 0.17, 7.5, 0.05);
  const winT = c =>
    cv(512, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#ffe2a8');
      gr.addColorStop(1, '#d89a50');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(90,50,20,.55)';
      for (let y = 70; y < h; y += 70) g.fillRect(0, y, w, 8);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `hsl(${hash(i + c) * 360},55%,55%)`;
        g.fillRect(hash(i * 3 + c) * w, 20 + Math.floor(hash(i * 5 + c) * 3) * 70, 22, 40);
      }
    });
  const shutT = pbr(THREE, 'corrugated', {repeat: [3, 2]});
  const shutM = shutT
    ? new THREE.MeshStandardMaterial({...shutT, color: 0x9aa0a8, metalness: 0.5, roughness: 0.5})
    : M(0x9aa0a8, {metalness: 0.5});
  shops.forEach(([sx, name, neon, col], i) => {
    box(14, 13, 10, PM('brick', col, {repeat: [2, 2], tint: col}), SHOPS, sx, 6.5, -5);
    mesh(
      new THREE.PlaneGeometry(10, 5.4),
      new THREE.MeshStandardMaterial({map: winT(i * 17), emissive: 0xffffff, emissiveMap: winT(i * 17), emissiveIntensity: 0.9}),
      SHOPS,
      sx,
      3.4,
      0.03,
      false
    );
    const sg = cv(512, 96, (g, w, h) => {
      g.fillStyle = '#14161c';
      g.fillRect(0, 0, w, h);
      g.shadowColor = neon;
      g.shadowBlur = 24;
      g.fillStyle = neon;
      g.font = '900 64px Arial Black,Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(name, w / 2, h / 2 + 4);
    });
    mesh(new THREE.PlaneGeometry(11, 2.1), new THREE.MeshBasicMaterial({map: sg, toneMapped: false}), SHOPS, sx, 9.6, 0.08, false);
    const aw = rbox(12.4, 0.25, 3, [0xc83a3a, 0x2f8a4a, 0x2f5fb0, 0x8a3ab0][i % 4], SHOPS, sx, 7.5, 1.4, 0.05);
    aw.rotation.x = 0.28;
    rbox(11, 0.8, 0.9, 0x5a5e66, SHOPS, sx, 6.75, 0.35, 0.1);
    const geo = new THREE.BoxGeometry(10.6, 6.4, 0.2);
    geo.translate(0, -3.2, 0);
    const s = mesh(geo, shutM, SHOPS, sx, 6.6, 0.3);
    s.scale.y = 0.02;
    SHUT.push(s);
  });
  if (alley) box(3, 13, 10, M(0x0a0b0e), SHOPS, 15.5, 6.5, -7.5); // dark alley between barber + arcade
  function lit() {
    mood('dusk');
    lights({p: lw(SHOPS, -8, 6, 7), i: 26, c: 0xffb060, d: 24}, {p: lw(SHOPS, 18, 6, 8), i: 14, c: 0xffb060, d: 20});
  }
  const openAll = () => SHUT.forEach(s => (s.scale.y = 0.02));
  return {SHOPS, X: x, SHUT, SHOPX: shops.map(s => s[0]), lit, openAll};
}
