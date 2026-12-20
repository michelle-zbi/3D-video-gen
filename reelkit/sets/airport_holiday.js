// sets/airport_holiday.js: a holiday-travel airport, three zones side by side (first reel: reels/laguardia, 2026-12-19).
//   security checkpoint (local x -50): belt-stanchion queue maze, podium, divest roller table + bins, X-ray conveyor, body
//     scanner, troffer ceiling, sad garland + small tree, wait-time sign, wall clock, black/yellow gate signs
//   gate (local x 0): back-to-back seat rows, curtain-wall windows onto a snowy apron with a parked airliner + jet bridge,
//     hanging departures board (canvas, status cells coloured), gate desk with its own status monitor, tree, garland, newsstand
//   curbside (local x +50, optional): terminal facade + canopy + name band, sidewalk, bollards, cars, snow, drop-off sign
//
//   import {makeAirportHoliday} from '/reelkit/sets/airport_holiday.js';
//   const AP = await makeAirportHoliday(E, {name: 'TERMINAL B', gate: 'B30', clock: '4:15', wait: '85 MIN'});
//   AP.light('fluorescent'); AP.tick(T);                          // in reset(): lights + snow fall / one flickering tube
//   put(YOU, ...AP.q(5));                                        // queue spot 5 (0 = at the podium), facing the way the line moves
//   AP.setRows([['AA 1043', 'CHARLOTTE', '6:00', 'DELAYED'], ['DL 2210', 'ATLANTA', '6:15', 'CANCELLED']]);
//   AP.view('queueEye');                                          // named camera; AP.cams.queueEye = {pos, look, fov}
//
// Units: makeChar is 5.9 tall ~ 1.75 m, so U = 3.4 units per metre. Interiors are open toward +z (camera at z > 0).
// Every room ceiling is a single down-facing plane: invisible from above, so top views still see in.
// Not redistributable: the Polyfork models below stay in assets/ (fetch: reelkit/tools/fetch_polyfork.py get <id>):
//   security-body-scanner-ef6fcd x-ray-baggage-conveyor-b3d1cc lecturer-s-podium-e77fe6 queue-belt-post-912b7e
//   gate-seating-row-cc0ff3 gate-boarding-desk-8e0555 curtain-wall-facade-bay-37ca55 narrow-body-airliner-619183
//   jet-bridge-4f39c0 pendant-strip-light-a7006f newsstand-6dfd65 porch-rail-garland-run-e2ba7e village-christmas-tree-54277a
//   family-crossover-suv-42027f city-taxi-eefa91 family-minivan-924de0 drop-off-bollard-run-228eeb
//   passenger-luggage-trolley-2e11d7 spinner-suitcase-1a55f1 suitcase-6c392f walk-through-security-arch-5c2a43 (arch:true)
// Kenney Holiday Kit (CC0): tree-decorated, wreath-decorated, present-*.
import {textPanel} from './station.js';
import {makeSnowDrift} from '../props/home_props.js';

const U = 3.4;
const HEADER = ['FLIGHT', 'DESTINATION', 'TIME', 'STATUS'];
const RED = /DELAY|CANCEL/i;

// tone down any emissive a downloaded model brings (owner: "less glowy")
function tame(obj, max = 0.5) {
  obj.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material])
      if (m.emissive && m.emissiveIntensity > max) m.emissiveIntensity = max;
  });
  return obj;
}

// departures board canvas: header bar, column titles, rows; DELAYED / CANCELLED drawn in red
function drawBoard(g, W, H, rows, {title = 'DEPARTURES', clock = ''} = {}) {
  g.fillStyle = '#06080c';
  g.fillRect(0, 0, W, H);
  const hb = H * 0.15;
  g.fillStyle = '#1b2b4f';
  g.fillRect(0, 0, W, hb);
  g.fillStyle = '#ffffff';
  g.font = `bold ${Math.round(hb * 0.62)}px Arial`;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillText('✈  ' + title, W * 0.025, hb / 2);
  if (clock) {
    g.textAlign = 'right';
    g.fillStyle = '#ffd23a';
    g.fillText(clock, W * 0.975, hb / 2);
  }
  let data = rows.map(r => (Array.isArray(r) ? r : String(r).split(/\s{2,}/)));
  let head = HEADER;
  if (data.length && /^STATUS$/i.test(String(data[0][3] || '')) && /^FLIGHT$/i.test(String(data[0][0] || ''))) [head, ...data] = [data[0], ...data.slice(1)];
  const cols = [0.025, 0.21, 0.6, 0.74],
    n = Math.max(6, data.length),
    th = H * 0.08,
    rh = (H - hb - th) / n;
  g.font = `bold ${Math.round(th * 0.62)}px Arial`;
  g.fillStyle = '#8fa3c8';
  g.textAlign = 'left';
  head.forEach((t, i) => g.fillText(String(t), W * cols[i], hb + th / 2));
  g.font = `bold ${Math.round(rh * 0.56)}px "Courier New", monospace`;
  data.forEach((r, j) => {
    const y = hb + th + rh * (j + 0.5);
    if (j % 2) {
      g.fillStyle = 'rgba(255,255,255,.045)';
      g.fillRect(0, y - rh / 2, W, rh);
    }
    r.slice(0, 4).forEach((t, i) => {
      const s = String(t ?? '');
      let col = '#ffc23a';
      if (i === 3) col = r[4] || (RED.test(s) ? '#ff3b30' : /BOARD|ON TIME|GATE OPEN/i.test(s) ? '#43d17a' : '#ffc23a');
      if (i === 3 && RED.test(s)) {
        g.fillStyle = 'rgba(255,40,30,.18)';
        g.fillRect(W * cols[3] - W * 0.01, y - rh * 0.42, W * 0.25, rh * 0.84);
      }
      g.fillStyle = col;
      const max = (i < 3 ? cols[i + 1] - cols[i] : 0.985 - cols[i]) * W * 0.95,
        tw = g.measureText(s).width;
      g.save();
      g.translate(W * cols[i], y);
      if (tw > max) g.scale(max / tw, 1);
      g.fillText(s, 0, 0);
      g.restore();
    });
  });
}

export async function makeAirportHoliday(
  E,
  {
    x = 0,
    z = 0,
    name = 'TERMINAL B',
    gate = 'B30',
    clock = '4:15',
    wait = '85 MIN',
    rows = [
      ['FLIGHT', 'DESTINATION', 'TIME', 'STATUS'],
      ['1043', 'CHARLOTTE', '6:00', 'DELAYED'],
      ['2210', 'ATLANTA', '6:15', 'ON TIME'],
      ['587', 'CHICAGO', '6:20', 'DELAYED'],
      ['3318', 'COLUMBUS', '6:35', 'CANCELLED'],
      ['921', 'DETROIT', '6:50', 'ON TIME'],
      ['1776', 'MIAMI', '7:05', 'BOARDING']
    ],
    deskSign = [gate, 'CHARLOTTE', '6:00 AM', 'DELAYED'],
    curb = true,
    arch = false,
    plane = true,
    snow = true,
    newsstand = true,
    newsName = 'NEWS & GIFTS'
  } = {}
) {
  const {THREE, scene, box, mesh, M, PM, cv, hash, V} = E;
  const A = async (id, o, parent, px = 0, py = 0, pz = 0, ry = 0) => {
    const m = tame(await E.A(id, {keepMaterials: true, ...o}));
    m.position.set(px, py, pz);
    m.rotation.y = ry;
    (parent || G).add(m);
    return m;
  };
  const G = new THREE.Group();
  G.position.set(x, 0, z);
  scene.add(G);
  const SX = -50,
    GX = 0,
    CX = 50;
  const SEC = new THREE.Group(),
    GAT = new THREE.Group(),
    CUR = new THREE.Group();
  SEC.position.x = SX;
  GAT.position.x = GX;
  CUR.position.x = CX;
  G.add(SEC, GAT);
  if (curb) G.add(CUR);
  const W = (grp, lx, ly, lz) => V(x + grp.position.x + lx, ly, z + lz);
  const noShadow = o => (o.traverse(m => m.isMesh && (m.castShadow = false)), o);
  const TROFFERS = [];
  const troffM = new THREE.MeshStandardMaterial({color: 0xf4f8ff, emissive: 0xe4eeff, emissiveIntensity: 0.55, roughness: 0.4});
  const flickM = troffM.clone();

  // ---------- shared room shell: floor, back/side walls (no shadow casting), down-facing ceiling with acoustic grid
  const ceilTex = cv(256, 256, (g, w, h) => {
    g.fillStyle = '#d9dad6';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.05)';
    for (let i = 0; i < 400; i++) g.fillRect(hash(i) * w, hash(i + 9) * h, 2, 2);
    g.fillStyle = '#a9aca8';
    g.fillRect(0, 0, w, 6);
    g.fillRect(0, 0, 6, h);
  });
  function shell(grp, {h = 19, floor, wall, back = true, right = true, left = true}) {
    const f = mesh(new THREE.PlaneGeometry(44, 50), floor, grp, 0, 0.08, -1, false);
    f.rotation.x = -Math.PI / 2;
    if (back) noShadow(box(44.8, h, 0.6, wall, grp, 0, h / 2, -26.3));
    if (left) noShadow(box(0.6, h, 50, wall, grp, -22.3, h / 2, -1));
    if (right) noShadow(box(0.6, h, 50, wall, grp, 22.3, h / 2, -1));
    const t = ceilTex.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(44 / 4, 50 / 4);
    t.needsUpdate = true;
    const c = mesh(new THREE.PlaneGeometry(44.6, 50), new THREE.MeshStandardMaterial({map: t, roughness: 0.95}), grp, 0, h, -1, false);
    c.rotation.x = Math.PI / 2; // faces down only
    // skirting
    for (const s of [-1, 1]) if (s < 0 ? left : right) noShadow(box(0.3, 0.9, 50, M(0x2f3439), grp, s * 21.95, 0.45, -1));
    if (back) noShadow(box(44, 0.9, 0.3, M(0x2f3439), grp, 0, 0.45, -25.85));
    return c;
  }
  function troffers(grp, h, xs, zs) {
    for (const lx of xs)
      for (const lz of zs) {
        const fr = box(2.9, 0.12, 5.3, M(0xc9ccc8), grp, lx, h - 0.06, lz);
        fr.castShadow = false;
        const p = mesh(new THREE.PlaneGeometry(2.5, 4.9), TROFFERS.length === 7 ? flickM : troffM, grp, lx, h - 0.14, lz, false);
        p.rotation.x = Math.PI / 2;
        // louvre bars so it reads as a fluorescent troffer, not a glowing slab
        for (const k of [-1, 0, 1]) noShadow(box(0.08, 0.1, 4.9, M(0xb8bcbc), grp, lx + k * 0.8, h - 0.2, lz));
        TROFFERS.push(p);
      }
  }
  // flat sign with canvas text on a dark backing box
  const sign = (grp, lines, o) => {
    const p = textPanel(E, grp, lines, {glow: 0.68, ...o});
    const b = box(o.w + 0.3, o.h + 0.3, 0.25, M(0x1a1d22), grp, o.x, o.y, o.z - 0.15 * Math.cos(o.ry || 0));
    b.rotation.y = o.ry || 0;
    b.castShadow = false;
    return p;
  };
  const hang = (grp, lx, ly, lz, w, top) => {
    for (const s of [-1, 1]) noShadow(box(0.12, top - ly, 0.12, M(0x2a2d33, {metalness: 0.6}), grp, lx + s * w * 0.4, (top + ly) / 2, lz));
  };
  // a garland run (4 m Polyfork piece) hung at (lx, ly, lz), bulbs dimmed; sag = droop roll
  const garland = async (grp, lx, ly, lz, {ry = 0, len = 13.6, sag = 0} = {}) => {
    const gl = await A('polyfork/porch-rail-garland-run-e2ba7e', {width: len}, grp, lx, ly, lz, ry);
    gl.rotation.z = sag;
    gl.traverse(o => {
      if (o.isMesh && o.material && o.material.name === 'bulb-glow') {
        o.material.emissiveIntensity = Math.min(o.material.emissiveIntensity, 0.35);
      }
    });
    return gl;
  };

  // ================================================================== SECURITY
  shell(SEC, {h: 19, floor: PM('tile', 0xb9b7b0, {repeat: [44 / 5, 50 / 5], tint: 0xb9b7b0}), wall: PM('plaster', 0xd7d9d6, {repeat: [4, 2], tint: 0xd7d9d6, contrast: 0.3}), left: true, right: true});
  troffers(SEC, 19, [-16, -8, 0, 8, 16], [-21, -13, -5, 3, 11, 19]);
  // back wall dressing: dark kick band, navy sign band, wall panel seams
  noShadow(box(44, 3.2, 0.2, M(0x3c4248), SEC, 0, 1.6, -25.9));
  for (let lx = -19; lx <= 19; lx += 5.5) noShadow(box(0.15, 15, 0.15, M(0xb5b8b6), SEC, lx, 10.5, -25.92));
  noShadow(box(44, 3.6, 0.25, M(0x17305c), SEC, 0, 14.6, -25.85));
  sign(SEC, `${name}  ·  SECURITY CHECKPOINT`, {w: 30, h: 2.6, x: 0, y: 14.6, z: -25.6, bg: '#17305c', fg: '#ffffff', font: 'bold 120px Arial'});
  // instruction panels behind the X-ray
  const pict = (lab, draw) =>
    cv(384, 512, (g, w, h) => {
      g.fillStyle = '#f2f2ee';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#17305c';
      g.fillRect(0, 0, w, 90);
      g.fillStyle = '#fff';
      g.font = 'bold 56px Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(lab, w / 2, 47);
      g.strokeStyle = '#17305c';
      g.fillStyle = '#17305c';
      g.lineWidth = 16;
      draw(g, w, h);
    });
  const PICTS = [
    ['LAPTOPS', g => (g.strokeRect(80, 220, 224, 140), g.fillRect(50, 370, 284, 26))],
    ['LIQUIDS', g => (g.strokeRect(120, 200, 70, 200), g.strokeRect(210, 250, 60, 150), g.fillRect(140, 170, 30, 30))],
    ['SHOES', g => (g.beginPath(), g.moveTo(70, 380), g.lineTo(70, 250), g.lineTo(170, 250), g.lineTo(200, 320), g.lineTo(320, 340), g.lineTo(320, 380), g.closePath(), g.fill())],
    ['JACKETS', g => (g.beginPath(), g.moveTo(110, 180), g.lineTo(274, 180), g.lineTo(320, 400), g.lineTo(64, 400), g.closePath(), g.fill())]
  ];
  PICTS.forEach(([lab, d], i) => {
    const t = pict(lab, d);
    const px = -16.5 + i * 4.4;
    mesh(new THREE.PlaneGeometry(3.6, 4.8), new THREE.MeshStandardMaterial({map: t, roughness: 0.6}), SEC, px + 14, 8.9, -25.7, false);
  });
  // wall clock (back wall, left)
  const clockTex = cv(256, 256, () => {});
  const drawClock = s => {
    const g = clockTex.image.getContext('2d'),
      [hh, mm] = String(s).split(':').map(Number);
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = '#111';
    g.beginPath();
    g.arc(128, 128, 126, 0, 7);
    g.fill();
    g.fillStyle = '#f7f7f2';
    g.beginPath();
    g.arc(128, 128, 112, 0, 7);
    g.fill();
    g.fillStyle = '#111';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillRect(128 + Math.sin(a) * 92 - 4, 128 - Math.cos(a) * 92 - 4, 8, 8);
    }
    const hand = (a, l, wd) => {
      g.lineWidth = wd;
      g.lineCap = 'round';
      g.strokeStyle = '#111';
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l);
      g.stroke();
    };
    hand((((hh % 12) + mm / 60) / 12) * Math.PI * 2, 58, 12);
    hand((mm / 60) * Math.PI * 2, 88, 7);
    clockTex.needsUpdate = true;
  };
  drawClock(clock);
  const CLOCK = mesh(new THREE.CircleGeometry(1.6, 40), new THREE.MeshStandardMaterial({map: clockTex, transparent: true, roughness: 0.5}), SEC, -15, 10.2, -25.6, false);
  // left wall: two ad light boxes + a wreath
  const ad = (lines, bg, fg) =>
    cv(512, 768, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.18)';
      for (let i = 0; i < 26; i++) {
        const sx = hash(i * 7 + bg.length) * w,
          sy = hash(i * 3 + 1) * h,
          r = 6 + hash(i) * 16;
        g.beginPath();
        g.arc(sx, sy, r, 0, 7);
        g.fill();
      }
      g.fillStyle = fg;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let y = h * 0.24;
      lines.forEach(([t, s]) => {
        g.font = `bold ${s}px Arial`;
        y += s * 0.62;
        g.fillText(t, w / 2, y);
        y += s * 0.62;
      });
    });
  [
    [8, ad([['FLY HOME', 86], ['FOR THE', 86], ['HOLIDAYS', 86], ['', 40], ['❄  ❄  ❄', 60]], '#b3202a', '#fff')],
    [-8, ad([['HOT', 110], ['COFFEE', 96], ['& BAGELS', 76], ['', 40], ['NEXT TO GATE B12', 38]], '#1f5a3a', '#ffe9b0')]
  ].forEach(([lz, t]) => {
    noShadow(box(0.5, 9.4, 6.6, M(0x2a2d33, {metalness: 0.5, roughness: 0.4}), SEC, -21.85, 8, lz));
    const p = mesh(new THREE.PlaneGeometry(6, 8.8), new THREE.MeshBasicMaterial({map: t, color: new THREE.Color(0.7, 0.7, 0.7)}), SEC, -21.58, 8, lz, false);
    p.rotation.y = Math.PI / 2;
  });
  await A('kenney/holiday-kit/wreath-decorated', {height: 3.2}, SEC, -21.7, 13.2, 0, Math.PI / 2);
  // right wall: corridor opening to the gates with a black/yellow sign
  noShadow(box(0.7, 10, 12, M(0x0c0e12), SEC, 22.05, 5, -2));
  for (const s of [-1, 1]) noShadow(box(0.9, 10.6, 0.6, M(0x8e9399, {metalness: 0.5}), SEC, 21.8, 5.3, -2 + s * 6.2));
  noShadow(box(0.9, 0.6, 13, M(0x8e9399, {metalness: 0.5}), SEC, 21.8, 10.4, -2));
  const toGates = textPanel(E, SEC, `GATES ${gate[0]}1–${gate[0]}40  →`, {w: 11, h: 2.2, x: 21.5, y: 12.4, z: -2, ry: -Math.PI / 2, bg: '#111316', fg: '#ffd23a', font: 'bold 130px Arial', glow: 0.8});
  // hanging black/yellow sign over the maze
  hang(SEC, 6, 16.2, 6, 16, 19);
  noShadow(box(16.4, 2.9, 0.5, M(0x111316), SEC, 6, 15, 6));
  textPanel(E, SEC, `✈ ALL GATES  ${gate[0]}1–${gate[0]}40   →`, {w: 16, h: 2.5, x: 6, y: 15, z: 6.26, bg: '#111316', fg: '#ffd23a', font: 'bold 120px Arial', glow: 0.8});

  // ---- queue maze: belt posts (Polyfork) + navy belts (hand-built strips)
  const POSTS = new THREE.Group();
  SEC.add(POSTS);
  const BELTS = E.handmade(new THREE.Group(), 'queue belts');
  SEC.add(BELTS);
  const beltM = M(0x1d2a4a, {roughness: 0.55});
  const postAt = async (lx, lz) => A('polyfork/queue-belt-post-912b7e', {height: 3.4}, POSTS, lx, 0, lz, 0);
  const row = async (z0, x0, x1, step = 7) => {
    const n = Math.max(1, Math.round((x1 - x0) / step));
    for (let i = 0; i <= n; i++) await postAt(x0 + ((x1 - x0) * i) / n, z0);
    const b = box(x1 - x0, 0.42, 0.06, beltM, BELTS, (x0 + x1) / 2, 2.95, z0);
    b.castShadow = false;
  };
  const col = async (x0, z0, z1) => {
    const b = box(0.06, 0.42, z1 - z0, beltM, BELTS, x0, 2.95, (z0 + z1) / 2);
    b.castShadow = false;
  };
  await row(-3, -8, 21, 7.25);
  await row(3, -8, 14);
  await row(9, -2, 21, 7.67);
  await row(15, -8, 14);
  await row(21, -8, 21, 7.25);
  await col(-8, 3, 15); // left cap, gaps at z 0 (exit) and z 18 (entrance)
  await postAt(-8, 9);
  // queue path, front first: podium spot -> L1 (z 0) -> L2 (6) -> L3 (12) -> L4 (18) -> entrance
  const path = [
    [-15, -1.2],
    [-10.5, 0],
    [18.5, 0],
    [18.5, 6],
    [-4.5, 6],
    [-4.5, 12],
    [18.5, 12],
    [18.5, 18],
    [-11, 18],
    [-19, 18]
  ];
  const QSTEP = 3.3,
    queue = [];
  {
    let seg = 0,
      t = 0;
    const segLen = i => Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]);
    for (let s = 0; seg < path.length - 1; s += QSTEP) {
      while (seg < path.length - 1 && t + segLen(seg) < s) t += segLen(seg++);
      if (seg >= path.length - 1) break;
      const [ax, az] = path[seg],
        [bx, bz] = path[seg + 1],
        k = (s - t) / segLen(seg);
      const lx = ax + (bx - ax) * k,
        lz = az + (bz - az) * k;
      // facing = the way the line moves (toward the front = against the path direction)
      const ry = queue.length === 0 ? Math.PI : Math.atan2(ax - bx, az - bz);
      queue.push({p: W(SEC, lx, 0, lz), ry});
    }
  }
  // ---- checkpoint: podium, divest roller table + bins, X-ray, body scanner
  const PODIUM = await A('polyfork/lecturer-s-podium-e77fe6', {height: 4.4}, SEC, -15, 0, -5.2, Math.PI);
  PODIUM.traverse(o => o.isMesh && o.material.color && (o.material.color.setHex(0x8f9aa8), (o.material.vertexColors = false)));
  textPanel(E, SEC, ['ID +', 'BOARDING PASS'], {w: 2.8, h: 1.5, x: -15, y: 2.6, z: -3.62, bg: '#17305c', fg: '#fff', font: 'bold 110px Arial', glow: 0.66, px: 512});
  // the podium model faces -z; its reading slope is toward the agent (behind, z < -5.2)
  const XRAY = await A('polyfork/x-ray-baggage-conveyor-b3d1cc', {width: 25.5}, SEC, 4, 0, -17.5, 0);
  const SCANNER = await A('polyfork/security-body-scanner-ef6fcd', {width: 6.4}, SEC, 1, 0, -9.2, Math.PI / 2);
  let ARCH = null;
  if (arch) ARCH = await A('polyfork/walk-through-security-arch-5c2a43', {height: 7.6}, SEC, 12, 0, -9.2, Math.PI / 2);
  // roller tables before (divest) and after the X-ray (hand-built: nothing in catalog / Polyfork fits)
  const rollerTable = (lx0, lx1, lz) => {
    const g = new THREE.Group();
    SEC.add(g);
    const steel = M(0xa8adb3, {metalness: 0.6, roughness: 0.35});
    box(lx1 - lx0, 0.25, 3.6, M(0x50565e, {metalness: 0.4}), g, (lx0 + lx1) / 2, 2.6, lz);
    for (const s of [-1, 1]) box(lx1 - lx0, 0.45, 0.2, steel, g, (lx0 + lx1) / 2, 2.95, lz + s * 1.8);
    for (let lx = lx0 + 0.4; lx < lx1; lx += 0.7) {
      const r = mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.4, 10), steel, g, lx, 2.85, lz);
      r.rotation.x = Math.PI / 2;
    }
    for (const ex of [lx0 + 0.5, lx1 - 0.5]) for (const s of [-1, 1]) box(0.3, 2.6, 0.3, M(0x3a3f45), g, ex, 1.3, lz + s * 1.5);
    return E.handmade(g, 'roller table');
  };
  rollerTable(-21.4, -8.7, -17.5);
  rollerTable(17.3, 21.6, -17.5);
  // grey security bins (hand-built: Polyfork's nearest, stackable-supply-tote, is a lidded storage box)
  const binM = M(0x6e757d, {roughness: 0.6}),
    binIn = M(0x575d64, {roughness: 0.7});
  const makeBin = () => {
    const g = new THREE.Group();
    box(2.2, 0.1, 1.6, binIn, g, 0, 0.05, 0);
    for (const s of [-1, 1]) {
      const a = box(2.3, 0.62, 0.1, binM, g, 0, 0.36, s * 0.82);
      a.rotation.x = s * 0.18;
      const b = box(0.1, 0.62, 1.7, binM, g, s * 1.13, 0.36, 0);
      b.rotation.z = -s * 0.18;
    }
    for (const s of [-1, 1]) box(0.5, 0.1, 0.16, M(0x2c3035), g, s * 0.9, 0.62, 0).position.x = s * 1.2;
    return g;
  };
  const BINS = [];
  const binAt = (lx, ly, lz, ry = 0) => {
    const b = makeBin();
    b.position.set(lx, ly, lz);
    b.rotation.y = ry;
    SEC.add(b);
    BINS.push(b);
    return b;
  };
  for (const lx of [-18.6, -15.6, -12.4]) binAt(lx, 3.08, -17.5, Math.PI / 2 + (hash(lx) - 0.5) * 0.15);
  binAt(19.4, 3.08, -17.5, Math.PI / 2);
  // stack of empty bins on a little cart (bins on rollers)
  const CART = new THREE.Group();
  CART.position.set(-19.2, 0, -12.4);
  SEC.add(CART);
  box(2.6, 0.2, 2, M(0x3a3f45), CART, 0, 0.75, 0);
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    const w = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.25, 12), M(0x15171a), CART, s * 1.05, 0.3, t * 0.75);
    w.rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 7; i++) {
    const b = makeBin();
    b.position.y = 0.85 + i * 0.28;
    b.rotation.y = Math.PI / 2 + (hash(i * 13) - 0.5) * 0.08;
    CART.add(b);
    BINS.push(b);
  }
  E.handmade(BINS[0], 'security bin');
  E.handmade(CART, 'bin cart');
  // yellow "wait here" floor line + footprints at the scanner
  noShadow(box(6, 0.04, 0.4, M(0xf2c318), SEC, -15, 0.1, 0.9));
  // ---- tired holiday decor: sad garland over the sign band (one run sagging, a gap), small tree, wait-time sign
  await garland(SEC, -14, 16.6, -25.5, {sag: 0.0});
  await garland(SEC, 0.5, 15.9, -25.5, {sag: -0.12});
  await garland(SEC, 15.5, 16.6, -25.5, {sag: 0.05, len: 10});
  const SADTREE = await A('kenney/holiday-kit/tree-decorated', {height: 6.2}, SEC, -19.3, 0.05, 9.5, 0.4);
  SADTREE.rotation.z = 0.07;
  await A('kenney/holiday-kit/present-b-cube', {height: 1.1}, SEC, -17.7, 0.05, 10.9, 0.3);
  const WAIT = E.handmade(new THREE.Group(), 'wait-time sign');
  WAIT.position.set(-20.2, 0, 22.6);
  SEC.add(WAIT);
  box(0.25, 5.5, 0.25, M(0x2a2d33, {metalness: 0.6}), WAIT, 0, 2.75, 0);
  box(1.6, 0.2, 1.6, M(0x2a2d33, {metalness: 0.6}), WAIT, 0, 0.1, 0);
  noShadow(box(4.6, 3.6, 0.2, M(0x1a1d22), WAIT, 0, 6.8, 0));
  const waitPanel = textPanel(E, WAIT, ['WAIT TIME', wait], {w: 4.4, h: 3.4, x: 0, y: 6.8, z: 0.12, bg: '#17305c', fg: '#ffffff', font: 'bold 150px Arial', px: 512, glow: 0.62});

  // ================================================================== GATE
  shell(GAT, {h: 22, floor: PM('carpet', 0x34506a, {repeat: [6, 7], tint: 0x34506a}), wall: PM('plaster', 0xd8d3c9, {repeat: [4, 2], tint: 0xd8d3c9, contrast: 0.3}), back: false});
  // curtain-wall windows (Polyfork bays, glass made see-through) on a sill
  noShadow(box(44.6, 1.2, 1.2, M(0x2b3036, {metalness: 0.4}), GAT, 0, 0.6, -26.2));
  noShadow(box(44.6, 1.2, 1.2, M(0x2b3036, {metalness: 0.4}), GAT, 0, 21.4, -26.2));
  const BAY = 44.6 / 3;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 1; j++) {
      const b = await A('polyfork/curtain-wall-facade-bay-37ca55', {width: BAY}, GAT, (i - 1) * BAY, 1.1, -26.2, 0);
      b.scale.y *= 20.2 / BAY;
      b.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = false;
        if (/glass/.test(o.name) || /glass/.test(o.parent?.name || '')) {
          o.material.transparent = true;
          o.material.opacity = 0.1;
          o.material.depthWrite = false;
          o.material.color.setHex(0xa8c4d8);
        } else if (o.material.color) {
          o.material.color.setHex(0x3a4048);
          o.material.vertexColors = false;
        }
      });
    }
  // pendant strip lights over the seating
  for (const lx of [-14, -3, 8])
    for (const lz of [-10, 3, 15]) {
      const l = await A('polyfork/pendant-strip-light-a7006f', {width: 6.8}, GAT, lx, 0, lz, 0);
      l.position.y = 22 - l.userData.size.y;
      noShadow(l);
      tame(l, 0.45);
    }
  // seat rows: back-to-back pairs (each Polyfork row widened 1.8x so blocky characters fit its seats)
  const SEATS = [],
    SEAT_ROWS = [];
  const SEAT_W = 2.47 * U * 1.8,
    SEAT_H = 0.47 * U;
  const seatRow = async (lx, lz, ry) => {
    const r = await A('polyfork/gate-seating-row-cc0ff3', {height: 0.85 * U}, GAT, lx, 0, lz, ry);
    r.scale.x *= 1.8;
    SEAT_ROWS.push(r);
    const dirZ = Math.cos(ry);
    for (let k = 0; k < 4; k++) {
      const sx = lx + (k - 1.5) * (SEAT_W / 4) * (ry ? -1 : 1);
      SEATS.push({p: W(GAT, sx, SEAT_H, lz + dirZ * 0.15), ry, row: SEAT_ROWS.length - 1});
    }
  };
  for (const lx of [-13, -13 + SEAT_W]) {
    await seatRow(lx, -12.6, 0);
    await seatRow(lx, -14.9, Math.PI);
    await seatRow(lx, 2.6, 0);
    await seatRow(lx, 0.3, Math.PI);
  }
  await seatRow(1, 12.8, 0);
  await seatRow(1, 10.5, Math.PI);
  // carry-ons left by the seats
  const LUGGAGE = [];
  for (const [id, h, lx, lz, ry] of [
    ['spinner-suitcase-1a55f1', 0.92, -19.6, 4.6, 0.4],
    ['suitcase-6c392f', 0.45, 10.8, -9.6, 1.2],
    ['spinner-suitcase-1a55f1', 0.92, 10.6, 14.6, -0.3],
    ['spinner-suitcase-1a55f1', 0.92, -1.5, -10.2, 0.2]
  ])
    LUGGAGE.push(await A('polyfork/' + id, {height: h * U}, GAT, lx, 0.08, lz, ry));
  // gate desk: Polyfork desk, its own (PARIS) sign pole hidden, our status monitor instead
  const DESK = await A('polyfork/gate-boarding-desk-8e0555', {height: 2.44 * U}, GAT, 14, 0, -15.5, 0);
  DESK.traverse(o => /gate-sign/.test(o.name) && (o.visible = false));
  const MON = E.handmade(new THREE.Group(), 'gate status monitor');
  MON.position.set(14 - 2.2, 0, -16.6);
  GAT.add(MON);
  box(0.3, 9.4, 0.3, M(0x6a7078, {metalness: 0.6}), MON, 0, 4.7, 0);
  box(5.4, 3.6, 0.4, M(0x15181c), MON, 0, 10.2, 0);
  const deskPanel = textPanel(E, MON, deskSign, {w: 5, h: 3.2, x: 0, y: 10.2, z: 0.22, bg: '#0d1a33', fg: '#ffffff', font: 'bold 120px Arial', px: 640, glow: 0.55});
  const recolorDesk = lines => {
    const c = deskPanel.material.map.image.getContext('2d');
    deskPanel.userData.redraw(lines);
    const last = String(lines[lines.length - 1] || '');
    if (RED.test(last)) {
      // repaint the status line in red
      const Wc = c.canvas.width,
        Hc = c.canvas.height,
        n = lines.length,
        lh = Math.min(120 * 1.12, (Hc * 0.9) / n),
        ty = Hc / 2 + ((n - 1) / 2) * lh;
      c.fillStyle = '#c81e1e';
      c.fillRect(0, ty - lh / 2, Wc, lh);
      c.fillStyle = '#fff';
      c.font = 'bold 120px Arial';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(last, Wc / 2, ty);
      deskPanel.material.map.needsUpdate = true;
    }
  };
  recolorDesk(deskSign);
  // big hanging GATE sign
  hang(GAT, 14, 19, -19, 10, 22);
  noShadow(box(10.4, 3.2, 0.5, M(0x111316), GAT, 14, 17.8, -19));
  textPanel(E, GAT, `GATE  ${gate}`, {w: 10, h: 2.8, x: 14, y: 17.8, z: -18.73, bg: '#111316', fg: '#ffd23a', font: 'bold 170px Arial', glow: 0.8});
  // departures board (hand-built frame, canvas face)
  const BOARD = E.handmade(new THREE.Group(), 'departures board');
  BOARD.position.set(-6.5, 15.6, -6);
  GAT.add(BOARD);
  hang(GAT, -6.5, 19, -6, 15, 22);
  box(16.2, 7.4, 0.6, M(0x1b1e23, {metalness: 0.4}), BOARD, 0, 0, 0);
  const bcv = document.createElement('canvas');
  bcv.width = 1600;
  bcv.height = 720;
  const btex = new THREE.CanvasTexture(bcv);
  btex.colorSpace = THREE.SRGBColorSpace;
  btex.anisotropy = 8;
  let boardRows = rows,
    boardClock = clock ? clock + ' AM' : '';
  const setRows = (r = boardRows, o = {}) => {
    boardRows = r;
    if (o.clock !== undefined) boardClock = o.clock;
    drawBoard(bcv.getContext('2d'), bcv.width, bcv.height, r, {title: o.title || 'DEPARTURES', clock: boardClock});
    btex.needsUpdate = true;
  };
  setRows(rows);
  const BOARD_FACE = mesh(new THREE.PlaneGeometry(15.6, 7.02), new THREE.MeshBasicMaterial({map: btex, color: new THREE.Color(0.78, 0.78, 0.78)}), BOARD, 0, 0, 0.31, false);
  // tree + presents + garland by the desk, wreaths on the window mullions
  const TREE = await A('polyfork/village-christmas-tree-54277a', {height: 12.5}, GAT, 19.2, 0.08, -21.5, 0.3);
  for (const [px, pz, id] of [
    [16.8, -19.6, 'present-a-cube'],
    [18.2, -18.4, 'present-b-rectangle'],
    [20.4, -18.9, 'present-a-round']
  ])
    await A('kenney/holiday-kit/' + id, {height: 1.3}, GAT, px, 0.08, pz, hash(px) * 3);
  await garland(GAT, 14, 3.4, -14.85, {len: 7, sag: 0});
  for (const gx of [-16.5, -5.5, 5.5]) await garland(GAT, gx, 19.2, -25.4, {len: 10.6, sag: 0});
  for (const wx of [-11, 0, 11]) await A('kenney/holiday-kit/wreath-decorated', {height: 2.6}, GAT, wx, 9.6, -25.4, 0);
  // newsstand at the left wall (the airport news / gift shop)
  let NEWS = null;
  if (newsstand) {
    NEWS = await A('polyfork/newsstand-6dfd65', {height: 2.3 * U}, GAT, -18.2, 0.08, 14, Math.PI / 2);
    noShadow(box(0.4, 2.2, 9.4, M(0x111316), GAT, -21.7, 10.6, 14));
    textPanel(E, GAT, newsName, {w: 9, h: 1.9, x: -21.45, y: 10.6, z: 14, ry: Math.PI / 2, bg: '#0f3b2a', fg: '#ffffff', font: 'bold 120px Arial', glow: 0.64});
  }
  // right wall: column + carpet border
  for (const lz of [-20, 6]) noShadow(box(2.2, 22, 2.2, M(0xc9c3b6), GAT, 20.9, 11, lz));

  // ---------- outside the gate windows: snowy apron, airliner, jet bridge, lights, sky backdrop
  const OUT = new THREE.Group();
  G.add(OUT);
  const snowM = M(0xe8eef6, {roughness: 0.95});
  const ground = mesh(new THREE.PlaneGeometry(240, 200), snowM, OUT, 0, 0.03, -46, false);
  ground.rotation.x = -Math.PI / 2;
  const apron = mesh(new THREE.PlaneGeometry(150, 40), PM('asphalt', 0x50555c, {repeat: [20, 6], tint: 0x50555c}), OUT, 0, 0.05, -50, false);
  apron.rotation.x = -Math.PI / 2;
  // plough lines and slush stripes on the apron
  for (let i = 0; i < 4; i++) noShadow(box(150, 0.05, 0.6 + hash(i) * 0.8, M(0x9aa2ac), OUT, 0, 0.08, -34 - i * 8 - hash(i + 3) * 2));
  noShadow(box(150, 0.06, 0.4, M(0xe0b42a), OUT, 0, 0.1, -46));
  let PLANE = null,
    BRIDGE = null;
  if (plane) {
    // nose-in to the gate windows, jet bridge from the window wall to the forward door
    PLANE = await A('polyfork/narrow-body-airliner-619183', {height: 22}, OUT, 0, 0, -71, 0);
    BRIDGE = await A('polyfork/jet-bridge-4f39c0', {width: 20}, OUT, 10.5, 0, -36, 2.17);
    BRIDGE.scale.y *= 1.8;
    BRIDGE.scale.z *= 1.8;
  }
  // apron flood-light masts (hand-built, warm heads, no glow sprites)
  const mastM = M(0x5a6068, {metalness: 0.5}),
    headM = new THREE.MeshStandardMaterial({color: 0xffe2b0, emissive: 0xffc070, emissiveIntensity: 0.6});
  for (const [mx, mz] of [
    [-44, -70],
    [40, -78],
    [-12, -96]
  ]) {
    box(0.8, 34, 0.8, mastM, OUT, mx, 17, mz);
    for (const s of [-1, 0, 1]) box(1.6, 1, 0.6, headM, OUT, mx + s * 1.8, 34, mz + 0.5).castShadow = false;
  }
  for (let i = 0; i < 26; i++) noShadow(box(0.5, 0.4, 0.5, new THREE.MeshBasicMaterial({color: i % 2 ? 0x5a7cff : 0xc8d4ff}), OUT, -100 + i * 8, 0.3, -104));
  const sky = cv(1024, 384, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#0a0f1e');
    gr.addColorStop(0.7, '#27324a');
    gr.addColorStop(1, '#4a5468');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    // distant terminal + tower silhouettes with lit windows
    g.fillStyle = '#121722';
    g.fillRect(0, h * 0.78, w, h * 0.22);
    g.fillRect(w * 0.62, h * 0.42, w * 0.025, h * 0.4);
    g.fillRect(w * 0.6, h * 0.36, w * 0.065, h * 0.07);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = hash(i) > 0.5 ? 'rgba(255,210,140,.7)' : 'rgba(200,220,255,.5)';
      g.fillRect(hash(i * 3) * w, h * (0.8 + hash(i * 7) * 0.15), 3, 2);
    }
    g.fillStyle = 'rgba(220,230,255,.35)';
    for (let i = 0; i < 500; i++) g.fillRect(hash(i * 11) * w, hash(i * 17) * h, 2, 2);
  });
  const back = mesh(new THREE.PlaneGeometry(260, 95), new THREE.MeshBasicMaterial({map: sky, fog: false}), OUT, 0, 44, -112, false);
  void back;

  // ================================================================== CURBSIDE
  let CARS = [];
  if (curb) {
    // ground: sidewalk under a canopy, road with slush
    const road = mesh(new THREE.PlaneGeometry(46, 26), PM('asphalt', 0x3a3e45, {repeat: [6, 4], tint: 0x3a3e45}), CUR, 0, 0.09, 19, false);
    road.rotation.x = -Math.PI / 2;
    for (let lx = -20; lx < 22; lx += 7) noShadow(box(3.6, 0.04, 0.35, M(0xd9d9d0), CUR, lx, 0.12, 19));
    noShadow(box(46, 0.6, 18.5, PM('concrete', 0xa9a8a2, {repeat: [6, 3], tint: 0xa9a8a2}), CUR, 0, 0.3, -3));
    noShadow(box(46, 0.62, 0.5, M(0xd8d6ce), CUR, 0, 0.31, 6.1));
    // terminal facade: interior glow plane at ground level, Polyfork bays above
    const inside = cv(1024, 256, (g, w, h) => {
      g.fillStyle = '#e9dcc0';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,.12)';
      for (let i = 0; i < 12; i++) g.fillRect(i * 90 + 20, 30, 50, 200);
      g.fillStyle = '#c9b48a';
      g.fillRect(0, h * 0.82, w, h * 0.18);
    });
    mesh(new THREE.PlaneGeometry(44, 10), new THREE.MeshBasicMaterial({map: inside, color: new THREE.Color(0.7, 0.68, 0.64)}), CUR, 0, 5.6, -12.4, false);
    for (let lx = -22; lx <= 22; lx += 5.5) noShadow(box(0.6, 10.2, 0.6, M(0x30353b, {metalness: 0.4}), CUR, lx, 5.7, -12));
    noShadow(box(44.6, 0.5, 0.7, M(0x30353b, {metalness: 0.4}), CUR, 0, 10.6, -12));
    for (let i = 0; i < 4; i++) {
      const b = await A('polyfork/curtain-wall-facade-bay-37ca55', {width: 11}, CUR, -16.5 + i * 11, 10.8, -12.2, 0);
      b.traverse(o => {
        if (o.isMesh && (/glass/.test(o.name) || /glass/.test(o.parent?.name || ''))) {
          o.material.color.setHex(0x34465c);
          o.material.emissive?.setHex(0x1c2430);
        }
      });
      noShadow(b);
    }
    noShadow(box(46, 30, 1, M(0x2b3038), CUR, 0, 15, -13.4));
    // name band + DEPARTURES
    noShadow(box(46, 4.2, 1.2, M(0x1a1d22), CUR, 0, 24, -12.2));
    textPanel(E, CUR, `${name}   ·   DEPARTURES`, {w: 40, h: 3.4, x: 0, y: 24, z: -11.55, bg: '#1a1d22', fg: '#ffffff', font: 'bold 120px Arial', glow: 0.62});
    // canopy with snow on top, columns, downlights
    noShadow(box(46, 0.9, 19, M(0x8a9098, {metalness: 0.4, roughness: 0.4}), CUR, 0, 10.4, -2.5));
    noShadow(box(45.6, 0.5, 18.6, snowM, CUR, 0, 11.05, -2.5));
    for (const lx of [-18, 0, 18]) box(1, 10, 1, M(0x5a6068, {metalness: 0.5}), CUR, lx, 5.3, 5.4);
    const dl = new THREE.MeshStandardMaterial({color: 0xfff2dc, emissive: 0xffe2b0, emissiveIntensity: 0.3});
    for (let lx = -18; lx <= 18; lx += 9) for (const lz of [-7, 1]) mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 16), dl, CUR, lx, 9.9, lz, false);
    await garland(CUR, -11, 21, -11.4, {len: 13});
    await garland(CUR, 11, 21, -11.4, {len: 13});
    for (const lx of [-18, 0, 18]) await A('kenney/holiday-kit/wreath-decorated', {height: 2.6}, CUR, lx, 7.6, 6, 0);
    // bollards, signs
    for (const lx of [-14, 14]) await A('polyfork/drop-off-bollard-run-228eeb', {width: 13.6}, CUR, lx, 0.6, 5.2, 0);
    const SIGNP = E.handmade(new THREE.Group(), 'drop-off sign');
    SIGNP.position.set(21, 0.6, 4.6);
    CUR.add(SIGNP);
    box(0.3, 8, 0.3, M(0x6a7078, {metalness: 0.6}), SIGNP, 0, 4, 0);
    textPanel(E, SIGNP, ['PASSENGER', 'DROP-OFF', 'ONLY', 'NO STANDING'], {w: 3.4, h: 4.4, x: 0, y: 6, z: 0.2, bg: '#f4f2ea', fg: '#c8102e', font: 'bold 120px Arial', border: '#c8102e', px: 512, glow: 0.6});
    // cars at the curb
    const car = async (id, lx, lz, ry, len) => {
      const c = await A('polyfork/' + id, {depth: len}, CUR, lx, 0.09, lz, ry);
      CARS.push(c);
      return c;
    };
    await car('family-crossover-suv-42027f', -11, 10.5, -Math.PI / 2, 4.58 * U);
    await car('city-taxi-eefa91', 9, 10.5, -Math.PI / 2, 4.4 * U);
    await car('family-minivan-924de0', -13, 20.5, -Math.PI / 2, 4.9 * U);
    // snow banks + luggage
    for (const [lx, lz, w, s] of [
      [-19, 7.2, 8, 3],
      [16, 7.2, 7, 8],
      [-4, 30, 18, 11],
      [17, 30, 12, 4]
    ]) {
      const d = makeSnowDrift(E, {w, d: 2.2, h: 1.2, seed: s});
      d.position.set(lx, 0.1, lz);
      CUR.add(d);
    }
    await A('polyfork/passenger-luggage-trolley-2e11d7', {height: 1.1 * U}, CUR, -6, 0.6, -6, 0.5);
    await A('polyfork/spinner-suitcase-1a55f1', {height: 0.92 * U}, CUR, 5, 0.6, 2, -0.3);
    await A('polyfork/suitcase-6c392f', {height: 0.45 * U}, CUR, 6.8, 0.6, 2.6, 0.2);
  }

  // ---------- falling snow (points, normal blending: no glow), outside the gate windows and over the curb
  let SNOW = null;
  if (snow) {
    const N = 2600,
      pos = new Float32Array(N * 3),
      base = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const curbSide = curb && i % 3 === 0;
      base[i * 3] = curbSide ? CX - 22 + hash(i * 3.1) * 44 : -80 + hash(i * 3.1) * 160;
      base[i * 3 + 1] = hash(i * 5.7) * 40;
      base[i * 3 + 2] = curbSide ? -10 + hash(i * 7.3) * 44 : -28 - hash(i * 7.3) * 80;
    }
    pos.set(base);
    const flake = cv(32, 32, (g, w) => {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(w / 2, w / 2, w * 0.42, 0, 7);
      g.fill();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    SNOW = new THREE.Points(geo, new THREE.PointsMaterial({color: 0xe8eef8, size: 0.22, map: flake, alphaTest: 0.4, transparent: true, opacity: 0.8, depthWrite: false}));
    SNOW.userData.base = base;
    SNOW.frustumCulled = false;
    G.add(SNOW);
  }

  // ---------- spots + named cameras (world space)
  const spots = {
    podium: W(SEC, -15, 0, -1.2), // passenger showing ID, faces -z (ry PI)
    agent: W(SEC, -15, 0, -8.6), // agent behind the podium, faces +z
    scanner: W(SEC, 1, 0, -9.2), // inside the body scanner (face +x: ry PI/2, arms raised)
    scannerAgent: W(SEC, 6.6, 0, -9.2),
    divest: W(SEC, -15, 0, -13.6), // in front of the roller table, loading bins (faces -z)
    xrayAgent: W(SEC, 6, 0, -13.2), // at the X-ray monitor
    entrance: W(SEC, -19, 0, 18),
    exit: W(SEC, 19.5, 0, -2), // corridor to the gates
    deskAgent: W(GAT, 14, 0, -18.8), // behind the gate desk, faces +z
    deskFront: W(GAT, 14, 0, -11.2),
    window: W(GAT, 4, 0, -22.5), // standing at the window looking out (ry PI)
    newsstand: W(GAT, -14.5, 0, 14), // at the newsstand counter (faces -x: ry -PI/2)
    tree: W(GAT, 16, 0, -14),
    curbDoor: W(CUR, 0, 0.6, -6),
    curbEdge: W(CUR, 2, 0.6, 3.6)
  };
  const cams = {
    securityWide: {pos: W(SEC, 3, 15, 34), look: W(SEC, -1, 4.5, -6), fov: 70},
    queueEye: {pos: W(SEC, 13, 5.6, 25), look: W(SEC, 4, 4.4, 6), fov: 60},
    queueSide: {pos: W(SEC, -19, 6.5, 27), look: W(SEC, 6, 4, 8), fov: 62},
    podium: {pos: W(SEC, -9.5, 5.8, 6), look: W(SEC, -15, 4.6, -4), fov: 55},
    xray: {pos: W(SEC, -10, 10, -1), look: W(SEC, -1, 3, -17.5), fov: 66},
    scanner: {pos: W(SEC, -7, 5.4, -3.5), look: W(SEC, 1, 4.8, -9.2), fov: 55},
    gateWide: {pos: W(GAT, 0, 9, 26), look: W(GAT, -2, 8, -14), fov: 70},
    gateWindow: {pos: W(GAT, -4, 5.5, -5.5), look: W(GAT, 6, 8, -60), fov: 60},
    board: {pos: W(GAT, -6.5, 10.5, 9), look: W(GAT, -6.5, 15.4, -6), fov: 52},
    desk: {pos: W(GAT, 8, 6, 0), look: W(GAT, 14, 6, -16), fov: 55},
    curbWide: {pos: W(CUR, 2, 12, 46), look: W(CUR, 0, 10, -8), fov: 70},
    curbEye: {pos: W(CUR, 13, 5, 23), look: W(CUR, -2, 5.5, -6), fov: 60},
    apron: {pos: W(GAT, 0, 30, -20), look: W(GAT, 0, 4, -60), fov: 70}
  };
  const view = (k, {dx = 0, dy = 0, dz = 0, fov} = {}) => {
    const c = cams[k];
    E.cam(c.pos.clone().add(V(dx, dy, dz)), c.look.clone().add(V(dx, dy, dz)), fov || c.fov);
  };

  // ---------- lighting presets (call in reset every frame)
  function light(mode = 'fluorescent') {
    const {sun, hemi, renderer} = E;
    E.mood('inside');
    scene.background = E.SKY.night;
    if (mode === 'night') {
      // curbside / outdoors at 4 a.m.: cold moonlight, warm canopy pools
      E.mood('night');
      sun.intensity = 0.7;
      hemi.intensity = 0.7;
      hemi.color.setHex(0x8fa0d8);
      scene.fog.color.setHex(0x1a2234);
      scene.fog.near = 60;
      scene.fog.far = 240;
      E.lights({p: W(CUR, -9, 8.5, 0), i: 18, c: 0xffc98a, d: 26}, {p: W(CUR, 9, 8.5, 0), i: 18, c: 0xffc98a, d: 26}, {p: W(GAT, -14, 18, -44), i: 16, c: 0xffd29a, d: 50});
      return;
    }
    // harsh overhead fluorescent: flat cool-white fill, a hard top light for shadows, slightly green
    hemi.color.setHex(mode === 'gate' ? 0xf4efe4 : 0xeaf3ec);
    hemi.groundColor.setHex(0x5a5e66);
    hemi.intensity = mode === 'gate' ? 1.45 : 1.75;
    sun.color.setHex(mode === 'gate' ? 0xfff3e0 : 0xf2fbf4);
    sun.intensity = mode === 'gate' ? 1.0 : 1.25;
    renderer.toneMappingExposure = 1;
    scene.fog.color.setHex(0x1c2434);
    scene.fog.near = 90;
    scene.fog.far = 300;
    E.lights({p: W(GAT, -14, 18, -44), i: 16, c: 0xffd29a, d: 50}, {p: W(GAT, 18, 9, -16), i: 10, c: 0xffd6a0, d: 16});
  }
  // per-frame: snow falls, one tube flickers (pure function of T)
  function tick(T = 0) {
    if (SNOW) {
      const p = SNOW.geometry.attributes.position.array,
        b = SNOW.userData.base;
      for (let i = 0; i < p.length; i += 3) {
        const ph = hash(i) * 6.28;
        p[i] = b[i] + Math.sin(T * 0.7 + ph) * 0.6;
        p[i + 1] = (((b[i + 1] - T * (2.2 + hash(i + 1) * 1.2)) % 40) + 40) % 40;
        p[i + 2] = b[i + 2];
      }
      SNOW.geometry.attributes.position.needsUpdate = true;
    }
    const fl = hash(Math.floor(T * 9)) > 0.82 ? 0.08 : 0.55;
    flickM.emissiveIntensity = fl;
  }
  tick(0);

  const q = i => {
    const s = queue[Math.max(0, Math.min(queue.length - 1, i))];
    return [s.p.x, s.p.z, s.ry];
  };
  return {
    G,
    X: x,
    U,
    SEC,
    GATE: GAT,
    CURB: curb ? CUR : null,
    OUT,
    zones: {security: x + SX, gate: x + GX, curb: curb ? x + CX : null},
    // security
    queue,
    q,
    POSTS,
    BELTS,
    PODIUM,
    XRAY,
    SCANNER,
    ARCH,
    BINS,
    CART,
    CLOCK,
    setClock: drawClock,
    setWait: t => waitPanel.userData.redraw(['WAIT TIME', t]),
    SADTREE,
    TROFFERS,
    toGates,
    // gate
    BOARD,
    BOARD_FACE,
    setRows,
    rows: () => boardRows,
    DESK,
    MON,
    setDesk: recolorDesk,
    SEATS,
    SEAT_ROWS,
    TREE,
    NEWS,
    PLANE,
    BRIDGE,
    // curb
    CARS,
    SNOW,
    spots,
    cams,
    view,
    light,
    fluorescent: () => light('fluorescent'),
    gateLight: () => light('gate'),
    night: () => light('night'),
    tick,
    LUGGAGE,
    // arms up for the body scanner
    scanPose: c => (c.RA.rotation.set(0, 0, 2.95), c.LA.rotation.set(0, 0, -2.95))
  };
}
