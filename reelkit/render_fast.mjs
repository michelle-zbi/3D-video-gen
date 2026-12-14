// Fast deterministic renderer for reel scenes (pages exposing window.ready + window.renderAt(t)).
// Usage: node reelkit/render_fast.mjs <scene.html> <seconds> <out.mp4> [--workers 4] [--draft] [--fps 30] [--start s] [--end s]
//                                      [--enc vt|x264] [--vq 75] [--cache <story_dir>] [--shots a,b] [--cache-dir d] [--dry] [--hashes f.json]
//   --start/--end : render only the time range [start, end) (end defaults to <seconds>); the output starts at t=0. Disables the cache.
//   <scene.html> may carry a query string, e.g. reels/steal/hooks.html?hook=b (scenes read it via location.search).
//   --draft : half resolution, 15 fps (for review passes)
//   --4k    : 2160x3840 (deviceScaleFactor 2; scenes must call renderer.setPixelRatio(devicePixelRatio)). Encodes with libx264.
//   --enc   : vt (default on macOS) = h264_videotoolbox -q:v 75 (hardware; 3x faster than libx264 medium here, SSIM/PSNR vs the captured
//             frames >= libx264 crf 14, see reelkit/docs/RENDER_PERF.md). x264 = the old libx264 crf 14 medium path (--x264 = same; the default off macOS).
//   --vq N  : VideoToolbox quality (1-100, default 75 final / 50 draft). Higher keeps more film grain, files grow fast (85 = 2x size).
//   --cache <story_dir> : per-shot render cache. Splits the frames at the cuts in <story>/timing.json, keeps one segment per shot
//             in <story>/.render_cache/<scene>-<final|draft|4k>-<enc>/<idx>_<shot>-<hash>.mp4 (stale ones pruned), re-renders only shots whose key changed, then stream-copies the
//             segments into <out>. Key = shared code (scene.html minus the shot functions + every local module it imports)
//             + the shot's own function source (+ shots it calls via shots.x) + its timing/frame range + caption words near it
//             + render options. A change outside the shots object re-renders everything; a change inside one shot only that shot.
//             Asset files (.glb/.png/fetched data; not JS, HTML, audio, timing.json or voice.json) are tracked apart from the key:
//             every file the server hands out is recorded with its size and mtime in <cache dir>/assets.json after a render.
//             When one has changed, the shots whose code names it (its file name without extension) re-render, or every
//             shot if none does. A cache with no assets.json yet starts tracking at its next render.
//   --shots a,b : force these shots to re-render (with --cache).   --dry : print the cache plan and exit (no Chrome).
//   --hashes f.json : write md5 of every captured frame ({frame: md5}) for determinism checks.
// Failure handling: an uncaught page error after the scene is ready (or renderAt throwing, a 90 s frame timeout, ffmpeg dying)
// stops ALL workers and exits non-zero (--allow-page-errors only logs page errors). Ctrl+C / SIGTERM closes every Chrome and
// ffmpeg and removes the temp dir; the cache keeps only complete segments.
// Parallel: N headless Chrome instances pull frame chunks from a shared queue; each chunk streams JPEG frames straight into its own
// ffmpeg (no PNGs on disk); segments are concatenated losslessly (-c copy) at the end.
import {serveRoot, launch, openScene, pickWorkers} from './browser.mjs';
import {cutTimes} from './timing.mjs';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import {spawn, execFileSync} from 'child_process';
import {fileURLToPath} from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(k);
  return i < 0 ? d : args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true;
};
const [scene, secs, out] = args;
if (!scene || !secs || !out) {
  console.error(
    'usage: render_fast.mjs <scene.html> <seconds> <out.mp4> [--workers N] [--draft] [--fps N] [--enc vt|x264] [--cache <story_dir>] [--shots a,b]'
  );
  process.exit(1);
}
const draft = !!opt('--draft', false);
const FPS = +opt('--fps', draft ? 15 : 30);
// workers: --workers N or WORKERS=N, else picked for this machine (4 is the sweet spot on a 16 GB M1 Pro; 5-6 are slower, GPU contention)
const WANT = +opt('--workers', process.env.WORKERS || 0);
const AUTO = WANT >= 1 ? null : await pickWorkers(4);
const W = AUTO ? AUTO.n : Math.max(1, WANT);
if (AUTO?.software)
  console.error(
    `render_fast: no GPU for Chrome on this machine (WebGL renderer: ${AUTO.renderer || 'none'}), rendering in software with 1 worker.\n` +
      `  This is slow (about 2 min per 7 s of final 1080p on 4 cores). Use --draft, or render on a machine with a GPU.`
  );
else if (AUTO && AUTO.n < 4)
  console.error(`render_fast: ${AUTO.n} worker(s) for ${AUTO.gb.toFixed(0)} GB RAM / ${os.cpus().length} cores (override: WORKERS=N)`);
const K4 = !!opt('--4k', false);
const DSF = draft ? 0.5 : K4 ? 2 : 1;
const ENC = opt('--x264', false) ? 'x264' : opt('--enc', K4 || process.platform !== 'darwin' ? 'x264' : 'vt'); // VideoToolbox is macOS-only
const VQ = String(opt('--vq', draft ? 50 : 75));
const JQ = draft ? 80 : K4 ? 95 : 98;
const ENC_ARGS =
  ENC === 'vt'
    ? ['-c:v', 'h264_videotoolbox', '-q:v', VQ, '-pix_fmt', 'yuv420p', ...(K4 ? ['-profile:v', 'high'] : [])]
    : [
        '-c:v',
        'libx264',
        '-crf',
        draft ? '26' : K4 ? '16' : '14',
        '-preset',
        draft ? 'veryfast' : 'medium',
        '-pix_fmt',
        'yuv420p',
        ...(K4 ? ['-profile:v', 'high', '-level', '5.2'] : [])
      ];
const ranged = args.includes('--start') || args.includes('--end');
const S0 = Math.round(+opt('--start', 0) * FPS);
const N = Math.ceil(+opt('--end', secs) * FPS) - S0;
if (!(N > 0)) {
  console.error('empty frame range (check --start/--end)');
  process.exit(1);
}
const sha = (...p) => {
  const h = crypto.createHash('sha256');
  for (const x of p) h.update(typeof x === 'string' ? x : JSON.stringify(x)).update('\0');
  return h.digest('hex');
};
const t0 = Date.now();
const OUT = path.resolve(out);

// ---------- per-shot cache plan
// Shot i covers the frames f with cut_i <= f/FPS < cut_{i+1}, the same rule engine.shotAt() uses (reelkit/timing.mjs).
function shotRanges(timing) {
  const cuts = cutTimes(timing.lines);
  const first = c => {
    let f = Math.max(0, Math.ceil(c * FPS) - 1);
    while (f / FPS < c) f++;
    return f;
  };
  return timing.lines.map((l, i) => ({
    i,
    shot: l.shot,
    a: i === 0 ? 0 : Math.min(N, first(cuts[i])),
    b: i + 1 < cuts.length ? Math.min(N, first(cuts[i + 1])) : N
  }));
}
// tiny JS scanner: finds `shots = {...}` (or `.run({...})`) and the source span of each top-level property
function extractShots(src) {
  const ms = [...src.matchAll(/\b(?:const|let|var)\s+shots\s*=\s*\{|Object\.assign\(\s*shots\s*,\s*\{/g)];
  if (!ms.length) {
    const m = /\.run\(\s*\{/.exec(src);
    if (m) ms.push(m);
  }
  if (!ms.length) return null;
  const all = {};
  for (const m of ms) {
    const o = scanObj(src, m.index + m[0].length);
    if (!o) return null;
    Object.assign(all, o);
  }
  return all;
}
function scanObj(src, p) {
  let depth = 1,
    last = '{',
    word = '';
  const props = [];
  let ps = null;
  const RX_PREV = '(,=:[!&|?{};+-*%<>~^';
  const RX_WORDS = new Set(['return', 'typeof', 'case', 'in', 'of', 'void', 'delete', 'new', 'throw', 'yield', 'await', 'else', 'do']);
  const startProp = () => {
    ps = null;
  };
  const skipStr = q => {
    p++;
    while (p < src.length && src[p] !== q) {
      if (src[p] === '\\') p++;
      p++;
    }
    p++;
  };
  function skipTpl() {
    p++;
    while (p < src.length && src[p] !== '`') {
      if (src[p] === '\\') {
        p += 2;
        continue;
      }
      if (src[p] === '$' && src[p + 1] === '{') {
        p += 2;
        let d = 1;
        while (p < src.length && d > 0) {
          const c = src[p];
          if (c === "'" || c === '"') {
            skipStr(c);
            continue;
          }
          if (c === '`') {
            skipTpl();
            continue;
          }
          if (c === '{') d++;
          if (c === '}') d--;
          p++;
        }
        continue;
      }
      p++;
    }
    p++;
  }
  while (p < src.length) {
    const c = src[p],
      n = src[p + 1];
    if (/\s/.test(c)) {
      p++;
      continue;
    }
    if (c === '/' && n === '/') {
      while (p < src.length && src[p] !== '\n') p++;
      continue;
    }
    if (c === '/' && n === '*') {
      p = src.indexOf('*/', p + 2) + 2;
      if (p < 2) return null;
      continue;
    }
    if (depth === 1 && ps === null && c !== ',' && c !== '}') ps = p;
    if (c === "'" || c === '"') {
      skipStr(c);
      last = 'a';
      word = '';
      continue;
    }
    if (c === '`') {
      skipTpl();
      last = 'a';
      word = '';
      continue;
    }
    if (c === '/' && (RX_PREV.includes(last) || RX_WORDS.has(word))) {
      p++;
      let cls = false;
      while (p < src.length) {
        const d = src[p];
        if (d === '\\') {
          p += 2;
          continue;
        }
        if (d === '[') {
          cls = true;
        } else if (d === ']') {
          cls = false;
        } else if (d === '/' && !cls) break;
        else if (d === '\n') return null;
        p++;
      }
      p++;
      while (/[a-z]/i.test(src[p] || '')) p++;
      last = 'a';
      word = '';
      continue;
    }
    if (/[\w$]/.test(c)) {
      let q = p;
      while (q < src.length && /[\w$]/.test(src[q])) q++;
      word = src.slice(p, q);
      last = 'a';
      p = q;
      continue;
    }
    if ('{(['.includes(c)) depth++;
    else if ('})]'.includes(c)) {
      depth--;
      if (depth === 0) {
        if (ps !== null) props.push([ps, p]);
        break;
      }
    } else if (c === ',' && depth === 1) {
      if (ps !== null) props.push([ps, p]);
      startProp();
      last = c;
      word = '';
      p++;
      continue;
    }
    last = c;
    word = '';
    p++;
  }
  if (depth !== 0) return null;
  const out = {};
  for (const [a, b] of props) {
    const t = src.slice(a, b).replace(/\s+$/, '');
    const nm = /^(?:async\s+)?(?:\*\s*)?(?:([A-Za-z_$][\w$]*)|'([^']*)'|"([^"]*)")\s*[(:]/.exec(t);
    if (nm) out[nm[1] ?? nm[2] ?? nm[3]] = {a, b: a + t.length, src: t};
  }
  return out;
}
// local JS modules imported (transitively) by a file
function moduleFiles(entry) {
  const seen = new Map();
  const stack = [entry];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f) || !fs.existsSync(f)) continue;
    const s = fs.readFileSync(f, 'utf8');
    seen.set(f, s);
    for (const m of s.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"]+)\1/g)) {
      const u = m[2].split('?')[0];
      let r = null;
      if (u.startsWith('/')) r = path.join(ROOT, u);
      else if (u.startsWith('./') || u.startsWith('../')) r = path.resolve(path.dirname(f), u);
      if (r && !r.includes(`${path.sep}node_modules${path.sep}`) && /\.(m?js)$/.test(r)) stack.push(r);
    }
  }
  seen.delete(entry);
  return [...seen.keys()].sort().map(f => [path.relative(ROOT, f), seen.get(f)]);
}
function cachePlan(story) {
  const tj = path.join(ROOT, story, 'timing.json');
  if (!fs.existsSync(tj)) {
    console.log(`cache: no ${tj}, rendering without cache`);
    return null;
  }
  const timing = JSON.parse(fs.readFileSync(tj, 'utf8'));
  const vj = path.join(ROOT, story, 'voice.json');
  const words = fs.existsSync(vj)
    ? JSON.parse(fs.readFileSync(vj, 'utf8'))
        .segments.flatMap(s => s.words)
        .map(w => [w.word, w.start, w.end])
    : [];
  const sceneFile = path.join(ROOT, scene.split('?')[0]);
  const html = fs.readFileSync(sceneFile, 'utf8');
  const SH = extractShots(html);
  if (!SH) console.log('cache: could not find the shots object in the scene; every shot keyed on the whole file');
  let shared = html;
  if (SH)
    for (const [nm, s] of Object.entries(SH).sort((x, y) => y[1].a - x[1].a))
      shared = shared.slice(0, s.a) + `<<shot ${nm}>>` + shared.slice(s.b);
  const names = [...new Set(timing.lines.map(l => l.shot))];
  const quoted = (txt, n) => txt.includes(`'${n}'`) || txt.includes(`"${n}"`) || txt.includes('`' + n + '`');
  const lineOf = n => timing.lines.filter(l => l.shot === n).map(l => [l.start, l.end, l.text]);
  const sharedKey = sha(
    'render_fast cache v1',
    scene,
    shared,
    moduleFiles(sceneFile),
    names.filter(n => quoted(shared, n)).map(n => [n, lineOf(n)]),
    {W: 1080, H: 1920, DSF, FPS, ENC_ARGS, JQ},
    timing.lines.length
  );
  const shotSrc = n => {
    if (!SH || !SH[n]) return html;
    const seen = new Set([n]),
      q = [n];
    while (q.length) {
      const s = SH[q.pop()];
      if (!s) continue;
      for (const m of s.src.matchAll(/\bshots(?:\.([A-Za-z_$][\w$]*)|\[\s*['"]([^'"]+)['"]\s*\])/g)) {
        const r = m[1] ?? m[2];
        if (!seen.has(r)) {
          seen.add(r);
          q.push(r);
        }
      }
    }
    return [...seen]
      .sort()
      .map(k => (SH[k] ? SH[k].src : `<<missing ${k}>>`))
      .join('\n');
  };
  const R = shotRanges(timing);
  return R.filter(r => r.b > r.a).map(r => {
    const l = timing.lines[r.i],
      nx = timing.lines[r.i + 1],
      src = shotSrc(r.shot),
      T0 = r.a / FPS - 1,
      T1 = r.b / FPS + 1;
    const key = sha(
      sharedKey,
      r.i,
      r.shot,
      src,
      [r.a, r.b],
      [l.start, l.end, l.text],
      nx ? nx.start : timing.total,
      names.filter(n => n !== r.shot && quoted(src, n)).map(n => [n, lineOf(n)]),
      words.filter(w => w[2] >= T0 && w[1] <= T1),
      timing.lines.filter(x => x.end >= T0 && x.start <= T1).map(x => [x.start, x.end, x.text])
    ).slice(0, 12);
    return {...r, key, src, file: `${String(r.i).padStart(2, '0')}_${r.shot.replace(/[^\w.-]/g, '_')}-${key}.mp4`};
  });
}

// ---------- decide what to render
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'));
const story = opt('--cache', false);
let plan = null,
  cdir = null;
if (story && ranged) console.log('cache: off for --start/--end renders');
else if (story) {
  plan = cachePlan(story);
  cdir = path.resolve(
    opt(
      '--cache-dir',
      path.join(
        ROOT,
        story,
        '.render_cache',
        `${scene
          .split('/')
          .pop()
          .replace(/[^\w.=-]+/g, '_')}-${draft ? 'draft' : K4 ? '4k' : 'final'}-${ENC}`
      )
    )
  );
}
const force = new Set(String(opt('--shots', '')).split(',').filter(Boolean));
// asset files the cached shots were rendered with (see the header): which have changed since, and which shots that hits
const SERVED = new Set();
const MANIFEST = plan ? path.join(cdir, 'assets.json') : null;
const assetRel = p => path.relative(ROOT, p);
const isAsset = rel =>
  !/\.(m?js|html?|wav|mp3|m4a|aac|ogg)$/i.test(rel) &&
  !(story && path.dirname(rel) === path.normalize(story) && /^(timing|voice)\.json$/.test(path.basename(rel)));
const stamp = rel => {
  try {
    const st = fs.statSync(path.join(ROOT, rel));
    return `${st.size}-${Math.round(st.mtimeMs)}`;
  } catch {
    return 'missing';
  }
};
let assetsOld = null;
try {
  assetsOld = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).files;
} catch {}
const assetsChanged = assetsOld ? Object.keys(assetsOld).filter(f => stamp(f) !== assetsOld[f]) : [];
const assetHit = new Set();
if (plan && assetsChanged.length) {
  for (const f of assetsChanged) {
    const base = path.basename(f).replace(/\.[^.]+$/, '');
    const hit = plan.filter(s => s.src.includes(base));
    for (const s of hit.length ? hit : plan) assetHit.add(s.shot);
  }
  console.log(
    `cache: ${assetsChanged.length} asset file(s) changed since the cached shots were rendered (${assetsChanged.slice(0, 4).join(', ')}${assetsChanged.length > 4 ? ', …' : ''}); re-rendering ${assetHit.size === new Set(plan.map(s => s.shot)).size ? 'every shot' : [...assetHit].join(' ')}`
  );
} else if (plan && !assetsOld) console.log('cache: asset files not tracked yet for this cache; tracking starts at its next render');
let units = [],
  finals = []; // units: {a,b,seg} frame chunks to render; finals: ordered files to concat into OUT
if (plan) {
  const todo = plan.filter(s => force.has(s.shot) || assetHit.has(s.shot) || !fs.existsSync(path.join(cdir, s.file)));
  const nT = todo.reduce((x, s) => x + s.b - s.a, 0),
    CH = Math.max(15, Math.ceil(nT / (W * 3)));
  for (const s of todo) {
    s.parts = [];
    const k = Math.ceil((s.b - s.a) / CH);
    for (let j = 0; j < k; j++) {
      const a = s.a + Math.floor(((s.b - s.a) * j) / k),
        b = s.a + Math.floor(((s.b - s.a) * (j + 1)) / k);
      const u = {a, b, seg: path.join(tmp, `${s.file}.${j}.mp4`)};
      s.parts.push(u.seg);
      units.push(u);
    }
  }
  finals = plan.map(s => path.join(cdir, s.file));
  const unknown = [...force].filter(n => !plan.some(s => s.shot === n));
  if (unknown.length) console.log(`cache: --shots names not in timing.json: ${unknown.join(',')}`);
  console.log(
    `cache ${path.relative(ROOT, cdir)}: ${plan.length - todo.length}/${plan.length} shots reused, rendering ${todo.length} (${nT} frames)${todo.length && todo.length <= 12 ? ': ' + todo.map(s => s.shot).join(' ') : ''}`
  );
  if (opt('--dry', false)) {
    for (const s of plan)
      console.log(
        `  ${String(s.i).padStart(2)} ${s.shot.padEnd(14)} ${String(s.a).padStart(5)}-${String(s.b).padEnd(5)} ${s.key} ${todo.includes(s) ? 'RENDER' : 'cached'}`
      );
    fs.rmSync(tmp, {recursive: true, force: true});
    process.exit(0);
  }
  fs.mkdirSync(cdir, {recursive: true});
  var todoShots = todo;
} else {
  const k = W;
  for (let j = 0; j < k; j++) {
    const a = Math.floor((N * j) / k),
      b = Math.floor((N * (j + 1)) / k);
    if (b > a) units.push({a, b, seg: path.join(tmp, `seg${j}.mp4`)});
  }
  finals = units.map(u => u.seg);
}

// ---------- render
const SRV = await serveRoot({onServe: p => SERVED.add(assetRel(p))}); // reelkit/browser.mjs: the shared repo-root server
const total = units.reduce((x, u) => x + u.b - u.a, 0);
let done = 0;
const hashes = {};
const HASH = opt('--hashes', false);
const queue = [...units].sort((x, y) => y.b - y.a - (x.b - x.a));
// ---------- failure + cleanup: the first error aborts every worker; signals tear everything down
const BROWSERS = new Set(),
  FFS = new Set();
let ABORT = null;
const ALLOW_PE = !!opt('--allow-page-errors', false);
const abort = e => {
  if (!ABORT) ABORT = e;
  queue.length = 0;
};
const check = () => {
  if (ABORT) throw ABORT;
};
function teardown(code, msg) {
  if (msg) console.error(msg);
  for (const f of FFS)
    try {
      f.kill('SIGKILL');
    } catch {}
  for (const b of BROWSERS)
    try {
      b.process()?.kill('SIGKILL');
    } catch {}
  try {
    fs.rmSync(tmp, {recursive: true, force: true});
  } catch {}
  process.exit(code);
}
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => teardown(130, `\nrender_fast: ${sig}, stopped Chrome + ffmpeg, removed temp files`));
async function worker(w) {
  if (!queue.length) return;
  const browser = await launch({args: ['--no-sandbox']});
  BROWSERS.add(browser);
  try {
    const page = await openScene(browser, SRV.url(scene), {
      dsf: DSF,
      timeout: 60000,
      onPageError: (e, ready) => {
        if (ready && !ALLOW_PE) abort(new Error(`worker ${w}: page error while rendering: ${e.message} (--allow-page-errors to only log)`));
        else console.error('PAGE ERROR', e.message);
      }
    }).catch(e => {
      throw new Error(`worker ${w}: ${e.message}`);
    });
    check();
    const guard = (pr, what, i) =>
      Promise.race([
        pr,
        new Promise((_, rej) =>
          setTimeout(
            () =>
              rej(
                new Error(
                  `worker ${w}: ${what} timed out at frame ${i} (Chrome is too slow here: close other headless Chrome renders, or try WORKERS=1 and --draft)`
                )
              ),
            90000
          )
        )
      ]);
    for (let u; (u = queue.shift());) {
      const ff = spawn(
        'ffmpeg',
        ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', ...ENC_ARGS, u.seg],
        {stdio: ['pipe', 'inherit', 'inherit']}
      );
      FFS.add(ff);
      const closed = new Promise(r =>
        ff.on('close', c => {
          FFS.delete(ff);
          r(c);
        })
      );
      ff.stdin.on('error', e =>
        abort(new Error(`worker ${w}: ffmpeg stopped accepting frames (${e.code || e.message}) on frames ${u.a}-${u.b}`))
      );
      for (let i = u.a; i < u.b; i++) {
        check();
        await guard(
          page.evaluate(t => window.renderAt(t), (S0 + i) / FPS),
          'renderAt',
          S0 + i
        );
        const buf = await guard(page.screenshot({type: 'jpeg', quality: JQ, optimizeForSpeed: true}), 'screenshot', S0 + i);
        if (HASH) hashes[S0 + i] = crypto.createHash('md5').update(buf).digest('hex');
        if (!ff.stdin.write(buf)) await Promise.race([new Promise(r => ff.stdin.once('drain', r)), closed]);
        if (++done % 60 === 0) process.stdout.write(`frame ${done}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s\n`);
      }
      ff.stdin.end();
      if ((await closed) !== 0) throw ABORT || new Error(`ffmpeg failed on frames ${u.a}-${u.b}`);
    }
  } catch (e) {
    abort(e);
    throw e;
  } finally {
    BROWSERS.delete(browser);
    await browser.close().catch(() => {});
  }
}
const concat = (files, dst, faststart) => {
  const l = path.join(tmp, `list${Math.random().toString(36).slice(2)}.txt`);
  fs.writeFileSync(l, files.map(s => `file '${s.replace(/'/g, "'\\''")}'`).join('\n'));
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    l,
    '-c',
    'copy',
    ...(faststart ? ['-movflags', '+faststart'] : []),
    dst
  ]);
};
try {
  if (units.length) await Promise.all([...Array(Math.min(W, units.length)).keys()].map(worker));
} catch (e) {
  teardown(2, 'RENDER FAILED: ' + (ABORT || e).message);
}
try {
  if (plan) {
    for (const s of todoShots) {
      const dst = path.join(cdir, s.file),
        part = dst + '.part.mp4';
      concat(s.parts, part, false);
      fs.renameSync(part, dst);
    }
    const keep = new Set(plan.map(s => s.file));
    let freed = 0;
    for (const f of fs.readdirSync(cdir))
      if (!keep.has(f) && /\.mp4$/.test(f)) {
        freed += fs.statSync(path.join(cdir, f)).size;
        fs.rmSync(path.join(cdir, f));
      }
    if (freed) console.log(`cache: pruned ${(freed / 1e6).toFixed(0)} MB of stale segments`);
    if (todoShots.length) {
      // every shot that used a changed asset was just re-rendered, so the manifest now holds the current stamps
      const files = {...(assetsOld || {})};
      for (const f of [...assetsChanged, ...SERVED].filter(isAsset)) {
        const st = stamp(f);
        if (st === 'missing') delete files[f];
        else files[f] = st;
      }
      fs.writeFileSync(MANIFEST, JSON.stringify({note: 'asset files served during renders: size-mtime (render_fast.mjs)', files}, null, 1));
    }
  }
  concat(finals, OUT, true);
} catch (e) {
  teardown(
    3,
    'RENDER FAILED while assembling the output: ' +
      e.message +
      (plan ? ' (cache segments that finished are kept; .part files are incomplete)' : '')
  );
}
if (HASH) fs.writeFileSync(HASH, JSON.stringify(hashes));
fs.rmSync(tmp, {recursive: true, force: true});
SRV.close();
console.log(
  `wrote ${out}  (${N} frames, ${total} rendered, ${W} workers, ${draft ? 'draft' : 'final'}, ${ENC}${ENC === 'vt' ? ' q' + VQ : ''}, ${((Date.now() - t0) / 1000).toFixed(0)}s)`
);
process.exit(0); // lingering keep-alive sockets can keep node alive and hold the chrome lock
