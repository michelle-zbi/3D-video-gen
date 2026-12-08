// sets/dining_room.js — Thanksgiving dining room (harvested from reels/thankful/scene.html, 2026-11-25; thankful keeps its own copy).
//   const DR = await makeDiningRoom(E, {x: 0, z: 0, perSide: 5, food: true, mood: 'day'});
// A long table along z (cloth, leaf runner, skirts), chairs (perSide a side + both heads), a place setting per seat
// (plate, fork, knife, glass, optional place card), centre food (turkey on a platter, pies, pumpkins, corn, bread, salad,
// mashed potatoes, gravy boat + spoon, candles), chandelier, damask wallpaper + wainscot, back wall with two windows
// (curtains; painted day/night view behind them, or 'none' to see a real exterior), sideboard, plants, wreath, photos,
// banner and a wall sampler with your own text. Room is open toward +z (put the camera at z > table end, or inside).
// Options: x, z (room centre), perSide (seats per long side, 3 apart), tableLength (default perSide*3+.4), roomDepth,
//   food (false = bare table: plates only), cards (array of names or false), mood 'night'|'day' (initial light preset
//   for light()), view 'night'|'day'|'none', sampler [[text, color, size], ...] lines | false, banner true|false|'TEXT!'.
// Handles: DR (room group), TAB, TW, TL, TY, RW, RD, RH, SEATS[{x,z,ry}] (local), SEATY, CHAIRS[], CHAIR0[], PLATES[], FORKS[],
//   FORK0[], KNIVES[], GLASSES[], CARDS[], TURKEY, PLATTER (empty, transient), GRAVY, GRAVY_SURF (the gravy disc), SPOON, MASH,
//   PIES[], FOOD[] (all loose centre dishes: pies, pumpkins, corn, bread, salad, carrot), CANDLES_GL[], CHAND, CHG[], SKIRT{L,R,F,B} (pivots; rotate .x to lift), SAMPLER, BANNER, WINDOWS[], VIEW_M
//   dw(x,y,z) local->world, seatW(i) seat world pos, sitAt(c, i, dy) seat a character (arms on the table), chand(i) light spec,
//   light({cold, day, i}) mood + chandelier preset for a frame, patternTex(kind, col, ink) (plaid/stripe/knit/leaves/dots).
export async function makeDiningRoom(E, opts = {}) {
  const {THREE, scene, mesh, box, rbox, M, cv, hash, V, at, lw, glow, mood, hemi, sun} = E;
  const PI = Math.PI;
  const {x: X = 0, z: Z = 0, perSide = 9, food = true, cards = false, view = 'night', banner = true, mood: MOOD = 'night'} = opts;
  const TW = 5.8,
    TY = 3.2,
    TL = opts.tableLength ?? perSide * 3 + 0.4;
  const RW = 28,
    RH = 12,
    RD = opts.roomDepth ?? Math.max(30, TL + 9);
  const tiled = (t, rx, ry) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    return t;
  };
  const patternTex = (kind, col, ink = 'rgba(255,255,255,.7)') => {
    const c = new THREE.Color(col),
      base = `rgb(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0})`;
    return cv(256, 256, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      if (kind === 'plaid')
        for (let i = 0; i < 8; i++) {
          g.fillStyle = 'rgba(0,0,0,.25)';
          g.fillRect(i * 32, 0, 12, h);
          g.fillRect(0, i * 32, w, 12);
          g.fillStyle = 'rgba(255,230,190,.22)';
          g.fillRect(i * 32 + 20, 0, 3, h);
          g.fillRect(0, i * 32 + 20, w, 3);
        }
      else if (kind === 'stripe')
        for (let i = 0; i < 8; i++) {
          g.fillStyle = ink;
          g.fillRect(0, i * 32, w, 13);
        }
      else if (kind === 'knit') {
        for (let y = 0; y < h; y += 16)
          for (let x = 0; x < w; x += 16) {
            g.fillStyle = 'rgba(0,0,0,.14)';
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x + 8, y + 14);
            g.lineTo(x + 16, y);
            g.lineTo(x + 8, y + 6);
            g.fill();
          }
        for (let i = 0; i < 4; i++) {
          g.fillStyle = ink;
          g.fillRect(0, 40 + i * 60, w, 14);
        }
      } else if (kind === 'leaves') {
        for (let i = 0; i < 26; i++) {
          g.save();
          g.translate((i * 97) % 256, (i * 61) % 256);
          g.rotate(i);
          g.fillStyle = ['#d8642a', '#e8a030', '#a83a22', '#c8862a'][i % 4];
          g.beginPath();
          g.ellipse(0, 0, 14, 7, 0, 0, 7);
          g.fill();
          g.restore();
        }
      } else if (kind === 'dots') {
        g.fillStyle = ink;
        for (let y = 0; y < h; y += 32)
          for (let x = ((y / 32) % 2) * 16; x < w; x += 32) {
            g.beginPath();
            g.arc(x, y, 6, 0, 7);
            g.fill();
          }
      }
    });
  };
  const wpDamask = cv(512, 512, (g, w, h) => {
    g.fillStyle = '#6a3a2a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,200,140,.09)';
    for (let i = 0; i < 8; i++) g.fillRect(i * 64 + 26, 0, 10, h);
    for (let y = 0; y < h; y += 128)
      for (let x = ((y / 128) % 2) * 32; x < w; x += 64) {
        g.fillStyle = 'rgba(240,190,120,.14)';
        g.beginPath();
        g.ellipse(x + 16, y + 64, 12, 26, 0, 0, 7);
        g.fill();
        g.beginPath();
        g.arc(x + 16, y + 30, 8, 0, 7);
        g.fill();
      }
  });
  const boardTex = cv(1024, 1024, (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      const b = 95 + hash(i) * 40;
      g.fillStyle = `rgb(${b + 40},${b - 2},${b - 45})`;
      g.fillRect(i * 64, 0, 64, h);
      for (let k = 0; k < 30; k++) {
        g.fillStyle = `rgba(60,30,10,${0.06 + hash(i * 30 + k) * 0.08})`;
        g.fillRect(i * 64 + hash(k + i) * 60, hash(k * 3 + i) * h, 2 + hash(k) * 3, 40 + hash(k + 9) * 200);
      }
      g.fillStyle = 'rgba(20,8,0,.85)';
      g.fillRect(i * 64, 0, 4, h);
      const cy = hash(i + 50) * h;
      g.fillRect(i * 64, cy, 64, 3);
      g.fillStyle = 'rgba(30,20,10,.6)';
      g.beginPath();
      g.arc(i * 64 + 14, cy + 20, 3, 0, 7);
      g.arc(i * 64 + 50, cy + 20, 3, 0, 7);
      g.fill();
    }
  });
  const viewTex = kind =>
    cv(512, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      if (kind === 'day') {
        gr.addColorStop(0, '#7ab8f0');
        gr.addColorStop(0.62, '#d8ecff');
        gr.addColorStop(1, '#a8c890');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,.85)';
        for (const [cx, cy, r] of [
          [110, 90, 40],
          [150, 80, 50],
          [200, 95, 36],
          [360, 140, 34],
          [400, 128, 44]
        ]) {
          g.beginPath();
          g.arc(cx, cy, r, 0, 7);
          g.fill();
        }
        for (let i = 0; i < 7; i++) {
          g.fillStyle = ['#c8642a', '#e09a30', '#b04a22', '#d8862a'][i % 4];
          g.beginPath();
          g.arc(30 + i * 78, 330 - (i % 2) * 20, 52, 0, 7);
          g.fill();
          g.fillStyle = '#5a3a22';
          g.fillRect(24 + i * 78, 360 - (i % 2) * 20, 12, 60);
        }
        g.fillStyle = '#6a9a4a';
        g.fillRect(0, 410, w, h - 410);
        g.fillStyle = '#e8e0d0';
        g.fillRect(300, 250, 150, 120);
        g.fillStyle = '#8a3a2a';
        g.beginPath();
        g.moveTo(290, 252);
        g.lineTo(375, 190);
        g.lineTo(460, 252);
        g.fill();
        g.fillStyle = '#6a8ab8';
        g.fillRect(330, 280, 34, 34);
        g.fillRect(390, 280, 34, 34);
      } else {
        gr.addColorStop(0, '#060a1c');
        gr.addColorStop(1, '#1a2444');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,240,200,.8)';
        for (let i = 0; i < 30; i++) {
          g.fillRect(hash(i) * w, hash(i + 7) * h * 0.6, 2, 2);
        }
      }
    });

  // ---------- room shell
  const DR = E.group(scene, X, 0, Z);
  const wpM = new THREE.MeshStandardMaterial({map: tiled(wpDamask, 4, 1.6), roughness: 0.9});
  const wainM = M(0x4a2a1a, {roughness: 0.55});
  {
    const fl = mesh(
      new THREE.PlaneGeometry(RW, RD),
      new THREE.MeshStandardMaterial({map: tiled(boardTex, 2.2, RD / 13), roughness: 0.6, color: 0xd8b890}),
      DR,
      0,
      0.1,
      0,
      false
    );
    fl.rotation.x = -PI / 2;
    const ce = mesh(new THREE.PlaneGeometry(RW, RD), M(0xd8c8b0, {roughness: 0.95}), DR, 0, RH, 0, false);
    ce.rotation.x = PI / 2;
    for (const [x, z, w, ry] of [
      [-RW / 2, 0, RD, PI / 2],
      [RW / 2, 0, RD, -PI / 2],
      [0, RD / 2, RW, PI]
    ]) {
      const p = mesh(new THREE.PlaneGeometry(w, RH), wpM, DR, x * 0.995, RH / 2, z * 0.995, false);
      p.rotation.y = ry;
      const wn = mesh(new THREE.BoxGeometry(w, 3.2, 0.25), wainM, DR, x * 0.99, 1.6, z * 0.99, false);
      wn.rotation.y = ry;
      const rail = mesh(new THREE.BoxGeometry(w, 0.25, 0.4), M(0x6a3a22), DR, x * 0.985, 3.25, z * 0.985, false);
      rail.rotation.y = ry;
    }
    for (const s of [-1, 1]) box(0.5, RH, RD, M(0x3a2a22), DR, s * (RW / 2 + 0.3), RH / 2, 0);
    box(RW, RH, 0.5, M(0x3a2a22), DR, 0, RH / 2, RD / 2 + 0.3);
    const bw = (w, h, x, y) => mesh(new THREE.BoxGeometry(w, h, 0.5), wpM, DR, x, y, -RD / 2, false);
    bw(RW, 3.6, 0, 1.8);
    bw(RW, RH - 9.4, 0, (9.4 + RH) / 2);
    bw(4.7, 5.8, -RW / 2 + 2.35, 6.5);
    bw(7.4, 5.8, 0, 6.5);
    bw(4.7, 5.8, RW / 2 - 2.35, 6.5);
    const fm = M(0xf0e8da, {roughness: 0.5});
    for (const x of [-6.5, 6.5])
      for (const [w, h, dx, dy] of [
        [6.2, 0.35, 0, 2.9],
        [6.2, 0.5, 0, -2.95],
        [0.35, 6, 2.95, 0],
        [0.35, 6, -2.95, 0],
        [0.15, 5.8, 0, 0],
        [5.6, 0.15, 0, 0]
      ])
        box(w, h, 0.35, fm, DR, x + dx, 6.5 + dy, -RD / 2 + 0.2);
    box(RW, 0.3, 0.3, 0xf4ece0, DR, 0, RH - 0.15, -RD / 2 + 0.3);
  }
  const WINDOWS = [],
    VIEW_M =
      view === 'none'
        ? null
        : new THREE.MeshBasicMaterial({map: viewTex(view), toneMapped: false, color: view === 'day' ? 0xffffff : 0xb0b0c0});
  if (VIEW_M)
    for (const x of [-6.5, 6.5]) {
      const p = mesh(new THREE.PlaneGeometry(9, 8), VIEW_M, DR, x, 6.5, -RD / 2 - 2.5, false);
      WINDOWS.push(p);
      box(9.5, 8.5, 0.3, M(0x2a2018), DR, x, 6.5, -RD / 2 - 2.8);
      for (const s of [-1, 1]) box(0.3, 8.5, 2.4, M(0x2a2018), DR, x + s * 3, 6.5, -RD / 2 - 1.3);
      box(6.2, 0.3, 2.4, M(0x2a2018), DR, x, 3.5, -RD / 2 - 1.3);
      box(6.2, 0.3, 2.4, M(0x2a2018), DR, x, 9.5, -RD / 2 - 1.3);
    }
  await Promise.all([-6.5, 6.5].map(x => at(DR, 'quaternius/house-interior/Curtains_Double', {height: 7.4}, x, 3.0, -RD / 2 + 0.6, 0)));
  const CHAND = E.group(DR, 0, RH, 0);
  await at(CHAND, 'quaternius/house-interior/Light_Chandelier', {width: 4.2}, 0, -2.6, 0, 0);
  box(0.1, 1.4, 0.1, 0x3a2a1a, CHAND, 0, -0.7, 0);
  const CHG = [
    [0, -2.3, 0],
    [1.5, -2.2, 0],
    [-1.5, -2.2, 0],
    [0, -2.2, 1.5],
    [0, -2.2, -1.5]
  ].map(([x, y, z]) => glow(CHAND, x, y, z, 1.5));
  const zb = -RD / 2; // back wall z
  await Promise.all([
    at(DR, 'kenney/furniture-kit/kitchenCabinetDrawer', {width: 3.4}, RW / 2 - 1.2, 0, zb + 10, -PI / 2),
    at(DR, 'kenney/furniture-kit/kitchenCabinetDrawer', {width: 3.4}, RW / 2 - 1.2, 0, zb + 13.4, -PI / 2),
    at(DR, 'kenney/holiday-kit/wreath', {height: 2.6}, -RW / 2 + 0.3, 7.6, zb + 16, PI / 2),
    at(DR, 'kenney/furniture-kit/pottedPlant', {height: 4.6}, -RW / 2 + 1.6, 0, zb + 1.8, 0),
    at(DR, 'kenney/furniture-kit/pottedPlant', {height: 4.6}, RW / 2 - 1.6, 0, zb + 1.8, 0),
    at(DR, 'kenney/food-kit/pie', {width: 1.8}, RW / 2 - 1.2, 3.6, zb + 10.8, 0),
    at(DR, 'kenney/food-kit/pumpkin', {width: 1.4}, RW / 2 - 1.2, 3.6, zb + 13.8, 0),
    at(DR, 'kenney/food-kit/pumpkin-basic', {width: 1.0}, RW / 2 - 1.4, 3.6, zb + 12.6, 0)
  ]);
  // wall sampler (embroidered text): opts.sampler = [[text, color, px], ...]
  const SAMPLER = E.group(DR, RW / 2 - 0.2, 7.3, zb + 19.5);
  SAMPLER.rotation.y = -PI / 2;
  const samplerTex = lines =>
    cv(512, 400, (g, w, h) => {
      g.fillStyle = '#f2ead6';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#a8401e';
      g.lineWidth = 10;
      g.setLineDash([12, 8]);
      g.strokeRect(24, 24, w - 48, h - 48);
      g.setLineDash([]);
      g.textAlign = 'center';
      const n = lines.length,
        top = 200 - (n - 1) * 34;
      lines.forEach(([t, col, px], i) => {
        g.fillStyle = col || '#7a2a12';
        g.font = `bold ${px || 46}px Georgia`;
        g.fillText(t, 256, top + i * 70 + 16);
      });
      for (let i = 0; i < 8; i++) {
        g.fillStyle = ['#d8642a', '#e8a030', '#a83a22'][i % 3];
        g.beginPath();
        g.ellipse(60 + i * 56, 360, 12, 7, i, 0, 7);
        g.fill();
      }
    });
  if (opts.sampler !== false) {
    rbox(4.4, 3.6, 0.25, M(0x5a3a1a), SAMPLER, 0, 0, 0, 0.05);
    mesh(
      new THREE.PlaneGeometry(3.9, 3.1),
      new THREE.MeshStandardMaterial({
        map: samplerTex(
          opts.sampler || [
            ['GIVE', '#7a2a12', 54],
            ['THANKS', '#b8161e', 70]
          ]
        ),
        roughness: 0.95
      }),
      SAMPLER,
      0,
      0,
      0.14,
      false
    );
  }
  let BANNER = null;
  if (banner) {
    const bt = typeof banner === 'string' ? banner : 'GIVETHANKS!';
    BANNER = mesh(
      new THREE.PlaneGeometry(12, 1.5),
      new THREE.MeshStandardMaterial({
        map: cv(1024, 128, (g, w, h) => {
          const n = bt.length,
            sw = w / n;
          for (let i = 0; i < n; i++) {
            g.fillStyle = ['#b8582a', '#e8a030', '#8a2a1a', '#c8862a'][i % 4];
            g.beginPath();
            g.moveTo(i * sw, 0);
            g.lineTo(i * sw + sw - 5, 0);
            g.lineTo(i * sw + sw / 2, 120);
            g.fill();
            g.fillStyle = '#fff4e0';
            g.font = 'bold 54px Georgia';
            g.textAlign = 'center';
            g.fillText(bt[i], i * sw + sw / 2, 58);
          }
        }),
        transparent: true,
        side: THREE.DoubleSide
      }),
      DR,
      0,
      10.6,
      zb + 0.5,
      false
    );
  }
  for (let i = 0; i < 3; i++) {
    const f = E.group(DR, -RW / 2 + 0.2, 6.8 + (i % 2) * 0.7, zb + 21 + i * 3.4);
    f.rotation.y = PI / 2;
    rbox(2.2, 1.8, 0.15, M(0x3a2414), f, 0, 0, 0, 0.04);
    mesh(
      new THREE.PlaneGeometry(1.8, 1.4),
      new THREE.MeshStandardMaterial({
        map: cv(128, 100, g => {
          g.fillStyle = ['#8a7a5a', '#6a7a8a', '#7a6a6a'][i];
          g.fillRect(0, 0, 128, 100);
          for (let k = 0; k < 2 + i; k++) {
            g.fillStyle = '#f5cd30';
            g.fillRect(20 + k * 30, 34, 22, 22);
            g.fillStyle = '#4a3a2a';
            g.fillRect(18 + k * 30, 58, 26, 42);
          }
        })
      }),
      f,
      0,
      0,
      0.09,
      false
    );
  }

  // ---------- the table: top + cloth (top plane + 4 skirts, each a pivot that can lift)
  const TAB = E.group(DR, 0, 0, 0);
  const clothT = cv(512, 512, (g, w, h) => {
    g.fillStyle = '#f2ead8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(180,150,110,.12)';
    for (let i = 0; i < 32; i++) {
      g.fillRect(i * 16, 0, 2, h);
      g.fillRect(0, i * 16, w, 2);
    }
  });
  const clothM = new THREE.MeshStandardMaterial({map: tiled(clothT, 2, TL / 3.4), roughness: 0.9, side: THREE.DoubleSide});
  {
    const wd = M(0x5a3420, {roughness: 0.5});
    box(TW, 0.3, TL, wd, TAB, 0, TY - 0.2, 0);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) box(0.5, TY - 0.3, 0.5, wd, TAB, sx * (TW / 2 - 0.5), (TY - 0.3) / 2, sz * (TL / 2 - 0.6));
    const top = mesh(new THREE.PlaneGeometry(TW + 0.3, TL + 0.3), clothM, TAB, 0, TY - 0.02, 0, false);
    top.rotation.x = -PI / 2;
    const run = mesh(
      new THREE.PlaneGeometry(1.8, TL - 1),
      new THREE.MeshStandardMaterial({map: tiled(patternTex('leaves', 0x7a2a1a), 1, TL / 3.4), roughness: 0.9}),
      TAB,
      0,
      TY,
      0,
      false
    );
    run.rotation.x = -PI / 2;
  }
  const SKIRT = {};
  for (const [k, x, z, w, ry] of [
    ['L', -(TW + 0.3) / 2, 0, TL + 0.3, -PI / 2],
    ['R', (TW + 0.3) / 2, 0, TL + 0.3, PI / 2],
    ['F', 0, (TL + 0.3) / 2, TW + 0.3, 0],
    ['B', 0, -(TL + 0.3) / 2, TW + 0.3, PI]
  ]) {
    const p = E.group(TAB, x, TY - 0.02, z);
    p.rotation.order = 'YXZ';
    p.rotation.y = ry;
    mesh(new THREE.PlaneGeometry(w, 2.1), clothM, p, 0, -1.05, 0, false);
    SKIRT[k] = p;
  }
  // seats: perSide a side (3 apart) + both heads
  const SEATY = 2.15,
    SZ = i => -(perSide - 1) * 1.5 + i * 3;
  const SEATS = [];
  for (let i = 0; i < perSide; i++) SEATS.push({x: -4.0, z: SZ(i), ry: PI / 2});
  for (let i = 0; i < perSide; i++) SEATS.push({x: 4.0, z: SZ(i), ry: -PI / 2});
  SEATS.push({x: 0, z: -TL / 2 - 1.7, ry: 0}, {x: 0, z: TL / 2 + 1.7, ry: PI});
  const CHAIRS = await Promise.all(SEATS.map(s => at(DR, 'kenney/furniture-kit/chairCushion', {height: 4.8}, s.x, 0, s.z, s.ry)));
  const CHAIR0 = CHAIRS.map(c => c.position.clone());
  const chairM = new Map();
  CHAIRS.forEach(c =>
    c.traverse(o => {
      if (o.isMesh) {
        if (!chairM.has(o.material)) {
          const m = o.material.clone();
          m.color.multiply(new THREE.Color(0x9a6848));
          chairM.set(o.material, m);
        }
        o.material = chairM.get(o.material);
      }
    })
  );
  // place settings
  const PLATES = [],
    FORKS = [],
    FORK0 = [],
    KNIVES = [],
    GLASSES = [],
    CARDS = [];
  const forkM = M(0xd8dce4, {metalness: 0.9, roughness: 0.25});
  function makeFork(parent) {
    const f = E.group(parent);
    box(0.1, 0.05, 0.95, forkM, f, 0, 0, 0.2);
    box(0.28, 0.05, 0.2, forkM, f, 0, 0, -0.35);
    for (const x of [-0.11, 0, 0.11]) box(0.05, 0.05, 0.32, forkM, f, x, 0, -0.6);
    return f;
  }
  const PLATE = await E.A('kenney/food-kit/plate-dinner', {width: 1.9});
  const GLASS = await E.A('kenney/food-kit/glass-wine', {height: 1.1});
  SEATS.forEach((s, i) => {
    const dx = Math.sign(-s.x) || 0,
      inward = s.x ? V(dx, 0, 0) : V(0, 0, -Math.sign(s.z));
    const pp = V(s.x ? (s.x < 0 ? -1.8 : 1.8) : 0, TY, s.z + (s.x ? 0 : -Math.sign(s.z) * 2.0));
    const pl = PLATE.clone();
    pl.position.copy(pp);
    DR.add(pl);
    PLATES.push(pl);
    const side = V(Math.sin(s.ry + PI / 2), 0, Math.cos(s.ry + PI / 2));
    const f = makeFork(DR);
    f.position.copy(pp).add(side.clone().multiplyScalar(-1.25));
    f.position.y = TY + 0.04;
    f.rotation.y = s.ry;
    FORKS.push(f);
    FORK0.push(f.position.clone());
    const kn = box(0.12, 0.05, 1.2, forkM, DR, 0, 0, 0);
    kn.position.copy(pp).add(side.clone().multiplyScalar(1.25));
    kn.position.y = TY + 0.04;
    kn.rotation.y = s.ry;
    KNIVES.push(kn);
    const gl = GLASS.clone();
    gl.position.copy(pp).add(side.clone().multiplyScalar(-1.1)).add(inward.clone().multiplyScalar(1.1));
    DR.add(gl);
    GLASSES.push(gl);
    if (cards && cards[i]) {
      const card = E.group(DR);
      card.position.copy(pp).add(inward.clone().multiplyScalar(1.2)).add(side.clone().multiplyScalar(0.9));
      card.position.y = TY;
      card.rotation.y = s.ry + PI;
      const nm = cards[i];
      const ct = cv(256, 96, (g, w, h) => {
        g.fillStyle = '#fbf6ea';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#b8582a';
        g.lineWidth = 6;
        g.strokeRect(6, 6, w - 12, h - 12);
        g.fillStyle = '#3a1a0a';
        g.font = `bold ${nm.length > 8 ? 34 : 42}px Georgia`;
        g.textAlign = 'center';
        g.fillText(nm, w / 2, 62);
      });
      for (const sgn of [-1, 1]) {
        const p = mesh(
          new THREE.PlaneGeometry(0.9, 0.36),
          new THREE.MeshStandardMaterial({map: ct, roughness: 0.8, side: THREE.DoubleSide}),
          card,
          0,
          0.17,
          sgn * 0.08,
          false
        );
        p.rotation.x = sgn * 0.35;
        p.rotation.y = sgn > 0 ? PI : 0;
      }
      CARDS.push(card);
    } else CARDS.push(null);
  });
  // centre food
  const zs = TL / 27.4; // food positions scale with the table length
  const TURKEY = E.group(DR, 0, TY, -1.5 * zs);
  const PLATTER = E.group(DR, 0, TY, -1.5 * zs);
  E.transient(PLATTER);
  {
    const pl = mesh(new THREE.CylinderGeometry(2.4, 2.2, 0.18, 32), M(0xf4f0e6, {roughness: 0.3}), PLATTER, 0, 0.09, 0);
    pl.scale.z = 0.72;
  }
  let GRAVY = null,
    GRAVY_SURF = null,
    SPOON = null,
    MASH = null;
  const PIES = [],
    CANDLES_GL = [],
    FOOD = [];
  if (food) {
    await at(TURKEY, 'kenney/food-kit/turkey', {width: 3.4}, 0, 0.25, 0, PI / 2);
    {
      const pl = mesh(new THREE.CylinderGeometry(2.4, 2.2, 0.18, 32), M(0xf4f0e6, {roughness: 0.3}), TURKEY, 0, 0.09, 0);
      pl.scale.z = 0.72;
    }
    const P = await Promise.all([
      at(DR, 'kenney/food-kit/pie', {width: 1.9}, 0, TY, 7.5 * zs),
      at(DR, 'kenney/food-kit/pie', {width: 1.9}, 0.2, TY, -9.8 * zs),
      at(DR, 'kenney/food-kit/pumpkin', {width: 1.3}, -0.3, TY, 3.2 * zs),
      at(DR, 'kenney/food-kit/pumpkin-basic', {width: 0.9}, 0.4, TY, -6.6 * zs),
      at(DR, 'kenney/food-kit/corn', {width: 0.8}, -0.4, TY, 10.6 * zs),
      at(DR, 'kenney/food-kit/bread', {width: 1.4}, 0.3, TY, 11.8 * zs),
      at(DR, 'kenney/food-kit/salad', {width: 1.5}, 0, TY, -4.6 * zs),
      at(DR, 'kenney/food-kit/carrot', {height: 0.9}, 0.5, TY, 9.4 * zs)
    ]);
    PIES.push(P[0], P[1]);
    FOOD.push(...P);
    const cz = [-11.6, -7.8, 8.4, 5, 12.6].map(z => z * zs);
    await Promise.all(cz.map((z, i) => at(DR, 'kenney/graveyard-kit/candle', {height: 1.3}, i % 2 ? 0.45 : -0.45, TY, z)));
    cz.forEach((z, i) => CANDLES_GL.push(glow(DR, i % 2 ? 0.45 : -0.45, TY + 1.4, z, 0.9)));
    // mashed potatoes: a white bowl heaped with mash and a butter pat
    MASH = E.group(DR, 0.9, TY, 2.4 * zs + 1.4);
    {
      const bw = mesh(new THREE.CylinderGeometry(0.85, 0.55, 0.55, 28), M(0xf4f0e8, {roughness: 0.3}), MASH, 0, 0.28, 0);
      const mm = M(0xf6efd8, {roughness: 0.85});
      const heap = mesh(new THREE.SphereGeometry(0.8, 24, 12, 0, PI * 2, 0, PI / 2), mm, MASH, 0, 0.5, 0);
      heap.scale.y = 0.62;
      for (let i = 0; i < 6; i++) {
        const b = mesh(new THREE.SphereGeometry(0.22, 10, 8), mm, MASH, Math.cos(i) * 0.45, 0.62, Math.sin(i) * 0.45);
        b.scale.y = 0.6;
      }
      rbox(0.28, 0.1, 0.28, M(0xf8dc6a, {roughness: 0.3}), MASH, 0.05, 1.0, 0, 0.03).rotation.y = 0.4;
    }
    // gravy boat: lathe bowl stretched into a boat, spout, handle, gravy surface, ladle
    GRAVY = E.group(DR, -0.5, TY, 2.6 * zs);
    {
      const pts = [
        [0, 0],
        [0.42, 0.02],
        [0.55, 0.18],
        [0.62, 0.45],
        [0.66, 0.62],
        [0.6, 0.64],
        [0.54, 0.45],
        [0.47, 0.2],
        [0, 0.16]
      ].map(([r, y]) => new THREE.Vector2(r, y));
      const b = mesh(new THREE.LatheGeometry(pts, 28), M(0xf4f0e8, {roughness: 0.25}), GRAVY, 0, 0.1, 0);
      b.scale.set(1.5, 1, 0.9);
      mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.5, 24), M(0xf4f0e8, {roughness: 0.25}), GRAVY, 0, 0.05, 0).scale.set(0.9, 0.2, 0.6);
      const sp = rbox(0.5, 0.14, 0.3, M(0xf4f0e8, {roughness: 0.25}), GRAVY, 1.05, 0.66, 0, 0.06);
      sp.rotation.z = 0.3;
      const hd = mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16, PI), M(0xf4f0e8, {roughness: 0.25}), GRAVY, -0.95, 0.55, 0);
      hd.rotation.z = PI / 2;
      GRAVY_SURF = mesh(new THREE.CircleGeometry(0.56, 24), M(0x6a3a14, {roughness: 0.2}), GRAVY, 0, 0.58, 0, false);
      GRAVY_SURF.rotation.x = -PI / 2;
      GRAVY_SURF.scale.set(1.45, 0.85, 1);
    }
    SPOON = E.group(DR, -1.5, TY + 0.12, 0.5 * zs);
    {
      box(0.12, 0.06, 1.3, forkM, SPOON, 0, 0, -0.45);
      const bowl = mesh(new THREE.SphereGeometry(0.26, 12, 8, 0, PI * 2, PI / 2, PI / 2), forkM, SPOON, 0, 0.1, 0.32);
      bowl.scale.set(1, 0.45, 1.3);
      const gv = mesh(new THREE.CircleGeometry(0.22, 14), M(0x6a3a14, {roughness: 0.15}), SPOON, 0, 0.1, 0.32, false);
      gv.rotation.x = -PI / 2;
      gv.scale.y = 1.25;
    }
    SPOON.rotation.x = -0.18;
  }
  // ---------- helpers
  const dw = (x, y, z) => lw(DR, x, y, z);
  const CHL = () => dw(0, RH - 2.6, 0);
  const seatW = i => dw(SEATS[i].x, SEATY, SEATS[i].z);
  function sitAt(c, i, dy = 0) {
    const s = SEATS[i];
    const p = dw(s.x, 0, s.z);
    E.put(c, p.x, p.z, s.ry + DR.rotation.y, SEATY - 2 * c.baseScale + dy);
    E.sit(c);
    E.D.sync(c);
    c.RA.rotation.x = -1.25;
    c.LA.rotation.x = -1.25;
  }
  const chand = (i = 30) => ({p: CHL(), i, c: 0xffb468, d: 30});
  function light({cold = 0, day = MOOD === 'day'} = {}) {
    mood('inside');
    scene.fog.color.setHex(day ? 0x40302a : 0x101830);
    scene.fog.near = 60;
    scene.fog.far = 260;
    hemi.color.setHex(cold ? 0x8a9ad0 : day ? 0xffe2c0 : 0xffd8a8);
    hemi.groundColor.setHex(0x3a2418);
    hemi.intensity = day && !cold ? 0.95 : 0.6;
    sun.color.setHex(cold ? 0xc8d0ff : 0xffc890);
    sun.intensity = cold ? 0.4 : day ? 0.9 : 0.55;
    if (VIEW_M) VIEW_M.color.setHex(cold ? 0x384058 : view === 'day' ? 0xffffff : 0xb0b0c0);
  }
  return {
    DR,
    X,
    Z,
    TAB,
    TW,
    TL,
    TY,
    RW,
    RD,
    RH,
    SEATS,
    SEATY,
    CHAIRS,
    CHAIR0,
    PLATES,
    FORKS,
    FORK0,
    KNIVES,
    GLASSES,
    CARDS,
    TURKEY,
    PLATTER,
    GRAVY,
    GRAVY_SURF,
    SPOON,
    MASH,
    PIES,
    FOOD,
    CANDLES_GL,
    CHAND,
    CHG,
    SKIRT,
    SAMPLER,
    BANNER,
    WINDOWS,
    VIEW_M,
    clothM,
    wpM,
    PLATE,
    dw,
    seatW,
    sitAt,
    chand,
    light,
    patternTex,
    makeFork
  };
}
