// sets/terrain.js — grass ground plane (+ optional rolling hills).
//   style 'day'  = bright speckled grass (steal.html), 'night' = darker blade-stroke grass (six7/door).
//   The speckle texture uses its OWN seeded stream (not Math.random, whose position depends on how many three.js objects
//   were created before — every uuid draws from it), so the grass looks the same whatever order a scene builds things in.
//   skip = stream offset; defaults reproduce steal.html (day, 8528) and six7.html (night, 116) exactly.
export function makeGround(E, {style = 'day', x, size, repeat, hills = false, seed = 1234567, skip} = {}) {
  const {THREE, cv, mesh, M, scene, hash} = E;
  skip ??= style === 'night' ? 116 : 8528;
  let st = seed;
  const rnd = () => {
    st = (st * 16807) % 2147483647;
    return (st - 1) / 2147483646;
  };
  for (let i = 0; i < skip; i++) rnd();
  let tex;
  if (style === 'night') {
    tex = cv(512, 512, (g, w, h) => {
      g.fillStyle = '#3f7a26';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) {
        const x = rnd() * w,
          y = rnd() * h,
          l = 4 + rnd() * 9;
        g.strokeStyle = `hsl(${88 + rnd() * 22},${40 + rnd() * 25}%,${22 + rnd() * 18}%)`;
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + rnd() * 3 - 1.5, y - l);
        g.stroke();
      }
    });
    x ??= 250;
    size ??= 1600;
    repeat ??= 200;
  } else {
    tex = cv(512, 512, (g, w, h) => {
      g.fillStyle = '#5fae3a';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) {
        const x = rnd() * w,
          y = rnd() * h;
        g.fillStyle = `hsl(${95 + rnd() * 20},${45 + rnd() * 20}%,${36 + rnd() * 14}%)`;
        g.fillRect(x, y, 3, 3);
      }
    });
    x ??= 300;
    size ??= 4000;
    repeat ??= 160;
  }
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  const ground = mesh(new THREE.PlaneGeometry(size, size), M(0xffffff, {map: tex}), scene, x, 0, 0, false);
  ground.rotation.x = -Math.PI / 2;
  const out = {ground, tex, hills: []};
  if (hills) {
    // big flat-shaded green mounds either side of the z axis (steal.html highway countryside)
    const hillM = M(0x6cbf45, {roughness: 0.9, flatShading: true});
    for (let i = 0; i < 14; i++) {
      const s = i % 2 ? 1 : -1;
      const h = mesh(new THREE.SphereGeometry(1, 10, 6), hillM, scene, s * (160 + hash(i) * 160), -6, -200 + i * 90, false);
      h.scale.set(90 + hash(i + 3) * 60, 40 + hash(i + 5) * 40, 90);
      out.hills.push(h);
    }
  }
  return out;
}
