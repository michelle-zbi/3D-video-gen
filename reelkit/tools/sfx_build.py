#!/usr/bin/env python3
"""Build the shared SFX library in assets/sfx/ (see assets/sfx/README.md).

    python3 reelkit/tools/sfx_build.py fetch SRC_DIR     # download + extract the external CC0 packs into SRC_DIR
    python3 reelkit/tools/sfx_build.py build SRC_DIR     # convert the picked files + export procedural ones, write catalog/README/preview
    python3 reelkit/tools/sfx_build.py procedural        # only the procedural sounds (no downloads) + catalog/README/preview

reelkit/tools/fetch_sfx.sh runs fetch + build in a temp dir and deletes the archives afterwards.
Every output file: 48 kHz, stereo, 16-bit wav, silence trimmed, peak normalised to -1 dBFS.
Needs ffmpeg (decoding ogg/mp3/flac) and numpy. Only CC0 sources are listed here; check the licence before adding one.
"""
import fnmatch, html, http.cookiejar, json, os, re, shutil, subprocess, sys, tarfile, urllib.parse, urllib.request, zipfile
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'reelkit', 'audio'))
import sfxgen  # noqa: E402

OUT = os.path.join(ROOT, 'assets', 'sfx')
SR = 48000
PEAK_DB = -1.0
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
CC0 = 'CC0 1.0'
CATEGORIES = ['horror', 'voices_nonverbal', 'impacts', 'doors', 'footsteps', 'ambience', 'weather', 'bells', 'whooshes', 'foley',
              'ui_pops', 'scifi']

# ------------------------------------------------------------------ sources (all CC0, licence checked 2026-11-23)
KENNEY = ['impact-sounds', 'interface-sounds', 'rpg-audio', 'sci-fi-sounds', 'digital-audio', 'ui-audio', 'casino-audio']
OGA = {  # slug: (author, title, [file urls]) ; page = https://opengameart.org/content/<slug>, licence field = "CC0" only
    'tree-creaking': ('AntumDeluge', 'Tree Creaking', ['tree_creak.flac']),
    'door-open-door-close-set': ('qubodup', 'Door Open, Door Close Set', ['qubodup-DoorSet.7z']),
    'door-open-door-close': ('Iwan Gabovitch', 'Door open, door close', ['door.7z']),
    '100-cc0-metal-and-wood-sfx': ('rubberduck', '100 CC0 metal and wood SFX', ['100-CC0-wood-metal-SFX.zip']),
    '75-cc0-breaking-falling-hit-sfx': ('rubberduck', '75 CC0 breaking / falling / hit sfx', ['sfx_breaking_and_falling.zip']),
    'glass-break': ('Till Behrend', 'Glass Break', ['glass_breaking.wav']),
    'fantozzis-footsteps-grasssand-stone': ('Fantozzi', "Fantozzi's Footsteps (Grass/Sand & Stone)", ['Fantozzi-footsteps.7z']),
    '42-snow-and-gravel-footsteps': ('Corsica_S (extracted by Iwan Gabovitch)', '42 Snow and Gravel Footsteps', ['corsica_s-walking_in_snow.7z']),
    'heartbeat-sounds': ('bart', 'Heartbeat sounds', ['heartbeat_slow_0.wav', 'heartbeat_fast_0.wav', 'heartbeat_slow_reverb.wav', 'heartbeat_fast_reverb.wav']),
    'heartbeat-single-sound': ('Independent.nu', 'Heartbeat (single sound)', ['heartbeat.mp3_.flac']),
    'wind': ('IgnasD', 'Wind', ['wind.zip']),
    'short-wind-sound': ('remaxim', 'Short wind sound', ['short%20wind%20sound.wav']),
    'loopable-dungeon-ambience': ('JaggedStone', 'Loopable Dungeon Ambience', ['dungeon_ambient_1_0.ogg']),
    'storm-siren': ('TinyWorlds', 'Storm & Siren', ['storm_3_siren.ogg']),
    'rain-long-thunder': ('WuxiaScrub', 'Rain + Long Thunder', ['rain-thunder.ogg']),
    'rain-loopable': ('Ylmir', 'Rain (loopable)', ['Rain%20OGG.zip']),
    'ghost-monster-voice-moaning-growling': ('qubodup', 'Ghost Monster Voice Moaning & Growling', ['qubodup-GhostMoans.zip']),
    'ghost-breath': ('qubodup', 'Ghost breath', ['ghostbreath.flac']),
    'horror-scream1': ('Vinrax', 'Horror scream1', ['scream_horror1_0.mp3']),
    'horror-sfx': ('TinyWorlds', 'Horror SFX', ['horror_sfx.zip']),
    '80-cc0-creature-sfx': ('rubberduck', '80 CC0 creature SFX', ['80-CC0-creature-SFX_0.zip']),
    'chain-winch-sounds': ('bart', 'Chain winch sounds', ['winch.zip']),
    '80-cc0-rpg-sfx': ('rubberduck', '80 CC0 RPG SFX', ['80-CC0-RPG-SFX_0.zip']),
    'ambient-horror': ('techiew', 'Ambient horror', ['ambient_horror.wav']),
    '4-atmospheric-ghostly-loops': ('Independent.nu', '4 Atmospheric ghostly loops', ['independent_nu_ljudbank-atmosphere_moody.7z']),
    'scary-high-pitched-ghost': ('Fupi', 'Scary High-pitched Ghost', ['scaryhighpitchedghost.wav']),
    'ghostly-humming': ('Nocturnal_Vanguard', 'Ghostly Humming', ['ghostly_humming.ogg']),
    'evil-laugh': ('AntumDeluge', 'Evil Laugh', ['laugh-evil-1_0.ogg']),
    'witch-cackle': ('AntumDeluge', 'Witch Cackle', ['witch_cackle-1_0.ogg']),
    'evil-laughter': ('qubodup', 'Evil laughter', ['qubodupevillaughter.flac']),
    'group-giggling': ('Nocturnal_Vanguard', 'Group giggling', ['group_giggling.ogg']),
    'crow-caw': ('zeroisnotnull', 'Crow caw', ['crow_caw.wav']),
    'crows-singing': ('IgnasD', 'Crows singing', ['Crows.ogg']),
    'ticking-clock': ('bart', 'Ticking clock.', ['ticking_clock.wav']),
    'horror-breathing': ('primbal', 'horror breathing', ['horrorbreathing.zip']),
    'breathing-tired': ('mikeask', 'Breathing Tired', ['breathing%20tired.wav']),
    'dripping-water-loop': ('Independent.nu', 'Dripping water loop', ['atmosbasement.mp3_.flac']),
    'fire-crackling': ('AntumDeluge', 'Fire Crackling', ['fire-1.wav']),
    'muffled-distant-explosion': ('NenadSimic', 'Muffled Distant Explosion', ['NenadSimic%20-%20Muffled%20Distant%20Explosion.wav']),
    'air-whoosh': ('pyranostudios', 'Air whoosh', ['whoosh2_0.wav']),
    'swishes-sound-pack': ('artisticdude', 'Swishes Sound Pack', ['swishes.zip']),
    'doorbell-ring': ('Dub', 'Doorbell ring', ['doorbell-old-tring.ogg']),
    'cave-in': ('StarNinjas', 'Cave In', ['cave_in_-_starninjas_0.ogg']),
    'weird-chanting-sound': ('primbal', 'weird chanting sound', ['wierdcreepyeffect.wav']),
    'monster-snarls': ('Darsycho', 'Monster snarls', ['monster-snarls_0.ogg', 'monster-snarls-2_0.ogg', 'monsters-snarls-3_0.ogg', 'monster-snarl-attack.ogg', 'monster-snarl-5.ogg']),
    'silent-beast-growls4': ('pauliuw', 'Silent beast growls(4)', ['silent_beast_growl.mp3', 'silent_beast_growl_1.mp3', 'silent_beast_growl_2.mp3', 'silent_beast_growl_3.mp3']),
    'jumpscare-sound': ('Orcblood Finegold', 'Jumpscare sound', ['jumpscare.wav']),
    'crickets-ambient-noise-loopable': ('Wolfgang_', 'Crickets Ambient Noise - loopable', ['crickets_1.mp3']),
    'tree-chop-fall-thud': ('kheetor', 'tree chop fall thud', ['chop-tree-fall.ogg']),
    '25-cc0-bang-firework-sfx': ('rubberduck', '25 CC0 bang / firework SFX', ['25-CC0-bang-sfx.zip']),
    'sirens-and-alarm-noise': ('aquinn', 'Sirens and Alarm Noise', ['siren_0.mp3']),
    'i-see-you-voice': ('Vinrax', '"I see you" Voice', ['i_see_you_voice_0.mp3']),
}


def source_info(key):
    kind, slug = key.split('/', 1)
    if kind == 'kenney':
        return dict(url=f'https://kenney.nl/assets/{slug}', license=CC0, credit='Kenney (kenney.nl), CC0 - no attribution required',
                    pack=f'Kenney {slug}')
    a, title, _ = OGA[slug]
    return dict(url=f'https://opengameart.org/content/{slug}', license=CC0, credit=f'{a} (OpenGameArt "{title}"), CC0 - no attribution required',
                pack=f'OGA {title}')


# ------------------------------------------------------------------ picks
# (source key, glob on the path inside the source, category, name template, tags, options)
#   name template: {i} = 1-based index among the matches (2 digits), {stem} = cleaned file stem
#   options: n = keep first n matches (sorted), pick = list of 0-based indices, max = cap seconds (fade out), start = skip seconds
R = []
def r(key, pat, cat, name, tags, **o): R.append((key, pat, cat, name, tags, o))

# Kenney impact-sounds
K = 'kenney/impact-sounds'
for surf in ['carpet', 'concrete', 'grass', 'snow', 'wood']:
    r(K, f'*footstep_{surf}_00*.ogg', 'footsteps', f'footstep_{surf}_{{i}}', ['footstep', 'step', surf, 'kenney'], n=4)
for pat, name, tags in [
        ('impactBell_heavy', 'bell_impact_heavy', ['bell', 'metal', 'clang', 'impact']),
        ('impactGlass_heavy', 'glass_impact_heavy', ['glass', 'impact', 'hit']), ('impactGlass_light', 'glass_impact_light', ['glass', 'impact', 'tap']),
        ('impactMetal_heavy', 'metal_impact_heavy', ['metal', 'impact', 'clang']), ('impactMetal_light', 'metal_impact_light', ['metal', 'impact']),
        ('impactMining', 'pickaxe_hit', ['metal', 'stone', 'impact', 'mining']), ('impactPlank_medium', 'plank_hit', ['wood', 'plank', 'impact']),
        ('impactPlate_heavy', 'plate_impact_heavy', ['plate', 'ceramic', 'impact']), ('impactPunch_heavy', 'punch_heavy', ['punch', 'hit', 'body', 'fight']),
        ('impactPunch_medium', 'punch_medium', ['punch', 'hit', 'body', 'fight']), ('impactSoft_heavy', 'soft_impact_heavy', ['soft', 'thud', 'body', 'fall']),
        ('impactSoft_medium', 'soft_impact_medium', ['soft', 'thud', 'impact']), ('impactTin_medium', 'tin_can_hit', ['tin', 'can', 'metal', 'impact']),
        ('impactWood_heavy', 'wood_impact_heavy', ['wood', 'impact', 'thud', 'knock']), ('impactWood_light', 'wood_impact_light', ['wood', 'impact', 'knock']),
        ('impactGeneric_light', 'generic_impact_light', ['impact', 'tap'])]:
    r(K, f'*{pat}_00*.ogg', 'bells' if 'Bell' in pat else 'impacts', name + '_{i}', tags + ['kenney'], n=3)

K = 'kenney/rpg-audio'
r(K, '*creak*.ogg', 'doors', 'creak_door_short_{i}', ['creak', 'door', 'wood', 'horror', 'kenney'])
r(K, '*doorOpen_*.ogg', 'doors', 'door_open_rpg_{i}', ['door', 'open', 'wood', 'kenney'])
r(K, '*doorClose_*.ogg', 'doors', 'door_close_rpg_{i}', ['door', 'close', 'wood', 'kenney'])
r(K, '*footstep0*.ogg', 'footsteps', 'footstep_rpg_{i}', ['footstep', 'step', 'wood', 'kenney'], n=4)
r(K, '*book*.ogg', 'foley', '{stem}', ['book', 'paper', 'page', 'kenney'])
r(K, '*cloth[0-9]*.ogg', 'foley', 'cloth_rustle_{i}', ['cloth', 'rustle', 'clothes', 'kenney'], n=3)
r(K, '*drawKnife*.ogg', 'foley', 'knife_draw_{i}', ['knife', 'blade', 'draw', 'horror', 'kenney'])
r(K, '*knifeSlice*.ogg', 'foley', 'knife_slice_{i}', ['knife', 'slice', 'blade', 'horror', 'kenney'])
r(K, '*chop*.ogg', 'foley', 'chop', ['chop', 'axe', 'wood', 'kenney'])
r(K, '*metalLatch*.ogg', 'doors', 'metal_latch', ['latch', 'lock', 'metal', 'kenney'])
r(K, '*metalClick*.ogg', 'doors', 'metal_click', ['click', 'lock', 'metal', 'kenney'])
r(K, '*metalPot*.ogg', 'foley', 'metal_pot_{i}', ['pot', 'metal', 'kitchen', 'kenney'], n=2)
r(K, '*handleCoins.ogg', 'foley', 'coins_handle', ['coins', 'money', 'kenney'])

K = 'kenney/interface-sounds'
for p, n, tags, k in [('click', 'ui_click', ['click', 'ui'], 3), ('confirmation', 'ui_confirm', ['confirm', 'success', 'ui'], 2),
                      ('drop', 'ui_drop', ['drop', 'pop', 'ui'], 2), ('error', 'ui_error', ['error', 'wrong', 'ui'], 3),
                      ('glass', 'ui_glass', ['glass', 'chime', 'ui'], 3), ('glitch', 'ui_glitch', ['glitch', 'digital', 'ui'], 4),
                      ('maximize', 'ui_maximize', ['open', 'pop', 'up', 'ui'], 2), ('minimize', 'ui_minimize', ['close', 'down', 'ui'], 2),
                      ('open', 'ui_open', ['open', 'ui'], 2), ('close', 'ui_close', ['close', 'ui'], 2), ('pluck', 'ui_pluck', ['pluck', 'pop', 'ui'], 2),
                      ('question', 'ui_question', ['question', 'ui'], 2), ('scratch', 'ui_scratch', ['scratch', 'ui'], 2),
                      ('select', 'ui_select', ['select', 'ui'], 3), ('switch', 'ui_switch', ['switch', 'light', 'ui'], 3),
                      ('tick', 'ui_tick', ['tick', 'ui'], 2), ('toggle', 'ui_toggle', ['toggle', 'ui'], 2), ('bong', 'ui_bong', ['bong', 'chime', 'ui'], 1)]:
    r(K, f'*/{p}_0*.ogg', 'ui_pops', n + '_{i}', tags + ['kenney'], n=k)
K = 'kenney/ui-audio'
r(K, '*/click[0-9].ogg', 'ui_pops', 'ui_click_soft_{i}', ['click', 'ui', 'kenney'], n=3)
r(K, '*/rollover*.ogg', 'ui_pops', 'ui_rollover_{i}', ['rollover', 'hover', 'ui', 'kenney'], n=3)
r(K, '*/switch*.ogg', 'ui_pops', 'ui_switch_soft_{i}', ['switch', 'ui', 'kenney'], pick=[0, 5, 10, 15, 20])
K = 'kenney/digital-audio'
for p, n, tags, k in [('powerUp', 'power_up', ['power', 'up', 'level', 'game'], 4), ('phaserUp', 'phaser_up', ['phaser', 'up', 'riser'], 2),
                      ('phaserDown', 'phaser_down', ['phaser', 'down', 'fail'], 2), ('laser', 'laser_retro', ['laser', 'retro'], 3),
                      ('zap', 'zap_digital', ['zap', 'electric'], 2), ('pepSound', 'pep_blip', ['blip', 'pep', 'ui'], 3),
                      ('highUp', 'tone_high_up', ['tone', 'up', 'ui'], 1), ('lowDown', 'tone_low_down', ['tone', 'down', 'fail'], 1),
                      ('threeTone', 'three_tone', ['tone', 'jingle', 'ui'], 2), ('spaceTrash', 'space_trash', ['digital', 'noise', 'glitch'], 2)]:
    r(K, f'*/{p}[0-9]*.ogg' if p not in ('highUp', 'lowDown') else f'*/{p}.ogg', 'ui_pops', n + '_{i}', tags + ['kenney'], n=k)
K = 'kenney/sci-fi-sounds'
for p, n, cat, tags, k in [('computerNoise', 'computer_noise', 'scifi', ['computer', 'beep', 'digital'], 3),
                           ('doorOpen', 'door_scifi_open', 'doors', ['door', 'open', 'scifi', 'hiss'], 2),
                           ('doorClose', 'door_scifi_close', 'doors', ['door', 'close', 'scifi'], 2),
                           ('explosionCrunch', 'explosion_crunch', 'impacts', ['explosion', 'boom', 'crunch'], 3),
                           ('lowFrequency_explosion', 'explosion_low', 'impacts', ['explosion', 'boom', 'sub'], 2),
                           ('forceField', 'force_field', 'scifi', ['forcefield', 'energy', 'hum'], 2),
                           ('impactMetal', 'metal_impact_scifi', 'impacts', ['metal', 'impact', 'clang'], 2),
                           ('laserLarge', 'laser_large', 'scifi', ['laser', 'blast'], 2), ('laserSmall', 'laser_small', 'scifi', ['laser'], 2),
                           ('slime', 'slime_squelch', 'horror', ['slime', 'squelch', 'gore', 'wet'], 2),
                           ('spaceEngineLow', 'engine_low_hum', 'scifi', ['engine', 'hum', 'drone'], 2),
                           ('engineCircular', 'engine_circular', 'scifi', ['engine', 'motor'], 2),
                           ('thrusterFire', 'thruster_fire', 'scifi', ['thruster', 'fire', 'rocket'], 2)]:
    r(K, f'*/{p}_00*.ogg', cat, n + '_{i}', tags + ['kenney'], n=k)
K = 'kenney/casino-audio'
r(K, '*/dice-throw-*.ogg', 'foley', 'dice_throw_{i}', ['dice', 'throw', 'roll', 'kenney'], n=2)
r(K, '*/dice-shake-*.ogg', 'foley', 'dice_shake_{i}', ['dice', 'shake', 'kenney'], n=1)
r(K, '*/card-shuffle.ogg', 'foley', 'cards_shuffle', ['cards', 'shuffle', 'kenney'])
r(K, '*/card-slide-*.ogg', 'foley', 'card_slide_{i}', ['card', 'slide', 'paper', 'kenney'], n=2)
r(K, '*/chips-stack-*.ogg', 'foley', 'chips_stack_{i}', ['chips', 'stack', 'coins', 'kenney'], n=2)

# OpenGameArt (CC0)
O = 'oga/'
r(O + 'tree-creaking', '*tree_creak.flac', 'doors', 'creak_tree_long', ['creak', 'wood', 'tree', 'door', 'horror', 'long'])
r(O + 'door-open-door-close-set', '*/flac/*DoorOpen0*.flac', 'doors', 'door_open_{i}', ['door', 'open', 'wood', 'house'], n=5)
r(O + 'door-open-door-close-set', '*/flac/*DoorClose*.flac', 'doors', 'door_close_{i}', ['door', 'close', 'wood', 'house'], n=5)
r(O + 'door-open-door-close', '*door-0*.flac', 'doors', 'door_handle_{i}', ['door', 'handle', 'open', 'close'], n=5)
P = O + '100-cc0-metal-and-wood-sfx'
r(P, '*wood_slam_*.ogg', 'doors', 'door_slam_wood_{i}', ['door', 'slam', 'wood', 'impact', 'horror'])
r(P, '*wood_squeak_*.ogg', 'doors', 'creak_wood_squeak_{i}', ['creak', 'squeak', 'wood', 'floorboard', 'horror'])
r(P, '*door_open_01.ogg', 'doors', 'door_open_wood_old', ['door', 'open', 'creak', 'wood'])
r(P, '*lock_open_01.ogg', 'doors', 'lock_open', ['lock', 'unlock', 'key', 'door'])
r(P, '*metal_slam_*.ogg', 'doors', 'metal_door_slam', ['door', 'slam', 'metal', 'gate', 'horror'])
r(P, '*metal_close_*.ogg', 'doors', 'metal_door_close', ['door', 'close', 'metal', 'gate'])
r(P, '*metal_open_*.ogg', 'doors', 'metal_door_open', ['door', 'open', 'metal', 'gate'])
r(P, '*wood_cracking_*.ogg', 'impacts', 'wood_cracking_{i}', ['wood', 'crack', 'break', 'splinter', 'horror'])
r(P, '*wood_breaking_*.ogg', 'impacts', 'wood_breaking_{i}', ['wood', 'break', 'smash'])
r(P, '*hammer_0*.ogg', 'impacts', 'hammer_{i}', ['hammer', 'nail', 'hit'], n=3)
r(P, '*wood_hit_0*.ogg', 'impacts', 'wood_hit_{i}', ['wood', 'hit', 'knock'], n=3)
r(P, '*metal_hit_0*.ogg', 'impacts', 'metal_hit_{i}', ['metal', 'hit', 'clang'], n=3)
r(P, '*wood_falling_0*.ogg', 'impacts', 'wood_falling_{i}', ['wood', 'fall', 'clatter'], n=2)
r(P, '*metal_sheet_0*.ogg', 'impacts', 'metal_sheet_{i}', ['metal', 'sheet', 'wobble', 'thunder'], n=2)
r(P, '*keys_0*.ogg', 'foley', 'keys_jingle_{i}', ['keys', 'jingle', 'lock'], n=3)
P = O + '75-cc0-breaking-falling-hit-sfx'
r(P, '*glass_breaking_*.ogg', 'impacts', 'glass_break_{i}', ['glass', 'break', 'shatter', 'window', 'horror'], n=4)
r(P, '*glass_falling_*.ogg', 'impacts', 'glass_falling_{i}', ['glass', 'fall', 'shards'], n=2)
r(P, '*rock_falling_*.ogg', 'impacts', 'rocks_falling_{i}', ['rock', 'stone', 'fall', 'debris'], n=3)
r(P, '*rock_breaking_*.ogg', 'impacts', 'rock_breaking_{i}', ['rock', 'stone', 'break'], n=2)
r(P, '*bfh1_wood_breaking_*.ogg', 'impacts', 'wood_smash_{i}', ['wood', 'break', 'smash', 'crate'], n=3)
r(P, '*bfh1_breaking_*.ogg', 'impacts', 'break_generic_{i}', ['break', 'smash', 'crash'], n=3)
r(P, '*bfh1_falling_*.ogg', 'impacts', 'object_falling_{i}', ['fall', 'drop', 'clatter'], n=3)
r(P, '*bfh1_hit_*.ogg', 'impacts', 'hit_generic_{i}', ['hit', 'impact', 'thud'], n=4)
r(O + 'glass-break', '*.wav', 'impacts', 'glass_break_window', ['glass', 'break', 'shatter', 'window', 'horror'])
P = O + 'fantozzis-footsteps-grasssand-stone'
r(P, '*/flac/*Stone*.flac', 'footsteps', 'footstep_stone_{i}', ['footstep', 'step', 'stone', 'hard'], n=4)
r(P, '*/flac/*Sand*.flac', 'footsteps', 'footstep_sand_{i}', ['footstep', 'step', 'sand', 'grass', 'outside'], n=4)
r(O + '42-snow-and-gravel-footsteps', '*gravel_0*.flac', 'footsteps', 'footstep_gravel_{i}', ['footstep', 'step', 'gravel', 'snow', 'outside'], n=4)
r(O + 'heartbeat-sounds', '*.wav', 'horror', '', ['heartbeat', 'heart', 'tension', 'horror'],
  names=['heartbeat_fast', 'heartbeat_fast_reverb', 'heartbeat_slow', 'heartbeat_slow_reverb'])
r(O + 'heartbeat-single-sound', '*.flac', 'horror', 'heartbeat_deep', ['heartbeat', 'heart', 'tension', 'horror'])
r(O + 'wind', '*.ogg', 'weather', 'wind_gust_{i}', ['wind', 'gust', 'outside', 'night', 'storm'])
r(O + 'short-wind-sound', '*.wav', 'weather', 'wind_short', ['wind', 'gust', 'whoosh'])
r(O + 'loopable-dungeon-ambience', '*.ogg', 'ambience', 'dungeon_ambience', ['dungeon', 'cave', 'basement', 'drip', 'horror', 'loop'], max=45)
r(O + 'storm-siren', '*.ogg', 'weather', 'storm_with_siren', ['storm', 'thunder', 'rain', 'siren', 'loop'], max=45)
r(O + 'rain-long-thunder', '*.ogg', 'weather', 'rain_long_thunder', ['rain', 'thunder', 'storm', 'night', 'horror'])
r(O + 'rain-loopable', '*/1.ogg', 'weather', 'rain_loop_light', ['rain', 'loop', 'night'])
r(O + 'rain-loopable', '*/3.ogg', 'weather', 'rain_loop_heavy', ['rain', 'loop', 'storm', 'heavy'])
r(O + 'ghost-monster-voice-moaning-growling', '*/wav/*.wav', 'horror', 'ghost_moan_{i}', ['ghost', 'moan', 'monster', 'growl', 'voice', 'horror'])
r(O + 'ghost-breath', '*.flac', 'horror', 'ghost_breath', ['ghost', 'breath', 'breathing', 'whisper', 'horror'])
r(O + 'horror-scream1', '*.mp3', 'voices_nonverbal', 'scream_horror', ['scream', 'horror', 'woman', 'voice'])
r(O + 'horror-sfx', '*horror_effect*.wav', 'horror', 'horror_atmos_{i}', ['atmosphere', 'drone', 'stinger', 'horror'])
P = O + '80-cc0-creature-sfx'
r(P, '*scream_0*.ogg', 'voices_nonverbal', 'creature_scream_{i}', ['scream', 'creature', 'monster', 'horror'])
r(P, '*howl.ogg', 'voices_nonverbal', 'creature_howl', ['howl', 'wolf', 'creature', 'horror'])
r(P, '*breath.ogg', 'voices_nonverbal', 'creature_breath', ['breath', 'breathing', 'creature', 'horror'])
r(P, '*monster_0*.ogg', 'horror', 'monster_voice_{i}', ['monster', 'growl', 'creature', 'horror'], n=4)
r(P, '*roar_0*.ogg', 'horror', 'monster_roar_{i}', ['roar', 'monster', 'creature', 'horror'])
r(P, '*weird_0*.ogg', 'horror', 'creature_weird_{i}', ['weird', 'creature', 'horror'], n=3)
r(P, '*grunt_0*.ogg', 'voices_nonverbal', 'grunt_{i}', ['grunt', 'effort', 'voice'], n=2)
r(P, '*hurt_0*.ogg', 'voices_nonverbal', 'hurt_{i}', ['hurt', 'pain', 'ouch', 'voice'], n=2)
r(P, '*cough_0*.ogg', 'voices_nonverbal', 'cough_{i}', ['cough', 'voice'], n=2)
r(P, '*snore.ogg', 'voices_nonverbal', 'snore', ['snore', 'sleep', 'voice'])
r(P, '*ooh.ogg', 'voices_nonverbal', 'ooh', ['ooh', 'voice', 'surprise'])
r(P, '*eat_0*.ogg', 'foley', 'eating_{i}', ['eat', 'chew', 'munch', 'gore'], n=2)
r(O + 'chain-winch-sounds', '*Marker #[89].wav', 'foley', 'chain_winch_{i}', ['chain', 'winch', 'metal', 'rattle', 'horror'])
P = O + '80-cc0-rpg-sfx'
r(P, '*chain_0*.ogg', 'foley', 'chain_rattle_{i}', ['chain', 'rattle', 'metal', 'horror'])
r(P, '*lock_0*.ogg', 'doors', 'lock_rattle_{i}', ['lock', 'key', 'door', 'rattle'])
r(P, '*creature_die_01.ogg', 'horror', 'creature_die', ['monster', 'die', 'death', 'creature'])
r(P, '*creature_roar_0*.ogg', 'horror', 'beast_roar_{i}', ['roar', 'monster', 'creature', 'horror'], n=2)
r(P, '*stones_0*.ogg', 'impacts', 'stones_{i}', ['stone', 'rock', 'rubble'], n=2)
r(O + 'ambient-horror', '*.wav', 'ambience', 'horror_ambience', ['ambience', 'drone', 'horror', 'loop', 'dread'])
r(O + '4-atmospheric-ghostly-loops', '*.flac', 'ambience', 'ghostly_loop_{i}', ['ghost', 'eerie', 'ambience', 'loop', 'horror'])
r(O + 'scary-high-pitched-ghost', '*.wav', 'horror', 'ghost_wail_high', ['ghost', 'wail', 'high', 'scream', 'horror'])
r(O + 'ghostly-humming', '*.ogg', 'voices_nonverbal', 'ghostly_humming', ['humming', 'ghost', 'girl', 'lullaby', 'horror'], max=40)
r(O + 'evil-laugh', '*.ogg', 'voices_nonverbal', 'evil_laugh_short', ['laugh', 'evil', 'villain', 'horror'])
r(O + 'witch-cackle', '*.ogg', 'voices_nonverbal', 'witch_cackle', ['laugh', 'cackle', 'witch', 'horror'])
r(O + 'evil-laughter', '*.flac', 'voices_nonverbal', 'evil_laugh_long', ['laugh', 'evil', 'villain', 'horror'])
r(O + 'group-giggling', '*.ogg', 'voices_nonverbal', 'children_giggling', ['giggle', 'laugh', 'children', 'kids', 'creepy', 'horror'])
r(O + 'crow-caw', '*.wav', 'ambience', 'crow_caw', ['crow', 'bird', 'caw', 'graveyard', 'horror'])
r(O + 'crows-singing', '*.ogg', 'ambience', 'crows_flock', ['crow', 'bird', 'caw', 'graveyard', 'horror'])
r(O + 'ticking-clock', '*ticking_clock.wav', 'ambience', 'clock_ticking_real', ['clock', 'tick', 'tension', 'bedroom'])
r(O + 'horror-breathing', '*.wav', 'voices_nonverbal', 'breathing_horror', ['breath', 'breathing', 'scared', 'horror'])
r(O + 'breathing-tired', '*.wav', 'voices_nonverbal', 'breathing_tired', ['breath', 'breathing', 'panting', 'tired'])
r(O + 'dripping-water-loop', '*.flac', 'ambience', 'basement_drips', ['drip', 'water', 'basement', 'cave', 'horror', 'loop'])
r(O + 'fire-crackling', '*.wav', 'ambience', 'fire_crackling', ['fire', 'crackle', 'fireplace', 'campfire'])
r(O + 'muffled-distant-explosion', '*.wav', 'impacts', 'explosion_distant_muffled', ['explosion', 'boom', 'distant', 'muffled', 'rumble'])
r(O + 'air-whoosh', '*.wav', 'whooshes', 'whoosh_air', ['whoosh', 'air', 'transition'])
r(O + 'swishes-sound-pack', 'x/swishes/swish-*.wav', 'whooshes', 'swish_{i}', ['swish', 'whoosh', 'swing', 'fast'], pick=[0, 3, 6, 8, 10, 12])
r(O + 'doorbell-ring', '*.ogg', 'bells', 'doorbell_old', ['doorbell', 'bell', 'ring', 'door', 'visitor'])
r(O + 'cave-in', '*.ogg', 'impacts', 'cave_in_rumble', ['rumble', 'collapse', 'rocks', 'earthquake'])
r(O + 'weird-chanting-sound', '*.wav', 'horror', 'chanting_creepy', ['chant', 'cult', 'voices', 'eerie', 'horror'])
r(O + 'monster-snarls', '*.ogg', 'horror', 'monster_snarl_{i}', ['snarl', 'growl', 'monster', 'beast', 'horror'], max=20)
r(O + 'silent-beast-growls4', '*.mp3', 'horror', 'beast_growl_low_{i}', ['growl', 'beast', 'low', 'monster', 'horror'])
r(O + 'jumpscare-sound', '*.wav', 'horror', 'jumpscare_hit', ['jumpscare', 'scare', 'sting', 'stinger', 'horror'])
r(O + 'crickets-ambient-noise-loopable', '*.mp3', 'ambience', 'crickets_night', ['crickets', 'night', 'outside', 'loop', 'summer'])
r(O + 'tree-chop-fall-thud', '*.ogg', 'impacts', 'tree_fall_thud', ['tree', 'fall', 'thud', 'chop', 'wood'])
P = O + '25-cc0-bang-firework-sfx'
r(P, '*cannon_0*.ogg', 'impacts', 'cannon_boom_{i}', ['cannon', 'boom', 'explosion'], n=2)
r(P, '*bang_0*.ogg', 'impacts', 'bang_{i}', ['bang', 'gunshot', 'pop', 'explosion'], n=3)
r(P, '*shot_0*.ogg', 'impacts', 'gunshot_{i}', ['gunshot', 'shot', 'bang'], n=2)
r(P, '*fw_0*.ogg', 'impacts', 'firework_{i}', ['firework', 'pop', 'celebration'], n=2)
r(O + 'sirens-and-alarm-noise', '*.mp3', 'ambience', 'siren_alarm', ['siren', 'alarm', 'emergency'], max=20)
r(O + 'i-see-you-voice', '*.mp3', 'horror', 'voice_i_see_you', ['voice', 'whisper', 'i see you', 'creepy', 'horror'])


# ------------------------------------------------------------------ fetch
def _opener():
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    op.addheaders = [('User-Agent', UA)]
    return op


def _extract(path, dest):
    os.makedirs(dest, exist_ok=True)
    if path.endswith('.zip'):
        with zipfile.ZipFile(path) as z:
            for n in z.namelist():
                if '__MACOSX' in n or n.endswith('/'):
                    continue
                if n.lower().endswith(('.ogg', '.wav', '.mp3', '.flac', '.txt', '.pdf')):
                    z.extract(n, dest)
    elif path.endswith('.7z'):  # macOS bsdtar (libarchive) reads 7z
        subprocess.run(['tar', '-xf', path, '-C', dest], check=True)
    os.remove(path)


def fetch(src):
    op = _opener()
    for p in KENNEY:
        d = os.path.join(src, 'kenney', p)
        if os.path.isdir(d):
            continue
        page = f'https://kenney.nl/assets/{p}'
        s = op.open(page, timeout=60).read().decode('utf8', 'replace')
        if 'CC0' not in s:
            raise SystemExit(f'{page}: no CC0 on the page, stopping')
        hexid = ('assets/' + p).encode().hex()
        req = urllib.request.Request(f'https://kenney.nl/download-link/{hexid}', headers={'Referer': page})
        url = json.loads(op.open(req, timeout=60).read())['url']
        z = os.path.join(src, f'kenney_{p}.zip'); open(z, 'wb').write(op.open(url, timeout=300).read())
        _extract(z, d)
        lic = [os.path.join(a, f) for a, _, fs in os.walk(d) for f in fs if f.lower().startswith('license')]
        if not lic or 'CC0' not in open(lic[0], errors='replace').read():
            raise SystemExit(f'{p}: License.txt missing or not CC0')
        print('kenney', p)
    for slug, (_, _, files) in OGA.items():
        d = os.path.join(src, 'oga', slug)
        if os.path.isdir(d):
            continue
        os.makedirs(d)
        for f in files:
            fn = os.path.join(d, urllib.parse.unquote(f))
            open(fn, 'wb').write(op.open('https://opengameart.org/sites/default/files/' + f, timeout=300).read())
            if fn.endswith(('.zip', '.7z')):
                _extract(fn, os.path.join(d, 'x'))
        print('oga', slug)


# ------------------------------------------------------------------ audio
def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype='<f4').reshape(-1, 2).astype(np.float64)


def finish(x, max_s=None, start_s=0.):
    """Trim silence, cap length (with fade), normalise to PEAK_DB. x: (n,2)."""
    if start_s:
        x = x[int(start_s * SR):]
    x = x - x.mean(0)  # remove DC
    a = np.abs(x).max(1); pk = a.max()
    if pk <= 0:
        return None
    thr = pk * 10 ** (-48 / 20)
    idx = np.nonzero(a > thr)[0]
    i0 = max(0, idx[0] - int(.004 * SR)); i1 = min(len(x), idx[-1] + int(.05 * SR))
    x = x[i0:i1].copy()
    if max_s and len(x) > max_s * SR:
        x = x[:int(max_s * SR)]; nf = int(1.0 * SR); x[-nf:] *= np.linspace(1, 0, nf)[:, None] ** 2
    nf = min(len(x) // 4, int(.01 * SR))
    if nf > 1:
        x[:min(48, nf)] *= np.linspace(0, 1, min(48, nf))[:, None]; x[-nf:] *= np.linspace(1, 0, nf)[:, None]
    return x / np.abs(x).max() * 10 ** (PEAK_DB / 20)


def clean_stem(s):
    s = re.sub(r'([a-z])([A-Z])', r'\1_\2', s)
    s = re.sub(r'[^a-zA-Z0-9]+', '_', s).strip('_').lower()
    return re.sub(r'_?0*(\d+)$', lambda m: '_' + m.group(1).zfill(2), s)


# ------------------------------------------------------------------ build
def build(src=None):
    cat = []
    names = set()

    def add(name, category, tags, x, **meta):
        if name in names:
            raise SystemExit('duplicate sound name ' + name)
        names.add(name)
        rel = f'{category}/{name}.wav'
        sfxgen.write_wav(os.path.join(OUT, rel), x)
        cat.append(dict(name=name, path=rel, category=category, duration=round(len(x) / SR, 3),
                        tags=sorted(set(tags + [category])), **meta))

    if src:
        for key, pat, category, tmpl, tags, o in R:
            base = os.path.join(src, key)
            files = sorted(os.path.relpath(os.path.join(a, f), base) for a, _, fs in os.walk(base) for f in fs)
            files = [f for f in files if fnmatch.fnmatch(f, pat) and '__MACOSX' not in f and 'Preview' not in f]
            if not files:
                print('WARN no match', key, pat); continue
            if 'pick' in o:
                files = [files[i] for i in o['pick'] if i < len(files)]
            elif 'n' in o:
                files = files[:o['n']]
            info = source_info(key)
            for i, f in enumerate(files, 1):
                stem = clean_stem(os.path.basename(f).split('.')[0])
                name = o['names'][i - 1] if 'names' in o else tmpl.format(i=f'{i:02d}', stem=stem)
                if '{i}' not in tmpl and '{stem}' not in tmpl and 'names' not in o and len(files) > 1:
                    name += f'_{i:02d}'
                x = finish(decode(os.path.join(base, f)), o.get('max'), o.get('start', 0.))
                if x is None:
                    continue
                add(name, category, tags, x, source=info['url'], license=info['license'], credit=info['credit'],
                    pack=info['pack'], original=os.path.basename(f), procedural=False)
    for name, (category, tags, desc, _) in sfxgen.LIBRARY.items():
        x = sfxgen.render(name)
        x = finish(np.stack([x, x], 1))
        add(name, category, tags + ['procedural'], x, source='reelkit/audio/sfxgen.py', license='own work (repo code)',
            credit='procedural, made in this repo', pack='procedural', description=desc, procedural=True)

    cat.sort(key=lambda e: (CATEGORIES.index(e['category']) if e['category'] in CATEGORIES else 99, e['name']))
    if src:  # full build: drop stale wavs from earlier builds
        keep = {e['path'] for e in cat}
        for c in os.listdir(OUT):
            if os.path.isdir(os.path.join(OUT, c)):
                for f in os.listdir(os.path.join(OUT, c)):
                    if f.endswith('.wav') and f'{c}/{f}' not in keep:
                        os.remove(os.path.join(OUT, c, f))
    else:  # procedural only: keep the external entries of an earlier full build whose files exist
        new = {e['name'] for e in cat}
        cat = [e for e in _load_catalog() if e['name'] not in new and not e.get('procedural')
               and os.path.exists(os.path.join(OUT, e['path']))] + cat
        cat.sort(key=lambda e: (CATEGORIES.index(e['category']) if e['category'] in CATEGORIES else 99, e['name']))
    json.dump(dict(generated_by='reelkit/tools/sfx_build.py', sample_rate=SR, channels=2, bits=16, peak_dbfs=PEAK_DB, sounds=cat),
              open(os.path.join(OUT, 'catalog.json'), 'w'), indent=1)
    write_preview(cat)
    write_readme(cat)
    tot = sum(os.path.getsize(os.path.join(OUT, e['path'])) for e in cat)
    print(len(cat), 'sounds,', round(tot / 1e6, 1), 'MB')
    for c in CATEGORIES:
        print(f'  {c:17s}{sum(e["category"] == c for e in cat):4d}')


def _load_catalog():
    p = os.path.join(OUT, 'catalog.json')
    return json.load(open(p))['sounds'] if os.path.exists(p) else []


def write_preview(cat):
    rows = []
    for c in CATEGORIES:
        es = [e for e in cat if e['category'] == c]
        if not es:
            continue
        rows.append(f'<h2 id="{c}">{c} <small>{len(es)}</small></h2><div class="grid">')
        for e in es:
            tags = ' '.join(f'<span>{html.escape(t)}</span>' for t in e['tags'] if t != c)
            src = 'procedural' if e['procedural'] else f'<a href="{e["source"]}">{html.escape(e["pack"])}</a>'
            rows.append(f'<div class="s" data-k="{html.escape(e["name"] + " " + " ".join(e["tags"]))}"><b>{e["name"]}</b> '
                        f'<i>{e["duration"]:.2f}s</i><audio controls preload="none" src="{e["path"]}"></audio>'
                        f'<div class="t">{tags}</div><div class="src">{src}</div></div>')
        rows.append('</div>')
    nav = ' '.join(f'<a href="#{c}">{c}</a>' for c in CATEGORIES if any(e['category'] == c for e in cat))
    page = f'''<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SFX library</title><style>
:root{{--bg:#fafafa;--fg:#111;--card:#fff;--mut:#666;--tag:#eee}}
@media (prefers-color-scheme:dark){{:root{{--bg:#111;--fg:#eee;--card:#1c1c1c;--mut:#999;--tag:#2a2a2a}}}}
body{{font:14px system-ui,sans-serif;margin:0;padding:16px;background:var(--bg);color:var(--fg)}}
header{{position:sticky;top:0;background:var(--bg);padding:8px 0;z-index:2}}
input{{font:inherit;padding:6px 10px;width:min(420px,100%);box-sizing:border-box}}
nav a{{margin-right:10px;color:var(--fg)}} h2 small{{color:var(--mut);font-weight:normal}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:8px}}
.s{{background:var(--card);border-radius:6px;padding:8px;box-shadow:0 1px 2px #0002}} .s i{{color:var(--mut)}}
audio{{width:100%;height:32px;margin:4px 0}} .t span{{background:var(--tag);border-radius:3px;padding:0 4px;margin:0 3px 3px 0;display:inline-block;font-size:12px}}
.src{{font-size:12px;color:var(--mut)}} .src a{{color:var(--mut)}}
</style></head><body><header><b>assets/sfx</b> - {len(cat)} sounds. Filter: <input id="q" placeholder="name or tag (e.g. creak, horror)"> <label><input type="checkbox" id="one" checked style="width:auto"> one at a time</label><nav>{nav}</nav></header>
{"".join(rows)}
<script>
const q=document.getElementById('q');q.oninput=()=>{{const v=q.value.toLowerCase().trim();document.querySelectorAll('.s').forEach(s=>s.style.display=!v||s.dataset.k.toLowerCase().includes(v)?'':'none')}};
document.addEventListener('play',e=>{{if(!document.getElementById('one').checked)return;document.querySelectorAll('audio').forEach(a=>{{if(a!==e.target)a.pause()}})}},true);
</script></body></html>'''
    open(os.path.join(OUT, 'preview.html'), 'w').write(page)


README_HEAD = '''# assets/sfx: shared sound effects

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

'''


def write_readme(cat):
    out = [README_HEAD, '## Sounds by category\n']
    for c in CATEGORIES:
        es = [e for e in cat if e['category'] == c]
        if not es:
            continue
        out.append(f'### {c} ({len(es)})\n\n| name | s | tags | source |\n|---|---:|---|---|')
        for e in es:
            tags = ', '.join(t for t in e['tags'] if t not in (c, 'kenney', 'procedural'))
            out.append(f'| `{e["name"]}` | {e["duration"]:.1f} | {tags} | {"procedural" if e["procedural"] else e["pack"]} |')
        out.append('')
    open(os.path.join(OUT, 'README.md'), 'w').write('\n'.join(out))


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a or a[0] not in ('fetch', 'build', 'procedural'):
        print(__doc__); sys.exit(1)
    if a[0] == 'fetch':
        fetch(a[1])
    elif a[0] == 'build':
        build(a[1])
    else:
        build(None)
