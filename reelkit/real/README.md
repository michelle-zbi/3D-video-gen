# Realistic renderer (Blender Cycles)

Same reel, same `scene.html`, same shots: three.js still decides who stands where, and Blender draws the picture with
simulated light (soft window light, bounce, real glass, metal and skin). The three.js look keeps working and is still the default.

```
export.mjs   plays the reel in headless Chrome and writes every frame as data (geometry, textures, materials, camera, lights)
render.py    rebuilds each frame in Blender and path-traces it          (materials.py = how each surface is made)
finish.py    glow, vignette, grain, then the reel's own captions on top
people.py    realistic humans: body, face, hair, draped clothes         (only for reels that ask for them)
```

```bash
python3.13 -m venv .venv-blender && .venv-blender/bin/pip install bpy==5.3.1 numpy pillow     # Blender as a Python module
.venv-blender/bin/pip install --no-deps anny==0.6.2                                          # human base mesh, only for people.py

reelkit/real/real.sh coffeechat --at 3,6.3                  # stills -> renders/coffeechat_real/
reelkit/real/real.sh coffeechat                             # whole reel -> renders/coffeechat_real.mp4 (no audio yet)
reelkit/real/real.sh "coffeechat?people" --at 3,6.3         # the scene's realistic-human cast
```
`SAMPLES=32 SCALE=50` for a quick look. Rendered frames are kept, so a stopped render continues; delete the job folder after
editing a scene. It uses the GPU when Cycles finds one (Metal on Apple Silicon), else the CPU.

## Making a scene look right

- **Tag materials**: `mat.userData.real = 'wood'` (list at the top of `materials.py`). Untagged = moulded plastic toy. The
  engine already tags skin, clothes and hair of the blocky cast.
- **Light it**: `E.real = {sun, areas, world, fstop, exposure}` (`render.py` docstring; `sets/cafe.js` is the example). Without it
  the reel's own three.js lights are used, which usually comes out dark, because real walls block them.
- **Real sizes**: 3.4 units = 1 metre. Light falloff, blur and skin depend on it.
- Not carried over: sprites (`E.glow`), particles, lines, splats, custom shaders, `E.grade`, three.js post effects.

## Realistic people

A shot writes `E.real.people = {claire: {spec, at, yaw, seat, turn, look, face, L, R}}` and leaves the blocky cast hidden.
`spec` = who they are (sex, mix, skin, hair, wear, glasses); the rest = what they do (`Person.act`). `face` uses the ARKit names
(`jawOpen`, `browInnerUp`, `mouthSmile`, ...). A hand either rests on a point or holds a prop (`userData.prop`).

**Status: stills only.** Each frame is posed and dressed from scratch, so nothing carries over between frames yet. Before a full
reel with people: keep one Person per shot, keyframe `act()` goals, run the cloth once over the shot, add walking and standing.
Hair styles: `bob`, `messy`. Clothes: anything cut from the body suit (sweater, tee, cardigan, trousers). No shoes yet.

## Licences
Blender and its `bpy` module are GPL; rendered pictures are ours. The MakeHuman base mesh and shape targets are CC0
(`anny/data/mpfb2/LICENSE.md`); the rest of `anny` is not used. Permanent Marker font: Apache-2.0.
