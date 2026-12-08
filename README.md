# 3d-video-gen

Roblox-style storytime reels rendered with three.js in headless Chrome.

```
reelkit/        all code (map: reelkit/README.md)
  engine.js       shared reel engine (createReel); how to build a reel: reelkit/docs/ENGINE.md
  sets/ props/    reusable worlds; prop modules (incl. per-story packs)       chars/ look/   characters; camera/grade/fx
  audio/          sfx + voice builders      tools/  asset pipeline      insights/  refs, script grading, IG stats/posting
  docs/           ENGINE, KIT, DAILY, RENDER_PERF, THIRD_PARTY      templates/  new_reel.sh scaffolding
reels/<name>/   one folder per reel: scene.html + lines.txt, voice, timing, audio/, review/check output
library/        reference-reel analysis, formats, IG results (REFERENCES.md, FORMATS.md)
ref/            downloaded reference videos (gitignored)
assets/         CC0 model and texture library (gitignored; see assets/LICENSES.md)
docs/           setup notes (Meta / Instagram API)
renders/        finished exports (gitignored)
archive/        old scene backups, experiments, and generated frames (archive/generated is gitignored)
```

## Setup

```sh
npm install                       # three.js + friends
reelkit/tools/fetch_assets.sh     # CC0 models/animations into assets/ (gitignored)
node reelkit/serve.mjs            # then open http://localhost:8002/reelkit/player.html?scene=/reels/door/scene.html
```

Needs Node 18+, Chrome, ffmpeg and Python 3. Voice uses ElevenLabs and stats use the Instagram API; both read keys
from a local `.env` (never committed). See `docs/meta-api-setup.md`. Reference reels (`library/refs/`) and account
stats aren't included in this public copy.

## Common commands

```sh
reelkit/new_reel.sh <name> day|night        # scaffold reels/<name>/
reelkit/review.sh <name>                    # contact sheet -> reels/<name>/review.png
reelkit/make_reel2.sh <name> [--draft]      # voice -> whisper -> sfx -> review -> render -> IG mix -> ~/Desktop/Reels
reelkit/check.sh <video> reels/<name>       # pre-send QA report
node reelkit/render_fast.mjs reels/<name>/scene.html <secs> <out.mp4> [--draft|--4k]
OUTDIR=<dir> node reelkit/stills.js reels/<name>/scene.html <t> [t ...]
```

Wrap any headless-Chrome call in the shared lock: `reelkit/lock.sh <cmd>` (clears locks left behind by killed jobs).
Scenes use root-absolute imports (`/reelkit/...`, `/node_modules/...`), so open them through a server rooted here,
e.g. `node reelkit/serve.mjs` then `http://localhost:8002/reelkit/player.html?scene=/reels/door/scene.html`.
