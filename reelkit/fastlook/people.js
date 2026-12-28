// reelkit/fastlook/people.js: round big-eyed characters built from primitives, posed per frame. Works in both fast looks.
//   const P = makePerson(S, {skin, hair: 'quiff'|'fringe'|'bun', hairColor, top: 'suit'|'dress'|'hoodie', topColor, grey})
//   P.pose({lid: 0..1, gaze: [x, y], brow: [height, tilt], mouth: 'smirk'|'talk'|'grit'|'flat'|'smile', head: [rx, ry, rz], L: hand, R: hand})
export function makePerson(S, o) {
  const {THREE, mat, mesh, group, sph, cap, rbox, V, nextId, tex} = S;
  const g = group(), body = group(g), head = group(g, 0, 2.62, 0);
  const G = {skin: 0.74, hair: 0.2, top: 0.42, ...o.grey};
  const skinId = nextId(), skinM = mat(o.skin, G.skin, {rough: 0.55, flat: 0.34}), sk = () => skinM;
  const hairId = nextId(), hairM = mat(o.hairColor, G.hair, {rough: 0.42, id: hairId});
  const topM = mat(o.topColor, G.top, {rough: 0.75}), topId = topM;
  // ---------- torso
  const pts = [[0.0, -1.2], [0.95, -1.2], [1.02, -0.4], [1.08, 0.5], [1.06, 1.0], [0.86, 1.36], [0.5, 1.56], [0.0, 1.62]];
  const prof = new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(40).map(p => new THREE.Vector2(Math.max(0, p.x), p.y));
  const torso = mesh(new THREE.LatheGeometry(prof, 40), o.top === 'dress' ? sk() : topM, body);
  torso.scale.set(o.top === 'dress' ? 0.86 : 1, 1, 0.68);
  mesh(new THREE.CylinderGeometry(0.33, 0.38, 0.6, 24), sk(), body, 0, 1.7, 0);
  // a strip of cloth lying on the torso: xy(t) = centre line, w(t) = half width
  const sx = torso.scale.x, radAt = y => { for (let i = 1; i < prof.length; i++) if (prof[i].y >= y) { const a = prof[i - 1], b = prof[i]; return S.lerp(a.x, b.x, (y - a.y) / Math.max(1e-4, b.y - a.y)); } return 0.1; };
  const front = (x, y, off) => { const q = radAt(y), k = Math.max(0.02, q * q - (x / sx) ** 2); return 0.68 * Math.sqrt(k) + off; };
  function ribbon(m, xy, wd, off, n = 18, k = 6) {
    const p = [], ix = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) { const t = i / n, [x, y] = xy(t), X = x + (j / k * 2 - 1) * wd(t); p.push(X, y, front(X, y, off)); }
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * (k + 1) + j, b = a + k + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
    q.setIndex(ix);
    q.computeVertexNormals();
    m.side = THREE.DoubleSide;
    return mesh(q, m, body);
  }
  if (o.top === 'suit') {
    const white = mat(0xfbf3df, 0.93), lap = mat(o.lapel ?? o.topColor, G.top * 0.82), tie = mat(o.tie ?? 0xd8412f, 0.18);
    ribbon(white, t => [0, S.lerp(0.46, 1.5, t)], t => 0.1 + 0.36 * t, 0.03);
    ribbon(tie, t => [0, S.lerp(0.42, 1.4, t)], t => 0.02 + 0.13 * Math.min(1, t * 4) * (1 - 0.4 * t), 0.06);
    rbox(0.22, 0.2, 0.14, 0.05, tie, body, 0, 1.44, 0.44).rotation.x = -0.35;
    for (const s of [-1, 1]) {
      ribbon(lap, t => [s * (0.08 + 0.5 * t), S.lerp(0.1, 1.42, t)], t => 0.05 + 0.2 * Math.sin(Math.min(1, t * 1.15) * 2.4), 0.05);
      const c = rbox(0.4, 0.2, 0.1, 0.04, white, body, s * 0.2, 1.57, 0.36);
      c.rotation.set(-0.5, s * 0.3, s * -0.5);
    }
    for (let i = 0; i < 2; i++) sph(0.06, lap, body, 0, -0.12 - i * 0.4, front(0, -0.12 - i * 0.4, 0.02), 1, 1, 0.5, 14);
  } else if (o.top === 'dress') {
    const d = mesh(new THREE.LatheGeometry(prof.filter(p => p.y < 0.86).map(p => new THREE.Vector2(p.x * 1.05, p.y)), 40), topM, body);
    d.scale.set(0.86, 1, 0.7);
    for (const s of [-1, 1]) ribbon(topM, t => [s * S.lerp(0.46, 0.4, t), S.lerp(0.75, 1.46, t)], () => 0.075, 0.03);
  } else {
    const hood = mesh(new THREE.TorusGeometry(0.62, 0.26, 18, 36), topM, body, 0, 1.5, 0.02);
    hood.rotation.x = Math.PI / 2 - 0.22;
    hood.scale.set(1.05, 0.85, 1);
    const st = mat(0xfbf3df, 0.93);
    for (const s of [-1, 1]) {
      cap(0.045, 0.6, st, body, s * 0.24, 0.98, 0.75).rotation.x = -0.12;
    }
  }
  // ---------- head
  const skull = sph(1, skinM, head, 0, 0, 0, 1, 1.06, 0.94, 48);
  for (const s of [-1, 1]) sph(0.22, skinM, head, s * 1.0, -0.05, 0, 0.6, 1.1, 0.9);
  const nose = sph(0.17, mat(o.skin, G.skin, {rough: 0.55, flat: 0.34}), head, 0, -0.1, 0.99, 1, 0.9, 0.9);
  const eyes = [], lids = [], brows = [];
  for (const s of [-1, 1]) {
    const e = group(head, s * 0.37, 0.16, 0.72);
    e.rotation.y = s * 0.16;
    sph(0.31, mat(0xfffaf0, 0.98, {rough: 0.25, flat: 0.6}), e, 0, 0, 0, 1, 1.1, 0.8);
    const p = group(e);
    sph(0.135, mat(0x14122a, 0.04, {rough: 0.15, flat: 1}), p, 0, 0, 0.2, 1, 1.08, 0.5);
    sph(0.04, mat(0xffffff, 1, {flat: 1, glow: 0.4}), p, 0.05, 0.06, 0.262, 1, 1, 0.5, 12);
    eyes.push(p);
    const lid = mesh(new THREE.SphereGeometry(0.345, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(o.lid ?? o.skin, G.skin * 0.9, {side: THREE.DoubleSide}), e);
    lid.scale.set(1, 1.1, 0.84);
    lids.push(lid);
    const b = cap(0.07, 0.36, hairM, head, s * 0.38, 0.62, 0.86);
    brows.push(b);
    if (o.cheeks !== false) sph(0.17, mat(o.cheek ?? 0xe8775f, G.skin * 0.9, {flat: 0.5}), head, s * 0.62, -0.3, 0.7, 1, 0.8, 0.25).rotation.y = s * 0.7;
  }
  // mouth: drawn on a curved patch in front of the face
  const lip = S.INK ? '#16132a' : '#1d1e21', lipFill = o.lips ? (S.INK ? o.lips : '#4a4c50') : null;
  const M = {
    smirk: c => { c.beginPath(); c.moveTo(130, 150); c.quadraticCurveTo(270, 205, 395, 105); c.stroke(); c.beginPath(); c.moveTo(380, 88); c.quadraticCurveTo(410, 104, 408, 128); c.stroke(); },
    flat: c => { c.beginPath(); c.moveTo(160, 150); c.quadraticCurveTo(256, 138, 352, 152); c.stroke(); },
    smile: c => { c.beginPath(); c.moveTo(120, 105); c.quadraticCurveTo(256, 235, 392, 105); c.stroke(); },
    talk: c => {
      c.beginPath(); c.moveTo(130, 90); c.quadraticCurveTo(256, 118, 382, 90); c.quadraticCurveTo(375, 245, 256, 245); c.quadraticCurveTo(137, 245, 130, 90); c.closePath();
      c.fillStyle = lip; c.fill(); c.save(); c.clip(); c.fillStyle = '#fffaf0'; c.fillRect(120, 80, 270, 55); c.fillStyle = S.INK ? '#e0604f' : '#8d9096'; c.beginPath(); c.ellipse(256, 240, 74, 42, 0, 0, 7); c.fill(); c.restore(); c.stroke();
    },
    grit: c => {
      c.beginPath(); c.roundRect(110, 78, 292, 136, 48); c.fillStyle = '#fffaf0'; c.fill(); c.save(); c.clip(); c.lineWidth = 9;
      c.beginPath(); c.moveTo(100, 146); c.lineTo(412, 146); for (let i = 1; i < 6; i++) { c.moveTo(110 + i * 48.6, 70); c.lineTo(110 + i * 48.6, 220); } c.stroke(); c.restore(); c.lineWidth = 20; c.beginPath(); c.roundRect(110, 78, 292, 136, 48); c.stroke();
    }
  };
  const mouths = {};
  for (const [k, f] of Object.entries(M)) {
    const t = tex(512, 288, c => { c.lineCap = c.lineJoin = 'round'; c.lineWidth = 22; c.strokeStyle = lipFill && k !== 'grit' && k !== 'talk' ? lipFill : lip; f(c); });
    const m = mesh(new THREE.SphereGeometry(1.012, 32, 16, Math.PI / 2 - 0.52, 1.04, Math.PI / 2 + 0.14, 0.6), mat(0xffffff, 1, {map: t, alphaTest: 0.5, id: 5000, flat: 1, rough: 0.6}), head, 0, 0, 0, {cast: false});
    m.scale.set(1, 1.06, 0.95);
    mouths[k] = m;
  }
  // ---------- hair
  const hs = (r, x, y, z, a = 1, b = 1, c = 1, rot = 0) => { const q = sph(r, hairM, head, x, y, z, a, b, c); q.rotation.z = rot; return q; };
  const cp = mesh(new THREE.SphereGeometry(1.09, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.52), hairM, head, 0, 0.03, -0.05);
  cp.scale.set(1, 1.06, 0.97);
  cp.rotation.x = -0.62;
  if (o.hair === 'quiff') {
    hs(0.52, -0.42, 1.0, 0.42, 1.1, 0.75, 1, 0.35); hs(0.56, 0.05, 1.12, 0.42, 1.15, 0.8, 1, 0.12); hs(0.46, 0.5, 1.02, 0.36, 1, 0.8, 1, -0.3); hs(0.3, 0.62, 1.28, 0.42, 1, 0.8, 1, -0.6);
    for (const s of [-1, 1]) rbox(0.16, 0.62, 0.42, 0.07, hairM, head, s * 0.98, 0.18, 0.06);
  } else if (o.hair === 'fringe') {
    sph(1.16, hairM, head, 0, -0.12, -0.3, 1.05, 1.2, 0.8);
    for (let i = 0; i < 6; i++) { const x = -0.68 + i * 0.272, q = cap(0.17, 0.26, hairM, head, x, 0.72 - Math.abs(x) * 0.12, Math.sqrt(Math.max(0.1, 1.06 - x * x)) * 0.82); q.rotation.set(-0.42, 0, x * 0.25); }
    for (const s of [-1, 1]) { const q = cap(0.24, 1.15, hairM, head, s * 0.98, -0.42, 0.12); q.rotation.z = s * -0.06; }
  } else {
    hs(0.5, 0.05, 1.42, -0.1, 1.1, 0.92, 1);
    const tie = mesh(new THREE.TorusGeometry(0.3, 0.09, 12, 28), mat(0x2f8b8a, 0.9), head, 0.03, 1.08, -0.08);
    tie.rotation.x = Math.PI / 2 - 0.1;
    for (const s of [-1, 1]) { const q = hs(0.42, s * 0.5, 0.74, 0.55, 1.15, 0.6, 0.75, s * -0.62); q.rotation.y = s * 0.4; const w = cap(0.09, 0.5, hairM, head, s * 0.98, -0.1, 0.32); w.rotation.z = s * 0.1; }
  }
  // ---------- arms: shoulder -> elbow -> hand, elbow bends out and down
  const arms = {};
  const slv = o.top === 'dress' ? skinM : topM;
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const up = cap(0.27, 1, slv, body), lo = cap(0.23, 1, slv, body), h = group(body);
    sph(0.27, skinM, h, 0, 0, 0, 1, 0.9, 1);
    const th = cap(0.09, 0.2, skinM, h, -s * 0.2, 0.12, 0.08);
    th.rotation.z = s * 0.7;
    const fs = [];
    for (let i = 0; i < 4; i++) fs.push(cap(0.085, 0.14, skinM, h, (i - 1.5) * 0.13, -0.08, 0.22));
    arms[k] = {up, lo, h, s, fs};
  }
  const UP = V(0, 1, 0), seg = (m, a, b, r) => { const d = b.clone().sub(a), l = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); m.scale.set(1, (l + 0.1) / (1 + 2 * r), 1); };
  function reach(k, to) {
    const A = arms[k], sh = V(A.s * (o.top === 'dress' ? 0.84 : 0.95), 1.08, 0), t = V(...to), d = t.clone().sub(sh), L1 = 1.05, len = Math.min(d.length(), 2 * L1 - 0.01);
    t.copy(sh).addScaledVector(d.normalize(), len);
    const h = Math.sqrt(L1 * L1 - (len * len) / 4), out = V(A.s * 0.75, -0.8, -0.25);
    out.addScaledVector(d, -out.dot(d)).normalize();
    const el = sh.clone().add(t).multiplyScalar(0.5).addScaledVector(out, h);
    seg(A.up, sh, el, 0.27); seg(A.lo, el, t, 0.23);
    A.h.position.copy(t);
  }
  const P = {g, body, head, arms, skinM, noseM: nose.material, topM, hairM,
    pose({lid = 0.3, gaze = [0, 0], brow = [0, 0], mouth = 'flat', head: hr = [0, 0, 0], L = [-1.1, -0.4, 0.8], R = [1.1, -0.4, 0.8], lean = 0, squash = 0} = {}) {
      head.rotation.set(...hr);
      head.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      eyes.forEach(p => (p.rotation.y = gaze[0] * 0.62, p.rotation.x = -gaze[1] * 0.6));
      lids.forEach((l, i) => (l.rotation.x = S.lerp(-1.35, 1.25, Array.isArray(lid) ? lid[i] : lid)));
      brows.forEach((b, i) => { const s = i ? 1 : -1; b.position.y = 0.63 + brow[0] * 0.2; b.position.z = 0.84 - brow[0] * 0.1; b.rotation.set(0, s * 0.36, Math.PI / 2 + s * brow[1]); });
      for (const k in mouths) mouths[k].visible = k === mouth;
      body.rotation.x = lean;
      reach('L', L); reach('R', R);
    }};
  P.pose();
  return P;
}
