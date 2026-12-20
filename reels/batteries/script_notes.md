# batteries: script notes (written 2026-12-20, overnight, when the script was approved for writing)

audience: general
style: roblox
format: F3b micro-annoyance to absurd scale (FORMATS 3b, model ref2 "can't find the end of the tape"), Christmas morning
post: Thu Dec 24 (the judge-pass `lines.txt` is set at 3 a.m. Christmas Eve; `lines_owner_arc.txt` is set Christmas morning, Dec 25)

## What it tests
- **Open experiment 1 (premise kind):** F3b micro-annoyance with zero place knowledge vs the place/event F3 slate
  (santacon, figuring, homeforxmas). Nothing in the script needs a city, a fandom or a neighbourhood; the named things are
  household objects and brands every US viewer has in a drawer.
- **Open experiment 2 (pace):** ~325 wpm voice, ~1 s cuts (32 lines, several of them two-clause lines to be split at
  build time into ~40 shots), ~38 s. Our usual is ~255 wpm / 1.5–2 s.
- Everything else stays at the house recipe: general audience, profanity in most lines, 3D blocky look.

## How this script was made, in order
1. Read CLAUDE.md, CRAFT, AUDIENCES, PLAYBOOK, FORMATS (3b), LEARNINGS, REFERENCES (ref2 and its local transcript),
   script_lab, and `reels/homeforxmas` + `reels/figuring` lines as house voice. Glanced at the old `reels/battery`
   (an F2 emotional phone-battery rule story) and `reels/xmasmorning` (presents one at a time) so as not to repeat them:
   neither uses a toy needing batteries or a theft chain.
2. Premise P5 was picked by the owner from `reels/_premises/2026-12-20.md` (copied below), with the owner-liked arc:
   remote → smoke detector → car → the town's traffic lights → satellites; the toy works for four seconds.
3. Brief's direction: physical specifics instead of place specifics (battery sizes, junk drawer, tiny Phillips screw,
   licking a 9-volt, the smoke detector chirp, Duracell, a specific dumb toy), escalation past the town by two thirds,
   loop ending.
4. Wrote three full scripts with different chains/toys (v1 T-rex theft chain, v2 penny battery, v3 lick test), graded
   each with `grade_script.py` until 0 `!` lines, scored each on the PLAYBOOK E rubric, rewrote v1's two weakest
   criteria (escalation causality, emotional core) once, rescored, picked v1 → `lines.txt`.
5. Fact checks by web search (table below). No voice, scene or render made (owner asleep; script needs the owner's OK).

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
| "Batteries not included" on the box | hook, flipped in last line | owner (premise P5) |
| C batteries, which nobody has at home | trex/six/nobody | brief; the "nobody owns one" claim is a joke, model memory |
| Junk drawer: soy sauce packets, rubber bands, one warm AAA | junk | model memory (common junk-drawer contents), made up "warm" |
| Licking a 9-volt to test it | lick | brief; it is a real folk test, saliva conducts enough to feel it — https://news.sparkfun.com/1385 ; https://instructables.com/Test-the-Strength-of-a-9V-Battery-With-Your-Tongue |
| Gutting the TV remote | remote | owner arc |
| AA wrapped in paper as a C-size spacer | logic (fake logic) | model memory, unverified as a reliable hack; played as dumb logic, and a C and an AA are both 1.5 V cells (model memory) |
| Toy battery door held by a tiny screw | screw/teeth | brief; toy standards deal with screw-secured battery compartments (CPSC letter to ASTM on F963 screws) — https://www.cpsc.gov/s3fs-public/Letter-to-ASTM-F15-22-Reeses-Law-NPR-230320.pdf ; https://www.federalregister.gov/documents/2024/08/13/2024-17472/safety-standard-for-toys-requirements-for-toys-containing-button-cell-or-coin-cell-batteries |
| Xbox controller takes AAs | xbox | model memory (standard Xbox controllers ship with AA), unverified |
| Smoke detector chirp, even with the battery gone "out of spite" | chirp | brief; real: low-battery chirps, often at night as the house cools — https://kidde.com/support/smoke-alarms/nighttime-alarm-chirps ; https://www.firstalert.com/blogs/safety-corner/why-does-your-smoke-alarm-chirp-in-the-middle-of-the-night . Chirping with no battery is the joke (made up) |
| Car battery + jumper cables | honda/cables | owner arc (car); Honda is a generic car name |
| Can't drive to CVS because you took the car's battery | stuck | made up (causal beat added on rewrite) |
| Jumping off the neighbour's Tesla | tesla | made up |
| Traffic lights have backup batteries | lights | true: UPS/battery backup cabinets at signalised intersections — https://www.txdot.gov/manuals/trf/tff/traffic_signal_projects/ups_bbs-i1014036.html |
| Satellites / the space station run on batteries | lasso/station | true: batteries carry them through the eclipse part of each orbit (ISS: ~35 of every 90 min, lithium-ion since 2016–2021) — https://ntrs.nasa.gov/citations/20170004112 ; https://en.wikipedia.org/wiki/Electrical_system_of_the_International_Space_Station ; https://www.designnews.com/batteries-energy-storage/do-satellites-run-out-of-power- |
| GPS down, Ubers into a lake | gps | made up (absurd consequence) |
| Astronauts swearing in Russian | station | made up (the ISS has Russian crew: common knowledge) |
| Lasso with Christmas lights, Scotch tape | lasso/tape | made up (household tools, per F3b template) |
| Sings Jingle Bells for four seconds | sing | owner arc (four seconds); song is public domain (model memory) |
| Grandma's gift: forty-eight Duracells | grandma | made up (Duracell from the brief) |
| v2: CR2032 coin cell, 3 V lithium; CR1632 car-remote cells | v2 pup/fob | https://www.walmart.com/ip/Duracell-CR2032-3V-Lithium-Coin-Battery-Child-Safety-Features-Compatible-Apple-AirTag-Key-Fob-Car-Remote-Glucose-Monitor-Devices-CR-3-Volt-Cell-2-Cou/39937579 ; https://www.walmart.com/ip/2-Pcs-Duracell-CR1632-1632-Car-Remote-Batteries/756126417 |
| v2: pennies + vinegar make a battery (post-1982 zinc-core pennies, ~0.5–0.6 V per cell) | v2 logic | https://en.wikipedia.org/wiki/Penny_battery ; https://kids.usmint.gov/resources/coin-activities/coin-power |
| v2: the Mint stopped making circulating pennies (final strike Nov 12, 2025) | v2 mint | https://www.usmint.gov/news/press-releases/united-states-mint-hosts-historic-ceremonial-strike-for-final-production-of-the-circulating-one-cent-coin |
| v2: a penny stack taller than the space station | v2 tower | arithmetic from model memory (ISS ~400 km up, a penny ~1.5 mm thick → ~270 million pennies; far fewer than exist), unverified |
| v3: 3 a.m. Christmas Eve toy assembly, karaoke machine, golden retriever | v3 | model memory / made up |

### Searches run, and what they found
| query | found |
|---|---|
| why do smoke detectors chirp at night low battery temperature | Kidde/First Alert: cold night pushes a weak battery under the warning threshold |
| toy battery compartment must be secured with screw regulation ASTM F963 Reese's Law button battery | CPSC letter on F963 screw requirements; 2024 proposed rule for toys with coin cells |
| satellites lithium-ion batteries power during eclipse ISS batteries | NASA NTRS papers, ISS eclipse 35/90 min, Li-ion swap 2016–2021 |
| traffic signal battery backup system UPS intersections power outage | TxDOT UPS/BBU manual (4–6 h on four 12 V batteries) |
| CR2032 coin cell 3 volt 20mm car key fob battery | retailer listings: 3 V lithium; CR1632 car-remote cells |
| penny battery vinegar zinc pennies after 1982 voltage per cell | Wikipedia, US Mint kids page, Hackaday (~0.55 V/cell) |
| why licking a 9 volt battery tingles saliva conducts test | SparkFun explainer, Instructables lick test |
| US Mint last circulating penny struck November 2025 | US Mint press release, Nov 12, 2025 |

No meme-page or Reddit search was run: F3b needs physical, universal details, not group stereotypes, and every
physical detail above is either checked or marked.

## Scripts and rubric (PLAYBOOK E; weight × score)

### v1 → `lines.txt` (winner): T-rex, theft chain remote → smoke detector → car → Tesla → traffic lights → satellite → ISS
206 words, 32 lines (~40 shots once two-clause lines are split), ~38 s at 325 wpm. grade_script: 0 `!`, 0 `~`.

| # | criterion | w | first pass | after rewrite | note |
|---|---|---|---|---|---|
| 1 | universal | 2.0 | 9 | 9 | a box that says batteries not included: everyone |
| 2 | hook | 1.5 | 9 | 9 | 11 words to the premise, the box is frame 1 |
| 3 | ingredient stack | 1.5 | 10 | 10 | kid, cost (town/sky), twist (Grandma's batteries), rule payoff, early gags, echo |
| 4 | escalation engine | 1.0 | 7 | 8 | rewrite added "now you can't even drive to CVS" so the car theft causes the next jump |
| 5 | image density | 1.0 | 9 | 9 | |
| 6 | ending | 1.0 | 9 | 9 | 7 words, flips the hook's words, loops |
| 7 | emotional core | 1.0 | 5 | 6 | rewrite added "your kid watches" at the lick test |
| 8 | rule payoff | 0.5 | 9 | 9 | |
| 9 | comment driver | 0.25 | 4 | 4 | "who has C batteries" bait, no explicit CTA |
| 10 | pace fit | 0.25 | 6 | 7 | 206 words is 48 s at 255 wpm (band 30–40), 38 s at the experiment's 325 wpm |
| | **total** | | **83** | **86** | |

### v2 (`lines_v2.txt`): robot puppy, coin cell → penny-and-vinegar battery → parking meters → bank → every coin in America
172 words, ~32 s at 325 wpm. grade_script: 0 `!`, 0 `~`.
Scores: universal 9, hook 9, stack 10, escalation 8, image 8, ending 6, emotional 4, payoff 9, comment 4, pace 10 → **80.5**.
Strength: one real fact (penny batteries; the Mint stopped pennies in 2025) drives every rung. Weakness: after line 4 it is
about money, not batteries, and it drops the owner-liked arc; the "nail file" ending needs the viewer to remember line 5.

### v3 (`lines_v3.txt`): 3 a.m. Christmas Eve, karaoke machine, the 9-volt lick test escalates until you are the battery
174 words, ~32 s at 325 wpm. grade_script: 0 `!` after fixing "Your kid looks at you." → "Your kid hands you the wires."
Scores: universal 8, hook 9, stack 10, escalation 7, image 9, ending 9, emotional 6, payoff 10, comment 5, pace 10 → **84.5**.
Strength: the best single twist of the three ("spit conducts, so you're basically a battery") and the darkest ending.
Weakness: 3 a.m. assembly is a parent's experience (narrower for 16–35), the licking rungs (power plant, lightning, the
sun) are caused by a joke rather than by the previous fix, and it drops the owner's chain.

## Winner
v1, 86 vs 84.5 vs 80.5: within the 5-point tie band, so the tie-break went to the chain the owner already liked
(remote, smoke detector, car, traffic lights, satellites, four seconds), which also scores highest. Both experiments are
tested equally by all three. If v1 reads too much like a list on the owner's read, v3's "you're basically a battery"
twist is the swap-in candidate (it could replace v1's `tape` line: you hold the wires on your tongue).

## Judge pass (2026-12-20, overnight)
A cold judge (`judge.md`, did not read these notes) scored v3 86 > v1 80 > v2 78. Its view: v1's chain is mostly a list
and is still in the house at 60%, and the "toy not included" card is a non sequitur. v3's lick test runs through the
whole script, so its twist is set up. It proposed a v3 hybrid with 6 fixes (est. ~90). The coordinator then asked for the
hybrid to become `lines.txt` and for the owner's chain to be kept as a rewritten alternative. My first pick (v1, 86 on
my own scoring) is kept as `lines_v1_pre_judge.txt`.

**`lines.txt` now = the judge's v3 hybrid, polished.** 203 words, 20 lines, ~37 s at 325 wpm, 8 swears on punch words,
grade_script 0 `!` / 0 `~`.
- The judge's 6 fixes are applied: the fake logic moved up and made a rule ("Spit conducts. Whatever you lick, you keep."), the
  spite chirp from v1, "a hundred and ninety pounds of Duracell" as the twist picture, the fistfight from v1, "Now it's
  3 a.m. on the whole planet" calling back to the hook, and the tightened loop "Your kid just hands you the fucking wires".
- My polish on top of that:
  - The hook names the toy, so the fake logic lands at line 5 instead of 7.
  - New causal engine: a glowing volt counter on Dad's chest ("Your chest says eight volts. The karaoke machine needs
    nine." / "Still eight."). Every rung is the next try to find the missing volt. This also uses the house's chest-counter
    look.
  - The power plant (town) is at line 11 of 20. Lightning and the sun (planet and space) are at line 13, 65%.
  - The judge's 3 a.m. line is moved before the twist so the space beat lands on the hook's own words.
- Drawable: tongue on the terminals with sparks, the volt number on Dad's chest, the toilet-brush hair, the dog, the
  power plant going dark, a dark globe, the glowing dad, the rug, the kid holding out the wires.
- Facts: licking a 9-volt to test it (SparkFun, Instructables above) and smoke detectors taking 9-volts and chirping
  (Kidde/First Alert above). The power plant, lightning and the sun are made up. "All I Want for Christmas Is You" is a
  commercial song: 4 s of it in the toy shot needs the owner's yes (CLAUDE.md allows it when asked). Otherwise use a
  lyric-free tinny melody and keep the spoken title.

**`lines_owner_arc.txt` = the owner's chain rewritten with the judge's notes.** 203 words, 19 lines, ~37 s at 325
wpm, 8 swears, grade_script 0 `!` / 0 `~`.
- Fake logic by line 3 (the toilet-paper C).
- Each rung now causes the next: the chirp wakes Grandpa, Grandpa goes for the car keys, you beat him to the car
  battery, the jump blows the block's fuses, the traffic lights switch to backup batteries (true, TxDOT above), you
  steal those, the town is lost on GPS, GPS runs on satellites, satellites run on batteries (true, NASA above).
- Town at line 9 of 19 (47%), planet (Uber) at line 13 (68%).
- New ending: "Your kid opens Grandma's present. / It's the same fucking T-rex." This replaces the confusing card, and
  the second box flows straight back into "batteries not fucking included".
- Grandpa waking and the blown fuses are made up.

Rubric after the judge pass (my scoring, PLAYBOOK E): `lines.txt` universal 9, hook 9, stack 10, escalation 9, image 9,
ending 9, emotional 8, payoff 10, comment 8, pace 9 → **91**. `lines_owner_arc.txt` universal 10, hook 9, stack 10,
escalation 8, image 9, ending 8, emotional 6, payoff 8, comment 6, pace 9 → **87**. The winner is `lines.txt`. The owner can swap
in the owner-arc file if they prefer their chain or a Christmas-morning slot.

## Build hints (not done; for after the owner's OK)
Note: the hints below were written for v1 (the T-rex). For the judge-pass `lines.txt`, the kit list is a karaoke machine,
a 9-volt, a smoke detector, a junk drawer, a golden retriever, a power plant, a lightning bolt, the sun or a globe, a rug,
and the chest volt counter.

- Frame 1: face close-up of the box with "BATTERIES NOT INCLUDED" readable, T-rex on the front.
- Split two-clause lines into separate shots (junk ×3, watch, chirp, gps, station, wait) for ~1 s cuts.
- Kit search needed for: T-rex toy, junk drawer, 9-volt, remote, smoke detector, car + jumper cables, Tesla, traffic
  light, satellite, space station, Scotch tape, Duracell pack (CLAUDE.md find order: find.mjs → Polyfork → web).
- 2026-12-20 lead: swapped 'All I Want for Christmas' for Jingle Bells (public domain); owner hasn't asked for a commercial song.

## Build (2026-12-20, overnight, owner asleep; decisions recorded here instead of asked)

Style roblox 3D blocky, format F3b, render 1080p. The `## Build hints` above are for v1 and were not used.

### Build plan (find before build: find.mjs -> Polyfork -> web)
| piece | searched | found / used |
|---|---|---|
| karaoke machine | find.mjs `karaoke\|speaker\|boombox\|radio`; Polyfork `karaoke`, `microphone`; web "CC0 karaoke machine" | Polyfork `portable-party-speaker-92cdc1` (trolley speaker, LED rings recoloured per shot). Mic: Polyfork has only a stand mic, so a hand mic is hand-built (`E.handmade`, previewed) |
| retail box "BATTERIES NOT INCLUDED" | custom print, nothing to find | hand-built box + canvas art (frame 1) |
| 3:00 AM clock | find.mjs `clock` (grandfather clock, a bracelet) | hand-built LED clock (custom text) on the mantel |
| smoke detector | find.mjs `smoke detector\|smoke\|alarm` (smoke puffs only); Polyfork `smoke detector` (smoke bomb, smoker); web search (only paid CGTrader/Superhive) | hand-built, `reelkit/props/battery_props.js` makeSmokeDetector |
| 9-volt | find.mjs `battery` (Quaternius Battery_Small/Big render empty on the sheet); Polyfork `battery` (forklift charger, battery bank) | hand-built makeNineVolt (label + charge bar) |
| AAs / junk drawer | find.mjs `drawer\|cabinet\|dresser` (closed cabinets only); Polyfork `junk drawer` (closed units) | hand-built open drawer with 40 hand-built AAs, soy-sauce packets, rubber bands, a menu; counter = Kenney kitchen cabinets + fridge |
| golden retriever | find.mjs `dog\|retriever` (Kenney prototype dog, Quaternius grey dog); Polyfork `golden retriever` (nothing), `dog` | Polyfork `dog-base` (rigged collie) with its vertex colours remapped to golden; black kept only on the eyes/nose |
| power plant / cooling tower | find.mjs `power plant\|cooling tower\|factory\|chimney` (Kenney industrial kit); Polyfork `power plant`, `cooling tower`, `nuclear` (nothing); web (OpenGameArt cooling tower is FBX/OBJ CC-BY/CC0 mix, rest paid) | towers hand-built (lathe, makeCoolingTower); Kenney `city-kit-industrial` building-l/-r + chimney-medium around them |
| traffic lights | find.mjs + Polyfork `traffic light` | Polyfork `traffic-light-5e5ae6` ×4 with our own lit/dead lamp discs; Kenney car-kit sedan/suv/taxi/van/hatchback |
| lightning | find.mjs `lightning\|bolt` | kit `makeBolt` + `makeStormCloud` (home_props.js) |
| sun, earth | find.mjs `sun`, `globe\|planet\|earth` (nothing); Polyfork `sun`, `earth globe` (a classroom globe on a stand) | hand-built makeSun / makeEarth (night side with city lights) |
| rug, living room, street | kit | `sets/xmas_living_room.js` (our house, 3 a.m.), `living_room.js` (the neighbours'), `suburb_night` + `xmas.js` dressing + snow, an intersection added at z=-150 |
| chest volt meter (runner) | kit has daycounter (over the head, not on the chest) | new `makeChestMeter` (3D glowing battery readout on the torso, cached canvas per value): 6V after the first lick, 8V after the neighbours', 8V red "still eight", 9V at the sun, drains 9 -> 0 during the song, 0V statPop on the rug |
| toilet-brush hair, battery top hat, wires | gags | hand-built in the scene / `makeWirePair` |

New reusable pieces: `reelkit/props/battery_props.js` (9-volt, AA, smoke detector, cooling tower, earth, sun, wire pair,
chest meter); `reelkit/audio/sfxgen.py` + library: `smoke_alarm_chirp`, `electric_sparks(_long)`, `power_down`,
`toy_jingle_bells(_full)` (existing library files checked byte-identical after the rebuild).

### Voice
Kokoro `am_michael` (local, as figuring/santacon), speed 1.55 x atempo 1.2: 203 words, ~323 wpm while talking, 41.5 s
total. Kokoro said "Barry's" for "batteries" at this speed; `SAY` respells it `battreez` (and a few commas) so whisper hears
the script. `fix_words.py` maps whisper's words back to the script words for captions and cut times.
Decision: a 2.55 s gap after `sing` so the 4-second Jingle Bells actually plays for four seconds (the joke is literal);
it dies (pitch droop) under "Then you pass out".

### Sound
No music bed (MUSIC=none): the only music is the toy's own tinny lyric-free Jingle Bells (public-domain melody,
synthesized). Room tone + embers at home, wind outside, a drone in space; sparks on every lick.

### Sub-cuts
Lines are split at sentence breaks with `sub()` on whisper word times (~1 s cuts): 20 lines -> ~38 shots.

### QA (2026-12-20)
- review.sh subject check: 0 FAIL (6 WARN: low-contrast chest meter / power plant in fog, dog edge, wires running off frame).
- check.sh: 91/100. Its only FAIL is "camera inside/against geometry", which flags flat frames: the dead traffic light
  against the night sky, the night town aerial, black space round the Earth, the dark rug top-down. I looked at each at
  15 fps; none is a camera inside a mesh.
- critic.sh --runs 3, three rounds. Fixed after round 1: the 9-volt visibly dies ("DEAD" + smoke + label dims), dog
  ears flopped + narrower golden range (read as a collie), power-plant push-in, town shot without snow, neighbour lick
  seen from the wall side, kid shot rebuilt (kid half Dad's height, holding the wires up). After round 2: the machine
  seen 3/4 from the front with the 9V bay on its side, a slower visible blackout wave, thicker wires, the lightning
  keeps striking (no black frame), Dad 2.2x and the whole sun disc in frame.
- Caption: `caption.txt`, logged in `library/captions.csv` (knob tested: tags, 8 broad-first).
