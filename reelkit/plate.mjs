#!/usr/bin/env node
// Background plates from "Slop New York" (assets/vendor/slop-newyork, see reelkit/tools/fetch_slop_newyork.sh): stills of the real
// Manhattan street grid from a camera you place, for reelkit/sets/plate.js to put behind our characters.
//
//   reelkit/lock.sh node reelkit/plate.mjs <name> [--only a,b] [--force]
//
// Reads reels/<name>/plates.json: { "<key>": {pos: [x,y,z], look: [x,y,z], fov: 70, time: 'midday', traffic: false}, ... }
//   pos/look are metres in the Slop New York frame: x east, z south, y up, origin = 5th Ave x 42nd St.
//   Avenue x: Lexington 467.2, 3rd 621.9, 2nd 838.2.  Street z: 34th 640.5, 33rd 725.2, 35th 555.9 (js/nyc-geodata.js has the rest).
//   time: golden | midday | twilight | midnight.  traffic: false hides cars and pedestrians.
//   fov is the plate's vertical field of view: make it wider than any shot that uses it, so the shot can pan and zoom inside.
// Writes reels/<name>/plates/<key>.jpg (2160x3840) + <key>.json (the entry it was shot with; unchanged entries are skipped).
import fs from 'node:fs';
import path from 'node:path';
import {serveRoot, launch, ROOT} from './browser.mjs';

const argv = process.argv.slice(2), name = argv.find(a => !a.startsWith('--'));
if (!name) { console.error('usage: plate.mjs <name> [--only a,b] [--force]'); process.exit(2); }
const only = (argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean), force = argv.includes('--force');
const story = path.join(ROOT, 'reels', name), out = path.join(story, 'plates'), vendor = path.join(ROOT, 'assets/vendor/slop-newyork');
if (!fs.existsSync(path.join(vendor, 'index.html'))) { console.error('missing assets/vendor/slop-newyork: run reelkit/tools/fetch_slop_newyork.sh'); process.exit(2); }
const plates = JSON.parse(fs.readFileSync(path.join(story, 'plates.json'), 'utf8'));
fs.mkdirSync(out, {recursive: true});
const todo = Object.entries(plates).filter(([k, c]) => {
  if (only.length && !only.includes(k)) return false;
  const j = path.join(out, k + '.json');
  return force || !fs.existsSync(path.join(out, k + '.jpg')) || !fs.existsSync(j) || fs.readFileSync(j, 'utf8') !== JSON.stringify(c);
});
if (!todo.length) { console.log('plates: all up to date'); process.exit(0); }
const wait = ms => new Promise(r => setTimeout(r, ms));
const srv = await serveRoot({root: vendor}), browser = await launch({args: ['--enable-unsafe-webgpu']});
try {
  const p = await browser.newPage();
  await p.setViewport({width: 2160, height: 3840});
  p.on('pageerror', e => console.error('page error:', String(e.message).slice(0, 200)));
  await p.goto(srv.url('index.html'), {waitUntil: 'domcontentloaded', timeout: 60000});
  await p.waitForFunction(() => window.__slop, {timeout: 120000});
  await p.evaluate(() => { document.body.classList.add('hud-minimized'); const st = document.createElement('style');
    st.textContent = '#btn-toggle-hud{display:none!important}'; document.head.appendChild(st); window.__slop.controllerManager.setMode('person'); });
  let first = true, lastTime = null;
  for (const [k, c] of todo) {
    await p.evaluate(c => { const s = window.__slop, d = [c.pos[0] - c.look[0], c.pos[2] - c.look[2]], n = Math.hypot(d[0], d[1]) || 1;
      s.teleportTo(c.pos[0] + d[0] / n * 45, c.pos[2] + d[1] / n * 45, Math.PI);     // player 45 m behind the camera: streams the right blocks, stays out of frame
      const e = s.controllerManager.getActiveEntity(); for (const key of ['mesh', 'shadow', 'crowd']) if (e[key] && 'visible' in e[key]) e[key].visible = false;
      window.__slopNoTraffic = c.traffic === false; if (c.traffic !== false) for (const o of s.trafficRoots) o.visible = true;
      window.__slopCam = {pos: c.pos, look: c.look, fov: c.fov || 70}; }, c);
    const time = c.time || 'midday';
    if (time !== lastTime) { await p.evaluate(t => window.__slop.selectTime(t, true), time); lastTime = time; }
    await wait(first ? 12000 : 7000); first = false;      // let blocks, details and shaders stream in around the new camera
    await p.screenshot({path: path.join(out, k + '.jpg'), type: 'jpeg', quality: 92});
    fs.writeFileSync(path.join(out, k + '.json'), JSON.stringify(c));
    console.log('plate', k, '->', path.relative(ROOT, path.join(out, k + '.jpg')));
  }
} finally { await browser.close(); srv.close(); }
