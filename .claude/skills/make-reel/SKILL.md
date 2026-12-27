---
name: make-reel
description: Make a vertical storytime reel (Roblox-style blocky characters, one-word captions, narrator, optional music bed) with the three.js reel engine in this repo. Use when asked for a new reel, a new "In this town..." story, edits to an existing reel in reels/, or help with the reel pipeline.
---

# Make a reel

Read first, in this order:
1. `docs/CRAFT.md`: what makes a reel good (idea, pace, look, sound, QA).
2. `library/PLAYBOOK.md` and `library/FORMATS.md`: the evidence-backed writing rules and format templates.
3. `reelkit/docs/KIT.md`: what already exists (sets, cast, shot helpers, camera moves, props). Import, don't rebuild.
4. `reelkit/docs/ENGINE.md`: the `createReel` API and the 10-step build.

Good reels to copy from: `reels/foodcoma/` (current layout: `voice.py` + `sounds.py`; older reels' `make_voice.py` need an ElevenLabs key), `reels/steal/v2.html`
(engine port), `reels/door/` (cut feel), `reels/huss/` (chant comedy).

## Workflow

### 1. Brief (ask once, then go)
Premise or topic, audience profile (`docs/AUDIENCES.md`: `kids` or `general`; ask if it wasn't given), format, target length, and any reference video. With a reference URL, download it
(`reelkit/insights/add_ref.sh <url>`, needs `yt-dlp`), tile frames and transcribe it; match its framing and pace.

### 2. Script
- `reelkit/new_reel.sh <name> day|night` scaffolds `reels/<name>/`.
- Write `reels/<name>/lines.txt`: one `shot|narration` per line, one shot per clause, 1–2 s each.
  Follow `reelkit/docs/script_lab.md`. Verify real-world facts with a web search.
- `python3 reelkit/insights/grade_script.py reels/<name>/lines.txt` for length and pace only. One draft, then a cold read; no self-scoring.
- **Show the full script and planned length to the user and wait for an OK** before voice or scene work.

### 3. Scene
- One function per shot name in `reels/<name>/scene.html`. Use sets from `reelkit/sets/`, cast from `reelkit/cast.js`,
  shot helpers from `reelkit/shots.js`, moves from `reelkit/look/camera_moves.js`. Build in the scene only what is
  story-specific.
- Props: **run `node reelkit/find.mjs <thing>` for every prop before building it** (add `--sheet` under `lock.sh` to
  see the hits in one numbered picture; `"pizza|pie"` for alternatives). It searches the 5,000-model catalog and the
  kit's `make*` factories. A catalog model almost always looks better than one built from boxes and cylinders. Then
  download CC0 (Kenney, Quaternius, Poly Haven). Polyfork (`reelkit/tools/fetch_polyfork.py`) is not CC0: fine in videos, but never commit or redistribute the files, and credit CC-BY ones. Hand-model only
  story-specific props (custom text, screens, gags), wrap each in `E.handmade(obj, 'label')`, then run
  `reelkit/lock.sh node reelkit/prop_preview.mjs <name>` and read `reels/<name>/handmade.png`: if it doesn't read as the
  label at a glance, replace or rebuild it. `review.sh` prints `BUILT <word>` for anything hand-built that the catalog
  already has (`reelkit/asset_check.mjs`); swap in the model, or register yours as hand-made. Never use Roblox Toolbox / Creator Store models.
- After building or editing a set: `reelkit/set_preview.sh <set>` → read the 2×2 sheet.
- End every shot with `E.subject(obj, 'label')`: the character or prop the line is about (two calls for two things).
  Small hero props get `E.outline(obj)` once at build time.
- Framing: `reelkit/lock.sh reelkit/review.sh <name>` → read `reels/<name>/review.png`, then the subject-check fix list it
  prints (`subject_check.md`; look at `subject_check.png` only when a line is unclear). Fix every FAIL, framing,
  occluders and blank walls BEFORE any full render. After a fix, recheck just those shots:
  `reelkit/lock.sh node reelkit/subject_check.mjs <name> --shots=a,b`. Render early + late stills of sub-cuts too:
  `OUTDIR=<dir> node reelkit/stills.js reels/<name>/scene.html <t> [t ...]`.

### 4. Voice + sound
- `python3 reels/<name>/voice.py` (rewrites timing.json; cuts and captions re-time automatically). Re-run it after
  every lines.txt edit, or review sheets and renders keep the old shot list.
- Cues in `reels/<name>/sounds.py`. Read `sound.md` in this folder before touching sounds.
- Set `captions.hi` (keyword regex) and `captions.map` (word fixes like `{'607':'6:07'}`), review again.

### 5. Render + QA
- Draft: `reelkit/make_reel2.sh <name> --draft`. Final: `reelkit/make_reel2.sh <name>` (1080p; no `--4k` unless asked).
  Output goes to `$OUTDIR` (default `renders/`). Only the shots that changed re-render (per-shot cache).
- `reelkit/check.sh <video> reels/<name>` → fix every FAIL in `check/report.md`, and look at the
  frames it saved for each "lens possibly blocked" WARN (`check/blocked_*.jpg`; dark scenes and full-screen cards trigger it too).
- `python3 reelkit/motion_score.py <video> reels/<name>/timing.json` → fix dead windows.
- Tile the whole video at 3 fps and look at it (command in CRAFT.md §4) before handing it over.
- Cold watch: `reelkit/critic.sh <name>` (about 2 min, no Chrome). A fresh agent that has never seen the script watches
  the render as stills plus the narration and says, line by line, what is on screen and whether it shows what the
  narrator names. Read `reels/<name>/critic/critic.md`, look at the frames it points to (`critic/pack/sheet_*.jpg`),
  fix what is real, re-render those shots, and re-check just them (`--shots a,b`). Finish with a full `--runs 3`
  watch and repeat while it still brings a new, fixable fault that most viewers report. Fix the worst of "What looks fake
  or cheap" too: that section is about light, surfaces, scale and clutter, not the story. It is a list of things to look at, not
  a score: the match count moves by several lines between runs on the same file. `--runs 3` asks three viewers and puts
  what all of them reported first; those items repeat run to run. Token cost and cheaper settings: README, "What costs
  tokens". Don't run
  the watch yourself: you know the script, so you see what you meant. Without the `claude` CLI, use `--no-agent` and
  give `critic/pack` to a fresh subagent (steps in `reelkit/critic/critic.py`).

### 6. Deliver
Give the video plus a ready-to-post caption with ≥ 5 hashtags and any CC-BY credits. Report the render time.
After it ships, harvest reusable pieces into `reelkit/` and add a line to KIT.md.
Then log what it cost: `python3 reelkit/insights/session_cost.py --reel <name>` (tokens and working time, from the session transcripts; no model tokens) and put the total line in `script_notes.md`.

### 7. After it is posted
Add the reel to `library/reels.csv` (local; `story_dir`, `length_s`, and tags for what was different about it). At 24 h
and 72 h run the postmortem and write the reading into `library/LEARNINGS.md`: `reelkit/docs/script_lab.md` step 7.
The next script starts by reading LEARNINGS, so this is what makes the next reel better than the last.

## Tools and gotchas
- **Never run two headless-Chrome jobs at once.** Wrap every stills/review/render call in `reelkit/lock.sh <cmd>`
  (make_reel2.sh does this itself): `reelkit/lock.sh reelkit/review.sh <name>`. Activate `.venv` for python tools.
- Preview player for humans: `node reelkit/serve.mjs` then
  `http://localhost:8002/reelkit/player.html?scene=/reels/<name>/scene.html` (voice + sfx, shot list, scrub, free
  camera; **Copy camera** gives a `cam(V(..),V(..),fov)` line to paste into a shot). Don't kill a server someone
  already has running; use another port.
- Feedback given in chat: when the owner comments on a reel in conversation ("the pizza doesn't look like pizza", "frame
  23 is a brown wall"), append it to `reels/<name>/notes.md` under a `## From chat` heading with the date, the time in
  the video or shot if known, and their words unchanged. Do this before fixing it, so feedback is kept in one place.
- Review notes: viewers press N in the player to leave notes → `reels/<name>/notes.md` + `notes/<id>.jpg`. When asked
  to "fix the notes", read both, fix each, re-review, then set `"done": true` for that id in `notes.json`. Don't delete
  notes. If a note says something was too small, hidden or hard to see, also add `E.subject(...)` to that shot so the
  check guards it from now on.
- Scenes import root-absolute (`/reelkit/...`, `/node_modules/...`, `/assets/...`), so always serve the repo root.
- Keep sets within ~radius−80 of the origin and at different x offsets; a camera inside a building renders solid grey.
- Characters use rotation order YXZ. Seed randomness (`seed:` in createReel) so renders are repeatable.
- Render cache doesn't track asset (.glb/texture) changes: pass `--shots=a,b` or `--no-cache`. Delete
  `reels/<name>/.render_cache/` (~500 MB) after a reel ships.
- Never commit `.env`, generated voice/sfx files, music, or downloaded third-party models (`assets/` is gitignored).
