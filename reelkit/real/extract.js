// reelkit/real/extract.js — runs inside the reel page. Turns the scene, as it stands after renderAt(T), into plain data the
// Blender side (render.py) can rebuild. Geometry, textures and materials are sent once each; a frame is only a list of draws.
//
//   const X = makeExtractor(window.__E, save);   // save(name, base64) stores one binary file
// E.real.people = {name: goal} replaces nobody by itself: hide the blocky cast in that shot (goals: Person.act in people.py).
//   const frame = await X.frame(T);              // {camera, lights, draws: [[objectId, geoId, [matIds], matrix16]], ...}
//
// Not carried over: sprites, particles, lines, splats and custom shaders (Cycles has its own glow and grain).
export function makeExtractor(E, save) {
  const {THREE} = E;
  const geoSeen = new Map(),
    texSeen = new Map(),
    matSeen = new Map(),
    skipped = new Set();
  const b64 = buf => {
    const u = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const fnv = u => {
    let h = 2166136261;
    for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619);
    return (h >>> 0).toString(36);
  };
  const flat = (attr, n) => {
    const out = new Float32Array(attr.count * n);
    for (let i = 0; i < attr.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = attr.getComponent(i, k);
    return out;
  };

  async function geometry(mesh) {
    const g = mesh.geometry,
      deform = mesh.isSkinnedMesh || (mesh.morphTargetInfluences && mesh.morphTargetInfluences.some(v => v));
    let pos;
    if (deform) {
      const p = g.attributes.position,
        v = new THREE.Vector3();
      pos = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) mesh.getVertexPosition(i, v).toArray(pos, i * 3);
    }
    const pa = g.attributes.position,
      ver = (pa.version ?? pa.data.version) + (g.index ? g.index.version : 0); // glb files can interleave their attributes
    const key = g.uuid + ':' + ver + (deform ? ':' + fnv(new Uint8Array(pos.buffer)) : '');
    if (geoSeen.has(key)) return geoSeen.get(key);
    const id = 'g' + geoSeen.size;
    geoSeen.set(key, id);
    const at = g.attributes,
      parts = {pos: pos || flat(at.position, 3)};
    if (at.normal && !deform) parts.nor = flat(at.normal, 3);
    if (at.uv) parts.uv = flat(at.uv, 2);
    if (at.color) parts.col = flat(at.color, 3);
    const n = at.position.count;
    parts.idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({length: n}, (_, i) => i);
    const lo = Math.max(0, g.drawRange.start),
      hi = Math.min(parts.idx.length, lo + g.drawRange.count);
    if (lo || hi < parts.idx.length) parts.idx = parts.idx.slice(lo, hi);
    const head = {n, groups: Array.isArray(mesh.material) ? g.groups.map(q => [q.start, q.count, q.materialIndex]) : [], parts: {}};
    let off = 0;
    const bufs = [];
    for (const [k, a] of Object.entries(parts)) {
      head.parts[k] = [off, a.length];
      off += a.byteLength;
      bufs.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    }
    const all = new Uint8Array(off);
    off = 0;
    for (const b of bufs) (all.set(b, off), (off += b.length));
    await save(`geo/${id}.bin`, b64(all));
    await save(`geo/${id}.json`, btoa(JSON.stringify(head)));
    return id;
  }

  async function texture(t) {
    if (!t || !t.image) return null;
    const im = t.image,
      w = im.naturalWidth || im.videoWidth || im.width,
      h = im.naturalHeight || im.videoHeight || im.height;
    if (!w) return null;
    const src = (t.source ? t.source.uuid + ':' + t.source.version : t.uuid) + ':' + t.version + ':' + t.flipY;
    if (!texSeen.has(src)) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d');
      if (t.flipY === false) (x.translate(0, h), x.scale(1, -1));
      if (im.data) x.putImageData(new ImageData(new Uint8ClampedArray(im.data.buffer || im.data), w, h), 0, 0);
      else x.drawImage(im, 0, 0);
      const url = c.toDataURL('image/png'),
        data = url.slice(url.indexOf(',') + 1),
        sum = fnv(new TextEncoder().encode(data));
      let id = texSeen.get('#' + sum);
      if (!id) {
        id = 't' + texSeen.size;
        texSeen.set('#' + sum, id);
        await save(`tex/${id}.png`, data);
      }
      texSeen.set(src, id);
    }
    if (t.matrixAutoUpdate) t.updateMatrix();
    return {
      id: texSeen.get(src),
      m: Array.from(t.matrix.elements),
      srgb: t.colorSpace === THREE.SRGBColorSpace,
      clamp: t.wrapS === THREE.ClampToEdgeWrapping
    };
  }

  async function material(m) {
    const lin = c => (c ? [c.r, c.g, c.b] : null); // three keeps colours linear
    const d = {
      real: m.userData.real || null,
      name: m.name || '',
      type: m.type,
      color: lin(m.color),
      rough: m.roughness ?? 0.8,
      metal: m.metalness ?? 0,
      opacity: m.transparent || m.opacity < 1 ? m.opacity : 1,
      alphaTest: m.alphaTest || 0,
      transparent: !!m.transparent,
      additive: m.blending === THREE.AdditiveBlending,
      vcol: !!m.vertexColors,
      back: m.side === THREE.BackSide,
      emissive: lin(m.emissive),
      emissiveK: m.emissiveIntensity ?? 0,
      transmission: m.transmission || 0,
      ior: m.ior || 1.45,
      coat: m.clearcoat || 0,
      sheen: m.sheen || 0,
      nScale: m.normalScale ? m.normalScale.x : 1,
      map: await texture(m.map),
      nor: await texture(m.normalMap),
      roughMap: await texture(m.roughnessMap),
      emMap: await texture(m.emissiveMap),
      alphaMap: await texture(m.alphaMap)
    };
    const k = JSON.stringify(d);
    if (!matSeen.has(k)) {
      matSeen.set(k, 'm' + matSeen.size);
      await save(`mat/${matSeen.get(k)}.json`, btoa(unescape(encodeURIComponent(k))));
    }
    return matSeen.get(k);
  }

  const shown = o => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };

  return {
    skipped,
    async frame(T) {
      const {scene, camera} = E;
      scene.updateMatrixWorld(true);
      const draws = [],
        lights = [],
        todo = [],
        props = {},
        people = (E.real && E.real.people) || {};
      scene.traverse(o => {
        if (!shown(o)) return;
        if (o.userData.prop) {
          const ids = [];
          o.traverse(q => q.isMesh && ids.push(q.uuid));
          props[o.userData.prop] = {m: Array.from(o.matrixWorld.elements), ids};
        }
        if (o.isMesh) o.geometry.attributes.position && todo.push(o);
        else if (o.isSprite || o.isLine || o.isPoints) skipped.add(o.type);
        else if (o.isLight && o.intensity > 0) {
          const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld),
            l = {type: o.type, p: p.toArray(), c: [o.color.r, o.color.g, o.color.b], i: o.intensity};
          if (o.target) l.to = new THREE.Vector3().setFromMatrixPosition(o.target.matrixWorld).toArray();
          if (o.groundColor) l.ground = [o.groundColor.r, o.groundColor.g, o.groundColor.b];
          if (o.angle) l.angle = o.angle;
          lights.push(l);
        }
      });
      const tmp = new THREE.Matrix4();
      for (const o of todo) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (mats.every(m => !m || m.visible === false || m.isShaderMaterial || (m.transparent && m.opacity < 0.004))) {
          if (mats.some(m => m && m.isShaderMaterial)) skipped.add('ShaderMaterial');
          continue;
        }
        const g = await geometry(o),
          ms = [];
        for (const m of mats) ms.push(await material(m));
        if (o.isInstancedMesh)
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, tmp);
            draws.push([o.uuid + '#' + i, g, ms, tmp.premultiply(o.matrixWorld).elements.slice()]);
          }
        else draws.push([o.uuid, g, ms, Array.from(o.matrixWorld.elements)]);
      }
      const blur = /blur\(([\d.]+)px\)/.exec(E.gl.style.filter || '');
      return {
        T,
        camera: {m: Array.from(camera.matrixWorld.elements), fov: camera.fov, focus: camera.position.distanceTo(E.camLook)},
        exposure: E.renderer.toneMappingExposure,
        blur: blur ? +blur[1] : 0,
        real: {...E.real, people: undefined},
        people,
        props,
        lights,
        draws
      };
    }
  };
}
