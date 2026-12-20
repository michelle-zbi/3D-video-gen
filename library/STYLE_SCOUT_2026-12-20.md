# Style scout, 2026-12-20

Which new visual styles to try next to the 3D blocky look and the pixel2d look (homeforxmas, 58% watched, account best).
Research only: nothing was rendered. `ig_stats.py discover` was rerun today (it rewrote `library/discover.csv`/`.json`).

## What our own outlier list says about style (library/discover.csv, pulled 2026-12-20)

- **stickman.deadzone is not stick-figure animation.** Its 806k-like outlier ([Dg4doKEoezz](https://www.instagram.com/reel/Dg4doKEoezz/),
  106x, 6.5M views) is Roblox avatars filmed in-game with a phone-camera UI, texts and handwritten letters cut in (`library/refs/ref3/sheet.png`).
  What carries it is the emotional twist, not the look.
- **cipher_shorts runs game-mechanic premises with game UI on screen.** The Skydiving ([DhGjIQJSNLr](https://www.instagram.com/reel/DhGjIQJSNLr/),
  764k views, 84x) has a persistent top bar of item icons with a red selection circle that moves as choices are made
  (`library/refs/ref4/sheet.png`). Other outliers from the same account: Escalators Cost $1 Per Step
  ([DhE_nkBR1Pe](https://www.instagram.com/reel/DhE_nkBR1Pe/), 405k, 45x), Press E to ... ([Dg9TvPmqVeE](https://www.instagram.com/reel/Dg9TvPmqVeE/),
  99k, 11x), Tap the Photo (156k, 17x), The Button (75k, 8x). Real Drew ([DhJFrTlyxkc](https://www.instagram.com/reel/DhJFrTlyxkc/), 422k, 115x
  today) draws glowing neon line art in the air over the 3D scene (`library/refs/ref5/sheet.png`).
- **visualizemy_'s low-poly tutorial** (366k views, 353x) is a tutorial, not a story, and its story reels get a median of ~5 likes
  (REFERENCES.md ref1). The look did less of the work than the giveaway did.
- yastor200 ("What if you could stop time", 18.5M views, 48x) and the "In this town" accounts (rearend_stories 16M, studgang.tv 5.2M) are
  all still Roblox-style 3D. No outlier in our list uses MS Paint, claymation or text-message-only visuals.

## What the web says (December 2026)

Evidence quality is poor overall: most "trend" pages are AI-tool vendors selling a generator. The best hard numbers found:

| style | evidence | strength |
|---|---|---|
| **2.5D cutout**: flat 2D characters (ball/bean heads, drawn faces, thick ink outline) moving through 3D sets, camera always moving | [@caesarscales on X, 2026-11-24](https://youmind.com/landing/x-viral-articles/viral-25d-stickman-claude-kit) (368K views, 3.3K bookmarks): frame study of an unnamed channel with "100M views in the past 30 days averaging 8M views per vid", 6 posts a week, one video at 32M. Findings: 96.6% of frames have motion, camera moves on 83.5%, no hard cut in the median video, picture changes about every 2.1 s, something new about every 1 s, ~3.67 words/s narration, face expression changes every 0.3-0.8 s. Second source: [a tutorial transcript](https://sozai.app/transcript/tried-making-viral-cartoon-shorts-using-only-claude/index.md) on a ball-head/bean-body 3D cartoon channel: 31M views in about two weeks on one video, 75M views in 7 days, 22 of 40 sampled shorts over 1M. Both describe building it with code (characters drawn on an HTML canvas, camera paths in three.js), which is our stack. | strongest found; unnamed channel, numbers second-hand |
| **Game UI / HUD shorts** (quest tracker, item bar, "Press E", achievement pop-ups) | Our own list: cipher_shorts outliers above (84x, 45x, 11x). Web: YouTube's Dec 2026 "GTA 6 In Real Life" trend, game moves acted out in everyday life ([anijam roundup](https://www.anijam.ai/blog/youtube-shorts-trends/), no numbers). A general search for HUD/achievement-popup shorts found no independent trend data ([search notes: Nerdbot](https://nerdbot.com/2026/01/26/what-makes-a-game-streamable-in-10-seconds-designing-moments-that-work-for-shorts-and-reels/), [Know Your Meme, modern game parodies](https://knowyourmeme.com/memes/but-its-a-modern-game)). | medium: in our niche, measured by us |
| **Phone-screen / text-message story** | [TechCrunch, 2025-05-07](https://techcrunch.com/2025/05/07/the-web-series-is-back-only-this-time-theyre-tiktoks): a fake-chat TikTok series got nearly 100M views over five videos. Vendors claim "hundreds of thousands to millions" per post ([ghostshorts](https://ghostshorts.com/blog/how-to-go-viral-with-fake-text-videos-2026), [hooked.so trend page](https://www.hooked.so/trends/tiktok/chat_message_stories)). Our ref3 (806k likes) cuts to texts and letters at its emotional beats. | medium-weak; old + vendor numbers |
| Stick-figure storytime | Standing genre, no December spike found ([scenema guide](https://scenema.ai/articles/stick-figure-animation), [TikTok discover page](https://www.tiktok.com/discover/stick-figure-story), top clip ~24.6K likes). AnimatedShortsYT: 156M lifetime views, 209K subs at 2026-12-17 ([vidIQ](https://vidiq.com/youtube-stats/channel/@animatedshorts-vid/)). | weak |
| MS Paint / crude doodle | Long-form explainers only: The Paint Explainer ~1.9M avg/video, Simple Paint ~821K ([OutlierKit](https://outlierkit.com/channel/thepaintexplainer), [OutlierKit](https://outlierkit.com/channel/simplepaintofficial)); no Shorts numbers. | weak for Shorts |
| Claymation / stop-motion look | Big-brand holiday ads ([Levi's, Creative Bloq](https://creativebloq.com/news/levis-stop-motion-masterpiece-is-a-lesson-in-christmas-advertising), [e.l.f.](https://creativebloq.com/features/e-l-f-s-stop-motion-christmas-ad-is-a-win-for-human-creativity)); AI-claymation how-tos ([Opus](https://www.opus.pro/blog/claymation-ai)). No view counts. Seasonally right. | weak, but cheap to try |
| PS1 / low-poly | Real in games ([Generation Amiga, 2026-08-15](https://www.generationamiga.com/2026/08/15/from-low-poly-models-to-warped-textures-why-ps1-graphics-are-back/), [TechRadar](https://techradar.com/features/playstations-retro-filter-confirms-it-early-3d-aesthetics-are-chic-now)); PS2 filter "in its final stages" ([sabukaru](https://sabukaru.online/articles/artificial-nostalgia-behind-the-trending-ps2-filter)). **We already have it**: `reelkit/look/pixel.js` (`createReel({pixel: {...}})`, used by `reels/homeforxmas_pixel`). Not a new build. | weak; already built |
| Editing aesthetics list (May 2026) | [Opus, 11 aesthetics](https://www.opus.pro/blog/editing-aesthetics-dominating-short-form-2026): brainrot stack, POV scenario, etc. No animation style, no numbers. | none |

## Proposals (ranked)

### 1. Paper-cutout 2.5D ("cutout")

**Look.** Flat, hand-drawn-in-code characters (round head, simple drawn face, thick dark ink outline, paper-white fill
with one colour accent per person) stand in our existing 3D sets as billboards, while the camera drifts and pushes all the time.
Faces swap expression every half second or so and props stay 3D, so it reads as a cartoon with real depth.

**Evidence.** The strongest numbers found tonight: 100M views in 30 days / 32M on one video (X frame study, 2026-11-24) and
31M in two weeks / 75M in 7 days (tutorial transcript), both for this flat-character-in-3D-set look, both built in code.
The frame study also gives us a checkable rulebook (motion in 96% of frames, camera moving 83%, new thing every ~1 s, ~220 wpm).

**Not a copy.** Make our own character design: no named channel's characters, no white bean silhouette clone. Ours: chunky
round heads with the pixel2d family's colour accents (Santa hat for `you`, mom's cardigan colour, etc.), wobbly hand-drawn
ink (boil the line 2-3 px every 3 frames), paper grain fill.

**Build (about 5-6 h).**
- `reelkit/cutout/chars.js` (new): canvas-drawn character → `THREE.CanvasTexture` on a plane, cylindrical billboard (yaw to camera);
  layers for body, face (mood set reused from pixel2d `chars.js` moods: smile happy shock tired angry sad talk), arms as separate
  rotating planes, mouth flaps from word times (`SK.wordT`). Shadow blob on the ground. ~3 h.
- `reelkit/look/cutout.js` (new): opt-in post look for the 3D sets: toon shading + full-res ink outline. Lift the depth/normal
  outline from `look/pixel.js` (it already has depth outline + crease lines) and run it at 1080 without the low-res step. ~1.5 h.
- Camera: `look/camera_moves.js` already has drifts/pushes; add a "never still" default (slow push + sway on every shot). ~0.5 h.
- Sets/props: the existing 3D kit (`sets/suburb_night.js`, `living_room.js`, `highway.js`, catalog props). No new set work.
- Preview through `prop_preview.mjs`/`set_preview.sh` under `lock.sh` like any hand-built piece.

**Best premise: P5 batteries.** The chain (remote → smoke detector → car → the town's traffic lights → satellites) needs five
real places and a lot of props, which the 3D kit has and pixel2d does not. Flat faces keep the kid/parent expressions readable
at phone size, and the "constant camera move through 3D" sells each scale jump. It also runs the open F3b experiment.

### 2. Game HUD overlay ("Christmas: the game")

**Look.** The reel plays as if it were a video game: a quest tracker top-left ("OBJECTIVE: survive dinner 0/1"), a health or
patience bar, an item hotbar with a selection ring, "Press [E] to ..." prompts on objects, achievement toasts and a
"SKIP CUTSCENE (hold X)" button with a filling ring. Works on top of either look (3D blocky or pixel2d), so it stacks with what
already performs.

**Evidence.** In our own outlier list: cipher_shorts' Skydiving (764k, 84x) keeps an item-bar HUD on screen the whole reel;
the same account's game-mechanic premises (Escalators $1 per step 45x, Press E 11x, Tap the Photo 17x). On YouTube, the
Dec 2026 "GTA 6 in real life" trend is game moves acted out in everyday life. No independent data on HUD overlays as such, so
this is the weaker evidence of the top two, but it is measured in our niche.

**Not a copy.** All HUD art drawn in code, generic shapes (no real game's fonts, icons or layouts; no GTA/Fortnite/Roblox UI).
Use the pixel2d chunky display font for the pixel version and `FONT_B` for 3D.

**Build (about 3 h, cheapest of the three).**
- `reelkit/look/hud.js` (new): widgets drawn on the `overlay.js` canvas (`makeOverlay` already has nameTag, statPop, type, rec,
  sfxWord, cards; follow the same `{lt, dur}` pop-in/life pattern): `quest({title, steps, done})`, `bar({label, value})`,
  `hotbar({items, sel})`, `prompt({key: 'E', text, world})` anchored to a world point (reuse nameTag's projection),
  `toast({title, sub})` achievement, `skip({hold: k})` button with ring fill, `loading({tip})` card. ~2 h.
- pixel2d variant: the same widgets drawn in art pixels through `P.draw(fn, {ui: true})` with `pixel2d/font.js`. ~1 h.
- Sound: `retro_*` pyfxr sounds already in `assets/sfx` (502 library sounds) for pop-ups and achievements.

**Best premise: P10 Christmas dinner has a "skip cutscene" button.** It is a game-mechanic premise, and the HUD makes frame 1
readable with zero context (the SKIP button on Grandpa's toast), which is the `dunesday` lesson in LEARNINGS.md. Second fit:
P6 the tree is leaning (a lean-angle meter and "WARNING" toast that keeps climbing).

### 3. Phone-screen story ("on your phone")

**Look.** Most of the reel lives on a drawn phone: a package-tracking screen, the family group chat, a maps route, push
notifications stacking up, with short cutaways to the characters. Bubbles pop in to the narration, the delivery date changes,
the map route grows town by town.

**Evidence.** Text/chat stories are a long-running Shorts format (TechCrunch: ~100M views over five videos for one fake-chat
series; vendor claims of 100k-1M per post). Our ref3 outlier (806k likes) cuts to phone texts and a letter at its emotional
beats. Weakest numbers of the three, but it fixes our measured weakness: the hook must be readable in frame 1.

**Not a copy / brand care.** A generic phone and a generic tracking screen drawn in code. No Amazon logo, colours or UI
lookalike on screen (impersonation risk); the narration and caption can say "Amazon". Chat names are family roles ("Mom", "Dad").

**Build (about 3 h).**
- `reelkit/look/phone.js` (new) on the `overlay.js` canvas: phone frame, status bar, `chat({msgs, typing})` (bubbles timed to
  `SK.wordT`), `tracking({date, steps})` with a date that can flip, `notif({app, text})` stack, `map({route})`. `overlay.type()`
  already does typed text. ~2.5 h.
- pixel2d already has a `phone` prop and `bust({hold: 'phone'})` for the cutaways. ~0.5 h glue.

**Best premise: P2 Amazon arrives Dec 27.** Frame 1 is literally the "Arrives Dec 27" screen (already the plan); the arc
(you run deliveries for the town, then run Amazon by Christmas Eve) becomes a tracking screen and a delivery map that keep
growing, ending on mom's text on the 27th.

## Runners-up (not recommended tonight)

- **Claymation pass** (`look/clay.js`: render on twos at 12 fps, per-frame vertex jitter, fingerprint normal noise, matte clay
  materials, warm key light). Cheap (~2 h) and seasonal (Rankin/Bass feel), but no view numbers anywhere. Good P7 fit (Santa).
- **MS Paint doodle**: evidence is long-form only; would need a whole new 2D engine. Skip.
- **PS1/low-poly**: already exists as `look/pixel.js`; use it, don't rebuild it.
- **Neon air-drawing over 3D** (cipher_shorts Real Drew): too close to one creator's signature; skip.

## Recommendation

**#1 for evidence: the paper-cutout 2.5D look on P5 batteries.** It has the largest measured results of any style found
(tens of millions of views per video, 100M in 30 days for one channel), it is made with exactly our stack (canvas-drawn
characters + three.js sets), it reuses the whole 3D set/prop kit, and P5's five-location scale chain is the premise that most
needs 3D sets with readable faces. Cost: about 5-6 h plus Chrome time.

**Fastest win tonight: the game HUD on P10.** About 3 h, stacks on pixel2d (our best watch-through), and gives P10 a frame-1 hook.
If only one build fits tonight's Chrome budget, do the HUD first and the cutout look second.
