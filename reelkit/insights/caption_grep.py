#!/usr/bin/env python3
"""Search the captions fetched by `ig_stats.py discover` (library/discover.json) for words or phrases.
  python3 reelkit/insights/caption_grep.py murray hill "long island" santacon [--all]
Any term matches (case ignored); --all needs every term. Most-commented first."""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
args = [a.lower() for a in sys.argv[1:] if a != '--all']; need_all = '--all' in sys.argv
if not args: sys.exit(__doc__)
db = json.load(open(os.path.join(ROOT, 'library', 'discover.json')))
hits = []
for user, e in db.items():
    for m in e.get('media', []):
        cap = (m.get('caption') or ''); low = cap.lower()
        tight = low.replace(' ', '')  # so "long island" also finds #longisland
        found = [a for a in args if a in low or a.replace(' ', '') in tight]
        if (len(found) == len(args)) if need_all else found:
            hits.append((m.get('comments_count') or 0, m.get('like_count') or 0, user, m.get('permalink'), ' '.join(cap.split())[:300]))
hits.sort(reverse=True)
for c, l, u, p, cap in hits[:40]:
    print(f'{l:>8,} likes {c:>6,} cmts  @{u}  {p}\n    {cap}')
print(f'{len(hits)} captions matched in {sum(len(e.get("media", [])) for e in db.values())} posts from {len(db)} accounts')
