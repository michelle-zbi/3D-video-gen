# lastslice: script notes (2026-11-25, Thanksgiving is tomorrow, Thu 2026-11-26)

style: realistic

## Brief
Owner asked for a Thanksgiving reel in the approved realistic look (experiments/kitchen_test/real.html +
~/Desktop/realistic-food-test.png): scanned/PBR props on a real dining table, warm window key, cool rim, candle light.
We have no realistic humans and acting characters must be ours, so the props are the cast. Funny or warm-funny,
no heavy horror (thankful + foodcoma are already queued horror-ish Thanksgiving reels), 30–36 s (IG API fails over ~40 s).

## Premises (Thanksgiving + realistic props only), premise score = universal×2 + hook×1.5 + stack×1.5 + emotional×1 (/60)
| # | hook sentence | format | U | H | S | E | score |
|---|---|---|---|---|---|---|---|
| 1 | POV: you're the last slice of pie on Thanksgiving. (everyone's too polite to take it, so it gets cut smaller and smaller) | POV object, escalation | 9 | 9 | 8 | 5 | **48.5** |
| 2 | I've been lit since 2 PM. Dinner was supposed to be at 2 PM. (the candle melts as the turkey runs late) | POV object, time-lapse runner | 8 | 8 | 8 | 5 | 45.0 |
| 3 | The empty chair has waited all year for Uncle Ray. | emotional object | 7 | 7 | 6 | 9 | 42.5 (and too close to thankful's empty chair) |
| 4 | I'm the centerpiece pumpkin. Nobody eats me. Every year. | talking-food, warm | 6 | 7 | 8 | 6 | 40.5 |
| 5 | Day one in the fridge: the leftovers are still optimistic. | object diary | 8 | 7 | 5 | 4 | 38.0 (needs a fridge set) |
| 6 | Two hands, one wishbone, and a wish they both can't get. | hands-only, twist | 7 | 7 | 6 | 5 | 38.5 |
| 7 | The gravy boat has one job, and the table is a flood zone. | escalation | 6 | 6 | 5 | 3 | 31.5 |
| 8 | The sweet potato was told it's dessert AND a side dish. | talking-food | 4 | 6 | 6 | 3 | 29.0 |

Kept 1, 2, 4 for full scripts.

## Scripts (rubric /100: universal 2, hook 1.5, stack 1.5, escalation 1, image 1, ending 1, emotional 1, rule .5, comment .25, pace .25)
| criterion | A last slice | B candle ("lit since 2 PM") | C centerpiece pumpkin |
|---|---|---|---|
| universal ×2 | 9 | 8 | 6 |
| hook ×1.5 | 9 | 8 | 7 |
| stack ×1.5 | 10 (gags, cost, twist, shame, rule pays off, echo) | 8 | 6 |
| escalation ×1 | 9 (each cut is caused by politeness; the runner shrinks) | 7 (one-note: it just gets later) | 5 |
| image ×1 | 9 | 7 | 7 |
| ending ×1 | 8 (four more pies → loops to "last slice") | 7 (candle dies as dinner lands) | 7 (becomes pie in December) |
| emotional ×1 | 5 | 5 | 6 |
| rule ×.5 | 8 ("nobody wants to look greedy" drives every cut and the leftover save) | 6 | 4 |
| comment ×.25 | 9 (TAKE IT or LEAVE IT) | 6 | 5 |
| pace ×.25 | 9 (126 w ≈ 30 s + beats) | 9 | 9 |
| **total** | **86** | **75** | **63** |

Rewrite pass on A's two weakest (emotional core, ending): the narrator pays a visible cost every beat (half of you leaves
on her fork, "you felt that"); the ending is a callback that turns into the loop (four more pies, every one ends up the last slice).
grade_script.py: 0 '!' / 0 '~' after fixing "Half of you is gone" (no picture) → "Half of you leaves on her fork."

## Winner
**A, the last slice** (86): the most universal Thanksgiving moment that needs no person on screen. The runner (the slice
getting cut smaller) is a physical prop in every shot, the family exists only as forks, knife and voices, and the ending
loops into the hook.

## Experiment knob
- Style: first **realistic** reel (scanned/PBR props, no blocky characters) vs our Roblox look. Everything else matches the
  short-comedy knob from foodcoma/thermo (~33 s, ~1.7 s cuts, music bed on).
- Caption knob: emoji off (first no-emoji caption), line1 = teaser, CTA = vote.

## Facts
- Thanksgiving 2026 = Thursday 26 November (fourth Thursday; verified in the 2026-11-23 lab). Nothing else factual is said.

## Build plan
- Set: reelkit/sets/real_dining.js (harvested from experiments/kitchen_test/real.html + fixes: room with window glow,
  wainscot, sconces/oil lamp, DOF; sweet potato on the table at real size; nothing important cropped).
- Story props: fork / knife / cake server / Tupperware with a "PIE" label / taper candles that burn down (reelkit/lib/real_props.js).
- People: none on screen. Forks and the knife enter from the frame edge (handles cropped). Voices: Liam narrator, aunt/uncle/grandma lines.
