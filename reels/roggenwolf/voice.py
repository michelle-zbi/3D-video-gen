"""Narration with the local Kokoro voice (model + venv in ~/.cache/kokoro, outside the repo), played as a dark tale.
One clip per lines.txt line -> voice.wav + timing.json. SAY fixes pronunciation only; captions keep the lines.txt text.
    python3 voice.py                      -> the reel's voice (CAST[0])
    python3 voice.py --sample <dir>       -> the same short passage in every CAST voice, to compare"""
from pathlib import Path
import json, os, re, sys
root = Path(__file__).resolve().parent
cache = Path.home() / '.cache/kokoro'
if Path(sys.prefix) != cache / 'venv':
    os.execv(cache / 'venv/bin/python', [str(cache / 'venv/bin/python'), __file__, *sys.argv[1:]])
import numpy as np
from importlib import import_module
from scipy.io import wavfile
from scipy.signal import fftconvolve, resample_poly

Kokoro = import_module('kokoro_onnx').Kokoro
model = Kokoro(str(cache / 'kokoro-v1.0.onnx'), str(cache / 'voices-v1.0.bin'))
SR = 24000
# (label, Kokoro voice, speed, pitch: 0.87 = about 2.4 semitones deeper). Owner, 2026-12-28: not bm_george; more suspense and drama. Picked B.
CAST = [('B', 'bm_lewis', 1.14, .96), ('A', 'am_fenrir', 1.0, .87), ('C', 'am_michael', 1.02, .93), ('D', 'am_onyx', .93, 1.0)]
SAY = {'Roggenwolf': 'Roggenvolf', 'Rügen': 'Roogen', 'Mannhardt': 'Mannhart', 'Wilhelm': 'Vilhelm', '1865': 'eighteen sixty-five',
       '150,000': 'a hundred and fifty thousand', '2,500': 'twenty-five hundred', 'in the corn, and': 'in the corn. And'}
FIX = {'ɹˈuːdʒən': 'ɹˈuːɡən'}   # Rügen: hard g (phonemes, after SAY)
# silence after a line, and between the sentences inside it: long before a reveal, short in the history part
GAP = {'hook': .55, 'name': .5, 'flowers': .5, 'warning': .8, 'reapers': .35, 'corner': .55, 'afraid': .6, 'bite': .45, 'meat': .6,
       'letters': .15, 'replies': .5, 'spike': .5, 'tooth': .6, 'ergot': .55, 'honest': .55}
INNER = {'name': .4, 'warning': .4, 'reapers': .45, 'corner': .6, 'afraid': .55, 'bite': .4, 'spike': .3, 'end': .75}
PACE = {'warning': .86, 'corner': .92, 'meat': .92, 'letters': 1.14, 'replies': 1.1, 'tooth': .9, 'ergot': 1.04, 'end': .84}
ROOM = {'warning': .3, 'end': .2}   # wet level of the hall; the rest gets a trace
_t = np.arange(int(1.1 * SR)) / SR
HALL = np.random.default_rng(2).normal(size=len(_t)) * np.exp(-_t * 6); HALL = np.convolve(HALL, np.ones(5) / 5, 'same'); HALL /= np.sqrt((HALL ** 2).sum())


def speak(text, cast, pace=1):
    _, voice, speed, pitch = cast
    lang = 'en-gb' if voice[0] == 'b' else 'en-us'
    ph = model.tokenizer.phonemize(text, lang)
    for a, b in FIX.items():
        ph = ph.replace(a, b).replace(a.replace('ə', 'ᵻ'), b)
    x, hz = model.create(ph, voice=voice, speed=speed * pace / pitch, lang=lang, is_phonemes=True)
    assert hz == SR
    x = np.interp(np.arange(0, len(x) - 1, pitch), np.arange(len(x)), x)   # slower playback = deeper; speed above makes up the time
    nz = np.flatnonzero(abs(x) > .002); x = x[max(0, nz[0] - 300):nz[-1] + 900].copy()
    x[:100] *= np.linspace(0, 1, 100); x[-300:] *= np.linspace(1, 0, 300)
    return x


def line(shot, text, cast):
    say = text.replace('"', '')
    for a, b in SAY.items():
        say = say.replace(a, b)
    out = []
    for s in re.split(r'(?<=[.?!]) +', say):
        out += [speak(s, cast, PACE.get(shot, 1)), np.zeros(int(INNER.get(shot, .22) * SR))]
    x = np.concatenate(out[:-1])
    return x * (.8 / np.max(abs(x)))


def hall(x, wet):
    y = np.concatenate([x, np.zeros(len(HALL) - 1)]); y += wet * .5 * fftconvolve(x, HALL)[:len(y)]
    return y


def save(path, x):
    x = resample_poly(x, 147, 80)
    wavfile.write(path, 44100, np.rint(np.clip(x / max(1, abs(x).max() / .95), -1, 1) * 32767).astype(np.int16))


lines = [x.split('|', 1) for x in (root / 'lines.txt').read_text().splitlines() if x.strip() and not x.startswith('#')]
if '--sample' in sys.argv:
    out = Path(sys.argv[sys.argv.index('--sample') + 1]); D = dict(lines)
    for c in CAST:
        parts = []
        for s in ('name', 'warning', 'corner'):
            parts += [hall(line(s, D[s], c), ROOM.get(s, .07))[:-len(HALL) // 2], np.zeros(int(.1 * SR))]
        save(out / f'{c[0]}.wav', np.concatenate(parts)); print(c)
    sys.exit()
TAIL = 3.2
clips = [(s, t, line(s, t, CAST[0])) for s, t in lines]
buf = np.zeros(int((sum(len(c) for *_, c in clips) / SR + sum(GAP.values()) + 10) * SR)); pos = int(.3 * SR); times = []
for shot, text, x in clips:
    y = hall(x, ROOM.get(shot, .07)); buf[pos:pos + len(y)] += y
    times.append(dict(shot=shot, text=text, start=round(pos / SR, 3), end=round((pos + len(x)) / SR, 3)))
    pos += len(x) + int(GAP.get(shot, 0) * SR)
total = pos / SR + TAIL; save(root / 'voice.wav', buf[:int(total * SR)])
(root / 'timing.json').write_text(json.dumps({'total': round(total, 2), 'lines': times}, indent=1))
print('total', round(total, 2), 's')
for t in times: print(f"{t['shot']:9s} {t['start']:6.2f} {t['end'] - t['start']:5.2f}")
