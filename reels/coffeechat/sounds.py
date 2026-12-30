#!/usr/bin/env python3
"""SFX cues for coffeechat -> audio/sfx.wav. Library sounds only (procedural set): cafe murmur, notification ticks, the unplug and the
power dying down the aisle, the machine's hum that stops mid-word, the crowd at the ceremony."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx
A = sfx.Track(__file__)
cut, wt, add, S = A.cut, A.wt, A.add, A.get

A.bed(S('room_tone'), 0, A.total, .04)
A.bed(S('crowd_murmur'), 0, cut('fine'), .1)                       # cafe
A.bed(S('wind_night'), cut('fine'), cut('again'), .1)
A.whooshes(g=.05)
add(wt('hook', '^PICKED', 1.3), S('thud_soft'), .3)
add(wt('hook', '^DRANK', 2.1), S('plop'), .4)
add(wt('claire', '^SAID', .5), S('ding_soft'), .25)
add(wt('claire', "^YOU'RE", 1), S('boom_low'), .4)
add(wt('question', '^UNPLUG', 3.4), S('pop_cartoon'), .35)
for i in range(3):
    add(cut('fine') + .2 + i * .48, S('footstep_soft'), .3, pan=.2 * (-1) ** i)
for i, k in enumerate((0, 1, 2)):
    add(cut('again') + (.02, .75, 1.41)[k], S('boom_mid'), .25 + .08 * i)
for i in range(4):
    add(cut('again') + .8 + i * .15, S('footstep_dry'), .22)
add(wt('linkedin', '^HER$', .3) - .0, S('tick_ui'), .3)
add(wt('linkedin', '^FIELDBUILDING', 1.9), S('blink_ui'), .3)
add(wt('linkedin', "^THERE'S", 2.4), S('camera_shutter'), .25)
add(cut('looked'), S('sting_dissonant'), .22)
t0, t1 = wt('looked', '^LINKEDIN', .3) + .3, wt('looked', '^ELEVEN', 1.4)
for i in range(11):
    add(t0 + (t1 - t0) * i / 10, S('chirp_ui'), .16 + .012 * i)
add(cut('solver') + .05, S('ding_soft'), .5)
A.bed(S('mains_hum'), wt('solver', '^AND', 2.1), cut('dark') + .7, .3)
add(wt('solver', '^UNPLUG', 2.4), S('clunk'), .55)
add(wt('solver', '^UNPLUG', 2.4) + .05, S('electric_sparks'), .3)
add(cut('dark') + .1, S('power_down'), .55)
add(wt('dark', '^ANNOUNCE', 2.7), S('click_latch'), .45)
add(cut('outlet'), S('light_flicker'), .25)
add(wt('outlet', '^SOMETHING', .8), S('sting_dissonant'), .3)
A.bed(S('drone_low'), cut('super'), wt('super', '^WAKING', 2) + .35, .5)
add(cut('super'), S('boom_low'), .5)
add(wt('super', '^WAKING', 2), S('power_down'), .5)
add(cut('saved') + .1, S('shimmer_sparkle'), .35)
add(wt('saved', '^UNPLUGGING', 1.8), S('squeak_toy'), .15)
A.bed(S('crowd_murmur'), cut('parade'), A.total, .32)
add(wt('parade', '^PLUG', 2.5), S('pop_cartoon'), .3)
add(wt('medal', '^MEDAL', 1.4), S('shimmer_sparkle'), .3)
add(wt('medal', "^IT'S", 1.8), S('boom_low'), .55)
add(wt('end', '^CANDIDATE', .8), S('buzz_wrong'), .22)
add(wt('end', '^PICKS', 1.8), S('thud_soft'), .3)
add(wt('end', '^DRINKS', 2.7), S('plop'), .4)
A.write()
