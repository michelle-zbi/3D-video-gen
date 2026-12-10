#!/usr/bin/env node
// Look at every hand-built prop before it is used in a shot: each E.handmade(obj, 'label') prop of a reel, alone on grey
// in neutral light, from three sides (three-quarter | front | top), one row per prop.
//
//   reelkit/lock.sh node reelkit/prop_preview.mjs <name> [out.png]        -> reels/<name>/handmade.png
//
// Read the sheet. If a prop does not read as what its label says at this size, replace it with a catalog model
// (node reelkit/find.mjs <word> --sheet) or rebuild it; do not ship it and hope.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {serveRoot, launch, openScene, ROOT} from './browser.mjs';

const [name, outArg] = process.argv.slice(2);
if (!name) {
  console.error('usage: prop_preview.mjs <name> [out.png]');
  process.exit(2);
}
process.chdir(ROOT);
const story = `reels/${name}`,
  out = outArg || `${story}/handmade.png`,
  dir = fs.mkdtempSync(path.join(ROOT, '.props_')),
  srv = await serveRoot(),
  b = await launch();
try {
  const pg = await openScene(b, srv.url(`${story}/scene.html`));
  const labels = await pg.evaluate(() => {
    window.renderAt(0);
    const gl = document.getElementById('gl');
    for (const el of document.body.querySelectorAll('*'))
      if (el !== gl && !el.contains(gl) && el.tagName !== 'SCRIPT') el.style.visibility = 'hidden';
    const l = document.createElement('div');
    l.id = '__lab';
    l.style.cssText =
      'position:fixed;left:0;top:0;right:0;z-index:99999;background:#111;color:#fff;font:700 60px sans-serif;padding:16px 24px';
    document.body.appendChild(l);
    return window.__E.handmadeList();
  });
  if (!labels.length) {
    console.log(`no E.handmade(...) props in ${story}/scene.html`);
    process.exit(0);
  }
  const files = [];
  for (let i = 0; i < labels.length; i++)
    for (let v = 0; v < 3; v++) {
      const r = await pg.evaluate(
        (i, v) => {
          const r = window.__E.handmadeView(i, v);
          document.getElementById('__lab').textContent =
            `${r.label} · ${['three-quarter', 'front', 'top'][v]}` + (v ? '' : ` · ${r.size.join(' x ')} studs`);
          return r;
        },
        i,
        v
      );
      const f = path.join(dir, `${String(i).padStart(3, '0')}_${v}.png`);
      await pg.screenshot({path: f, optimizeForSpeed: true});
      files.push(f);
      if (!v) console.log(`${i + 1}  ${r.label}  ${r.size.join(' x ')} studs (a character is 5.9 tall)`);
    }
  const r = spawnSync('python3', ['reelkit/tools/sheet.py', out, '--width', '324', '--cols', '3', ...files], {encoding: 'utf8'});
  console.log(r.status === 0 ? `sheet: ${out} (one row per prop: three-quarter | front | top). Read it.` : 'sheet failed: ' + r.stderr);
} finally {
  await b.close();
  srv.close();
  fs.rmSync(dir, {recursive: true, force: true});
}
