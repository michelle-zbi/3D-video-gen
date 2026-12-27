# Craft: what makes these reels work

The engine makes a reel. This file is about making a *good* one. It collects what we learned from ~90 measured reference
reels, 30+ of our own reels and a lot of feedback on the look. The evidence for the writing rules is in
[library/PLAYBOOK.md](../library/PLAYBOOK.md); script templates are in [library/FORMATS.md](../library/FORMATS.md).

Read this before building a scene. Read PLAYBOOK + FORMATS before writing a script.

## 1. Idea and script (most of the result is decided here)

- **Build the premise on an everyday act everyone has done** (sneezing, homework, a birthday wish, siblings, being too
  cold under the blanket). It is the one feature that clearly separates outlier reels from average ones (PLAYBOOK A1).
  Insider topics (tech, finance, work) did worst for us on the `kids` audience. For `general`, our own hits came from
  details one named group recognises as theirs (LEARNINGS).
- **Pick one audience profile and write for it** ([AUDIENCES.md](AUDIENCES.md)): `kids` (our measured profile:
  school, homework, siblings, pets; mild spooky-fun horror; "would a 9-year-old send it to a friend?") or `general`
  (16–35, our two biggest reels: work, rent, dating, group chats; drier and darker; written for one named group). Each profile has its own world, tone and
  test. Never mix two in one reel.
- **The first word lands at 0.00 s and the first sentence states the whole premise** (≤ 13 words, done by ~3 s).
  "In this town, every time you sneeze, someone disappears."
- **Pick a format before writing** (FORMATS.md): rule world, town chant comedy, second-person escalation chain,
  horror rules, mystery serial, what-if explainer.
- **Plan one shot per clause, not per sentence.** `lines.txt` is one `shot|narration` per line, each 1–2 s.
  Nearly every noun gets its own insert shot (pancakes → a pancake close-up).
- **Make the premise a visible object** in most shots (frozen words as 3D ice letters, a glowing chest counter).
- **Escalate, then end on a callback to the opening** so the reel loops.
- **Verify every real-world fact you say out loud** (prices, dates, names). Unverified numbers become vague or get cut.
- **Check the timing:** `python3 reelkit/insights/grade_script.py reels/<name>/lines.txt` (length and pace, not quality).
  The full procedure from "make a reel" to a finished `lines.txt` is [reelkit/docs/script_lab.md](../reelkit/docs/script_lab.md).
- If someone else is commissioning the reel, **show them the script and get an OK before making voice or building
  scenes.** Voice and build are the expensive steps; a script change after them costs an hour.

## 2. Pace

- Narration ~260 wpm for comedy (voice ~1.15–1.2×), ~210 wpm for emotional stories.
- A hard cut every ~1.3–2.3 s, no shot longer than ~6 s.
- **Every shot moves.** Push-in, orbit, crane, whip, handheld drift, nothing static.
  `python3 reelkit/motion_score.py <render.mp4> reels/<name>/timing.json` flags dead 0.5 s windows.
- Length 60–130 s is fine (top refs ran 100–127 s). Pace matters, not shortness.
- No silent gaps: fill pauses with SFX or ambience.

## 3. Look

- **Camera:** Roblox-like 70° FOV, chest-high, level. Use the `fr(char,size,yaw,{push,f,up,dy})` framing presets:
  `wide` / `full` (default, character ≈ 55% of frame height) / `med` / `close` (punchlines only). Early versions were
  "too zoomed in": keep lots of world in frame (sky with soft clouds, buildings, trees).
- **Vary the camera moves** from `reelkit/look/camera_moves.js` (`pushIn`, `orbit`, `craneUp`, `panReveal`,
  `overShoulder`, `crashZoom`, `dollyZoom`, `whipPan`, … full list in KIT.md). Don't put the same push-in on every shot.
  Use the heavy ones (dolly zoom, crash zoom) once each.
- **Cut feel (always on):** `camfx` lands every cut ~13% punched in and tilted, settling in ~0.3 s, with constant
  subtle handheld wobble, whip-in blur on hard cuts, and a 7% zoom kick on every highlighted keyword.
- **Characters:** blocky R6 rig, big heads (1.22×), arms slightly out at idle, patterned clothes, painted faces.
  Characters that act or emote are always ours (they need faces). Downloaded packs are for props, worlds, vehicles,
  animals and faceless background crowds.
- **Captions:** one word (or a 2–3 word phrase) at a time, ~60–70% height, white with black outline, one keyword per
  phrase coloured (yellow or red) with a zoom kick. Captions lead the voice by ~0.1 s.
- **Not hazy:** bloom (.1, .35, threshold .98), exposure .98, fog 220–600, light grain. Washed-out whites read as
  low quality.
- **Sharp:** MSAA composer target, high JPEG quality, crf ~14–17. `engine.js` sets this up.
- **Find a model before you build one.** `node reelkit/find.mjs pizza --sheet` shows what the catalog has. A pizza made
  of cylinders in the scene, when the catalog has six, is the most common way a reel looks cheap. Hand-built props are
  for things that can't be downloaded (custom text, gags); they are registered with `E.handmade` and previewed alone
  (`prop_preview.mjs`) before any shot uses them.
- **The thing the line names must read at a glance.** End every shot with `E.subject(obj, 'label')`; the subject check
  (run by `review.sh`) fails a subject that is tiny, hidden or out of frame and names what is in front of it. Small hero
  props (a button, a key, a coin) get `E.outline(obj)` and their own insert shot; cartoon scale beats true scale.
- **Busy, cheap detail** beats expensive realism: instanced pebbles, posters, crates, cables, dust motes, a cool rim
  light behind the subject.
- **Render at 1080×1920.** 4K roughly quadruples render time for little gain on a phone. Aim for a final render of
  ~10–20 min for a ~100 s reel; drop AO/DOF extras or shadow-casting lights if a frame takes more than ~1 s per worker.
- **New visual style?** Make one cheap target image first and agree on it before building tooling. The three.js
  primitive look is a poor fit for hand-drawn/organic styles.

## 4. Never ship these

- Blank-wall frames: a camera that starts inside a wall, or an occluder (palm, lamp post, another character) between
  camera and subject. Check sub-cuts too, not just mid-shot stills.
- The same shot grammar for the whole reel.
- A shot that holds on nothing while the narrator talks about something specific.
- Silent pauses.
- A subject-check FAIL (`reels/<name>/subject_check.md`).
- A `BUILT` line from the asset check that nobody looked at.

QA before sending: `reelkit/check.sh <video> reels/<name>` writes `check/report.md` (score /100 + fix list), and
then tile the whole video and look at it:
`ffmpeg -i X.mp4 -vf "fps=3,scale=96:-1,tile=18x10" -frames:v 1 scan.png`.

Then get a first-time viewer's account: `reelkit/critic.sh <name>` writes `reels/<name>/critic/critic.md`. `check.sh`
measures the file; it can't ask whether the picture shows what the narrator is saying, or whether it looks real.
The critic does, blind (it never sees the script), and its checklist is the owner's own recurring complaints
(`reelkit/critic/watch.md`). It sees stills, so it can't judge motion, voice or music quality.

## 5. Sound

- Voice: ElevenLabs (`ELEVENLABS_API_KEY` in `.env`) through `reelkit/audio/voicebuild.py`; one narrator, extra
  voices for quoted characters. Chant lines (shots named `chant*`) layer several voices.
- SFX: sparse and story-driven (a door creak when the door opens), not a whoosh on every cut.
  Rules for where sounds come from: [.claude/skills/make-reel/sound.md](../.claude/skills/make-reel/sound.md).
- Music: a quiet continuous bed ~10 dB under the voice that never drops to silence. `mix_ig.sh` loops whatever track
  you pass in `MUSIC=<file>` and sets it to -24 LUFS under a -14 LUFS master. Use music you have the rights to;
  never pull copyrighted tracks from unofficial sources. Or deliver with `MUSIC=none` and add a sound in the app.

## 6. Delivery

- `reelkit/make_reel2.sh <name>` → mp4 in `$OUTDIR` (default `renders/`) + a preview + a QA report.
- Write a post caption with ≥ 5 hashtags, in a human voice. Credit CC-BY assets in it
  (`reelkit/tools/fetch_real.py credits reels/<name>`).
- After posting, log results in `library/LEARNINGS.md` and test one knob at a time.
- After a reel ships, **harvest**: move reusable rooms, characters, poses and shot patterns from the scene into
  `reelkit/` and add a line to KIT.md, so the next reel is faster.
