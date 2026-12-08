#!/usr/bin/env python3
"""Synthesize music.wav and sfx.wav for the "Total Comp" reel.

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
BPM = 110.0
BEAT = 60.0 / BPM
BAR = 4 * BEAT
# progression C - G - Am - F (one bar each), roots in MIDI
PROG = [(48, [60, 64, 67]), (43, [59, 62, 67]), (45, [60, 64, 69]), (41, [60, 65, 69])]
# smug syncopated hook: 8 eighth notes per bar, None = rest
THEME = [[72, None, None, 79, None, 76, None, 74],
         [71, None, None, 74, None, 79, None, None],
         [72, None, None, 76, None, 81, 79, None],
         [77, None, 76, None, 74, None, 67, None]]
BASSPAT = [(0, 0), (1.5, 12), (2, 0), (3, 7), (3.5, 12)]


# --- instruments (return mono arrays) ---
def marimba(m, dur=0.45, bright=1.0):
    f = mtof(m)
    t = tt(dur)
    s = (np.sin(2 * np.pi * f * t) * np.exp(-t / 0.22)
         + 0.35 * bright * np.sin(2 * np.pi * 3.93 * f * t) * np.exp(-t / 0.05)
         + 0.08 * bright * np.sin(2 * np.pi * 9.5 * f * t) * np.exp(-t / 0.012))
    return fade(s, 0.002, 0.03)


def pluck(m, dur=0.3, nh=10, decay=0.09):
    f = mtof(m)
    t = tt(dur)
    s = saw_add(f * t, nh, 1.3) * np.exp(-t / decay)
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


def k808(m, dur=0.55, drive=1.4):
    """soft 808: pitched sine with a quick pitch drop and gentle saturation."""
    t = tt(dur)
    f = mtof(m) * (1 + 1.5 * np.exp(-t / 0.018))
    s = np.sin(2 * np.pi * osc_phase(f)) * np.exp(-t / 0.28)
    return fade(np.tanh(drive * s) / np.tanh(drive), 0.001, 0.05)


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
    if not tight:
        for d in (0.0, 0.011, 0.022):
            env += 0.6 * np.exp(-np.maximum(t - d, 0) / 0.006) * (t >= d)
    return fade(n * env * 0.25, 0.0005, 0.02)


def snap():
    t = tt(0.08)
    n = fft_filter(noise(0.08), 1800, 7000) * np.exp(-t / 0.012)
    return fade(n * 0.3, 0.0005, 0.01)


def hat(dur=0.05, open_=False):
    n = fft_filter(noise(dur if not open_ else 0.2), 7000, None)
    t = tt(len(n) / SR)
    return fade(n * np.exp(-t / (0.012 if not open_ else 0.06)) * 0.18, 0.0005, 0.005)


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


def clock_tick(hi=True):
    tp = tt(0.06)
    f = 3200 if hi else 2500
    s = (np.sin(2 * np.pi * f * tp) + 0.6 * np.sin(2 * np.pi * f * 1.73 * tp)) * np.exp(-tp / 0.006)
    s += fft_filter(noise(0.06), 3000, None) * np.exp(-tp / 0.002) * 0.6
    return fade(s * 0.18, 0.0003, 0.01)


# --- section map ---------------------------------------------------------
SECTION_OF = {
    "drone": "town", "babies": "town", "kinder": "town", "walkpast": "town",
    "offer100": "town", "said_no": "town", "offer200": "town", "dad": "town",
    "dadfall": "town", "me": "town",
    "apply": "hustle", "posting": "hustle", "posting2": "hustle", "kevin": "hustle",
    "attention": "hustle", "notpaying": "hustle",
    "reject1": "silence",
    "quant": "tense", "room": "tense", "flip": "tense", "lunch": "tense", "ev": "tense",
    "reject2": "silence",
    "buzz": "build", "final": "build", "screen": "build",
    "why": "hush", "human": "hush", "asking": "hold",
    "offer40": "triumph", "title": "triumph", "monday": "triumph",
    "faster": "twist",
}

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

LAYER_GAINS = {
    "town":    {"town": (1.0, 1.0)},
    "hustle":  {"hustle": (1.0, 1.12)},
    "silence": {},
    "tense":   {"tense": (0.9, 1.0)},
    "build":   {"build": (0.35, 1.0)},
    "hush":    {"hush": (1.0, 1.0)},
    "hold":    {"hold": (1.0, 1.0)},
    "triumph": {"triumph": (1.0, 1.1)},
    "twist":   {"twist": (1.0, 1.0)},
}
LAYERS = ["town", "hustle", "tense", "build", "hush", "hold", "triumph", "twist"]


def layer_ranges(layer):
    return [(t0, t1) for (nm, t0, t1) in segs if layer in LAYER_GAINS[nm]]


def gain_env(layer, xfade=0.2):
    g = np.zeros(N)
    for k, (nm, t0, t1) in enumerate(segs):
        i0, i1 = int(t0 * SR), min(int(t1 * SR), N)
        if layer in LAYER_GAINS[nm]:
            a, b = LAYER_GAINS[nm][layer]
            g[i0:i1] = np.linspace(a, b, i1 - i0)
        elif nm == "silence" and k > 0 and layer in LAYER_GAINS[segs[k - 1][0]]:
            # keep the previous layer at full level into the silence so the hard
            # gate (not the crossfade) makes the comedic cut exactly at t0
            g[i0:min(i1, i0 + int(0.2 * SR))] = LAYER_GAINS[segs[k - 1][0]][layer][1]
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
    pos = (t - bar * BAR) / BEAT
    return bar, pos


def render_groove(ranges, style, transpose=0, margin=0.4):
    """Main theme groove; style: town | hustle | triumph"""
    buf = stereo()
    if not ranges:
        return buf
    for t in beats_in(ranges, BEAT / 2, margin):
        bar, pos = bar_info(t)
        root, chord = PROG[bar % 4]
        e = int(round(pos * 2)) % 8
        tr = transpose
        m = THEME[bar % 4][e]
        # melody
        if style in ("town", "hustle"):
            if m is not None:
                add(buf, pluck(m + tr, 0.28, 12, 0.11), t, -0.25, 0.34)
                add(buf, glock(m + tr + 12, 0.35), t + 0.004, 0.3, 0.05)
        elif style == "triumph":
            if m is not None:
                add(buf, marimba(m + tr), t, -0.25, 0.30)
                add(buf, marimba(m + tr + 12, bright=0.6), t, 0.25, 0.16)
                add(buf, pluck(m + tr, 0.3, 14), t, 0.0, 0.18)
        if style == "hustle":
            arp = chord + [c + 12 for c in chord] + [chord[0] + 24, chord[1] + 24]
            add(buf, pluck(arp[e] + tr, 0.18, 12), t + BEAT / 4, 0.35, 0.14)
        # offbeat chord stabs
        if e % 2 == 1:
            for c in chord:
                add(buf, pluck(c + tr, 0.16), t, 0.35, 0.10 if style == "town" else 0.13)
        b = int(round(pos * 2))
        # low end
        if style == "town":
            if b in (0, 5):
                add(buf, k808(root + tr - 12, 0.6), t, 0, 0.42)
            if b in (2, 6):
                add(buf, snap(), t, 0.15, 0.45)
            add(buf, hat(), t, 0.4, 0.22 if b % 2 else 0.12)
        elif style == "hustle":
            for bp, iv in BASSPAT:
                if abs(pos - bp) < 1e-3:
                    add(buf, k808(root + iv + tr - 12, 0.3, 1.8), t, 0, 0.34)
            if b % 2 == 0:
                add(buf, kick(0.7), t, 0, 0.5)
            if b in (2, 6):
                add(buf, clap(0.14), t, 0.0, 0.45)
            add(buf, hat(), t, 0.4, 0.24)
            add(buf, hat(), t + BEAT / 4, -0.3, 0.12)
        elif style == "triumph":
            if b % 2 == 0:
                add(buf, kick(1.3, 0.45), t, 0, 0.75)
            if b in (0, 3, 4):
                add(buf, k808(root + tr - 12, 0.5, 1.6), t, 0, 0.35)
            if b in (2, 6):
                add(buf, clap(), t, 0, 0.6)
            add(buf, hat(), t, 0.4, 0.3)
            add(buf, hat(), t + BEAT / 4, -0.4, 0.15)
            if b == 0:
                add(buf, pad([c + tr for c in chord] + [chord[0] + tr + 12], BAR + 0.3, 0.05, 0.3, 10, 1.1), t, 0, 0.38)
    return buf


def render_tense(ranges):
    """quant: clock tick on every beat, low pulse, thin dark drone."""
    buf = stereo()
    for t0, t1 in ranges:
        a, b = max(0, t0 - 0.3), min(TOTAL, t1 + 0.3)
        k = int(np.ceil(a / BEAT))
        while k * BEAT < b:
            t = k * BEAT
            add(buf, clock_tick(k % 2 == 0), t, 0.35 if k % 2 else -0.35, 0.9)
            add(buf, thump(0.3, 40), t, 0, 0.55)
            k += 1
        d = b - a
        tb = tt(d)
        dr = (np.sin(2 * np.pi * 55 * tb) + 0.4 * np.sin(2 * np.pi * 82.4 * tb + 1)) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.5 * tb))
        add(buf, fade(dr * 0.12, 0.3, 0.3), a)
        add(buf, pad([57, 60], d, 0.4, 0.3, 5, 1.9) * 0.10, a, 0.2)
    return buf


def render_build(ranges):
    """phone buzz -> AI interview: rising pad + heartbeat kick that speeds up."""
    buf = stereo()
    for t0, t1 in ranges:
        a, b = max(0, t0 - 0.3), min(TOTAL, t1 + 0.3)
        d = b - a
        t = tt(d)
        f = 110 * 2 ** (np.linspace(0, 1, len(t)))
        riser = saw_add(osc_phase(f), 8, 1.4) * np.linspace(0.1, 1, len(t)) ** 2
        p = pad([57, 60, 64], d, 0.6, 0.2, 6, 1.5) * np.linspace(0.5, 1.0, len(t))
        add(buf, fade(fft_filter(riser, None, 2500) * 0.12, 0.05, 0.2) + p * 0.35, a)
        hb = a + 0.05
        while hb < b - 0.3:
            prog = (hb - a) / d
            add(buf, kick(0.5, 0.3), hb, 0, 0.55 + 0.3 * prog)
            add(buf, kick(0.3, 0.25), hb + 0.2, 0, 0.35 + 0.2 * prog)
            hb += 60 / (72 + 48 * prog)
    return buf


def render_hush(ranges):
    """why/human: near silence -- a thin high pad."""
    buf = stereo()
    for t0, t1 in ranges:
        a, b = max(0, t0 - 0.2), min(TOTAL, t1 + 0.3)
        add(buf, pad([69, 76], b - a, 0.25, 0.3, 4, 2.0) * 0.12, a, 0.1)
    return buf


def render_hold(ranges):
    """asking: a single held note that leans in, then the gate takes it to zero."""
    buf = stereo()
    for t0, t1 in ranges:
        a, b = max(0, t0 - 0.2), min(TOTAL, t1 + 0.3)
        d = b - a
        tb = tt(d)
        s = pad([71], d, 0.2, 0.2, 5, 1.6) * np.linspace(0.6, 1.0, len(tb))
        add(buf, s * 0.22, a, 0.0)
        add(buf, fade(np.sin(2 * np.pi * 61.7 * tb) * 0.1, 0.2, 0.2), a)
    return buf


def tape_stop(src, t0, d, end_speed=0.35):
    """Return src with time after t0 played by a slowing tape (pitch + tempo drop)."""
    out = src.copy()
    i0 = int(t0 * SR)
    n = min(int(d * SR), N - i0)
    tau = np.arange(n) / SR
    speed = 1 - (1 - end_speed) * (tau / d) ** 1.3
    speed *= 1 + 0.012 * np.sin(2 * np.pi * 5.5 * tau) * (tau / d)  # wobble/detune
    pos = i0 + np.cumsum(speed)
    for ch in range(2):
        out[i0:i0 + n, ch] = np.interp(pos, np.arange(N), src[:, ch])
    out[i0 + n:] = 0
    return out


def render_twist(ranges, tf):
    """faster: happy theme slows/detunes into an ominous low drone."""
    buf = stereo()
    for t0, t1 in ranges:
        src = render_groove([(t0, min(TOTAL, t0 + 3.0))], "triumph")
        d = max(0.3, tf - t0)
        slow = tape_stop(src, t0, d)
        slow = np.stack([fft_filter(slow[:, c], None, 6000) for c in range(2)], 1)
        add(buf, slow, 0)
        tb = tt(d + 0.3)
        dr = (np.sin(2 * np.pi * osc_phase(55 - 14 * np.minimum(tb / d, 1))) +
              0.35 * fft_filter(saw_add(osc_phase(41.2 + 0 * tb), 10), None, 400))
        env = np.minimum(1, tb / d) ** 1.5
        add(buf, fade(dr * env * 0.55, 0.05, 0.25), t0)
    return buf


def render_final_chord(t):
    """dark final chord (C - G - Eb - Gb - Ab): rings out to the end."""
    buf = stereo()
    d = TOTAL - t
    p = pad([36, 48, 51, 54, 56], d, 0.04, min(1.0, d * 0.5), 10, 1.5)
    p = fft_filter(p, None, 1800)
    add(buf, p * 0.55, t)
    tb = tt(d)
    add(buf, fade(np.sin(2 * np.pi * mtof(24) * tb) * np.exp(-tb / 1.5) * 0.7, 0.005, 0.3), t)
    for i, m in enumerate([48, 51, 54]):
        add(buf, marimba(m, min(d, 1.4), 0.5), t + i * 0.04, -0.3 + 0.3 * i, 0.3)
    add(buf, kick(1.2, 0.6), t, 0, 0.7)
    return buf


def simple_reverb(x, decay=0.35, length=1.2, wet=0.18):
    n = int(length * SR)
    t = np.arange(n) / SR
    out = x.copy()
    L = len(x) + n - 1
    nf = 1 << (L - 1).bit_length()
    for ch in range(2):
        ir = fft_filter(RNG.standard_normal(n), 200, 7000) * np.exp(-t / decay)
        ir[: int(0.012 * SR)] = 0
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
    for i in range(1, nb):
        gm[i] = min(gm[i], gm[i - 1] + 0.02)
    gs = np.interp(np.arange(len(x)), np.arange(nb) * block + block / 2, gm)
    return np.clip(x * gs[:, None], -thr, thr)


def final_time():
    tf = E(ORDER[-1]) + 0.06
    return min(tf, TOTAL - 0.8)


def build_music():
    mix = stereo()
    tf = final_time()
    for layer in LAYERS:
        rng_ = layer_ranges(layer)
        if not rng_:
            continue
        if layer in ("town", "hustle", "triumph"):
            buf = render_groove(rng_, layer)
            if layer == "triumph":
                for t0, _ in rng_:
                    add(buf, crash(), t0, 0.2, 0.8)
                    add(buf, kick(1.5, 0.6), t0, 0, 0.9)
                    add(buf, pad([60, 64, 67, 72, 76], 1.2, 0.02, 0.8, 10, 1.0), t0, 0, 0.45)
        elif layer == "tense":
            buf = render_tense(rng_)
        elif layer == "build":
            buf = render_build(rng_)
        elif layer == "hush":
            buf = render_hush(rng_)
        elif layer == "hold":
            buf = render_hold(rng_)
        elif layer == "twist":
            buf = render_twist(rng_, tf)
        mix += buf * gain_env(layer)[:, None]
    # duck everything out right at the dark chord, then let the chord ring to the end
    g = np.ones(N)
    i0 = int((tf - 0.02) * SR)
    r = int(0.12 * SR)
    g[i0:i0 + r] = np.linspace(1, 0, len(g[i0:i0 + r]))
    g[i0 + r:] = 0
    mix *= g[:, None]
    mix += render_final_chord(tf)
    mix = simple_reverb(mix)
    # gates (after reverb so tails die too): (t_off, t_on, fade_out_s, fade_in_s)
    gates = [(t0, t1, 0.012, 0.06) for nm, t0, t1 in segs if nm == "silence"]
    # tiny hold: the last ~0.22 s before the triumph lands is dead air
    for k, (nm, t0, t1) in enumerate(segs):
        if nm == "hold" and k + 1 < len(segs):
            gates.append((max(t0, t1 - 0.22), t1, 0.06, 0.004))
    for t_off, t_on, fo, fi in gates:
        g = np.ones(N)
        i0, i1 = int(t_off * SR), int(t_on * SR)
        g[i0:i1] = 0
        a = int(fo * SR)
        g[i0:i0 + a] = np.linspace(1, 0, len(g[i0:i0 + a]))
        u = int(fi * SR)
        g[max(i0, i1 - u):i1] = np.linspace(0, 1, i1 - max(i0, i1 - u))
        mix *= g[:, None]
    fo = int(0.35 * SR)
    mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    mix[:int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))[:, None]
    for _ in range(3):
        mix *= 10 ** ((-24 - db(mix)) / 20)
        mix = limiter(mix, -6.5)
    return mix


# =================================================================== SFX ===
def place(buf, sig, t, pan=0.0, peak_db=-12.0):
    """Normalize a one-shot to an absolute peak (dBFS) and drop it in at t."""
    add(buf, norm_peak(sig, peak_db), t, pan)


def whoosh(d=0.3, hi=6000):
    n = noise(d)
    s = sweep_filter(n, lambda t: 200 + 1800 * min(t / d, 1), lambda t: 900 + hi * min(t / d, 1), win=1024)
    t = tt(d)
    env = np.sin(np.pi * np.minimum(t / d, 1)) ** 2
    return fade(s * env, 0.005, 0.02)


def kaching(big=False):
    d = 0.9 if big else 0.6
    t = tt(d)
    ka = fft_filter(noise(0.05), 1500, 7000) * np.exp(-tt(0.05) / 0.008)
    knock = np.sin(2 * np.pi * 900 * tt(0.05)) * np.exp(-tt(0.05) / 0.01) * 0.5
    ch = np.zeros(len(t))
    for fr, dc, a in ((2093, 0.35, 1), (2637, 0.3, .7), (3136, 0.25, .5), (4186, 0.18, .4), (5274, 0.12, .3)):
        ch += a * np.sin(2 * np.pi * fr * t) * np.exp(-t / (dc * (1.4 if big else 1)))
    ch *= 1 + 0.3 * np.sin(2 * np.pi * 22 * t)  # shimmer
    off = int(0.07 * SR)
    out = np.zeros(len(t) + off)
    out[:len(ka)] += ka + knock
    out[off:] += ch * 0.35
    return fade(out, 0.0005, 0.05)


def coin_ping(f):
    t = tt(0.18)
    return fade((np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.51 * t)) * np.exp(-t / 0.045), 0.0005, 0.01)


def coin_shower(buf, t0, d, n, peak_db):
    for i in range(n):
        place(buf, coin_ping(RNG.uniform(3000, 6500)), t0 + d * (i / n) ** 1.3 + RNG.uniform(0, 0.02),
              RNG.uniform(-0.8, 0.8), peak_db - RNG.uniform(0, 6))


def wah_down():
    d = 0.7
    t = tt(d)
    f = 520 * (130 / 520) ** (t / d) * (1 + 0.04 * np.sin(2 * np.pi * 7 * t))
    s = square_add(osc_phase(f), 9)
    s = sweep_filter(s, lambda x: 80, lambda x: 400 + 2600 * np.sin(np.pi * min(x / d, 1)) ** 2)
    env = np.minimum(1, t / 0.02) * np.minimum(1, (d - t) / 0.12)
    return fade(s * env, 0.003, 0.05)


def stamp():
    d = 0.5
    t = tt(d)
    thud = np.sin(2 * np.pi * osc_phase(50 + 110 * np.exp(-t / 0.015))) * np.exp(-t / 0.13)
    slap = fft_filter(noise(d), 250, 2500) * np.exp(-t / 0.012) * 0.7
    wood = np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.04) * 0.4
    return fade(np.tanh(1.6 * (thud + slap + wood)), 0.0005, 0.08)


def buzzer(d=0.45):
    t = tt(d)
    s = square_add(98 * t, 12) + square_add(104 * t, 12)
    s = fft_filter(s, 80, 2500)
    return fade(s * np.minimum(1, (d - t) / 0.03), 0.005, 0.02)


def scratch_zip():
    d = 0.38
    t = tt(d)
    f = 300 + 900 * np.abs(np.sin(2 * np.pi * t / d * 1.5)) ** 0.7
    s = saw_add(osc_phase(f), 10, 1.0) * 0.35
    n = sweep_filter(noise(d), lambda x: 800 + 2500 * abs(np.sin(2 * np.pi * x / d * 1.5)),
                     lambda x: 3000 + 5000 * abs(np.sin(2 * np.pi * x / d * 1.5)))
    env = np.minimum(1, t / 0.01) * np.minimum(1, (d - t) / 0.05)
    return fade((s + n * 0.8) * env, 0.002, 0.03)


def cricket():
    d = 0.16
    t = tt(d)
    carrier = np.sin(2 * np.pi * 4300 * t) + 0.2 * np.sin(2 * np.pi * 8600 * t)
    pulses = np.zeros(len(t))
    for k in range(4):
        c = 0.012 + k * 0.032
        pulses += np.exp(-((t - c) / 0.007) ** 2)
    return fade(carrier * pulses, 0.001, 0.01)


def metal(partials, d, scale=1.0):
    t = tt(d)
    s = sum(a * np.sin(2 * np.pi * fr * scale * t) * np.exp(-t / dc) for fr, dc, a in partials)
    return fade(s, 0.0003, 0.02)


COIN = ((3520, 0.25, 1.0), (5280, 0.15, 0.5), (7900, 0.08, 0.35), (2210, 0.3, 0.3))


def spin_shimmer(d):
    t = tt(d)
    rate = 10 + 25 * (t / d)  # spinning gets faster as it falls
    am = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(rate) / SR)
    s = (np.sin(2 * np.pi * 3520 * t) + 0.6 * np.sin(2 * np.pi * 5280 * t + 1)) * am
    s += fft_filter(noise(d), 5000, 11000) * am * 0.3
    return fade(s * np.sin(np.pi * t / d) ** 0.6, 0.02, 0.05)


def squeak(dur=0.28, f0=2300):
    t = tt(dur)
    f = f0 * (1 + 0.12 * np.sin(2 * np.pi * 3 * t / dur)) * (1 + 0.02 * np.sin(2 * np.pi * 45 * t))
    ph = osc_phase(f)
    s = np.sin(2 * np.pi * ph) + 0.3 * np.sin(4 * np.pi * ph)
    am = (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 22 * t))) * np.sin(np.pi * t / dur) ** 0.5
    return fade(s * am * 0.15 + fft_filter(noise(dur), 2000, 6000) * 0.02, 0.01, 0.03)


def vibrate(d=0.32):
    t = tt(d)
    s = square_add(osc_phase(165 + 6 * np.sin(2 * np.pi * 9 * t)), 10)
    s = fft_filter(s, 90, 1400) * (0.75 + 0.25 * np.sign(np.sin(2 * np.pi * 31 * t)))
    return fade(s, 0.015, 0.03)


def boot_chime():
    out = np.zeros(int(1.3 * SR))
    for i, m in enumerate([72, 76, 79, 84]):
        f = mtof(m)
        t = tt(1.3 - i * 0.07)
        s = (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)) * np.exp(-t / 0.5) * np.minimum(1, t / 0.012)
        out[int(i * 0.07 * SR):int(i * 0.07 * SR) + len(s)] += s * (1 - 0.12 * i)
    return fade(out, 0.002, 0.2)


def ui_blip():
    t = tt(0.07)
    f = np.where(t < 0.03, 1568, 2349)
    s = np.sin(2 * np.pi * osc_phase(f)) * np.minimum(1, (0.07 - t) / 0.02)
    return fade(s, 0.002, 0.01)


def impact(d=1.6, f0=34, sweep=70):
    t = tt(d)
    boom = np.sin(2 * np.pi * osc_phase(f0 + sweep * np.exp(-t / 0.08))) * np.exp(-t / 0.5)
    body = fft_filter(noise(d), 40, 900) * np.exp(-t / 0.12) * 0.6
    snap_ = fft_filter(noise(d), 2000, 10000) * np.exp(-t / 0.03) * 0.4
    return fade(boom + body + snap_, 0.001, 0.3)


def clack():
    d = 0.06
    t = tt(d)
    s = fft_filter(noise(d), 1200, 6000) * np.exp(-t / 0.005)
    s += np.sin(2 * np.pi * 320 * t) * np.exp(-t / 0.012) * 0.8
    return fade(s, 0.0003, 0.01)


def tick(f):
    tp = tt(0.03)
    return fade(square_add(f * tp, 3) * np.exp(-tp / 0.008), 0.0005, 0.005)


def sparkle(buf, t0, d=0.8, n=10, peak_db=-22):
    for i in range(n):
        f = RNG.uniform(3000, 8000)
        tp = tt(0.12)
        p = fade(np.sin(2 * np.pi * f * tp) * np.exp(-tp / 0.03), 0.001, 0.01)
        place(buf, p, t0 + RNG.uniform(0, d), RNG.uniform(-0.8, 0.8), peak_db - RNG.uniform(0, 5))


PUNCH = {"said_no", "offer200", "notpaying", "lunch", "asking", "faster"}


def build_sfx():
    sfx = stereo()
    cues = []
    # transition whoosh on every cut (peak lands on the cut); bigger on punchlines
    for i, sh in enumerate(ORDER):
        big = sh in PUNCH
        d = 0.36 if big else 0.26
        place(sfx, whoosh(d, 7000 if big else 4500), S(sh) - d * 0.55, 0.25 if i % 2 else -0.25,
              -19 if big else -25)
    if has("offer100"):
        place(sfx, kaching(), E("offer100") - 0.15, 0.2, -10); cues.append("offer100 ka-ching")
    if has("offer200"):
        t0 = E("offer200") - 0.05
        place(sfx, kaching(True), t0, -0.25, -9)
        place(sfx, kaching(True), t0 + 0.2, 0.25, -8)
        sparkle(sfx, t0 + 0.1, 0.5, 8, -20); cues.append("offer200 double ka-ching")
    if has("dadfall"):
        a, b = S("dadfall"), E("dadfall")
        place(sfx, wah_down(), a + 0.42 * (b - a), 0, -13); cues.append("dadfall wah")
    for sh in ("reject1", "reject2"):
        if has(sh):
            ts = max(S(sh), E(sh) - 0.03)
            place(sfx, stamp(), ts, 0, -5)
            place(sfx, buzzer(), ts + 0.12, 0, -15); cues.append(f"{sh} stamp+buzzer")
    if has("notpaying"):
        place(sfx, scratch_zip(), E("notpaying") + 0.03, 0, -11); cues.append("notpaying scratch")
    if has("lunch"):
        place(sfx, cricket(), E("lunch") + 0.12, 0.4, -17); cues.append("lunch cricket")
    if has("flip"):
        a, b = S("flip"), nxt("flip")
        tl = a + 0.7 * (b - a)
        place(sfx, metal(COIN, 0.5), a + 0.12, 0.1, -13)
        place(sfx, spin_shimmer(tl - a - 0.15), a + 0.15, -0.1, -24)
        place(sfx, metal(COIN, 0.3, 0.75), tl, 0.0, -14)
        place(sfx, metal(COIN, 0.2, 0.78), tl + 0.08, 0.05, -20)
        place(sfx, metal(COIN, 0.15, 0.8), tl + 0.13, 0.05, -26); cues.append("flip ting/spin/clink")
    if has("ev"):
        a = S("ev")
        place(sfx, squeak(0.24, 2200), a + 0.1, 0.1, -19)
        place(sfx, squeak(0.18, 2500), a + 0.4, 0.1, -20); cues.append("ev marker")
    if has("buzz"):
        tb = E("buzz") - 0.25
        place(sfx, vibrate(), tb, 0.2, -13)
        place(sfx, vibrate(), tb + 0.45, 0.2, -13); cues.append("buzz vibrate x2")
    if has("screen"):
        place(sfx, boot_chime(), S("screen") + 0.08, 0, -15); cues.append("screen chime")
    for sh in ("why", "asking"):
        if has(sh):
            place(sfx, ui_blip(), S(sh) + 0.05, 0.3, -19); cues.append(f"{sh} blip")
    if has("offer40"):
        th = E("offer40") - 0.2
        place(sfx, impact(1.4, 40, 60), th, 0, -8)
        place(sfx, kaching(True), th, 0, -8)
        coin_shower(sfx, th + 0.05, 0.9, 22, -17)
        sparkle(sfx, th + 0.1, 1.0, 14, -19); cues.append("offer40 cash hit")
    if has("title"):
        t, k = S("title") + 0.05, 0
        while k < 8:
            place(sfx, clack(), t, 0.15 * ((k % 3) - 1), -16 - (k % 2) * 2)
            t += 0.075 + 0.04 * ((k * 7) % 3) / 2; k += 1
        cues.append("title typewriter")
    if has("faster"):
        a, b = S("faster"), E("faster")
        t, iv, k = a + 0.05, 0.2, 0
        while t < b + 0.05:
            place(sfx, tick(1200 + 900 * (t - a) / max(0.1, b - a)), t, 0.3 if k % 2 else -0.3, -20)
            t += iv; iv = max(0.03, iv * 0.8); k += 1
        place(sfx, impact(2.0, 28, 50), final_time(), 0, -6); cues.append("faster ticks+boom")
    sfx[:int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))[:, None]
    sfx[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))[:, None]
    sfx = limiter(sfx, -3.5)
    print("sfx cues:", ", ".join(cues))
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
