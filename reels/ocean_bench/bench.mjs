// ocean_bench measuring tool (run under the Chrome lock, nothing else rendering):
//   node reels/ocean_bench/bench.mjs <scene.html> [--stills t1,t2,..] [--out dir] [--frames N] [--fps 30]
// Opens the scene in one headless Chrome (same flags as render_fast), reports page load -> window.ready,
// then renders N consecutive frames (default 30) the way render_fast does (renderAt + JPEG screenshot) and
// reports per-frame wall time, and with ?gputime the split inside renderAt: prep (sim + probe readback),
// submit (encode the passes), gpu (wait for the queue to drain). Stills are PNG screenshots at the given T.
import http from 'http'; import fs from 'fs'; import path from 'path'; import {fileURLToPath} from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2); const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
const scene = args[0]; const out = opt('--out', path.join(ROOT, 'reels/ocean_bench/shots')); const N = +opt('--frames', 30); const FPS = +opt('--fps', 30);
const stills = (opt('--stills', '') || '').split(',').filter(Boolean).map(Number);
const types = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png'};
const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, {'Content-Type': types[path.extname(p)] || 'application/octet-stream'}); r.end(d); }); });
await new Promise(res => server.listen(0, res)); const PORT = server.address().port;
const puppeteer = (await import('puppeteer-core')).default;
const tl0 = Date.now();
const browser = await puppeteer.launch({executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--hide-scrollbars', '--no-sandbox']});
const page = await browser.newPage(); await page.setViewport({width: 1080, height: 1920, deviceScaleFactor: 1});
page.on('pageerror', e => console.error('PAGE ERROR', e.message));
page.on('console', m => { if (['error', 'warn'].includes(m.type())) console.error('console.' + m.type(), m.text().slice(0, 300)); });
const sep = scene.includes('?') ? '&' : '?';
await page.goto(`http://localhost:${PORT}/${scene}${sep}gputime=1`); await page.waitForFunction('window.ready===true', {timeout: 180000});
const loadWall = Date.now() - tl0;
const info = await page.evaluate(() => ({loadMs: window.__loadMs, ocean: window.__ocean}));
console.log(JSON.stringify({launchToReadyMs: loadWall, ...info}));
fs.mkdirSync(out, {recursive: true});
for (const t of stills) { await page.evaluate(x => window.renderAt(x), t); await page.screenshot({path: `${out}/t${t}.png`}); console.log('still', `${out}/t${t}.png`); }
if (N > 0) {
  await page.evaluate(() => { window.__frames.length = 0; });
  const walls = [];
  for (let i = 0; i < N; i++) { const a = Date.now(); await page.evaluate(t => window.renderAt(t), i / FPS); await page.screenshot({type: 'jpeg', quality: 98, optimizeForSpeed: true}); walls.push(Date.now() - a); }
  const fr = await page.evaluate(() => window.__frames);
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const k = fr.slice(3);   // (first frames compile pipelines)
  console.log(JSON.stringify({frames: N, wallMedMs: med(walls.slice(3)), wallFirstMs: walls.slice(0, 3), prepMedMs: +med(k.map(f => f.prep)).toFixed(2), submitMedMs: +med(k.map(f => f.submit)).toFixed(2), gpuMedMs: +med(k.map(f => f.gpu)).toFixed(2)}));
}
await browser.close(); server.close(); process.exit(0);
