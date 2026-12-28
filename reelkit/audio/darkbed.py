"""Suspense score made in code (original, no licence to clear): a low D drone, a slow heartbeat, sparse low plucks, and
strings that swell into each hit and then stop dead.
    import darkbed; darkbed.write(path, seconds, hits=[t, ...], hush=[(a, b), ...])
hits: times (s) the strings build to. hush: spans where everything but the drone drops out (tension before a line)."""
import wave
import numpy as np
from folkbed import pluck, SR

hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def _strings(notes, n, seed):
    """Detuned bowed cluster, soft top end, a slight tremolo that gets faster towards the end."""
    r = np.random.default_rng(seed); t = np.arange(n) / SR; out = np.zeros(n)
    for m in notes:
        for d in (-.07, .05):
            f = hz(m + d); ph = 2 * np.pi * f * t + .9 * np.sin(2 * np.pi * r.uniform(4.6, 5.8) * t + r.uniform(0, 6))
            out += sum(np.sin(k * ph + r.uniform(0, 6)) / k ** 1.5 for k in range(1, 7))
    u = np.linspace(0, 1, n)
    return out * (1 + .35 * u * np.sin(2 * np.pi * (5 * t + 3 * t * u))) / len(notes)


def bed(sec, hits=(), hush=()):
    n = int(sec * SR); t = np.arange(n) / SR; out = np.zeros((n, 2))
    def add(at, x, g, pan=0.):
        i = int(max(0, at) * SR); x = x[:max(0, n - i)] * g
        out[i:i + len(x), 0] += x * (1 - max(0, pan)); out[i:i + len(x), 1] += x * (1 + min(0, pan))
    k = int(.5 * SR); u = np.arange(k) / SR
    beat = np.sin(2 * np.pi * (46 * u + 9 * (1 - np.exp(-u * 22)))) * np.exp(-u * 11)
    at = .8
    while at < sec - 3:                                   # heartbeat
        add(at, beat, .5); add(at + .27, beat, .3); at += 1.9
    seq, at, i = (38, None, 45, 46, None, 38, 41, None, 44, None), 2.2, 0
    while at < sec - 4:                                   # low plucks with a flat sixth and a tritone
        if seq[i % 10]: add(at, pluck(seq[i % 10], 3.4, .3), .34, .3 * (-1) ** i)
        at += 1.9; i += 1
    env = np.ones(n)
    for a, b in hush:
        env *= 1 - .92 * np.clip((t - a) / .15, 0, 1) * np.clip((b - t) / .05, 0, 1)
    out *= env[:, None]
    for j, h in enumerate(hits):                          # swell, cut, drum
        a = max(0, h - 3.2, *(x + .8 for x in hits if x < h)); m = int((h - a) * SR)
        if m > SR // 2:
            s = _strings((62, 63, 69) if j % 2 else (57, 58, 64), m, j) * np.linspace(0, 1, m) ** 2.2
            s[-400:] *= np.linspace(1, 0, 400); add(a, s, .17, .2 * (-1) ** j)
        q = np.arange(int(2.2 * SR)) / SR
        add(h, np.sin(2 * np.pi * (36 * q + 14 * (1 - np.exp(-q * 14)))) * np.exp(-q * 2.4), .8)
    drone = sum(g * np.sin(2 * np.pi * f * t + np.sin(2 * np.pi * w * t)) for f, g, w in ((36.7, .16, .05), (73.4, .13, .07), (73.9, .1, .11), (110.2, .05, .13), (155.6, .018, .09)))
    out += (drone * (.75 + .25 * np.sin(2 * np.pi * t / 11)))[:, None]
    for d, g in ((.083, .25), (.151, .2), (.233, .15), (.379, .1)):
        k = int(d * SR); out[k:] += g * out[:-k, ::-1]
    return out / np.abs(out).max() * .8


def write(path, sec, hits=(), hush=()):
    x = bed(sec, hits, hush); w = wave.open(str(path), 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((x * 32767).astype('<i2').tobytes()); w.close()
