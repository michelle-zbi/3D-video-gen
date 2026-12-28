#!/usr/bin/env python3
"""Quiet plucked-zither waltz in D minor over a low drone: an original music bed made in code, so it has no licence to clear.
    python3 reelkit/audio/folkbed.py <out.wav> <seconds>      (then MUSIC=<out.wav> reelkit/make_reel2.sh <name>)"""
import sys, wave
import numpy as np

SR = 48000
rng = np.random.default_rng(4)


def pluck(midi, dur=2.6, bright=.5):
    """Karplus-Strong string."""
    f = 440 * 2 ** ((midi - 69) / 12); n = int(SR / f); out = np.empty(int(dur * SR))
    b = rng.uniform(-1, 1, n); b = bright * b + (1 - bright) * np.roll(b, 1)
    for i in range(0, len(out), n):
        k = min(n, len(out) - i); out[i:i + k] = b[:k]
        b = .4985 * (b + np.roll(b, 1))
    return out * np.minimum(1, (len(out) - np.arange(len(out))) / (.3 * SR))


CHORDS = [(38, 62, 65), (38, 62, 65), (43, 62, 67), (38, 62, 65), (46, 62, 65), (41, 60, 65), (45, 61, 64), (38, 62, 65)]
TUNE = [(74, 77, 76), (74, 69, None), (70, 74, 72), (69, None, None), (70, 74, 77), (76, 72, None), (73, 76, 73), (74, None, None)]


def bed(sec, beat=.46):
    out = np.zeros((int((sec + 4) * SR), 2)); t = bar = 0
    def add(t, m, g, pan):
        x = pluck(m) * g; i = int((t + rng.uniform(0, .012)) * SR); x = x[:len(out) - i]
        out[i:i + len(x), 0] += x * (1 - max(0, pan)); out[i:i + len(x), 1] += x * (1 + min(0, pan))
    while t < sec:
        c = CHORDS[bar % 8]
        add(t, c[0], .55, 0); add(t + beat, c[1], .2, -.4); add(t + beat, c[2], .2, .4); add(t + 2 * beat, c[1], .17, -.4); add(t + 2 * beat, c[2], .17, .4)
        if bar >= 4 and bar % 16 < 12:
            for k, m in enumerate(TUNE[bar % 8]):
                if m: add(t + k * beat, m, .32, .15)
        t += 3 * beat; bar += 1
    n = np.arange(len(out)) / SR
    dr = sum(a * np.sin(2 * np.pi * f * n + .6 * np.sin(2 * np.pi * .13 * n)) for f, a in ((73.42, .1), (110, .05), (146.83, .03)))
    out += dr[:, None]
    for d, g in ((.031, .25), (.057, .2), (.093, .15), (.141, .1)):   # small wooden room
        k = int(d * SR); out[k:] += g * out[:-k, ::-1]
    out = out[:int(sec * SR)]; f = int(1.5 * SR); out[-f:] *= np.linspace(1, 0, f)[:, None]
    return out / np.abs(out).max() * .7


if __name__ == '__main__':
    x = bed(float(sys.argv[2])); w = wave.open(sys.argv[1], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((x * 32767).astype('<i2').tobytes()); w.close()
