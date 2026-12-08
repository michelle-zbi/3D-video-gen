#!/usr/bin/env python3
"""SFX for thankful (NO music). Cues relative to shots in ../timing.json -> sfx.wav (48 kHz stereo).
   Shared library: reelkit/lib/sfx.py (assets/sfx, CC0). Sounds the library lacks (dinner ambience, fork drops, chair scrape,
   poof, floor creak, muffled scraping + a muffled dinner under the floor, gasps, crying, gravy drips...) were generated once with
   the ElevenLabs sound-generation API into ./el/*.mp3 by gen_el.py (cached). Room tone runs under everything (no silent gaps)."""
import json, os, subprocess, sys, wave, re
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../reelkit/lib')); import sfx
SR = 48000; R = np.random.default_rng(29)
T = json.load(open(os.path.join(HERE, '..', 'timing.json'))); TOTAL = T['total']; N = int(TOTAL * SR)
L = T['lines']; ORD = [l['shot'] for l in L]
def cut(n): i = ORD.index(n); return 0 if i == 0 else L[i]['start'] - .08
def end(n): i = ORD.index(n); return L[i + 1]['start'] - .08 if i + 1 < len(L) else TOTAL
def lend(n): return L[ORD.index(n)]['end']
VJ = json.load(open(os.path.join(HERE, '..', 'voice.json')))
WD = [(w['word'].strip().strip('.,!?"').upper(), w['start']) for sg in VJ['segments'] for w in sg['words']]
def wt(shot, rx, d=.5, nth=0):
    i = ORD.index(shot); a = L[i]['start'] - .2; b = L[i]['end'] + .05; k = 0
    for w, s0 in WD:
        if a <= s0 <= b and re.match(rx, w):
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
def pitch(x, r):
    n = int(len(x) / r); t = np.arange(n) * r; return np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in range(2)], 1)

POOF, FORK, FORKS, CHAIR = fade(el('poof'), .02, .2), el('fork_drop'), el('forks_drop_many'), el('chair_scrape')
DIN, CLINK, UNDER = el('dinner_ambience'), el('cutlery_clink'), lpf(el('under_dinner'), 1200)
def poof(t, g=.8): add(t - .05, POOF, g); add(t, S('shimmer_sparkle'), .22)

# ---- beds: room tone under everything; warm dinner chatter until Mom vanishes; dread after
bed(S('room_tone'), 0, TOTAL, .22)
DINING_WARM = ['hook', 'poof', 'table', 'cranberry', 'me', 'junie', 'turn']
for n in DINING_WARM: bed(DIN, cut(n), end(n), .26, .08, .15)
add(cut('dale'), fade(seg(DIN, 2, 2 + wt('dale', 'HE', 1.3, 1) - cut('dale')), .05, .2), .24)
add(cut('mocked'), fade(seg(DIN, 4, 4 + wt('mocked', 'EVEN', 1.1) - cut('mocked')), .05, .2), .24)
bed(fade(seg(CLINK, 0, 3.5), .1, .3), cut('breath') - .2, cut('breath') + .1, .12)
bed(el('wind_suburb'), wt('dale', 'HE', 1.3, 1) - .1, end('dale'), .3, .05, .2)
bed(el('wind_suburb'), cut('hendersons'), end('hendersons'), .3, .05, .2)
bed(el('classroom'), cut('kids'), end('kids'), .22, .05, .15)
bed(el('classroom'), wt('mocked', 'EVEN', 1.1) - .1, end('mocked'), .2, .05, .15)
bed(S('drone_low'), cut('silent'), cut('ask') + 1.5, .14)
bed(S('horror_ambience'), cut('see'), cut('back'), .12)
bed(S('horror_ambience'), cut('but'), TOTAL, .12)
# the dinner under the floor (muffled), every time we go down there or listen for it
for a, b, g in [(wt('where', 'LOTS', 2.2) - .1, end('where'), .4), (cut('scrape'), end('stop'), .18), (wt('stop', 'LIKE', 1.1) - .1, end('stop'), .3),
                (wt('whisper', 'AND', 1.9) - .1, end('whisper'), .38), (cut('voice'), end('last'), .26)]: bed(UNDER, a, b, g, .3, .4)
for n in ORD[1:]: add(cut(n) - .04, S('whoosh_cut'), .08)

# hook: a glass clink for the toast, then the turkey goes POOF on "disappears"
add(.02, S('clink_glass'), .5); add(.05, fade(seg(CLINK, .5, 2.0), .02, .3), .35)
poof(wt('hook', 'DISAPPEARS', 1.9) - .05, .9)
# poof: the phone
poof(wt('poof', 'POOF', 1.4) - .02, .9); add(wt('poof', 'FOREVER', 2.2), S('sting_dissonant'), .18)
# table: careful cutlery, a cough
add(cut('table') + .2, fade(seg(CLINK, 0, 2.2), .05, .4), .35); add(cut('table') + 1.4, S('cough_01'), .2, .4)
# dale: his hair goes poof
poof(cut('dale') + wt('dale', 'HE', 1.3, 1) - cut('dale') - .35, .75)
# ray: eats alone, tv-dinner fork; "my wife" goes poof
add(cut('ray') + 1.05, POOF, .55); add(wt('ray', "HE'S", 1.6) + .1, S('eating_01'), .35); add(wt('ray', "HE'S", 1.6), fade(S('clock_ticking_real')[:int(1.6 * SR)], .1, .3), .3)
# cranberry: grandpa's spoon tap, the empty dish
add(cut('cranberry') + .3, S('clink_glass'), .3); add(wt('cranberry', "NOBODY'S", 2.2), S('shimmer_sparkle'), .25); add(wt('cranberry', '1987', 3.6), S('sting_dissonant'), .16)
# hendersons: tent canvas + campfire
add(cut('hendersons'), fade(el('tent_flap'), .2, .5), .35); bed(S('fire_crackling'), cut('hendersons'), end('hendersons'), .3, .1, .2)
# kids: papers rustle
add(cut('kids') + .2, S('book_flip_01'), .4); add(cut('kids') + .7, S('book_flip_02'), .35)
# me / mocked: "pass."  then cousins laughing
add(wt('me', 'PASS', 1.9) - .05, S('ui_pluck_01'), .3)
add(cut('mocked') + .05, el('kids_laugh_pass'), .5)
# junie: giggle; mom: practising (soft rustle); turn: chair scrape as Junie climbs up
add(cut('junie') + .3, fade(S('children_giggling')[:int(1.6 * SR)], .05, .4), .35)
add(cut('mom') + .2, S('cloth_rustle_01'), .3)
add(wt('turn', 'THURSDAY', .1), S('clock_ticking_real')[:int(.9 * SR)], .25); add(wt('turn', 'JUNIE', 2.0) + .1, seg(CHAIR, 0, .9), .35)
# breath: twenty people inhale; heartbeat; the point: one heartbeat on "I'm"
add(cut('breath') + .05, S('breath_soft'), .5); add(cut('breath') + .4, S('heartbeat_single'), .5)
add(wt('point', "I'M", 1.5) - .2, S('heartbeat_deep'), .45)
# fork: POOF + the fork hits the plate; sting
poof(cut('fork') + .1, .7); add(cut('fork') + .5, FORK, .85); add(cut('fork') + .55, S('sting_dissonant'), .3); add(wt('fork', 'STILL', 2.4), S('heartbeat_slow'), .4)
# gravy drips
add(cut('gravy') + .1, el('gravy_drip'), .6)
# silent: nothing but the clock and a heart
add(cut('silent'), fade(S('clock_ticking_real')[:int((end('silent') - cut('silent')) * SR)], .05, .2), .4); add(cut('silent') + .3, S('heartbeat_slow'), .4)
# junie2 / see: a faint humming only Junie hears
add(wt('junie2', 'WHY', 1.4), fade(S('ghostly_humming')[:int(2.6 * SR)], .4, .6), .16)
add(cut('see') + .1, S('ghost_breath'), .25)
# where: down through the floor
add(wt('where', 'LOTS', 2.2) - .2, S('whoosh_low_long'), .4)
# lift: the tablecloth
add(cut('lift') + .1, el('tablecloth_lift'), .6)
# scrape: a fork scraping a plate under the floor
add(cut('scrape') + .2, lpf(el('under_scrape'), 1600), .8)
# stop: the scraping stops; a long floor creak, heart
add(wt('stop', 'LIKE', 1.1) - .1, el('floor_creak'), .5); add(wt('stop', 'LISTENING', 1.9), S('heartbeat_deep'), .5)
# think / words
add(cut('think') + .1, fade(S('clock_ticking_real')[:int(2.8 * SR)], .1, .3), .3)
for k, w in enumerate(['WHATEVER', 'EVEN', 'PLATE']): add(cut('words') + .02 + k * .35, S('pop_cartoon'), .3)
# stand: chair scrape; say: the hit after the line
add(cut('stand') + .05, CHAIR, .8); add(cut('stand') + .6, S('heartbeat_fast'), .4)
add(lend('say') + .05, S('stinger_vibrato_boom'), .5)
# gasp: twenty forks + a gasp
add(cut('gasp') + .05, FORKS, .85); add(cut('gasp') + .02, el('gasp_crowd'), .5)
# gone: being gone goes poof
poof(wt('gone', 'POOF', 1.0) - .02, .95); add(wt('gone', 'POOF', 1.0), S('boom_low'), .35)
# back: hug + squeak
add(wt('back', 'SQUEEZING', 1.7) + .25, el('hug_squeak'), .55); add(cut('back') + .1, S('cloth_rustle_02'), .4)
# ice: frost, a cold breath
add(cut('ice') + .05, S('shimmer_sparkle'), .3); add(cut('ice') + .3, S('ghost_breath'), .3); add(wt('ice', 'DIRT', 1.6), S('sting_dissonant'), .2)
# cry
add(cut('cry'), fade(el('family_cry'), .1, .6), .45)
# but / whisper / voice
add(wt('but', 'SHE', 1.3), el('floor_creak'), .35)
add(cut('whisper') + .1, S('breath_soft'), .35)
add(cut('voice') + .15, el('floor_creak'), .45); add(wt('voice', 'UNCLE', 1.5), S('rumble_deep'), .3)
# lynn: a cold stinger under her line
add(cut('lynn') + .02, S('sting_dissonant'), .3); add(cut('lynn'), S('heartbeat_slow_reverb'), .35)
# empty: Ray's poof + his fork
poof(cut('empty'), .8); add(cut('empty') + .4, FORK, .7)
# last: the under-dinner cutlery, a faint hum; ask: low drone
add(cut('last') + .1, lpf(fade(seg(CLINK, 0, 2.0), .1, .5), 900), .5)
add(cut('ask'), S('drone_low')[:int(3 * SR)], .25)
# loop seam: dinner murmur returns for the hook frame
add(TOTAL - 1.4, fade(seg(DIN, 0, 1.4), .6, .02), .24); add(TOTAL - .12, S('clink_glass'), .3)
# tame transients (fork clatter) so the IG chain's AAC encode stays under -1 dBTP
rms = np.sqrt(np.mean(out ** 2)) or 1.; k = 6 * rms; out = k * np.tanh(out / k)
pk = np.abs(out).max() or 1.; out *= 10 ** (-6 / 20) / pk
w = wave.open(os.path.join(HERE, 'sfx.wav'), 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
print('sfx.wav', round(TOTAL, 2), 's')
