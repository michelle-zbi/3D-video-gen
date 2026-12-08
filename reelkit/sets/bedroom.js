// sets/bedroom.js — night bedroom (reels/six7, reels/door), room at x (default 420), open toward +z.
//   const BR = await makeBedroom(E);  BR.night(lamp 0..1) lighting; BR.drawClock('3:07'); BR.bedSit(c); BR.bedLie(c)
// Handles: BEDR group, RDOOR (door leaf at local x=5 on the back wall), STRIP (light under the door), FEET[2] (shadows in the
//          strip; transient), BED, CLK (bedside clock), CLKT, drawClock(s), bedSit(c), bedLie(c), night(lamp)
import {room, doorLeaf, windowOn} from './room.js';
export async function makeBedroom(
  E,
  {x = 420, wall = 0x34405e, floorC = 0x6a6a88, blanket = '#b8303a', clock = '3:07', furniture = true} = {}
) {
  const {THREE, mesh, box, rbox, M, cv, at, lw, lights, mood} = E;
  const BEDR = room(E, x, {w: 26, d: 24, h: 12, wall, floor: 'carpet', floorC});
  const RDOOR = doorLeaf(E, BEDR, 5, -11.6, {color: 0xf2efe8, w: 4.4, h: 8.6});
  const STRIP = mesh(
    new THREE.PlaneGeometry(4.3, 0.2),
    new THREE.MeshBasicMaterial({color: 0xffe2b0, toneMapped: false}),
    BEDR,
    5,
    0.18,
    -11.42,
    false
  );
  const FEET = [-1, 1].map(s => {
    const f = box(0.85, 0.21, 0.02, new THREE.MeshBasicMaterial({color: 0x000000}), BEDR, 5 + s * 0.7, 0.18, -11.41);
    f.castShadow = false;
    return f;
  });
  E.transient(...FEET);
  const BED = new THREE.Group();
  BED.position.set(-6.5, 0, -3);
  BEDR.add(BED);
  {
    const wd = M(0x5a3a24, {roughness: 0.7});
    for (const bx of [-2.9, 2.9]) for (const bz of [-5.3, 5.3]) box(0.5, 2.2, 0.5, wd, BED, bx, 1.1, bz);
    box(6.3, 0.5, 11.1, wd, BED, 0, 2.35, 0);
    rbox(6.4, 4.6, 0.5, wd, BED, 0, 2.6, -5.6, 0.1);
    rbox(5.9, 0.9, 10.6, M(0xf2f0ea), BED, 0, 3.05, 0, 0.25);
    const bl = cv(256, 256, (g, w, h) => {
      g.fillStyle = blanket;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(20,20,40,.35)';
      for (let i = 0; i < w; i += 48) {
        g.fillRect(i, 0, 16, h);
        g.fillRect(0, i, w, 16);
      }
    });
    rbox(6.2, 0.6, 7.2, new THREE.MeshStandardMaterial({map: bl, roughness: 0.95}), BED, 0, 3.45, 1.6, 0.2);
    rbox(4.4, 0.8, 1.8, M(0xf8f8f8), BED, 0, 3.85, -4.1, 0.35);
  }
  windowOn(E, BEDR, -12.75, 7, 2, Math.PI / 2, 5, 4.5);
  const CLKT = cv(256, 96, () => {});
  function drawClock(s) {
    const g = CLKT.image.getContext('2d');
    g.fillStyle = '#0a0a0a';
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#ff2a2a';
    g.font = 'bold 70px Courier New';
    g.textAlign = 'center';
    g.fillText(s, 128, 72);
    CLKT.needsUpdate = true;
  }
  drawClock(clock);
  const CLK = new THREE.Group();
  BEDR.add(CLK);
  rbox(1.8, 0.8, 0.7, 0x1a1a1a, CLK, 0, 0, 0, 0.08);
  mesh(new THREE.PlaneGeometry(1.6, 0.6), new THREE.MeshBasicMaterial({map: CLKT, toneMapped: false}), CLK, 0, 0, 0.36, false);
  CLK.position.set(-1.6, 3.0, -10);
  if (furniture)
    await Promise.all([
      at(BEDR, 'kenney/furniture-kit/sideTable', {height: 2.6}, -1.6, 0, -10),
      at(BEDR, 'kenney/furniture-kit/desk', {width: 7}, 10.4, 0, 3, -Math.PI / 2),
      at(BEDR, 'kenney/furniture-kit/computerScreen', {width: 2.6}, 10.8, 3.3, 3, -Math.PI / 2),
      at(BEDR, 'kenney/furniture-kit/chairDesk', {height: 4}, 8.2, 0, 3, Math.PI / 2),
      at(BEDR, 'kenney/furniture-kit/rugRound', {width: 7}, 2, 0.1, 2)
    ]);
  const bedSit = c => E.seat(c, lw(BEDR, -6.5 + 3.4, 3.55, -2.5), Math.PI / 2);
  const bedLie = c => {
    const p = lw(BEDR, -6.5, 0, -0.5);
    E.put(c, p.x, p.z, 0);
    E.lieBack(c, 3.6);
  }; // on the back, head on the pillow
  function night(lamp = 1) {
    mood('inside');
    lights(
      {p: lw(BEDR, -1.6, 4.5, -9.5), i: 12 * lamp, c: 0xffb060, d: 14},
      {p: lw(BEDR, -11, 7, 2), i: 16, c: 0x6f8fff, d: 26},
      {p: lw(BEDR, 6, 9, 6), i: 8, c: 0xffd0a0, d: 22}
    );
  }
  return {BEDR, X: x, RDOOR, STRIP, FEET, BED, CLK, CLKT, drawClock, bedSit, bedLie, night};
}
