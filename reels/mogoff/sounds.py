#!/usr/bin/env python3
"""SFX cues for mogoff -> audio/sfx.wav (the music bed is added later by mix_ig.sh).
   Every sound comes through A.get() (library first, then the shared generated cache, then ElevenLabs gen= once).
   Under everything: an outdoor autumn village bed (birds, breeze) so the mix is never silent. No 'war whoop' or
   'tribal drum' clichés anywhere: the round cards use a boxing bell + low boom, the Wampanoag get calm/neutral sounds."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'lib')); import sfx
A = sfx.Track(__file__)
cut, end, lend, wt, add, bed, S = A.cut, A.end, A.lend, A.wt, A.add, A.bed, A.get
fade, seg, TOTAL, SR = sfx.fade, sfx.seg, A.total, A.sr
GEN = {
 'village': ('autumn_village_day', 'Outdoor autumn countryside in the daytime, gentle breeze in trees, a few distant songbirds, a small wood fire crackling far away, calm, no voices', 10),
 'bell': ('boxing_bell', 'A boxing ring bell rung three times quickly, ding ding ding, bright metallic', 1.6),
 'quack': ('duck_quack_single', 'One loud comedic duck quack, close, then a short second quack', 1.2),
 'hooves': ('deer_hooves_grass', 'Several deer walking calmly on grass and dry leaves, soft hoof steps, outdoors', 3),
 'quill': ('quill_scribble', 'A feather quill pen scribbling fast on rough paper, scratchy writing, close', 1.6),
 'paper': ('map_paper_rustle', 'An old stiff paper map being unfolded and rustled, crinkling parchment, close', 1.4),
}
def el(n): k, prompt, dur = GEN[n]; return A.get(k, gen=prompt, dur=dur)

VIL = el('village')
bed(VIL, 0, TOTAL, .3, .02, .3)
bed(S('fire_crackling'), 0, TOTAL, .06, .2, .3)
A.whooshes(g=.07, skip=('round1', 'round2', 'round3', 'round4'))

# hook: a hit on frame 0, the challenge, MOG OFF stinger
add(0, S('boom_low'), .5)
add(wt('hook', 'CHALLENGED', 3.3) - .05, S('pop_cartoon'), .25)
add(wt('hook', 'MOG', 4.4) - .1, S('stinger_vibrato_boom'), .55)
# stare: heartbeat under the eye lock, a sweat 'pop'
add(cut('stare') + .05, S('heartbeat_slow'), .45)
add(wt('stare', 'SWEATING', 2.4), S('pop_cartoon'), .3)
# round cards: boxing bell + low boom
for r in ('round1', 'round2', 'round3', 'round4'):
    add(cut(r) - .02, S('whoosh_mid'), .18); add(cut(r) + .02, S('boom_low'), .45); add(cut(r) + .08, el('bell'), .45)
# jaw: the clench (strain), the collar POP, then a sparkle on the effortless jawline
add(cut('jaw') + .1, S('creak_wood_squeak_01')[:int(.5 * SR)], .25)
add(wt('jaw', 'POPS', 1.8) - .04, S('pop_cartoon'), .55); add(wt('jaw', 'POPS', 1.8) + .5, S('cloth_rustle_01'), .25)
add(wt('jaw', 'JAWLINE', 3.4) - .15, S('shimmer_sparkle'), .45)
# loss: glitchy aura loss, sad trombone on minus
add(cut('loss') + .02, S('ui_glitch_01'), .4); add(wt('loss', 'LOSS', .6) - .05, S('whoosh_low_long'), .3)
add(wt('loss', 'MINUS', 1.6) - .05, S('tiny_sad', gen='A tiny comedic sad trombone wah wah, short and soft', dur=1.4), .5)
# mew: a held hum of concentration (tick-tock), clock for the days, buzzer on zero
add(cut('mew') + .1, S('ui_tick_01'), .3)
add(wt('mew', "HE'S", 1.3) - .1, fade(seg(S('clock_ticking'), 0, 1.6), .05, .2), .35)
add(wt('mew', 'ZERO', 2.9) - .05, S('hit_generic_01'), .45)
# home: soft breeze, a warm ding on the number, a bass hit on BUILT DIFFERENT
add(cut('home') + .05, S('wind_gust_01'), .2)
add(wt('home', 'TWELVE', 1.6) - .1, S('ding_soft'), .4); add(wt('home', 'BUILT', 2.4) - .05, S('boom_low'), .35)
# seed: one seed drops, silence, a glare tick
add(cut('seed') + .7, S('footstep_grass_01'), .4)
add(wt('seed', 'GLARES', 1.3) - .1, S('ui_tick_01'), .4); add(wt('seed', 'GLARES', 1.3) + .25, S('ui_tick_02'), .3)
# fish: the fish goes in, the corn shoots up, the pilgrim scribbles
add(cut('fish') + 1.0, S('splash_water'), .25)
add(wt('fish', 'GROWS', 2.1) - .35, S('riser_2s')[:int(.6 * SR)], .3); add(wt('fish', 'GROWS', 2.1) - .1, S('shimmer_sparkle'), .45); add(wt('fish', 'GROWS', 2.1) + .1, S('pop_cartoon'), .35)
add(wt('fish', 'TAKES', 3.4) - .3, el('quill'), .45)
# deer: hooves on grass; duck: a quack
add(cut('deer') + .05, el('hooves'), .5)
add(wt('duck', 'DUCK', .9) - .05, el('quack'), .6)
# guests: a calm outdoor crowd murmur at the table, then MOGGED
bed(S('crowd_murmur'), cut('guests'), end('guests'), .22, .15, .2)
add(wt('guests', 'MOCKED|MOGGED|MOGGED', 3.0) - .1, S('stinger_vibrato_boom'), .55)
# ask: the end card pops in
add(cut('ask') + .05, S('pop_cartoon'), .3)
add(lend('ask') + .9, S('whoosh_cut'), .12)
A.write()
