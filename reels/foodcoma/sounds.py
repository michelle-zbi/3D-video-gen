#!/usr/bin/env python3
"""SFX cues for foodcoma (music bed is added later by mix_ig.sh). Run: python3 reels/foodcoma/sounds.py -> audio/sfx.wav
   Sounds come from reelkit/lib/sfx.py get(): the shared library first, then the shared generated cache
   (assets/sfx/generated), and only then ElevenLabs from the prompts in GEN (generated once, reused by every reel).
   Room tone runs under everything (no silent gaps): warm dinner murmur in the comedy half, then a cold horror bed
   from "You wake up cold" (a beat of near-silence, then a creak)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'lib')); import sfx
A = sfx.Track(__file__)
cut, end, lend, wt, add, bed, S = A.cut, A.end, A.lend, A.wt, A.add, A.bed, A.get
fade, seg, TOTAL, ORD, SR = sfx.fade, sfx.seg, A.total, A.order, A.sr
# sounds the library lacks: name used here -> (shared cache name, ElevenLabs prompt, seconds)
GEN = {
 'air_horn': ('air_horn', 'A very loud handheld air horn blast, one long honk, indoors', 1.6),
 'button_ping': ('button_ping', 'A small metal jeans button popping off with a sharp ping, then ricocheting off a wine glass and a candle holder, tiny metallic pings', 1.5),
 'chair_explode': ('chair_explode', 'A wooden chair exploding into splinters, cartoon explosion boom with wood cracking and debris clattering', 2.0),
 'couch_crash': ('couch_crash', 'A wooden couch frame cracking, legs snapping, then the couch slamming down onto a wooden floor, big thud', 1.8),
 'crunch': ('foodcoma_crunch', 'One loud crunchy bite, an old woman biting down on something hard and crunchy, close, cartoon', 1.0),
 'cutlery_clink': ('cutlery_clink', 'Forks and knives clinking on ceramic dinner plates, close, a few people eating, dining room', 4),
 'dinner_ambience': ('dinner_ambience', 'A big family Thanksgiving dinner indoors, cutlery clinking on china plates, glasses, quiet chatter and murmur of many people, cozy dining room', 10),
 'dog_growl': ('dog_growl', 'A small playful dog growling while tugging on fabric, tug of war', 1.6),
 'heave': ('heave', 'A group of eight people grunting and straining together while lifting something very heavy, heave', 2.2),
 'knife_sharpen': ('knife_sharpen', 'A long carving knife being sharpened on a steel honing rod, slow metallic scrapes, quiet dark room', 3),
 'munch': ('foodcoma_munch', 'Someone eating greedily, fast chewing and munching food with mouth full, close', 3),
 'pie_tower': ('pie_tower', 'Plates and pie tins rattling and wobbling in a tall stack being carried', 2.0),
 'snore_big': ('snore_big', 'A huge comically loud snore, one long rumbling inhale snore and whistle exhale', 2.5),
}
def el(n): k, prompt, dur = GEN[n]; return A.get(k, gen=prompt, dur=dur)

DIN, CLINK = el('dinner_ambience'), el('cutlery_clink')
T_COLD = cut('cold')
# ---- beds: room tone under everything; warm dinner murmur in the dining room; living-room tone; horror bed from the flip
bed(S('room_tone'), 0, TOTAL, .24)
for n in ['hook', 'grandma', 'rule', 'sweats', 'plate4', 'plate5', 'chair', 'floor', 'lift']: bed(DIN, cut(n), end(n), .24, .06, .12)
add(cut('pie'), fade(seg(DIN, 1, 1 + wt('pie', 'YOU', 1.4) - cut('pie')), .05, .15), .24)
bed(S('warm_room'), cut('couch'), cut('whisper'), .25, .1, .2); bed(S('warm_room'), cut('horn'), T_COLD - .7, .25, .1, .2)
bed(S('warm_room'), cut('whisper'), end('whisper'), .2, .1, .2)
add(wt('sleep', 'GRAVY', 1.3) - .2, fade(seg(DIN, 3, 3 + end('sleep') - wt('sleep', 'GRAVY', 1.3) + .2), .05, .3), .18)
bed(S('horror_ambience'), T_COLD, cut('couch2'), .2, .6, .3)
bed(S('drone_low'), T_COLD + .3, cut('couch2'), .14, .8, .3)
bed(S('warm_room'), cut('couch2'), TOTAL, .22, .2, .1)
for n in ORD[1:]:
    if n not in ('cold', 'platter', 'table', 'round', 'brother', 'grandma2'): add(cut(n) - .04, S('whoosh_cut'), .07)

# hook: cutlery, the button strains, PING
add(.02, fade(seg(CLINK, 0, 1.4), .02, .3), .35)
ts = wt('hook', 'SHOT', 1.9); add(wt('hook', 'JEANS', 1.4) - .05, S('creak_wood_squeak_01')[:int(.6 * SR)], .25); add(ts - .05, el('button_ping'), .75, .2)
# grandma: ricochet pings, plop, spoon, CRUNCH
g0 = cut('grandma'); add(g0 + .3, S('metal_impact_light_01'), .35, -.3); add(g0 + .62, S('ui_glass_02'), .35, .2); add(g0 + .78, S('plop'), .6)
add(wt('grandma', 'SHE', 1.3) + .3, S('eating_01'), .3); add(wt('grandma', 'CRUNCHY', 1.9) - .05, el('crunch'), .9)
# rule: the family stops; a record-scratch-ish silence of cutlery, a cough
add(wt('rule', 'NOBODY', 2.2, 1) - .08, fade(seg(CLINK, .3, .8), .01, .2), .3); add(wt('rule', 'WHY', 2.9), S('cough_01'), .18, .4)
# sweats: a cartoon boing as the waistband stretches
add(cut('sweats') + .1, S('cloth_rustle_02'), .35); add(wt('sweats', 'INFINITE', 1.1) - .05, S('boing'), .45)
# plates 4 + 5 slam down; munching; burger
add(cut('plate4') + .22, S('plate_impact_heavy_01'), .5); add(wt('plate4', 'THREE', 1.4) + .5, el('munch'), .45)
add(cut('plate5') + .2, S('plate_impact_heavy_02'), .5); add(wt('plate5', 'SHIRT', .8) + .1, S('cloth_rustle_03'), .35); add(wt('plate5', 'SHIRT', .8) + .4, S('pop_cartoon'), .3)
# pie: tower rattle, munch in the hallway
add(cut('pie') + .05, el('pie_tower'), .4); add(wt('pie', 'YOU', 1.4), el('munch'), .5)
# chair: creak, KABOOM, thud
add(wt('chair', 'CREAKS', 1.4) - .3, S('creak_wood_squeak_02'), .55); add(wt('chair', 'CREAKS', 1.4) + .1, S('creak_wood_mid'), .35)
te = wt('chair', 'EXPLODES', 2.6) - .12; add(te, el('chair_explode'), .85); add(te + .3, S('soft_impact_heavy_01'), .5)
# floor: struggling, grunts; lift: strain, dog growl, neighbours' footsteps
add(cut('floor') + .2, S('breathing_tired'), .3); add(cut('lift') + .2, S('grunt_01'), .35); add(cut('lift') + .9, S('grunt_02'), .3)
add(wt('lift', 'DOG', 1.2) - .2, el('dog_growl'), .55)
for k in range(3): add(wt('lift', 'NEIGHBORS', 2.0) - .2 + k * .14, S(f'footstep_wood_0{k + 1}'), .35)
# couch: HEAVE, then the legs snap and it hits the floor
add(cut('couch') + .1, el('heave'), .6); add(wt('couch', 'HITS', 1.4) - .45, el('couch_crash'), .9)
# eyes: a slow sigh
add(cut('eyes') + .1, S('breath_soft'), .35)
# whisper: kitchen clatter far away
add(cut('whisper') + .2, S('metal_pot_01'), .15, -.4)
# horn: shaking, the AIR HORN, then snore
add(cut('horn') + .05, S('cloth_rustle_01'), .4); add(wt('horn', 'AIR', 1.6) - .05, el('air_horn'), .85)
add(wt('horn', 'TOO', 2.2) + .2, S('snore'), .4)
# sleep: the big snore + gravy jiggle
add(cut('sleep') + .05, el('snore_big'), .7); add(wt('sleep', 'GRAVY', 1.3) - .15, S('slime_squelch_01'), .3); add(wt('sleep', 'GRAVY', 1.3) + .3, el('snore_big')[:int(1.2 * SR)], .35)
# THE FLIP: near-silence (room tone only), then a creak and a cold sting
add(T_COLD + .05, S('creak_floorboard'), .55); add(T_COLD + .3, S('heartbeat_slow'), .4)
add(wt('cold', "SOMETHING'S", 1.2), S('cloth_rustle_02'), .25); add(wt('cold', "IT'S", 2.4), S('sting_dissonant'), .22)
# platter: metallic tick of the tray, glaze shimmer
add(cut('platter') + .1, S('metal_impact_light_02'), .3); add(wt('platter', 'GLAZED', 1.4) - .2, S('shimmer_sparkle'), .4)
# table: knife sharpening under Grandma
add(cut('table') + .1, el('knife_sharpen'), .55); add(wt('table', "GRANDMA'S", 1.2), S('knife_draw_01'), .4)
# round: heartbeat; brother: a wet lip smack; grandma2: knife, the swing, black
add(cut('round') + .3, S('heartbeat_slow_reverb'), .35); add(cut('brother') + .65, S('slime_squelch_02'), .35)
add(cut('grandma2') + .2, el('knife_sharpen'), .4); tt = wt('grandma2', 'TURKEY', 3.0); add(tt - .1, S('whoosh_low_long'), .35); add(tt + .25, S('stinger_vibrato_boom'), .5)
# couch2: TV game sounds murmur + munching (the turkey eats), plate clink; ask: munch continues
add(cut('couch2') + .2, el('munch'), .45); add(cut('couch2') + .1, S('clink_glass'), .2); add(wt('couch2', 'FOURTH', 1.6), S('pop_cartoon'), .3)
add(cut('ask') + .4, el('munch'), .3); add(lend('ask') + .3, S('ui_pluck_01'), .25)
# loop seam: dinner murmur back for the hook frame
add(TOTAL - 1.0, fade(seg(DIN, 0, 1.0), .5, .02), .22)
A.write()
