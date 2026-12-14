// reelkit/browser.mjs — the one static server + headless Chrome launcher every reelkit tool uses
// (render_fast.mjs, stills.js, det_test.mjs, serve.mjs). Scenes import root-absolute paths, so we always serve the repo root.
//
//   import {serveRoot, launch, openScene, ROOT} from './browser.mjs';
//   const srv = await serveRoot();                         // {port, url(path), close()}; GET only, never outside ROOT
//   const browser = await launch();                        // CHROME_PATH env overrides the Chrome binary
//   const page = await openScene(browser, srv.url(scene), {dsf: 1, onPageError: (e, ready) => ...});   // waits for window.ready
//
// The request handler (staticHandler) is also used by serve.mjs, which adds live reload and the notes endpoint on top.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
  '.ktx2': 'image/ktx2',
  '.txt': 'text/plain',
  '.cube': 'text/plain',
  '.spz': 'application/octet-stream',
  '.ply': 'application/octet-stream',
  '.splat': 'application/octet-stream',
  '.wasm': 'application/wasm'
};

const CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
];
export const CHROME = process.env.CHROME_PATH || CHROME_CANDIDATES.find(p => fs.existsSync(p)) || CHROME_CANDIDATES[0];

/** Static file handler for the repo root: Range requests (audio seeking), no-store caching, refuses paths outside ROOT. */
export function staticHandler(req, res, root = ROOT, onServe = null) {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(root, url.endsWith('/') ? url + 'index.html' : url);
  if (!p.startsWith(root + path.sep) && p !== root) {
    res.writeHead(403);
    return res.end();
  }
  fs.stat(p, (e, st) => {
    if (e || !st.isFile()) {
      res.writeHead(404);
      return res.end('not found: ' + url);
    }
    if (onServe) onServe(p);
    const head = {
      'Content-Type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    };
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (m) {
      const start = m[1] ? +m[1] : st.size - +m[2],
        end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      res.writeHead(206, {...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1});
      fs.createReadStream(p, {start, end}).pipe(res);
    } else {
      res.writeHead(200, {...head, 'Content-Length': st.size});
      fs.createReadStream(p).pipe(res);
    }
  });
}

/** Serve the repo root on a free port (or `port`). onServe(absPath) sees every file served (render_fast's asset manifest). */
export async function serveRoot({port = 0, root = ROOT, onServe = null} = {}) {
  const server = http.createServer((q, r) => staticHandler(q, r, root, onServe));
  await new Promise(res => server.listen(port, res));
  const P = server.address().port;
  return {server, port: P, url: p => `http://localhost:${P}/${String(p).replace(/^\//, '')}`, close: () => server.close()};
}

/** Headless Chrome with the GPU path our renders were tuned on (ANGLE on Metal on macOS). */
export async function launch({args = []} = {}) {
  const puppeteer = (await import('puppeteer-core')).default;
  const gpu = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
  // CHROME_ARGS: extra flags, space-separated (e.g. CHROME_ARGS=--no-sandbox when running as root in a container)
  const extra = (process.env.CHROME_ARGS || '').split(/\s+/).filter(Boolean);
  return puppeteer.launch({executablePath: CHROME, headless: 'new', args: [...gpu, '--hide-scrollbars', ...extra, ...args]});
}

/** New 1080x1920 page on `url`, resolved once the scene sets window.ready. onPageError(err, ready) sees every page error. */
export async function openScene(browser, url, {dsf = 1, timeout = 120000, onPageError} = {}) {
  const page = await browser.newPage();
  await page.setViewport({width: 1080, height: 1920, deviceScaleFactor: dsf});
  let ready = false;
  page.on('pageerror', e => (onPageError ? onPageError(e, ready) : console.error('PAGE ERROR', e.message)));
  const loadMissing = new Set(); // 404s before ready (a missing module or asset is the usual cause of a hang)
  const on404 = r => {
    if (r.status() === 404 && !/favicon\.ico$/.test(r.url())) loadMissing.add(r.url().replace(/^http:\/\/localhost:\d+/, ''));
  };
  page.on('response', on404);
  await page.goto(url);
  try {
    await page.waitForFunction('window.ready===true', {timeout});
  } catch {
    const miss = [...loadMissing];
    throw new Error(
      `${url.replace(/^http:\/\/localhost:\d+\//, '')} never set window.ready within ${timeout / 1000} s` +
        (miss.length
          ? `; missing files (404): ${miss.slice(0, 8).join(', ')}${miss.length > 8 ? ' …' : ''}` +
            (miss.some(m => m.startsWith('/assets/')) ? ' (run reelkit/tools/fetch_assets.sh)' : '')
          : ' (open it in reelkit/player.html to see the error)')
    );
  }
  page.off('response', on404);
  ready = true;
  page.ready = true;
  return page;
}

/** What WebGL runs on in headless Chrome here: {renderer, software}. software = no usable GPU (SwiftShader/llvmpipe). */
export async function gpuInfo() {
  const browser = await launch({args: ['--no-sandbox']});
  try {
    const page = await browser.newPage();
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
      if (!gl) return '';
      const x = gl.getExtension('WEBGL_debug_renderer_info');
      return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    });
    return {renderer, software: !renderer || /swiftshader|llvmpipe|software|basic render/i.test(renderer)};
  } finally {
    await browser.close();
  }
}

/** How many Chrome render workers this machine can take. 4 on a 16 GB Apple Silicon Mac (the measured sweet spot),
 *  fewer with less RAM or fewer cores, 1 when Chrome renders in software (it already uses every core). */
export async function pickWorkers(max = 4) {
  const os = await import('os');
  const gb = os.totalmem() / 2 ** 30;
  const info = await gpuInfo().catch(() => ({renderer: 'unknown', software: false}));
  const n = info.software ? 1 : Math.max(1, Math.min(max, Math.floor(gb / 4), Math.floor(os.cpus().length / 2)));
  return {n, gb, ...info};
}
