// station.js: a commuter-rail platform with a train alongside. Two looks from one maker:
//   underground (default): low dark ceiling with light strips, steel columns, tiled far wall, hanging track sign + departure board
//   outdoor: open sky, station name sign, lamp posts (a suburban stop)
//
//   import {makeStation, textPanel} from '/reelkit/sets/station.js';
//   const ST = await makeStation(E, {x: 2000, track: 'TRACK 19', board: [['10:42', 'RONKONKOMA', 'ON TIME']], notice: 'NO ALCOHOL'});
//   const RK = await makeStation(E, {x: 2600, outdoor: true, name: 'RONKONKOMA', train: false});
//
// Local frame (group ST.G at x): platform top y = 0, x in [-L/2, L/2], z in [-6, 12]; platform edge z = -6; the train stands at
// z = -11.6, doors facing +z; the camera belongs at z > 0 looking toward -z. Handles: G, X, TRAIN (Group, move .position.x to
// pull in/out), doors (local x of the door openings; add X for world), notices (the notice panels), SIGN, BOARD, drawBoard(rows), spot(x, z) -> world Vector3.
// The train is Polyfork "Commuter Train Car" (not redistributable: stays in assets/, fetch with fetch_polyfork.py get commuter-train-car-58ad69).
export function textPanel(E, parent, lines, {w = 8, h = 2.4, bg = '#0b2a6b', fg = '#fff', font = 'bold 150px Arial', x = 0, y = 0, z = 0, ry = 0, px = 1024, glow = 1, align = 'center', border} = {}) {
  const {THREE} = E, rows = Array.isArray(lines) ? lines : [lines], ph = Math.round((px * h) / w);
  const draw = (g, W, H, rs) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = 14;
      g.strokeRect(10, 10, W - 20, H - 20);
    }
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = align;
    g.textBaseline = 'middle';
    const size = parseInt(/(\d+)px/.exec(font)[1], 10), lh = Math.min(size * 1.12, (H * 0.9) / rs.length);
    rs.forEach((t, i) => {
      const ty = H / 2 + (i - (rs.length - 1) / 2) * lh, tx = align === 'left' ? W * 0.05 : W / 2;
      const tw = g.measureText(t).width, max = W * 0.92;
      g.save();
      g.translate(tx, ty);
      if (tw > max) g.scale(max / tw, 1);
      g.fillText(t, 0, 0);
      g.restore();
    });
  };
  const cv = document.createElement('canvas');
  cv.width = px;
  cv.height = ph;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  draw(cv.getContext('2d'), px, ph, rows);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map: tex, color: new THREE.Color(glow, glow, glow)}));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  parent.add(m);
  m.userData.redraw = rs => {
    draw(cv.getContext('2d'), px, ph, Array.isArray(rs) ? rs : [rs]);
    tex.needsUpdate = true;
  };
  return m;
}

export async function makeStation(E, {x = 2000, L = 120, outdoor = false, track = 'TRACK 19', board = [['10:42', 'RONKONKOMA', 'ON TIME']], notice = null, name = 'RONKONKOMA', train = true, cars = 2, trainColor = null} = {}) {
  const {THREE, scene, box, mesh, M} = E;
  const G = new THREE.Group();
  G.position.set(x, 0, 0);
  scene.add(G);
  const concrete = M(outdoor ? 0xa9a59c : 0x8d8b86, {roughness: 0.95}), dark = M(0x23262b, {roughness: 0.9});
  // platform slab + yellow tactile strip + edge
  box(L, 4, 18, concrete, G, 0, -2, 3);
  box(L, 0.08, 1.6, M(0xf2c318, {roughness: 0.7}), G, 0, 0.05, -5.1);
  box(L, 0.5, 0.3, M(0xe8e6df), G, 0, -0.2, -6.05);
  // track bed, ties and rails
  box(L, 0.6, 14, M(0x3a3632, {roughness: 1}), G, 0, -4.3, -13);
  for (let i = -L / 2 + 2; i < L / 2; i += 3) box(0.9, 0.3, 9, M(0x4c3f33), G, i, -3.9, -11.6);
  for (const z of [-9.1, -14.1]) box(L, 0.45, 0.35, M(0x9aa0a6, {metalness: 0.7, roughness: 0.35}), G, 0, -3.6, z);
  // train
  const TRAIN = new THREE.Group();
  G.add(TRAIN);
  const doors = [];
  if (train) {
    const H = 13.4;
    for (let i = 0; i < cars; i++) {
      const car = await E.A('polyfork/commuter-train-car-58ad69', {height: H, keepMaterials: true});
      const len = car.userData.size.z;
      car.rotation.y = Math.PI / 2;
      car.position.set((i - (cars - 1) / 2) * (len + 1.2), -4, -11.6);
      if (trainColor != null) car.traverse(o => o.isMesh && o.material.color && o.material.color.getHSL({}).s > 0.45 && o.material.color.setHex(trainColor));
      TRAIN.add(car);
      doors.push(car.position.x - len * 0.28, car.position.x + len * 0.28);
    }
  }
  let SIGN = null, BOARD = null;
  const notices = [];
  if (!outdoor) {
    box(L, 0.6, 34, dark, G, 0, 17.3, -4); // ceiling
    box(L, 22, 0.6, M(0xd9d4c4, {roughness: 0.6}), G, 0, 6, -19.5); // tiled far wall
    for (let i = -L / 2 + 4; i < L / 2; i += 8) box(0.15, 22, 0.7, M(0xb9b3a2), G, i, 6, -19.1);
    box(L, 1.6, 0.7, M(0x1c4f9c), G, 0, 9.5, -19.1); // blue band
    for (let i = -L / 2 + 7; i < L / 2; i += 14) {
      // steel columns with a base, and a light strip between each pair
      box(1.3, 17, 1.3, M(0x2f4a3c, {roughness: 0.6}), G, i, 8.5, 5.2);
      box(1.9, 1.2, 1.9, M(0x25382e), G, i, 0.6, 5.2);
      box(1.9, 0.8, 1.9, M(0x25382e), G, i, 16.6, 5.2);
      const strip = box(9, 0.25, 1.1, new THREE.MeshStandardMaterial({color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 1.1}), G, i + 7, 16.85, -2);
      strip.castShadow = false;
    }
    // hanging signs (two hangers each)
    for (const sx of [-0, 26, -26]) {
      for (const hx of [-3.4, 3.4]) box(0.18, 3.2, 0.18, dark, G, sx + hx, 15.4, -3.2);
      const s = textPanel(E, G, track, {w: 9, h: 2.5, x: sx, y: 12.7, z: -3.05, bg: '#0b2a6b', font: 'bold 190px Arial'});
      box(9.4, 2.9, 0.3, dark, G, sx, 12.7, -3.25);
      if (sx === 0) SIGN = s;
    }
    for (const hx of [-3.8, 3.8]) box(0.18, 2.4, 0.18, dark, G, 10 + hx, 15.8, 1.2);
    box(9.6, 5.6, 0.4, dark, G, 10, 12.2, 1.0);
    BOARD = textPanel(E, G, board.map(r => r.join('   ')), {w: 9, h: 5, x: 10, y: 12.2, z: 1.25, bg: '#07090c', fg: '#ffb52e', font: 'bold 150px "Courier New", monospace', glow: 1.25});
    if (notice) {
      for (const cx of [-L / 2 + 7 + 14 * 3, -L / 2 + 7 + 14 * 5])
        notices.push(textPanel(E, G, Array.isArray(notice) ? notice : [notice], {w: 4.6, h: 5.6, x: cx, y: 8.2, z: 5.9, bg: '#e4e0d4', fg: '#c8102e', font: 'bold 150px Arial', border: '#c8102e', px: 768, glow: 0.78}));
    }
  } else {
    // station name board on two posts, a shelter roof, lamp posts
    for (const sx of [-18, 18]) {
      for (const px2 of [-5.2, 5.2]) box(0.5, 9, 0.5, M(0x2b2f36), G, sx + px2, 4.5, 9);
      box(11.4, 3.1, 0.35, M(0x2b2f36), G, sx, 8, 9);
      textPanel(E, G, name, {w: 11, h: 2.7, x: sx, y: 8, z: 9.2, bg: '#f4f1e6', fg: '#12305e', font: 'bold 170px Arial', ry: 0});
      textPanel(E, G, name, {w: 11, h: 2.7, x: sx, y: 8, z: 8.8, bg: '#f4f1e6', fg: '#12305e', font: 'bold 170px Arial', ry: Math.PI});
    }
    for (const lx of [-40, -8, 8, 40]) {
      try {
        const lamp = await E.A('polyfork/station-lamp-post-7d14dd', {height: 12, keepMaterials: true});
        lamp.position.set(lx, 0, 10.5);
        G.add(lamp);
      } catch (e) {
        box(0.4, 12, 0.4, M(0x2b2f36), G, lx, 6, 10.5);
      }
    }
    box(L, 3.2, 0.3, M(0x6d7278, {metalness: 0.4, roughness: 0.5}), G, 0, 1.6, 11.8); // back fence
  }
  return {G, X: x, TRAIN, doors, notices, SIGN, BOARD, drawBoard: rows => BOARD && BOARD.userData.redraw(rows.map(r => (Array.isArray(r) ? r.join('   ') : r))), spot: (lx, lz, ly = 0) => E.V(x + lx, ly, lz)};
}
