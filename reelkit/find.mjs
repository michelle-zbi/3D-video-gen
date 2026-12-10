#!/usr/bin/env node
// Find a model before building one. Searches the asset catalog (assets/catalog.json, 5,000+ CC0 models) and the kit's
// own prop/set factories (export function make*), prints ids and sizes, and can render the hits into one numbered sheet.
//
//   node reelkit/find.mjs pizza                      ids, size in studs (a character is 5.9 tall), licence
//   node reelkit/find.mjs pizza slice                every word must match (a tag, or part of the id)
//   node reelkit/find.mjs "pizza|pie|cake"           alternatives
//   reelkit/lock.sh node reelkit/find.mjs pizza --sheet [out.png] [-n 12]      + numbered picture of the first n hits
//
// Use a hit in a scene: const P = await E.A('<id>', {width: 2}); scene.add(P);     (or E.at(group, '<id>', {...}, x, y, z))
// Nothing fits? reelkit/tools/fetch_polyfork.py search "<thing>", then hand-build as a last resort (see asset_check.mjs).
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const loadCatalog = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/catalog.json'), 'utf8'));
/** 'slices' -> ['slices', 'slice']; 'cherries' -> [..., 'cherry']; so a script word finds a singular tag. */
export const forms = w => [...new Set([w, w.replace(/ies$/, 'y'), w.replace(/es$/, ''), w.replace(/s$/, '')])].filter(x => x.length > 2);
/** Like findAssets() in assets/assets.js, plus plural forms: every word is a tag or (4+ letters) part of pack/name. */
export function search(list, query) {
  const words = String(query)
    .toLowerCase()
    .split(/[^a-z0-9\-]+/)
    .filter(Boolean);
  return list.filter(e => {
    const id = e.id.toLowerCase().slice(e.id.indexOf('/') + 1); // pack/name: "pizza" must not match the source "polypizza"
    return words.every(w => forms(w).some(f => e.tags.includes(f) || (f.length >= 4 && id.includes(f))));
  });
}
/** Kit factories whose name contains the word: [{file, fn}] from reelkit/props and reelkit/sets. */
export function searchKit(query) {
  const words = String(query)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
    out = [];
  for (const dir of ['reelkit/props', 'reelkit/sets'])
    for (const f of fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(ROOT, dir, f), 'utf8');
      for (const m of src.matchAll(/(?:export (?:async )?function |^\s{2,4}(?:async )?)(make[A-Z]\w*)\s*\(/gm))
        if (words.every(w => forms(w).some(x => m[1].toLowerCase().includes(x)))) out.push({file: `${dir}/${f}`, fn: m[1]});
    }
  return out.filter((x, i, a) => a.findIndex(y => y.file === x.file && y.fn === x.fn) === i);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2),
    ni = argv.indexOf('-n'),
    n = ni >= 0 ? +argv.splice(ni, 2)[1] : 12,
    si = argv.indexOf('--sheet'),
    sheet =
      si >= 0 ? (argv[si + 1] && argv[si + 1].endsWith('.png') ? argv.splice(si, 2)[1] : (argv.splice(si, 1), 'renders/find.png')) : null,
    q = argv.join(' ');
  if (!q) {
    console.error('usage: find.mjs <words | "a|b|c"> [--sheet [out.png]] [-n 12]');
    process.exit(2);
  }
  const list = loadCatalog(),
    hits = [...new Set(q.split('|').flatMap(part => search(list, part)))],
    kit = q.split('|').flatMap(searchKit),
    f = v => (v >= 10 ? v.toFixed(0) : v.toFixed(1)),
    have = e => fs.existsSync(path.join(ROOT, 'assets', e.file));
  console.log(
    `${hits.length} catalog model${hits.length === 1 ? '' : 's'} for "${q}"` + (hits.length > n ? ` (first ${n}; -n for more)` : '')
  );
  hits
    .slice(0, n)
    .forEach((e, i) =>
      console.log(
        `${String(i + 1).padStart(2)}  ${e.id}  ${e.bbox.map(f).join('x')}  ${e.license.split(' ')[0]}${have(e) ? '' : '  (not downloaded)'}`
      )
    );
  if (kit.length) console.log(`kit factories: ${kit.map(k => `${k.fn} (${k.file})`).join(', ')}`);
  if (!hits.length && !kit.length) console.log('nothing local. Try other words, then: reelkit/tools/fetch_polyfork.py search "<thing>"');
  if (sheet && hits.length) {
    const {serveRoot, launch, openScene} = await import('./browser.mjs');
    const ids = hits.slice(0, n).map(e => (have(e) ? e.id : '')),
      dir = fs.mkdtempSync(path.join(ROOT, '.find_')),
      srv = await serveRoot(),
      b = await launch();
    try {
      const pg = await openScene(b, srv.url('reelkit/tools/asset_sheet.html?ids=' + encodeURIComponent(ids.join(','))));
      for (let i = 0; i < ids.length; i++) {
        if (!ids[i]) continue;
        await pg.evaluate(t => window.renderAt(t), i + 0.5);
        await pg.screenshot({path: path.join(dir, `${String(i).padStart(3, '0')}.png`), optimizeForSpeed: true});
      }
      fs.mkdirSync(path.dirname(path.resolve(ROOT, sheet)), {recursive: true});
      const files = fs
        .readdirSync(dir)
        .sort()
        .map(x => path.join(dir, x));
      const r = spawnSync(
        'python3',
        ['reelkit/tools/sheet.py', path.resolve(ROOT, sheet), '--width', '270', '--cols', String(Math.min(6, files.length)), ...files],
        {cwd: ROOT, encoding: 'utf8'}
      );
      console.log(
        r.status === 0 ? `sheet: ${sheet} (numbers match the list; yellow figure = a character for scale)` : 'sheet failed: ' + r.stderr
      );
    } finally {
      await b.close();
      srv.close();
      fs.rmSync(dir, {recursive: true, force: true});
    }
  }
}
