// work_wear.js: work uniforms that dress an existing makeChar / castOption character (reels/amazon, 2026-12-20).
//
//   import {hiVis} from '/reelkit/chars/work_wear.js';
//   const V = hiVis(E, YOU, {color: 0xc8ff1e, stripe: 0xdfe3e8, back: 'STAFF'});   // returns the group, also c.hivis
//   YOU.hivis.visible = false;                                                       // take it off for a shot
//
// hiVis: an open-front safety vest (fluorescent yellow-green or orange) over whatever the character wears: two front
// panels with a gap down the middle, a back panel, two silver reflective bands around the body and two over the
// shoulders, a dark zip edge. Fits over the suit / fleecevest / tshirt outfits (shell 2.28 x 2.0 x 1.24 at y 3).
// Optional back text (canvas). Hand-built (no catalog or Polyfork safety vest exists, searched 2026-12-20), so it is
// registered with E.handmade. No emissive materials; the fluorescent look comes from a bright, slightly glossy colour.
export function hiVis(E, c, {color = 0xc8ff1e, stripe = 0xdfe3e8, edge = 0x4a5a1a, back = '', y = 3.0} = {}) {
  const {THREE, rbox, box, M} = E;
  const g = new THREE.Group();
  g.name = 'hivis';
  c.root.add(g);
  const V = M(color, {roughness: 0.55}),
    S = M(stripe, {roughness: 0.25, metalness: 0.55}),
    Ed = M(edge, {roughness: 0.8});
  const W = 2.28, H = 1.98, D = 1.24, gap = 0.34;
  const pw = (W - gap) / 2;
  // front panels (open at the centre), back panel, side panels
  for (const s of [-1, 1]) {
    rbox(pw, H, 0.12, V, g, s * (gap / 2 + pw / 2), y, D / 2 - 0.06, 0.04);
    box(0.06, H, 0.13, Ed, g, s * (gap / 2 + 0.03), y, D / 2 - 0.05); // zip / binding edge
    rbox(0.12, H, D, V, g, s * (W / 2 - 0.06), y, 0, 0.04);
  }
  rbox(W, H, 0.12, V, g, 0, y, -D / 2 + 0.06, 0.04);
  // shoulder straps
  for (const s of [-1, 1]) rbox(0.62, 0.14, D, V, g, s * 0.7, y + H / 2 - 0.02, 0, 0.04);
  // reflective bands: two around the body (front halves, sides, back), two up over the shoulders
  for (const by of [y - 0.45, y + 0.12]) {
    for (const s of [-1, 1]) {
      box(pw, 0.2, 0.02, S, g, s * (gap / 2 + pw / 2), by, D / 2 + 0.01);
      box(0.02, 0.2, D, S, g, s * (W / 2 + 0.01), by, 0);
    }
    box(W, 0.2, 0.02, S, g, 0, by, -D / 2 - 0.01);
  }
  for (const s of [-1, 1]) {
    box(0.18, H * 0.42, 0.02, S, g, s * 0.7, y + H * 0.3, D / 2 + 0.01);
    box(0.18, H * 0.42, 0.02, S, g, s * 0.7, y + H * 0.3, -D / 2 - 0.01);
    box(0.18, 0.02, D, S, g, s * 0.7, y + H / 2 + 0.06, 0);
  }
  if (back) {
    const tex = E.cv(512, 160, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      x.fillStyle = '#1b1f14';
      x.font = 'bold 96px Arial';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(back, w / 2, h / 2 + 4);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.53), new THREE.MeshStandardMaterial({map: tex, transparent: true, roughness: 0.6}));
    m.position.set(0, y + 0.62, -D / 2 - 0.02);
    m.rotation.y = Math.PI;
    g.add(m);
  }
  c.hivis = g;
  E.handmade(g, 'hi-vis safety vest');
  return g;
}
