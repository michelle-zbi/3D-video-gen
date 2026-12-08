#!/usr/bin/env python3
"""Synthesize music.wav and sfx.wav for the "IPO Day" reel.

Everything is generated from scratch (numpy only). All cues are placed relative
to the shot start/end times in ../timing.json, so after the narration is
regenerated just rerun:  python3 build_audio.py
Outputs: music.wav, sfx.wav (48 kHz, stereo, 16-bit, exactly timing total long).
"""
import json, os, sys, wave
import numpy as np

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
TIMING = os.path.join(HERE, "..", "timing.json")
RNG = np.random.default_rng(7)

# ----------------------------------------------------------------- timing ---
with open(TIMING) as f:
    T = json.load(f)
TOTAL = float(T["total"])
N = int(round(TOTAL * SR))
SHOTS = {l["shot"]: l for l in T["lines"]}
ORDER = [l["shot"] for l in T["lines"]]


def S(shot):  # shot start
    return float(SHOTS[shot]["start"])


def E(shot):  # shot end (narration end)
    return float(SHOTS[shot]["end"])


def nxt(shot):  # start of next shot (or total)
    i = ORDER.index(shot)
    return S(ORDER[i + 1]) if i + 1 < len(ORDER) else TOTAL


def has(*shots):
    return all(s in SHOTS for s in shots)


# ---------------------------------------------------------------- helpers ---
def stereo():
    return np.zeros((N, 2))


def add(buf, sig, t, pan=0.0, gain=1.0):
    """Mix mono (or stereo) sig into buf at time t (s). pan -1..1 equal-power."""
    i0 = int(round(t * SR))
    if sig.ndim == 1:
        a = (pan + 1) * np.pi / 4
        sig = np.stack([sig * np.cos(a), sig * np.sin(a)], 1) * np.sqrt(2)
    sig = sig * gain
    if i0 < 0:
        sig, i0 = sig[-i0:], 0
    n = min(len(sig), N - i0)
    if n > 0:
        buf[i0:i0 + n] += sig[:n]


def tt(dur):
    return np.arange(int(dur * SR)) / SR


def fade(sig, a=0.003, r=0.01):
    n = len(sig)
    ai, ri = min(int(a * SR), n), min(int(r * SR), n)
    env = np.ones(n)
    if ai:
        env[:ai] = np.linspace(0, 1, ai)
    if ri:
        env[n - ri:] *= np.linspace(1, 0, ri)
    return sig * env


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def fft_filter(x, lo=None, hi=None, order=2):
    """Zero-phase smooth band filter (Butterworth-shaped magnitude) via FFT."""
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR) + 1e-9
    H = np.ones_like(f)
    if hi:
        H /= np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        H /= np.sqrt(1 + (lo / f) ** (2 * order))
    return np.fft.irfft(X * H, n)


def noise(dur):
    return RNG.standard_normal(int(dur * SR))


def sweep_filter(x, lo_fn, hi_fn, win=2048):
    """Time-varying band filter by windowed overlap-add (lo/hi as fn of t)."""
    hop = win // 4
    w = np.hanning(win)
    out = np.zeros(len(x) + win)
    xp = np.concatenate([x, np.zeros(win)])
    f = np.fft.rfftfreq(win, 1 / SR) + 1e-9
    for i in range(0, len(x), hop):
        t = (i + win / 2) / SR
        lo, hi = lo_fn(t), hi_fn(t)
        H = 1 / np.sqrt(1 + (f / hi) ** 4) / np.sqrt(1 + (lo / f) ** 4)
        out[i:i + win] += np.fft.irfft(np.fft.rfft(xp[i:i + win] * w) * H, win) * w
    return out[:len(x)] / 1.5


def osc_phase(freq):
    """freq: array of instantaneous Hz -> phase in cycles."""
    return np.cumsum(freq) / SR


def saw_add(phase, nh=12, tilt=1.0):
    out = np.zeros_like(phase)
    for k in range(1, nh + 1):
        out += np.sin(2 * np.pi * k * phase) / k ** tilt
    return out


def square_add(phase, nh=7):
    out = np.zeros_like(phase)
    for k in range(1, 2 * nh, 2):
        out += np.sin(2 * np.pi * k * phase) / k
    return out


def norm_peak(x, db):
    p = np.max(np.abs(x)) + 1e-12
    return x * (10 ** (db / 20) / p)


def write_wav(path, x):
    x = np.clip(x, -1, 1)
    pcm = (x * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


# ================================================================= MUSIC ===
BPM = 112.0
BEAT = 60.0 / BPM
BAR = 4 * BEAT
# progression C - G - Am - F (one bar each), roots in MIDI
PROG = [(48, [60, 64, 67]), (43, [59, 62, 67]), (45, [60, 64, 69]), (41, [60, 65, 69])]
# main theme: 8 eighth notes per bar, None = rest
THEME = [[72, None, 76, 79, 76, None, 72, 74],
         [71, None, 74, 79, 74, None, 71, 74],
         [72, None, 76, 81, 79, None, 76, 72],
         [77, 76, 74, 72, 74, None, 67, None]]
BASSPAT = [(0, 0), (1.5, 12), (2, 0), (3, 7), (3.5, 12)]


# --- instruments (return mono arrays) ---
def marimba(m, dur=0.45, bright=1.0):
    f = mtof(m)
    t = tt(dur)
    s = (np.sin(2 * np.pi * f * t) * np.exp(-t / 0.22)
         + 0.35 * bright * np.sin(2 * np.pi * 3.93 * f * t) * np.exp(-t / 0.05)
         + 0.08 * bright * np.sin(2 * np.pi * 9.5 * f * t) * np.exp(-t / 0.012))
    return fade(s, 0.002, 0.03)


def pluck(m, dur=0.3, nh=10):
    f = mtof(m)
    t = tt(dur)
    s = saw_add(f * t, nh, 1.3) * np.exp(-t / 0.09)
    return fade(s, 0.002, 0.03) * 0.5


def glock(m, dur=0.6):
    f = mtof(m)
    t = tt(dur)
    s = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2.76 * f * t) * np.exp(-t / 0.08)) * np.exp(-t / 0.3)
    return fade(s, 0.001, 0.05)


def bass(m, dur=0.28):
    f = mtof(m)
    t = tt(dur)
    s = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) + 0.1 * np.sin(6 * np.pi * f * t)) * np.exp(-t / 0.18)
    return fade(s, 0.004, 0.04)


def kick(punch=1.0, dur=0.35):
    t = tt(dur)
    f = 45 + (110 + 40 * punch) * np.exp(-t / 0.035)
    s = np.sin(2 * np.pi * osc_phase(f)) * np.exp(-t / (0.12 + 0.05 * punch))
    click = fft_filter(noise(0.004), 1500, 6000) * 0.3 * punch
    s[:len(click)] += click
    return fade(s, 0.001, 0.02)


def clap(dur=0.18, tight=False):
    n = fft_filter(noise(dur), 900, 5000)
    t = tt(dur)
    env = np.exp(-t / (0.035 if tight else 0.06))
    if not tight:  # three quick bursts like a hand clap
        for d in (0.0, 0.011, 0.022):
            env += 0.6 * np.exp(-np.maximum(t - d, 0) / 0.006) * (t >= d)
    return fade(n * env * 0.25, 0.0005, 0.02)


def hat(dur=0.05, open_=False):
    n = fft_filter(noise(dur if not open_ else 0.2), 7000, None)
    t = tt(len(n) / SR)
    return fade(n * np.exp(-t / (0.012 if not open_ else 0.06)) * 0.18, 0.0005, 0.005)


def shaker(dur=0.07):
    n = fft_filter(noise(dur), 5000, 12000)
    t = tt(dur)
    return fade(n * np.sin(np.pi * t / dur) ** 2 * 0.12, 0.001, 0.005)


def crash(dur=1.6):
    n = fft_filter(noise(dur), 4000, 14000)
    t = tt(dur)
    return fade(n * np.exp(-t / 0.5) * 0.25, 0.001, 0.2)


def pad(notes, dur, attack=0.3, release=0.4, nh=8, bright=1.3):
    t = tt(dur)
    s = np.zeros(len(t))
    for m in notes:
        for det in (-0.07, 0.0, 0.07):
            f = mtof(m + det)
            ph = f * t + RNG.random()
            s += saw_add(ph, nh, bright)
    s /= (3 * len(notes))
    env = np.minimum(1, t / attack) * np.minimum(1, (dur - t) / release).clip(0, 1)
    return s * env


def thump(dur=0.25, f0=70):
    t = tt(dur)
    f = 38 + f0 * np.exp(-t / 0.04)
    return fade(np.sin(2 * np.pi * osc_phase(f)) * np.exp(-t / 0.09), 0.003, 0.03)


# --- section map ---------------------------------------------------------
SECTION_OF = {"aerial": "town", "hq": "town", "crowd": "suspense", "employees": "suspense",
              "meta": "lonely", "badge": "lonely", "signs": "lonely", "kid": "lonely",
              "bell": "swell", "explode": "hype", "barista": "hype2", "cry": "warm",
              "declined": "froze", "noon": "lonely", "look": "suspense",
              "stand": "montage", "model": "montage", "line": "montage", "apartment": "festive",
              "phone": "town", "no": "town", "robot": "froze", "walk": "froze", "plumbing": "lonely"}

# contiguous segments: (name, t0, t1); first starts at 0, each ends at next shot start.
# Unknown (new) shots inherit the previous shot's section.
segs = []
for i, sh in enumerate(ORDER):
    name = SECTION_OF.get(sh, segs[-1][0] if segs else "town")
    t0 = 0.0 if i == 0 else S(sh)
    t1 = nxt(sh)
    if segs and segs[-1][0] == name:
        segs[-1] = (name, segs[-1][1], t1)
    else:
        segs.append((name, t0, t1))

# which layers play in which section, gain (start, end) across the section
LAYER_GAINS = {
    "town":     {"town": (1.0, 1.0)},
    "montage":  {"montage": (1.0, 1.15)},
    "festive":  {"town": (0.75, 0.75), "festive": (0.7, 0.7)},
    "tension":  {"tension": (0.9, 0.9)},
    "froze":    {"tension": (0.22, 0.15)},
    "suspense": {"suspense": (0.35, 1.0)},
    "silence":  {},
    "lonely":   {"lonely": (0.9, 0.6)},
    "warm":     {"warm": (1.0, 1.0)},
    "swell":    {"swell": (1.0, 1.0)},
    "hype":     {"hype": (0.9, 1.15)},
    "hype2":    {"hype": (1.2, 1.2)},
    "end":      {"town": (1.0, 1.0)},
}
LAYERS = ["town", "festive", "montage", "tension", "suspense", "swell", "hype", "lonely", "warm"]


def layer_ranges(layer):
    return [(t0, t1) for (nm, t0, t1) in segs if layer in LAYER_GAINS[nm]]


def gain_env(layer, xfade=0.2):
    g = np.zeros(N)
    for nm, t0, t1 in segs:
        if layer in LAYER_GAINS[nm]:
            a, b = LAYER_GAINS[nm][layer]
            i0, i1 = int(t0 * SR), min(int(t1 * SR), N)
            g[i0:i1] = np.linspace(a, b, i1 - i0)
    # smooth with a Hann kernel -> click-free crossfades of `xfade` seconds
    k = np.hanning(int(xfade * SR))
    k /= k.sum()
    pad_ = len(k)
    gp = np.concatenate([np.full(pad_, g[0]), g, np.full(pad_, g[-1])])
    L = len(gp) + len(k) - 1
    nf = 1 << (L - 1).bit_length()
    sm = np.fft.irfft(np.fft.rfft(gp, nf) * np.fft.rfft(k, nf), nf)[:L]
    off = pad_ + len(k) // 2
    return sm[off:off + N]


def beats_in(ranges, step, margin=0.4):
    """Grid times (multiples of `step`) inside any range (+- margin)."""
    out = []
    for t0, t1 in ranges:
        a, b = max(0, t0 - margin), min(TOTAL, t1 + margin)
        k = int(np.ceil(a / step))
        while k * step < b:
            out.append(k * step)
            k += 1
    return sorted(set(round(x, 6) for x in out))


def bar_info(t):
    bar = int(np.floor(t / BAR + 1e-6))
    pos = (t - bar * BAR) / BEAT  # beat position within bar
    return bar, pos


def render_groove(ranges, style, transpose=0):
    """The bouncy main-theme groove; style: town|festive|montage|hype"""
    buf = stereo()
    if not ranges:
        return buf
    for t in beats_in(ranges, BEAT / 2):
        bar, pos = bar_info(t)
        root, chord = PROG[bar % 4]
        e = int(round(pos * 2)) % 8  # eighth index
        tr = transpose
        # melody
        m = THEME[bar % 4][e]
        if style in ("town", "festive", "hype", "warm"):
            if m is not None:
                add(buf, marimba(m + tr), t, -0.25, 0.30)
                if style == "hype":
                    add(buf, marimba(m + tr + 12, bright=0.6), t, 0.25, 0.14)
            if style == "festive" and m is not None and e % 2 == 0:
                add(buf, glock(m + tr + 12), t, 0.35, 0.10)
        if style == "montage":
            # rising riff: arpeggio climbing through the bar, up an octave per 2 bars
            arp = chord + [c + 12 for c in chord] + [chord[0] + 24, chord[1] + 24]
            add(buf, pluck(arp[e] + tr + (bar % 2) * 2, 0.22, 14), t, -0.3, 0.32)
        # offbeat chord stabs (bounce)
        if e % 2 == 1:
            for c in chord:
                add(buf, pluck(c + tr, 0.18), t, 0.35, 0.12)
        # bass
        for bp, iv in BASSPAT:
            if abs(pos - bp) < 1e-3:
                add(buf, bass(root + iv + tr - 12 + 12, 0.3 if style != "montage" else 0.22), t, 0, 0.42)
        # drums
        b = int(round(pos * 2))  # 0..7
        if style == "town":
            if b in (0, 4):
                add(buf, kick(0.4), t, 0, 0.45)
            if b in (2, 6):
                add(buf, clap(0.12, tight=True), t, 0.1, 0.35)
            add(buf, hat(), t, 0.4, 0.35 if b % 2 else 0.2)
        elif style == "festive":
            if b in (0, 3, 4):
                add(buf, kick(0.6), t, 0, 0.5)
            if b in (2, 6):
                add(buf, clap(), t, 0.0, 0.5)
            add(buf, shaker(), t, 0.5, 0.6)
            add(buf, shaker(), t + BEAT / 4, -0.5, 0.4)
        elif style in ("montage", "hype"):
            if b % 2 == 0:
                add(buf, kick(1.0), t, 0, 0.6)
            if b in (2, 6):
                add(buf, clap(), t, 0, 0.6)
            add(buf, hat(), t, 0.4, 0.3)
            add(buf, hat(), t + BEAT / 4, 0.4, 0.15)
        elif style == "warm":
            if b in (0, 4):
                add(buf, kick(0.2), t, 0, 0.35)
            if b in (2, 6):
                add(buf, shaker(0.09), t, 0.3, 0.5)
            add(buf, hat(), t, 0.4, 0.12)
        if style == "warm" and b == 0:
            add(buf, pad([c + tr for c in chord], BAR + 0.3, 0.25, 0.4, 6, 1.6), t, -0.1, 0.32)
            add(buf, glock(chord[2] + tr + 12, 0.8), t + BEAT, 0.4, 0.08)
        if style == "hype" and b == 0:
            add(buf, pad([c + tr for c in chord] + [chord[0] + tr + 12], BAR + 0.3, 0.05, 0.3), t, 0, 0.35)
    return buf


def render_tension(ranges):
    buf = stereo()
    for t0, t1 in ranges:
        a, b = max(0, t0 - 0.4), min(TOTAL, t1 + 0.4)
        t = tt(b - a)
        lfo = 0.75 + 0.25 * np.sin(2 * np.pi * 0.35 * t)
        drone = (np.sin(2 * np.pi * 55 * t) + 0.5 * np.sin(2 * np.pi * 82.6 * t + 1)
                 + 0.25 * np.sin(2 * np.pi * 110.5 * t) + 0.15 * saw_add(58.27 * t, 6)) * lfo
        drone = fade(drone, 0.3, 0.3)
        add(buf, np.stack([drone, np.roll(drone, 300)], 1) * 0.35, a)
        # heartbeat lub-dub ~72 bpm
        hb = a
        while hb < b - 0.3:
            add(buf, thump(0.25, 60), hb, 0, 0.9)
            add(buf, thump(0.22, 45), hb + 0.24, 0, 0.6)
            hb += 60 / 72
    return buf


def render_suspense(ranges):
    buf = stereo()
    for t0, t1 in ranges:
        a, b = max(0, t0 - 0.3), min(TOTAL, t1 + 0.3)
        # staccato eighth pulse on A
        k = int(np.ceil(a / (BEAT / 2)))
        while k * BEAT / 2 < b:
            t = k * BEAT / 2
            prog = (t - a) / (b - a)
            add(buf, pluck(45, 0.16, 8), t, -0.2, 0.55)
            add(buf, pluck(57 + (1 if k % 4 == 3 else 0), 0.12, 10), t, 0.2, 0.25 + 0.2 * prog)
            if k % 2 == 0:
                add(buf, thump(0.2, 50), t, 0, 0.5 + 0.4 * prog)
            k += 1
        # rising string pad + riser
        d = b - a
        t = tt(d)
        f = 220 * 2 ** (np.linspace(0, 1, len(t)))  # one octave up over the section
        riser = saw_add(osc_phase(f), 8, 1.4) * np.linspace(0.1, 1, len(t)) ** 2
        p = pad([57, 60, 64], d, 0.4, 0.2, 6, 1.5)
        add(buf, fade(riser * 0.12, 0.05, 0.2) + p * 0.35, a)
    return buf


def render_swell(ranges):
    buf = stereo()
    for t0, t1 in ranges:
        a, b = max(0, t0 - 0.1), min(TOTAL, t1 + 0.35)
        d = b - a
        p = pad([48, 60, 64, 67, 72], d, d * 0.8, 0.25, 10, 1.1)
        t = tt(d)
        cres = (t / d) ** 1.5
        shim = (np.sin(2 * np.pi * mtof(84) * t) + np.sin(2 * np.pi * mtof(91) * t)) * (0.5 + 0.5 * np.sin(2 * np.pi * 9 * t))
        add(buf, p * cres * 0.9, a, -0.1)
        add(buf, fade(shim * cres * 0.05, 0.1, 0.2), a, 0.3)
        add(buf, fade(bass(36, d) * 0 + np.sin(2 * np.pi * mtof(36) * t) * cres * 0.3, 0.1, 0.2), a)
        # little glock run up to the hype
        for i, m in enumerate([72, 76, 79, 84]):
            add(buf, glock(m, 0.5), max(a, t1 - 0.45) + i * 0.09, 0.3, 0.15)
    return buf


def render_lonely(ranges):
    """giveup: music nearly stops -> a lonely soft pad and one sad marimba note."""
    buf = stereo()
    for t0, t1 in ranges:
        a, b = max(0, t0 - 0.2), min(TOTAL, t1 + 0.3)
        d = b - a
        add(buf, pad([57, 60, 64], d, 0.35, 0.35, 5, 1.8) * 0.45, a, -0.1)
        add(buf, marimba(76, 1.0) * 0.18, t0 + 0.1, 0.3)
        add(buf, marimba(72, 1.0) * 0.14, t0 + 0.1 + 2 * BEAT, 0.3)
    return buf


def render_final_chord(t):
    buf = stereo()
    d = TOTAL - t
    for i, m in enumerate([60, 64, 67, 72, 76]):
        add(buf, marimba(m, min(d, 1.5)), t + i * 0.03, -0.3 + 0.15 * i, 0.3)
    p = pad([48, 60, 64, 67], d, 0.05, min(1.2, d * 0.6), 8, 1.4)
    add(buf, p * 0.35, t)
    tb = tt(d)
    add(buf, fade(np.sin(2 * np.pi * mtof(36) * tb) * np.exp(-tb / 0.8) * 0.5, 0.005, 0.3), t)
    add(buf, kick(0.6), t, 0, 0.5)
    add(buf, crash(min(d, 1.6)), t, 0.2, 0.5)
    return buf


def simple_reverb(x, decay=0.35, length=1.2, wet=0.18):
    n = int(length * SR)
    t = np.arange(n) / SR
    out = x.copy()
    L = len(x) + n - 1
    nf = 1 << (L - 1).bit_length()
    for ch in range(2):
        ir = fft_filter(RNG.standard_normal(n), 200, 7000) * np.exp(-t / decay)
        ir[: int(0.012 * SR)] = 0  # pre-delay
        ir /= np.sqrt(np.sum(ir ** 2))
        y = np.fft.irfft(np.fft.rfft(x[:, ch], nf) * np.fft.rfft(ir, nf), nf)[: len(x)]
        out[:, ch] += wet * y
    return out


def limiter(x, thr_db, block=240, look=3):
    thr = 10 ** (thr_db / 20)
    nb = int(np.ceil(len(x) / block))
    pk = np.zeros(nb)
    ab = np.max(np.abs(x), axis=1)
    for i in range(nb):
        pk[i] = ab[i * block:(i + 1) * block].max(initial=0)
    g = np.minimum(1, thr / (pk + 1e-12))
    gm = g.copy()
    for s in range(1, look + 1):
        gm = np.minimum(gm, np.roll(g, s))
        gm = np.minimum(gm, np.roll(g, -s))
    # release smoothing (block domain)
    for i in range(1, nb):
        gm[i] = min(gm[i], gm[i - 1] + 0.02)
    gs = np.interp(np.arange(len(x)), np.arange(nb) * block + block / 2, gm)
    return np.clip(x * gs[:, None], -thr, thr)


def build_music():
    mix = stereo()
    styles = {"town": "town", "festive": "festive", "montage": "montage", "hype": "hype",
              "warm": "warm"}
    for layer in LAYERS:
        rng_ = layer_ranges(layer)
        if not rng_:
            continue
        if layer in styles:
            if layer == "hype":
                # climb in C, million lifted a whole step: rising
                buf = stereo()
                for nm, t0, t1 in segs:
                    if nm in ("hype", "hype2"):
                        buf += render_groove([(t0, t1)], "hype", 2 if nm == "hype2" else 0) * \
                            gain_env_window(t0, t1)
                        if nm == "hype":
                            add(buf, crash(), t0, 0.2, 0.6)
                        if nm == "hype2":
                            add(buf, crash(), t0, -0.2, 0.7)
            else:
                buf = render_groove(rng_, styles[layer])
        elif layer == "tension":
            buf = render_tension(rng_)
        elif layer == "suspense":
            buf = render_suspense(rng_)
        elif layer == "swell":
            buf = render_swell(rng_)
        elif layer == "lonely":
            buf = render_lonely(rng_)
        mix += buf * gain_env(layer)[:, None]
    # final resolving chord / sting: lands right after the last narration line ends
    if ORDER:
        tf = E(ORDER[-1]) + 0.06
        tf = min(tf, TOTAL - 0.8)
        # duck the loop out right at the chord
        g = np.ones(N)
        i0 = int((tf - 0.02) * SR)
        r = int(0.12 * SR)
        g[i0:i0 + r] = np.linspace(1, 0, len(g[i0:i0 + r]))
        g[i0 + r:] = 0
        mix *= g[:, None]
        mix += render_final_chord(tf)
    mix = simple_reverb(mix)
    # dead-silence sections: gate everything (incl. reverb tails) to true zero
    for nm, t0, t1 in segs:
        if nm == "silence":
            g = np.ones(N)
            i0, i1 = int(t0 * SR), int(t1 * SR)
            r = int(0.25 * SR)
            g[i0:i1] = 0
            g[i0:i0 + r] = np.linspace(1, 0, r) ** 2
            u = int(0.06 * SR)
            g[i1 - u:i1] = np.linspace(0, 1, u)
            mix *= g[:, None]
    # final fade-out tail + tiny fade-in
    fo = int(0.35 * SR)
    mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    mix[:int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))[:, None]
    # level: overall RMS -24 dBFS, peaks below -6 dBFS
    for _ in range(3):
        mix *= 10 ** ((-24 - db(mix)) / 20)
        mix = limiter(mix, -6.5)
    return mix


def gain_env_window(t0, t1, xf=0.15):
    """Short-faded window used to keep sub-sections of one layer clean."""
    g = np.zeros(N)
    a, b = max(0, t0 - xf), min(TOTAL, t1 + xf)
    i0, i1 = int(a * SR), int(b * SR)
    w = np.ones(i1 - i0)
    r = min(int(xf * SR), len(w) // 2)
    w[:r] = np.linspace(0, 1, r)
    w[-r:] = np.linspace(1, 0, r)
    g[i0:i1] = w
    return g[:, None]


# =================================================================== SFX ===
def sizzle(dur):
    n = fft_filter(noise(dur), 2500, 9000)
    t = tt(dur)
    crackle = (RNG.random(len(t)) < 0.0015) * RNG.random(len(t)) * 6
    crk = np.convolve(crackle, np.exp(-np.arange(80) / 12), "same")
    am = 0.6 + 0.4 * np.abs(fft_filter(RNG.standard_normal(len(t)), None, 18))
    s = n * am * 0.35 + fft_filter(crk, 2000, None) * 0.12
    return fade(s, 0.08, 0.25)


def engine(dur, f_fn, rough=0.35, nh=18):
    t = tt(dur)
    f = f_fn(t)
    f = f * (1 + 0.03 * fft_filter(RNG.standard_normal(len(t)), None, 25) * 3)
    ph = osc_phase(f)
    # pulsy engine tone: harmonics with lowpass-ish tilt
    s = np.zeros(len(t))
    for k in range(1, nh + 1):
        s += np.sin(2 * np.pi * k * ph + k) / k ** 0.9 / (1 + (k * f / 900) ** 2)
    firing = 0.6 + 0.4 * np.sin(2 * np.pi * ph * 0.5) ** 8  # cylinder thumps
    rum = fft_filter(noise(dur), 40, 400) * rough
    return (s * firing * 0.4 + rum) * 0.6


def coin(t_):
    a = square_add(988 * tt(0.07), 5) * 0.5
    t2 = tt(0.35)
    b = square_add(1319 * t2, 5) * 0.5 * np.exp(-t2 / 0.12)
    s = np.concatenate([fade(a, 0.001, 0.004), fade(b, 0.001, 0.05)])
    return s * 0.35


def sad_trombone():
    notes = [(58, 0.32), (57, 0.32), (56, 0.32), (55, 0.95)]  # Bb A Ab G
    out = []
    for i, (m, d) in enumerate(notes):
        t = tt(d)
        f = mtof(m) * 2 ** (-0.35 / 12 * (t / d))  # sag down
        if i == 3:
            f = f * (1 + 0.035 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.2))
        ph = osc_phase(f)
        env = np.minimum(1, t / 0.04) * np.minimum(1, (d - t) / 0.06)
        bright = 0.5 + 0.5 * env
        s = np.zeros(len(t))
        for k in range(1, 14):
            s += np.sin(2 * np.pi * k * ph) / k ** (1.8 - 0.8 * bright) * (1 if k < 6 else 0.6)
        wah = 0.55 + 0.45 * np.sin(np.pi * np.minimum(t / d, 1))  # wah per note
        out.append(fade(s * env * wah, 0.005, 0.02))
    s = np.concatenate(out)
    return fft_filter(s, 120, 2500) * 0.25


def sad_boop():
    out = []
    for m, d in ((67, 0.16), (64, 0.16), (60, 0.42)):
        t = tt(d)
        f = mtof(m) * 2 ** (-0.8 / 12 * t / d)
        s = np.sin(2 * np.pi * osc_phase(f)) + 0.25 * np.sin(4 * np.pi * osc_phase(f))
        out.append(fade(s * np.exp(-t / (d * 0.7)), 0.004, 0.03))
    return np.concatenate(out) * 0.3


def scratch_zip():
    """record-scratch-ish synth zip: fast forward/back pitch flick on a buzzy tone + noise."""
    d = 0.38
    t = tt(d)
    f = 300 + 900 * np.abs(np.sin(2 * np.pi * t / d * 1.5)) ** 0.7
    ph = osc_phase(f)
    s = saw_add(ph, 10, 1.0) * 0.35
    n = sweep_filter(noise(d), lambda x: 800 + 2500 * abs(np.sin(2 * np.pi * x / d * 1.5)),
                     lambda x: 3000 + 5000 * abs(np.sin(2 * np.pi * x / d * 1.5)))
    env = np.minimum(1, t / 0.01) * np.minimum(1, (d - t) / 0.05)
    return fade((s + n * 0.8) * env * 0.5, 0.002, 0.03)


def clock_tick(hi=True):
    tp = tt(0.06)
    f = 3200 if hi else 2500
    s = (np.sin(2 * np.pi * f * tp) + 0.6 * np.sin(2 * np.pi * f * 1.73 * tp)) * np.exp(-tp / 0.006)
    s += fft_filter(noise(0.06), 3000, None) * np.exp(-tp / 0.002) * 0.6
    return fade(s * 0.18, 0.0003, 0.01)


def footstep():
    d = 0.12
    t = tt(d)
    thud = np.sin(2 * np.pi * osc_phase(70 + 60 * np.exp(-t / 0.02))) * np.exp(-t / 0.035)
    scuff = fft_filter(noise(d), 300, 2500) * np.exp(-t / 0.02) * 0.4
    return fade((thud + scuff) * 0.6, 0.001, 0.02)


def squeak(dur=0.28, f0=2300):
    t = tt(dur)
    f = f0 * (1 + 0.12 * np.sin(2 * np.pi * 3 * t / dur)) * (1 + 0.02 * np.sin(2 * np.pi * 45 * t))
    ph = osc_phase(f)
    s = np.sin(2 * np.pi * ph) + 0.3 * np.sin(4 * np.pi * ph)
    am = (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 22 * t))) * np.sin(np.pi * t / dur) ** 0.5
    return fade(s * am * 0.15 + fft_filter(noise(dur), 2000, 6000) * 0.02, 0.01, 0.03)


def clunk():
    d = 0.3
    t = tt(d)
    s = np.sin(2 * np.pi * osc_phase(160 + 120 * np.exp(-t / 0.01))) * np.exp(-t / 0.05)
    s += fft_filter(noise(d), 250, 900) * np.exp(-t / 0.03) * 0.8
    s += 0.3 * np.sin(2 * np.pi * 410 * t) * np.exp(-t / 0.04)
    return fade(s * 0.7, 0.0005, 0.05)


def deflate():
    d = 0.75
    t = tt(d)
    f = 700 * (150 / 700) ** (t / d) * (1 + 0.06 * np.sin(2 * np.pi * 14 * t))
    s = square_add(osc_phase(f), 6) * np.minimum(1, (d - t) / 0.15) * 0.4
    return fade(s * 0.6, 0.003, 0.05)


def whoosh(d=0.9):
    n = noise(d)
    s = sweep_filter(n, lambda t: 150 + 1500 * min(t / (d * 0.5), 1),
                     lambda t: 600 + 5000 * min(t / (d * 0.5), 1))
    t = tt(d)
    env = np.sin(np.pi * np.minimum(t / d, 1)) ** 1.5
    return fade(s * env * 0.7, 0.01, 0.05)


def fire_bed(d):
    t = tt(d)
    rumble = fft_filter(noise(d), 25, 180) * 1.6
    roar = fft_filter(noise(d), 300, 1400) * 0.22 * (0.7 + 0.3 * np.abs(fft_filter(RNG.standard_normal(len(t)), None, 4)) * 3).clip(0, 1.5)
    # sparse random crackle clicks
    clicks = np.zeros(len(t))
    nclk = int(d * 14)
    pos = RNG.integers(0, len(t) - 400, nclk)
    for p in pos:
        L = int(RNG.integers(40, 250))
        c = RNG.standard_normal(L) * np.exp(-np.arange(L) / (L / 4)) * RNG.uniform(0.3, 1.0)
        clicks[p:p + L] += c
    clicks = fft_filter(clicks, 1200, 9000) * 0.9
    return rumble + roar + clicks


def hiss_off(d=1.0):
    n = noise(d)
    s = sweep_filter(n, lambda t: 2500 - 1500 * min(t / d, 1), lambda t: 11000 - 6000 * min(t / d, 1))
    t = tt(d)
    env = np.minimum(1, t / 0.03) * np.exp(-t / 0.3)
    return fade(s * env * 0.5, 0.005, 0.1)


def valve_squeak():
    d = 0.45
    t = tt(d)
    f = 1150 - 300 * (t / d) + 40 * fft_filter(RNG.standard_normal(len(t)), None, 30) * 6
    ph = osc_phase(f)
    stick = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 28 * t))  # stick-slip chatter
    s = (np.sin(2 * np.pi * ph) + 0.5 * np.sin(2 * np.pi * 2.03 * ph) + 0.3 * np.sin(2 * np.pi * 3.1 * ph)) * stick
    s = fade(s * 0.12, 0.01, 0.05)
    # metallic click at the end (partials of a struck pipe)
    tc = tt(0.25)
    c = sum(np.sin(2 * np.pi * fr * tc) * np.exp(-tc / dc) for fr, dc in
            ((1800, 0.05), (2950, 0.03), (4400, 0.02), (620, 0.08)))
    c = c * 0.12 + np.concatenate([fft_filter(noise(0.005), 2000, None) * 0.15, np.zeros(len(tc) - int(0.005 * SR))])
    return np.concatenate([s, fade(c, 0.0005, 0.03)])


def shing():
    d = 1.4
    t = tt(d)
    s = np.zeros(len(t))
    for fr, dc, a in ((2637, 0.6, 1), (3951, 0.45, 0.7), (5274, 0.35, 0.5), (6645, 0.25, 0.4), (8372, 0.2, 0.3)):
        s += a * np.sin(2 * np.pi * fr * t * (1 + 0.002 * np.sin(2 * np.pi * 6 * t))) * np.exp(-t / dc)
    swoosh = sweep_filter(noise(0.35), lambda x: 2000 + 8000 * x / 0.35, lambda x: 6000 + 9000 * x / 0.35)
    swoosh *= np.sin(np.pi * tt(0.35) / 0.35)
    out = np.zeros(len(t) + len(swoosh))
    out[:len(swoosh)] += swoosh * 0.5
    out[len(swoosh) - int(0.05 * SR):len(swoosh) - int(0.05 * SR) + len(t)] += s * 0.18
    return fade(out, 0.005, 0.1), (len(swoosh) / SR - 0.05)


def sparkle(buf, t0, d=0.8, n=10, gain=1.0):
    for i in range(n):
        tt_ = t0 + RNG.uniform(0, d)
        f = RNG.uniform(3000, 8000)
        tp = tt(0.12)
        p = np.sin(2 * np.pi * f * tp) * np.exp(-tp / 0.03)
        add(buf, fade(p, 0.001, 0.01), tt_, RNG.uniform(-0.8, 0.8), 0.07 * gain)


def tick(f):
    tp = tt(0.03)
    return fade(square_add(f * tp, 3) * np.exp(-tp / 0.008), 0.0005, 0.005) * 0.25


def impact():
    d = 1.8
    t = tt(d)
    boom = np.sin(2 * np.pi * osc_phase(34 + 70 * np.exp(-t / 0.08))) * np.exp(-t / 0.5)
    body = fft_filter(noise(d), 40, 900) * np.exp(-t / 0.12) * 0.6
    snap = fft_filter(noise(d), 2000, 10000) * np.exp(-t / 0.03) * 0.4
    return fade((boom + body + snap) * 0.9, 0.001, 0.3)


def bell_clang():
    d = 3.2
    t = tt(d)
    s = np.zeros(len(t))
    for fr, dc, amp in ((220, 1.6, 1.0), (440 * 1.19, 1.1, .6), (660 * 1.08, .8, .45), (880 * 1.3, .5, .35), (1320 * 1.11, .35, .25), (110, 2.2, .5)):
        s += amp * np.sin(2 * np.pi * fr * t) * np.exp(-t / dc)
    s += fft_filter(noise(d), 1500, 8000) * np.exp(-t / .02) * .5
    return fade(s * .35, .001, .2)


def register():
    tp = tt(.5)
    ding = (np.sin(2 * np.pi * 2093 * tp) + .5 * np.sin(2 * np.pi * 2637 * tp)) * np.exp(-tp / .18) * .25
    drawer = fft_filter(noise(.25), 200, 2500) * np.exp(-tt(.25) / .06) * .5
    out = np.zeros(len(tp)); out[:len(drawer)] += drawer; out += ding
    return fade(out, .001, .05)


def growl(d=1.6):
    t = tt(d)
    f = 60 + 25 * np.sin(2 * np.pi * 3.1 * t) + 15 * np.sin(2 * np.pi * 7.3 * t)
    s = saw_add(osc_phase(f), 8) * .4 + fft_filter(noise(d), 60, 400) * .6
    env = np.sin(np.pi * t / d) ** .7 * (.6 + .4 * np.abs(np.sin(2 * np.pi * 2.2 * t)))
    return fade(fft_filter(s * env, None, 900) * .9, .02, .1)


def murmur(d):
    t = tt(d)
    s = np.zeros(len(t))
    for k in range(6):
        band = fft_filter(noise(d), 300 + 120 * k, 900 + 150 * k)
        am = .5 + .5 * np.sin(2 * np.pi * (2.3 + k * .7) * t + k) ** 2
        s += band * am
    return fade(s * .18, .3, .4)


def robot_boop():
    out = []
    for f, dd in ((880, .09), (1320, .09), (1760, .14)):
        tp = tt(dd)
        out.append(np.sin(2 * np.pi * f * tp) * np.minimum(1, (dd - tp) / .02) * .3)
    return fade(np.concatenate(out), .002, .02)


def wind(d):
    n = noise(d)
    s = sweep_filter(n, lambda x: 300 + 250 * np.sin(2 * np.pi * x / 2.1), lambda x: 900 + 600 * np.sin(2 * np.pi * x / 1.7))
    return fade(s * .5, .4, .5)


def build_sfx():
    sfx = stereo()
    if has("crowd"):
        t0 = S("crowd"); t1 = S("bell") if has("bell") else nxt("crowd")
        add(sfx, np.stack([murmur(t1 - t0 + .3)] * 2, 1), t0, 0, .9)
    if has("bell"):
        add(sfx, bell_clang(), S("bell") + .05, 0, 1.2)
        add(sfx, bell_clang(), S("bell") + .75, 0, .8)
    if has("explode"):
        t0 = S("explode"); t1 = min(nxt("explode"), t0 + 1.7)
        t, k = t0 + .05, 0
        while t < t1:
            p = (t - t0) / (t1 - t0)
            add(sfx, tick(1000 * 2 ** (1.2 * p)), t, .3 if k % 2 else -.3, .55)
            t += .06; k += 1
        add(sfx, register(), t1, 0, 1.2)
        add(sfx, np.stack([murmur(1.8)] * 2, 1), t0 + .2, 0, 1.6)
        sparkle(sfx, t0 + .2, 1.2, 14, 1.2)
    if has("barista"):
        b0, b1 = S("barista"), nxt("barista")
        add(sfx, register(), b0 + .6, .3, 1.0)
        add(sfx, clunk(), b0 + .62 * (b1 - b0) + .15, .3, .7)
    if has("declined"):
        d0, d1 = S("declined"), nxt("declined")
        add(sfx, scratch_zip(), d0 + .3, 0, .9)
        for i in range(6):
            add(sfx, clunk(), d0 + .45 * (d1 - d0) + i * .12, (i - 2.5) * .15, .55)
    if has("noon"):
        add(sfx, growl(), S("noon") + .5, -.2, 1.0)
        add(sfx, growl(1.2), S("noon") + 1.6, .3, .7)
    if has("model"):
        for k, off in enumerate((.1, .4, .7, 1.0)):
            add(sfx, squeak(.22, 2000 + 250 * k), S("model") + off, .1, .6)
    if has("line"):
        add(sfx, register(), E("line") - .2, 0, 1.0)
        add(sfx, np.stack([murmur(nxt("line") - S("line"))] * 2, 1), S("line"), 0, 1.1)
    if has("apartment"):
        add(sfx, register(), S("apartment") + .4, .2, .9)
        sparkle(sfx, S("apartment") + .5, .6, 8)
    if has("phone"):
        add(sfx, robot_boop(), S("phone") + .55, .2, .9)
    if has("no"):
        add(sfx, tick(1400), S("no") + .3, 0, .8)
        add(sfx, robot_boop(), S("no") + .55 * (E("no") - S("no")), .2, .9)
    if has("robot"):
        add(sfx, whoosh(.7), S("robot") - .05, 0, .8)
        add(sfx, robot_boop(), S("robot") + .5, .3, 1.0)
        sparkle(sfx, S("robot") + .1, .6, 10)
    if has("walk"):
        t, i = S("walk") + .05, 0
        while t < nxt("walk"):
            add(sfx, footstep(), t, (i % 5 - 2) * .2, .45); t += .13; i += 1
    if has("walk") or has("plumbing"):
        t0 = S("walk") if has("walk") else S("plumbing")
        add(sfx, np.stack([wind(TOTAL - t0)] * 2, 1), t0, 0, 1.0)
    if has("plumbing"):
        p0, p1 = S("plumbing"), E("plumbing")
        add(sfx, sad_trombone(), p1 + .1, 0, 1.0)
    sfx[:int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))[:, None]
    sfx[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))[:, None]
    sfx = limiter(norm_peak(sfx, -3.5), -4.0)
    return sfx


def main():
    music = build_music()
    sfx = build_sfx()
    assert music.shape == (N, 2) and sfx.shape == (N, 2)
    write_wav(os.path.join(HERE, "music.wav"), music)
    write_wav(os.path.join(HERE, "sfx.wav"), sfx)
    pk = lambda x: 20 * np.log10(np.max(np.abs(x)) + 1e-12)
    print(f"total {TOTAL:.3f}s  ({N} samples)")
    print("sections:", ", ".join(f"{n} {a:.2f}-{b:.2f}" for n, a, b in segs))
    print(f"music: RMS {db(music):.1f} dBFS  peak {pk(music):.1f} dBFS")
    print(f"sfx:   RMS {db(sfx):.1f} dBFS  peak {pk(sfx):.1f} dBFS")


if __name__ == "__main__":
    main()
