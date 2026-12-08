# Future ideas

Ideas the owner wants to build later. Not scheduled; the daily loop doesn't pick these up on its own.

## Review app: annotate a reel frame by frame (added 2026-11-25)
A small video review/editing app where the owner scrubs a finished (or draft) reel and leaves notes directly on it,
instead of describing problems in chat ("bad frame at 18 s", "the pill doesn't fit the text").
- Timeline scrubber with per-shot markers from `reels/<name>/timing.json` (shot names, line text, captions).
- Click a frame → pin a note at that time (and optionally draw a box on the frame: "camera inside curtain", "pill too narrow").
- Notes save to `reels/<name>/notes.json` (time, shot id, box, text, status), so a build agent can read them,
  fix each shot, re-render, and mark notes resolved; the app shows the new render next to the old one at the same time.
- Nice to have: approve/reject per shot, A/B two renders side by side, jump to frames `check.py` flagged, "mark READY" button
  that updates `library/queue.txt`.
- Why: tonight's thankful review (2026-11-24) needed back-and-forth in chat to locate a 1.5 s bad stretch and an end-card bug;
  pinned notes would make the fix loop one step.
- Could reuse the Remotion studio timeline (`reelkit/remotion/`), or be a plain local page served from the repo (port 8001)
  that plays the mp4 and reads timing.json.

## Bookmark: AI filmmaking camera control (Seedance 2.5 + three.js) (added 2026-11-25)
https://github.com/sirioberati/ai-filmmaking-camera-control-seedance-2-5 — MIT licence, ~230 stars.
- Idea: block a shot in three.js (grey set + "pill" stand-ins for people, camera move in code), render that as a reference
  video, and send it with a prompt to Seedance 2.5 (paid, via tein.ai API/MCP) so the AI video copies the exact camera move.
- Useful to us even without Seedance: **137 camera-move templates in three.js** (dolly, crane, orbit, whip pan, FPV,
  dolly zoom, pan reveal, arc-and-rise, product spin, bullet-time…). MIT, so we could port the best moves into
  `reelkit/shots.js` camera grammar for better shots.
- Possible later path to realistic people/places: our three.js layout + camera → Seedance renders the realistic shot.
  Costs per clip; check Tein pricing and the output licence before using in posted reels.
