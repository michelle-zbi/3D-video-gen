#!/usr/bin/env python3
"""SFX cues for dunesday -> audio/sfx.wav. No music bed: the movie itself is the bed (a low desert rumble in the
   auditorium), so render with MUSIC=none. Rules: .claude/skills/make-reel/sound.md.
   Beds follow the place: street (hook), the auditorium with the film playing (april..eat), the worm's insides
   (inside..end: slow heartbeat + low rumble). The thumper hammers from the moment it goes in his lap until the worm
   comes through the screen, on the same beat as scene.html (4.5 hits/s, global time)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx

track = sfx.Track(__file__)
sr = track.sr
g = track.get
cut, end, wt, add = track.cut, track.end, track.wt, track.add

# sub-cut times (same words scene.html cuts on)
t_70 = wt('hook', r'SEVENTY', 2.7) - .08
t_thump = wt('thumper', r'AND', 2.2) - .08
t_burst = wt('screen', r'IT', .75) - .08

# ---------------------------------------------------------------- beds
murmur, tone, rumble = g('crowd_murmur'), g('room_tone'), g('rumble_deep')
track.bed(murmur, 0, t_70 + .2, .18)
track.bed(tone, 0, t_70 + .2, .2)
track.bed(rumble, t_70, cut('inside') + .2, .22)          # the film
track.bed(murmur, t_70, cut('screen') + .2, .07)         # a full house, quiet
track.bed(g('heartbeat_slow_reverb'), cut('inside'), track.total, .3)
track.bed(rumble, cut('inside'), track.total, .14)

# ---------------------------------------------------------------- hits
add(wt('hook', r'DUNESDAY', .3), g('pop_cartoon'), .3)
add(t_70, g('boom_low'), .45)
add(t_70 + .05, g('stinger_vibrato_boom'), .25)
# april: the alarm on his phone, x4
add(cut('april') + .1, g('ding_soft'), .35)
add(wt('april', r'FOUR', 2.0), g('pop_cartoon'), .3)
# six: 6 HOURS, then DUNES SEEN: 0
add(wt('six', r'SIX', .75), g('pop_cartoon'), .3)
add(wt('six', r"YOU'?VE", 1.35) + .2, g('buzz_wrong'), .28)
# beanie: the whisper
add(wt('beanie', r'WHISPERING', 1.4), g('ghost_breath'), .18)
add(wt('beanie', r'WHISPERING', 1.4) + .3, g('ui_pluck_01'), .35)
# bucket: $40, x2, the heads perk up on "for sharing"
add(wt('bucket', r'FORTY-DOLLAR', .9), g('retro_coin_01'), .3)
add(wt('bucket', r'TWO', 1.75) - .05, g('ui_pluck_02'), .35)
add(wt('bucket', r'FOR', 2.4), g('slime_squelch_02'), .3)
# hand: into the worm; warm, buttery
add(cut('hand') + .5, g('slime_squelch_01'), .45)
add(wt('hand', r'BUTTERY', 2.0), g('slime_squelch_02'), .35)
# logic: the lightbulb
add(wt('logic', r'A', .5) - .06, g('ui_switch_01'), .35)
add(wt('logic', r'A', .5) - .02, g('ding_soft'), .32)
# thumper: it drops into his lap, then hammers (impacts where scene.html's thump() returns 1)
add(wt('thumper', r'THUMPER', 1.4), g('pop_cartoon'), .25)
k = int(t_thump * 4.5) + 1
while k / 4.5 < t_burst:
    add(k / 4.5 - .01, g('hammer_01' if k % 2 else 'hammer_02'), .22 if k / 4.5 < cut('row') else .16)
    k += 1
# turn: both little worms growl and swing round
add(wt('turn', r'TURN', .6), g('beast_growl_low_01'), .3)
add(wt('turn', r'TURN', .6) + .05, g('swish_02'), .3)
# quiet: silence, then FLAWLESS
add(wt('quiet', r'FLAWLESS', 1.0), g('shimmer_sparkle'), .35)
# row / theater: more and more of them
add(wt('row', r'EVERY', .75), g('beast_growl_low_02'), .3, -.4)
add(wt('row', r'EVERY', .75) + .25, g('beast_growl_low_03'), .3, .4)
add(wt('row', r'ROW', 1.3), g('pop_cartoon'), .25)
add(cut('theater') + .05, g('beast_growl_low_04'), .4)
add(cut('theater') + .2, g('beast_growl_low_01'), .3, -.5)
add(cut('theater') + .35, g('beast_growl_low_03'), .3, .5)
# screen: the rumble builds, then it rips through
add(cut('screen'), g('cave_in_rumble'), .45)
add(t_burst, g('cinema_screen_rip', gen='A huge cinema projection screen ripping apart, loud tearing fabric', dur=1.5), .6)
add(t_burst + .05, g('monster_roar_01'), .55)
add(t_burst + .05, g('boom_mid'), .4)
# clap: the whole house applauds
add(cut('clap') + .05, g('cinema_audience_applause', gen='A full movie theater audience applauding and cheering loudly, indoor', dur=2.5), .5)
add(wt('clap', r'4D', 1.2), g('pop_cartoon'), .3)
# eat: the StubHub guy; $950
add(wt('eat', r'EATS', .25) + .1, g('monster_roar_02'), .4)
add(wt('eat', r'EATS', .25) + .55, g('cartoon_big_gulp', gen='A single big cartoonish gulp, a monster swallowing something whole', dur=1.2), .55)
add(wt('eat', r'NINE-FIFTY', 1.1), g('retro_coin_02'), .3)
# swallow: your date, beanie first
add(cut('swallow') + .1, g('slime_squelch_01'), .4)
add(cut('swallow') + .75, g('cartoon_big_gulp'), .55)
# inside: you slide in and land in the seat
add(cut('inside') + .2, g('swish_03'), .3)
add(cut('inside') + .85, g('slime_squelch_02'), .45)
add(wt('inside', r'BAD', 2.7), g('shimmer_sparkle'), .25)
# review: typing, five stars
for i in range(6):
    add(cut('review') + .3 + i * .12, g(f'ui_click_0{i % 3 + 1}'), .2, .1)
add(wt('review', r'FIVE', 1.75), g('retro_powerup_01'), .28)
# end: the alarm again; the worms perk up on "for sharing"
add(cut('end') + .1, g('ding_soft'), .35)
add(wt('end', r'SHARING', 3.0) - .1, g('slime_squelch_02'), .3)
add(wt('end', r'SHARING', 3.0), g('beast_growl_low_02'), .2)

track.whooshes(g=.05)
track.write()
