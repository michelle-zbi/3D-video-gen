#!/usr/bin/env python3
"""SFX cues for becomesanta -> audio/sfx.wav. Music bed (Jingle Bells, calm, low) comes from mix_ig.sh (MUSIC=music/beds/jingle_bells_calm.mp3).
   Rules: .claude/skills/make-reel/sound.md. Library first, then the shared generated cache, then one ElevenLabs generation per
   new sound (saved to the shared cache for later reels): man_humming_offkey, security_gate_rolldown, duct_tape_rip,
   pill_bottle_shake, coffee_pour_mug, mashed_potato_splat, boots_land_fireplace, sleigh_bells_distant.
   Sparse and story-driven: the fire crackles under every living-room shot; Dad's off-key hum is the runner."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx

A = sfx.Track(__file__)
cut, wt, add, S = A.cut, A.wt, A.add, A.get

HUM = S('man_humming_offkey', gen='A tired middle-aged man softly humming a cheerful wordless holiday-style tune, slightly off-key, close and intimate, no words', dur=6)
GATE = S('security_gate_rolldown', gen='A metal roll-down security gate on a storefront being pulled down and clanking shut at night', dur=2.5)
TAPE = S('duct_tape_rip', gen='Duct tape being pulled off a roll quickly, two loud rips', dur=1.5)
PILL = S('pill_bottle_shake', gen='Two pills shaken out of a plastic pill blister pack into a hand', dur=1.2)
POUR = S('coffee_pour_mug', gen='Hot coffee being poured from a glass carafe into a ceramic mug', dur=2)
SPLAT = S('mashed_potato_splat', gen='A face falling into a bowl of soft mashed potatoes, a wet comic splat', dur=1)
THUMP = S('boots_land_fireplace', gen='Heavy boots landing with a soft thump in a fireplace, a puff of soot and a small clatter of logs', dur=1.5)
BELLS = S('sleigh_bells_distant', gen='Faint distant sleigh bells jingling outside on a snowy night', dur=3)
FIRE, TONE, WIND, TICK = S('fire_crackling'), S('room_tone'), S('wind_night'), S('clock_ticking')

total = A.total
# beds: outdoor shots = night wind; living room = fire crackle; kitchen/bedroom/dining = room tone
outdoor = [('hook', 'pills'), ('bars', 'kevin')]
for a, b in outdoor:
    A.bed(WIND, cut(a), cut(b) + .2, .25)
A.bed(TONE, cut('pills'), cut('bars') + .2, .22)
A.bed(TONE, cut('kevin'), cut('dad') + .2, .22)
A.bed(FIRE, cut('dad'), cut('mug') + .2, .3)
A.bed(TONE, cut('mug'), cut('potatoes') + .2, .22)
A.bed(TONE, cut('potatoes'), cut('nine') + .2, .25)
A.bed(FIRE, cut('nine'), cut('thirty') + .2, .3)
A.bed(WIND, cut('thirty'), cut('couch') + .2, .25)
A.bed(FIRE, cut('couch'), cut('coffee') + .2, .3)
A.bed(TONE, cut('coffee'), cut('hand') + .2, .22)
A.bed(FIRE, cut('hand'), total, .3)
A.bed(TICK, cut('thump'), cut('smell'), .12)

# hits
add(.05, BELLS, .35)                                                     # hook: sleigh bells over the roof
add(wt('hook', r'BECOME', 1.6) - .05, S('shimmer_sparkle'), .45)         # the suit appears
add(wt('hook', r'BECOME', 1.6) - .1, S('whoosh_air'), .3)
add(wt('suit', r'BEARD', 1.3), S('cloth_rustle_01'), .3)
add(wt('pills', r'TWO', 1.4), PILL, .45)
add(wt('bars', r'BARS', .1) + .3, GATE, .4, -.3)                         # the tavern shutter
add(wt('bars', r'GATE', 2.6) - .9, GATE, .5, .3)                         # the CVS gate
add(wt('kevin', r'DUCT', 1.2), TAPE, .5)
add(cut('dad') + .2, S('creak_wood_mid'), .15)
add(cut('mug') + .1, POUR, .4)
add(wt('back', r'NECK', .6), S('cloth_rustle_01'), .25)
add(cut('hum') + .05, HUM, .55)                                          # Dad hums at the sink (runner)
add(wt('potatoes', r'FACE', 1.9) - .05, SPLAT, .6)
add(cut('nine') + .4, S('tin_can_hit_01'), .2)
add(wt('nine', r'MOUNTAIN', 2.2) - .2, S('tin_can_hit_02'), .25, .3)
add(wt('thump', r'THUMPED', 1.6) - .1, THUMP, .7)
add(wt('count', r'THEN', 1.6) + .1, HUM, .45, -.2)                       # the same hum, from the tree
add(wt('smell', r'IT', 1.25) - .05, S('riser_2s'), .12)
add(wt('glove', r'OPENED', .3), S('cloth_rustle_01'), .3)
add(wt('hummed', r'HUMMED', .2), HUM, .4)
add(cut('grandpa') + .1, S('camera_shutter'), .25)
add(wt('grandpa', r'1987|NINETEEN', 2.0), S('shimmer_sparkle'), .35)
for i in range(3):
    add(cut('thirty') + .2 + i * .45, S(f'footstep_snow_0{i + 1}'), .3)
add(wt('thirty', r'CHIMNEY', 1.5), S('whoosh_air'), .3)
add(wt('thirty', r'NEVER', 2.6), S('creak_door_short_02'), .25)
add(wt('roof', r'BACK', .6), S('wood_crack'), .6)
add(wt('couch', r'OPEN', 2.2), S('clock_ticking'), .15)
add(cut('plate') + .2, S('clink_glass'), .3)
add(wt('reach', r'HELD', 1.2), S('cloth_rustle_01'), .35)
add(cut('bed') + 1.15, S('shimmer_sparkle'), .5)                          # the suit passes to me
add(cut('bed') + 1.1, S('whoosh_air'), .3)
add(cut('son') + .3, S('tin_can_hit_03'), .2)
add(cut('coffee') + .05, POUR, .35)
add(cut('hand') + 1.0, HUM, .4)                                           # now I hum it
add(cut('hand') + 1.8, BELLS, .25)

A.write()
