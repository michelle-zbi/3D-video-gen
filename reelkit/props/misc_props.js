// props/misc_props.js — reusable story props (from steal.html). Every maker takes the engine E and returns a THREE.Group
// (extra handles on .userData). Unless {transient:false}, the prop is registered with E.transient(): hidden at the start
// of every frame, so a shot just sets .visible = true and positions it.
const T_ = (E, g, o) => {
  if (o.transient !== false) E.transient(g);
  return g;
};

// White driving-school car built in two halves (front CF / back CB, pivot at roof height) so the front can fold over
// the back like a wallet: CF.rotation.x = -PI*k. STUDENT DRIVER roof sign, blinker material, keys in the ignition.
//   const car = makeDrivingCar(E); car.carAt(x,z,ry); car.inCar(T,{driver:YOU, back:INS, drive:true});
export function makeDrivingCar(E, {body = 0xf6f6f2, stripe = 0xd8262c, signText = 'STUDENT DRIVER', keys = true} = {}) {
  const {THREE, scene, mesh, box, rbox, M, cv, V} = E;
  const MYCAR = new THREE.Group();
  scene.add(MYCAR);
  const CF = new THREE.Group(),
    CB = new THREE.Group();
  CF.position.set(0, 4.6, 0);
  CB.position.set(0, 4.6, 0);
  MYCAR.add(CF, CB);
  const bodyM = M(body, {roughness: 0.3, metalness: 0.15}),
    stripeM = M(stripe, {roughness: 0.4}),
    glassM = new THREE.MeshStandardMaterial({color: 0x9fc8e8, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false});
  const blinkM = new THREE.MeshStandardMaterial({color: 0xffa020, emissive: 0xff8a00, emissiveIntensity: 0});
  let SIGN;
  {
    for (const [G, s] of [
      [CF, 1],
      [CB, -1]
    ]) {
      rbox(7.6, 2.4, 7.5, bodyM, G, 0, -2.3, s * 3.75, 0.35);
      box(7.7, 0.45, 7.4, stripeM, G, 0, -2.05, s * 3.75);
      for (const x of [-3.6, 3.6]) {
        const w = mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.9, 20), M(0x161616), G, x, -3.35, s * 4.6);
        w.rotation.z = Math.PI / 2;
        const hb = mesh(
          new THREE.CylinderGeometry(0.6, 0.6, 0.95, 12),
          M(0xc8c8c8, {metalness: 0.7, roughness: 0.3}),
          G,
          x,
          -3.35,
          s * 4.6
        );
        hb.rotation.z = Math.PI / 2;
      }
    }
    const pil = M(0x2a2e36);
    for (const x of [-3.55, 3.55]) {
      const a = rbox(0.3, 3.4, 0.3, pil, CF, x, 1.1, 2.9, 0.08);
      a.rotation.x = -0.5;
      rbox(0.3, 3.2, 0.3, pil, CB, x, 1, -5.6, 0.08);
      rbox(0.25, 3, 0.25, pil, CB, x, 1, -0.6, 0.06);
    }
    rbox(7.3, 0.3, 7.4, bodyM, CB, 0, 2.6, -2.3, 0.12);
    rbox(7.3, 0.3, 1.9, bodyM, CF, 0, 2.6, 0.9, 0.1);
    const ws = mesh(new THREE.PlaneGeometry(7, 3.6), glassM, CF, 0, 1.05, 3.1, false);
    ws.rotation.x = -0.5;
    rbox(7, 1.1, 1.1, 0x1a1a20, CF, 0, -0.5, 3.4, 0.2);
    const seatM = M(0x2a2a2e);
    for (const x of [-1.8, 1.8]) {
      rbox(2.6, 0.8, 2.6, seatM, CF, x, -1.3, 1.3, 0.2);
      const b = rbox(2.6, 3.3, 0.6, seatM, CB, x, 0.4, -0.3, 0.2);
      b.rotation.x = -0.12;
    }
    rbox(6.8, 0.8, 2.6, seatM, CB, 0, -1.3, -4.4, 0.2);
    rbox(6.8, 3.2, 0.6, seatM, CB, 0, 0.3, -6, 0.2);
    for (const x of [-2.6, 2.6])
      mesh(
        new THREE.SphereGeometry(0.42, 10, 8),
        new THREE.MeshStandardMaterial({color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 2}),
        CF,
        x,
        -2.1,
        7.45,
        false
      );
    for (const x of [-2.7, 2.7])
      box(1.2, 0.5, 0.2, new THREE.MeshStandardMaterial({color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 2}), CB, x, -2.1, -7.5);
    mesh(new THREE.SphereGeometry(0.38, 10, 8), blinkM, CF, -3.45, -2.1, 7.3, false);
    mesh(new THREE.SphereGeometry(0.3, 10, 8), blinkM, CB, -3.75, -2.1, -7.1, false);
    if (signText) {
      const sd = cv(512, 128, (g, w, h) => {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#d8262c';
        g.fillRect(0, 0, w, 18);
        g.fillRect(0, h - 18, w, 18);
        g.fillStyle = '#d8262c';
        g.font = '900 52px Arial Black,Arial';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(signText, w / 2, h / 2 + 2);
      });
      SIGN = new THREE.Group();
      SIGN.position.set(0, 3.5, -2.2);
      CB.add(SIGN);
      rbox(4.6, 1.3, 0.5, 0xffffff, SIGN, 0, 0, 0, 0.1);
      for (const s of [1, -1]) {
        const p = mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({map: sd}), SIGN, 0, 0, s * 0.27, false);
        if (s < 0) p.rotation.y = Math.PI;
      }
    }
  }
  MYCAR.userData.sign = SIGN;
  const KEYS = keys ? makeKeys(E, {parent: CF, x: -3.9, y: -1.4, z: 1.4}) : null;
  function carAt(x, z, ry = 0) {
    MYCAR.visible = true;
    MYCAR.position.set(x, 0, z);
    MYCAR.rotation.set(0, ry, 0);
    CF.rotation.set(0, 0, 0);
    CB.rotation.set(0, 0, 0);
    MYCAR.scale.setScalar(1);
  }
  // seats: driver front-left, back passenger rear-right (local coords; hip height 3.0)
  const SEATS = {driver: V(-1.8, 3.0, 1.3), front: V(1.8, 3.0, 1.3), back: V(1.8, 3.0, -4.4), backL: V(-1.8, 3.0, -4.4)};
  function inCar(T, {driver = null, back = null, drive = true} = {}) {
    MYCAR.updateMatrixWorld(true);
    const ry = MYCAR.rotation.y;
    if (driver) {
      E.seat(driver, MYCAR.localToWorld(SEATS.driver.clone()), ry);
      if (drive) {
        driver.RA.rotation.set(-1.25, 0, -0.2);
        driver.LA.rotation.set(-1.25, 0, 0.2);
      }
    }
    if (back) {
      E.seat(back, MYCAR.localToWorld(SEATS.back.clone()), ry);
      back.LA.rotation.set(-1.2, 0, 0.3);
    }
  }
  return {MYCAR, CF, CB, blinkM, bodyM, SIGN, KEYS, SEATS, carAt, inCar};
}
// gold key ring with fob (hangs in the ignition or floats as a pickup)
export function makeKeys(E, o = {}) {
  const {THREE, mesh, rbox, M} = E;
  const KEYS = new THREE.Group();
  (o.parent || E.scene).add(KEYS);
  KEYS.position.set(o.x || 0, o.y || 0, o.z || 0);
  const gold = M(0xe8c040, {metalness: 0.8, roughness: 0.25});
  mesh(new THREE.TorusGeometry(0.25, 0.05, 6, 14), gold, KEYS, 0, 0, 0);
  rbox(0.18, 0.6, 0.06, gold, KEYS, 0, -0.45, 0, 0.03);
  rbox(0.4, 0.5, 0.15, 0x222222, KEYS, 0.25, -0.35, 0, 0.05);
  return T_(E, KEYS, o);
}
// semi truck with a branded trailer (front faces +z)
export function makeSemi(E, o = {}) {
  const {THREE, scene, mesh, rbox, M, cv} = E;
  const SEMI = new THREE.Group();
  scene.add(SEMI);
  const text = o.text ?? 'MATTRESS WORLD';
  const tm = M(o.trailer ?? 0xe8e8ec, {roughness: 0.5});
  rbox(9.5, 11, 52, tm, SEMI, 0, 13.5, -6, 0.3);
  const tex = cv(512, 128, (g, w, h) => {
    g.fillStyle = '#e8e8ec';
    g.fillRect(0, 0, w, h);
    g.fillStyle = o.textColor ?? '#1f6fe0';
    g.font = '900 70px Arial Black,Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
  });
  for (const s of [-1, 1]) {
    const p = mesh(new THREE.PlaneGeometry(40, 9), new THREE.MeshStandardMaterial({map: tex}), SEMI, s * 4.8, 13.5, -6, false);
    p.rotation.y = (s * Math.PI) / 2;
  }
  rbox(9.5, 10, 9, o.cab ?? 0xd8262c, SEMI, 0, 7.6, 25, 0.6);
  rbox(9, 4, 0.3, M(0x223344, {roughness: 0.1}), SEMI, 0, 9.5, 29.6, 0.05);
  for (const z of [-26, -21, 22])
    for (const x of [-4, 4]) {
      const w = mesh(new THREE.CylinderGeometry(2, 2, 1.6, 18), M(0x161616), SEMI, x, 2, z);
      w.rotation.z = Math.PI / 2;
    }
  return T_(E, SEMI, o);
}
// Kenney prototype horse (8 tall), loads async into the returned group
export function makeHorse(E, o = {}) {
  const g = new E.THREE.Group();
  E.scene.add(g);
  E.A('kenney/prototype-kit/animal-horse', {height: o.height ?? 8}).then(m => g.add(m));
  return T_(E, g, o);
}
// pink/yellow/blue bouncy castle, 13x17 footprint, origin at floor centre
export function makeBouncyCastle(E, o = {}) {
  const {THREE, scene, mesh, rbox, M} = E;
  const CASTLE = new THREE.Group();
  scene.add(CASTLE);
  const pk = M(0xff7ab8, {roughness: 0.45}),
    yl = M(0xffd23a, {roughness: 0.45}),
    bl = M(0x4fb3ff, {roughness: 0.45});
  rbox(13, 3, 17, pk, CASTLE, 0, 1.5, 0, 1.2);
  for (let i = 0; i < 5; i++) rbox(13, 6, 1.6, i % 2 ? yl : bl, CASTLE, 0, 6, -7.5 + i * 0.01, 0.7).position.z = -7.6;
  for (const s of [-1, 1]) rbox(1.6, 6, 16, s > 0 ? yl : bl, CASTLE, s * 5.8, 6, 0, 0.7);
  for (const x of [-5.8, 5.8])
    for (const z of [-7.6, 7.6]) {
      mesh(new THREE.CylinderGeometry(1.6, 1.6, 10, 14), x * z > 0 ? bl : yl, CASTLE, x, 5, z);
      mesh(new THREE.ConeGeometry(2, 3.4, 14), pk, CASTLE, x, 11.7, z);
    }
  mesh(new THREE.TorusGeometry(3, 0.9, 10, 20, Math.PI), pk, CASTLE, 0, 6, 7.6);
  return T_(E, CASTLE, o);
}
// police helicopter: userData.rotor (spin .rotation.y), userData.cone (additive searchlight beam)
export function makeHelicopter(E, o = {}) {
  const {THREE, scene, mesh, box, M, cv} = E;
  const HELI = new THREE.Group();
  scene.add(HELI);
  const dk = M(o.color ?? 0x1f2f5a, {roughness: 0.35, metalness: 0.3}),
    wh = M(0xf4f4f4, {roughness: 0.35});
  const b = mesh(new THREE.SphereGeometry(4, 20, 14), dk, HELI, 0, 0, 0);
  b.scale.set(1, 0.85, 1.5);
  mesh(
    new THREE.SphereGeometry(3.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({color: 0x9fd0ff, roughness: 0.05, metalness: 0.3}),
    HELI,
    0,
    0.4,
    3.2
  ).rotation.x = Math.PI / 2.6;
  const bm = mesh(new THREE.CylinderGeometry(0.5, 1.1, 12, 10), dk, HELI, 0, 0.8, -10);
  bm.rotation.x = Math.PI / 2;
  box(0.3, 3, 1.5, wh, HELI, 0.5, 2, -15.5);
  for (const x of [-2.6, 2.6]) {
    box(0.35, 0.35, 9, 0x333333, HELI, x, -4.4, 0);
    for (const z of [-2.5, 2.5]) box(0.25, 1.6, 0.25, 0x333333, HELI, x, -3.6, z);
  }
  const R = new THREE.Group();
  R.position.set(0, 3.9, 0);
  HELI.add(R);
  box(0.4, 0.6, 0.4, 0x333333, R, 0, -0.2, 0);
  for (const a of [0, Math.PI / 2]) {
    const bl = box(26, 0.15, 1, 0x222222, R, 0, 0, 0);
    bl.rotation.y = a;
  }
  HELI.userData.rotor = R;
  const lt = cv(256, 64, (g, w, h) => {
    g.fillStyle = '#1f2f5a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = '900 44px Arial Black';
    g.textAlign = 'center';
    g.fillText(o.label ?? 'POLICE', w / 2, 48);
  });
  for (const s of [-1, 1]) {
    const p = mesh(new THREE.PlaneGeometry(4.2, 1), new THREE.MeshBasicMaterial({map: lt}), HELI, s * 4.05, -0.6, -0.5, false);
    p.rotation.y = (s * Math.PI) / 2;
  }
  const cone = mesh(
    new THREE.ConeGeometry(7, 40, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff6c0,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    }),
    HELI,
    0,
    -22,
    0,
    false
  );
  HELI.userData.cone = cone;
  return T_(E, HELI, o);
}
// giant trench coat with six cops' heads poking out (gag prop, ~20 tall)
export function makeTrenchCoat(E, o = {}) {
  const {THREE, scene, mesh, box, rbox, M, RoundedBoxGeometry, faceTex} = E;
  const TRENCH = new THREE.Group();
  scene.add(TRENCH);
  const coat = M(0x9a7a4a, {roughness: 0.8}),
    dark = M(0x5a4426, {roughness: 0.8});
  rbox(7, 14, 4, coat, TRENCH, 0, 11, 0, 0.6);
  box(7.2, 0.7, 4.2, dark, TRENCH, 0, 11, 0);
  rbox(3, 1.6, 4.4, coat, TRENCH, 0, 17.6, 0, 0.4);
  for (const s of [-1, 1]) {
    const a = rbox(2.2, 10, 2.2, coat, TRENCH, s * 4.6, 13, 0, 0.5);
    a.rotation.z = s * 0.12;
  }
  for (let i = 0; i < 4; i++) mesh(new THREE.SphereGeometry(0.25, 8, 6), M(0x2a2018), TRENCH, 1.2, 14 - i * 2.2, 2.05);
  const hm = M(0x1f2f5a);
  const heads = [
    [0, 19.6, 0, 1.1],
    [-4.9, 7.4, 0.4, 0.7],
    [4.9, 7.4, 0.4, 0.7],
    [0, 8.2, 2.1, 0.6],
    [-1.6, 4.4, 1.6, 0.55],
    [1.8, 3.6, 1.6, 0.55]
  ];
  heads.forEach(([x, y, z, s], i) => {
    const h = mesh(
      new RoundedBoxGeometry(1.35, 1.3, 1.3, 4, 0.32),
      [
        M(0xf6c89a),
        M(0xf6c89a),
        M(0xf6c89a),
        M(0xf6c89a),
        new THREE.MeshStandardMaterial({map: faceTex(['shock', 'grin', 'angry', 'smile', 'shock', 'intense'][i], '#f6c89a')}),
        M(0xf6c89a)
      ],
      TRENCH,
      x,
      y,
      z
    );
    h.scale.setScalar(s * 1.6);
    mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.5, 14), hm, h, 0, 0.78, 0);
    box(1.2, 0.08, 0.6, 0x111111, h, 0, 0.55, 0.75);
  });
  for (let i = 0; i < 4; i++) {
    rbox(1.3, 4, 1.3, M(0x1a2240), TRENCH, -2.4 + i * 1.6, 2, 0, 0.2);
    rbox(1.4, 0.5, 1.8, 0x111111, TRENCH, -2.4 + i * 1.6, 0.25, 0.3, 0.15);
  }
  return T_(E, TRENCH, o);
}
// clipboard (1.6x2.2); {clip:true} adds the metal clip. Attach to a hand with {parent: c.LA, transient:false}
export function makeClipboard(E, o = {}) {
  const {THREE, mesh, rbox, box, M} = E;
  const CLIP = new THREE.Group();
  (o.parent || E.scene).add(CLIP);
  rbox(1.6, 2.2, 0.12, 0x8a6a44, CLIP, 0, 0, 0, 0.08);
  mesh(new THREE.PlaneGeometry(1.3, 1.7), M(0xffffff), CLIP, 0, -0.1, 0.07, false);
  if (o.clip !== false) box(0.7, 0.25, 0.15, M(0xc0c4cc, {metalness: 0.8}), CLIP, 0, 1.05, 0.05);
  return o.parent ? CLIP : T_(E, CLIP, o);
}
// pink flamingo pool float (ring radius 5, faces -z); seats at local (±2.2, 2.9, 1.6)
export function makeFlamingo(E, o = {}) {
  const {THREE, scene, mesh, M, V} = E;
  const FLAM = new THREE.Group();
  scene.add(FLAM);
  const pk = M(0xff6fa8, {roughness: 0.3});
  mesh(new THREE.TorusGeometry(5, 1.8, 14, 30), pk, FLAM, 0, 1, 0).rotation.x = Math.PI / 2;
  const crv = new THREE.CatmullRomCurve3([V(0, 1.5, -5.2), V(0, 6, -6.2), V(0, 10, -4.6), V(0, 11.5, -2.6)]);
  mesh(new THREE.TubeGeometry(crv, 24, 0.9, 10), pk, FLAM);
  mesh(new THREE.SphereGeometry(1.5, 14, 10), pk, FLAM, 0, 12, -2.2);
  const bk = mesh(new THREE.ConeGeometry(0.6, 2.2, 10), M(0x1a1a1a), FLAM, 0, 11.4, -0.2);
  bk.rotation.x = Math.PI / 2 + 0.6;
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.28, 8, 6), M(0x111111), FLAM, s * 0.95, 12.5, -1.4);
  FLAM.userData.seats = [V(-2.2, 2.9, 1.6), V(2.2, 2.9, 1.6)];
  return T_(E, FLAM, o);
}
// giant rubber duck in a navy cap (~22 tall); userData.wing (salute: wing.rotation.z up to 2.3)
export function makeRubberDuck(E, o = {}) {
  const {THREE, scene, mesh, M, cv} = E;
  const DUCK = new THREE.Group();
  scene.add(DUCK);
  const yl = M(0xffd21a, {roughness: 0.25});
  const b = mesh(new THREE.SphereGeometry(8, 22, 16), yl, DUCK, 0, 6, 0);
  b.scale.set(1, 0.75, 1.25);
  const tail = mesh(new THREE.ConeGeometry(3, 5, 12), yl, DUCK, 0, 9, -9.5);
  tail.rotation.x = -1;
  mesh(new THREE.SphereGeometry(5, 20, 14), yl, DUCK, 0, 15, 4.5);
  const bk = mesh(new THREE.SphereGeometry(2.4, 14, 10), M(0xff8a1a, {roughness: 0.3}), DUCK, 0, 13.6, 9.4);
  bk.scale.set(1.3, 0.45, 1);
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.9, 10, 8), M(0xffffff), DUCK, s * 2.2, 16.4, 8.3);
    mesh(new THREE.SphereGeometry(0.5, 10, 8), M(0x111111), DUCK, s * 2.3, 16.5, 9.05);
  }
  if (o.cap !== false) {
    const cap = new THREE.Group();
    cap.position.set(0, 19.4, 4.5);
    DUCK.add(cap);
    mesh(new THREE.CylinderGeometry(3.4, 3.2, 1.6, 20), M(0xffffff), cap, 0, 0, 0);
    mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.4, 20), M(0x111111), cap, 0, -0.8, 0);
    const anc = cv(64, 64, g => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#c8a020';
      g.font = 'bold 48px Arial';
      g.textAlign = 'center';
      g.fillText('⚓', 32, 50);
    });
    mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({map: anc}), cap, 0, 0, 3.42, false);
  }
  const Wg = new THREE.Group();
  Wg.position.set(6.8, 9, 1);
  DUCK.add(Wg);
  const w = mesh(new THREE.SphereGeometry(3, 14, 10), yl, Wg, 0, -2.4, 0);
  w.scale.set(0.45, 1, 0.9);
  DUCK.userData.wing = Wg;
  return T_(E, DUCK, o);
}
// handcuffs (two rings + bar along x)
export function makeCuffs(E, o = {}) {
  const {THREE, scene, mesh, box, M} = E;
  const CUFFS = new THREE.Group();
  scene.add(CUFFS);
  const st = M(0xc0c4cc, {metalness: 0.9, roughness: 0.2});
  for (const x of [-0.9, 0.9]) mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 18), st, CUFFS, x, 0, 0);
  box(1, 0.12, 0.12, st, CUFFS, 0, 0, 0);
  return T_(E, CUFFS, o);
}
// driver license card (2.6x1.65); lines = text rows on the card
export function makeLicense(E, o = {}) {
  const {THREE, scene, mesh, rbox, cv} = E;
  const LIC = new THREE.Group();
  scene.add(LIC);
  const rows = o.lines ?? [
    ['NAME: YOU', '#333'],
    ['CLASS: C', '#333'],
    ['WANTED ★★★★★', '#c4281c']
  ];
  const t = cv(256, 160, g => {
    g.fillStyle = '#e8f0ff';
    g.fillRect(0, 0, 256, 160);
    g.fillStyle = '#1f4fa0';
    g.fillRect(0, 0, 256, 34);
    g.fillStyle = '#fff';
    g.font = 'bold 22px Arial';
    g.fillText(o.title ?? 'DRIVER LICENSE', 40, 24);
    g.fillStyle = '#f5cd30';
    g.fillRect(16, 48, 70, 90);
    g.font = '16px Arial';
    rows.forEach(([s, c], i) => {
      g.fillStyle = c;
      g.fillText(s, 100, 70 + i * 25 + (i === 2 ? 5 : 0));
    });
  });
  rbox(2.6, 1.65, 0.08, 0xe8f0ff, LIC, 0, 0, 0, 0.08);
  mesh(new THREE.PlaneGeometry(2.5, 1.55), new THREE.MeshBasicMaterial({map: t}), LIC, 0, 0, 0.05, false);
  return T_(E, LIC, o);
}
// laser beam: unit-length cylinder along z; aim with beam(a,b)
export function makeLaser(E, o = {}) {
  const {THREE, mesh, scene} = E;
  const LASER = mesh(
    new THREE.CylinderGeometry(o.r ?? 0.35, o.r ?? 0.35, 1, 10),
    new THREE.MeshBasicMaterial({color: o.color ?? 0xff4040, toneMapped: false}),
    scene,
    0,
    0,
    0,
    false
  );
  LASER.geometry.rotateX(Math.PI / 2);
  LASER.userData.beam = (a, b) => {
    LASER.visible = true;
    LASER.position.copy(a).lerp(b, 0.5);
    LASER.lookAt(b);
    LASER.scale.set(1, 1, a.distanceTo(b));
  };
  return T_(E, LASER, o);
}
// phone in hand: the engine owns it (E.PHONE, screen mesh E.PHS); holdPhone(c) / phoneEar(c) show + place it
export function makePhone(E) {
  return E.PHONE;
}
