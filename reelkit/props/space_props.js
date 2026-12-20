// reelkit/props/space_props.js — cartoon planets + a star dome (reels/deadbulb, 2026-12-20).
// Searched first: local catalog (moon/mars/saturn/planet: none), Polyfork (only a flat "crescent moon" prop), web (itch.io
// low-poly planet packs: manual download only). A painted canvas on a sphere is what the toon/cutout look wants anyway.
//
//   import {makePlanet, makeStarDome} from '/reelkit/props/space_props.js';
//   const MOON = makePlanet(E, {kind: 'moon', r: 6});     // 'moon' | 'mars' | 'saturn' (with ring) | 'earth' -> use battery_props makeEarth
//   const SKY = makeStarDome(E, {r: 700, n: 1600}); SKY.set(k)   // k 0..1 star brightness (all stars "come on")
import * as THREE from 'three';

const hash = (n, s = 0) => {
  const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const PAL = {
  moon: {base: '#c9c6bf', spots: ['#a9a59c', '#b8b4ab', '#8f8b83']},
  mars: {base: '#c8572e', spots: ['#a6421f', '#e07a45', '#8a3418']},
  saturn: {bands: ['#e8d3a0', '#d8b878', '#f0e0b8', '#c9a466', '#e2c78c', '#b8925a']}
};

export function makePlanet(E, {kind = 'moon', r = 6, seed = 3} = {}) {
  const g = new THREE.Group();
  let map;
  if (kind === 'saturn') {
    map = canvas(512, 256, (x, W, H) => {
      const B = PAL.saturn.bands;
      for (let i = 0; i < 18; i++) {
        x.fillStyle = B[i % B.length];
        x.fillRect(0, (i / 18) * H, W, H / 18 + 1);
      }
    });
  } else {
    const P = PAL[kind] || PAL.moon;
    map = canvas(1024, 512, (x, W, H) => {
      x.fillStyle = P.base;
      x.fillRect(0, 0, W, H);
      for (let i = 0; i < (kind === 'moon' ? 60 : 26); i++) {
        const cx = hash(i, seed) * W, cy = (0.15 + 0.7 * hash(i + 50, seed)) * H, rr = (kind === 'moon' ? 10 : 30) + hash(i + 90, seed) * (kind === 'moon' ? 45 : 90);
        x.fillStyle = P.spots[i % P.spots.length];
        x.beginPath();
        x.ellipse(cx, cy, rr, rr * 0.75, 0, 0, Math.PI * 2);
        x.fill();
        if (kind === 'moon') {
          x.strokeStyle = 'rgba(255,255,255,.35)';
          x.lineWidth = 3;
          x.beginPath();
          x.arc(cx + 2, cy + 2, rr * 0.8, 3.6, 5.6);
          x.stroke();
        }
      }
      if (kind === 'mars') {
        x.fillStyle = '#f4ece6';
        x.fillRect(0, 0, W, H * 0.05);
      }
    });
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshStandardMaterial({map, roughness: 0.95}));
  g.add(ball);
  if (kind === 'saturn') {
    const rt = canvas(512, 16, (x, W) => {
      const C = ['rgba(232,211,160,.9)', 'rgba(200,170,110,.6)', 'rgba(0,0,0,0)', 'rgba(240,224,184,.95)', 'rgba(190,160,100,.7)', 'rgba(232,211,160,.85)'];
      C.forEach((c, i) => {
        x.fillStyle = c;
        x.fillRect((i / C.length) * W, 0, W / C.length + 1, 16);
      });
    });
    const geo = new THREE.RingGeometry(r * 1.35, r * 2.25, 96, 1);
    // map the strip radially
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const d = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (d - r * 1.35) / (r * 0.9), 0.5);
    }
    const ring = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({map: rt, transparent: true, side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.05}));
    ring.rotation.x = -Math.PI / 2 + 0.38;
    ring.rotation.y = 0.2;
    g.add(ring);
    g.userData.ring = ring;
  }
  g.userData.ball = ball;
  if (E.handmade) E.handmade(g, kind);
  return g;
}

/** Inside-out star sphere. set(k): 0 = dim (a few stars), 1 = every star on. */
export function makeStarDome(E, {r = 700, n = 1600, seed = 2} = {}) {
  const mk = bright =>
    canvas(2048, 1024, (x, W, H) => {
      x.fillStyle = '#03040c';
      x.fillRect(0, 0, W, H);
      // a faint band (the Milky Way) across the dome
      const gr = x.createLinearGradient(0, H * 0.3, 0, H * 0.7);
      gr.addColorStop(0, 'rgba(60,50,110,0)');
      gr.addColorStop(0.5, bright ? 'rgba(120,100,190,.45)' : 'rgba(60,50,110,.18)');
      gr.addColorStop(1, 'rgba(60,50,110,0)');
      x.fillStyle = gr;
      x.fillRect(0, 0, W, H);
      for (let i = 0; i < n; i++) {
        const b = hash(i, seed);
        const on = bright || b > 0.55;
        if (!on) continue;
        const a = bright ? 0.45 + b * 0.55 : 0.2 + (b - 0.55) * 1.2;
        x.fillStyle = `rgba(255,${235 + b * 20},${200 + b * 55},${a})`;
        const s = b > 0.97 ? 4 : b > 0.85 ? 2.5 : 1.5;
        x.beginPath();
        x.arc(hash(i + 3, seed) * W, hash(i + 7, seed) * H, s, 0, Math.PI * 2);
        x.fill();
      }
    });
  const dim = mk(false), lit = mk(true);
  const mat = new THREE.MeshBasicMaterial({map: dim, side: THREE.BackSide, toneMapped: false, fog: false});
  mat.userData.noToon = true;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24), mat);
  dome.userData.set = k => {
    mat.map = k > 0.5 ? lit : dim;
    mat.color.setScalar(k > 0.5 ? 0.7 + 0.6 * k : 1);
  };
  dome.set = dome.userData.set;
  return dome;
}
