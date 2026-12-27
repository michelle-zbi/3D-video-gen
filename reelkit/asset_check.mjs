#!/usr/bin/env node
// Asset check: did the scene hand-build something the catalog already has? (The pizza rule: search before you build.)
// Reads only text (lines.txt, scene.html, the kit modules the scene imports, assets/catalog.json): no Chrome, under a second.
//
//   node reelkit/asset_check.mjs <name> [--strict]          or: <scene.html> <story_dir>
//
// For every thing the narration names:
//   BUILT   the scene makes its own mesh or group for it (declared with that word), the catalog has models, and none
//           is used  -> use a catalog model, or keep yours and say so: E.handmade(obj, 'pizza') + look at prop_preview
//   UNUSED  the catalog has models, the scene shows none and builds none (maybe the shot does not need it)
// A hand-built prop registered with E.handmade(obj, '<word>') counts as a decision, not a miss. --strict: exit 1 on BUILT.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, loadCatalog, forms, searchKit} from './find.mjs';

const pos = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!pos.length) {
  console.error('usage: asset_check.mjs <name> | <scene.html> <story_dir> [--strict]');
  process.exit(2);
}
const [sceneP, story] = pos[0].endsWith('.html') ? [pos[0], pos[1]] : [`reels/${pos[0]}/scene.html`, `reels/${pos[0]}`];
const read = p => fs.readFileSync(path.resolve(ROOT, p), 'utf8');
// words that are tags in the catalog but say nothing about a prop
const STOP = new Set(
  (
    'that this with your you they them then when what just into from have over only ever very much more most some each every nobody ' +
    'one two three four five six seven eight nine ten first second third fourth fifth last next new old big small little ' +
    'open close closed back front left right side top bottom half full empty dark light night day time year room way thing ' +
    'red blue green yellow white black pink orange brown grey gray gold round long short tall wide flat high low hot cold ' +
    'people person man woman kid kids boy girl mom dad grandma grandpa brother sister baby family friend town city world ' +
    'house home wall floor door window roof road street ground sky water fire air land set base block part piece kit pack ' +
    'can start hand point cut end all and off down ice single whole turn fall good hard made number looking'
  ).split(' ')
);

const list = loadCatalog(),
  byTag = new Map();
for (const e of list) for (const t of e.tags) (byTag.get(t) || byTag.set(t, []).get(t)).push(e);
// a word names a "thing" when some model's name starts with it (pizza, pizza-box, Pizza_Slice; not road-end or bump-down)
const heads = new Set(
  list
    .map(
      e =>
        e.id
          .split('/')
          .pop()
          .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
          .toLowerCase()
          .split(/[^a-z]+/)
          .filter(Boolean)[0]
    )
    .flatMap(h => (h ? forms(h) : []))
);
const thing = w => forms(w).find(f => !STOP.has(f) && heads.has(f) && byTag.has(f) && byTag.get(f).length <= 80);

const lines = read(path.join(story, 'lines.txt'))
  .split('\n')
  .filter(l => l.trim() && !l.startsWith('#'))
  .map(l => ({shot: l.slice(0, l.indexOf('|')).trim(), text: l.slice(l.indexOf('|') + 1)}));
// scene + the reelkit modules it imports (their asset ids count as used; their code is kit, not hand-building in the scene)
const scene = read(sceneP),
  mods = [...scene.matchAll(/from\s+'(\/reelkit\/(?:sets|props)\/[\w\-]+\.js)'/g)].map(m => m[1].slice(1)),
  modSrc = mods.map(m => (fs.existsSync(path.resolve(ROOT, m)) ? read(m) : '')).join('\n'),
  ids = new Set(list.map(e => e.id)),
  // two segments too: polyfork ids are 'polyfork/<id>', the kenney/quaternius ones have three
  used = [...new Set([...(scene + modSrc).matchAll(/['"`]([\w-]+(?:\/[\w\-. ]+){1,3})['"`]/g)].map(m => m[1]).filter(id => ids.has(id)))],
  usedTags = new Set(used.flatMap(id => list.find(e => e.id === id).tags)),
  handmade = [...scene.replace(/\/\/.*$/gm, '').matchAll(/E\.handmade\([^)]*?['"`]([^'"`]+)['"`]/g)].map(m => m[1].toLowerCase()),
  idents = new Map(); // word -> line where the scene builds something by that name
// "Built" means the scene declares something by that name AND makes a mesh or an empty group for it. A shot function, a
// caption regex, an import, a canvas drawing, a sound or a variable holding a loaded model is not a hand-built prop.
const BUILDS = /\bnew\s+(?:THREE\.)?(?:Mesh|InstancedMesh|Group)\b|\b(?:mesh|box|rbox|cyl|sph|cone)\s*\(|\bE\.group\s*\(/,
  LOADS = /\bE\.at\s*\(|\bawait\s|\bloadAsset\s*\(|\bmakeChar\s*\(|\bnew\s+(?:THREE\.)?\w*(?:Material|Light|Box3)\b[^;]*;\s*$/,
  src = scene.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).split('\n');
src.forEach((l, n) => {
  for (const d of l.matchAll(/\b(const|let|var|function)\s+([A-Za-z_$][\w$]*)([^;]*;?)/g)) {
    // only its own statement (or, for a function, its first lines): what comes later belongs to something else
    const body = d[1] === 'function' ? src.slice(n, n + 4).join('\n') : d[3];
    if (!BUILDS.test(body) || LOADS.test(body)) continue;
    const words = d[2]
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^a-z]+/);
    for (const w of words) if (w.length >= 3 && !idents.has(w)) idents.set(w, n + 1);
  }
});

const seen = new Set(),
  built = [],
  unused = [];
for (const ln of lines)
  for (const w of ln.text.toLowerCase().match(/[a-z]{3,}/g) || []) {
    const t = thing(w);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    if (forms(w).some(f => usedTags.has(f))) continue;
    const hits = byTag.get(t),
      at = forms(w)
        .map(f => idents.get(f))
        .find(Boolean),
      row = {word: t, shot: ln.shot, n: hits.length, top: hits.slice(0, 3).map(e => e.id), line: at, kit: searchKit(t).map(k => k.fn)};
    if (handmade.some(h => forms(w).some(f => h.includes(f)))) continue;
    if (searchKit(t).some(k => scene.includes(k.fn) || modSrc.includes(k.fn + '('))) continue; // comes from a kit factory, already harvested
    (at ? built : unused).push(row);
  }
console.log(
  `asset check: ${used.length} catalog models used, ${handmade.length} declared hand-made, ${built.length} built by hand despite the catalog`
);
for (const r of built)
  console.log(
    `- BUILT ${r.word} (shot ${r.shot}, scene.html:${r.line}): catalog has ${r.n}, e.g. ${r.top[0]}` +
      (r.kit.length ? `; kit has ${r.kit.join(', ')}` : '')
  );
if (built.length)
  console.log(
    `  each: node reelkit/find.mjs <word> --sheet and use one, or keep yours with E.handmade(obj, '<word>') and look at it (prop_preview.mjs)`
  );
if (unused.length) console.log(`- named but not shown, catalog has them: ${unused.map(r => `${r.word} (${r.n})`).join(', ')}`);
if (handmade.length)
  console.log(
    `- hand-made, look at ${story}/handmade.png (reelkit/lock.sh node reelkit/prop_preview.mjs ${path.basename(story)}): ${handmade.join(', ')}`
  );
process.exit(process.argv.includes('--strict') && built.length ? 1 : 0);
