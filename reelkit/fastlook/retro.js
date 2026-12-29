// reelkit/fastlook/retro.js: two retro treatments for a fastlook scene.
//   applyPS1(S, {pose, view, total, ui})   late-90s console cutscene: tiny picture, wobbling vertices, dithered 15-bit colour, dialogue box
//   voxelize(S, group, size)           rebuilds a posed group out of small cubes (one instanced mesh)
import * as THREE from 'three';

export function applyPS1(S, {pose, view, total, ui: paint}) {
  const {scene, camera, renderer, g2, W, H} = S, lw = 270, lh = 480;
  const done = new Set();
  scene.traverse(o => {
    if (!o.isMesh || done.has(o.material)) return;
    done.add(o.material);
    const m = o.material, prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = s => {
      prev?.call(m, s);
      s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\ngl_Position.xy = floor(gl_Position.xy / gl_Position.w * vec2(135., 240.) + .5) / vec2(135., 240.) * gl_Position.w;`);
    };
    m.customProgramCacheKey = () => 'ps1' + key;
    m.needsUpdate = true;
  });
  scene.fog = new THREE.Fog(0x141030, 15, 24);
  const rt = new THREE.WebGLRenderTarget(lw, lh, {minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType});
  const qs = new THREE.Scene(), qc = new THREE.Camera();
  qs.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: {t: {value: rt.texture}}, depthTest: false, toneMapped: false,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D t;
      float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); } float b4(vec2 a){ return b2(.5 * a) * .25 + b2(a); }
      void main(){ vec2 p = floor(u * vec2(${lw}., ${lh}.)); vec3 c = texture2D(t, (p + .5) / vec2(${lw}., ${lh}.)).rgb;
        c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c = (c - .5) * 1.12 + .5; c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.12);
        c = floor(c * 20. + b4(p)) / 20.; gl_FragColor = vec4(c, 1.); }`
  })));
  // text drawn tiny without smoothing, then blown up
  const ui = document.createElement('canvas');
  ui.width = lw; ui.height = lh;
  const u = ui.getContext('2d');
  const crisp = () => { const d = u.getImageData(0, 0, lw, lh); for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 110 ? 255 : 0; u.putImageData(d, 0, 0); };
  const txt = (s, x, y, c, f = '700 13px Mono') => { u.font = f; u.textBaseline = 'top'; u.fillStyle = '#0a0818'; u.fillText(s, x + 1, y + 1); u.fillStyle = c; u.fillText(s, x, y); };
  window.TOTAL = total;
  window.renderAt = T0 => {
    const T = Math.floor((T0 % total) * 15) / 15;
    pose(T); view(T / total);
    renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(qs, qc);
    u.clearRect(0, 0, lw, lh);
    if (paint) paint(u, txt, T);
    else demoUi();
    crisp();
    g2.clearRect(0, 0, W, H); g2.imageSmoothingEnabled = false; g2.drawImage(ui, 0, 0, W, H);
    return true;
  };
  function demoUi() {
    const y = 352, h = 88;
    u.fillStyle = '#c9ccdd'; u.fillRect(8, y, lw - 16, h); u.fillStyle = '#4a4e78'; u.fillRect(10, y + 2, lw - 20, h - 4);
    for (let i = 0; i < h - 8; i++) { const k = i / h; u.fillStyle = `rgb(${24 + k * 14},${28 + k * 10},${96 - k * 46})`; u.fillRect(12, y + 4 + i, lw - 24, 1); }
    txt('YOUR EX', 20, y + 9, '#ffd24a'); txt('"I found this little spot."', 20, y + 25, '#ffffff', '700 12px Mono');
    txt('▶ Take back lasagna', 26, y + 46, '#ffffff', '700 12px Mono'); txt('  Cry', 26, y + 62, '#8f96c8', '700 12px Mono');
    txt('LASAGNA', 14, 26, '#ffffff'); u.fillStyle = '#0a0818'; u.fillRect(80, 28, 104, 11); u.fillStyle = '#3a1020'; u.fillRect(82, 30, 100, 7); u.fillStyle = '#e8402c'; u.fillRect(82, 30, 38, 7); u.fillStyle = '#ff8a5a'; u.fillRect(82, 30, 38, 2);
    txt('NOT YOURS', 190, 26, '#ff6a50', '700 12px Mono');
  }
  window.ready = true;
}

export function voxelize(S, root, sz, stamps = []) {
  const cells = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(), C = new THREE.Color();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.color) return;
    for (let q = o; q; q = q.parent) if (!q.visible) return;
    const P = o.geometry.attributes.position, K = o.geometry.attributes.color, glow = o.material.customProgramCacheKey().startsWith('glow');
    for (let i = 0; i < P.count; i += 3) {
      a.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, i + 1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, i + 2).applyMatrix4(o.matrixWorld);
      if (Math.min(a.z, b.z, c.z) > 7.5 || Math.max(a.y, b.y, c.y) < -1.5 || Math.min(Math.abs(a.x), Math.abs(b.x)) > 7.5) continue;
      const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / (sz * 0.6)));
      C.fromBufferAttribute(K, i);
      const pr = (o.geometry.type === 'ShapeGeometry' ? 2 : 0) + (glow ? 1 : 0), ar = b.clone().sub(a).cross(c.clone().sub(a)).length();
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
        p.copy(a).addScaledVector(b, 0).lerp(b, u / n); p.x += ((c.x - a.x) * v) / n; p.y += ((c.y - a.y) * v) / n; p.z += ((c.z - a.z) * v) / n;
        const x = Math.round(p.x / sz), y = Math.round(p.y / sz), z = Math.round(p.z / sz), k = x + ',' + y + ',' + z, old = cells.get(k);
        if (!old || pr > old.pr || (pr === old.pr && ar < old.ar)) cells.set(k, {x, y, z, r: C.r, g: C.g, b: C.b, pr, ar, glow});
      }
    }
  });
  // stamps: pixel-art faces painted on the front-most cubes. {at: Object3D, w: columns, y: top row in the object's units, art: rows, pal}
  for (const st of stamps) {
    const top = new THREE.Vector3(0, st.y, 0).applyMatrix4(st.at.matrixWorld), x0 = Math.round(top.x / sz) - (st.w >> 1), y0 = Math.round(top.y / sz), z0 = Math.round(top.z / sz);
    st.art.forEach((row, r) => [...row].forEach((ch, i) => {
      if (ch === '.') return;
      for (let z = z0 + 16; z > z0; z--) { const q = cells.get(x0 + i + ',' + (y0 - r) + ',' + z); if (q) { C.set(st.pal[ch]); Object.assign(q, {r: C.r, g: C.g, b: C.b, flat: true}); break; } }
    }));
  }
  const g = new THREE.Group(), M = new THREE.Matrix4();
  for (const gl of [false, true]) {
    const L = [...cells.values()].filter(q => q.glow === gl);
    const mat = new THREE.MeshStandardMaterial({roughness: 0.55});
    if (gl) mat.onBeforeCompile = s => (s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * 1.1;'));
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(sz * 0.965, sz * 0.965, sz * 0.965), mat, L.length);
    L.forEach((q, i) => { M.makeTranslation(q.x * sz, q.y * sz, q.z * sz); im.setMatrixAt(i, M); const h = ((q.x * 73 + q.y * 151 + q.z * 283) % 17) / 17; im.setColorAt(i, C.setRGB(q.r, q.g, q.b).multiplyScalar(q.flat ? 1 : 0.93 + h * 0.14)); });
    im.castShadow = !gl; im.receiveShadow = true; im.frustumCulled = false;
    g.add(im);
  }
  g.userData.count = cells.size;
  return g;
}
