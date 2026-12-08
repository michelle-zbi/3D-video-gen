// sets/suburb_night.js — suburban street along z at x=0 (six7.html): asphalt + dashes + curbs, Kenney houses both sides
// with porch lights + driveways, round trees, street lamps (light pools), clock tower at the far end (z=-182).
//   const SUB = await makeSuburb(E, {hollis:true});
//   SUB.lampsAll(1); SUB.allPorch(true); SUB.setLamp(SUB.LAMPS[i], v 0..1); SUB.drawFace(6, 7)  // clock time
// Handles: STREET, HOUSES[{side,z,bulb,gl,fx,m,on}], HERO (left house at z=0), HOLL (abandoned house, right at z=11),
//          LAMPS[{g,bulb,gl,pool,x,z,side,hx}], setLamp, setPorch, lampsAll, allPorch, TOWER, CLOCKT, drawFace, streetLamp, HZ
import {lightMats} from './room.js';
export async function makeSuburb(
  E,
  {
    houses = ['a', 'c', 'e', 'j', 'o', 'u', 'b', 'd'],
    HZ = [-130, -104, -78, -52, -26, 0, 26, 52, 78],
    hollis = true,
    tower = true,
    clock = [6, 6],
    lamps = true,
    length = 320
  } = {}
) {
  const {THREE, scene, mesh, box, rbox, M, PM, cv, hash, HP, A, glow} = E;
  const {porchOn, porchOff, lampOn} = lightMats(E);
  const STREET = new THREE.Group();
  scene.add(STREET);
  {
    const r = mesh(new THREE.PlaneGeometry(14, length), PM('asphalt', 0x3a3d44, {repeat: [2, 46]}), STREET, 0, 0.04, 0, false);
    r.rotation.x = -Math.PI / 2;
    const dm = new THREE.MeshStandardMaterial({color: 0xe8d27a, roughness: 0.6});
    for (let z = -length / 2 + 4; z < length / 2 - 4; z += 8) {
      const d = mesh(new THREE.PlaneGeometry(0.3, 3.6), dm, STREET, 0, 0.06, z, false);
      d.rotation.x = -Math.PI / 2;
    }
    for (const s of [-1, 1]) {
      rbox(4.6, 0.35, length, PM('concrete', 0xb8b8b4, {repeat: [1, 60]}), STREET, s * 9.4, 0.17, 0, 0.05);
    }
  }
  const HOUSES = [];
  async function house(side, z, k) {
    const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    const m = await A('kenney/city-kit-suburban/building-type-' + houses[k % houses.length], {width: 19});
    m.rotation.y = ry;
    m.position.set(side * 30, 0, z);
    STREET.add(m);
    const bb = new THREE.Box3().setFromObject(m);
    const fx = side < 0 ? bb.max.x : bb.min.x;
    const bulb = mesh(new THREE.SphereGeometry(0.32, 10, 8), porchOn, STREET, fx - side * 0.4, 6.2, z + 2.6, false);
    const gl = glow(STREET, fx - side * 0.9, 6.2, z + 2.6, 7);
    const dw = mesh(
      new THREE.PlaneGeometry(fx * side - 11.7, 5),
      PM('concrete', 0x9a9a96, {repeat: [2, 1]}),
      STREET,
      side * (11.7 + (fx * side - 11.7) / 2),
      0.07,
      z - 5.5,
      false
    );
    dw.rotation.x = -Math.PI / 2;
    const h = {side, z, bulb, gl, fx, m, on: true};
    HOUSES.push(h);
    return h;
  }
  function setPorch(h, on) {
    h.on = on;
    h.bulb.material = on ? porchOn : porchOff;
    h.gl.visible = on;
  }
  await Promise.all(HZ.flatMap((z, i) => [house(-1, z, i), house(1, z + 11, i + 3)]));
  const HERO = HOUSES.find(h => h.side < 0 && h.z === 0),
    HOLL = HOUSES.find(h => h.side > 0 && h.z === 11);
  for (let i = 0; i < HZ.length; i++)
    for (const s of [-1, 1]) {
      const t = HP.makeRoundTree(1.2 + hash(i * 3 + s) * 0.5, i * 7 + (s > 0 ? 3 : 0));
      t.position.set(s * (14 + hash(i + s * 9) * 2), 0, HZ[i] + 13 + (s > 0 ? 11 : 0) - 6);
      STREET.add(t);
    }
  if (hollis && HOLL) {
    // abandoned house: boarded front, police tape, mailbox, dusty car with leaves
    const bm = M(0x8a6a44, {roughness: 0.95});
    const h = HOLL;
    for (const [dz, y] of [
      [-4.5, 3],
      [4.5, 3],
      [-4.5, 9.5],
      [4.5, 9.5],
      [0, 3]
    ])
      for (const k of [-1, 1]) {
        const b = box(0.3, 0.7, 5.2, bm, STREET, h.fx - 0.3, y + k * 0.6, h.z + dz);
        b.rotation.x = k * 0.25;
      }
    const tape = cv(512, 64, (g, w, hh) => {
      g.fillStyle = '#f2d21b';
      g.fillRect(0, 0, w, hh);
      g.fillStyle = '#111';
      g.font = 'bold 34px Arial';
      for (let x = 0; x < w; x += 300) g.fillText('POLICE LINE DO NOT CROSS', x + 10, 45);
    });
    tape.wrapS = THREE.RepeatWrapping;
    tape.repeat.set(3, 1);
    const tp = mesh(
      new THREE.PlaneGeometry(14, 0.7),
      new THREE.MeshBasicMaterial({map: tape, side: THREE.DoubleSide}),
      STREET,
      h.fx - 2,
      3.2,
      h.z,
      false
    );
    tp.rotation.y = Math.PI / 2;
    tp.rotation.x = 0.08;
    setPorch(h, false);
    const mb = new THREE.Group();
    mb.position.set(12.2, 0, h.z - 9);
    mb.rotation.y = -Math.PI / 2;
    STREET.add(mb);
    box(0.3, 3.6, 0.3, 0x6a5040, mb, 0, 1.8, 0);
    rbox(1.3, 1.1, 2, 0x2a2f38, mb, 0, 4, 0, 0.3);
    const nm = cv(256, 64, (g, w, hh) => {
      g.fillStyle = '#e8e2d0';
      g.fillRect(0, 0, w, hh);
      g.fillStyle = '#111';
      g.font = 'bold 34px Arial';
      g.textAlign = 'center';
      g.fillText('HENDERSON', w / 2, 46);
    });
    const n = mesh(new THREE.PlaneGeometry(1.7, 0.45), new THREE.MeshBasicMaterial({map: nm}), mb, 0.66, 4, 0, false);
    n.rotation.y = Math.PI / 2;
    const hcar = await A('kenney/car-kit/sedan', {width: 7.2});
    hcar.position.set(20, 0, HOLL.z - 5.5);
    hcar.rotation.y = -Math.PI / 2;
    STREET.add(hcar);
    hcar.traverse(o => {
      if (o.isMesh) {
        o.material = o.material.clone();
        o.material.color.multiplyScalar(0.55);
        o.material.roughness = 1;
      }
    });
    const leafM = M(0x8a5a22, {roughness: 1});
    for (let i = 0; i < 40; i++) {
      const l = mesh(
        new THREE.CircleGeometry(0.22, 5),
        leafM,
        hcar,
        (hash(i) - 0.5) * 5.5,
        5.15 + hash(i + 7) * 0.05,
        (hash(i + 3) - 0.5) * 8,
        false
      );
      l.rotation.x = -Math.PI / 2;
    }
  }
  // street lamps
  const LAMPS = [];
  const poolTex = cv(128, 128, g => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,200,120,.9)');
    gr.addColorStop(0.5, 'rgba(255,170,90,.35)');
    gr.addColorStop(1, 'rgba(255,150,80,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  });
  const poleM = M(0x22262c, {metalness: 0.6, roughness: 0.45});
  function streetLamp(parent, x, z, side) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    parent.add(g);
    mesh(new THREE.CylinderGeometry(0.22, 0.32, 14, 10), poleM, g, 0, 7, 0);
    box(3, 0.25, 0.25, poleM, g, -side * 1.4, 13.9, 0);
    rbox(1.4, 0.5, 0.9, poleM, g, -side * 2.8, 13.7, 0, 0.1);
    const bulb = mesh(new THREE.SphereGeometry(0.38, 10, 8), lampOn, g, -side * 2.8, 13.35, 0, false);
    const gl = glow(g, -side * 2.8, 13.1, 0, 10);
    const pool = mesh(
      new THREE.CircleGeometry(6.5, 32),
      new THREE.MeshBasicMaterial({map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5}),
      g,
      -side * 2.8,
      0.1,
      0,
      false
    );
    pool.rotation.x = -Math.PI / 2;
    const L = {g, bulb, gl, pool, x, z, side, hx: x - side * 2.8};
    LAMPS.push(L);
    return L;
  }
  function setLamp(L, v) {
    const on = v > 0.05;
    L.bulb.material = on ? lampOn : porchOff;
    L.gl.visible = on;
    L.gl.material.opacity = Math.min(1, v);
    L.pool.visible = on;
    L.pool.material.opacity = v * 0.5;
  }
  if (lamps)
    for (let z = -143; z < 150; z += 26) {
      streetLamp(STREET, 8, z, 1);
      streetLamp(STREET, -8, z + 13, -1);
    }
  // clock tower at the end of the street
  const CLOCKT = cv(512, 512, () => {});
  function drawFace(h, m) {
    const g = CLOCKT.image.getContext('2d');
    g.clearRect(0, 0, 512, 512);
    g.fillStyle = '#f4ecd0';
    g.beginPath();
    g.arc(256, 256, 240, 0, 7);
    g.fill();
    g.strokeStyle = '#2a2018';
    g.lineWidth = 16;
    g.stroke();
    g.fillStyle = '#2a2018';
    g.font = 'bold 54px Georgia';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      g.fillText(
        ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][i - 1],
        256 + Math.cos(a) * 190,
        256 + Math.sin(a) * 190
      );
    }
    const hand = (a, l, w, c) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(256, 256);
      g.lineTo(256 + Math.cos(a) * l, 256 + Math.sin(a) * l);
      g.stroke();
    };
    hand((((h % 12) + m / 60) / 12) * Math.PI * 2 - Math.PI / 2, 120, 16, '#1a1410');
    hand((m / 60) * Math.PI * 2 - Math.PI / 2, 175, 10, '#8a0d14');
    g.fillStyle = '#1a1410';
    g.beginPath();
    g.arc(256, 256, 14, 0, 7);
    g.fill();
    CLOCKT.needsUpdate = true;
  }
  drawFace(...clock);
  let TOWER = null;
  if (tower) {
    TOWER = new THREE.Group();
    TOWER.position.set(0, 0, -182);
    STREET.add(TOWER);
    const bm = PM('brick', 0x8a5a48, {repeat: [3, 10], tint: 0x9a6a58});
    box(16, 56, 16, bm, TOWER, 0, 28, 0);
    rbox(18, 2, 18, 0xd8d0c0, TOWER, 0, 56.5, 0, 0.2);
    box(14, 10, 14, bm, TOWER, 0, 62, 0);
    const r = mesh(new THREE.ConeGeometry(12, 16, 4), M(0x2a3040, {roughness: 0.6}), TOWER, 0, 75, 0);
    r.rotation.y = Math.PI / 4;
    mesh(
      new THREE.CircleGeometry(5.6, 40),
      new THREE.MeshBasicMaterial({map: CLOCKT, toneMapped: false, fog: false}),
      TOWER,
      0,
      46,
      8.1,
      false
    );
    mesh(new THREE.TorusGeometry(5.8, 0.4, 8, 40), M(0x2a2018, {metalness: 0.5}), TOWER, 0, 46, 8.15);
  }
  const lampsAll = v => LAMPS.forEach(l => setLamp(l, v));
  const allPorch = on => HOUSES.forEach(h => setPorch(h, h === HOLL && hollis ? false : on));
  return {STREET, HOUSES, HERO, HOLL, HZ, LAMPS, streetLamp, setLamp, setPorch, lampsAll, allPorch, TOWER, CLOCKT, drawFace};
}
