// Double playground swing. Position the returned frame by its ground centre.
export function swings(E, parent = E.scene) {
  const frame = new E.THREE.Group();
  parent.add(frame);
  E.rbox(13, .42, .42, 0x2863bb, frame, 0, 9, 0, .12);
  for (const s of [-1, 1]) {
    for (const side of [-1, 1]) {
      E.rbox(.4, 9.6, .4, 0xef5238, frame, s * 6, 4.5, side * 1.5, .1).rotation.x = -side * .32;
      E.box(.09, 7, .09, 0x22334a, frame, s * 3 + side * 1.36, 5.5, 0);
    }
    E.rbox(3, .32, 1.6, 0xffbb22, frame, s * 3, 2, 0, .12);
  }
  return frame;
}
