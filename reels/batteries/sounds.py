#!/usr/bin/env python3
"""SFX cues for batteries -> audio/sfx.wav. Rules: .claude/skills/make-reel/sound.md (every sound from the shared library).
   No music bed (render with MUSIC=none): the only music is the karaoke machine's own tinny Jingle Bells (public-domain
   melody, procedural `toy_jingle_bells` in reelkit/audio/sfxgen.py), 4 s from the `sing` cut, dying as Dad faceplants.
   Beds follow the location (room tone + embers at home, wind outside, a low drone in space); hits sit on the word the
   picture pops on. Electric sparks are the runner's sound: every lick, every charge."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx

track = sfx.Track(__file__)
sr = track.sr
g = track.get
cut, wt, add = track.cut, track.wt, track.add
T = track.total

# ---------------------------------------------------------------- beds
tone, fire, wind, drone, hum = g('room_tone'), g('fire_crackling'), g('wind_night'), g('drone_low'), g('mains_hum')
HOME = [(0, cut('neighbor')), (cut('hair'), cut('plant')), (cut('planet'), wt('planet', r'SO', .6) - .08),
        (cut('battery'), T)]
OUT = [(cut('neighbor'), wt('neighbor', r'AND', .85) - .08), (cut('plant'), cut('planet') + .0),
       (wt('planet', r'SO', .6) - .08, wt('planet', r'THEN', 1.5) - .08)]
NBR = [(wt('neighbor', r'AND', .85) - .08, cut('hair'))]
SPACE = [(wt('planet', r'THEN', 1.5) - .08, cut('battery'))]
KITCH = (cut('drawer'), wt('drawer', r'IT', 2.08) - .08)
for a, b in HOME:
    track.bed(tone, a, min(b + .15, T), .2)
    track.bed(fire, a, min(b + .15, T), .1)
track.bed(tone, KITCH[0], KITCH[1] + .15, .25)
track.bed(hum, KITCH[0], KITCH[1] + .15, .05)
for a, b in OUT:
    track.bed(wind, a, b + .15, .28)
for a, b in NBR:
    track.bed(tone, a, b + .15, .18)
for a, b in SPACE:
    track.bed(drone, a, b + .15, .3)

sp, spl, chirp = g('electric_sparks'), g('electric_sparks_long'), g('smoke_alarm_chirp')

# 1 hook: the clock ticks, the label pops
add(0.0, sfx.fade(sfx.seg(g('clock_ticking_real'), 0, 1.3, sr), .02, .4, sr), .18)
add(wt('hook', r'BATTERIES', 2.1), g('pop_cartoon'), .3)
# 2 drawer: batteries clatter, all dead, the 9V bay
add(cut('drawer') + .05, g('keys_jingle_01'), .3)
add(wt('drawer', r'DEAD', 1.6), g('buzz_wrong'), .3)
add(wt('drawer', r'NINE-VOLT', 2.4), g('ui_pluck_01'), .35)
# 3 lick: the door clicks open, tongue on the terminals, fillings buzz
add(cut('lick') + .15, g('ui_click_soft_01'), .3)
add(wt('lick', r'LICK', .88), sp, .45)
add(wt('lick', r'BUZZ', 2.4), g('electric_buzz'), .35)
add(wt('lick', r'BUZZ', 2.4), sp, .35)
# 4 drained: the battery dies
add(cut('drained') + .1, g('power_down'), .3)
# 5 logic: the idea, then +6V
add(wt('logic', r'SPIT', .4), g('ding_soft'), .3)
add(wt('logic', r'KEEP', 1.4), g('retro_powerup_01'), .32)
# 6 chirp, twice, out of spite
add(wt('chirp', r'CHIRPS', .5), chirp, .55)
add(wt('chirp', r'OUT', .95) - .08 + .35, chirp, .55)
# 7 neighbor: snow steps, then the lick + 8V
for i in range(4):
    add(cut('neighbor') + .1 + i * .2, g(f'footstep_snow_0{i % 2 + 1}'), .25, (-1) ** i * .2)
add(wt('neighbor', r'LICK', 1.1), sp, .45)
add(wt('neighbor', r'AND', .85) - .08 + .7, g('retro_powerup_02'), .3)
# 8 dog: nothing but the TV hum and his sparking in the background
add(cut('dog') + .2, sfx.fade(sfx.seg(spl, 0, 1.6, sr), .1, .5, sr), .12, -.4)
# 9 hair: boing + crackle
add(cut('hair') + .35, g('boing'), .35)
add(cut('hair') + .35, sp, .35)
# 10 volts
add(wt('volts', r'EIGHT', .6), g('tick_ui'), .35)
add(wt('volts', r'NINE', 1.7), g('buzz_wrong'), .3)
# 11 plant: lick, town goes dark, you glow
add(wt('plant', r'LICK', .3), g('zap_laser'), .3)
add(wt('plant', r'LICK', .3), spl, .35)
add(wt('plant', r'THE', .75, nth=1) - .08, g('power_down'), .5)
add(wt('plant', r'GLOW', 1.9), g('shimmer_sparkle'), .3)
# 12 fight: lights die, horns, punches
add(cut('fight') + .45, g('ui_switch_01'), .3)
t_f = wt('fight', r'EVERY', 1.2, nth=1) - .08
for i, dt in enumerate([.15, .45, .7, 1.0, 1.25]):
    add(t_f + dt, g(f'punch_medium_0{i % 3 + 1}'), .3, (-1) ** i * .3)
add(t_f + .8, g('honk_horn'), .18, .4)
add(t_f + 1.3, g('honk_horn'), .14, -.4)
# 13 planet: still eight (wrong), lightning hit, the sun -> 9V
add(cut('planet') + .1, g('buzz_wrong'), .3)
t_b = wt('planet', r'SO', .6) - .08
add(t_b + .18, g('boom_low'), .45)
add(t_b + .18, sfx.fade(sfx.seg(g('rain_long_thunder'), 2.0, 4.5, sr), .02, .6, sr), .35)
add(t_b + .18, sp, .5)
t_s = wt('planet', r'THEN', 1.5) - .08
add(t_s, g('riser_2s'), .2)
add(t_s + .45, g('retro_powerup_03'), .35)
# 14 night: the planet goes dark
add(cut('night') + .15, g('power_down'), .4)
# 15 battery
add(cut('battery') + .5, g('retro_powerup_02'), .3)
add(cut('battery'), sfx.fade(sfx.seg(spl, 0, 1.4, sr), .05, .4, sr), .2)
# 16 wires: tongue on the wires
add(cut('wires') + .2, sp, .45)
add(cut('wires') + .2, g('electric_buzz'), .25)
# 17 sing: the toy plays (4 s), sparks fading with the meter
add(cut('sing') + .12, g('toy_jingle_bells'), .7)
add(cut('sing'), sfx.fade(sfx.seg(spl, 0, 2.5, sr), .05, 1.5, sr), .18)
# 18 out: the faceplant
add(cut('out') + .33, g('soft_impact_heavy_01'), .55)
add(cut('out') + .9, g('snore'), .2)
# 19 next: the clock again
add(cut('next'), sfx.fade(sfx.seg(g('clock_ticking_real'), 0, 1.3, sr), .02, .4, sr), .18)
add(wt('next', r'BATTERIES', .85), g('pop_cartoon'), .3)
# 20 kid: footsteps on the rug, the wires rustle
add(cut('kid') + .05, g('footstep_carpet_01'), .3)
add(cut('kid') + .35, g('footstep_carpet_02'), .3)
add(cut('kid') + .6, g('cloth_rustle_01'), .25)

track.write()
