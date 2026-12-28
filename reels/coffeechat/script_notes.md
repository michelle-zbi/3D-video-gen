# coffeechat: script notes (2026-12-27)

audience: general
format: 2nd-person escalation chain
status: full scene built 2026-12-27/28. Look picked by the owner on 2026-12-27: B, the blocky cast path-traced (`reelkit/real/real.sh coffeechat`).
`?people` still shows the realistic-human look test (hook and claire only).
voice: local Kokoro (am_michael), as in timessquare; "Easy" is stretched and louder. No music (none on the cloud machine).

- Script: draft from the "Reel ideas and scripts" doc. Owner answered "sure" when asked about building it (2026-12-27).
- Owner wants "easy" stressed in the voice on "Easy fix."
- Owner wants the 3D to look more realistic and would take slower renders for it.
- From the owner's screenshot (a fumbled coffee chat with an AI safety club president): the drink mix-up, the club,
  "fieldbuilding". The rest is made up.

## Pieces: where they were searched, what was used

Polyfork and Poly Haven are blocked from the cloud machine, so only the kit and the CC0 pack (release `assets-v1`) were searched.

| piece | searched | used |
|---|---|---|
| cafe | kit: `makeCoffeeShop` (huss_props) exists, but it is a bright cartoon shop | new `reelkit/sets/cafe.js`, neutral enough for both looks |
| takeaway cup | kit: `makeLatte` (ipo_props) is two cylinders, no lid or name | `makeTakeawayCup` in `cafe.js` |
| campus | find.mjs "building, clock tower": low-poly city blocks only | new `reelkit/sets/campus.js`; trees from `makeTree` (style real) |
| data center, plugs | find.mjs "server, rack, plug, outlet, cable": road and space-kit pieces only | new `reelkit/sets/datacenter.js` |
| gym | find.mjs "treadmill, gym, dumbbell": benches only | new `reelkit/sets/gym.js` |
| classroom, bedroom | kit | `makeClassroom`, `makeBedroom` |
| apartment | kit `room` + catalog | Couch_Medium1, lampSquareFloor, pottedPlant, rugRounded, bookcaseOpen |
| car | find.mjs "sedan" | kenney/car-kit/sedan |
| crowd | kit | `reelkit/chars/crowd.js` (from timessquare) |
| medal, plug shirt, phone screens | find.mjs "medal, trophy": a cup trophy only | built in the scene |
| people (look C) | npm/PyPI: MakeHuman base mesh in `anny` (CC0) | `reelkit/real/people.py` |
