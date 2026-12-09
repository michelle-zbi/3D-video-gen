# 3d-video-gen

Roblox-style storytime reels rendered with three.js in headless Chrome.

```
reelkit/        all code (map: reelkit/README.md)
  engine.js       shared reel engine (createReel); how to build a reel: reelkit/docs/ENGINE.md
  sets/ props/    reusable worlds; prop modules (incl. per-story packs)       chars/ look/   characters; camera/grade/fx
  audio/          sfx + voice builders      tools/  asset pipeline      insights/  refs, script grading, IG stats/posting
  docs/           ENGINE, KIT, RENDER_PERF, THIRD_PARTY, script_lab      templates/  files new_reel.sh copies
reels/<name>/   one folder per reel: scene.html + lines.txt, voice, timing, audio/, review/check output
library/        reference-reel analysis, formats, IG results (REFERENCES.md, FORMATS.md)
ref/            downloaded reference videos (gitignored)
assets/         loader code + catalog (tracked); CC0 models/textures/sfx (fetched; see assets/LICENSES.md)
docs/           CRAFT.md (what makes a reel good), setup notes (Meta / Instagram API)
renders/        finished exports (gitignored)
roblox-studio/  the original Roblox Studio prototype (Lua), not used by the three.js pipeline
```

## Setup

Needs **macOS on Apple Silicon** (hardware H.264 encode, `say` voice fallback, mlx-whisper), Node 18+, Chrome, ffmpeg and Python 3.

```sh
npm install                                    # three.js + friends
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt   # numpy, scipy, pyfxr, mlx-whisper
source .venv/bin/activate                      # every python tool expects these packages (do this in each new shell)
reelkit/tools/fetch_assets.sh                  # CC0 models, textures, HDRIs, animations into assets/ (~370 MB, ~1 min)
reelkit/tools/fetch_sfx.sh                     # CC0 sound library into assets/sfx/ (~5 min)
cp .env.example .env                           # optional: ElevenLabs key for the real voice
```

The first `make_reel2.sh` run also downloads the whisper-small.en model (a few hundred MB) for caption timings.
Without an ElevenLabs key the narrator falls back to macOS `say` (fine for drafts). Music isn't included: pass your
own track with `MUSIC=<file>` (it gets looped ~10 dB under the voice), or nothing and the reel has voice + SFX only.
Reference reels (`library/refs/`) and account stats aren't included in this public copy.

## Make your first reel

```sh
reelkit/new_reel.sh myreel day                 # scaffolds reels/myreel/ (scene.html, lines.txt, voice.py, sounds.py)
# write reels/myreel/lines.txt: one `shot|narration` per line, ~1-2 s each
# add one function per shot to `shots` in reels/myreel/scene.html
reelkit/lock.sh reelkit/review.sh myreel       # contact sheet of every shot -> reels/myreel/review.png
reelkit/make_reel2.sh myreel --draft          # voice -> timings -> sfx -> render -> mix -> renders/myreel.mp4
```

Then watch it live: `node reelkit/serve.mjs [port]` (default 8002) and open
`http://localhost:8002/reelkit/player.html?scene=/reels/myreel/scene.html`.

How to make it *good*, not just working: [docs/CRAFT.md](docs/CRAFT.md) (idea, pace, look, sound, QA), then
[library/PLAYBOOK.md](library/PLAYBOOK.md) and [library/FORMATS.md](library/FORMATS.md) for the script, and
[reelkit/docs/ENGINE.md](reelkit/docs/ENGINE.md) / [reelkit/docs/KIT.md](reelkit/docs/KIT.md) for the scene.
Good examples to copy: `reels/foodcoma/` (current layout), `reels/door/` (cut feel), `reels/huss/` (chant comedy).
Older reels generate voice with `make_voice.py`, which needs an ElevenLabs key; their `timing.json` is committed, so
`review.sh` and stills work without one. A few reels use non-redistributable props you'd fetch yourself
(`reels/mogoff` needs Polyfork models via `reelkit/tools/fetch_polyfork.py`; `pilgrim` and `lastslice` render with
fallbacks). `battery`, `npc` and `lucia` are scripts only.

## With Claude Code (or another coding agent)

Open the repo and ask for a reel, e.g. *"make a 60 s reel: in this town, every time you sneeze, it snows"*.
`CLAUDE.md` / `AGENTS.md` give the rules, and `.claude/skills/make-reel/` is the full workflow (brief → script for
your OK → scene → review sheets → voice + sound → render → QA → caption). It reads the same docs listed above.

## Common commands

```sh
reelkit/new_reel.sh <name> day|night        # scaffold reels/<name>/
reelkit/review.sh <name>                    # contact sheet -> reels/<name>/review.png
reelkit/make_reel2.sh <name> [--draft]      # voice -> whisper -> sfx -> review -> render -> IG mix -> $OUTDIR (default renders/)
reelkit/check.sh <video> reels/<name>       # pre-send QA report
node reelkit/render_fast.mjs reels/<name>/scene.html <secs> <out.mp4> [--draft|--4k]
OUTDIR=<dir> node reelkit/stills.js reels/<name>/scene.html <t> [t ...]
```

Wrap any headless-Chrome call in the shared lock: `reelkit/lock.sh <cmd>` (clears locks left behind by killed jobs).
Scenes use root-absolute imports (`/reelkit/...`, `/node_modules/...`), so open them through a server rooted here,
e.g. `node reelkit/serve.mjs` then `http://localhost:8002/reelkit/player.html?scene=/reels/door/scene.html`.
