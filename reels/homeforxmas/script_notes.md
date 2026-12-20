# homeforxmas: script notes (script approved 2026-12-18)

audience: general
style: roblox
format: 2nd-person escalation chain (FORMATS #3), posting Fri Dec 18 (the weekend people go home for Christmas)

## Steps taken

1. Dunesday postmortem (2026-12-18): 2,256 views at 30 h against figuring's 111,894, with 41.9% skipped in the first
   3 s. Read as a hook that needs insider knowledge, an opening where nothing happens, and a payoff after the average
   viewer had left. This reel is the counter-test: a situation anyone can read with no prior knowledge, visible in
   frame 1, first gag by ~4 s.
2. Owner picked "home for the holidays" (they saw one go viral; no link shared yet). First draft (Dad tells everyone
   your rent; church sign) is kept as `lines_v0_church.txt`. The owner rejected it as "too religious" and asked for AI or
   gooning instead. Two drafts: `lines_ai.txt` (Mom says you "work in AI") and `lines_goon.txt`. The owner picked the
   gooning draft ("sure b"). It is now `lines.txt`.
3. Searches: `caption_grep.py laguardia airport tsa "home for" "childhood bedroom" "flight home" hometown`: no
   relevant meme-page captions. WebSearch (extended) for Reddit "home for the holidays" starter packs: no threads
   surfaced. All details below are model memory or made up, shown to the owner before approval.
4. Earlier notes checked for owner strikes on home/holiday details (blessyou, foodcoma, lastslice, thankful, thermo):
   none apply. Details not used before: the towel under the door, the Wi-Fi data app, the HOA lights contest, Channel Five.

## Where each detail came from
- 19-year-old brother hasn't left his room since Thanksgiving: made up (archetype: model memory)
- towel under the door, blinds taped shut, fan turning on: model memory of the meme, unverified
- "studying for the LSAT", dropped out of community college in October: made up
- Dad's Wi-Fi app showing data per device ("four terabytes"): model memory (Eero/Xfinity apps show usage per device), unverified; number made up
- purple LED strips, ring light, three monitors (the "goon cave" set dressing): model memory of the meme, unverified
- HOA Christmas lights contest, $500 prize, the Hendersons' inflatable Grinch: made up (lights contests are common; unverified)
- Aunt Deb on Facebook: made up (recurring archetype, also in lines_v0)
- Channel Five filming the display, cutting to weather, the Snuggie: made up
- The trophy named "the Tyler" that nobody touches: made up
- The word "gooning" is never said; innuendo by suggestion only (as on dunesday)

## Build (2026-12-18)

| piece | searched | found | used |
|---|---|---|---|
| street / house | kit | `sets/suburb_night.js` | family house = SUB.HERO; Tyler's window hand-built on its front |
| dining room | kit | `sets/dining_room.js` | perSide 2, night |
| hallway, Tyler's room | kit | `sets/room.js` + `doorLeaf` | rooms at x=300 / 420 |
| yard inflatable Grinch | catalog: snowman only; Polyfork "inflatable" | christmas-yard-inflatable (a Santa) | recoloured skin to green |
| string lights | catalog 0; Polyfork | roofline-string-light-run | on every other house |
| trophy | catalog kenney/mini-arena; Polyfork | polyfork trophy-8b9bd5 | used |
| news camera | catalog 0; Polyfork "news camera" | 1960s studio camera | used |
| velvet ropes | catalog 0; Polyfork | velvet-rope-stanchion | used |
| desk, chair, monitors, cans | catalog | kenney furniture/food kit | used (monitor screens hand-built planes) |
| ring light | catalog 0; Polyfork 0 (lanterns only) | none | hand-built (`E.handmade`) |
| microphone | catalog 0; Polyfork: floor stand only | none usable | hand-built handheld mic |
| towel under the door | catalog: hanging towels | none rolled | hand-built |
| snuggie, LSAT book, window blinds + tape, HOA sign, plaque | story-specific | | hand-built |
| fan | kit | `makeStandFan` | used |

Sound: library + one new ElevenLabs sound in the shared cache (`box_fan_whirr`). Music bed: "Jingle Bells (Calm)",
Kevin MacLeod, incompetech.com, CC BY 4.0 (credit in the caption). File: gitignored `music/beds/jingle_bells_calm.mp3`.
Render: `MUSIC=$PWD/music/beds/jingle_bells_calm.mp3 reelkit/make_reel2.sh homeforxmas`.

QA: check 84/100. The remaining "camera inside geometry" spans are the full-screen weather card (38.9–40.1 s) and the
plaque close-up (42–43 s), both flat on purpose. Subject check: one FAIL on `end` (trophy "hidden behind roundTree"),
but stills at 43.15 and 43.4 s show the trophy clear, so it's a false alarm. Cold watch (first render): 9/16 matched,
7 partly, 0 missed. Fixed after it: the towel (was a tube), the HOA sign showing too early, monitors blocked by Tyler's
head, the Snuggie reveal, the cameraman (now carries a camera), the "Wait" beat, the DEADBULLS caption (script words
via `fix_words.py`), the clipped DROPOUT pop. Final render 85 s.
- Session cost (session_cost.py): 108,742 out, 346,759 fresh in, 20.9 M cached re-reads (the session also covered the dunesday postmortem and the scripts).

## Review loop (2026-12-18, owner: "do the review in the loop until its ready")
Nine more rounds of cold watch → fix → re-render. Cold-watch picture match by round: 9, 11, 13, 12, 13 (3 viewers), 13, 14,
14, 13, **15/16** at the end (3 viewers, 0 missed lines). What changed:
- Family told apart: you = brown ponytail + green hoodie; Mom = auburn bun; the brother stays unseen until the door opens.
  Hook cut on "nineteen-year-old" goes to his door, not your face.
- Towel = Polyfork throw blanket (catalog `polyfork/throw-blanket-f1ab26`) recoloured blue. Blinds shot pulled back to
  show the taped window.
- Both fan beats show the fan (it moved to the room's front corner after the chair hid it).
- Tyler's setup: three separate monitors with video thumbnails, ring light in frame. Snuggie = red buffalo-plaid
  blanket with the hood up.
- Contest sign moved clear of a tree, shown only in the `hoa` shot. HOA lady faces the camera.
- Win restaged under Tyler's window. End adds a DO NOT TOUCH sign and the HOA lady leaning away (ending now "lands: yes").
- Left as is: "every fork goes down" shows shocked faces, not forks (the kit fork is too thin to read; an insert was tried and dropped).
QA: check 84/100. Its FAIL is the full-screen weather card and the plaque close-up, both flat on purpose. Loudness -14.0 LUFS.

## Christmas pass (2026-12-19, owner: "more overtly christmassy", "less glowy")
- New kit module reelkit/sets/xmas.js (snowGround, dressStreet, streetSnow, softenGlow, litBulbs, treeCorner, christmasTable); costumes from reelkit/chars/holiday_wear.js (subagent).
- Assets: Kenney Holiday Kit (CC0) + Polyfork Christmas pieces (local only). Sweaters/hats hand-built (catalog + Polyfork empty for sweater/santa hat).
- Glow: bloom 0.35 -> 0.14 (threshold 0.92), window glow sprite 6 -> 1.6, porch/lamp sprites x0.3, LEDs/ring tone-mapped, purple lights ~ -35%.
- Mom has no Santa hat on purpose: cold watch lost track of her under one. Back-wall bulbs removed in Tyler's room so the LED strips read as LEDs.
- Cold watch after the pass: 14/16, then 13/16 (run noise; the street item was fixed). Still partial: "every fork goes down".
