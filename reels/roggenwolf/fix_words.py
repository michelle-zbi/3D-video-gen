"""align_words.py can't align the hook in the bm_lewis voice and spreads its words evenly. Place them around the real pause
after "rye," instead (measured in voice.wav). Run after align_words.py; re-measure if the voice changes."""
import json
from pathlib import Path
p = Path(__file__).with_name('voice.json'); v = json.loads(p.read_text()); W = v['segments'][0]['words']
for words, a, b in ((W[:5], .32, 1.44), (W[5:], 1.88, 4.24)):
    n = [len(w['word']) + 1 for w in words]; k = (b - a) / sum(n); t = a
    for w, m in zip(words, n):
        w['start'], w['end'] = round(t, 2), round(t + m * k, 2); t += m * k
p.write_text(json.dumps(v, indent=0))
