// holiday_props.js: Christmas / New Year hand props and small set props, plus hold() to put one in a character's hand.
//
//   import * as HP from '/reelkit/props/holiday_props.js';
//   const GIFT = await HP.giftBox(E, {name: 'KYLE'});          // every factory is async and returns a THREE.Group (added to the scene)
//   in a shot: HP.hold(E, KYLE, GIFT, {arm: 'both'});           // after posing; sets the arm pose unless pose: false
//              HP.hold(E, MOM, MUG);                             // right hand, arm forward, prop upright
//   SPARK.update(T); POPPER.burst(k 0..1);                       // the two animated ones
//
// Origin of every prop: bottom centre, front +z, sizes in studs (a character is 5.9 tall). obj.userData.grip is the
// local point the hand holds. Sources: Kenney holiday-kit / food-kit and oga CC0 models where the catalog had one
// (gift box, candy cane, cookies + plate, milk glass, mug), Polyfork for the ornament ball (not redistributable:
// lives in gitignored assets/), hand-built (E.handmade) for the rest. Only the sparkler glows.
const RED = 0xc8102e,
  GREEN = 0x1d6b3a,
  CREAM = 0xf3ede0,
  GOLD = 0xe2b33c;
const HAND = "'Marker Felt', 'Chalkboard SE', 'Bradley Hand', 'Comic Sans MS', cursive";

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function root(E, name, grip = [0, 0, 0]) {
  const g = new E.THREE.Group();
  g.name = name;
  g.userData.grip = new E.THREE.Vector3(...grip);
  E.scene.add(g);
  return g;
}
// load a catalog model, bottom-centred on the origin
async function kit(E, id, o) {
  const {THREE} = E;
  const m = await E.A(id, o);
  m.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(m),
    c = b.getCenter(new THREE.Vector3());
  m.position.x -= c.x;
  m.position.z -= c.z;
  m.position.y -= b.min.y;
  const w = new THREE.Group();
  w.add(m);
  w.userData.size = b.getSize(new THREE.Vector3());
  return w;
}
function fitText(g, text, maxW, px, font) {
  let s = px;
  do g.font = font.replace('{px}', s);
  while (g.measureText(text).width > maxW && --s > 8);
  return s;
}
function lathe(THREE, pts, seg = 32) {
  return new THREE.LatheGeometry(
    pts.map(([x, y]) => new THREE.Vector2(x, y)),
    seg
  );
}

// ---------------------------------------------------------------------------------------------- gift box (kit + tag)
/** Kenney present (variant 'a' white/red, 'b' green/gold) with a hand-written name tag on the front. */
export async function giftBox(E, {name = 'KYLE', to = 'To:', from = '', variant = 'a', size = 1.6, shape = 'cube', tag = CREAM} = {}) {
  const {THREE, M, mesh, cv} = E;
  const g = root(E, 'gift');
  const m = await kit(E, `kenney/holiday-kit/present-${variant}-${shape}`, {width: size, keepMaterials: true});
  g.add(m);
  const S = m.userData.size;
  // tag card hanging on the front face, tied to the ribbon at the top edge
  const tg = new THREE.Group();
  tg.position.set(size * 0.2, S.y * 0.66, S.z / 2 + 0.035);
  tg.rotation.z = -0.22;
  g.add(tg);
  const tw = 0.86,
    th = 0.5;
  const tex = cv(512, 300, (x, w, h) => {
    x.fillStyle = '#' + new THREE.Color(tag).getHexString();
    x.beginPath();
    x.moveTo(70, 0);
    x.lineTo(w, 0);
    x.lineTo(w, h);
    x.lineTo(70, h);
    x.lineTo(0, h / 2);
    x.closePath();
    x.fill();
    x.strokeStyle = '#b8a888';
    x.lineWidth = 6;
    x.stroke();
    x.fillStyle = '#6a5a4a';
    x.beginPath();
    x.arc(58, h / 2, 16, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#1a1a2a';
    x.textBaseline = 'middle';
    x.font = `46px ${HAND}`;
    x.fillText(to, 100, from ? 70 : 92);
    fitText(x, name, 380, 120, `{px}px ${HAND}`);
    x.fillStyle = '#b0101e';
    x.fillText(name, 110, from ? 165 : 190);
    if (from) {
      x.fillStyle = '#1a1a2a';
      x.font = `40px ${HAND}`;
      x.fillText('From: ' + from, 110, 255);
    }
  });
  mesh(new THREE.PlaneGeometry(tw, th), new THREE.MeshStandardMaterial({map: tex, alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide}), tg, tw / 2, 0, 0, false);
  // string from the tag hole up to the ribbon knot on top
  const top = new THREE.Vector3(0, S.y * 0.98, S.z * 0.3),
    hole = new THREE.Vector3(size * 0.2 + 0.1 * Math.cos(-0.22), S.y * 0.66 + 0.1 * Math.sin(-0.22), S.z / 2 + 0.04);
  const str = new THREE.CatmullRomCurve3([hole, new THREE.Vector3(hole.x * 0.5, S.y * 0.9, S.z / 2 + 0.06), new THREE.Vector3(0, S.y + 0.02, S.z / 2), top]);
  mesh(new THREE.TubeGeometry(str, 20, 0.012, 5, false), M(0xb0101e), g, 0, 0, 0, false);
  g.userData.grip.set(0, S.y * 0.5, 0);
  g.userData.tag = tg;
  E.handmade(g, 'gift box: Kenney present + name tag "' + name + '"');
  return g;
}

/** Wrapping paper roll (pattern 'trees' | 'stripes' | 'snowflakes') with a loose flap; horizontal along x, or upright. */
export async function wrappingRoll(E, {pattern = 'trees', base = RED, ink = CREAM, length = 2.4, radius = 0.2, upright = false} = {}) {
  const {THREE, cv, mesh} = E;
  const g = root(E, 'wrappingRoll');
  const hex = c => '#' + new THREE.Color(c).getHexString();
  const paint = (x, w, h) => {
    x.fillStyle = hex(base);
    x.fillRect(0, 0, w, h);
    x.fillStyle = hex(ink);
    if (pattern === 'stripes') {
      x.save();
      x.rotate(-0.7);
      for (let i = -20; i < 40; i++) x.fillRect(i * 48, -w, 20, w * 3);
      x.restore();
    } else {
      for (let r = 0; r < 6; r++)
        for (let k = 0; k < 8; k++) {
          const cx = k * 64 + (r % 2) * 32 + 16,
            cy = r * 64 + 32;
          if (pattern === 'trees') {
            x.fillStyle = r % 2 ? hex(ink) : '#2f8a4a';
            x.beginPath();
            x.moveTo(cx, cy - 22);
            x.lineTo(cx + 15, cy + 14);
            x.lineTo(cx - 15, cy + 14);
            x.closePath();
            x.fill();
            x.fillStyle = '#e2b33c';
            x.fillRect(cx - 3, cy - 27, 6, 6);
          } else {
            x.strokeStyle = hex(ink);
            x.lineWidth = 4;
            for (let a = 0; a < 3; a++) {
              x.beginPath();
              x.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
              x.lineTo(cx - Math.cos(a) * 16, cy - Math.sin(a) * 16);
              x.stroke();
            }
          }
        }
    }
  };
  const side = cv(512, 384, paint);
  side.wrapS = side.wrapT = THREE.RepeatWrapping;
  side.repeat.set(2, (length / (2 * Math.PI * radius)) * 0.8);
  side.rotation = Math.PI / 2;
  const end = cv(256, 256, (x, w, h) => {
    x.fillStyle = hex(base);
    x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(0,0,0,.35)';
    x.lineWidth = 2;
    for (let r = 50; r < 128; r += 7) {
      x.beginPath();
      x.arc(128, 128, r, 0, Math.PI * 2);
      x.stroke();
    }
    x.fillStyle = '#b08a58';
    x.beginPath();
    x.arc(128, 128, 50, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#3a2a1a';
    x.beginPath();
    x.arc(128, 128, 38, 0, Math.PI * 2);
    x.fill();
  });
  const sideM = new THREE.MeshStandardMaterial({map: side, roughness: 0.55, metalness: 0.1}),
    endM = new THREE.MeshStandardMaterial({map: end, roughness: 0.8});
  const holder = new THREE.Group();
  g.add(holder);
  const roll = mesh(new THREE.CylinderGeometry(radius, radius, length, 32), [sideM, endM, endM], holder, 0, 0, 0);
  roll.rotation.z = Math.PI / 2;
  // the loose flap: a strip leaving the roll tangentially and curling down
  const flap = new THREE.PlaneGeometry(length * 0.98, 0.9, 1, 12);
  const p = flap.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (0.45 - p.getY(i)) / 0.9; // 0 at the roll, 1 at the free edge
    p.setXYZ(i, p.getX(i), -t * 0.75 - t * t * 0.05, radius + t * 0.25 - t * t * 0.18);
  }
  flap.computeVertexNormals();
  const flapTex = cv(512, 384, paint);
  mesh(flap, new THREE.MeshStandardMaterial({map: flapTex, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide}), holder, 0, 0, 0);
  if (upright) {
    holder.rotation.z = Math.PI / 2;
    holder.position.y = length / 2;
    g.userData.grip.set(0, length * 0.55, 0);
  } else {
    holder.position.y = radius;
    g.userData.grip.set(0, radius, 0);
  }
  E.handmade(g, 'wrapping paper roll');
  return g;
}

// ---------------------------------------------------------------------------------------------- food and drink
/** Kenney plate with oga chocolate-chip cookies and a Kenney gingerbread cookie (all CC0 kit models). */
export async function cookiePlate(E, {width = 1.6, n = 5} = {}) {
  const g = root(E, 'cookiePlate');
  const plate = await kit(E, 'kenney/food-kit/plate', {width});
  g.add(plate);
  const top = plate.userData.size.y;
  const r = rng(13);
  for (let i = 0; i < n; i++) {
    const ck = await kit(E, 'oga/tiny-treats-baked-goods/cookie', {width: width * 0.3});
    const a = (i / n) * Math.PI * 2 + 0.3,
      d = width * 0.27;
    ck.position.set(Math.cos(a) * d, top * 0.6 + (i % 2) * 0.02, Math.sin(a) * d);
    ck.rotation.set((r() - 0.5) * 0.2, r() * 6, (r() - 0.5) * 0.25);
    g.add(ck);
  }
  const gb = await kit(E, 'kenney/food-kit/ginger-bread', {width: width * 0.42});
  gb.position.set(0, top * 0.6 + 0.12, 0);
  gb.rotation.y = 0.4;
  g.add(gb);
  g.userData.grip.set(0, 0.05, 0);
  return g;
}

/** Glass of milk: Kenney food-kit glass (white, reads as full of milk). */
export async function milkGlass(E, {height = 0.85} = {}) {
  const g = root(E, 'milkGlass');
  const m = await kit(E, 'kenney/food-kit/glass', {height: height * 0.86});
  g.add(m);
  // a clear glass around the white Kenney glass, so the white reads as milk inside a glass
  const S = m.userData.size;
  const gl = E.mesh(
    new E.THREE.CylinderGeometry(S.x * 0.56, S.x * 0.5, height, 32, 1, true),
    new E.THREE.MeshStandardMaterial({color: 0xeef6fb, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: E.THREE.DoubleSide}),
    g, 0, height / 2, 0, false
  );
  gl.renderOrder = 2;
  E.mesh(new E.THREE.TorusGeometry(S.x * 0.56, 0.008, 6, 32), E.M(0xffffff, {roughness: 0.1, transparent: true, opacity: 0.7}), g, 0, height, 0, false).rotation.x = Math.PI / 2;
  E.handmade(g, 'glass of milk (Kenney glass + clear glass shell)');
  g.userData.grip.set(0, height * 0.45, 0);
  return g;
}

/** Holiday mug (oga CC0 mug, recoloured) with eggnog or cocoa, whipped cream, and nutmeg or marshmallows + a candy cane. */
export async function mug(E, {drink = 'eggnog', color = RED, whip = true, height = 0.8} = {}) {
  const {THREE, M, mesh} = E;
  const g = root(E, 'mug');
  const m = await kit(E, 'oga/mug-glass-plate-knife/mug', {height});
  m.traverse(o => {
    if (o.isMesh) o.material.color?.setHex(color);
  });
  g.add(m);
  const S = m.userData.size;
  const rIn = Math.min(S.x, S.z) * 0.5 * 0.86;
  // which side the handle is on: the wider axis
  const liquid = drink === 'cocoa' ? 0x5a3220 : 0xf0dca0;
  mesh(new THREE.CircleGeometry(rIn, 28), M(liquid, {roughness: 0.25}), g, 0, height * 0.9, 0).rotation.x = -Math.PI / 2;
  const cream = M(0xfbf8f0, {roughness: 0.85});
  const top = height * 0.9;
  if (whip) {
    const w = new THREE.Group();
    w.position.y = top;
    g.add(w);
    for (const [r, y] of [
      [rIn * 0.95, 0.06],
      [rIn * 0.72, 0.17],
      [rIn * 0.48, 0.27]
    ]) {
      const t = mesh(new THREE.TorusGeometry(r * 0.75, r * 0.3, 10, 24), cream, w, 0, y, 0);
      t.rotation.x = Math.PI / 2;
    }
    const tip = mesh(new THREE.ConeGeometry(rIn * 0.25, rIn * 0.5, 12), cream, w, 0.02, 0.4, 0);
    tip.rotation.z = -0.3;
    if (drink === 'cocoa') {
      const r = rng(3);
      for (let i = 0; i < 6; i++) {
        const a = r() * 6.28,
          d = rIn * (0.55 + r() * 0.3);
        const mm = E.rbox(0.1, 0.1, 0.1, M(0xfffdf6, {roughness: 0.9}), w, Math.cos(a) * d, 0.1 + r() * 0.08, Math.sin(a) * d, 0.03);
        mm.rotation.set(r() * 3, r() * 3, r() * 3);
      }
    } else {
      const r = rng(4),
        nut = M(0x7a4a22, {roughness: 1});
      for (let i = 0; i < 24; i++) {
        const a = r() * 6.28,
          d = r() * rIn * 0.6;
        E.box(0.025, 0.012, 0.025, nut, w, Math.cos(a) * d, 0.33 - d * 0.35, Math.sin(a) * d);
      }
    }
  }
  if (drink === 'cocoa') {
    const cane = await candyCane(E, {height: height * 0.6});
    E.scene.remove(cane);
    cane.position.set(-rIn * 0.85, top - height * 0.2, 0.05);
    cane.rotation.set(0, 0.25, 0.25);
    g.add(cane);
  }
  g.userData.grip.set(0, height * 0.45, 0);
  E.handmade(g, 'mug of ' + drink + ' (oga mug + hand-built cream)');
  return g;
}

/** Champagne bottle: dark green glass, gold foil neck, cream label with text. open: no foil cap, a dark mouth. */
export async function champagneBottle(E, {label = 'BRUT', sub = 'CHAMPAGNE', glass = 0x163a24, foil = GOLD, open = false, height = 2.2} = {}) {
  const {THREE, M, mesh, cv} = E;
  const g = root(E, 'champagneBottle');
  const k = height / 2.2;
  const body = [
    [0, 0],
    [0.29, 0],
    [0.33, 0.04],
    [0.34, 0.2],
    [0.34, 1.12],
    [0.31, 1.3],
    [0.22, 1.48],
    [0.14, 1.62],
    [0.12, 1.98],
    [0.14, 2.02],
    [0.14, 2.08],
    [0.1, 2.1],
    [0.08, 2.04],
    [0.0, 1.9]
  ].map(([x, y]) => [x * k, y * k]);
  const glassM = M(glass, {roughness: 0.12, metalness: 0.25});
  mesh(lathe(THREE, body, 36), glassM, g, 0, 0, 0);
  const foilM = M(foil, {roughness: 0.32, metalness: 0.75});
  const fTop = open ? 1.86 : 2.16;
  const fp = [
    [0.0, fTop],
    [0.155, fTop],
    [0.16, fTop - 0.1],
    [0.135, 1.9],
    [0.13, 1.66],
    [0.2, 1.52],
    [0.0, 1.52]
  ];
  mesh(lathe(THREE, open ? fp.slice(1) : fp, 32).scale(k, k, k), foilM, g, 0, 0, 0);
  // body label: a band of cylinder facing +z
  const tex = cv(512, 320, (x, w, h) => {
    x.fillStyle = '#f2ead6';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#b8902c';
    x.lineWidth = 10;
    x.strokeRect(14, 14, w - 28, h - 28);
    x.fillStyle = '#141414';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    fitText(x, label, 380, 130, '700 {px}px Georgia, "Times New Roman", serif');
    x.fillText(label, w / 2, h * 0.48);
    x.font = '600 36px Georgia, serif';
    x.fillStyle = '#8a6a1c';
    x.fillText(sub, w / 2, h * 0.8);
  });
  const lab = mesh(
    new THREE.CylinderGeometry(0.345 * k, 0.345 * k, 0.6 * k, 32, 1, true, -1.1, 2.2),
    new THREE.MeshStandardMaterial({map: tex, roughness: 0.7, side: THREE.DoubleSide}),
    g,
    0,
    0.7 * k,
    0
  );
  void lab;
  mesh(new THREE.CylinderGeometry(0.2 * k, 0.22 * k, 0.12 * k, 24, 1, true), new THREE.MeshStandardMaterial({color: 0xf2ead6, roughness: 0.7, side: THREE.DoubleSide}), g, 0, 1.47 * k, 0);
  g.userData.grip.set(0, 0.85 * k, 0);
  E.handmade(g, 'champagne bottle');
  return g;
}

/** Champagne flute: clear glass on a stem, gold wine with a few bubbles. fill 0..1. */
export async function champagneFlute(E, {fill = 0.75, height = 1.3, wine = 0xe8c55a} = {}) {
  const {THREE, M, mesh} = E;
  const g = root(E, 'flute');
  const k = height / 1.35;
  const outer = [
    [0, 0],
    [0.24, 0],
    [0.25, 0.025],
    [0.06, 0.05],
    [0.03, 0.09],
    [0.03, 0.55],
    [0.07, 0.63],
    [0.14, 0.82],
    [0.165, 1.05],
    [0.17, 1.35]
  ].map(([x, y]) => [x * k, y * k]);
  const glassM = new THREE.MeshStandardMaterial({color: 0xe8f2f8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide});
  const gl = mesh(lathe(THREE, outer, 32), glassM, g, 0, 0, 0);
  gl.renderOrder = 2;
  // rim highlight so the clear glass reads
  mesh(new THREE.TorusGeometry(0.17 * k, 0.008, 6, 32), M(0xffffff, {roughness: 0.1, transparent: true, opacity: 0.7}), g, 0, 1.35 * k, 0).rotation.x = Math.PI / 2;
  const y0 = 0.63,
    y1 = y0 + (1.33 - y0) * fill;
  const rAt = y => (y < 0.82 ? 0.07 + ((y - 0.63) / 0.19) * 0.07 : y < 1.05 ? 0.14 + ((y - 0.82) / 0.23) * 0.025 : 0.165) - 0.012;
  const pts = [[0, y0 + 0.01]];
  for (let i = 0; i <= 10; i++) {
    const y = y0 + 0.01 + ((y1 - y0 - 0.01) * i) / 10;
    pts.push([rAt(y), y]);
  }
  pts.push([0, y1]);
  const liq = mesh(lathe(THREE, pts.map(([x, y]) => [x * k, y * k]), 28), M(wine, {roughness: 0.1, transparent: true, opacity: 0.85}), g, 0, 0, 0);
  liq.renderOrder = 1;
  const r = rng(8),
    bub = M(0xfff6d8, {roughness: 0.2, transparent: true, opacity: 0.8});
  for (let i = 0; i < 14; i++) {
    const y = y0 + 0.05 + r() * (y1 - y0 - 0.08),
      a = r() * 6.28,
      d = r() * rAt(y) * 0.7;
    mesh(new THREE.SphereGeometry(0.012 + r() * 0.01, 6, 4), bub, g, Math.cos(a) * d * k, y * k, Math.sin(a) * d * k, false);
  }
  g.userData.grip.set(0, 0.35 * k, 0);
  E.handmade(g, 'champagne flute');
  return g;
}

// ---------------------------------------------------------------------------------------------- party
/** Party popper: foil cone with a pull string. burst(k) for k 0..1 sprays streamers and confetti out of the top. */
export async function partyPopper(E, {colors = [0xe2b33c, 0xc8102e, 0x2f6fe0, 0x2fa05a, 0xf3ede0, 0xd85ab0], burst = 0, seed = 6} = {}) {
  const {THREE, M, mesh, cv} = E;
  const g = root(E, 'partyPopper');
  const tex = cv(256, 256, (x, w, h) => {
    x.fillStyle = '#e2b33c';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#c8102e';
    for (let i = 0; i < 8; i++) {
      x.save();
      x.translate(i * 40, 0);
      x.transform(1, 0, -0.6, 1, 0, 0);
      x.fillRect(0, 0, 18, h * 1.4);
      x.restore();
    }
  });
  // cone: narrow end down, mouth at the top (y 0.8)
  mesh(new THREE.CylinderGeometry(0.24, 0.06, 0.8, 24, 1, true), new THREE.MeshStandardMaterial({map: tex, roughness: 0.35, metalness: 0.55, side: THREE.DoubleSide}), g, 0, 0.42, 0);
  mesh(new THREE.TorusGeometry(0.2, 0.018, 6, 24), M(0xf3ede0, {roughness: 0.6}), g, 0, 0.82, 0).rotation.x = Math.PI / 2;
  mesh(new THREE.CircleGeometry(0.19, 20), M(0x2a2a2a), g, 0, 0.8, 0).rotation.x = -Math.PI / 2;
  // pull string + tab under the base
  const s = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.03, 0), new THREE.Vector3(0.05, -0.12, 0.02), new THREE.Vector3(-0.02, -0.25, 0.04)]);
  mesh(new THREE.TubeGeometry(s, 10, 0.01, 4, false), M(0xf3ede0), g, 0, 0, 0, false);
  E.rbox(0.08, 0.12, 0.03, 0xc8102e, g, -0.02, -0.3, 0.04, 0.01);
  // spray
  const r = rng(seed),
    spray = new THREE.Group();
  spray.position.y = 0.82;
  g.add(spray);
  const conf = [];
  const cg = new THREE.PlaneGeometry(0.07, 0.045);
  for (let i = 0; i < 70; i++) {
    const m = mesh(cg, new THREE.MeshStandardMaterial({color: colors[i % colors.length], roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide}), spray, 0, 0, 0, false);
    const a = r() * 6.28,
      sp = 0.15 + r() * 0.55;
    conf.push({m, d: new THREE.Vector3(Math.cos(a) * sp, 0.8 + r() * 0.6, Math.sin(a) * sp).multiplyScalar(1.6 + r() * 1.4), rot: new THREE.Vector3(r() * 9, r() * 9, r() * 9)});
  }
  const streamers = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28 + r(),
      lean = 0.3 + r() * 0.5,
      pts = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8;
      pts.push(new THREE.Vector3(Math.cos(a) * lean * t * 1.6 + Math.sin(t * 9 + i) * 0.08, t * 1.9 - t * t * 0.7, Math.sin(a) * lean * t * 1.6 + Math.cos(t * 9 + i) * 0.08));
    }
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.03, 5, false);
    tg.scale(1, 1, 1);
    const sm = mesh(tg, M(colors[(i + 1) % colors.length], {roughness: 0.4, metalness: 0.3}), spray, 0, 0, 0, false);
    sm.scale.set(1, 0.6, 1);
    streamers.push(sm);
  }
  g.burst = k => {
    k = Math.max(0, Math.min(1, k));
    spray.visible = k > 0;
    const e = 1 - (1 - k) ** 3;
    for (const c of conf) {
      c.m.position.set(c.d.x * e, c.d.y * e - k * k * 1.2, c.d.z * e);
      c.m.rotation.set(c.rot.x * k, c.rot.y * k, c.rot.z * k);
    }
    for (const s of streamers) s.scale.set(e, e, e);
  };
  g.burst(burst);
  g.userData.grip.set(0, 0.25, 0);
  E.handmade(g, 'party popper');
  return g;
}

// ---------------------------------------------------------------------------------------------- tree things
/** Ornament ball: Polyfork "Giant Lawn Ornament Ball" (red, snow cap, gold band), shrunk to hand size. */
export async function ornament(E, {height = 0.8} = {}) {
  const g = root(E, 'ornament');
  try {
    g.add(await kit(E, 'polyfork/giant-lawn-ornament-ball-a92ef6', {height, keepMaterials: true}));
  } catch (e) {
    console.warn('ornament: Polyfork model missing, using the hand-built bauble', e.message);
    E.scene.remove(g);
    return bauble(E, {height});
  }
  g.userData.grip.set(0, height * 0.9, 0);
  return g;
}
/** Glossy bauble in any colour (hand-built; recolourable, for hanging on trees): ball, gold cap, wire loop, glitter band. */
export async function bauble(E, {color = RED, height = 0.8, band = true} = {}) {
  const {THREE, M, mesh, cv} = E;
  const g = root(E, 'bauble');
  const r = height * 0.4;
  let map = null;
  if (band)
    map = cv(256, 128, (x, w, h) => {
      x.fillStyle = '#' + new THREE.Color(color).getHexString();
      x.fillRect(0, 0, w, h);
      const rr = rng(2);
      x.fillStyle = '#f3ede0';
      x.fillRect(0, h * 0.44, w, h * 0.12);
      for (let i = 0; i < 400; i++) {
        x.fillStyle = rr() < 0.5 ? '#fff6d0' : '#e2b33c';
        x.fillRect(rr() * w, h * 0.42 + rr() * h * 0.16, 2, 2);
      }
    });
  mesh(new THREE.SphereGeometry(r, 32, 20), new THREE.MeshStandardMaterial({color: map ? 0xffffff : color, map, roughness: 0.18, metalness: 0.35}), g, 0, r, 0);
  const gold = M(GOLD, {roughness: 0.3, metalness: 0.8});
  mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.28, r * 0.22, 16), gold, g, 0, r * 2.03, 0);
  mesh(new THREE.TorusGeometry(r * 0.13, r * 0.03, 6, 16), gold, g, 0, r * 2.25, 0);
  g.userData.grip.set(0, r * 2.25, 0);
  E.handmade(g, 'bauble');
  return g;
}
/** Candy cane: Kenney holiday-kit (red or green). */
export async function candyCane(E, {height = 1.6, color = 'red'} = {}) {
  const g = root(E, 'candyCane');
  g.add(await kit(E, `kenney/holiday-kit/candy-cane-${color}`, {height}));
  g.userData.grip.set(0, height * 0.35, 0);
  return g;
}
/** Mistletoe sprig to hang in a doorway: red ribbon bow on top, olive leaves in pairs, white berry clusters. Origin = top of the bow. */
export async function mistletoe(E, {ribbon = RED, size = 1} = {}) {
  const {THREE, M, mesh} = E;
  const g = root(E, 'mistletoe');
  const s = new THREE.Group();
  s.scale.setScalar(size);
  g.add(s);
  const rib = M(ribbon, {roughness: 0.45, metalness: 0.1});
  // bow
  for (const sx of [-1, 1]) {
    const loop = mesh(new THREE.TorusGeometry(0.13, 0.045, 8, 20), rib, s, sx * 0.14, -0.08, 0);
    loop.scale.set(1.2, 0.75, 0.6);
    loop.rotation.z = sx * 0.3;
    const tail = E.box(0.07, 0.34, 0.02, rib, s, sx * 0.08, -0.3, 0.02);
    tail.rotation.z = sx * 0.35;
  }
  mesh(new THREE.SphereGeometry(0.06, 10, 8), rib, s, 0, -0.08, 0.02);
  E.box(0.025, 0.12, 0.025, rib, s, 0, 0.0, 0); // hanging loop of ribbon up
  const stem = M(0x7a8434, {roughness: 0.8}),
    leafA = M(0x5a7a2a, {roughness: 0.6, side: THREE.DoubleSide}),
    leafB = M(0x7f9a3c, {roughness: 0.6, side: THREE.DoubleSide}),
    berry = M(0xf4f1e2, {roughness: 0.25, metalness: 0.05});
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.1, 0.12, 0.06, 0.36);
  leafShape.quadraticCurveTo(0.0, 0.42, -0.06, 0.36);
  leafShape.quadraticCurveTo(-0.1, 0.12, 0, 0);
  const leafGeo = new THREE.ExtrudeGeometry(leafShape, {depth: 0.012, bevelEnabled: false});
  const r = rng(12);
  const branches = [
    [-0.55, -0.45],
    [-0.2, -0.62],
    [0.25, -0.58],
    [0.55, -0.4]
  ];
  for (const [ex, ey] of branches) {
    const a = new THREE.Vector3(0, -0.12, 0),
      b = new THREE.Vector3(ex * 0.5, ey * 0.7, 0.04),
      e = new THREE.Vector3(ex * 0.6, ey, (r() - 0.5) * 0.2);
    mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, b, e), 10, 0.018, 5, false), stem, s, 0, 0, 0);
    // a pair of leaves at the tip, a berry cluster in the fork
    for (const sg of [-1, 1]) {
      const l = mesh(leafGeo, sg > 0 ? leafA : leafB, s, e.x, e.y, e.z);
      l.rotation.set((r() - 0.5) * 0.6, (r() - 0.5) * 0.8, Math.atan2(ex, -ey) + Math.PI + sg * 0.55);
    }
    for (let k = 0; k < 4; k++) mesh(new THREE.SphereGeometry(0.04, 10, 8), berry, s, e.x + (r() - 0.5) * 0.09, e.y + 0.02 + (r() - 0.5) * 0.08, e.z + 0.05);
  }
  g.userData.grip.set(0, 0, 0);
  g.userData.hang = true;
  E.handmade(g, 'mistletoe');
  return g;
}

// ---------------------------------------------------------------------------------------------- paper things
/** Plastic gift card with an amount and a (made-up by default) brand line. Stands upright, front +z. */
export async function giftCard(E, {amount = '$25', brand = 'GIFT CARD', note = 'HAPPY HOLIDAYS', color = '#b0101e', color2 = '#5a0610', width = 1.4} = {}) {
  const {THREE, cv, mesh} = E;
  const g = root(E, 'giftCard');
  const h = width * 0.63;
  const tex = cv(640, 404, (x, w, hh) => {
    const gr = x.createLinearGradient(0, 0, w, hh);
    gr.addColorStop(0, color);
    gr.addColorStop(1, color2);
    x.fillStyle = gr;
    x.fillRect(0, 0, w, hh);
    // ribbon cross + bow
    x.fillStyle = 'rgba(226,179,60,.9)';
    x.fillRect(w * 0.72, 0, 26, hh);
    x.fillRect(0, hh * 0.62, w, 22);
    x.fillStyle = '#f3ede0';
    x.font = '800 44px "Helvetica Neue", Arial, sans-serif';
    x.fillText(brand, 34, 70);
    x.font = '600 26px "Helvetica Neue", Arial, sans-serif';
    x.globalAlpha = 0.85;
    x.fillText(note, 34, 110);
    x.globalAlpha = 1;
    fitText(x, amount, 360, 150, '900 {px}px "Helvetica Neue", Arial, sans-serif');
    x.fillText(amount, 34, 330);
  });
  const back = cv(320, 202, (x, w, hh) => {
    x.fillStyle = '#ece8e0';
    x.fillRect(0, 0, w, hh);
    x.fillStyle = '#222';
    x.fillRect(0, 26, w, 34);
    x.fillStyle = '#fff';
    x.fillRect(20, 90, 180, 30);
    x.fillStyle = '#555';
    x.font = '16px monospace';
    x.fillText('6043 0215 8841 2027', 20, 160);
  });
  const edge = new THREE.MeshStandardMaterial({color: 0xe8e4dc, roughness: 0.4});
  const card = E.rbox(width, h, 0.025, edge, g, 0, h / 2, 0, 0.01);
  card.material = [edge, edge, edge, edge, new THREE.MeshStandardMaterial({map: tex, roughness: 0.3, metalness: 0.15}), new THREE.MeshStandardMaterial({map: back, roughness: 0.5})];
  g.userData.grip.set(-width * 0.38, h * 0.3, 0);
  E.handmade(g, 'gift card ' + amount);
  return g;
}

/** Gift receipt: curled thermal-paper strip, store line, items with "GIFT" instead of prices, return-by date, barcode. */
export async function giftReceipt(E, {store = 'HOLIDAY OUTLET #204', items = ['CASHMERE SCARF', 'SCENTED CANDLE 3PK'], note = 'RETURN BY 01/15/2027', width = 0.9} = {}) {
  const {THREE, cv, mesh} = E;
  const g = root(E, 'giftReceipt');
  const H = width * 2.1;
  const tex = cv(360, 760, (x, w, h) => {
    x.fillStyle = '#f7f5ef';
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#1a1a1a';
    x.textAlign = 'center';
    x.font = '700 38px "Courier New", monospace';
    x.fillText('GIFT', w / 2, 70);
    x.fillText('RECEIPT', w / 2, 112);
    x.font = '20px "Courier New", monospace';
    x.fillText(store, w / 2, 160);
    x.fillText('12/23/2026  4:52 PM', w / 2, 188);
    x.textAlign = 'left';
    x.font = '22px "Courier New", monospace';
    let y = 250;
    for (const it of items) {
      x.fillText(it.slice(0, 18), 22, y);
      x.textAlign = 'right';
      x.fillText('GIFT', w - 22, y);
      x.textAlign = 'left';
      y += 36;
    }
    x.fillText('- - - - - - - - - - - -', 22, y + 10);
    x.textAlign = 'center';
    x.font = '700 24px "Courier New", monospace';
    x.fillText('PRICES NOT SHOWN', w / 2, y + 56);
    x.font = '20px "Courier New", monospace';
    x.fillText(note, w / 2, y + 96);
    const r = rng(77);
    let bx = 50;
    while (bx < w - 50) {
      const bw = 2 + Math.floor(r() * 5);
      x.fillRect(bx, h - 150, bw, 80);
      bx += bw + 2 + Math.floor(r() * 4);
    }
    x.font = '16px "Courier New", monospace';
    x.fillText('4 0192 2611 9 0004', w / 2, h - 45);
  });
  const geo = new THREE.PlaneGeometry(width, H, 1, 16);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + H / 2) / H; // 0 bottom .. 1 top
    p.setZ(i, Math.max(0, t - 0.75) ** 2 * 2.2 - Math.max(0, 0.15 - t) ** 2 * 3);
    p.setY(i, p.getY(i) + H / 2);
  }
  geo.computeVertexNormals();
  mesh(geo, new THREE.MeshStandardMaterial({map: tex, roughness: 0.85, side: THREE.DoubleSide}), g, 0, 0, 0);
  g.userData.grip.set(0, H * 0.15, 0);
  E.handmade(g, 'gift receipt');
  return g;
}

/** Secret Santa slip: torn notebook paper, folded once, a name in marker. Upright, front +z. */
export async function secretSantaSlip(E, {name = 'KYLE', header = 'SECRET SANTA', line = 'you got:', budget = '$25 limit!!', width = 1.4} = {}) {
  const {THREE, cv, mesh} = E;
  const g = root(E, 'santaSlip');
  const h = width * 0.55;
  const r = rng(19);
  const tex = cv(700, 385, (x, w, hh) => {
    x.fillStyle = '#fbfaf4';
    x.beginPath();
    x.moveTo(0, 14);
    for (let i = 0; i <= 35; i++) x.lineTo((i / 35) * w, 6 + r() * 14);
    x.lineTo(w, hh);
    x.lineTo(0, hh);
    x.closePath();
    x.fill();
    x.save();
    x.clip();
    x.strokeStyle = 'rgba(80,130,200,.45)';
    x.lineWidth = 2;
    for (let y = 70; y < hh; y += 44) {
      x.beginPath();
      x.moveTo(0, y);
      x.lineTo(w, y);
      x.stroke();
    }
    x.strokeStyle = 'rgba(220,80,80,.5)';
    x.beginPath();
    x.moveTo(70, 0);
    x.lineTo(70, hh);
    x.stroke();
    x.restore();
    x.fillStyle = '#2a7a3a';
    x.font = `34px ${HAND}`;
    x.fillText(header, 90, 58);
    x.fillStyle = '#333';
    x.fillText(line, 90, 112);
    x.fillStyle = '#b0101e';
    fitText(x, name, 560, 160, `{px}px ${HAND}`);
    x.fillText(name, 100, 275);
    x.fillStyle = '#555';
    x.font = `30px ${HAND}`;
    x.fillText(budget, 420, 355);
  });
  // folded once along the middle: a shallow V
  const geo = new THREE.PlaneGeometry(width, h, 8, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * 0.12);
  geo.computeVertexNormals();
  mesh(geo, new THREE.MeshStandardMaterial({map: tex, alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide}), g, 0, h / 2, 0);
  g.userData.grip.set(-width * 0.4, h * 0.2, 0);
  E.handmade(g, 'secret santa slip "' + name + '"');
  return g;
}

// ---------------------------------------------------------------------------------------------- sparkler (the one glow)
/** Lit sparkler: wire, grey coating, burnt section, a hot bead and spitting sparks. burn 0..1 moves the bead down.
 *  Call SPARK.update(T) each frame (sparks flicker, deterministic in T); SPARK.lit(false) puts it out. */
export async function sparkler(E, {length = 1.8, burn = 0.25, lit = true, sparks = 46, glow = 0.55} = {}) {
  const {THREE, M, mesh} = E;
  const g = root(E, 'sparkler');
  const wire = M(0x8a8a8a, {roughness: 0.4, metalness: 0.8}),
    coat = M(0x6f6a62, {roughness: 1}),
    ash = M(0x2a2622, {roughness: 1});
  mesh(new THREE.CylinderGeometry(0.014, 0.014, length, 6), wire, g, 0, length / 2, 0);
  const c0 = length * 0.35,
    c1 = length;
  const coatMesh = mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 8), coat, g, 0, 0, 0);
  const ashMesh = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 6), ash, g, 0, 0, 0);
  const head = new THREE.Group();
  g.add(head);
  const core = mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({color: 0xfff2c8, toneMapped: false}), head, 0, 0, 0, false);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({map: E.glowTex, color: 0xffd9a0, transparent: true, opacity: glow, depthWrite: false, blending: THREE.AdditiveBlending}));
  halo.scale.setScalar(0.7);
  head.add(halo);
  // sparks: one LineSegments, 3 segments per spark (main + 2 forks)
  const N = sparks,
    pos = new Float32Array(N * 3 * 2 * 3);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({color: 0xffe2a8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false}));
  lines.frustumCulled = false;
  head.add(lines);
  let B = burn,
    on = lit;
  const place = () => {
    const y = c1 - (c1 - c0) * B;
    coatMesh.scale.y = Math.max(0.001, y - c0);
    coatMesh.position.y = (y + c0) / 2;
    ashMesh.scale.y = Math.max(0.001, c1 - y);
    ashMesh.position.y = (y + c1) / 2;
    head.position.y = y;
    head.visible = on;
  };
  g.update = T => {
    if (!on) return;
    const fr = Math.floor(T * 24),
      r = rng(1000 + fr);
    let o = 0;
    const set = (a, b) => {
      pos.set([a.x, a.y, a.z, b.x, b.y, b.z], o);
      o += 6;
    };
    for (let i = 0; i < N; i++) {
      const u = r() * 2 - 1,
        a = r() * 6.28,
        s = Math.sqrt(1 - u * u);
      const d = new THREE.Vector3(s * Math.cos(a), u * 0.8 + 0.1, s * Math.sin(a));
      const L = 0.15 + r() * r() * 0.55;
      const p0 = d.clone().multiplyScalar(0.05),
        p1 = d.clone().multiplyScalar(L);
      p1.y -= L * L * 0.4;
      set(p0, p1);
      for (const sg of [-1, 1]) {
        const f = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.12 * sg);
        set(p1, p1.clone().add(f));
      }
    }
    lg.attributes.position.needsUpdate = true;
    const fl = 0.85 + rng(fr)() * 0.3;
    halo.scale.setScalar(0.7 * fl);
    core.scale.setScalar(fl);
  };
  g.setBurn = b => {
    B = b;
    place();
  };
  g.lit = v => {
    on = v;
    place();
  };
  place();
  g.update(0);
  g.userData.grip.set(0, 0.15, 0);
  E.handmade(g, 'sparkler');
  return g;
}

// ---------------------------------------------------------------------------------------------- holding
/**
 * Put a prop in a character's hand(s). Call inside a shot after posing (renderAt resets arm rotations every frame).
 *   arm: 'RA' | 'LA' | 'both' (a box carried in front with both hands)
 *   pose: set the arm(s) to a holding pose first (default true); false keeps whatever pose the shot set
 *   at: hand point in arm space (default [0, -2.2, 0.5], as the reels do with c.RA.localToWorld(V(0,-2.2,0.5)))
 *   upright: keep the prop upright facing where the body faces (default); false = follow the arm's rotation
 *   rot: extra [x, y, z] rotation in the prop's frame; lift: raise the arm(s) by this many radians
 * The prop's userData.grip point is placed on the hand. Scales with the character.
 */
export function hold(E, c, obj, {arm = 'RA', pose = true, at = [0, -2.2, 0.5], upright = true, rot = [0, 0, 0], lift = 0} = {}) {
  const {THREE, V} = E;
  if (pose) {
    if (arm === 'both') {
      c.RA.rotation.set(-1.15 - lift, 0, -0.32);
      c.LA.rotation.set(-1.15 - lift, 0, 0.32);
    } else c[arm].rotation.set(-1.0 - lift, 0, arm === 'RA' ? -0.12 : 0.12);
  }
  c.g.updateMatrixWorld(true);
  let hand;
  if (arm === 'both') hand = c.RA.localToWorld(V(...at)).lerp(c.LA.localToWorld(V(...at)), 0.5);
  else hand = c[arm].localToWorld(V(...at));
  const q = new THREE.Quaternion();
  (upright ? c.g : c[arm]).getWorldQuaternion(q);
  obj.quaternion.copy(q);
  obj.rotateX(rot[0]);
  obj.rotateY(rot[1]);
  obj.rotateZ(rot[2]);
  if (obj.userData.s0 == null) obj.userData.s0 = obj.scale.x;
  const ws = new THREE.Vector3();
  c.g.getWorldScale(ws);
  obj.scale.setScalar(obj.userData.s0 * ws.x);
  const grip = (obj.userData.grip || V(0, 0, 0)).clone().multiply(obj.scale).applyQuaternion(obj.quaternion);
  obj.position.copy(hand).sub(grip);
  obj.visible = true;
  return obj;
}
