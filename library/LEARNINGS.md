# What we've learned from our own posts

Living file. The daily routine reads it before writing a reel and appends to it after each stats pull.
Evidence first: each line names the reels and numbers behind it. Small samples; treat single-reel results as hints.

## Current beliefs (update, don't just append)
- `general`: a reel built on details a specific group recognises as theirs gets shared. Evidence: `santacon`, 6,847
  shares against 4,550 likes at 30 h (52.8 per 1,000 views); no earlier reel passed 15 shares. `elf`, the same
  structure a day earlier with generic family details for `kids`, got 1 share. One hit plus one near-control: still
  a hint, but the structure alone is ruled out as the cause.
- `general` + group-recognisable NYC details works without an event day: `figuring` (no event) hit 112k views and
  26.7 shares per 1,000 at 21 h, with the best watch share on the account (56.9%). `santacon` (event day) shares at
  twice that rate but holds attention worse. Two reels: the details are the cause; event timing may add sharing.
- The 2nd-person escalation chain (~43 s, late twist) holds attention: `elf` 55.5% watched, best on the account;
  `santacon` 38% at a similar length. It does not by itself produce shares or views. One reel, a hint.
- A "comment YES or NO" vote CTA does not draw comments: 1 comment across six `vote-cta` reels. Six reels.
- `general`: for stereotype details, the owner's pasted post and the model's own memory (owner-checked) worked; news
  web searches returned none. Evidence: `reels/santacon/script_notes.md`.

- Before `santacon`, format did not move sharing: ten reels across horror, emotional, what-if, escalation and
  holiday hooks all got 0–15 shares, and low-view reels (`steal`, `blessyou`, `funeralboat`, 167–285 views) had
  ordinary retention, so they were under-distributed, not abandoned. Evidence: the ten postmortems of 2026-12-13.
- Posting on the day of the event is the one choice the two most-viewed reels share (`foodcoma` 9,776 on
  Thanksgiving, `santacon` 95k on SantaCon). Two reels, a hint.

## Open experiments (one or two knobs at a time)
| experiment | reels | status |
|---|---|---|
| Premise kind: micro-annoyance to absurd scale (F3b) vs place/event specifics (F3) | next F3b reel vs the holiday slate | open, 2026-12-19 |
| Pace: ~300 wpm voice + ~1 s cuts vs our usual ~255 wpm / 1.5–2 s | the next 2 reels at the faster pace | open, 2026-12-19 |
| Look: 2D pixel big-face (homeforxmas) vs 3D blocky | homeforxmas vs the next 3D reels | open, 2026-12-19 |
| Look: game HUD overlay (pixel2d + `hud.js`: SKIP button, quest, nameplates with levels, toasts, menus; ≤ 2 widgets on screen, popups ≤ 4 words) vs plain pixel big-face | skipcutscene vs homeforxmas | open, 2026-12-20 |
| Look: paper-cutout 2.5D (flat code-drawn puppets with big faces + toon/ink 3D sets, camera never still; `reelkit/cutout`, `look/cutout.js`) vs 3D blocky R6, everything else at the house F3b recipe | deadbulb vs batteries | open, 2026-12-20 |

## Log
- 2026-12-13 — `santacon` (general, escalation chain, posted on the event day): 94,242 views, 72,638 reach, 3,929
  shares, 353 saves, 3,205 likes, 37% skip, 22.4 s avg watch at 21.4 h. Previous best `foodcoma`: 9,776 views, 6 shares.
  Skip and watch time are ordinary for us; shares are 260x the previous high. Topic, timing, style and profanity all
  changed at once. Provenance of every detail: `reels/santacon/script_notes.md`.
- 2026-12-13 — postmortems written for door, mars, six7, steal, grandma, funeralboat, blessyou, thankful, foodcoma,
  lastslice (readings in each `reels/<name>/postmortem.md`). `elf` and `toybox` have no usable row in reels.csv
  (no story_dir / no media id), so none was written.
- 2026-12-14 — `santacon` at 30 h: 129,595 views, 6,847 shares (52.8 per 1,000, up from 41.7 at 21 h), skip and
  watch still ordinary. `elf` postmortem written at 56 h (folder created for it; sources in `~/roblox-reel/reels/elf/`):
  1,405 views, 1 share, 55.5% watched (account best), 0 comments on the YES/NO ask. Read as a near-control for
  santacon's structure. `toybox` still has no media id in reels.csv.
- 2026-12-15 — `figuring` added to reels.csv, postmortem at 21 h: 111,894 views, 2,984 shares, 28.5% skip, 56.9%
  watched (account best). `santacon` at 69 h: 150,373 views, 8,107 shares, growth slowing (+16% since 30 h).
- 2026-12-18 — `dunesday` postmortem at 30 h: 2,256 views, 36 shares (16 per 1,000), best save rate on the account,
  but 41.9% skip and ~34% watched. Same recipe as santacon/figuring, ~50x fewer views. Read: fandom-gated hook (Dunesday +
  Lincoln Square + 70mm) and a static dark opening failed the first test batch; the payoff came after the average
  viewer left. Belief (1 reel): the hook's situation must be readable with zero prior knowledge, and visible in frame 1.
- 2026-12-20 — `homeforxmas` postmortem at 5.3 h (2D pixel big-face look, suburban family, no profanity): 2,203 views,
  0 shares, 27.5% skip, 57.6% watched (account best, just above figuring's 56.9%). YouTube 612 views. Hint: the pixel
  look holds attention; the topic, not the look, drives sends. Re-read at 72 h.

