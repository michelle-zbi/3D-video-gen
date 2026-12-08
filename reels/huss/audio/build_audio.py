#!/usr/bin/env python3
"""Synthesize music.wav and sfx.wav for the "Huss Valley" reel.

Everything is generated from scratch (numpy only). Every cue is placed relative
to the shot start/end times in ../timing.json, so after the narration is
regenerated just rerun:  python3 build_audio.py
Cues whose shot is missing are skipped.
Outputs: music.wav, sfx.wav (48 kHz, stereo, 16-bit, exactly timing total long).
"""
import json, os, wave
import numpy as np

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
TIMING = os.path.join(HERE, "..", "timing.json")
RNG = np.random.default_rng(11)

# music sits ~17 dB under the voice (voice active RMS ~ -15.5 dBFS, +4 dB in mix.sh)
MUSIC_RMS_DB = -28.5
SFX_CEIL_DB = -6.0          # sfx limiter ceiling; voice peaks ~ -1.6 dBFS (+4 in mix)

# ----------------------------------------------------------------- timing ---
with open(TIMING) as f:
    T = json.load(f)
TOTAL = float(T["total"])
N = int(round(TOTAL * SR))
SHOTS = {l["shot"]: l for l in T["lines"]}
ORDER = [l["shot"] for l in T["lines"]]


def S(shot):
    return float(SHOTS[shot]["start"])


def E(shot):
    return float(SHOTS[shot]["end"])


def nxt(shot):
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
    n = min(len(sig), len(buf) - i0)
    if n > 0:
        buf[i0:i0 + n] += sig[:n]


def tt(dur):
    return np.arange(max(1, int(dur * SR))) / SR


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
    return RNG.standard_normal(max(1, int(dur * SR)))


def sweep_filter(x, lo_fn, hi_fn, win=1024):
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


def norm_peak(x, db_):
    p = np.max(np.abs(x)) + 1e-12
    return x * (10 ** (db_ / 20) / p)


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


def smooth(g, sec):
    """Smooth a gain curve with a Hann kernel of `sec` seconds (edge-padded)."""
    k = np.hanning(max(3, int(sec * SR)))
    k /= k.sum()
    p = len(k)
    gp = np.concatenate([np.full(p, g[0]), g, np.full(p, g[-1])])
    L = len(gp) + len(k) - 1
    nf = 1 << (L - 1).bit_length()
    sm = np.fft.irfft(np.fft.rfft(gp, nf) * np.fft.rfft(k, nf), nf)[:L]
    off = p + len(k) // 2
    return sm[off:off + len(g)]


def limiter(x, thr_db, block=240, look=3):
    thr = 10 ** (thr_db / 20)
    nb = int(np.ceil(len(x) / block))
    ab = np.max(np.abs(x), axis=1)
    pk = np.array([ab[i * block:(i + 1) * block].max(initial=0) for i in range(nb)])
    g = np.minimum(1, thr / (pk + 1e-12))
    gm = g.copy()
    for s in range(1, look + 1):
        gm = np.minimum(gm, np.roll(g, s))
        gm = np.minimum(gm, np.roll(g, -s))
    for i in range(1, nb):
        gm[i] = min(gm[i], gm[i - 1] + 0.02)
    gs = np.interp(np.arange(len(x)), np.arange(nb) * block + block / 2, gm)
    return np.clip(x * gs[:, None], -thr, thr)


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


def span_mask(ranges, lead=0.0, tail=0.0):
    m = np.zeros(N)
    for a, b in ranges:
        i0, i1 = max(0, int((a - lead) * SR)), min(N, int((b + tail) * SR))
        m[i0:i1] = 1
    return m


# ================================================================= MUSIC ===
BPM = 125.0
BEAT = 60.0 / BPM
BAR = 4 * BEAT
# F major, bouncy I - V - vi - IV  (F C Dm Bb)
PROG = [(41, [65, 69, 72]), (36, [64, 67, 72]), (38, [62, 65, 69]), (34, [62, 65, 70])]
# playful marimba hook, 8 eighths per bar (None = rest)
HOOK = [[77, None, 72, 77, None, 81, None, 79],
        [76, None, 72, None, 79, None, 76, None],
        [74, None, 77, 81, None, 77, None, 74],
        [74, 77, None, 82, None, 81, 79, None]]


def marimba(m, dur=0.4, bright=1.0):
    f = mtof(m)
    t = tt(dur)
    s = (np.sin(2 * np.pi * f * t) * np.exp(-t / 0.2)
         + 0.35 * bright * np.sin(2 * np.pi * 3.93 * f * t) * np.exp(-t / 0.04)
         + 0.07 * bright * np.sin(2 * np.pi * 9.5 * f * t) * np.exp(-t / 0.01))
    return fade(s, 0.002, 0.03)


def pluck(m, dur=0.25, nh=10, decay=0.08):
    f = mtof(m)
    t = tt(dur)
    return fade(saw_add(f * t, nh, 1.4) * np.exp(-t / decay), 0.002, 0.03) * 0.5


def musicbox(m, dur=1.2):
    f = mtof(m)
    t = tt(dur)
    s = (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2.0 * f * t) * np.exp(-t / 0.3)
         + 0.12 * np.sin(2 * np.pi * 5.4 * f * t) * np.exp(-t / 0.04)) * np.exp(-t / 0.55)
    return fade(s, 0.002, 0.15)


def bass(m, dur=0.3):
    f = mtof(m)
    t = tt(dur)
    s = (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)) * np.exp(-t / 0.16)
    return fade(s, 0.004, 0.04)


def kick(punch=1.0, dur=0.3):
    t = tt(dur)
    f = 48 + (100 + 40 * punch) * np.exp(-t / 0.03)
    s = np.sin(2 * np.pi * osc_phase(f)) * np.exp(-t / (0.1 + 0.04 * punch))
    return fade(s, 0.001, 0.02)


def shaker(acc=False):
    d = 0.06
    t = tt(d)
    n = fft_filter(noise(d), 5000, 12000)
    env = np.minimum(1, t / 0.008) * np.exp(-t / (0.022 if acc else 0.014))
    return fade(n * env * 0.16, 0.0005, 0.005)


def clap(dur=0.16):
    n = fft_filter(noise(dur), 900, 5000)
    t = tt(dur)
    env = np.exp(-t / 0.05)
    for d in (0.0, 0.01, 0.02):
        env += 0.6 * np.exp(-np.maximum(t - d, 0) / 0.006) * (t >= d)
    return fade(n * env * 0.22, 0.0005, 0.02)


def pad(notes, dur, attack=0.3, release=0.4, nh=8, bright=1.3):
    t = tt(dur)
    s = np.zeros(len(t))
    for m in notes:
        for det in (-0.06, 0.0, 0.06):
            s += saw_add(mtof(m + det) * t + RNG.random(), nh, bright)
    s /= (3 * len(notes))
    env = np.minimum(1, t / attack) * np.minimum(1, (dur - t) / release).clip(0, 1)
    return s * env


def crash(dur=1.4):
    n = fft_filter(noise(dur), 4000, 14000)
    t = tt(dur)
    return fade(n * np.exp(-t / 0.45) * 0.25, 0.001, 0.2)


def steps_on_grid(ranges, step, margin=0.3):
    out = []
    for t0, t1 in ranges:
        a, b = max(0, t0 - margin), min(TOTAL, t1 + margin)
        k = int(np.ceil(a / step))
        while k * step < b:
            out.append(k * step)
            k += 1
    return sorted(set(round(x, 6) for x in out))


def render_bouncy(ranges):
    """marimba hook + pluck offbeat chords + soft kick + shaker + bass."""
    buf = stereo()
    for t in steps_on_grid(ranges, BEAT / 4):
        k = int(round(t / (BEAT / 4)))
        bar = k // 16
        six = k % 16
        root, chord = PROG[bar % 4]
        # shaker on every 16th, accents on offbeat 8ths
        add(buf, shaker(six % 4 == 2), t, 0.45, 0.55 if six % 4 == 2 else 0.3)
        if six % 2:
            continue
        e = six // 2
        m = HOOK[bar % 4][e]
        if m is not None:
            add(buf, marimba(m), t, -0.2, 0.34)
        if e % 2 == 1:
            for c in chord:
                add(buf, pluck(c - 12, 0.16), t, 0.3, 0.09)
        if e % 2 == 0:
            add(buf, kick(0.6), t, 0, 0.42)
        if e in (2, 6):
            add(buf, clap(), t, -0.05, 0.25)
        if e in (0, 3, 4, 7):
            add(buf, bass(root + (12 if e == 7 else 0), 0.28), t, 0, 0.38)
    return buf


def render_lullaby(ranges):
    """slow dreamy music box arpeggio + warm pad, half tempo, low-passed."""
    buf = stereo()
    lb = 60.0 / 70.0  # 70 BPM feel
    arp = [0, 1, 2, 1]
    for t0, t1 in ranges:
        a, b = max(0, t0 - 0.3), min(TOTAL, t1 + 0.6)
        t, k = a, 0
        while t < b:
            bar = k // 4
            root, chord = PROG[(bar * 2) % 4]  # F, Dm, F, Dm ...: sleepy two-chord
            add(buf, musicbox(chord[arp[k % 4]] + 12, 1.4), t, 0.3 * np.sin(k), 0.30)
            if k % 4 == 0:
                d = min(4 * lb + 0.6, b - t + 0.6)
                add(buf, pad([root + 12] + chord, d, 0.5, 0.6, 6, 1.8) * 0.5, t, 0)
                add(buf, bass(root, 1.5) * 0.6, t, 0)
            t += lb
            k += 1
    for ch in range(2):
        buf[:, ch] = fft_filter(buf[:, ch], None, 1400)
    return buf


def bright_hit(t):
    """'won': crash + stacked major chord + kick."""
    buf = stereo()
    add(buf, crash(), t, 0.2, 0.7)
    add(buf, kick(1.4, 0.5), t, 0, 0.8)
    add(buf, pad([65, 69, 72, 77, 81], 1.4, 0.01, 0.9, 10, 1.0), t, 0, 0.5)
    for i, m in enumerate([77, 81, 84, 89]):
        add(buf, marimba(m, 0.6), t + 0.03 * i, -0.3 + 0.2 * i, 0.28)
    return buf


def build_music():
    # lullaby window: night .. softlife; bouncy elsewhere
    lul = []
    if has("night"):
        l0 = S("night")
        l1 = S("investor") if has("investor") else (nxt("softlife") if has("softlife") else nxt("night"))
        lul.append((l0, l1))
    bouncy_r = []
    cur = 0.0
    for a, b in lul:
        bouncy_r.append((cur, a))
        cur = b
    bouncy_r.append((cur, TOTAL))
    gb = smooth(span_mask(bouncy_r), 0.25)
    gl = smooth(span_mask(lul), 0.6)
    mix = render_bouncy(bouncy_r) * gb[:, None] + render_lullaby(lul) * gl[:, None] * 0.85
    # snap back at investor: hard edge, small pickup
    if has("investor") and lul:
        i0 = int(S("investor") * SR)
        g = np.ones(N)
        g[i0 - int(0.05 * SR):i0] = np.linspace(1, 0.3, int(0.05 * SR))
        mix *= g[:, None]
        add(mix, kick(1.0, 0.4), S("investor"), 0, 0.5)
    # duck -6 dB under the crowd chants
    chants = [(S(s), E(s)) for s in ("chant_open", "chant2", "chant3", "chant_end") if has(s)]
    duck = 1 - (1 - 10 ** (-6 / 20)) * smooth(span_mask(chants, 0.08, 0.12), 0.12)
    mix *= duck[:, None]
    mix = simple_reverb(mix)
    # gates: (t_off, t_on, fade_out, fade_in)
    gates = []
    t_hit = None
    if has("judges"):
        t_on = S("won") + 0.1 if has("won") else nxt("judges")
        gates.append((S("judges") - 0.02, t_on, 0.05, 0.003))
        if has("won"):
            t_hit = t_on
    if has("thenme"):  # record scratch -> dead air for a beat
        t_on = S(ORDER[ORDER.index("thenme") + 1]) if ORDER.index("thenme") + 1 < len(ORDER) else TOTAL
        gates.append((S("thenme") - 0.3, t_on, 0.02, 0.08))
    for t_off, t_on, fo, fi in gates:
        g = np.ones(N)
        i0, i1 = int(t_off * SR), int(t_on * SR)
        g[i0:i1] = 0
        a = int(fo * SR)
        g[i0:i0 + a] = np.linspace(1, 0, len(g[i0:i0 + a]))
        u = int(fi * SR)
        g[max(i0, i1 - u):i1] = np.linspace(0, 1, i1 - max(i0, i1 - u))
        mix *= g[:, None]
    # level: RMS over the non-gated parts
    act = np.max(np.abs(mix), axis=1) > 1e-4
    mix *= 10 ** ((MUSIC_RMS_DB - db(mix[act])) / 20)
    if t_hit is not None:
        hit = bright_hit(t_hit)
        mix += norm_peak(hit, -10)
    fo = int(0.6 * SR)
    mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    mix[:int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))[:, None]
    mix = limiter(mix, -9.0)
    return mix, lul, chants, gates


# =================================================================== SFX ===
CUES = []


def place(buf, sig, t, pan=0.0, peak_db=-12.0):
    add(buf, norm_peak(sig, peak_db), t, pan)


def cue(name, t):
    CUES.append((t, name))


def footstep(heavy=1.0):
    d = 0.12
    t = tt(d)
    thud = np.sin(2 * np.pi * osc_phase(60 + 90 * np.exp(-t / 0.012))) * np.exp(-t / 0.04)
    scuff = fft_filter(noise(d), 300, 3500) * np.exp(-t / 0.015) * 0.5
    return fade(thud * heavy + scuff, 0.0005, 0.02)


def pant(d=0.16, f=1400):
    """breathy 'hhh' burst."""
    t = tt(d)
    n = fft_filter(noise(d), f * 0.45, f * 2.2)
    env = np.minimum(1, t / 0.02) * np.exp(-np.maximum(t - 0.02, 0) / (d * 0.4))
    return fade(n * env, 0.002, 0.03)


def stampede(buf, a, b, peak_db=-15, runners=10, ramp=None):
    """many runners, random pans; ramp=(g0,g1) linear gain over the span."""
    for r in range(runners):
        step = RNG.uniform(0.15, 0.2)
        t = a + RNG.uniform(0, step)
        pan = RNG.uniform(-0.9, 0.9)
        while t < b:
            g = 1.0 if ramp is None else ramp[0] + (ramp[1] - ramp[0]) * (t - a) / max(1e-3, b - a)
            place(buf, footstep(RNG.uniform(0.7, 1.2)), t, pan, peak_db - RNG.uniform(0, 5) + 20 * np.log10(max(g, 1e-3)))
            t += step * RNG.uniform(0.92, 1.08)


def crowd_breath(buf, a, b, syll, peak_db=-17):
    """breathy 'hhh-hhh' bursts locked to the chant syllables, then panting."""
    for t0 in syll:
        for v in range(6):
            place(buf, pant(RNG.uniform(0.12, 0.18), RNG.uniform(900, 1900)),
                  t0 + RNG.uniform(-0.02, 0.03), RNG.uniform(-0.8, 0.8), peak_db - RNG.uniform(0, 5))
    t = syll[-1] + 0.25 if syll else a
    k = 0
    while t < b:
        for v in range(3):
            place(buf, pant(0.14 if k % 2 == 0 else 0.1, RNG.uniform(800, 1600)),
                  t + RNG.uniform(-0.02, 0.02), RNG.uniform(-0.8, 0.8), peak_db - 4 - RNG.uniform(0, 4) - 2 * k)
        t += 0.2
        k += 1


def beep(d=0.08, f=2400):
    t = tt(d)
    return fade(square_add(f * t, 4), 0.002, 0.005)


def grunt(d=0.18):
    t = tt(d)
    f = 110 * (1 - 0.2 * t / d)
    tone = saw_add(osc_phase(f), 12, 1.2)
    s = fft_filter(tone + noise(d) * 0.8, 120, 900)
    env = np.minimum(1, t / 0.015) * np.exp(-t / (d * 0.5))
    return fade(s * env, 0.002, 0.03)


def thump(dur=0.2, f0=70):
    t = tt(dur)
    f = 40 + f0 * np.exp(-t / 0.03)
    return fade(np.sin(2 * np.pi * osc_phase(f)) * np.exp(-t / 0.07), 0.002, 0.03)


def motor_whir(d):
    t = tt(d)
    f = 95 + 25 * np.minimum(1, t / 0.4)
    s = saw_add(osc_phase(f), 20, 1.1) * 0.5 + fft_filter(noise(d), 1500, 4500) * 0.25
    s = fft_filter(s, 60, 3000) * (1 + 0.15 * np.sin(2 * np.pi * 7 * t))
    return fade(s, 0.15, 0.2)


def ding():
    d = 1.0
    t = tt(d)
    s = sum(a * np.sin(2 * np.pi * fr * t) * np.exp(-t / dc)
            for fr, dc, a in ((1568, 0.45, 1), (3136, 0.25, 0.3), (4704, 0.1, 0.12)))
    s2 = np.zeros_like(s)
    o = int(0.11 * SR)
    s2[o:] = (np.sin(2 * np.pi * 2093 * t[:-o]) + 0.3 * np.sin(2 * np.pi * 4186 * t[:-o])) * np.exp(-t[:-o] / 0.5)
    return fade(s + s2, 0.0005, 0.1)


def whoosh(d=0.3, hi=6000):
    s = sweep_filter(noise(d), lambda x: 200 + 1800 * min(x / d, 1), lambda x: 900 + hi * min(x / d, 1))
    t = tt(d)
    return fade(s * np.sin(np.pi * np.minimum(t / d, 1)) ** 2, 0.005, 0.02)


def clink():
    d = 0.4
    t = tt(d)
    s = sum(a * np.sin(2 * np.pi * fr * t) * np.exp(-t / dc)
            for fr, dc, a in ((2700, 0.12, 1), (4410, 0.07, 0.6), (6230, 0.04, 0.4)))
    s += fft_filter(noise(d), 3000, None) * np.exp(-t / 0.003) * 0.6
    return fade(s, 0.0003, 0.05)


def gong_sting(d=1.6):
    """ominous low brass + gong."""
    t = tt(d)
    brass = sum(saw_add(osc_phase(np.full(len(t), mtof(m))), 14, 1.1) for m in (37, 44, 49))
    brass = sweep_filter(brass, lambda x: 40, lambda x: 300 + 900 * np.exp(-x / 0.25))
    brass *= np.minimum(1, t / 0.03) * np.exp(-t / 0.7)
    gong = sum(a * np.sin(2 * np.pi * fr * t) * np.exp(-t / dc)
               for fr, dc, a in ((73, 1.0, 1), (117, 0.8, .6), (171, .6, .5), (233, .5, .35), (311, .35, .25)))
    gong *= 1 + 0.15 * np.sin(2 * np.pi * 3 * t)
    return fade(brass * 0.5 + gong * 0.7, 0.002, 0.3)


def record_scratch():
    d = 0.42
    t = tt(d)
    # two back-and-forth strokes, the second one dragging down
    sp = np.sin(2 * np.pi * t / d * 1.5)
    f = 250 + 1200 * np.abs(sp) ** 0.8 * (1 - 0.4 * t / d)
    tone = saw_add(osc_phase(f), 12, 1.0) * 0.4
    n = sweep_filter(noise(d), lambda x: 600 + 2500 * abs(np.sin(2 * np.pi * x / d * 1.5)),
                     lambda x: 2500 + 6000 * abs(np.sin(2 * np.pi * x / d * 1.5)), win=512)
    env = np.minimum(1, t / 0.008) * np.minimum(1, (d - t) / 0.04)
    return fade((tone + n) * env, 0.001, 0.02)


def chirp_bird(f0):
    d = RNG.uniform(0.07, 0.12)
    t = tt(d)
    f = f0 * (1 + 0.35 * np.sin(np.pi * t / d)) * (1 + 0.05 * np.sin(2 * np.pi * 60 * t))
    return fade(np.sin(2 * np.pi * osc_phase(f)) * np.sin(np.pi * t / d), 0.002, 0.005)


def doppler_pass(d=0.8):
    """shouted-style stinger: noisy whoosh + buzzy tone that pitch-drops and pans past."""
    t = tt(d)
    x = (t - d / 2) / (d / 4)
    amp = 1 / (1 + x ** 2)
    f = 420 * (1 - 0.25 * np.tanh(x))
    tone = fft_filter(saw_add(osc_phase(f), 10, 1.2), 150, 2500)
    wh = sweep_filter(noise(d), lambda u: 300, lambda u: 1200 + 6000 / (1 + ((u - d / 2) / (d / 5)) ** 2))
    s = (tone * 0.35 + wh) * amp
    pan = np.tanh(x)
    a = (pan + 1) * np.pi / 4
    return np.stack([s * np.cos(a), s * np.sin(a)], 1) * np.sqrt(2)


def key_click(f=None):
    d = 0.035
    t = tt(d)
    f = f or RNG.uniform(1800, 3200)
    s = fft_filter(noise(d), 1500, 9000) * np.exp(-t / 0.004)
    s += np.sin(2 * np.pi * f * t) * np.exp(-t / 0.006) * 0.5
    s += np.sin(2 * np.pi * 380 * t) * np.exp(-t / 0.008) * 0.4
    return fade(s, 0.0003, 0.005)


J_KEY = key_click(2400)


def typing(buf, a, b, peak_db=-20, rate=14, pan=0.0, spread=0.6):
    t = a
    while t < b:
        place(buf, key_click(), t, pan + RNG.uniform(-spread, spread), peak_db - RNG.uniform(0, 6))
        t += RNG.exponential(1 / rate) + 0.012


def clock_tick(hi=True):
    tp = tt(0.06)
    f = 3200 if hi else 2500
    s = (np.sin(2 * np.pi * f * tp) + 0.6 * np.sin(2 * np.pi * f * 1.73 * tp)) * np.exp(-tp / 0.006)
    return fade(s, 0.0003, 0.01)


def snore(d=0.9):
    """cartoon snore: low rattly inhale, then a whistly exhale."""
    d1 = d * 0.6
    t = tt(d1)
    rattle = saw_add(osc_phase(np.full(len(t), 70.0)), 20, 0.9) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 28 * t)))
    rattle = fft_filter(rattle + noise(d1) * 0.6, 60, 1200) * np.sin(np.pi * t / d1) ** 0.7
    d2 = d - d1
    t2 = tt(d2)
    wh = np.sin(2 * np.pi * osc_phase(1500 - 600 * t2 / d2)) * np.sin(np.pi * t2 / d2) * 0.35
    wh += fft_filter(noise(d2), 800, 3000) * np.sin(np.pi * t2 / d2) * 0.3
    return fade(np.concatenate([rattle, wh]), 0.01, 0.05)


def rising_chime():
    out = np.zeros(int(1.1 * SR))
    for i, m in enumerate([77, 81, 84, 89]):
        t = tt(1.1 - i * 0.08)
        s = (np.sin(2 * np.pi * mtof(m) * t) + 0.25 * np.sin(4 * np.pi * mtof(m) * t)) * np.exp(-t / 0.4)
        i0 = int(i * 0.08 * SR)
        out[i0:i0 + len(s)] += s * np.minimum(1, t / 0.01)
    return fade(out, 0.002, 0.15)


def boing():
    d = 0.5
    t = tt(d)
    f = 180 * (1 + 1.8 * (t / d)) * (1 + 0.15 * np.sin(2 * np.pi * 14 * t) * np.exp(-t / 0.25))
    return fade(np.sin(2 * np.pi * osc_phase(f)) * np.exp(-t / 0.3), 0.002, 0.05)


def success_chime():
    out = np.zeros(int(0.9 * SR))
    for i, m in enumerate([84, 91]):
        t = tt(0.9 - i * 0.1)
        s = (np.sin(2 * np.pi * mtof(m) * t) + 0.3 * np.sin(4 * np.pi * mtof(m) * t)) * np.exp(-t / 0.3)
        out[int(i * 0.1 * SR):int(i * 0.1 * SR) + len(s)] += s
    return fade(out, 0.001, 0.1)


def soft_riser(d):
    t = tt(d)
    s = sweep_filter(noise(d), lambda x: 300 + 1500 * (x / d) ** 2, lambda x: 800 + 7000 * (x / d) ** 2)
    tone = np.sin(2 * np.pi * osc_phase(220 * 2 ** (t / d))) * 0.25
    env = (t / d) ** 2
    return fade((s + tone) * env, 0.05, 0.005)


def crowd_cheer(d=2.0):
    t = tt(d)
    env = np.minimum(1, t / 0.08) * np.exp(-np.maximum(t - 0.4, 0) / 0.7)
    out = np.zeros((len(t), 2))
    for v in range(14):
        f = RNG.uniform(500, 1500)
        n = fft_filter(noise(d), f * 0.6, f * 2.5)
        vib = 1 + 0.4 * np.sin(2 * np.pi * RNG.uniform(3, 7) * t + RNG.random() * 6)
        pan = RNG.uniform(-0.9, 0.9)
        a = (pan + 1) * np.pi / 4
        s = n * vib * env
        out[:, 0] += s * np.cos(a)
        out[:, 1] += s * np.sin(a)
    # clapping
    for c in range(30):
        tc = RNG.uniform(0.05, d * 0.8)
        cl = fft_filter(noise(0.03), 800, 5000) * np.exp(-tt(0.03) / 0.006)
        i0 = int(tc * SR)
        pan = RNG.uniform(-0.8, 0.8)
        a = (pan + 1) * np.pi / 4
        g = 2.0 * np.exp(-max(tc - 0.4, 0) / 0.7)
        out[i0:i0 + len(cl), 0] += cl[:len(out) - i0] * np.cos(a) * g
        out[i0:i0 + len(cl), 1] += cl[:len(out) - i0] * np.sin(a) * g
    return out * fade(np.ones(len(t)), 0.01, 0.3)[:, None]


def confetti_pop():
    d = 0.25
    t = tt(d)
    pop = fft_filter(noise(d), 300, 6000) * np.exp(-t / 0.015)
    pop += np.sin(2 * np.pi * osc_phase(400 + 600 * np.exp(-t / 0.01))) * np.exp(-t / 0.03) * 0.6
    return fade(pop, 0.0003, 0.03)


def cricket():
    d = 0.16
    t = tt(d)
    carrier = np.sin(2 * np.pi * 4300 * t) + 0.2 * np.sin(2 * np.pi * 8600 * t)
    pulses = sum(np.exp(-((t - (0.012 + k * 0.032)) / 0.007) ** 2) for k in range(4))
    return fade(carrier * pulses, 0.001, 0.01)


def build_sfx():
    sfx = stereo()
    # --- crowd chants: stampede + breathy "hhh" locked to huss-huss-huss
    for sh in ("chant_open", "chant2", "chant3", "chant_end"):
        if not has(sh):
            continue
        a, b = S(sh), E(sh)
        syll = [a + (b - a) * k / 3 + 0.03 for k in range(3)]
        end = min(TOTAL, nxt(sh) + 0.1) if sh != "chant_end" else min(TOTAL, b + 0.9)
        stampede(sfx, max(0, a - 0.2), end, -16, 10)
        crowd_breath(sfx, a, end, syll, -18)
        cue(f"{sh}: stampede + breathy hhh x3 + panting", a)
    # --- alarm: digital beep-beep-beep (x2 groups)
    if has("alarm"):
        a = S("alarm") + 0.02
        for g in range(2):
            for k in range(4):
                place(sfx, beep(), a + g * 0.5 + k * 0.09, 0.35, -17)
        cue("alarm: digital beep-beep-beep x2", a)
    # --- pushups: three grunt + thump reps
    if has("pushups"):
        a, b = S("pushups"), E("pushups")
        for k in range(3):
            tk = a + 0.15 + k * (b - a - 0.3) / 3
            place(sfx, thump(0.2, 60), tk, -0.1, -15)
            place(sfx, grunt(), tk + 0.02, -0.1, -19)
        cue("pushups: 3x grunt + thump", a + 0.15)
    # --- treadmill: motor whir + thumping steps
    if has("treadmill"):
        a, b = S("treadmill"), nxt("treadmill")
        place(sfx, motor_whir(b - a), a, 0.2, -24)
        t = a + 0.05
        while t < b - 0.05:
            place(sfx, footstep(1.0), t, 0.15, -19)
            t += 0.31
        cue("treadmill: motor whir + steps", a)
    # --- open to work: notification ding
    if has("opentowork"):
        t = E("opentowork") - 0.05
        place(sfx, ding(), t, 0.25, -14)
        cue("opentowork: notification ding", t)
    # --- espresso: throw whoosh + clink catch
    if has("espresso"):
        tc = E("espresso") - 0.12
        place(sfx, whoosh(0.32, 5000), tc - 0.3, -0.4, -21)
        place(sfx, clink(), tc, 0.3, -15)
        cue("espresso: throw whoosh + clink", tc - 0.3)
    # --- warning: ominous brass/gong sting
    gong_at = None
    if has("warning"):
        gong_at = S("warning") + 0.08
        g = gong_sting(1.6)
        if has("thenme"):  # choke at the scratch
            cut = int((S("thenme") - 0.3 - gong_at) * SR)
            if 0 < cut < len(g):
                g[cut:] *= 0.0
                g[max(0, cut - int(0.03 * SR)):cut] *= np.linspace(1, 0, cut - max(0, cut - int(0.03 * SR)))
        place(sfx, g, gong_at, 0, -11)
        cue("warning: low brass/gong sting", gong_at)
    # --- then me: record scratch, then dead air (music gated too)
    if has("thenme"):
        t = S("thenme") - 0.3
        place(sfx, record_scratch(), t, 0, -11)
        cue("thenme: record scratch -> silence", t)
    # --- stroll: soft birds
    if has("stroll"):
        a, b = S("stroll"), nxt("stroll")
        t = a + 0.05
        while t < b - 0.1:
            f0 = RNG.uniform(3200, 5200)
            pan = RNG.uniform(-0.8, 0.8)
            for k in range(RNG.integers(2, 4)):
                place(sfx, chirp_bird(f0 * RNG.uniform(0.95, 1.08)), t + k * 0.1, pan, -25 - RNG.uniform(0, 4))
            t += RNG.uniform(0.3, 0.5)
        cue("stroll: birds", a)
    # --- grind: dad sprints past (Doppler whoosh + quick steps)
    if has("grind"):
        a = S("grind")
        d = 0.9
        t0 = a - 0.25
        add(sfx, norm_peak(doppler_pass(d), -14), t0)
        for k in range(6):
            tk = t0 + 0.1 + k * 0.13
            place(sfx, footstep(1.1), tk, -0.8 + 1.6 * k / 5, -20 + 6 * np.exp(-((k - 2.5) / 1.5) ** 2))
        cue("grind: Doppler pass + sprint steps", t0)
    # --- typing (whole town)
    if has("typing"):
        a, b = S("typing"), nxt("typing")
        typing(sfx, a + 0.05, b, -19, 22, 0, 0.8)
        cue("typing: keyboard clatter", a + 0.05)
    # --- sleepbag: snore
    if has("sleepbag"):
        t = S("sleepbag") + 0.25
        place(sfx, snore(0.9), t, 0, -17)
        cue("sleepbag: snore", t)
    # --- hour shots: clatter + clock ticks (+ snore on hour12)
    for sh in ("hour12", "hour18", "hour23"):
        if not has(sh):
            continue
        a, b = S(sh), nxt(sh)
        rate = {"hour12": 12, "hour18": 9, "hour23": 14}[sh]
        typing(sfx, a + 0.05, b - 0.05, -22, rate, -0.2, 0.5)
        t, k = a + 0.02, 0
        while t < b:
            place(sfx, clock_tick(k % 2 == 0), t, 0.5, -21)
            t += 0.5
            k += 1
        txt = "clatter + clock ticks"
        if sh == "hour12":
            place(sfx, snore(1.0), E(sh) - 0.3, -0.3, -18)
            txt += " + snore"
        cue(f"{sh}: {txt}", a)
    # --- jjj: one key repeating
    if has("jjj"):
        a, b = S("jjj"), nxt("jjj")
        t = a + 0.05
        while t < b - 0.05:
            place(sfx, J_KEY, t, -0.2, -15)
            t += 0.18
        cue("jjj: single key j j j j", a + 0.05)
    # --- wake: boing + rising chime on "woke up"
    if has("wake"):
        t = E("wake") - 0.45
        place(sfx, boing(), t, 0, -17)
        place(sfx, rising_chime(), t + 0.15, 0.2, -16)
        cue("wake: stretch boing + rising chime", t)
    # --- build: fast typing burst + success chime
    if has("build"):
        a, b = S("build"), E("build")
        typing(sfx, a + 0.05, a + 0.05 + 0.6 * (b - a), -18, 26, 0, 0.4)
        place(sfx, success_chime(), b - 0.05, 0.1, -14)
        cue("build: typing burst + success chime", a + 0.05)
    # --- button: soft riser ending on the next cut
    if has("button"):
        a, b = S("button") + 0.3, nxt("button")
        if b - a > 0.3:
            place(sfx, soft_riser(b - a), a, 0, -20)
            cue("button: soft riser -> cut", a)
    # --- won: crowd cheer + confetti pop (with the music hit)
    if has("won"):
        t = S("won") + 0.1
        add(sfx, norm_peak(crowd_cheer(2.0), -13), t)
        place(sfx, confetti_pop(), t, -0.3, -12)
        place(sfx, confetti_pop(), t + 0.06, 0.35, -14)
        cue("won: cheer + confetti pop", t)
    # --- night: crickets
    if has("night"):
        a, b = S("night"), nxt("night")
        t = a + 0.1
        k = 0
        while t < b:
            place(sfx, cricket(), t, 0.5 if k % 3 else -0.4, -26 - (k % 2) * 3)
            t += 0.42
            k += 1
        cue("night: crickets", a + 0.1)
    # --- investor + sprinting: approaching footsteps, getting louder into chant_end
    if has("investor"):
        a = S("investor") + 0.6
        b = S("chant_end") if has("chant_end") else nxt("sprinting") if has("sprinting") else nxt("investor")
        stampede(sfx, a, b, -16, 5, ramp=(0.08, 1.0))
        cue("investor/sprinting: approaching footsteps crescendo", a)
    sfx[:int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))[:, None]
    fo = int(0.4 * SR)
    sfx[-fo:] *= np.linspace(1, 0, fo)[:, None]
    sfx = limiter(sfx, SFX_CEIL_DB)
    return sfx


def main():
    music, lul, chants, gates = build_music()
    sfx = build_sfx()
    assert music.shape == (N, 2) and sfx.shape == (N, 2)
    write_wav(os.path.join(HERE, "music.wav"), music)
    write_wav(os.path.join(HERE, "sfx.wav"), sfx)
    pk = lambda x: 20 * np.log10(np.max(np.abs(x)) + 1e-12)
    print(f"total {TOTAL:.3f}s  ({N} samples)")
    print("lullaby:", ", ".join(f"{a:.2f}-{b:.2f}" for a, b in lul))
    print("chant ducks:", ", ".join(f"{a:.2f}-{b:.2f}" for a, b in chants))
    print("music gates:", ", ".join(f"{a:.2f}-{b:.2f}" for a, b, _, _ in gates))
    print("sfx cues:")
    for t, name in sorted(CUES):
        print(f"  {t:6.2f}  {name}")
    print(f"music: RMS {db(music):.1f} dBFS  peak {pk(music):.1f} dBFS")
    print(f"sfx:   RMS {db(sfx):.1f} dBFS  peak {pk(sfx):.1f} dBFS")


if __name__ == "__main__":
    main()
