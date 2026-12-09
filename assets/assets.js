// assets.js — load free CC0 low-poly models (Kenney, Quaternius) from assets/catalog.json into the reel engine.
//
//   import {loadAsset, findAssets, preloadAssets} from './assets/assets.js';
//   import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
//   const sofa = await loadAsset(THREE, GLTFLoader, 'kenney/furniture-kit/loungeSofa', {width: 7});
//   sofa.position.set(3, 0, -2); scene.add(sofa);
//
// Units: our studs. An R6 character is ~5.9 tall, a door ~7, a car ~5 tall / ~12-14 long, a storey ~10-12.
// Every returned Group has its origin at the bottom centre of the model (stands on y=0), shadows on,
// front facing whatever the source pack used (Kenney: +z; Quaternius: mostly +z or +x — check the thumbnail).
// Deterministic: no randomness anywhere; the same id + options always gives the same model.

const BASE = new URL('./', import.meta.url);
let _catalog = null;                 // Promise<{list, byId}>
const _gltf = new Map();             // file -> Promise<gltf>
const _loaders = new WeakMap();      // GLTFLoader class -> instance

/** Fetch catalog.json once. Returns {list, byId}. */
export function getCatalog() {
  if (!_catalog) _catalog = fetch(new URL('catalog.json', BASE)).then(r => {
    if (!r.ok) throw new Error('assets: catalog.json ' + r.status);
    return r.json();
  }).then(list => ({list, byId: new Map(list.map(e => [e.id, e]))}));
  return _catalog;
}

function loaderFor(GLTFLoader) {
  let l = _loaders.get(GLTFLoader);
  if (!l) { l = new GLTFLoader(); _loaders.set(GLTFLoader, l); }
  return l;
}

function loadFile(GLTFLoader, file) {
  let p = _gltf.get(file);
  if (!p) {
    p = loaderFor(GLTFLoader).loadAsync(new URL(file, BASE).href);
    _gltf.set(file, p);
    p.catch(() => _gltf.delete(file));
  }
  return p;
}

async function entryFor(id) {
  const {byId} = await getCatalog();
  const e = byId.get(id);
  if (!e) throw new Error(`assets: unknown id "${id}" (try findAssets())`);
  return e;
}

/**
 * Search the catalog. query: string ("sofa", "kenney car", "tree pine") — every word must equal a tag,
 * or (words of 4+ letters) be a substring of the id. Options: {source, pack, limit}. Returns catalog entries sorted by id.
 * Synchronous use: `await getCatalog()` first, then findAssets() works on the cached list.
 */
export async function findAssets(query = '', {source, pack, limit = Infinity} = {}) {
  const {list} = await getCatalog();
  const words = String(query).toLowerCase().split(/[^a-z0-9\-]+/).filter(Boolean);
  const out = [];
  for (const e of list) {
    const [s, p] = e.id.split('/');
    if (source && s !== source) continue;
    if (pack && p !== pack) continue;
    const idl = e.id.toLowerCase();
    if (words.every(w => e.tags.includes(w) || (w.length >= 4 && idl.includes(w)))) out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

/** Load (and cache) the given ids without building them. Resolves when all files are in memory. */
export async function preloadAssets(THREE, GLTFLoader, ids) {
  const entries = await Promise.all(ids.map(entryFor));
  await Promise.all(entries.map(e => loadFile(GLTFLoader, e.file)));
}

function toyMaterial(THREE, m) {
  const n = new THREE.MeshStandardMaterial({
    name: m.name,
    color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
    map: m.map || null,
    vertexColors: !!m.vertexColors,
    roughness: 0.6, metalness: 0,
    transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0,
    side: m.side ?? THREE.FrontSide,
    emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0),
    emissiveMap: m.emissiveMap || null,
    emissiveIntensity: m.emissiveIntensity ?? 1,
    aoMap: m.aoMap || null, aoMapIntensity: m.aoMapIntensity ?? 1, // baked AO (blender_cleanup.py --bake-ao)
  });
  return n;
}

/** Toy-material decision: explicit opts.toy wins, then opts.keepMaterials, then the catalog entry (realistic props keep PBR). */
export function useToyMaterials(entry, {toy, keepMaterials} = {}) {
  if (toy !== undefined) return !!toy;
  if (keepMaterials) return false;
  if (entry && (entry.keepMaterials || (entry.tags || []).includes('realistic'))) return false;
  return true;
}

function matchColor(colors, name) {
  if (!colors) return undefined;
  if (name in colors) return colors[name];
  const ln = (name || '').toLowerCase();
  for (const k of Object.keys(colors)) if (k !== '*' && ln.includes(k.toLowerCase())) return colors[k];
  return colors['*'];
}

/**
 * Build one model.
 * @param THREE      the three module
 * @param GLTFLoader the GLTFLoader class (three/addons/loaders/GLTFLoader.js)
 * @param id         "<source>/<pack>/<name>" from catalog.json / the gallery
 * @param opts.height  scale so the model is this tall (studs). Wins over width/depth.
 * @param opts.width   scale so the model's x-extent is this (studs).
 * @param opts.depth   scale so the model's z-extent is this (studs).
 * @param opts.scale   plain uniform scale (used when no height/width/depth is given; default 1 = model units).
 * @param opts.toy     true (default): swap every material for MeshStandardMaterial(roughness .6, metalness 0),
 *                     keeping base colour / map / vertex colours / emissive / baked AO. false: keep the source materials (cloned).
 *                     Default is false for realistic props: entries tagged `realistic` or with `keepMaterials: true`
 *                     (reelkit/tools/fetch_real.py) keep their PBR maps (normal / roughness / metalness). An explicit toy wins.
 * @param opts.keepMaterials  true: same as toy:false (keep the source PBR materials).
 * @param opts.colors  {materialName: color} recolour; exact name first, then case-insensitive substring, '*' = all.
 *                     A recoloured material drops its texture map so the colour is exact.
 * @param opts.shadows true (default): castShadow + receiveShadow on every mesh.
 * @returns THREE.Group with userData {id, entry, size: Vector3 (final w,h,d in studs), model}
 */
export async function loadAsset(THREE, GLTFLoader, id, {height, width, depth, scale, toy, keepMaterials, colors, shadows = true} = {}) {
  const entry = await entryFor(id);
  toy = useToyMaterials(entry, {toy, keepMaterials});
  const gltf = await loadFile(GLTFLoader, entry.file);
  const src = gltf.scene;

  let skinned = false;
  src.traverse(o => { if (o.isSkinnedMesh) skinned = true; });
  let model;
  if (skinned) {
    const SU = await import('three/addons/utils/SkeletonUtils.js');
    model = SU.clone(src);
  } else model = src.clone(true);

  // materials: always give this instance its own materials so recolours never leak between instances
  const made = new Map();
  model.traverse(o => {
    if (!o.isMesh) return;
    if (shadows) { o.castShadow = true; o.receiveShadow = true; }
    const conv = m => {
      if (made.has(m)) return made.get(m);
      const n = toy ? toyMaterial(THREE, m) : m.clone();
      const c = matchColor(colors, m.name);
      if (c !== undefined && c !== null) { n.color.set(c); n.map = null; n.vertexColors = false; }
      n.needsUpdate = true;
      made.set(m, n);
      return n;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });

  // scale from the true bounds of the loaded scene (includes node transforms)
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  let s = scale ?? 1;
  if (height != null && size.y > 0) s = height / size.y;
  else if (width != null && size.x > 0) s = width / size.x;
  else if (depth != null && size.z > 0) s = depth / size.z;
  model.scale.multiplyScalar(s);

  // origin at bottom centre
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x * s, -box.min.y * s, -c.z * s);

  const g = new THREE.Group();
  g.name = id;
  g.add(model);
  g.userData = {id, entry, model, size: size.clone().multiplyScalar(s), animations: gltf.animations || []};
  return g;
}

/** Drop every cached glTF and free its GPU resources (geometries, materials, textures). Live clones keep working
 *  only until the renderer needs to re-upload them, so call this between scenes, not mid-shot. */
export async function clearAssetCache() {
  const all = [..._gltf.values()]; _gltf.clear();
  for (const p of all) {
    let g; try { g = await p; } catch { continue; }
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      o.geometry?.dispose();
      for (const m of [].concat(o.material)) {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) m[k]?.dispose?.();
        m.dispose();
      }
    });
  }
}
