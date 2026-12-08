// props/home_props.js — everyday-home gag props (built for reels/thermo, 2026-11-25). All procedural, all pure functions of t.
//   import * as HP from '/reelkit/props/home_props.js';
//   HP.makeThermostat(E, {w: 1.7, h: 1.25}) -> {g, set(n, {unit:'°', label}), screen}   wall thermostat, front +z; set() redraws the
//        big number (blue < 66, green 66–76, orange 77–89, red >= 90) + a flame/snowflake icon; the screen glows (toneMapped off)
//   HP.makeStandFan(E, {h: 5, color}) -> {g, head, spin(T, rps), blades}       pedestal fan, blows toward +z
//   HP.makeSpaceHeater(E, {color}) -> {g, heat(k)}                             boxy heater with orange coils; heat(0..1) = glow
//   HP.makeStormCloud(E, {r: 3, seed}) -> {g, grow(k), flash(k)}               dark puffy cloud (origin = cloud centre); grow 0..1
//   HP.makeBolt(E, {len: 8, seed}) -> Group                                     zig-zag lightning bolt hanging down from its origin
//   HP.makeIgloo(E, {r: 4}) -> Group                                            snow-block dome + entrance tunnel facing +z
//   HP.makeTapeLine(E, {len: 28, w: .45, color}) -> {g, set(k)}                 painter's tape strip along +z from its origin; set(0..1) = unrolled length
//   HP.makeTapeRoll(E, {color}) -> Group                                        roll of tape (axis x)
//   HP.makeSpatula(E) -> Group                                                  kitchen spatula along +y (handle at the origin)
//   HP.makeIceBlock(E, {w, h, d}) -> Group                                      see-through ice block + icicles; origin = bottom centre
//   HP.makePopcornBowl(E, {r: 1.1, n: 70}) -> {g, burst(t)}                     striped bowl heaped with popcorn; burst(t>=0) blows the kernels out (lands on y=floor)
//   HP.makeFlashlight(E, {beam: 9}) -> {g, beam}                                torch along +z with an additive light cone
//   HP.makeBeachTowel(E, {w: 3, l: 6}) -> Mesh                                  striped towel on the floor (long axis z)
//   HP.makeSnowDrift(E, {w, d, h, seed}) -> Group                               lumpy snow pile; HP.makeSandPatch(E, {w, d}) -> Mesh
export function makeThermostat(E, {w = 1.7, h = 1.25} = {}) {
  const {THREE, mesh, rbox, M, cv} = E;
  const g = new THREE.Group();
  rbox(w, h, 0.22, M(0xf2f2ee, {roughness: 0.45}), g, 0, 0, 0, 0.1);
  const T = cv(256, 192, () => {});
  const ctx = T.image.getContext('2d');
  const screen = mesh(
    new THREE.PlaneGeometry(w * 0.78, h * 0.72),
    new THREE.MeshBasicMaterial({map: T, toneMapped: false}),
    g,
    0,
    0,
    0.115,
    false
  );
  for (const s of [-1, 1]) rbox(0.16, 0.16, 0.06, M(0xc8c8c4), g, s * w * 0.3, -h * 0.44, 0.12, 0.03);
  let last = '';
  function set(n, {unit = '°', label = ''} = {}) {
    const key = n + unit + label;
    if (key === last) return;
    last = key;
    const v = typeof n === 'number' ? n : 72;
    const col = v >= 90 ? '#ff3b2a' : v >= 77 ? '#ff9a2a' : v >= 66 ? '#5ef08a' : '#5ab8ff';
    const bg = ctx.createLinearGradient(0, 0, 0, 192);
    bg.addColorStop(0, '#0d1a24');
    bg.addColorStop(1, '#05090e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = col;
    ctx.shadowBlur = 18;
    ctx.font = '900 118px Arial';
    ctx.fillText(String(Math.round(v)) + unit, 128, 100);
    ctx.shadowBlur = 0;
    ctx.font = '900 22px Arial';
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    ctx.fillText(label || (v >= 73 ? 'HEAT' : v <= 66 ? 'COOL' : 'AUTO'), 128, 172);
    T.needsUpdate = true;
  }
  set(72);
  return {g, set, screen};
}

export function makeStandFan(E, {h = 5, color = 0xf2f2f2} = {}) {
  const {THREE, mesh, rbox, M} = E;
  const g = new THREE.Group();
  const m = M(color, {roughness: 0.4}),
    dk = M(0x9aa0a8, {metalness: 0.6, roughness: 0.3});
  mesh(new THREE.CylinderGeometry(1.0, 1.15, 0.25, 24), m, g, 0, 0.12, 0);
  mesh(new THREE.CylinderGeometry(0.12, 0.12, h - 1.4, 10), dk, g, 0, (h - 1.4) / 2 + 0.2, 0);
  const head = new THREE.Group();
  head.position.set(0, h - 1.0, 0);
  g.add(head);
  rbox(0.8, 0.8, 1.0, m, head, 0, 0, -0.55, 0.3);
  const cage = M(0xd8dce2, {metalness: 0.5, roughness: 0.3});
  for (const z of [-0.05, 0.45]) {
    const r = mesh(new THREE.TorusGeometry(1.35, 0.045, 6, 40), cage, head, 0, 0, z);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const s = mesh(new THREE.BoxGeometry(0.03, 1.35, 0.03), cage, head, Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0.46);
    s.rotation.z = a - Math.PI / 2;
  }
  mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 16), m, head, 0, 0, 0.5).rotation.x = Math.PI / 2;
  const blades = new THREE.Group();
  blades.position.z = 0.2;
  head.add(blades);
  const bm = M(0x7fc8ff, {roughness: 0.3, transparent: true, opacity: 0.85});
  for (let i = 0; i < 3; i++) {
    const b = mesh(new THREE.SphereGeometry(0.6, 12, 8), bm, blades, 0, 0, 0);
    b.scale.set(0.55, 1.0, 0.08);
    b.position.set(Math.cos(i * 2.094) * 0.62, Math.sin(i * 2.094) * 0.62, 0);
    b.rotation.z = i * 2.094 - Math.PI / 2;
  }
  mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.25, 14), m, blades, 0, 0, 0).rotation.x = Math.PI / 2;
  const spin = (T, rps = 6) => {
    blades.rotation.z = -T * rps * Math.PI * 2;
  };
  return {g, head, blades, spin};
}

export function makeSpaceHeater(E, {color = 0xe8e4dc} = {}) {
  const {THREE, mesh, box, rbox, M} = E;
  const g = new THREE.Group();
  const body = M(color, {roughness: 0.5}),
    dk = M(0x2a2a2e, {roughness: 0.6});
  rbox(2.0, 2.6, 1.0, body, g, 0, 1.45, 0, 0.18);
  rbox(2.2, 0.2, 1.2, dk, g, 0, 0.1, 0, 0.06);
  rbox(1.6, 1.8, 0.1, dk, g, 0, 1.5, 0.48, 0.05);
  const coilM = new THREE.MeshStandardMaterial({color: 0x3a2a22, emissive: 0xff5a10, emissiveIntensity: 0, roughness: 0.6});
  for (let i = 0; i < 5; i++)
    mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 8), coilM, g, 0, 0.85 + i * 0.32, 0.56).rotation.z = Math.PI / 2;
  for (let i = 0; i < 6; i++) box(0.05, 1.7, 0.05, M(0xb0b0b0, {metalness: 0.7, roughness: 0.3}), g, -0.7 + i * 0.28, 1.5, 0.62);
  rbox(0.3, 0.3, 0.2, M(0xd83a2a), g, 0.7, 2.55, 0.45, 0.05);
  const gl = E.glow(g, 0, 1.5, 0.9, 3.2);
  gl.material.color.setHex(0xff6a1a);
  gl.material.opacity = 0;
  const heat = k => {
    coilM.emissiveIntensity = 3.2 * k;
    gl.material.opacity = 0.85 * k;
  };
  return {g, heat};
}

export function makeStormCloud(E, {r = 3, seed = 3} = {}) {
  const {THREE, mesh, M, hash} = E;
  const g = new THREE.Group();
  const cm = new THREE.MeshStandardMaterial({color: 0x5a5f6c, roughness: 1, emissive: 0xbfd8ff, emissiveIntensity: 0});
  const puffs = [];
  for (let i = 0; i < 14; i++) {
    const a = hash(seed + i) * Math.PI * 2,
      d = hash(seed + i * 3.1) * r * 0.9;
    const s = r * (0.42 + hash(seed + i * 7.3) * 0.35);
    const p = mesh(
      new THREE.SphereGeometry(1, 14, 10),
      cm,
      g,
      Math.cos(a) * d * 1.3,
      (hash(seed + i * 5.7) - 0.4) * r * 0.45,
      Math.sin(a) * d * 0.7,
      false
    );
    p.scale.set(s, s * 0.8, s);
    puffs.push(p);
  }
  const under = mesh(new THREE.SphereGeometry(1, 16, 10), M(0x3e424c, {roughness: 1}), g, 0, -r * 0.2, 0, false);
  under.scale.set(r * 1.9, r * 0.45, r * 1.1);
  const grow = k => {
    g.scale.setScalar(Math.max(0.001, k));
  };
  const flash = k => {
    cm.emissiveIntensity = 1.6 * k;
  };
  return {g, grow, flash, puffs};
}

export function makeBolt(E, {len = 8, seed = 7} = {}) {
  const {THREE, mesh, hash} = E;
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({color: 0xf4f8ff, toneMapped: false});
  const halo = new THREE.MeshBasicMaterial({
    color: 0x9ac8ff,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  });
  const pts = [new THREE.Vector3(0, 0, 0)];
  const n = 7;
  for (let i = 1; i <= n; i++)
    pts.push(
      new THREE.Vector3(
        i === n ? 0 : (hash(seed + i) - 0.5) * len * 0.22,
        (-len * i) / n,
        i === n ? 0 : (hash(seed + i * 2.3) - 0.5) * len * 0.1
      )
    );
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[i + 1];
    const d = b.clone().sub(a);
    const L = d.length();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    for (const [mm, w] of [
      [m, 0.14],
      [halo, 0.5]
    ]) {
      const s = mesh(new THREE.CylinderGeometry(w, w, L, 6), mm, g, mid.x, mid.y, mid.z, false);
      s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
  }
  return g;
}

export function makeIgloo(E, {r = 4} = {}) {
  const {THREE, mesh, M, cv} = E;
  const g = new THREE.Group();
  const tex = cv(512, 256, (c, w, h) => {
    c.fillStyle = '#f4f8ff';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(120,150,190,.55)';
    c.lineWidth = 4;
    for (let row = 0; row < 8; row++) {
      const y = (row * h) / 8;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
      const n = Math.max(3, 16 - row * 1.6);
      for (let i = 0; i < n; i++) {
        const x = ((i + (row % 2) * 0.5) * w) / n;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, y + h / 8);
        c.stroke();
      }
    }
  });
  const sm = new THREE.MeshStandardMaterial({map: tex, roughness: 0.85, color: 0xffffff});
  mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), sm, g, 0, 0, 0);
  const t = mesh(new THREE.CylinderGeometry(r * 0.38, r * 0.38, r * 0.8, 20, 1, false, Math.PI / 2, Math.PI), sm, g, 0, 0, r * 0.85);
  t.rotation.x = Math.PI / 2;
  const hole = mesh(new THREE.CircleGeometry(r * 0.3, 20, 0, Math.PI), M(0x0a1020, {roughness: 1}), g, 0, 0, r * 1.26, false);
  return g;
}

export function makeTapeLine(E, {len = 28, w = 0.45, color = 0x3a8fe0} = {}) {
  const {THREE, mesh, cv} = E;
  const g = new THREE.Group();
  const tex = cv(64, 256, (c, W, H) => {
    c.fillStyle = '#' + new THREE.Color(color).getHexString();
    c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,.12)';
    for (let y = 0; y < H; y += 9) c.fillRect(0, y, W, 2);
    c.fillStyle = 'rgba(0,0,0,.12)';
    c.fillRect(0, 0, 4, H);
    c.fillRect(W - 4, 0, 4, H);
  });
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, len / 3);
  const strip = mesh(new THREE.PlaneGeometry(w, 1), new THREE.MeshStandardMaterial({map: tex, roughness: 0.7}), g, 0, 0, 0, false);
  strip.rotation.x = -Math.PI / 2;
  const set = k => {
    const L = Math.max(0.001, len * k);
    strip.scale.y = L;
    strip.position.z = L / 2;
    tex.repeat.set(1, L / 3);
  };
  set(1);
  return {g, set, strip};
}

export function makeTapeRoll(E, {color = 0x3a8fe0} = {}) {
  const {THREE, mesh, M} = E;
  const g = new THREE.Group();
  const t = mesh(new THREE.TorusGeometry(0.45, 0.2, 10, 24), M(color, {roughness: 0.7}), g, 0, 0, 0);
  t.rotation.y = Math.PI / 2;
  t.scale.set(1, 1, 1.6);
  mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 18, 1, true), M(0xc8a878, {side: THREE.DoubleSide}), g, 0, 0, 0).rotation.z = Math.PI / 2;
  return g;
}

export function makeSpatula(E) {
  const {THREE, rbox, box, M} = E;
  const g = new THREE.Group();
  rbox(0.22, 1.5, 0.16, M(0x2a2a2e, {roughness: 0.5}), g, 0, 0.75, 0, 0.07);
  box(0.08, 0.5, 0.06, M(0xc0c4cc, {metalness: 0.8, roughness: 0.3}), g, 0, 1.7, 0);
  rbox(0.85, 0.9, 0.05, M(0xd8dce4, {metalness: 0.85, roughness: 0.25}), g, 0, 2.3, 0, 0.04);
  return g;
}

export function makeIceBlock(E, {w = 4, h = 4.5, d = 3} = {}) {
  const {THREE, mesh, rbox} = E;
  const g = new THREE.Group();
  const im = new THREE.MeshStandardMaterial({
    color: 0xbfe6ff,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    emissive: 0x3a6a9a,
    emissiveIntensity: 0.25
  });
  const b = rbox(w, h, d, im, g, 0, h / 2, 0, 0.35);
  b.castShadow = false;
  b.renderOrder = 2;
  const edge = new THREE.MeshStandardMaterial({color: 0xe8f6ff, roughness: 0.2, transparent: true, opacity: 0.55, depthWrite: false});
  const ic = new THREE.ConeGeometry(0.16, 1, 6);
  for (let i = 0; i < 9; i++) {
    const x = -w / 2 + 0.3 + (i * (w - 0.6)) / 8;
    const l = 0.5 + ((i * 37) % 5) * 0.18;
    const c = mesh(ic, edge, g, x, -l / 2 + 0.02, d / 2 + 0.05, false);
    c.scale.set(1, l, 1);
    c.rotation.x = Math.PI;
    c.position.y = h - l / 2 - 0.05;
  }
  return g;
}

export function makePopcornBowl(E, {r = 1.1, n = 70, seed = 11} = {}) {
  const {THREE, mesh, M, cv, hash} = E;
  const g = new THREE.Group();
  const st = cv(256, 64, (c, W, H) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#f4f0e8' : '#d8262a';
      c.fillRect((i * W) / 8, 0, W / 8, H);
    }
  });
  const bowl = mesh(
    new THREE.CylinderGeometry(r, r * 0.7, r * 0.9, 28, 1, true),
    new THREE.MeshStandardMaterial({map: st, roughness: 0.6, side: THREE.DoubleSide}),
    g,
    0,
    r * 0.45,
    0
  );
  mesh(new THREE.CircleGeometry(r * 0.7, 24), M(0xf4f0e8), g, 0, 0.02, 0).rotation.x = -Math.PI / 2;
  const km = M(0xfff4d8, {roughness: 0.9}),
    km2 = M(0xf8e0a0, {roughness: 0.9});
  const geo = new THREE.IcosahedronGeometry(0.17, 0);
  const K = [];
  for (let i = 0; i < n; i++) {
    const a = hash(seed + i) * Math.PI * 2,
      d = Math.sqrt(hash(seed + i * 1.7)) * r * 0.85;
    const y = r * 0.85 + (1 - d / r) * r * 0.45 + hash(seed + i * 3.3) * 0.15;
    const k = mesh(geo, i % 4 ? km : km2, g, Math.cos(a) * d, y, Math.sin(a) * d, false);
    k.rotation.set(i, i * 2, 0);
    k.scale.setScalar(0.8 + hash(seed + i * 9.1) * 0.6);
    K.push({
      m: k,
      p0: k.position.clone(),
      v: new THREE.Vector3(
        Math.cos(a) * (2 + hash(seed + i * 4.4) * 5),
        4 + hash(seed + i * 5.5) * 7,
        Math.sin(a) * (2 + hash(seed + i * 6.6) * 5)
      ),
      s: (hash(seed + i * 8.8) - 0.5) * 20
    });
  }
  function burst(t, floor = -1) {
    for (const k of K) {
      if (t < 0) {
        k.m.position.copy(k.p0);
        continue;
      }
      const y = k.p0.y + k.v.y * t - 9 * t * t;
      const p = k.p0.clone().addScaledVector(k.v, t);
      p.y = Math.max(floor, y);
      k.m.position.copy(p);
      k.m.rotation.set(k.s * t, k.s * 0.7 * t, 0);
    }
  }
  return {g, burst};
}

export function makeFlashlight(E, {beam = 9} = {}) {
  const {THREE, mesh, M} = E;
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.1, 12), M(0x2a2a30, {roughness: 0.4}), g, 0, 0, 0).rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.27, 0.16, 0.35, 14), M(0x2a2a30, {roughness: 0.4}), g, 0, 0, 0.7).rotation.x = Math.PI / 2;
  mesh(new THREE.CircleGeometry(0.24, 16), new THREE.MeshBasicMaterial({color: 0xfffbe0, toneMapped: false}), g, 0, 0, 0.88, false);
  const cone = mesh(
    new THREE.ConeGeometry(beam * 0.28, beam, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff2c0,
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    }),
    g,
    0,
    0,
    0.88 + beam / 2,
    false
  );
  cone.rotation.x = -Math.PI / 2;
  return {g, beam: cone};
}

export function makeBeachTowel(E, {w = 3, l = 6, colors = ['#ff6a8a', '#ffd23a', '#3ac8e8']} = {}) {
  const {THREE, mesh, cv} = E;
  const t = cv(128, 256, (c, W, H) => {
    for (let i = 0; i < 12; i++) {
      c.fillStyle = colors[i % colors.length];
      c.fillRect(0, (i * H) / 12, W, H / 12);
    }
  });
  const m = mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshStandardMaterial({map: t, roughness: 0.95}), null, 0, 0, 0, false);
  m.rotation.x = -Math.PI / 2;
  m.removeFromParent();
  return m;
}

export function makeSnowDrift(E, {w = 6, d = 3, h = 1.2, seed = 5} = {}) {
  const {THREE, mesh, M, hash} = E;
  const g = new THREE.Group();
  const sm = M(0xf4f8ff, {roughness: 0.9});
  sm.emissive = new THREE.Color(0x203040);
  sm.emissiveIntensity = 0.2;
  for (let i = 0; i < 7; i++) {
    const x = (hash(seed + i) - 0.5) * w * 0.8,
      z = (hash(seed + i * 2.2) - 0.5) * d * 0.6;
    const s = mesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), sm, g, x, 0, z, false);
    s.scale.set(w * (0.22 + hash(seed + i * 3.3) * 0.18), h * (0.6 + hash(seed + i * 4.4) * 0.5), d * (0.3 + hash(seed + i * 5.5) * 0.2));
  }
  return g;
}

export function makeSandPatch(E, {w = 14, d = 28} = {}) {
  const {THREE, mesh, cv, hash} = E;
  const t = cv(256, 256, (c, W, H) => {
    c.fillStyle = '#e8c88a';
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = hash(i) > 0.5 ? 'rgba(255,240,200,.5)' : 'rgba(180,140,80,.35)';
      c.fillRect(hash(i * 1.3) * W, hash(i * 2.7) * H, 2, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(w / 6, d / 6);
  const m = mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({map: t, roughness: 1}), null, 0, 0, 0, false);
  m.rotation.x = -Math.PI / 2;
  m.removeFromParent();
  return m;
}
