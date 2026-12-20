#!/usr/bin/env python3
"""SFX cues for homeforxmas -> audio/sfx.wav. Music bed (Jingle Bells, calm) comes from mix_ig.sh (MUSIC=music/beds/jingle_bells_calm.mp3).
   Rules: .claude/skills/make-reel/sound.md. Every sound comes through track.get(): library first, then the shared cache,
   then one ElevenLabs generation (box_fan_whirr) saved for later reels.
   Running gag: Tyler's fan. It turns on in `fork`, hums under every shot at his door/room, and gets loud in `knock`."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx

track = sfx.Track(__file__)
g = track.get
cut, end, wt, add = track.cut, track.end, track.wt, track.add

FAN = g('box_fan_whirr', gen='A cheap box fan switching on in a closed bedroom, a click then a steady loud whirring hum', dur=4)
tone, wind = g('room_tone'), g('wind_night')

# sub-cut times (same words scene.html cuts on)
t_towel_his = wt('towel', r'HIS', 1.0) - .08
t_fork_up = wt('fork', r'UPSTAIRS', .85) - .08
t_glow_led = wt('glow', r'LED', 1.25) - .08
t_win_the = wt('win', r'THE', .95) - .08
t_knock_fan = wt('knock', r'THE', .95, nth=1) - .08
t_cut_ch = wt('cut', r'CHANNEL', .95) - .08

# beds: house interiors = room tone; outside = night wind; Tyler's room = fan
track.bed(tone, 0, t_towel_his + .2, .25)
track.bed(wind, t_towel_his, cut('lsat') + .2, .2)
track.bed(tone, cut('lsat'), t_fork_up + .2, .25)
track.bed(FAN, t_fork_up, cut('glow') + .2, .3)
track.bed(wind, cut('glow'), t_glow_led + .2, .2)
track.bed(FAN, t_glow_led, cut('street') + .2, .35)
track.bed(wind, cut('street'), cut('deb') + .2, .2)
track.bed(tone, cut('deb'), cut('news') + .2, .22)
track.bed(wind, cut('news'), cut('knock') + .2, .2)
track.bed(FAN, cut('knock'), t_knock_fan + .1, .25)
track.bed(FAN, t_knock_fan, cut('cut') + .2, .7)      # the fan gets louder
track.bed(wind, cut('end'), track.total, .2)

# hits
add(.05, g('creak_door_short_01'), .12)                                   # hook: the hallway
add(wt('hook', r'THANKSGIVING', 2.8) + .05, g('pop_cartoon'), .3)          # DAY 22 pops
add(cut('lsat') + .3, g('cloth_rustle_01'), .25)
add(wt('lsat', r'DROPPED', 1.6), g('buzz_wrong'), .25)                    # DROPPED OUT: OCT
add(cut('router') + .25, g('ding_soft'), .28)                             # the app opens
add(wt('router', r'WHO', 1.05) + .2, g('retro_blip_01'), .25)             # the 4 TB bar fills
add(cut('fork') + .05, g('clink_glass'), .4)                              # forks down
add(cut('fork') + .12, g('clink_glass'), .3, .3)
add(cut('fork') + .2, g('clink_glass'), .25, -.3)
add(t_fork_up + .05, g('ui_switch_01'), .4)                               # the fan clicks on
add(t_glow_led + .05, g('electric_buzz'), .18)
add(cut('street') + .4, g('shimmer_sparkle'), .25)
add(wt('hoa', r'FIRST', 2.4) + .25, g('retro_coin_01'), .35)              # $500
for i in range(6):                                                         # filling in the entry form
    add(wt('enter', r'ENTER', 1.4) + i * .1, g(f'ui_click_soft_0{i % 3 + 1}'), .2)
add(cut('win') + .15, g('cinema_audience_applause'), .35)
add(t_win_the + .3, g('inflate_hiss'), .45)                                # the Grinch deflates
add(wt('deb', r'SO', 1.05), g('ding_soft'), .25)
add(cut('news') + .05, g('camera_shutter'), .25)
add(cut('knock') + .1, g('wood_hit_01'), .5)                               # three knocks
add(cut('knock') + .38, g('wood_hit_02'), .5)
add(cut('knock') + .66, g('wood_hit_03'), .5)
add(cut('open') + .05, g('creak_door_short_02'), .5)
add(t_cut_ch, g('static_burst'), .35)                                      # cut to weather
add(wt('end', r'TYLER', 2.4) + .1, g('shimmer_sparkle'), .25)

track.write()
