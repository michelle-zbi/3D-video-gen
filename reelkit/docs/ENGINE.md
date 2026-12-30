# reelkit engine

A reel is a story module: cast + sets + shots. Everything shared (renderer, post, captions, camera feel, characters,
overlays, `renderAt`/`ready`) lives in `reelkit/engine.js`; reusable worlds live in `reelkit/sets/`.
Reference port: `reels/steal/v2.html`. Its contact sheet is pixel-identical to the original `reels/steal/scene.html`.

## New reel in 10 steps

Each reel is one folder, `reels/<name>/`: `scene.html` (the shots) next to its story data (lines.txt, voice, timing, audio/).
Scenes import with root-absolute paths (`/reelkit/...`, `/node_modules/...`, `/assets/...`); every renderer serves the repo root.

1. `reelkit/new_reel.sh <name> day|night` creates `reels/<name>/` (scene.html with 2 example shots, lines.txt, voice.py, sounds.py, an estimated timing.json). Older reels still have make_voice.py + audio/build_audio.py; make_reel2.sh runs either.
2. Write `reels/<name>/lines.txt` with one `shot|narration` per line. Each line is one shot, about 1–2 s.
3. Add one function per shot name to `shots` in `reels/<name>/scene.html`. Start from the example shots.
4. Pick sets: `import {makeX} from '/reelkit/sets/x.js'`, then `const X = await makeX(E, {...})`. Keep sets at different x offsets.
5. Build the cast with `E.makeChar({...})` plus `D.addHair/addOutfit/addShoes/addGlasses`.
6. Review framing before any voice exists: `reelkit/review.sh <name>` under the Chrome lock. Read `reels/<name>/review.png`.
7. Generate the voice with `python3 reels/<name>/voice.py` (ElevenLabs via `reelkit/audio/voicebuild.py`). Cast extra speakers with `VB.voice(...)`, split their quotes out in `split=`, and add dread pauses in `pause=`. This rewrites timing.json, and the cuts re-time automatically. Reference: `reels/foodcoma/voice.py`.
8. Add story SFX cues in `reels/<name>/sounds.py`: `add(cut('shot') + .4, S('ding_soft'), .5)`. Get every sound through `S()` / `A.get()` (library, then the shared generated cache, then ElevenLabs `gen=`; rules in `.claude/skills/make-reel/sound.md`). The music bed is added by mix_ig.sh, not here. Reference: `reels/foodcoma/sounds.py`.
9. Set `captions.hi` (keyword regex: colour + zoom kick) and `captions.map` (word fixes, e.g. `{'607':'6:07'}`), then review again.
10. Run `reelkit/make_reel2.sh <name> [--draft]`. It does voice, whisper, sfx, review, render, IG mix, then writes `renders/<name>.mp4` and `<name>-preview.mp4` (or `$OUTDIR`) (reelkit/encode_final.sh, one parallel pass) and runs check.py.
    Variant scenes use the long form: `reelkit/make_reel2.sh reels/steal/hooks.html reels/steal steal_hooks`.

Chrome lock (wrap every stills/review/render call; make_reel2.sh does this for you):
`reelkit/lock.sh <cmd>` (pid-aware; clears locks left by killed jobs)

## API

```js
import {createReel} from '/reelkit/engine.js';
const E = await createReel({
  story: 'steal',              // reels/steal (or any path containing '/'): timing.json + voice.json (falls back to lines.txt estimates if missing)
  look: 'day' | 'night',       // initial sky/fog + post: day (IBL .25, DOF .002/.006, bloom .25/.4/.9), night (.12, .003/.008, .35/.4/.85)
  captions: {style: 'lower'|'caps', hi: /^(car|steal)$/i, map: {}, lead, tail, color, css, case: 'none', enabled},
                               // lower = steal (78px rounded, yellow keyword, LEAD .1); caps = six7 (96px Arial Black, red, LEAD .04)
  camfx: {whip: .28, kicks: true, ...makeCamFX opts},   // cut settle + handheld always; whip pans + keyword zoom kicks
  flash: ['stars', ...],       // shots that open with the white flash
  post: {env, dof: {aperture, maxblur}, bloom: [strength, radius, threshold], n8ao: true|{...}},  // overrides; n8ao needs importmap entries (see mars.html)
  title: 'HTML for #title', seed: 1234567, grain: true, hires: false, timing: {...}  // explicit timing (no story)
  // opt-in polish (reelkit/look/grade.js; one ShaderPass after OutputPass, display space). Leave all four out = old pipeline:
  grade: 'warm'|'dusk'|'night'|'teal'|'punchy'|'bleach'|'neutral'|{preset, temp, tint, lift:[r,g,b], gamma:[..], gain:[..], contrast, sat, shadows:[..], highlights:[..]},
  vignette: .5 | {strength, radius: .78, softness: .55, color: [r,g,b]},   // replaces the fixed CSS #vig
  grain: {amount: .03, size: 1.6},  // object/number = shader film grain (replaces the CSS grain canvas); true/false keep the old CSS grain
  lut: '/assets/luts/x.cube' | {url, mix},  // optional 3D LUT (three LUTCubeLoader), applied after the grade
});
await E.run(shots, {reset(T, {idx, ln, lt, f}) {...}, after(lt, T, ln, idx) {...}});   // sets window.renderAt + window.ready
```

A shot is `name(lt, f, T)`. `lt` is seconds since the cut, `f` is 0..1 through the shot, `T` is global time. Each frame the
engine resets all characters (hidden, default pose), hides every `E.transient` object, clears #title/#flash/#black and
`gl.className`, then runs `reset`, the shot, camfx, `after`, captions, grain, DOF focus, composer, overlay.
Shots with internal sub-cuts call `E.FX.sub(lt - t0)` so the sub-cut also settles.

**Handles on E**
- three.js: `THREE, scene, camera, renderer, composer, bokeh, DOF, sun, hemi, SKY, PL`
- Geometry: `mesh(geo,mat,parent,x,y,z,cast)`, `box(w,h,d,col|mat,parent,x,y,z)`, `rbox(...,r)`, `M(color,opts)`, `PM(pbrName,color,{repeat,tint})`, `cv(w,h,draw)` (canvas texture), `glow(parent,x,y,z,s)`, `group(parent,x,y,z)`, `A(assetId,{height|width})`, `at(group,id,o,x,y,z,ry)`, `lw(group,x,y,z)`
- Math: `V, L` (lerp), `vl(a,b,t)` (smoothstep vector lerp), `ease`, `popS(lt,d)`, `hash(n)`
- Camera: `cam(pos, look, fov)`, `fr(charOrSpot, 'wide'|'full'|'med'|'close'|'xclose', yaw, {push,f,dx,dy,dz,up,fov,H})`, `E.shake = v`
- Light: `mood('day'|'dusk'|'night'|'dead'|'inside'|'indoorday')` (also clears practicals), `lights({p,i,c,d}, ...)` (3 fixed point lights)
- Characters: `makeChar({skin,shirt,pants,sleeves,hair,scale,...})`, `makeShadow()` (glowing-face figure), `SKIN.{YEL,PALE,TAN,BRN}`, `face(c,'smile'|'grin'|'shock'|'tired'|'angry'|'sad'|'intense'|'shout'|'sleep'|'closed'|'bliss'|'creepy'|'creepy2')`, `put(c,x,z,ry,y)`, `hp(c)` (head world pos), `D` (chars_detail: addHair/addOutfit/addShoes/addGlasses/addHeadset/sync), `setShirtMap/shirtTex`
- Poses: `walk run idle sit seat(c,p,ry) type cheer pushup lieBack crossArms point wave knockA holdPhone phoneEar sixSeven`. `PHONE` / `PHS` (screen mesh)
- Overlay: `OV` (overlay.js: nameTag, statPop, sfxWord, glitch, type, news…), `ox()` (2D ctx), `txt sc panel clockOV stamp stampPass bigCard phoneUI peephole sweat endCard sirenTint notes zzz whiteIn`, `S.PHT/S.AMPM` (phone and clock texts)
- Timing: `timing, SH[shot], shotAt(T), idxOf(name), WORDS, LEAD`
- DOM: `title, gl, flashEl, black, wordEl`; `transient(...objs)` (hidden at the start of every frame)
- Caption height: `captionTop(px)` inside a shot moves the caption for that frame (0 to 1920), when it would cover text or a face.
- Subject: `subject(obj, 'label', {share, occl, off, contrast, caption})` inside a shot says what the line is about
  (a character, an Object3D or an array); `outline(obj, {px: 5, color: 0x000000})` once at build time puts a toon
  outline on a hero prop or character (not on skinned or instanced meshes). See "Subject check" under Scripts.

**Grade per shot**: `E.grade('dusk', .8)` (preset or object, mixed over neutral), `E.vignette(.7)`. Both reset to the createReel values every frame.

## Mocap clips, particles (opt-in helpers, `reelkit/chars/mocap.js`, `reelkit/look/particles.js`)

Assets: run `reelkit/tools/fetch_assets.sh` once (CC0 animation files into `assets/anim/`). Licences: `reelkit/docs/THIRD_PARTY.md`.

```js
import {loadMocap} from '/reelkit/chars/mocap.js';
const MO = await loadMocap(E);                    // Quaternius Universal Animation Library + RobotExpressive, retargeted to makeChar rigs
MO.play(YOU, 'run', T);                           // in a shot, after put(); a pure function of the time you pass
MO.play(c, 'wave', lt, {speed: 1, phase: 0, amp: 1.2, parts: 'all'|'upper'|'lower', weight: 1, ground: true, legSpread: .55, torsoW: [lean, twist, roll]});
```
Names: `idle talk walk strut jog run crouch sneak dance dance2 wave yes no thumbsup sit sitTalk sitDown standUp die fall hitChest hitHead
jump air land roll punch jab push drive interact pickup fix panic flail` (any raw UAL clip name works too, e.g. `'Swim_Fwd_Loop'`).
`panic` = sprint legs + flailing arms; `flail` = airborne + flailing arms. `weight < 1` blends over the pose already set (crossfades,
or a clip on top of a procedural pose); `parts: 'upper'` leaves the legs to `seat()`/`sit()`. Loops repeat, one-shots (die, jump,
sitDown...) hold their last frame. Retargeting is direction-based (shoulder→hand, hip→ankle, torso frame from hips/neck/shoulders), so
the block limbs follow the clip without bone-axis setup. Browse every clip with `reelkit/chars/mocap_gallery.html?page=0..3`,
`?solo=run` (one char close up) or `?strip=run` (9 phases).

```js
import {makeParticles} from '/reelkit/look/particles.js';
const PX = makeParticles(E);
const FIRE = PX.add('fire', {at: V(0, 1, 0)});    // presets: fire smoke sparks snow rain tears dust (+ fireball boomsmoke), any field overridable
FIRE.update(lt - .5);                             // t = seconds since the emitter started; hidden when nothing is alive
const BOOM = PX.explosion({at, scale}); const {flash} = BOOM.update(lt - 1); E.lights({p: at, i: flash * 2000, c: 0xffa040});
const CRY = PX.tears(YOU); CRY.update(lt);        // call after posing the char
em.update(t, {at: b => V(...)})                   // origin as a function of each particle's birth time (emitters on moving things)
```
Overrides: `rate`, `burst`, `duration`, `life:[min,max]`, `vel`, `velJit`, `g`, `k` (drag), `wind`, `size:[start,end]`, `color: [[t,r,g,b,a],..]`,
`blend:'add'|'normal'`, `stretch` (velocity streaks), `max`, `seed`, `scale`, `prewarm` (snow/rain start mid-fall). Emitters are
`E.transient`. Gallery: `reelkit/look/fx_gallery.html`.

**Determinism check**: `node reelkit/tools/det_test.mjs <scene.html> T1 T2 ...` (under the lock) renders each T after different histories and
compares the pixels.

Deterministic: `Math.random` is seeded and three.js draws uuids from it, so build in a fixed order. Every frame must be
a pure function of T, because render_fast splits frames across parallel workers. Don't carry state between frames.

## Sets (`reelkit/sets/`)

Each set module exports `makeX(E, opts)` (async when it loads Kenney models) and returns the handles listed below.

| module | maker | where | handles |
|---|---|---|---|
| terrain.js | `makeGround(E,{style:'day'\|'night',hills})` | plane under everything | `ground, tex, hills`. Own seeded grass, so call it any time |
| highway.js | `await makeHighway(E,{cops,traffic,parked,sign,speed})` | x=0, along z | `HWY, LANES[4], road(T), hwy(dist), traffic(T), chasers(T,n,{z0,spread}), COPS[14], copH, siren(car,T,i), TRAF, PARKED, CUT[2]{g,pl,s}` (cop cut in half), `kcar(id)` |
| coast.js | `makeCoast(E,{x:700,dmv,dmvText})` | beach at x | `COAST, CX, SEA, waveTex, DMV` |
| suburb_night.js | `await makeSuburb(E,{hollis,tower,lamps,HZ,houses,clock})` | x=0, along z | `STREET, HOUSES[{side,z,bulb,gl,fx}], HERO, HOLL, LAMPS[{hx,z,side}], setLamp(L,v), lampsAll(v), setPorch(h,on), allPorch(on), TOWER, drawFace(h,m)` |
| shops.js | `makeShops(E,{x:-200,shops})` | dusk main street | `SHOPS, X, SHUT[4]` (`.scale.y` .02 open..1 shut), `SHOPX, lit(), openAll()` |
| classroom.js | `makeClassroom(E,{x:540,board})` | room, open +z | `CLASS, X, drawWB([['5, 6, '],['8','#c4281c']]), SEATS[12], seatAt(i), day()` |
| living_room.js | `await makeLivingRoom(E,{x:300})` | room, open +z | `LIV, X, FDOOR, TV, drawTV('game'\|'static'\|'off',T), PIZZA, STEPS, LIVS, sofaSeat(), lamp(), dark(T)` |
| bedroom.js | `await makeBedroom(E,{x:420,clock})` | room, open +z | `BEDR, X, RDOOR, STRIP, FEET` (transient), `BED, CLK, drawClock(s), bedSit(c), bedLie(c), night(lamp)` |
| room.js | `room(E,x,{w,d,h,floor,wall})`, `doorLeaf(E,parent,x,z,{color,w,h})`, `windowOn(E,parent,x,y,z,ry,w,h,map)`, `nightWinTex/dayWinTex(E)`, `lightMats(E)` | building blocks | |
| props.js | `makeDrivingCar(E,{signText})` → `MYCAR, CF, CB` (fold halves: `CF.rotation.x=-PI*k`), `blinkM, KEYS, carAt(x,z,ry), inCar(T,{driver,back,drive})`; `makeHelicopter` (`userData.rotor/cone`), `makeBouncyCastle`, `makeRubberDuck` (`userData.wing`), `makeFlamingo` (`userData.seats`), `makeSemi({text})`, `makeHorse`, `makeTrenchCoat`, `makeClipboard({parent})`, `makeCuffs`, `makeLicense({lines})`, `makeKeys`, `makeLaser` (`userData.beam(a,b)`), `makePhone` (= `E.PHONE`) | | props are transient unless `{transient:false}` |
| splat.js | `await makeSplat(E,{url,position,rotation,scale,catcher,catcherSize,shadowOpacity,aperture,opacity})` | a captured real place (Gaussian splat, Spark) at `position` | `SPLAT` (Spark SplatMesh: `.recolor`, `.opacity`), `G` (group), `SPARK`, `X,Y,Z`, `catcher` (shadow plane), `contact(char,{r,opacity})` (soft blob under the feet, call per frame), `show(on)`, `stats()`. See **Splats** below |

`reelkit/sets/gallery.html` renders every set once (12 two-second shots). Use it to check the sets after you change one:
`OUTDIR=<dir> node reelkit/stills.js reelkit/sets/gallery.html 1.2 3.2 5.2 ...` under the lock.

Default world layout (avoid overlaps): highway/suburb x=0, shops x=-200, living room 300, bedroom 420, classroom 540, coast 700, splats x=-600.
Interior rooms are open toward +z. Put the camera at z > 0 inside the room.

## Splats (real captured places)

`reelkit/sets/splat.js` puts a Gaussian splat scene (.ply/.splat/.spz/.ksplat/.sog) into a reel so blocky characters stand
in a real place. Renderer: [Spark](https://sparkjs.dev) 2.x (`@sparkjsdev/spark`, MIT, three >= 0.180), imported by
absolute path, so scenes need no importmap change. Example: `reels/splat_test/scene.html` (3 shots at a fountain in France).

```js
import {makeSplat} from '/reelkit/sets/splat.js';
const M = 3.4;   // world units per metre (makeChar is 5.9 tall ≈ 1.75 m)
const SP = await makeSplat(E, {url: '/assets/splats/fountain_place.splat', position: [-600, 0, 0], scale: M});
// in a shot: put(YOU, SP.X + .6 * M, .9 * M, Math.PI); idle(YOU, T); SP.contact(YOU); fr(YOU, 'full', .3);
```

1. Get a scene: `reelkit/tools/fetch_splats.sh [fountain_place|truck|fountain_sindelfingen]` downloads into `assets/splats/` (gitignored).
   Sources and licenses: `reelkit/docs/THIRD_PARTY.md`.
2. Prepare it: `python3 reelkit/tools/splat_prep.py in.ply out.splat --level [--center X,Z] [--radius R] [--max N]`.
   `--level` fits the ground plane (RANSAC) and rotates it to y=0 with +Y up. `--center` moves a spot (levelled metres)
   to the origin, `--radius` crops, `--max` keeps the N biggest/most opaque splats. The output drops view-dependent
   colour (SH), about 32 bytes per splat instead of about 250. Run `--info` first to see bounds and the fitted ground.
   Fountain: 744 MB .ply (3 M splats) becomes a 64 MB .splat (2 M).
3. Find a spot: `reels/splat_test/explore.html?f=<file>&s=<scale>&x=&z=` renders a top view, four eye-level views from (x,z)
   and an oblique view with a character for scale (`node reelkit/stills.js "reels/splat_test/explore.html?f=truck_level.splat" .5 1.5 2.5 3.5 4.5 5.5`).
   Then place characters in splat-local metres times `scale`, plus `position`.
4. Light the characters to match the capture: lower `sun`/`hemi` than `mood('day')`, put the sun on the side where the
   capture's shadows point away from, and set `scene.background` to the capture's sky colour (it shows through holes).
   Call `SP.contact(char)` every frame for a soft contact shadow; `catcher` (on by default) takes the sun shadows.

How it composites: splats are drawn in the transparent pass, depth-tested against our opaque meshes. Characters hide
the splat behind them, and splats in front of a character cover it. Splats write no depth and ignore three.js lights
and fog. DOF: during BokehPass's depth pass the splats are hidden and an invisible plane sits at the focus distance,
so bokeh blurs only meshes. Spark's own per-splat DOF (`aperture`, lens size in world units, default .15; 0 = sharp)
blurs the splat to match. Bloom and ACES tone mapping apply to the splat like everything else (slightly lower contrast
than the raw capture; `SP.SPLAT.recolor.setScalar(1.1)` brightens it).

Determinism: Spark normally sorts splats in a web worker after the camera moves and draws whatever order it has, so
frames could be stale or unsorted. `makeSplat` turns Spark's auto update off and registers an `E.beforeRender` hook.
The hook regenerates and sorts for the frame's final camera and awaits the sort before `composer.render()`. With such a
hook `renderAt(T)` returns a promise, which `page.evaluate` in render_fast/stills awaits. Tested: the same frame from
two separate browsers, rendered in different orders, is pixel-identical. No COOP/COEP headers are needed: Spark's
workers and WASM are inlined, and it uses no SharedArrayBuffer. WebGL2 works in headless Chrome (`--use-angle=metal`).

`E.beforeRender(async T => {...})` is general: any set that needs async work per frame (readbacks, worker results) can use it.

Cost, measured on this Mac with 4 workers on an 8.5 s clip (fountain, 2 M splats): full-res 256 frames take 66 s
(about 0.26 s per frame), against 28 s for the same length of `reels/steal/v2.html`. Draft (`--draft`, 128 frames) takes 17 s
against 12 s. Most of the extra time is the per-frame sort round trip (about 100 ms for 2 M splats) and the 64 MB load per worker.
Fewer splats (`splat_prep.py --max`) make it faster. JS heap is about 120 MB per page; the splat textures live on the GPU.

Limitations: baked lighting, so the capture's light and shadows can't change (match the characters to it, not the
other way). No real occlusion of characters by splat geometry except draw order (a character behind a capture's wall
still draws in front, so keep characters in open ground). Large captures (500 MB+) must go through splat_prep.
View-dependent shine is lost with SH dropped. Splat edges and floaters show if the camera leaves the captured paths.

### Capture your own place with a phone

- **Scaniverse** (Niantic, iOS + Android, free): unlimited on-device splat processing. Export the splat as **SPZ** or
  **PLY** from the share/export menu. SPZ is about 10x smaller and loads directly (`url: '/assets/splats/x.spz'`). For
  splat_prep, export PLY.
- **Polycam** (iOS/Android/web): "Gaussian splat" capture mode, exports "Splat PLY". The free tier has processing and export limits.
- **KIRI Engine** (iOS/Android): 3DGS capture, PLY export after cropping. The free tier has limited exports.
- **Scantic** (iOS, 2026): on-device splats, free standard-quality PLY export (higher quality is paid).
- Luma AI's app no longer makes splats in-app. Don't rely on it.

Capture tips: walk two slow loops around the spot where the character will stand, at chest and knee height, in even
overcast light (baked sun is hard to match). Avoid people and cars moving. Keep the ground in frame. Then run
`splat_prep.py --info`, `--level`, and the explore page.

## Scripts

- `reelkit/new_reel.sh <name> [day|night]` scaffolds a new story dir and scene.
- `reelkit/tools/fetch_splats.sh`, `reelkit/tools/splat_prep.py`, `reelkit/tools/splat_sheet.sh <scene> <out.png> t1 t2 ...` (stills -> 3-wide sheet) for splat sets.
- `reelkit/make_reel2.sh <scene> <story> <name> [--draft] [--review-only] [--reuse-render] [--no-cache] [--shots=a,b] [--x264]` runs the whole pipeline. `OUTDIR=` overrides the default `renders/`.
- `reelkit/render_fast.mjs` renders with 4 Chromes and encodes the intermediate with `h264_videotoolbox -q:v 75` on macOS and libx264 elsewhere (`--x264` = old libx264 crf 14, `--vq N` = VT quality). See **Render cache** below and `reelkit/docs/RENDER_PERF.md`.
- `reelkit/stills.js` splits the stills over 2 Chromes (`STILLS_WORKERS=`); `reelkit/review.sh` and `reelkit/mix_ig.sh` (final IG encode, libx264 crf 17) are unchanged.
- `reelkit/tools/fetch_assets.sh` re-downloads the CC0 animation assets into `assets/anim/`; `reelkit/tools/det_test.mjs` is the determinism check.
- Upgrade demo: `reels/steal/v3.html` (= v2 + grade, mocap, particles).

### Find, asset check, prop preview

- `node reelkit/find.mjs <words | "a|b"> [--sheet [out.png]] [-n 12]`: catalog ids + sizes + kit factories for a thing;
  `--sheet` (under `lock.sh`) renders the first n as one numbered picture with a character for scale.
- `node reelkit/asset_check.mjs <name> [--strict]` (text only, run by review.sh): for each thing the narration names,
  `BUILT` = the scene has its own code for it, the catalog has models, none is used. Kit factories and
  `E.handmade(obj, '<word>')` props are not reported.
- `E.handmade(obj, 'label')` at build time registers a hand-built prop; `reelkit/lock.sh node reelkit/prop_preview.mjs
  <name>` writes `reels/<name>/handmade.png`: each one alone on grey, three-quarter | front | top, with its size.

### Subject check (`reelkit/subject_check.mjs`, measures in `reelkit/look/subject.js`)

`reelkit/lock.sh node reelkit/subject_check.mjs <name> [--shots=a,b] [--strict] [--json]` (review.sh runs it too).
For every shot that calls `E.subject`, at 20%, 50% and 85% of the shot, it renders a flat-colour ID pass of the real
scene and reports, per subject: share of the frame, how much is hidden and by which object, how much of its box is out of
frame, edge contrast against what is behind it in the final image, and whether the caption covers it. Output:
`reels/<name>/subject_check.md` (fix list first) and `subject_check.png` (worst frame of each unclean shot, subject boxed).

| measure | FAIL | WARN | override per call |
|---|---|---|---|
| frame share | < 0.15% | < 0.6% | `{share: [fail, warn]}` |
| hidden | > 45% | > 20% | `{occl: [fail, warn]}` or `{occl: .6}` (someone sitting behind a table) |
| out of frame (only when share < 8%) | > 60% | > 30% | `{off: [fail, warn]}` |
| edge contrast (CIELAB dE) | | < 10 | `{contrast: 6}` |
| under the caption | | > 50% | `{caption: .8}` |

A subject fails a shot only if it fails in every sample (a reveal may start small); a problem in some samples is a WARN.
Glows, sprites, particles and see-through materials never count as blockers. `--strict` fails shots with no subject.
Thresholds live in `reelkit/look/subject_rules.mjs`. Regression fixture: `subject_check.mjs subject_test --expect`.

## Render cache (per shot)

`make_reel2.sh` renders with `--cache <story>`. It re-renders only the shots that changed and stream-copies the rest.
- Shot i covers the frames with `cut_i <= f/30 < cut_(i+1)`, the same test `shotAt()` uses (`cut = start - .08`, first = 0).
  camfx settle/whip/flash and captions are pure functions of T, so a shot's frames come out the same whichever worker or
  history renders them. Verified on foodcoma: splice vs cold render is bit-identical outside the re-rendered shots.
- Cache key per shot: the **shared code** (scene.html with every shot function cut out, plus every local JS module it
  imports transitively, plus timing entries of shots named in quotes in that shared code) + **the shot's own function
  source** (plus any shot it calls as `shots.x(...)`) + its index, frame range, line text/start/end and next cut +
  timings of shots it names in quotes (`wordT('pie', ...)`) + whisper words and lines within 1 s of the shot + render
  options (draft/4k/fps/encoder/quality).
- So an edit inside one shot function re-renders that shot only. An edit outside the `shots` object (helpers, cast,
  sets, `reset`/`after`, createReel options) or in any imported module re-renders everything. A voice/timing change
  re-renders the shots whose timing or nearby words moved (usually every shot after the changed line).
- Shots are found in `const shots = {...}` and `Object.assign(shots, {...})`. Shots added another way (`shots.x = f`)
  are keyed on the whole scene.html, so they re-render on any edit.
- Asset files (.glb, textures, fetched JSON other than timing/voice) are tracked outside the key: every file served
  during a render is recorded with size and mtime in `<cache dir>/assets.json`. When one changes, the shots whose code
  names it (file name without extension) re-render, or every shot if none does. A cache made before this has no
  `assets.json` and starts tracking at its next render; until then use `--shots=a,b` or `--no-cache` after a swap.
- Segments live in `reels/<name>/.render_cache/<scene>-<final|draft|4k>-<enc>/<idx>_<shot>-<hash>.mp4` (gitignored).
  Stale ones are pruned on every cached render. A full set is about as big as `<name>_render.mp4` (~500 MB for 60 s);
  delete the folder when the reel ships.
- Direct use: `node reelkit/render_fast.mjs reels/x/scene.html 60.3 out.mp4 --cache reels/x [--shots a,b] [--dry]`.
  `--dry` prints which shots would render, without Chrome. `--start/--end` renders skip the cache.
- Shots must not call `Math.random()` while rendering. The seed runs once at createReel; build-time random use is fine.

## Trees (`reelkit/sets/trees.js`, ez-tree based)

```js
import {makeTree} from '/reelkit/sets/trees.js';
const t = await makeTree(E, {preset: 'oak', seed: 3, height: 13});          // style 'roblox' (default)
t.position.set(x, 0, z); scene.add(t);                                        // origin = trunk base; makeChar is 5.9 tall
const r = await makeTree(E, {preset: 'oak', seed: 3, style: 'real'});       // textured ez-tree look (the "real world" gag)
r.userData.update(T);                                                         // optional leaf sway from frame time (real only)
```
Presets: `oak pine bush dead autumn birch`. `style:'roblox'`: chunky trunk, few branches, big rounded leaf balls in flat
palette colours (pine = stacked cones, dead = bare gnarled branches for horror). Options: `seed`, `height`, `palette:[hex..]`,
`trunk:hex`, `leaves:false`, `sway` (real). Same preset + seed = identical tree in every worker. Build trees once at load
(each takes a few ms; the first call loads the ez-tree module). Comparison scene: `reels/tree_test/` (`compare.sh` -> compare.png).
