#!/usr/bin/env python3
"""Synthesize music.wav and sfx.wav for the "Waiting for GTA 6" reel.

Everything is generated from scratch (numpy only). Every cue is placed relative
to the shot start/end times in ../timing.json, so after the narration is
regenerated just rerun:  python3 build_audio.py
Cues whose shot is missing are skipped.
Outputs: music.wav, sfx.wav (48 kHz, stereo, 16-bit, exactly timing total long).

Music: original retro 80s synthwave-ish bed, 110 BPM, A minor (gated snare,
16th arp bass, bright lead hook) -> build (releaseday..midnight) -> hard cut at
blackout -> slam back -> carefree C-major cruise (mine..noload) -> lone held
note under grandpa2/gta7. Not modelled on any GTA theme.
"""
import json, os, wave
import numpy as np

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
TIMING = os.path.join(HERE, "..", "timing.json")
VOICE = os.path.join(HERE, "..", "voice.wav")
RNG = np.random.default_rng(6)

# Music bed sits ~17 dB under the voice as heard in mix.sh: the mono voice is
# upmixed to stereo (-3 dB per channel) and raised +4 dB. MUSIC_RMS_DB is
# derived from ../voice.wav below (active-speech RMS); fallback if missing.
MUSIC_UNDER_VOICE_DB = 17.0
MUSIC_RMS_FALLBACK_DB = -38.5
SFX_CEIL_DB = -6.0          # sfx limiter ceiling; voice peaks ~ -2.8 dBFS


def voice_active_rms_db():
    try:
        with wave.open(VOICE) as w:
            ch = w.getnchannels()
            x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float) / 32768
            x = x.reshape(-1, ch).mean(1)
            sr = w.getframerate()
    except Exception:
        return None
    hop = sr // 20
    b = x[: len(x) // hop * hop].reshape(-1, hop)
    r = np.sqrt((b ** 2).mean(1))
    act = r > 10 ** (-40 / 20)
    if not act.any():
        return None
    return 20 * np.log10(np.sqrt((b[act] ** 2).mean()))


_v = voice_active_rms_db()
VOICE_IN_MIX_DB = None if _v is None else _v - 3.0 + 4.0
MUSIC_RMS_DB = MUSIC_RMS_FALLBACK_DB if _v is None else VOICE_IN_MIX_DB - MUSIC_UNDER_VOICE_DB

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



def first(*vals):
    """first value that is not None."""
    for v in vals:
        if v is not None:
            return v
    return None


def sS(shot):
    return S(shot) if has(shot) else None


def window(a, b, fin=0.01, fout=0.01):
    """gain curve: 1 inside [a, b], linear ramp up over [a, a+fin], down over [b-fout, b]."""
    g = np.zeros(N)
    i0, i1 = max(0, int(round(a * SR))), min(N, int(round(b * SR)))
    if i1 <= i0:
        return g
    g[i0:i1] = 1
    u = min(int(fin * SR), i1 - i0)
    if u > 0:
        g[i0:i0 + u] = np.linspace(0, 1, u)
    d = min(int(fout * SR), i1 - i0)
    if d > 0:
        g[i1 - d:i1] *= np.linspace(1, 0, d)
    return g


# ================================================================= MUSIC ===
BPM = 110.0
BEAT = 60.0 / BPM
STEP = BEAT / 4
BAR = 4 * BEAT

# A minor, i - VI - III - VII  (Am F C G)
PROG_MIN = [(33, [57, 60, 64]), (29, [57, 60, 65]), (36, [55, 60, 64]), (31, [55, 59, 62])]
# cheeky lead hook, 8 eighths per bar (None = rest); original
HOOK_MIN = [[69, None, 72, 69, None, 76, 74, None],
            [72, None, 69, None, 65, 67, 69, None],
            [67, None, 72, 76, None, 74, 72, None],
            [71, 74, None, 71, 67, None, 69, None]]
# carefree "free roam" lift: C major, I - V - vi - IV (C G Am F)
PROG_MAJ = [(36, [60, 64, 67]), (31, [59, 62, 67]), (33, [60, 64, 69]), (29, [60, 65, 69])]
HOOK_MAJ = [[76, None, 79, 84, None, 79, 81, None],
            [83, None, 79, None, 74, 76, 79, None],
            [81, None, 76, 72, None, 76, 77, 79],
            [77, None, 81, None, 79, 77, 76, None]]
# 16th-note octave pattern for the arp bass
BASS_PAT = [0, 12, 0, 12, 0, 12, 0, 7, 0, 12, 0, 12, 0, 12, 10, 12]

_CACHE = {}


def cached(key, fn):
    if key not in _CACHE:
        _CACHE[key] = fn()
    return _CACHE[key]


def pluck(m, dur=0.25, nh=10, decay=0.08):
    f = mtof(m)
    t = tt(dur)
    return fade(saw_add(f * t, nh, 1.4) * np.exp(-t / decay), 0.002, 0.03) * 0.5


def kick(punch=1.0, dur=0.3):
    t = tt(dur)
    f = 48 + (100 + 40 * punch) * np.exp(-t / 0.03)
    s = np.sin(2 * np.pi * osc_phase(f)) * np.exp(-t / (0.1 + 0.04 * punch))
    return fade(s, 0.001, 0.02)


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


def synth_bass(m, cutoff=900.0, dur=None):
    dur = dur or STEP * 0.95
    t = tt(dur)
    s = fft_filter(saw_add(mtof(m) * t, 16, 1.0), 30, cutoff, 2)
    return fade(s * np.exp(-t / 0.11), 0.002, 0.012)


def lead(m, dur, cutoff=3500.0):
    t = tt(dur)
    f = mtof(m) * (1 + 0.005 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.15))
    s = np.zeros(len(t))
    for det in (-0.07, 0.07):
        ph = osc_phase(f * 2 ** (det / 12))
        s += 0.5 * square_add(ph, 8) + 0.3 * saw_add(ph + 0.3, 10, 1.0)
    s = fft_filter(s, 150, cutoff, 2)
    env = np.minimum(1, t / 0.006) * (0.7 + 0.3 * np.exp(-t / 0.08))
    return fade(s * env, 0.003, 0.05)


def gated_snare(dur=0.24):
    t = tt(dur)
    n = fft_filter(noise(dur), 250, 9000)
    body = np.sin(2 * np.pi * osc_phase(185 + 70 * np.exp(-t / 0.01))) * np.exp(-t / 0.05)
    env = np.maximum(np.exp(-t / 0.02), 0.42)      # big flat 'gated reverb' tail
    return fade(n * env * 0.6 + body * 0.5, 0.0005, 0.018)


def hat(open_=False):
    d = 0.18 if open_ else 0.05
    t = tt(d)
    n = fft_filter(noise(d), 7000, 15000)
    return fade(n * np.exp(-t / (0.06 if open_ else 0.012)), 0.0005, 0.01)


def render_groove(anchor, a, b, prog, hook, lift=False, hook_from_bar=0):
    """drums + arp bass + pad + lead hook on a 16th grid anchored at `anchor`."""
    buf = stereo()
    k0 = int(np.floor((a - 0.05 - anchor) / STEP))
    k1 = int(np.ceil((b + 0.05 - anchor) / STEP))
    for k in range(k0, k1):
        t = anchor + k * STEP
        if t < 0 or t >= TOTAL:
            continue
        bar, six = k // 16, k % 16
        root, chord = prog[bar % 4]
        # --- drums
        kicks = (0, 4, 8, 12) if lift else (0, 8, 10)
        if six in kicks:
            add(buf, cached(("kick",), lambda: kick(1.0, 0.3)), t, 0, 0.55)
        if six in (4, 12):
            add(buf, cached(("snare",), gated_snare), t, 0.05, 0.42)
        if six % 2 == 0:
            add(buf, cached(("hat",), hat), t, 0.35, 0.22 if six % 4 == 2 else 0.14)
        if lift and six % 4 == 2:
            add(buf, cached(("ohat",), lambda: hat(True)), t, -0.35, 0.16)
        # --- arp bass (16ths in minor, 8ths cruising in the lift)
        if not lift or six % 2 == 0:
            m = root + BASS_PAT[six]
            cut = 1400.0 if lift else 900.0
            add(buf, cached(("bass", m, cut), lambda: synth_bass(m, cut)), t, 0, 0.42 if six % 4 == 0 else 0.32)
        # --- pad
        if six == 0:
            add(buf, fft_filter(pad(chord, BAR + 0.1, 0.08, 0.2, 8, 1.3), None, 2200 if lift else 1500), t, 0, 0.32)
        # --- lead hook
        if six % 2 == 0 and bar >= hook_from_bar:
            m = hook[bar % 4][six // 2]
            if m is not None:
                cut = 5200.0 if lift else 3200.0
                add(buf, cached(("lead", m, cut), lambda: lead(m, STEP * 1.8, cut)), t,
                    -0.25 if (k // 2) % 2 else 0.2, 0.2)
                if lift:  # sparkly octave double
                    add(buf, cached(("lead", m + 12, 7000.0), lambda: lead(m + 12, STEP * 1.5, 7000.0)),
                        t + 0.01, 0.3, 0.06)
    return buf


def render_build(a, b):
    """rising 16th arp, pumping A pedal, kick quarters, snare roll, riser; filter opens."""
    buf = stereo()
    climb = [57, 60, 64, 69, 72, 76, 81, 84, 88, 93, 96]
    n = max(2, int(np.ceil((b - a) / STEP)))
    for k in range(n):
        t = a + k * STEP
        frac = k / (n - 1)
        m = climb[int(round(frac * (len(climb) - 1)))]
        add(buf, cached(("pl", m), lambda: pluck(m, 0.18, 12, 0.07)), t, 0.4 * np.sin(k * 1.3), 0.34)
        bm = 33 if k % 2 == 0 else 45
        add(buf, cached(("bass", bm, 900.0), lambda: synth_bass(bm, 900.0)), t, 0, 0.4)
        if k % 4 == 0:
            add(buf, cached(("kick",), lambda: kick(1.0, 0.3)), t, 0, 0.55)
        add(buf, cached(("hat",), hat), t, 0.35, 0.10 + 0.12 * frac)
        roll_from = b - BEAT * 1.5
        if t >= roll_from or k % 8 == 4:  # backbeat, then a 16th roll into the cut
            g = 0.18 + 0.3 * frac
            add(buf, cached(("snare",), gated_snare), t, 0.05, g)
    d = b - a + 0.3
    t = tt(d)
    add(buf, pad([57, 60, 64, 69], d, 0.4, 0.05, 8, 1.2), a, 0, 0.3)
    riser = sweep_filter(noise(d), lambda x: 300 + 1500 * (x / d) ** 2, lambda x: 900 + 7000 * (x / d) ** 2)
    add(buf, riser * (t / d) ** 2 * 0.25, a, 0)
    seg = slice(int(a * SR), min(N, int((a + d) * SR)))
    dd = b - a
    for ch in range(2):
        buf[seg, ch] = sweep_filter(buf[seg, ch], lambda x: 40, lambda x: 450 * 20 ** min(1.0, x / dd)) * 1.5
    return buf


def slam_hit(t):
    """'back': crash + big kick + full chord stab."""
    buf = stereo()
    add(buf, crash(1.6), t, 0.2, 0.8)
    add(buf, kick(1.5, 0.5), t, 0, 0.9)
    add(buf, gated_snare(0.3), t, 0, 0.5)
    add(buf, fft_filter(pad([45, 57, 60, 64, 69], 1.0, 0.005, 0.7, 10, 1.0), None, 4000), t, 0, 0.6)
    return buf


def held_note(a, b):
    """lone held note (C4, soft square-ish + sine, slow tremolo) that fades out."""
    d = b - a
    t = tt(d)
    f = mtof(60) * (1 + 0.003 * np.sin(2 * np.pi * 4.5 * t))
    ph = osc_phase(f)
    s = np.sin(2 * np.pi * ph) + 0.25 * fft_filter(square_add(ph, 6), None, 1800)
    s *= (1 + 0.12 * np.sin(2 * np.pi * 3.2 * t)) * np.minimum(1, t / 0.06)
    s *= np.clip((d - t) / min(1.4, d * 0.6), 0, 1) ** 1.5
    return fade(s, 0.003, 0.05)


def build_music():
    t_build = first(sS("releaseday"), sS("midnight"))
    t_black = sS("blackout")
    t_back = first(sS("back"), nxt("scream") if has("scream") else None)
    t_mine = first(sS("mine"), sS("streets"))
    t_end = first(sS("grandpa2"), sS("gta7"), TOTAL)
    if t_black is not None and t_back is None:
        t_back = t_black + 2.0
    secs = []
    a_end = first(t_build, t_black, t_back, t_mine, t_end)
    mix = stereo()
    # A: cheeky minor groove (hook enters after the first bar)
    A = render_groove(0.0, 0.0, a_end, PROG_MIN, HOOK_MIN, False, 1)
    mix += A * window(0.0, a_end + 0.15, 0.02, 0.15 if t_build else 0.01)[:, None]
    secs.append(("groove (A minor)", 0.0, a_end))
    # B: build
    if t_build is not None:
        b_end = first(t_black, t_back, t_mine, t_end)
        mix += render_build(t_build, b_end) * window(t_build, b_end + (0.0 if t_black else 0.15), 0.01, 0.006)[:, None]
        secs.append(("build (rising arp, filter opens)", t_build, b_end))
    if t_black is not None:
        secs.append(("SILENCE (blackout/scream)", t_black, t_back))
    # C: slam back in, full minor groove; D: carefree major cruise (same grid)
    if t_back is not None:
        c_end = t_mine if (t_mine is not None and t_mine > t_back) else t_back
        if c_end > t_back:
            C = render_groove(t_back, t_back, c_end + 0.2, PROG_MIN, HOOK_MIN, False, 0)
            mix += C * window(t_back, c_end + 0.2, 0.002, 0.2)[:, None]
            secs.append(("slam back (A minor full)", t_back, c_end))
    if t_mine is not None:
        anchor = first(t_back, t_mine)
        D = render_groove(anchor, t_mine - 0.1, t_end, PROG_MAJ, HOOK_MAJ, True, 0)
        mix += D * window(t_mine - 0.1, t_end, 0.25, 0.12)[:, None]
        secs.append(("free-roam lift (C major)", t_mine, t_end))
    # duck a little under the ice-cream music box so they don't fight
    if has("icecream"):
        a, b = S("icecream"), nxt("icecream")
        duck = 1 - (1 - 10 ** (-5 / 20)) * smooth(span_mask([(a, b)], 0.1, 0.3), 0.2)
        mix *= duck[:, None]
    mix = simple_reverb(mix, 0.35, 1.2, 0.16)
    # hard gates after the reverb: (t_off, t_on, fade_out, fade_in)
    gates = []
    if has("thenme"):
        t_on = E("never") - 0.05 if has("never") else nxt("thenme")
        gates.append((S("thenme") - 0.15, t_on, 0.02, 0.12))
    if t_black is not None:
        gates.append((t_black, t_back, 0.006, 0.0))
    gates.append((t_end, TOTAL, 0.12, 0.0))   # groove drops out for the held note
    for t_off, t_on, fo, fi in gates:
        g = np.ones(N)
        i0, i1 = int(t_off * SR), min(N, int(t_on * SR))
        g[i0:i1] = 0
        a = int(fo * SR)
        g[i0:i0 + a] = np.linspace(1, 0, len(g[i0:i0 + a]))
        u = int(fi * SR)
        if u:
            g[max(i0, i1 - u):i1] = np.linspace(0, 1, i1 - max(i0, i1 - u))
        mix *= g[:, None]
    act = np.max(np.abs(mix), axis=1) > 1e-4
    mix *= 10 ** ((MUSIC_RMS_DB - db(mix[act])) / 20)
    if t_back is not None and t_black is not None:
        mix += norm_peak(slam_hit(t_back), MUSIC_RMS_DB + 18)
    if t_end < TOTAL - 0.2:
        h = held_note(t_end, TOTAL)
        h = h * 10 ** ((MUSIC_RMS_DB - 3 - db(h[: int(0.8 * len(h))])) / 20)
        add(mix, h, t_end, 0)
        secs.append(("lone held note -> fade", t_end, TOTAL))
    fo = int(0.3 * SR)
    mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    mix[:int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))[:, None]
    mix = limiter(mix, -12.0)
    return mix, secs, gates


# =================================================================== SFX ===
CUES = []


def place(buf, sig, t, pan=0.0, peak_db=-12.0):
    add(buf, norm_peak(sig, peak_db), t, pan)


def cue(name, t):
    CUES.append((t, name))


def stereo_pan(s, pan):
    """mono sig with a per-sample pan curve -> stereo."""
    a = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    return np.stack([s * np.cos(a), s * np.sin(a)], 1) * np.sqrt(2)


def crackle(d):
    """old-timey record: hiss + random pops."""
    t = tt(d)
    s = fft_filter(noise(d), 900, 5000) * 0.06
    for _ in range(int(d * 28)):
        i = RNG.integers(0, len(t) - 200)
        pop = fft_filter(noise(0.004), 600, 9000) * RNG.uniform(0.3, 1.0)
        s[i:i + len(pop)] += pop
    s = fft_filter(s, 300, 6000)
    return fade(s, 0.05, 0.1)


def ding():
    d = 1.0
    t = tt(d)
    s = sum(a * np.sin(2 * np.pi * fr * t) * np.exp(-t / dc)
            for fr, dc, a in ((1568, 0.45, 1), (3136, 0.25, 0.3), (4704, 0.1, 0.12)))
    return fade(s, 0.0005, 0.1)


def marker_squeak(d=0.16, f0=None):
    t = tt(d)
    f0 = f0 or RNG.uniform(1700, 2300)
    f = f0 * (1 + 0.06 * np.sin(2 * np.pi * 17 * t) + 0.04 * RNG.standard_normal() * t / d)
    stick = 0.6 + 0.4 * (np.sin(2 * np.pi * 43 * t) > -0.3)        # stick-slip judder
    tone = (np.sin(2 * np.pi * osc_phase(f)) + 0.35 * np.sin(4 * np.pi * osc_phase(f))) * stick
    fric = fft_filter(noise(d), 2500, 9000) * 0.5
    env = np.sin(np.pi * np.minimum(t / d, 1)) ** 0.6
    return fade((tone * 0.6 + fric) * env, 0.004, 0.02)


def cross_out():
    """two quick marker strokes: an X."""
    a = marker_squeak(0.15)
    b = marker_squeak(0.13)
    out = np.zeros(int(0.36 * SR))
    out[:len(a)] += a
    o = int(0.2 * SR)
    out[o:o + len(b)] += b
    return out


def clink(f0=2700, d=0.4):
    t = tt(d)
    s = sum(a * np.sin(2 * np.pi * fr * t) * np.exp(-t / dc)
            for fr, dc, a in ((f0, 0.12, 1), (f0 * 1.63, 0.07, 0.6), (f0 * 2.31, 0.04, 0.4)))
    s += fft_filter(noise(d), 3000, None) * np.exp(-t / 0.003) * 0.6
    return fade(s, 0.0003, 0.05)


def coin_jar():
    """token drops into a glass jar: clink + jar ring + small rattle."""
    d = 0.8
    t = tt(d)
    out = np.zeros(len(t))
    c = clink(3300, 0.5)
    out[:len(c)] += c
    jar = (np.sin(2 * np.pi * 1180 * t) + 0.5 * np.sin(2 * np.pi * 2950 * t)) * np.exp(-t / 0.25) * 0.4
    out += jar
    for k, dt in enumerate((0.09, 0.16, 0.21)):
        c = clink(3300 * RNG.uniform(0.95, 1.1), 0.2) * (0.5 / (k + 1))
        i = int(dt * SR)
        out[i:i + len(c)] += c[:len(out) - i]
    return fade(out, 0.0005, 0.1)


def cough(d=0.22, f0=None):
    """fake 'khh-hm' cough: voiced bark + breathy noise."""
    t = tt(d)
    f0 = f0 or RNG.uniform(230, 290)
    f = f0 * (1 - 0.25 * t / d)
    voiced = saw_add(osc_phase(f), 14, 1.1)
    src = voiced * 0.7 + noise(d) * 0.9
    s = (fft_filter(src, 500, 900) + 0.7 * fft_filter(src, 1200, 1900) + 0.3 * fft_filter(src, 2400, 3400))
    env = np.minimum(1, t / 0.008) * np.exp(-t / 0.07)
    env += 0.35 * np.exp(-((t - 0.12) / 0.04) ** 2)      # the little '-hm'
    return fade(s * env, 0.001, 0.03)


def button_click():
    d = 0.03
    t = tt(d)
    s = fft_filter(noise(d), 2000, 10000) * np.exp(-t / 0.0025)
    s += np.sin(2 * np.pi * RNG.uniform(3200, 4200) * t) * np.exp(-t / 0.004) * 0.5
    s += np.sin(2 * np.pi * 900 * t) * np.exp(-t / 0.006) * 0.3
    return fade(s, 0.0002, 0.004)


def cha_ching():
    """register: 'cha' (mechanical clack + drawer) then the bell 'ching'."""
    d = 1.1
    t = tt(d)
    out = np.zeros(len(t))
    cha = fft_filter(noise(0.09), 1500, 9000) * np.exp(-tt(0.09) / 0.02)
    cha += np.sin(2 * np.pi * osc_phase(300 + 400 * np.exp(-tt(0.09) / 0.01))) * np.exp(-tt(0.09) / 0.02) * 0.6
    out[:len(cha)] += cha * 0.8
    o = int(0.11 * SR)
    tb = t[:-o]
    bell = sum(a * np.sin(2 * np.pi * fr * tb) * np.exp(-tb / dc)
               for fr, dc, a in ((2637, 0.5, 1), (3520, 0.4, 0.7), (5274, 0.25, 0.4), (7040, 0.1, 0.2)))
    bell *= 1 + 0.2 * np.sin(2 * np.pi * 14 * tb)
    bell += fft_filter(noise(len(tb) / SR), 3000, None) * np.exp(-tb / 0.004) * 0.8
    out[o:] += bell
    drawer = fft_filter(noise(0.25), 200, 1500) * np.sin(np.pi * tt(0.25) / 0.25) * 0.25
    i = int(0.2 * SR)
    out[i:i + len(drawer)] += drawer
    return fade(out, 0.0005, 0.15)


def record_scratch():
    d = 0.42
    t = tt(d)
    sp = np.sin(2 * np.pi * t / d * 1.5)
    f = 250 + 1200 * np.abs(sp) ** 0.8 * (1 - 0.4 * t / d)
    tone = saw_add(osc_phase(f), 12, 1.0) * 0.4
    n = sweep_filter(noise(d), lambda x: 600 + 2500 * abs(np.sin(2 * np.pi * x / d * 1.5)),
                     lambda x: 2500 + 6000 * abs(np.sin(2 * np.pi * x / d * 1.5)), win=512)
    env = np.minimum(1, t / 0.008) * np.minimum(1, (d - t) / 0.04)
    return fade((tone + n) * env, 0.001, 0.02)


def crowd_gasp(d=0.75, voices=14):
    """sharp collective inhale ('hhuh!')."""
    t = tt(d)
    out = np.zeros((len(t), 2))
    for v in range(voices):
        dl = RNG.uniform(0, 0.06)
        f = RNG.uniform(900, 1900)
        s = fft_filter(noise(d), f * 0.5, f * 2.2)
        vo = saw_add(osc_phase(np.full(len(t), RNG.uniform(180, 380)) * (1 + 0.15 * t / d)), 10, 1.2)
        s += fft_filter(vo, 400, 2500) * 0.25
        tv = np.maximum(t - dl, 0)
        env = (tv > 0) * np.minimum(1, tv / 0.07) * np.exp(-np.maximum(tv - 0.12, 0) / 0.12)
        out += stereo_pan(s * env, np.full(len(t), RNG.uniform(-0.9, 0.9)))
    return out * fade(np.ones(len(t)), 0.002, 0.1)[:, None]


def gavel():
    d = 0.35
    t = tt(d)
    s = sum(a * np.sin(2 * np.pi * fr * t) * np.exp(-t / dc)
            for fr, dc, a in ((190, 0.05, 1), (470, 0.03, 0.7), (980, 0.015, 0.5), (1750, 0.008, 0.3)))
    s += fft_filter(noise(d), 500, 5000) * np.exp(-t / 0.004) * 1.2
    s += np.sin(2 * np.pi * osc_phase(60 + 60 * np.exp(-t / 0.01))) * np.exp(-t / 0.06) * 0.8
    return fade(s, 0.0003, 0.05)


def tv_thunk():
    """CRT power-on: relay click + low 'thoom' (degauss wobble)."""
    d = 0.7
    t = tt(d)
    click = fft_filter(noise(d), 1500, 8000) * np.exp(-t / 0.003)
    thoom = np.sin(2 * np.pi * osc_phase(55 + 30 * np.exp(-t / 0.05))) * np.exp(-t / 0.25)
    thoom *= 1 + 0.5 * np.sin(2 * np.pi * 12 * t) * np.exp(-t / 0.2)
    buzz = fft_filter(saw_add(osc_phase(np.full(len(t), 60.0)), 20, 1.0), 100, 1500) * np.exp(-t / 0.15) * 0.25
    return fade(click * 0.8 + thoom + buzz, 0.0005, 0.1)


def crt_whine(d):
    t = tt(d)
    s = np.sin(2 * np.pi * 15100 * t) + 0.6 * np.sin(2 * np.pi * 14600 * t)
    return fade(s * np.minimum(1, t / 0.15), 0.01, 0.01)


def chord_swell(d, notes=(45, 52, 57, 64)):
    """electric hum chord swelling up as the TVs warm up."""
    t = tt(d)
    s = np.zeros(len(t))
    for m in notes:
        s += saw_add(osc_phase(np.full(len(t), mtof(m)) * (1 + 0.002 * RNG.standard_normal())), 10, 1.3)
    s = fft_filter(s, 60, 2000)
    return fade(s * (t / d) ** 1.6, 0.01, 0.01)


def zap():
    """electric arc buzz -> pop, then nothing."""
    d1 = 0.22
    t = tt(d1)
    arc = saw_add(osc_phase(np.full(len(t), 120.0) * (1 + 0.3 * RNG.standard_normal(len(t)) * 0.05)), 25, 0.8)
    crack = fft_filter(noise(d1), 2000, 12000) * (RNG.random(len(t)) < 0.02) * 4.0
    crack = fft_filter(crack, 1500, 12000)
    buzz = (arc * 0.6 + crack + fft_filter(noise(d1), 800, 6000) * 0.4) * np.minimum(1, t / 0.01)
    d2 = 0.25
    t2 = tt(d2)
    pop = fft_filter(noise(d2), 200, 9000) * np.exp(-t2 / 0.012) * 2.0
    pop += np.sin(2 * np.pi * osc_phase(50 + 150 * np.exp(-t2 / 0.01))) * np.exp(-t2 / 0.05) * 1.2
    return fade(np.concatenate([buzz, pop]), 0.002, 0.06)


def crowd_scream(d=0.9, voices=12):
    """layered 'AAAH': formant-filtered glottal voices + filtered noise."""
    t = tt(d)
    out = np.zeros((len(t), 2))
    env = np.minimum(1, t / 0.05) * np.exp(-np.maximum(t - 0.25, 0) / 0.3)
    for v in range(voices):
        f0 = RNG.uniform(330, 720)
        f = f0 * (1 + 0.08 * np.sin(np.pi * t / d)) * (1 + 0.02 * np.sin(2 * np.pi * RNG.uniform(5, 8) * t))
        src = saw_add(osc_phase(f), 18, 0.9) + noise(d) * 0.4
        s = (fft_filter(src, 700, 1100) + 0.8 * fft_filter(src, 1100, 1500) + 0.35 * fft_filter(src, 2400, 3200))
        out += stereo_pan(s * env * RNG.uniform(0.6, 1.0), np.full(len(t), RNG.uniform(-0.9, 0.9)))
    for v in range(6):
        fn = RNG.uniform(1000, 2500)
        out += stereo_pan(fft_filter(noise(d), fn * 0.6, fn * 1.8) * env * 0.6, np.full(len(t), RNG.uniform(-0.9, 0.9)))
    return out * fade(np.ones(len(t)), 0.003, 0.1)[:, None]


def power_up(d=0.9):
    """rising hum: mains buzz gliding up, then settling."""
    t = tt(d)
    rise = np.minimum(1, t / 0.4)
    f = 45 + 75 * rise ** 1.5
    hum = fft_filter(saw_add(osc_phase(f), 16, 1.1), 40, 2500)
    whir = np.sin(2 * np.pi * osc_phase(200 + 700 * rise ** 2)) * 0.35
    env = np.minimum(1, t / 0.15) * np.exp(-np.maximum(t - 0.4, 0) / 0.2)
    return fade((hum + whir) * env, 0.005, 0.05)


def wind(d):
    t = tt(d)
    gust = 0.55 + 0.45 * np.sin(2 * np.pi * 0.35 * t + 1.0) * np.sin(2 * np.pi * 0.13 * t + 0.3)
    s = sweep_filter(noise(d), lambda x: 150, lambda x: 500 + 700 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.35 * x + 1.0)))
    return fade(s * gust, 0.4, 0.4)


def tumbleweed(d=1.0):
    """dry rustle grains in three bounces, rolling left to right."""
    t = tt(d)
    s = np.zeros(len(t))
    for bounce, b0 in enumerate((0.0, 0.33, 0.62)):
        for g in range(40 - 10 * bounce):
            tg = b0 + abs(RNG.normal(0, 0.06))
            i = int(tg * SR)
            gr = fft_filter(noise(0.006), 2500, 11000) * np.exp(-tt(0.006) / 0.0015) * RNG.uniform(0.3, 1.0)
            if i + len(gr) < len(s):
                s[i:i + len(gr)] += gr * (1 - 0.25 * bounce)
        i = int(b0 * SR)
        th = fft_filter(noise(0.05), 150, 1200) * np.exp(-tt(0.05) / 0.012) * 0.5
        s[i:i + len(th)] += th
    return stereo_pan(fade(s, 0.002, 0.05), -0.7 + 1.4 * t / d)


def musicbox(m, dur=1.0, detune=-0.25):
    f = mtof(m + detune)
    t = tt(dur)
    wob = 1 + 0.004 * np.sin(2 * np.pi * 0.9 * t)       # tired tape wobble
    ph = osc_phase(f * wob)
    s = (np.sin(2 * np.pi * ph) + 0.25 * np.sin(4 * np.pi * ph) * np.exp(-t / 0.3)
         + 0.12 * np.sin(2 * np.pi * 5.4 * ph) * np.exp(-t / 0.04)) * np.exp(-t / 0.5)
    return fade(s, 0.002, 0.15)


# original slightly sad ice-cream-truck tune: (midi, units); ends drooping to A
ICECREAM_TUNE = [(79, 1), (76, 1), (72, 1), (76, 1), (79, 2), (81, 1), (79, 1),
                 (77, 1), (74, 1), (71, 1), (74, 1), (72, 2), (69, 3)]


def icecream_jingle(dur):
    units = sum(u for _, u in ICECREAM_TUNE)
    unit = dur / units
    out = np.zeros(int((dur + 1.2) * SR))
    t = 0.0
    for i, (m, u) in enumerate(ICECREAM_TUNE):
        stretch = 1 + 0.25 * i / len(ICECREAM_TUNE)     # winding down
        s = musicbox(m, 1.1, -0.25 - 0.15 * i / len(ICECREAM_TUNE))
        k = int(t * SR)
        n = min(len(s), len(out) - k)
        out[k:k + n] += s[:n]
        t += u * unit * stretch / 1.125
    return fade(out, 0.002, 0.3)


def moped(f_curve, amp, pan, lp=None):
    """putt-putt single-cylinder: firing pulses at f_curve (Hz) on a buzzy carrier."""
    n = len(f_curve)
    d = n / SR
    ph = osc_phase(f_curve)
    pulses = (0.5 + 0.5 * np.cos(2 * np.pi * ph)) ** 10
    carrier = saw_add(osc_phase(f_curve * 5.0), 12, 1.0) + noise(d)[:n] * 0.6
    s = fft_filter(carrier * pulses, 70, 2800) + fft_filter(pulses, 40, 300) * 0.8
    if lp is not None:
        s = sweep_filter(s, lambda x: 40, lp)
    return stereo_pan(fade(s * amp, 0.01, 0.05), pan)


def moped_pass(d=1.6):
    t = tt(d)
    x = (t - d / 2) / (d / 4)
    f = 34 * (1 - 0.12 * np.tanh(x))
    return moped(f, 1 / (1 + 0.6 * x ** 2), np.tanh(x) * 0.9)


def moped_start(d=0.7):
    t = tt(d)
    f = 14 + 16 * np.minimum(1, t / 0.3)
    return moped(f, np.minimum(1, t / 0.05) * (0.6 + 0.4 * np.minimum(1, t / 0.3)), np.full(len(t), 0.4))


def moped_rev_away(d=1.6):
    t = tt(d)
    f = 30 + 32 * np.minimum(1, t / 0.45) ** 0.7
    amp = np.minimum(1, t / 0.05) * np.exp(-np.maximum(t - 0.4, 0) / 0.45)
    return moped(f, amp, np.minimum(0.95, 0.1 + 0.8 * t / d), lp=lambda x: 3000 * np.exp(-max(x - 0.4, 0) / 0.6) + 300)


def bell_tone(f, d=0.8):
    t = tt(d)
    s = (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * 2.0 * f * t) * np.exp(-t / 0.2)
         + 0.2 * np.sin(2 * np.pi * 3.0 * f * t) * np.exp(-t / 0.08)) * np.exp(-t / 0.4)
    return fade(s, 0.001, 0.1)


def ding_dong(up=0):
    a = bell_tone(mtof(76 + up))
    b = bell_tone(mtof(72 + up), 0.9)
    o = int(0.24 * SR)
    out = np.zeros(o + len(b))
    out[:len(a)] += a
    out[o:] += b
    return out


def coins_drop(d=1.0, coins=9):
    t = tt(d)
    out = np.zeros((len(t), 2))
    for c in range(coins):
        tc = RNG.uniform(0, 0.35)
        f0 = RNG.uniform(2500, 4200)
        pan = RNG.uniform(-0.8, 0.8)
        gap, g = RNG.uniform(0.07, 0.12), 1.0
        while tc < d - 0.1 and g > 0.08:
            s = clink(f0 * RNG.uniform(0.98, 1.02), 0.25) * g
            i = int(tc * SR)
            n = min(len(s), len(out) - i)
            out[i:i + n] += stereo_pan(s[:n], np.full(n, pan))
            tc += gap
            gap *= 0.7
            g *= 0.6
    return out * fade(np.ones(len(t)), 0.001, 0.15)[:, None]


def riffle(d=0.45, flicks=20):
    """bills fanned with a thumb: fast paper flicks."""
    out = np.zeros(int(d * SR) + 2000)
    for k in range(flicks):
        tk = d * (k / flicks) ** 0.85
        fl = fft_filter(noise(0.018), 1500, 9000) * np.exp(-tt(0.018) / 0.004) * RNG.uniform(0.6, 1.0)
        i = int(tk * SR)
        out[i:i + len(fl)] += fl
    return fade(out, 0.001, 0.03)


def sparkle(d=1.0):
    t = tt(d)
    out = np.zeros((len(t), 2))
    for k, m in enumerate([84, 88, 91, 96, 100, 103, 108]):
        tk = 0.045 * k
        s = (np.sin(2 * np.pi * mtof(m) * t) * np.exp(-t / 0.18)) * np.minimum(1, t / 0.002)
        i = int(tk * SR)
        out[i:] += stereo_pan(s[:len(t) - i], np.full(len(t) - i, -0.6 + 0.2 * k))
    sh = fft_filter(noise(d), 6000, 14000) * np.exp(-t / 0.25) * 0.15
    out += stereo_pan(sh, np.zeros(len(t)))
    return out * fade(np.ones(len(t)), 0.002, 0.2)[:, None]


def sad_trombone(total_d):
    """wah wah wah waaah: descending semitones, the last one with growing vibrato."""
    notes = [58, 57, 56, 55]
    short = min(0.24, total_d / 5.5)
    durs = [short, short, short, max(0.4, total_d - 3 * short)]
    out = []
    for i, (m, d) in enumerate(zip(notes, durs)):
        t = tt(d)
        bend = 1 - 0.03 * np.exp(-t / 0.04)
        vib = 1 + (0.025 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.4) if i == 3 else 0)
        f = mtof(m) * bend * vib
        s = saw_add(osc_phase(f), 18, 1.0)
        last = i == 3
        s = sweep_filter(s, lambda x: 80,
                         (lambda x, d=d: 400 + 1300 * np.sin(np.pi * min(x / d, 1)) ** 0.5) if not last
                         else (lambda x, d=d: 400 + 1400 * np.exp(-x / 0.5)))
        env = np.minimum(1, t / 0.03) * (np.exp(-np.maximum(t - d * 0.7, 0) / 0.06) if not last
                                         else np.exp(-t / 0.6))
        out.append(fade(s * env, 0.005, 0.03 if not last else 0.12))
    return np.concatenate(out)


def build_sfx():
    sfx = stereo()
    # --- since: record crackle + ding on "2013"
    if has("since"):
        a, b = S("since"), E("since")
        place(sfx, crackle(b - a + 0.5), a - 0.1, 0, -24)
        place(sfx, ding(), b - 0.12, 0.2, -15)
        cue("since: record crackle + ding on '2013'", a - 0.1)
    # --- calendar: one circled date (two strokes)
    if has("calendar"):
        t = E("calendar") - 0.4
        place(sfx, cross_out(), t, -0.2, -17)
        cue("calendar: marker squeak (the date)", t)
    # --- moved: three crossed-out dates at 30/60/85% of the line
    if has("moved"):
        a, b = S("moved"), E("moved")
        for k, p in enumerate((0.30, 0.60, 0.85)):
            t = a + p * (b - a)
            place(sfx, cross_out(), t, -0.3 + 0.3 * k, -16)
            cue(f"moved: marker cross-out squeak #{k + 1}", t)
    # --- dad: coin/token into a jar
    if has("dad"):
        t = E("dad") - 0.35
        place(sfx, coin_jar(), t, 0.25, -15)
        cue("dad: coin clink into jar", t)
    # --- teacher: two fake coughs + controller button clicks
    if has("teacher"):
        a, b = S("teacher"), E("teacher")
        tc = a + 0.42 * (b - a)
        place(sfx, cough(0.22), tc, -0.15, -15)
        place(sfx, cough(0.2), tc + 0.3, -0.15, -16)
        cue("teacher: two fake coughs", tc)
        t = a + 0.72 * (b - a)
        tend = min(nxt("teacher"), b + 0.1)
        while t < tend:
            place(sfx, button_click(), t, 0.3, -18 - RNG.uniform(0, 4))
            t += RNG.uniform(0.06, 0.13)
        cue("teacher: controller button clicks", a + 0.72 * (b - a))
    # --- pizza: cha-ching (early enough to clear the scratch)
    if has("pizza"):
        a, b = S("pizza"), E("pizza")
        t = a + 0.5 * (b - a)
        place(sfx, cha_ching(), t, 0.25, -13)
        cue("pizza: cash register cha-ching", t)
    # --- then me: record scratch, then near-silence (music gated too)
    if has("thenme"):
        t = S("thenme") - 0.15
        place(sfx, record_scratch(), t, 0, -11)
        cue("thenme: record scratch -> silence (music out)", t)
    # --- never: crowd gasp after the confession (music returns with it)
    if has("never"):
        t = E("never") - 0.05
        add(sfx, norm_peak(crowd_gasp(), -13), t)
        cue("never: crowd gasp", t)
    # --- meeting: gavel bang-bang
    if has("meeting"):
        b = E("meeting")
        place(sfx, gavel(), b - 0.38, -0.1, -11)
        place(sfx, gavel(), b - 0.16, -0.1, -12)
        cue("meeting: gavel x2", b - 0.38)
    # --- midnight: TVs power on (cascade of thunks, CRT whine, hum chord swell)
    if has("midnight"):
        a, b = S("midnight"), E("midnight")
        t_end = S("blackout") if has("blackout") else nxt("midnight")
        t0 = a + 0.55 * (b - a)
        for k in range(7):
            tk = t0 + k * 0.07 + RNG.uniform(0, 0.03)
            place(sfx, tv_thunk(), tk, RNG.uniform(-0.9, 0.9), -15 - RNG.uniform(0, 4))
        place(sfx, crt_whine(t_end - t0), t0, 0.1, -32)
        place(sfx, chord_swell(t_end - t0 + 0.01), t0, 0, -17)
        cue("midnight: TVs thunk on + CRT whine + hum swell", t0)
    # --- blackout: zap/pop, then dead air
    if has("blackout"):
        t = S("blackout") - 0.03
        place(sfx, zap(), t, 0, -9)   # whine/swell end here too
        cue("blackout: electric zap/pop -> dead silence (music cut)", t)
    # --- scream: short crowd scream
    if has("scream"):
        t = E("scream") - 0.3
        add(sfx, norm_peak(crowd_scream(0.85), -10), t)
        cue("scream: crowd scream", t)
    # --- back: power-up hum (music slams back on the shot start)
    if has("back"):
        t = S("back") - 0.32
        place(sfx, power_up(), t, 0, -14)
        cue("back: power-up hum", t)
    # --- streets: wind + tumbleweed
    if has("streets"):
        a, b = S("streets"), nxt("streets")
        place(sfx, wind(b - a + 0.6), a - 0.2, 0, -22)
        add(sfx, norm_peak(tumbleweed(1.0), -19), a + 0.2)
        cue("streets: wind + tumbleweed rustle", a - 0.2)
    # --- icecream: sad slow music-box jingle
    if has("icecream"):
        a, b = S("icecream"), nxt("icecream")
        place(sfx, icecream_jingle(b - a - 0.35), a + 0.1, 0.2, -16)
        cue("icecream: sad music-box ice-cream jingle", a + 0.1)
    # --- job: moped kick-start putt; onlydriver: moped pass
    if has("job"):
        t = E("job") - 0.55
        place(sfx, moped_start(0.7), t, 0, -18)
        cue("job: moped putt-putt start", t)
    if has("onlydriver"):
        a, b = S("onlydriver"), nxt("onlydriver")
        d = max(1.0, b - a + 0.3)
        add(sfx, norm_peak(moped_pass(d), -15), a - 0.15)
        cue("onlydriver: moped putt-putt pass", a - 0.15)
    # --- everyhouse: three doorbell ding-dongs
    if has("everyhouse"):
        a, b = S("everyhouse"), nxt("everyhouse")
        sp = (b - a) / 3
        for k in range(3):
            place(sfx, ding_dong([0, 2, -3][k]), a + 0.05 + k * sp, [-0.5, 0.5, 0.0][k], -16 - k)
        cue("everyhouse: doorbell ding-dong x3", a + 0.05)
    # --- nobody: coins dropping on "they just tipped"
    if has("nobody"):
        t = E("nobody") - 0.45
        add(sfx, norm_peak(coins_drop(), -15), t)
        cue("nobody: coins dropping", t)
    # --- cash: money riffle + cha-ching
    if has("cash"):
        a, b = S("cash"), E("cash")
        place(sfx, riffle(), a + 0.05, -0.2, -18)
        place(sfx, cha_ching(), b - 0.25, 0.25, -13)
        cue("cash: money riffle + cha-ching", a + 0.05)
    # --- freeroam: moped revs away
    if has("freeroam"):
        t = S("freeroam") + 0.1
        add(sfx, norm_peak(moped_rev_away(1.6), -14), t)
        cue("freeroam: moped revs away", t)
    # --- noload: soft sparkle
    if has("noload"):
        t = S("noload") + 0.05
        add(sfx, norm_peak(sparkle(), -19), t)
        cue("noload: soft sparkle", t)
    # --- gta7: sad trombone, fitted to end at the reel end
    if has("gta7"):
        t = min(E("gta7") + 0.02, TOTAL - 1.25)
        place(sfx, sad_trombone(TOTAL - t - 0.05), t, 0, -12)
        cue("gta7: sad trombone wah-wah-wah-waaah", t)
    sfx[:int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))[:, None]
    fo = int(0.08 * SR)
    sfx[-fo:] *= np.linspace(1, 0, fo)[:, None]
    sfx = limiter(sfx, SFX_CEIL_DB)
    return sfx


def main():
    music, secs, gates = build_music()
    sfx = build_sfx()
    assert music.shape == (N, 2) and sfx.shape == (N, 2)
    write_wav(os.path.join(HERE, "music.wav"), music)
    write_wav(os.path.join(HERE, "sfx.wav"), sfx)
    pk = lambda x: 20 * np.log10(np.max(np.abs(x)) + 1e-12)
    act = lambda x: x[np.max(np.abs(x), axis=1) > 1e-4]
    print(f"total {TOTAL:.3f}s  ({N} samples)")
    if VOICE_IN_MIX_DB is not None:
        print(f"voice active RMS in mix ~ {VOICE_IN_MIX_DB:.1f} dBFS/ch -> music target {MUSIC_RMS_DB:.1f} dBFS")
    print("music sections:")
    for name, a, b in secs:
        print(f"  {a:6.2f}-{b:6.2f}  {name}")
    print("music gates:", ", ".join(f"{a:.2f}-{b:.2f}" for a, b, _, _ in gates))
    print("sfx cues:")
    for t, name in sorted(CUES):
        print(f"  {t:6.2f}  {name}")
    print(f"music: RMS {db(music):.1f} dBFS (active {db(act(music)):.1f})  peak {pk(music):.1f} dBFS")
    print(f"sfx:   RMS {db(sfx):.1f} dBFS (active {db(act(sfx)):.1f})  peak {pk(sfx):.1f} dBFS")


if __name__ == "__main__":
    main()
