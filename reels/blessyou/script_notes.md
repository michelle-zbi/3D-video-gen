# blessyou: script notes (reelkit/docs/script_lab.md run, 2026-11-23, no owner direction)

## Context loaded
- PLAYBOOK, LEARNINGS (incl. meme-word + recent-events banks), FORMATS, library/reels.csv, `ig_stats.py report` (local only; no pull, API rate-limited).
- Own data: door (horror) 2,934 > grandma (emotional) 1,912 > mars 1,876; funeral boat 263 at 1.3 h. Horror rule-story is our best format.
- Done premises skipped: door, mars, six-seven, stole the car, grandma lies, toy box, funeral boat, lucia/npc GTA.

## Fresh outliers (discover.csv, outlier ≥ 3, age ≤ 7 d at the 2026-11-22 pull) → everyday act
- ralph "Don't Look Down" 98× → looking down; "I stood on my tiptoes" 70× → tiptoes; "My mom can't wink" 26× → winking; "Your lie becomes true" 15× → lying; "The Crack" 3.9× → stepping on a crack; "My dog went down the drain" 5.2× → the bath drain; "Wrong number" 6× → a phone call
- cipher "Your cloud tells your feelings" 46× → moods; "the wish frog" 35× → wishing; "When you're happy you float" 6× → being happy
- yastor200 "woke up at twelve" 27× → waking up; craftee "We only move when it blinks" 7.8× → blinking; stickman "My crush thinks I can't hear her" 24× → headphones
- semigenius (views only): T-shirt in December 8.0 M → being cold; parallel parking 1.2 M; hangover 0.87 M; sweaty first date 0.66 M

## This week (verified)
- Thanksgiving is Thursday 26 Nov 2026 (fourth Thursday); Black Friday 27 Nov. Everyday acts: going round the table saying thanks, family dinner, food coma, travel.
- First cold snap / snow forecasts for Thanksgiving week in the northern US (no specific figures used).
- Meme: "Polar Bear 2026" / "Remember November 2026 is coming" (knowyourmeme.com/memes/polar-bear-2026) is live now that it's November 2026.
- Travel counts (AAA ~81.5 M) were for 2025, so not used.

## 10 premises (premise score /60 = universal×2 + hook×1.5 + stack×1.5 + emotion×1)
| # | hook | format | loved one / cost or twist | score |
|---|---|---|---|---|
| 1 | In this town, whatever you say you're thankful for at dinner disappears. | F1 horror + Thanksgiving | Mom vanishes; dinner under the floor | 55 |
| 2 | In this world, when your phone dies, you die with it. | F2 emotional | Dad; trades his last percent | 54.5 |
| 3 | In this town, if you sneeze and nobody says bless you, something does. | F1 horror | little brother; the thing waits for my first sneeze | 53.5 |
| 4 | In my town, if you step on a crack, it opens. | F1 horror | Mom ("break your mother's back") | 44.5 |
| 5 | Thanksgiving's Thursday, and Grandma asks if you're seeing anyone. | F4 news escalation | grandma; lie spirals | 45 |
| 6 | You've got hiccups at Thanksgiving dinner, and the whole family's watching. | F3 escalation | family; each fix worse | 42 |
| 7 | You're so full after dinner you unbutton your jeans. | F3 escalation | none; food-coma chain | 40.5 |
| 8 | You sneeze in a dead-silent exam room. | F3 escalation | none | 39 (drop) |
| 9 | Thanksgiving's Thursday, and you're stuck in traffic with your whole family. | F4 news | family | 37.5 (drop) |
| 10 | In 2023, a polar bear warned us: remember November 2026. It's November. | wild card (meme) | none; not an everyday act | 32.5 (drop) |

Kept 1–3 (all ≥ 53), all long rule stories (tie-break b: the format our own data likes).

## Scripts (full rubric /100, after one rewrite of the two weakest criteria)
| criterion (weight) | blessyou | thankful | battery |
|---|---|---|---|
| universal (2) | 10 | 8 | 10 |
| hook (1.5) | 8 | 9 | 10 |
| stack (1.5) | 10 | 10 | 10 |
| escalation (1) | 8 | 8 | 8 |
| image density (1) | 9 | 8 | 8 |
| ending (1) | 9 | 9 | 8 |
| emotional core (1) | 9 | 10 | 10 |
| rule payoff (0.5) | 10 | 10 | 10 |
| comment driver (0.25) | 10 | 9 | 8 |
| pace fit (0.25) | 10 | 10 | 9 |
| **total** | **92.0** | **89.25** | **93.25** |

Breakdowns: reels/<slug>/grade.md.

## Winner: blessyou
All three are within 5 points, so the tie-break decides. blessyou is horror (our best format and the owner's ask), runs on the most universal act on the list (PLAYBOOK F1 names the sneeze), and has the cleanest flip ending. battery scores 1.25 higher, but it is grandma's skeleton again (a life-currency counter on the chest, a kid paying for family) and would muddy the open emotional-vs-horror test.

**Experiment knob:** this is the horror leg of "emotional In-this-world vs horror" (grandma = the emotional leg), and it keeps the vote CTA ("BLESS or RUN?") the same as toy box and funeral boat. Nothing else changes: no music, Liam voice, long rule story.

**Render notes (for the pipeline, not done here):** night grade, bedroom set (reelkit/sets/bedroom.js) for Milo's room and the wall, suburb_night for the street gags; the thing ~9 ft and grey, head bent at the ceiling; Mr. Hobb's empty car with the window down; a key on its wrist; pepper cloud; every window cracking. Voice ~250 wpm.

## Facts verified
- Thanksgiving 2026 = Thu 26 Nov (theworlddata.com/thanksgiving-travel-statistics-in-us). Used only as "winter" here. The script says nothing else that needs checking.
