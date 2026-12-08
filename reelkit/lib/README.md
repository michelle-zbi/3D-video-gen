# reelkit/lib — forwarding stubs only (regrouped 2026-11-26)

Everything that lived here moved; each old file is now a one-line stub so existing reels keep importing the old path.
New code should import the new location:

| was | now |
|---|---|
| anime_face, chad_face, chars_detail, chars_face, legwear, mocap (+ face/mocap galleries) | `reelkit/chars/` |
| camera_moves, grade, particles, daycounter (+ fx gallery) | `reelkit/look/` |
| sfx.py, sfxgen.py, voicebuild.py | `reelkit/audio/` |
| blender_cleanup, blender_to_glb, catalog_add, catalog_entries, real_normalize | `reelkit/tools/` |
| real_props | `reelkit/props/` |
| trees | `reelkit/sets/` |
| sets/props.js, sets/feast_props.js, sets/home_props.js | `reelkit/props/misc_props.js`, `feast_props.js`, `home_props.js` |
