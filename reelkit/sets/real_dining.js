// reelkit/sets/real_dining.js — REALISTIC dining room (style: realistic reels only). Metre scale, PBR/scanned props.
// Harvested from experiments/kitchen_test/real.html (the owner-approved look: checked-cloth dining table, lattice pie, scanned
// pumpkin, brass candleholders, wicker basket, Poly Haven chair/buns/apple; warm window key from the left, cool rim, candle
// point light, ACES, soft shadows, environment light) and fixed: a real room on all four walls (window glow, wainscot,
// skirting, wallpaper, sideboard + oil lamp, sconces, picture frames, plant, kitchen through a doorway), props sat on their
// surfaces by bbox (no floating, real sizes), DOF helper for the blurred background. First used by reels/lastslice (2026-11-25).
//
//   import {makeRealDining} from '/reelkit/sets/real_dining.js';
//   const RD = await makeRealDining(E, {mood: 'day', seats: 6, food: 'thanksgiving', kitchen: true});
//   RD.setMood('candle');                 // 'day' (approved look) | 'golden' | 'candle' | 'night'
//   RD.lens(1.2);                         // after cam(): depth of field for the current focus distance (0 = off, 1 = default)
//   RD.top                                // table-top height (m); RD.TC = table centre (world V3)
//   RD.seats[i] = {p, ry, chair, plate, fork, knife, glass, napkin}   // chair position (world), facing the table
//   RD.food.pie / .slice / .pumpkin / .candles / .basket / .buns / .tapers[] / ...  (named objects; hide/move them per shot)
//   RD.lights = {key, rim, fill, candle, sconces[], lamp, kitchen}; RD.flicker(T) animates the candle light + taper flames
//   RD.place(id, {height|width, x, z, ry, on})   load a catalog asset (keepMaterials) and sit it on a surface (default: table top)
//
// Units: 1 = 1 m. The set calls E.camera.near = .01 and turns off the engine's sun/fog (they're sized for the toy world).
// Room: x -2.8..2.8, z -2.3..2.3, 2.7 m high; table centred at (x, z). Walls: back (-z) window right + sideboard left,
// left (-x) big window (the key light's source), right (+x) doorway to the kitchen + sconce, front (+z) door + sconce + frames.
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import * as RP from '/reelkit/props/real_props.js';

export const REAL_MOODS = {
  //        key colour/intensity/pos,                rim,                 hemi,  env (hdri, intensity), exposure, candle, practicals, window sky, dof
  day: {
    key: ['#ffd7a0', 3.2, [-2.4, 2.9, 1.2]],
    rim: ['#9fb8ff', 0.9],
    hemi: 0.3,
    env: ['lebombo', 0.3],
    exp: 1.05,
    candle: 1.0,
    prac: 0.6,
    sky: 'day',
    dof: [0.0011, 0.012]
  },
  golden: {
    key: ['#ffb366', 3.8, [-2.8, 1.9, 0.9]],
    rim: ['#8fa8ff', 0.6],
    hemi: 0.28,
    env: ['hotel_room', 0.3],
    exp: 1.05,
    candle: 1.2,
    prac: 0.8,
    sky: 'golden',
    dof: [0.0012, 0.013]
  },
  candle: {
    key: ['#8c9ed8', 1.0, [-2.6, 2.6, 0.8]],
    rim: ['#7f9cff', 0.6],
    hemi: 0.3,
    env: ['fireplace', 0.45],
    exp: 1.3,
    candle: 1.8,
    prac: 1.6,
    sky: 'dusk',
    dof: [0.0014, 0.014]
  },
  night: {
    key: ['#6a80c8', 0.45, [-2.6, 2.6, 0.8]],
    rim: ['#6a88ff', 0.4],
    hemi: 0.14,
    env: ['fireplace', 0.28],
    exp: 1.2,
    candle: 1.6,
    prac: 2.4,
    sky: 'night',
    dof: [0.0014, 0.014]
  }
};

export async function makeRealDining(E, opts = {}) {
  const {THREE, scene, renderer, camera, V} = E;
  const {
    x: X = 0,
    z: Z = 0,
    seats: NSEATS = 6,
    food = 'thanksgiving',
    kitchen = true,
    mood = 'day',
    W = 5.6,
    D = 4.6,
    H = 2.7,
    wallpaper = '#a98b68',
    wainscot = '#5f5b49',
    cloth = null
  } = opts;
  // ---------- metre-scale renderer setup (engine defaults are for the 5.9-unit toy world)
  camera.near = 0.01;
  camera.far = 40;
  camera.updateProjectionMatrix();
  if (E.bokeh) {
    E.bokeh.uniforms.nearClip.value = camera.near;
    E.bokeh.uniforms.farClip.value = camera.far;
  }
  scene.fog = null;
  E.sun.intensity = 0;
  E.sun.castShadow = false;
  scene.background = new THREE.Color('#1a140f');
  await RP.loadCutlery(E); // modelled fork/knife/spoons for the place settings (and any RP.makeFork after this)
  const G = new THREE.Group();
  G.position.set(X, 0, Z);
  scene.add(G);
  const loadA = (id, o) => E.A(id, {keepMaterials: true, ...o});
  const shade = o => {
    o.traverse(m => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return o;
  };
  const sit = (o, y) => RP.sitOn(o, y, THREE);
  async function place(id, {height, width, x = 0, z = 0, ry = 0, rx = 0, rz = 0, on = null, parent = G} = {}) {
    try {
      const o = shade(await loadA(id, height ? {height} : {width}));
      o.position.set(x, 0, z);
      o.rotation.set(rx, ry, rz);
      parent.add(o);
      sit(o, on ?? TOP);
      return o;
    } catch (e) {
      console.warn('real_dining: missing', id, e.message);
      return null;
    }
  }

  // ---------- materials
  const floorM = E.PM('wood_floor', 0x7a5236, {repeat: [6, 5], rough: 0.9});
  floorM.roughness = 0.55;
  const paperTex = E.cv(512, 512, (g, w, h) => {
    g.fillStyle = wallpaper;
    g.fillRect(0, 0, w, h); // muted damask wallpaper
    const c2 = 'rgba(70,45,25,.22)',
      c3 = 'rgba(255,235,200,.10)';
    for (let y = 0; y < h; y += 128)
      for (let x = ((y / 128) % 2) * 64; x < w + 64; x += 128) {
        g.save();
        g.translate(x, y + 64);
        g.fillStyle = c2;
        g.beginPath();
        g.moveTo(0, -46);
        g.bezierCurveTo(30, -30, 26, 10, 0, 46);
        g.bezierCurveTo(-26, 10, -30, -30, 0, -46);
        g.fill();
        g.fillStyle = c3;
        g.beginPath();
        g.ellipse(0, 0, 9, 20, 0, 0, 7);
        g.fill();
        g.strokeStyle = c2;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(0, -52, 10, 0, 7);
        g.stroke();
        g.restore();
      }
    for (let x = 0; x < w; x += 4) {
      g.fillStyle = `rgba(0,0,0,${x % 32 ? 0.012 : 0.03})`;
      g.fillRect(x, 0, 1, h);
    }
  });
  paperTex.wrapS = paperTex.wrapT = THREE.RepeatWrapping;
  const paperM = new THREE.MeshStandardMaterial({map: paperTex, roughness: 0.92});
  const paintM = new THREE.MeshStandardMaterial({color: wainscot, roughness: 0.55});
  const trimM = new THREE.MeshStandardMaterial({color: new THREE.Color(wainscot).multiplyScalar(1.12), roughness: 0.45});
  const casingM = new THREE.MeshStandardMaterial({color: 0xe8e0cf, roughness: 0.5}); // window casings stay light
  const ceilM = new THREE.MeshStandardMaterial({color: 0xf1ece2, roughness: 0.95});
  const woodM = new THREE.MeshStandardMaterial({color: 0x4a2e1c, roughness: 0.5});

  // ---------- room shell
  const R = new THREE.Group();
  G.add(R);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.4, D + 0.4), floorM);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  R.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.4, D + 0.4), ceilM);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  R.add(ceil);
  const WAIN = 0.92; // wainscot / chair-rail height
  // a wall along local x (-L/2..L/2) facing +z, with rectangular holes [{x, w, y0, y1}]
  function wall(L, holes, pos, ry) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = ry;
    R.add(g);
    const xs = [-L / 2, L / 2];
    holes.forEach(h => xs.push(h.x - h.w / 2, h.x + h.w / 2));
    xs.sort((a, b) => a - b);
    const rects = [];
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i],
        b = xs[i + 1];
      if (b - a < 1e-4) continue;
      const mid = (a + b) / 2;
      const h = holes.find(h => Math.abs(mid - h.x) < h.w / 2);
      if (!h) rects.push([a, b, 0, H]);
      else {
        if (h.y0 > 0) rects.push([a, b, 0, h.y0]);
        rects.push([a, b, h.y1, H]);
      }
    }
    for (const [a, b, y0, y1] of rects)
      for (const [c0, c1, m, s] of [
        [y0, Math.min(y1, WAIN), paintM, 1],
        [Math.max(y0, WAIN), y1, paperM, 1.6]
      ]) {
        if (c1 - c0 < 1e-4) continue;
        const geo = new THREE.PlaneGeometry(b - a, c1 - c0);
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          const px = a + uv.getX(i) * (b - a),
            py = c0 + uv.getY(i) * (c1 - c0);
          uv.setXY(i, px * s, py * s);
        }
        const m2 = new THREE.Mesh(geo, m);
        m2.position.set((a + b) / 2, (c0 + c1) / 2, 0);
        m2.receiveShadow = true;
        g.add(m2);
      }
    // skirting, chair rail, crown, raised wainscot panels (skipping holes that reach the floor)
    const runs = [];
    let cur = -L / 2;
    for (const h of [...holes].filter(h => h.y0 < WAIN).sort((p, q) => p.x - q.x)) {
      runs.push([cur, h.x - h.w / 2]);
      cur = h.x + h.w / 2;
    }
    runs.push([cur, L / 2]);
    const bx = (w, h, d, m, x, y, z) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      b.castShadow = false;
      b.receiveShadow = true;
      g.add(b);
      return b;
    };
    for (const [a, b] of runs) {
      if (b - a < 0.05) continue;
      const w = b - a,
        c = (a + b) / 2;
      bx(w, 0.13, 0.018, trimM, c, 0.065, 0.009);
      bx(w, 0.045, 0.03, trimM, c, WAIN, 0.015);
      const n = Math.max(1, Math.round(w / 0.62)),
        pw = w / n;
      for (let i = 0; i < n; i++) {
        const px = a + pw * (i + 0.5),
          ww = pw - 0.12,
          hh = WAIN - 0.32;
        for (const [fw, fh, fx, fy] of [
          [ww, 0.025, 0, hh / 2],
          [ww, 0.025, 0, -hh / 2],
          [0.025, hh, ww / 2, 0],
          [0.025, hh, -ww / 2, 0]
        ])
          bx(fw, fh, 0.012, trimM, px + fx, 0.2 + hh / 2 + 0.02 + fy, 0.006);
      }
    }
    bx(L, 0.08, 0.05, trimM, 0, H - 0.04, 0.025);
    return g;
  }
  const hw = W / 2,
    hd = D / 2;
  const WIN_L = {x: 0.1, w: 1.35, y0: 0.85, y1: 2.3},
    WIN_B = {x: 1.25, w: 1.05, y0: 0.95, y1: 2.25},
    DOOR_R = {x: -1.2, w: 0.95, y0: 0, y1: 2.12},
    DOOR_F = {x: 1.6, w: 0.9, y0: 0, y1: 2.1};
  const back = wall(W, [WIN_B], V(0, 0, -hd), 0);
  const front = wall(W, [DOOR_F], V(0, 0, hd), Math.PI);
  const left = wall(D, [WIN_L], V(-hw, 0, 0), Math.PI / 2);
  const right = wall(D, kitchen ? [DOOR_R] : [], V(hw, 0, 0), -Math.PI / 2);

  // ---------- windows: casing, sill, sash bars, outdoor backdrop (bright, blooms), curtains
  const SKIES = {
    day: ['#b9cbd8', '#e4dccb', '#7d8a6c', 0.92],
    golden: ['#e89a58', '#f7c98e', '#6a4c32', 1.0],
    dusk: ['#2c3260', '#7a5a8a', '#2a2430', 1.0],
    night: ['#070b1a', '#121a33', '#0b0d14', 0.8]
  };
  const skyTex = {};
  for (const [k, [a, b, c]] of Object.entries(SKIES))
    skyTex[k] = E.cv(256, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, a);
      gr.addColorStop(0.62, b);
      gr.addColorStop(1, c);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.filter = 'blur(6px)';
      g.fillStyle = k === 'night' ? 'rgba(0,0,0,.6)' : 'rgba(46,58,34,.6)'; // soft out-of-focus trees/shrubs
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.ellipse((i * 41) % w, h * 0.74 + (i % 3) * 10, 34 + (i % 4) * 9, 38 + (i % 3) * 14, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = k === 'night' ? 'rgba(0,0,0,.5)' : 'rgba(60,70,45,.45)';
      g.beginPath();
      g.ellipse(200, 90, 50, 80, 0, 0, 7);
      g.fill();
      g.fillRect(196, 120, 8, 140);
      if (k === 'night' || k === 'dusk') {
        g.fillStyle = 'rgba(255,190,110,.9)';
        for (const [x, y] of [
          [60, 170],
          [74, 170],
          [190, 160]
        ])
          g.fillRect(x, y, 6, 8);
      }
      g.filter = 'none';
    });
  const skyM = new THREE.MeshBasicMaterial({map: skyTex.day, fog: false});
  const glassM = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    transparent: true,
    opacity: 0.06,
    metalness: 0,
    depthWrite: false
  });
  const curtainTex = E.cv(128, 256, (g, w, h) => {
    g.fillStyle = '#7d2f24';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      g.fillStyle = `rgba(0,0,0,${0.04 + 0.04 * Math.sin(x)})`;
      g.fillRect(x, 0, 1, h);
    }
  });
  const curtainM = new THREE.MeshStandardMaterial({map: curtainTex, roughness: 0.95, side: THREE.DoubleSide});
  const WINDOWS = [];
  function windowIn(wallG, h, {curtains = true} = {}) {
    const g = new THREE.Group();
    wallG.add(g);
    const cx = h.x,
      cy = (h.y0 + h.y1) / 2,
      ww = h.w,
      hh = h.y1 - h.y0;
    const bx = (w, hgt, d, m, x, y, z) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), m);
      b.position.set(x, y, z);
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b);
      return b;
    };
    // casing + reveal (depth .16 into the wall), sill, sash bars
    for (const s of [-1, 1]) {
      bx(0.09, hh + 0.18, 0.03, casingM, cx + s * (ww / 2 + 0.045), cy, 0.015);
      bx(0.02, hh, 0.16, casingM, cx + (s * ww) / 2, cy, -0.08);
    }
    bx(ww + 0.18, 0.09, 0.03, casingM, cx, h.y1 + 0.045, 0.015);
    bx(ww, 0.02, 0.16, casingM, cx, h.y1, -0.08);
    bx(ww + 0.22, 0.035, 0.2, casingM, cx, h.y0, -0.04);
    bx(ww, 0.02, 0.16, casingM, cx, h.y0 - 0.01, -0.08);
    const bars = 2;
    for (let i = 1; i < bars + 1; i++) bx(0.025, hh, 0.03, casingM, cx - ww / 2 + (ww * i) / (bars + 1), cy, -0.12);
    bx(ww, 0.03, 0.035, casingM, cx, cy + hh * 0.1, -0.12);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), glassM);
    glass.position.set(cx, cy, -0.13);
    g.add(glass);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(ww * 3, hh * 2.2), skyM);
    sky.position.set(cx, cy + 0.2, -1.4);
    g.add(sky);
    const halo = E.glow(g, cx, cy, 0.05, Math.max(ww, hh) * 1.15);
    halo.material.opacity = 0.1;
    if (curtains)
      for (const s of [-1, 1]) {
        // gathered drapes: a pleated plane on each side
        const geo = new THREE.PlaneGeometry(0.42, hh + 0.55, 24, 1);
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 52) * 0.028 + 0.03);
        geo.computeVertexNormals();
        const c = new THREE.Mesh(geo, curtainM);
        c.position.set(cx + s * (ww / 2 + 0.2), cy + 0.12, 0.06);
        c.castShadow = true;
        c.receiveShadow = true;
        g.add(c);
        const rod = bx(0.02, 0.02, 0.02, woodM, 0, 0, 0);
        rod.geometry = new THREE.CylinderGeometry(0.012, 0.012, ww + 1.1, 10);
        rod.rotation.z = Math.PI / 2;
        rod.position.set(cx, h.y1 + 0.3, 0.07);
      }
    WINDOWS.push({g, sky, halo});
    return g;
  }
  windowIn(left, WIN_L);
  windowIn(back, WIN_B);

  // ---------- table + chairs + place settings (approved table: Poly Haven dining_table @ .78 m, its checked cloth included)
  const tableM = shade(await loadA('real/polyhaven/dining_table', {height: 0.78}));
  const table = new THREE.Group();
  table.add(tableM);
  G.add(table);
  {
    const b0 = new THREE.Box3().setFromObject(tableM);
    if (b0.max.z - b0.min.z > b0.max.x - b0.min.x) tableM.rotation.y = Math.PI / 2;
  } // long side along x
  const tb = new THREE.Box3().setFromObject(table);
  const TOP = tb.max.y - G.position.y;
  const TL = (tb.max.x - tb.min.x) / 2,
    TD = (tb.max.z - tb.min.z) / 2; // half length (x) / half depth (z)
  if (cloth)
    table.traverse(m => {
      if (m.isMesh && m.material) m.material.color = new THREE.Color(cloth);
    });
  const SEAT_LAYOUT = {
    0: [],
    2: [
      [0, 1],
      [0, -1]
    ],
    4: [
      [-0.45, 1],
      [0.45, 1],
      [-0.45, -1],
      [0.45, -1]
    ],
    6: [
      [-0.5, 1],
      [0.5, 1],
      [-0.5, -1],
      [0.5, -1],
      ['end', -1],
      ['end', 1]
    ],
    8: [
      [-0.62, 1],
      [0, 1],
      [0.62, 1],
      [-0.62, -1],
      [0, -1],
      [0.62, -1],
      ['end', -1],
      ['end', 1]
    ]
  };
  const layout = SEAT_LAYOUT[NSEATS] || SEAT_LAYOUT[6];
  const chairSrc = shade(await loadA('real/polyhaven/dining_chair_02', {height: 0.95}));
  const plateSrc = await loadA('oga/mug-glass-plate-knife/plate', {width: 0.27}).catch(() => null);
  const glassSrc = await loadA('oga/mug-glass-plate-knife/glass_water', {height: 0.13}).catch(() => null);
  // the pack's plate/glass come in as flat bright white: give them china and real glass (thin, see-through, reflective)
  if (plateSrc)
    plateSrc.traverse(m => {
      if (m.isMesh) m.material = new THREE.MeshStandardMaterial({color: 0xd4cdc1, roughness: 0.55, envMapIntensity: 0.5});
    });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f8f6,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    opacity: 0.18,
    clearcoat: 1,
    envMapIntensity: 2.2,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8ecec,
    roughness: 0.02,
    transparent: true,
    opacity: 0.22,
    envMapIntensity: 1.6,
    depthWrite: false
  });
  if (glassSrc)
    glassSrc.traverse(m => {
      if (m.isMesh) {
        const isW = /water/i.test(m.name + (m.material?.name || ''));
        m.material = isW ? waterMat : glassMat;
        m.castShadow = false;
        m.renderOrder = 3;
      }
    });
  const seats = [];
  for (const [a, side] of layout) {
    const isEnd = a === 'end';
    const cx = isEnd ? side * (TL + 0.32) : a * TL * 1.05,
      cz = isEnd ? 0 : side * (TD + 0.3);
    const ry = isEnd ? (cx > 0 ? -Math.PI / 2 : Math.PI / 2) : cz > 0 ? Math.PI : 0; // chair front (+z) faces straight across the table
    const chair = shade(chairSrc.clone());
    chair.position.set(cx, 0, cz);
    chair.rotation.y = ry;
    G.add(chair);
    // place setting on the table edge in front of the chair; "right" is the diner's right hand
    const fx = -Math.sin(ry),
      fz = -Math.cos(ry); // from the plate toward the diner
    const rx = -Math.cos(ry),
      rz = Math.sin(ry); // diner's right
    const edge = isEnd ? TL : TD,
      pd = edge - (isEnd ? 0.16 : 0.19); // plate centre distance from the table centre
    const pc = isEnd ? V(side * pd, 0, 0) : V(cx, 0, side * pd);
    const set = {p: V(cx + X, 0, cz + Z), ry, chair, side, end: isEnd};
    if (plateSrc) {
      const pl = shade(plateSrc.clone());
      pl.position.set(pc.x, 0, pc.z);
      G.add(pl);
      sit(pl, TOP);
      set.plate = pl;
    }
    const fork = RP.makeFork(E);
    fork.rotation.y = ry + Math.PI;
    fork.position.set(pc.x - rx * 0.175, 0, pc.z - rz * 0.175);
    G.add(fork);
    sit(fork, TOP + 0.001);
    set.fork = fork;
    const knife = RP.makeKnife(E);
    knife.rotation.y = ry + Math.PI;
    knife.position.set(pc.x + rx * 0.175, 0, pc.z + rz * 0.175);
    G.add(knife);
    sit(knife, TOP + 0.001);
    set.knife = knife;
    const nap = RP.makeNapkin(E, {color: '#9a3d2a'});
    nap.rotation.y = ry;
    nap.position.set(pc.x - rx * 0.25 - fx * 0.0, 0, pc.z - rz * 0.25);
    G.add(nap);
    sit(nap, TOP + 0.001);
    set.napkin = nap;
    if (glassSrc) {
      const gl = shade(glassSrc.clone());
      gl.position.set(pc.x + rx * 0.2 - fx * 0.17, 0, pc.z + rz * 0.2 - fz * 0.17);
      G.add(gl);
      sit(gl, TOP);
      set.glass = gl;
    }
    seats.push(set);
  }
  const TC = V(X, TOP, Z);

  // ---------- food
  const foodSet = Array.isArray(food) ? 'custom' : food;
  const FD = {tapers: []};
  const F = 'oga/random-food/';
  // layout keeps a centre strip (|z| < .27, |x| < .7) clear of the place settings; every prop is sat on the cloth by its bbox
  if (foodSet === 'thanksgiving' || foodSet === 'dessert') {
    const [pie, slice, pumpkin, candles, basket, apple, pear, pom] = await Promise.all([
      place(F + 'pastafrola', {width: 0.27, x: -0.12, z: 0.1, ry: 0.3}),
      place(F + 'pastafrola_slice', {width: 0.12, x: 0.17, z: 0.17, ry: -0.6}),
      place('oga/pumpkin-real', {height: 0.2, x: 0.4, z: -0.09}),
      place('real/polyhaven/brass_candleholders', {height: 0.34, x: -0.04, z: -0.17}),
      place('real/polyhaven/wicker_basket_01', {width: 0.3, x: -0.47, z: -0.1, ry: 0.1}),
      place('real/polyhaven/food_apple_01', {height: 0.08, x: 0.24, z: 0.03}),
      place('real/polyhaven/food_pears_asian_01', {width: 0.1, x: 0.6, z: -0.02, ry: 1.2}),
      place('real/polyhaven/food_pomegranate_01', {height: 0.09, x: 0.2, z: -0.22})
    ]);
    Object.assign(FD, {pie, slice, pumpkin, candles, basket, apple, pear, pom});
    if (basket) FD.buns = await place('real/polyhaven/hamburger_buns', {width: 0.24, x: -0.47, z: -0.1, ry: 0.1, on: TOP + 0.025});
    // tapers in wooden candlesticks at the ends of the centre strip (RP.makeTaper: set(k) burns them down, flicker(T))
    for (const [x, z] of [
      [-0.64, 0.13],
      [0.64, -0.2]
    ]) {
      const cs = await place('real/polyhaven/wooden_candlestick', {height: 0.17, x, z});
      if (!cs) continue;
      const top = new THREE.Box3().setFromObject(cs).max.y - G.position.y;
      const t = RP.makeTaper(E, {h: 0.2});
      t.g.position.set(x, top - 0.012, z);
      G.add(t.g);
      FD.tapers.push(t);
      FD.candlesticks = (FD.candlesticks || []).concat(cs);
    }
  }
  if (foodSet === 'thanksgiving') {
    const [sp1, sp2, plateW, jug, wine] = await Promise.all([
      place('real/polyhaven/sweet_potato', {height: 0.13, x: 0, z: 0, rx: Math.PI / 2}),
      place('real/polyhaven/sweet_potato', {height: 0.12, x: 0, z: 0, rx: Math.PI / 2, rz: 0.7}),
      place('real/polyhaven/carved_wooden_plate', {width: 0.24, x: 0.45, z: 0.16}),
      place('real/polyhaven/jug_01', {height: 0.17, x: 0, z: 0, ry: -2.2}), // moved to the sideboard below
      place('real/polyhaven/wine_bottles_01', {width: 0.45, x: 0, z: 0})
    ]); // moved to the sideboard below
    // sweet potatoes lie on their side on the wooden plate (real size ~13 cm), sat on the plate's dish height
    if (plateW) {
      const py = new THREE.Box3().setFromObject(plateW).min.y - G.position.y + 0.012;
      for (const [o, dx, dz, r] of [
        [sp1, -0.035, -0.02, 0.4],
        [sp2, 0.04, 0.035, -0.5]
      ])
        if (o) {
          o.position.x = 0.45 + dx;
          o.position.z = 0.16 + dz;
          o.rotation.y = r;
          sit(o, py);
        }
    }
    Object.assign(FD, {sweetPotatoes: [sp1, sp2], woodPlate: plateW, jug, wine});
  }
  if (Array.isArray(food)) {
    let i = 0;
    for (const it of food) {
      const o = typeof it === 'string' ? {id: it} : it;
      FD[o.name || o.id.split('/').pop()] = await place(o.id, {
        width: o.width ?? 0.15,
        height: o.height,
        x: o.x ?? ((i % 3) - 1) * 0.3,
        z: o.z ?? (Math.floor(i / 3) - 0.5) * 0.25,
        ry: o.ry
      });
      i++;
    }
  }

  // ---------- back wall: sideboard + oil lamp + wine + picture; plant in the corner; front/right wall frames + sconces
  const SB = await place('real/polyhaven/painted_wooden_cabinet', {height: 0.95, x: -1.35, z: -hd + 0.34, on: 0});
  let sbTop = 0.95;
  if (SB) sbTop = new THREE.Box3().setFromObject(SB).max.y;
  const lampO = await place('real/polyhaven/vintage_oil_lamp', {height: 0.48, x: -1.75, z: -hd + 0.32, on: sbTop});
  if (FD.wine) {
    FD.wine.position.set(-1.3, 0, -hd + 0.3);
    FD.wine.rotation.y = 0;
    sit(FD.wine, sbTop);
  }
  if (FD.jug) {
    FD.jug.position.set(-0.93, 0, -hd + 0.32);
    sit(FD.jug, sbTop);
  }
  await place('real/polyhaven/fancy_picture_frame_01', {width: 0.72, x: -1.35, z: -hd + 0.03, on: 1.55});
  await place('real/polyhaven/potted_plant_02', {height: 1.05, x: -hw + 0.45, z: -hd + 0.45, on: 0});
  const fr2 = await place('real/polyhaven/fancy_picture_frame_01', {width: 0.55, x: -0.6, z: hd - 0.03, ry: Math.PI, on: 1.45});
  const door = new THREE.Mesh(new THREE.BoxGeometry(DOOR_F.w - 0.02, DOOR_F.y1 - 0.01, 0.045), woodM);
  door.position.set(-DOOR_F.x, DOOR_F.y1 / 2, hd - 0.04);
  door.castShadow = door.receiveShadow = true;
  G.add(door);
  // sconces: brass backplate + arm + fabric shade (emissive) + glow + point light
  const brass = new THREE.MeshStandardMaterial({color: 0xb08a4a, metalness: 1, roughness: 0.3});
  const shadeM = new THREE.MeshStandardMaterial({
    color: 0xf5e2c0,
    emissive: 0xffb866,
    emissiveIntensity: 1.2,
    roughness: 0.9,
    side: THREE.DoubleSide
  });
  const SCONCES = [];
  function sconce(pos, ry) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = ry;
    G.add(g);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 20), brass);
    plate.rotation.x = Math.PI / 2;
    g.add(plate);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), brass);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, 0, 0.08);
    g.add(arm);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.095, 0.13, 24, 1, true), shadeM);
    sh.position.set(0, 0.07, 0.16);
    g.add(sh);
    const gl = E.glow(g, 0, 0.07, 0.17, 0.26);
    gl.material.opacity = 0.3;
    const L = new THREE.PointLight(0xffb060, 0, 3.2, 2);
    L.position.set(0, 0.0, 0.45);
    g.add(L);
    SCONCES.push({g, light: L, glow: gl});
    return g;
  }
  sconce(V(-0.4, 1.75, -hd + 0.01), 0);
  sconce(V(hw - 0.01, 1.75, 0.6), -Math.PI / 2);
  sconce(V(0.5, 1.75, hd - 0.01), Math.PI);
  const lampL = new THREE.PointLight(0xffa850, 0, 3, 2);
  lampL.position.set(-1.75, sbTop + 0.35, -hd + 0.4);
  G.add(lampL);
  const lampGlow = E.glow(G, -1.75, sbTop + 0.32, -hd + 0.34, 0.22);

  // ---------- kitchen nook through the right-wall doorway (warm counter light)
  let KIT = null,
    kitL = null;
  if (kitchen) {
    KIT = new THREE.Group();
    KIT.position.set(hw, 0, DOOR_R.x);
    G.add(KIT); // doorway centre (right wall local x = world z)
    const kw = 2.2,
      kd = 2.6;
    const kf = new THREE.Mesh(new THREE.PlaneGeometry(kw, kd), E.PM('tile', 0xd8d2c4, {repeat: [6, 7]}));
    kf.rotation.x = -Math.PI / 2;
    kf.position.set(kw / 2, 0.001, 0);
    kf.receiveShadow = true;
    KIT.add(kf);
    const kwall = new THREE.MeshStandardMaterial({color: 0xe6dcc6, roughness: 0.9});
    for (const [w, x, z, ry] of [
      [kd, kw, 0, -Math.PI / 2],
      [kw, kw / 2, -kd / 2, 0],
      [kw, kw / 2, kd / 2, Math.PI]
    ]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), kwall);
      m.position.set(x, H / 2, z);
      m.rotation.y = ry;
      KIT.add(m);
    }
    const kc = new THREE.Mesh(new THREE.PlaneGeometry(kw, kd), ceilM);
    kc.rotation.x = Math.PI / 2;
    kc.position.set(kw / 2, H, 0);
    KIT.add(kc);
    const cab = new THREE.MeshStandardMaterial({color: 0x5f6f5a, roughness: 0.6}),
      top = E.PM('stone', 0xcfc8bb, {repeat: [2, 1]});
    const ctr = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.88, 2.2), cab);
    ctr.position.set(kw - 0.31, 0.44, 0);
    ctr.castShadow = ctr.receiveShadow = true;
    KIT.add(ctr);
    const ct = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 2.24), top);
    ct.position.set(kw - 0.33, 0.9, 0);
    ct.receiveShadow = true;
    KIT.add(ct);
    const up = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 2.2), cab);
    up.position.set(kw - 0.18, 1.85, 0);
    up.castShadow = true;
    KIT.add(up);
    for (let i = 0; i < 4; i++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.7, 0.5), new THREE.MeshStandardMaterial({color: 0x52604d, roughness: 0.5}));
      d.position.set(kw - 0.315 - 0.32, 0.45, -0.82 + i * 0.55);
      KIT.add(d);
    }
    await place('real/polyhaven/jug_01', {height: 0.2, x: hw + kw - 0.35, z: DOOR_R.x - 0.4, on: 0.92});
    kitL = new THREE.PointLight(0xffc27a, 0, 5, 1.6);
    kitL.position.set(kw / 2 + 0.3, H - 0.3, 0);
    KIT.add(kitL);
  }

  // ---------- light rig (approved test values for 'day'); sun/fog of the engine are off
  const key = new THREE.DirectionalLight('#ffd7a0', 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, {left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 0.5, far: 9});
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.01;
  key.shadow.radius = 6;
  key.target.position.copy(TC);
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#9fb8ff', 0.9);
  rim.position.set(X + 1.5, 1.6, Z - 2.5);
  rim.target.position.copy(TC);
  scene.add(rim, rim.target);
  const candleL = new THREE.PointLight('#ffb35c', 1.6, 2.5, 2);
  candleL.position.set(X - 0.04, TOP + 0.4, Z - 0.2); // at the candelabra's flames scene.add(candleL);
  E.hemi.color.set('#ffe9d0');
  E.hemi.groundColor.set('#3a2a1e');
  const pm = new THREE.PMREMGenerator(renderer);
  const ENV = {};
  const hl = new HDRLoader();
  await Promise.all(
    [...new Set(Object.values(REAL_MOODS).map(m => m.env[0]))].map(id =>
      hl
        .loadAsync('/assets/hdri/' + id + '.hdr')
        .then(t => {
          ENV[id] = pm.fromEquirectangular(t).texture;
          t.dispose();
        })
        .catch(() => {})
    )
  );
  let MOOD = REAL_MOODS.day,
    MOODNAME = 'day';
  function setMood(m = 'day') {
    const M = REAL_MOODS[m] || REAL_MOODS.day;
    MOOD = M;
    MOODNAME = m;
    key.color.set(M.key[0]);
    key.intensity = M.key[1];
    key.position.set(X + M.key[2][0], M.key[2][1], Z + M.key[2][2]);
    rim.color.set(M.rim[0]);
    rim.intensity = M.rim[1];
    E.hemi.intensity = M.hemi;
    candleL.intensity = M.candle;
    scene.environment = ENV[M.env[0]] || scene.environment;
    scene.environmentIntensity = M.env[1];
    renderer.toneMappingExposure = M.exp;
    for (const s of SCONCES) {
      s.light.intensity = M.prac * 0.6;
      s.glow.material.opacity = Math.min(0.5, 0.12 + M.prac * 0.12);
    }
    shadeM.emissiveIntensity = 0.5 + M.prac * 0.8;
    lampL.intensity = M.prac * 0.8;
    lampGlow.material.opacity = Math.min(0.5, 0.1 + M.prac * 0.15);
    if (kitL) kitL.intensity = 4 + M.prac * 2;
    skyM.map = skyTex[M.sky];
    skyM.color.setScalar(SKIES[M.sky][3]);
    for (const w of WINDOWS) w.halo.material.opacity = M.sky === 'day' ? 0.1 : M.sky === 'golden' ? 0.12 : 0.03;
    E.DOF.aperture = M.dof[0];
    E.DOF.maxblur = M.dof[1];
  }
  setMood(mood);
  // depth of field for the current camera (call after cam()): strength 1 ≈ a 50 mm f/2.8 look at table distance
  function lens(strength = 1, maxblur = null) {
    const fd = camera.position.distanceTo(E.camLook);
    E.DOF.aperture = ((strength * MOOD.dof[0]) / Math.max(0.12, fd)) * 0.9;
    E.DOF.maxblur = maxblur ?? MOOD.dof[1];
  }
  function flicker(T) {
    const f = 1 + 0.07 * Math.sin(T * 17.3) + 0.05 * Math.sin(T * 29.1 + 1.7) + 0.03 * Math.sin(T * 47.9);
    candleL.intensity = MOOD.candle * f;
    for (const t of FD.tapers) t.flicker(T);
    return f;
  }
  const twoD = (x, z) => V(X + x, TOP, Z + z); // table-local -> world point on the table top
  return {
    G,
    R,
    X,
    Z,
    W,
    D,
    H,
    top: TOP,
    TC,
    TL,
    TD,
    table,
    seats,
    food: FD,
    place,
    sit,
    setMood,
    lens,
    flicker,
    at: twoD,
    get mood() {
      return MOODNAME;
    },
    lights: {key, rim, hemi: E.hemi, candle: candleL, sconces: SCONCES, lamp: lampL, kitchen: kitL},
    windows: WINDOWS,
    kitchen: KIT,
    sideboard: SB,
    sbTop
  };
}
