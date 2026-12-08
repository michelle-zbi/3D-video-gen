// Stills: node reelkit/stills.js <scene.html> t1 t2 ...  -> $OUTDIR/t<t>.png (OUTDIR defaults to ./shots; DSF=2 for 2x)
// Splits the times over up to $STILLS_WORKERS headless Chrome instances (default 2, 1 for <= 4 stills); PNGs use fast zlib (same pixels).
// Failures: the scene must set window.ready within 120 s; a page error after that fails the run (exit 2) unless
// STILLS_ALLOW_PAGE_ERRORS=1; missing files (404) are listed as warnings. Run it under reelkit/lock.sh.
// Server + Chrome come from reelkit/browser.mjs (shared with render_fast.mjs, det_test.mjs, serve.mjs).
const fs = require('fs');
(async () => {
  const {serveRoot, launch, openScene} = await import('./browser.mjs');
  const srv = await serveRoot();
  const ts = process.argv.slice(3),
    out = process.env.OUTDIR || 'shots';
  const NW = ts.length <= 4 ? 1 : Math.max(1, Math.min(+(process.env.STILLS_WORKERS || 2), Math.ceil(ts.length / 3)));
  fs.mkdirSync(out, {recursive: true});
  const missing = new Set();
  let failed = null;
  await Promise.all(
    [...Array(NW).keys()].map(async w => {
      const mine = ts.filter((_, i) => i % NW === w);
      if (!mine.length) return;
      const b = await launch();
      try {
        const pg = await openScene(b, srv.url(process.argv[2]), {
          dsf: +(process.env.DSF || 1),
          timeout: 120000,
          onPageError: (e, ready) => {
            if (ready && !process.env.STILLS_ALLOW_PAGE_ERRORS) failed = failed || e.message;
            console.error('PAGE ERROR', e.message);
          }
        });
        pg.on('response', r => {
          if (r.status() === 404) missing.add(r.url().replace(/^http:\/\/localhost:\d+/, ''));
        });
        for (const t of mine) {
          if (failed) break;
          await pg.evaluate(x => window.renderAt(x), +t);
          await pg.screenshot({path: `${out}/t${t}.png`, optimizeForSpeed: true});
        }
      } finally {
        await b.close();
      }
    })
  );
  srv.close();
  for (const m of missing) if (!/favicon\.ico$/.test(m)) console.error('missing file (404):', m);
  if (failed) {
    console.error('stills FAILED: page error while rendering:', failed, '(STILLS_ALLOW_PAGE_ERRORS=1 to only log)');
    process.exit(2);
  }
  process.exit(0);
})().catch(e => {
  console.error('stills FAILED:', e.message || e);
  process.exit(1);
});
