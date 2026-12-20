// props/battery_props.js — batteries, a ceiling smoke detector, a power-station cooling tower, a toy Earth and Sun, wire pairs
// and a glowing chest volt meter (reels/batteries, 2026-12-20). All hand-built: the catalog's Quaternius batteries render
// empty, and the catalog, Polyfork and a web search had no smoke detector, 9-volt, cooling tower or planet (see
// reels/batteries/script_notes.md "Build plan"). Cartoon scale (a 9-volt is ~4x real so it reads next to a 5.9-unit character).
//   import {makeNineVolt, makeAA, makeSmokeDetector, makeCoolingTower, makeEarth, makeSun, makeWirePair, makeChestMeter} from '/reelkit/props/battery_props.js';
//   const NV = makeNineVolt(E, {label: 'MAX POWER'});  NV.userData.level(k)  // 0..1 printed charge bar on the label
//   const SD = makeSmokeDetector(E);  SD.userData.open(k) (battery door), SD.userData.led(on)
//   const CT = makeCoolingTower(E, {h: 40});  CT.userData.steam -> group of steam puffs (animate yourself)
//   const EA = makeEarth(E, {r: 10});  EA.userData.night(k)  // 0 = day side colours, 1 = all dark + city lights
//   const SUN = makeSun(E, {r: 14});  SUN.userData.dim(k)
//   const WP = makeWirePair(E); WP.userData.set(a, b, sag)  // red + black wire from world a to world b (both bare tips at b)
//   const CM = makeChestMeter(E, c);  per frame: CM.set('8V', {color, alpha, pulse})  // glowing battery readout on c's torso
export function makeNineVolt(E, {label = 'MAX POWER', h = 0.62} = {}) {
  const {THREE, M, mesh, rbox, cv} = E;
  const g = new THREE.Group();
  const w = h * 0.55, d = h * 0.34;
  // body: black lower, copper upper band (generic alkaline look), printed label wrapped on the front
  const tex = cv(256, 400, (x, W, H) => {
    x.fillStyle = '#141414';
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#c8742a';
    x.fillRect(0, 0, W, H * 0.34);
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.font = 'bold 120px Arial Black, Arial';
    x.fillText('9V', W / 2, H * 0.62);
    x.font = 'bold 30px Arial';
    x.fillText(label, W / 2, H * 0.8);
    x.fillStyle = '#c8742a';
    x.font = 'bold 34px Arial';
    x.fillText('ALKALINE', W / 2, H * 0.92);
  });
  const mats = [M(0x141414), M(0x141414), M(0xc8742a, {metalness: 0.5, roughness: 0.35}), M(0x141414), new THREE.MeshStandardMaterial({map: tex, roughness: 0.45}), M(0x141414)];
  const body = mesh(new THREE.BoxGeometry(w, h, d), mats, g, 0, h / 2, 0);
  // the snap terminals on top: a round + (male) and a hexagonal - (female)
  const sil = M(0xd8d8dc, {metalness: 0.9, roughness: 0.25});
  mesh(new THREE.CylinderGeometry(w * 0.14, w * 0.14, h * 0.09, 14), sil, g, -w * 0.22, h + h * 0.045, 0);
  mesh(new THREE.CylinderGeometry(w * 0.2, w * 0.2, h * 0.1, 6), sil, g, w * 0.22, h + h * 0.05, 0);
  mesh(new THREE.CylinderGeometry(w * 0.11, w * 0.11, h * 0.11, 10), M(0x333333), g, w * 0.22, h + h * 0.06, 0);
  // charge bar printed on the side (level 0..1), redrawn by level(k)
  const barC = document.createElement('canvas');
  barC.width = 64;
  barC.height = 256;
  const barT = new THREE.CanvasTexture(barC);
  barT.colorSpace = THREE.SRGBColorSpace;
  const bar = mesh(new THREE.PlaneGeometry(d * 0.6, h * 0.62), new THREE.MeshBasicMaterial({map: barT, toneMapped: false}), g, w / 2 + 0.002, h * 0.42, 0, false);
  bar.rotation.y = Math.PI / 2;
  let last = -1;
  g.userData.level = k => {
    k = Math.round(Math.max(0, Math.min(1, k)) * 10) / 10;
    if (k === last) return;
    last = k;
    const x = barC.getContext('2d');
    x.fillStyle = '#222';
    x.fillRect(0, 0, 64, 256);
    x.fillStyle = k > 0.5 ? '#46e05a' : k > 0.2 ? '#ffc23a' : '#ff3b3b';
    x.fillRect(10, 246 - 236 * k, 44, 236 * k);
    x.strokeStyle = '#fff';
    x.lineWidth = 6;
    x.strokeRect(6, 6, 52, 244);
    barT.needsUpdate = true;
  };
  g.userData.level(1);
  g.userData.top = new THREE.Vector3(0, h * 1.1, 0);
  g.userData.grip = new THREE.Vector3(0, h * 0.3, 0);
  g.userData.body = body;
  E.handmade(g, '9-volt battery');
  return g;
}

export function makeAA(E, {len = 0.55, color = 0x1d1d1d, top = 0xc8742a} = {}) {
  const {THREE, M, mesh} = E;
  const g = new THREE.Group();
  const r = len * 0.18;
  mesh(new THREE.CylinderGeometry(r, r, len * 0.72, 14), M(color, {roughness: 0.4}), g, 0, len * 0.36, 0);
  mesh(new THREE.CylinderGeometry(r, r, len * 0.24, 14), M(top, {metalness: 0.45, roughness: 0.35}), g, 0, len * 0.84, 0);
  mesh(new THREE.CylinderGeometry(r * 0.38, r * 0.38, len * 0.06, 10), M(0xd8d8dc, {metalness: 0.9, roughness: 0.25}), g, 0, len * 0.99, 0);
  E.handmade(g, 'AA battery');
  return g;
}

/** Ceiling smoke detector: white dome + vents, a red LED, a hinged battery door (open(k)) with an empty 9-volt bay.
 *  Built lying in x/z with its face down (-y), origin at the ceiling mount point. */
export function makeSmokeDetector(E, {r = 0.8} = {}) {
  const {THREE, M, mesh} = E;
  const g = new THREE.Group();
  const white = M(0xf2f0ea, {roughness: 0.5});
  const base = mesh(new THREE.CylinderGeometry(r, r * 1.02, r * 0.22, 32), white, g, 0, -r * 0.11, 0);
  const dome = mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.92, r * 0.24, 32), white, g, 0, -r * 0.33, 0);
  // vent slots (dark rings) on the face
  const vent = M(0x9a9a96, {roughness: 0.8});
  for (const rr of [0.35, 0.55]) {
    const ring = mesh(new THREE.TorusGeometry(r * rr, r * 0.03, 6, 40), vent, g, 0, -r * 0.455, 0);
    ring.rotation.x = Math.PI / 2;
  }
  mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, r * 0.04, 20), M(0xdedcd4), g, 0, -r * 0.46, 0);
  // red LED (emissive; led(on))
  const ledM = new THREE.MeshStandardMaterial({color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0});
  mesh(new THREE.SphereGeometry(r * 0.07, 10, 8), ledM, g, r * 0.5, -r * 0.42, r * 0.3);
  // battery door on the side of the dome, hinged on its lower edge
  const hinge = new THREE.Group();
  hinge.position.set(0, -r * 0.45, r * 0.8);
  g.add(hinge);
  const door = mesh(new THREE.BoxGeometry(r * 0.7, r * 0.04, r * 0.5), white, hinge, 0, 0, -r * 0.25);
  // the empty bay behind the door
  mesh(new THREE.BoxGeometry(r * 0.66, r * 0.2, r * 0.4), M(0x2a2a2a), g, 0, -r * 0.36, r * 0.55);
  g.userData.open = k => {
    hinge.rotation.x = -1.9 * k;
  };
  g.userData.led = on => {
    ledM.emissiveIntensity = on ? 4 : 0;
  };
  g.userData.face = new THREE.Vector3(0, -r * 0.46, 0);
  g.userData.parts = {base, dome, door};
  E.handmade(g, 'smoke detector');
  return g;
}

/** Hyperboloid cooling tower (lathe), concrete with a red/white aircraft band, optional steam puffs on top. */
export function makeCoolingTower(E, {h = 40, r = 13, steam = true} = {}) {
  const {THREE, M, mesh} = E;
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, y = t * h;
    const rr = r * (1 - 0.42 * Math.sin(Math.PI * Math.pow(t, 0.85)) ** 1.2) * (t > 0.85 ? 1 + (t - 0.85) * 0.25 : 1);
    pts.push(new THREE.Vector2(rr, y));
  }
  const conc = M(0xbab6ad, {roughness: 0.95, side: THREE.DoubleSide});
  mesh(new THREE.LatheGeometry(pts, 40), conc, g, 0, 0, 0);
  // stained horizontal bands (darker) + a dark interior cap
  const dark = M(0x8f8a80, {roughness: 1});
  for (const t of [0.08, 0.5]) {
    const p = pts[Math.round(t * 24)];
    const b = mesh(new THREE.CylinderGeometry(p.x * 1.004, p.x * 1.004, h * 0.03, 40, 1, true), dark, g, 0, p.y, 0);
    b.material.side = THREE.DoubleSide;
  }
  const top = pts[24];
  const cap = mesh(new THREE.CircleGeometry(top.x * 0.98, 32), M(0x2a2a28, {roughness: 1}), g, 0, h * 0.9, 0, false);
  cap.rotation.x = -Math.PI / 2;
  // legs at the base (the open lattice look)
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    mesh(new THREE.BoxGeometry(0.6, h * 0.06, 0.6), dark, g, Math.cos(a) * r * 0.98, h * 0.03, Math.sin(a) * r * 0.98);
  }
  const puffs = new THREE.Group();
  if (steam) {
    const sm = new THREE.MeshStandardMaterial({color: 0xe8ecf2, roughness: 1, transparent: true, opacity: 0.85});
    for (let i = 0; i < 9; i++) {
      const p = mesh(new THREE.SphereGeometry(1, 14, 10), sm, puffs, (E.hash(i + 3) - 0.5) * top.x, h + 2 + i * 2.4, (E.hash(i + 7) - 0.5) * top.x, false);
      p.scale.setScalar(top.x * (0.55 + i * 0.08));
    }
    g.add(puffs);
  }
  g.userData.steam = puffs;
  g.userData.h = h;
  E.handmade(g, 'cooling tower');
  return g;
}

/** Toy Earth: ocean sphere with canvas continents; night(k) darkens it and brings up city lights. */
export function makeEarth(E, {r = 10, seed = 5} = {}) {
  const {THREE, mesh, cv, hash} = E;
  const g = new THREE.Group();
  // equirectangular blob continents (stylised, not a real map)
  const blobs = [
    [0.18, 0.32, 0.1, 0.12], [0.22, 0.55, 0.06, 0.16], [0.47, 0.3, 0.06, 0.08], [0.52, 0.52, 0.07, 0.15], [0.68, 0.3, 0.14, 0.12],
    [0.8, 0.68, 0.06, 0.06], [0.3, 0.12, 0.08, 0.05], [0.6, 0.9, 0.3, 0.05]
  ];
  const land = (x, W, H, col, light) => {
    for (const [cx, cy, rx, ry] of blobs) {
      for (let k = 0; k < 7; k++) {
        const ox = (hash(seed + cx * 99 + k) - 0.5) * rx * W, oy = (hash(seed + cy * 77 + k) - 0.5) * ry * H;
        x.fillStyle = col;
        x.beginPath();
        x.ellipse(cx * W + ox, cy * H + oy, rx * W * 0.6, ry * H * 0.6, hash(k + cx) * 3, 0, Math.PI * 2);
        x.fill();
        if (light) {
          for (let j = 0; j < 26; j++) {
            x.fillStyle = 'rgba(255,214,120,' + (0.5 + hash(j * 3 + k + cx * 50) * 0.5) + ')';
            const a = hash(j + k * 31 + cy * 9) * Math.PI * 2, d = hash(j * 7 + k) * 0.55;
            x.fillRect(cx * W + ox + Math.cos(a) * rx * W * d, cy * H + oy + Math.sin(a) * ry * H * d, 3, 3);
          }
        }
      }
    }
  };
  const day = cv(1024, 512, (x, W, H) => {
    x.fillStyle = '#2f6fd0';
    x.fillRect(0, 0, W, H);
    land(x, W, H, '#4aa64a', false);
    x.fillStyle = '#f4f8ff';
    x.fillRect(0, 0, W, H * 0.05);
    x.fillRect(0, H * 0.95, W, H * 0.05);
  });
  const night = cv(1024, 512, (x, W, H) => {
    x.fillStyle = '#060a18';
    x.fillRect(0, 0, W, H);
    land(x, W, H, '#10151c', true);
  });
  const dm = new THREE.MeshStandardMaterial({map: day, roughness: 0.8});
  const nm = new THREE.MeshBasicMaterial({map: night, transparent: true, opacity: 0, toneMapped: false});
  const s1 = mesh(new THREE.SphereGeometry(r, 48, 32), dm, g, 0, 0, 0, false);
  const s2 = mesh(new THREE.SphereGeometry(r * 1.003, 48, 32), nm, g, 0, 0, 0, false);
  const atm = mesh(
    new THREE.SphereGeometry(r * 1.06, 40, 28),
    new THREE.MeshBasicMaterial({color: 0x6ab4ff, transparent: true, opacity: 0.18, side: THREE.BackSide, depthWrite: false, toneMapped: false}),
    g, 0, 0, 0, false
  );
  g.userData.night = k => {
    nm.opacity = Math.max(0, Math.min(1, k));
    atm.material.opacity = 0.18 * (1 - 0.7 * k);
  };
  g.userData.spin = a => {
    s1.rotation.y = s2.rotation.y = a;
  };
  E.handmade(g, 'earth');
  return g;
}

/** Cartoon sun: emissive core + two additive halo shells; dim(k) 0 = blazing, 1 = gone dark. */
export function makeSun(E, {r = 14} = {}) {
  const {THREE, mesh} = E;
  const g = new THREE.Group();
  const core = new THREE.MeshBasicMaterial({color: 0xffd65a, toneMapped: false});
  mesh(new THREE.SphereGeometry(r, 40, 28), core, g, 0, 0, 0, false);
  const halos = [1.25, 1.7].map((k, i) =>
    mesh(
      new THREE.SphereGeometry(r * k, 32, 20),
      new THREE.MeshBasicMaterial({color: i ? 0xff8a2a : 0xffb02a, transparent: true, opacity: i ? 0.18 : 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false}),
      g, 0, 0, 0, false
    )
  );
  g.userData.dim = k => {
    k = Math.max(0, Math.min(1, k));
    core.color.setRGB(1 - 0.9 * k, 0.84 * (1 - 0.95 * k), 0.35 * (1 - k));
    halos.forEach((h, i) => (h.material.opacity = (i ? 0.18 : 0.35) * (1 - k)));
  };
  E.handmade(g, 'sun');
  return g;
}

/** Red + black wire pair (tubes) from a to b with a sag, bare copper tips at b. set(a, b, sag, spread) rebuilds per frame. */
export function makeWirePair(E, {r = 0.07} = {}) {
  const {THREE, M, mesh} = E;
  const g = new THREE.Group();
  const mats = [M(0xc8202a, {roughness: 0.45}), M(0x161616, {roughness: 0.45})];
  const cu = M(0xd08a4a, {metalness: 0.8, roughness: 0.3});
  const W = [0, 1].map(i => mesh(new THREE.BufferGeometry(), mats[i], g, 0, 0, 0, false));
  const tips = [0, 1].map(() => mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.25, 8), cu, g, 0, 0, 0, false));
  g.userData.set = (a, b, sag = 1.2, spread = 0.18) => {
    const side = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(spread);
    [0, 1].forEach(i => {
      const s = i ? -1 : 1, A = a.clone().addScaledVector(side, s), B = b.clone().addScaledVector(side, s * 0.6);
      const mid = A.clone().lerp(B, 0.5);
      mid.y -= sag;
      const c = new THREE.CatmullRomCurve3([A, A.clone().lerp(mid, 0.6), mid, B.clone().lerp(mid, 0.3), B]);
      W[i].geometry.dispose();
      W[i].geometry = new THREE.TubeGeometry(c, 30, r, 6, false);
      const d = c.getTangent(1);
      tips[i].position.copy(B).addScaledVector(d, 0.1);
      tips[i].quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    });
  };
  g.userData.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2, 0, 0));
  E.handmade(g, 'red and black wires');
  return g;
}

/** Glowing battery readout on a character's torso front (the reel's chest counter). One canvas texture per distinct text
 *  (cached), so per-frame set() is cheap and frames stay pure functions of T. */
export function makeChestMeter(E, c, {w = 1.75, h = 1.15} = {}) {
  const {THREE, cv} = E;
  const cache = new Map();
  const tex = (text, color) => {
    const key = text + color;
    if (!cache.has(key))
      cache.set(
        key,
        cv(512, 336, (x, W, H) => {
          x.clearRect(0, 0, W, H);
          // battery outline with a terminal nub, filled by the number's share of 9 V
          const v = parseFloat(text) || 0, k = Math.max(0, Math.min(1, v / 9));
          x.fillStyle = 'rgba(6,10,20,.72)';
          x.fillRect(18, 40, W - 90, H - 80);
          x.lineWidth = 16;
          x.strokeStyle = color;
          x.shadowColor = color;
          x.shadowBlur = 26;
          x.strokeRect(18, 40, W - 90, H - 80);
          x.fillStyle = color;
          x.fillRect(W - 66, H / 2 - 40, 40, 80);
          x.globalAlpha = 0.35;
          x.fillRect(34, 56, (W - 122) * k, H - 112);
          x.globalAlpha = 1;
          x.font = '900 170px "Arial Black", Arial';
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.shadowBlur = 30;
          x.fillStyle = '#ffffff';
          x.fillText(text, (W - 60) / 2, H / 2 + 8);
        })
      );
    return cache.get(key);
  };
  const m = new THREE.MeshBasicMaterial({transparent: true, toneMapped: false, depthWrite: false});
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  p.position.set(0, 0.1, 0.62);
  p.renderOrder = 5;
  c.torso.add(p);
  E.transient(p);
  return {
    mesh: p,
    set(text, {color = '#ffc23a', alpha = 1, pulse = 0} = {}) {
      m.map = tex(text, color);
      m.color.setScalar(1 + pulse * 1.5);
      m.opacity = alpha;
      m.needsUpdate = true;
      p.visible = alpha > 0.01;
    }
  };
}
