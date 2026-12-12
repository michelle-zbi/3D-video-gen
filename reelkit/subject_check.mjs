#!/usr/bin/env node
// Subject check: is the thing each line talks about visible, big enough, unblocked and distinct? Runs on stills, before
// any render. Shots declare their subject with E.subject(obj, 'label') (reelkit/look/subject.js has the measures).
//
//   reelkit/lock.sh node reelkit/subject_check.mjs <name> [--shots a,b] [--strict] [--json]
//   reelkit/lock.sh node reelkit/subject_check.mjs <scene.html> <story_dir> ...
//   --expect   compare each shot's verdict with <story>/expect.json ({shot: 'pass'|'warn'|'fail'|'none'}); exit 1 on a mismatch
//
// Each shot is sampled at 20%, 50% and 85% of its length. A subject FAILs the shot only when it fails in every sample
// where it is declared (a reveal may start small); a problem in some samples is a WARN.
// Writes <story>/subject_check.md (the fix list) and, for shots that are not clean, <story>/subject_check.png: the worst
// frame of each with the subject boxed. Exit 1 on any FAIL; --strict also fails shots that declare no subject.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {serveRoot, launch, openScene, ROOT} from './browser.mjs';
import {cutTime} from './timing.mjs';
import {judge} from './look/subject_rules.mjs';

const argv = process.argv.slice(2),
  flags = argv.filter(a => a.startsWith('--')),
  pos = argv.filter(a => !a.startsWith('--'));
if (!pos.length) {
  console.error('usage: subject_check.mjs <name> | <scene.html> <story_dir> [--shots a,b] [--strict] [--json]');
  process.exit(2);
}
const [scene, story] = pos[0].endsWith('.html') ? [pos[0], pos[1]] : [`reels/${pos[0]}/scene.html`, `reels/${pos[0]}`];
const only = (flags.find(f => f.startsWith('--shots=')) || '').slice(8).split(',').filter(Boolean),
  strict = flags.includes('--strict');
process.chdir(ROOT);
const RANK = {pass: 0, none: 0, warn: 1, fail: 2},
  pct = v => (v * 100).toFixed(v > 0 && v < 0.01 ? 2 : 0) + '%';

const srv = await serveRoot(),
  browser = await launch();
let rows = [];
try {
  let pageError = null;
  const page = await openScene(browser, srv.url(scene), {onPageError: (e, ready) => ready && (pageError = pageError || e.message)});
  const timing = await page.evaluate(() => window.__E.timing),
    L = timing.lines,
    dir = path.join(story, 'subject_check');
  fs.rmSync(dir, {recursive: true, force: true});
  for (let i = 0; i < L.length; i++) {
    if (only.length && !only.includes(L[i].shot)) continue;
    const c0 = cutTime(L, i),
      c1 = i + 1 < L.length ? cutTime(L, i + 1) : timing.total,
      samples = [];
    for (const f of [0.2, 0.5, 0.85]) {
      const T = +(c0 + (c1 - c0) * f).toFixed(3),
        m = await page.evaluate(t => window.subjectStats(t), T);
      samples.push({T, f, subjects: m.subjects.map(s => ({...s, ...judge(s)}))});
    }
    if (pageError) throw new Error('page error while rendering: ' + pageError);
    // per subject: fail only if it fails in every sample it appears in
    const names = [...new Set(samples.flatMap(s => s.subjects.map(x => x.name)))],
      subjects = names.map(name => {
        const seen = samples.map(s => ({T: s.T, f: s.f, ...s.subjects.find(x => x.name === name)})).filter(s => s.level),
          worst = seen.reduce((a, b) => (RANK[b.level] > RANK[a.level] ? b : a)),
          level = seen.every(s => s.level === 'fail') ? 'fail' : seen.some(s => s.level !== 'pass') ? 'warn' : 'pass';
        return {name, level, worst, seen};
      }),
      level = !subjects.length ? 'none' : subjects.reduce((a, s) => (RANK[s.level] > RANK[a] ? s.level : a), 'pass');
    const row = {i, shot: L[i].shot, text: L[i].text, start: c0, level, subjects};
    rows.push(row);
    if (level === 'warn' || level === 'fail') {
      // worst frame, subject boxed, for the contact sheet
      const w = subjects.reduce((a, s) => (RANK[s.level] > RANK[a.level] ? s : a)).worst;
      fs.mkdirSync(dir, {recursive: true});
      await page.evaluate(
        (T, boxes, label) => {
          window.renderAt(T);
          const d = document.createElement('div');
          d.id = '__subj';
          d.style.cssText = 'position:fixed;inset:0;z-index:99999;pointer-events:none';
          d.innerHTML =
            boxes
              .map(
                b =>
                  `<div style="position:absolute;left:${b[0] * 100}%;top:${b[1] * 100}%;width:${(b[2] - b[0]) * 100}%;height:${(b[3] - b[1]) * 100}%;outline:8px solid #f0f;outline-offset:10px"></div>`
              )
              .join('') +
            `<div style="position:absolute;left:0;top:0;right:0;background:#f0f;color:#fff;font:700 64px sans-serif;padding:14px 24px">${label}</div>`;
          document.body.appendChild(d);
        },
        w.T,
        subjects.filter(s => s.worst.T === w.T && s.worst.box).map(s => s.worst.box),
        `${row.shot} · ${level.toUpperCase()}`
      );
      await page.screenshot({path: path.join(dir, `${String(i).padStart(3, '0')}_${row.shot}.png`), optimizeForSpeed: true});
      await page.evaluate(() => document.getElementById('__subj').remove());
    }
  }
} finally {
  await browser.close();
  srv.close();
}

// ---------- report
const n = k => rows.filter(r => r.level === k).length,
  bad = rows.filter(r => r.level === 'fail' || r.level === 'warn'),
  none = rows.filter(r => r.level === 'none'),
  failed = n('fail') > 0 || (strict && none.length > 0),
  out = [
    `# Subject check: ${story}`,
    '',
    `**${failed ? 'FAIL' : n('warn') ? 'WARN' : 'PASS'}** · ${rows.length} shots: ${n('pass')} pass, ${n('warn')} warn, ${n('fail')} fail, ${none.length} with no subject declared`,
    ''
  ];
if (bad.length) {
  out.push('## Fix list', '');
  for (const r of bad.sort((a, b) => RANK[b.level] - RANK[a.level] || a.i - b.i))
    for (const s of r.subjects.filter(s => s.level !== 'pass')) {
      const when =
        s.level === 'fail'
          ? 'all samples'
          : s.seen
              .filter(x => x.level !== 'pass')
              .map(x => `${Math.round(x.f * 100)}%`)
              .join(', ') + ' of the shot';
      out.push(`- **${s.level.toUpperCase()}** \`${r.shot}\` (${r.start.toFixed(1)} s) **${s.name}**, ${when}: "${r.text}"`);
      for (const p of s.worst.problems) out.push(`  - ${p.what} → ${p.fix}`);
    }
  out.push('');
}
if (none.length)
  out.push(
    `## No subject declared${strict ? ' (FAIL with --strict)' : ''}`,
    '',
    none.map(r => `\`${r.shot}\``).join(', '),
    '',
    "Add `E.subject(obj, 'label')` in each: the object or character the line is about.",
    ''
  );
out.push(
  '## All shots',
  '',
  '| shot | subject | verdict | frame share | hidden | out of frame | edge dE |',
  '|---|---|---|---|---|---|---|'
);
for (const r of rows) {
  if (!r.subjects.length) out.push(`| ${r.shot} | - | - | | | | |`);
  for (const s of r.subjects) {
    const m = s.seen[Math.min(1, s.seen.length - 1)]; // mid sample when there is one
    out.push(
      `| ${r.shot} | ${s.name} | ${s.level.toUpperCase()} | ${pct(m.share)} | ${m.occluded === null ? '-' : pct(m.occluded)} | ${m.off === null ? '-' : pct(m.off)} | ${m.contrast ?? '-'} |`
    );
  }
}
fs.writeFileSync(path.join(story, 'subject_check.md'), out.join('\n') + '\n');
if (flags.includes('--json')) fs.writeFileSync(path.join(story, 'subject_check.json'), JSON.stringify(rows, null, 1));
const sheet = path.join(story, 'subject_check.png');
fs.rmSync(sheet, {force: true});
if (bad.length) {
  const files = fs
    .readdirSync(path.join(story, 'subject_check'))
    .sort()
    .map(f => path.join(story, 'subject_check', f));
  const r = spawnSync('python3', ['reelkit/tools/sheet.py', sheet, '--width', '324', '--cols', 'auto', ...files], {encoding: 'utf8'});
  if (r.status !== 0) console.error(`(no contact sheet: sheet.py failed; frames are in ${story}/subject_check/)`);
}
// console: the fix list only (short on purpose; the table is in the .md)
console.log(out[2]);
for (const l of out.slice(out.indexOf('## Fix list') + 2, bad.length ? out.indexOf('', out.indexOf('## Fix list') + 2) : 0)) console.log(l);
if (none.length) console.log(`no subject declared: ${none.map(r => r.shot).join(', ')}`);
console.log(`report: ${story}/subject_check.md` + (bad.length ? `, frames: ${sheet}` : ''));
if (flags.includes('--expect')) {
  const want = JSON.parse(fs.readFileSync(path.join(story, 'expect.json'), 'utf8')),
    wrong = rows.filter(r => want[r.shot] && want[r.shot] !== r.level);
  for (const r of wrong) console.log(`EXPECT MISMATCH ${r.shot}: got ${r.level}, want ${want[r.shot]}`);
  console.log(wrong.length ? 'expect: FAILED' : `expect: ok (${rows.length} shots)`);
  process.exit(wrong.length ? 1 : 0);
}
process.exit(failed ? 1 : 0);
