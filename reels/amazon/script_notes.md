# amazon: script notes (2026-12-20)

audience: general
style: roblox
format: 2nd-person escalation chain (FORMATS #3), event-day hook: the last shipping weekend before Christmas. Posts Mon 2026-12-21.
named group: anyone who ordered a Christmas gift on Amazon too late. You don't need to live anywhere specific; the only place named is JFK8, which sits mid-reel and doesn't gate the hook.
status: script approved overnight for the build (coordinator, on the owner's go-ahead to work through the night; owner asleep). Built and rendered 2026-12-20/21 night. Not posted.

## What it tests
- **Open experiment, pace:** ~300 wpm voice with ~1 s cuts. The winner is 217 words in 20 shots, ~43 s at 300 wpm, so about 2.2 s per shot line. Each line splits into 2–3 sub-cuts at its sentence breaks to land near 1 s.
- **Holds:** the general audience, profanity, the escalation structure, event-day posting (LEARNINGS: the two most-viewed reels both went out on their event day), and a hook readable with zero context (LEARNINGS 2026-12-18, `dunesday`).
- **Changes vs santacon/figuring:** the details are product/app details everyone has seen (tracking screen, delivery photo, Ring) rather than one city's stereotypes. That tests whether "a group recognises it as theirs" still works when the group is "everyone with Prime".
- **Frame 1:** the Amazon tracking card reading **"Arriving Dec 27"** (big, red date) in a phone close-up, with mom's gift thumbnail. It reads without the voice.

## Steps taken
1. Read CLAUDE.md, CRAFT, AUDIENCES, PLAYBOOK, FORMATS (#3, #3b), LEARNINGS, script_lab, the find-specifics skill, the santacon and figuring scripts and notes, and homeforxmas/lines.txt.
2. Premises from `reels/_premises/2026-12-20.md` (copied below). The owner picked P2 for Monday and described the arc: drive to the warehouse yourself → run deliveries for the whole town → run Amazon by Christmas Eve → mom's gift still arrives on the 27th.
3. Specifics search (below). Reddit was the target source, but no Reddit thread came back through search and old.reddit.com refuses fetches, so the "people living it" layer is from forum, Trustpilot and news quotes plus the model's own memory. The memory items are marked unverified.
4. Three full scripts, each taking a different angle on the chain. Each was graded with `grade_script.py --wpm 300` and rewritten until it had 0 `!` (v1 and v3 also have 0 `~`; v2 keeps one `~`, a setup the next line breaks). Then each was scored on the rubric.
5. The winner (v1, the owner's arc) became `lines.txt`. The alternatives are `lines_v2.txt` and `lines_v3.txt`.

## Premises (copied from reels/_premises/2026-12-20.md)

Step 1 scan:
- Discover (ranked by views, run 2026-12-19): top fresh outliers are stickman.deadzone "girlfriend made me take a picture every day" (6.5M, emotional twist), studgang.tv "car broke down 43 times, the only mechanic was her" (3.6M, romance), cipher_shorts game-mechanic shorts, and semigenius everyday-behaviour escalations.
- This week: the last weekend before Christmas (shipping cutoffs, last-minute gifts), holiday travel, the winter solstice on Mon Dec 21, toy unboxing on the 25th.

Scored on universal ×2, hook ×1.5, buildable ×1.5, emotional core ×1, scale ×1. The total is out of 70; anything under 47 is dropped.

| # | kind | hook | U | H | B | E | S | total |
|---|---|---|---|---|---|---|---|---|
| P1 | place/event | You work remote, so you're home "through New Year's." | 7 | 7 | 8 | 6 | 5 | 47.5 |
| **P2** | place/event | It's December twentieth. Amazon says your mom's gift arrives December twenty-seventh. | 9 | 9 | 7 | 5 | 8 | **55.0** |
| P3 | place/event | You live in Midtown in December. Every tourist stops dead in the middle of the sidewalk. | 6 | 7 | 7 | 4 | 7 | 44.0 (drop) |
| P4 | micro-annoyance | One bulb is out, so the whole strand is dead. | 9 | 8 | 8 | 3 | 10 | 55.0 |
| P5 | micro-annoyance | Your kid's big present says "batteries not included." | 9 | 8 | 7 | 5 | 10 | 55.5 |
| P6 | micro-annoyance | The Christmas tree is leaning. Just a little. | 8 | 7 | 7 | 3 | 10 | 50.0 |
| P7 | rule / emotional | In this town, if you're awake when Santa comes, you become Santa. | 8 | 8 | 8 | 9 | 6 | 55.0 |
| P8 | emotional | Grandma's cookie recipe has a secret ingredient she never told anyone. | 8 | 6 | 7 | 7 | 3 | 45.5 (drop) |
| P9 | news hook | Tomorrow's the shortest day of the year, so you chase the sun west. | 7 | 6 | 6 | 3 | 9 | 44.0 (drop) |
| P10 | wild card | Christmas dinner has a "skip cutscene" button. | 8 | 8 | 7 | 8 | 7 | 53.5 |

Kept: P5, P2 and P7, with P4 held for Dec 22/24. P2 is the event-day pick (the shipping-cutoff weekend). The hook was shortened to one sentence, so the "It's December twentieth" setup is gone and the date lives on screen.

## Specifics: ordering a Christmas gift on Amazon too late

### The customer
- The tracking card's "Arriving [date]" and the date that keeps moving. Source: model memory of the Amazon app, unverified as exact UI text. Tom's Guide forum users describe estimates that keep slipping and "on its way" / "running late" emails: https://forums.tomsguide.com/threads/what-to-do-if-your-amazon-prime-delivery-is-late.121741/post-661820
- "Arriving tomorrow" that turns out to be a lie, and "Running late". Source: same forum thread plus memory (unverified exact wording).
- "X stops away" on the live map. Source: https://thetoolstrunk.com/amazon-says-out-for-delivery-but-not-arriving-today/ . Used in no script; reserve.
- Photo on Delivery, the photo of your box on the step. Source: https://www.cbsnews.com/amp/news/amazon-porch-pirates-amzl-photo-on-delivery ; https://www.retaildive.com/news/amazon-adds-photo-confirmation-for-deliveries/518343/
- Delivered to the wrong house or a neighbour's. Source: https://www.nbcnews.com/news/us-news/wrong-address-dc-home-receives-dozens-packages-meant-hotel-chainsaw-rcna248915 ; a PS5 left at a house down the block: https://tomsguide.com/news/amazon-uk-ps5-theft
- "Delivered: left in a safe place". Source: https://onlineshoppingtips.net/amazon-package-says-delivered-but-not-here-could-it-be-a-scam/ . Not used.
- Third-party seller ("Ships from / Sold by" someone who isn't Amazon) as the reason it's slow. Source: model memory, unverified. WFSB says Amazon advises earlier ordering "especially for items from third-party sellers": https://www.wfsb.com/2026/12/17/holiday-shipping-deadlines-approaching-what-know-before-christmas/
- Yiwu as the wholesale town behind cheap marketplace goods. Source: model memory, unverified.
- Ring doorbells, owned by Amazon. Source: model memory (the 2018 acquisition), unverified here.
- A Prime membership year as a badge ("a Prime member since 2011"). Made up.

### The warehouse
- Fulfillment centres are named by the nearest airport code plus a number, and JFK8 is on Staten Island. Source: https://www.wikiwand.com/en/articles/JFK8 ; https://amzprep.com/fba-locations/
- Peak season: Black Friday through Christmas, with Mandatory Extra Time. Source: https://united4respect.org/amz-alphabetical-glossary/ ; https://molochinations.substack.com/p/peak-salvation-four-years-on
- "Time off task", counted from the scanner and including bathroom breaks. Source: https://www.help.senate.gov/imo/media/doc/amazon_investigation.pdf ; https://www.cnbc.com/2020/10/14/amazon-resumes-policy-that-dings-workers-for-taking-too-many-breaks.html
- Scanner gun and hi-vis safety vest as the uniform. Source: model memory, unverified; the scanner is also in the HELP report above.
- "Four million boxes" at JFK8. Made up.

### The driver
- Rivian EDV vans, more than 15,000 delivered to Amazon by July 2024. Source: https://en.wikipedia.org/wiki/Rivian_EDV
- Peeing in a bottle on route. Source: https://medium.com/business-insider/im-a-part-time-amazon-delivery-driver-here-s-how-we-cheat-to-get-around-the-strict-rules-8a2f9ae9c799 . "Gatorade" as the bottle is model memory.
- Flex drivers using their own cars, in "delivery blocks". Source: https://www.nelp.org/app/uploads/2025/07/Delivering-Precarity-How-Amazon-Flex-Harms-Workers-and-What-to-Do-About-It.pdf . The fanny pack is model memory with no source found, so it is not used in the winner.

### The company
- Andy Jassy is CEO (December 2026 interviews). Source: https://stratechery.com/2026/an-interview-with-amazon-ceo-andy-jassy-about-ai-investment-and-agentic-commerce/ ; https://www.bloomberg.com/features/2026-andy-jassy-amazon-ai/
- Amazon Leo, the satellite network renamed from Project Kuiper in Nov 2025. Source: https://www.aboutamazon.com/md/news/amazon-leo/project-kuiper-becomes-amazon-leo
- Amazon Air cargo planes, with the main hub at Cincinnati/Northern Kentucky (CVG). Source: https://en.wikipedia.org/wiki/Amazon_Air . Used in v2.
- Rufus, the shopping bot, renamed Alexa for Shopping in May 2026. Source: https://www.aboutamazon.com/md/news/retail/amazon-rufus-ai-assistant-personalized-shopping-features . v3 says "the bot", without a name, to avoid the stale name.
- Whole Foods is Amazon's. Source: model memory. Its rotisserie chicken is in v3.

### Chains
- Late tracking → drive to the warehouse → a vest makes you staff (peak season hires anyone) → scanner, time off task → Rivian van, bottle → wrong-porch photo → whole town → promoted → CEO → Leo satellites → every box on Earth → except mom's → it was never Amazon's (third-party seller) → arrives the 27th on the neighbour's porch, with a photo.
- v2: truck icon → van → Kentucky air hub → third-party seller in Yiwu → the factory → you make it → you supply the planet → you ship it Prime → the 27th.

### Checkable facts
- 2026 cutoffs: Prime two-day order by Tue Dec 22, one-day by Wed Dec 23, same-day on Dec 24 where eligible, and standard shipping recommended by Dec 17. Source: https://www.wfsb.com/2026/12/17/holiday-shipping-deadlines-approaching-what-know-before-christmas/ . This isn't said aloud. It supports the premise: an order placed Dec 20 that says the 27th is plausible for a third-party item.
- World population is about 8 billion, used for "eight billion porches". Source: model memory, unverified; it reads as a round joke number.

### Searches run, and what they found
| where | query | found |
|---|---|---|
| earlier notes | grep amazon in reels/*/script_notes.md, lines.txt | nothing; first Amazon reel |
| web, extended | site:reddit.com amazon "delivered to a safe place" … someone else's porch | no Reddit; Photo on Delivery coverage (CBS, Retail Dive), wrong-address stories |
| web, extended | site:reddit.com AmazonFlexDrivers OR AmazonDSPDrivers … fanny pack rivian pee bottle | no Reddit; Rivian EDV count, the bottle story (Business Insider) |
| web, extended | "arriving tomorrow" "running late" "delivery attempted" reddit december | no Reddit; Tom's Guide and Trustpilot complaints about slipping dates and running-late emails |
| web, extended | warehouse slang "time off task" rate peak MET scanner | the TOT, rate, peak and MET definitions (Senate HELP report, United for Respect) |
| web | Amazon last day to order Christmas 2026 | the 2026 cutoffs (WFSB) |
| web, extended | "Now arriving" "stops away" "handed directly to resident" … | "stops away", lockers, "left in a safe place" (third-party guides) |
| web | Andy Jassy December 2026 | still CEO |
| web | fulfillment center codes JFK8 | the airport-code naming; JFK8 = Staten Island |
| fetch | old.reddit.com r/amazonprime search | refused by the fetch tool |
| web, extended | reddit delivery photo "not my house" … | no Reddit; the D.C. hotel-packages story and a PS5 left down the block |
| web | Flex driver stereotype Prius starter pack | no starter pack; Flex requirements, "delivery blocks" |
| web | Rufus; Amazon Leo rename | Rufus → Alexa for Shopping (May 2026); Kuiper → Leo (Nov 2025) |
| web | Amazon Air hub; Hub Locker in Whole Foods | the CVG hub; nothing on lockers |

The meme-page route (`ig_stats.py discover` + `caption_grep.py`) was not run. It needs the Meta API, and this was an unattended overnight session. **Owner: please strike any memory-sourced detail that's off** (the exact "Running late" wording, Gatorade, the hi-vis vest).

## The three scripts

All three share the hook, the date screen on frame 1, and the ending (the 27th, the neighbour's porch, with a photo).

- **v1 (`lines.txt`): the owner's arc.** Warehouse → hired in a vest → van → town → promoted → CEO → satellites → every box on Earth but one. Twist: a third-party seller, so not even the CEO can touch it. Cost: mom watches you on CNBC, holding your brother's gift card.
- **v2 (`lines_v2.txt`): follow the package backwards.** Truck icon → van → an Amazon Air plane → the Kentucky hub → Yiwu → the factory is one guy with a glue gun → you make it yourself and supply the planet → you ship it Prime → still the 27th. The escalation is the most causal of the three, but it has fewer of the "only you'd know" app details. The China factory beat leans on a stock image.
- **v3 (`lines_v3.txt`): customer service.** "Where's my stuff?" → the bot → a five-dollar credit (the fake logic) → the human agent quits → you take his headset → every complaint in America → CEO. Twist: the last ticket is your mom's, about your gift, and you give her a five-dollar credit. It has the strongest emotional beat, but the middle is a call centre. It's less physical, and the `ring` line is a list.

### Rubric (PLAYBOOK E; weight × score)
| criterion | weight | v1 | v2 | v3 |
|---|---|---|---|---|
| universal premise | 2.0 | 9 → 18 | 9 → 18 | 9 → 18 |
| hook | 1.5 | 8 → 12 | 8 → 12 | 8 → 12 |
| ingredient stack (loved one, cost, twist, rule payoff, early gags, shame, echo) | 1.5 | 10 → 15 | 10 → 15 | 10 → 15 |
| escalation engine | 1.0 | 9 | 8 | 7 |
| image density | 1.0 | 9 | 8 | 8 |
| ending | 1.0 | 8 | 8 | 8 |
| emotional core | 1.0 | 6 | 6 | 7 |
| rule payoff | 0.5 | 8 → 4 | 8 → 4 | 9 → 4.5 |
| comment driver | 0.25 | 6 → 1.5 | 4 → 1 | 4 → 1 |
| pace fit | 0.25 | 8 → 2 | 8 → 2 | 9 → 2.25 |
| **total /100** | | **84.5** | **82** | **82.75** |

Notes on the scores:
- The hook is 8, not 10. It states the whole premise in 11 words with a picture (the date screen), but it has no physical consequence.
- The ending is 8 everywhere because the last line is 12 words. That's two over the ≤ 10 target, kept because "With a photo" is the runner's payoff.
- On comment driver, v1 alone has a line people answer with their own story: the wrong-porch photo.
- Grader, v1: 0 `!`, 0 `~`, 2 "wait" resets, 4 beat markers, hook words back in the last line.

**Winner: v1.** It has the highest score, it is the arc the owner described, and it puts the most app-level specifics on screen (17 named). All three test the same pace knob, so the tie-break didn't apply.

### Named specifics in the winner (17)
Amazon (line 1), "Arriving tomorrow", "Running late", Prime, JFK8 / Staten Island, safety vest + scanner gun, peak season, "time off task", Rivian van, the Gatorade bottle, the PS5 on the wrong porch with the delivery photo, Ring doorbells, Andy Jassy, Amazon Leo, the third-party seller "YIWU HAPPY HOME STORE", CNBC, the Starbucks gift card.

### Provenance of each line in the winner
| shot | detail | source |
|---|---|---|
| hook | Amazon, Dec 27, mom's gift | owner (premise P2) |
| lie | "Arriving tomorrow", "Running late" | Tom's Guide thread (slipping dates, running-late emails) + model memory of the exact wording, unverified |
| drive | Prime member since 2011; driving to the warehouse yourself | made up; owner's arc |
| jfk8 | JFK8, Staten Island | wikiwand JFK8 / amzprep; "four million boxes" made up |
| vest / hired | vest + scanner, peak season, no checks | the peak definition from United for Respect; vest is memory; "nobody checks" made up (fake logic) |
| tot | time off task logs bathroom breaks | Senate HELP report, CNBC |
| van | Rivian van, 300 boxes, bottle | Rivian EDV (Wikipedia); bottle (Business Insider); 300 and Gatorade made up / memory |
| porch | PS5 on the wrong porch, delivery photo | Photo on Delivery (CBS); PS5 at the wrong house (Tom's Guide) |
| ring | Ring doorbells (Amazon's), behind a minivan | memory (Ring) / made up |
| town / promote | whole town, promoted again and again | owner's arc / made up |
| jassy | Andy Jassy is CEO | Stratechery / Bloomberg 2026 |
| leo | Amazon Leo satellites | aboutamazon.com rename page |
| earth | eight billion boxes and porches | memory (world population), unverified |
| seller / never | third-party seller in Yiwu, outside Amazon's reach | memory, unverified; WFSB on third-party sellers; the store name made up |
| mom | CNBC, brother's Starbucks gift card | made up |
| end | the 27th, the neighbour's porch, a photo | owner (date) + the Photo on Delivery runner |

## Build notes (pre-build plan, kept for reference)
- Frame 1: a phone close-up of the tracking card, "Arriving Dec 27" with the date in red. Custom text, so `textPanel`.
- Kit to search first (`find.mjs`): warehouse shelving and conveyor, delivery van, cardboard boxes, a phone, a doorbell, a minivan, a satellite, a CNBC-style lower third (text panel).
- The "YIWU HAPPY HOME STORE" listing and the delivery photo are on-screen text panels.
- Caption knob: pick at posting time per script_lab 6b.

## Judge pass
The cold judge (`judge.md`) read v1/v2/v3 and picked v1 with six fixes. `lines.txt` is v1 after those fixes; the pre-judge text is
`lines_v1_pre_judge.txt`. Lines changed:
| shot | before (v1) | after (lines.txt) | judge fix |
|---|---|---|---|
| lie | Yesterday it said "Arriving tomorrow." Then "Running late." Then this. | Yesterday it said "Arriving tomorrow." The little truck hasn't moved since Thursday. | 6 (taken from v2) |
| drive | So you, a Prime member since 2011, drive to the warehouse yourself. | So you, a certified problem solver and Prime member since 2011, drive … | 6 (account tag back) |
| hired | … Nobody checks shit. You're hired. | … Nobody checks shit. You're fucking hired. | 6 (swearing in the rhythm) |
| town | By Tuesday, you're delivering for the whole fucking town. | Still no gift. So you take every route in the whole fucking town. | 1 (engine: not found → go bigger) |
| promote | You're so fast they promote you. Then again. Then again. | Your rate is so high the algorithm promotes you. No human has ever seen your face. | 2 |
| jassy | Christmas Eve, Andy Jassy is wearing your old vest. You run Amazon now. | Christmas Eve, the algorithm makes you CEO. The old CEO gets your vest. | 2 (no real name on screen or in voice) |
| leo | You point the Amazon Leo satellites at every box on Earth. | From Amazon's satellites, you can see every box on Earth. | 3 |
| earth | Eight billion boxes on eight billion porches by morning. | Eight billion boxes. Not one of them is Mom's. | 3 |
| seller | You pull it up. "Ships from YIWU HAPPY HOME STORE." Third-party seller. | "Ships from YIWU HAPPY HOME STORE." It was never at Amazon. | 4 |
| never | It was never at Amazon. Not even the CEO can touch it. | It's on a boat. Not even the fucking CEO can touch it. | 4 |
| end | December twenty-seventh, it arrives. On the neighbor's porch. With a photo. | December twenty-seventh, your replacement throws it on the wrong porch. Gorgeous photo. | 5 (the safer option) |
Unchanged: hook, drive's ending, jfk8, vest, tot, van, porch, ring, wait, mom. Swear count is now 6 (fucking ×5, shit, fuck).
Build choice tied to the judge: "your replacement" is shown as the old CEO (generic grey-haired exec, no likeness) in your
hi-vis vest throwing the box, so the end pays off `jassy` without naming anyone.

## Build plan (where each piece was searched, what was found)
find = `node reelkit/find.mjs`, PF = `reelkit/tools/fetch_polyfork.py search`. Sheets: `reels/amazon/scratch/find_sheet.png`, `find2.png`.
| piece | searches | result / used |
|---|---|---|
| phone + tracking / map / listing / delivered screens | find "phone" (quaternius Phone, oga smartphone-2: blank slabs); PF "smartphone" (102-tri slab) | screens are custom text → hand-built giant handset + canvas screens, generic UI, no store logo/colours (`E.handmade`, checked in prop_preview) |
| delivery van ("Rivian") | find "van\|truck" (kenney van, oga vans); PF "delivery van" | `polyfork/delivery-van-84f155` (white, blue DELIVERY band, no smile logo) |
| warehouse outside (JFK8) | find "warehouse", "industrial\|factory" (kenney city-kit-industrial, small); PF warehouse / industrial building / loading dock | `polyfork/light-industrial-shed-4e2349` ×3 + JFK8 sign (textPanel) + Polyfork vans; brick depot/harbour fetched but read as 1900s brick, not used |
| warehouse inside: racks, boxes, conveyor, forklift, pallets | find "shelf\|rack", "cardboard\|box", conveyor, pallet, forklift; PF shelving rack / pallet racking / conveyor / forklift / pallet | `polyfork/pallet-racking-bay-bf8fc7` (162 bays), boxes as instanced cubes (thousands; kenney cardboardBoxClosed for hero boxes), `roller-conveyor-run-738ae2`, `cargo-forklift-91f591`, `timber-eur-pallet-a1f655` |
| hi-vis vest | find "vest" (gravestones); PF "safety vest" (nothing wearable) | hand-built, reusable: `reelkit/chars/work_wear.js` `hiVis()` |
| scanner gun | find "scanner" (body scanner); PF "barcode scanner" | `polyfork/handheld-barcode-scanner-495f95` |
| Gatorade bottle | find "bottle" (ketchup/soda/pirate); PF "sports drink bottle" (`bottle-ca0f79` is a wine-style bottle) | hand-built clear bottle, orange cap/label, bolt mark, no logo |
| PS5 / Mom's gift boxes | find "PS5\|console" (none), "cardboard\|box"; PF ps5/game console (none) | kenney `cardboardBoxClosed` + label panels ("PS5 FRAGILE", "YIWU HAPPY HOME STORE") |
| Ring doorbells | find "doorbell" (none); PF "doorbell" (none) | hand-built generic doorbell (blue ring, lens), one per house |
| minivan | find "minivan" | `polyfork/family-minivan-924de0` |
| street, houses, snow, lights | kit | `sets/suburb_night.js` + `sets/xmas.js` dressStreet/snow |
| your car | kit | `makeDrivingCar` (no sign) |
| algorithm screen, search screen | custom text | hand-built canvas panels |
| CEO office | kit `room.js` + PF "office" | room + `polyfork/office-desk-021eb3`, `office-chair-7c9874`, night windows |
| satellites | find "satellite" (kenney dishes = ground dishes); PF satellite | `polyfork/comm-satellite-fdc2cd` |
| Earth | find "earth\|globe" (earthworm); PF earth/globe/planet (classroom globe on a stand) | hand-built sphere with procedural continents + instanced boxes |
| container ship | find "ship\|boat", container; PF container ship / cargo ship | `polyfork/cargo-freighter-d89fdc` + kenney `watercraft-kit/cargo-container-a` with a YIWU label |
| TV in Mom's living room | find "television\|tv" | kenney `televisionModern` + `cabinetTelevision`; the picture is a live render of the CEO office (render target), lower third generic "NEW CEO: ASSOCIATE #A-11482", no network logo |
| gift card | kit | `holiday_props.giftCard` in green, "COFFEE GIFT CARD $25" (no Starbucks logo) |
| living room | kit | `sets/xmas_living_room.js` |
`review.sh` asset check prints BUILT for truck/warehouse/van/porch/satellite/ship/boat: these are the words in comments and the
canvas truck icon; every one of those things on screen is a catalog/Polyfork model (rows above).

## Build log
- Voice: Kokoro am_michael, speed 1.45 × atempo 1.27 → 48.6 s, 230 words, ~292 wpm overall (pace experiment target ~300).
  SAY fixes: JFK8, PS5, CNBC, CEO, 2011, YIWU HAPPY HOME STORE, Gatorade ("Gaytorade" spelling; plain spelling at this tempo
  came out as "gay raid"), Rivian. `fix_words.py` rebuilds voice.json from the script words after whisper.
- Captions: figuring/santacon convention, profanity shown uncensored and highlighted.
- Cuts: 20 lines → 41 sub-cuts (about 1.2 s each).
- Music: Jingle Bells (Calm), Kevin MacLeod CC BY 4.0, the same bed as homeforxmas, under the whole reel (holiday reel; a
  per-reel call). Credit is in caption.txt.
- SFX generated once with ElevenLabs into the shared cache: barcode_scanner_beep, warehouse_ambience_conveyors, ocean_waves_open_sea, liquid_pour_plastic_bottle.

## QA (final render, renders/amazon.mp4, 48.8 s)
- Pipeline: make_reel2 ~110 s end to end per pass (the render step itself ~46 s cold, ~15 s with the shot cache); 6 render passes.
- `check.sh`: 91/100. Every check PASS except "camera inside/against geometry", which flags the flat full-screen UI inserts
  (the algorithm dashboard 28.4-29.7 s, the CEO-office/space frames, the search screen, the 0.1 s white photo flash).
  Looked at each: they are intended screen inserts, not a camera in a wall. Accepted.
- Subject check: 0 FAIL, 8 WARN (reveals, small flying props). motion_score 92/100, 8 weak windows, no static shot.
- Critic (`--runs 3`): run 1 12/20 picture match, 11 fixes; after fixes run 3 17/20, 6 fixes, "ending lands: yes".
  Fixed from the critic: hook date cropping; hired (blank wall, scanner over the face); vest throw (bigger vest, toward the
  camera); jassy (faces blocked; hands on hips; DEC 24 + a tree in the office); old CEO's scanner lowered; ring (bottle bigger,
  you turned to the doorbell); porch + end ("WRONG HOUSE" pop, bigger PS5 label, end shot reframed so the old CEO's face shows);
  mom (new sub-cut of Mom's face before the TV shot; tighter TV); search screen fits; promote dashboard smaller; listing reframed.
- Left as is on purpose: viewers say the van/bottle/TV/card don't look like Rivian/Gatorade/CNBC/Starbucks. That is the
  no-logo, no-trade-dress rule for this reel; the brands live in the voice and captions.
- Cost: `session_cost.py --reel amazon` -> 0 h 29 min of working time logged for this session (cost.json); critic 3 runs ≈ $1.15 each pass.
- Lead review (after the first hand-back): `never` now has a third sub-cut. The CEO in his suit is at the end of the pier, seen 3/4 from the front, angry, with one arm stretched toward the ship. Then a long lens follows the freighter sailing away, with a big tag on the crate ("MOM'S GIFT / ETA: DEC 27"). This also fixes a bug where the crate sat at the wrong world x and never appeared. `end` throw: the old CEO is framed full/medium, face readable, winds up and lobs the box, "WRONG HOUSE" pops, then the Delivered phone. I re-rendered only these shots (`--shots=never,end`). The subject check on them has 0 FAIL. check.sh is 82/100 (was 91): the preview file is now 30.2 MB, just over its 30 MB limit, and the motion median shifted. The flat-UI flag is the same as before.
