// reelkit/look/subject.js — "can the viewer see what the narrator is talking about?"
//
// The pixel QA (check.py) can't tell that a jeans button is 40 px wide or that a candle hides grandma. The scene can:
// it knows which object each shot is about. A shot declares it, and reelkit/subject_check.mjs measures it on stills.
//
//   E.subject(BUTTON, 'button');                 // inside a shot: this frame is about BUTTON (char, Object3D or array)
//   E.subject(GMA, 'grandma', {occl: 0.5});      // allow more cover (she sits behind a table)
//   E.outline(BUTTON);                           // once, at build time: black toon outline, ~5 px at 1080 wide
//   E.outline(BUTTON, {px: 8, color: 0xffffff});
//
// Measured per subject from a flat-colour ID render of the real scene at the real camera (no ML, no tokens):
//   share     visible pixels / frame                      too small to read on a phone
//   occluded  1 - visible / (visible with everything else hidden), plus which object is in front
//   offscreen part of its bounding box outside the frame
//   contrast  70th-percentile CIELAB dE between its silhouette edge and the pixels just outside, in the final graded image
//   caption   part of it under the caption word
// Thresholds are DEFAULTS in look/subject_rules.mjs; a call's opts override them for that subject.
import {DEFAULTS, judge} from './subject_rules.mjs';
export {DEFAULTS, judge};
const RW = 540,
  RH = 960;

export function makeSubject({THREE, renderer, scene, camera, composer, W, H, wordEl}) {
  let FRAME = [];
  const meshesOf = t => {
    const out = [];
    for (const o of [].concat(t)) (o.g || o).traverse(m => (m.isMesh || m.isSkinnedMesh) && !m.userData.outlineHull && out.push(m));
    return out;
  };

  /** Declare what this frame is about. Call inside a shot, after the objects are placed. Returns `target`. */
  function subject(target, label, opts) {
    if (label && typeof label === 'object') [opts, label] = [label, null];
    FRAME.push({target, name: label || (target.g || target).name || 'subject ' + (FRAME.length + 1), opts: opts || {}});
    return target;
  }

  // ---------- outline: inverted hull, pushed out in screen space along smoothed normals (boxes keep closed corners)
  const hullGeo = new WeakMap();
  function smoothGeo(g) {
    if (hullGeo.has(g)) return hullGeo.get(g);
    const P = g.attributes.position,
      N = g.attributes.normal,
      sum = new Map(),
      key = i => `${Math.round(P.getX(i) * 1e3)},${Math.round(P.getY(i) * 1e3)},${Math.round(P.getZ(i) * 1e3)}`;
    for (let i = 0; i < P.count; i++) {
      const k = key(i),
        s = sum.get(k) || sum.set(k, [0, 0, 0]).get(k);
      s[0] += N.getX(i);
      s[1] += N.getY(i);
      s[2] += N.getZ(i);
    }
    const a = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const s = sum.get(key(i)),
        l = Math.hypot(s[0], s[1], s[2]) || 1;
      a.set([s[0] / l, s[1] / l, s[2] / l], i * 3);
    }
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', P);
    h.setAttribute('outlineNormal', new THREE.BufferAttribute(a, 3));
    if (g.index) h.setIndex(g.index);
    hullGeo.set(g, h);
    return h;
  }
  const hullMats = new Map();
  function hullMat(color, px) {
    const k = color + ':' + px;
    if (!hullMats.has(k))
      hullMats.set(
        k,
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          fog: false,
          toneMapped: false,
          uniforms: {color: {value: new THREE.Color(color)}, px: {value: px}, res: {value: new THREE.Vector2(W, H)}},
          vertexShader: `attribute vec3 outlineNormal; uniform float px; uniform vec2 res;
            void main(){ vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.);
              vec2 d = (projectionMatrix * vec4(normalize(normalMatrix * outlineNormal), 0.)).xy * res;
              p.xy += normalize(d + 1e-6) * px * 2. / res * p.w; gl_Position = p; }`,
          fragmentShader: `uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.); }`
        })
      );
    return hullMats.get(k);
  }
  /** Black toon outline on a hero prop or character. Build time, once. px = width at 1080 wide. Returns `target`. */
  function outline(target, {color = 0x000000, px = 5} = {}) {
    let skipped = 0;
    for (const m of meshesOf(target)) {
      if (m.isSkinnedMesh || m.isInstancedMesh || !m.geometry.attributes.normal || m.userData.outlined) {
        skipped += m.userData.outlined ? 0 : 1;
        continue;
      }
      const h = new THREE.Mesh(smoothGeo(m.geometry), hullMat(color, px));
      h.userData.outlineHull = true;
      h.castShadow = h.receiveShadow = false;
      m.add(h);
      m.userData.outlined = true;
    }
    if (skipped) console.warn(`E.outline: skipped ${skipped} skinned/instanced/normal-less mesh(es)`);
    return target;
  }

  // ---------- measuring
  let RT, HIDE, WHITE, idMats, buf, c2d;
  function setup() {
    RT = new THREE.WebGLRenderTarget(RW, RH, {depthBuffer: true});
    HIDE = new THREE.MeshBasicMaterial({visible: false});
    WHITE = new THREE.MeshBasicMaterial({color: 0xffffff, fog: false, toneMapped: false, side: THREE.DoubleSide});
    idMats = [];
    buf = new Uint8Array(RW * RH * 4);
    c2d = Object.assign(document.createElement('canvas'), {width: RW, height: RH}).getContext('2d', {willReadFrequently: true});
  }
  const idMat = i =>
    idMats[i] ||
    (idMats[i] = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB((i & 255) / 255, ((i >> 8) & 255) / 255, ((i >> 16) & 127) / 255),
      fog: false,
      toneMapped: false,
      side: THREE.DoubleSide
    }));
  // things that never hide a subject in the viewer's eye: glows, particles, lines, see-through and custom-shader meshes
  const ghost = o => {
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    return !o.isMesh || o.userData.outlineHull || !m || m.isShaderMaterial || m.depthWrite === false || (m.transparent && m.opacity < 0.6);
  };
  const nameOf = o => {
    for (let p = o; p && p !== scene; p = p.parent) if (p.name || p.userData.asset) return p.userData.asset || p.name;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const b = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    return `unnamed ${o.geometry?.type?.replace('Geometry', '').toLowerCase() || 'mesh'} #${m?.color?.getHexString?.() || '?'} ${b.x.toFixed(1)}x${b.y.toFixed(1)}x${b.z.toFixed(1)}`;
  };
  function lab(r, g, b) {
    const f = v => ((v /= 255) > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92),
      [R, G, B] = [f(r), f(g), f(b)],
      t = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116),
      x = t((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047),
      y = t(0.2126 * R + 0.7152 * G + 0.0722 * B),
      z = t((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  function draw(all, pick) {
    for (const o of all) o.material = pick(o);
    renderer.setRenderTarget(RT);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(RT, 0, 0, RW, RH, buf); // rows bottom-up
  }

  /** Render time T, then measure every subject the shot declared. Returns {shot, lt, subjects: [{name, share, ...}]}. */
  async function measure(T) {
    if (!RT) setup();
    await window.renderAt(T);
    const info = window.__E.shotAt(T),
      subs = FRAME.slice(),
      out = [];
    if (!subs.length) return {shot: info.ln.shot, lt: info.lt, subjects: out};
    const all = [];
    scene.traverse(o => (o.isMesh || o.isSprite || o.isPoints || o.isLine) && all.push(o));
    const keep = all.map(o => o.material),
      bg = scene.background,
      fog = scene.fog,
      cc = renderer.getClearColor(new THREE.Color()),
      ca = renderer.getClearAlpha(),
      rt = renderer.getRenderTarget();
    scene.background = null;
    scene.fog = null;
    renderer.setClearColor(0x000000, 1);
    const masks = [];
    for (const s of subs) {
      const mine = new Set(meshesOf(s.target)),
        ids = new Map();
      all.forEach((o, i) => ids.set(o, i + 1));
      draw(all, o => (mine.has(o) ? WHITE : ghost(o) ? HIDE : idMat(ids.get(o))));
      const mask = new Uint8Array(RW * RH),
        over = new Uint32Array(RW * RH);
      let vis = 0,
        x0 = RW,
        x1 = -1,
        y0 = RH,
        y1 = -1;
      for (let i = 0, p = 0; i < RW * RH; i++, p += 4) {
        if (buf[p] === 255 && buf[p + 1] === 255 && buf[p + 2] === 255) {
          const x = i % RW,
            y = RH - 1 - ((i / RW) | 0);
          mask[y * RW + x] = 1;
          vis++;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        } else over[i] = buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16);
      }
      draw(all, o => (mine.has(o) ? WHITE : HIDE));
      let alone = 0;
      const by = new Map();
      for (let i = 0, p = 0; i < RW * RH; i++, p += 4)
        if (buf[p] === 255) {
          alone++;
          if (over[i]) by.set(over[i], (by.get(over[i]) || 0) + 1);
        }
      const blockers = [...by]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .filter(([, n]) => n / alone > 0.04)
        .map(([id, n]) => ({name: nameOf(all[id - 1]), part: +(n / alone).toFixed(3)}));
      // bounding box in clip space -> how much of it is outside the frame
      const box = new THREE.Box3();
      for (const m of mine) box.expandByObject(m);
      let off = null;
      if (!box.isEmpty()) {
        let bx0 = 1e9,
          bx1 = -1e9,
          by0 = 1e9,
          by1 = -1e9,
          behind = false;
        for (let i = 0; i < 8; i++) {
          const v = new THREE.Vector4(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z, 1)
            .applyMatrix4(camera.matrixWorldInverse)
            .applyMatrix4(camera.projectionMatrix);
          if (v.w <= 0) behind = true;
          else {
            bx0 = Math.min(bx0, v.x / v.w);
            bx1 = Math.max(bx1, v.x / v.w);
            by0 = Math.min(by0, v.y / v.w);
            by1 = Math.max(by1, v.y / v.w);
          }
        }
        if (!behind && bx1 > bx0 && by1 > by0) {
          const ix = Math.max(0, Math.min(1, bx1) - Math.max(-1, bx0)),
            iy = Math.max(0, Math.min(1, by1) - Math.max(-1, by0));
          off = 1 - (ix * iy) / ((bx1 - bx0) * (by1 - by0));
        } else off = alone ? 0.5 : 1;
      }
      masks.push({mask, vis});
      out.push({
        name: s.name,
        opts: s.opts,
        share: vis / (RW * RH),
        occluded: alone ? 1 - vis / alone : null,
        blockers,
        off,
        box: vis ? [x0 / RW, y0 / RH, (x1 + 1) / RW, (y1 + 1) / RH].map(v => +v.toFixed(4)) : null
      });
    }
    all.forEach((o, i) => (o.material = keep[i]));
    scene.background = bg;
    scene.fog = fog;
    renderer.setClearColor(cc, ca);
    renderer.setRenderTarget(rt);
    // final image (bloom, grade and all): edge contrast + caption cover
    composer.render();
    c2d.drawImage(renderer.domElement, 0, 0, RW, RH);
    const px = c2d.getImageData(0, 0, RW, RH).data,
      L = i => lab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]),
      cr = wordEl && wordEl.textContent ? wordEl.getBoundingClientRect() : null,
      vw = document.documentElement.clientWidth || W,
      vh = document.documentElement.clientHeight || H;
    masks.forEach(({mask, vis}, k) => {
      const o = out[k];
      if (!vis) return void Object.assign(o, {contrast: null, caption: 0});
      const dE = [],
        step = Math.max(1, Math.round(Math.sqrt(vis) / 40));
      let cap = 0;
      for (let y = 2; y < RH - 2; y++)
        for (let x = 2; x < RW - 2; x++) {
          const i = y * RW + x;
          if (!mask[i]) continue;
          if (cr && (x / RW) * vw >= cr.left && (x / RW) * vw <= cr.right && (y / RH) * vh >= cr.top && (y / RH) * vh <= cr.bottom) cap++;
          if ((x + y) % step) continue;
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
          ]) {
            if (mask[i + dx + dy * RW]) continue;
            const a = L(i),
              d = j => {
                const b = L(j);
                return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
              };
            dE.push(Math.max(d(i + dx + dy * RW), mask[i + 2 * dx + 2 * dy * RW] ? 0 : d(i + 2 * dx + 2 * dy * RW)));
          }
        }
      dE.sort((a, b) => a - b);
      o.contrast = dE.length ? +dE[Math.floor(dE.length * 0.7)].toFixed(1) : null; // 70th percentile: most of the edge is flat
      o.caption = +(cap / vis).toFixed(3);
    });
    return {shot: info.ln.shot, lt: +info.lt.toFixed(2), subjects: out};
  }

  return {subject, outline, measure, frame: () => (FRAME = []), declared: () => FRAME};
}
