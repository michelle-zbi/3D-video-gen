"""Narration with the local Kokoro voice (model + venv in ~/.cache/kokoro, outside the repo), as in santacon and figuring.
One clip per lines.txt line -> voice.wav + timing.json. SAY fixes pronunciation only; captions keep the lines.txt text.
"All of New York's voice gets deeper" really does get deeper (DEEP): that sentence is pitched down, more on its last word."""
from pathlib import Path
import json, os, subprocess, sys, tempfile
root = Path(__file__).resolve().parent
cache = Path.home() / '.cache/kokoro'
if Path(sys.prefix) != cache / 'venv':
    os.execv(cache / 'venv/bin/python', [str(cache / 'venv/bin/python'), __file__])   # full path: Linux finds the venv from argv[0]
import numpy as np
from importlib import import_module
from scipy.io import wavfile
from scipy.signal import resample_poly

Kokoro = import_module('kokoro_onnx').Kokoro
model = Kokoro(str(cache / 'kokoro-v1.0.onnx'), str(cache / 'voices-v1.0.bin'))
VOICE, SPEED, SR, TEMPO = 'am_michael', 1.45, 24000, 1.14
SAY = {'3 p.m.': 'three P M.', 'ballsack': 'ball sack', "Dunkin'": 'Dunkin', '2026': 'twenty twenty-six', 'Seven-oh-four': 'Seven oh four'}
GAP = {'hook': .16, 'nobody': .12, 'doug': .2, 'rule': .1, 'cold': .14, 'logic': .14, 'climb': .12, 'drop': .22, 'olive': .12, 'jersey': .14,
       'line': .14, 'hours': .16, 'front': .2, 'count': .3}
PACE = {'hook': .96, 'doug': .94, 'logic': .92, 'drop': .94, 'front': .88, 'count': .9, 'end': .9}
DEEP = "All of New York's voice gets deeper."


def speak(text, pace=1):
    for a, b in SAY.items():
        text = text.replace(a, b)
    data, hz = model.create(text.replace('"', ''), voice=VOICE, speed=SPEED * pace, lang='en-us')
    assert hz == SR
    nz = np.flatnonzero(abs(data) > .002)
    data = data[max(0, nz[0] - 300):nz[-1] + 700].copy()
    data[:100] *= np.linspace(0, 1, 100); data[-100:] *= np.linspace(1, 0, 100)
    return data * (.8 / np.max(abs(data)))


def deepen(x, top=.95, low=.62):
    """Slide the playback rate from `top` to `low`: slower and lower, like a tape winding down."""
    rate = np.interp(np.linspace(0, 1, len(x) * 2), [0, .45, 1], [top, .82, low])
    pos = np.cumsum(rate); pos = pos[pos < len(x) - 1]
    return np.interp(pos, np.arange(len(x)), x)


lines = [x.split('|', 1) for x in (root / 'lines.txt').read_text().splitlines() if x.strip() and not x.startswith('#')]
pos = int(.02 * SR); parts, times = [np.zeros(pos)], []
for shot, text in lines:
    if text.startswith('Easy fix.'):   # owner: "when they say easy maybe emphasize it": long, louder, a touch higher
        easy = speak('Easy!', .56); easy = np.interp(np.arange(0, len(easy) - 1, 1.07), np.arange(len(easy)), easy)
        data = np.concatenate([easy * 1.2, np.zeros(int(.05 * SR)), speak('fix.', .85), np.zeros(int(.16 * SR)), speak(text[9:].strip(), PACE.get(shot, 1)) * .92])
    elif DEEP in text:
        a = speak(text.replace(DEEP, '').strip(), PACE.get(shot, 1)); b = deepen(speak(DEEP, 1.12))
        data = np.concatenate([a, np.zeros(int(.1 * SR)), b])
    else:
        data = speak(text, PACE.get(shot, 1))
    times.append(dict(shot=shot, text=text, start=round(pos / SR / TEMPO, 3), end=round((pos + len(data)) / SR / TEMPO, 3)))
    pad = int(GAP.get(shot, .05) * SR)
    parts += [data, np.zeros(pad)]; pos += len(data) + pad
tail = 1.0; parts.append(np.zeros(int(tail * SR))); total = (pos + tail * SR) / SR / TEMPO
pcm = resample_poly(np.concatenate(parts), 147, 80)
with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
    wavfile.write(tmp.name, 44100, np.rint(np.clip(pcm, -1, 1) * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp.name, '-af', f'atempo={TEMPO}', '-ar', '44100', '-ac', '1', str(root / 'voice.wav')], check=True)
(root / 'timing.json').write_text(json.dumps({'total': round(total, 2), 'lines': times}, indent=1))
print('total', round(total, 2), 's;', len(times), 'lines')
for t in times: print(f"{t['shot']:9s} {t['start']:6.2f} {t['end'] - t['start']:5.2f}")
