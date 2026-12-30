# Reel kit: what already exists (check this before building anything)

One line per reusable piece: import path, what it is, which reel it came from. The daily loop adds to it after every
reel ("Harvest", docs/CRAFT.md §6). If a scene needs something listed here, import it; don't rebuild it.

## Layout (regrouped 2026-11-26; old `reelkit/lib/...` and `sets/*props.js` paths still work through forwarding stubs)
- `reelkit/` top: engine.js, shots.js, cast.js, camfx.js, overlay.js + the command-line tools (make_reel2.sh, render_fast.mjs, stills.js, review.sh, ...)
- `sets/` rooms, streets, terrain, trees, splat, set preview · `props/` every prop module (misc_props, feast_props, home_props, real_props + reel packs)
- `chars/` faces (anime_face, chad_face, chars_face), outfits/hair (chars_detail), legwear, mocap · `look/` camera_moves, grade, particles, daycounter
- `audio/` sfx.py, sfxgen.py, voicebuild.py · `tools/` asset pipeline (Blender cleanup/normalize, catalog helpers) · `lib/` stubs only
New code imports the new paths.

## Where things come from (user rule 2026-11-24)
- **Characters that act (talk, react, emote) are always ours**: the R6 rig from `E.makeChar` + painted faces (`face(c,…)`)
  + `reelkit/cast.js` options. Downloaded packs (Polyfork, Poly Pizza, Kenney, Quaternius, KayKit) don't have enough facial
  expression. New expressions get added to our face set, not taken from a pack.
- **Downloaded packs are for props, worlds, items, vehicles, buildings, animals, and background figures** that never need a face close-up.
  A pack creature is OK as a horror monster only if the story never needs it to show an expression; otherwise build it ourselves.

## Asset sources (local library `assets/`, gitignored; licences in `assets/LICENSES.md`)
- **Local catalog** `assets/catalog.json`: 3840 entries before 2026-11-24 (Kenney + Quaternius), **4961 after**
  (+614 Quaternius, +504 KayKit, +3 Polyfork). Search it before downloading or modelling anything.
- **Search from the shell first:** `node reelkit/find.mjs coffin` (ids, sizes, kit factories; `--sheet` for a picture).
- **Search in code:** `import {findAssets, loadAsset} from '../../assets/assets.js'`; `await findAssets('coffin')`,
  `findAssets('pumpkin', {source: 'kaykit'})`, `{pack: 'halloween-bits'}`. Every word must be a tag (or a 4+ letter substring of the id).
  Then `loadAsset(THREE, GLTFLoader, id, {height: 6})`; animated models expose `g.userData.animations` (tag `animated`, clip names in `license`).
  Gallery: `assets/gallery.html` (thumbnails aren't included in the public pack).
- **Polyfork on demand** (`reelkit/tools/fetch_polyfork.py`, Polyfork licence: free for our videos, no credit, never redistribute the files):
  - `reelkit/tools/fetch_polyfork.py search "wolf" [--class animal|prop|building|vehicle|ultra] [--ik] [--max-tris N] [-n 10]` → id/title/class/tris/rig/IK/size/clips
  - `reelkit/tools/fetch_polyfork.py get wolf-base [more ids]` → `assets/polyfork/<id>.glb` + catalog id `polyfork/<id>` + thumbnail
  - `reelkit/tools/fetch_polyfork.py info <id>` → licence, clips, rigged parts
  - Fetch only what a reel uses (their rule; no bulk scraping). Search is weak for everyday props ("turkey" → velociraptor):
    the script prints a hint when nothing is titled like the query; try synonyms or the local catalog.
  - Models are metres, origin bottom centre, front +Z. Walkers with `ik-legs` tag (e.g. wolf-base) carry Idle/Walk/Run clips.
- **TurboSquid free models** (not redistributable, so local use only; turbosquid.com, filter Price: Free). Manual only: no API, login needed,
  never script it. Download it manually → convert (`reelkit/tools/blender_to_glb.py` for FBX/OBJ;
  `.max` won't work), clean (`fetch_real.py clean …`), add to the catalog, credit in `assets/LICENSES.md`.
  Licence: Standard Royalty Free is fine for our reels; **skip anything marked "Editorial"** (no commercial use).
  Best for realistic props; quality varies.
- **BlenderKit** (not redistributable, so local use only; blenderkit.com, free account). Large library of realistic models (tableware,
  kitchen, furniture). Free account gives an API key → you add `BLENDERKIT_API_KEY` to `.env` (never pasted in chat).
  Not wired into `fetch_real.py` yet (~30–45 min job: search/download via the API, `.blend` → GLB with headless Blender, then
  the usual clean-up + catalog). Use only "Royalty Free"/CC0 (free-tier) models; "Full plan" models need a subscription.
- **Poliigon** (noted 2026-11-26): mostly textures + HDRIs, few free models, no automation API → manual, textures only.
- **Packs added 2026-11-24** (all CC0, licence checked on the pack page + shipped licence file):
  - Quaternius (OpenGameArt mirrors by Quaternius): fantasy-props-megakit, medieval-village-megakit, modular-dungeon, medieval-village,
    survival, crops, pirate, desert, ships; animals: farm-animals, animals, animals-vol2, animated-fish; monsters: animated-monsters,
    cute-monsters; faceless crowd figures: posed-background-humans (tag `crowd`).
  - KayKit (official GitHub repos): furniture-bits, city-builder-bits, halloween-bits, restaurant-bits, dungeon-remastered.
- **Packs added 2026-11-25** (CC0, cleaned + AO, `keepMaterials`; tags `lowpoly`/`realistic` + category): OpenGameArt `oga/`
  low-poly-house-interior, low-poly-furniture, 3d-furniture, tiny-treats-baked-goods, free-mug-pack, mug-glass-plate-knife,
  random-food, 32-low-poly-models, cartoon-vehicles (white, recolour), vehicles-assets-pt1; props `real/oga/` (couches, jelly,
  phones, street lamp, gas lantern); KayKit character-adventurers / character-skeletons (rigged, no blendshapes: background only).
  Source units vary wildly: always load these with `{height}` / `{width}`.
- Default for downloaded props: --clean --bake-ao, keep materials; --style toy only on request.
- **Adding a pack:** unpack GLB/glTF into `assets/<source>/<pack>/` (FBX/OBJ/.blend → `blender -b --factory-startup -P reelkit/tools/blender_to_glb.py -- OUT_DIR [--tex DIR] files…`),
  then `node reelkit/tools/catalog_entries.mjs <source>/<pack> > new.json && python3 reelkit/tools/catalog_add.py new.json`
  (atomic, add-only; never rerun `assets/tools/build_catalog.mjs`, which rewrites the whole file and only knows kenney/quaternius).
- **Clean-up for downloaded static props** (`reelkit/tools/blender_cleanup.py`, headless Blender, GLB in → new GLB out, ~0.1–4 s each): applies transforms, joins into one object, welds, deletes loose/zero-area geometry, makes normals outward, decimates to `--max-tris`, smooths by angle with weighted normals (fully flat-shaded low-poly sources stay faceted), fixes cm/mm units (`--height M` forces), puts the origin at bottom centre, and packs textures at ≤1k. `--bake-ao` adds an AO map on UV1 (assets.js keeps it in toy mode). `--style toy` gives matte soft colours. Rigged models are skipped.
  `blender -b --factory-startup -P reelkit/tools/blender_cleanup.py -- IN.glb [more] [--bake-ao] [--style toy]` → `IN.clean.glb` (original kept), or `python3 reelkit/tools/fetch_real.py clean <path|catalog id> …`.

## Audio (`reelkit/audio/sfx.py`, `reelkit/audio/voicebuild.py`; rules: `.claude/skills/make-reel/sound.md`)
- `sfx.get(name, gen=, dur=)`: library (assets/sfx, 502 sounds incl. `retro_*` pyfxr game sounds) → shared ElevenLabs cache (assets/sfx/generated, 76 imported from earlier reels) → generate once. `sfx.Track(__file__)` = a reel's SFX bus with cut/wt/add/bed/whooshes/write.
- `voicebuild.build(__file__, NARR, split=, pause=)`: the narration builder (cached clips, offline check with VOICE_OFFLINE=1). Templates: reelkit/templates/voice.py + sounds.py; reference reel: reels/foodcoma.

## Sets (`reelkit/sets/`, gallery: sets/gallery.html)

- Playground: `swings(E, parent)` in `reelkit/props/swings.js` returns a double swing frame with a ground-centre pivot.
- `trees.js` → `makeTree(E, {preset: oak|pine|bush|dead|autumn|birch, seed, height, style: 'roblox'|'real'})` (ez-tree based; moved from lib/ 2026-11-26).
Check any set or prop on its own: `reelkit/set_preview.sh <set> [out.png] [call=night look=night fn=makeX 'opts={...}']` → 2x2 sheet (front, 3/4, top, eye level with a scale character) in ~3 s, written to `reelkit/sets/previews/<set>.png`. Read it after every set edit. Interactive: `node reelkit/serve.mjs` then `localhost:8002/reelkit/player.html?set=<set>&call=night&look=night` (orbit, Copy camera).
- bedroom.js, classroom.js, coast.js, highway.js, living_room.js, room.js, shops.js, suburb_night.js, terrain.js, splat.js, props.js — the original kit
  - `suburb_night.js` is also the daytime "In this town" street: `mood('day'); SUB.lampsAll(0); SUB.allPorch(false)`.
- dining_room.js — `await makeDiningRoom(E, {x, z, perSide, tableLength, food, cards, mood: 'day'|'night', view: 'day'|'night'|'none', sampler, banner})`:
  Thanksgiving dining room (long clothed table, chairs + place settings, turkey/pies/mash/gravy boat, chandelier, damask walls, windows,
  wall sampler with your text); helpers `sitAt(c,i)`, `seatW(i)`, `dw()`, `chand()`, `light({cold})`. Harvested from reels/thankful (2026-11-25), used by reels/foodcoma.
- feast_props.js — `makeCouch` (`collapse(k)`: legs snap, frame hits the floor), `makeExplodingChair` (`creak(k)`, `explode(t)`: parts + splinters),
  `makeSilverPlatter` (garnished oval tray), `makeAirHorn`, `makeRosemary({needle, glow})` (stays green in a cold grade), `makeRoll` (dinner roll),
  `makeRoastTurkey({sweats})` (glossy golden roast with wing-arms + drumsticks with paper frills; optionally wearing sweatpants). reels/foodcoma.
- home_props.js — everyday-home gag props (reels/thermo, 2026-11-25; thumbnail = `home_props` in sets/gallery.html): `makeThermostat` (`set(n)` redraws a
  glowing number, blue/green/orange/red by temperature), `makeStandFan` (`spin(T)`), `makeSpaceHeater` (`heat(k)` coil glow), `makeStormCloud`
  (`grow(k)`, `flash(k)`) + `makeBolt` (lightning), `makeIgloo`, `makeTapeLine` (`set(k)` unrolls) + `makeTapeRoll`, `makeSpatula`, `makeIceBlock`
  (see-through, icicles; freeze a character in it), `makePopcornBowl` (`burst(t)` kernels fly out), `makeFlashlight` (+ light cone), `makeBeachTowel`,
  `makeSnowDrift`, `makeSandPatch`. Indoor beach/igloo "split room" dressing is built from these in reels/thermo (SPLIT group).
- living_room.js with `furniture:false, stairs:false` + your own sofa against the back wall facing +z (reels/thermo) gives a front-on sofa set;
  add a ceiling plane (`castShadow` off) when the camera sits high so the sky doesn't show over the walls.

- **Real-city background plates** (`sets/plate.js` + `reelkit/plate.mjs`, reels/santacon 2026-12-12): a still of real Manhattan from
  Slop New York (MIT, WebGPU; vendored by `reelkit/tools/fetch_slop_newyork.sh` into gitignored `assets/vendor/`) sits behind our cast.
  `reels/<name>/plates.json` lists cameras in the city frame (metres, x east, z south, origin 5th Ave x 42nd St; e.g. Third Ave x = 621.9,
  34th St z = 640.5); `reelkit/lock.sh node reelkit/plate.mjs <name> [--only=a,b] [--force]` shoots them to `plates/<key>.jpg`.
  In the scene: `const PL = await makePlates(E, {story, origin: [mx, mz]})`, then per shot `PL.use(key, {fov, yaw, pitch, focus})` (the camera
  may only turn and zoom, never move), `put(c, ...PL.W(mx, mz))`, `PL.contact(c)` for a ground shadow. Our meshes always draw in front.
- `sets/station.js`: `makeStation(E, {x, track, board, notice, outdoor, name, cars})` commuter-rail platform with a Polyfork train car:
  underground (ceiling strips, columns, hanging track sign, departure board, notice panels) or outdoor (name signs, lamp posts).
  `textPanel(E, parent, lines, {w, h, bg, fg, font})` = any flat sign with canvas text.
- `chars/santa.js`: `makeSanta`, `makeMrsClaus` (glossy black trousers), `addSantaHat`, and `makeSantaCrowd(E, {count})` (instanced box
  Santas, thousands; `layout(fn)` once, `show(T, {n, bob, turn, sway, dx, dz, fn})` per frame).

- `props/sandworm.js` (reels/dunesday, 2026-12-17): `makeSandworm(E, {n, r, seg, taper})` → `pose(pts, {open})` / `along(curve)`, ridged segments + three-petal toothed mouth (giant worm or tiny heads); `makeWormBucket` (two-headed popcorn tub, `aim(target, k, T)`), `makeThumperBucket` (`thump(T)` returns 1 on impact).

## Cast options (`reelkit/cast.js`)
Characters are options, not a fixed family: a reel picks the ones it needs, renames them and restyles them
(skin, hair, outfit, colours) through `opts`. Nothing about one reel's family carries into the next unless the script wants it.
- `castOption(E, kind, opts)` (reels/thermo, 2026-11-25): kinds `girlfriend` (long wavy hair, cardigan), `boyfriend` (messy hair, tee),
  `neighbor_man` (hoodie), `neighbor_woman` (bun, glasses, cardigan), `kid`, `grandma`, `dad`, `mom`. Override `skin` ('TAN'|'YEL'|... or hex),
  `hair`, `hairColor`, `outfit`, `col` (outfit colours), `shoes`, `scale`, `glasses`. Gag layers (three hoodies, sweat patches, beanie,
  sunglasses, hair-in-the-mouth strands, blush) stay in the reel as transient groups on `c.root`/`c.headGroup`.

## Shot helpers (`reelkit/shots.js`)
- `makeShotKit(E)` (reels/thermo + foodcoma, 2026-11-25): timing helpers `cutOf`, `lineEnd`, `wordT(shot, /^WORD$/i)`, `sub(lt, [t1,t2])` (sub-cuts
  that also settle camfx), `scriptCaptions(HI, {map})` (caption words from the script + number map like `{'SEVENTY-TWO':'72°'}`, sets keyword kicks);
  camera grammar `insert(p, {dist, yaw, push, f})` (prop/screen insert), `topDown(c, {h, rot, push, f})` (couple-in-bed overhead, floor plans),
  `twoShot(a, b, {dist, dy, push, f})`, `orbit(c, {r, h, a0, a1, f})`.
- Loop tail pattern (reels/thermo): after the last line, cut back to the opening frame (`hookA(T, t)`) under a light end card so the last frame
  matches the first (check.py loop seam 79 → 52).

## Camera moves (`reelkit/look/camera_moves.js`)
20 named moves ported from sirioberati/ai-filmmaking-camera-control-seedance-2-5 (MIT; licence text at the top of the file).
`const M = makeCameraMoves(E.THREE, E)` → `M.<name>(E.camera, f, {target, from, size, dist, height, fov, hold, ease, box, ...})`.
`f` = the shot's 0..1 progress (or `M.win(lt, t0, t1)` to finish early). `target` = a character, a prop Object3D (framed by its
bounding box, 9:16-aware) or a Vector3. `from` = yaw (0 = in front; relative to a character's facing, like `E.fr`). Sizes are
`E.fr`'s (`wide|full|med|close|xclose`); 70° FOV unless the move is about the lens. Moves set the base camera only, so camfx still
adds the cut settle, wobble, whips and kicks. `box: THREE.Box3` clamps the camera inside a room. Each returns `{pos, look, fov, roll}`.
- `pushIn`: med → close push for the realisation (`dutch` adds roll). From CAM03/38/27.
- `pullBack`: close → wide with a lift, for isolation or revealing the room. From CAM04.
- `dollyZoom`: FOV 70 → 30 while the camera backs off, so the subject's size holds (`reverse`). Use it once per reel. From CAM05/40.
- `orbit`: orbits at a held size, `a0..a1` rad. From CAM06, OBJ02.
- `arcRise`: ~70° arc while rising, med → full, for the end of a beat. From CAM25/41.
- `craneUp` / `craneDown`: rises and tilts down for release, or descends to an eye-level medium for arrival. From CAM07/22 and CAM08.
- `panReveal`: a fixed camera pans from empty set (`look0` or `pan` rad) onto the subject. From CAM21.
- `tiltReveal`: a low fixed camera tilts from the feet or base up to the face or top (`down:true` reverses it). From CAM19, OBJ11.
- `whipPan`: hold, whip onto the subject at `at` over `w` (~0.35 s), then hold. Returns `blur`; set `E.gl.style.filter` in `after`. From CAM13.
- `topDown`: an overhead drop with a rotating frame (`h0/h1`, `rot0/rot1`, `look`), for beds, tables and floors. From OBJ06/15, CAM42.
- `heroRise`: the lens near the floor looks up, then a short arc and rise for the hero beat. From CAM29, ACT06.
- `overShoulder`: over `over`'s shoulder onto `target`, closing in (`side` ±1). From CAM12/35.
- `turntable`: a product spin that enters fast and brakes on a cubic onto the beauty angle (`spin:'object'` turns the prop; `ry`, `turns`, `stop`). From OBJ16, PRD06.
- `fpvGlide`: a low, banked glide along `path` (world points; auto if omitted) that settles on the subject. From CAM16, ONE03, OBJ09.
- `truck`: a sideways slide with the aim held, for parallax (`parallel:true` makes it a truck past). From CAM11, OBJ04, CAM37.
- `rackDolly`: a slow slide past `fg` while the focus pulls to the subject (`rackAt`, `rackDur`). It needs E and a strong DOF. From OBJ07, CAM37.
- `handheldDrift`: the operator's slow body drift plus a slight creep (camfx adds the tremor). From CAM14/47.
- `crashZoom`: a wide hold, then a snap zoom onto the face, then a hold for shock or a punchline. Give the shot ≥2 s. From OBJ10, ACT03.
- `leadWalk`: the camera backs up ahead of a walking character. From CAM10.
```js
import {makeCameraMoves} from '/reelkit/look/camera_moves.js';
const M = makeCameraMoves(E.THREE, E);
const shots = {
  gasp(lt, f) { put(HER, 2, 1, 0); face(HER, 'shock'); M.pushIn(E.camera, f, {target: HER, from: .25}); },
  pie(lt, f) { M.turntable(E.camera, f, {target: PIE, spin: 'object', ry: -.4}); },
  reveal(lt, f) { M.pullBack(E.camera, f, {target: HER, box: new E.THREE.Box3(E.V(282, .6, -13), E.V(318, 40, 60))}); },
};
```
**Vary the camera.** Pick a mixed set of moves for each reel: push-ins for realisations, an orbit or arcRise on the turn, a crashZoom on
the punchline, topDown or craneDown to establish, turntable or tiltReveal for prop inserts, and handheldDrift for tense talk. Don't
put the same push-in on every shot. Spend the heavy moves (dollyZoom, crashZoom, whipPan) once each.
Demo + contact sheet: `reelkit/look/camera_moves_demo.html` (`?move=<name>`, `?fx=0` for the base camera; move i plays at t = 3i..3i+3).

## Faces, poses, looks (`reelkit/chars/`, `reelkit/look/`)

- `E.subject(obj, 'label')` / `E.outline(obj)` (`look/subject.js`): declare what a shot is about (checked by
  `subject_check.mjs`), and a black toon outline for small or low-contrast hero props.
- chars_detail.js (hair/outfits), chars_face.js (toy faces, opt-in), grade.js (grades), particles.js, mocap.js, daycounter.js
- legwear.js — `addLegwear(E,c,{jeans,sweats})` → `set('jeans'|'sweats'|'off')`, `button` (pops off), `front(z)`, `stretch(k)` (waistband gag);
  `addBelly(E,c)` → `set(size, rideUp)` (shirt rides up, belly button), `frontZ(y)`; `glaze(E,c,on)` roast-glaze a character. reels/foodcoma.

- Paper-cutout 2.5D (`reelkit/cutout/`, 2026-12-20; README there): `cutoutCast(E).make('dad'|'mom'|'kid'|'neighbour'|'oldman'|{...})` = flat code-drawn billboard puppets for the 3D sets (`setFace` with 10 moods, `talk(t)`, auto blink, `idle walk run point armsUp wave slump shrug`, `CUT.fr`, `CUT.tint`); `applyCutout(E)` (`look/cutout.js`, opt-in) = toon sets + full-res boiling ink outline + paper grain + `neverStill` camera drift. Gallery: `reelkit/cutout/gallery.html`.
- pixel2d game HUD (`reelkit/pixel2d/hud.js`, pixel2d reels only): `skipButton` (ring fill), `quest` (ticking tracker), `bar` (shakes when low), `hotbar` (sliding selection, 13 code-drawn icons), `prompt` (Press [E] over a character), `achievement` toast, `xp`; all driven by `t`, kept inside the phone-safe area and above the captions. Gallery: `reelkit/pixel2d/hud_gallery.html`. v2 (skipcutscene): `nameplate` (name + LV, level-up tick, greyed when gone, health strip), `speech` (typed box, cut off mid-word), `menu` (settings toggles), `buttons` (choice row, locked padlock), `achievement` `ramp` colours.
- pixel2d dinner close-up props (`story_props.js`, skipcutscene): `tableFront` (near table edge for bust shots), `kidsTable`, `shrimpRing`, `gravyBoat`, `gravyHeld` (two hands), `beerCan({big})`, `memorialCandle`, `bigChair` (empty seat), `btcScreen`, `scopeIcon`; `bust.js` looks gain `hat: 'cap'` and `old: true` (age lines)

## Story-specific (stays in the reel's scene, not harvested)
- creatures and one-off gag props, unless a second reel wants them

## Realistic renderer (`reelkit/real/`, README there)
- Any reel scene, path-traced in Blender instead of drawn by three.js: `reelkit/real/real.sh <name> --at 3,6`. Blocky cast comes
  out as real-looking toys; `people.py` adds realistic humans (stills only so far). First used: reels/coffeechat look test.
- sets/cafe.js: `makeCafe(E, {table, tableR, seatX})` brick cafe with window light, counter, two-top table (`seats`, `top`), and
  `makeTakeawayCup(E, {name, h})` paper cup with a handwritten name. Works in both renderers.

- sets/campus.js: `await makeCampus(E, {x, name})` university quad (brick hall, clock tower, lawn with real blades, big trees) with a
  ceremony stage (`STAGE`, `banner('A|B')`, `pod`). sets/datacenter.js: `makeDatacenter(E, {x, sign})` server aisle whose power dies row by
  row (`power(k, T)`), a labelled power strip and plugs (`makePlug`), and a hall with one big machine (`core(k, 'WAKING UP|04:00')`).
  sets/gym.js: `makeGym(E, {x})` two treadmills and a mirror wall. Each returns `real`, its light for the realistic renderer. reels/coffeechat.
- Photographed sky: `E.real.world = {hdri: 'assets/hdri/<file>.hdr', k, turn}`. Several sets in one reel: hide the ones a shot doesn't use
  (`PLACES` in reels/coffeechat), so Blender loads less.

## Realistic sets (style: realistic reels only; metres, PBR/scanned props)
- real_dining.js — `await makeRealDining(E, {mood, seats, food, kitchen, x, z, wallpaper, wainscot, cloth})` (2026-11-25, harvested from
  experiments/kitchen_test/real.html, the approved look; first used by reels/lastslice). A full dining room (5.6 × 4.6 × 2.7 m, all four
  walls: damask wallpaper over dark panelled wainscot, skirting/chair rail/crown, left window = key-light source + back window with soft
  outdoor glow and drapes, sideboard + oil lamp + wine + jug, picture frames, plant, three brass sconces, door, kitchen nook through the
  right-wall doorway) around the Poly Haven checked-cloth table. `mood`: 'day' (approved values) | 'golden' | 'candle' | 'night' (key/rim/hemi/
  HDRI env/exposure/candle/practicals/window sky/DOF). `seats`: 0/2/4/6/8 chairs with plate, fork, knife, napkin, glass. `food`:
  'thanksgiving' | 'dessert' | 'empty' | [ids or {id, x, z, width, height, name}]. Every prop is sat on its surface by bbox (no floating, real sizes).
  Handles: `top`, `TC`, `TL/TD` (table half length/depth), `seats[i] = {p, ry, chair, plate, fork, knife, napkin, glass}`, `food.{pie, slice,
  pumpkin, candles, basket, buns, apple, pear, pom, tapers[], candlesticks, sweetPotatoes, woodPlate, jug, wine}`, `lights.{key, rim, candle,
  sconces, lamp, kitchen}`, `setMood(m)`, `lens(strength)` (DOF for the current camera; call after cam()), `flicker(T)`, `place(id, {height|width,
  x, z, ry, on})`, `at(x, z)` (table-local → world point on the cloth), `windows`, `sideboard`. Gallery: `reelkit/sets/real_dining_gallery.html`
  (wide, table, food insert, candle mood, both sides, reverse, golden, night; stills: `OUTDIR=… node reelkit/stills.js reelkit/sets/real_dining_gallery.html 1 3 5 7 9 11 13 15 17`).
  ```js
  import {makeRealDining} from '/reelkit/sets/real_dining.js';
  const RD = await makeRealDining(E, {mood: 'day', seats: 6, food: 'thanksgiving'});   // sets camera.near=.01, turns off engine sun/fog
  const shots = {pie(lt, f, T) { RD.setMood('candle'); RD.flicker(T);
    E.cam(E.V(.05, RD.top + .22 - f * .04, .55), RD.at(-.12, .1), 40); RD.lens(1.3); }};   // food insert with a blurred room behind
  RD.food.slice.visible = false;   // named food objects can be hidden, moved, scaled per shot
  ```
- props/bar_props.js — `makeSpritz(E, {drink, height})`: balloon wine glass with an orange drink, ice, orange half-wheel and straw; `userData.liq.visible = false` for an empty glass (reels/figuring).
- `chars/work_wear.js` `hiVis(E, c, {color, stripe, back})` (reels/amazon, 2026-12-20): open-front hi-vis safety vest with reflective bands over any outfit (suit too); `c.hivis.visible` toggles it.
- Outfit `fleecevest` (chars_detail.js): grey fleece zip vest over a button-down, for finance / Murray Hill guys. `col: {vest, shirt, pants, zip}`.
- props/gym_props.js — `makeReformer(E, {glow, transient})`: hand-built Megaformer-style Pilates reformer (rails, platforms, sliding carriage via `userData.slide(k)`, yellow/grey springs, handlebars, blue under-glow), ~11 studs long along x (reels/figuring). Reads best from above; from the side it looks like a bed frame.
- props/real_props.js — procedural metre-scale props where Poly Haven has no scan (reels/lastslice): `makeFork`, `makeKnife`, `makeServer` (pie
  server), `makeNapkin({color})`, `makeTaper({h, light})` (wax taper: `set(k)` burns down, `flicker(T)`, `lit(on)`, `tip()`), `makeTupperware()`
  (clear tub + blue lid + masking-tape label; `write(k)` draws "PIE" + two underlines stroke by stroke), `crumbs({n, r, seed})`, `sitOn(obj, y, THREE)`,
  `makePieDish({r, depth, color, glass, leftovers})` (fluted stoneware pie dish with speckled glaze, `floor` height, `leftovers` crust bits + crumbs).
  Shot grammar from reels/lastslice (in its scene): `held(obj)` + `aim(P, tip, dir, pitch, roll)` = hands-free cutlery whose handle leaves the frame;
  a wedge "cut" = slice clone scaled across its width and swung about the tip (no hollow cut faces); a real crumb = the slice scaled to 1 cm.
- Fetched for it (all CC0, `--clean --bake-ao`, keepMaterials): real/polyhaven/{dining_chair_02, hamburger_buns, sweet_potato, wicker_basket_01,
  wine_bottles_01, jug_01, wooden_candlestick, food_pears_asian_01, food_pomegranate_01, fancy_picture_frame_01, painted_wooden_cabinet,
  vintage_oil_lamp, carved_wooden_plate, potted_plant_02}, real/oga/{chicken-breast-and-potatoes, plate-with-food}.

## Realistic props (for the realistic style only)
**Rule: only on reels whose `script_notes.md` says `style: realistic`. Roblox reels (and clay / lowpoly) keep the low-poly
packs** (`findAssets`, `fetch_polyfork.py`); never mix scanned props into a blocky scene.

Fetch on demand with `reelkit/tools/fetch_real.py` (one model when a reel needs it; never bulk-download a catalogue):
```
python3 reelkit/tools/fetch_real.py search "apple" [-n 10] [--source polyhaven|oga|sketchfab|all]   # source:id, title, licence, tris, preview
python3 reelkit/tools/fetch_real.py get polyhaven:food_apple_01 oga:<page-slug> [--tex 1k|2k] [--max-tris 60000]
python3 reelkit/tools/fetch_real.py credits reels/<name>     # CC-BY credit lines for the caption (CC0 needs none)
```
- `get` → `assets/real/<source>/<id>/<id>.glb` + catalog id `real/<source>/<id>` (tags realistic, pbr, source, title words;
  licence string = licence + author + page URL). Already catalogued → skipped (also maps an older hand-made entry for the
  same page, e.g. `oga:pumpkin-0` → `oga/pumpkin-real`).
- Normalised by headless Blender (`reelkit/tools/real_normalize.py`): one mesh, transforms applied, decimated over
  `--max-tris`, textures ≤1k JPEG (PNG only with alpha), origin bottom centre, +Y up, real-world metres. Warns over 8 MB.
- `get … --clean [--bake-ao] [--style toy]` also runs `reelkit/tools/blender_cleanup.py` before the catalog entry is written. If the clean-up fails it falls back to the normalised GLB, and `--style toy` adds tag `toy`. The Sketchfab path goes through the same step, so it works once `SKETCHFAB_TOKEN` is set.
- `E.A('real/polyhaven/food_apple_01', {height: 0.6})` keeps the PBR maps automatically (catalog tag `realistic`);
  `{toy:true}` forces the toy look, `{keepMaterials:true}` keeps materials on any other asset.
- Sources: Poly Haven (CC0, best quality, ~520 scans; search filters the index locally), OpenGameArt (CC0 only; search is
  best-effort HTML and mostly returns low-poly packs, so `get oga:<slug>` from a page you found is the reliable path),
  Sketchfab (needs `SKETCHFAB_TOKEN` in `.env`; CC0, or CC-BY 4.0 with `--allow-ccby` → run `credits` for the caption).
  Smithsonian Open Access is a stub until there's an `SI_API_KEY` (api.data.gov).
- Fetched so far: `real/polyhaven/dining_table` (618 KB, 1k tris), `real/polyhaven/food_apple_01` (468 KB, 7k tris),
  `real/polyhaven/brass_candleholders` (4.2 MB, 42k tris; three candlesticks with candles + flame cards).
- `oga/pumpkin-real` — scanned-look PBR pumpkin (CC0, OpenGameArt), 920 KB GLB (welded + subdivided), 1K colour/normal/roughness. `E.A('oga/pumpkin-real',{height:...})`.
- Poly Haven CC0 models (api.polyhaven.com, 522 scans): dining_table, dining_chair_02, brass_candleholders, carved_wooden_plate, apples, pomegranate, sweet_potato, croissant, buns, pot_enamel_01, tea_set_01, wicker_basket_01. No pumpkin there.
