// reelkit/real/export.mjs — step 1 of the realistic renderer: play a reel in headless Chrome without drawing it, and write what is
// in every frame to a folder Blender can read.
//   node reelkit/real/export.mjs <scene.html> <outDir> [--fps 30] [--start s] [--end s] [--at t1,t2,...]
// Writes geo/ tex/ mat/ (each thing once), frames/<n>.json, overlay/<n>.png (captions + 2D overlay, transparent) and job.json.
import fs from 'node:fs';
import path from 'node:path';
import {serveRoot, launch, openScene} from '../browser.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf('--' + k);
  return i < 0 ? d : argv[i + 1];
};
const [scene, out] = argv;
if (!scene || !out || out.startsWith('--')) {
  console.error('usage: export.mjs <scene.html> <outDir> [--fps 30] [--start s] [--end s] [--at t1,t2]');
  process.exit(1);
}
fs.rmSync(out, {recursive: true, force: true});
for (const d of ['geo', 'tex', 'mat', 'frames', 'overlay']) fs.mkdirSync(path.join(out, d), {recursive: true});

const srv = await serveRoot(),
  browser = await launch();
try {
  const page = await openScene(browser, srv.url(scene));
  page.on('console', m => m.type() === 'error' && console.error('page:', m.text()));
  await page.exposeFunction('__save', (name, b64) => fs.writeFileSync(path.join(out, name), Buffer.from(b64, 'base64')));
  await page.evaluate(async () => {
    const {makeExtractor} = await import('/reelkit/real/extract.js');
    const E = window.__E;
    window.__X = makeExtractor(E, window.__save);
    E.composer.render = () => {}; // Cycles draws the 3D part
    const st = document.createElement('style'); // vignette and grain are redone in finish.py, on top of the Cycles picture
    st.textContent = 'html,body{background:transparent!important} #gl,#grain,#vig{visibility:hidden!important}';
    document.head.appendChild(st);
  });
  const fps = +opt('fps', 30),
    total = await page.evaluate(() => window.TOTAL),
    a = +opt('start', 0),
    b = Math.min(+opt('end', total), total);
  const times = opt('at') ? opt('at').split(',').map(Number) : Array.from({length: Math.round((b - a) * fps)}, (_, i) => a + i / fps);
  for (const [i, T] of times.entries()) {
    const fr = await page.evaluate(async t => {
      await window.renderAt(t);
      return JSON.stringify(await window.__X.frame(t));
    }, T);
    const n = String(i).padStart(5, '0');
    fs.writeFileSync(path.join(out, 'frames', n + '.json'), fr);
    await page.screenshot({path: path.join(out, 'overlay', n + '.png'), omitBackground: true, optimizeForSpeed: true});
  }
  const skipped = await page.evaluate(() => [...window.__X.skipped]);
  fs.writeFileSync(path.join(out, 'job.json'), JSON.stringify({scene, fps, times, skipped}));
  console.log(`exported ${times.length} frames to ${out}` + (skipped.length ? ` (not carried over: ${skipped.join(', ')})` : ''));
} finally {
  await browser.close();
  srv.close();
}
