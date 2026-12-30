#!/usr/bin/env python3
"""Procedural SFX generators shared by the reels (numpy only; scipy speeds up the filters if present).

These are the synth sounds the per-reel build_audio.py scripts grew one by one (mostly reels/toybox, plus door, mars,
grandma), collected in one place. Retro game sounds (coin, jump, laser, power-up...) come from pyfxr (sfxr port, BSD-3) via retro().

Adding a sound here is for genuinely new SYNTHETIC sounds (cartoon/abstract: boing, zap, riser, glitch, drone, or sounds that
must match a pitch/length exactly). Real-world sounds come from the library or sfx.get(..., gen=) instead. Add the generator
below, register it in LIBRARY with a category + tags + description, then run `python3 reelkit/tools/sfx_build.py procedural`.
Never define synth sounds inside a reel's sounds.py. Every generator returns a mono float64 array at SR (48 kHz); pass it to sfx.place()
or mix it yourself. The existing reels keep their own copies, so their output does not change.

    from reelkit.lib import sfxgen as g
    x = g.toll(4.5, 92)            # deep church-bell toll, mono
    g.LIBRARY['bell_toll_deep']    # -> (category, tags, description, fn) used to export assets/sfx/procedural files

    python3 reelkit/audio/sfxgen.py [out_dir]     # writes every LIBRARY entry as a wav (default assets/sfx)
"""
import os, wave
import numpy as np

SR = 48000
R = np.random.default_rng(29)


def seed(n=29):
    """Reset the noise generator so renders are repeatable."""
    global R
    R = np.random.default_rng(n)


# ---------------------------------------------------------------- building blocks
def t_(d):
    return np.arange(int(d * SR)) / SR


def noise(d):
    return R.standard_normal(int(d * SR))


def env(n, a=.005, r=.1):
    """Linear attack, squared release envelope of n samples."""
    e = np.ones(n); na = max(1, int(a * SR)); nr = max(1, min(n - na, int(r * SR)))
    e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return e


def lp(x, cf):
    """One-pole low-pass."""
    a = np.exp(-2 * np.pi * cf / SR)
    try:
        from scipy.signal import lfilter
        return lfilter([1 - a], [1, -a], x)
    except ImportError:
        y = np.empty_like(x); p = 0.
        for i in range(len(x)):
            p = (1 - a) * x[i] + a * p; y[i] = p
        return y


def lpf(x, cf, k=2):
    for _ in range(k):
        x = lp(x, cf)
    return x


def conv_rev(x, dur=2.5, decay=2.2, mix=.6):
    """Cheap convolution reverb with a filtered-noise impulse response (output is longer than x)."""
    n = int(dur * SR); ir = R.standard_normal(n) * np.exp(-np.arange(n) / SR * decay); ir = lpf(ir, 2500, 1)
    ir /= np.abs(ir).sum() ** .5 * 8
    m = len(x) + n; F = np.fft.rfft; y = np.fft.irfft(F(x, m) * F(ir, m), m)[:m]
    out = np.zeros(m); out[:len(x)] += x * (1 - mix)
    return out + y * mix * 3


def seq(parts, d=None):
    """Overlay (time_s, mono, gain) parts into one mono array."""
    n = max(int(t * SR) + len(x) for t, x, _ in parts) if d is None else int(d * SR)
    out = np.zeros(n)
    for t, x, g in parts:
        i = int(t * SR); x = x[:max(0, n - i)]; out[i:i + len(x)] += x * g
    return out


# ---------------------------------------------------------------- generators (from the reels)
# impacts / booms
def boom(d=1.6, f0=55):
    t = t_(d); return np.sin(2 * np.pi * f0 * t * np.exp(-t * .6)) * np.exp(-t * 2.2) + lpf(noise(d), 300) * np.exp(-t * 6) * 3
def thud():
    t = t_(.4); return np.sin(2 * np.pi * 70 * t) * np.exp(-t * 18) + lpf(noise(.4), 500) * np.exp(-t * 30) * 4
def slam():
    t = t_(.6); return (lpf(noise(.6), 2500) * np.exp(-t * 9) * 3 + np.sin(2 * np.pi * 80 * t) * np.exp(-t * 10)) * .8
def clunk():
    t = t_(.25); return lpf(noise(.25), 1200) * np.exp(-t * 30) * 4 + np.sin(2 * np.pi * 120 * t) * np.exp(-t * 25) * .6
def metal():
    t = t_(.8); return (lpf(noise(.8), 3500) * np.exp(-t * 6) * 3 + np.sin(2 * np.pi * 140 * t) * np.exp(-t * 8)) * .8
def hammer():
    t = t_(.3); return (np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 40) * .5 + np.sin(2 * np.pi * 2700 * t) * np.exp(-t * 55) * .3
                        + lpf(noise(.3), 2500) * np.exp(-t * 50) * 3)
def crack():
    t = t_(.5); return lpf(noise(.5), 4000) * np.exp(-t * 18) * 2.5 + np.sin(2 * np.pi * 140 * t) * np.exp(-t * 25) * .5
def giantstep():
    t = t_(1.6); return (np.sin(2 * np.pi * 34 * t * np.exp(-t * .4)) * np.exp(-t * 2.5) * 1.4 + lpf(noise(1.6), 180, 2) * np.exp(-t * 3) * 6)
def rattle(d=.25):
    t = t_(d); return lpf(noise(d), 3000) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 38 * t))) * .6 * env(len(t), .02, .05)
def splash():
    t = t_(1.0); return lpf(noise(1.0), 3000) * np.exp(-t * 3) * 2.5

# knocks / doors / wood
def knock():
    t = t_(.35); return (np.sin(2 * np.pi * 95 * t) * np.exp(-t * 28) * 1.2 + lpf(noise(.35), 900) * np.exp(-t * 40) * 6)
def mknock():
    """Muffled knock, as if through a lid or wall."""
    t = t_(.3); return lpf(np.sin(2 * np.pi * 80 * t) * np.exp(-t * 25) * 1.4 + noise(.3) * np.exp(-t * 45) * 2, 400, 2)
def creak(d=1.2, f0=180, f1=120):
    t = t_(d); f = np.linspace(f0, f1, len(t)) + np.sin(2 * np.pi * 7 * t) * 15; ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sign(np.sin(ph)) * .4 + np.sin(ph * 2.01) * .3; am = (np.sin(2 * np.pi * 23 * t) > 0.2) * .7 + .3
    return lpf(x * am, 2500) * env(len(t), .1, .3) * .6
def scrape(d=1.0):
    t = t_(d); return lpf(noise(d), 900) * (.6 + .4 * np.sin(2 * np.pi * 9 * t)) * env(len(t), .08, .2) * 1.6
def click():
    t = t_(.06); return noise(.06) * np.exp(-t * 120) * .5 + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 90) * .3
def cuffclick():
    t = t_(.15); return (noise(.15) * np.exp(-t * 80) + np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 60)) * .5

# footsteps
def step():
    t = t_(.3); return (lpf(noise(.3), 600) * np.exp(-t * 25) * 5 + np.sin(2 * np.pi * 60 * t) * np.exp(-t * 20) * .8)
def stepx(wet=False):
    t = t_(.25); x = lpf(noise(.25), 700) * np.exp(-t * 25) * 3 + np.sin(2 * np.pi * 80 * t) * np.exp(-t * 30) * .6
    if wet:
        x += lpf(noise(.25), 2500, 1) * np.exp(-((t - .06) / .04) ** 2) * 1.2
    return x

# bells / tones
def toll(d=4.0, f0=98):
    """Deep church bell: inharmonic partials, long decay, reverb."""
    t = t_(d); parts = [(.5, 1.0, .8), (1.0, .9, 1.1), (1.19, .6, 1.6), (1.5, .45, 1.9), (2.0, .35, 2.4), (2.74, .2, 3.2), (3.0, .15, 3.6)]
    x = sum(a * np.sin(2 * np.pi * f0 * r * t + r) * np.exp(-t * dk) for r, a, dk in parts) * .35 + lpf(noise(d), 3000) * np.exp(-t * 40) * .6
    return conv_rev(x, 3.0, 1.6, .55)
def ding(f=1320):
    t = t_(.6); return (np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * f * 2.01 * t)) * np.exp(-t * 6) * .3
def clink():
    t = t_(.3); return (np.sin(2 * np.pi * 3400 * t) + .6 * np.sin(2 * np.pi * 5200 * t)) * np.exp(-t * 25) * .18
def shimmer(d=1.1):
    t = t_(d)
    x = sum(np.sin(2 * np.pi * f * t + k) * np.exp(-t * (2.2 + k * .4)) * (.5 + .5 * np.sin(2 * np.pi * (5 + k) * t))
            for k, f in enumerate([1568, 1976, 2349, 2637, 3136]))
    return x * env(len(t), .04, .3) * .16

# horror beds / stingers
def heartbeat():
    t = t_(.6); b = np.sin(2 * np.pi * 48 * t) * np.exp(-t * 14); x = np.zeros(int(.6 * SR)); x += b; s = int(.2 * SR)
    x[s:] += b[:len(x) - s] * .75
    return lpf(x, 200, 1) * 1.6
def sting(d=1.4):
    t = t_(d); f = [220, 233, 311, 330]
    return sum(np.sign(np.sin(2 * np.pi * x * t)) * .12 for x in f) * np.exp(-t * 2.2) + lpf(noise(d), 5000) * np.exp(-t * 4) * .4
def stinger(d=2.2):
    """Detuned vibrato chord + boom (reels/door)."""
    t = t_(d); x = sum(np.sin(2 * np.pi * f * t + np.sin(2 * np.pi * 5 * t) * k) for f, k in [(311, 2), (329, 1.5), (466, 3), (622, 2)]) * .18
    return x * np.minimum(1, t / .05) * np.exp(-t * 1.4) + boom(d) * .8
def drone(d, f0=46):
    t = t_(d); return (np.sin(2 * np.pi * f0 * t) + .5 * np.sin(2 * np.pi * f0 * 1.5 * t + np.sin(t)) * .6) * env(len(t), .6, .8) * .35
def rumble(d):
    return lpf(noise(d), 110, 3) * 9 * env(int(d * SR), .3, .5) + drone(d, 31) * .8
def breath(d=1.0):
    t = t_(d); return lpf(noise(d), 1200) * np.sin(np.pi * t / d) ** 2 * 1.2
def static(d):
    return noise(d) * .15 * env(int(d * SR), .01, .05)
def ebuzz(d):
    t = t_(d); return (np.sign(np.sin(2 * np.pi * 60 * t)) * .3 + np.sin(2 * np.pi * 120 * t) * .3) * env(len(t), .01, .05) * .35
def hum(d, f=60):
    t = t_(d); return (np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * f * 2 * t) + .2 * np.sign(np.sin(2 * np.pi * f * 3 * t))) * .12 * env(len(t), .2, .2)

# ambience
def wind(d):
    return lpf(noise(d), 400, 2) * 4 * env(int(d * SR), .5, .5) * (.6 + .4 * np.sin(2 * np.pi * .3 * t_(d)))
def murmur(d):
    x = sum(np.sin(2 * np.pi * (140 + k * 23) * t_(d) + k) * (0.5 + 0.5 * np.sin(2 * np.pi * (1.3 + k * .37) * t_(d) + k)) for k in range(7))
    return lpf(x + noise(d) * .6, 900) * .08 * env(int(d * SR), .2, .3)
def warmroom(d):
    return lpf(noise(d), 500, 2) * 1.5 * env(int(d * SR), .6, .6) + hum(d, 50) * .5
def roomtone(d):
    return lpf(noise(d), 320, 2) * 1.1 * env(int(d * SR), .3, .5)
def spray(d=.7):
    return (noise(d) * .25) * env(int(d * SR), .03, .1)
def rotor(d):
    t = t_(d); return lpf(noise(d), 250) * 4 * (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 11 * t))) * env(len(t), .2, .3)
def siren_snd(d):
    t = t_(d); f = 700 + 250 * np.sign(np.sin(2 * np.pi * 1.6 * t)); ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * .18 * env(len(t), .05, .2)

# whooshes / risers
def whoosh(d=.5, cf=1500):
    t = t_(d); return lpf(noise(d), cf) * np.sin(np.pi * t / d) ** 2 * 1.5
def riser(d):
    t = t_(d); f = 200 + 800 * (t / d) ** 2; ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) * .25 + lpf(noise(d), 1000 + 3000 * t[-1]) * .3) * (t / d) ** 2

# ui / cartoon
def pop():
    t = t_(.12); return np.sin(2 * np.pi * (900 - 3000 * t) * t) * np.exp(-t * 40) * .5
def plop():
    t = t_(.18); f = 900 - 2400 * t; ph = 2 * np.pi * np.cumsum(f) / SR; return np.sin(ph) * np.exp(-t * 30) * .35
def tick():
    t = t_(.05); return np.sin(2 * np.pi * 3000 * t) * np.exp(-t * 150) * .4
def blink():
    t = t_(.05); return np.sin(2 * np.pi * 2000 * t) * np.exp(-t * 120) * .3
def chirp():
    t = t_(.12); return np.sin(2 * np.pi * (3200 + 2400 * t / .12) * t) * np.exp(-t * 25) * .15
def buzz(d=.5):
    t = t_(d); return (np.sin(2 * np.pi * 170 * t) + .5 * np.sign(np.sin(2 * np.pi * 85 * t))) * .25 * env(len(t), .01, .03)
def zap():
    t = t_(.5); f = 2400 * np.exp(-t * 6) + 200; ph = 2 * np.pi * np.cumsum(f) / SR; return np.sign(np.sin(ph)) * .25 * np.exp(-t * 4)
def boing():
    t = t_(.6); f = 180 + 80 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 4); ph = 2 * np.pi * np.cumsum(f) / SR; return np.sin(ph) * np.exp(-t * 3) * .5
def squeak():
    t = t_(.35); f = 1500 + 600 * np.sin(np.pi * t / .35); ph = 2 * np.pi * np.cumsum(f) / SR; return np.sin(ph) * env(len(t), .02, .05) * .3
def honk(d=.6):
    t = t_(d); return (np.sign(np.sin(2 * np.pi * 400 * t)) + np.sign(np.sin(2 * np.pi * 500 * t))) * .12 * env(len(t), .01, .05)
def inflate():
    t = t_(.9); return lpf(noise(.9), 1200) * np.linspace(.3, 1, len(t)) * env(len(t), .05, .1) * 2
def flap(d=.6):
    t = t_(d); return lpf(noise(d), 1800) * (np.sin(2 * np.pi * 12 * t) > 0) * 1.2 * env(len(t), .02, .1)
def shutter():
    t = t_(.12); return noise(.12) * np.exp(-t * 60) * .6
def kettle(d=1.6):
    t = t_(d); f = 2150 + 40 * np.sin(2 * np.pi * 6 * t); ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) * .12 + lpf(noise(d), 3000) * .05) * np.linspace(0, 1, len(t)) ** 1.5 * env(len(t), .05, .15)


# ---------------------------------------------------------------- composites used in reels/toybox
def lid_creak():
    """Toy-box lid lifting: long low wood creak over a rumble (toybox 'lifted')."""
    return seq([(.2, creak(2.4, 95, 60), .9), (0, rumble(2.6), .6)])
def lid_slam():
    """Lid creaks shut then slams with a huge reverberant thud (toybox 'lid')."""
    return seq([(.05, creak(1.1, 110, 70), .9), (1.18, boom(3.0, 30), 1.0), (1.2, conv_rev(slam(), 2.2, 2.0, .5), .9)])
def lid_thud():
    return seq([(0, boom(3.0, 30), 1.0), (.02, conv_rev(slam(), 2.2, 2.0, .5), .9)])
def knocking_muffled():
    """The toybox 'knocking' pattern: 9 muffled knocks in pairs."""
    return seq([(tk, mknock(), .85) for tk in [.0, .2, .9, 1.1, 1.75, 1.95, 2.55, 2.75, 3.25]])
def door_knock_3():
    return seq([(k * .28, knock(), 1.) for k in range(3)])
def giant_footstep_rattle():
    return seq([(0, giantstep(), 1.0), (.06, rattle(.5), .45)])
def pry_crack():
    """Prying a nailed lid: creak then a wood crack (toybox 'pry')."""
    return seq([(0, creak(1.0, 140, 90), .5), (.85, crack(), .8)])
def hammering():
    return seq([(k / 4.2, hammer(), .55) for k in range(8)])
def clock_ticks(d=6.0):
    return seq([(k * 1.0, tick(), 1.) for k in range(int(d))], d)
def heartbeat_x4():
    return seq([(k * .9, heartbeat(), 1. - k * .05) for k in range(4)])
def light_flicker():
    """Click + electric buzz switching on/off (toybox 'sky' light)."""
    parts = []
    for k in range(6):
        parts.append((k / 2.6, click(), .5))
        if k % 2 == 0:
            parts.append((k / 2.6, ebuzz(.38), .25))
    return seq(parts)


# electric / toy electronics (reels/batteries, 2026-12-20)
def smoke_chirp():
    """Low-battery smoke-alarm chirp: one short ~3.3 kHz piezo beep with a hard edge."""
    t = t_(.09); x = np.sign(np.sin(2 * np.pi * 3300 * t)) * .5 + np.sin(2 * np.pi * 6600 * t) * .15
    return x * env(len(t), .002, .02) * .5
def sparks(d=.8, rate=38):
    """Electric spark crackle: random sharp ticks + a thin sizzle bed (tongue on a battery, a charged dad)."""
    n = int(d * SR); out = noise(d) * .04; out = out - lp(out, 3000)
    k = 0.
    while k < d:
        i = int(k * SR); L = int(R.uniform(.003, .012) * SR); b = R.standard_normal(L) * np.exp(-np.arange(L) / (L / 3))
        out[i:i + L] += b[:max(0, n - i)] * R.uniform(.3, .9)
        k += R.exponential(1 / rate)
    return out * env(n, .005, .08)
def power_down(d=1.4):
    """Mains hum sliding down and out (a town's power going dark)."""
    t = t_(d); f = 120 * np.exp(-t * 1.6) + 18; ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(ph) + .4 * np.sign(np.sin(ph * 2))) * np.exp(-t * 1.2) * .35
    return x + lpf(noise(d), 300) * .3 * np.exp(-t * 3)
def toy_jingle(d=4.0, droop=True):
    """Tinny lyric-free Jingle Bells chorus (public-domain melody, Pierpont 1857) from a cheap toy speaker:
    25% pulse wave, band-limited to a small speaker, slight clipping. droop: the last note sags in pitch and dies (battery out)."""
    N = {'C': 1046.5, 'D': 1174.7, 'E': 1318.5, 'F': 1396.9, 'G': 1568.0}
    q = d / 16
    mel = [('E', 1), ('E', 1), ('E', 2), ('E', 1), ('E', 1), ('E', 2), ('E', 1), ('G', 1), ('C', 1.5), ('D', .5), ('E', 4)]
    out = np.zeros(int(d * SR) + SR // 4); t0 = 0.
    for i, (n, b) in enumerate(mel):
        L = b * q; t = t_(L); f = np.full(len(t), N[n])
        last = i == len(mel) - 1
        if last and droop:
            f = f * (1 - .55 * np.clip((t - .25) / (L - .25), 0, 1) ** 1.6)
        ph = 2 * np.pi * np.cumsum(f) / SR
        x = np.where((ph / (2 * np.pi)) % 1 < .25, 1., -.35) + .3 * np.sin(ph * .5)
        e = env(len(t), .004, min(.06, L * .3))
        if last and droop: e = e * np.clip(1 - (t - L * .55) / (L * .45), 0, 1) ** .7
        i0 = int(t0 * SR); out[i0:i0 + len(x)] += x * e * .4; t0 += L
    out = out - lpf(out, 700, 2)
    out = lpf(out, 4200, 2)
    return np.tanh(out * 2.2) * .5


# ---------------------------------------------------------------- cartoon set
def record_scratch(d=.42):
    """Vinyl record scratch: a sawtooth + gritty noise whose playback speed whips forward, back, forward."""
    t = t_(d); r = np.sin(2 * np.pi * t / d * 1.5) ** 2 * np.sign(np.sin(2 * np.pi * t / d * 1.5 + .3))
    f = 90 + 1300 * np.abs(r); ph = 2 * np.pi * np.cumsum(f) / SR; saw = 2 * ((ph / (2 * np.pi)) % 1) - 1
    gr = noise(d); gr = gr - lpf(gr, 900); g = (np.abs(r) ** .5)
    return (saw * .35 + gr * .5) * g * env(len(t), .004, .06)
def pigeon_coo(d=1.05):
    """Cartoon pigeon 'coo-coo-roo': three soft gliding hoots (~300 Hz) with a throaty warble."""
    parts = []
    for k, (t0, ln, f0, f1) in enumerate([(0, .26, 300, 360), (.3, .22, 290, 340), (.56, .46, 320, 250)]):
        t = t_(ln); f = f0 + (f1 - f0) * t / ln + 18 * np.sin(2 * np.pi * 28 * t); ph = 2 * np.pi * np.cumsum(f) / SR
        x = np.sin(ph) + .35 * np.sin(2 * ph) + .12 * np.sin(3 * ph); x = lpf(x, 1400) * np.sin(np.pi * t / ln) ** 1.5
        parts.append((t0, x, .5))
    return seq(parts, d)
def kungfu_gong(d=2.4, f0=98):
    """Kung-fu movie gong stab: inharmonic metal partials with a bright strike and a long shimmer."""
    t = t_(d); x = np.zeros(len(t))
    for r, a, dec in [(1, 1, 1.1), (1.48, .7, 1.6), (2.09, .55, 2.0), (2.63, .4, 2.6), (3.31, .3, 3.2), (4.2, .2, 4.0)]:
        x += a * np.sin(2 * np.pi * f0 * r * t * (1 + .004 * np.exp(-t * 3))) * np.exp(-t * dec)
    return (x * .35 + lpf(noise(d), 4000) * np.exp(-t * 40) * .6) * env(len(t), .002, .3)
def drum_roll(d=1.3):
    """Snare roll that speeds up and swells, for the build into a freeze-frame."""
    parts, tt = [], 0.
    while tt < d - .05:
        k = tt / d; hit = noise(.09); hit = (hit - lpf(hit, 1800)) * np.exp(-t_(.09) * 45) + np.sin(2 * np.pi * 190 * t_(.09)) * np.exp(-t_(.09) * 60) * .5
        parts.append((tt, hit, .25 + .75 * k)); tt += .085 - .045 * k
    return seq(parts, d)
def hero_horn(d=1.5):
    """Heroic brass stab 'da-DAAA' (G4 then a C major chord), bright saws through a closing low-pass."""
    def brass(fs, ln, cf):
        t = t_(ln); x = sum(2 * ((f * t * (1 + .002 * np.sin(2 * np.pi * 5.5 * t))) % 1) - 1 for f in fs) / len(fs)
        return lpf(x, cf) * env(len(t), .03, .25)
    return seq([(0, brass([392, 196], .22, 2600), .6), (.24, brass([523.3, 659.3, 784, 261.6], d - .26, 3200), .8)], d)


# name -> (category, tags, description, fn)
LIBRARY = {
    # bells
    'bell_toll_deep': ('bells', ['bell', 'toll', 'church', 'midnight', 'horror'], 'deep church-bell toll, long reverb tail (toybox hook)', lambda: toll(4.5, 92)),
    'bell_toll_lowest': ('bells', ['bell', 'toll', 'church', 'horror', 'climax'], 'lowest, biggest toll (toybox "ring")', lambda: toll(5.0, 84)),
    'bell_toll_short': ('bells', ['bell', 'toll', 'church'], 'shorter toll for repeats', lambda: toll(3.0, 96)),
    'ding_soft': ('bells', ['ding', 'chime', 'ui', 'notification'], 'two-partial soft ding', lambda: ding(1320)),
    'clink_glass': ('bells', ['clink', 'glass', 'cup', 'cheers'], 'glass/cup clink (grandma)', clink),
    'shimmer_sparkle': ('bells', ['shimmer', 'sparkle', 'magic', 'reveal'], 'high sparkle shimmer (grandma)', lambda: shimmer(1.4)),
    # impacts
    'giant_footstep_boom': ('impacts', ['giant', 'footstep', 'boom', 'impact', 'horror', 'sub'], 'giant footstep: sub boom + low noise (toybox)', giantstep),
    'giant_footstep_rattle': ('impacts', ['giant', 'footstep', 'boom', 'rattle', 'horror'], 'giant footstep with rattling objects (toybox)', giant_footstep_rattle),
    'boom_low': ('impacts', ['boom', 'impact', 'sub', 'hit'], 'low pitch-dropping boom', lambda: boom(2.0, 40)),
    'boom_mid': ('impacts', ['boom', 'impact', 'hit'], 'classic boom (f0 55 Hz)', lambda: boom(1.6, 55)),
    'lid_thud': ('impacts', ['lid', 'thud', 'slam', 'boom', 'box', 'horror'], 'heavy lid/box slam with reverb (toybox)', lid_thud),
    'lid_slam_full': ('impacts', ['lid', 'creak', 'slam', 'box', 'horror'], 'lid creaks shut then slams (toybox ending)', lid_slam),
    'thud_soft': ('impacts', ['thud', 'impact', 'body', 'fall'], 'short soft thud', thud),
    'slam_short': ('impacts', ['slam', 'door', 'impact'], 'short noisy slam', slam),
    'clunk': ('impacts', ['clunk', 'lock', 'mechanism'], 'lock/mechanism clunk', clunk),
    'metal_hit': ('impacts', ['metal', 'hit', 'clang'], 'noisy metal hit', metal),
    'hammer_hit': ('impacts', ['hammer', 'nail', 'metal', 'hit'], 'single hammer-on-nail hit', hammer),
    'hammering_nails': ('impacts', ['hammer', 'nail', 'nailing', 'repeat'], '8 hammer hits (toybox "nailed")', hammering),
    'pry_crack': ('impacts', ['pry', 'crack', 'wood', 'creak', 'break'], 'creak then wood crack (toybox "pry")', pry_crack),
    'wood_crack': ('impacts', ['crack', 'wood', 'snap', 'break'], 'single wood crack', crack),
    'splash_water': ('impacts', ['splash', 'water'], 'noise splash', splash),
    # doors / creaks / knocks
    'lid_creak_long': ('doors', ['lid', 'creak', 'wood', 'box', 'open', 'horror'], 'long low lid creak over rumble (toybox)', lid_creak),
    'creak_wood_mid': ('doors', ['creak', 'wood', 'door', 'horror'], 'synth wood creak', lambda: creak(1.2, 180, 120)),
    'creak_floorboard': ('doors', ['creak', 'floorboard', 'footstep', 'wood', 'horror'], 'short high floorboard creak', lambda: creak(.35, 300, 240)),
    'knock_door_x3': ('doors', ['knock', 'door', 'wood'], 'three door knocks', door_knock_3),
    'knock_single': ('doors', ['knock', 'door', 'wood'], 'one door knock', knock),
    'knocking_muffled': ('doors', ['knock', 'muffled', 'box', 'wall', 'horror'], 'muffled knocking from inside a box/wall (toybox ending)', knocking_muffled),
    'knock_muffled_single': ('doors', ['knock', 'muffled', 'horror'], 'one muffled knock', mknock),
    'scrape_wood': ('doors', ['scrape', 'drag', 'slide', 'wood', 'horror'], 'something dragged/sliding under the bed (toybox)', lambda: scrape(1.4)),
    'click_latch': ('doors', ['click', 'latch', 'lock', 'switch'], 'small click', click),
    'cuff_click': ('doors', ['click', 'handcuffs', 'metal', 'lock'], 'metal click', cuffclick),
    # footsteps
    'footstep_soft': ('footsteps', ['footstep', 'soft', 'step'], 'soft synth footstep', step),
    'footstep_dry': ('footsteps', ['footstep', 'step'], 'dry footstep (door)', stepx),
    'footstep_wet': ('footsteps', ['footstep', 'wet', 'puddle', 'step'], 'wet footstep (door)', lambda: stepx(True)),
    # horror
    'heartbeat_single': ('horror', ['heartbeat', 'heart', 'tension', 'horror'], 'one lub-dub', heartbeat),
    'heartbeat_x4': ('horror', ['heartbeat', 'heart', 'tension', 'horror'], 'four lub-dubs', heartbeat_x4),
    'sting_dissonant': ('horror', ['sting', 'stinger', 'reveal', 'horror'], 'square-wave dissonant sting (toybox)', lambda: sting(1.6)),
    'stinger_vibrato_boom': ('horror', ['sting', 'stinger', 'boom', 'reveal', 'horror'], 'vibrato chord + boom (door)', stinger),
    'drone_low': ('horror', ['drone', 'bed', 'dread', 'horror', 'loop'], 'low drone bed, 8 s', lambda: drone(8.0, 42)),
    'rumble_deep': ('horror', ['rumble', 'sub', 'earthquake', 'giant', 'horror'], 'deep rumble (toybox giant voice)', lambda: rumble(4.0)),
    'breath_soft': ('horror', ['breath', 'breathing', 'horror'], 'one filtered breath', lambda: breath(1.2)),
    'light_flicker': ('horror', ['light', 'flicker', 'electric', 'buzz', 'click'], 'light switching on/off with buzz (toybox)', light_flicker),
    'electric_buzz': ('horror', ['electric', 'buzz', 'hum', 'light'], 'mains buzz', lambda: ebuzz(1.0)),
    'smoke_alarm_chirp': ('ui_pops', ['smoke', 'alarm', 'detector', 'chirp', 'beep', 'battery'], 'low-battery smoke alarm chirp (batteries)', smoke_chirp),
    'electric_sparks': ('scifi', ['electric', 'spark', 'sparks', 'crackle', 'sizzle', 'zap'], 'spark crackle + sizzle, 0.8 s (batteries)', sparks),
    'electric_sparks_long': ('scifi', ['electric', 'spark', 'sparks', 'crackle', 'sizzle'], 'spark crackle, 2.5 s bed (batteries)', lambda: sparks(2.5, 30)),
    'power_down': ('scifi', ['power', 'down', 'powerdown', 'blackout', 'outage', 'hum'], 'mains hum sliding down and out (batteries)', power_down),
    'toy_jingle_bells': ('bells', ['jingle', 'bells', 'christmas', 'toy', 'music', 'melody', 'karaoke'], 'tinny toy-speaker Jingle Bells chorus, 4 s, dies at the end (public domain melody; batteries)', toy_jingle),
    'toy_jingle_bells_full': ('bells', ['jingle', 'bells', 'christmas', 'toy', 'music', 'melody'], 'tinny toy-speaker Jingle Bells chorus, 4 s, clean ending', lambda: toy_jingle(4.0, False)),
    'static_burst': ('horror', ['static', 'noise', 'radio', 'tv'], 'white-noise static burst', lambda: static(.8)),
    # ambience
    'wind_night': ('ambience', ['wind', 'night', 'outside', 'loop', 'bed'], 'low wind bed, 8 s', lambda: wind(8.0)),
    'room_tone': ('ambience', ['room', 'tone', 'bed', 'loop', 'quiet'], 'dark room tone, 8 s (toybox bed)', lambda: roomtone(8.0)),
    'warm_room': ('ambience', ['room', 'warm', 'hum', 'bedroom', 'bed'], 'warm room tone + 50 Hz hum (toybox bedroom)', lambda: warmroom(8.0)),
    'crowd_murmur': ('ambience', ['crowd', 'murmur', 'voices', 'town', 'meeting'], 'synthetic crowd murmur (toybox town meeting)', lambda: murmur(6.0)),
    'clock_ticking': ('ambience', ['clock', 'tick', 'bedroom', 'tension'], '1 tick per second, 6 s', clock_ticks),
    'mains_hum': ('ambience', ['hum', 'electric', 'fridge', 'light'], '60 Hz hum', lambda: hum(4.0, 60)),
    'helicopter_rotor': ('ambience', ['helicopter', 'rotor', 'chopper'], 'rotor wash, 4 s', lambda: rotor(4.0)),
    'siren_two_tone': ('ambience', ['siren', 'police', 'alarm'], 'two-tone siren, 4 s', lambda: siren_snd(4.0)),
    'spray_hiss': ('ambience', ['spray', 'hiss', 'can'], 'spray can hiss', lambda: spray(.8)),
    'kettle_whistle': ('ambience', ['kettle', 'whistle', 'kitchen'], 'kettle starting to whistle (grandma)', kettle),
    # whooshes
    'whoosh_cut': ('whooshes', ['whoosh', 'transition', 'cut', 'short'], 'short cut whoosh (every toybox cut)', lambda: whoosh(.25, 1500)),
    'whoosh_mid': ('whooshes', ['whoosh', 'transition', 'swipe'], 'medium whoosh', lambda: whoosh(.6, 900)),
    'whoosh_low_long': ('whooshes', ['whoosh', 'transition', 'low', 'big'], 'long low whoosh', lambda: whoosh(1.0, 500)),
    'riser_2s': ('whooshes', ['riser', 'build', 'tension', 'transition'], 'rising tone + noise, 2 s (mars)', lambda: riser(2.0)),
    'flap_wings': ('whooshes', ['flap', 'wings', 'bird', 'cloth'], 'flapping', flap),
    'inflate_hiss': ('whooshes', ['inflate', 'air', 'hiss'], 'air inflating', inflate),
    # ui / pops
    'pop_cartoon': ('ui_pops', ['pop', 'ui', 'cartoon', 'appear'], 'pitch-drop pop (mars)', pop),
    'plop': ('ui_pops', ['plop', 'drop', 'pop', 'cartoon'], 'water-drop plop (grandma)', plop),
    'tick_ui': ('ui_pops', ['tick', 'ui', 'counter'], 'tiny tick', tick),
    'blink_ui': ('ui_pops', ['blink', 'ui', 'beep'], 'tiny blink', blink),
    'chirp_ui': ('ui_pops', ['chirp', 'ui', 'up'], 'rising chirp', chirp),
    'buzz_wrong': ('ui_pops', ['buzz', 'wrong', 'error', 'ui'], 'wrong-answer buzz', buzz),
    'zap_laser': ('ui_pops', ['zap', 'laser', 'electric'], 'square zap', zap),
    'boing': ('ui_pops', ['boing', 'spring', 'cartoon', 'bounce'], 'cartoon boing', boing),
    'squeak_toy': ('ui_pops', ['squeak', 'toy', 'cartoon'], 'toy squeak', squeak),
    'honk_horn': ('ui_pops', ['honk', 'horn', 'car'], 'car horn honk', honk),
    'camera_shutter': ('ui_pops', ['shutter', 'camera', 'photo', 'click'], 'camera shutter', shutter),
}


def write_wav(path, x, sr=SR):
    """Write mono or (n,2) float array as 16-bit stereo wav (no normalisation; clip at +-1)."""
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()); w.close()


def retro(kind, seed=0):
    """sfxr-style game sound from pyfxr: kind = pickup | jump | laser | explosion | powerup | hurt | select. Mono at SR."""
    import random, pyfxr
    random.seed(seed); b = getattr(pyfxr, kind)()
    x = np.frombuffer(memoryview(b), dtype=np.int16).astype(np.float64) / 32767.
    n = int(len(x) * SR / pyfxr.SAMPLE_RATE)
    return np.interp(np.arange(n) * (pyfxr.SAMPLE_RATE / SR), np.arange(len(x)), x)


LIBRARY.update({   # retro / game (pyfxr); several seeds per kind so reels can vary them
    **{f'retro_coin_{i + 1:02d}': ('ui_pops', ['retro', 'game', 'coin', 'pickup', 'collect', 'ui'], 'sfxr coin pickup', (lambda s: lambda: retro('pickup', s))(i)) for i in range(3)},
    **{f'retro_jump_{i + 1:02d}': ('ui_pops', ['retro', 'game', 'jump', 'boing'], 'sfxr jump', (lambda s: lambda: retro('jump', s))(i)) for i in range(3)},
    **{f'retro_powerup_{i + 1:02d}': ('ui_pops', ['retro', 'game', 'powerup', 'level', 'upgrade', 'win'], 'sfxr power-up', (lambda s: lambda: retro('powerup', s))(i)) for i in range(3)},
    **{f'retro_laser_{i + 1:02d}': ('scifi', ['retro', 'game', 'laser', 'zap', 'shoot'], 'sfxr laser zap', (lambda s: lambda: retro('laser', s))(i)) for i in range(3)},
    **{f'retro_explosion_{i + 1:02d}': ('impacts', ['retro', 'game', 'explosion', 'boom'], 'sfxr 8-bit explosion', (lambda s: lambda: retro('explosion', s))(i)) for i in range(2)},
    **{f'retro_hurt_{i + 1:02d}': ('ui_pops', ['retro', 'game', 'hurt', 'hit', 'damage', 'oof'], 'sfxr hurt / hit', (lambda s: lambda: retro('hurt', s))(i)) for i in range(2)},
    **{f'retro_blip_{i + 1:02d}': ('ui_pops', ['retro', 'game', 'blip', 'select', 'menu', 'ui'], 'sfxr menu blip', (lambda s: lambda: retro('select', s))(i)) for i in range(3)},
})


LIBRARY.update({   # cartoon set
    'record_scratch': ('ui_pops', ['record', 'scratch', 'vinyl', 'stop', 'freeze', 'cartoon'], 'vinyl record scratch (freeze-frame / twist)', record_scratch),
    'pigeon_coo': ('voices_nonverbal', ['pigeon', 'coo', 'bird', 'cartoon'], 'cartoon pigeon coo-coo-roo', pigeon_coo),
    'kungfu_gong': ('bells', ['gong', 'kung', 'fu', 'martial', 'stab', 'hit'], 'kung-fu gong stab', kungfu_gong),
    'drum_roll': ('impacts', ['drum', 'roll', 'snare', 'build', 'suspense'], 'accelerating snare roll', drum_roll),
    'hero_horn': ('ui_pops', ['horn', 'brass', 'hero', 'fanfare', 'win', 'triumph'], 'heroic brass stab da-DAAA', hero_horn),
})


def render(name):
    """Render one LIBRARY entry (deterministic: the noise seed is derived from the name)."""
    import zlib
    seed(zlib.crc32(name.encode()) & 0xffff)
    return np.asarray(LIBRARY[name][3](), dtype=np.float64)


if __name__ == '__main__':
    import sys
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sfx')
    for n, (cat, *_ ) in LIBRARY.items():
        x = render(n); pk = np.abs(x).max() or 1.
        write_wav(os.path.join(out, cat, n + '.wav'), x / pk * 10 ** (-1 / 20))
    print(len(LIBRARY), 'procedural sounds ->', out)
