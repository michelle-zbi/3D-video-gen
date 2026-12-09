# Sound rules (read before writing or editing a reel's sounds.py)

## Where every sound comes from: in this order, always through `sfx.get()` / `A.get()`
1. **The library** `assets/sfx/` (CC0 Kenney/OpenGameArt recordings + procedural sounds from `reelkit/audio/sfxgen.py`,
   including `retro_*` game sounds). Browse `assets/sfx/preview.html` or `sfx.find('door', 'slam')`;
   `A.get('creak')` takes a name, prefix or tag.
2. **The shared generated cache** `assets/sfx/generated/` (ElevenLabs sounds an earlier reel made;
   `sfx.generated()` lists name → prompt). Reuse before generating.
3. **Generate once with ElevenLabs** only when 1 and 2 have nothing usable:
   `A.get('dog_growl_playful', gen='A small playful dog growling while tugging on fabric', dur=1.6)`.
   It is saved to the shared cache under that name for every future reel. Pick a specific, reusable name; an existing
   name returns the cached sound, so use a new name for a new sound.

## Synthesized sounds
Fine for cartoon/abstract sounds (boing, zap, riser, glitch, drone) or sounds that must match a pitch/length exactly.
Real-world sounds (eating, crowds, animals, crashes, rooms) come from 1–3.
Add the generator to `reelkit/audio/sfxgen.py`, register it in `LIBRARY` with category, tags and description, then
`python3 reelkit/tools/sfx_build.py procedural` (existing files must stay byte-identical; check that).
**Never define a synth sound inside a reel.**

## Files per reel (scaffolded by `reelkit/new_reel.sh`)
- `reels/<name>/sounds.py`: cues only, on `sfx.Track(__file__)`: `A.cut('shot')`, `A.wt('shot', 'WORD')` (when a
  word is spoken), `A.add(t, x, gain, pan)`, `A.bed(x, a, b, gain)`, `A.whooshes()`, `A.write()` → `audio/sfx.wav`.
  Reference: `reels/foodcoma/sounds.py`.
- `reels/<name>/voice.py`: casting + pacing only, on `reelkit/audio/voicebuild.py` (`VB.narrator()`,
  `VB.voice(id, ...)`, `VB.build(__file__, NARR, split=, pause=)`). Reference: `reels/foodcoma/voice.py`.
- Older reels use `make_voice.py` / `audio/build_audio.py`; `make_reel2.sh` runs either.

## Mix
Sparse, story-driven SFX; don't whoosh every cut. `reelkit/mix_ig.sh` does voice clean-up, ducks SFX under the voice,
adds the music bed (`MUSIC=<file>`, ~-24 LUFS) and masters to -14 LUFS / -1 dBTP.

## Licences
Library = CC0 or own code: fine in monetized videos, no credit. ElevenLabs sounds are made under your own plan: fine in
your videos, but never commit or redistribute them (`assets/` is gitignored). No pedalboard (GPL-3.0). No BBC Sound
Effects (non-commercial).
