// Determinism check: every frame must be a pure function of T (render_fast renders out of order across workers).
// For each T it renders T in three histories and compares the pixels (WebGL canvas + full page screenshot):
//   A: fresh page, renderAt(T) first      B: same page after renderAt(T + 1.7), renderAt(T - .9), renderAt(T + .03)
//   C: second fresh page that first rendered every other T in reverse order
// Usage (under the Chrome lock): node reelkit/tools/det_test.mjs <scene.html> T1 T2 ...      exit 0 = all identical
import crypto from 'crypto';
import {serveRoot, launch, openScene} from '../browser.mjs';
const [scene, ...ts] = process.argv.slice(2);
const TS = ts.map(Number);
if (!scene || !TS.length) {
  console.error('usage: det_test.mjs <scene.html> T1 T2 ...');
  process.exit(1);
}
const srv = await serveRoot();
const browser = await launch();
const open = () => openScene(browser, srv.url(scene), {timeout: 60000});
const md5 = b => crypto.createHash('md5').update(b).digest('hex').slice(0, 12);
async function grab(pg, T) {
  await pg.evaluate(t => window.renderAt(t), T);
  const gl = await pg.evaluate(() => document.getElementById('gl').toDataURL('image/png'));
  return {gl: md5(gl), page: md5(await pg.screenshot({type: 'png'}))};
}
const A = await open(),
  C = await open();
for (const T of [...TS].reverse()) await grab(C, T + 0.5); // C: a different history
let bad = 0;
for (const T of TS) {
  const a = await grab(A, T);
  for (const t of [T + 1.7, Math.max(0, T - 0.9), T + 0.03]) await grab(A, t);
  const b = await grab(A, T),
    c = await grab(C, T);
  const ok = a.gl === b.gl && a.gl === c.gl && a.page === b.page && a.page === c.page;
  if (!ok) bad++;
  console.log(`T=${T}\t${ok ? 'IDENTICAL' : 'DIFFERENT'}\tgl ${a.gl} ${b.gl} ${c.gl}\tpage ${a.page} ${b.page} ${c.page}`);
}
await browser.close();
srv.close();
console.log(bad ? `${bad}/${TS.length} frames differ` : `all ${TS.length} frames identical across histories`);
process.exit(bad ? 2 : 0);
