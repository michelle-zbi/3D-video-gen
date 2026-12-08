#!/usr/bin/env python3
"""SFX for funeralboat (NO music). Cues relative to shots in ../timing.json -> sfx.wav (48 kHz stereo).
   Shared library: reelkit/lib/sfx.py (assets/sfx, CC0). Ambience beds that the library lacks (sea against a wooden hull,
   surf on sand, distant sobbing, oars, a distant scream, hull creak) were generated once with the ElevenLabs
   sound-generation API into ./el/*.mp3 (cached; see make_el() below)."""
import json, os, subprocess, sys, wave, re
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../reelkit/lib')); import sfx
SR = 48000; R = np.random.default_rng(41)
T = json.load(open(os.path.join(HERE, '..', 'timing.json'))); TOTAL = T['total']; N = int(TOTAL * SR)
L = T['lines']; ORD = [l['shot'] for l in L]
def cut(n): i = ORD.index(n); return 0 if i == 0 else L[i]['start'] - .08
def end(n): i = ORD.index(n); return L[i + 1]['start'] - .08 if i + 1 < len(L) else TOTAL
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
def add(t, x, g=1., pan=0.): sfx.place(out, t, x, gain=g, pan=pan)
def el(name):
    """cached ElevenLabs sfx -> (n,2) float at 48k, peak -1 dBFS"""
    p = os.path.join(HERE, 'el', name + '.mp3')
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 's16le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<i2').astype(np.float64).reshape(-1, 2) / 32767.
    return x / (np.abs(x).max() or 1) * .89
def fade(x, a=.3, r=.5):
    x = x.copy(); n = len(x); na = min(n, int(a * SR)); nr = min(n - na, int(r * SR))
    if na: x[:na] *= np.linspace(0, 1, na)[:, None]
    if nr: x[-nr:] *= np.linspace(1, 0, nr)[:, None]
    return x
def bed(x, a, b, g, fa=.25, fr=.35):
    """loop x from a to b with crossfaded seams"""
    t = a; seg = len(x) / SR
    while t < b:
        d = min(seg, b - t + .3); add(t, fade(x[:int(d * SR)], fa, fr), g); t += max(.5, d - .4)
def lp(x, cf):   # one-pole lowpass, twice (numpy only)
    a = np.exp(-2 * np.pi * cf / SR); y = x.copy()
    for _ in range(2):
        z = np.empty_like(y); p = np.zeros(2)
        for i in range(len(y)): p = (1 - a) * y[i] + a * p; z[i] = p
        y = z
    return y

WAVES, SHORE, SOB, OARS, SCREAM, CREAK = el('waves'), el('shore'), el('sob'), el('oars'), el('scream'), el('creak')
SUNSET = ORD[:ORD.index('dark')]; NIGHT = ORD[ORD.index('cold'):ORD.index('dawn')]; DAWN = ORD[ORD.index('dawn'):]
BEACHY = ['hook', 'woke', 'mom', 'rule', 'fever', 'shout', 'grandma', 'saying', 'why', 'pushing', 'tied', 'feed']

# ---- beds: water everywhere (no dead air), surf on the beach shots, wind at night
bed(WAVES, 0, TOTAL, .32)
for n in BEACHY: bed(SHORE, cut(n), end(n), .38, .08, .12)
bed(sfx.load('wind_night'), cut('cold'), cut('dawn'), .22)
bed(sfx.load('drone_low'), cut('cold'), TOTAL, .2)
bed(sfx.load('horror_ambience'), cut('fog'), cut('dawn'), .16)
# hook: a funeral bell over the launch, the crowd on the beach
add(0, sfx.load('bell_toll_deep'), .55)
add(wt('hook', 'PUSH', 2.2) - .1, sfx.load('bell_toll_short'), .35)
for n in ['hook', 'woke', 'mom', 'rule', 'fever', 'shout', 'pushing', 'feed']: bed(sfx.load('crowd_murmur'), cut(n), end(n), .16)
# soft whoosh on every cut
for n in ORD[1:]: add(cut(n) - .04, sfx.load('whoosh_cut'), .12)
# notdead: eyes open -> heartbeat + sting
add(cut('notdead'), sfx.load('stinger_vibrato_boom'), .5); add(cut('notdead') + .1, sfx.load('heartbeat_deep'), .8)
add(cut('woke') + .1, CREAK[:int(2.5 * SR)], .35)
# mom crying (and later "I could still hear my mom crying")
add(cut('mom'), fade(SOB, .1, .6), .55)
add(cut('crying'), fade(lp(SOB, 1800), .6, 1.0), .32, .3)
add(wt('rule', 'NOT', 1.3), sfx.load('heartbeat_slow'), .5)
# fever: clock-like heartbeat slow
add(cut('fever') + .2, sfx.load('heartbeat_slow_reverb'), .45)
# shout: heartbeat fast + the crowd keeps going
add(cut('shout'), sfx.load('heartbeat_fast'), .8); add(cut('shout') + .6, sfx.load('heartbeat_fast'), .7)
# grandma flashback: soft humming under it
add(cut('grandma'), fade(sfx.load('ghostly_humming')[:int((end('why') - cut('grandma')) * SR)], .6, .8), .16)
# dark: sun goes down -> low boom; cold: hull creak
add(cut('dark'), sfx.load('boom_low'), .45); add(cut('cold') + .2, CREAK, .35)
# paddle: hand in water, then something touches
for k in range(4): add(cut('paddle') + .25 + k * .5, sfx.load('splash_water'), .22)
add(wt('paddle', 'SOMETHING', 1.4), sfx.load('sting_dissonant'), .55)
add(cut('pulled'), sfx.load('splash_water'), .7); add(cut('pulled') + .05, CREAK[:int(1.5 * SR)], .6); add(cut('pulled'), sfx.load('heartbeat_fast_reverb'), .7)
# fog rolls in: wind gust
add(cut('fog'), sfx.load('wind_gust_01'), .45)
add(cut('boat2') + .2, CREAK[int(1 * SR):int(3.5 * SR)], .3)
add(cut('pell'), sfx.load('sting_dissonant'), .4); add(wt('alive', 'STARING', 1.1), sfx.load('heartbeat_deep'), .6)
for k, rx in enumerate(['THE', 'WINNIE', 'KIDS']): add(wt('more', rx, .9 + k), sfx.load('heartbeat_single'), .5)
add(cut('hundreds'), sfx.load('horror_atmos_01')[:int(8 * SR)], .35)
add(cut('silent'), sfx.load('ghost_breath'), .3)
# the glow: deep rumble from below
add(cut('glow'), sfx.load('rumble_deep'), .6); add(cut('drift'), sfx.load('rumble_deep'), .4)
# dawn: hull creak, shore far away; the girl screams
add(cut('dawn'), CREAK[:int(3 * SR)], .3)
add(cut('lookback'), sfx.load('stinger_vibrato_boom'), .45)
add(cut('pushing'), SHORE[:int(3 * SR)], .5); add(cut('pushing') + .3, sfx.load('scrape_wood'), .5)
add(wt('tied', 'SCREAMING', 2.4) - .3, fade(SCREAM, .05, .6), .5)
add(cut('knew'), sfx.load('heartbeat_deep'), .6)
add(cut('truth'), sfx.load('boom_low'), .5)
add(cut('feed'), sfx.load('chanting_creepy')[:int((end('feed') - cut('feed') + .5) * SR)], .18)
add(cut('checked'), sfx.load('heartbeat_slow_reverb'), .6)
# the water turns: rumble + cave-in, then the opening
add(cut('light'), sfx.load('cave_in_rumble'), .55); add(cut('light') + 1, sfx.load('rumble_deep'), .6)
add(cut('underneath'), sfx.load('beast_growl_low_01'), .5); add(cut('underneath'), sfx.load('rumble_deep'), .7)
# mom's boat: oars out of the fog
add(cut('last') - .3, fade(OARS, .3, .6), .6)
add(cut('momboat'), sfx.load('stinger_vibrato_boom'), .5)
add(cut('smile'), sfx.load('heartbeat_deep'), .55)
add(cut('ask'), sfx.load('drone_low'), .35)
add(TOTAL - 1.2, sfx.load('bell_toll_short'), .35)   # loop seam back into the hook's bell
pk = np.abs(out).max() or 1.; out *= 10 ** (-6 / 20) / pk
w = wave.open(os.path.join(HERE, 'sfx.wav'), 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
print('sfx.wav', round(TOTAL, 2), 's')
