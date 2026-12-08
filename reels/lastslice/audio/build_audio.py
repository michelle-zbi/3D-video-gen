#!/usr/bin/env python3
"""SFX for lastslice (music bed is added later by mix_ig.sh). Cues relative to shots in ../timing.json (+ whisper words in ../voice.json) -> sfx.wav (48 kHz stereo).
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
# ---- beds: room tone everywhere; muffled family dinner around the table until the candles burn down, then a quiet room
bed(S('room_tone'), 0, TOTAL, .24)
bed(el('dinner_room'), 0, cut('candles') + .4, .2, .3, .5)
bed(el('dinner_room'), cut('tupper'), TOTAL, .08, .5, .8)
bed(S('clock_ticking_real'), cut('standoff'), cut('tupper'), .22, .1, .3)
for n in SH[1:]: add(cut(n) - .04, S('whoosh_cut'), .06)
# hook: a soft ding with the POV pill
add(.3, S('ding_soft'), .22)
# stare: the place-setting forks turn toward you (little scrapes), then three forks slide in and away
for k in range(4): add(cut('stare') + .2 + k * .09, S('scrape_wood'), .12, (-1) ** k * .4)
tn = wt('stare', 'NOBODY', 1.3)
add(tn - .05, S('swish_02'), .25)
# fork: creeps in, two hesitant taps, retreats with a swish
tb = wt('fork', 'BACKS', 1.4)
add(tb - .45, el('fork_tap'), .5, .3); add(tb + .05, S('swish_01'), .3, .3)
# polite: fork set down / dish nudged / napkin drop
add(cut('polite') + .4, el('fork_clink'), .55, -.2)
add(wt('polite', 'NO', .95) + .05, el('dish_slide'), .55)
add(wt('polite', "I'M", 1.9) + .25, el('napkin_drop'), .55, .2)
# half: the knife goes down through the crust
add(cut('half') + .7, el('pie_cut'), .75); add(wt('half', 'JUST', 1.3) + .05, S('swish_03'), .15)
# gone: half of you is scooped away; the sad beat on "felt that"
add(cut('gone') + .2, el('scoop_lift'), .6); add(wt('gone', 'FELT', 1.2) - .05, el('tiny_sad'), .35)
# again / quarter / sliver: more cuts, each a bit smaller and quicker
add(cut('again') + .45, el('pie_cut'), .6)
add(wt('quarter', 'THEN', .85), el('pie_cut'), .45, .2)
add(cut('sliver') + .45, el('pie_cut'), .4); add(cut('sliver') + .75, S('card_slide_01'), .35, -.3)
# crumb: long low whoosh on the pull-out
add(cut('crumb') + .1, S('whoosh_low_long'), .25)
# standoff: ticking already runs; a tick on each sub-cut
add(wt('standoff', 'ONE', .7) - .08, S('tick_ui'), .3); add(wt('standoff', 'NOBODY', 1.35) - .08, S('tick_ui'), .3)
# candles: time-lapse crackle + fast clock
add(cut('candles') + .05, el('candle_timelapse'), .5)
# tupper: lid snaps on
add(cut('tupper') + .9, el('lid_snap'), .7)
# label: marker writes PIE, then two underlines
add(cut('label') + .1, el('marker_write'), .55)
add(wt('label', 'UNDERLINED', 1.3) - .05, el('marker_underline'), .55); add(wt('label', 'TWICE', 1.9) - .05, el('marker_underline'), .55)
# pies: four dishes land one after another
for i in range(4): add(cut('pies') + .5 + i * .22, el('pie_land'), .5, -.45 + i * .3)
# loop: every pie empties to its last slice (soft plops), then the end card ding
te = wt('loop', 'EVERY', .2)
for i in range(4): add(te + .12 * i, S('plop'), .18, -.45 + i * .3)
add(L[-1]['end'] + .3, S('ding_soft'), .3)
# tame transients so the IG chain's AAC encode stays under -1 dBTP (same as thermo)
rms = np.sqrt(np.mean(out ** 2)) or 1.; k = 6 * rms; out = k * np.tanh(out / k)
pk = np.abs(out).max() or 1.; out *= 10 ** (-6 / 20) / pk
w = wave.open(os.path.join(HERE, 'sfx.wav'), 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
print('sfx.wav', round(TOTAL, 2), 's')
