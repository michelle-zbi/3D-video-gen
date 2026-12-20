// sets/xmas.js: Christmas dressing for existing sets (street, any room, the dining table) plus glow control.
// Built for reels/homeforxmas (2026-12-19), meant for every Christmas reel. Polyfork pieces are local-only (never commit).
//
//   import {snowGround, dressStreet, streetSnow, softenGlow, treeCorner, christmasTable} from '/reelkit/sets/xmas.js';
//   const G = makeGround(E, {style: 'night'}); snowGround(E, G);              // white snowy lawn instead of grass
//   const X = await dressStreet(E, SUB, {keepClear: [SUB.HERO]});              // lights, icicles, lawn displays, curb snow
//   const FALL = streetSnow(E, PX, V(cx, 0, cz), 110);   in a shot: FALL.update(T)   // falling snow over the street
//   softenGlow(E, SUB, 0.5);                                                   // porch / lamp glow sprites at half size
//   await treeCorner(E, parent, x, z, {height: 7, presents: true});            // decorated tree + present pile, local coords
//   await christmasTable(E, DR);                                               // dining_room.js: Thanksgiving -> Christmas
//
// dressStreet per house (not in keepClear): roofline string lights + icicle run along the gutter, one lawn display
// (rotating: reindeer pair, snowman + candy canes, giant ornaments, snowy tree + presents), snow piles at the curb.
// keepClear houses get only a wreath-free, prop-free lawn (shots stand people there); pass `hero: true` to add a wreath
// and candy canes along the driveway of SUB.HERO.

const PI = Math.PI;

/** Repaint a makeGround plane as packed snow (keeps the mesh, swaps the map). */
export function snowGround(E, G, {seed = 77} = {}) {
  const {THREE, cv} = E;
  let st = seed;
  const rnd = () => ((st = (st * 16807) % 2147483647), (st - 1) / 2147483646);
  const tex = cv(512, 512, (g, w, h) => {
    g.fillStyle = '#e9eef5';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = `hsla(${205 + rnd() * 20},${20 + rnd() * 20}%,${78 + rnd() * 16}%,.7)`;
      g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 2 + rnd() * 3);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.copy(G.tex.repeat);
  G.ground.material = G.ground.material.clone();
  G.ground.material.map = tex;
  G.ground.material.color.set(0xd6dde8); // keeps night shots from going paper-white
  G.ground.material.roughness = 0.9;
  return tex;
}

/** Falling snow over a box of ground. Call .update(T) in every outdoor shot. */
export function streetSnow(E, PX, center, size = 100) {
  const k = (size * size) / 3600;
  return PX.add('snow', {at: center.clone().setY(center.y + 26), box: [size, 0, size], rate: Math.round(260 * k), size: [0.36, 0.36], prewarm: 8});
}

/** Shrink the suburb's additive glow sprites (porch bulbs, street lamps) and the bloom of light pools. k = 0..1. */
export function softenGlow(E, SUB, k = 0.5) {
  for (const h of SUB?.HOUSES || []) h.gl && h.gl.scale.multiplyScalar(k);
  for (const l of SUB?.LAMPS || []) {
    l.gl && l.gl.scale.multiplyScalar(k);
    if (l.pool) l.pool.material.opacity *= k;
  }
}

/** Make light-string bulbs read as lit without bloom: bright saturated (or near-white) parts get a matching emissive. */
export function litBulbs(obj, k = 0.8) {
  obj.traverse(o => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    o.material = ms.map(m => {
      const h = {};
      m.color?.getHSL(h);
      if (!m.color || !((h.s > 0.45 && h.l > 0.3) || h.l > 0.82)) return m;
      const c = m.clone();
      if (c.emissive) {
        c.emissive.copy(c.color);
        c.emissiveIntensity = k;
      }
      return c;
    });
    if (o.material.length === 1) o.material = o.material[0];
  });
  return obj;
}

async function place(E, parent, id, o, x, y, z, ry = 0) {
  const m = await E.A(id, o);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  parent.add(m);
  return m;
}

/** Decorated tree with a present pile, in parent-local coords (y = floor). */
export async function treeCorner(E, parent, x, z, {height = 7, presents = true, snow = false, ry = 0, big = false} = {}) {
  const g = new E.THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  const tree = await place(E, g, big ? 'polyfork/village-christmas-tree-54277a' : 'kenney/holiday-kit/tree-decorated' + (snow ? '-snow' : ''), {height, keepMaterials: true}, 0, 0, 0);
  const gifts = [];
  if (presents) {
    const r = height * 0.24;
    gifts.push(await place(E, g, 'polyfork/wrapped-present-pile-b2ddd9', {height: height * 0.22, keepMaterials: true}, r * 0.5, 0, r * 0.9, 0.4));
    const kinds = ['present-a-cube', 'present-b-rectangle', 'present-a-round', 'present-b-cube'];
    for (let i = 0; i < kinds.length; i++) {
      const a = -0.9 + i * 0.75;
      gifts.push(await place(E, g, 'kenney/holiday-kit/' + kinds[i], {height: height * (0.1 + 0.03 * (i % 2))}, Math.sin(a) * r * 1.25, 0, Math.cos(a) * r * 1.25, a));
    }
  }
  return {g, tree, gifts};
}

/**
 * Dress makeSuburb for Christmas. Returns {lights[], icicles[], displays[], piles[], hero{}}.
 * keepClear: houses whose lawn stays empty (people stand there). clearZones: [{x, z, r}] world circles kept empty.
 */
export async function dressStreet(E, SUB, {keepClear = [], clearZones = [], hero = false, piles = true} = {}) {
  const {scene} = E;
  const out = {lights: [], icicles: [], displays: [], piles: [], hero: {}};
  const clear = (x, z) => clearZones.some(c => Math.hypot(x - c.x, z - c.z) < c.r);
  let n = 0;
  for (const h of SUB.HOUSES) {
    const s = h.side, face = s < 0 ? PI / 2 : -PI / 2; // lawn props face the street
    const lx = d => h.fx - s * d; // world x, d units out from the house front
    if (!keepClear.includes(h)) {
      for (let k = -1; k <= 1; k++) {
        const l = await place(E, scene, 'polyfork/roofline-string-light-run-fa1160', {width: 5.4, keepMaterials: true}, h.fx - s * 0.3, 8.2, h.z + k * 5.4, PI / 2);
        const ic = await place(E, scene, 'polyfork/icicle-light-run-70458b', {width: 5.4, keepMaterials: true}, h.fx - s * 0.35, 7.7, h.z + k * 5.4, PI / 2);
        const big = await place(E, scene, 'kenney/holiday-kit/lights-colored', {width: 5.6}, h.fx - s * 0.6, 7.2, h.z + k * 5.6, PI / 2);
        for (const o of [l, ic, big]) litBulbs(o, 0.45);
        out.lights.push(l, big);
        out.icicles.push(ic);
      }
      // one lawn display per house, rotating through four kinds
      const kind = n++ % 4, items = [];
      const P = async (id, o, d, dz, ry = face) => {
        const x = lx(d), z = h.z + dz;
        if (clear(x, z)) return;
        items.push(await place(E, scene, id, {keepMaterials: true, ...o}, x, 0, z, ry));
      };
      if (kind === 0) {
        await P('polyfork/light-up-wireframe-reindeer-8627df', {height: 4.2}, 4.5, 4.5, face + 0.5);
        await P('polyfork/light-up-wireframe-reindeer-8627df', {height: 3.2}, 6.5, 7, face + 0.9);
      } else if (kind === 1) {
        await P('kenney/holiday-kit/snowman-hat', {height: 4.4}, 5, 5.5);
        for (let i = 0; i < 4; i++) await P('kenney/holiday-kit/candy-cane-red', {height: 1.6}, 2 + i * 2, -3.2);
      } else if (kind === 2) {
        await P('polyfork/giant-lawn-ornament-ball-a92ef6', {height: 2.6}, 4.5, 5.5);
        await P('polyfork/giant-lawn-ornament-ball-a92ef6', {height: 1.8}, 6.2, 7.6, face + 1);
        await P('polyfork/candy-cane-path-markers-2310e4', {width: 5}, 4.5, -3.2, face + PI / 2);
      } else {
        await P('kenney/holiday-kit/tree-decorated-snow', {height: 5.5}, 4.5, 6);
        await P('polyfork/wrapped-present-pile-b2ddd9', {height: 1.4}, 6.6, 6.5);
      }
      out.displays.push({h, items});
    }
    if (piles)
      for (const dz of [-8, 6]) {
        const x = s * 12.4, z = h.z + dz;
        if (clear(x, z)) continue;
        out.piles.push(await place(E, scene, 'kenney/holiday-kit/snow-pile', {width: 3.2}, x, 0, z, (h.z + dz) * 0.7));
      }
  }
  if (hero) {
    const h = SUB.HERO, s = h.side, face = s < 0 ? PI / 2 : -PI / 2;
    out.hero.wreath = await place(E, scene, 'polyfork/evergreen-door-wreath-b126aa', {height: 2.2, keepMaterials: true}, h.fx - s * 0.25, 5.4, h.z + 2.6, face);
    out.hero.canes = [];
    for (let i = 0; i < 4; i++) {
      const x = h.fx - s * (1.5 + i * 2), z = h.z - 8.4;
      if (!clear(x, z)) out.hero.canes.push(await place(E, scene, 'kenney/holiday-kit/candy-cane-red', {height: 1.6}, x, 0, z, face));
    }
  }
  return out;
}

/** dining_room.js (Thanksgiving) -> Christmas: no pumpkins/corn/leaf runner; plaid runner, gingerbread, candy canes,
 *  stockings, a tree with presents in the back corner, a nutcracker on the sideboard. Returns the added pieces. */
export async function christmasTable(E, DR, {tree = true, stockings = true} = {}) {
  const {THREE, cv} = E;
  const {DR: G, TAB, TY, RW, RD, FOOD} = DR;
  // centre dishes: keep pies, bread, salad; drop pumpkins, corn, carrot (FOOD order from dining_room.js)
  [2, 3, 4, 7].forEach(i => FOOD[i] && (FOOD[i].visible = false));
  // sideboard pumpkins (x = RW/2 - 1.2..1.4, y 3.6, beyond the pie)
  const zb = -RD / 2;
  for (const o of G.children)
    if (Math.abs(o.position.y - 3.6) < 0.01 && o.position.x > RW / 2 - 1.6 && o.position.z > zb + 12) o.visible = false;
  // leaf runner -> red/green plaid
  const plaid = cv(128, 128, (g, w, h) => {
    g.fillStyle = '#a8141e';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(20,90,40,.75)';
    for (let i = 0; i < 4; i++) {
      g.fillRect(i * 32, 0, 12, h);
      g.fillRect(0, i * 32, w, 12);
    }
    g.fillStyle = 'rgba(255,235,190,.35)';
    for (let i = 0; i < 4; i++) {
      g.fillRect(i * 32 + 22, 0, 3, h);
      g.fillRect(0, i * 32 + 22, w, 3);
    }
  });
  plaid.wrapS = plaid.wrapT = THREE.RepeatWrapping;
  TAB.traverse(o => {
    if (o.isMesh && o.geometry.parameters?.width === 1.8) {
      plaid.repeat.set(1, (o.geometry.parameters.height || 20) / 3.4);
      o.material = new THREE.MeshStandardMaterial({map: plaid, roughness: 0.9});
    }
  });
  const added = {};
  const sx = RW / 2 - 1.2;
  added.nutcracker = await place(E, G, 'kenney/holiday-kit/nutcracker', {height: 2.6}, sx, 3.6, zb + 13.4, -PI / 2);
  added.cookies = [
    await place(E, TAB, 'kenney/holiday-kit/gingerbread-man', {height: 0.9}, -0.4, TY, 3.2 * (DR.TL / 27.4), 0),
    await place(E, TAB, 'kenney/holiday-kit/gingerbread-woman', {height: 0.9}, 0.4, TY, -6.6 * (DR.TL / 27.4), 0)
  ];
  if (tree) added.tree = await treeCorner(E, G, -RW / 2 + 3.6, zb + 3.6, {height: 8.5, ry: PI / 4});
  if (stockings) added.stockings = await place(E, G, 'polyfork/hung-stocking-set-6191aa', {width: 7, keepMaterials: true}, RW / 2 - 0.4, 6.4, zb + 6, -PI / 2);
  return added;
}
