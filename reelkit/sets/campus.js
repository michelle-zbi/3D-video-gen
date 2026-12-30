// reelkit/sets/campus.js — a university quad: lawn with real blades near the path, paved walk, brick hall with a white portico and
// a clock tower, big trees. Plus a ceremony stage and an outdoor data center front for the same daylight.
//   const CA = await makeCampus(E, {x: 200});       CA.X, CA.real (E.real for daylight), CA.STAGE (group, .visible), CA.banner(text)
// The walk runs along z at X; the hall faces +z at z = -46. The stage stands on the lawn at z = -20, floor 2.4 high, 26 wide.
import {makeTree} from './trees.js';
const PI = Math.PI;
export async function makeCampus(E, {x = 200, name = 'UNIVERSITY HALL', grass = 26000} = {}) {
  const {THREE, M, PM, mesh, box, rbox, cv, V, hash} = E;
  const real = (m, k) => ((m.userData.real = k), m);
  const G = E.group(E.scene, x, 0, 0);
  const plane = (w, d, m, px, y, z) => {
    const p = mesh(new THREE.PlaneGeometry(w, d), m, G, px, y, z, false);
    p.rotation.x = -PI / 2;
    return p;
  };
  plane(420, 420, real(PM('grass', 0x5d8a3a, {repeat: [70, 70], tint: 0x4f7a30}), 'grass'), 0, 0, 0);
  const pave = real(PM('paving', 0xb9afa2, {repeat: [3, 34], tint: 0xb4a898}), 'concrete');
  plane(9, 110, pave, 0, 0.03, 14);
  for (const s of [-1, 1]) rbox(0.4, 0.2, 110, real(M(0xc9c2b6), 'concrete'), G, s * 4.65, 0.06, 14, 0.04);
  // grass blades in one mesh, along the walk
  {
    const pos = [],
      nor = [],
      col = [],
      c = new THREE.Color();
    for (let i = 0; i < grass; i++) {
      const s = i % 2 ? 1 : -1,
        d = 4.95 + 21 * hash(i * 1.37) ** 1.7,
        px = s * d,
        z = -30 + 68 * hash(i * 2.71 + 5),
        h = 0.32 + 0.4 * hash(i * 3.3),
        a = hash(i * 0.77) * PI * 2,
        w = 0.035 + 0.02 * hash(i * 5.1),
        lean = 0.22 * hash(i * 1.9);
      const dx = Math.cos(a) * w,
        dz = Math.sin(a) * w,
        lx = -Math.sin(a) * lean,
        lz = Math.cos(a) * lean;
      pos.push(px - dx, 0, z - dz, px + dx, 0, z + dz, px + lx, h, z + lz);
      for (let k = 0; k < 3; k++) nor.push(-Math.sin(a) * 0.3, 0.95, Math.cos(a) * 0.3);
      for (let k = 0; k < 3; k++) {
        c.setHSL(0.24 + 0.05 * hash(i * 9.1), 0.42, (k === 2 ? 0.34 : 0.16) + 0.08 * hash(i * 4.4));
        col.push(c.r, c.g, c.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const b = mesh(
      g,
      real(new THREE.MeshStandardMaterial({vertexColors: true, side: THREE.DoubleSide, roughness: 0.7}), 'grass'),
      G,
      0,
      0,
      0,
      false
    );
    b.name = 'grass blades';
  }
  // the hall
  const brick = real(PM('brick', 0x9a4a36, {repeat: [14, 5], tint: 0x96503c}), null),
    lime = real(M(0xe9e4d8), 'plaster'),
    slate = real(M(0x4b5058), 'concrete'),
    glass = real(M(0x2a3a48, {roughness: 0.08, metalness: 0.3}), 'ceramic'),
    white = real(M(0xf3f0e8, {roughness: 0.5}), 'paint');
  const B = E.group(G, 0, 0, -46);
  box(76, 19, 14, brick, B, 0, 9.5, -7);
  box(77, 1.6, 14.8, lime, B, 0, 0.8, -7);
  box(77.4, 1.1, 15, lime, B, 0, 19.2, -7);
  const roof = mesh(new THREE.CylinderGeometry(0.1, 10.8, 6, 4, 1), slate, B, 0, 22.6, -7);
  roof.rotation.y = PI / 4;
  roof.scale.x = 1;
  roof.visible = false;
  const rs = new THREE.Shape([new THREE.Vector2(-8, 0), new THREE.Vector2(8, 0), new THREE.Vector2(0, 6)]);
  const rf = mesh(new THREE.ExtrudeGeometry(rs, {depth: 77, bevelEnabled: false}), slate, B, -38.5, 19.7, -7);
  rf.rotation.y = PI / 2;
  for (let i = 0; i < 12; i++)
    for (const y of [5.2, 13]) {
      const px = -34 + i * 6.2;
      if (Math.abs(px) < 10) continue;
      box(3.1, 5.2, 0.24, lime, B, px, y, 0.06);
      box(2.6, 4.7, 0.2, glass, B, px, y, 0.16);
      box(0.14, 4.7, 0.12, white, B, px, y, 0.3);
      for (const k of [-0.8, 0.8]) box(2.6, 0.12, 0.12, white, B, px, y + k, 0.3);
    }
  // portico
  box(21, 1.8, 8, lime, B, 0, 0.9, 4);
  for (let i = 0; i < 4; i++) box(17, 1.8 - i * 0.45, 0.9, lime, B, 0, (1.8 - i * 0.45) / 2, 8.4 + i * 0.9);
  for (let i = 0; i < 6; i++) {
    const cx = -9 + i * 3.6;
    mesh(new THREE.CylinderGeometry(0.72, 0.85, 13, 32), white, B, cx, 8.4, 6.6);
    rbox(2, 0.6, 2, white, B, cx, 2.1, 6.6, 0.05);
    rbox(2, 0.6, 2, white, B, cx, 15.1, 6.6, 0.05);
  }
  box(21.6, 1.8, 8.6, white, B, 0, 16.3, 3.8);
  const ped = mesh(
    new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-11.2, 0), new THREE.Vector2(11.2, 0), new THREE.Vector2(0, 4.6)]), {
      depth: 8.4,
      bevelEnabled: false
    }),
    white,
    B,
    0,
    17.2,
    -0.4
  );
  ped.name = 'pediment';
  const nm = cv(2048, 160, (c, w, h) => {
    c.fillStyle = '#f3f0e8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#4a4438';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '700 116px Georgia,"Liberation Serif",serif';
    c.fillText(name.split('').join('\u2009'), w / 2, h / 2 + 6);
  });
  mesh(
    new THREE.PlaneGeometry(19, 1.45),
    real(new THREE.MeshStandardMaterial({map: nm, roughness: 0.6}), 'plaster'),
    B,
    0,
    16.3,
    8.12,
    false
  );
  for (const s of [-1, 0, 1]) box(3, 8, 0.3, glass, B, s * 5.4, 6, 0.2);
  // clock tower
  rbox(9, 34, 9, brick, B, 0, 24, -7, 0.05);
  rbox(10, 1, 10, lime, B, 0, 41, -7, 0.05);
  const ck = cv(256, 256, (c, w) => {
    c.fillStyle = '#f7f4ea';
    c.beginPath();
    c.arc(128, 128, 126, 0, 7);
    c.fill();
    c.strokeStyle = '#22201c';
    c.lineWidth = 8;
    c.stroke();
    for (let i = 0; i < 12; i++) {
      c.save();
      c.translate(128, 128);
      c.rotate((i * PI) / 6);
      c.fillRect(0, 0, 0, 0);
      c.fillStyle = '#22201c';
      c.fillRect(-4, -110, 8, 22);
      c.restore();
    }
    c.lineWidth = 11;
    c.beginPath();
    c.moveTo(128, 128);
    c.lineTo(178, 100);
    c.stroke();
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(128, 128);
    c.lineTo(120, 36);
    c.stroke();
  });
  mesh(new THREE.CircleGeometry(3, 48), real(new THREE.MeshStandardMaterial({map: ck, roughness: 0.5}), 'paper'), B, 0, 36, -2.44, false);
  const cap = mesh(new THREE.ConeGeometry(6.6, 11, 4), slate, B, 0, 47, -7);
  cap.rotation.y = PI / 4;
  // trees (textured) and lamp posts
  const T = await Promise.all([1, 2].map(s => makeTree(E, {preset: 'oak', seed: s * 3, style: 'real', height: 19})));
  T.forEach(t =>
    t.traverse(o => o.isMesh && o.material && (o.material.userData.real = /lea/i.test(o.name + o.material.name) ? 'leaf' : null))
  );
  [
    [-15, 6, 0],
    [16, -4, 1],
    [-19, -20, 1],
    [20, -26, 0],
    [-14, 34, 0],
    [17, 24, 1],
    [-36, -10, 0],
    [38, 0, 1]
  ].forEach(([a, b, k], i) => {
    const t = i < 2 ? T[k] : T[k].clone();
    t.position.set(a, 0, b);
    t.rotation.y = i * 1.3;
    G.add(t);
  });
  const iron = real(M(0x1f2422, {metalness: 0.5, roughness: 0.4}), 'metal_dark'),
    globe = real(M(0xf6f3ea, {roughness: 0.3}), 'ceramic');
  for (const s of [-1, 1])
    for (const z of [-28, -8, 12]) {
      mesh(new THREE.CylinderGeometry(0.12, 0.2, 8, 16), iron, G, s * 5.6, 4, z);
      mesh(new THREE.SphereGeometry(0.55, 24, 16), globe, G, s * 5.6, 8.4, z);
    }

  // ceremony stage
  const STAGE = E.group(G, 0, 0, -20);
  const deck = real(M(0x7a5232, {roughness: 0.5}), 'wood'),
    skirt = real(M(0x1c2f5c), 'fabric');
  rbox(27, 0.3, 11, deck, STAGE, 0, 2.25, 0, 0.04);
  box(26.6, 2.1, 10.6, skirt, STAGE, 0, 1.05, 0);
  for (const s of [-1, 1]) {
    rbox(0.4, 15, 0.4, iron, STAGE, s * 12.6, 7.5, -4.6, 0.05);
    for (let i = 0; i < 7; i++) rbox(0.9, 0.12, 0.12, iron, STAGE, s * 12.6, 1.4 + i * 2.1, -4.4, 0.03);
  }
  rbox(26, 0.4, 0.4, iron, STAGE, 0, 14.6, -4.6, 0.05);
  const bt = cv(2048, 640, () => {});
  const banner = text => {
    const c = bt.image.getContext('2d');
    c.fillStyle = '#1c2f5c';
    c.fillRect(0, 0, 2048, 640);
    c.strokeStyle = '#e8c35a';
    c.lineWidth = 14;
    c.strokeRect(34, 34, 1980, 572);
    c.fillStyle = '#fdf8ea';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const ls = text.split('|');
    ls.forEach((l, i) => {
      let s = 230;
      c.font = `800 ${s}px Arial,"Liberation Sans"`;
      const w = c.measureText(l).width;
      if (w > 1880) s *= 1880 / w;
      c.font = `800 ${s}px Arial,"Liberation Sans"`;
      c.fillText(l, 1024, 320 + (i - (ls.length - 1) / 2) * 250);
    });
    bt.needsUpdate = true;
  };
  banner('THANK YOU FOR|UNPLUGGING IT');
  mesh(
    new THREE.PlaneGeometry(23, 7.2),
    real(new THREE.MeshStandardMaterial({map: bt, roughness: 0.9, side: THREE.DoubleSide}), 'fabric'),
    STAGE,
    0,
    10.6,
    -4.3
  );
  const pod = E.group(STAGE, 0, 2.4, 2.6);
  rbox(2.6, 3.1, 1.3, deck, pod, 0, 1.55, 0, 0.06);
  rbox(3, 0.2, 1.7, deck, pod, 0, 3.2, 0, 0.05);
  STAGE.visible = false;
  E.transient(STAGE);
  return {
    G,
    X: x,
    B,
    STAGE,
    pod,
    banner,
    stageY: 2.4,
    stageZ: -20,
    real: {
      sun: {dir: [-0.62, 0.62, 0.6], i: 3.6, c: 0xffedd2, angle: 0.6},
      areas: [],
      world: {hdri: 'assets/hdri/kloofendal_48d_partly_cloudy_puresky.hdr', k: 0.75, turn: 120},
      points: false,
      fstop: 2.8,
      exposure: -0.35
    }
  };
}
