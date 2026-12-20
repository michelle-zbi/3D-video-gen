#!/usr/bin/env python3
"""SFX cues for deadbulb -> audio/sfx.wav. Rules: .claude/skills/make-reel/sound.md (every sound from the shared library).
   No music bed by default (render with MUSIC=none; like batteries, the pace is the music). The runner's sound is the tester
   gun: a dry click on every test, a soft ding on every FINE, a wrong-buzz on DEAD. Beds follow the place: wind outside,
   room tone + fire indoors, fluorescent hum in the store, a low drone in space."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx

track = sfx.Track(__file__)
sr = track.sr
g = track.get
cut, wt, add, end = track.cut, track.wt, track.add, track.end
T = track.total

click, ding, wrong = g('metal_click'), g('ding_soft'), g('buzz_wrong')
def test(t, ok=True, gain=.32):
    add(t - .12, click, gain)
    add(t, ding if ok else wrong, .3)

# ---------------------------------------------------------------- beds
wind, tone, fire, hum, drone = g('wind_night'), g('room_tone'), g('fire_crackling'), g('mains_hum'), g('drone_low')
OUT = [(0, cut('attic')), (cut('logic'), cut('earth')), (wt('earth', r'SO', 1.1) - .08 - 1.5, wt('earth', r'SO', 1.1) - .08),
       (cut('untangle') + 0, cut('untangle')), (wt('untangle', r'YOUR', 1.4, 0) - .08, cut('orion')), (cut('down'), T)]
IN = [(cut('attic'), cut('logic')), (wt('milky', r'LIKE', 1.5) - .08, cut('untangle'))]
SPACE = [(wt('earth', r'SO', 1.1) - .08, cut('depot')), (cut('moon'), wt('milky', r'LIKE', 1.5) - .08),
         (cut('untangle'), wt('untangle', r'YOUR', 1.4, 0) - .08), (cut('orion'), cut('down'))]
for a, b in OUT:
    if b > a: track.bed(wind, a, b + .15, .26)
for a, b in IN:
    track.bed(tone, a, b + .15, .22)
    track.bed(fire, a, b + .15, .12)
track.bed(hum, cut('depot'), cut('moon') + .1, .08)
track.bed(tone, cut('depot'), cut('moon') + .1, .2)
for a, b in SPACE:
    track.bed(drone, a, b + .15, .28)

# 1 hook: plug rattle, dead-bulb buzz
add(0.02, g('chain_rattle_01'), .18)
add(wt('hook', r'DEAD', 1.5), wrong, .28)
# 2 attic: the knot lands
add(cut('attic') + .05, g('object_falling_01'), .3)
add(cut('attic') + .32, g('soft_impact_heavy_01'), .5)
add(wt('attic', r'KNOT', .9), g('chain_rattle_02'), .22)
# 3 gun: the hero beat, clicks down the strand, FINE FINE FINE
add(cut('gun') + .05, g('swish_02'), .16)
t0 = wt('gun', r'CLICK', 1.1)
for i in range(6):
    add(t0 + i * .13, click, .28, (-1) ** i * .15)
for k in range(3):
    test(wt('gun', r'FINE', 2.1 + k * .36, k), gain=.5)
# 4 fine: plug in ... nothing
add(cut('fine') + .08, g('click_latch'), .4)
add(wt('fine', r'DEAD', .6), wrong, .32)
# 5 logic: the idea
add(wt('logic', r'WAIT', .05), g('ding_soft'), .25)
add(wt('logic', r'YOUR', 1.2) - .05, g('whoosh_air'), .2)
# 6 gutter: ladder creaks, roof hops with FINEs
add(cut('gutter') + .1, g('creak_wood_squeak_01'), .3)
tg = wt('gutter', r'CLICK', .85)
for i in range(5):
    add(tg - .04 + i * .28, g(f'footstep_concrete_0{i % 4 + 1}'), .25, (-1) ** i * .2)
    test(tg + .04 + i * .28, gain=.3)
# 7 greg: click Greg, FINE; he stomps off to call
test(wt('greg', r'GREG', .5, 1) + .1)
add(wt('greg', r'GREG', 1.1, 2), g('ui_pluck_01'), .25)
# 8 seize: her steps in the snow, the ladder clatters away
for i in range(4):
    add(cut('seize') + .1 + i * .24, g(f'footstep_snow_0{i % 4 + 1}'), .26, .2)
add(wt('seize', r'CONFISCATES', 1.6) - .05, g('metal_hit_01'), .15)
add(wt('seize', r'LADDER', 2.3), g('creak_wood_squeak_02'), .25)
# 9 earth: wait, every house FINE (a cascade), out to space
add(wt('earth', r'WAIT', .05), g('ding_soft'), .25)
te = wt('earth', r'EVERY', .2)
for i in range(8):
    add(te + .05 + i * .06, ding, .12, (-1) ** i * .4)
add(wt('earth', r'SO', 1.1) - .1, g('whoosh_air'), .3)
# 10 depot: duct tape rips, the tower rises
for i in range(3):
    add(cut('depot') + .1 + i * .32, g('duct_tape_rip'), .32, (-1) ** i * .2)
add(wt('depot', r'INTO', 1.1) - .1, g('power_up_02'), .22)
# 11 moon / Mars / Saturn: FINE, FINE, FINE
for k in range(3):
    test(wt('moon', r'FINE', .98 + k * .5, k), gain=.5)
# 12 milky: the galaxy shimmer; the attic thud on the match cut
add(cut('milky') + .05, g('shimmer_sparkle'), .28)
add(wt('milky', r'LIKE', 1.5) - .08, g('soft_impact_heavy_02'), .3)
# 13 untangle: pages flip (years), then sleigh bells + applause for the wedding, a smug "ding" on Greg
tu = cut('untangle')
for i in range(10):
    add(tu + .1 + i * .12, g(f'book_flip_0{i % 3 + 1}'), .22, (-1) ** i * .2)
tw = wt('untangle', r'YOUR', 1.4, 0) - .08
add(tw, g('sleigh_bells_distant'), .4)
add(tw + .05, g('cinema_audience_applause'), .25)
add(wt('untangle', r'FUCKING', 2.3) - .05, g('boing'), .22)
# 14 orion: the dead star
add(wt('orion', r'OUT', 1.6), wrong, .32)
# 15 spare: baggie rustle, the wrong fit, the scream
add(cut('spare') + .1, g('cloth_rustle_01'), .3)
add(wt('spare', r"DON'T", .9), g('squeak_toy'), .25)
add(wt('spare', r'FIT', 1.0, 0), wrong, .25)
# 16 steal: twist (squeaks), jam (thunk)
add(cut('steal') + .15, g('creak_wood_squeak_01'), .22)
add(cut('steal') + .45, g('creak_wood_squeak_02'), .2)
add(wt('steal', r'JAM', 1.2), g('metal_hit_02'), .22)
# 17 sky: CLICK, every star on
test(wt('sky', r'CLICK', .02) + .05, gain=.45)
add(wt('sky', r'EVERY', .12) - .02, g('power_up_03'), .4)
add(wt('sky', r'EVERY', .12) + .05, g('shimmer_sparkle'), .45)
add(wt('sky', r'EVERY', .12) + .05, g('sleigh_bells_distant'), .3)
# 18 down: ladder steps, Greg's smug sip, the dead strand again
for i in range(3):
    add(cut('down') + .08 + i * .18, g('creak_wood_squeak_01' if i % 2 else 'creak_wood_squeak_02'), .18)
add(wt('down', r'YOUR', 1.1, 1) - .05, g('chain_rattle_01'), .18)
add(wt('down', r'OUT', 1.9), wrong, .25)

track.write()
