#!/usr/bin/env python3
"""SFX cues for roggenwolf -> audio/sfx.wav, and the score -> music/roggenwolf/bed.wav, timed to the reveals. Wind outside, a warm room indoors, a low rumble when the wolf is close."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx, darkbed

track = sfx.Track(__file__)
g, cut, wt, add, T = track.get, track.cut, track.wt, track.add, track.total
wind, room, drone, rumble = g('wind_night'), g('warm_room'), g('drone_low'), g('rumble_deep')
home, sick = wt('bite', r'SHE', 3.4) - .08, wt('ergot', r'ENOUGH', 2.8) - .08
for a, b, k in [(0, home, .34), (cut('spike'), sick, .24), (cut('honest'), T, .34)]:
    track.bed(wind, a, b, k)
for a, b in [(home, cut('spike')), (sick, cut('honest'))]:
    track.bed(room, a, b, .25)
track.bed(drone, cut('warning'), cut('reapers'), .3); track.bed(drone, cut('tooth'), sick, .2)
add(.15, g('whoosh_low_long'), .4)
add(cut('name') + .1, rumble, .5)
add(wt('name', r'ROGGENWOLF', 1.2), g('boom_low'), .4)
add(wt('warning', r'TEAR', 2) - .1, rumble, .6)
add(wt('warning', r'PIECES', 2.8) + .3, g('lid_thud'), .5)
for i in range(3):   # scythes
    add(cut('reapers') + .3 + i * 1.1, g('whoosh_mid'), .22, (-1) ** i * .3)
add(wt('corner', r'HIDE', 2.2), g('heartbeat_x4'), .5)
add(wt('afraid', r'HE', 2.8), g('boom_mid'), .35)
add(wt('bite', r'BECAME', 2.2), g('whoosh_low_long'), .4); add(wt('bite', r'BECAME', 2.2) + .1, rumble, .4)
for i in range(5):
    add(home + .05 + i * .2, g('footstep_soft'), .35)
add(wt('bite', r'BIT', 4.4) - .02, g('clunk'), .5)
add(cut('meat') + .1, g('thud_soft'), .5)
for i in range(7):
    add(wt('letters', r'SENT', 3) + i * .33, g('flap_wings'), .3, (-1) ** i * .4)
for i in range(4):
    add(cut('replies') + .35 + i * .3, g('footstep_dry'), .25, (-1) ** i * .2)
add(wt('replies', r'THAT', 2.4) + .1, g('lid_creak_long'), .18)
add(wt('spike', r'HARD', 3.5) - .4, g('wood_crack'), .4)
add(cut('tooth') + .1, rumble, .5); add(wt('tooth', r'TOOTH', 1.4), g('clink_glass'), .22)
add(wt('ergot', r'CONVULSIONS', 4.6), g('heartbeat_x4'), .5)
for i in range(4):
    add(wt('ergot', r'COST', 5.8) + .65 + i * .13, g('plop'), .3)
add(cut('honest') + .1, g('shimmer_sparkle'), .22)
add(cut('end'), g('whoosh_low_long'), .35)
add(wt('end', r'ONLY', 2.2), g('wood_crack'), .35); add(wt('end', r'TEETH', 2.8), g('boom_low'), .4)
# reveals: a riser into each, and the last look back from the rye
eyes = track.lend('end') + .85
for t in (wt('warning', r'TEAR', 2), wt('corner', r'HIDE', 2.2), wt('bite', r'BECAME', 2.2), eyes):
    add(t - 2, g('riser_2s'), .16)
add(eyes, g('sting_dissonant'), .5); add(eyes, rumble, .6); add(eyes, g('boom_low'), .5)
n = int(1.5 * track.sr); track.out[-n:] *= ((1 - sfx.np.linspace(0, 1, n)) ** 2)[:, None]   # ring out, never stop dead
track.write()
music = os.path.join(sfx.ROOT, 'music', 'roggenwolf'); os.makedirs(music, exist_ok=True)
hits = [wt('name', r'ROGGENWOLF', 1.2), wt('warning', r'TEAR', 2), wt('corner', r'HIDE', 2.2), wt('afraid', r'HE', 2.8), wt('bite', r'BECAME', 2.2), wt('bite', r'BIT', 4.4),
        wt('spike', r'HARD', 3.5), wt('tooth', r'TOOTH', 1.4), wt('ergot', r'CONVULSIONS', 4.6), eyes]
hush = [(track.lend('warning') - .1, cut('reapers')), (wt('corner', r'HIDE', 2.2) + .5, wt('corner', r'THE', 2.8, 1)), (wt('end', r'RYE', 1.8) + .3, eyes)]
darkbed.write(os.path.join(music, 'bed.wav'), T, hits, hush)
