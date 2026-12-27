# Third-party libraries and assets used by reelkit

Rule: only things whose licence allows use in monetized social videos without anyone logging in. Downloaded assets live
in `assets/` (gitignored); `reelkit/tools/fetch_assets.sh` downloads the animation assets below plus the CC0 model pack (a GitHub release built by `reelkit/tools/pack_assets.py`).
The older model packs (Kenney, Quaternius) are listed in `assets/LICENSES.md`.

## Libraries (npm, `node_modules/`)

| name | version | used for | licence | url |
|---|---|---|---|---|
| three.js | ^0.187 | renderer; addons `ShaderPass` (grade pass), `LUTCubeLoader` (optional LUT), `GLTFLoader` + `AnimationMixer` (mocap) | MIT | https://github.com/mrdoob/three.js |
| n8ao | ^2.1 | optional AO (`post.n8ao`), unchanged | ISC (package.json) | https://github.com/N8python/n8ao |
| postprocessing (pmndrs) | dep of n8ao | only through n8ao; **not** used for the new grade pass (its own `EffectComposer` does not mix with three's composer that the engine uses, and a `ShaderPass` does the job) | Zlib | https://github.com/pmndrs/postprocessing |
| @fontsource/permanent-marker | ^6 | barista handwriting on cups (`sets/cafe.js`) | Apache-2.0 | https://fontsource.org/fonts/permanent-marker |

## Realistic renderer (Python, `.venv-blender/`, see `reelkit/real/README.md`)

| name | version | used for | licence | url |
|---|---|---|---|---|
| bpy (Blender) | 5.3.1 | path tracing with Cycles | GPL; covers the program, not the pictures it renders | https://pypi.org/project/bpy/ |
| MakeHuman base mesh, shape targets, rig (inside `anny` 0.6.2) | | realistic people | **CC0 1.0** (`anny/data/mpfb2/LICENSE.md`) | https://pypi.org/project/anny/ |

MIT / ISC / Zlib cover using the code in any project, commercial included. The videos we publish are output, not copies
of the code, so there is nothing to attribute in the videos.

## Animation assets (`assets/anim/`, fetched by `reelkit/tools/fetch_assets.sh`)

| asset | file | what we use | licence (verified) | source |
|---|---|---|---|---|
| Quaternius — Universal Animation Library [Standard] | `assets/anim/ual/UAL1_Standard.glb` (+ `License.txt`, `README.txt`) | 43 humanoid clips (idle, walk, jog, sprint, dance, death, sit, jump, punch, push, crouch, roll, drive, ...) retargeted by `reelkit/chars/mocap.js` | **CC0 1.0**. `License.txt` in the zip says CC0 1.0 Universal; the itch page says "Asset license: Creative Commons Zero v1.0 Universal" and "Free to use in personal, educational and commercial projects". The Standard tier is a $0 download (Pro/Source tiers are paid; we don't use them) | https://quaternius.itch.io/universal-animation-library (viewer: https://quaternius.com/animviewer.html) |
| RobotExpressive (Tomás Laulhé / Quaternius; modified by Don McCurdy) | `assets/anim/robot/RobotExpressive.glb` (+ `README.md`) | Wave, Yes, No, ThumbsUp, Dance clips | **CC0 1.0**. The model's README in the three.js repo says "Model by Tomás Laulhé ... CC0 1.0" | https://github.com/mrdoob/three.js/tree/r170/examples/models/gltf/RobotExpressive |

CC0 is a public-domain dedication. Commercial and monetized use, modification and redistribution are allowed, with no
attribution required. We credit Quaternius here anyway.

## Considered, not used

| name | why not |
|---|---|
| Mixamo, and the Mixamo-derived `Soldier.glb` / `Xbot.glb` / `Michelle.glb` in the three.js repo | Downloading needs an Adobe login, and Adobe's terms cover use inside your own project, not redistributing the raw files. The three.js copies carry no separate licence grant, so we don't fetch them. UAL has the same kinds of clips under CC0. |
| three.quarks (MIT), three-nebula (MIT) | Their systems integrate state with `dt` each frame. Frames are rendered out of order in parallel workers, so you would have to replay from t=0 on every frame. `reelkit/look/particles.js` is closed-form instead: each frame is a pure function of t. |
| Kenney Particle Pack (CC0) | The download is a signed link from kenney.nl and scripted fetching was refused (403 / blocked). Particle sprites are drawn procedurally on a canvas in `particles.js` instead. If someone downloads the pack by hand into `assets/kenney/particle-pack/`, it can replace the procedural sprites; the licence is fine (CC0). |
| Kenney blocky-characters animations (CC0, already in `assets/kenney/blocky-characters`) | They have the same 6-part rig as ours, but only ~25 simple clips with 1–8 channels each. UAL is real mocap-style animation. They would be easy to add as a `mocap.js` source later. |

## Trees (`reelkit/sets/trees.js`)

| name | version | used for | licence (verified) | url |
|---|---|---|---|---|
| ez-tree (`@dgreenheck/ez-tree`, Daniel Greenheck) | 1.1.0 (npm, `node_modules/`; peer three >= 0.167, plain WebGL `MeshPhongMaterial`) | procedural branch skeletons for `makeTree` (both styles) and the full textured look for `style:'real'` | **MIT** (LICENSE in the package: "Copyright (c) 2024 Daniel Greenheck"; GitHub API reports MIT). The bark textures bundled in the build come from texturecan.com (birch, pine; CC0) and Poly Haven (oak `bark_brown_02`, willow `bark_willow_02`; CC0) per `node_modules/@dgreenheck/ez-tree/src/lib/assets/bark/README.md`; the leaf cards ship in the MIT repo | https://github.com/dgreenheck/ez-tree |

Generation uses ez-tree's own seeded RNG (no `Math.random`), so a fixed seed gives identical geometry in every render worker
(checked in `reels/tree_test/scene.html`). The `roblox` style keeps only the branch mesh and replaces the leaf cards with
our own flat-colour balls / cones; nothing of ez-tree shows up as text in the videos, so there is nothing to credit on screen.

Tree generators considered, not used:

| name | why not |
|---|---|
| supereggbert/proctree.js (BSD-3 in the file header, no LICENSE file, last push 2019) | Licence is fine, but it outputs raw arrays with a twig-texture leaf model and no three.js integration; ez-tree does the same job with presets and is maintained (2026). |
| mattatz/THREE.Tree (MIT, last push 2016) | Built on the removed `THREE.Geometry` API; would need a rewrite for three r187. |
| SkyeShark/SeedThree (MIT) | WebGPU-only (TSL node materials); our renders run on WebGL in headless Chrome. |
| pajama-studio/lowpoly-tree-generator (MIT) | Small, young project (15 stars); low-poly look is close to what we build ourselves on top of ez-tree. |
| fireph/TreeGen.js, derekxkwan/3d-tree-gen-js, loganzartman/treed | No licence: don't copy. |
| Static CC0 trees already in `assets/` (Kenney nature-kit `tree_*`, Quaternius packs; ~250 models) | Still fine to use via `E.A(id)`; they just can't make seeded variations or the realistic look. |

## Gaussian splats (`reelkit/sets/splat.js`; scenes in `assets/splats/`, fetched by `reelkit/tools/fetch_splats.sh`)

| name | version | used for | licence | url |
|---|---|---|---|---|
| Spark (`@sparkjsdev/spark`, World Labs) | ^2.4.0 (peer three >= 0.180) | renders splat scenes as a three.js object that composites with our meshes; sorting in an inlined web worker, WASM inlined | **MIT** (LICENSE: "Copyright © 2025 World Labs Technologies, Inc.") | https://github.com/sparkjsdev/spark, https://sparkjs.dev |

Chosen over mkkellogg/GaussianSplats3D (MIT, `@mkkellogg/gaussian-splats-3d` 0.4.7). Spark is actively developed and
is a plain `THREE.Mesh` in our scene, drawn in the normal render pass. It is depth-tested against our meshes, so the
EffectComposer chain (bokeh, bloom, OutputPass/ACES) just works. It exposes an awaitable `update()` and sort state, which we
need to make frames deterministic. GaussianSplats3D is in maintenance mode, and its DropInViewer runs its own sort
loop with SharedArrayBuffer (COOP/COEP headers our servers don't send) or a slower fallback.

| scene | file | licence (verified) | credit line for videos | source |
|---|---|---|---|---|
| "Place with a fountain in France" (outdoor village square: stone fountain, plane tree, benches, old walls) | `assets/splats/fountain_place/fountain_place.ply` (744 MB, 3 M splats, SH3) -> `assets/splats/fountain_place.splat` (64 MB, 2 M, via `splat_prep.py --level --radius 60 --max 2000000`) | **CC BY 4.0** according to `license.html` inside the zip ("3D gaussian model of a place with a fountain in France by 3ds-scan (Christian Rochner) is licensed under CC BY 4.0"). NVIDIA's dataset page lists it as **CC BY-SA 4.0**. Until that's settled, treat it as BY-SA: credit, and a ShareAlike risk for videos that are adaptations | `Scene: "Place with a fountain in France" by 3ds-scan (Christian Rochner), CC BY 4.0` | http://developer.download.nvidia.com/ProGraphics/nvpro-samples/fountain_place.zip (listed at https://nvpro-samples.github.io/vk_gaussian_splatting/datasets/) |
| "Fountain Sindelfingen" (same author, optional, not used yet) | `fetch_splats.sh fountain_sindelfingen` (670 MB zip) | CC BY-SA 4.0 (NVIDIA page) | `by 3ds-scan (Christian Rochner), CC BY-SA 4.0` | http://developer.download.nvidia.com/ProGraphics/nvpro-samples/fountain_sindelfingen.zip |
| Tanks and Temples "Truck" (street corner, old pickup truck; test only) | `assets/splats/truck.splat` (81 MB) -> `truck_level.splat` | Input photos: Tanks and Temples, **CC BY 4.0** (https://tanksandtemples.org/license). The trained splat comes from the HF repo `cakewalk/splat-data` (antimatter15's demo files), which states **no licence**. It was probably trained with INRIA's non-commercial 3DGS code. **Use it for tests only, not in published reels.** | n/a | https://huggingface.co/cakewalk/splat-data |

Considered, not used: World Labs / Spark sample worlds on sparkjs.dev (many were made with Marble, World Labs' AI world
generator, and we don't use AI-generated imagery). Mip-NeRF 360 scenes (garden, bicycle, ...) have no clear dataset licence.
Andrii Shramko's city captures (free, but under a custom licence on Google Drive that we haven't verified).
Splats you capture yourself (Scaniverse etc., see ENGINE.md "Splats") are yours, with no licence question.


## Sound effects (`assets/sfx/`, fetched and built by `reelkit/tools/fetch_sfx.sh` -> `reelkit/tools/sfx_build.py`)

| source | what | licence (verified 2026-11-23) | url |
|---|---|---|---|
| Kenney audio packs: impact-sounds, interface-sounds, rpg-audio, sci-fi-sounds, digital-audio, ui-audio, casino-audio | 214 picked one-shots (impacts, footsteps, doors, creaks, UI, sci-fi, foley) | **CC0 1.0**: pack page + `License.txt` in each zip ("Creative Commons Zero, CC0") | https://kenney.nl/assets/category:Audio |
| OpenGameArt.org, 54 entries (list with authors in `assets/LICENSES.md`) | 198 picked sounds (horror voices, ghosts, monsters, creaks, doors, glass, weather, ambience) | **CC0 1.0**: only entries whose "License(s)" field is CC0 alone; dual-licensed CC-BY/GPL/OGA-BY entries skipped | https://opengameart.org |
| `reelkit/audio/sfxgen.py` | 71 procedural sounds from the reels' build_audio.py scripts | own code | - |
| pyfxr (`pip install pyfxr`, in `.venv`) | 19 `retro_*` game sounds via `sfxgen.retro()` (sfxr port) | BSD-3-Clause | https://github.com/lordmauve/pyfxr |

Kenney downloads: the page's "Continue without donating" button calls `https://kenney.nl/download-link/<hex of "assets/<pack>">`,
which returns a signed zip URL; it works from a script with a browser User-Agent and the page's cookies (plain curl gets 403).
Not used: freesound.org (originals need an API key/login), BBC Sound Effects (non-commercial licence), Pixabay / Mixkit (custom
licences, no scraping), YouTube rips.

## Ocean benchmark (`reels/ocean_bench/`)

| name | used for | licence (verified) | source |
|---|---|---|---|
| Open Water (the author's Open Water repo (unpublished) @ 44f4cbc) | FFT ocean, sky uniforms, PostFX; `src/` exported unmodified with `git archive` into `reels/ocean_bench/ow/` (with its LICENSE and NOTICE, which credit Ultra-Water MIT, David Li MIT, Evan Wallace MIT, Poly Haven / ambientCG CC0) | MIT | the author's Open Water repo |
| Poly Haven — Belfast Sunset (Pure Sky), 2k .hdr (`assets/hdri/belfast_sunset_puresky_2k.hdr`) | background, environment, water reflection; sun direction read from it | **CC0** (polyhaven.com/license). Photography Dimitrios Savva, processing Greg Zaal, sky edits Jarod Guest | https://polyhaven.com/a/belfast_sunset_puresky |
| Kenney — Watercraft Kit, `boat-row-small.glb` (already in `assets/kenney/watercraft-kit/`) | the rowboat | **CC0 1.0** (`License.txt` in the pack, see `assets/LICENSES.md`) | https://kenney.nl/assets/watercraft-kit |

## Funeral boat (`reels/funeralboat/`)

| name | used for | licence (verified 2026-11-23) | source |
|---|---|---|---|
| Open Water (same read-only copy as `reels/ocean_bench/ow/`) | ocean, sky uniforms, PostFX, via `reels/funeralboat/ocean.js` (four looks in one page) | MIT | the author's Open Water repo @ 44f4cbc |
| Poly Haven — Qwantani Moonrise (Pure Sky), Qwantani Dusk 2 (Pure Sky), Qwantani Dawn (Pure Sky), Qwantani Sunrise (Pure Sky), 2k .hdr (`assets/hdri/qwantani_*_puresky_2k.hdr`) | night / dusk / dawn skies, reflections; rotated about +y so the sun or moon sits over the sea | **CC0** (polyhaven.com/license), Greg Zaal / Jarod Guest | https://polyhaven.com/a/qwantani_moonrise_puresky (and _dusk_2_, _dawn_, _sunrise_) |
| Poly Haven — Coast Sand 01, 1k diff/nor/rough (`assets/textures/sand/`) | the beach | **CC0** | https://polyhaven.com/a/coast_sand_01 |
| Kenney — Nature Kit `canoe`, Watercraft Kit `boat-row-large`/`boat-row-small`, Pirate Kit (dock, palms, rocks, grass patches), Holiday Kit lanterns, City Kit Suburban houses (all already in `assets/kenney/`) | funeral canoes, mom's rowboat, the beach town | **CC0 1.0** | https://kenney.nl/assets |
| ElevenLabs sound generation (`reels/funeralboat/audio/el/*.mp3`: sea on a hull, surf, distant sobbing, oars, distant scream, hull creak) | ambience beds the CC0 library lacks | generated with an ElevenLabs account; not in this repo (regenerate with your own key, or the reel plays without them) | api.elevenlabs.io/v1/sound-generation |

## Slop New York (`assets/vendor/slop-newyork`, fetched by `reelkit/tools/fetch_slop_newyork.sh`)
- mrdoob/slop-newyork, MIT, pinned to commit c6426ce. Used only to shoot background stills (`reelkit/plate.mjs`); the project is not
  redistributed (the clone lives in gitignored `assets/vendor/`). Its city data: NYC Open Data, MTA, and © OpenStreetMap contributors (ODbL).
  Reels that use plates credit "City backdrop: Slop New York by mrdoob (MIT); map data © OpenStreetMap contributors" in the caption notes.
