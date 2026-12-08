// sets/highway.js — 4-lane highway that scrolls past a car parked near z=0 (steal.html), plus Kenney traffic,
// police cars with roof sirens, parked cars and a cop car that can be cut in half (clipping planes).
//   const HW = await makeHighway(E);          // HW.hwy(dist) each frame (road(T) = mood day + scroll at SPEED)
// Handles: HWY group, LANES[4] (x), SPEED, hwy(dist), road(T), COPS[14], copH, siren(car,T,i), TRAF[6], traffic(T),
//          PARKED[5], chasers(T,n,{z0,spread}), CUT[2] {g,pl,s}, kcar(id,width), lightM
export async function makeHighway(
  E,
  {
    cops = 14,
    traffic = ['sedan', 'taxi', 'suv', 'van', 'hatchback-sports', 'sedan'],
    parked = ['suv', 'sedan-sports', 'taxi', 'van', 'sedan'],
    sign = ['NORTH  ↑', 'DMV  NEXT EXIT'],
    speed = 60
  } = {}
) {
  const {THREE, scene, mesh, box, rbox, M, PM, cv, hash, HP, A, transient} = E;
  const HWY = new THREE.Group();
  scene.add(HWY);
  const LANES = [-13.5, -4.5, 4.5, 13.5];
  {
    const r = mesh(new THREE.PlaneGeometry(36, 1400), PM('asphalt', 0x44474e, {repeat: [4, 150]}), HWY, 0, 0.05, 200, false);
    r.rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) {
      const sh = mesh(new THREE.PlaneGeometry(5, 1400), PM('concrete', 0xb8b8b4, {repeat: [1, 200]}), HWY, s * 20.5, 0.06, 200, false);
      sh.rotation.x = -Math.PI / 2;
      const y = mesh(
        new THREE.PlaneGeometry(0.45, 1400),
        new THREE.MeshStandardMaterial({color: 0xf2c21b, roughness: 0.5}),
        HWY,
        s * 17.6,
        0.08,
        200,
        false
      );
      y.rotation.x = -Math.PI / 2;
    }
  }
  const dashTex = cv(16, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, 110);
  });
  dashTex.wrapT = THREE.RepeatWrapping;
  dashTex.repeat.set(1, 90);
  const dashM = new THREE.MeshStandardMaterial({map: dashTex, transparent: true, roughness: 0.5});
  for (const x of [-9, 0, 9]) {
    const d = mesh(new THREE.PlaneGeometry(0.45, 1400), dashM, HWY, x, 0.08, 200, false);
    d.rotation.x = -Math.PI / 2;
  }
  const SCR = [];
  const SCRL = 640;
  function scroller(o, z0) {
    SCR.push({o, z0});
    HWY.add(o);
    return o;
  }
  for (let i = 0; i < 46; i++) {
    const s = i % 2 ? 1 : -1;
    const t = HP.makeRoundTree(1.6 + hash(i) * 0.9, i * 3);
    t.position.x = s * (30 + hash(i * 7) * 50);
    scroller(t, i * 14);
  }
  for (let i = 0; i < 14; i++)
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.x = s * 23.5;
      mesh(new THREE.CylinderGeometry(0.25, 0.35, 15, 8), M(0x8a9098, {metalness: 0.6, roughness: 0.4}), g, 0, 7.5, 0);
      box(4.5, 0.3, 0.3, M(0x8a9098, {metalness: 0.6}), g, -s * 2.2, 15, 0);
      rbox(1.8, 0.4, 0.9, 0xdddddd, g, -s * 4.2, 14.8, 0, 0.1);
      scroller(g, i * 46 + (s > 0 ? 23 : 0));
    }
  let SIGN = null;
  if (sign) {
    const g = new THREE.Group();
    SIGN = g;
    const pm = M(0x7a8088, {metalness: 0.6, roughness: 0.4});
    for (const s of [-1, 1]) box(0.8, 24, 0.8, pm, g, s * 22, 12, 0);
    box(46, 1.2, 1.2, pm, g, 0, 22, 0);
    const st = cv(1024, 320, (c, w, h) => {
      c.fillStyle = '#0d6b3a';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#fff';
      c.lineWidth = 10;
      c.strokeRect(14, 14, w - 28, h - 28);
      c.fillStyle = '#fff';
      c.font = 'bold 120px Arial';
      c.textAlign = 'center';
      c.fillText(sign[0], w / 2, 140);
      c.font = 'bold 70px Arial';
      c.fillText(sign[1], w / 2, 250);
    });
    mesh(new THREE.PlaneGeometry(20, 6.2), new THREE.MeshStandardMaterial({map: st, roughness: 0.5}), g, -8, 25, 0.65, false).rotation.y =
      Math.PI;
    scroller(g, 300);
  }
  function hwy(dist) {
    for (const s of SCR) {
      s.o.position.z = ((((s.z0 - dist) % SCRL) + SCRL) % SCRL) - 220;
    }
    dashTex.offset.y = (-dist / 1400) * 90;
  }
  // ---------- vehicles (Kenney CC0)
  const kcar = async (id, w = 7.4) => {
    const m = await A('kenney/car-kit/' + id, {width: w});
    const g = new THREE.Group();
    g.add(m);
    scene.add(g);
    g.visible = false;
    g.userData.m = m;
    return g;
  };
  const lightM = {
    r: new THREE.MeshStandardMaterial({color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 6}),
    b: new THREE.MeshStandardMaterial({color: 0x2050ff, emissive: 0x1040ff, emissiveIntensity: 6}),
    off: M(0x333333)
  };
  const COPS = await Promise.all(Array.from({length: cops}, () => kcar('police')));
  const copH = new THREE.Box3().setFromObject(COPS[0].userData.m).max.y;
  COPS.forEach((c, i) => {
    const r = mesh(new THREE.BoxGeometry(1.2, 0.5, 0.8), lightM.r, c, -0.9, copH + 0.2, 0, false),
      b = mesh(new THREE.BoxGeometry(1.2, 0.5, 0.8), lightM.b, c, 0.9, copH + 0.2, 0, false);
    c.userData.lb = [r, b];
  });
  function siren(c, T, i = 0) {
    const on = Math.floor(T * 8 + i) % 2;
    c.userData.lb[0].material = on ? lightM.r : lightM.off;
    c.userData.lb[1].material = on ? lightM.off : lightM.b;
  }
  const TRAF = await Promise.all(traffic.map(id => kcar(id)));
  const PARKED = await Promise.all(parked.map(id => kcar(id)));
  // cop car cut in half: two clones with mirrored clipping planes (needs renderer.localClippingEnabled, set by the engine)
  const CUT = [1, -1].map(s => {
    const g = new THREE.Group();
    scene.add(g);
    g.visible = false;
    const pl = new THREE.Plane(new THREE.Vector3(s, 0, 0), 0);
    A('kenney/car-kit/police', {width: 7.4}).then(m => {
      m.traverse(o => {
        if (o.isMesh) {
          o.material = Array.isArray(o.material) ? o.material.map(x => x.clone()) : o.material.clone();
          [].concat(o.material).forEach(x => {
            x.clippingPlanes = [pl];
            x.clipShadows = true;
            x.side = THREE.DoubleSide;
          });
        }
      });
      g.add(m);
    });
    return {g, pl, s};
  });
  transient(...COPS, ...TRAF, ...PARKED, ...CUT.map(h => h.g));
  function road(T) {
    E.mood('day');
    HWY.visible = true;
    hwy(T * speed);
  }
  function trafficAt(T) {
    TRAF.forEach((c, i) => {
      c.visible = true;
      const lane = LANES[[0, 1, 3, 0, 1, 3][i % 6]];
      c.position.set(lane, 0, ((((60 + i * 55 - T * 14) % 330) + 330) % 330) - 120);
      c.rotation.y = 0;
    });
  }
  function chasers(T, n = 6, {z0 = -26, spread = 14} = {}) {
    for (let i = 0; i < n; i++) {
      const c = COPS[i];
      c.visible = true;
      c.position.set(
        LANES[[1, 3, 2, 0, 1, 3][i % 6]] + Math.sin(T * 2 + i) * 0.6,
        0,
        z0 - Math.floor(i / 3) * spread - (i % 3) * 5 + Math.sin(T * 3 + i) * 1.5
      );
      c.rotation.set(0, 0, 0);
      siren(c, T, i);
    }
  }
  return {
    HWY,
    LANES,
    SPEED: speed,
    SIGN,
    hwy,
    road,
    scroller,
    COPS,
    copH,
    siren,
    TRAF,
    traffic: trafficAt,
    PARKED,
    chasers,
    CUT,
    kcar,
    lightM,
    dashTex
  };
}
