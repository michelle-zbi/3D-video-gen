"""Whisper mishears this script ("Rong Kong-Kama", "If he wins a 22"). Rebuild voice.json with the script's own words:
each script word takes the time of the whisper word it matches; unmatched words are spread between their neighbours by length.
Run after whisper: python3 reels/santacon/fix_words.py (reads .voice.whisper.json, writes voice.json)."""
import json, re, difflib
from pathlib import Path
D = Path(__file__).parent
SHOW = [('four thousand', '4,000'), ('twenty-five thousand', '25,000'), ('forty-three hundred', '$4,300'), ('9 a.m.', '9AM')]
v = json.load(open(D/'.voice.whisper.json')); t = json.load(open(D/'timing.json'))
W = [w for s in v['segments'] for w in s['words']]
norm = lambda x: re.sub(r'[^a-z0-9]', '', x.lower())
segs = []
for i, l in enumerate(t['lines']):
    nxt = t['lines'][i+1]['start'] if i+1 < len(t['lines']) else t['total']
    ws = [w for w in W if l['start']-.12 <= w['start'] < nxt-.12]
    text = l['text']
    for a, b in SHOW: text = re.sub(a, b, text, flags=re.I)
    toks = text.split()
    t0, t1 = (ws[0]['start'], ws[-1]['end']) if ws else (l['start'], l['end'])
    st = [None]*len(toks)
    sm = difflib.SequenceMatcher(None, [norm(x) for x in toks], [norm(w['word']) for w in ws], autojunk=False)
    for a, b, n in sm.get_matching_blocks():
        for k in range(n): st[a+k] = ws[b+k]['start']
    if st[0] is None: st[0] = t0
    k = 0
    while k < len(toks):
        if st[k] is None:
            j = k
            while j < len(toks) and st[j] is None: j += 1
            a, b = st[k-1], (st[j] if j < len(toks) else t1)
            L = [len(x) for x in toks[k-1:j]]; tot = sum(L); acc = 0
            for m in range(k, j):
                acc += L[m-k]; st[m] = a + (b-a)*acc/tot
            k = j
        else: k += 1
    for m in range(1, len(toks)): st[m] = max(st[m], st[m-1] + .11)  # every word gets its own beat on screen
    words = [{'word': ' '+x, 'start': round(st[m], 3), 'end': round(st[m+1] if m+1 < len(toks) else t1, 3)} for m, x in enumerate(toks)]
    segs.append({'id': i, 'start': words[0]['start'], 'end': words[-1]['end'], 'text': ' '+text, 'words': words})
v['segments'] = segs; v['text'] = ' '.join(s['text'].strip() for s in segs)
json.dump(v, open(D/'voice.json', 'w'))
for s in segs[:4]+segs[9:10]: print([(w['word'].strip(), w['start']) for w in s['words']])
