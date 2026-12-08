#!/usr/bin/env python3
"""SFX for blessyou (NO music). Cues relative to shots in ../timing.json -> sfx.wav (48 kHz stereo).
   Shared library: reelkit/lib/sfx.py (assets/sfx, CC0). Sounds the library lacks (sneezes, the crowd's "bless you!",
   a wet giant's breathing, an empty car idling, cracking windows, pepper, a sock drawer) were generated once with the
   ElevenLabs sound-generation API into ./el/*.mp3 by gen_el.py (cached).
   Built sneezes: Milo's cannon (el sneeze_kid + a low cannon thump), the hundred sneezes inside its mouth (60 pitched
   copies of the kid sneezes in a reverb cave + el sneezes_many), the thing's window-cracking sneeze (kid CHOO pitched
   down to 0.45 + el sneeze_monster + boom + glass)."""
import json, os, subprocess, sys, wave, re
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../reelkit/lib')); import sfx
SR = 48000; R = np.random.default_rng(53)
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
def add(t, x, g=1., pan=0.): sfx.place(out, t, x, gain=g, pan=pan)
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
    while t < b:
        d = min(sg, b - t + .3); add(t, fade(x[:int(d * SR)], fa, fr), g); t += max(.5, d - .4)
def lpf(x, cf):   # FFT lowpass with a soft knee
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR); F *= (1 / (1 + (f / cf) ** 4))[:, None]; return np.fft.irfft(F, len(x), axis=0)
def pitch(x, r):  # resample: r < 1 = lower + slower
    n = int(len(x) / r); t = np.arange(n) * r; return np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in range(2)], 1)
def verb(x, dur=2.2, decay=2.6, mix=.5):
    n = int(dur * SR); ir = R.standard_normal((n, 2)) * np.exp(-np.arange(n) / SR * decay)[:, None]; ir = lpf(ir, 3000); ir /= np.abs(ir).sum(0) ** .5 * 6
    m = len(x) + n; y = np.stack([np.fft.irfft(np.fft.rfft(x[:, c], m) * np.fft.rfft(ir[:, c], m), m) for c in range(2)], 1)
    o = np.zeros((m, 2)); o[:len(x)] += x * (1 - mix); o += y * mix * 2.5; return o
def norm(x, pk=.89): return x / (np.abs(x).max() or 1) * pk

KID, KID2 = el('sneeze_kid'), el('sneeze_kid2')
CHOO = seg(KID, 1.35, 2.3); CHOO_AT = .05            # the CHOO of the big kid sneeze starts ~1.40 s into sneeze_kid
AH = seg(KID, 0, 1.3)
def choo(t, g=1., p=1., pan=0.):                     # a short sneeze whose CHOO lands at t
    x = KID2 if p == 1 else pitch(KID2, p); add(t - .2 / p, x, g, pan)
# Milo's cannon sneeze: the full ah-ah-CHOO, a cannon thump under the CHOO
def cannon(t_choo, g=1., muffled=False):
    x = KID.copy()
    if muffled: x = lpf(x, 700) * 1.6
    add(t_choo - 1.40, x, g)
    add(t_choo - .02, lpf(S('cannon_boom_01'), 300 if muffled else 1200), .55 * g)
# the hundred sneezes inside its mouth
HUN = np.zeros((int(3.6 * SR), 2)); rr = np.random.default_rng(7)
for k in range(60):
    src = KID2 if k % 3 else CHOO; x = pitch(src, rr.uniform(.72, 1.45)) * rr.uniform(.3, 1.0); i = int(rr.uniform(0, 2.6) * SR); x = x[:len(HUN) - i]
    pn = rr.uniform(-.8, .8); HUN[i:i + len(x), 0] += x[:, 0] * (1 - max(0, pn)); HUN[i:i + len(x), 1] += x[:, 1] * (1 + min(0, pn))
HUN = norm(verb(lpf(HUN, 2600), 2.4, 2.2, .6)); HUN = fade(norm(HUN[:int(4.4 * SR)] + seg(el('sneezes_many'), .3, 4.7)[:int(4.4 * SR)] * .5), .4, .8)
# the thing's sneeze: inhale, then a huge low wet CHOO
MON = el('sneeze_monster'); BIGCHOO = norm(verb(pitch(CHOO, .45), 1.6, 2.5, .35))
def monster(t):
    add(t - .9, fade(pitch(seg(AH, .2, 1.2), .7), .2, .1), .5)       # deep inhale
    add(t - .05, BIGCHOO, 1.0); add(t - .4, seg(MON, .5, 3.5), .55); add(t, S('boom_low'), .7); add(t, S('rumble_deep'), .5)

# ---- beds: room tone everywhere (no dead air), wind on the night/exterior shots, dread from the night on
bed(S('room_tone'), 0, TOTAL, .2)
STREET = ['hook', 'keep', 'fast', 'choir', 'hobb', 'me', 'night', 'key']
for n in STREET: bed(S('wind_night'), cut(n), end(n), .14, .08, .15)
bed(S('wind_night'), cut('night'), TOTAL, .1)
bed(S('drone_low'), cut('voice'), cut('ask'), .16)
bed(S('horror_ambience'), cut('cold'), cut('say'), .12)
for n in ORD[1:]: add(cut(n) - .04, S('whoosh_cut'), .1)

# hook: Milo mid-sneeze on frame 0 (the CHOO lands right on the cut), the thing breathing behind him
choo(.04, 1.0, 1.05); add(.0, S('cannon_boom_01'), .35)
add(.1, fade(seg(el('breath_wet'), 0, 2.4), .05, .5), .35)
tn = wt('hook', 'NOBODY', 1.25) - .06
choo(tn + .25, .75, .8, -.2)                          # a man sneezes alone on the street
add(wt('hook', 'SOMETHING', 2.0) - .1, S('beast_growl_low_01'), .5); add(wt('hook', 'SOMETHING', 2.0) - .1, S('sting_dissonant'), .35)
# keep: heavy slow steps leading someone away
for k in range(3): add(cut('keep') + .2 + k * .55, lpf(S('giant_footstep_boom'), 500), .3)
add(wt('keep', 'KEEP', 1.0) - .05, S('heartbeat_single'), .5)
# fast: sneeze -> instant crowd of "bless you!"
choo(cut('fast') + .3 + .2, .8, .9, -.3)
CB = el('crowd_bless')
add(wt('fast', 'FAST', 1.3) - .15, CB, .45); add(wt('fast', 'LOUD', 1.9) - .15, CB, .55, .2); add(wt('fast', 'ALL', 2.4) - .1, verb(CB, 1.2, 3, .3), .4, -.2)
# pepper: town sign sting, the sock drawer, the shaker glints
add(cut('pepper') + .1, S('sting_dissonant'), .25)
tg = wt('pepper', 'GRANDPA', 1.2) - .06
add(tg - .05, el('drawer_open'), .55); add(tg + .5, S('shimmer_sparkle'), .3)
# class: room noise, a kid sneezes in the back row, the class shouts it
bed(el('class_room'), cut('class'), end('class'), .16)
choo(cut('class') + .25 + .2, .7, 1.1, .3)
add(wt('class', 'BLESS', 1.1) - .12, CB, .5)
# choir: one sneeze, the whole street yells it
choo(cut('choir') + .15, .6, 1.2)
add(cut('choir') + .4, verb(CB, 1.6, 2.2, .45), .5, -.3); add(wt('choir', 'YELLS', 1.4) - .1, verb(CB, 2.0, 2.0, .5), .6, .3)
# baby
add(cut('baby') + .1, el('baby_babble'), .45); choo(cut('baby') + .5, .3, .85, .5)
# Mr. Hobb: sneezes alone in his car; the empty car still idles round town
add(cut('hobb'), fade(S('engine_low_hum_01')[:int(2.2 * SR)], .1, .3), .3)
choo(cut('hobb') + .5 + .2, .85, .78)
tc = wt('hobb', 'HIS', 2.1) - .06
add(tc - .1, fade(el('car_idle'), .3, .6), .5)
add(wt('hobb', 'EMPTY', 3.6) - .1, S('sting_dissonant'), .35)
# me: everyone around me sneezing; mom sneezes in the dust, I'm fine
for k, (dt, p) in enumerate([(.4, .8), (.9, 1.1), (1.3, .9)]): choo(cut('me') + dt, .45, p, (-.4, .3, .1)[k])
choo(wt('me', "I'VE", 1.1) + .35, .6, .95, .3)
# nose: three doctors, penlight clicks; cork: kids laughing
for k in range(3): add(cut('nose') + .2 + k * .18, S('ui_click_soft_01'), .5, (-.4, 0, .4)[k])
add(cut('cork'), fade(S('children_giggling')[:int(1.6 * SR)], .05, .4), .45)
# milo: the cannon
tcan = wt('milo', 'CANNON', 3.0) - .1
cannon(tcan, 1.0); add(tcan, S('glass_impact_light_01'), .25); add(tcan + .05, S('object_falling_01'), .3)
# wall / mom's two knocks
tk = wt('mom', 'KNOCKS', .9) - .06
add(tk + .12, S('knock_single'), .8); add(tk + .4, S('knock_single'), .8)
# night: freezing wind, Milo coughing
add(cut('night'), S('wind_gust_01'), .35)
add(wt('night', 'MILO', 1.9) + .1, S('cough_01'), .35); add(wt('night', 'MILO', 1.9) + .9, S('cough_02'), .3)
add(cut('asleep'), fade(S('clock_ticking_real')[:int(1.3 * SR)], .1, .3), .3)
# achoo: the sneeze through the wall, muffled, in the pause after the line
cannon(lend('achoo') + .06, .9, muffled=True)
# silence: just the clock and my heart
add(cut('silence'), fade(S('clock_ticking_real')[:int((end('silence') - cut('silence')) * SR)], .05, .2), .45)
add(wt('silence', 'ONE', .75), S('heartbeat_single'), .5); add(wt('silence', 'TWO', 1.4), S('heartbeat_single'), .55)
# voice: frost creak on the wall, wet breathing, a stinger under "Bless... you."
add(wt('voice', 'LOW', 1.0), S('creak_wood_mid'), .25)
add(wt('voice', 'WET', 1.5) - .1, fade(el('breath_wet'), .3, .6), .4)
tb = wt('voice', 'BLESS', 2.9)
add(tb - .15, S('stinger_vibrato_boom'), .45); add(tb - .15, S('rumble_deep'), .35)
# notmine: parents snoring, my heart
add(cut('notmine') + .3, S('snore'), .35); add(wt('notmine', 'IT', 1.4, 1) + .1, S('snore'), .4)
add(wt('notmine', 'IT', 1.4, 2), S('heartbeat_fast'), .6)
# cold: running feet, breath
for k in range(5): add(cut('cold') + .1 + k * .26, S('footstep_wood_0%d' % (k % 4 + 1)), .5)
add(wt('cold', 'BREATH', 1.6), S('breath_soft'), .5)
# corner: the reveal
add(cut('corner'), S('sting_dissonant'), .5); add(cut('corner') + .1, S('creak_floorboard'), .4)
add(wt('corner', 'CEILING', 2.4) - .2, S('heartbeat_deep'), .6)
bed(el('breath_wet'), cut('hand'), cut('grab'), .28, .3, .5)
add(cut('smile'), fade(S('ghostly_humming')[:int(2.6 * SR)], .4, .6), .16)
# key: the ring jingles; the car
add(cut('key') + .15, S('keys_jingle_01'), .6); add(cut('key') + .7, S('keys_jingle_02'), .4)
add(wt('key', 'MR', 1.9) - .1, fade(seg(el('car_idle'), 1, 3.5), .1, .3), .45)
# pull / reach
add(cut('pull') + .2, S('cloth_rustle_01'), .6); add(cut('pull') + .5, S('scrape_wood'), .4); add(cut('pull') + .2, S('heartbeat_fast'), .6)
add(cut('reach') + .1, S('cloth_rustle_02'), .55); add(wt('reach', 'HE', 1.4, 1), S('heartbeat_fast_reverb'), .5)
# mouth: a hundred people sneezing, deep inside
add(cut('mouth') + .3, S('creature_breath'), .5)
add(wt('mouth', 'I', 1.7) - .5, HUN, .75)
# grab: run, drawer yanked, the shaker
for k in range(4): add(cut('grab') + .05 + k * .24, S('footstep_wood_0%d' % (k % 4 + 1)), .55)
add(wt('grab', 'SOCK', 1.2) - .1, el('drawer_open'), .7); add(wt('grab', 'THE', 1.9) - .05, S('shimmer_sparkle'), .35)
# throw: whoosh, the pepper puff
add(cut('throw') + .25, S('whoosh_mid'), .6); add(cut('throw') + .55, el('pepper_shake'), .6)
# wrinkle: one second of nothing, then a huge sniff
add(wt('wrinkle', 'THEN', 1.1) - .05, el('sniff_big'), .6)
# sneeze: the window-cracking sneeze
tsn = cut('sneeze') + .3
monster(tsn)
add(tsn + .04, el('windows_crack'), .7); add(tsn + .05, S('glass_break_window'), .5, -.3); add(tsn + .2, S('glass_falling_01'), .4, .3)
add(wt('sneeze', 'EVERY', .9) - .05, S('glass_break_window'), .35, .4); add(wt('sneeze', 'EVERY', .9) + .2, S('glass_falling_02'), .35)
# say: the beat, then "Bless you"
add(cut('say') + .1, S('heartbeat_deep'), .5); add(wt('say', 'BLESS', 2.3) - .12, S('whoosh_low_long'), .35)
# letgo / kneel / rule
add(cut('letgo') + .35, S('soft_impact_heavy_01'), .55)
add(cut('kneel') + .2, S('creak_wood_mid'), .4); add(cut('kneel') + .9, S('creature_breath'), .45); add(wt('kneel', 'LIKE', 1.6), el('sniff_big'), .35)
add(wt('rule', 'AND', 1.4), S('creature_weird_01'), .3)
# sleeps: it breathes slowly in its sleep
bed(lpf(el('breath_wet'), 1500), cut('sleeps'), cut('ask'), .3, .3, .5)
add(cut('wait') + .3, S('heartbeat_slow'), .45)
add(cut('ask'), S('drone_low')[:int(3 * SR)], .25)
# loop seam: the "ah... ah..." before the hook's CHOO at frame 0
add(TOTAL - .95, fade(seg(AH, .35, 1.3), .05, .05), .7)
pk = np.abs(out).max() or 1.; out *= 10 ** (-6 / 20) / pk
w = wave.open(os.path.join(HERE, 'sfx.wav'), 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
print('sfx.wav', round(TOTAL, 2), 's')
