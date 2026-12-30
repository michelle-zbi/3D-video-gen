# reelkit

Everything that makes a reel. Start with `docs/ENGINE.md` (how to build one) and `docs/KIT.md` (what already exists).

| where | what |
|---|---|
| `engine.js` | the reel engine: `createReel()` → scene, characters, camera, captions, post, `run(shots)` |
| `shots.js` `cast.js` `camfx.js` `overlay.js` | shot grammar, cast options, cut/whip camera FX, 2D overlay widgets |
| `timing.mjs` `timing.py` | the one cut/shot-at-time rule (JS + Python) |
| `browser.mjs` | the one static server + headless Chrome launcher (`CHROME_PATH`) |
| **commands** | `new_reel.sh` scaffold · `make_reel2.sh` whole pipeline · `review.sh` framing sheet · `set_preview.sh` one set · `render_fast.mjs` render (+ per-shot cache) · `stills.js` · `mix_ig.sh` / `mix_song.sh` / `encode_final.sh` delivery · `find.mjs` search models · `asset_check.mjs` hand-built vs catalog · `prop_preview.mjs` hand-built props sheet · `subject_check.mjs` subject visible? · `check.sh` / `check.py` / `motion_score.py` QA · `critic.sh` cold-watch critic (blind first-time viewer → fix list) · `hook_variants.py` hook A/B · `test.sh` regression snapshot · `lock.sh` Chrome lock |
| `serve.mjs` + `player.html` | live preview player with review notes (`node reelkit/serve.mjs`, port 8002) |
| `pixel2d/` | 2D pixel-art reels on the same pipeline (`createPixelReel`, original holiday cast/props/sets); see `pixel2d/README.md`, example `reels/pixel_demo` |
| `sets/` | worlds: rooms, streets, classroom, terrain, trees, splats; `preview.html` + galleries |
| `props/` | prop modules (`misc_props`, `feast_props`, `home_props`, `real_props`, per-story packs; shared `_kit.js`) |
| `chars/` | faces (`anime_face`, `chad_face`, `chars_face`), hair/outfits (`chars_detail`), `legwear`, `mocap` |
| `look/` | `camera_moves`, `grade`, `particles`, `daycounter`, `subject` (+ `subject_rules.mjs`), `handmade`; fx/camera/overlay demo pages |
| `real/` | realistic renderer: the same scene path-traced in Blender (`real.sh`), realistic people |
| `audio/` | `sfx.py` (library → shared generated cache → ElevenLabs), `sfxgen.py` (procedural + pyfxr), `voicebuild.py` |
| `tools/` | asset pipeline: `fetch_*` (assets, Polyfork, real props, SFX, splats), Blender cleanup/normalize, catalog, `sfx_build.py`, `sheet.py`, `det_test.mjs` |
| `insights/` | reference analysis (`add_ref.sh`, `analyze_ref.py`, beat map `pacing.py`, `tweet.py`, TikTok/YouTube hits `outliers.py`), script grading, features/stats, Instagram stats + posting, YouTube Shorts posting (`yt_post.py`, docs/youtube-setup.md) |
| `docs/` | `ENGINE.md`, `KIT.md`, `RENDER_PERF.md`, `THIRD_PARTY.md`, `script_lab.md` |
| `templates/` | what `new_reel.sh` copies (`reel.html`, `voice.py`, `sounds.py`) |
| `lib/` | forwarding stubs only (old import paths keep working; map in `lib/README.md`) |

Code style: `npx prettier --write "reelkit/**/*.{js,mjs,html}"` (config in `/.prettierrc.json`).
