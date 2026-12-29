# fastlook: two strong looks that render in minutes without a GPU

One scene, two looks (`createStage({look})`). Both draw the geometry once per frame and do the style in a single
full-screen shader. Inspired by SemiAnalysis' cover cartoons and teardown Shorts; the drawing, palette, characters and
type here are our own. Never copy their logo, orange/blue branding or artwork.

- `ink`: printed satirical cartoon. Flat inks, engraved shading, dot plate, wobbly outlines, 12 drawings a second.
  Put a labelled object in the shot (a flag, a sash, a sign), as newspaper cartoons do.
- `teardown`: deadpan product teardown. Everything is matte grey; the ONE red thing in a shot is what the joke is about.
  Explode it into layers with `S.callout(...)`.

Measured in the cloud (4 cores, no GPU, 1080x1920, 4 workers, 2026-12-28): ink, 611 frames (50.9 s) in 157 s.
Teardown, 94 frames at 24 fps in 33 s, so about 6-7 min for 51 s (estimate). The claymation Blender reel took ~5 h.

- `stage.js`: renderer, materials `S.mat(inkColour, grey 0..1 | 'accent', {flat, glow, map})`, primitives, camera, captions, callouts
- `people.js`: `makePerson(S, {...}).pose({lid, gaze, brow, mouth, head, L, R})`
- Example and look test: `reels/look_fast/scene.html?look=ink|teardown` (`&loop=1` repeats it to time a full reel)

    reelkit/lock.sh node reelkit/render_fast.mjs "reels/look_fast/scene.html?look=ink" 3.9 out.mp4 --fps 12

Render ink with `--fps 12` (it only draws 12 frames a second), then `ffmpeg -vf fps=24`. Fonts are OFL (`fonts/`).
Not hooked up to `make_reel2.sh` or `createReel` yet: a full reel needs its sets and cast built with these helpers.

## Style stills, 2026-12-29 (after the owner turned down `ink` and `teardown`)

`reels/look_styles/scene.html?style=poly|ps1|voxel|dollhouse`, built on `createStage({look: 'teardown', color: true})`.
`poly.js` = faceted people (`K.person`) and props; `retro.js` = `applyPS1` (console cutscene) and `voxelize` (cubes; the
people don't move yet, only the camera). Estimated from 2 s and 6 s test renders in the cloud, for a 51 s reel:
ps1 (15 fps) ~2 min, dollhouse and poly (24 fps) ~7 min, voxel (24 fps) ~18 min.

## Animated: low poly + dollhouse, and the PlayStation look (both picked by the owner, 2026-12-29)

`reels/look_lowpoly/scene.html?look=poly|ps1` is the model to copy: 8.4 s, six shots, one set of actions for both looks.
`sets.js` = the cast, restaurant, sofa, cutaway building, phone and `mood()` lighting. `poly.js` has `mixPose` to blend poses,
finger curl (`Lc`, `Rc`), a lid per eye, and the mouths smirk, smile, grin, grit, flat, talk, oh.
`applyPS1(S, {ui})` takes a function that draws the dialogue box and menus at 270x480.
Measured in the cloud for 8.4 s at 1080p: poly 91 s (30 fps), ps1 19 s (15 fps). A 51 s reel would be about 9 min and 2 min.
