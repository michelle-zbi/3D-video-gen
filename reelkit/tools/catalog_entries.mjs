// Print catalog entries (JSON array on stdout) for new packs or single files WITHOUT touching catalog.json.
// Same bbox / tag / synonym rules as build_catalog.mjs (which rebuilds the whole file; this one is for appending).
//   node reelkit/tools/catalog_entries.mjs kaykit/furniture-bits quaternius/halloween-bits   # whole pack dirs
//   node reelkit/tools/catalog_entries.mjs --license "CC0-1.0 (author, opengameart.org/content/x)" --tags lowpoly,food oga/x  # other sources
//   node reelkit/tools/catalog_entries.mjs --bbox assets/polyfork/wolf-base.glb             # [{file,bbox,min}] only
// Callers append with reelkit/tools/catalog_add.py (atomic, add-only).
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {Matrix4, Box3, Vector3, Quaternion} from 'three';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets');
const LICENSE = {
  kenney: 'CC0-1.0 (Kenney, kenney.nl)',
  quaternius: 'CC0-1.0 (Quaternius, quaternius.com)',
  kaykit: 'CC0-1.0 (Kay Lousberg, kaylousberg.com)'
};
const SYN = {
  couch: ['sofa'],
  sofa: ['couch'],
  lounge: ['sofa'],
  lamp: ['light'],
  lightpost: ['streetlight', 'light', 'lamp'],
  streetlight: ['light', 'lamp', 'lightpost'],
  suv: ['car', 'vehicle'],
  sedan: ['car', 'vehicle'],
  taxi: ['car', 'vehicle'],
  police: ['car'],
  truck: ['vehicle'],
  van: ['vehicle', 'car'],
  bus: ['vehicle'],
  hatchback: ['car', 'vehicle'],
  pickup: ['truck', 'car', 'vehicle'],
  car: ['vehicle'],
  pine: ['tree'],
  oak: ['tree'],
  birch: ['tree'],
  palm: ['tree'],
  fridge: ['refrigerator', 'kitchen'],
  refrigerator: ['fridge', 'kitchen'],
  tv: ['television'],
  television: ['tv'],
  building: ['house'],
  house: ['building'],
  burger: ['hamburger', 'food'],
  hamburger: ['burger', 'food'],
  fries: ['food'],
  pizza: ['food'],
  donut: ['food'],
  cake: ['food'],
  pumpkin: ['halloween'],
  jackolantern: ['pumpkin', 'halloween'],
  skeleton: ['skull'],
  coffin: ['grave'],
  tombstone: ['grave', 'gravestone']
};

function readGltf(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) === 0x46546c67) {
    const len = buf.readUInt32LE(12);
    return JSON.parse(buf.slice(20, 20 + len).toString('utf8'));
  }
  return JSON.parse(buf.toString('utf8'));
}
function localMatrix(n) {
  if (n.matrix) return new Matrix4().fromArray(n.matrix);
  const t = n.translation || [0, 0, 0],
    r = n.rotation || [0, 0, 0, 1],
    s = n.scale || [1, 1, 1];
  return new Matrix4().compose(new Vector3(...t), new Quaternion(...r), new Vector3(...s));
}
function bboxOf(j) {
  const box = new Box3(),
    scene = j.scenes?.[j.scene ?? 0];
  const roots = scene ? scene.nodes : (j.nodes || []).map((_, i) => i);
  const visit = (i, parent) => {
    const n = j.nodes[i],
      m = parent.clone().multiply(localMatrix(n));
    if (n.mesh !== undefined)
      for (const p of j.meshes[n.mesh].primitives) {
        const a = j.accessors[p.attributes.POSITION];
        if (!a?.min) continue;
        box.union(new Box3(new Vector3(...a.min), new Vector3(...a.max)).applyMatrix4(m));
      }
    (n.children || []).forEach(c => visit(c, m));
  };
  roots.forEach(i => visit(i, new Matrix4()));
  return box;
}
const r = v => Math.round(v * 1000) / 1000;
export const words = s =>
  s
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(w => w && !/^\d+$/.test(w) && w.length > 1);
function measure(file) {
  const b = bboxOf(readGltf(file));
  if (b.isEmpty()) throw new Error('empty bbox');
  const sz = b.getSize(new Vector3());
  return {bbox: [r(sz.x), r(sz.y), r(sz.z)], min: [r(b.min.x), r(b.min.y), r(b.min.z)]};
}

const args = process.argv.slice(2),
  out = [];
if (args[0] === '--bbox') {
  for (const f of args.slice(1)) {
    try {
      out.push({file: f, ...measure(f)});
    } catch (e) {
      out.push({file: f, error: e.message});
    }
  }
} else {
  // --license "<string>" and --tags a,b,c apply to the pack dirs that follow them (until the next --license / --tags);
  // needed for sources without a fixed licence string, e.g. OpenGameArt packs (licence = CC0 + author + page URL).
  let lic = null,
    extra = [],
    keep = false;
  for (let i = 0; i < args.length; i++) {
    const sp = args[i];
    if (sp === '--license') {
      lic = args[++i];
      continue;
    }
    if (sp === '--tags') {
      extra = args[++i]
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      continue;
    }
    if (sp === '--keep-materials') {
      keep = true;
      continue;
    }
    const [source, pack] = sp.split('/'),
      pdir = path.join(ROOT, source, pack);
    const license = lic || LICENSE[source];
    if (!license) {
      console.error('no licence string for source', source, '(pass --license "...")');
      process.exit(1);
    }
    for (const f of fs
      .readdirSync(pdir)
      .filter(f => /\.(glb|gltf)$/i.test(f))
      .sort()) {
      const name = f.replace(/\.(glb|gltf)$/i, '');
      let m;
      try {
        m = measure(path.join(pdir, f));
      } catch (e) {
        console.error('skip', sp, f, e.message);
        continue;
      }
      const tags = new Set([source, ...extra, ...words(pack).filter(w => w !== 'kit' && w !== 'pack'), ...words(name)]);
      for (const t of [...tags]) (SYN[t] || []).forEach(s => tags.add(s));
      const e = {id: `${source}/${pack}/${name}`, file: `${source}/${pack}/${f}`, tags: [...tags], ...m, license};
      if (keep) e.keepMaterials = true;
      out.push(e);
    }
  }
}
process.stdout.write(JSON.stringify(out));
