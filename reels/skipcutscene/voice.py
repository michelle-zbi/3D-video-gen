"""Narration with the local Kokoro voice (model + venv live in ~/.cache/kokoro, outside the repo).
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
VOICE, SPEED, SR, TEMPO = 'am_michael', 1.5, 24000, 1.2   # Kokoro speed, then ffmpeg atempo on the whole track (pitch kept); ~300 wpm
SAY = {"'78": 'seventy-eight', 'Wi-Fi': 'wifi', '2006': 'two thousand six', 'blizz—': 'bliz.', 'Miller Lite': 'Miller Light', 'Bitcoin': 'Bitcoin', 'colonoscopy': 'colonoscopy'}
GAP = {'hook': .12, 'rick': .1, 'blizzard': .16, 'wait': .1, 'on': .14, 'colonoscopy': .2, 'gravy': .2, 'chair': .22, 'failed': .25, 'rewind': .2, 'kid': .14, 'dad': .2, 'off': .18, 'head': .1, 'story': .0}   # beat after the line
PACE = {'hook': .95, 'rick': .92, 'linda': .94, 'brandon': .94, 'gas': .95, 'chair': .9, 'failed': .86, 'dad': .88, 'off': .92, 'end': .85, 'grey': .9, 'rewind': .84, 'colonoscopy': .94, 'on': .94, 'year': .95}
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
    data = data[max(0, nz[0] - 300):nz[-1] + (60 if shot == "story" else 700)].copy()   # story: cut off hard mid-word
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
