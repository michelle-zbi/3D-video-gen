# timessquare: notes (2026-12-27)

audience: general | event: New Year's Eve, post Thu Dec 31 | format: 2nd-person escalation chain
status: script v2 approved by the owner 2026-12-27 ("Sure cowboy"), then the catchphrase "certified problem solver" was replaced with "Easy fix." on request.
voice: local Kokoro (am_michael), as in santacon and figuring. Word timings: `reelkit/audio/align_words.py` (Whisper's model host is blocked in the cloud).

## Where the script came from
- Owner (2026-12-27): "okay yes, time square one and dec 31, but can we make it humorous like the ball is shaped like a ballsack for some reason".
- `lines.txt` = v2, written in the thread "Draft new reel ideas and scripts"; facts checked there: no bathrooms and leaving loses your
  spot (secretnyc.co ball drop guide), Olive Garden $699 a head last year (amny.com), Vince Lombardi service area (njta.gov).
  Pen size, Doug and the queue number are made up.
- Look: crystal ball, the outline is the whole joke. Nothing anatomical, no skin tones (lower risk of Instagram limiting it).

## Build plan: where each piece was searched, what was found
| piece | searched | result |
|---|---|---|
| Times Square | Slop New York stills (as in santacon) | its WebGPU renderer loses the device on a machine without a GPU, so no plates here. Used the same surveyed footprints and heights (NYC Open Data) in our engine: `reelkit/sets/timessquare.js`. The camera can move. |
| the ball | find.mjs "disco, crystal, crown" | only space-kit rocks. Built `reelkit/props/nyeball.js` |
| crowd | kit: `makeSantaCrowd` | Santas only. `reelkit/chars/crowd.js` = same idea in winter coats |
| crowd barriers | find.mjs "barrier, fence" | road pieces and garden fences only. Built `makeBarricades` |
| hair dryer | find.mjs "hair dryer" | nothing. Built in the scene |
| diaper | not in the catalog (find.mjs "diaper") | built in the scene, on `YOU.root` |
| hats, earmuffs | kit: `holiday_wear.js` | used as is |

Polyfork, Kenney's site and itch.io were not reachable from the cloud machine, so Polyfork was not searched and there are no mocap clips.
