# reelkit/pixel2d: 2D pixel-art reels

A cosy top-down pixel style (3/4 view, 23 px chibi characters, snowy holiday sets) that renders through the normal
pipeline: `reelkit/make_reel2.sh <name>` and every other tool (stills.js, review.sh, render_fast, check.py) work unchanged.
All art is original and drawn in code, so it can be committed. Example: `reels/pixel_demo/scene.html`.

## How it plugs in

`createPixelReel(opts)` calls `createReel()` from `reelkit/engine.js` (no engine edits). Timing, whisper captions
(`#word`), `SK` (shots.js: `sub`, `wordT`, `scriptCaptions`), `OV`, title/flash/black and `window.renderAt`/`ready` all
come from the engine. pixel2d hides the WebGL canvas and replaces `E.composer.render` with its own `flush()`, which the
engine calls after the shot and after it has set the caption. `flush()` draws one low-res frame (270x480) and blits it
onto `#px` (1080x1920, CSS `image-rendering: pixelated`), so every pixel is an exact 4x4 block (2x2 in `--draft`).

Captions sit at top 1380 px (pass `captionTop` to change) so the middle of the frame stays free for characters.

## Files

| file | what |
|---|---|
| `pixel2d.js` | `createPixelReel`, stages, camera, y-sorted draw list, shadows, lighting, snow, flush |
| `sprite.js` | pixel painter (`p r hl vl ell line grid dith`), `spr()` sprites with an emissive layer, selective outline, `flip`, `sheet()` for PNG tilesheets |
| `palette.js` | the one palette (ramps). New art uses these colours |
| `chars.js` | `makeChar(look)`: 4 directions, 4-frame walk, idle breathing, sit, moods, talk, held items, 34x34 portraits |
| `cast.js` | a ready family: `you` (Santa hat), `mom`, `dad`, `tyler`, `deb`, `grandpa`, `kid` |
| `props.js` | Christmas tree, presents, wreath, garland, string lights, snowman, pine, lamp post, doors (KEEP OUT sign, wreath), towel, windows (night/warm/purple, blinds, tape), dining table, chairs, ham, candles, book, phone, fork, fireplace, stockings, monitors, ring light, desk, gaming chair, box fan, pizza box, bed... `ALL` lists one of each |
| `tiles.js` | ground painters: wood, runner, wallpaper, wall, snow, road, sidewalk, night sky, stairs, `house()` (a decorated two-storey house front) |
| `sets.js` | `hallway`, `street`, `dining`, `bedroom` (each returns `{S, spots..., amb}`) |
| `ui.js` + `font.js` | dialogue box with portrait + typed text, `stamp` (big pop-in word), `box` (framed window), emotes; original 5x7 font + a chunky display face |
| `gallery.html` | every character and prop on one sheet: `OUTDIR=<dir> reelkit/lock.sh node reelkit/stills.js reelkit/pixel2d/gallery.html 0.5 1.5 2.5` |

## A scene

```js
import {createPixelReel} from '/reelkit/pixel2d/pixel2d.js';
import {CAST} from '/reelkit/pixel2d/cast.js';
import * as SETS from '/reelkit/pixel2d/sets.js';
const P = await createPixelReel({story: 'myreel', captions: {style: 'caps', hi: HI}});
const {sub, wordT, sm} = P.SK;
const HALL = SETS.hallway(P), ST = SETS.street(P);
await P.run({
  hook(lt, f, T) {
    P.view(HALL.S, 200, 214, 2);          // stage, camera centre (world px), integer zoom 1|2|3
    P.night(HALL.amb);                     // ambient tint (multiply); leave out for daylight
    P.char(CAST.you, 180 + lt * 40, 214, {dir: 'right', walk: T});
    P.char(CAST.mom, 230, 214, {dir: 'left', mood: 'shock', emote: '!', emoteT: lt - .3});
    P.ui.say({who: 'MOM', face: CAST.mom, mood: 'happy!', text: 'You made it!', lt, y: 12});
  },
  street(lt) { P.view(ST.S, 300, 240); P.night(ST.amb); P.snow({n: 80}); }
});
```

- Stages: `P.stage(w, h, b => {...})` with `b.ground(g => ...)`, `b.tiles(rows, legend)`, `b.decal(sprite, x, y)`
  (flat on the ground), `b.prop(sprite, x, y, {z})` (y-sorted with the characters), `b.light(...)`, `b.anim(fn)`.
- Per shot: `P.view`, `P.char`, `P.add(sprite, x, y, {z, front, alpha})`, `P.night(col)`, `P.light(x, y, r, col, k)`,
  `P.snow({n, wind, speed})`, `P.shake(px)`, `P.fade(k)`, `P.draw(fn, {lit, ui})`, `P.ui.say/stamp/box`.
- Sprites have an emissive layer (`g.E` while drawing) for bulbs, lit windows and screens: drawn after the night tint.
- Character options: `dir`, `walk` (time), `pose: 'sit'`, `mood` (smile happy shock tired angry sad talk), `talk` (time:
  mouth flaps), `arm: 'up'`, `hold: sprite`, `emote` (`! ? heart sweat ... zz anger music`) + `emoteT`.

## v2 additions (all opt-in; v1 renders pixel-identically)

- `bust.js`: big 56x66 close-up characters from the same looks (`bust(C, {mood, talk, arm:'up', hold:'book'|'phone',
  look, blink, lit})`), `bigEmote(kind)`, `monitorBack()`, `bigRing()`, `popY(t)`. Shown with `P.screen(sprite, sx, sy)`
  (screen-space, above the world). At 180x320 + zoom 2 a face is about 336 px wide.
- `createPixelReel({w: 180, h: 320, captionTop, occludeEmissive: true})`: 6x pixels; `occludeEmissive` makes a sprite
  hide the emissive pixels of things behind it (needed when busts stand in front of lit props).
- `P.view(S, cx, cy, zoom, {settle: lt, from: [dx, dy], dur})`: camera kick at a cut, eased in whole pixels.
- `SETS.street(P, {bigPurple: true})`, `SETS.tylerWall(P)` (front-facing close-up backdrop).
- Example: `reels/pixel_demo_big/scene.html` (phone safe zone: buffer x < 153, 37 < y < 240 at 180x320; `?safe` shows guides).

## Pixel rules (keep them)

- One pixel size per frame: zoom scales world and pixel UI together; no smoothing anywhere; positions rounded once,
  camera rounded before sprites, so nothing shimmers. Zoom changes only on cuts.
- Light pools are small and banded (6 steps, no dithering by default). The owner dislikes heavy glow: keep radii under
  ~25 px and strength under ~0.35. Ambient-only areas stay flat.
- Everything is a pure function of the frame time (render_fast renders frames out of order).

## Render

`reelkit/make_reel2.sh <name>` (same as any reel; `--draft` for half-res 15 fps). pixel_demo: 17.7 s at 1080p30
renders in about 14 s with 4 workers (whole pipeline about 25 s).

## Known gaps

No Polyfork/3D assets, no camera whip/kick (camfx moves the 3D camera only), no tile animation beyond `b.anim`, no
diagonal walking frames, side-view arms are one sprite column. The Kenney CC0 sheets in `assets/pixel/` can be cut
with `sheet()` but their flatter style doesn't match the cast.
