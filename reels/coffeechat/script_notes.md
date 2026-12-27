# coffeechat: script notes (2026-12-27)

audience: general
format: 2nd-person escalation chain
status: LOOK TEST. Only the `hook` and `claire` shots exist, each with the blocky cast and, with `?people`, a realistic one.
The full reel waits for the owner to pick a look.

- Script: draft from the "Reel ideas and scripts" doc. Owner answered "sure" when asked about building it (2026-12-27).
- Owner wants "easy" stressed in the voice on "Easy fix."
- Owner wants the 3D to look more realistic and would take slower renders for it.
- From the owner's screenshot (a fumbled coffee chat with an AI safety club president): the drink mix-up, the club,
  "fieldbuilding". The rest is made up.

## Pieces: where they were searched, what was used

The asset library is not on the cloud machine this was built on, and Poly Haven is blocked there, so nothing could be fetched.

| piece | searched | used |
|---|---|---|
| cafe | kit: `makeCoffeeShop` (huss_props) exists, but it is a bright cartoon shop | new `reelkit/sets/cafe.js`, neutral enough for both looks |
| takeaway cup | kit: `makeLatte` (ipo_props) is two cylinders, no lid or name | `makeTakeawayCup` in `cafe.js` |
| people | npm/PyPI: MakeHuman base mesh in `anny` (CC0) | `reelkit/real/people.py` |
