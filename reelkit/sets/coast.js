// sets/coast.js — beach + ocean + access road + palms/umbrellas + DMV building (steal.html), centred at x (default 700).
//   const C = makeCoast(E);   // C.CX = world x of the beach; sea at z<0, sand at z≈45, road z 20..220, DMV at local (48,0,62)
// Handles: COAST group, CX, SEA (mesh), waveTex, DMV group (front faces the road), FLAGPOLE
export function makeCoast(E, {x = 700, dmv = true, dmvText = ['D M V', 'DEPARTMENT OF MOTOR VEHICLES']} = {}) {
  const {THREE, scene, mesh, box, rbox, M, PM, cv, hash, HP} = E;
  const COAST = new THREE.Group();
  COAST.position.set(x, 0, 0);
  scene.add(COAST);
  const waveTex = cv(256, 256, (g, w, h) => {
    g.fillStyle = '#2a9ad8';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      g.strokeStyle = `rgba(255,255,255,${0.1 + hash(i) * 0.25})`;
      g.lineWidth = 2;
      const x = hash(i * 3) * w,
        y = hash(i * 7) * h;
      g.beginPath();
      g.arc(x, y, 6 + hash(i) * 10, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }
  });
  waveTex.wrapS = waveTex.wrapT = THREE.RepeatWrapping;
  waveTex.repeat.set(40, 40);
  const SEA = mesh(
    new THREE.PlaneGeometry(700, 700),
    new THREE.MeshStandardMaterial({map: waveTex, roughness: 0.15, metalness: 0.1}),
    COAST,
    0,
    0.6,
    -330,
    false
  );
  SEA.rotation.x = -Math.PI / 2;
  SEA.receiveShadow = true;
  {
    const sand = mesh(new THREE.PlaneGeometry(700, 70), M(0xcdb382, {roughness: 1}), COAST, 0, 0.4, 45, false);
    sand.rotation.x = -Math.PI / 2;
    const r = mesh(new THREE.PlaneGeometry(18, 200), PM('asphalt', 0x44474e, {repeat: [2, 22]}), COAST, 0, 0.45, 120, false);
    r.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      const p = HP.makeRoundTree(1.4, 90 + i);
      p.position.set((i % 2 ? 1 : -1) * (26 + hash(i) * 30), 0, 90 + i * 16);
      COAST.add(p);
    }
    for (let i = 0; i < 5; i++) {
      const u = new THREE.Group();
      u.position.set(-60 + i * 24, 0, 40 + hash(i) * 10);
      COAST.add(u);
      mesh(new THREE.CylinderGeometry(0.15, 0.15, 7, 6), M(0xdddddd), u, 0, 3.5, 0);
      mesh(new THREE.ConeGeometry(4, 1.8, 10), M([0xff4d6a, 0x1f6fe0, 0xffd23a][i % 3]), u, 0, 7.2, 0);
    }
  }
  let DMV = null;
  if (dmv) {
    DMV = new THREE.Group();
    DMV.position.set(48, 0, 62);
    DMV.rotation.y = -Math.PI / 2 + 0.25;
    COAST.add(DMV);
    box(46, 16, 18, PM('painted_brick', 0xd8cdb4, {repeat: [5, 2], tint: 0xe8dcc0}), DMV, 0, 8, 0);
    rbox(48, 1.2, 20, 0x8a8a8a, DMV, 0, 16.4, 0, 0.2);
    const sg = cv(1024, 200, (g, w, h) => {
      g.fillStyle = '#1f4fa0';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.font = '900 120px Arial Black';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(dmvText[0], w / 2, h / 2 - 10);
      g.font = 'bold 34px Arial';
      g.fillText(dmvText[1], w / 2, h - 26);
    });
    mesh(new THREE.PlaneGeometry(22, 4.3), new THREE.MeshStandardMaterial({map: sg, roughness: 0.5}), DMV, 0, 12.6, 9.05, false);
    mesh(new THREE.PlaneGeometry(8, 8.5), M(0x223344, {roughness: 0.1, metalness: 0.4}), DMV, 0, 4.25, 9.05, false);
    for (const x of [-16, -9, 9, 16]) mesh(new THREE.PlaneGeometry(5, 4), M(0x5a7a9a, {roughness: 0.1}), DMV, x, 7, 9.05, false);
    const fp = new THREE.Group();
    fp.position.set(-27, 0, 12);
    DMV.add(fp);
    mesh(new THREE.CylinderGeometry(0.2, 0.25, 22, 8), M(0xdddddd, {metalness: 0.6}), fp, 0, 11, 0);
    const fl = cv(192, 120, g => {
      for (let i = 0; i < 13; i++) {
        g.fillStyle = i % 2 ? '#fff' : '#c4281c';
        g.fillRect(0, (i * 120) / 13, 192, 120 / 13 + 1);
      }
      g.fillStyle = '#1f3a8a';
      g.fillRect(0, 0, 84, 65);
    });
    mesh(new THREE.PlaneGeometry(6, 3.8), new THREE.MeshStandardMaterial({map: fl, side: THREE.DoubleSide}), fp, 3.2, 19.5, 0, false);
  }
  return {COAST, CX: x, SEA, waveTex, DMV};
}
