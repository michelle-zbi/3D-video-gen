#!/usr/bin/env python3
"""SFX for thermo (NO music). Cues relative to shots in ../timing.json (+ whisper words in ../voice.json) -> sfx.wav (48 kHz stereo).
   Shared library: reelkit/lib/sfx.py (assets/sfx, CC0). Sounds the library lacks (teeth chatter, thermostat beeps, fan whir,
   melting sizzle, cat splat, blizzard window, ice chipping, heaters clicking on, power-down, tape rip, beach waves, arctic wind,
   thunder crack, popcorn burst, snuggle) were generated once with the ElevenLabs sound-generation API into ./el/*.mp3 by gen_el.py
   (cached). Room tone runs under everything (no silent gaps); each scene gets its own bed (HVAC hum, night, blizzard, beach, storm)."""
import json, os, subprocess, sys, wave, re
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../reelkit/lib')); import sfx
SR = 48000
T = json.load(open(os.path.join(HERE, '..', 'timing.json'))); TOTAL = T['total']; N = int(TOTAL * SR)
L = T['lines']; ORD = [l['shot'] for l in L]
def cut(n): i = ORD.index(n); return 0 if i == 0 else L[i]['start'] - .08
def end(n): i = ORD.index(n); return L[i + 1]['start'] - .08 if i + 1 < len(L) else TOTAL
def lend(n): return L[ORD.index(n)]['end']
VJ = json.load(open(os.path.join(HERE, '..', 'voice.json')))
WD = [(w['word'].strip().strip('.,!?":').upper(), w['start']) for sg in VJ['segments'] for w in sg['words']]
def wt(shot, rx, d=.5, nth=0):
    i = ORD.index(shot); a = L[i]['start'] - .2; b = L[i]['end'] + .05; k = 0
    for w, s0 in WD:
        if a <= s0 <= b and re.match(rx + '$', w):
            if k == nth: return s0
            k += 1
    return cut(shot) + d
out = np.zeros((N, 2))
def add(t, x, g=1., pan=0.): sfx.place(out, max(0, t), x, gain=g, pan=pan)
def S(n): return sfx.load(n)
def el(name):
    p = os.path.join(HERE, 'el', name + '.mp3')
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 's16le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<i2').astype(np.float64).reshape(-1, 2) / 32767.
    return x / (np.abs(x).max() or 1) * .89
def fade(x, a=.3, r=.5):
    x = x.copy(); n = len(x); na = min(n, int(a * SR)); nr = min(n - na, int(r * SR))
    if na: x[:na] *= np.linspace(0, 1, na)[:, None]
    if nr: x[-nr:] *= np.linspace(1, 0, nr)[:, None]
    return x
def seg(x, a, b=None): return x[int(a * SR):(int(b * SR) if b is not None else None)]
def bed(x, a, b, g, fa=.25, fr=.35):
    t = a; sg = len(x) / SR
    while t < b - .05:
        d = min(sg, b - t + .3); add(t, fade(x[:int(d * SR)], fa, fr), g); t += max(.5, d - .4)
def lpf(x, cf):
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR); F *= (1 / (1 + (f / cf) ** 4))[:, None]; return np.fft.irfft(F, len(x), axis=0)


SH = ORD
# ---- beds: room tone everywhere; per-scene ambience
bed(S('room_tone'), 0, TOTAL, .26)
bed(S('mains_hum'), 0, cut('sneak'), .08)
bed(S('crickets_night'), cut('sneak'), cut('melt'), .16)
bed(el('window_wind'), wt('window', 'SNOW', 1.75) - .3, cut('heaters'), .3, .2, .3)
bed(S('wind_night'), cut('frozen'), cut('heaters'), .16)
bed(S('crickets_night'), cut('blackout'), cut('tape'), .14)
bed(el('beach_waves'), cut('beach'), cut('igloo'), .3, .1, .2)
bed(el('arctic_wind'), cut('igloo'), cut('cloud'), .3, .1, .2)
bed(S('rain_loop_light'), cut('cloud') + .6, cut('bed'), .3, .4, .2)
bed(S('warm_room'), cut('bed'), TOTAL, .22, .2, .1)
for n in SH[1:]: add(cut(n) - .04, S('whoosh_cut'), .07)
BEEP = el('thermo_beep')
# hook: chattering teeth, beep on the 72 insert, cloth rustle on the hoodies
add(.02, el('teeth_chatter'), .5); add(wt('hook', "IT'S", 1.25) - .05, BEEP, .35); add(wt('hook', 'WEARING', 2.3) - .25, S('cloth_rustle_02'), .35); add(wt('hook', 'HOODIES', 2.8) - .1, S('pop_cartoon'), .3)
# up: beep +1, sweat drips
add(cut('up') + .55, BEEP, .5); add(wt('up', 'SWEATING', 1.6) - .1, S('plop'), .25); add(wt('up', 'SHIRT', 2.0), S('plop'), .2, .3)
# fan: click + whir; she glares
add(cut('fan') + .3, S('ui_switch_02'), .5); add(cut('fan') + .35, el('fan_whir'), .5); add(wt('fan', 'GLARING', 2.0) - .1, S('ui_error_02'), .2)
# sneak: tiptoes, then frantic beeping up to 90
for k in range(4): add(cut('sneak') + .2 + k * .3, S(f'footstep_carpet_0{k + 1}'), .3)
tc = wt('sneak', 'CRANKS', 1.25) - .15
for k in range(6): add(tc + k * .09, BEEP[:int(.15 * SR)], .35)
# melt: sizzle, drip, splat + meow
add(cut('melt') + .05, el('sizzle_melt'), .45); add(wt('melt', 'ICE', 1.4), S('plop'), .3); add(wt('melt', 'CAT', 2.6) + .1, el('cat_splat'), .6)
# window: thrown open, blizzard
add(cut('window') + .25, S('door_open_02'), .4); add(wt('window', 'SNOW', 1.75) - .2, S('wind_gust_02'), .55)
# frozen: ice creak; chip chip chip
add(cut('frozen') + .1, S('glass_impact_light_02'), .25); add(wt('frozen', 'YOU', 1.3) - .1, el('ice_chip'), .6)
# heaters: seven clicks + hum
add(cut('heaters') + .02, el('heater_on'), .6)
# blackout: power down + BZZT
add(cut('blackout') + .28, el('power_down'), .75); add(cut('blackout') + .32, S('ui_glitch_02'), .3)
# neighbors: knock, door, flashlight clicks
add(cut('neighbors') - .2, S('knock_door_x3'), .4); add(cut('neighbors') + .15, S('door_open_01'), .4); add(cut('neighbors') + .5, S('ui_click_01'), .35); add(cut('neighbors') + .62, S('ui_click_02'), .35, .3)
# tape: rip, then two pops for the sides
add(cut('tape') + .05, el('tape_rip'), .6); add(wt('tape', 'HER', 1.6, 0) - .05, S('pop_cartoon'), .35, -.3); add(wt('tape', 'YOUR', 2.1) - .05, S('pop_cartoon'), .35, .3)
# beach: beep 95, seagull in the waves bed; igloo: beep 40, penguin squeak
add(cut('beach') + .05, BEEP, .35); add(cut('igloo') + .05, BEEP, .35); add(wt('igloo', 'PENGUIN', 2.4) - .2, S('squeak_toy'), .45)
# cloud: rumble, rain starts; popcorn: crack + burst
add(cut('cloud') + .2, fade(seg(S('rain_long_thunder'), 0, 2.0), .1, .4), .3)
tl = wt('popcorn', 'LIGHTNING', 1.1) - .05; add(tl, el('thunder_crack'), .8); add(tl + .08, el('popcorn_burst'), .7)
# bed: creak; middle: scoot rustle, snuggle; whisper: soft, then a tiny sting on "freezing"
add(cut('bed') + .1, S('creak_wood_squeak_01'), .3); add(cut('middle') + .2, S('cloth_rustle_01'), .4); add(cut('middle') + .7, el('snuggle'), .45)
add(wt('middle', 'PERFECT', 2.2) - .1, S('shimmer_sparkle'), .35)
add(wt('whisper', 'FREEZING', 1.9) + .2, el('teeth_chatter'), .4); add(lend('whisper') + .3, S('ui_pluck_01'), .25)
# loop seam: teeth chatter tail runs into the hook
add(TOTAL - .6, fade(el('teeth_chatter')[:int(.6 * SR)], .3, .02), .25)
# tame transients so the IG chain's AAC encode stays under -1 dBTP
rms = np.sqrt(np.mean(out ** 2)) or 1.; k = 6 * rms; out = k * np.tanh(out / k)
pk = np.abs(out).max() or 1.; out *= 10 ** (-6 / 20) / pk
w = wave.open(os.path.join(HERE, 'sfx.wav'), 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
print('sfx.wav', round(TOTAL, 2), 's')
