// reelkit/sets/cafe.js — a small neighbourhood cafe: brick back wall, window wall (left, the key light), oak counter with an
// espresso machine and pastry case, menu board, pendant lamps, shelf, plants, round two-top table.
//
//   import {makeCafe} from '/reelkit/sets/cafe.js';
//   const CF = makeCafe(E, {x: 0});
//   seat(YOU, CF.seats[0].p, CF.seats[0].ry);          // two chairs at the table, both turned toward +z (camera side)
//   const cup = makeTakeawayCup(E, {name: 'Claire'});   // origin = bottom centre, 0.72 tall; transient unless {transient: false}
//   cup.position.set(CF.X, CF.top, CF.TZ);
//
// For realistic people pass {table: 2.52, tableR: 1.12, seatX: 1.5} (0.74 m high) and cups of h .5; for the blocky cast keep the defaults.
// Room: 24 wide, 18 deep, open toward +z. Handles: X, TZ (table z), top (table surface y), seats[{p, ry}], pendants.
// Materials carry userData.real ('wood', 'brick', 'ceramic', ...), which only the Blender renderer reads (reelkit/real/README.md).
const PI = Math.PI;

// barista handwriting (Apache-2.0, npm @fontsource/permanent-marker). Top-level await: canvases below need it loaded.
const marker = new FontFace(
  'Permanent Marker',
  'url(/node_modules/@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2)'
);
await marker
  .load()
  .then(f => document.fonts.add(f))
  .catch(() => console.warn('cafe.js: marker font missing, run npm ci'));

export function makeTakeawayCup(E, {name = '', h = 0.72, transient = true} = {}) {
  const {THREE, M, mesh, cv} = E;
  const g = new THREE.Group();
  const real = (m, k) => ((m.userData.real = k), m);
  const paper = cv(1024, 512, (c, w, H) => {
    c.fillStyle = '#f6f2ea';
    c.fillRect(0, 0, w, H);
    // the name faces +z: lathe u=0 is at +z, so it straddles the seam; draw it at both ends
    c.fillStyle = '#1c1a1a';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '400 112px "Permanent Marker","Marker Felt",cursive';
    for (const x of [0, w]) {
      c.save();
      c.translate(x, H * 0.27);
      c.rotate(-0.06);
      c.fillText(name, 0, 0);
      c.restore();
    }
  });
  paper.wrapS = THREE.RepeatWrapping;
  const r0 = h * 0.27,
    r1 = h * 0.375;
  const at = k => r0 + (r1 - r0) * k;
  const lathe = (pts, m) =>
    mesh(
      new THREE.LatheGeometry(
        pts.map(([a, b]) => new THREE.Vector2(a, b)),
        64
      ),
      m,
      g
    );
  lathe(
    [
      [r0, 0.012],
      [r1, h]
    ],
    real(new THREE.MeshStandardMaterial({map: paper, roughness: 0.55, side: THREE.DoubleSide}), 'paper')
  );
  lathe(
    [
      [0, 0.02],
      [r0 - 0.01, 0.02],
      [r0 + 0.004, 0],
      [r0 + 0.006, 0.016]
    ],
    real(M(0xe9e4da, {side: THREE.DoubleSide}), 'paper')
  );
  // corrugated sleeve on the lower half
  const slv = [];
  for (let i = 0; i <= 2; i++) slv.push([at(0.12 + i * 0.19) + 0.012, h * (0.12 + i * 0.19)]);
  lathe([[at(0.12), h * 0.12], ...slv, [at(0.5), h * 0.5]], real(M(0xb98a5c, {side: THREE.DoubleSide}), 'cardboard'));
  // lid
  const lid = real(M(0x2b2523, {roughness: 0.35, side: THREE.DoubleSide}), 'plastic');
  const R = r1 + 0.012;
  lathe(
    [
      [R, h - 0.035],
      [R + 0.012, h - 0.02],
      [R + 0.012, h + 0.005],
      [R - 0.004, h + 0.02],
      [R - 0.022, h + 0.075],
      [R - 0.045, h + 0.08],
      [R - 0.055, h + 0.045],
      [0, h + 0.04]
    ],
    lid
  );
  const hole = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.004, 16), M(0x080606), g, 0, h + 0.079, -(R - 0.036));
  hole.scale.x = 1.6;
  g.userData = {h: h + 0.08, r: R};
  g.userData.prop = name;
  E.scene.add(g);
  if (transient) E.transient(g);
  return g;
}

export function makeCafe(E, {x = 0, menu = true, table = 3.05, tableR = 1.5, seatX = 2.3} = {}) {
  const {THREE, M, mesh, box, rbox, cv, V} = E;
  const G = E.group(E.scene, x, 0, 0);
  const real = (m, k) => ((m.userData.real = k), m);
  const W = 24,
    D = 18,
    H = 12,
    bz = -D / 2;
  const oak = real(M(0xb07a48, {roughness: 0.5}), 'wood'),
    walnut = real(M(0x8a5a36, {roughness: 0.45}), 'wood'),
    black = real(M(0x1d1c1c, {roughness: 0.4, metalness: 0.4}), 'metal_dark'),
    steel = real(M(0xc9ccd0, {roughness: 0.25, metalness: 0.9}), 'metal'),
    brass = real(M(0xc79a45, {roughness: 0.3, metalness: 0.9}), 'metal'),
    wall = real(M(0xe9e1d3), 'plaster'),
    green = real(M(0x2f4a3c, {roughness: 0.5}), 'paint'),
    white = real(M(0xf5f2ec, {roughness: 0.25}), 'ceramic'),
    tile = real(M(0xe8e6df, {roughness: 0.2}), 'tile'),
    stone = real(M(0xe6e2da, {roughness: 0.25}), 'marble');

  // floor: wide oak boards
  const boards = cv(1024, 1024, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      for (let k = 0; k < 2; k++) {
        const s = E.hash(i * 7 + k * 3.1);
        c.fillStyle = `hsl(${27 + s * 5},${34 + s * 8}%,${38 + s * 12}%)`;
        c.fillRect((i * w) / 8, k * 512 + (i % 2) * 220 - 220, w / 8, 512);
        if (k) c.fillRect((i * w) / 8, 1024 + (i % 2) * 220 - 220, w / 8, 512);
      }
      for (let n = 0; n < 46; n++) {
        c.strokeStyle = `rgba(50,28,12,${0.05 + 0.1 * E.hash(i * 90 + n)})`;
        const a = (i + E.hash(i * 50 + n * 1.7)) * (w / 8);
        c.beginPath();
        c.moveTo(a, 0);
        c.bezierCurveTo(a + 5, h * 0.3, a - 5, h * 0.7, a, h);
        c.stroke();
      }
      c.fillStyle = 'rgba(20,10,4,.75)';
      c.fillRect((i * w) / 8 - 1.5, 0, 3, h);
      for (const y of [292, 804]) c.fillRect((i * w) / 8, (y + (i % 2) * 220) % h, w / 8, 3);
    }
  });
  boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
  boards.repeat.set(3, 2.2);
  const fl = mesh(
    new THREE.PlaneGeometry(W, D + 8),
    real(new THREE.MeshStandardMaterial({map: boards, roughness: 0.55}), 'floorboards'),
    G,
    0,
    0.02,
    4,
    false
  );
  fl.rotation.x = -PI / 2;

  // brick back wall (texture carries colour; the Blender side adds the relief from the same picture)
  const brick = cv(1024, 1024, (c, w, h) => {
    c.fillStyle = '#b9ada0';
    c.fillRect(0, 0, w, h);
    const rows = 16,
      cols = 6,
      bw = w / cols,
      bh = h / rows;
    for (let r = 0; r < rows; r++)
      for (let k = -1; k < cols; k++) {
        const s = E.hash(r * 13.7 + ((k + cols) % cols) * 5.3),
          t = E.hash(r * 3.1 + ((k + cols) % cols) * 17.9);
        c.fillStyle = `hsl(${12 + s * 8},${30 + t * 18}%,${36 + s * 16}%)`;
        c.beginPath();
        c.roundRect(k * bw + (r % 2) * bw * 0.5 + 5, r * bh + 5, bw - 10, bh - 10, 5);
        c.fill();
      }
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  brick.repeat.set(4.6, 3);
  mesh(new THREE.PlaneGeometry(W, H), real(new THREE.MeshStandardMaterial({map: brick, roughness: 0.9}), 'brick'), G, 0, H / 2, bz, false);
  // right wall + ceiling
  box(0.4, H, D + 8, wall, G, W / 2, H / 2, 4);
  const ceil = box(W, 0.3, D + 8, real(M(0xd8d2c6), 'plaster'), G, 0, H + 0.15, 4);
  ceil.castShadow = false; // the engine's sun comes from above; daylight through the window is the Blender side's job
  // window wall on the left: low sill, tall panes, black mullions, a bright street behind
  box(0.4, 2.4, D + 8, wall, G, -W / 2, 1.2, 4);
  box(0.4, 1.4, D + 8, wall, G, -W / 2, H - 0.7, 4).castShadow = false;
  for (let i = 0; i <= 5; i++) rbox(0.26, H - 3.8, 0.22, black, G, -W / 2, 2.4 + (H - 3.8) / 2, bz + 0.4 + i * 4.2, 0.03);
  for (const y of [2.45, 7.6, H - 1.45]) rbox(0.26, 0.2, D + 8, black, G, -W / 2, y, 4, 0.03);
  rbox(1, 0.16, D + 8, oak, G, -W / 2 + 0.45, 2.5, 4, 0.04);
  const street = cv(1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#dfeaf5');
    g.addColorStop(0.55, '#c9d3da');
    g.addColorStop(1, '#8f8f8c');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const s = E.hash(i * 3.3);
      c.fillStyle = `hsl(${15 + s * 25},${14 + s * 16}%,${46 + s * 22}%)`;
      c.fillRect(i * 118, 40 + s * 90, 112, 380);
      c.fillStyle = 'rgba(70,82,96,.75)';
      for (let a = 0; a < 3; a++) for (let b = 0; b < 5; b++) c.fillRect(i * 118 + 14 + a * 32, 70 + s * 90 + b * 56, 20, 34);
    }
    c.fillStyle = '#6f7072';
    c.fillRect(0, 420, w, 92);
  });
  const st = mesh(
    new THREE.PlaneGeometry(D + 26, 18),
    real(new THREE.MeshBasicMaterial({map: street}), 'backdrop'),
    G,
    -W / 2 - 9,
    6.5,
    0,
    false
  );
  st.rotation.y = PI / 2;

  // counter: green panelled front, marble top
  const cz = bz + 4.6;
  rbox(13, 3.3, 1.9, green, G, 4.2, 1.65, cz, 0.05);
  for (let i = 0; i < 8; i++) rbox(1.3, 2.5, 0.08, green, G, -1.5 + i * 1.62, 1.65, cz + 0.97, 0.03);
  rbox(13.3, 0.18, 2.2, stone, G, 4.2, 3.39, cz, 0.05);
  const cy = 3.48;
  // espresso machine
  const em = E.group(G, 3.2, cy, cz);
  rbox(2.9, 1.0, 1.4, steel, em, 0, 0.95, 0, 0.12);
  rbox(2.9, 0.24, 1.5, steel, em, 0, 0.12, 0, 0.06);
  rbox(2.5, 0.5, 1.0, black, em, 0, 0.4, -0.15, 0.04);
  rbox(2.98, 0.14, 1.5, walnut, em, 0, 1.5, 0, 0.04);
  for (let i = 0; i < 9; i++)
    mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.26, 24), white, em, -1.1 + i * 0.275, 1.7, i % 2 ? 0.25 : -0.12);
  for (const s of [-1, 1]) {
    const k = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 24), black, em, s * 1.15, 1.0, 0.72);
    k.rotation.x = PI / 2;
  }
  const gauge = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 32), white, em, 0, 1.0, 0.71);
  gauge.rotation.x = PI / 2;
  // grinder
  rbox(0.7, 1.1, 0.8, black, G, 1.0, cy + 0.55, cz, 0.08);
  mesh(new THREE.CylinderGeometry(0.42, 0.22, 0.7, 28), real(M(0x4a2f1c, {roughness: 0.3}), 'beans'), G, 1.0, cy + 1.45, cz);
  // pastry case
  const px = 7.4;
  rbox(3.4, 0.16, 1.6, walnut, G, px, cy + 0.08, cz, 0.03);
  const glass = real(new THREE.MeshPhysicalMaterial({color: 0xffffff, transparent: true, opacity: 0.14, roughness: 0.05}), 'glass_thin');
  mesh(new THREE.BoxGeometry(3.4, 0.03, 1.6), glass, G, px, cy + 1.5, cz, false);
  mesh(new THREE.BoxGeometry(3.4, 1.35, 0.03), glass, G, px, cy + 0.82, cz + 0.79, false);
  rbox(3.3, 0.05, 1.2, oak, G, px, cy + 0.82, cz - 0.1, 0.02);
  const pastry = [
    real(M(0xb8702c, {roughness: 0.45}), 'pastry'),
    real(M(0xd09a50, {roughness: 0.5}), 'pastry'),
    real(M(0x5a3018, {roughness: 0.5}), 'pastry')
  ];
  for (let i = 0; i < 12; i++) {
    const up = i > 5,
      X = px - 1.3 + (i % 6) * 0.52,
      Y = cy + (up ? 0.98 : 0.28);
    if (i % 3 === 2) mesh(new THREE.TorusGeometry(0.15, 0.08, 14, 28), pastry[2], G, X, Y, cz + 0.2).rotation.x = PI / 2;
    else {
      // croissant: crescent of shrinking segments
      const c = E.group(G, X, Y, cz + 0.2);
      c.rotation.y = 0.4 + i;
      for (let k = -3; k <= 3; k++) {
        const s = mesh(new THREE.SphereGeometry(0.12 - Math.abs(k) * 0.022, 16, 12), pastry[i % 2], c, k * 0.075, 0, -k * k * 0.012);
        s.scale.set(0.62, 0.9, 1.25);
      }
    }
  }
  // back shelves: cups, bags, jars
  for (const y of [6.1, 7.9]) {
    rbox(8, 0.16, 1.0, oak, G, 5.2, y, bz + 0.6, 0.03);
    for (const s of [-3.4, 3.4]) rbox(0.08, 0.5, 0.8, black, G, 5.2 + s, y - 0.3, bz + 0.5, 0.02);
    for (let i = 0; i < 13; i++) {
      const X = 1.7 + i * 0.58,
        k = E.hash(i * 2.3 + y);
      if (k < 0.45)
        for (let j = 0; j < 1 + Math.floor(k * 6); j++)
          mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 28), white, G, X, y + 0.24 + j * 0.13, bz + 0.6);
      else if (k < 0.8)
        rbox(
          0.44,
          0.75,
          0.3,
          real(M([0xc9a27a, 0x30343a, 0xe9e2d4, 0x8a3b2a][i % 4], {roughness: 0.7}), 'paper'),
          G,
          X,
          y + 0.45,
          bz + 0.6,
          0.05
        );
      else {
        mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 28), pastry[2], G, X, y + 0.33, bz + 0.6);
        mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.1, 28), brass, G, X, y + 0.63, bz + 0.6);
      }
    }
  }
  if (menu) {
    const t = cv(768, 1024, (c, w, h) => {
      c.fillStyle = '#20211f';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#f1ece0';
      c.textAlign = 'center';
      c.font = '700 92px Georgia,"Liberation Serif",serif';
      c.fillText('COFFEE', w / 2, 140);
      c.font = '400 50px Georgia,"Liberation Serif",serif';
      [
        ['espresso', '4'],
        ['latte', '7'],
        ['oat latte', '8.5'],
        ['cold brew', '7'],
        ['drip', '5'],
        ['matcha', '9'],
        ['oxygen', '3']
      ].forEach(([a, b], i) => {
        c.textAlign = 'left';
        c.fillText(a, 90, 270 + i * 98);
        c.textAlign = 'right';
        c.fillText(b, w - 90, 270 + i * 98);
      });
    });
    rbox(3.3, 4.3, 0.12, walnut, G, -3.4, 7.2, bz + 0.1, 0.03);
    mesh(
      new THREE.PlaneGeometry(3.0, 4.0),
      real(new THREE.MeshStandardMaterial({map: t, roughness: 0.8}), 'chalk'),
      G,
      -3.4,
      7.2,
      bz + 0.17,
      false
    );
  }
  // pendant lamps
  const pendants = [];
  const bulbM = real(new THREE.MeshStandardMaterial({color: 0xffe2b0, emissive: 0xffb866, emissiveIntensity: 3}), 'bulb');
  for (const [a, b] of [
    [1.2, cz + 0.6],
    [4.4, cz + 0.6],
    [7.6, cz + 0.6]
  ]) {
    const p = E.group(G, a, 7.7, b);
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 4.4, 8), black, p, 0, 2.6, 0);
    const shade = mesh(
      new THREE.LatheGeometry(
        [
          [0.08, 0.5],
          [0.14, 0.46],
          [0.24, 0.32],
          [0.62, 0.0],
          [0.6, 0.0],
          [0.22, 0.3],
          [0.08, 0.42]
        ].map(q => new THREE.Vector2(...q)),
        48
      ),
      black,
      p,
      0,
      0,
      0
    );
    shade.material.side = THREE.DoubleSide;
    mesh(new THREE.SphereGeometry(0.17, 24, 16), bulbM, p, 0, 0.1, 0, false);
    pendants.push(p);
  }
  // plants
  const leaf = real(M(0x3f6b35, {roughness: 0.5, side: THREE.DoubleSide}), 'leaf');
  const plant = (X, Y, Z, s, n = 26) => {
    const p = E.group(G, X, Y, Z);
    mesh(
      new THREE.LatheGeometry(
        [
          [0, 0],
          [0.5, 0],
          [0.66, 0.95],
          [0.72, 1.0],
          [0.62, 1.0],
          [0.6, 0.85],
          [0, 0.85]
        ].map(([a, b]) => new THREE.Vector2(a * s, b * s)),
        40
      ),
      real(M(0xb9694a, {roughness: 0.8}), 'terracotta'),
      p
    );
    const lg = new THREE.SphereGeometry(0.5, 12, 8);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        t = 0.25 + 0.75 * E.hash(i * 1.9 + X),
        L = (0.9 + t * 1.5) * s;
      const m = mesh(lg, leaf, p, Math.cos(a) * t * 0.85 * s, 0.9 * s + L * 0.72, Math.sin(a) * t * 0.85 * s);
      m.scale.set(0.36 * s, L * 0.75, 0.05 * s);
      m.rotation.set(Math.sin(a) * t * 0.75, -a + PI / 2, -Math.cos(a) * t * 0.75, 'XYZ');
    }
  };
  plant(-9.6, 0.02, bz + 1.8, 1.7, 40);
  plant(-11.3, 2.58, 1.2, 0.55, 22);

  // table for two
  const TZ = 0,
    top = table;
  const tb = E.group(G, 0, 0, TZ);
  const tt = mesh(
    new THREE.LatheGeometry(
      [
        [0, top - 0.17],
        [tableR - 0.08, top - 0.17],
        [tableR, top - 0.12],
        [tableR, top - 0.04],
        [tableR - 0.04, top],
        [0, top]
      ].map(q => new THREE.Vector2(...q)),
      96
    ),
    walnut,
    tb
  );
  tt.receiveShadow = true;
  mesh(new THREE.CylinderGeometry(0.11, 0.11, top - 0.2, 28), black, tb, 0, (top - 0.2) / 2, 0);
  mesh(new THREE.CylinderGeometry(0.8, 0.86, 0.09, 48), black, tb, 0, 0.07, 0);
  const seats = [];
  for (const s of [-1, 1]) {
    const c = E.group(G, s * seatX, 0, TZ - 1.05);
    c.rotation.y = -s * 0.62;
    rbox(1.9, 0.16, 1.7, oak, c, 0, 1.52, 0, 0.07);
    for (const [a, b] of [
      [-0.8, 0.7],
      [0.8, 0.7],
      [-0.8, -0.72],
      [0.8, -0.72]
    ])
      rbox(0.12, b < 0 ? 4.0 : 1.5, 0.12, black, c, a, b < 0 ? 2.0 : 0.75, b, 0.03);
    rbox(1.86, 0.62, 0.12, oak, c, 0, 3.72, -0.72, 0.05);
    rbox(1.6, 0.1, 0.1, black, c, 0, 2.6, -0.72, 0.03);
    seats.push({p: V(x + s * seatX, 2.08, TZ - 1.02), ry: -s * 0.62, chair: c});
  }
  // daylight for the realistic renderer: low sun and a soft sky panel through the window wall, plus a weak fill from the camera side
  E.real = {
    sun: {dir: [-1, 0.52, 0.42], i: 9, c: 0xffe2bd, angle: 0.9},
    areas: [
      {p: [x - W / 2 - 0.6, 6.6, 2], to: [x, 4.2, 0], w: 18, h: 8, c: 0xdfeaff, i: 9},
      {p: [x + 6, 9.5, 15], to: [x, 4, 0], w: 9, h: 7, c: 0xfff0e0, i: 1.6}
    ],
    world: {c: 0xe9e4dc, k: 0.45},
    fstop: 1.6,
    exposure: 0.15
  };
  return {G, real: E.real, X: x, TZ, top, seats, table: tb, pendants, dims: {W, D, H}};
}
