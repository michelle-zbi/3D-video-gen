// Dev server for the player: static files from the repo root + live reload.
//   node reelkit/serve.mjs [port]            (default 8002)
//   open http://localhost:8002/reelkit/player.html?scene=/reels/foodcoma/scene.html
//   open http://localhost:8002/reelkit/player.html?set=bedroom&call=night&look=night
// Supports HTTP Range (needed to seek <audio>). GET /__events is a Server-Sent Events stream that sends "reload"
// whenever a file under reelkit/, reels/ or assets/ changes; player.html reloads the scene and keeps T + camera.
// Review notes: POST /__notes?dir=reels/<name> {notes:[...], img?:{id, data:'data:image/jpeg;base64,...'}} writes
// <dir>/notes.json (source of truth), <dir>/notes.md (for reading) and <dir>/notes/<id>.jpg. Changes to those send
// "notes <path>" instead of "reload", so the player refreshes its list without reloading the scene.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {staticHandler} from './browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.argv[2] || process.env.PORT || 8002);
const clients = new Set();
const send = msg => {
  for (const r of clients) r.write(`data: ${msg}\n\n`);
};
let timer = null,
  notesTimer = null;
const NOTES_FILE = /(^|\/)notes(\.json|\.md|\/|$)/;
const IGNORE = /(^|\/)(\.render_cache|review_frames|check|previews|node_modules|\.git)(\/|$)|\.(mp4|log)$|review\.png$|~$/;
for (const dir of ['reelkit', 'reels', 'assets']) {
  fs.watch(path.join(ROOT, dir), {recursive: true}, (_, f) => {
    if (!f || IGNORE.test(f)) return;
    if (NOTES_FILE.test(f)) {
      clearTimeout(notesTimer);
      notesTimer = setTimeout(() => send(`notes ${dir}/${f}`), 150);
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => send(`reload ${dir}/${f}`), 150);
  });
}

http
  .createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/__events') {
      res.writeHead(200, {'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive'});
      res.write(': hi\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url === '/__notes' && req.method === 'POST') return saveNotes(req, res);
    staticHandler(req, res, ROOT); // reelkit/browser.mjs: repo-root files, Range, no-store, never outside ROOT
  })
  .listen(PORT, () => console.log(`reelkit dev server: http://localhost:${PORT}/reelkit/player.html  (live reload on)`));

// ---- review notes (player.html N key)
const NOTE_DIR = /^(reels\/[a-z0-9_-]+|reelkit\/sets\/notes\/[a-z0-9_-]+)$/,
  NOTE_ID = /^n[0-9a-z]+$/;
function notesMd(dir, notes) {
  const line = n => {
    const out = [
      `- [${n.done ? 'x' : ' '}] **${n.t.toFixed(2)} s** · shot \`${n.shot}\` · frame ${n.frame} (id ${n.id}): ${n.text || '(no text)'}`
    ];
    if (n.line) out.push(`  - narration: "${n.line}"`);
    if (n.cam) out.push(`  - ${n.free ? 'user-framed camera (use this)' : 'shot camera at that moment'}: \`${n.camLine}\``);
    if (n.img) out.push(`  - frame${n.drawn ? " with the user's drawing" : ''}: ${dir}/${n.img}`);
    return out.join('\n');
  };
  const open = notes.filter(n => !n.done),
    done = notes.filter(n => n.done);
  return (
    `# Review notes: ${dir}\n\nWritten by reelkit/player.html; edit ${dir}/notes.json (set "done": true) rather than this file.\n\n` +
    `## Open (${open.length})\n\n${open.map(line).join('\n') || '(none)'}\n\n## Done (${done.length})\n\n${done.map(line).join('\n') || '(none)'}\n`
  );
}
function saveNotes(req, res) {
  const dir = new URL(req.url, 'http://x').searchParams.get('dir') || '';
  const fail = (c, m) => {
    res.writeHead(c, {'Content-Type': 'text/plain'});
    res.end(m);
  };
  if (!NOTE_DIR.test(dir)) return fail(400, 'bad dir');
  let body = '',
    size = 0;
  req.on('data', c => {
    size += c.length;
    if (size > 20e6) req.destroy();
    else body += c;
  });
  req.on('end', () => {
    try {
      const {notes, img} = JSON.parse(body);
      if (!Array.isArray(notes)) return fail(400, 'notes must be an array');
      const D = path.join(ROOT, dir);
      fs.mkdirSync(path.join(D, 'notes'), {recursive: true});
      if (img) {
        if (!NOTE_ID.test(img.id)) return fail(400, 'bad id');
        fs.writeFileSync(path.join(D, 'notes', img.id + '.jpg'), Buffer.from(img.data.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
      }
      notes.sort((a, b) => a.t - b.t);
      fs.writeFileSync(path.join(D, 'notes.json'), JSON.stringify(notes, null, 1));
      fs.writeFileSync(path.join(D, 'notes.md'), notesMd(dir, notes));
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end('{"ok":true}');
    } catch (e) {
      fail(500, String(e));
    }
  });
}
