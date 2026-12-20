// sets/xmas_living_room.js — Christmas living room (2026-12-19, for the December reels). Room at x (default 660), open toward +z.
//   const XR = await makeXmasLivingRoom(E, {mood: 'night', tree: 'big', morning: false, stockingNames: ['MOM', 'DAD', 'LILY']});
//   per shot: XR.light() (or XR.light({mood: 'day', fire: 0})); XR.sit(c, i) seats a character on the sofa.
// Layout (local): fireplace centre of the back wall (stockings + garland on the mantel, wreath above, nutcrackers on the hearth),
// tree in the back-left corner with presents under it, snowy window back-right with curtains, sofa against the right wall facing
// the tree/fireplace (-x), armchair front-left, rug + coffee table (cookies and milk) in the middle, string lights along the top of
// the back and left walls, a floor lamp in the back-right corner. Built on room.js / windowOn like living_room.js (whose TV,
// stairs and front door can't be turned off, so this set uses the same building blocks instead of wrapping it).
// Options: x, z, mood 'night'|'day' (default preset for light()), tree 'big'|'small', morning (torn paper, open boxes, bows on the
//   floor; fewer wrapped presents), stockingNames [..] (one stocking each, name tag on the cuff; default 4 untagged), fire (default true),
//   cookies (plate of cookies + milk on the coffee table, default true), lightsOn (string lights lit, default true),
//   ceiling (default true; one-sided plane at the wall tops).
// Handles: XR (room group), X, Z, W/D/H (room size), TREE, TREE_TOP (local y of the tree top), PRESENTS[], STOCKINGS[] (each a pivot
//   group at its hook; rotate .rotation.x to swing), TAGS[] (name-tag meshes, .userData.redraw(name)), FIREPLACE, MANTEL_Y,
//   FIRE (flame group; scale it / hide it), WREATH, WINDOW, SNOW_TEX, SOFA, ARMCHAIR, TABLE, COOKIES, MESS (morning group; [] items
//   in MESS.userData.items), BOWS[], OPEN_BOXES[] (each {g, lid}), LIGHTS[] (string-light runs),
//   SPOTS {tree, fire, window, sofa, armchair, table, center} local floor points, SEATS[] local sofa seat points (y = seat height),
//   seatW(i) world seat pos, sit(c, i) seat a character on the sofa (faces -x), sitChair(c), w(x,y,z) local->world,
//   PRESETS {night, day, fireOnly, morning} light specs, light({mood, fire, tree, lamp}) mood + 3 practicals for a frame, flicker(T).
import {room, windowOn} from './room.js';
import {textPanel} from './station.js';

export async function makeXmasLivingRoom(E, opts = {}) {
  const {THREE, mesh, box, rbox, M, PM, cv, hash, V, at, lw, lights, mood, hemi, sun} = E;
  const PI = Math.PI;
  const {
    x: X = 660,
    z: Z = 0,
    mood: MOOD = 'night',
    tree = 'big',
    morning = false,
    fire = true,
    cookies = true,
    lightsOn = true,
    ceiling = true
  } = opts;
  const names = Array.isArray(opts.stockingNames) && opts.stockingNames.length ? opts.stockingNames.slice(0, 6) : null;
  const W = 30,
    D = 24,
    H = 13,
    BZ = -D / 2 + 0.2; // inner face of the back wall
  const XR = room(E, X, {w: W, d: D, h: H, wall: 0xeadcc2, floorC: 0xb07a4a});
  XR.position.z = Z;
  const pf = {keepMaterials: true};
  if (ceiling) {
    // ceiling (no shadow) so high cameras never see sky over the walls; one-sided, so the set preview's outside cameras see in
    const c = mesh(new THREE.PlaneGeometry(W, D), M(0xf2e8d8, {roughness: 1}), XR, 0, H, 0, false);
    c.rotation.x = PI / 2;
    c.castShadow = false;
  }
  // bounding box of obj in room-local coords (matrices refreshed first: freshly added children have stale world matrices)
  const lbox = obj => {
    XR.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj);
    return b.applyMatrix4(XR.matrixWorld.clone().invert());
  };

  // ---- walls: green wainscot + chair rail + crown moulding (house style: dining_room damask/wainscot)
  {
    const wain = M(0x2f5240, {roughness: 0.8}),
      trim = M(0xf4efe4, {roughness: 0.6});
    const WH = 3.6;
    box(W - 0.4, WH, 0.15, wain, XR, 0, WH / 2, BZ + 0.08);
    for (const s of [-1, 1]) box(0.15, WH, D, wain, XR, s * (W / 2 - 0.28), WH / 2, 0);
    box(W - 0.4, 0.3, 0.3, trim, XR, 0, WH, BZ + 0.15);
    for (const s of [-1, 1]) box(0.3, 0.3, D, trim, XR, s * (W / 2 - 0.35), WH, 0);
    box(W, 0.5, 0.5, trim, XR, 0, H - 0.25, BZ + 0.2);
    for (const s of [-1, 1]) box(0.5, 0.5, D, trim, XR, s * (W / 2 - 0.4), H - 0.25, 0);
    // wainscot panels (raised rectangles) on the back wall
    const pan = M(0x355a47, {roughness: 0.75});
    for (let px = -W / 2 + 2; px < W / 2 - 1; px += 3.2) box(2.4, 2.2, 0.08, pan, XR, px + 0.4, 1.8, BZ + 0.2);
    // subtle wallpaper stripes above the rail (canvas texture on a thin panel over the plaster)
    const wp = cv(512, 512, (g, w, h) => {
      g.fillStyle = '#ecdcc0';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        g.fillStyle = 'rgba(160,60,50,.16)';
        g.fillRect(i * 64 + 4, 0, 10, h);
        g.fillStyle = 'rgba(60,110,80,.12)';
        g.fillRect(i * 64 + 30, 0, 4, h);
      }
    });
    wp.wrapS = wp.wrapT = THREE.RepeatWrapping;
    const wpM = s => {
      const t = wp.clone();
      t.needsUpdate = true;
      t.repeat.set(s / 6, 1);
      return new THREE.MeshStandardMaterial({map: t, roughness: 0.9});
    };
    const UH = H - 0.5 - WH;
    mesh(new THREE.PlaneGeometry(W - 0.4, UH), wpM(W), XR, 0, WH + UH / 2, BZ + 0.02, false);
    for (const s of [-1, 1]) {
      const p = mesh(new THREE.PlaneGeometry(D, UH), wpM(D), XR, s * (W / 2 - 0.22), WH + UH / 2, 0, false);
      p.rotation.y = -s * PI / 2;
    }
  }

  // ---- window with snow outside (back wall, right), curtains
  const snowTex = kind =>
    cv(512, 512, (g, w, h) => {
      const night = kind === 'night';
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, night ? '#0b1230' : '#7d97b6');
      gr.addColorStop(0.65, night ? '#24345e' : '#b9c8d8');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      // far snowy pines
      for (let i = 0; i < 9; i++) {
        const tx = i * 64 + hash(i) * 30,
          ty = 300 + hash(i + 9) * 30,
          th = 90 + hash(i + 3) * 70;
        g.fillStyle = night ? '#101a2c' : '#2f5a46';
        g.beginPath();
        g.moveTo(tx, ty - th);
        g.lineTo(tx - th * 0.32, ty + 10);
        g.lineTo(tx + th * 0.32, ty + 10);
        g.fill();
        g.fillStyle = night ? 'rgba(200,215,255,.55)' : 'rgba(255,255,255,.9)';
        g.beginPath();
        g.moveTo(tx, ty - th);
        g.lineTo(tx - th * 0.12, ty - th * 0.62);
        g.lineTo(tx + th * 0.12, ty - th * 0.62);
        g.fill();
      }
      // neighbour's house with a lit window (night) far right
      g.fillStyle = night ? '#1a2236' : '#8a6a5a';
      g.fillRect(360, 250, 110, 80);
      g.fillStyle = night ? '#dfe6f6' : '#ffffff';
      g.beginPath();
      g.moveTo(345, 255);
      g.lineTo(415, 200);
      g.lineTo(485, 255);
      g.fill();
      g.fillStyle = night ? '#e8b060' : '#6a88a8';
      g.fillRect(395, 280, 22, 20);
      g.fillRect(430, 280, 22, 20);
      // snow ground
      const sg = g.createLinearGradient(0, 320, 0, h);
      sg.addColorStop(0, night ? '#b8c6e8' : '#e8eef4');
      sg.addColorStop(1, night ? '#7d8fc0' : '#c4d0de');
      g.fillStyle = sg;
      g.beginPath();
      g.moveTo(0, 340);
      for (let i = 0; i <= 8; i++) g.quadraticCurveTo(i * 64 - 32, 320 + hash(i + 40) * 20, i * 64, 335 + hash(i + 50) * 12);
      g.lineTo(w, h);
      g.lineTo(0, h);
      g.fill();
      // falling flakes
      for (let i = 0; i < 160; i++) {
        const r = 1.2 + hash(i * 3.1) * 3.2;
        g.fillStyle = `rgba(255,255,255,${night ? 0.55 + hash(i) * 0.4 : 0.75})`;
        g.beginPath();
        g.arc(hash(i * 7.3) * w, hash(i * 2.9) * 360, r, 0, 7);
        g.fill();
      }
      // snow piled on the outside sill
      g.fillStyle = night ? '#d8e2f6' : '#ffffff';
      g.beginPath();
      g.moveTo(0, h);
      g.lineTo(0, h - 24);
      for (let i = 0; i <= 8; i++) g.quadraticCurveTo(i * 64 - 32, h - 40 - hash(i + 70) * 14, i * 64, h - 26);
      g.lineTo(w, h);
      g.fill();
    });
  const SNOW_TEX = {night: snowTex('night'), day: snowTex('day')};
  const WIN = {x: 9.6, y: 7.2, w: 5.4, h: 6};
  const WINDOW = windowOn(E, XR, WIN.x, WIN.y, BZ + 0.05, 0, WIN.w, WIN.h, SNOW_TEX[MOOD === 'day' ? 'day' : 'night']);
  const winPane = WINDOW.children[0];
  box(WIN.w + 1.2, 0.3, 0.9, 0xf4efe4, XR, WIN.x, WIN.y - WIN.h / 2 - 0.3, BZ + 0.45); // sill

  // ---- string lights helper: a sagging wire with small bulbs (bulbs are the only unlit-looking emissives; no sprites)
  const BULB_C = [0xe8433a, 0x2fa84f, 0xf2c21b, 0x2f6fe0, 0xff7a1a];
  const bulbMats = BULB_C.map(c => new THREE.MeshStandardMaterial({color: c, emissive: c, emissiveIntensity: lightsOn ? 1.6 : 0, roughness: 0.4}));
  const LIGHTS = [];

  const loads = [];
  // ---- fireplace (catalog) with fire, garland, stockings, wreath above
  const FIREPLACE = await at(XR, 'quaternius/house-interior/Fireplace', {width: 8.4}, 0, 0, BZ, 0);
  let fb = lbox(FIREPLACE);
  FIREPLACE.position.z += BZ - fb.min.z; // flush against the wall
  fb = lbox(FIREPLACE);
  const FD = fb.max.z - fb.min.z,
    FW = fb.max.x - fb.min.x;
  const MANTEL_Y = fb.max.y,
    MANTEL_Z = BZ + FD; // front edge of the mantel
  // hearth slab in brick red under the fireplace
  box(FW + 1.2, 0.18, 1.6, PM('plaster', 0x8a3a2a, {tint: 0x8a3a2a}), XR, 0, 0.17, MANTEL_Z + 0.5);

  // fire: catalog logs + hand-built flames (no flame model in the catalog or on Polyfork; their campfires are outdoor rings)
  // firebox opening of the Quaternius model (model units: x +-0.9, y 0.72..1.88, back z -0.36 of -0.49..0.67), scaled
  const FS = FW / 3.25,
    OPEN = {w: 1.8 * FS, y0: 0.72 * FS, y1: 1.88 * FS, back: BZ + 0.13 * FS, front: BZ + 0.74 * FS};
  {
    const soot = M(0x1a1410, {roughness: 1});
    box(OPEN.w - 0.05, OPEN.y1 - OPEN.y0, 0.05, soot, XR, 0, (OPEN.y0 + OPEN.y1) / 2, OPEN.back + 0.04);
    box(OPEN.w - 0.05, 0.04, OPEN.front - OPEN.back - 0.1, soot, XR, 0, OPEN.y0 + 0.02, (OPEN.back + OPEN.front) / 2 - 0.05);
  }
  const FIRE = new THREE.Group();
  FIRE.position.set(0, OPEN.y0 + 0.04, (OPEN.back + OPEN.front) / 2 - 0.1);
  XR.add(FIRE);
  loads.push(at(FIRE, 'kenney/nature-kit/campfire_logs', {width: 2.4}, 0, 0, 0));
  {
    const fm = [0xff5a1a, 0xff9a2a, 0xffd060].map(
      c => new THREE.MeshStandardMaterial({color: c, emissive: c, emissiveIntensity: 1.4, roughness: 1, transparent: true, opacity: 0.92})
    );
    const flames = new THREE.Group();
    FIRE.add(flames);
    [
      [0, 1.5, 0.5, 0],
      [-0.55, 1.1, 0.38, 0],
      [0.55, 1.15, 0.38, 0],
      [-0.2, 0.9, 0.3, 1],
      [0.25, 1.0, 0.3, 1],
      [0, 0.7, 0.22, 2]
    ].forEach(([fx, fh, fr, k], i) => {
      const f = mesh(new THREE.ConeGeometry(fr, fh, 7), fm[k], flames, fx, 0.35 + fh / 2, k * 0.08, false);
      f.userData.base = fh;
      f.userData.ph = i * 1.7;
    });
    FIRE.userData.flames = flames;
    E.handmade(flames, 'fireplace flames');
    if (!fire) FIRE.visible = false;
  }
  function flicker(T) {
    const fl = FIRE.userData.flames;
    if (!fl) return;
    fl.children.forEach(f => {
      f.scale.y = 0.85 + 0.25 * Math.sin(T * 9 + f.userData.ph) * Math.sin(T * 5.3 + f.userData.ph * 2);
      f.rotation.z = 0.08 * Math.sin(T * 7 + f.userData.ph);
    });
  }

  // garland along the mantel (Polyfork), wreath above, candles + nutcrackers
  const GARLAND = await at(XR, 'polyfork/porch-rail-garland-run-e2ba7e', {width: FW + 0.6, ...pf}, 0, MANTEL_Y - 0.9, MANTEL_Z - 0.05);
  const WREATH = await at(XR, 'kenney/holiday-kit/wreath-decorated', {height: 3.4}, 0, MANTEL_Y + 2.2, BZ + 0.05);
  loads.push(
    at(XR, 'kenney/holiday-kit/nutcracker', {height: 2.6}, -FW / 2 - 0.9, 0.26, MANTEL_Z + 0.2),
    at(XR, 'kenney/holiday-kit/nutcracker', {height: 2.6}, FW / 2 + 0.9, 0.26, MANTEL_Z + 0.2),
    at(XR, 'kenney/holiday-kit/candy-cane-red', {height: 1.1}, -FW / 2 + 0.7, MANTEL_Y, BZ + FD * 0.5),
    at(XR, 'kenney/holiday-kit/candy-cane-green', {height: 1.1}, FW / 2 - 0.7, MANTEL_Y, BZ + FD * 0.5),
    at(XR, 'kenney/holiday-kit/snowman-hat', {height: 1.2}, -FW / 2 + 1.7, MANTEL_Y, BZ + FD * 0.5),
    at(XR, 'kenney/holiday-kit/gingerbread-man', {height: 0.9}, FW / 2 - 1.7, MANTEL_Y, BZ + FD * 0.5)
  );

  // stockings: Kenney socks (one model each so every stocking is its own handle), hung from little brass hooks
  const STOCKINGS = [],
    TAGS = [];
  {
    const n = names ? names.length : 4;
    const kinds = ['sock-red-cane', 'sock-green', 'sock-red', 'sock-green-cane'];
    const span = Math.min(FW - 1.2, n * 1.6);
    const hook = M(0xd8b048, {metalness: 0.8, roughness: 0.3});
    for (let i = 0; i < n; i++) {
      const sx = n === 1 ? 0 : -span / 2 + (span * i) / (n - 1);
      const P = new THREE.Group();
      P.position.set(sx, MANTEL_Y - 0.35, MANTEL_Z + 0.25);
      XR.add(P);
      box(0.12, 0.35, 0.35, hook, P, 0, 0.1, -0.1);
      const sock = await at(P, 'kenney/holiday-kit/' + kinds[i % 4], {height: 2.3}, 0, 0, 0.05);
      sock.position.y -= lbox(sock).max.y - P.position.y; // hang from the hook
      if (names) {
        const tag = textPanel(E, P, names[i], {w: 1.3, h: 0.44, x: 0, y: -0.3, z: 0.62, bg: '#f7f1e3', fg: '#a3201c', font: 'bold 150px Georgia', border: '#c9a24a', px: 512});
        tag.material = new THREE.MeshStandardMaterial({map: tag.material.map, roughness: 0.8});
        TAGS.push(tag);
      }
      STOCKINGS.push(P);
    }
  }

  // ---- tree (back-left corner): big = Polyfork village tree (flocked, baubles, star), small = Kenney decorated tree
  const TP = {x: -9.6, z: -6.8};
  const big = tree !== 'small';
  const TREE = big
    ? await at(XR, 'polyfork/village-christmas-tree-54277a', {height: 11.2, ...pf}, TP.x, 0.08, TP.z, 0.4)
    : await at(XR, 'kenney/holiday-kit/tree-decorated', {height: 6.8}, TP.x, 0.08, TP.z, 0.4);
  const tb = lbox(TREE),
    TREE_TOP = tb.max.y,
    TR = Math.max(tb.max.x - tb.min.x, tb.max.z - tb.min.z) / 2;
  // tree skirt (hand-built: no tree skirt in the catalog or on Polyfork)
  {
    const sk = new THREE.Group();
    sk.position.set(TP.x, 0.1, TP.z);
    XR.add(sk);
    mesh(new THREE.CylinderGeometry(TR * 0.95, TR * 1.0, 0.08, 28), M(0xa8231e, {roughness: 0.9}), sk, 0, 0.04, 0);
    mesh(new THREE.TorusGeometry(TR * 0.98, 0.12, 6, 32), M(0xf4f2ec, {roughness: 1}), sk, 0, 0.08, 0).rotation.x = PI / 2;
    E.handmade(sk, 'tree skirt');
  }

  // ---- presents: Kenney boxes in a ring under the tree + the Polyfork pile in front
  const PRESENTS = [];
  {
    const kinds = ['present-a-cube', 'present-b-rectangle', 'present-a-round', 'present-b-cube', 'present-a-rectangle', 'present-b-round'];
    const N = morning ? 4 : 9;
    for (let i = 0; i < N; i++) {
      const a = -0.6 + (i / N) * 2.6 + hash(i + 3) * 0.2; // front arc (toward the room, +x +z)
      const r = TR * (0.55 + hash(i) * 0.35);
      const hgt = 1.0 + hash(i + 11) * 0.9;
      PRESENTS.push(
        at(XR, 'kenney/holiday-kit/' + kinds[i % kinds.length], {height: hgt}, TP.x + Math.cos(a) * r, 0.18, TP.z + Math.sin(a) * r, hash(i + 5) * PI)
      );
    }
    if (!morning) PRESENTS.push(at(XR, 'polyfork/wrapped-present-pile-b2ddd9', {width: 3, ...pf}, TP.x + 2.6, 0.08, TP.z + 3.4, -0.5));
  }
  const PRES = await Promise.all(PRESENTS);

  // ---- string lights: Polyfork roofline run along the top of the back + left walls (and over the window)
  {
    const runs = [];
    for (const cx of [-10.5, -3.5, 3.5, 10.5]) runs.push([cx, H - 1.0, BZ + 0.25, 0]);
    for (const cz of [-7.5, -0.5, 6.5]) runs.push([-W / 2 + 0.45, H - 1.0, cz, PI / 2]);
    for (const cz of [-7.5, -0.5, 6.5]) runs.push([W / 2 - 0.45, H - 1.0, cz, -PI / 2]);
    for (const [rx, ry, rz, rr] of runs) LIGHTS.push(await at(XR, 'polyfork/roofline-string-light-run-fa1160', {width: 7, ...pf}, rx, ry, rz, rr));
    if (!lightsOn)
      for (const L of LIGHTS)
        L.traverse(o => {
          if (o.isMesh && o.material && o.material.emissive) (o.material = o.material.clone()), (o.material.emissiveIntensity = 0);
        });
  }

  // curtains each side of the window
  loads.push(
    at(XR, 'quaternius/house-interior/Curtains_Single', {height: 8.2, colors: {Couch_Blue: 0x8a1e1e}}, WIN.x - WIN.w / 2 - 0.9, WIN.y - 3.7, BZ + 0.35),
    at(XR, 'quaternius/house-interior/Curtains_Single', {height: 8.2, colors: {Couch_Blue: 0x8a1e1e}}, WIN.x + WIN.w / 2 + 0.9, WIN.y - 3.7, BZ + 0.35)
  );
  // a wreath on the window too (Polyfork evergreen)
  loads.push(at(XR, 'polyfork/evergreen-door-wreath-b126aa', {height: 1.8, ...pf}, WIN.x, WIN.y + WIN.h / 2 - 1.3, BZ + 0.3));

  // ---- furniture: sofa on the right wall facing -x, armchair front-left, rug, coffee table, floor lamp, side table
  const SOFA = await at(XR, 'quaternius/house-interior/Couch_Large1', {width: 9.5}, W / 2 - 2.3, 0.08, 1.2, -PI / 2);
  const sofb = lbox(SOFA);
  const ARMCHAIR = await at(XR, 'quaternius/house-interior/Couch_Small1', {width: 4.6, colors: {Couch_Blue: 0x2f5a40, Black: 0x3a2618}}, -9.5, 0.08, 5.5, PI * 0.72);
  const RUG = await at(XR, 'quaternius/house-interior/Carpet_2', {width: 13}, 1, 0.1, 2.2, PI / 2);
  const TABLE = await at(XR, 'kenney/furniture-kit/tableCoffee', {width: 6}, 4.2, 0.1, 1.6, PI / 2);
  const TABLE_Y = lbox(TABLE).max.y;
  loads.push(
    at(XR, 'kenney/furniture-kit/lampRoundFloor', {height: 7.5}, W / 2 - 1.6, 0.08, -8.6),
    at(XR, 'kenney/furniture-kit/sideTable', {height: 2.4}, -12.8, 0.08, 1.8)
  );
  let COOKIES = null;
  if (cookies) {
    COOKIES = new THREE.Group();
    COOKIES.position.set(4.2, TABLE_Y, 0.6);
    XR.add(COOKIES);
    mesh(new THREE.CylinderGeometry(1.0, 0.85, 0.1, 24), M(0xf4f2ec, {roughness: 0.4}), COOKIES, 0, 0.05, 0);
    for (let i = 0; i < 5; i++)
      loads.push(
        at(COOKIES, 'oga/tiny-treats-baked-goods/cookie', {width: 0.55}, Math.cos(i * 1.3) * 0.45 * (i ? 1 : 0), 0.1 + (i % 2) * 0.05, Math.sin(i * 1.3) * 0.45 * (i ? 1 : 0), i)
      );
    // glass of milk (hand-built: the catalog has a jug, no glass of milk)
    const milk = new THREE.Group();
    milk.position.set(1.4, 0, -0.6);
    COOKIES.add(milk);
    mesh(new THREE.CylinderGeometry(0.34, 0.3, 1.0, 18), new THREE.MeshStandardMaterial({color: 0xdfe8ee, roughness: 0.1, transparent: true, opacity: 0.45}), milk, 0, 0.5, 0);
    mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.82, 18), M(0xfbfaf4, {roughness: 0.5}), milk, 0, 0.43, 0);
    E.handmade(milk, 'glass of milk');
  }
  loads.push(at(XR, 'kenney/holiday-kit/train-locomotive', {width: 1.6}, -1.5, 0.12, 5.5, 0.6));

  // ---- Christmas-morning mess: torn paper, open boxes, bows (hand-built: no wrapping paper / bow / open box in catalog or Polyfork)
  const MESS = new THREE.Group();
  XR.add(MESS);
  MESS.visible = !!morning;
  const BOWS = [],
    OPEN_BOXES = [];
  const papers = [
    ['#b8261c', '#f4f0e6', 'stripe'],
    ['#1f6a3a', '#e8c04a', 'dots'],
    ['#f4f0e6', '#b8261c', 'dots'],
    ['#2a4a9a', '#ffffff', 'flakes'],
    ['#c9a24a', '#8a1a14', 'stripe']
  ].map(([bg, ink, k]) =>
    cv(128, 128, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = ink;
      if (k === 'stripe')
        for (let i = -4; i < 8; i++) {
          g.save();
          g.translate(i * 24, 0);
          g.rotate(0.6);
          g.fillRect(0, -20, 8, 200);
          g.restore();
        }
      else if (k === 'dots')
        for (let y = 8; y < h; y += 22) for (let x = ((y / 22) % 2) * 11 + 6; x < w; x += 22) (g.beginPath(), g.arc(x, y, 4, 0, 7), g.fill());
      else
        for (let i = 0; i < 14; i++) {
          const fx = hash(i) * w,
            fy = hash(i + 5) * h;
          g.fillRect(fx - 6, fy - 1, 12, 2);
          g.fillRect(fx - 1, fy - 6, 2, 12);
        }
    })
  );
  const paperM = papers.map(t => new THREE.MeshStandardMaterial({map: t, roughness: 0.75, side: THREE.DoubleSide}));
  const crumple = (r, seed) => {
    const geo = new THREE.IcosahedronGeometry(r, 1),
      p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 0.7 + hash(seed + i * 1.37) * 0.55;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const sheet = (w, d, seed) => {
    const geo = new THREE.PlaneGeometry(w, d, 4, 4),
      p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, (hash(seed + i) - 0.5) * 0.35);
    geo.computeVertexNormals();
    return geo;
  };
  const makeBow = (col, s = 1) => {
    const b = new THREE.Group(),
      m = M(col, {roughness: 0.45});
    for (const sx of [-1, 1]) {
      const l = mesh(new THREE.TorusGeometry(0.28 * s, 0.09 * s, 6, 14), m, b, sx * 0.26 * s, 0.12 * s, 0);
      l.scale.set(1, 0.6, 1);
      l.rotation.y = sx * 0.5;
    }
    mesh(new THREE.SphereGeometry(0.13 * s, 10, 8), m, b, 0, 0.12 * s, 0);
    for (const sx of [-1, 1]) {
      const t = box(0.12 * s, 0.03, 0.5 * s, m, b, sx * 0.14 * s, 0.03, 0.22 * s);
      t.rotation.y = sx * 0.4;
    }
    return b;
  };
  const openBox = (w, h, d, col, lidCol, tissue) => {
    const g = new THREE.Group(),
      bm = M(col, {roughness: 0.7});
    const t = 0.06;
    box(w, t, d, bm, g, 0, t / 2, 0);
    box(w, h, t, bm, g, 0, h / 2, -d / 2 + t / 2);
    box(w, h, t, bm, g, 0, h / 2, d / 2 - t / 2);
    box(t, h, d, bm, g, -w / 2 + t / 2, h / 2, 0);
    box(t, h, d, bm, g, w / 2 - t / 2, h / 2, 0);
    if (tissue) {
      const ts = mesh(sheet(w * 1.1, d * 1.1, w * 13), new THREE.MeshStandardMaterial({color: 0xf6f2ff, roughness: 0.9, side: THREE.DoubleSide}), g, 0, h * 0.85, 0);
      ts.rotation.x = -PI / 2;
    }
    const lid = new THREE.Group();
    g.add(lid);
    const lm = M(lidCol, {roughness: 0.7});
    box(w + 0.1, 0.06, d + 0.1, lm, lid, 0, 0.3, 0);
    box(w + 0.1, 0.3, 0.06, lm, lid, 0, 0.15, d / 2 + 0.05);
    box(w + 0.1, 0.3, 0.06, lm, lid, 0, 0.15, -d / 2 - 0.05);
    box(0.06, 0.3, d + 0.1, lm, lid, w / 2 + 0.05, 0.15, 0);
    box(0.06, 0.3, d + 0.1, lm, lid, -w / 2 - 0.05, 0.15, 0);
    lid.rotation.x = PI; // upside down beside the box
    return {g, lid};
  };
  {
    const items = [];
    // torn sheets flat on the floor + crumpled balls, scattered from the tree toward the sofa
    for (let i = 0; i < 16; i++) {
      const px = -7 + hash(i * 3.3) * 14,
        pz = -4 + hash(i * 5.1) * 10;
      const s = mesh(sheet(1.2 + hash(i) * 1.4, 0.9 + hash(i + 1) * 1.2, i * 7), paperM[i % 5], MESS, px, 0.2, pz);
      s.rotation.set(-PI / 2 + (hash(i + 2) - 0.5) * 0.3, 0, hash(i + 4) * PI);
      items.push(s);
    }
    for (let i = 0; i < 12; i++) {
      const r = 0.3 + hash(i + 20) * 0.3;
      const c = mesh(crumple(r, i * 11), paperM[(i + 2) % 5], MESS, -8 + hash(i * 2.7 + 1) * 15, 0.12 + r * 0.6, -4.5 + hash(i * 4.3 + 2) * 10.5);
      c.rotation.set(hash(i) * 3, hash(i + 1) * 3, 0);
      items.push(c);
    }
    const ob = [
      [2.0, 1.0, 1.6, 0xb8261c, 0xb8261c, true, -4.8, 2.4, 0.5],
      [1.4, 0.9, 1.4, 0x1f6a3a, 0x1f6a3a, true, -2.0, -1.2, -0.3],
      [2.6, 0.6, 1.2, 0xf4f0e6, 0xc9a24a, false, 1.4, 4.5, 0.9]
    ];
    for (const [w, h, d, c, lc, tis, ox, oz, ry] of ob) {
      const B = openBox(w, h, d, c, lc, tis);
      B.g.position.set(ox, 0.1, oz);
      B.g.rotation.y = ry;
      B.lid.position.set(w * 0.9 + 0.4, 0, 0.3);
      B.lid.rotation.y = 0.4;
      MESS.add(B.g);
      OPEN_BOXES.push(B);
    }
    const bowC = [0xd82a22, 0xe8c04a, 0x2f8a4a, 0xd82a22, 0x2f6fe0, 0xf4f0e6];
    for (let i = 0; i < 6; i++) {
      const b = makeBow(bowC[i], 0.9 + hash(i + 30) * 0.4);
      b.position.set(-6.5 + hash(i * 6.1 + 3) * 13, 0.12, -3 + hash(i * 3.7 + 9) * 9);
      b.rotation.y = hash(i + 40) * PI * 2;
      MESS.add(b);
      BOWS.push(b);
    }
    MESS.userData.items = items;
    E.handmade(items[0], 'torn wrapping paper');
    E.handmade(items[18], 'crumpled wrapping paper');
    E.handmade(OPEN_BOXES[0].g, 'open gift box + lid');
    E.handmade(BOWS[0], 'gift bow');
  }

  await Promise.all(loads);

  // ---- seats, spots, lights
  const seatX = sofb.min.x + (sofb.max.x - sofb.min.x) * 0.55;
  const SEAT_Y = 2.05;
  const SEATS = [-2.4, 0, 2.4].map(dz => V(seatX, SEAT_Y, 1.2 + dz));
  const SPOTS = {
    tree: V(TP.x + TR + 1.6, 0, TP.z + TR + 1.2),
    fire: V(0, 0, MANTEL_Z + 3.2),
    window: V(WIN.x, 0, BZ + 3),
    sofa: V(seatX - 3, 0, 1.2),
    armchair: V(-9.5, 0, 5.5),
    table: V(4.2, 0, 4.5),
    center: V(0, 0, 3)
  };
  const w = (x, y, z) => lw(XR, x, y, z);
  const seatW = (i = 1) => w(SEATS[i].x, SEATS[i].y, SEATS[i].z);
  const sit = (c, i = 1) => E.seat(c, seatW(i), -PI / 2);
  const sitChair = c => {
    const p = w(-9.2, SEAT_Y - 0.2, 5.2);
    E.seat(c, p, PI * 0.72);
  };
  const PRESETS = {
    night: {mood: 'night', fire: 1, tree: 1, lamp: 1},
    fireOnly: {mood: 'night', fire: 1.2, tree: 0.5, lamp: 0},
    day: {mood: 'day', fire: 0.6, tree: 0.6, lamp: 0},
    morning: {mood: 'day', fire: 0.4, tree: 0.8, lamp: 0}
  };
  function light(o = {}) {
    const P = {...PRESETS[o.mood === 'day' || (!o.mood && MOOD === 'day') ? 'day' : 'night'], ...o};
    const day = P.mood === 'day';
    winPane.material.map = SNOW_TEX[day ? 'day' : 'night'];
    if (day) {
      mood('indoorday');
      hemi.intensity = 0.85;
      hemi.color.setHex(0xf2ecf4);
      sun.intensity = 1.1;
      sun.color.setHex(0xf0f4ff);
    } else {
      mood('inside');
      hemi.intensity = 0.5;
      hemi.color.setHex(0xa89070);
      hemi.groundColor.setHex(0x2a1c14);
      sun.intensity = 0.18;
    }
    lights(
      {p: w(0, OPEN.y0 + 1.2, OPEN.front + 1.2), i: 16 * P.fire, c: 0xff8a3a, d: 18},
      {p: w(TP.x + 2, 5.5, TP.z + 2.5), i: 9 * P.tree, c: 0xffc27a, d: 14},
      day ? {p: w(WIN.x, WIN.y, BZ + 3), i: 10, c: 0xe6eeff, d: 22} : {p: w(W / 2 - 1.6, 6.5, -8.2), i: 12 * P.lamp, c: 0xffb868, d: 20}
    );
  }
  function night() {
    light({mood: 'night'});
  }
  function day() {
    light({mood: 'day'});
  }
  return {
    XR, X, Z, W, D, H,
    TREE, TREE_TOP, PRESENTS: PRES, STOCKINGS, TAGS, FIREPLACE, MANTEL_Y, MANTEL_Z, FIRE, GARLAND, WREATH,
    WINDOW, SNOW_TEX, SOFA, ARMCHAIR, RUG, TABLE, COOKIES, MESS, BOWS, OPEN_BOXES, LIGHTS,
    SPOTS, SEATS, seatW, sit, sitChair, w, PRESETS, light, night, day, flicker
  };
}
