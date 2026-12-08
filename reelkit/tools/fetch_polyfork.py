#!/usr/bin/env python3
"""On-demand fetcher for free Polyfork low-poly models (https://polyfork.dev), into the local asset catalog.

    reelkit/tools/fetch_polyfork.py search "wolf" [--class animal] [--ik] [--max-tris 5000] [-n 10] [--page 2] [--no-clips]
    reelkit/tools/fetch_polyfork.py get wolf-base barn-base [...]      # -> assets/polyfork/<id>.glb + catalog entry "polyfork/<id>"
    reelkit/tools/fetch_polyfork.py info wolf-base                     # licence, size, clips, rigged parts

Rules we follow (polyfork.dev/llms.txt): fetch a model when a reel actually uses it, never scrape the catalogue in bulk;
send a User-Agent naming this product; back off and retry on HTTP 429.
Licence: free low-poly GLBs, used under the Polyfork licence (no credit needed, files must NOT be redistributed).
assets/ is gitignored, so the GLBs never leave this laptop. HD editions are Pro-only and are skipped.
Units: Polyfork models are metres, origin at the bottom centre, front +Z. loadAsset(..., {height|width}) rescales to studs.
Thumbnails: the asset's own hero render is saved to assets/thumbs/polyfork/<id>.png (no headless Chrome needed).
"""
import argparse
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ASSETS = os.path.join(ROOT, 'assets')
OUT = os.path.join(ASSETS, 'polyfork')
sys.path.insert(0, HERE)
from catalog_add import add_entries  # noqa: E402

API = 'https://polyfork.dev/api'
UA = 'roblox-reel-local/1.0 (personal video pipeline)'
LICENSE = ('Polyfork licence (polyfork.dev/licensing): free for videos, no attribution; do not redistribute files')
STOP = {'the', 'and', 'with', 'of', 'a', 'an', 'base', 'low', 'poly'}


def http(url, tries=6):
    """GET with our User-Agent; on 429 (or 503) honour Retry-After, else exponential backoff."""
    delay = 2.0
    for i in range(tries):
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and i < tries - 1:
                ra = e.headers.get('Retry-After')
                wait = float(ra) if ra and ra.replace('.', '', 1).isdigit() else delay
                print(f'  {e.code} from polyfork, waiting {wait:.0f}s', file=sys.stderr)
                time.sleep(wait)
                delay = min(delay * 2, 120)
                continue
            raise


def api(path, **params):
    q = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    return json.loads(http(f'{API}{path}' + (f'?{q}' if q else '')))


def words(s):
    import re
    s = re.sub(r'([a-z])([A-Z])', r'\1 \2', s)
    return [w for w in re.split(r'[^a-z0-9]+', s.lower()) if len(w) > 1 and not w.isdigit() and w not in STOP
            and not (len(w) == 6 and re.fullmatch(r'[0-9a-f]+', w) and re.search(r'\d', w))]  # id hash suffix


def cmd_search(a):
    d = api('/assets', q=a.query, free=1, per_page=a.n, page=a.page, fields='compact', sort=a.sort,
            **{'class': a.cls, 'max_triangles': a.max_tris, 'ik': 1 if a.ik else None})
    rows = d.get('assets', [])
    print(f"{d.get('total', len(rows))} results (strong title matches: {d.get('strong_matches', '?')}, coverage: {d.get('coverage', '?')})")
    print(f"{'id':34} {'title':28} {'class':9} {'tris':>6} rig ik    size_m (x,y,z)      clips")
    for r in rows:
        clips = ''
        if a.clips and (r.get('has_rig') or r.get('class') == 'animal'):
            try:
                clips = ','.join(c['name'] for c in (api(f"/assets/{r['id']}").get('clips') or []))
            except Exception as e:  # noqa: BLE001
                clips = f'? ({e})'
        s = r.get('size_m') or {}
        size = f"{s.get('x', 0):.2f},{s.get('y', 0):.2f},{s.get('z', 0):.2f}"
        flag = '' if r.get('free', True) else ' [not free]'
        note = '  <- matched in description, check it' if r.get('matched_on') else ''
        print(f"{r['id'][:34]:34} {r.get('title', '')[:28]:28} {r.get('class', ''):9} {r.get('triangles', 0):6} "
              f"{'Y' if r.get('has_rig') else '-':3} {(r.get('ik_type') or '-'):5} {size:19} {clips}{flag}{note}")
    if not rows or not d.get('strong_matches'):
        print(f'\nhint: nothing on Polyfork is titled "{a.query}". Its search is weak for everyday props '
              '(e.g. "turkey" -> a velociraptor). Try a synonym or the parent object ("roast", "chicken", "food"), '
              '--class prop/ultra, or the local CC0 catalog first: findAssets("<word>") in assets/assets.js '
              '(Kenney/Quaternius/KayKit), then other CC0 sources.')


def bbox_of(path):
    out = subprocess.run(['node', os.path.join(HERE, 'catalog_entries.mjs'), '--bbox', path],
                         cwd=ROOT, capture_output=True, text=True, check=True).stdout
    r = json.loads(out)[0]
    if 'error' in r:
        raise RuntimeError(r['error'])
    return r['bbox'], r['min']


def cmd_get(a):
    os.makedirs(OUT, exist_ok=True)
    entries, fails = [], []
    for pid in a.ids:
        try:
            d = api(f'/assets/{urllib.parse.quote(pid)}')
        except urllib.error.HTTPError as e:
            fails.append(f'{pid}: detail HTTP {e.code}')
            continue
        if not d.get('free'):
            fails.append(f'{pid}: not free (plan={d.get("plan")}), skipped')
            continue
        dest = os.path.join(OUT, f'{pid}.glb')
        if not os.path.exists(dest) or a.force:
            data = http(f'https://polyfork.dev/dl/{urllib.parse.quote(pid)}.glb')  # the free low-poly GLB, never -hd
            if data[:4] != b'glTF':
                fails.append(f'{pid}: download is not a GLB (first bytes {data[:4]!r})')
                continue
            tmp = dest + '.tmp'
            with open(tmp, 'wb') as f:
                f.write(data)
            os.replace(tmp, dest)
        thumb = os.path.join(ASSETS, 'thumbs', 'polyfork', f'{pid}.png')
        if d.get('thumbnail') and not os.path.exists(thumb):
            try:
                img = http(d['thumbnail'])
                os.makedirs(os.path.dirname(thumb), exist_ok=True)
                with open(thumb, 'wb') as f:
                    f.write(img)
            except Exception as e:  # noqa: BLE001  (a missing thumb is not fatal)
                print(f'  {pid}: thumbnail failed ({e})', file=sys.stderr)
        bbox, mn = bbox_of(dest)
        clips = [c['name'] for c in (d.get('clips') or [])]
        tags = ['polyfork']
        for w in words(d.get('title', '')) + words(pid) + [d.get('class') or '']:
            if w and w not in tags:
                tags.append(w)
        if d.get('ik_type'):
            tags.append('ik-' + d['ik_type'])
        if clips:
            tags.append('animated')
        lic = LICENSE + (f"; clips: {', '.join(clips)}" if clips else '')
        entries.append({'id': f'polyfork/{pid}', 'file': f'polyfork/{pid}.glb', 'tags': tags, 'bbox': bbox, 'min': mn,
                        'license': lic})
        print(f"{pid}: {d.get('title')} [{d.get('class')}] {d.get('triangles')} tris, bbox {bbox} m"
              + (f", clips {clips}" if clips else ''))
    if entries:
        added, skipped = add_entries(entries)
        print(f'catalog: +{len(added)} added' + (f', {len(skipped)} already present (left unchanged)' if skipped else ''))
    for f in fails:
        print('FAILED', f, file=sys.stderr)
    return 1 if fails else 0


def cmd_info(a):
    d = api(f'/assets/{urllib.parse.quote(a.id)}')
    keep = ('id', 'title', 'class', 'triangles', 'free', 'size_m', 'origin', 'has_rig', 'has_skeleton', 'has_ik', 'ik_type',
            'clips', 'rigged_parts', 'description', 'license', 'page')
    print(json.dumps({k: d.get(k) for k in keep}, indent=1))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('search')
    s.add_argument('query')
    s.add_argument('--class', dest='cls', help='prop|building|vehicle|character|animal|ultra|attachment|terrain|hand')
    s.add_argument('-n', type=int, default=10)
    s.add_argument('--page', type=int)
    s.add_argument('--max-tris', type=int)
    s.add_argument('--ik', action='store_true', help='only models that solve (walkers / arms)')
    s.add_argument('--sort', choices=['latest', 'tris'])
    s.add_argument('--no-clips', dest='clips', action='store_false', help="skip the clip-name lookup (one detail request per rigged row)")
    g = sub.add_parser('get')
    g.add_argument('ids', nargs='+')
    g.add_argument('--force', action='store_true', help='re-download the GLB (catalog entry is never changed)')
    i = sub.add_parser('info')
    i.add_argument('id')
    a = p.parse_args()
    sys.exit({'search': cmd_search, 'get': cmd_get, 'info': cmd_info}[a.cmd](a) or 0)


if __name__ == '__main__':
    main()
