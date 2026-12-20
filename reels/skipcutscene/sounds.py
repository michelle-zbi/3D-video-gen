#!/usr/bin/env python3
"""SFX cues for skipcutscene -> audio/sfx.wav. Rules: .claude/skills/make-reel/sound.md (library sounds only, through track.get()).
   Running gag: the SKIP ring. While it fills, UI ticks speed up; when it completes, a retro coin. Toasts/menus get blips and chimes
   from assets/sfx/ui_pops. Dinner murmur under every shot until Grandma's empty chair; after that only room tone.
   Music bed (separate, mixed by mix_ig.sh): audio/bed.wav = music/beds/jingle_bells_calm.mp3 cut at the empty chair
   (python3 reels/skipcutscene/bed.py; render with MUSIC=reels/skipcutscene/audio/bed.wav)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx

track = sfx.Track(__file__)
g = track.get
cut, wt, add = track.cut, track.wt, track.add

murmur, tone, fire = g('crowd_murmur'), g('room_tone'), g('fire_crackling')
COIN = [g('retro_coin_01'), g('retro_coin_02'), g('retro_coin_03')]
TICK, BLIP = g('ui_tick_01'), [g('pep_blip_01'), g('pep_blip_02'), g('pep_blip_03')]


def ring(a, b, gain=.22, coin=0, cg=.4):
    """the skip ring filling from a to b: ticks that speed up, then a coin when it completes"""
    t, k = a, 0
    while t < b - .02:
        add(t, TICK, gain * (.6 + .4 * (t - a) / max(.01, b - a)))
        k += 1; t += max(.045, .11 - .012 * k)
    if coin is not None: add(b, COIN[coin], cg)


# beds: the family dinner, then quiet after the empty chair
t_chair = cut('chair')
track.bed(murmur, 0, t_chair + .1, .16, fr=.25)
track.bed(tone, t_chair, track.total, .22)
add(wt('chair', r'A', 1.3) - .06, fire[:int(1.6 * track.sr)] * .5, .3)   # the candle, close

# hook / rick: Rick talking, you hold the button
add(.03, BLIP[0], .18)
t_so = wt('rick', r'SO', 1.05) - .06
ring(t_so + .1, t_so + 1.0, coin=None)
add(t_so + .05, g('tone_low_down_01'), .12)                              # PATIENCE drains
# gas: fast-forward, the clock spins, then the achievement
t_gone = wt('gas', r'GONE', 1.05) - .06
add(cut('gas'), COIN[0], .4)
add(cut('gas') + .02, g('phaser_up_01'), .18)
for i in range(14): add(cut('gas') + .06 + i * .065, g('clock_ticking')[:2400], .25)
add(t_gone + .02, g('retro_powerup_01'), .32)
# linda: the question, the prompt, the skip
t_see, t_lskip = wt('linda', r'SEEING', 1.3) - .06, wt('linda', r'SKIP', 1.75) - .04
add(cut('linda') + .1, BLIP[1], .18)
add(t_see + .02, BLIP[2], .2)
add(t_lskip, COIN[1], .42)
# brandon
t_exp = wt('brandon', r'EXPLAINING', 1.4) - .06
add(cut('brandon') + .12, BLIP[0], .18)
ring(t_exp + .05, t_exp + .8, coin=2)
# wifi
t_fifth = wt('wifi', r'FIFTH', 1.1) - .06
add(cut('wifi') + .05, BLIP[1], .16)
add(t_fifth + .02, g('ui_error_01'), .25)
ring(t_fifth, t_fifth + .7, coin=0)
# blizzard: Grandma gets cut off mid-word, a side quest appears
t_bskip = wt('blizzard', r'SKIP', 1.35) - .04
add(cut('blizzard') + .05, BLIP[2], .16)
ring(cut('blizzard') + .55, t_bskip, coin=1)
add(t_bskip - .04, g('ui_glitch_01'), .25)
add(t_bskip + .14, g('pep_blip_03'), .2)
# wait / on: the pause menu, the toggle, the chime
t_there = wt('wait', r"THERE'S", .5) - .06
add(cut('wait') + .02, g('tone_high_up_01'), .2)
add(t_there + .01, g('ui_switch_02'), .35)
t_auto = wt('on', r'AUTO-SKIP', 1.75) - .06
t_on = wt('on', r'ON', 2.2)
add(t_on - .02, g('ui_toggle_01'), .45)
add(t_on + .33, g('three_tone_01'), .3)
# year: date card, three skips, faster each
ts = [wt('year', r'RICK', .55) - .05, wt('year', r'LINDA', .78) - .05, wt('year', r'THE', .98) - .05,
      wt('year', r'SKIP', 1.3, 0) - .05, wt('year', r'SKIP', 1.55, 1) - .04, wt('year', r'SKIP', 1.8, 2) - .04]
add(cut('year') + .02, g('swish_02'), .18)
for i, (a, d) in enumerate(zip(ts, [.22, .2, .28, .2, .16, .14])):
    ring(a, a + d, gain=.16, coin=i % 3, cg=.3)
# grey: level up
add(wt('grey', r'GREY', .95) - .05, g('retro_powerup_02'), .3)
# colonoscopy: skip + rare item
t_cskip = wt('colonoscopy', r'SKIP', .95) - .04
ring(cut('colonoscopy') + .25, t_cskip, coin=2)
add(t_cskip + .08, g('power_up_02'), .28)
# gravy: the boat rattles on its saucer
for i in range(4): add(cut('gravy') + .3 + i * .22, g('clink_glass'), .06, -.2)
# chair: the music and the murmur drop out; one low tone
add(t_chair + .02, g('tone_low_down_01'), .14)
# failed / rewind
add(cut('failed') + .25, g('retro_hurt_01'), .3)
add(cut('rewind') + .05, g('ui_error_03'), .22)
add(wt('rewind', r"THERE'S", .85) - .04, g('chirp_ui'), .16)
# kid / college
add(cut('kid') + .2, BLIP[0], .16)
add(wt('kid', r'YOURS', .95) - .02, g('chirp_ui'), .18)
add(cut('college'), COIN[1], .35)
add(cut('college') + .14, g('retro_powerup_03'), .22)
add(wt('college', r'YOU', .85) - .04, BLIP[1], .14)
# dad: skip, the sealed can, RAISE GLASS locked
add(cut('dad'), COIN[2], .28)
add(wt('dad', r'HIS', .85) + .2, g('ui_error_02'), .16)
# off: toggle off, playtime card, the low health beeps
add(cut('off') + .3, g('ui_toggle_02'), .4)
t_total = wt('off', r'TOTAL', 1.0) - .06
add(t_total + .02, g('three_tone_02'), .25)
add(t_total + .4, g('heartbeat_slow'), .2)
# head: knees crack (wood crack), the hotbar
add(cut('head') + .3, g('wood_crack'), .45)
add(wt('head', r'HEAD', .7) - .02, BLIP[2], .16)
# story / end: you get cut off like Grandma; your grandson holds the button
L = [l for l in track.lines if l['shot'] == 'story'][0]
ring(cut('story') + .35, L['end'] - .02, coin=None)
add(L['end'] - .04, g('ui_glitch_02'), .28)
t_holds = wt('end', r'HOLDS', .5) - .06
add(cut('end') + .1, BLIP[0], .14)
ring(t_holds, t_holds + .8, coin=0, cg=.45)

track.write()
