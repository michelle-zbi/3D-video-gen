"""Narration with the local Kokoro voice (model + venv in ~/.cache/kokoro, outside the repo).
One clip per lines.txt line -> voice.wav + timing.json. SAY fixes pronunciation only; captions keep the lines.txt text."""
from pathlib import Path
import json, os, sys
root = Path(__file__).resolve().parent
cache = Path.home() / '.cache/kokoro'
if Path(sys.prefix) != cache / 'venv':
    os.execv(cache / 'venv/bin/python', [str(cache / 'venv/bin/python'), __file__])
import numpy as np
from importlib import import_module
from scipy.io import wavfile
from scipy.signal import resample_poly

Kokoro = import_module('kokoro_onnx').Kokoro
model = Kokoro(str(cache / 'kokoro-v1.0.onnx'), str(cache / 'voices-v1.0.bin'))
VOICE, SPEED, SR = 'bm_george', 1.13, 24000
SAY = {'Roggenwolf': 'Roggenvolf', 'Rügen': 'Roogen', 'Mannhardt': 'Mannhart', 'Wilhelm': 'Vilhelm', '1865': 'eighteen sixty-five',
       '150,000': 'a hundred and fifty thousand', '2,500': 'twenty-five hundred'}
FIX = {'ɹˈuːdʒən': 'ɹˈuːɡən'}   # Rügen: hard g (phonemes, after SAY)
GAP = {'hook': .35, 'name': .45, 'flowers': .15, 'warning': .6, 'reapers': .2, 'corner': .4, 'afraid': .35, 'bite': .3, 'meat': .6,
       'replies': .5, 'spike': .25, 'tooth': .45, 'ergot': .5, 'honest': .4}
PACE = {'warning': .9, 'corner': .96, 'meat': .94, 'letters': 1.08, 'replies': 1.06, 'tooth': .94, 'end': .88}
lines = [x.split('|', 1) for x in (root / 'lines.txt').read_text().splitlines() if x.strip() and not x.startswith('#')]
pos = int(.25 * SR)
parts, times = [np.zeros(pos)], []
for shot, text in lines:
    say = text.replace('"', '')
    for a, b in SAY.items():
        say = say.replace(a, b)
    ph = model.tokenizer.phonemize(say, 'en-gb')
    for a, b in FIX.items():
        ph = ph.replace(a, b)
    data, hz = model.create(ph, voice=VOICE, speed=SPEED * PACE.get(shot, 1), lang='en-gb', is_phonemes=True)
    assert hz == SR
    nz = np.flatnonzero(abs(data) > .002)
    data = data[max(0, nz[0] - 300):nz[-1] + 900].copy()
    data[:100] *= np.linspace(0, 1, 100); data[-300:] *= np.linspace(1, 0, 300)
    data *= .8 / np.max(abs(data))
    times.append(dict(shot=shot, text=text, start=round(pos / SR, 3), end=round((pos + len(data)) / SR, 3)))
    pad = int(GAP.get(shot, .2) * SR)
    parts += [data, np.zeros(pad)]; pos += len(data) + pad
tail = int(2.2 * SR); parts.append(np.zeros(tail))
pcm = resample_poly(np.concatenate(parts), 147, 80)
wavfile.write(root / 'voice.wav', 44100, np.rint(np.clip(pcm, -1, 1) * 32767).astype(np.int16))
(root / 'timing.json').write_text(json.dumps({'total': round((pos + tail) / SR, 2), 'lines': times}, indent=1))
print('total', round((pos + tail) / SR, 2), 's')
for t in times: print(f"{t['shot']:9s} {t['start']:6.2f} {t['end'] - t['start']:5.2f}")
