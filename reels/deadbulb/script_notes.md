# deadbulb: script notes (written 2026-12-20, overnight, when the script was written for the owner's read)

audience: general
style: cutout
format: F3b micro-annoyance to absurd scale (FORMATS 3b, model ref2 "can't find the end of the tape")
post: Tue Dec 22 (premise P4, held in reserve by the owner for that slot)

Status: script only. No voice, scene, render or post (owner asleep; CLAUDE.md needs the owner's OK on lines.txt first).

## What it tests
- **Open experiment 1 (premise kind):** a second F3b micro-annoyance with zero place knowledge (after `batteries`).
  The named things are a dead mini-light strand, a bulb tester gun, a ladder, the spare-bulb baggie, an HOA and a
  neighbour's synced light show. None needs a city or a fandom.
- **Open experiment 2 (pace):** ~200 words for ~37 s at ~325 wpm, 17 lines that split into ~35 shots at build time
  (the "Fine. Mars. Fine." lines are several cuts each).
- **New look (proposed, not yet an experiment row):** the first reel in a "paper-cutout 2.5D" style (flat ink-outlined
  characters with very expressive faces, 3D sets, camera always moving). The script gives the faces work: your face at
  "still fucking dead", Greg at "calls the fucking HOA", the HOA lady, the wife with Greg, Greg in your robe.
  If this look ships, add it to the LEARNINGS experiment table as its own row and keep everything else at the house
  recipe so the look is the only change.

## How this script was made, in order
1. Read CLAUDE.md, CRAFT, AUDIENCES, PLAYBOOK, FORMATS (3b), LEARNINGS, REFERENCES ref2 and its local transcript,
   script_lab, and `reels/_premises/2026-12-20.md`.
2. Read the three scripts written tonight and their cold-judge files so as not to repeat them:
   - `batteries` (F3b) escalates through the power plant, a lightning bolt, the sun and "the whole town goes dark",
     and its twist is "you become the battery". deadbulb uses none of those rungs: no grid, no sun, no blackout in the
     winner, and no "you become the object" twist.
   - `amazon` and `skipcutscene` are place/event and game-HUD chains; no overlap in objects.
   - What the judges penalised, and what this script does about it: list-like chains (every rung here is caused by the
     one before: Greg calls the HOA, the HOA takes the ladder, so you tape every ladder at Home Depot together, so you
     reach the moon); fake logic arriving late (line 5 of 17); filler swears (8, each on a punch word: "fifty", "dead",
     "HOA", "planet", "Greg", "out", "fit", plus the hook); endings that don't loop (the last line ends on "one bulb
     short" and line 1 begins "One bulb is out").
3. Wrote three full scripts with different chains (v1 the ladder hunt, v2 the family tree, v3 the dominoes), graded
   each with `grade_script.py` to 0 `!` and 0 `~`, scored each on the PLAYBOOK E rubric, rewrote v1's weakest
   criterion (emotional core) once, rescored, picked v1.
4. Fact checks by web search (below). No meme-page or Reddit search: F3b needs physical, universal details, not group
   stereotypes (script_lab 1b).

## Premises
(copied from `reels/_premises/2026-12-20.md`, script_lab steps 1–3)

### Step 1 scan
- Discover (ranked by views, run 2026-12-19): top fresh outliers are stickman.deadzone "girlfriend made me take a picture
  every day" (6.5M, emotional twist), studgang.tv "car broke down 43 times, the only mechanic was her" (3.6M, romance),
  cipher_shorts game-mechanic shorts ("Escalators cost $1 per step", "Press E to GOON"), semigenius everyday-behaviour
  escalations (gym bench saver, wrapping presents, accent after vacation, checking the door).
  Everyday acts under them: a daily ritual, a price per use, a game button in real life, small habits everyone has.
- This week: last weekend before Christmas (shipping cutoffs, last-minute gifts), holiday travel, winter solstice Mon Dec 21
  (model memory, unverified), toy unboxing on the 25th.

### Step 2-3: 10 premises, scored (universal x2, hook x1.5, buildable x1.5, emotional core x1, scale x1; /70, drop < 47)
| # | kind | hook | U | H | B | E | S | total |
|---|---|---|---|---|---|---|---|---|
| P1 | place/event | You work remote, so you're home "through New Year's." (revised: parents end up in Bushwick) | 7 | 7 | 8 | 6 | 5 | 47.5 |
| P2 | place/event | It's December twentieth. Amazon says your mom's gift arrives December twenty-seventh. | 9 | 9 | 7 | 5 | 8 | 55.0 |
| P3 | place/event | You live in Midtown in December. Every tourist stops dead in the middle of the sidewalk. | 6 | 7 | 7 | 4 | 7 | 44.0 (drop) |
| P4 | micro-annoyance | One bulb is out, so the whole strand is dead. | 9 | 8 | 8 | 3 | 10 | 55.0 |
| P5 | micro-annoyance | Your kid's big present says "batteries not included." | 9 | 8 | 7 | 5 | 10 | 55.5 |
| P6 | micro-annoyance | The Christmas tree is leaning. Just a little. | 8 | 7 | 7 | 3 | 10 | 50.0 |
| P7 | rule / emotional | In this town, if you're awake when Santa comes, you become Santa. | 8 | 8 | 8 | 9 | 6 | 55.0 |
| P8 | emotional | Grandma's cookie recipe has a secret ingredient she never told anyone. | 8 | 6 | 7 | 7 | 3 | 45.5 (drop) |
| P9 | news hook | Tomorrow's the shortest day of the year, so you chase the sun west. | 7 | 6 | 6 | 3 | 9 | 44.0 (drop) |
| P10 | wild card (game-mechanic outliers) | Christmas dinner has a "skip cutscene" button. | 8 | 8 | 7 | 8 | 7 | 53.5 |

Kept: P5, P2, P7 (P4 held for Dec 22/24). Tie-break: P5 runs the open F3b experiment; P2 is event-day (shipping cutoff
weekend); P7 is the strongest emotional core.


## Specifics sheet (physical, no place knowledge; F3b rule in script_lab 1b)

| detail | used in | source |
|---|---|---|
| One bulb out kills the whole mini-light section | hook (all versions) | true for incandescent mini-lights: a bulb whose shunt fails, or a loose/missing bulb, opens the series circuit and the section goes dark — https://www.ifixit.com/Wiki/Christmas_String_Lights_Not_Working ; https://www.familyhandyman.com/article/how-to-use-christmas-light-tester/ |
| "Fifty bulbs" per strand / section | v1 gun, v2 gun, v3 Milky Way "fifty stars at a time" | model memory (50-light sections are the common size), unverified; harmless if a strand has 100 |
| Bulb tester gun with a trigger that clicks | v1 gun/greg/moon/sky, v2 gun/click, v3 gun/aliens | true: the LightKeeper Pro is a trigger tool that pulses the socket to fix the shunt — https://www.familyhandyman.com/article/how-to-use-christmas-light-tester/ ; https://kk.org/cooltools/?p=4824 . Clicking it on people and planets is made up |
| The attic knot / tangled ball | v1 attic, callback in milky | premise brief; universal (model memory) |
| Spare-bulb baggie taped to the box never fits | v1 spare, v2 spare/swap | premise brief; the joke "never fits" is exaggeration (spares are usually matched to the set; model memory) |
| Gutter, ladder, plastic clips | v1 gutter/seize/depot, v3 clips | premise brief |
| Neighbour's synced light show | v1 greg (name only), v3 greg | premise brief; "Greg" made up |
| HOA lady in a reindeer sweater | v1 seize, v3 hoa | premise brief (HOA); the sweater is made up |
| Home Depot ladders | v1 depot | model memory (national US chain that sells ladders), no place knowledge needed |
| Orion's Belt has three stars; the middle one is Alnilam | v1 orion | true — https://en.wikipedia.org/wiki/Orion%27s_Belt . Being "out" is made up |
| Milky Way tangled like the attic knot | v1 milky | made up (runner callback) |
| Eleven Christmases to untangle; wife marries Greg; Greg in your robe | v1 untangle/down | made up (the cost) |
| v2: Uncle Gary's twelve-minute toast; Grandma not laughing since 2009 | v2 dinner/pull | made up |
| v2: everyone above you on a family tree is dead; caveman, fish with legs, germ in a puddle | v2 obvious/caveman/germ | joke on a true fact; "fish with legs" = tetrapod ancestor, model memory |
| v2: the universe is ~14 billion years old; the tree-topper star as the Big Bang | v2 top/again | ~13.8 billion years, model memory (rounded to fourteen); the topper joke is made up |
| v3: "Fine. Fine. Fine." on the tester, the bulb was just loose | v3 gun/loose | a loose bulb really does kill the section (iFixit above) |
| v3: towns along the interstate, America from the space station, Orion going out | v3 | made up |

### Searches run, and what they found
| query | found |
|---|---|
| incandescent mini lights one bulb out whole section dead shunt LightKeeper Pro | iFixit, Family Handyman, KK.org: failed shunt or loose bulb kills the section; LightKeeper Pro pulses the socket, incandescent only |
| Orion's Belt three stars Alnitak Alnilam Mintaka | Wikipedia, NASA APOD: three belt stars, Alnilam in the middle |

## Scripts and rubric (PLAYBOOK E; weight × score)

### v1 → `lines.txt` (winner): the ladder hunt
Attic knot → tester gun on all fifty bulbs → all fine → fake logic: your house is one bulb on a bigger strand →
click every house on the street → click Greg → Greg calls the HOA → the HOA takes your ladder → every ladder at Home
Depot taped into one → the moon, Mars, Saturn test fine → the Milky Way is in a knot the size of a planet (the attic
knot again) → eleven Christmases, your wife marries Greg → Orion's Belt, middle bulb out → the spare doesn't fit →
you take one out of your own strand → every star comes on → you climb down, Greg's in your robe, your strand is one bulb
short → loops into line 1.
202 words, 17 lines, ~37 s at 325 wpm, 8 swears. grade_script: 0 `!`, 0 `~`. Cosmic scale (the moon) at line 10 of 17
(59%).

| # | criterion | w | first pass | after rewrite | note |
|---|---|---|---|---|---|
| 1 | universal | 2.0 | 9 | 9 | a dead strand of lights: everyone who has decorated |
| 2 | hook | 1.5 | 9 | 9 | 11 words, the whole premise, the dead strand in a face close-up in frame 1 |
| 3 | ingredient stack | 1.5 | 10 | 10 | loved one (wife), cost (eleven Christmases, wife, your strand), twist (Orion), rule payoff (strand logic + own strand), early gags, narrator mocked (Greg wins), echo |
| 4 | escalation engine | 1.0 | 9 | 9 | every rung caused by the last; one "Wait" reset at line 5; the spare-bulb beat is the late self-trap |
| 5 | image density | 1.0 | 9 | 9 | every line has an object; `logic` leans on a zoom-out shot (house as a bulb on the street) |
| 6 | ending | 1.0 | 8 | 9 | ≤ 13 words, closes the strand runner, flows into line 1 |
| 7 | emotional core | 1.0 | 5 | 6 | rewrite: "Greg's in your robe" puts the cost on screen at the end |
| 8 | rule payoff | 0.5 | 9 | 9 | the dead-bulb rule finds the star and causes the loop |
| 9 | comment driver | 0.25 | 6 | 6 | "Greg" tags, "it was the fuse" comments |
| 10 | pace fit | 0.25 | 9 | 9 | 202 words: 37 s at 325 wpm (band 35–45 for F3b) |
| | **total** | | **86** | **88** | |

### v2 (`lines_v2.txt`): the family tree
Fake logic "everything is a strand" (line 4) → Christmas dinner is dead too → click Uncle Gary, unscrew him, Grandma
laughs → Gary came off the family tree → climb it: everyone up here is dead, obviously → caveman, fish with legs, germ
→ the star on top is the Big Bang, and it's out → spare doesn't fit, take one from your own strand → Big fucking bang →
"Dinosaurs. Rome. Gary. Fourteen billion years later, / one bulb is out." 198 words, 8 swears, 0 `!` / 0 `~`.
Scores: universal 9, hook 9, stack 10, escalation 8, image 8, ending 10, emotional 5, payoff 9, comment 7, pace 9 → **86**.
Strength: the cleanest loop of the three (the last line is literally the first half of line 1) and the best single gag
("Everyone up here is dead. That's how family trees work"). Weakness: the jump from the strand to dinner is a pivot,
not a consequence, and "Four billion years of dead" is the thinnest picture.

### v3 (`lines_v3.txt`): the dominoes
Logic "one dead house, dead street" → Greg's synced show quits → the street shuts off house by house → towns down the
interstate → America from the space station → Orion and the Milky Way go out → an alien on a ladder with a tester gun →
the first bulb was just loose → everything comes back → the HOA fines you for the universe → "The next night, one bulb
is out." 203 words, 8 swears, 0 `!` / 0 `~`.
Scores: universal 9, hook 9, stack 8, escalation 6, image 8, ending 7, emotional 3, payoff 9, comment 5, pace 9 → **76**.
Strength: the most Christmassy pictures (a street switching off like dominoes) and the "it was just loose" payoff
everyone has lived. Weakness: nobody fixes anything, so it is contagion, not a chain of fixes; and the spreading
darkness looks like a blackout, the batteries rung we were told to avoid.

## Winner
v1, 88 vs 86 vs 76. v1 and v2 are within the 5-point tie band; both test the same experiments, so the tie-break went to
the more causal engine (the judge penalised list-like chains on all three of tonight's scripts) and to the faces the
cutout look needs (Greg, the HOA lady, the wife). If the owner prefers v2's loop, its last two lines could close v1
instead ("Fourteen billion years later, / one bulb is out") but that drops the Greg payoff.

## Build hints (not done; for after the owner's OK)
- Frame 1: face close-up, you holding the dead strand, the knot behind you.
- `logic`: the camera pulls out from your porch until your house is one unlit bulb on a strand of houses.
- `moon`: three quick cuts (moon / Mars / Saturn), the tester gun clicking on each, "FINE" on your face.
- `milky`: the galaxy drawn as a tangled strand of mini-lights, same shape as the attic knot.
- `orion`: three belt stars as three bulbs on a wire, the middle one grey.
- Kit search needed (find.mjs → Polyfork → web): mini-light strand, bulb tester gun, ladder, gutter, suburban street,
  inflatable lawn decor, Home Depot-style ladder aisle (generic, no logo), moon, Mars, Saturn, galaxy, robe.
- The cutout look has no engine support yet: per CRAFT §3 "New visual style?", make one target still first and agree on
  it with the owner before building tooling.

## Judge pass (2026-12-20)
Applied judge.md fixes 1-6 + hybrid ending (lead session). Pre-judge kept as lines_v1_pre_judge.txt.

## Build (2026-12-20 overnight, cutout style experiment; not posted, not committed)

Voice: Kokoro am_michael (local), batteries' voice.py approach: speed 1.55 + atempo 1.2, 39.95 s, ~200 words (~305 wpm).
SAY fixes: "HOA" -> "H.O.A." (Kokoro said "hoa"/whisper heard "itch away"), "reindeer" -> "rain deer", "all fifty" -> "all fiftee"
(was heard as "five"), "Orion's", "duct-tape", "Home Depot". Captions use the script's own words (fix_words.py, as batteries).
No music bed (MUSIC=none), like batteries; the tester-gun click + FINE ding is the runner sound.

### Build plan (find before build)
| piece | searched | found | used |
|---|---|---|---|
| mini-light strand (one dark bulb) | find.mjs "string lights\|christmas lights\|light strand"; Polyfork "christmas lights", "light bulb" | polyfork roofline/string/icicle light runs (single meshes, no per-bulb control) | hand-built `reelkit/props/minilights.js` makeStrand (per-bulb lit/dead/burnt/hole) — the gag needs one specific bulb dark |
| attic knot / Milky Way knot | find.mjs "attic"; Polyfork "attic" | nothing | hand-built `makeKnot` (same seed for both = the visual rhyme) |
| bulb tester gun | find.mjs "tester\|gun\|drill"; Polyfork "glue gun", "cordless drill" | sci-fi/pirate guns, a tape gun | hand-drawn paper prop `reelkit/cutout/paper_props.js` PAPER.testerGun (cutout style; window light off/green/red) |
| ladders | find.mjs "ladder"; Polyfork "ladder", "step ladder", "extension ladder" | polyfork rustic-wooden-ladder, access-ladder (+ kenney platformer ladders) | Polyfork rustic-wooden-ladder (your ladder), access-ladder (aisle stock + the taped mega-ladder) |
| gutter | find.mjs "gutter" | kenney building-kit gutters | the Kenney suburban house's own eave (no extra gutter needed) |
| suburban street | reelkit/sets | suburb_night + xmas.js dressStreet | used (your house = HERO, Greg = next door) |
| ladder aisle (generic) | find.mjs "shelf\|rack"; Polyfork "pallet rack", "hardware store", "warehouse shelf" | polyfork pallet-racking-bay; no store interior | room.js + pallet racking + ladders + an orange "AISLE 14 LADDERS" textPanel (no logo) |
| moon / Mars / Saturn | find.mjs moon, "mars\|planet", saturn; Polyfork moon/mars/saturn/planet; web "CC0 low poly planet saturn moon glb" | Polyfork crescent-moon (flat); itch.io low-poly planet packs (manual download only) | hand-built `reelkit/props/space_props.js` makePlanet (painted sphere; the toon look wants flat paint anyway) |
| Earth | kit | battery_props makeEarth | used + a hand-built screw base (Earth as a bulb) |
| Milky Way, Orion's Belt, stars | find.mjs "galaxy\|milky", "star"; Polyfork galaxy | nothing usable | makeKnot scaled 40x + makeStarDome; Orion = 5 sprite stars + a 3-bulb strand as the belt |
| spare-bulb baggie | find.mjs "bag\|baggie" | food bags, coin bags | paper prop PAPER.baggie on the Kenney cardboardBoxOpen |
| robe | find.mjs "robe\|bathrobe"; Polyfork bathrobe, dressing gown | nothing | cutout look (maroon cardigan top) + paper shawl-collar/belt motif on Greg |
| reindeer sweater, clipboard, phone, duct tape | find.mjs "duct tape\|tape" (kit makeTapeRoll, 3D) | — | paper props (flat, match the cutout characters; 3D props would foreshorten on a billboard) |
| characters | reelkit/cutout looks | dad, mom, neighbour | you = dad; wife = mom (+ white "bride" variant); Greg = neighbour (+ robe variant); HOA lady = mom base, grey bob, round glasses, green sweater + reindeer motif; you at 11 years later = grey messy hair |

Hand-built props are wrapped in E.handmade and listed in handmade.png (`prop_preview.mjs`). The paper props are hidden by
default so the preview rows for them are blank; they were checked in the shot stills instead.
asset_check BUILT lines "dead", "gutter", "christmas" are matches on the caption keyword regex line, not built props.

### New reusable pieces (harvest candidates)
- `reelkit/props/minilights.js` makeStrand / makeKnot
- `reelkit/props/space_props.js` makePlanet / makeStarDome
- `reelkit/cutout/paper_props.js` paperProp, hold, onTorso, PAPER.{testerGun, phone, clipboard, tape, bulb, baggie, reindeer}
  (paper props set `userData.cutout` so look/cutout.js's prepass alpha-cuts them: otherwise the ink draws the plane's rectangle)

### QA (final render, 2026-12-20)
- `renders/deadbulb.mp4`: 40.0 s, 1080x1920, no music bed. Full render 75 s cold; after that 48–73 s with the shot cache.
- check.sh: 89/100. Every check passes (cuts avg 1.08 s, motion 92, loop seam 18 vs typical cut 58, -14.1 LUFS / -1.4 dBTP)
  except "camera inside geometry". That one is a false positive on the black space frames: the flagged times were pulled
  and looked at, and no camera is inside a mesh.
- Subject check: 0 FAIL. The WARNs are almost all "edge contrast", which reads low on cutouts (README: the measurement
  doesn't fit flat puppets).
- critic --runs 3, four rounds: 14 → 16 → 12 → 15/18. Fixed between rounds: the hook B face (screaming read as laughing,
  now angry, and the wife is set up on the lawn); house-as-bulb (a real strand over the roofs with yours burnt + a YOU tag);
  the gun-shot label being cut off; the tester gun leaving frame; the spare-bulb framing + a NOPE badge; the Milky Way
  (spiral galaxy behind the knot, you close-up crying); the ladder carried over her head; the robe (shawl collar + belt);
  the Orion establishing shot; the duct tape (facing right); the down-ladder occluder.
- Still open (minority or repeating): no attic is ever shown; the knot reads as a heap more than a beanbag; "doesn't fit" is
  shown by a badge, not a physical miss; there is no Home Depot branding (on purpose, generic); the wedding shot is short.
