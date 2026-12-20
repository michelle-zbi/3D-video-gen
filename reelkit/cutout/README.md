# cutout: paper-cutout 2.5D characters

Flat paper-puppet characters drawn in code. They stand in the existing 3D sets and turn to face the camera.
`reelkit/look/cutout.js` gives the sets a matching look: toon shading, an ink outline, slight desaturation and paper grain,
and a camera that never holds still. This is style #1 in `library/STYLE_SCOUT_2026-12-20.md`. The art is original:
round heads, a paper rim outside a thick ink line, and flat lower-right shading. It is not based on any channel's design.

Gallery (every mood and pose, in `sets/xmas_living_room.js` and the `suburb_night` + `xmas.js` street):
`OUTDIR=reelkit/cutout/stills reelkit/lock.sh node reelkit/stills.js reelkit/cutout/gallery.html 0.3 1.2 2.4 3.5 4.5 5.5 6.5 7.5 8.5`
(`?look=0` turns the set look off, `?labels=0` hides the labels). Contact sheet: `stills/sheet.png`.

## Use

```js
import {cutoutCast} from '/reelkit/cutout/chars.js';
import {applyCutout} from '/reelkit/look/cutout.js';
const E = await createReel({...});
const CUT = cutoutCast(E);                 // once, before E.run: hooks reset + billboarding into the frame loop
const DAD = CUT.make('dad');               // looks: dad mom kid neighbour oldman; or CUT.cast('mom', {top: '#7a2a6a'})
const KID = CUT.make({base: 'kid', hat: 'santa', top: '#2f7a4f'});
const LOOK = await applyCutout(E);         // optional set look (opt-in; nothing changes without this call)

const shots = {
  fight(lt, f, T) {
    put(MOM, x, z, Math.PI / 2);           // E.put / E.fr / E.hp / E.subject / camera_moves targets work as for makeChar
    MOM.setFace('angry').talk(lt - .1).point();
    DAD.setFace('sweating').idle(T);
    CUT.fr(DAD, 'close');                  // E.fr sized for the cutout's bigger head
    CUT.tint('#dfe2ff');                   // night tint (multiplies all cutouts; resets to white every frame)
    LOOK.set({drift: 0});                  // per-frame look override (here: lock the camera)
  }
};
```

## API

**`cutoutCast(E)`** returns `{make(look, o), cast(kind, overrides), fr(c, size, yaw, o), tint(col), face(c, mood), all}`.
- `face(c, mood)` takes the engine's mood names too, so it also works on `makeChar` characters.
- Before each shot it resets every cutout: hidden, default pose, neutral face. Right before `composer.render` it billboards each one and swaps in its face and line textures.

**`makeCutout(look, {boil, shadow, seed, name})`** is the low-level maker. It returns a `THREE.Group` that is not added to the scene.
- Engine handles: `c.g` (the group itself), `root`, `headPivot`, `headGroup`, `RA` (front arm, drawn over the body), `LA` (back arm), `RL`, `LL`, `baseScale`, `torso`, `parts`.

**Look fields.**
- Colours (`'#hex'` or a number): `skin hair top pants shoes`, plus `inner` (cardigan shirt), `accent accent2` (sweater band), `hatColor`, `moustache`, `earrings`.
- `hairStyle`: `short bob messy bald cap`.
- `topStyle`: `sweater cardigan hoodie puffer tee`.
- `hat`: `santa beanie`.
- `glasses`: `round square`.
- `beard`: `'stubble'`.
- Shape: `hunch`, `scale`, `headScale`, `build` (torso width).

**Faces.** `c.setFace(mood)` takes `neutral happy smug shocked angry crying dead determined screaming sweating`.
- Engine names are aliased: smile/grin → happy, shock → shocked, sad → crying, tired → dead, intense → determined, shout → screaming.
- `c.talk(t)`: mouth flaps, about 7.5 syllables a second, with three openings. `t` is seconds since the speaker started; `t < 0` does nothing.
- `c.blink(false|true)` holds the eyes. Without it the character blinks on its own phase, about every 3.4 s.
- `c.lookAt(x, y)` moves the pupils (-1..1). `c.mouth(0|1|2)` sets the mouth opening.

**Poses.** All poses move the parts within the puppet's plane. +x is the way the puppet faces.
- `idle(T)`, `walk(T, speed, amp)` (paper-puppet hop), `run(T)`.
- `point('fwd'|'up'|'down'|'cam'|rad)`, `armsUp(T, amt)`, `wave(T)`, `slump(amt)`, `shrug()`, `cross()`.
- `c.face(+1|-1|0)` forces screen-right / screen-left. 0 (the default) picks the side from the character's yaw against the camera, and the puppet is mirrored to match.

**`applyCutout(E, opts)`** returns `{set(o), opts, pass}`.
- Options: `ink px crease fade inkColor boil toon bands toonLo toonFill sat warm paper post bloom dof drift driftSeed`. Defaults and meanings are at the top of `look/cutout.js`.
- It turns DOF off and bloom down. Bloom threshold is at least 0.95, so paper whites don't halo. It also hides the CSS grain.

**`neverStill(E, T, {amount, push, sway, roll, seed})`** (from `look/cutout.js`) adds a slow push, a sway and a slight roll on top of the shot's camera.
- `applyCutout` already applies it every frame (`drift: 1`) and puts the camera back after the render.
- Without the look, call it at the end of a shot.

## Limits

- **Flat by design.** A character seen from the side is still a front-drawn puppet, mirrored by facing. There are no 3/4 or back views, and no in-plane turn animation.
  - `E.walk` / `E.point` and the other makeChar poses rotate limbs about x, which shows up as foreshortening on a flat part. Use the cutout's own pose methods. `E.cheer` / `E.wave` rotate about z and do work.
- **No mocap.** `chars/mocap.js` retargets to the makeChar rig only.
- **Lighting is not real.** Characters are unlit (MeshBasic, own flat shading). Match them to a set with `CUT.tint(col)`. They take fog but cast no real shadow, only a soft ground blob.
- **Line boil.** The parts have 3 line variants, swapped 8 times a second. Faces don't boil (each mood/mouth/blink/look state is its own 512 px canvas, cached). Turn boil off with `make(look, {boil: false})`.
- **Subject check and outlines.**
  - `subject_check.mjs` measures a cutout by its plane rectangles, so share and occlusion read high.
  - `E.outline()` does nothing useful on a cutout, which already has its own ink.
- **Combining looks.** Don't combine with `createReel({pixel})`, because both wrap `composer.render`. `grade`/`vignette`/`lut` still work: the ink pass runs before the grade pass.
- **Cost.**
  - `applyCutout` adds one full-res normal/depth prepass per frame.
  - Each new face state draws a 512 px canvas the first time it is used.
  - Both are deterministic: `det_test.mjs` on the gallery gives identical frames across render histories. Lazily made textures and materials don't advance the scene's seeded `Math.random` (`noRand`).
- **Close-ups.** In 9:16 a cutout `close` is head-and-shoulders, and `xclose` is the eyes. Use `CUT.fr`, because plain `E.fr` assumes makeChar's small head.
