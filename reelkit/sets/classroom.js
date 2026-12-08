// sets/classroom.js — daytime classroom (six7.html), room at x (default 540), open toward +z; whiteboard on the back wall.
//   const CL = makeClassroom(E);  CL.drawWB([['5, 6, '],['8','#c4281c']]); CL.seatAt(i) -> world pos (12 seats: 3 rows x 4)
//   CL.day() lighting preset (mood indoorday + two ceiling lights)
// Handles: CLASS group, X, WBT (whiteboard texture), drawWB(parts), SEATS[12] (local, row-major front->back, left->right), seatAt(i)
import {room, windowOn, dayWinTex} from './room.js';
export function makeClassroom(E, {x = 540, wall = 0xe6dcc0, floorC = 0xc8c0b0, board = [['5, 6, 8']]} = {}) {
  const {THREE, mesh, box, rbox, M, cv, V, lw, lights, mood} = E;
  const CLASS = room(E, x, {w: 36, d: 28, h: 14, wall, floor: 'tile', floorC});
  const WBT = cv(1024, 448, () => {});
  function drawWB(parts) {
    const g = WBT.image.getContext('2d');
    g.fillStyle = '#f6f7f4';
    g.fillRect(0, 0, 1024, 448);
    g.font = 'bold 150px "Comic Sans MS","Marker Felt",Arial';
    g.textBaseline = 'middle';
    let px = 70;
    for (const [p, c] of parts) {
      g.fillStyle = c || '#1a3a8a';
      g.fillText(p, px, 230);
      px += g.measureText(p).width;
    }
    WBT.needsUpdate = true;
  }
  drawWB(board);
  {
    const b = new THREE.Group();
    b.position.set(0, 7.6, -13.6);
    CLASS.add(b);
    rbox(18.6, 8.4, 0.3, 0x9aa0a8, b, 0, 0, 0, 0.08);
    mesh(new THREE.PlaneGeometry(18, 7.8), new THREE.MeshStandardMaterial({map: WBT, roughness: 0.3}), b, 0, 0, 0.17, false);
    rbox(10, 0.3, 0.6, 0x9aa0a8, b, 0, -4.1, 0.3, 0.05);
  }
  const SEATS = [];
  {
    const wd = M(0xc8a070, {roughness: 0.6}),
      mt = M(0x6a6e76, {metalness: 0.6, roughness: 0.4}),
      st = M(0x3a5aa0, {roughness: 0.5});
    for (const z of [-4, 1.5, 7])
      for (const sx of [-9, -3, 3, 9]) {
        rbox(4.2, 0.3, 2.4, wd, CLASS, sx, 3.7, z - 1.9, 0.05);
        for (const lx of [-1.8, 1.8]) box(0.2, 3.6, 0.2, mt, CLASS, sx + lx, 1.85, z - 1.9);
        rbox(2.2, 0.3, 2.2, st, CLASS, sx, 2.05, z, 0.06);
        box(0.25, 2, 0.25, mt, CLASS, sx, 1, z);
        SEATS.push(V(sx, 2.15, z));
      }
  }
  for (const z of [-6, 4]) windowOn(E, CLASS, -17.75, 7.5, z, Math.PI / 2, 6, 5, dayWinTex(E));
  const seatAt = i => {
    const s = SEATS[i];
    return lw(CLASS, s.x, s.y, s.z);
  }; // E.seat(c, CL.seatAt(i), Math.PI) faces the board
  function day() {
    mood('indoorday');
    lights({p: lw(CLASS, 0, 12, -4), i: 20, c: 0xfff4e0, d: 40}, {p: lw(CLASS, 0, 12, 8), i: 14, c: 0xfff4e0, d: 30});
  }
  return {CLASS, X: x, WBT, drawWB, SEATS, seatAt, day};
}
