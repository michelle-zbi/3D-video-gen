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
| `hud.js` | game HUD widgets: skip button, quest tracker, meter, hotbar, Press-E prompt, achievement toast, XP (see Game HUD) |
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

- v4 (skipcutscene): looks take `hat: 'cap'` (ball cap) and `old: true` (age lines) in `bust()`; `story_props.js` adds bust-scale
  dinner props: `tableFront kidsTable shrimpRing gravyBoat gravyHeld beerCan({big}) memorialCandle bigChair btcScreen scopeIcon`.
- `bust.js`: big 56x66 close-up characters from the same looks (`bust(C, {mood, talk, arm:'up', hold:'book'|'phone',
  look, blink, lit})`), `bigEmote(kind)`, `monitorBack()`, `bigRing()`, `popY(t)`. Shown with `P.screen(sprite, sx, sy)`
  (screen-space, above the world). At 180x320 + zoom 2 a face is about 336 px wide.
- v4: `createPixelReel({hudZoom: 2})` draws hud.js widgets (and any `P.draw(fn, {ui: true, hud: true})`) on their own layer at
  that zoom's pixel size, so a zoom-3 big-face world keeps an 8-px HUD (skipcutscene).
- `createPixelReel({w: 180, h: 320, captionTop, occludeEmissive: true})`: 6x pixels; `occludeEmissive` makes a sprite
  hide the emissive pixels of things behind it (needed when busts stand in front of lit props).
- `P.view(S, cx, cy, zoom, {settle: lt, from: [dx, dy], dur})`: camera kick at a cut, eased in whole pixels.
- `SETS.street(P, {bigPurple: true})`, `SETS.tylerWall(P)` (front-facing close-up backdrop).
- Example: `reels/pixel_demo_big/scene.html` (phone safe zone: buffer x < 153, 37 < y < 240 at 180x320; `?safe` shows guides).

## Game HUD (`hud.js`)

"The reel is a video game" widgets (style scout #2), original code-drawn art in the pixel font: no game's logos, fonts
or layouts. Each call queues a `P.draw(fn, {ui: true})`, so call it inside a shot after `P.view`. Every widget is a pure
function of the times you pass (`t` = seconds since that widget appeared, negative = hidden).

```js
import * as HUD from '/reelkit/pixel2d/hud.js';
HUD.skipButton(P, {t: lt, fill: lt / 2, label: 'SKIP CUTSCENE', key: 'E'});      // ring fills clockwise; sub: 'HOLD'
HUD.skipButton(P, {t: lt, fill: 1, deny: lt - 1.2, denyLabel: "CAN'T SKIP"});      // refused: red ring, shake, 'LOCKED'
HUD.quest(P, {title: 'SURVIVE DINNER', t: lt, items: [{txt: 'Sit down', done: true},
  {txt: 'Pass the ham', done: 1.4 /* ticks at t = 1.4 */}, {txt: 'Ignore takes', fail: 2}]});
HUD.bar(P, {label: 'PATIENCE', v: 0.18, color: PAL.red[3], from: 0.45, t: lt - 0.8}); // white chunk drains from -> v
HUD.hotbar(P, {slots: ['gift', 'fork', {icon: 'cookie', n: 3}, 'phone', PR.ham()], sel: 2, from: 0, t: lt - 1});
HUD.prompt(P, {key: 'E', txt: 'Skip', x: 170, y: 230, t: lt, mash: true});        // x, y = world px (above a head)
HUD.achievement(P, {title: 'Survived the prayer', sub: '0.4% of players', t: lt - 2, dur: 3, icon: 'star'});
HUD.xp(P, {gain: 50, t: lt, from: 0.3, to: 0.7, lv: 3});                            // to >= 1 flashes LEVEL UP!
```

- Options common to all: `x`, `y` (HUD grid px) to place it yourself; `HUD.safe(P)` returns the grid size and the
  phone-safe box `{u, VW, VH, x0, x1, x1Top, y0, y1}` for the current view. `HUD.guides(P)` draws that box and the caption
  band (the gallery does it with `?safe`).
- Default spots: `bar` top-left (`y0`), `xp` under it, `quest` under that, `achievement` slides down at the top (covers the
  bar while it shows), `hotbar` centred and `skipButton` right-aligned on the last row above the captions: they share
  that row, so move one with `y: HUD.safe(P).y1 - 50` when both show.
- Extra: `prompt` `pressed`, `hold: 0..1` (fill strip), `dur`; `skipButton` `done` (s since the ring filled: flash +
  glints), `sub`, `denySub`, `dur`; `quest` `header`, `w`; `bar` `low` (default 0.25), `num` (text at the right), `T`
  (time for the shake; default `P.E.T`); `hotbar` `size`, `label: false`; `xp` `at: [wx, wy]` (pop the number over a world
  point), `label`; `achievement` `header`, `icon` (a name or `fn(q, x, y, 12)`).
- Slot icons: a name from `HUD.ICONS` (gift battery phone remote fork key cane bulb mug heart coin cookie star), a
  pixel2d sprite (drawn at its own size), `fn(q, x, y, size)` drawing on the HUD grid, or `{icon, n, label}`.
- Size: the HUD grid is `u = round(buffer width / 160)` buffer px per HUD px (u = 2 at 270x480, so 8 screen px; u = 1 at
  180x320 or a zoom-2 view). So HUD pixels can be twice the world's pixel size at zoom 1, on purpose: text is ~56 px tall
  at 1080x1920. At zoom 2 on a 180-wide reel (90-px buffer) it gets too big; keep HUD shots at zoom 1 there.
- v2 widgets (first used by `reels/skipcutscene`): `HUD.nameplate(P, {name, lv, from, tick, grey, hp, hpFlicker, x, y, t})` (RPG
  name + LV chip over a character; `from` ticks the level up at `tick`; `grey` = a character who is gone), `HUD.speech(P,
  {who, text, t, cps, cut, tab})` (typed dialogue box; `cut` freezes it mid-word and throws it off screen),
  `HUD.menu(P, {title, rows: [{txt, on, flip}], sel, t})` (settings menu with toggles that flip at `flip`),
  `HUD.buttons(P, {items: [{key, txt, locked, glow}], t})` (a choice row; locked = grey + padlock). `achievement` takes
  `ramp` (PAL.red = QUEST FAILED, PAL.blue = rare item, PAL.green = settings).
- Dinner close-up recipe (skipcutscene): a zoom-2 view of a wall stage, `bust()` characters at a fixed baseline, then
  `SP.tableFront(135)` in front of them (P.screen, higher z) with dishes on it; the HUD's last row sits on the cloth's front.
- Gallery: `OUTDIR=reelkit/pixel2d/hud_stills reelkit/lock.sh node reelkit/stills.js reelkit/pixel2d/hud_gallery.html 0.3 1.2 2.4 3.5`.
- Sound: `assets/sfx/ui_pops/` (`retro_coin_*`, `pep_blip_*` and other `retro_*` pops) suits ticks, toasts and XP.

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
