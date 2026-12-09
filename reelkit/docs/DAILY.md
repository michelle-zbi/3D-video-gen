# Daily reel routine (autonomous)

The owner authorized posting with no human in the loop (2026-11-23). Run this top to bottom in the repo root. (The maintainer's own scheduled loop; `daily_run.sh` assumes their paths.)
If `~/roblox-reel/.autopost_off` exists: do steps 1–2 only, don't post.

0. **Queue first.** If library/queue.txt lists a reel marked READY, today's job is to gate (step 6) and post (step 7)
   that reel, then record it (step 8) and remove it from the queue. Still do steps 1–2. Don't build a second reel that day.
1. **Measure.** `python3 reelkit/insights/ig_stats.py pull`, then `report`, then `comments` (add `--vote A,B` when the
   latest reel asked viewers to choose). Note any reel that hit its 24 h or 72 h mark.
2. **Learn.** Update library/LEARNINGS.md: revise "Current beliefs" with the new numbers (views, 3-s skip,
   completion, shares, comments vs the account average), close finished experiments, append one dated log line.
   Read the newest comments: repeated requests or complaints are signals too.
3. **Decide.** Pick the next reel by changing one or two knobs from the current best (format, hook, length,
   cut rate, music, CTA, title style). Default to horror. If the last reel was a "you decide" episode, the
   winning vote decides the next episode's story. Also check library/REFERENCES.md + FORMATS.md for
   a fresh angle; don't repeat a premise we've posted.
4. **Write.** Storyboard + lines.txt yourself (make-reel skill + docs/CRAFT.md rules: character on frame 1, rule-world or
   cryptic hook, specific creepy details, callback ending, YES/NO or vote CTA). Real-world facts verified.
5. **Build.** Read reelkit/docs/KIT.md first and tell the build subagent which kit pieces to import (sets, cast options,
   shot helpers, faces/poses, grades). Only story-specific things (a creature, a gag prop) get built inside the scene.
   Then `reelkit/new_reel.sh <name> night` and hand the build to a subagent (scene, voice, SFX,
   review sheet, make_reel2.sh, check.sh ≥ 90). Use engine upgrades: night grade, particles, mocap.
   Music ON by default (owner rule 2026-11-25): mix_ig.sh lays the "numbers" intro+loop bed (music/numbers/numbers_intro_loop.wav)
   looped, at a measured -24 LUFS under the voice (mix_song.sh recipe); `MUSIC=<file>` to swap, `MUSIC=none` only if the owner asks. Never fetch music yourself.
6. **Gate.** Look at frames of the final video yourself at ≥ 2 fps across the WHOLE video (not just check/sheet.png,
   which shows one mid-shot frame per shot and misses push-ins that end inside a curtain/wall), plus the end card at full size (faces visible, captions not over faces,
   numbers right, no broken geometry). If it isn't good, fix or skip today — never post junk.
   Manual item: overlay pills/bubbles/end cards are drawn on the 2D canvas (not DOM), so check.py can't see text overflowing
   its box: read the end card and every speech bubble at full size (size pills from `measureText` + padding). check.py's
   'Camera inside/against geometry' FAIL catches flat frames (camera in a mesh / against a body or curtain) at 5 fps.
7. **Post.** Encode ≤ 25 Mbps (`-crf 19 -maxrate 14M -bufsize 28M`, AAC 128k 48 kHz), write
   `reels/<name>/caption.txt` (≥5 hashtags, humanized, ends with the question/vote), then
   `python3 reelkit/insights/ig_post.py <mp4> --caption-file reels/<name>/caption.txt --yes`.
   Max 2 posts per day; space posts ≥ 6 h apart.
7b. **Harvest.** After the reel is posted (or queued READY), move everything reusable it built from
   `reels/<name>/scene.html` into the kit: rooms/places → `reelkit/sets/`, characters → `reelkit/cast.js` as new
   *options*, faces/poses/outfits → `reelkit/chars/`, grades/particles/camera moves → `reelkit/look/`, props → `reelkit/props/`, repeated shot grammar → `reelkit/shots.js`. Make the scene import them,
   re-run `reelkit/review.sh <name>` and confirm the sheet looks the same, add a thumbnail to sets/gallery.html,
   and add one line per piece to reelkit/docs/KIT.md. Skip only story-only things. Do it before the next reel is written.
8. **Record.** Add the row to library/reels.csv (format, hook_type, length, wpm, cuts, voice, music, tags,
   posted_at, ig_media_id, permalink), add the experiment to LEARNINGS.md, commit locally (don't push),
   and tell the owner in one line: link + what this reel tests.

## How it runs
launchd job `com.anima3js.reel-loop` (installed by `reelkit/loop.sh install`) starts `reelkit/daily_run.sh` at 10:43 daily:
a headless `claude -p --permission-mode auto` session named "reel-loop <date>" (visible in /resume), wrapped in
`caffeinate -i`, logging to logs/daily-<date>.log and logs/status.txt, with a macOS notification at start and end.
Control: `reelkit/loop.sh status|log|run|stop|pause|noposting|resume|uninstall`.
