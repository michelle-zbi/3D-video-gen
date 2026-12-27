// timessquare.js: Times Square from the surveyed building footprints and roof heights (timessquare_data.js), with our own
// billboards, a One Times Square tower and the ball pole. Harvested from reels/timessquare (2026-12-27).
//
//   const TS = await makeTimesSquare(E, {x: 0, ads: [{t: ['HOLD IT'], bg: '#c8102e', fg: '#fff'}, ...]});
//   in a shot: TS.night(); or TS.day();   TS.show(T);      // moods; show() also turns the set on (it is transient)
//   TS.ROOF (Vector3, the tower's roof), TS.POLE {x, z, y0, y1}; put characters around (TS.X, 0), tower at -z, camera at +z.
// K = 3.4 units per metre. The tower is cut from 103 m to 74 m so the ball fits a 9:16 frame together with a face.
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {BLOCKS} from './timessquare_data.js';
const K = 3.4, OX = -573, OZ = -185; // the open crossing of Broadway and 7th Ave at 45th St -> our origin

export const DEFAULT_ADS = [
  {t: ['2027'], bg: '#12061f', fg: '#ffd23a'}, {t: ['HAPPY', 'NEW YEAR'], bg: '#c8102e', fg: '#fff'},
  {t: ['ICED', 'COFFEE'], bg: '#ff7a1a', fg: '#fff'}, {t: ['BROADWAY'], bg: '#081b4a', fg: '#7fd6ff'},
  {t: ['LIVE'], bg: '#e6007a', fg: '#fff'}, {t: ['PIZZA', '$9'], bg: '#ffd23a', fg: '#c8102e'}
];

export async function makeTimesSquare(E, {x = 0, ads = DEFAULT_ADS, towerH = 74, poleH = 44} = {}) {
  const {THREE, scene, cv, box, M, mesh, V, hash} = E;
  const G = new THREE.Group();
  scene.add(G);
  G.position.x = x;
  E.transient(G);
  E.camera.near = 0.3; // the canyon is 2,000 units deep (engine default far = 900)
  E.camera.far = 3600;
  E.camera.updateProjectionMatrix();
  const lx = mx => -(mx - OX) * K, lz = mz => -(mz - OZ) * K; // half turn: south (the tower) becomes -z

  // ---------- facades: one window texture pair per style, uv in metres / 24
  const TILE = 24, styles = [
    {wall: '#8f8478', glass: '#1d2430', cols: 8, rows: 6, w: 0.5, h: 0.58, lit: 0.28}, // stone, punched windows
    {wall: '#343d49', glass: '#141c28', cols: 14, rows: 7, w: 0.86, h: 0.78, lit: 0.3}, // curtain wall
    {wall: '#7a4d3c', glass: '#1a1d26', cols: 9, rows: 7, w: 0.42, h: 0.55, lit: 0.26}, // brick
    {wall: '#b9bcc0', glass: '#22303f', cols: 12, rows: 6, w: 1.0, h: 0.55, lit: 0.32} // ribbon windows
  ];
  const facade = styles.map((s, si) => {
    const paint = emissive => {
      const t = cv(1024, 1024, (g, W, H) => {
        g.fillStyle = emissive ? '#000' : s.wall;
        g.fillRect(0, 0, W, H);
        const cw = W / s.cols, ch = H / s.rows;
        for (let i = 0; i < s.cols; i++)
          for (let j = 0; j < s.rows; j++) {
            const h = hash(i * 13.1 + j * 71.7 + si * 311), on = h < s.lit;
            g.fillStyle = emissive ? (on ? ['#ffd79a', '#ffe9c4', '#cfe4ff', '#ffc070'][Math.floor(h * 97) % 4] : '#05070c') : s.glass;
            g.globalAlpha = emissive && on ? 0.35 + 0.65 * hash(h * 999) : 1;
            g.fillRect((i + (1 - s.w) / 2) * cw, (j + (1 - s.h) / 2) * ch, cw * s.w, ch * s.h);
            g.globalAlpha = 1;
          }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      return t;
    };
    return new THREE.MeshStandardMaterial({map: paint(false), emissiveMap: paint(true), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.7, side: THREE.DoubleSide});
  });
  const quads = styles.map(() => ({p: [], n: [], u: []})), roofs = [], walls = [];
  const inPlaza = (mx, mz) => mz > -430 && mz < 10 && (Math.abs(mx - (-630.5 + ((mz + 402.4) / 402.5) * 97.7)) < 22 || Math.abs(mx + 584) < 20);
  BLOCKS.forEach(([h, ...rings], bi) => {
    const c0 = rings[0], cx = c0.filter((_, i) => !(i % 2)).reduce((a, b) => a + b) / (c0.length / 2), cz = c0.filter((_, i) => i % 2).reduce((a, b) => a + b) / (c0.length / 2);
    if (cz > -14 && Math.abs(cx + 565) < 62) return; // open sky behind the ball (a real tower stands there)
    const q = quads[Math.floor(hash(bi * 3.3 + 1) * styles.length)], u0 = hash(bi) * 8;
    for (const r of rings) {
      const n = r.length / 2;
      let area = 0;
      for (let i = 0; i < n; i++) area += r[2 * i] * r[2 * ((i + 1) % n) + 1] - r[2 * ((i + 1) % n)] * r[2 * i + 1];
      const sgn = Math.sign(area) || 1;
      let d = u0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = r[2 * i], az = r[2 * i + 1], bx = r[2 * j], bz = r[2 * j + 1], len = Math.hypot(bx - ax, bz - az);
        if (len < 0.3) continue;
        const nx = (sgn * (bz - az)) / len, nz = (-sgn * (bx - ax)) / len; // outward, metres frame
        const A = [lx(ax), 0, lz(az)], B = [lx(bx), 0, lz(bz)], y = h * K;
        q.p.push(...A, ...B, B[0], y, B[2], ...A, B[0], y, B[2], A[0], y, A[2]);
        for (let k = 0; k < 6; k++) q.n.push(-nx, 0, -nz);
        const u1 = d / TILE, u2 = (d + len) / TILE, v = h / TILE;
        q.u.push(u1, 0, u2, 0, u2, v, u1, 0, u2, v, u1, v);
        d += len;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        if (len > 7 && h > 12 && inPlaza(mx + nx * 9, mz + nz * 9)) walls.push({mx, mz, nx, nz, len, h, id: walls.length});
      }
      const sh = new THREE.Shape(Array.from({length: n}, (_, i) => new THREE.Vector2(lx(r[2 * i]), -lz(r[2 * i + 1]))));
      const rg = new THREE.ShapeGeometry(sh);
      rg.rotateX(-Math.PI / 2);
      rg.translate(0, h * K, 0);
      roofs.push(rg.toNonIndexed());
    }
  });
  quads.forEach((q, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2));
    const m = new THREE.Mesh(g, facade[i]);
    m.name = 'ts:buildings';
    G.add(m);
  });
  const roofM = new THREE.Mesh(mergeGeometries(roofs), M(0x3a3c42, {roughness: 1, side: THREE.DoubleSide}));
  G.add(roofM);

  // ---------- billboards
  const adTex = ads.map((a, i) => [0.62, 1.7].map(ratio => cv(768, Math.round(768 * ratio), (g, W, H) => {
    const bg = g.createLinearGradient(0, 0, W * 0.5, H);
    bg.addColorStop(0, a.bg);
    bg.addColorStop(1, a.bg2 || a.bg);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.16;
    g.fillStyle = a.fg;
    for (let k = 0; k < 7; k++) { // soft shapes so a board is not a flat colour
      g.beginPath();
      g.arc(hash(i * 9 + k) * W, hash(i * 5 + k * 3) * H, (0.08 + 0.2 * hash(i + k * 7)) * W, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = a.fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = (H * 0.82) / a.t.length;
    g.font = `900 100px "Arial Black",Arial`;
    size = Math.min(size, ...a.t.map(t => (100 * W * 0.88) / g.measureText(t).width));
    g.font = `900 ${size}px "Arial Black",Arial`;
    a.t.forEach((t, k) => g.fillText(t, W / 2, H / 2 + (k - (a.t.length - 1) / 2) * size * 1.05));
  })));
  const adM = adTex.map(p => p.map(t => new THREE.MeshBasicMaterial({map: t, toneMapped: false, fog: false})));
  const frameM = M(0x0c0d11, {roughness: 0.6});
  let ai = 0;
  const board = (px, py, pz, w, h, ry, k = ai++) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), adM[k % ads.length][h > w * 1.15 ? 1 : 0]);
    m.position.set(px, py, pz);
    m.rotation.y = ry;
    m.name = 'ts:billboard';
    G.add(m);
    const fr = box(w + 1.4, h + 1.4, 1.2, frameM, G, px - Math.sin(ry) * 0.8, py, pz - Math.cos(ry) * 0.8);
    fr.rotation.y = ry;
    fr.castShadow = false;
    return m;
  };
  for (const w of walls) {
    const ry = Math.atan2(-w.nx, -w.nz), px = lx(w.mx + w.nx * 0.9), pz = lz(w.mz + w.nz * 0.9), W = Math.min(w.len * 0.92, 30);
    // shop strip at street level, then two or three tiers of screens
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w.len * K * 0.98, 4.2 * K), new THREE.MeshBasicMaterial({color: [0xffe2b0, 0xbfe3ff, 0xffc0d8, 0xfff2d0][w.id % 4], toneMapped: true}));
    strip.position.set(px, 2.3 * K, pz);
    strip.rotation.y = ry;
    G.add(strip);
    let y = 6.5;
    for (let t = 0; t < 4 && y < Math.min(w.h - 7, 58); t++) {
      const tall = hash(w.id * 7 + t) < 0.3, h = Math.min(tall ? 20 : W * 0.55, w.h - y - 1, 20);
      if (h < 5) break;
      board(px, (y + h / 2) * K, pz, W * K, h * K, ry, Math.floor(hash(w.id * 3.7 + t * 1.9) * ads.length));
      y += h + 1.6;
    }
  }

  // ---------- One Times Square: narrow prow, stacked screens, roof deck, numerals, pole
  const tx = lx(-565.5), tzF = lz(-57), TW = 15 * K, TD = 30 * K, H = towerH * K;
  box(TW, H, TD, M(0x23262d, {roughness: 0.5, metalness: 0.4}), G, tx, H / 2, tzF - TD / 2);
  const front = [], tiers = [[8, 13], [22.5, 13], [37, 13], [51.5, 13], [65, 11]];
  tiers.forEach(([y, h], i) => front.push(board(tx, (y + h / 2 - 4) * K, tzF + 1.4, TW * 0.94, h * K, 0, i)));
  for (const s of [-1, 1]) tiers.forEach(([y, h], i) => board(tx + s * (TW / 2 + 1.4), (y + h / 2 - 4) * K, tzF - TD / 2, TD * 0.9, h * K, (s * Math.PI) / 2, i + 2 + s));
  box(TW + 5, 2.4, TD + 5, M(0x3a3e47), G, tx, H + 1.2, tzF - TD / 2);
  for (const s of [-1, 1]) box(0.6, 4, TD + 4, M(0x9aa0aa, {metalness: 0.7}), G, tx + s * (TW / 2 + 2), H + 4, tzF - TD / 2);
  const POLE = {x: x + tx, z: tzF - 16, y0: H + 2.4, y1: H + poleH * K};
  mesh(new THREE.CylinderGeometry(1.1, 1.5, poleH * K, 14), M(0xdfe4ea, {metalness: 0.85, roughness: 0.25}), G, tx, H + (poleH * K) / 2, tzF - 16);
  mesh(new THREE.SphereGeometry(2, 14, 10), M(0xffd23a, {metalness: 0.7, roughness: 0.3}), G, tx, POLE.y1 + 1.4, tzF - 16);
  const yearT = cv(1024, 400, (g, W, h) => {
    g.font = '900 380px "Arial Black",Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff3c0';
    g.fillText('2027', W / 2, h / 2 + 14, W * 0.98);
  });
  const year = new THREE.Mesh(new THREE.PlaneGeometry(TW * 0.98, TW * 0.38), new THREE.MeshBasicMaterial({map: yearT, transparent: true, toneMapped: false, color: new THREE.Color(1.15, 1.1, 0.95)}));
  year.position.set(tx, H + 2.4 + TW * 0.2, tzF + 1.2);
  G.add(year);

  // ---------- street
  const road = cv(1024, 1024, (g, W) => {
    g.fillStyle = '#34363b';
    g.fillRect(0, 0, W, W);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = hash(i) < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)';
      g.fillRect(hash(i * 1.3) * W, hash(i * 2.1) * W, 3, 3);
    }
  });
  road.wrapS = road.wrapT = THREE.RepeatWrapping;
  road.repeat.set(60, 60);
  const gm = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({map: road, roughness: 0.55, metalness: 0.1}));
  gm.rotation.x = -Math.PI / 2;
  gm.receiveShadow = true;
  gm.name = 'ts:street';
  G.add(gm);
  for (let i = -9; i <= 9; i++) box(2.2, 0.05, 11, 0xd9d9d2, G, i * 4.4, 0.03, -34).castShadow = false;

  const SKY = {
    night: cv(8, 512, (g, w, h) => {
      const l = g.createLinearGradient(0, 0, 0, h);
      l.addColorStop(0, '#05070f');
      l.addColorStop(0.6, '#141a35');
      l.addColorStop(1, '#4a2f5c');
      g.fillStyle = l;
      g.fillRect(0, 0, w, h);
    }),
    day: cv(8, 512, (g, w, h) => {
      const l = g.createLinearGradient(0, 0, 0, h);
      l.addColorStop(0, '#6f9fc9');
      l.addColorStop(1, '#dfe6ea');
      g.fillStyle = l;
      g.fillRect(0, 0, w, h);
    })
  };
  const screens = k => adM.forEach(p => p.forEach(m => m.color.setScalar(k)));
  return {
    G, X: x, K, POLE, ROOF: V(x + tx, H + 2.4, tzF - 16), front, board,
    /** metres (survey frame) -> [x, z] in our world */
    W: (mx, mz) => [x + lx(mx), lz(mz)],
    night() {
      E.mood('night');
      scene.background = SKY.night;
      scene.fog.color.setHex(0x1c1a38);
      scene.fog.near = 500;
      scene.fog.far = 2600;
      E.hemi.color.setHex(0xb9b4ff);
      E.hemi.groundColor.setHex(0xff9a6a); // light bouncing up off the screens and the street
      E.hemi.intensity = 1.25;
      E.sun.color.setHex(0xffe0f0);
      E.sun.intensity = 1.5;
      for (const m of facade) ((m.emissiveIntensity = 0.85), m.color.setHex(0x6a6f8c));
      roofM.material.color.setHex(0x15161c);
      screens(0.92);
      G.visible = true;
    },
    day() {
      E.mood('day');
      scene.background = SKY.day;
      scene.fog.color.setHex(0xcfdce6);
      scene.fog.near = 400;
      scene.fog.far = 3000;
      for (const m of facade) ((m.emissiveIntensity = 0.18), m.color.setHex(0xffffff));
      roofM.material.color.setHex(0x55575e);
      screens(0.86);
      G.visible = true;
    }
  };
}

/** A run of the steel crowd barriers ("the pen") from (x0, z0) to (x1, z1). One mesh; 7 units per section. */
export function makeBarricades(E, runs, {h = 3.6} = {}) {
  const {THREE, scene, M} = E, parts = [];
  const tube = (r, a, b) => {
    const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    g.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
    parts.push(g);
  };
  const V = E.V;
  for (const [x0, z0, x1, z1] of runs) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 7)), dx = (x1 - x0) / n, dz = (z1 - z0) / n;
    for (let i = 0; i < n; i++) {
      const p = (k, y) => V(x0 + dx * (i + 0.02 + k * 0.96), y, z0 + dz * (i + 0.02 + k * 0.96));
      tube(0.13, p(0, h), p(1, h));
      tube(0.1, p(0, 0.7), p(1, 0.7));
      tube(0.13, p(0, 0), p(0, h));
      tube(0.13, p(1, 0), p(1, h));
      for (let k = 1; k < 12; k++) tube(0.055, p(k / 12, 0.7), p(k / 12, h));
    }
  }
  const m = new THREE.Mesh(mergeGeometries(parts), M(0xc4c9d1, {metalness: 0.8, roughness: 0.35}));
  m.castShadow = true;
  m.name = 'barricades';
  scene.add(m);
  E.transient(m);
  return E.handmade(m, 'crowd barrier');
}
