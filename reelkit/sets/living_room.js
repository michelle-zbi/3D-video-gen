// sets/living_room.js — living room inside the front door (reels/six7, reels/door), room at x (default 300), open toward +z.
//   const LR = await makeLivingRoom(E);  LR.drawTV('game'|'static'|'off', T); LR.dark(T) / LR.lamp() lighting presets
// Handles: LIV group, FDOOR (front door leaf, back wall x=-6; open with FDOOR.rotation.y), TV, drawTV, TVT, PIZZA (box + cans),
//          STEPS[12] (stair tread tops, local), LIVS {sofa, stairBot, door} local spots, sofaSeat() world pos, dark(T), lamp()
import {room, doorLeaf, windowOn} from './room.js';
export async function makeLivingRoom(
  E,
  {x = 300, wall = 0xc9b99a, floorC = 0x9a6a3e, chain = true, pizza = true, stairs = true, furniture = true} = {}
) {
  const {THREE, mesh, box, rbox, M, PM, cv, hash, V, at, lw, lights, mood} = E;
  const LIV = room(E, x, {w: 36, d: 28, h: 14, wall, floorC});
  const FDOOR = doorLeaf(E, LIV, -6, -13.6, {color: 0x6a1e1e, w: 4.7, h: 9.1});
  mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 12), M(0x111111), FDOOR, 2.35, 5.95, 0.2).rotation.x = Math.PI / 2;
  if (chain) {
    const ch = M(0xc0c4cc, {metalness: 0.8, roughness: 0.3});
    for (let i = 0; i < 7; i++) {
      const l = mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 10), ch, FDOOR, 3.3 + i * 0.16, 6.7 - Math.sin((i / 6) * Math.PI) * 0.35, 0.3);
      l.rotation.y = i % 2 ? Math.PI / 2 : 0;
    }
  }
  windowOn(E, LIV, 5, 7, -13.75);
  const STEPS = [];
  if (stairs) {
    const stepM = PM('wood_floor', 0x7a5232, {repeat: [1, 0.3]});
    for (let i = 0; i < 12; i++) {
      const top = (i + 1) * 1.0,
        z = 6 - i * 1.4 - 0.7;
      box(6.4, top, 1.4, stepM, LIV, 14.4, top / 2, z);
      STEPS.push(V(14.4, top, z));
      box(6.5, 0.12, 0.35, 0xf4f0e6, LIV, 14.4, top + 0.03, z + 0.6);
    }
    box(6.4, 12, 3.4, stepM, LIV, 14.4, 6, -12.3);
    {
      const tr = M(0xf4f4f0);
      for (let i = 0; i < 12; i += 2) {
        const p = STEPS[i];
        box(0.25, 4.2, 0.25, tr, LIV, 11.3, p.y + 2.1, p.z);
      }
      const r = box(0.35, 0.35, 18.5, M(0x5a3820), LIV, 11.3, 10.2, -1.9);
      r.rotation.x = Math.atan2(12, 16.8);
    }
  }
  const TVT = cv(640, 360, () => {});
  const tvc = TVT.image.getContext('2d');
  function drawTV(mode, T = 0) {
    const g = tvc,
      w = 640,
      h = 360;
    if (mode === 'off') {
      g.fillStyle = '#050608';
      g.fillRect(0, 0, w, h);
    } else if (mode === 'static') {
      const id = g.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const v = hash(i * 0.013 + T * 91.7) * 255;
        id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v;
        id.data[i * 4 + 3] = 255;
      }
      g.putImageData(id, 0, 0);
    } else {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#4fa3f5');
      gr.addColorStop(1, '#bfe3ff');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#4caf50';
      g.fillRect(0, 250, w, 110);
      for (let i = 0; i < 6; i++) {
        const x = ((((i * 140 - T * 90) % 800) + 800) % 800) - 80;
        g.fillStyle = ['#e8433a', '#f2c21b', '#7a3fd0', '#2fa84f', '#1f6fe0', '#ff7a1a'][i];
        g.fillRect(x, 170 - (i % 3) * 40, 70, 80 + (i % 3) * 40);
      }
      g.fillStyle = '#f5cd30';
      g.fillRect(290, 190, 40, 40);
      g.fillStyle = '#2f6fe0';
      g.fillRect(286, 230, 48, 40);
      g.fillStyle = '#fff';
      g.font = 'bold 30px Arial';
      g.fillText('SCORE 4,210', 20, 40);
    }
    TVT.needsUpdate = true;
  }
  drawTV('game', 0);
  const TV = new THREE.Group();
  TV.position.set(-17.5, 6, -1);
  TV.rotation.y = Math.PI / 2;
  LIV.add(TV);
  rbox(9.6, 5.6, 0.4, 0x111214, TV, 0, 0, -0.1, 0.1);
  mesh(new THREE.PlaneGeometry(9.1, 5.1), new THREE.MeshBasicMaterial({map: TVT, toneMapped: false}), TV, 0, 0, 0.12, false);
  box(8, 2.4, 2.6, 0x3a2a20, LIV, -16.4, 1.2, -1);
  let PIZZA = null;
  if (pizza) {
    PIZZA = new THREE.Group();
    PIZZA.position.set(-12.2, 2.15, 0.6);
    LIV.add(PIZZA);
    rbox(3, 0.25, 3, 0xc8a070, PIZZA, 0, 0.12, 0, 0.03);
    const lid = rbox(3, 0.12, 3, 0xd8b080, PIZZA, 0, 1.4, -1.5, 0.03);
    lid.rotation.x = -1.2;
    lid.position.set(0, 1.45, -1.95);
    mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.12, 6, 1, false, 0, (Math.PI * 2 * 5) / 6), M(0xe8a83a), PIZZA, 0, 0.32, 0);
    const pep = M(0xb8261c);
    for (let i = 0; i < 8; i++)
      mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10),
        pep,
        PIZZA,
        Math.cos(i * 0.7) * 0.75 * (i % 2 ? 0.5 : 1),
        0.4,
        Math.sin(i * 0.7) * 0.75 * (i % 2 ? 0.5 : 1)
      );
    for (const [px, pz, c] of [
      [2.4, -0.5, 0x1fa84f],
      [2.8, 0.6, 0x2f6fe0],
      [-2.3, 0.9, 0xe8433a]
    ]) {
      mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.95, 14), M(c, {metalness: 0.6, roughness: 0.3}), PIZZA, px, 0.48, pz);
    }
  }
  if (furniture)
    await Promise.all([
      at(LIV, 'kenney/furniture-kit/loungeSofa', {width: 9}, -6.2, 0, 0, -Math.PI / 2),
      at(LIV, 'kenney/furniture-kit/tableCoffee', {width: 6}, -12.2, 0, 0, Math.PI / 2),
      at(LIV, 'kenney/furniture-kit/lampRoundFloor', {height: 7.5}, -12, 0, -11.5),
      at(LIV, 'kenney/furniture-kit/rugRectangle', {width: 13}, -11, 0.09, 0, Math.PI / 2),
      at(LIV, 'kenney/furniture-kit/bookcaseOpen', {height: 8}, -16.4, 0, -10, Math.PI / 2),
      at(LIV, 'kenney/furniture-kit/pottedPlant', {height: 5}, 2, 0, -12)
    ]);
  const LIVS = {sofa: V(-7.2, 2.05, 0), stairBot: V(14.4, 0, 8.5), door: V(-6, 0, -11.4)};
  const sofaSeat = (dz = 0) => lw(LIV, LIVS.sofa.x, LIVS.sofa.y, LIVS.sofa.z + dz); // seat(c, LR.sofaSeat(), -PI/2)
  function dark(T) {
    mood('inside');
    drawTV('static', T);
    lights(
      {p: lw(LIV, -14, 6, -1), i: 12, c: 0xdfe8ff, d: 20},
      {p: lw(LIV, 5, 8, -8), i: 10, c: 0x6f8fff, d: 22},
      {p: lw(LIV, 14, 13, -4), i: 6, c: 0x6f8fff, d: 18}
    );
  }
  function lamp() {
    mood('inside');
    drawTV('off');
    lights({p: lw(LIV, -12, 7.2, -11), i: 26, c: 0xffb060, d: 24}, {p: lw(LIV, 5, 8, -8), i: 8, c: 0x6f8fff, d: 22});
  }
  return {LIV, X: x, FDOOR, TV, TVT, drawTV, PIZZA, STEPS, LIVS, sofaSeat, dark, lamp};
}
