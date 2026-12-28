# papercut: flat 2D cut-paper silhouettes

Scherenschnitt look (German folk paper cutting) on a plain 2D canvas: no WebGL, so it renders without a GPU
(75 s at 1080p took about 3.5 min on 4 cloud cores). Works with stills.js, render_fast.mjs and make_reel2.sh.
Example: `reels/roggenwolf/scene.html`.

```js
import {createPapercut, RYE} from '/reelkit/papercut/papercut.js';
const P = await createPapercut({story: 'myreel'});          // reads timing.json + voice.json
P.run({hook(lt, f, T) { P.cam(1.1, 540, 960); P.sky('dusk', {sun: [700, 800]}); P.layer(1, () => P.rye(1300, 230, RYE.dusk[1])); }});
```

- Light: `sky(dusk|day|night|blood|room)`, `RYE[light]` far to near. Depth: `layer(0..1.4, fn)` under `cam(zoom, cx, cy)`.
- Pieces: `rye`, `stalk`, `flower`, `stemFlower`, `sheaf`, `bigEar`, `wolf`, `wolfHead`, `person` (scarf/hat/bonnet/hair/wolf heads),
  `scythe`, `letter`, `village`, `hill`, `glow`, `text`. `wind.gust` bends the rye as it passes.
- `wt(shot, word, nth)` = when a word is spoken, seconds after the cut. The frame, captions and grain are drawn by `run`.
- Flat colour areas trip check.py's "camera inside geometry" test; look at the frames, it does not apply here.
- Font: IM Fell English by Igino Marini, SIL Open Font License 1.1 (https://github.com/google/fonts/tree/main/ofl/imfellenglish).
