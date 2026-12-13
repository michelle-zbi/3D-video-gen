#!/usr/bin/env python3
"""SFX cues for figuring -> audio/sfx.wav (bar-scene music is mixed in here; render with MUSIC=none).
   Rules: .claude/skills/make-reel/sound.md. Every sound comes from the shared library through track.get().
   Beds follow the location: bar chatter (bar shots), office room tone (office / slide / studio shots),
   street (rent, rent2, the aerial in owns). Hits are one or two per shot, on the word the scene cuts or pops on."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx

track = sfx.Track(__file__)
sr = track.sr
g = track.get
cut, end, wt, add = track.cut, track.end, track.wt, track.add

# ---------------------------------------------------------------- sub-cut times (same words scene.html cuts on)
t_dad_gw = wt('dad', r'IN', 1.25, nth=1) - .08          # office -> Greenwich house
t_deck_email = wt('deck', r'EMAIL', 1.25) - .08         # bar laptop -> the slide
t_asset_burn = wt('asset', r'\$4,200', .95) - .08       # second slide row
t_asset_one = wt('asset', r'ONE', 1.95) - .08           # bracelet close-up (in the bar)
t_owns_the = wt('owns', r'THE', 1.0) - .06              # aerial -> the studio
t_owns_and = wt('owns', r'AND', 1.55) - .06             # studio -> the bar

# ---------------------------------------------------------------- beds (each runs .2 s past its cut so the crossfades overlap)
murmur, tone, hum = g('crowd_murmur'), g('room_tone'), g('mains_hum')
BAR = [(cut('hook'), cut('rent')), (cut('enough'), t_deck_email), (t_asset_one, cut('buy')),
       (t_owns_and, cut('rent2')), (cut('stool'), cut('pays')), (cut('end'), track.total)]
OFFICE = [(cut('dad'), cut('enough')), (t_deck_email, t_asset_one), (cut('buy'), cut('owns')),
          (t_owns_the, t_owns_and), (cut('layoff'), cut('stool')), (cut('pays'), cut('end'))]
STREET = [(cut('rent'), cut('dad')), (cut('owns'), t_owns_the), (cut('rent2'), cut('layoff'))]
for a, b in BAR:                                        # quiet bar: low chatter over room tone
    track.bed(murmur, a, min(b + .2, track.total), .22)
    track.bed(tone, a, min(b + .2, track.total), .18)
for a, b in OFFICE:                                     # office: room tone + a faint light hum
    track.bed(tone, a, b + .2, .28)
    track.bed(hum, a, b + .2, .05)
for a, b in STREET:                                     # street: no street/traffic ambience in the library; thin crowd + tone
    track.bed(murmur, a, b + .2, .14)
    track.bed(tone, a, b + .2, .2)

# ---------------------------------------------------------------- hits
tick = sfx.fade(sfx.seg(g('clock_ticking_real'), 0, 1.4, sr), .05, .5, sr)

# hook: the 14:00 timer pops on "fourteen"
add(wt('hook', r'FOURTEEN', 1.16), g('pop_cartoon'), .35)
add(wt('hook', r'FOURTEEN', 1.16) + .05, tick, .2)
# spritz: glass on the table, $19 pops; "40 HRS?!" with her fist up
add(cut('spritz') + .2, g('clink_glass'), .35)
add(cut('spritz') + .5, g('retro_coin_01'), .3)
add(wt('spritz', r'NOBODY', 1.8) - .1 + .5, g('swish_02'), .3)
# ask: her air quotes on "figuring"
add(wt('ask', r'FIGURING', 1.1), g('ui_pluck_01'), .4)
add(wt('ask', r'FIGURING', 1.1) + .12, g('ui_pluck_02'), .4)
# rent: a car on Perry Street, the $4,200 cheque pops
add(cut('rent') + .1, g('honk_horn'), .12, -.4)
add(cut('rent') + .3, g('retro_coin_02'), .32)
# dad: the big house in Greenwich
add(t_dad_gw + .05, g('shimmer_sparkle'), .28)
# enough: BROKE pops while she waves you off; then you look down at the vest
add(cut('enough') + 1.0, g('buzz_wrong'), .3)
add(wt('enough', r"YOU'?RE", 1.75), g('tone_low_down_01'), .3)
# logic: the lightbulb
add(wt('logic', r'PRIVATE', .55) + .02, g('ui_switch_01'), .35)
add(wt('logic', r'PRIVATE', .55) + .06, g('ding_soft'), .32)
# deck: you type on the laptop; the slide comes up on "email"
for i in range(7):
    add(cut('deck') + .25 + i * .11, g(f'ui_click_soft_0{i % 3 + 1}'), .22, .15)
add(t_deck_email, g('ui_maximize_01'), .3)
# asset: the slide rows pop in, then the gold bracelet
add(cut('asset') + .02, g('pep_blip_01'), .3)
add(t_asset_burn + .02, g('pep_blip_02'), .3)
add(t_asset_one + .05, g('shimmer_sparkle'), .3)
# buy: handshake, then the ACQUIRED stamp + camera shake on "acquired"
add(cut('buy') + .2, g('cloth_rustle_01'), .25)
add(wt('buy', r'ACQUIRED', .57), g('slam_short'), .5)
add(wt('buy', r'ACQUIRED', .57), g('boom_low'), .3)
# cuts: COSTS (scissors) / therapist LAID OFF / the studio lights go out / matcha -> the Folgers can drops
t1 = wt('cuts', r'THE', .75) - .06
t2 = wt('cuts', r'SOLIDCORE', 1.6) - .08
t3 = wt('cuts', r'THE', 2.45, nth=1) - .06
add(cut('cuts') + .1, g('knife_slice_01'), .3)
add(t1 + .25, g('ui_error_02'), .3)
add(t2 + .4, g('ui_switch_02'), .35)
add(t2 + .42, g('phaser_down_01'), .2)
add(t3 + .57, g('metal_impact_light_01'), .45)
add(t3 + .57, g('soft_impact_heavy_01'), .4)
# job: 40 HRS pops on "forty", a clock under it
add(wt('job', r'FORTY', 1.05) - .03, g('pop_cartoon'), .3)
add(wt('job', r'FORTY', 1.05), tick, .18)
# good: she types fast, the chart goes up
for i in range(9):
    add(cut('good') + .05 + i * .065, g(f'ui_click_soft_0{i % 3 + 1}'), .2, .1)
add(cut('good') + .45, g('tone_high_up_01'), .3)
# vp: VP pops; dad carries his box out, FIRED
add(cut('vp') + .3, g('retro_powerup_01'), .28)
t_vp2 = wt('vp', r'BY', 1.0, nth=1) - .08
add(t_vp2 + .55, g('punch_heavy_01'), .35)
# owns: HERS pops three times (aerial, studio, bar)
for k, t in enumerate([cut('owns'), t_owns_the, t_owns_and]):
    add(t + .12, g(f'retro_coin_0{k + 1}'), .3)
# rent2: the FOR RENT sign, $9,000 pops
add(cut('rent2') + .2, g('honk_horn'), .1, .4)
add(wt('rent2', r'\$9,000', 1.2), g('boom_mid'), .3)
# layoff: the Zoom opens, then every tile flips to LAID OFF from "lays" (8 tiles, .07 s apart), shake at +.3
add(wt('layoff', r'AND', .95) - .06, g('ui_open_01'), .28)
tl = wt('layoff', r'LAYS', 1.15)
for j in range(8):
    add(tl + j * .07, g(f'ui_click_0{j % 3 + 1}'), .26, (j % 3 - 1) * .3)
add(tl + .3, g('boom_low'), .28)
# stool: the camera pans to the guy on the next stool
add(wt('stool', r'SO', 1.55) - .08, g('creak_wood_squeak_01'), .3)
# herdad: his air quotes (same sound as hers)
add(wt('herdad', r'FIGURING', .8), g('ui_pluck_01'), .4)
add(wt('herdad', r'FIGURING', .8) + .12, g('ui_pluck_02'), .4)
# pays: she hands over the cheque, $4,200 pops (same coin as rent)
add(cut('pays') + .15, g('card_slide_01'), .3)
add(wt('pays', r'\$4,200', .4), g('retro_coin_02'), .32)
# end: the 14:00 timer again, same pop + clock as the hook
add(wt('end', r'FOURTEEN', .45), g('pop_cartoon'), .35)
add(wt('end', r'FOURTEEN', .45) + .05, tick, .2)

# ---------------------------------------------------------------- music: only in the bar (owner, 2026-12-13: a bed, but
# not under the whole video). "Backbay Lounge", Kevin MacLeod, CC BY 4.0, gitignored music/beds/. It plays as the bar's
# own music: in for the date, out when the story leaves the bar (rent, dad), back for "enough" until the slide comes
# up, silent through the deal and the layoffs, and back for the bar-stool ending. The song position keeps running
# while it is out, so it comes back further along, as if it never stopped. Render with MUSIC=none.
from pathlib import Path
SONG = Path(__file__).resolve().parents[2]/'music/beds/backbay_lounge.mp3'
def song(t_in, t_out, gain=.6, fin=.25, fout=.5):
    x = sfx._decode(str(SONG), sr)[int((20 + t_in)*sr):int((20 + t_out)*sr)]
    add(t_in, sfx.fade(x, fin, fout, sr), gain)
if SONG.exists():
    song(0, cut('rent') + .3, fin=.05)
    song(cut('enough'), t_deck_email + .3)
    song(cut('stool') - .1, track.total, fout=.8)
else:
    print('sounds: no', SONG, '- no music in the bar scenes')

track.whooshes(g=.05)
track.write()
