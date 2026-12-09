// Builds assets/catalog.json from every .glb/.gltf under assets/<source>/<pack>/.
// bbox = world-space AABB [w,h,d] in model units, from the accessors' min/max through the node transforms.
// Run: node assets/tools/build_catalog.mjs   (from the repo root)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { Matrix4, Box3, Vector3, Quaternion } from 'three';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LICENSE = { kenney: 'CC0-1.0 (Kenney, kenney.nl)', quaternius: 'CC0-1.0 (Quaternius, quaternius.com)' };
// a few synonyms so findAssets('sofa') also finds "couch" etc.
const SYN = { couch: ['sofa'], sofa: ['couch'], lounge: ['sofa'], lamp: ['light'], lightpost: ['streetlight', 'light', 'lamp'],
  streetlight: ['light', 'lamp', 'lightpost'], suv: ['car', 'vehicle'], sedan: ['car', 'vehicle'], taxi: ['car', 'vehicle'], police: ['car'],
  truck: ['vehicle'], van: ['vehicle', 'car'], bus: ['vehicle'], hatchback: ['car', 'vehicle'], pickup: ['truck', 'car', 'vehicle'],
  car: ['vehicle'], pine: ['tree'], oak: ['tree'], birch: ['tree'], palm: ['tree'], fridge: ['refrigerator', 'kitchen'],
  refrigerator: ['fridge', 'kitchen'], tv: ['television'], television: ['tv'], building: ['house'], house: ['building'],
  burger: ['hamburger', 'food'], hamburger: ['burger', 'food'], fries: ['food'], pizza: ['food'], donut: ['food'], cake: ['food'] };

function readGltf(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) === 0x46546c67) { const len = buf.readUInt32LE(12); return JSON.parse(buf.slice(20, 20 + len).toString('utf8')); }
  return JSON.parse(buf.toString('utf8'));
}
function localMatrix(n) {
  if (n.matrix) return new Matrix4().fromArray(n.matrix);
  const t = n.translation || [0, 0, 0], r = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
  return new Matrix4().compose(new Vector3(...t), new Quaternion(...r), new Vector3(...s));
}
function bboxOf(j) {
  const box = new Box3(), scene = j.scenes?.[j.scene ?? 0];
  const roots = scene ? scene.nodes : (j.nodes || []).map((_, i) => i);
  const visit = (i, parent) => {
    const n = j.nodes[i], m = parent.clone().multiply(localMatrix(n));
    if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) {
      const a = j.accessors[p.attributes.POSITION]; if (!a?.min) continue;
      box.union(new Box3(new Vector3(...a.min), new Vector3(...a.max)).applyMatrix4(m));
    }
    (n.children || []).forEach(c => visit(c, m));
  };
  roots.forEach(i => visit(i, new Matrix4()));
  return box;
}
const words = s => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z])(\d)/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !/^\d+$/.test(w) && w.length > 1);

const out = [];
for (const source of fs.readdirSync(ROOT).sort()) {
  const sdir = path.join(ROOT, source); if (!LICENSE[source]) continue;
  for (const pack of fs.readdirSync(sdir).sort()) {
    const pdir = path.join(sdir, pack); if (!fs.statSync(pdir).isDirectory()) continue;
    for (const f of fs.readdirSync(pdir).filter(f => /\.(glb|gltf)$/i.test(f)).sort()) {
      const name = f.replace(/\.(glb|gltf)$/i, ''); let j;
      try { j = readGltf(path.join(pdir, f)); } catch (e) { console.error('skip', f, e.message); continue; }
      const b = bboxOf(j); if (b.isEmpty()) { console.error('empty', pack, f); continue; }
      const sz = b.getSize(new Vector3()), r = v => Math.round(v * 1000) / 1000;
      const tags = new Set([source, ...words(pack).filter(w => w !== 'kit' && w !== 'pack'), ...words(name)]);
      for (const t of [...tags]) (SYN[t] || []).forEach(s => tags.add(s));
      if (`${source}/${pack}` === 'quaternius/buildings') tags.add('untextured'); // OBJ export lost its textures: plain white, recolour with {colors}
      out.push({ id: `${source}/${pack}/${name}`, file: `${source}/${pack}/${f}`, tags: [...tags], bbox: [r(sz.x), r(sz.y), r(sz.z)],
        min: [r(b.min.x), r(b.min.y), r(b.min.z)], license: LICENSE[source] });
    }
  }
}
fs.writeFileSync(path.join(ROOT, 'catalog.json'), JSON.stringify(out));
console.log('catalog.json:', out.length, 'models');
