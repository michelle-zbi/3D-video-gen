"""Append entries to assets/catalog.json atomically and add-only.

Existing entries are never changed or removed: an entry whose id is already present is skipped.
Writes catalog.json.tmp then os.replace(), so a reader (a render in progress) never sees a half-written file.

    from lib.catalog_add import add_entries
    added, skipped = add_entries([{id, file, tags, bbox, min, license}, ...])

CLI: python3 reelkit/tools/catalog_add.py entries.json   (a JSON array, e.g. from reelkit/tools/catalog_entries.mjs)
"""
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CATALOG = os.path.join(ROOT, 'assets', 'catalog.json')
KEYS = ('id', 'file', 'tags', 'bbox', 'min', 'license')


def add_entries(entries, catalog=CATALOG):
    with open(catalog, encoding='utf8') as f:
        cur = json.load(f)
    have = {e['id'] for e in cur}
    added, skipped = [], []
    for e in entries:
        missing = [k for k in KEYS if k not in e]
        if missing:
            raise ValueError(f"entry {e.get('id')} missing {missing}")
        if e['id'] in have:
            skipped.append(e['id'])
            continue
        cur.append(e)
        have.add(e['id'])
        added.append(e['id'])
    if added:
        tmp = catalog + '.tmp'
        with open(tmp, 'w', encoding='utf8') as f:
            json.dump(cur, f, separators=(',', ':'))
        os.replace(tmp, catalog)
    return added, skipped


if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf8') as f:
        a, s = add_entries(json.load(f))
    print(f'catalog: +{len(a)} added, {len(s)} already present')
