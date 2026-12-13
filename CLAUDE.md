# 3d-video-gen: notes for coding agents

This repo makes vertical storytime reels (blocky Roblox-style characters, narrator, one-word captions) with three.js
rendered in headless Chrome. To make or edit a reel, follow `.claude/skills/make-reel/SKILL.md` (Claude Code loads it
as the `make-reel` skill; other agents can just read it).

Key docs:
- `docs/CRAFT.md`: what makes a reel good. Read before building.
- `docs/AUDIENCES.md`: audience profiles (`kids`, `general`). Every reel is written for exactly one.
- `library/PLAYBOOK.md`, `library/FORMATS.md`, `reelkit/docs/script_lab.md`: how to write the script.
- `reelkit/docs/ENGINE.md`, `reelkit/docs/KIT.md`: how to build the scene, and what already exists.
- `reelkit/README.md`: map of the code.

Rules:
- Show the script (lines.txt) and get an OK before generating voice or building the scene.
- Find before you build. Hand-building a set, prop or costume is the last resort. Look in this order and stop at the
  first good hit: (1) the kit and local catalog, `node reelkit/find.mjs <thing>`; (2) Polyfork,
  `reelkit/tools/fetch_polyfork.py search "<thing>"`; (3) the wider web: open-source three.js projects on GitHub, CC0
  packs, Sketchfab, BlenderKit (check the licence; non-redistributable files stay in gitignored `assets/`).
  A build plan shown to the owner lists, per piece, where it was searched and what was found. "Hand-build" is only
  allowed on a row whose searches came back empty. A hand-built prop is wrapped in `E.handmade(obj, 'label')` and
  looked at (`reelkit/prop_preview.mjs <name>`) before it is used. New reusable pieces go into `reelkit/`, not the scene.
- One headless-Chrome job at a time, always through `reelkit/lock.sh` (make_reel2.sh does this itself; wrap
  review.sh, stills.js, subject_check.mjs, prop_preview.mjs, find.mjs --sheet, set_preview.sh and render_fast.mjs: `reelkit/lock.sh reelkit/review.sh <name>`).
- Activate the venv (`source .venv/bin/activate`) so python tools find numpy etc.
- Look at review sheets and QA output (`review.sh`, `check.sh`) yourself before calling a render done.
- Render at 1080p unless 4K is asked for.
- Never commit `.env`, keys, generated audio, music or downloaded third-party models. Never use Roblox Toolbox models.
  Commercial songs are allowed when the owner asks for one (owner, 2026-12-12); the file stays in gitignored `music/`.
- New files go in `reels/<name>/` or the matching `reelkit/` folder, not the repo root.
- Asked how a reel did, or why it did well: pull the numbers first, never answer that they are unavailable
  (`python3 reelkit/insights/ig_stats.py pull`, `comments`, then `postmortem --reel <name>`; the token is `IG_TOKEN`
  in `.env`; for YouTube also `reelkit/insights/yt_stats.py pull` and `postmortem --reel <name>`). Then follow script_lab.md step 7: fill the "Reading" in `reels/<name>/postmortem.md` and update
  `library/LEARNINGS.md`. At the start of any reel session, do the same for every posted reel that has no postmortem.
- Every reel keeps `reels/<name>/script_notes.md`: audience, the steps taken, the searches run and what they found, and
  for each detail in the script where it came from (owner / a source URL / model memory, unverified / made up).
  Write it when the script is approved, not afterwards. `reels/santacon/script_notes.md` is the model.
