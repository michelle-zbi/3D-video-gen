#!/usr/bin/env python3
"""SFX cues for timessquare -> audio/sfx.wav. Library sounds only (procedural set). Crowd murmur under Times Square and the
queue, then a cue for each gag: seam zip, news sting, shrivel, hair dryer, relax, voice drop, state line, ticket, relief."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx
A = sfx.Track(__file__)
cut, end, wt, add, S = A.cut, A.end, A.wt, A.add, A.get

A.bed(S('room_tone'), 0, A.total, .04)
for a, b, g in [('hook', 'cold', .34), ('cold', 'climb', .16), ('drop', 'jersey', .42), ('tunnel', 'hours', .36), ('hours', 'count', .2), ('count', None, .34)]:
    A.bed(S('crowd_murmur'), cut(a), cut(b) if b else A.total, g)
A.bed(S('wind_night'), cut('cold'), cut('olive'), .3)
A.whooshes(g=.05)

add(cut('hook'), S('boom_low'), .35)
add(wt('hook', '^BALL$', 1.8), S('shimmer_sparkle'), .4)
add(cut('nobody'), S('shimmer_sparkle'), .25)
add(wt('nobody', '^SEAM', 1.1) - .25, S('scrape_wood'), .22)
add(cut('news'), S('sting_dissonant'), .22)
add(cut('news') + .05, S('camera_shutter'), .4)
add(cut('pen') + .1, S('metal_hit'), .35)
add(wt('doug', '^HUH', 1.6), S('pop_cartoon'), .3)
add(cut('rule') + .05, S('buzz_wrong'), .28)
add(wt('rule', '^NOBODY', .9), S('slam_short'), .3)
add(wt('coffee', '^LARGE', .7), S('clink_glass'), .4)
add(wt('coffee', '^COFFEE', 1.3), S('plop'), .4)
add(wt('cold', '^SHRIVELS', 1.2), S('squeak_toy'), .4)
add(wt('cold', '^CLIMBS', 1.8), S('creak_wood_mid'), .3)
add(cut('logic'), S('retro_blip_02'), .2)
add(wt('climb', '^FIX', .7), S('ding_soft'), .5)
A.bed(S('spray_hiss'), wt('climb', '^HAIR', 1.3) - .3, wt('drop', '^RELAXES', .7), .32)
add(wt('drop', '^RELAXES', .7), S('inflate_hiss'), .3)
add(wt('drop', '^DROPS', 1.2), S('boing'), .4)
add(wt('drop', '^DROPS', 1.2) + .1, S('boom_low'), .5)
add(wt('drop', '^VOICE', 2.2), S('power_down'), .22)
add(cut('olive'), S('giant_footstep_rattle'), .35)
add(wt('olive', '^SEVEN', 2.5), S('retro_coin_01'), .3)
add(cut('jersey'), S('buzz_wrong'), .16)
add(wt('jersey', '^2026', 2.1), S('bell_toll_short'), .3)
for i in range(7):
    add(cut('tunnel') + .15 + i * .36, S('footstep_dry'), .3, pan=.3 * (-1) ** i)
add(wt('vince', '^VINCE', 1.1), S('ding_soft'), .3)
add(wt('line', '^NUMBER', .4), S('tick_ui'), .4)
add(wt('line', '^SIX', 1.6), S('retro_hurt_01'), .2)
A.bed(S('clock_ticking'), cut('hours'), cut('count'), .3)
add(wt('hours', '^DRYER', 2.2), S('shimmer_sparkle'), .35)
add(wt('front', '^NEXT', 1.0), S('ding_soft'), .45)
for w in ('^TEN', '^NINE', '^EIGHT'):
    add(wt('count', w, 2), S('boom_mid'), .4)
add(cut('end'), S('power_down'), .16)
A.bed(S('spray_hiss'), cut('end') + .15, wt('end', '^HAPPY', 1.4), .22)
for d, g in [(0, .3), (.45, .2), (.95, .25), (1.3, .2)]:
    add(wt('end', '^HAPPY', 1.4) + d, S('retro_explosion_01'), g * .5)
add(wt('end', '^HAPPY', 1.4), S('toy_jingle_bells'), .25)
A.write()
