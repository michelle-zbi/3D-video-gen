# skipcutscene: script notes (written 2026-12-20, overnight session; script approved overnight by the coordinator, owner asleep)

audience: general
style: pixel2d+hud
format: 2nd-person escalation chain (FORMATS #3) with an emotional turn (PLAYBOOK B5, "skip the hard parts of your life")
named group: adults (25–40) who still go home to a big family Christmas dinner: the kids' table, the uncle, the aunt, the shrimp ring
status: approved overnight (coordinator, owner asleep; owner had OK'd writing and making scripts tonight). Built 2026-12-20. Not posted.

## What it tests

- **Look (new-style experiment):** our 2D pixel-art look (`reelkit/pixel2d/`, homeforxmas: 57.6% watched, account best)
  plus a game-HUD overlay (style #2 in `library/STYLE_SCOUT_2026-12-20.md`). The HUD carries jokes, not decoration:
  SKIP CUTSCENE button with a fill ring, quest tracker, patience bar, nameplates with levels, item pop-ups with rarity,
  achievement and QUEST FAILED toasts, a settings menu, a locked REWIND button.
- **Frame-1 readability** (the `dunesday` lesson in LEARNINGS): frame 1 shows the SKIP button over Uncle Rick at the
  table, and the hook ("Christmas dinner has a skip cutscene button.", 7 words, ~1.4 s) needs zero context.
- **Pace experiment** (open in LEARNINGS): written for ~300 wpm and ~1 s cuts (most lines split into 2 shots at build).
- Game-mechanic premise borrowed as a *kind* from cipher_shorts' outliers ("Escalators cost $1 per step" 45x, "Press E
  to ..." 11x, "Tap the photo" 17x; the Skydiving reel's always-on item bar 84x). Their premises, wording and UI are not used.

## Steps taken

1. Read CLAUDE.md, CRAFT, AUDIENCES, PLAYBOOK, FORMATS, LEARNINGS, REFERENCES (cipher_shorts rows), STYLE_SCOUT, script_lab,
   the Dec 20 premise sheet and `reels/homeforxmas/lines.txt` (house voice).
2. Premise P10 was already generated and scored in the Dec 20 sheet (below); the coordinator assigned it as the HUD-style test.
3. Wrote v1 (emotional "auto-skip" turn) and v2 (comic "credits" turn) with a HUD note per line (`lines_hud.txt`,
   `lines_v2_hud.txt`; `lines.txt`/`lines_v2.txt` are the same with the HUD field cut, because `grade_script.py`
   splits on the first `|` and would count HUD words as narration).
4. `grade_script.py --wpm 300` on both until 0 `!` and 0 `~`. The only flag was a bare "Skip." shot, merged into the
   Aunt Linda line.
5. Rubric-scored both; rewrote v1's weakest criterion (escalation: added a second "Wait." reset on the empty-chair
   line) and rescored.
6. No web searches were run for this script (no network-dependent facts are said aloud except the 1978 blizzard; see
   provenance). Every family detail is model memory or made up, listed below for the owner to strike.

## Premises

From `reels/_premises/2026-12-20.md` (script_lab steps 1–3, scored there; universal x2, hook x1.5, buildable x1.5,
emotional core x1, scale x1; /70, drop < 47):

| # | kind | hook | total |
|---|---|---|---|
| P1 | place/event | You work remote, so you're home "through New Year's." | 47.5 |
| P2 | place/event | Amazon says your mom's gift arrives December twenty-seventh. | 55.0 |
| P3 | place/event | Midtown tourists stop dead in the sidewalk. | 44.0 (drop) |
| P4 | micro-annoyance | One bulb is out, so the whole strand is dead. | 55.0 |
| P5 | micro-annoyance | Your kid's big present says "batteries not included." | 55.5 |
| P6 | micro-annoyance | The Christmas tree is leaning. Just a little. | 50.0 |
| P7 | rule / emotional | If you're awake when Santa comes, you become Santa. | 55.0 |
| P8 | emotional | Grandma's cookie recipe has a secret ingredient. | 45.5 (drop) |
| P9 | news hook | Shortest day of the year, so you chase the sun west. | 44.0 (drop) |
| **P10** | wild card (game-mechanic outliers) | **Christmas dinner has a "skip cutscene" button.** | **53.5** |

P10 was not in the first three (P5, P2, P7). It is made now as the HUD-look experiment because the style scout ranked
it the best fit for the cheapest new style, and the HUD gives it the frame-1 hook.

## The two scripts

| | v1 `lines.txt` ("auto-skip", emotional) | v2 `lines_v2.txt` ("the credits", comic) |
|---|---|---|
| shots / words | 24 / 230 | 22 / 197 |
| length at 300 wpm | ~46 s | ~39 s |
| runner | SKIP button + Grandma's blizzard-of-'78 story | SKIP button + Uncle Rick's "I'm not political, but" |
| turn | auto-skip skips whole years, one Christmas per hold | auto-skip skips your whole life (wedding, kid, colonoscopy, retirement) |
| cost | Grandma's last story, Dad, your kid's childhood; rewind is locked | nine minutes of total playtime |
| ending | you start the blizzard story; your grandson is already holding the button (frame 1 from the other side) | post-credits scene: Rick says "I'm not political, but"; the button reads UNSKIPPABLE |

Both share the first half (hook through `on`), so the build is mostly shared; only the back half differs.

**Pick (before the judge): v1.** Superseded by the hybrid in "Judge pass" below. It scores higher (87 vs 82) on the strength of the emotional core, which is the measured outlier type
("What if you could skip the hard parts of your life?", 16.0x, PLAYBOOK B5; the emotional-twist outliers topping
discover this week). v2 is the safer comedy and the better fit if the owner wants pure semigenius-style rhythm.

## Rubric (PLAYBOOK E, /100), pre-judge self-score

| # | criterion | wt | v1 first | v1 final | v2 | note |
|---|---|---|---|---|---|---|
| 1 | universal premise | 2.0 | 8 | 8 | 8 | everyone has sat through a family dinner; "skip cutscene" is known from games and Netflix "skip intro" alike. Not 10: it's a game mechanic, the rubric's low end |
| 2 | hook | 1.5 | 8 | 8 | 8 | 7 words, picture on frame 1; the consequence (holding it through Rick) comes in line 2 |
| 3 | ingredient stack | 1.5 | 10 | 10 | 10 | v1: loved one, death/cost, twist, rule pays off, early gags, shame (you become the old relative), echo. v2: all but a real loved one |
| 4 | escalation engine | 1.0 | 7 | 8 | 8 | the dinner skips are a list, not a chain; auto-skip is the causal jump (dinner → years → life). v1 rewrite added a 2nd "Wait." |
| 5 | image density | 1.0 | 9 | 9 | 9 | 0 `!`, 0 `~`; "You never heard how the blizzard ended" leans on its QUEST FAILED toast |
| 6 | ending | 1.0 | 9 | 9 | 9 | ≤ 10 words, callback, a picture |
| 7 | emotional core | 1.0 | 9 | 9 | 4 | v1: Grandma's empty chair, Dad's sealed beer; v2 is played for laughs |
| 8 | rule payoff | 0.5 | 10 | 10 | 10 | the button causes the climax in both |
| 9 | comment driver | 0.25 | 6 | 6 | 7 | "would you hold it?" / everyone tags their Uncle Rick |
| 10 | pace fit | 0.25 | 9 | 9 | 9 | 46 s / 39 s at 300 wpm, inside the 30–70 s escalation band |
| | **total** | | **86** | **87** | **82** | ≥ 75 = ready to make |

## Judge pass (2026-12-20)

A cold judge (`judge.md`, did not read these notes) scored v1 85, v2 82, and recommended a hybrid (est. 88). Applied:
v1 skeleton, its six line fixes, v2's colonoscopy beat after `grey`, and "Total playtime: nine minutes" on `off`. The
unskippable-credits ending was not used (a second ending would fight the grandson ending). The pre-judge v1 is kept as
`lines_v1_pre_judge.txt` / `lines_v1_pre_judge_hud.txt`; v2 is unchanged in `lines_v2*.txt`.

| fix | change | why (judge) |
|---|---|---|
| 1 | cut `socks` | weakest gag; Linda already had a line |
| 2 | `on` → "You haven't watched a cutscene since 2006. Auto-skip: on." | narrator's shame; reads for the 45-year-old viewer too |
| 3 | `year` + `again` → "Next Christmas. Rick, Linda, the Wi-Fi. Skip, skip, skip." | both were flat right before the drop |
| 4 | `casserole` → `gravy` "Grandma needs both hands for the gravy boat now." | store-bought casserole too subtle at 1 s; decline now points at the next shot's empty chair |
| 5 | `college` → "Skip. She's eighteen. You ask if she's seeing anyone." | you became Aunt Linda: a laugh and a callback inside the sad stretch, less like Click |
| 6 | `story` + `end` → "You lean in: 'Did I ever tell you about the blizz—'" / "Your grandson holds skip." | fixes the '78 age logic (you weren't alive), mirrors Grandma being cut off and line 2's "So you hold it"; last line 4 words |
| + | `colonoscopy` from v2 after `grey` | the biggest laugh in either version now lands right before the drop |
| + | `off` → "You turn auto-skip off. Total playtime: nine minutes." (knees crack moved to `head`) | v2's PLAYTIME 0h 09m stat as the cost line |

Also from the judge: every on-screen HUD popup is now ≤ 4 words ("ACHIEVEMENT: No Gas Talk", "QUEST FAILED", quest
"Survive dinner 0/1", speech boxes shortened), and each spoken line works without the HUD. To reach ~40 s at 300 wpm,
eight lines were tightened with no beat removed (rick, linda, brandon, wifi, chair, rewind, dad, head).

Result: 23 shots, 203 words, ~41 s at 300 wpm; `grade_script.py`: 0 `!`, 0 `~`.

| # | criterion | wt | judge v1 | hybrid (self-score) |
|---|---|---|---|---|
| 1 | universal | 2.0 | 9 | 9 |
| 2 | hook | 1.5 | 8 | 8 |
| 3 | ingredients | 1.5 | 10 | 10 |
| 4 | escalation | 1.0 | 6 | 7 (still a list of skips up front; the pre-drop stretch now has a laugh) |
| 5 | image density | 1.0 | 8 | 9 (thin `on`/`year` lines and the socks gag are fixed) |
| 6 | ending | 1.0 | 8 | 9 (4 words, mirrors line 2, frame 1 again) |
| 7 | emotional core | 1.0 | 10 | 10 |
| 8 | rule payoff | 0.5 | 10 | 10 |
| 9 | comment driver | 0.25 | 6 | 7 ("you became Aunt Linda", "this is Click") |
| 10 | pace fit | 0.25 | 6 | 8 (41 s, just over the 28–40 s band) |
| | **total** | | **85** | **≈ 89** |

## Where each detail came from

- "Skip cutscene" button with hold-to-skip fill ring, quest tracker, achievements, item rarity colours, level-up
  nameplates, settings toggle: model memory of generic game UI (no specific game copied; all HUD drawn in code)
- Uncle Rick, "I'm not political, but": made up name; the phrase is model memory of a common family-dinner opener, unverified
- Forty minutes on gas prices: made up
- Aunt Linda, "So, are you seeing anyone?": made up name; the question is the coordinator's brief / model memory of the stereotype
- Costco shrimp ring: coordinator's brief; model memory that Costco sells a shrimp cocktail ring, unverified
- Cousin Brandon, 34, still at the kids' table, explaining Bitcoin: coordinator's brief (kids' table, Bitcoin cousin); name and age made up
- Grandpa asking for the Wi-Fi password a fifth time: coordinator's brief; "fifth" made up
- Grandma's "blizzard of '78" story: made up as a story; the Blizzard of 1978 (New England / Great Lakes, Jan–Feb 1978)
  is a real event from model memory, not web-checked. Safe either way: it's Grandma's story, not a stated fact
- Socks from Aunt Linda: made up (cut by the judge; only in the pre-judge file and v2)
- "You haven't watched a cutscene since 2006": made up (judge fix 2; replaced "a gamer since the Xbox 360")
- Grandma needing both hands for the gravy boat: made up (judge fix 4; replaced the store-bought casserole, now only in the pre-judge file)
- Colonoscopy "best feature in the game": made up (from v2)
- Dad's grey beard, his sealed Miller Lite, Grandma's empty chair with a candle: made up
- v2 only: the Olive Garden retirement party, twenty-six tax seasons, eleven in-laws, first colonoscopy, 41,206
  cutscenes skipped, nine minutes playtime, 25-minute credits, "THE SHRIMP RING ... COSTCO" credit line: made up
- No grace / prayer anywhere: owner rule (no religious settings). The "toast" in the brief became Dad's toast with a
  beer, and in v1 it appears only as a greyed "RAISE GLASS" prompt. The candle on Grandma's plate is a memorial, not a church image.

## Notes for the build (pre-build; superseded by "Build" below)

- pixel2d already has `table`, `chair`, `ham`, `plate`, `presents`, `tree`, `fireplace`, `candle`, `phone`, `suitcase`
  (`reelkit/pixel2d/props.js`). Needs: a shrimp ring, a gravy boat (search catalog/Polyfork first per CLAUDE.md;
  pixel props are likely hand-drawn), and the HUD widgets (`reelkit/look/hud.js` + a pixel2d variant, ~3 h per the scout).
- The HUD note per line is in `lines_hud.txt` (hybrid) and `lines_v2_hud.txt` (v2).
- Profanity: two "fucking/fuck" in the hybrid, one in v2. Clean post caption.

## Build (2026-12-20, overnight)

Decisions taken without the owner (recorded here, per the brief):
- **Layout**: 270x480 pixel2d at zoom 2 for every dinner shot (135x240 view, 8 screen px per pixel). At zoom 2 the HUD grid
  is u = 1, so HUD pixels and world pixels are the same size in every shot. Vertical stack per shot: top HUD widget (y 29-66),
  faces (busts, baseline 134), table front with dishes (y 120-154), skip button / hotbar (144-169), captions (1380 px).
- **One backdrop**: a dining-room wall stage (wreath, garland, two night windows, sconces, family photos, tree, a wall clock);
  the camera pans along it per seat (clamped to the wall). Cooler ambient light after Grandma's chair.
- **HUD budget**: at most 2 widgets at any instant (the skip button counts); every popup ≤ 4 words. `>> x40` became
  `FFWD x40` (the pixel font has no `>`). Side quest "Hear Grandma's story" appears on the blizzard skip and fails later as
  QUEST FAILED "Grandma's story".
- **Ageing**: every character keeps its outfit colours at every age. You: Santa hat + red sweater + green scarf throughout;
  hair goes salt-and-pepper (40s), grey + glasses + age lines (60s), white + white beard (81). Dad: bald + navy fair-isle, the
  beard goes brown -> grey on "grey". Grandma: grey bun, glasses, purple snowflake sweater -> white hair at LV 88. Your kid:
  long brown hair + teal sweater at 6 (sits low behind the kids' table) and 18 (main table, phone).
  Grandson: headset + green hoodie (a gamer: he holds skip).
- **Kid size**: busts can't scale without breaking the one-pixel-size rule, so small kids sit lower behind the low kids' table.
- **Voice**: Kokoro am_michael, speed 1.5 x atempo 1.2 (43.25 s, 197 words = 273 wpm incl. pauses; the brief asked ~300:
  faster made whisper lose "Uncle"/"Aunt"/"Miller Lite"). "Miller Lite" voiced as "Miller Light". The story line is cut hard
  after "bliz". Whisper (small.en) misheard several words and dropped a stretch, so `fix_words.py` rebuilds voice.json from the
  script's words (as homeforxmas).
- **Profanity**: "fucking" and "fuck" kept in voice and captions (figuring convention: shown as written, highlighted).
- **Sound**: dinner murmur bed until the empty chair, then room tone only; skip-ring ticks speed up, a retro coin on every
  completed skip; blips/chimes from assets/sfx/ui_pops for toasts, menus, toggles, QUEST FAILED (retro_hurt); wood_crack on
  "knees crack". Music: `bed.py` cuts music/beds/jingle_bells_calm.mp3 at the empty chair (0.35 s fade) -> audio/bed.wav;
  render with `MUSIC=$PWD/reels/skipcutscene/audio/bed.wav reelkit/make_reel2.sh skipcutscene`.

## Build plan (find before you build)

Searches: `node reelkit/find.mjs <thing>` (local catalog + kit) for each piece; the catalog and Polyfork are 3D models,
which a pixel2d reel can't draw, and the CC0 Kenney pixel sheets in `assets/pixel/` (Roguelike indoor, RPG urban, tiny
town, wintery) are a flatter 16-px style that the README says doesn't match the cast. So the order was: pixel2d kit first,
then original code-drawn art in the pixel2d style (palette.js), reusable pieces added to `reelkit/pixel2d/`.

| piece | searched | found | used |
|---|---|---|---|
| dining wall, garland, wreath, windows, sconces, frames, tree, clock | pixel2d props.js / tiles.js | all exist (`T.wall`, `PR.garland/wreath/windowS/sconce/frame/tree`) | kit; clock with moving hands drawn in the scene (needs a time per frame) |
| table, ham, plates, candles | pixel2d props.js | `PR.table` is a top-down 3/4 table, too small for busts; `PR.ham/plate/candle` | ham/plate/candle from kit; new `SP.tableFront` (the near edge, bust scale) |
| family cast (you, dad, grandpa) | pixel2d cast.js | `CAST.you/dad/grandpa` | kit, aged via look overrides |
| Uncle Rick, Aunt Linda, Cousin Brandon, Grandma, your kid, grandson | cast.js | no match | `makeChar` looks (original); new `hat: 'cap'` for Rick, `old: true` age lines in `bust.js` |
| Costco shrimp ring | find.mjs "shrimp": 0 | none (3D or pixel) | hand-drawn `SP.shrimpRing` (+ a 16-px HUD icon in the scene) |
| gravy boat | find.mjs "gravy": 0 | none | hand-drawn `SP.gravyBoat`, `SP.gravyHeld` (two hands) |
| Miller Lite can | find.mjs "beer\|can": 12 (3D Kenney food-kit cans) | not usable in 2D | hand-drawn `SP.beerCan({big})`, generic white/blue can, no logo |
| empty-chair candle | find.mjs "candle": 25 (3D) | `PR.candle` (taper) | hand-drawn `SP.memorialCandle` (pillar on a plate) |
| empty chair | find.mjs "chair": 55 (3D); `PR.chair` (16 px) | too small for bust shots | hand-drawn `SP.bigChair` |
| kids' table | find.mjs "kids table\|card table": 0 | none | hand-drawn `SP.kidsTable` |
| Bitcoin phone | find.mjs "bitcoin\|coin": 16 (3D coins) | bust `hold: 'phone'` | phone from bust.js + `SP.btcScreen` overlay |
| colonoscopy gag | none | none | item card = `HUD.achievement` (blue "RARE ITEM") + `SP.scopeIcon` |
| pause menu, nameplates, dialogue, locked REWIND | find.mjs "pause menu\|menu": 1 (3D restaurant menu) | hud.js had skip/quest/bar/hotbar/prompt/toast | new `HUD.menu`, `HUD.nameplate`, `HUD.speech`, `HUD.buttons`; `achievement` gets `ramp` |

`review.sh`'s asset check flags "BUILT button/table/chair/candle/plate/boat/gas": those are 3D catalog hits, not usable in a
2D pixel scene (homeforxmas_px had the same). No E.subject calls: the subject check is a 3D tool.

## QA (2026-12-20)

- Render: `renders/skipcutscene.mp4`, 1080x1920 30 fps, 43.4 s. First full pipeline 250 s (render step ~38 s at 1080p;
  most of the wall time was waiting for the shared Chrome lock); cached re-renders 30-100 s.
- check.py 93/100 WARN: everything PASS (hook, loop seam, loudness -14.1 LUFS / -1.7 dBTP, captions 100%) except Motion
  82/100 (16/87 weak windows: busts and HUD hold still while a line is read). Added whole-pixel camera drift on the static
  shots (hook, brandon, gravy, chair, rewind, kid, dad, end): 77 -> 82.
- critic --runs 3: 19/23. All three flagged: shrimp ring unreadable, Bitcoin too small, settings menu half off screen on its
  slide-in, Dad's beard still brown when the line says grey; two: knees crack / head of table not shown. Fixed: bigger
  shrimp ring with curled shrimp + "SHRIMP RING" item tooltip, gold B coins pop out of Brandon's phone, menu pops in place,
  Dad's beard greys at 0.12 s with a "!" and the LV tick, a CRACK pop + the family down both sides of the table, ring
  moved off the faces, ON toggle visible ~1 s before its toast, OFF flips on the word "off". Final single cold watch: 21/23
  (2 partly: shrimp ring still needs the caption; Bitcoin coins small).

## Layout pass 2 (lead's note, 2026-12-20 ~00:45)

Lead: faces too small, the bottom ~40% blank floor. Changed: the world now renders at zoom 3 (90x160 view, 12 px per pixel;
a face is ~31% of the frame width), the HUD stays at 8 px through a new opt-in `hudZoom: 2` layer in `pixel2d.js`
(HUD widgets and the scene's stamps draw there). Faces sit at 27-43% of the height, the table top at 55%, the SKIP button
right above the captions (captionTop 1380 -> 1420), and the tablecloth (`tableFront(w, h)`) hangs to the bottom of the
frame, so there is no empty floor. Earlier zoom-2 scene kept in the scratchpad only. Result: check.py 100/100 PASS
(Motion 92), cold watch 23/23 with 1 fix (the settings toast covered the menu; now it replaces it).
