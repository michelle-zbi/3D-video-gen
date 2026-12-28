#!/usr/bin/env python3
"""Word timings without Whisper: force-align the known script (timing.json) to voice.wav with PocketSphinx, whose English
model ships inside the pip package (`pip install pocketsphinx`; no Hugging Face download).
    python3 reelkit/audio/align_words.py reels/<name>       -> voice.json, same layout as `mlx_whisper -f json`
Each line is aligned inside its own window. A line that will not align falls back to spreading its words by length.
SAY: spoken form of tokens the dictionary lacks, e.g. {"$700": "seven hundred"} (reels/<name>/say.json, optional)."""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np
from pocketsphinx import Decoder, get_model_path

st = Path(sys.argv[1]); T = json.loads((st / 'timing.json').read_text()); SR = 16000
SAY = {k.lower(): v for k, v in (json.loads((st / 'say.json').read_text()) if (st / 'say.json').exists() else {}).items()}
pcm = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(st / 'voice.wav'), '-ar', str(SR), '-ac', '1', '-f', 's16le', '-'], capture_output=True, check=True).stdout, np.int16)
DECS = [Decoder(lm=None, loglevel='FATAL'), Decoder(lm=None, loglevel='FATAL', beam=1e-120, wbeam=1e-100, pbeam=1e-120)]   # normal, then a wide search
segs, bad = [], []
for ln in T['lines']:
    toks = ln['text'].replace('"', '').split(); spoken = []
    for i, t in enumerate(toks):
        k = re.sub(r"[^a-z0-9'$]", '', t.lower()); spoken += [(i, w) for w in SAY.get(k, k.replace('-', ' ') if k in SAY else re.sub(r'[^a-z\' -]', '', t.lower()).replace('-', ' ')).split()]
    a, b = max(0, ln['start'] - .05), min(len(pcm) / SR, ln['end'] + .08); hit = {}
    err = None
    for dec in DECS:
        try:
            miss = [w for _, w in spoken if dec.lookup_word(w) is None]
            if miss: raise ValueError('not in dictionary: ' + ' '.join(miss))
            dec.set_align_text(' '.join(w for _, w in spoken)); dec.start_utt()
            dec.process_raw(b'\0\0' * (SR // 5) + pcm[int(a * SR):int(b * SR)].tobytes() + b'\0\0' * (SR // 5), full_utt=True); dec.end_utt()
            got = [s for s in dec.seg() if not s.word.startswith(('<', '['))]
            if len(got) != len(spoken): raise ValueError(f'{len(got)} of {len(spoken)} words')
            for (i, _), s in zip(spoken, got):
                x, y = max(a, a - .2 + s.start_frame / 100), a - .2 + (s.end_frame + 1) / 100; hit[i] = (min(hit.get(i, (x, y))[0], x), y)
            err = None; break
        except Exception as e:
            err = e; hit = {}
    if err:
        bad.append(f"{ln['shot']}: {err}"); w = [len(t) + 2 for t in toks]; c = np.cumsum([0] + w) / sum(w) * (ln['end'] - ln['start']) + ln['start']
        hit = {i: (c[i], c[i + 1]) for i in range(len(toks))}
    segs.append({'start': ln['start'], 'end': ln['end'], 'text': ' ' + ln['text'],
                 'words': [{'word': ' ' + t, 'start': round(float(hit[i][0]), 2), 'end': round(float(hit[i][1]), 2), 'probability': 1.0} for i, t in enumerate(toks)]})
(st / 'voice.json').write_text(json.dumps({'text': ' '.join(l['text'] for l in T['lines']), 'segments': segs, 'language': 'en', 'aligner': 'pocketsphinx'}, indent=0))
print('aligned', len(segs) - len(bad), 'of', len(segs), 'lines'); [print('  estimated', x) for x in bad]
