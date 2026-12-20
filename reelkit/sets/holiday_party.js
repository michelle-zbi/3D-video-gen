// sets/holiday_party.js: one party room, three themes, for the December 2026 holiday reels.
//
//   import {makeHolidayParty} from '/reelkit/sets/holiday_party.js';
//   const HP = await makeHolidayParty(E, {theme: 'office' | 'christmas' | 'nye', banner, year: '2027', x: 900, z: 0, mood: 'party'});
//   shot:  HP.light('party');  HP.tick(T);  put(c, HP.spots[3].x, HP.spots[3].z, HP.spots[3].ry);
//
// office    open-plan office after hours: desks shoved to the walls (cubicle screens, monitors, chairs), a sad potluck on a
//           folding table (foil trays, chafing dish, a 2-litre, red cups, a party speaker), a Secret Santa pile under a small
//           fake tree, a banner printed one letter per sheet, string lights over the cubicles, drop ceiling, city windows.
// christmas apartment: decorated tree + presents, drinks sideboard (punch bowl, bottles, cups, "UGLY SWEATER CONTEST" jar),
//           garland along the wall, a window lined with bulbs onto falling snow, sofa, rug, wreath, bunting banner.
// nye       apartment: gold / silver / black balloons (ceiling, corners, floor), "HAPPY NEW YEAR 2027" banner, champagne table
//           (bucket, bottles, flutes), confetti on the floor, a TV showing a ball-drop countdown, a window with fireworks.
//
// Options: theme, banner (text; default per theme), year, x, z (room centre; open toward +z like every interior set),
//          mood (initial light preset), crowd (number of spots, default 12), confetti (build the burst emitters; nye default).
// Handles: g (room group), X, Z, W, D, H, theme, banner {mesh, setText(text)}, tv {group, screen, setCountdown(text)} (nye;
//          office/christmas get no TV), drinksTop (world Vector3 on the drinks / potluck table top), drinks (group), gifts {g, items},
//          spots[] ({x, z, ry} world, open floor facing the camera side), light(preset) ('party' | 'dim' | 'bright' | 'midnight'),
//          tick(T) (fireworks / snow window; call every frame), burst(t, at?) (confetti burst, t = seconds since the pop),
//          local(x, y, z) -> world Vector3, wall {back, left, right} (local x/z of the walls), parts {...named props}.
// Scale: makeChar is 5.9 units tall (1.75 m), so 1 m = 3.4 units. Polyfork models are local-only (never commit them).
// "Less glowy": bulbs are small emissive meshes (no glow sprites), the TV is dimmed, the fireworks window is the only bright thing.
import {room} from './room.js';
import {treeCorner} from './xmas.js';
import {makeParticles} from '../look/particles.js';

const PI = Math.PI;
const MU = 3.4; // units per metre

const BANNERS = {office: 'HAPPY HOLIDAYS', christmas: 'MERRY CHRISTMAS', nye: 'HAPPY NEW YEAR'};

export async function makeHolidayParty(E, o = {}) {
  const {THREE, mesh, box, rbox, M, PM, V} = E;
  const theme = o.theme || 'office';
  const year = String(o.year ?? '2027');
  const X = o.x ?? 900,
    Z = o.z ?? 0;
  let seed = o.seed ?? 4242;
  const rnd = () => ((seed = (seed * 16807) % 2147483647), (seed - 1) / 2147483646);
  const office = theme === 'office',
    xmas = theme === 'christmas',
    nye = theme === 'nye';

  // ---------- shell
  const W = office ? 46 : 40,
    D = office ? 30 : 26,
    H = office ? 13.5 : 12.5;
  const wall = office ? 0xd9d6cc : xmas ? 0xe4d6bc : 0x2b3247;
  const g = room(E, X, {
    w: W,
    d: D,
    h: H,
    floor: office ? 'carpet' : 'wood_floor',
    floorC: office ? 0x9aa6b8 : xmas ? 0x9a6a3e : 0x6b4a32,
    wall,
    wallTex: 'plaster'
  });
  g.position.z = Z;
  g.updateMatrixWorld(true);
  const BZ = -D / 2 + 0.2; // inner face of the back wall
  const LX = -W / 2 + 0.2,
    RX = W / 2 - 0.2;
  const local = (x, y, z) => g.localToWorld(V(x, y, z));
  const parts = {};

  // ceiling (faces down only: invisible from above, so top views still see in)
  const ceilM = office ? M(0xe8e6df, {roughness: 0.95}) : M(xmas ? 0xf2ece0 : 0x30374a, {roughness: 0.95});
  const ceil = mesh(new THREE.PlaneGeometry(W, D), ceilM, g, 0, H, 0, false);
  ceil.rotation.x = PI / 2;
  ceil.receiveShadow = false;
  // crown moulding on the apartment, ceiling grid + panels in the office
  if (office) {
    // grid strips + light panels are down-facing planes, so views from above see straight in
    const down = (w, d, mat, x, y, z) => {
      const p = mesh(new THREE.PlaneGeometry(w, d), mat, g, x, y, z, false);
      p.rotation.x = PI / 2;
      return p;
    };
    const grid = M(0xbfbcb4);
    for (let x = -W / 2 + 4; x < W / 2; x += 4) down(0.14, D, grid, x, H - 0.03, 0);
    for (let z = -D / 2 + 4; z < D / 2; z += 4) down(W, 0.14, grid, 0, H - 0.03, z);
    const panel = new THREE.MeshStandardMaterial({color: 0xf4f6fa, emissive: 0xe6eeff, emissiveIntensity: 0.55});
    parts.panels = [];
    for (const px of [-14, -2, 10])
      for (const pz of [-10, -2, 6]) parts.panels.push(down(3.7, 1.85, panel, px + 2, H - 0.06, pz));
    parts.panelMat = panel;
  } else {
    const cm = M(xmas ? 0xf6f1e6 : 0x3a4258);
    box(W, 0.5, 0.5, cm, g, 0, H - 0.25, -D / 2 + 0.45);
    for (const s of [-1, 1]) box(0.5, 0.5, D, cm, g, s * (W / 2 - 0.45), H - 0.25, 0);
  }

  // ---------- asset helpers
  const box3 = new THREE.Box3();
  async function P(id, opts, x, y, z, ry = 0, parent = g) {
    const keep = id.startsWith('polyfork/') ? {keepMaterials: true} : {};
    const m = await E.A(id, {...keep, ...opts});
    box3.setFromObject(m);
    m.userData.top = box3.max.y; // height of the model above its own origin
    m.userData.size = box3.getSize(new THREE.Vector3());
    m.position.set(x, y, z);
    m.rotation.y = ry;
    parent.add(m);
    return m;
  }
  const grp = (parent = g, x = 0, y = 0, z = 0, ry = 0) => {
    const q = new THREE.Group();
    q.position.set(x, y, z);
    q.rotation.y = ry;
    parent.add(q);
    return q;
  };

  // ---------- banner (canvas; setText re-lays it out)
  const banner = makeBanner(E, g, theme, {text: o.banner || BANNERS[theme] + (nye ? ' ' + year : ''), y: office ? H - 1.3 : xmas ? H - 1.7 : H - 1.4, z: BZ + 0.14, maxW: W - 10, unit: office ? 1.2 : nye ? 1.35 : 1.15});

  // ---------- small shared hand-built props
  const bulbMats = {};
  const bulbMat = c =>
    (bulbMats[c] ||= new THREE.MeshStandardMaterial({color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.4}));
  const bulbGeo = new THREE.SphereGeometry(0.13, 8, 6);
  bulbGeo.scale(1, 1.35, 1);
  const wireM = M(0x1d2a1d);
  /** a sagging run of bulbs from a to b (local coords). Small emissive meshes, no sprites. */
  function bulbRun(parent, a, b, {n = 18, sag = 0.9, colors = [0xff4d3d, 0xffc23a, 0x3ad06a, 0x4d8dff, 0xff7ad0], warm = false} = {}) {
    const q = new THREE.Group();
    parent.add(q);
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(V(0, -Math.sin(t * PI) * sag, 0)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    mesh(new THREE.TubeGeometry(curve, n * 3, 0.03, 4), wireM, q, 0, 0, 0, false);
    for (let i = 1; i < n; i++) {
      const p = curve.getPoint(i / n);
      const c = warm ? 0xffd28a : colors[i % colors.length];
      const b_ = mesh(bulbGeo, bulbMat(c), q, p.x, p.y - 0.16, p.z, false);
      b_.castShadow = false;
    }
    return q;
  }
  const redCupM = M(0xc8202a, {roughness: 0.45});
  const cupInM = M(0xf4f4f0);
  function redCup(parent, x, y, z, stack = 1) {
    const q = grp(parent, x, y, z);
    const hh = 0.42 + (stack - 1) * 0.07;
    mesh(new THREE.CylinderGeometry(0.2, 0.14, hh, 14), redCupM, q, 0, hh / 2, 0);
    mesh(new THREE.TorusGeometry(0.19, 0.025, 6, 14), cupInM, q, 0, hh, 0).rotation.x = PI / 2;
    return q;
  }
  const foilM = new THREE.MeshStandardMaterial({color: 0xd6d9de, metalness: 0.85, roughness: 0.38});
  const foilGeo = new THREE.CylinderGeometry(0.8, 0.66, 0.26, 4, 1, true);
  foilGeo.rotateY(PI / 4);
  foilGeo.scale(1, 1, 0.7);
  /** 13x9 in foil tray (sides + rim + food), y = surface. food: colour of the contents, eaten 0..1 (a sad gap). */
  function foilTray(parent, x, y, z, ry, food = 0xb8642e, {eaten = 0, lid = false} = {}) {
    const q = grp(parent, x, y, z, ry);
    mesh(foilGeo, foilM, q, 0, 0.13, 0).material.side = THREE.DoubleSide;
    box(0.94, 0.02, 0.66, foilM, q, 0, 0.01, 0);
    const rim = M(0xe2e4e8, {metalness: 0.8, roughness: 0.3});
    box(1.2, 0.04, 0.07, rim, q, 0, 0.26, 0.4);
    box(1.2, 0.04, 0.07, rim, q, 0, 0.26, -0.4);
    box(0.07, 0.04, 0.86, rim, q, 0.58, 0.26, 0);
    box(0.07, 0.04, 0.86, rim, q, -0.58, 0.26, 0);
    const fm = M(food, {roughness: 0.75});
    const fw = 1.02 * (1 - eaten);
    box(fw, 0.14, 0.7, fm, q, -0.51 + fw / 2 + 0.0, 0.12, 0);
    for (let i = 0; i < 5; i++) {
      const s = mesh(new THREE.SphereGeometry(0.09 + rnd() * 0.05, 6, 5), fm, q, -0.4 + rnd() * fw * 0.85, 0.2, -0.22 + rnd() * 0.44);
      s.scale.y = 0.6;
    }
    if (lid) {
      const l = box(1.15, 0.02, 0.82, foilM, q, 0.35, 0.34, -0.25);
      l.rotation.z = 0.5;
      l.rotation.y = 0.2;
    }
    return q;
  }
  const gifts = {g: null, items: []};
  let drinks = null,
    drinksTop = null,
    tv = null,
    win = null;

  // =====================================================================================================
  if (office) {
    // --- back wall: two city windows, whiteboard, banner above
    win = cityWindow(E, g, -13.5, 7.2, BZ + 0.05, 11, 6.4, {snow: false});
    cityWindow(E, g, 13.5, 7.2, BZ + 0.05, 11, 6.4, {snow: false, seed: 9});
    parts.whiteboard = await P('polyfork/whiteboard-ea98f7', {width: 5.6}, 0.2, 4.0, BZ + 0.1);
    wbText(E, parts.whiteboard, ['SECRET SANTA', '$25 LIMIT!!', 'NO GAG GIFTS', '(Kevin)']);
    // --- desks shoved against the left wall: a row of three, screens on, chairs piled in front
    const deskRow = grp(g, LX + 2.6, 0, -2);
    for (let i = 0; i < 3; i++) {
      const d = await P('polyfork/office-desk-021eb3', {width: 4.8}, 0, 0, -8 + i * 5.2, PI / 2, deskRow);
      const top = d.userData.top;
      await P('kenney/furniture-kit/computerScreen', {width: 1.9}, -0.6, top, -8 + i * 5.2, PI / 2, deskRow);
      await P('kenney/furniture-kit/computerKeyboard', {width: 1.3}, 0.5, top, -8 + i * 5.2 + 0.2, PI / 2, deskRow);
      await P('polyfork/fabric-desk-screen-36a274', {width: 4.6}, -1.2, top, -8 + i * 5.2, PI / 2, deskRow);
      if (i === 1) await P('polyfork/office-mug-8afee0', {height: 0.32}, 0.6, top, -8 + i * 5.2 - 1.2, 0, deskRow);
    }
    parts.desksLeft = deskRow;
    // chairs pushed out of the way (one rolled off at an angle)
    for (const [cx, cz, r] of [
      [LX + 6.4, -9.5, 1.2],
      [LX + 6.0, -4.2, 2.1],
      [LX + 7.2, 1.2, 0.5]
    ])
      await P('polyfork/office-chair-7c9874', {height: 3.0}, cx, 0, cz, r);
    // --- right side: a cubicle pod (two desks back to back with screens) with string lights strung above it
    const pod = grp(g, RX - 6.5, 0, -4.5);
    for (const [dz, ry] of [
      [-1.8, 0],
      [1.8, PI]
    ])
      for (const dx of [-2.5, 2.5]) {
        const d = await P('polyfork/office-desk-021eb3', {width: 4.8}, dx, 0, dz, ry, pod);
        const top = d.userData.top;
        const s = Math.cos(ry);
        await P('polyfork/fabric-desk-screen-36a274', {width: 4.8}, dx, top, dz - s * 1.15, ry, pod);
        await P('kenney/furniture-kit/computerScreen', {width: 1.9}, dx - 0.6, top, dz - s * 0.6, ry, pod);
      }
    parts.pod = pod;
    await P('polyfork/office-chair-7c9874', {height: 3.0}, RX - 3.2, 0, 2.6, -2.4);
    // string lights criss-crossing over the cubicle pod (hand-built bulb runs; Polyfork's runs are rooftop/post runs)
    parts.lights = [];
    for (const [a, b] of [
      [V(RX - 0.2, H - 0.6, -12), V(RX - 13, H - 0.6, 4)],
      [V(RX - 13, H - 0.6, -12), V(RX - 0.2, H - 0.6, 4)],
      [V(RX - 0.2, H - 0.7, -4), V(-4, H - 0.7, -4)]
    ])
      parts.lights.push(bulbRun(g, a, b, {n: 24, sag: 1.6}));
    // --- potluck: folding table against the back wall, under the banner
    const tbl = await P('polyfork/folding-dining-table-7b68ce', {width: 9}, 1, 0, BZ + 3.2);
    const ty = tbl.userData.top;
    // paper tablecloth
    const cloth = box(9.4, 0.04, 5.0, M(0xc4262e, {roughness: 0.8}), g, 1, ty + 0.02, BZ + 3.2);
    cloth.castShadow = false;
    box(9.4, 1.0, 0.03, M(0xc4262e, {roughness: 0.8}), g, 1, ty - 0.48, BZ + 5.72);
    drinks = grp(g, 1, ty + 0.04, BZ + 3.2);
    drinksTop = local(1, ty + 0.04, BZ + 3.2);
    foilTray(drinks, -3.3, 0, -0.9, 0.05, 0xb8642e, {eaten: 0.55}); // lasagna, half gone
    foilTray(drinks, -1.8, 0, 0.8, -0.08, 0xf0c040, {eaten: 0.1}); // mac and cheese
    foilTray(drinks, 0.2, 0, -1.1, 0.1, 0x8a9a4a, {eaten: 0, lid: true}); // untouched mystery salad
    E.handmade(drinks, 'foil trays + red cups (potluck)');
    await P('polyfork/chafing-dish-fe3524', {width: 2.0}, 2.6, 0, -0.9, 0, drinks);
    await P('kenney/food-kit/soda-bottle', {height: 1.3}, 3.6, 0, 0.9, 0, drinks);
    await P('kenney/food-kit/soda-bottle', {height: 1.3}, 3.1, 0, 1.3, 0.5, drinks);
    await P('kenney/food-kit/bag', {height: 0.9}, 1.2, 0, 1.2, 0.4, drinks);
    await P('kenney/food-kit/cookie-chocolate', {width: 0.4}, -0.3, 0, 1.4, 0, drinks);
    await P('kenney/food-kit/cookie', {width: 0.4}, -0.7, 0, 1.6, 0, drinks);
    await P('kenney/food-kit/plate', {width: 1.0}, -0.5, 0, 1.4, 0, drinks);
    redCup(drinks, 4.0, 0, -0.4, 6);
    redCup(drinks, 0.4, 0, 0.6);
    redCup(drinks, -3.8, 0, 1.4);
    // the bluetooth speaker: a party speaker scaled to tabletop size, at the end of the table
    parts.speaker = await P('polyfork/portable-party-speaker-92cdc1', {height: 1.5}, -4.0, 0, -1.6, 0.35, drinks);
    // --- Secret Santa: small fake tree on the floor left of the table, gifts piled around it, a paper sign
    parts.tree = await P('polyfork/cut-fir-in-a-21d18a', {height: 5.2}, -7.2, 0, BZ + 2.4, 0.3);
    ornaments(E, g, V(-7.2, 0, BZ + 2.4), 5.2, rnd, 12);
    gifts.g = grp(g, -7.0, 0, BZ + 4.6);
    gifts.items.push(await P('polyfork/wrapped-present-pile-b2ddd9', {height: 1.6}, 0.6, 0, 0.2, 0.3, gifts.g));
    const kinds = ['present-a-cube', 'present-b-rectangle', 'present-a-round', 'present-b-cube', 'present-a-rectangle'];
    for (let i = 0; i < kinds.length; i++)
      gifts.items.push(await P('kenney/holiday-kit/' + kinds[i], {height: 0.8 + (i % 2) * 0.35}, -1.9 + i * 0.85, 0, 1.3 - (i % 2) * 0.5, i * 0.6, gifts.g));
    paperSign(E, g, ['SECRET', 'SANTA', '→'], -7.2, 7.6, BZ + 0.12, {w: 2.6, h: 2.2});
    // --- printer + filing cabinets right back corner, plant left back corner
    await P('polyfork/multifunction-printer-3aa70b', {height: 3.8}, RX - 2.2, 0, BZ + 2.0, -0.3);
    await P('polyfork/filing-cabinet-f8a251', {height: 2.5}, 7.4, 0, BZ + 1.4);
    await P('polyfork/filing-cabinet-f8a251', {height: 2.5}, 9.0, 0, BZ + 1.4);
    await P('kenney/holiday-kit/lights-colored', {width: 3.2}, 8.2, 2.45, BZ + 1.0);
    await P('polyfork/floor-houseplant-8fad17', {height: 5.0}, LX + 2.0, 0, BZ + 2.0);
    // tinsel / bulb run along the top of the back wall under the banner
    parts.lights.push(bulbRun(g, V(-W / 2 + 1, H - 0.8, BZ + 0.25), V(W / 2 - 1, H - 0.8, BZ + 0.25), {n: 40, sag: 0.5}));
  }

  // =====================================================================================================
  if (xmas || nye) {
    // apartment basics: skirting is from room(); add a door on the right wall, sofa on the left wall, rug
    const doorM = M(xmas ? 0xf2efe8 : 0x1c2130);
    box(0.3, 8.8, 4.4, doorM, g, RX - 0.05, 4.4, 7.5);
    box(0.4, 9.2, 0.4, M(0xf4f4f0), g, RX - 0.1, 4.6, 5.1);
    box(0.4, 9.2, 0.4, M(0xf4f4f0), g, RX - 0.1, 4.6, 9.9);
    parts.sofa = await P('polyfork/sofa-9c0e7e', {width: 7.4}, LX + 2.0, 0, 3.0, PI / 2);
    parts.rug = await P('kenney/furniture-kit/rugRectangle', {width: 14}, -1, 0.09, 1.5);
    parts.rug.traverse(m => {
      if (m.isMesh) {
        m.material = m.material.clone();
        m.material.color.setHex(xmas ? 0x8a2a2e : 0x3a3a44);
      }
    });
    parts.lamp = await P('polyfork/arc-floor-lamp-fa0b5f', {height: 6.0}, LX + 1.8, 0, -3.4, PI / 2);
  }

  if (xmas) {
    // --- back wall: window lined with bulbs (snow outside), garland over it, tree in the right corner
    const wx = -4.5,
      wy = 5.6,
      ww = 10,
      wh = 6.0;
    win = cityWindow(E, g, wx, wy, BZ + 0.05, ww, wh, {snow: true});
    parts.lights = [
      bulbRun(g, V(wx - ww / 2 - 0.3, wy + wh / 2 + 0.4, BZ + 0.3), V(wx + ww / 2 + 0.3, wy + wh / 2 + 0.4, BZ + 0.3), {n: 20, sag: 0.45}),
      bulbRun(g, V(wx - ww / 2 - 0.4, wy + wh / 2 + 0.3, BZ + 0.3), V(wx - ww / 2 - 0.4, wy - wh / 2, BZ + 0.3), {n: 12, sag: 0.0}),
      bulbRun(g, V(wx + ww / 2 + 0.4, wy + wh / 2 + 0.3, BZ + 0.3), V(wx + ww / 2 + 0.4, wy - wh / 2, BZ + 0.3), {n: 12, sag: 0.0})
    ];
    // garland runs along the top of the back wall (Polyfork porch-rail garland)
    parts.garland = [];
    for (let i = 0; i < 5; i++) parts.garland.push(await P('polyfork/porch-rail-garland-run-e2ba7e', {width: 8}, -16 + i * 8, H - 1.7, BZ + 0.3));
    const T = await treeCorner(E, g, RX - 5, BZ + 4.5, {height: 9.5, presents: true});
    parts.tree = T.tree;
    gifts.g = T.g;
    gifts.items = T.gifts;
    // --- drinks: sideboard on the left of the back wall
    const sb = await P('polyfork/sideboard-dd343b', {width: 6.6}, -15.2, 0, BZ + 1.1);
    const ty = sb.userData.top;
    drinks = grp(g, -15.2, ty, BZ + 1.1);
    drinksTop = local(-15.2, ty, BZ + 1.1);
    punchBowl(E, drinks, -1.2, 0, 0.1);
    E.handmade(drinks, 'punch bowl + red cups + contest jar (drinks)');
    await P('polyfork/wine-bottle-75a822', {height: 1.25}, 1.2, 0, -0.3, 0, drinks);
    await P('polyfork/wine-bottle-75a822', {height: 1.25}, 1.6, 0, 0.0, 0.6, drinks);
    await P('polyfork/whiskey-bottle-and-glass-fa24b4', {height: 1.1}, 2.4, 0, -0.2, -0.3, drinks);
    redCup(drinks, 0.6, 0, 0.6, 5);
    redCup(drinks, 0.2, 0, 0.5);
    contestJar(E, drinks, 2.6, 0, 0.55);
    // ugly sweater poster above the sideboard, wreath on the left wall, stockings-free (no mantel)
    paperSign(E, g, ['UGLY SWEATER', 'PARTY'], -15.2, 6.4, BZ + 0.12, {w: 6.0, h: 2.8, bg: '#1d5a32', fg: '#fff3d0', border: '#c8282e', font: 'bold 150px Arial Black'});
    await P('kenney/holiday-kit/wreath-decorated', {height: 2.6}, LX + 0.25, 7.2, 3.0, PI / 2);
    // low bookcase between the window and the tree: stockings hung off it, two framed prints above
    const bc = await P('kenney/furniture-kit/bookcaseOpenLow', {width: 5.2}, 6.6, 0, BZ + 1.0);
    const bt = bc.userData.top;
    for (let i = 0; i < 3; i++) await P('kenney/holiday-kit/' + ['sock-red-cane', 'sock-green', 'sock-red'][i], {height: 1.5}, 5.0 + i * 1.6, bt - 1.45, BZ + 2.0, 0);
    await P('kenney/holiday-kit/candy-cane-red', {height: 1.1}, 4.6, bt, BZ + 0.9, 0.3);
    await P('kenney/holiday-kit/snowman', {height: 1.2}, 8.4, bt, BZ + 1.0, -0.3);
    parts.frames = [await P('polyfork/framed-wall-art-d2c8a2', {height: 2.6}, 5.2, bt + 1.6, BZ + 0.05), await P('polyfork/framed-wall-art-d2c8a2', {height: 2.0}, 8.2, bt + 2.0, BZ + 0.05)];
    // warm-white runs strung across the ceiling, corner to corner
    for (const [a, b] of [
      [V(LX + 0.5, H - 0.3, BZ + 0.5), V(RX - 0.5, H - 0.3, 8)],
      [V(RX - 0.5, H - 0.3, BZ + 0.5), V(LX + 0.5, H - 0.3, 8)]
    ])
      parts.lights.push(bulbRun(g, a, b, {n: 34, sag: 1.8, warm: true}));
    // a bulb run along the left wall above the sofa
    parts.lights.push(bulbRun(g, V(LX + 0.3, H - 1.1, -10), V(LX + 0.3, H - 1.1, 10), {n: 26, sag: 0.6}));
    await P('kenney/furniture-kit/sideTable', {height: 1.8}, LX + 2, 0, 8.4);
    await P('kenney/furniture-kit/lampRoundTable', {height: 1.6}, LX + 2, 1.8, 8.4);
  }

  if (nye) {
    // --- back wall: TV on a media unit (left of centre), window with fireworks (right of centre)
    win = cityWindow(E, g, 11, 5.6, BZ + 0.05, 10.5, 6.6, {snow: false, fireworks: true, bright: true});
    const mu = await P('polyfork/low-media-unit-645e61', {width: 8.0}, -8.0, 0, BZ + 1.0);
    tv = await makeTV(E, g, -8.0, mu.userData.top, BZ + 1.0, year);
    // --- champagne table on the right, in front of the window corner
    const tbl = await P('polyfork/folding-dining-table-7b68ce', {width: 7.4}, 10.5, 0, BZ + 4.6);
    const ty = tbl.userData.top;
    const cloth = box(7.8, 0.04, 4.4, M(0x15161c, {roughness: 0.55}), g, 10.5, ty + 0.02, BZ + 4.6);
    cloth.castShadow = false;
    box(7.8, 1.6, 0.03, M(0x15161c, {roughness: 0.55}), g, 10.5, ty - 0.78, BZ + 6.82);
    box(7.8, 0.18, 0.05, M(0xd4a640, {metalness: 0.8, roughness: 0.3}), g, 10.5, ty - 0.1, BZ + 6.85);
    drinks = grp(g, 10.5, ty + 0.04, BZ + 4.6);
    drinksTop = local(10.5, ty + 0.04, BZ + 4.6);
    for (let i = 0; i < 3; i++) {
      const b = await P('polyfork/wine-bottle-75a822', {height: 1.3}, -2.6 + i * 0.5, 0, -1.0 + (i % 2) * 0.4, i, drinks);
      foilNeck(E, b, 1.3);
    }
    parts.flutes = [];
    for (let i = 0; i < 10; i++) {
      const f = await P('polyfork/stemmed-wine-glass-a4f002', {height: 0.85}, -0.6 + (i % 5) * 0.55, 0, 0.3 + Math.floor(i / 5) * 0.6, 0, drinks);
      f.scale.x *= 0.7;
      f.scale.z *= 0.7;
      parts.flutes.push(f);
    }
    await P('kenney/food-kit/cake', {width: 1.4}, 2.4, 0, 0.2, 0, drinks);
    parts.bucket = await P('polyfork/champagne-ice-bucket-stand-5b9d7a', {height: 3.0}, 15.6, 0, BZ + 3.6);
    // gifts handle = the bottle row (nye has no gift pile); a party-hat stack stands in
    gifts.g = drinks;
    // --- balloons: ceiling clusters, corner bunches, a few on the floor
    parts.balloons = balloons(E, g, {W, D, H, BZ, LX, RX, rnd});
    E.handmade(parts.balloons, 'balloons (gold/silver/black)');
    // --- confetti on the floor
    parts.confetti = floorConfetti(E, g, {W, D, rnd, colors: [0xd4a640, 0xe8e8ee, 0x111111, 0xd4a640, 0xc0c4cc]});
    E.handmade(parts.confetti, 'floor confetti');
    // a gold bulb run along the top of the back wall
    parts.lights = [bulbRun(g, V(-W / 2 + 1, H - 0.9, BZ + 0.3), V(W / 2 - 1, H - 0.9, BZ + 0.3), {n: 40, sag: 0.4, warm: true})];
  }

  // ---------- crowd spots (world): open floor in the front two thirds, facing +z with a little turn toward the centre
  const spots = [];
  const n = o.crowd ?? 12;
  const zs = office ? [-4, 0, 3.8, 7.4] : [-4, -0.6, 2.8, 6.2];
  const xs = office ? [-9, -4, 1, 6, -6.5, -1.5, 3.5, 8.5] : [-6, -1.5, 3, 7.5, -4, 0.5, 5, 9.5];
  for (let r = 0; r < zs.length && spots.length < n; r++)
    for (let c = 0; c < 4 && spots.length < n; c++) {
      const lx = xs[(r % 2) * 4 + c] + (rnd() - 0.5) * 1.2,
        lz = zs[r] + (rnd() - 0.5) * 1.0;
      const p = local(lx, 0, lz);
      spots.push({x: p.x, z: p.z, ry: -lx * 0.03 + (rnd() - 0.5) * 0.5});
    }

  // ---------- lights
  function light(preset = o.mood || (nye ? 'party' : 'party')) {
    E.mood('inside');
    const {hemi, sun, renderer} = E;
    const warm = 0xffc27a;
    if (office) {
      const on = preset === 'bright' ? 1 : preset === 'dim' || preset === 'midnight' ? 0.05 : 0.55;
      parts.panelMat.emissiveIntensity = 0.15 + on * 0.6;
      hemi.color.setHex(0xe8eeff);
      hemi.groundColor.setHex(0x3a3630);
      hemi.intensity = 0.35 + on * 1.0;
      sun.intensity = 0.2 + on * 0.6;
      sun.color.setHex(0xf0f2ff);
      E.lights(
        {p: local(1, 9.5, BZ + 8), i: 20 + (1 - on) * 18, c: warm, d: 26},
        {p: local(RX - 6.5, 7.5, -2), i: 14 + (1 - on) * 10, c: 0xffb070, d: 18},
        {p: local(-13, 7, 4), i: 10 + on * 14, c: 0xdfe6ff, d: 30}
      );
    } else {
      const dim = preset === 'dim' || preset === 'midnight';
      hemi.color.setHex(xmas ? 0xffe2c0 : 0xd8d0ff);
      hemi.groundColor.setHex(0x2a2018);
      hemi.intensity = dim ? 0.35 : 0.85;
      sun.intensity = dim ? 0.12 : 0.35;
      sun.color.setHex(0xffe6c8);
      renderer.toneMappingExposure = dim ? 0.95 : 1.05;
      const treeP = xmas ? local(RX - 10, 8, BZ + 10) : local(-8, 6, BZ + 7);
      E.lights(
        {p: local(LX + 4, 9, -2.8), i: dim ? 12 : 30, c: warm, d: 26},
        {p: treeP, i: dim ? 12 : 16, c: xmas ? 0xffa860 : 0x7aa0ff, d: 20},
        {p: local(4, 9, 6), i: dim ? 6 : 18, c: xmas ? 0xffd2a0 : 0xffd890, d: 28}
      );
    }
  }
  const lightPresets = ['party', 'dim', 'bright', 'midnight'];

  // ---------- per-frame: window (fireworks / snow) redraw
  function tick(T = 0) {
    if (win) win.draw(T);
  }
  tick(0);

  // ---------- confetti burst (particles.js; built now so the build order stays fixed)
  let burst = () => {};
  if (o.confetti ?? nye) {
    const PX = makeParticles(E);
    const cols = nye
      ? [
          [0.85, 0.66, 0.25],
          [0.9, 0.9, 0.93],
          [0.08, 0.08, 0.09],
          [0.95, 0.78, 0.35]
        ]
      : xmas
        ? [
            [0.8, 0.12, 0.15],
            [0.12, 0.55, 0.25],
            [0.95, 0.95, 0.95],
            [0.85, 0.66, 0.25]
          ]
        : [
            [0.9, 0.2, 0.25],
            [0.25, 0.5, 0.95],
            [0.95, 0.8, 0.2],
            [0.3, 0.8, 0.4]
          ];
    const at0 = local(0, 9, 2);
    const ems = cols.map((c, i) =>
      PX.add('sparks', {
        at: at0,
        burst: 60,
        burstSpread: 0.06,
        life: [3.5, 5.0],
        shape: 'sphere',
        radius: 0.6,
        vel: [0, 7, 0],
        velJit: [7, 4, 7],
        g: [0, -9, 0],
        k: 2.2,
        sway: [0.5, 5],
        size: [0.16, 0.15],
        sizeJit: 0.35,
        spin: 8,
        stretch: 0.05,
        tex: 'soft',
        blend: 'normal',
        intensity: 1,
        seed: 900 + i * 31,
        color: [
          [0, ...c, 1],
          [0.85, ...c, 1],
          [1, ...c, 0]
        ]
      })
    );
    // particle quads sit at the world origin; give them a bounds box inside the room so framing tools (set_preview) ignore them
    for (const em of ems) em.mesh.geometry.boundingBox = new THREE.Box3(at0.clone(), at0.clone());
    burst = (t, at) => {
      for (const em of ems) em.update(t, at ? {at} : {});
    };
  }

  light(o.mood);
  return {
    g,
    X,
    Z,
    W,
    D,
    H,
    theme,
    banner,
    tv,
    drinks,
    drinksTop,
    gifts,
    spots,
    light,
    lightPresets,
    tick,
    burst,
    local,
    wall: {back: BZ, left: LX, right: RX},
    parts,
    // shorthands from the brief
    setText: t => banner.setText(t),
    setCountdown: t => tv && tv.setCountdown(t)
  };
}

// =====================================================================================================
// hand-built pieces (searched first: catalog + Polyfork had no banner, balloon, confetti, foil tray, punch bowl, red cup,
// fireworks or countdown screen)

function makeBanner(E, parent, theme, {text, y, z, maxW, unit = 1.15}) {
  // y = top edge of the banner. Text longer than 15 letters splits into two rows at the space nearest the middle
  // (vertical frames see ~20 units of back wall), e.g. "HAPPY NEW YEAR" / "2027".
  const {THREE} = E;
  const mat = new THREE.MeshStandardMaterial({transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7});
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.position.set(0, y, z);
  m.castShadow = false;
  parent.add(m);
  E.handmade(m, 'party banner');
  let last = null;
  const split = t => {
    if (t.length <= 15 || !t.includes(' ')) return [t];
    let best = -1;
    for (let i = 0; i < t.length; i++) if (t[i] === ' ' && (best < 0 || Math.abs(i - t.length / 2) < Math.abs(best - t.length / 2))) best = i;
    // prefer splitting off a trailing year / number as its own row
    const yr = /^(.*\S)\s+(\d{2,4})$/.exec(t);
    if (yr && yr[1].length <= 15) return [yr[1], yr[2]];
    return [t.slice(0, best), t.slice(best + 1)];
  };
  function setText(t) {
    t = String(t).toUpperCase().trim();
    if (t === last) return;
    last = t;
    const rows = split(t);
    const n = Math.max(...rows.map(r => r.length));
    const office = theme === 'office';
    const cell = office ? 160 : 120,
      rowH = office ? 224 : 180;
    const cw = n * cell + 40,
      ch = rows.length * rowH + 30;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const x = c.getContext('2d');
    let k = 0;
    rows.forEach((row, ri) => {
      const chars = [...row];
      const x0 = (cw - chars.length * cell) / 2;
      const top = 10 + ri * rowH;
      if (office) {
        // one letter per sheet of printer paper, taped edge to edge (spaces = a gap)
        const cols = ['#d6262e', '#1f8a3c', '#1f5fd0', '#e0a010'];
        const sw = 150,
          sh = 194;
        chars.forEach((L, i) => {
          if (L === ' ') return;
          const px = x0 + i * cell + 5,
            py = top + 6 + ((i * 37) % 3) * 4;
          x.save();
          x.translate(px + sw / 2, py + sh / 2);
          x.rotate((((i * 53 + ri * 11) % 7) - 3) * 0.008);
          x.fillStyle = '#fbfbf6';
          x.fillRect(-sw / 2, -sh / 2, sw, sh);
          x.strokeStyle = 'rgba(0,0,0,.18)';
          x.lineWidth = 2;
          x.strokeRect(-sw / 2, -sh / 2, sw, sh);
          x.fillStyle = cols[k++ % cols.length];
          x.font = 'bold 150px "Comic Sans MS", "Chalkboard SE", Arial';
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText(L, 0, 8);
          x.fillStyle = 'rgba(235,235,220,.8)'; // tape
          x.fillRect(-sw / 2 - 8, -sh / 2 - 6, 30, 14);
          x.fillRect(sw / 2 - 22, -sh / 2 - 6, 30, 14);
          x.restore();
        });
      } else {
        // bunting: a cord with a pennant per letter (christmas red/green/cream, nye black + gold)
        const ph = 150,
          sag = 14;
        const cy = i => top + 8 + Math.sin((i / Math.max(1, chars.length)) * PI) * sag;
        x.strokeStyle = theme === 'nye' ? '#c9a040' : '#f2e6c8';
        x.lineWidth = 5;
        x.beginPath();
        for (let i = 0; i <= chars.length; i++) x.lineTo(x0 + i * cell, cy(i));
        x.stroke();
        const fills = theme === 'nye' ? ['#121216', '#1c1c22'] : ['#c4262e', '#1d6a3a', '#f3efe4'];
        const inks = theme === 'nye' ? ['#e2b84a', '#f0d27a'] : ['#fff6e0', '#fff6e0', '#c4262e'];
        chars.forEach((L, i) => {
          if (L === ' ') return;
          const a0 = x0 + i * cell + 5,
            a1 = x0 + (i + 1) * cell - 5;
          const y0 = cy(i),
            y1 = cy(i + 1);
          x.fillStyle = fills[k % fills.length];
          x.beginPath();
          x.moveTo(a0, y0);
          x.lineTo(a1, y1);
          x.lineTo((a0 + a1) / 2, (y0 + y1) / 2 + ph);
          x.closePath();
          x.fill();
          if (theme === 'nye') {
            x.strokeStyle = '#c9a040';
            x.lineWidth = 4;
            x.stroke();
          }
          x.fillStyle = inks[k++ % inks.length];
          x.font = 'bold 80px "Arial Black", Arial';
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText(L, (a0 + a1) / 2, (y0 + y1) / 2 + ph * 0.34);
        });
      }
    });
    if (mat.map) mat.map.dispose();
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 8;
    mat.map = tx;
    mat.needsUpdate = true;
    const wU = Math.min(maxW, (cw / cell) * unit),
      hU = (wU * ch) / cw;
    m.scale.set(wU, hU, 1);
    m.position.y = y - hU / 2;
    m.userData.size = [wU, hU];
  }
  setText(text);
  return {mesh: m, setText};
}

/** window onto a night city (optionally falling snow or fireworks). draw(T) redraws the canvas. */
function cityWindow(E, parent, x, y, z, w, h, {snow = false, fireworks = false, seed = 3, bright = false} = {}) {
  const {THREE, box, M} = E;
  const CW = 512,
    CH = Math.round((512 * h) / w);
  const c = document.createElement('canvas');
  c.width = CW;
  c.height = CH;
  const g2 = c.getContext('2d');
  // static skyline once
  const sky = document.createElement('canvas');
  sky.width = CW;
  sky.height = CH;
  const s = sky.getContext('2d');
  let st = seed * 7919;
  const r = () => ((st = (st * 16807) % 2147483647), (st - 1) / 2147483646);
  const gr = s.createLinearGradient(0, 0, 0, CH);
  gr.addColorStop(0, '#060a1c');
  gr.addColorStop(0.7, '#17224a');
  gr.addColorStop(1, '#2a2f58');
  s.fillStyle = gr;
  s.fillRect(0, 0, CW, CH);
  for (let i = 0; i < 26; i++) {
    const bw = 24 + r() * 46,
      bh = CH * (0.18 + r() * 0.42),
      bx = r() * CW;
    s.fillStyle = `hsl(228,25%,${7 + r() * 6}%)`;
    s.fillRect(bx, CH - bh, bw, bh);
    for (let wy = CH - bh + 8; wy < CH - 6; wy += 11)
      for (let wx = bx + 5; wx < bx + bw - 6; wx += 9)
        if (r() < 0.32) {
          s.fillStyle = r() < 0.8 ? 'rgba(255,214,140,.75)' : 'rgba(200,220,255,.6)';
          s.fillRect(wx, wy, 4, 5);
        }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const glass = new THREE.MeshBasicMaterial({map: tex, toneMapped: false, color: bright ? 0xffffff : 0xcfcfcf});
  const q = new THREE.Group();
  q.position.set(x, y, z);
  parent.add(q);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass);
  pane.castShadow = false;
  q.add(pane);
  const tr = M(0xf2f0ea);
  for (const [a, b, cx, cy] of [
    [w + 0.6, 0.45, 0, h / 2],
    [w + 0.6, 0.45, 0, -h / 2],
    [0.45, h + 0.4, w / 2, 0],
    [0.45, h + 0.4, -w / 2, 0],
    [0.22, h, 0, 0]
  ])
    box(a, b, 0.35, tr, q, cx, cy, 0.12);
  box(w + 1.2, 0.25, 0.9, tr, q, 0, -h / 2 - 0.2, 0.4); // sill
  const hh = (a, b) => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  function draw(T) {
    g2.drawImage(sky, 0, 0);
    if (snow) {
      g2.fillStyle = 'rgba(255,255,255,.85)';
      for (let i = 0; i < 140; i++) {
        const sp = 18 + hh(i, 1) * 26;
        const px = (hh(i, 2) * CW + Math.sin(T * 0.8 + i) * 10 + CW) % CW;
        const py = (hh(i, 3) * CH + T * sp) % CH;
        const rad = 1 + hh(i, 4) * 2.2;
        g2.beginPath();
        g2.arc(px, py, rad, 0, 7);
        g2.fill();
      }
      g2.fillStyle = '#e8eef6';
      g2.fillRect(0, CH - 10, CW, 10);
    }
    if (fireworks) {
      // a burst every ~0.7 s, each lives 2.2 s: rise, pop, fall + fade. Pure function of T.
      const period = 0.7,
        life = 2.4;
      const k0 = Math.floor((T - life) / period),
        k1 = Math.floor(T / period);
      g2.globalCompositeOperation = 'lighter';
      for (let k = k0; k <= k1; k++) {
        const age = T - k * period;
        if (age < 0 || age > life) continue;
        const cx = CW * (0.12 + hh(k, 1) * 0.76),
          cy = CH * (0.16 + hh(k, 2) * 0.34);
        const hue = [42, 48, 0, 200, 320, 120][Math.floor(hh(k, 3) * 6)];
        const rise = 0.35;
        if (age < rise) {
          const yy = CH - (CH - cy) * (age / rise);
          g2.fillStyle = `hsla(${hue},90%,80%,.9)`;
          g2.fillRect(cx - 1.5, yy, 3, 10);
          continue;
        }
        const a = age - rise,
          R = CW * (0.16 + hh(k, 4) * 0.1) * (1 - Math.exp(-a * 3.2));
        const fade = Math.max(0, 1 - a / (life - rise));
        const N = 36;
        for (let i = 0; i < N; i++) {
          const ang = (i / N) * PI * 2 + hh(k, 5);
          const px = cx + Math.cos(ang) * R,
            py = cy + Math.sin(ang) * R + a * a * 22;
          g2.fillStyle = `hsla(${hue},95%,${62 + 20 * fade}%,${fade})`;
          g2.beginPath();
          g2.arc(px, py, 3.4 * (0.5 + fade * 0.6), 0, 7);
          g2.fill();
          g2.fillStyle = `hsla(${hue},95%,70%,${fade * 0.35})`;
          g2.beginPath();
          g2.arc(cx + Math.cos(ang) * R * 0.75, cy + Math.sin(ang) * R * 0.75 + a * a * 18, 1.6, 0, 7);
          g2.fill();
        }
        if (a < 0.18) {
          const fl = g2.createRadialGradient(cx, cy, 0, cx, cy, 60);
          fl.addColorStop(0, `hsla(${hue},100%,92%,${0.9 * (1 - a / 0.18)})`);
          fl.addColorStop(1, 'hsla(0,0%,0%,0)');
          g2.fillStyle = fl;
          g2.fillRect(cx - 60, cy - 60, 120, 120);
        }
      }
      g2.globalCompositeOperation = 'source-over';
    }
    tex.needsUpdate = true;
  }
  draw(0);
  return {group: q, draw, tex, pane};
}

/** TV with a canvas screen: generic ball-drop countdown (no network logos). setCountdown(text). */
async function makeTV(E, parent, x, y, z, year) {
  const {THREE} = E;
  const tvm = await E.A('polyfork/flat-screen-television-97b1f3', {width: 7.2, keepMaterials: true});
  const b = new THREE.Box3().setFromObject(tvm);
  const size = b.getSize(new THREE.Vector3());
  tvm.position.set(x, y, z);
  parent.add(tvm);
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 576;
  const g2 = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const scrW = size.x * 0.9,
    scrH = scrW * (9 / 16);
  // screen plane: centred on the panel's upper part (the stand sits below)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(scrW, scrH), new THREE.MeshBasicMaterial({map: tex, toneMapped: false, color: 0xb8b8b8}));
  screen.position.set(x, y + size.y - scrH / 2 - size.x * 0.035, z + size.z / 2 + 0.03);
  screen.castShadow = false;
  parent.add(screen);
  E.handmade(screen, 'TV countdown screen');
  let last = null;
  function setCountdown(text = '0:10') {
    text = String(text);
    if (text === last) return;
    last = text;
    const w = 1024,
      h = 576;
    const gr = g2.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#0a1030');
    gr.addColorStop(1, '#262a64');
    g2.fillStyle = gr;
    g2.fillRect(0, 0, w, h);
    // skyline silhouette + the ball on its pole
    g2.fillStyle = '#0c0f22';
    let st = 11;
    const r = () => ((st = (st * 16807) % 2147483647), (st - 1) / 2147483646);
    for (let i = 0; i < 22; i++) {
      const bw = 30 + r() * 60,
        bh = 120 + r() * 200;
      g2.fillRect(r() * w, h - bh, bw, bh);
    }
    g2.fillStyle = '#121633';
    g2.fillRect(w * 0.8, h - 380, 70, 380);
    g2.fillStyle = '#c8ccd8';
    g2.fillRect(w * 0.8 + 32, h - 470, 6, 100);
    const bx = w * 0.8 + 35,
      by = h - 470;
    const bg = g2.createRadialGradient(bx - 10, by - 10, 4, bx, by, 34);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.4, '#cfe0ff');
    bg.addColorStop(1, '#5a7ad0');
    g2.fillStyle = bg;
    g2.beginPath();
    g2.arc(bx, by, 34, 0, 7);
    g2.fill();
    // lower third + countdown
    g2.fillStyle = 'rgba(0,0,0,.55)';
    g2.fillRect(0, h - 92, w, 92);
    g2.fillStyle = '#e2b84a';
    g2.font = 'bold 44px Arial';
    g2.textAlign = 'left';
    g2.textBaseline = 'middle';
    g2.fillText(`NEW YEAR'S EVE ${year}`, 34, h - 46);
    g2.fillStyle = '#ff3b3b';
    g2.fillRect(w - 150, h - 70, 116, 46);
    g2.fillStyle = '#fff';
    g2.font = 'bold 32px Arial';
    g2.fillText('LIVE', w - 128, h - 46);
    g2.textAlign = 'center';
    g2.font = `bold ${text.length > 5 ? 180 : 240}px "Arial Black", Arial`;
    g2.fillStyle = 'rgba(0,0,0,.4)';
    g2.fillText(text, w * 0.42 + 6, h * 0.42 + 6);
    g2.fillStyle = '#ffffff';
    g2.fillText(text, w * 0.42, h * 0.42);
    tex.needsUpdate = true;
  }
  setCountdown('0:10');
  return {group: tvm, screen, setCountdown, tex};
}

/** whiteboard marker text on a Polyfork whiteboard */
function wbText(E, wb, lines) {
  const {THREE} = E;
  const s = wb.userData.size;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * s.y) / s.x);
  const x = c.getContext('2d');
  x.fillStyle = '#f7f7f2';
  x.fillRect(0, 0, c.width, c.height);
  const inks = ['#c4262e', '#1f4fb0', '#1f7a3c', '#333'];
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  lines.forEach((L, i) => {
    x.fillStyle = inks[i % inks.length];
    x.font = `bold ${i === 0 ? 62 : 46}px "Marker Felt", "Comic Sans MS", Arial`;
    x.fillText(L, c.width / 2, c.height * (0.22 + i * 0.19));
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(s.x * 0.86, s.y * 0.74), new THREE.MeshStandardMaterial({map: t, roughness: 0.5}));
  p.position.set(wb.position.x, wb.position.y + s.y * 0.52, wb.position.z + s.z / 2 + 0.03);
  wb.parent.add(p);
  E.handmade(p, 'whiteboard writing');
  return p;
}

/** taped paper sign on a wall */
function paperSign(E, parent, lines, x, y, z, {w = 2.4, h = 2, bg = '#fbfbf6', fg = '#c4262e', border = null, font = 'bold 120px "Comic Sans MS", Arial'} = {}) {
  const {THREE} = E;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g2 = c.getContext('2d');
  g2.fillStyle = bg;
  g2.fillRect(0, 0, c.width, c.height);
  if (border) {
    g2.strokeStyle = border;
    g2.lineWidth = 18;
    g2.strokeRect(14, 14, c.width - 28, c.height - 28);
  }
  g2.fillStyle = fg;
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  const size = parseInt(/(\d+)px/.exec(font)[1], 10);
  g2.font = font.replace(/\d+px/, Math.round(size * 0.55) + 'px');
  lines.forEach((L, i) => {
    const ty = c.height / 2 + (i - (lines.length - 1) / 2) * size * 0.62;
    const tw = g2.measureText(L).width,
      max = c.width * 0.86;
    g2.save();
    g2.translate(c.width / 2, ty);
    if (tw > max) g2.scale(max / tw, 1);
    g2.fillText(L, 0, 0);
    g2.restore();
  });
  g2.fillStyle = 'rgba(230,230,215,.8)';
  g2.fillRect(c.width / 2 - 40, 0, 80, 22);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({map: t, roughness: 0.8}));
  p.position.set(x, y, z);
  p.rotation.z = (((lines.join('').length * 7) % 5) - 2) * 0.012;
  p.castShadow = false;
  parent.add(p);
  E.handmade(p, 'paper sign: ' + lines.join(' '));
  return p;
}

/** a few ornament balls hung on a tree (centre base pos, height) */
function ornaments(E, parent, base, h, rnd, n = 10) {
  const {THREE} = E;
  const q = new THREE.Group();
  parent.add(q);
  const cols = [0xc4262e, 0xd4a640, 0x2f6fe0, 0xe8e8ee];
  const geo = new THREE.SphereGeometry(0.17, 10, 8);
  for (let i = 0; i < n; i++) {
    const t = 0.3 + rnd() * 0.55;
    const r = (1 - t) * h * 0.22 + 0.15;
    const a = rnd() * PI * 2;
    const m = new THREE.Mesh(geo, E.M(cols[i % cols.length], {metalness: 0.6, roughness: 0.25}));
    m.position.set(base.x + Math.cos(a) * r, base.y + t * h, base.z + Math.abs(Math.sin(a)) * r);
    q.add(m);
  }
  E.handmade(q, 'tree ornaments');
  return q;
}

/** glass punch bowl with red punch and a ladle */
function punchBowl(E, parent, x, y, z) {
  const {THREE, M} = E;
  const q = new THREE.Group();
  q.position.set(x, y, z);
  parent.add(q);
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(new THREE.Vector2(0.25 + Math.sin(t * PI * 0.5) * 0.85, 0.12 + t * 0.62));
  }
  pts.unshift(new THREE.Vector2(0, 0.12), new THREE.Vector2(0.35, 0.0), new THREE.Vector2(0.35, 0.12));
  const glass = new THREE.MeshStandardMaterial({color: 0xdfe8f0, transparent: true, opacity: 0.38, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide});
  const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), glass);
  b.renderOrder = 2;
  q.add(b);
  const punch = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.5, 0.42, 24), M(0xb0182a, {roughness: 0.15}));
  punch.position.y = 0.36;
  q.add(punch);
  const lad = M(0xc8ccd4, {metalness: 0.9, roughness: 0.25});
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 6), lad);
  h.position.set(0.45, 0.95, 0);
  h.rotation.z = -0.55;
  q.add(h);
  // orange slices floating
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12), M(0xf0a030));
    s.position.set(Math.cos(i * 2.1) * 0.45, 0.58, Math.sin(i * 2.1) * 0.45);
    q.add(s);
  }
  return q;
}

/** ballot jar + card for the ugly sweater contest */
function contestJar(E, parent, x, y, z) {
  const {THREE, M} = E;
  const q = new THREE.Group();
  q.position.set(x, y, z);
  parent.add(q);
  const jar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.7, 16, 1, true),
    new THREE.MeshStandardMaterial({color: 0xe6eef4, transparent: true, opacity: 0.35, roughness: 0.05, side: THREE.DoubleSide})
  );
  jar.position.y = 0.35;
  q.add(jar);
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.14), M(0xfbfbf6));
    p.position.set(Math.sin(i * 2.3) * 0.15, 0.05 + i * 0.04, Math.cos(i * 1.7) * 0.15);
    p.rotation.set(i, i * 0.7, 0.3);
    q.add(p);
  }
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g2 = c.getContext('2d');
  g2.fillStyle = '#fbfbf6';
  g2.fillRect(0, 0, 256, 160);
  g2.fillStyle = '#c4262e';
  g2.font = 'bold 44px Arial';
  g2.textAlign = 'center';
  g2.fillText('VOTE:', 128, 54);
  g2.fillStyle = '#1d6a3a';
  g2.font = 'bold 30px Arial';
  g2.fillText('UGLIEST', 128, 96);
  g2.fillText('SWEATER', 128, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.47), new THREE.MeshStandardMaterial({map: t}));
  card.position.set(0, 0.25, 0.4);
  card.rotation.x = -0.3;
  q.add(card);
  const tent = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 0.3), M(0xfbfbf6));
  tent.position.set(0, 0.02, 0.5);
  q.add(tent);
  return q;
}

/** gold foil over a bottle neck (champagne) */
function foilNeck(E, bottle, h) {
  const {THREE, M} = E;
  const f = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, h * 0.22, 10), M(0xd4a640, {metalness: 0.85, roughness: 0.3}));
  f.position.set(0, (h * 0.89) / bottle.scale.y, 0);
  f.scale.set(1 / bottle.scale.x, 1 / bottle.scale.y, 1 / bottle.scale.z);
  bottle.add(f);
}

/** NYE balloons: a ceiling layer, corner bunches on strings, a few loose on the floor */
function balloons(E, parent, {W, D, H, BZ, LX, RX, rnd}) {
  const {THREE} = E;
  const q = new THREE.Group();
  parent.add(q);
  const mats = [
    new THREE.MeshStandardMaterial({color: 0xd9a63c, metalness: 0.75, roughness: 0.28}),
    new THREE.MeshStandardMaterial({color: 0xc9ccd4, metalness: 0.8, roughness: 0.22}),
    new THREE.MeshStandardMaterial({color: 0x121216, metalness: 0.3, roughness: 0.25})
  ];
  const geo = new THREE.SphereGeometry(1, 18, 14);
  const knot = new THREE.ConeGeometry(0.1, 0.16, 8);
  const strM = new THREE.MeshStandardMaterial({color: 0xe8e8e8, roughness: 0.6});
  const R = 0.62; // ~30 cm party balloon
  function one(x, y, z, k, str = 0) {
    const m = mats[k % 3];
    const b = new THREE.Mesh(geo, m);
    b.scale.set(R, R * 1.18, R);
    b.position.set(x, y, z);
    b.castShadow = true;
    q.add(b);
    const kn = new THREE.Mesh(knot, m);
    kn.position.set(x, y - R * 1.18 - 0.05, z);
    kn.rotation.x = PI;
    q.add(kn);
    if (str > 0) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, str, 4), strM);
      s.position.set(x + (rnd() - 0.5) * 0.15, y - R * 1.18 - str / 2, z);
      s.rotation.z = (rnd() - 0.5) * 0.08;
      q.add(s);
    }
    return b;
  }
  // ceiling: floated up, bumping the ceiling, strings hanging (keep the banner + TV + window clear)
  let k = 0;
  for (let i = 0; i < 34; i++) {
    const x = (rnd() - 0.5) * (W - 3),
      z = BZ + 7 + rnd() * (D - 11);
    one(x, H - R * 1.18 - 0.02, z, k++, 2.5 + rnd() * 3);
  }
  // a packed row against the back wall above the banner (no strings, so the banner stays readable)
  for (let i = 0; i < 26; i++) {
    const x = -W / 2 + 1.2 + (i / 25) * (W - 2.4) + (rnd() - 0.5) * 0.5,
      z = BZ + 0.9 + rnd() * 2.2;
    one(x, H - R * 1.18 - 0.02 - rnd() * 0.15, z, k++, 0);
  }
  // corner bunches tied to the floor (left back corner, beside the sofa, right front)
  for (const [cx, cz, nb, base] of [
    [LX + 2.0, BZ + 2.0, 9, 6.0],
    [RX - 1.8, 3.0, 7, 6.0],
    [3.9, BZ + 1.6, 5, 4.8]
  ]) {
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * PI * 2,
        rr = i === 0 ? 0 : 0.7 + (i % 2) * 0.4;
      const y = base + (i % 3) * 0.9 + rnd() * 0.4;
      one(cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr * 0.8, k++, 0);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, y - R * 1.2, 4), strM);
      s.position.set(cx + (Math.cos(a) * rr) / 2, (y - R * 1.2) / 2, cz + (Math.sin(a) * rr * 0.8) / 2);
      s.lookAt(cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr * 0.8);
      s.rotateX(PI / 2);
      q.add(s);
    }
    const wgt = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.45), mats[0]);
    wgt.position.set(cx, 0.18, cz);
    q.add(wgt);
  }
  // loose on the floor
  for (let i = 0; i < 6; i++) {
    const x = (rnd() - 0.5) * (W - 8),
      z = BZ + 7 + rnd() * (D - 10);
    const b = one(x, R * 1.0, z, k++, 0);
    b.rotation.z = PI / 2 + (rnd() - 0.5);
  }
  return q;
}

/** confetti scattered on the floor (one InstancedMesh) */
function floorConfetti(E, parent, {W, D, rnd, colors, n = 900}) {
  const {THREE} = E;
  const geo = new THREE.PlaneGeometry(0.2, 0.12);
  geo.rotateX(-PI / 2);
  const mat = new THREE.MeshStandardMaterial({metalness: 0.55, roughness: 0.35, side: THREE.DoubleSide});
  const im = new THREE.InstancedMesh(geo, mat, n);
  const m4 = new THREE.Matrix4(),
    q4 = new THREE.Quaternion(),
    e = new THREE.Euler(),
    p = new THREE.Vector3(),
    s = new THREE.Vector3(1, 1, 1),
    c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    // denser toward the middle of the room
    const x = (rnd() + rnd() - 1) * (W / 2 - 1.5),
      z = (rnd() + rnd() - 1) * (D / 2 - 1.5);
    p.set(x, 0.1 + rnd() * 0.02, z);
    e.set((rnd() - 0.5) * 0.3, rnd() * PI * 2, (rnd() - 0.5) * 0.3);
    q4.setFromEuler(e);
    const k = 0.7 + rnd() * 0.7;
    s.set(k, 1, k);
    m4.compose(p, q4, s);
    im.setMatrixAt(i, m4);
    im.setColorAt(i, c.setHex(colors[i % colors.length]));
  }
  im.receiveShadow = true;
  parent.add(im);
  return im;
}
