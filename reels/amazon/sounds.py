#!/usr/bin/env python3
"""SFX cues for amazon -> audio/sfx.wav. Music bed (Jingle Bells, calm; Kevin MacLeod, CC BY 4.0) comes from mix_ig.sh:
   MUSIC=$PWD/music/beds/jingle_bells_calm.mp3 reelkit/make_reel2.sh amazon
   Rules: .claude/skills/make-reel/sound.md. Every sound comes through track.get(): library first, then the shared cache,
   then one ElevenLabs generation each for the sounds the library has no take on (scanner beep, warehouse, ocean, pour).
   Runners: the scanner beep (every scan, then "time off task"), the camera shutter on both "gorgeous photo"s."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx

track = sfx.Track(__file__)
sr = track.sr
g = track.get
cut, end, wt, add = track.cut, track.end, track.wt, track.add

BEEP = g('barcode_scanner_beep', gen='A single short high electronic beep of a handheld barcode scanner reading a label', dur=0.6)
WARE = g('warehouse_ambience_conveyors', gen='Inside a huge busy warehouse: rumbling conveyor belts, distant forklift beeps, echoing hum', dur=8)
SEA = g('ocean_waves_open_sea', gen='Calm open sea, gentle waves lapping, light wind, no gulls', dur=8)
POUR = g('liquid_pour_plastic_bottle', gen='Liquid pouring steadily into an empty plastic bottle, rising pitch as it fills', dur=2.5)
tone, wind, hum = g('room_tone'), g('wind_night'), g('engine_low_hum_01')

# ---------------------------------------------------------------- sub-cut times (same words scene.html cuts on)
t_hook_dec = wt('hook', r'DECEMBER', 1.72) - .08
t_lie_the = wt('lie', r'THE', 1.26) - .08
t_drive_and = wt('drive', r'AND', 1.28) - .08
t_drive_drive = wt('drive', r'DRIVE', 2.58) - .08
t_jfk_box = wt('jfk8', r'4,000,000', 1.07) - .08
t_jfk_hers = wt('jfk8', r'HERS', 2.12) - .08
t_vest_scan = wt('vest', r'SCANNER', 1.32) - .14
t_hired_nobody = wt('hired', r'NOBODY', .84) - .08
t_tot_the = wt('tot', r'THE', .7) - .08
t_van_300 = wt('van', r'300', 1.23) - .08
t_van_one = wt('van', r'ONE', 1.93) - .08
t_porch_g = wt('porch', r'GORGEOUS', 1.67) - .08
t_ring_watch = wt('ring', r'WATCH', .95) - .08
t_town_so = wt('town', r'SO', .69) - .08
t_prom_the = wt('promote', r'THE', .68) - .08
t_prom_no = wt('promote', r'NO', 1.37) - .08
t_jassy_the = wt('jassy', r'THE', 1.8, nth=1) - .08
t_leo_you = wt('leo', r'YOU', 1.25) - .08
t_earth_not = wt('earth', r'NOT', .95) - .08
t_seller_it = wt('seller', r'IT', 1.67) - .08
t_never_not = wt('never', r'NOT', .66) - .08
t_mom_hold = wt('mom', r'HOLDING', 1.4) - .08
t_end_your = wt('end', r'YOUR', .88) - .08
t_end_g = wt('end', r'GORGEOUS', 2.56) - .08

# ---------------------------------------------------------------- beds (follow the location; each runs .2 s past its cut)
INSIDE = [(0, t_drive_drive), (cut('seller'), t_seller_it), (cut('mom'), cut('end')), (t_end_g, track.total)]   # phone room / living room
OUT = [(t_drive_drive, t_jfk_box), (cut('van'), cut('promote')), (cut('end'), t_end_g)]                       # snowy street
WH = [(t_jfk_box, cut('van')), (cut('promote'), t_prom_the), (t_jassy_the, cut('leo')), (t_seller_it, cut('never'))]
for a, b in INSIDE: track.bed(tone, a, b + .2, .25)
for a, b in OUT: track.bed(wind, a, b + .2, .22)
for a, b in WH: track.bed(WARE, a, b + .2, .3)
track.bed(hum, t_prom_the, t_jassy_the + .2, .12)          # algorithm room, CEO office
track.bed(hum, cut('leo'), cut('earth') + t_earth_not - cut('earth') + .2, .08)  # space: a low hum
track.bed(tone, t_earth_not, cut('seller') + .2, .22)
track.bed(SEA, cut('never'), cut('mom') + .2, .35)

# ---------------------------------------------------------------- hits
# hook: the date lands (pop + low hit on "twenty-seventh")
add(wt('hook', r'27TH|TWENTY', 2.27), g('slam_short'), .4)
add(wt('hook', r'27TH|TWENTY', 2.27), g('boom_low'), .3)
# lie: "arriving tomorrow" chime, then the sad truck
add(cut('lie') + .1, g('ding_soft'), .35)
add(t_lie_the + .3, g('tone_low_down_01'), .3)
# drive: certified (stamp-ish pop), since 2011 (coin), the car
add(wt('drive', r'CERTIFIED', .57), g('pop_cartoon'), .3)
add(t_drive_and + .1, g('retro_coin_01'), .3)
add(t_drive_drive, g('engine_circular_01'), .3)
# jfk8: reveal shimmer on the boxes, a footstep echo in the aisle
add(t_jfk_box + .05, g('shimmer_sparkle'), .25)
# vest: the throw (swish), the catch, the scanner beep
add(cut('vest') + .15, g('swish_02'), .35)
add(cut('vest') + .9, g('cloth_rustle_01'), .35)
add(t_vest_scan + .25, BEEP, .4)
# hired: HIRED stamp
add(wt('hired', r'HIRED', 1.68), g('slam_short'), .45)
add(wt('hired', r'HIRED', 1.68) + .02, g('retro_powerup_01'), .25)
# tot: restroom door, then the scanner logs it
add(cut('tot') + .3, g('creak_door_short_01'), .3)
add(t_tot_the + .5, BEEP, .45)
add(t_tot_the + .62, g('buzz_wrong'), .3)
# van: van door, boxes thud in, the bottle
add(cut('van') + .25, g('lid_thud'), .3)
for i in range(4): add(t_van_300 + .05 + i * .14, g(f'hit_generic_0{i % 4 + 1}'), .22, (i % 2 - .5) * .4)
add(t_van_one + .2, g('ui_pluck_01'), .3)
# porch: the throw, the box lands, the camera shutter
add(cut('porch') + .3, g('swish_03'), .35)
add(cut('porch') + 1.0, g('soft_impact_heavy_01'), .45)
add(t_porch_g, g('camera_shutter'), .5)
# ring: doorbells ping, then the pour behind the minivan
for i in range(3): add(cut('ring') + .15 + i * .22, g('ui_glass_01'), .2, (i - 1) * .5)
add(t_ring_watch + .35, POUR, .35)
# town: "still no gift" sad blip, vans whoosh past
add(cut('town') + .2, g('buzz_wrong'), .25)
add(t_town_so + .2, g('whoosh_air'), .3)
# promote: rate ticks up, promotion dings
for i in range(5): add(t_prom_the + .1 + i * .12, g('pep_blip_01' if i % 2 else 'pep_blip_02'), .25)
add(t_prom_no + .1, g('tone_low_down_01'), .25)
# jassy: CEO (power-up), the old CEO's scanner beep
add(wt('jassy', r'CEO', 1.12), g('retro_powerup_01'), .3)
add(wt('jassy', r'CEO', 1.12), g('boom_mid'), .25)
add(t_jassy_the + .4, BEEP, .35)
# leo: satellites (phaser), boxes appear all over the planet
add(cut('leo') + .1, g('phaser_up_01'), .2)
add(t_leo_you + .1, g('shimmer_sparkle'), .3)
# earth: 0 results
add(t_earth_not + .2, g('ui_error_02'), .35)
# wait: the realisation
add(cut('wait') + .02, g('boom_low'), .4)
add(cut('wait') + .02, g('riser_2s'), .12)
# seller: the red box on the listing, the empty shelf
add(cut('seller') + .3, g('ui_maximize_01'), .3)
add(t_seller_it + .1, g('tone_low_down_01'), .3)
# never: ship horn-ish low boom, you reach
add(cut('never') + .05, g('boom_low'), .2)
# mom: TV news sting, the card
add(cut('mom') + .1, g('ui_bong_01'), .3)
add(t_mom_hold + .15, g('card_slide_01'), .3)
# end: the van pulls up, the throw, the box lands, the shutter (same as porch)
add(cut('end') + .1, g('engine_circular_02'), .25)
add(t_end_your + .4, g('swish_03'), .35)
add(t_end_your + 1.15, g('soft_impact_heavy_01'), .45)
add(t_end_g, g('camera_shutter'), .5)

track.whooshes(g=.05)
track.write()
