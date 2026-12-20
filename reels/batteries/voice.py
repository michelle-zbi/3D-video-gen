"""Narration (batteries, F3b ~320 wpm) with the local Kokoro voice (model + venv live in ~/.cache/kokoro, outside the repo).
One clip per lines.txt line -> voice.wav + timing.json. SAY fixes pronunciation only; captions keep the lines.txt text."""
from pathlib import Path
import json, os, sys
root = Path(__file__).resolve().parent
cache = Path.home() / '.cache/kokoro'
if Path(sys.prefix) != cache / 'venv':
    os.execv(cache / 'venv/bin/python', ['python', __file__])
import numpy as np
from importlib import import_module
from scipy.io import wavfile
from scipy.signal import resample_poly

Kokoro = import_module('kokoro_onnx').Kokoro
model = Kokoro(str(cache / 'kokoro-v1.0.onnx'), str(cache / 'voices-v1.0.bin'))
VOICE, SPEED, SR, TEMPO = 'am_michael', 1.55, 24000, 1.2   # Kokoro speed, then ffmpeg atempo (pitch kept); F3b experiment ~320 wpm
SAY = {'3 a.m.': 'three A M', 'AAs': 'double A\'s', 'nine-volt': 'nine volt', 'four-way': 'four way', 'Still eight.': 'Still. Eight.', 'Forty': 'Forty,', 'batteries': 'battreez', 'Batteries': 'Battreez', 'Every traffic': 'Every, traffic', 'It plays': 'It, plays', 'lightning': 'lightening', 'chest says': 'chest, says', 'Then you pass': 'Then, you pass', 'retriever': 'retreever', 'So you sneak': 'So, you sneak'}   # Kokoro at this speed says 'Barry's' for batteries
GAP = {'hook': .1, 'drawer': .06, 'drained': .08, 'logic': .1, 'chirp': .1, 'dog': .12, 'volts': .1, 'plant': .08, 'fight': .1, 'planet': .1, 'night': .12, 'battery': .14, 'sing': 2.55, 'out': .3, 'next': .1}   # beat after the line
PACE = {'hook': .95, 'drawer': .95, 'drained': .88, 'logic': .92, 'fight': .96, 'planet': .9, 'night': .95, 'sing': .94, 'kid': .92}
lines = [x.split('|', 1) for x in (root / 'lines.txt').read_text().splitlines() if x.strip() and not x.startswith('#')]
parts, times, pos = [], [], int(.02 * SR)
parts.append(np.zeros(pos))
for shot, text in lines:
    say = text.replace('"', '')
    for a, b in SAY.items():
        say = say.replace(a, b)
    data, hz = model.create(say, voice=VOICE, speed=SPEED * PACE.get(shot, 1), lang='en-us')
    assert hz == SR
    nz = np.flatnonzero(abs(data) > .002)
    data = data[max(0, nz[0] - 300):nz[-1] + 700].copy()
    data[:100] *= np.linspace(0, 1, 100); data[-100:] *= np.linspace(1, 0, 100)
    data *= .8 / np.max(abs(data))
    times.append(dict(shot=shot, text=text, start=round(pos / SR, 3), end=round((pos + len(data)) / SR, 3)))
    pad = int(GAP.get(shot, .05) * SR)
    parts += [data, np.zeros(pad)]; pos += len(data) + pad
parts.append(np.zeros(int(.5 * SR))); total = (pos + int(.5 * SR)) / SR / TEMPO
import subprocess, tempfile
pcm = resample_poly(np.concatenate(parts), 147, 80)
with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
    wavfile.write(tmp.name, 44100, np.rint(np.clip(pcm, -1, 1) * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp.name, '-af', f'atempo={TEMPO}', '-ar', '44100', '-ac', '1', str(root / 'voice.wav')], check=True)
for t in times: t['start'] = round(t['start'] / TEMPO, 3); t['end'] = round(t['end'] / TEMPO, 3)
(root / 'timing.json').write_text(json.dumps({'total': round(total, 2), 'lines': times}, indent=1))
print('total', round(total, 2), 's;', len(times), 'lines; longest', max(times, key=lambda t: t['end'] - t['start'])['shot'])
for t in times: print(f"{t['shot']:9s} {t['start']:6.2f} {t['end'] - t['start']:5.2f}")
