# assets/sfx: shared sound effects

Ready-to-use SFX for the reels: 48 kHz, stereo, 16-bit wav, silence trimmed, peak at -1 dBFS.
Everything here is **CC0** (Kenney, OpenGameArt) or procedural code from this repo, so it is fine in monetized videos with no credit needed.
Per-file source, licence and credit are in `catalog.json`; pack list in `assets/LICENSES.md` and `reelkit/docs/THIRD_PARTY.md`.

- Audition: open `assets/sfx/preview.html` in a browser (filter by name or tag).
- Rebuild / re-download: `reelkit/tools/fetch_sfx.sh` (external packs + procedural). Only procedural: `python3 reelkit/tools/sfx_build.py procedural`.
- The wavs are gitignored (`assets/`); git tracks the scripts (`reelkit/tools/fetch_sfx.sh`, `reelkit/tools/sfx_build.py`,
  `reelkit/audio/sfxgen.py`, `reelkit/audio/sfx.py`) plus this README, `catalog.json` and `preview.html`.

## Use in a build_audio.py

```python
sys.path.insert(0, os.path.join(HERE, '../../../reelkit/lib')); import sfx    # HERE = reels/<name>/audio
out = np.zeros((N, 2))                                   # the reel's stereo sfx bus at 48 kHz
sfx.place(out, cut('hook') - .05, sfx.load('bell_toll_deep'), gain=.8)
sfx.place(out, cut('lid') + 1.2, sfx.load('door_slam_wood'), gain=.9, pan=-.3)      # tag/prefix -> first match
sfx.place(out, cut('roof') + .2, sfx.load('creak', pick=2), gain=.3)                 # tag, 3rd match (or pick='random', seed=..)
```

- `sfx.load(name_or_tag, sr=48000, pick=0, seed=None)` -> float64 array `(n, 2)`. Exact name first, else sounds whose name starts with it,
  then sounds with that tag. `pick` = index into the matches or `'random'`.
- `sfx.find('creak', 'horror')` -> names that have all the tags. `sfx.info(name)` -> catalog entry.
- `sfx.place(out, t, x, gain=1, pan=0, sr=48000)` mixes into a `(n, 2)` bus (pan -1 left .. +1 right).
- Procedural sounds are generated on the fly if their wav is missing; the generators are in `reelkit/audio/sfxgen.py`
  (e.g. `sfxgen.toll(3.0, 96)` for a custom toll length/pitch).


## Sounds by category

### horror (51)

| name | s | tags | source |
|---|---:|---|---|
| `beast_growl_low_01` | 2.6 | beast, growl, low, monster | OGA Silent beast growls(4) |
| `beast_growl_low_02` | 1.0 | beast, growl, low, monster | OGA Silent beast growls(4) |
| `beast_growl_low_03` | 1.8 | beast, growl, low, monster | OGA Silent beast growls(4) |
| `beast_growl_low_04` | 1.3 | beast, growl, low, monster | OGA Silent beast growls(4) |
| `beast_roar_01` | 0.6 | creature, monster, roar | OGA 80 CC0 RPG SFX |
| `beast_roar_02` | 0.9 | creature, monster, roar | OGA 80 CC0 RPG SFX |
| `breath_soft` | 1.2 | breath, breathing | procedural |
| `chanting_creepy` | 15.9 | chant, cult, eerie, voices | OGA weird chanting sound |
| `creature_die` | 1.1 | creature, death, die, monster | OGA 80 CC0 RPG SFX |
| `creature_weird_01` | 0.5 | creature, weird | OGA 80 CC0 creature SFX |
| `creature_weird_02` | 0.4 | creature, weird | OGA 80 CC0 creature SFX |
| `creature_weird_03` | 0.3 | creature, weird | OGA 80 CC0 creature SFX |
| `drone_low` | 8.0 | bed, dread, drone, loop | procedural |
| `electric_buzz` | 1.0 | buzz, electric, hum, light | procedural |
| `ghost_breath` | 3.4 | breath, breathing, ghost, whisper | OGA Ghost breath |
| `ghost_moan_01` | 3.0 | ghost, growl, moan, monster, voice | OGA Ghost Monster Voice Moaning & Growling |
| `ghost_moan_02` | 5.0 | ghost, growl, moan, monster, voice | OGA Ghost Monster Voice Moaning & Growling |
| `ghost_moan_03` | 5.7 | ghost, growl, moan, monster, voice | OGA Ghost Monster Voice Moaning & Growling |
| `ghost_moan_04` | 4.9 | ghost, growl, moan, monster, voice | OGA Ghost Monster Voice Moaning & Growling |
| `ghost_moan_05` | 1.7 | ghost, growl, moan, monster, voice | OGA Ghost Monster Voice Moaning & Growling |
| `ghost_wail_high` | 21.5 | ghost, high, scream, wail | OGA Scary High-pitched Ghost |
| `heartbeat_deep` | 3.4 | heart, heartbeat, tension | OGA Heartbeat (single sound) |
| `heartbeat_fast` | 1.0 | heart, heartbeat, tension | OGA Heartbeat sounds |
| `heartbeat_fast_reverb` | 1.1 | heart, heartbeat, tension | OGA Heartbeat sounds |
| `heartbeat_single` | 0.6 | heart, heartbeat, tension | procedural |
| `heartbeat_slow` | 1.5 | heart, heartbeat, tension | OGA Heartbeat sounds |
| `heartbeat_slow_reverb` | 1.8 | heart, heartbeat, tension | OGA Heartbeat sounds |
| `heartbeat_x4` | 3.3 | heart, heartbeat, tension | procedural |
| `horror_atmos_01` | 23.4 | atmosphere, drone, stinger | OGA Horror SFX |
| `horror_atmos_02` | 15.8 | atmosphere, drone, stinger | OGA Horror SFX |
| `jumpscare_hit` | 3.4 | jumpscare, scare, sting, stinger | OGA Jumpscare sound |
| `light_flicker` | 2.0 | buzz, click, electric, flicker, light | procedural |
| `monster_roar_01` | 0.4 | creature, monster, roar | OGA 80 CC0 creature SFX |
| `monster_roar_02` | 0.8 | creature, monster, roar | OGA 80 CC0 creature SFX |
| `monster_roar_03` | 0.4 | creature, monster, roar | OGA 80 CC0 creature SFX |
| `monster_snarl_01` | 18.3 | beast, growl, monster, snarl | OGA Monster snarls |
| `monster_snarl_02` | 17.7 | beast, growl, monster, snarl | OGA Monster snarls |
| `monster_snarl_03` | 6.8 | beast, growl, monster, snarl | OGA Monster snarls |
| `monster_snarl_04` | 12.7 | beast, growl, monster, snarl | OGA Monster snarls |
| `monster_snarl_05` | 17.3 | beast, growl, monster, snarl | OGA Monster snarls |
| `monster_voice_01` | 0.8 | creature, growl, monster | OGA 80 CC0 creature SFX |
| `monster_voice_02` | 0.5 | creature, growl, monster | OGA 80 CC0 creature SFX |
| `monster_voice_03` | 0.4 | creature, growl, monster | OGA 80 CC0 creature SFX |
| `monster_voice_04` | 1.1 | creature, growl, monster | OGA 80 CC0 creature SFX |
| `rumble_deep` | 4.0 | earthquake, giant, rumble, sub | procedural |
| `slime_squelch_01` | 0.5 | gore, slime, squelch, wet | Kenney sci-fi-sounds |
| `slime_squelch_02` | 4.7 | gore, slime, squelch, wet | Kenney sci-fi-sounds |
| `static_burst` | 0.8 | noise, radio, static, tv | procedural |
| `sting_dissonant` | 1.6 | reveal, sting, stinger | procedural |
| `stinger_vibrato_boom` | 2.2 | boom, reveal, sting, stinger | procedural |
| `voice_i_see_you` | 6.3 | creepy, i see you, voice, whisper | OGA "I see you" Voice |

### voices_nonverbal (21)

| name | s | tags | source |
|---|---:|---|---|
| `breathing_horror` | 6.3 | breath, breathing, horror, scared | OGA horror breathing |
| `breathing_tired` | 3.2 | breath, breathing, panting, tired | OGA Breathing Tired |
| `children_giggling` | 5.2 | children, creepy, giggle, horror, kids, laugh | OGA Group giggling |
| `cough_01` | 0.4 | cough, voice | OGA 80 CC0 creature SFX |
| `cough_02` | 0.3 | cough, voice | OGA 80 CC0 creature SFX |
| `creature_breath` | 0.6 | breath, breathing, creature, horror | OGA 80 CC0 creature SFX |
| `creature_howl` | 0.6 | creature, horror, howl, wolf | OGA 80 CC0 creature SFX |
| `creature_scream_01` | 0.9 | creature, horror, monster, scream | OGA 80 CC0 creature SFX |
| `creature_scream_02` | 0.9 | creature, horror, monster, scream | OGA 80 CC0 creature SFX |
| `evil_laugh_long` | 4.3 | evil, horror, laugh, villain | OGA Evil laughter |
| `evil_laugh_short` | 2.5 | evil, horror, laugh, villain | OGA Evil Laugh |
| `ghostly_humming` | 40.0 | ghost, girl, horror, humming, lullaby | OGA Ghostly Humming |
| `grunt_01` | 0.7 | effort, grunt, voice | OGA 80 CC0 creature SFX |
| `grunt_02` | 0.5 | effort, grunt, voice | OGA 80 CC0 creature SFX |
| `hurt_01` | 0.4 | hurt, ouch, pain, voice | OGA 80 CC0 creature SFX |
| `hurt_02` | 0.4 | hurt, ouch, pain, voice | OGA 80 CC0 creature SFX |
| `ooh` | 0.3 | ooh, surprise, voice | OGA 80 CC0 creature SFX |
| `pigeon_coo` | 1.1 | bird, cartoon, coo, pigeon | procedural |
| `scream_horror` | 10.8 | horror, scream, voice, woman | OGA Horror scream1 |
| `snore` | 0.4 | sleep, snore, voice | OGA 80 CC0 creature SFX |
| `witch_cackle` | 1.2 | cackle, horror, laugh, witch | OGA Witch Cackle |

### impacts (128)

| name | s | tags | source |
|---|---:|---|---|
| `bang_01` | 0.9 | bang, explosion, gunshot, pop | OGA 25 CC0 bang / firework SFX |
| `bang_02` | 0.7 | bang, explosion, gunshot, pop | OGA 25 CC0 bang / firework SFX |
| `bang_03` | 0.9 | bang, explosion, gunshot, pop | OGA 25 CC0 bang / firework SFX |
| `boom_low` | 2.0 | boom, hit, impact, sub | procedural |
| `boom_mid` | 1.6 | boom, hit, impact | procedural |
| `break_generic_01` | 1.0 | break, crash, smash | OGA 75 CC0 breaking / falling / hit sfx |
| `break_generic_02` | 0.4 | break, crash, smash | OGA 75 CC0 breaking / falling / hit sfx |
| `break_generic_03` | 0.4 | break, crash, smash | OGA 75 CC0 breaking / falling / hit sfx |
| `cannon_boom_01` | 1.0 | boom, cannon, explosion | OGA 25 CC0 bang / firework SFX |
| `cannon_boom_02` | 1.3 | boom, cannon, explosion | OGA 25 CC0 bang / firework SFX |
| `cave_in_rumble` | 4.0 | collapse, earthquake, rocks, rumble | OGA Cave In |
| `clunk` | 0.2 | clunk, lock, mechanism | procedural |
| `drum_roll` | 1.3 | build, drum, roll, snare, suspense | procedural |
| `explosion_crunch_01` | 0.8 | boom, crunch, explosion | Kenney sci-fi-sounds |
| `explosion_crunch_02` | 1.4 | boom, crunch, explosion | Kenney sci-fi-sounds |
| `explosion_crunch_03` | 1.3 | boom, crunch, explosion | Kenney sci-fi-sounds |
| `explosion_distant_muffled` | 2.3 | boom, distant, explosion, muffled, rumble | OGA Muffled Distant Explosion |
| `explosion_low_01` | 2.0 | boom, explosion, sub | Kenney sci-fi-sounds |
| `explosion_low_02` | 1.0 | boom, explosion, sub | Kenney sci-fi-sounds |
| `firework_01` | 1.0 | celebration, firework, pop | OGA 25 CC0 bang / firework SFX |
| `firework_02` | 1.1 | celebration, firework, pop | OGA 25 CC0 bang / firework SFX |
| `generic_impact_light_01` | 0.2 | impact, tap | Kenney impact-sounds |
| `generic_impact_light_02` | 0.1 | impact, tap | Kenney impact-sounds |
| `generic_impact_light_03` | 0.2 | impact, tap | Kenney impact-sounds |
| `giant_footstep_boom` | 1.6 | boom, footstep, giant, horror, impact, sub | procedural |
| `giant_footstep_rattle` | 1.6 | boom, footstep, giant, horror, rattle | procedural |
| `glass_break_01` | 0.5 | break, glass, horror, shatter, window | OGA 75 CC0 breaking / falling / hit sfx |
| `glass_break_02` | 0.4 | break, glass, horror, shatter, window | OGA 75 CC0 breaking / falling / hit sfx |
| `glass_break_03` | 0.7 | break, glass, horror, shatter, window | OGA 75 CC0 breaking / falling / hit sfx |
| `glass_break_04` | 0.7 | break, glass, horror, shatter, window | OGA 75 CC0 breaking / falling / hit sfx |
| `glass_break_window` | 1.2 | break, glass, horror, shatter, window | OGA Glass Break |
| `glass_falling_01` | 0.4 | fall, glass, shards | OGA 75 CC0 breaking / falling / hit sfx |
| `glass_falling_02` | 0.8 | fall, glass, shards | OGA 75 CC0 breaking / falling / hit sfx |
| `glass_impact_heavy_01` | 0.2 | glass, hit, impact | Kenney impact-sounds |
| `glass_impact_heavy_02` | 0.4 | glass, hit, impact | Kenney impact-sounds |
| `glass_impact_heavy_03` | 0.2 | glass, hit, impact | Kenney impact-sounds |
| `glass_impact_light_01` | 0.2 | glass, impact, tap | Kenney impact-sounds |
| `glass_impact_light_02` | 0.2 | glass, impact, tap | Kenney impact-sounds |
| `glass_impact_light_03` | 0.2 | glass, impact, tap | Kenney impact-sounds |
| `gunshot_01` | 0.4 | bang, gunshot, shot | OGA 25 CC0 bang / firework SFX |
| `gunshot_02` | 0.3 | bang, gunshot, shot | OGA 25 CC0 bang / firework SFX |
| `hammer_01` | 0.3 | hammer, hit, nail | OGA 100 CC0 metal and wood SFX |
| `hammer_02` | 0.2 | hammer, hit, nail | OGA 100 CC0 metal and wood SFX |
| `hammer_03` | 0.2 | hammer, hit, nail | OGA 100 CC0 metal and wood SFX |
| `hammer_hit` | 0.2 | hammer, hit, metal, nail | procedural |
| `hammering_nails` | 1.8 | hammer, nail, nailing, repeat | procedural |
| `hit_generic_01` | 0.5 | hit, impact, thud | OGA 75 CC0 breaking / falling / hit sfx |
| `hit_generic_02` | 0.6 | hit, impact, thud | OGA 75 CC0 breaking / falling / hit sfx |
| `hit_generic_03` | 0.3 | hit, impact, thud | OGA 75 CC0 breaking / falling / hit sfx |
| `hit_generic_04` | 0.2 | hit, impact, thud | OGA 75 CC0 breaking / falling / hit sfx |
| `lid_slam_full` | 3.7 | box, creak, horror, lid, slam | procedural |
| `lid_thud` | 2.6 | boom, box, horror, lid, slam, thud | procedural |
| `metal_hit` | 0.8 | clang, hit, metal | procedural |
| `metal_hit_01` | 0.2 | clang, hit, metal | OGA 100 CC0 metal and wood SFX |
| `metal_hit_02` | 0.3 | clang, hit, metal | OGA 100 CC0 metal and wood SFX |
| `metal_hit_03` | 0.4 | clang, hit, metal | OGA 100 CC0 metal and wood SFX |
| `metal_impact_heavy_01` | 0.2 | clang, impact, metal | Kenney impact-sounds |
| `metal_impact_heavy_02` | 0.4 | clang, impact, metal | Kenney impact-sounds |
| `metal_impact_heavy_03` | 0.1 | clang, impact, metal | Kenney impact-sounds |
| `metal_impact_light_01` | 0.3 | impact, metal | Kenney impact-sounds |
| `metal_impact_light_02` | 0.2 | impact, metal | Kenney impact-sounds |
| `metal_impact_light_03` | 0.2 | impact, metal | Kenney impact-sounds |
| `metal_impact_scifi_01` | 0.4 | clang, impact, metal | Kenney sci-fi-sounds |
| `metal_impact_scifi_02` | 0.7 | clang, impact, metal | Kenney sci-fi-sounds |
| `metal_sheet_01` | 0.4 | metal, sheet, thunder, wobble | OGA 100 CC0 metal and wood SFX |
| `metal_sheet_02` | 0.4 | metal, sheet, thunder, wobble | OGA 100 CC0 metal and wood SFX |
| `object_falling_01` | 0.9 | clatter, drop, fall | OGA 75 CC0 breaking / falling / hit sfx |
| `object_falling_02` | 1.0 | clatter, drop, fall | OGA 75 CC0 breaking / falling / hit sfx |
| `object_falling_03` | 0.6 | clatter, drop, fall | OGA 75 CC0 breaking / falling / hit sfx |
| `pickaxe_hit_01` | 0.7 | impact, metal, mining, stone | Kenney impact-sounds |
| `pickaxe_hit_02` | 0.6 | impact, metal, mining, stone | Kenney impact-sounds |
| `pickaxe_hit_03` | 0.6 | impact, metal, mining, stone | Kenney impact-sounds |
| `plank_hit_01` | 0.2 | impact, plank, wood | Kenney impact-sounds |
| `plank_hit_02` | 0.4 | impact, plank, wood | Kenney impact-sounds |
| `plank_hit_03` | 0.5 | impact, plank, wood | Kenney impact-sounds |
| `plate_impact_heavy_01` | 0.5 | ceramic, impact, plate | Kenney impact-sounds |
| `plate_impact_heavy_02` | 0.3 | ceramic, impact, plate | Kenney impact-sounds |
| `plate_impact_heavy_03` | 0.5 | ceramic, impact, plate | Kenney impact-sounds |
| `pry_crack` | 1.2 | break, crack, creak, pry, wood | procedural |
| `punch_heavy_01` | 0.5 | body, fight, hit, punch | Kenney impact-sounds |
| `punch_heavy_02` | 0.5 | body, fight, hit, punch | Kenney impact-sounds |
| `punch_heavy_03` | 0.4 | body, fight, hit, punch | Kenney impact-sounds |
| `punch_medium_01` | 0.3 | body, fight, hit, punch | Kenney impact-sounds |
| `punch_medium_02` | 0.3 | body, fight, hit, punch | Kenney impact-sounds |
| `punch_medium_03` | 0.4 | body, fight, hit, punch | Kenney impact-sounds |
| `retro_explosion_01` | 0.5 | boom, explosion, game, retro | procedural |
| `retro_explosion_02` | 0.4 | boom, explosion, game, retro | procedural |
| `rock_breaking_01` | 0.5 | break, rock, stone | OGA 75 CC0 breaking / falling / hit sfx |
| `rock_breaking_02` | 0.9 | break, rock, stone | OGA 75 CC0 breaking / falling / hit sfx |
| `rocks_falling_01` | 0.8 | debris, fall, rock, stone | OGA 75 CC0 breaking / falling / hit sfx |
| `rocks_falling_02` | 0.3 | debris, fall, rock, stone | OGA 75 CC0 breaking / falling / hit sfx |
| `rocks_falling_03` | 0.7 | debris, fall, rock, stone | OGA 75 CC0 breaking / falling / hit sfx |
| `slam_short` | 0.6 | door, impact, slam | procedural |
| `soft_impact_heavy_01` | 0.5 | body, fall, soft, thud | Kenney impact-sounds |
| `soft_impact_heavy_02` | 0.6 | body, fall, soft, thud | Kenney impact-sounds |
| `soft_impact_heavy_03` | 0.6 | body, fall, soft, thud | Kenney impact-sounds |
| `soft_impact_medium_01` | 0.1 | impact, soft, thud | Kenney impact-sounds |
| `soft_impact_medium_02` | 0.2 | impact, soft, thud | Kenney impact-sounds |
| `soft_impact_medium_03` | 0.1 | impact, soft, thud | Kenney impact-sounds |
| `splash_water` | 1.0 | splash, water | procedural |
| `stones_01` | 0.5 | rock, rubble, stone | OGA 80 CC0 RPG SFX |
| `stones_02` | 0.7 | rock, rubble, stone | OGA 80 CC0 RPG SFX |
| `thud_soft` | 0.3 | body, fall, impact, thud | procedural |
| `tin_can_hit_01` | 0.2 | can, impact, metal, tin | Kenney impact-sounds |
| `tin_can_hit_02` | 0.2 | can, impact, metal, tin | Kenney impact-sounds |
| `tin_can_hit_03` | 0.1 | can, impact, metal, tin | Kenney impact-sounds |
| `tree_fall_thud` | 2.3 | chop, fall, thud, tree, wood | OGA tree chop fall thud |
| `wood_breaking_01` | 0.5 | break, smash, wood | OGA 100 CC0 metal and wood SFX |
| `wood_breaking_02` | 0.5 | break, smash, wood | OGA 100 CC0 metal and wood SFX |
| `wood_crack` | 0.4 | break, crack, snap, wood | procedural |
| `wood_cracking_01` | 0.2 | break, crack, horror, splinter, wood | OGA 100 CC0 metal and wood SFX |
| `wood_cracking_02` | 0.2 | break, crack, horror, splinter, wood | OGA 100 CC0 metal and wood SFX |
| `wood_cracking_03` | 0.2 | break, crack, horror, splinter, wood | OGA 100 CC0 metal and wood SFX |
| `wood_cracking_04` | 0.2 | break, crack, horror, splinter, wood | OGA 100 CC0 metal and wood SFX |
| `wood_falling_01` | 0.6 | clatter, fall, wood | OGA 100 CC0 metal and wood SFX |
| `wood_falling_02` | 0.4 | clatter, fall, wood | OGA 100 CC0 metal and wood SFX |
| `wood_hit_01` | 0.2 | hit, knock, wood | OGA 100 CC0 metal and wood SFX |
| `wood_hit_02` | 0.3 | hit, knock, wood | OGA 100 CC0 metal and wood SFX |
| `wood_hit_03` | 0.3 | hit, knock, wood | OGA 100 CC0 metal and wood SFX |
| `wood_impact_heavy_01` | 0.3 | impact, knock, thud, wood | Kenney impact-sounds |
| `wood_impact_heavy_02` | 0.3 | impact, knock, thud, wood | Kenney impact-sounds |
| `wood_impact_heavy_03` | 0.3 | impact, knock, thud, wood | Kenney impact-sounds |
| `wood_impact_light_01` | 0.2 | impact, knock, wood | Kenney impact-sounds |
| `wood_impact_light_02` | 0.3 | impact, knock, wood | Kenney impact-sounds |
| `wood_impact_light_03` | 0.2 | impact, knock, wood | Kenney impact-sounds |
| `wood_smash_01` | 0.2 | break, crate, smash, wood | OGA 75 CC0 breaking / falling / hit sfx |
| `wood_smash_02` | 0.2 | break, crate, smash, wood | OGA 75 CC0 breaking / falling / hit sfx |
| `wood_smash_03` | 0.3 | break, crate, smash, wood | OGA 75 CC0 breaking / falling / hit sfx |

### doors (55)

| name | s | tags | source |
|---|---:|---|---|
| `click_latch` | 0.1 | click, latch, lock, switch | procedural |
| `creak_door_short_01` | 0.6 | creak, door, horror, wood | Kenney rpg-audio |
| `creak_door_short_02` | 0.8 | creak, door, horror, wood | Kenney rpg-audio |
| `creak_door_short_03` | 0.3 | creak, door, horror, wood | Kenney rpg-audio |
| `creak_floorboard` | 0.3 | creak, floorboard, footstep, horror, wood | procedural |
| `creak_tree_long` | 6.6 | creak, door, horror, long, tree, wood | OGA Tree Creaking |
| `creak_wood_mid` | 1.2 | creak, door, horror, wood | procedural |
| `creak_wood_squeak_01` | 0.4 | creak, floorboard, horror, squeak, wood | OGA 100 CC0 metal and wood SFX |
| `creak_wood_squeak_02` | 0.3 | creak, floorboard, horror, squeak, wood | OGA 100 CC0 metal and wood SFX |
| `cuff_click` | 0.1 | click, handcuffs, lock, metal | procedural |
| `door_close_01` | 0.9 | close, door, house, wood | OGA Door Open, Door Close Set |
| `door_close_02` | 0.6 | close, door, house, wood | OGA Door Open, Door Close Set |
| `door_close_03` | 0.4 | close, door, house, wood | OGA Door Open, Door Close Set |
| `door_close_04` | 0.6 | close, door, house, wood | OGA Door Open, Door Close Set |
| `door_close_05` | 0.7 | close, door, house, wood | OGA Door Open, Door Close Set |
| `door_close_rpg_01` | 0.7 | close, door, wood | Kenney rpg-audio |
| `door_close_rpg_02` | 0.6 | close, door, wood | Kenney rpg-audio |
| `door_close_rpg_03` | 0.7 | close, door, wood | Kenney rpg-audio |
| `door_close_rpg_04` | 0.6 | close, door, wood | Kenney rpg-audio |
| `door_handle_01` | 0.8 | close, door, handle, open | OGA Door open, door close |
| `door_handle_02` | 0.6 | close, door, handle, open | OGA Door open, door close |
| `door_handle_03` | 0.3 | close, door, handle, open | OGA Door open, door close |
| `door_handle_04` | 0.6 | close, door, handle, open | OGA Door open, door close |
| `door_handle_05` | 0.4 | close, door, handle, open | OGA Door open, door close |
| `door_open_01` | 0.7 | door, house, open, wood | OGA Door Open, Door Close Set |
| `door_open_02` | 0.5 | door, house, open, wood | OGA Door Open, Door Close Set |
| `door_open_03` | 0.9 | door, house, open, wood | OGA Door Open, Door Close Set |
| `door_open_04` | 0.7 | door, house, open, wood | OGA Door Open, Door Close Set |
| `door_open_05` | 0.6 | door, house, open, wood | OGA Door Open, Door Close Set |
| `door_open_rpg_01` | 0.9 | door, open, wood | Kenney rpg-audio |
| `door_open_rpg_02` | 1.4 | door, open, wood | Kenney rpg-audio |
| `door_open_wood_old` | 0.4 | creak, door, open, wood | OGA 100 CC0 metal and wood SFX |
| `door_scifi_close_01` | 0.5 | close, door, scifi | Kenney sci-fi-sounds |
| `door_scifi_close_02` | 0.5 | close, door, scifi | Kenney sci-fi-sounds |
| `door_scifi_open_01` | 0.5 | door, hiss, open, scifi | Kenney sci-fi-sounds |
| `door_scifi_open_02` | 0.5 | door, hiss, open, scifi | Kenney sci-fi-sounds |
| `door_slam_wood_01` | 0.3 | door, horror, impact, slam, wood | OGA 100 CC0 metal and wood SFX |
| `door_slam_wood_02` | 0.4 | door, horror, impact, slam, wood | OGA 100 CC0 metal and wood SFX |
| `door_slam_wood_03` | 0.4 | door, horror, impact, slam, wood | OGA 100 CC0 metal and wood SFX |
| `door_slam_wood_04` | 0.4 | door, horror, impact, slam, wood | OGA 100 CC0 metal and wood SFX |
| `knock_door_x3` | 0.8 | door, knock, wood | procedural |
| `knock_muffled_single` | 0.3 | horror, knock, muffled | procedural |
| `knock_single` | 0.3 | door, knock, wood | procedural |
| `knocking_muffled` | 3.5 | box, horror, knock, muffled, wall | procedural |
| `lid_creak_long` | 2.6 | box, creak, horror, lid, open, wood | procedural |
| `lock_open` | 0.7 | door, key, lock, unlock | OGA 100 CC0 metal and wood SFX |
| `lock_rattle_01` | 0.3 | door, key, lock, rattle | OGA 80 CC0 RPG SFX |
| `lock_rattle_02` | 0.2 | door, key, lock, rattle | OGA 80 CC0 RPG SFX |
| `lock_rattle_03` | 0.3 | door, key, lock, rattle | OGA 80 CC0 RPG SFX |
| `metal_click` | 0.4 | click, lock, metal | Kenney rpg-audio |
| `metal_door_close` | 0.5 | close, door, gate, metal | OGA 100 CC0 metal and wood SFX |
| `metal_door_open` | 0.6 | door, gate, metal, open | OGA 100 CC0 metal and wood SFX |
| `metal_door_slam` | 0.4 | door, gate, horror, metal, slam | OGA 100 CC0 metal and wood SFX |
| `metal_latch` | 0.2 | latch, lock, metal | Kenney rpg-audio |
| `scrape_wood` | 1.4 | drag, horror, scrape, slide, wood | procedural |

### footsteps (39)

| name | s | tags | source |
|---|---:|---|---|
| `footstep_carpet_01` | 0.1 | carpet, footstep, step | Kenney impact-sounds |
| `footstep_carpet_02` | 0.1 | carpet, footstep, step | Kenney impact-sounds |
| `footstep_carpet_03` | 0.1 | carpet, footstep, step | Kenney impact-sounds |
| `footstep_carpet_04` | 0.1 | carpet, footstep, step | Kenney impact-sounds |
| `footstep_concrete_01` | 0.1 | concrete, footstep, step | Kenney impact-sounds |
| `footstep_concrete_02` | 0.1 | concrete, footstep, step | Kenney impact-sounds |
| `footstep_concrete_03` | 0.1 | concrete, footstep, step | Kenney impact-sounds |
| `footstep_concrete_04` | 0.1 | concrete, footstep, step | Kenney impact-sounds |
| `footstep_dry` | 0.2 | footstep, step | procedural |
| `footstep_grass_01` | 0.2 | footstep, grass, step | Kenney impact-sounds |
| `footstep_grass_02` | 0.2 | footstep, grass, step | Kenney impact-sounds |
| `footstep_grass_03` | 0.2 | footstep, grass, step | Kenney impact-sounds |
| `footstep_grass_04` | 0.2 | footstep, grass, step | Kenney impact-sounds |
| `footstep_gravel_01` | 0.5 | footstep, gravel, outside, snow, step | OGA 42 Snow and Gravel Footsteps |
| `footstep_gravel_02` | 0.7 | footstep, gravel, outside, snow, step | OGA 42 Snow and Gravel Footsteps |
| `footstep_gravel_03` | 0.7 | footstep, gravel, outside, snow, step | OGA 42 Snow and Gravel Footsteps |
| `footstep_gravel_04` | 0.7 | footstep, gravel, outside, snow, step | OGA 42 Snow and Gravel Footsteps |
| `footstep_rpg_01` | 0.2 | footstep, step, wood | Kenney rpg-audio |
| `footstep_rpg_02` | 0.3 | footstep, step, wood | Kenney rpg-audio |
| `footstep_rpg_03` | 0.2 | footstep, step, wood | Kenney rpg-audio |
| `footstep_rpg_04` | 0.3 | footstep, step, wood | Kenney rpg-audio |
| `footstep_sand_01` | 0.4 | footstep, grass, outside, sand, step | OGA Fantozzi's Footsteps (Grass/Sand & Stone) |
| `footstep_sand_02` | 0.3 | footstep, grass, outside, sand, step | OGA Fantozzi's Footsteps (Grass/Sand & Stone) |
| `footstep_sand_03` | 0.3 | footstep, grass, outside, sand, step | OGA Fantozzi's Footsteps (Grass/Sand & Stone) |
| `footstep_sand_04` | 0.4 | footstep, grass, outside, sand, step | OGA Fantozzi's Footsteps (Grass/Sand & Stone) |
| `footstep_snow_01` | 0.2 | footstep, snow, step | Kenney impact-sounds |
| `footstep_snow_02` | 0.2 | footstep, snow, step | Kenney impact-sounds |
| `footstep_snow_03` | 0.2 | footstep, snow, step | Kenney impact-sounds |
| `footstep_snow_04` | 0.2 | footstep, snow, step | Kenney impact-sounds |
| `footstep_soft` | 0.3 | footstep, soft, step | procedural |
| `footstep_stone_01` | 0.4 | footstep, hard, step, stone | OGA Fantozzi's Footsteps (Grass/Sand & Stone) |
| `footstep_stone_02` | 0.3 | footstep, hard, step, stone | OGA Fantozzi's Footsteps (Grass/Sand & Stone) |
| `footstep_stone_03` | 0.3 | footstep, hard, step, stone | OGA Fantozzi's Footsteps (Grass/Sand & Stone) |
| `footstep_stone_04` | 0.4 | footstep, hard, step, stone | OGA Fantozzi's Footsteps (Grass/Sand & Stone) |
| `footstep_wet` | 0.2 | footstep, puddle, step, wet | procedural |
| `footstep_wood_01` | 0.3 | footstep, step, wood | Kenney impact-sounds |
| `footstep_wood_02` | 0.2 | footstep, step, wood | Kenney impact-sounds |
| `footstep_wood_03` | 0.2 | footstep, step, wood | Kenney impact-sounds |
| `footstep_wood_04` | 0.2 | footstep, step, wood | Kenney impact-sounds |

### ambience (23)

| name | s | tags | source |
|---|---:|---|---|
| `basement_drips` | 20.1 | basement, cave, drip, horror, loop, water | OGA Dripping water loop |
| `clock_ticking` | 5.1 | bedroom, clock, tension, tick | procedural |
| `clock_ticking_real` | 8.0 | bedroom, clock, tension, tick | OGA Ticking clock. |
| `crickets_night` | 11.5 | crickets, loop, night, outside, summer | OGA Crickets Ambient Noise - loopable |
| `crow_caw` | 0.5 | bird, caw, crow, graveyard, horror | OGA Crow caw |
| `crowd_murmur` | 6.0 | crowd, meeting, murmur, town, voices | procedural |
| `crows_flock` | 9.3 | bird, caw, crow, graveyard, horror | OGA Crows singing |
| `dungeon_ambience` | 45.0 | basement, cave, drip, dungeon, horror, loop | OGA Loopable Dungeon Ambience |
| `fire_crackling` | 2.9 | campfire, crackle, fire, fireplace | OGA Fire Crackling |
| `ghostly_loop_01` | 20.0 | eerie, ghost, horror, loop | OGA 4 Atmospheric ghostly loops |
| `ghostly_loop_02` | 20.0 | eerie, ghost, horror, loop | OGA 4 Atmospheric ghostly loops |
| `ghostly_loop_03` | 20.0 | eerie, ghost, horror, loop | OGA 4 Atmospheric ghostly loops |
| `ghostly_loop_04` | 20.0 | eerie, ghost, horror, loop | OGA 4 Atmospheric ghostly loops |
| `helicopter_rotor` | 4.0 | chopper, helicopter, rotor | procedural |
| `horror_ambience` | 22.1 | dread, drone, horror, loop | OGA Ambient horror |
| `kettle_whistle` | 1.6 | kettle, kitchen, whistle | procedural |
| `mains_hum` | 4.0 | electric, fridge, hum, light | procedural |
| `room_tone` | 8.0 | bed, loop, quiet, room, tone | procedural |
| `siren_alarm` | 20.0 | alarm, emergency, siren | OGA Sirens and Alarm Noise |
| `siren_two_tone` | 4.0 | alarm, police, siren | procedural |
| `spray_hiss` | 0.8 | can, hiss, spray | procedural |
| `warm_room` | 8.0 | bed, bedroom, hum, room, warm | procedural |
| `wind_night` | 8.0 | bed, loop, night, outside, wind | procedural |

### weather (8)

| name | s | tags | source |
|---|---:|---|---|
| `rain_long_thunder` | 44.4 | horror, night, rain, storm, thunder | OGA Rain + Long Thunder |
| `rain_loop_heavy` | 45.0 | heavy, loop, rain, storm | OGA Rain (loopable) |
| `rain_loop_light` | 27.0 | loop, night, rain | OGA Rain (loopable) |
| `storm_with_siren` | 45.0 | loop, rain, siren, storm, thunder | OGA Storm & Siren |
| `wind_gust_01` | 6.5 | gust, night, outside, storm, wind | OGA Wind |
| `wind_gust_02` | 6.5 | gust, night, outside, storm, wind | OGA Wind |
| `wind_gust_03` | 1.7 | gust, night, outside, storm, wind | OGA Wind |
| `wind_short` | 2.4 | gust, whoosh, wind | OGA Short wind sound |

### bells (13)

| name | s | tags | source |
|---|---:|---|---|
| `bell_impact_heavy_01` | 1.3 | bell, clang, impact, metal | Kenney impact-sounds |
| `bell_impact_heavy_02` | 1.5 | bell, clang, impact, metal | Kenney impact-sounds |
| `bell_impact_heavy_03` | 0.7 | bell, clang, impact, metal | Kenney impact-sounds |
| `bell_toll_deep` | 5.2 | bell, church, horror, midnight, toll | procedural |
| `bell_toll_lowest` | 5.2 | bell, church, climax, horror, toll | procedural |
| `bell_toll_short` | 4.1 | bell, church, toll | procedural |
| `clink_glass` | 0.3 | cheers, clink, cup, glass | procedural |
| `ding_soft` | 0.6 | chime, ding, notification, ui | procedural |
| `doorbell_old` | 3.6 | bell, door, doorbell, ring, visitor | OGA Doorbell ring |
| `kungfu_gong` | 2.3 | fu, gong, hit, kung, martial, stab | procedural |
| `shimmer_sparkle` | 1.3 | magic, reveal, shimmer, sparkle | procedural |
| `toy_jingle_bells` | 4.2 | christmas, jingle, karaoke, melody, music, toy | procedural |
| `toy_jingle_bells_full` | 4.2 | christmas, jingle, melody, music, toy | procedural |

### whooshes (13)

| name | s | tags | source |
|---|---:|---|---|
| `flap_wings` | 0.6 | bird, cloth, flap, wings | procedural |
| `inflate_hiss` | 0.9 | air, hiss, inflate | procedural |
| `riser_2s` | 1.9 | build, riser, tension, transition | procedural |
| `swish_01` | 0.1 | fast, swing, swish, whoosh | OGA Swishes Sound Pack |
| `swish_02` | 0.1 | fast, swing, swish, whoosh | OGA Swishes Sound Pack |
| `swish_03` | 0.1 | fast, swing, swish, whoosh | OGA Swishes Sound Pack |
| `swish_04` | 0.1 | fast, swing, swish, whoosh | OGA Swishes Sound Pack |
| `swish_05` | 0.2 | fast, swing, swish, whoosh | OGA Swishes Sound Pack |
| `swish_06` | 0.2 | fast, swing, swish, whoosh | OGA Swishes Sound Pack |
| `whoosh_air` | 5.2 | air, transition, whoosh | OGA Air whoosh |
| `whoosh_cut` | 0.2 | cut, short, transition, whoosh | procedural |
| `whoosh_low_long` | 1.0 | big, low, transition, whoosh | procedural |
| `whoosh_mid` | 0.6 | swipe, transition, whoosh | procedural |

### foley (38)

| name | s | tags | source |
|---|---:|---|---|
| `book_close` | 0.2 | book, page, paper | Kenney rpg-audio |
| `book_flip_01` | 0.7 | book, page, paper | Kenney rpg-audio |
| `book_flip_02` | 0.4 | book, page, paper | Kenney rpg-audio |
| `book_flip_03` | 0.2 | book, page, paper | Kenney rpg-audio |
| `book_open` | 0.2 | book, page, paper | Kenney rpg-audio |
| `book_place_01` | 0.3 | book, page, paper | Kenney rpg-audio |
| `book_place_02` | 0.3 | book, page, paper | Kenney rpg-audio |
| `book_place_03` | 0.3 | book, page, paper | Kenney rpg-audio |
| `card_slide_01` | 0.5 | card, paper, slide | Kenney casino-audio |
| `card_slide_02` | 0.6 | card, paper, slide | Kenney casino-audio |
| `cards_shuffle` | 3.1 | cards, shuffle | Kenney casino-audio |
| `chain_rattle_01` | 0.5 | chain, horror, metal, rattle | OGA 80 CC0 RPG SFX |
| `chain_rattle_02` | 0.4 | chain, horror, metal, rattle | OGA 80 CC0 RPG SFX |
| `chain_rattle_03` | 0.8 | chain, horror, metal, rattle | OGA 80 CC0 RPG SFX |
| `chain_winch_01` | 2.5 | chain, horror, metal, rattle, winch | OGA Chain winch sounds |
| `chain_winch_02` | 2.6 | chain, horror, metal, rattle, winch | OGA Chain winch sounds |
| `chips_stack_01` | 0.2 | chips, coins, stack | Kenney casino-audio |
| `chips_stack_02` | 0.2 | chips, coins, stack | Kenney casino-audio |
| `chop` | 0.2 | axe, chop, wood | Kenney rpg-audio |
| `cloth_rustle_01` | 0.6 | cloth, clothes, rustle | Kenney rpg-audio |
| `cloth_rustle_02` | 0.4 | cloth, clothes, rustle | Kenney rpg-audio |
| `cloth_rustle_03` | 0.5 | cloth, clothes, rustle | Kenney rpg-audio |
| `coins_handle` | 0.8 | coins, money | Kenney rpg-audio |
| `dice_shake_01` | 1.4 | dice, shake | Kenney casino-audio |
| `dice_throw_01` | 0.6 | dice, roll, throw | Kenney casino-audio |
| `dice_throw_02` | 0.4 | dice, roll, throw | Kenney casino-audio |
| `eating_01` | 0.6 | chew, eat, gore, munch | OGA 80 CC0 creature SFX |
| `eating_02` | 0.3 | chew, eat, gore, munch | OGA 80 CC0 creature SFX |
| `keys_jingle_01` | 0.3 | jingle, keys, lock | OGA 100 CC0 metal and wood SFX |
| `keys_jingle_02` | 0.5 | jingle, keys, lock | OGA 100 CC0 metal and wood SFX |
| `keys_jingle_03` | 0.5 | jingle, keys, lock | OGA 100 CC0 metal and wood SFX |
| `knife_draw_01` | 0.4 | blade, draw, horror, knife | Kenney rpg-audio |
| `knife_draw_02` | 0.4 | blade, draw, horror, knife | Kenney rpg-audio |
| `knife_draw_03` | 0.4 | blade, draw, horror, knife | Kenney rpg-audio |
| `knife_slice_01` | 0.4 | blade, horror, knife, slice | Kenney rpg-audio |
| `knife_slice_02` | 0.5 | blade, horror, knife, slice | Kenney rpg-audio |
| `metal_pot_01` | 1.4 | kitchen, metal, pot | Kenney rpg-audio |
| `metal_pot_02` | 0.9 | kitchen, metal, pot | Kenney rpg-audio |

### ui_pops (103)

| name | s | tags | source |
|---|---:|---|---|
| `blink_ui` | 0.1 | beep, blink, ui | procedural |
| `boing` | 0.6 | boing, bounce, cartoon, spring | procedural |
| `buzz_wrong` | 0.5 | buzz, error, ui, wrong | procedural |
| `camera_shutter` | 0.1 | camera, click, photo, shutter | procedural |
| `chirp_ui` | 0.1 | chirp, ui, up | procedural |
| `hero_horn` | 1.5 | brass, fanfare, hero, horn, triumph, win | procedural |
| `honk_horn` | 0.6 | car, honk, horn | procedural |
| `laser_retro_01` | 0.8 | laser, retro | Kenney digital-audio |
| `laser_retro_02` | 0.8 | laser, retro | Kenney digital-audio |
| `laser_retro_03` | 0.7 | laser, retro | Kenney digital-audio |
| `pep_blip_01` | 0.4 | blip, pep, ui | Kenney digital-audio |
| `pep_blip_02` | 0.4 | blip, pep, ui | Kenney digital-audio |
| `pep_blip_03` | 0.4 | blip, pep, ui | Kenney digital-audio |
| `phaser_down_01` | 0.4 | down, fail, phaser | Kenney digital-audio |
| `phaser_down_02` | 0.3 | down, fail, phaser | Kenney digital-audio |
| `phaser_up_01` | 0.4 | phaser, riser, up | Kenney digital-audio |
| `phaser_up_02` | 0.3 | phaser, riser, up | Kenney digital-audio |
| `plop` | 0.2 | cartoon, drop, plop, pop | procedural |
| `pop_cartoon` | 0.1 | appear, cartoon, pop, ui | procedural |
| `power_up_01` | 1.0 | game, level, power, up | Kenney digital-audio |
| `power_up_02` | 0.4 | game, level, power, up | Kenney digital-audio |
| `power_up_03` | 0.5 | game, level, power, up | Kenney digital-audio |
| `power_up_04` | 0.7 | game, level, power, up | Kenney digital-audio |
| `record_scratch` | 0.4 | cartoon, freeze, record, scratch, stop, vinyl | procedural |
| `retro_blip_01` | 0.1 | blip, game, menu, retro, select, ui | procedural |
| `retro_blip_02` | 0.0 | blip, game, menu, retro, select, ui | procedural |
| `retro_blip_03` | 0.1 | blip, game, menu, retro, select, ui | procedural |
| `retro_coin_01` | 0.2 | coin, collect, game, pickup, retro, ui | procedural |
| `retro_coin_02` | 0.4 | coin, collect, game, pickup, retro, ui | procedural |
| `retro_coin_03` | 0.1 | coin, collect, game, pickup, retro, ui | procedural |
| `retro_hurt_01` | 0.1 | damage, game, hit, hurt, oof, retro | procedural |
| `retro_hurt_02` | 0.1 | damage, game, hit, hurt, oof, retro | procedural |
| `retro_jump_01` | 0.2 | boing, game, jump, retro | procedural |
| `retro_jump_02` | 0.2 | boing, game, jump, retro | procedural |
| `retro_jump_03` | 0.2 | boing, game, jump, retro | procedural |
| `retro_powerup_01` | 0.4 | game, level, powerup, retro, upgrade, win | procedural |
| `retro_powerup_02` | 0.4 | game, level, powerup, retro, upgrade, win | procedural |
| `retro_powerup_03` | 0.3 | game, level, powerup, retro, upgrade, win | procedural |
| `smoke_alarm_chirp` | 0.1 | alarm, battery, beep, chirp, detector, smoke | procedural |
| `space_trash_01` | 1.4 | digital, glitch, noise | Kenney digital-audio |
| `space_trash_02` | 1.4 | digital, glitch, noise | Kenney digital-audio |
| `squeak_toy` | 0.3 | cartoon, squeak, toy | procedural |
| `three_tone_01` | 0.5 | jingle, tone, ui | Kenney digital-audio |
| `three_tone_02` | 0.6 | jingle, tone, ui | Kenney digital-audio |
| `tick_ui` | 0.1 | counter, tick, ui | procedural |
| `tone_high_up_01` | 0.4 | tone, ui, up | Kenney digital-audio |
| `tone_low_down_01` | 0.6 | down, fail, tone | Kenney digital-audio |
| `ui_bong_01` | 0.1 | bong, chime, ui | Kenney interface-sounds |
| `ui_click_01` | 0.1 | click, ui | Kenney interface-sounds |
| `ui_click_02` | 0.0 | click, ui | Kenney interface-sounds |
| `ui_click_03` | 0.0 | click, ui | Kenney interface-sounds |
| `ui_click_soft_01` | 0.1 | click, ui | Kenney ui-audio |
| `ui_click_soft_02` | 0.1 | click, ui | Kenney ui-audio |
| `ui_click_soft_03` | 0.1 | click, ui | Kenney ui-audio |
| `ui_close_01` | 0.1 | close, ui | Kenney interface-sounds |
| `ui_close_02` | 0.3 | close, ui | Kenney interface-sounds |
| `ui_confirm_01` | 0.3 | confirm, success, ui | Kenney interface-sounds |
| `ui_confirm_02` | 0.5 | confirm, success, ui | Kenney interface-sounds |
| `ui_drop_01` | 0.1 | drop, pop, ui | Kenney interface-sounds |
| `ui_drop_02` | 0.2 | drop, pop, ui | Kenney interface-sounds |
| `ui_error_01` | 0.2 | error, ui, wrong | Kenney interface-sounds |
| `ui_error_02` | 0.2 | error, ui, wrong | Kenney interface-sounds |
| `ui_error_03` | 0.4 | error, ui, wrong | Kenney interface-sounds |
| `ui_glass_01` | 0.3 | chime, glass, ui | Kenney interface-sounds |
| `ui_glass_02` | 0.1 | chime, glass, ui | Kenney interface-sounds |
| `ui_glass_03` | 0.1 | chime, glass, ui | Kenney interface-sounds |
| `ui_glitch_01` | 0.0 | digital, glitch, ui | Kenney interface-sounds |
| `ui_glitch_02` | 0.0 | digital, glitch, ui | Kenney interface-sounds |
| `ui_glitch_03` | 0.0 | digital, glitch, ui | Kenney interface-sounds |
| `ui_glitch_04` | 0.0 | digital, glitch, ui | Kenney interface-sounds |
| `ui_maximize_01` | 0.3 | open, pop, ui, up | Kenney interface-sounds |
| `ui_maximize_02` | 0.3 | open, pop, ui, up | Kenney interface-sounds |
| `ui_minimize_01` | 0.3 | close, down, ui | Kenney interface-sounds |
| `ui_minimize_02` | 0.3 | close, down, ui | Kenney interface-sounds |
| `ui_open_01` | 0.1 | open, ui | Kenney interface-sounds |
| `ui_open_02` | 0.3 | open, ui | Kenney interface-sounds |
| `ui_pluck_01` | 0.1 | pluck, pop, ui | Kenney interface-sounds |
| `ui_pluck_02` | 0.2 | pluck, pop, ui | Kenney interface-sounds |
| `ui_question_01` | 0.5 | question, ui | Kenney interface-sounds |
| `ui_question_02` | 0.3 | question, ui | Kenney interface-sounds |
| `ui_rollover_01` | 0.2 | hover, rollover, ui | Kenney ui-audio |
| `ui_rollover_02` | 0.1 | hover, rollover, ui | Kenney ui-audio |
| `ui_rollover_03` | 0.1 | hover, rollover, ui | Kenney ui-audio |
| `ui_scratch_01` | 0.1 | scratch, ui | Kenney interface-sounds |
| `ui_scratch_02` | 0.1 | scratch, ui | Kenney interface-sounds |
| `ui_select_01` | 0.0 | select, ui | Kenney interface-sounds |
| `ui_select_02` | 0.0 | select, ui | Kenney interface-sounds |
| `ui_select_03` | 0.3 | select, ui | Kenney interface-sounds |
| `ui_switch_01` | 0.2 | light, switch, ui | Kenney interface-sounds |
| `ui_switch_02` | 0.2 | light, switch, ui | Kenney interface-sounds |
| `ui_switch_03` | 0.3 | light, switch, ui | Kenney interface-sounds |
| `ui_switch_soft_01` | 0.2 | switch, ui | Kenney ui-audio |
| `ui_switch_soft_02` | 0.0 | switch, ui | Kenney ui-audio |
| `ui_switch_soft_03` | 0.4 | switch, ui | Kenney ui-audio |
| `ui_switch_soft_04` | 0.3 | switch, ui | Kenney ui-audio |
| `ui_switch_soft_05` | 0.2 | switch, ui | Kenney ui-audio |
| `ui_tick_01` | 0.0 | tick, ui | Kenney interface-sounds |
| `ui_tick_02` | 0.0 | tick, ui | Kenney interface-sounds |
| `ui_toggle_01` | 0.1 | toggle, ui | Kenney interface-sounds |
| `ui_toggle_02` | 0.1 | toggle, ui | Kenney interface-sounds |
| `zap_digital_01` | 0.9 | electric, zap | Kenney digital-audio |
| `zap_digital_02` | 1.2 | electric, zap | Kenney digital-audio |
| `zap_laser` | 0.5 | electric, laser, zap | procedural |

### scifi (21)

| name | s | tags | source |
|---|---:|---|---|
| `computer_noise_01` | 5.0 | beep, computer, digital | Kenney sci-fi-sounds |
| `computer_noise_02` | 5.0 | beep, computer, digital | Kenney sci-fi-sounds |
| `computer_noise_03` | 5.0 | beep, computer, digital | Kenney sci-fi-sounds |
| `electric_sparks` | 0.8 | crackle, electric, sizzle, spark, sparks, zap | procedural |
| `electric_sparks_long` | 2.5 | crackle, electric, sizzle, spark, sparks | procedural |
| `engine_circular_01` | 5.0 | engine, motor | Kenney sci-fi-sounds |
| `engine_circular_02` | 5.0 | engine, motor | Kenney sci-fi-sounds |
| `engine_low_hum_01` | 5.0 | drone, engine, hum | Kenney sci-fi-sounds |
| `engine_low_hum_02` | 5.0 | drone, engine, hum | Kenney sci-fi-sounds |
| `force_field_01` | 0.8 | energy, forcefield, hum | Kenney sci-fi-sounds |
| `force_field_02` | 0.8 | energy, forcefield, hum | Kenney sci-fi-sounds |
| `laser_large_01` | 0.7 | blast, laser | Kenney sci-fi-sounds |
| `laser_large_02` | 0.7 | blast, laser | Kenney sci-fi-sounds |
| `laser_small_01` | 0.2 | laser | Kenney sci-fi-sounds |
| `laser_small_02` | 0.2 | laser | Kenney sci-fi-sounds |
| `power_down` | 1.4 | blackout, down, hum, outage, power, powerdown | procedural |
| `retro_laser_01` | 0.2 | game, laser, retro, shoot, zap | procedural |
| `retro_laser_02` | 0.2 | game, laser, retro, shoot, zap | procedural |
| `retro_laser_03` | 0.1 | game, laser, retro, shoot, zap | procedural |
| `thruster_fire_01` | 5.0 | fire, rocket, thruster | Kenney sci-fi-sounds |
| `thruster_fire_02` | 5.0 | fire, rocket, thruster | Kenney sci-fi-sounds |
