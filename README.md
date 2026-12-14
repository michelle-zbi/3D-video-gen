# 3d-video-gen

**Roblox-style storytime reels, written as code.** A narrator tells a short story. Blocky characters act it out in a
three.js world. Captions pop up one word at a time, timed to the voice. One command turns a script and a scene file into
a phone-ready 1080×1920 MP4 with voice, sound effects and a QA report.

<p align="center"><img src="docs/media/demo.gif" alt="The first seconds of three example reels: foodcoma, door, huss" width="720"></p>
<p align="center"><sub>The first seconds of <code>reels/foodcoma</code>, <code>reels/door</code> and <code>reels/huss</code>, rendered from this repo.</sub></p>

- **A story is two files.** `lines.txt` holds one `shot|narration` line per shot. `scene.html` holds one function per
  shot, built from a shared kit.
- **The kit**: rooms, a street, a classroom, a coast, terrain and trees; blocky characters with faces, hair and mocap
  clips; about two dozen named camera moves (push-in, crash zoom, orbit, dolly zoom…); particles, color grades, and a
  CC0 model and sound library.
- **The pipeline**: voice (ElevenLabs, or an offline voice for drafts) → Whisper word timings → captions → SFX →
  deterministic parallel render in headless Chrome → mix at −14 LUFS → final encode → automatic QA (hook strength,
  loop seam, loudness, gaps, frozen frames, captions on screen).
- **Built for coding agents.** Ask Claude Code (or another agent) for a reel and it follows
  `.claude/skills/make-reel/`: brief → script for your OK → scene → contact sheets → render → QA.

## Quick start

Needs Node 18+, Python 3.9+, ffmpeg and Chrome or Chromium. Tested on **macOS (Apple Silicon)** and **Linux** (Ubuntu
24.04).

```sh
git clone https://github.com/michelle-zbi/3D-video-gen && cd 3D-video-gen
npm install
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
source .venv/bin/activate                # every python tool expects these packages (do this in each new shell)
reelkit/tools/fetch_assets.sh            # CC0 models, textures, HDRIs, animations -> assets/ (~370 MB)
reelkit/tools/fetch_sfx.sh               # CC0 sound library -> assets/sfx/ (~5 min)
cp .env.example .env                     # optional: ElevenLabs key for the real voice
```

Then render an example and look at it:

```sh
reelkit/make_reel2.sh foodcoma --draft   # -> renders/foodcoma.mp4 (half-res draft; drop --draft for the final)
```

<details>
<summary>Platform notes</summary>

| | macOS (Apple Silicon) | Linux |
|---|---|---|
| Offline voice (no ElevenLabs key) | `say` | `espeak-ng`: `sudo apt install espeak-ng` |
| Word timings | `mlx-whisper` on the GPU | `mlx-whisper` on the CPU build of `mlx` (installed by `requirements.txt`) |
| Encoder | VideoToolbox (hardware) | libx264 (picked automatically) |
| Chrome | `/Applications/Google Chrome.app` | `google-chrome`, `chromium` or `chromium-browser`; or set `CHROME_PATH` |

- The first render downloads the `whisper-small.en` model from Hugging Face (a few hundred MB).
- On Linux without a GPU, Chrome renders in software: 7 s of final 1080p takes about 2 minutes on 4 cores. `--draft`
  (half resolution, 15 fps) is much faster.
- Music isn't included. Pass your own track with `MUSIC=<file>` and it's looped about 10 dB under the voice. Without
  one, the reel has voice and SFX only.
</details>

## Make your own reel

```sh
reelkit/new_reel.sh myreel day                 # scaffolds reels/myreel/ (scene.html, lines.txt, voice.py, sounds.py)
```

1. Write `reels/myreel/lines.txt`: one `shot|narration` line per shot, about 1–2 s each.
   ```
   hook|POV: you live in the only town where nobody is allowed to walk.
   beat|So you buy a car. It is a shopping cart.
   ```
2. Add one function per shot to `shots` in `reels/myreel/scene.html` (sets, characters and camera moves are in
   [reelkit/docs/KIT.md](reelkit/docs/KIT.md)).
3. Check the framing on a contact sheet (one still per shot):
   ```sh
   reelkit/lock.sh reelkit/review.sh myreel     # -> reels/myreel/review.png
   ```
   <img src="docs/media/review-sheet.jpg" alt="Contact sheet for reels/foodcoma: one still per shot" width="600">
4. Build the whole thing:
   ```sh
   reelkit/make_reel2.sh myreel --draft         # voice -> timings -> sfx -> render -> mix -> renders/myreel.mp4 + QA
   ```

To watch a scene live while you work on it, run `node reelkit/serve.mjs` and open
`http://localhost:8002/reelkit/player.html?scene=/reels/myreel/scene.html`.

To make it *good*, not just working, read [docs/CRAFT.md](docs/CRAFT.md) (idea, pace, look, sound, QA). Then use
[library/PLAYBOOK.md](library/PLAYBOOK.md) and [library/FORMATS.md](library/FORMATS.md) for the script, and
[reelkit/docs/ENGINE.md](reelkit/docs/ENGINE.md) for the scene API.

## With Claude Code (or another coding agent)

Open the repo and ask for a reel, e.g. *"make a 60 s reel: in this town, every time you sneeze, it snows"*.
[CLAUDE.md](CLAUDE.md) / [AGENTS.md](AGENTS.md) hold the rules. `.claude/skills/make-reel/` is the full workflow, and
it reads the same docs listed above. The agent shows you the script before it builds anything, and reads its own
review sheets and QA reports before calling a render done.

## What costs tokens (and how to skip it)

Rendering, voice, timing, sound and the QA scripts run locally and use no model tokens. Tokens are spent in two places:
by the coding agent, if you have one write the script and build the scene, and by the cold-watch critic, the only
script here that calls a model itself. Every one of these is optional.

| Step | Tokens | Time | To spend less |
|---|---|---|---|
| Script, research, scene build, reading review sheets (a coding agent following `make-reel`) | the large one, and not measured per step. One session that built `reels/santacon` end to end used about 170,000 output tokens and 400,000 fresh input tokens over 1 h 45 min in its main session, plus cached re-reads of its own context | hours | Write `lines.txt` and the scene yourself ("Make your own reel" above), or have the agent do only the script |
| `grade_script.py`, `find.mjs`, `review.sh`, `subject_check.mjs`, `asset_check.mjs` | 0 | seconds each | |
| Voice | 0 model tokens; ElevenLabs credits if you set a key | | No key, or `VOICE_TTS=say`: free system voice |
| `make_reel2.sh` render, mix, encode | 0 | a 60 s reel: about 45 s final or 20 s `--draft` on an M1 Pro with 16 GB; far slower without a GPU | `--draft` |
| `check.sh`, `motion_score.py` | 0 | 10–20 s | |
| `critic.sh` cold watch | see below | see below | see below |
| `ig_stats.py postmortem` (after posting) | 0 | about 1 min with `pull` and `comments` | |
| `daily_run.sh` (the daily loop, `reelkit/docs/DAILY.md`) | each run logs its tokens, cost and seconds to `logs/loop_runs.jsonl`. Not yet measured for a full run; a start-and-exit test run cost $0.63 (2026-12-13), nearly all of it loading the session's context | | `STEPS=measure,learn reelkit/daily_run.sh` runs only those steps; `reelkit/loop.sh pause` stops it |

### The cold-watch critic

`reelkit/critic.sh <name>` shows a rendered reel to a model that has never seen the script (stills at 2 per second
plus the narration) and writes `reels/<name>/critic/critic.md`: for every line, what is on screen and whether it shows
what the narrator names. It needs the `claude` CLI. Each run appends its token count, time and result to
`reels/<name>/critic/runs.jsonl`.

Measured on `reels/santacon` (55 s, 23 lines) on 2026-12-12. Tokens are input plus output; cost is the list price the
CLI reported, and on a subscription it counts against your usage instead. Building the frame pack adds about 7 s.

| Command | Tokens | Time | Cost | Notes |
|---|---|---|---|---|
| `critic.sh <name>` (Fable 5.2) | 44,000 | 55 s | $0.73 | the default: one viewer, whole reel |
| `--model sonnet` (Sonnet 5.5) | 43,000 | 34 s | $0.17 | found the same main problems; our pick when cost matters |
| `--model haiku` (Haiku 5.5) | 61,000 | 95 s | $0.02 | marked 20 of 23 lines as a problem, so it does not separate good shots from bad |
| `--fps 1` | 31,000 | 91 s | $0.67 | half the frames; can miss a fault that lasts under a second |
| `--shots a,b` (two shots) | 16,000 | 23 s | $0.17 | re-check after a fix; merged into the last full watch |
| `--to 5` | 18,000 | 18 s | $0.20 | the opening only |
| `--runs 3` | 132,000 | 57 s | $2.07 | three viewers at once; what all three report is listed first |
| `--runs 3 --model sonnet` | 128,000 | 30 s | $0.48 | |
| `--no-agent` | 0 | 7 s | $0 | frame pack and music-bed check only; hand `critic/pack` to any model yourself |

How far to trust it: six separate one-viewer watches of the same file put the picture match anywhere from 8 to 15 of 23, because
the line between "shown" and "partly shown" is a judgement. The same handful of problems came back in almost every run
(here: the pleather pants, the blank cans, the crowd-surf into the train, the minivan). So read it as a list of things to look at,
not as a score, and use `--runs 3` when you want to know which items are solid. It sees stills, so it can't judge
motion, voice or music.

## Examples

| Reel | What it shows |
|---|---|
| [`reels/foodcoma`](reels/foodcoma) | the current layout (`voice.py` + `sounds.py`); a family dinner, food props, a big cast |
| [`reels/door`](reels/door) | horror pacing and the cut feel; night lighting |
| [`reels/huss`](reels/huss) | chant comedy; a kid's bedroom |
| [`reels/funeralboat`](reels/funeralboat) | an open-water ocean at sunset |
| [`reels/thermo`](reels/thermo), [`reels/toybox`](reels/toybox), [`reels/grandma`](reels/grandma) | more finished stories, each with a `caption.txt` |

Older reels make their voice with `make_voice.py`, which needs an ElevenLabs key. Their `timing.json` (and most of
their `voice.json`) are committed, so `review.sh`, stills and renders work without one. A few reels use props that
can't be redistributed: `reels/mogoff` needs Polyfork models via `reelkit/tools/fetch_polyfork.py`, while `pilgrim` and
`lastslice` render with fallbacks. `battery`, `npc` and `lucia` are scripts only.

## Commands

```sh
reelkit/new_reel.sh <name> day|night        # scaffold reels/<name>/
reelkit/review.sh <name>                    # contact sheet -> reels/<name>/review.png
reelkit/make_reel2.sh <name> [--draft]      # voice -> whisper -> sfx -> review -> render -> mix -> $OUTDIR (default renders/)
reelkit/check.sh <video> reels/<name>       # pre-send QA report
reelkit/critic.sh <name>                    # cold watch: a blind first-time viewer -> reels/<name>/critic/critic.md (uses tokens)
python3 reelkit/insights/ig_stats.py postmortem --reel <name>   # after posting: this reel against your others -> reels/<name>/postmortem.md (no tokens)
python3 reelkit/insights/session_cost.py --reel <name>          # what the reel cost: tokens and working time from the Claude Code session transcripts -> reels/<name>/cost.json (no tokens; --list shows every session)
python3 reelkit/insights/session_cost.py --harness [--since YYYY-MM-DD]   # what building the harness cost: sessions that mostly edited reelkit/, docs/, library/, skills -> logs/harness_cost.json (no tokens)
reelkit/loop.sh status                      # daily loop: measure, learn, script, build; stops for your OK on the script and before posting (reelkit/docs/DAILY.md)
node reelkit/render_fast.mjs reels/<name>/scene.html <secs> <out.mp4> [--draft|--4k] [--start s --end s]
OUTDIR=<dir> node reelkit/stills.js reels/<name>/scene.html <t> [t ...]
```

Wrap any headless-Chrome call in the shared lock: `reelkit/lock.sh <cmd>`. It clears locks left behind by killed jobs,
and `make_reel2.sh` takes it on its own. Scenes use root-absolute imports (`/reelkit/...`, `/node_modules/...`), so
open them through a server rooted at the repo (`node reelkit/serve.mjs`).

## Repo map

```
reelkit/        all code (map: reelkit/README.md)
  engine.js       shared reel engine (createReel); how to build a reel: reelkit/docs/ENGINE.md
  sets/ props/    reusable worlds; prop modules              chars/ look/   characters; camera/grade/fx
  audio/          sfx + voice builders                       tools/  asset pipeline
  insights/       script grading, optional Instagram stats/posting (docs/meta-api-setup.md)
  docs/           ENGINE, KIT, RENDER_PERF, THIRD_PARTY, script_lab      templates/  files new_reel.sh copies
reels/<name>/   one folder per reel: scene.html + lines.txt, voice, timing, audio/, review/check output
library/        what makes short-form storytime work: PLAYBOOK, FORMATS, LEARNINGS
assets/         loader code + catalog (tracked); CC0 models/textures/sfx (fetched; see assets/LICENSES.md)
docs/           CRAFT.md (what makes a reel good), Meta / Instagram API setup, README media
renders/        finished exports (gitignored)
roblox-studio/  the original Roblox Studio prototype (Lua), not used by the three.js pipeline
```

## License

Code: [MIT](LICENSE). Fetched assets are CC0 1.0. Credits and sources are in
[assets/LICENSES.md](assets/LICENSES.md) and [reelkit/docs/THIRD_PARTY.md](reelkit/docs/THIRD_PARTY.md). The style is
inspired by Roblox storytime videos. This project isn't affiliated with Roblox, and it doesn't use Roblox assets.
