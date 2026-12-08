// reelkit/sets/trees.js — procedural trees on top of ez-tree (Daniel Greenheck, MIT, npm @dgreenheck/ez-tree 1.1.0).
//
//   import {makeTree} from '/reelkit/sets/trees.js';
//   const t = await makeTree(E, {preset: 'oak', seed: 3, height: 13});           // style 'roblox' (default)
//   const r = await makeTree(E, {preset: 'oak', seed: 3, style: 'real'});        // ez-tree's textured look
//   t.position.set(x, 0, z); E.scene.add(t);
//
// presets: oak | pine | bush | dead (bare, spooky) | autumn | birch
// style:   'roblox' — chunky trunk, few thick branches, big rounded leaf balls in flat palette colours (vertex colours,
//                     no textures), so it sits next to makeChar figures and Kenney houses.
//          'real'   — ez-tree's own preset look (bark PBR maps, alpha-tested leaf cards). Use when the mismatch is the joke.
// opts:    seed (int, default 1), height (world units; a makeChar is 5.9), palette ([hex, ...] leaf colours, roblox only),
//          trunk (hex bark colour, roblox only), leaves (false = bare branches), sway (real only: wind strength, 0 = still)
// Returns a THREE.Group with userData {height, radius, preset, style, update(T)}. Origin = base of the trunk.
// update(T) drives the real style's leaf sway from the frame time (deterministic); roblox trees are static.
//
// Deterministic: ez-tree uses its own seeded RNG and our leaf placement uses mulberry32(seed), no Math.random, so every
// parallel render worker builds the identical tree. The real style waits for its textures before resolving.

let EZ = null; // ez-tree is imported lazily (its build inlines ~4 MB of bark/leaf textures)
const ez = () => EZ || (EZ = import('/node_modules/@dgreenheck/ez-tree/build/ez-tree.es.js'));

function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- roblox-style skeletons (ez-tree option overrides)
// Few levels, few children, thick radii, low gnarliness; leaves.count = 1 'single' card per twig -> one ball anchor each.
const RB = {
  oak: {
    type: 'deciduous',
    branch: {
      levels: 2,
      children: {0: 5, 1: 3, 2: 1},
      angle: {1: 50, 2: 45, 3: 30},
      length: {0: 26, 1: 12, 2: 7, 3: 1},
      radius: {0: 2.8, 1: 0.62, 2: 0.6, 3: 0.6},
      sections: {0: 6, 1: 4, 2: 3, 3: 2},
      segments: {0: 10, 1: 8, 2: 6, 3: 4},
      start: {1: 0.5, 2: 0.35, 3: 0.3},
      taper: {0: 0.55, 1: 0.6, 2: 0.6, 3: 0.6},
      gnarliness: {0: 0.03, 1: 0.08, 2: 0.1, 3: 0},
      twist: {0: 0, 1: 0, 2: 0, 3: 0},
      force: {direction: {x: 0, y: 1, z: 0}, strength: 0.012}
    },
    leaves: {count: 1, start: 0.6, billboard: 'single'}
  },
  bush: {
    type: 'deciduous',
    branch: {
      levels: 2,
      children: {0: 6, 1: 2, 2: 1},
      angle: {1: 55, 2: 40, 3: 30},
      length: {0: 0.1, 1: 7, 2: 4, 3: 1},
      radius: {0: 1, 1: 0.9, 2: 0.7, 3: 0.6},
      sections: {0: 1, 1: 3, 2: 2, 3: 2},
      segments: {0: 6, 1: 6, 2: 5, 3: 4},
      start: {1: 0, 2: 0.3, 3: 0.3},
      taper: {0: 0.5, 1: 0.6, 2: 0.6, 3: 0.6},
      gnarliness: {0: 0, 1: 0.08, 2: 0.1, 3: 0},
      twist: {0: 0, 1: 0, 2: 0, 3: 0},
      force: {direction: {x: 0, y: 1, z: 0}, strength: 0.01}
    },
    leaves: {count: 1, start: 0.6, billboard: 'single'}
  },
  dead: {
    type: 'deciduous',
    branch: {
      levels: 2,
      children: {0: 6, 1: 3, 2: 1},
      angle: {1: 46, 2: 40, 3: 30},
      length: {0: 26, 1: 13, 2: 7, 3: 1},
      radius: {0: 2.7, 1: 0.6, 2: 0.6, 3: 0.6},
      sections: {0: 7, 1: 5, 2: 4, 3: 2},
      segments: {0: 9, 1: 7, 2: 6, 3: 4},
      start: {1: 0.4, 2: 0.3, 3: 0.3},
      taper: {0: 0.6, 1: 0.7, 2: 0.7, 3: 0.7},
      gnarliness: {0: 0.06, 1: 0.22, 2: 0.32, 3: 0},
      twist: {0: 0.04, 1: 0.08, 2: 0, 3: 0},
      force: {direction: {x: 0, y: 1, z: 0}, strength: 0.004}
    },
    leaves: {count: 0, billboard: 'single'}
  }
};
RB.autumn = RB.oak;
RB.birch = RB.oak;

const PAL = {
  // flat leaf colours (top-lit plastic reads these ~1 stop lighter)
  oak: [0x3fae46, 0x4cbf4a, 0x35993e, 0x5ccb52],
  birch: [0x7cc84a, 0x8fd456, 0x69b840],
  autumn: [0xf08a24, 0xe0552a, 0xf2b431, 0xd8402c],
  bush: [0x3a9e44, 0x4bb24c, 0x2f8a3c],
  pine: [0x24804a, 0x2c9150, 0x1f7040]
};
const TRUNK = {oak: 0x8a5530, autumn: 0x7a4a2c, bush: 0x6e4a2c, pine: 0x6b4128, dead: 0x5e4b40, birch: 0xe8e4da};
const HEIGHT = {oak: 13, autumn: 13, birch: 14, pine: 15, bush: 3.6, dead: 12};

// ---------------------------------------------------------------- realistic presets (ez-tree JSON + tweaks)
const REAL = {
  oak: ['Oak Medium'],
  autumn: ['Oak Medium', {leaves: {tint: 0xff9a3c}}],
  birch: ['Aspen Medium'],
  pine: ['Pine Medium'],
  bush: ['Bush 1'],
  dead: ['Oak Medium', {leaves: {count: 0}, bark: {tint: 0x9a9a9a}, branch: {gnarliness: {0: 0.15, 1: 0.3, 2: 0.35, 3: 0.1}}}]
};

function deepMerge(t, s) {
  for (const k in s) {
    if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) {
      t[k] = t[k] || {};
      deepMerge(t[k], s[k]);
    } else t[k] = s[k];
  }
  return t;
}

function grow(Tree, json) {
  const tr = new Tree();
  tr.options.copy(json);
  tr.generate();
  return tr;
}

function texturesLoaded(tr) {
  // ez-tree's TextureLoader fills .image asynchronously (data URLs)
  const maps = [];
  for (const m of [tr.branchesMesh.material, tr.leavesMesh.material])
    for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap']) if (m[k]) maps.push(m[k]);
  const ok = t => t.image && (t.image.complete === undefined || (t.image.complete && t.image.naturalWidth > 0));
  return new Promise(res => {
    const t0 = performance.now();
    const poll = () => (maps.every(ok) || performance.now() - t0 > 15000 ? res() : setTimeout(poll, 30));
    poll();
  });
}

// ---------------------------------------------------------------- public
export async function makeTree(E, {preset = 'oak', seed = 1, height, style = 'roblox', palette, trunk, leaves = true, sway = 0.5} = {}) {
  const THREE = E.THREE;
  const {Tree, TreePreset} = await ez();
  const H = height ?? HEIGHT[preset] ?? 12;
  const root = new THREE.Group();
  root.name = `tree:${preset}:${style}:${seed}`;
  let update = () => {};
  if (style === 'real') {
    const [name, tweak] = REAL[preset] || REAL.oak;
    const json = deepMerge(structuredClone(TreePreset[name]), tweak || {});
    json.seed = seed;
    if (!leaves || preset === 'dead') json.leaves.count = 0;
    const tr = grow(Tree, json);
    await texturesLoaded(tr);
    if (!leaves || preset === 'dead') tr.leavesMesh.visible = false; // ez-tree still puts a card on each terminal twig
    tr.leavesMesh.material.side = THREE.DoubleSide;
    // ez-tree's sway shader reads uTime; default it to still, drive it from the frame time when sway > 0
    update = T => {
      const s = tr.leavesMesh.material.userData.shader;
      if (s) {
        s.uniforms.uTime.value = T;
        s.uniforms.uWindStrength.value.set(sway, 0, sway);
      }
    };
    if (!sway) update = () => {};
    root.add(tr);
  } else {
    buildRoblox(THREE, root, Tree, {preset, seed, palette, trunk, leaves});
  }
  // scale to the requested height, origin at trunk base
  const bb = new THREE.Box3().setFromObject(root);
  const k = H / Math.max(1e-3, bb.max.y - Math.min(0, bb.min.y));
  root.scale.setScalar(k);
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  const sz = bb.getSize(new THREE.Vector3());
  root.userData = {height: H, radius: (Math.max(sz.x, sz.z) * k) / 2, preset, style, seed, update};
  return root;
}

// pine (roblox): ez-tree trunk only, canopy = stacked chunky cones (classic Roblox fir)
function buildRoblox(THREE, root, Tree, {preset, seed, palette, trunk, leaves}) {
  const R = rng(seed * 977 + 13),
    pal = palette || PAL[preset] || PAL.oak;
  const barkCol = new THREE.Color(trunk ?? TRUNK[preset] ?? 0x8a5530);
  const bark = new THREE.MeshStandardMaterial({color: barkCol, roughness: 0.7});
  const leafM = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.62});
  const geos = [];
  const colorize = (g, hex, R2) => {
    const c = new THREE.Color(hex),
      n = g.attributes.position.count,
      a = new Float32Array(n * 3),
      p = g.attributes.position;
    let ymin = Infinity,
      ymax = -Infinity;
    for (let i = 0; i < n; i++) {
      ymin = Math.min(ymin, p.getY(i));
      ymax = Math.max(ymax, p.getY(i));
    }
    for (let i = 0; i < n; i++) {
      const s = 0.86 + (0.14 * (p.getY(i) - ymin)) / Math.max(1e-3, ymax - ymin);
      a[i * 3] = c.r * s;
      a[i * 3 + 1] = c.g * s;
      a[i * 3 + 2] = c.b * s;
    } // gentle top-light only
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };

  if (preset === 'pine') {
    const Ht = 30,
      trunkR = 1.3;
    const tg = new THREE.CylinderGeometry(trunkR * 0.7, trunkR, Ht * 0.45, 10);
    tg.translate(0, Ht * 0.225, 0);
    root.add(new THREE.Mesh(tg, bark));
    if (leaves) {
      const tiers = 4;
      for (let i = 0; i < tiers; i++) {
        const t = i / tiers,
          r = 9 * (1 - t * 0.72) * (0.92 + R() * 0.16),
          h = 10.5 * (1 - t * 0.35),
          y = Ht * 0.2 + i * Ht * 0.17;
        const g = new THREE.ConeGeometry(r, h, 9, 1);
        g.rotateY(R() * 6.28);
        g.translate((R() - 0.5) * 0.6, y + h / 2, (R() - 0.5) * 0.6);
        // slight droop on the rim: pull bottom ring down a touch so tiers overlap like a toy fir
        geos.push(colorize(g.toNonIndexed(), pal[i % pal.length]));
      }
    }
  } else {
    const opt = structuredClone(RB[preset] || RB.oak);
    opt.seed = seed;
    if (preset === 'dead') leaves = false;
    opt.bark = {type: 'oak', tint: 0xffffff, flatShading: false, textured: false, textureScale: {x: 1, y: 1}};
    opt.leaves = Object.assign({type: 'oak', angle: 20, size: 1, sizeVariance: 0, tint: 0xffffff, alphaTest: 0.5}, opt.leaves);
    const tr = grow(Tree, opt);
    const bg = tr.branchesMesh.geometry.clone();
    bg.deleteAttribute('uv');
    bg.computeVertexNormals();
    root.add(new THREE.Mesh(bg, bark));
    // leaf anchors: centroid of each single leaf card (4 verts each)
    const v = tr.leaves.verts,
      pts = [];
    for (let i = 0; i + 11 < v.length; i += 12)
      pts.push(
        new THREE.Vector3(
          (v[i] + v[i + 3] + v[i + 6] + v[i + 9]) / 4,
          (v[i + 1] + v[i + 4] + v[i + 7] + v[i + 10]) / 4,
          (v[i + 2] + v[i + 5] + v[i + 8] + v[i + 11]) / 4
        )
      );
    tr.branchesMesh.geometry.dispose();
    tr.leavesMesh.geometry.dispose();
    tr.branchesMesh.material.dispose();
    tr.leavesMesh.material.dispose();
    if (leaves && pts.length) {
      const bb = new THREE.Box3().setFromPoints(pts),
        sz = bb.getSize(new THREE.Vector3()),
        ctr = bb.getCenter(new THREE.Vector3());
      const span = Math.max(sz.x, sz.z, sz.y * 1.2, 6);
      const big = preset === 'bush' ? span * 0.36 : span * 0.3;
      // greedy merge: anchors closer than ~0.9 ball radius share a ball -> few, big clusters
      const balls = [];
      for (const p of pts) {
        if (balls.some(b => b.p.distanceTo(p) < big * 0.95)) continue;
        balls.push({p, r: big * (0.78 + R() * 0.32)});
      }
      // core balls fill the middle so the canopy never reads as see-through
      balls.push({p: ctr.clone().add(new THREE.Vector3(0, sz.y * 0.05, 0)), r: big * 1.25});
      if (preset !== 'bush') balls.push({p: ctr.clone().add(new THREE.Vector3(0, sz.y * 0.38, 0)), r: big * 1.0});
      balls.forEach((b, i) => {
        const g = new THREE.IcosahedronGeometry(b.r, 3);
        const p = g.attributes.position,
          nm = g.attributes.normal,
          q = new THREE.Vector3();
        const ph = R() * 10; // soft lumps so balls aren't perfect spheres (same trick as makeRoundTree)
        for (let j = 0; j < p.count; j++) {
          q.fromBufferAttribute(p, j);
          const n = q.clone().normalize();
          const d = 1 + 0.07 * Math.sin(n.x * 3.1 + ph) * Math.cos(n.y * 2.7 - ph) + 0.05 * Math.sin(n.z * 4.3 + ph * 1.7);
          q.multiplyScalar(d);
          q.y *= 0.9;
          p.setXYZ(j, q.x, q.y, q.z);
          nm.setXYZ(j, n.x, n.y / 0.81, n.z);
        }
        g.normalizeNormals(); // Icosahedron is non-indexed: computeVertexNormals would facet it, so use smooth ellipsoid normals
        g.rotateY(R() * 6.28);
        g.translate(b.p.x, b.p.y, b.p.z);
        geos.push(colorize(g, pal[Math.floor(R() * pal.length)]));
      });
    }
  }
  if (geos.length) {
    root.add(new THREE.Mesh(mergeSimple(THREE, geos), leafM));
  }
}

// tiny merge (position/normal/color, non-indexed) so we don't need BufferGeometryUtils in the importmap
function mergeSimple(THREE, geos) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const P = new Float32Array(n * 3),
    N = new Float32Array(n * 3),
    C = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    if (!g.attributes.normal) g.computeVertexNormals();
    P.set(g.attributes.position.array, o);
    N.set(g.attributes.normal.array, o);
    C.set(g.attributes.color.array, o);
    o += g.attributes.position.count * 3;
    g.dispose();
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(P, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  m.setAttribute('color', new THREE.BufferAttribute(C, 3));
  m.computeBoundingSphere();
  return m;
}

export const TREE_PRESETS = ['oak', 'pine', 'bush', 'dead', 'autumn', 'birch'];
