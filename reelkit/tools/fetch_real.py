#!/usr/bin/env python3
"""On-demand fetcher for REALISTIC (scanned / PBR) props, into the local asset catalog.

ONLY for reels whose script_notes.md says `style: realistic`. Roblox / clay / low-poly reels keep the low-poly packs
(findAssets in assets/assets.js, fetch_polyfork.py).

    reelkit/tools/fetch_real.py search "apple" [-n 10] [--source polyhaven|oga|sketchfab|all] [--allow-ccby]
    reelkit/tools/fetch_real.py get polyhaven:food_apple_01 oga:pumpkin-0 sketchfab:<uid> [...] [--tex 1k|2k] [--max-tris 60000]
                                                [--clean [--bake-ao] [--style toy]] [--allow-ccby] [--keep-tmp]
    reelkit/tools/fetch_real.py clean <file.glb|catalog id> [...] [--bake-ao] [--style toy] [--tex 1k] [--max-tris N] [--height M]
                                                  # already-downloaded asset -> <name>.clean.glb beside it (original kept)
    reelkit/tools/fetch_real.py credits reels/<name>        # CC-BY credit lines for that reel's caption (CC0 needs none)
    reelkit/tools/fetch_real.py smithsonian                 # stub: needs an api.data.gov key (SI_API_KEY), not implemented

get -> assets/real/<source>/<id>/<id>.glb + catalog entry `real/<source>/<id>` (tags realistic, pbr, <source>, title words),
licence string = exact licence + author + page URL. Already-catalogued models are skipped (also when an older entry
points at the same page, e.g. oga:pumpkin-0 -> oga/pumpkin-real). loadAsset keeps PBR materials for `realistic` entries.

Normalising runs headless Blender (reelkit/tools/real_normalize.py): join, apply transforms, decimate over --max-tris,
textures downscaled to --tex (1k default) as JPEG (PNG only with alpha), origin bottom centre, +Y up.
--clean then runs reelkit/tools/blender_cleanup.py on that GLB before the catalog entry is written (weld, drop loose /
zero-area geometry, outward normals, weighted normals + smooth by angle, unit fix; --bake-ao bakes an AO map,
--style toy makes it matte and soft). A failed clean-up keeps the normalised GLB and says so.

Sources (search order for --source all): Poly Haven (CC0, api.polyhaven.com), OpenGameArt (CC0 only, 3D art),
Sketchfab (needs SKETCHFAB_TOKEN in ~/roblox-reel/.env; CC0, plus CC-BY 4.0 with --allow-ccby).
Rules: one model when a reel needs it, never bulk catalogue downloads; descriptive User-Agent; back off on HTTP 429;
temp files are deleted (pass --keep-tmp to inspect them). Disk is tight: 1k textures unless a shot really needs 2k.
"""
import argparse
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ASSETS = os.path.join(ROOT, 'assets')
OUT = os.path.join(ASSETS, 'real')
CATALOG = os.path.join(ASSETS, 'catalog.json')
ENV = os.path.join(ROOT, '.env')
BLENDER = os.environ.get('BLENDER', '/Applications/Blender.app/Contents/MacOS/Blender')
NORMALIZE = os.path.join(HERE, 'real_normalize.py')
CLEANUP = os.path.join(HERE, 'blender_cleanup.py')
sys.path.insert(0, HERE)
from catalog_add import add_entries  # noqa: E402

UA = 'roblox-reel-local/1.0 (personal video pipeline; fetch_real.py, one model at a time)'
STOP = {'the', 'and', 'with', 'of', 'a', 'an', 'model', 'free', '3d', 'low', 'poly', 'lowpoly', 'scan', 'scanned', 'pbr',
        'game', 'ready', 'obj', 'fbx', 'blend', 'gltf', 'glb', 'realistic', 'photoscan', 'photogrammetry'}
SOURCES = ('polyhaven', 'oga', 'sketchfab')
MAX_DOWNLOAD = 400 * 1024 * 1024  # refuse a single model whose files add up to more than this
WARN_GLB = 8 * 1024 * 1024


# ---------------------------------------------------------------- http / env / util
def http(url, headers=None, tries=6, name=None):
    """GET with our User-Agent; on 429 (or 503) honour Retry-After, else exponential backoff."""
    delay = 2.0
    host = name or urllib.parse.urlparse(url).netloc
    for i in range(tries):
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*', **(headers or {})})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and i < tries - 1:
                ra = e.headers.get('Retry-After')
                wait = float(ra) if ra and ra.replace('.', '', 1).isdigit() else delay
                print(f'  {e.code} from {host}, waiting {wait:.0f}s', file=sys.stderr)
                time.sleep(wait)
                delay = min(delay * 2, 120)
                continue
            raise


def download(url, dest, headers=None):
    """Stream to disk (big zips / textures shouldn't sit in RAM). Returns bytes written."""
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    delay = 2.0
    for i in range(6):
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*', **(headers or {})})
        try:
            with urllib.request.urlopen(req, timeout=300) as r, open(dest, 'wb') as f:
                shutil.copyfileobj(r, f, 1 << 20)
            return os.path.getsize(dest)
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and i < 5:
                time.sleep(delay)
                delay = min(delay * 2, 120)
                continue
            raise


def jget(url, headers=None):
    return json.loads(http(url, headers))


def read_env(path=ENV):
    """Same loader as ig_stats.py: KEY=value lines, optional `export`, optional quotes."""
    vals = {}
    if os.path.isfile(path):
        for line in open(path, encoding='utf-8'):
            m = re.match(r'\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$', line)
            if m:
                v = m.group(2)
                if len(v) >= 2 and v[0] == v[-1] and v[0] in '"\'':
                    v = v[1:-1]
                vals[m.group(1)] = v
    return vals


def secret(name):
    return os.environ.get(name) or read_env().get(name) or ''


def words(*texts):
    out = []
    for s in texts:
        s = re.sub(r'([a-z])([A-Z])', r'\1 \2', s or '')
        for w in re.split(r'[^a-z0-9]+', s.lower()):
            if len(w) > 1 and not w.isdigit() and w not in STOP and w not in out:
                out.append(w)
                if len(w) > 4 and w.endswith('s') and not w.endswith('ss') and w[:-1] not in out:
                    out.append(w[:-1])  # candleholders -> candleholder, so findAssets('candleholder') hits
    return out


def load_catalog():
    with open(CATALOG, encoding='utf8') as f:
        return json.load(f)


def existing_for(cat, cid, page_url):
    """An entry already covering this model: same id, or an older hand-made entry whose licence cites the same page."""
    for e in cat:
        if e['id'] == cid:
            return e
    key = re.sub(r'^https?://(www\.)?', '', page_url or '').rstrip('/')
    if key:
        for e in cat:
            lic = e.get('license', '')
            m = re.search(re.escape(key) + r'(?![A-Za-z0-9_-])', lic)
            if m:
                return e
    return None


def bbox_of(path):
    out = subprocess.run(['node', os.path.join(HERE, 'catalog_entries.mjs'), '--bbox', path],
                         cwd=ROOT, capture_output=True, text=True, check=True).stdout
    r = json.loads(out)[0]
    if 'error' in r:
        raise RuntimeError(r['error'])
    return r['bbox'], r['min']


def mb(n):
    return f'{n / 1048576:.1f} MB' if n >= 1048576 else f'{n / 1024:.0f} KB'


# ---------------------------------------------------------------- Poly Haven
PH_API = 'https://api.polyhaven.com'
_ph_cache = None


def ph_assets():
    """The models index (~520 entries, one request; filtered locally). Cached for a day next to the downloads."""
    global _ph_cache
    if _ph_cache is None:
        cache = os.path.join(OUT, '.polyhaven_models.json')
        if os.path.exists(cache) and time.time() - os.path.getmtime(cache) < 86400:
            with open(cache) as f:
                _ph_cache = json.load(f)
        else:
            _ph_cache = jget(f'{PH_API}/assets?type=models')
            os.makedirs(OUT, exist_ok=True)
            with open(cache + '.tmp', 'w') as f:
                json.dump(_ph_cache, f)
            os.replace(cache + '.tmp', cache)
    return _ph_cache


def ph_search(q, n):
    qw = words(q) or [q.lower()]
    rows = []
    for pid, d in ph_assets().items():
        name = d.get('name', '').lower()
        idw = pid.lower().split('_')
        tags = [t.lower() for t in d.get('tags', [])]
        cats = [c.lower() for c in d.get('categories', [])]
        score = 0
        for w in qw:
            if w in idw or re.search(rf'\b{re.escape(w)}s?\b', name):
                score += 10
            elif any(w == t or t.startswith(w + ' ') or t.endswith(' ' + w) for t in tags):
                score += 5
            elif w in cats:
                score += 2
            elif any(w in t for t in tags) or w in name:
                score += 1
            else:
                score = -999
        if score > 0:
            rows.append((score, d.get('download_count', 0), pid, d))
    rows.sort(key=lambda r: (-r[0], -r[1]))
    if len(rows) > n:
        print(f'polyhaven: {len(rows)} matches for "{q}", showing the {n} most downloaded (-n to see more, or add a word)',
              file=sys.stderr)
    out = []
    for score, _, pid, d in rows[:n]:
        dims = d.get('dimensions') or []
        size = 'x'.join(f'{v / 1000:.2f}' for v in dims) + ' m' if dims else ''
        out.append({'source': 'polyhaven', 'id': pid, 'title': d.get('name', pid), 'license': 'CC0',
                    'tris': d.get('polycount'), 'preview': f'https://polyhaven.com/a/{pid}',
                    'note': size + ('  (tag match only)' if score < 10 else '')})
    return out


def ph_get(pid, tmp, a):
    meta = ph_assets().get(pid)
    if meta is None:
        raise RuntimeError(f'polyhaven: no model "{pid}" (try: fetch_real.py search <word> --source polyhaven)')
    files = jget(f'{PH_API}/files/{urllib.parse.quote(pid)}')
    gl = files.get('gltf', {})
    res = a.tex if a.tex in gl else next((r for r in ('1k', '2k', '4k') if r in gl), None)
    if not res:
        raise RuntimeError(f'polyhaven: {pid} has no glTF download')
    g = gl[res]['gltf']
    total = g.get('size', 0) + sum(v.get('size', 0) for v in g.get('include', {}).values())
    if total > MAX_DOWNLOAD:
        raise RuntimeError(f'polyhaven: {pid} at {res} is {mb(total)}, over the {mb(MAX_DOWNLOAD)} cap')
    print(f'  polyhaven {pid}: glTF {res}, {len(g.get("include", {})) + 1} files, {mb(total)}')
    main = os.path.join(tmp, os.path.basename(urllib.parse.urlparse(g['url']).path))
    download(g['url'], main)
    for rel, f in g.get('include', {}).items():
        dest = os.path.normpath(os.path.join(tmp, rel))
        if not dest.startswith(os.path.abspath(tmp)):
            raise RuntimeError(f'polyhaven: refusing odd include path {rel}')
        download(f['url'], dest)
    authors = ', '.join(meta.get('authors', {}).keys()) or 'Poly Haven'
    url = f'https://polyhaven.com/a/{pid}'
    return {'model': main, 'loose': [], 'title': meta.get('name', pid), 'page': url,
            'extra_words': meta.get('tags', []) + [c for c in meta.get('categories', []) if ':' not in c],
            'license': f'CC0-1.0 (Poly Haven, by {authors}, {url})', 'ccby': False,
            'thumb': f'https://cdn.polyhaven.com/asset_img/thumbs/{pid}.png?width=256&height=256'}


# ---------------------------------------------------------------- OpenGameArt
OGA = 'https://opengameart.org'
OGA_CC0_TID = 4   # licence filter value for CC0 on art-search-advanced
OGA_3D_TID = 10   # art type "3D Art"
MODEL_EXT = ('.glb', '.gltf', '.fbx', '.obj', '.blend')
TEX_EXT = ('.png', '.jpg', '.jpeg', '.tga', '.bmp', '.tif', '.tiff', '.webp', '.exr')


def oga_search(q, n):
    """Best-effort HTML parse of art-search-advanced (3D art, CC0 filter). The page's own licence is re-checked on get."""
    url = (f'{OGA}/art-search-advanced?keys={urllib.parse.quote(q)}&field_art_type_tid%5B%5D={OGA_3D_TID}'
           f'&field_art_licenses_tid%5B%5D={OGA_CC0_TID}&sort_by=count&sort_order=DESC')
    page = http(url).decode('utf8', 'replace')
    out, seen = [], set()
    for m in re.finditer(r'<span class="art-preview-title"><a href="/content/([A-Za-z0-9_-]+)">([^<]*)</a></span>'
                         r'(.{0,600}?)<img src=\'([^\']+)\'', page, re.S):
        slug = m.group(1)
        if slug in seen:
            continue
        seen.add(slug)
        out.append({'source': 'oga', 'id': slug, 'title': html.unescape(m.group(2)), 'license': 'CC0 (filter)',
                    'tris': None, 'preview': f'{OGA}/content/{slug}', 'note': 'licence re-checked on get; often a pack'})
        if len(out) >= n:
            break
    return out


def oga_page(slug):
    page = http(f'{OGA}/content/{urllib.parse.quote(slug)}').decode('utf8', 'replace')

    def field(name):
        m = re.search(rf'<div class="field field-name-{name}[^"]*">(.*?)</div></div></div>', page, re.S)
        return m.group(1) if m else ''
    title = re.search(r'<title>(.*?) \| OpenGameArt', page, re.S)
    lic_html = field('field-art-licenses')
    lics = [html.unescape(x).strip() for x in re.findall(r"<div class='license-name'>([^<]*)</div>", lic_html)]
    author = re.findall(r"<span class='username'><a href=\"/users/[^\"]*\">([^<]*)</a>", field('author-submitter'))
    tags = re.findall(r'field_art_tags_tid=[^"]*"[^>]*>([^<]*)</a>', field('field-art-tags'))
    files_html = page[page.find('field-name-field-art-files'):]
    files_html = files_html[:files_html.find('</div></div></div>') + 1] if 'field-name-field-art-files' in page else ''
    files = []
    for m in re.finditer(r'<a href="(https?://opengameart\.org/sites/default/files/[^"]+)" type="[^";]*(?:; length=(\d+))?',
                         files_html):
        files.append((html.unescape(m.group(1)), int(m.group(2) or 0)))
    return {'title': html.unescape(title.group(1)).strip() if title else slug, 'licenses': lics,
            'author': ', '.join(html.unescape(x) for x in author) or 'unknown', 'tags': tags, 'files': files}


def oga_get(slug, tmp, a):
    p = oga_page(slug)
    if 'CC0' not in p['licenses']:
        raise RuntimeError(f'oga: {slug} is licensed {p["licenses"] or "?"}, not CC0, skipped')
    if not p['files']:
        raise RuntimeError(f'oga: {slug} lists no files')
    keep = [(u, n) for u, n in p['files'] if u.lower().endswith(MODEL_EXT + TEX_EXT + ('.zip', '.mtl'))]
    total = sum(n for _, n in keep)
    if total > MAX_DOWNLOAD:
        raise RuntimeError(f'oga: {slug} files total {mb(total)}, over the {mb(MAX_DOWNLOAD)} cap')
    print(f'  oga {slug}: {len(keep)} files, {mb(total)} (licence {"/".join(p["licenses"])})')
    for u, _ in keep:
        name = urllib.parse.unquote(os.path.basename(urllib.parse.urlparse(u).path))
        dest = os.path.join(tmp, name)
        download(u, dest)
        if name.lower().endswith('.zip'):
            with zipfile.ZipFile(dest) as z:
                root = os.path.abspath(os.path.join(tmp, os.path.splitext(name)[0]))
                for info in z.infolist():
                    target = os.path.abspath(os.path.join(root, info.filename))
                    if not target.startswith(root + os.sep) and target != root:
                        raise RuntimeError(f'oga: unsafe path in zip: {info.filename}')
                z.extractall(root)
            os.remove(dest)
    model, loose = pick_model(tmp)
    url = f'{OGA}/content/{slug}'
    lic_note = '' if p['licenses'] == ['CC0'] else f'; page also offers {", ".join(x for x in p["licenses"] if x != "CC0")}'
    return {'model': model, 'loose': loose, 'title': p['title'], 'page': url, 'extra_words': p['tags'],
            'license': f'CC0-1.0 ({p["author"]}, {url.replace("https://", "")}{lic_note})', 'ccby': False, 'thumb': None}


def pick_model(tmp):
    """Best model file under tmp (glb > gltf > fbx > obj > blend, then largest) + the loose textures beside it."""
    models, texs = [], []
    for root, _, files in os.walk(tmp):
        if '__MACOSX' in root:
            continue
        for f in files:
            fl = f.lower()
            path = os.path.join(root, f)
            if fl.endswith(MODEL_EXT):
                models.append(path)
            elif fl.endswith(TEX_EXT):
                texs.append(path)
    if not models:
        raise RuntimeError('no model file (.glb/.gltf/.fbx/.obj/.blend) in the download')
    rank = {e: i for i, e in enumerate(MODEL_EXT)}
    models.sort(key=lambda m: (rank[os.path.splitext(m)[1].lower()], -os.path.getsize(m)))
    if len(models) > 1:
        print(f'  {len(models)} model files, using {os.path.relpath(models[0], tmp)}')
    return models[0], texs


# ---------------------------------------------------------------- Sketchfab
SF_API = 'https://api.sketchfab.com/v3'
SF_HINT = ('sketchfab: skipped (no SKETCHFAB_TOKEN). Add SKETCHFAB_TOKEN=<API token from sketchfab.com/settings/password> '
           'to ~/roblox-reel/.env to enable it.')


def sf_license_ok(slug, allow_ccby):
    return slug == 'cc0' or (allow_ccby and slug == 'by')


def sf_search(q, n, allow_ccby):
    tok = secret('SKETCHFAB_TOKEN')
    if not tok:
        print(SF_HINT, file=sys.stderr)
        return []
    out = []
    for lic in (['cc0', 'by'] if allow_ccby else ['cc0']):
        d = jget(f'{SF_API}/search?' + urllib.parse.urlencode(
            {'type': 'models', 'q': q, 'downloadable': 'true', 'license': lic, 'count': n}),
            {'Authorization': f'Token {tok}'})
        for r in d.get('results', []):
            out.append({'source': 'sketchfab', 'id': r['uid'], 'title': r.get('name', ''),
                        'license': 'CC0' if lic == 'cc0' else 'CC-BY 4.0 (credit needed)',
                        'tris': r.get('faceCount'), 'preview': r.get('viewerUrl', ''),
                        'note': 'by ' + (r.get('user') or {}).get('username', '?')})
    return out[:n] if not allow_ccby else out[:2 * n]


def sf_get(uid, tmp, a):
    tok = secret('SKETCHFAB_TOKEN')
    if not tok:
        raise SkipSource(SF_HINT)
    auth = {'Authorization': f'Token {tok}'}
    meta = jget(f'{SF_API}/models/{urllib.parse.quote(uid)}', auth)
    lic = (meta.get('license') or {})
    slug = lic.get('slug') or ''
    if not sf_license_ok(slug, a.allow_ccby):
        hint = ' (pass --allow-ccby to accept CC-BY and credit the author)' if slug == 'by' else ''
        raise RuntimeError(f'sketchfab: {uid} is licensed {lic.get("label") or slug or "?"}{hint}, skipped')
    d = jget(f'{SF_API}/models/{urllib.parse.quote(uid)}/download', auth)
    g = d.get('gltf') or {}
    if not g.get('url'):
        raise RuntimeError(f'sketchfab: {uid} has no glTF download')
    if g.get('size', 0) > MAX_DOWNLOAD:
        raise RuntimeError(f'sketchfab: {uid} glTF zip is {mb(g["size"])}, over the cap')
    print(f'  sketchfab {uid}: glTF zip {mb(g.get("size", 0))}')
    z = os.path.join(tmp, 'model.zip')
    download(g['url'], z)  # pre-signed URL: no auth header
    root = os.path.join(tmp, 'x')
    with zipfile.ZipFile(z) as zf:
        for info in zf.infolist():
            t = os.path.abspath(os.path.join(root, info.filename))
            if not t.startswith(os.path.abspath(root) + os.sep):
                raise RuntimeError(f'sketchfab: unsafe path in zip: {info.filename}')
        zf.extractall(root)
    os.remove(z)
    model, loose = pick_model(root)
    user = meta.get('user') or {}
    author = user.get('displayName') or user.get('username') or 'unknown'
    url = meta.get('viewerUrl') or f'https://sketchfab.com/3d-models/{uid}'
    title = meta.get('name', uid)
    if slug == 'by':
        license_s = f'CC-BY 4.0 ("{title}" by {author}, {url}) - credit required'
    else:
        license_s = f'CC0-1.0 ("{title}" by {author}, {url})'
    thumbs = sorted((meta.get('thumbnails') or {}).get('images', []), key=lambda i: abs(i.get('width', 0) - 256))
    return {'model': model, 'loose': [], 'title': title, 'page': url,
            'extra_words': [t.get('name', '') for t in meta.get('tags', [])], 'license': license_s,
            'ccby': slug == 'by', 'credit': f'"{title}" by {author} ({url}), CC BY 4.0',
            'thumb': thumbs[0]['url'] if thumbs else None}


class SkipSource(Exception):
    pass


def cleanup_args(a):
    x = ['--tex', a.tex, '--max-tris', str(a.max_tris)]
    if a.bake_ao:
        x.append('--bake-ao')
    if a.style:
        x += ['--style', a.style]
    if getattr(a, 'height', None):
        x += ['--height', str(a.height)]
    return x


def run_cleanup(src, out, a, report):
    """blender_cleanup.py on one GLB -> out. Returns its report dict (None on failure, with the reason printed)."""
    cmd = [BLENDER, '-b', '--factory-startup', '-P', CLEANUP, '--', src, '--out', out, '--report', report] + cleanup_args(a)
    r = subprocess.run(cmd, capture_output=True, text=True)
    for line in r.stdout.splitlines():
        if line.startswith(('CLEAN ', 'SKIP ', 'FAIL ')) or 'scaled x' in line or \
                ('WARNING' in line and 'More than one shader node tex image' not in line):
            print('  ' + line.strip())
    try:
        with open(report) as f:
            rep = json.load(f)[0]
    except (OSError, ValueError, IndexError):
        rep = {'error': '\n'.join((r.stdout + r.stderr).strip().splitlines()[-8:])}
    if r.returncode != 0 or 'error' in rep or 'skipped' in rep or not os.path.exists(out):
        print(f"  clean-up not applied ({rep.get('error') or rep.get('skipped') or 'exit ' + str(r.returncode)})")
        return None
    return rep


# ---------------------------------------------------------------- commands
def cmd_search(a):
    srcs = SOURCES if a.source == 'all' else (a.source,)
    rows = []
    for s in srcs:
        try:
            if s == 'polyhaven':
                rows += ph_search(a.query, a.n)
            elif s == 'oga':
                rows += oga_search(a.query, a.n)
            elif s == 'sketchfab':
                rows += sf_search(a.query, a.n, a.allow_ccby)
        except Exception as e:  # noqa: BLE001  one flaky source shouldn't hide the others
            print(f'{s}: search failed ({e})', file=sys.stderr)
    if not rows:
        print(f'no realistic candidates for "{a.query}" in {", ".join(srcs)}')
        return 0
    print(f"{'source:id':42} {'title':32} {'licence':12} {'tris':>7}  preview")
    for r in rows:
        tris = f"{r['tris']:,}" if r.get('tris') else '?'
        print(f"{(r['source'] + ':' + r['id'])[:42]:42} {r['title'][:32]:32} {r['license'][:12]:12} {tris:>7}  "
              f"{r['preview']}" + (f"  {r['note']}" if r.get('note') else ''))
    print('\nget one:  reelkit/tools/fetch_real.py get <source:id> [--tex 1k]   (only for style: realistic reels)')
    return 0


def cmd_get(a):
    cat = load_catalog()
    entries, fails = [], []
    for spec in a.ids:
        if ':' not in spec:
            fails.append(f'{spec}: expected <source>:<id> (sources: {", ".join(SOURCES)})')
            continue
        src, rid = spec.split(':', 1)
        if src not in SOURCES:
            fails.append(f'{spec}: unknown source {src}')
            continue
        safe = re.sub(r'[^A-Za-z0-9_.-]+', '_', rid)
        cid = f'real/{src}/{safe}'
        page_guess = {'polyhaven': f'polyhaven.com/a/{rid}', 'oga': f'opengameart.org/content/{rid}',
                      'sketchfab': f'sketchfab.com/3d-models/{rid}'}[src]
        have = existing_for(cat, cid, page_guess)
        if have:
            same = have['id'] == cid
            print(f'{spec}: already in catalog as {have["id"]}' + ('' if same else ' (older entry for the same page; '
                  'use that id, nothing downloaded)') + f' -> assets/{have["file"]}')
            continue
        tmp = tempfile.mkdtemp(prefix='fetch_real_')
        try:
            info = {'polyhaven': ph_get, 'oga': oga_get, 'sketchfab': sf_get}[src](rid, tmp, a)
            # the page URL from the source can differ from the guess (sketchfab slugs): check again
            have = existing_for(cat, cid, info['page'])
            if have:
                print(f'{spec}: already in catalog as {have["id"]} -> assets/{have["file"]}')
                continue
            outdir = os.path.join(OUT, src, safe)
            dest = os.path.join(outdir, f'{safe}.glb')
            rep_path = os.path.join(tmp, 'report.json')
            cmd = [BLENDER, '-b', '--factory-startup', '-P', NORMALIZE, '--', info['model'], dest + '.tmp.glb',
                   '--tex', str({'1k': 1024, '2k': 2048}[a.tex]), '--max-tris', str(a.max_tris),
                   '--search-dir', tmp, '--work', os.path.join(tmp, '.tex_tmp'), '--report', rep_path]
            if info['loose']:
                cmd += ['--loose'] + info['loose']
            r = subprocess.run(cmd, capture_output=True, text=True)
            if r.returncode != 0 or not os.path.exists(rep_path):
                if os.path.exists(dest + '.tmp.glb'):
                    os.remove(dest + '.tmp.glb')
                tail = '\n'.join((r.stdout + r.stderr).strip().splitlines()[-12:])
                raise RuntimeError(f'Blender normalise failed:\n{tail}')
            for line in r.stdout.splitlines():
                if ('WARNING' in line and 'More than one shader node tex image' not in line) or 'decimated' in line \
                        or 'loose textures' in line:
                    print('  ' + line.strip())
            with open(dest + '.tmp.glb', 'rb') as f:
                if f.read(4) != b'glTF':
                    raise RuntimeError('normalised file is not a GLB')
            with open(rep_path) as f:
                rep = json.load(f)
            if a.clean:  # tidy the normalised GLB before it is catalogued (falls back to it if the clean-up fails)
                cleaned = os.path.join(tmp, f'{safe}.glb')
                crep = run_cleanup(dest + '.tmp.glb', cleaned, a, os.path.join(tmp, 'clean.json'))
                if crep:
                    os.replace(cleaned, dest + '.tmp.glb')
                    rep.update(tris=crep['tris'], bytes=crep['bytes'])
                    rep['textures'] = crep['textures']
            os.replace(dest + '.tmp.glb', dest)
            bbox, mn = bbox_of(dest)
            tags = ['realistic', 'pbr', src]
            for w in words(info['title'], rid.replace('_', ' ') if src != 'sketchfab' else '', *info['extra_words']):
                if w not in tags:
                    tags.append(w)
            if info.get('ccby'):
                tags.append('ccby')
            if a.clean and a.style == 'toy':
                tags.append('toy')
            entry = {'id': cid, 'file': f'real/{src}/{safe}/{safe}.glb', 'tags': tags, 'bbox': bbox, 'min': mn,
                     'license': info['license'], 'keepMaterials': True}
            entries.append(entry)
            cat.append(entry)  # so a duplicate later in the same command is caught
            thumb = info.get('thumb')
            if thumb:
                try:
                    tp = os.path.join(ASSETS, 'thumbs', 'real', src, safe + ('.jpg' if 'sketchfab' in thumb else '.png'))
                    if not os.path.exists(tp):
                        os.makedirs(os.path.dirname(tp), exist_ok=True)
                        with open(tp, 'wb') as f:
                            f.write(http(thumb))
                except Exception as e:  # noqa: BLE001
                    print(f'  thumbnail failed ({e})', file=sys.stderr)
            warn = f'  WARNING: GLB over {mb(WARN_GLB)}, try --tex 1k / lower --max-tris' if rep['bytes'] > WARN_GLB else ''
            print(f"{spec}: {info['title']} -> assets/{entry['file']}  {mb(rep['bytes'])}, {rep['tris']:,} tris"
                  + (f" (from {rep['tris_in']:,})" if rep['tris_in'] != rep['tris'] else '')
                  + f", {len(rep['textures'])} textures @ {a.tex}, bbox {bbox} m{warn}")
            if info.get('ccby'):
                print(f"  CREDIT (put in the caption): {info['credit']}")
        except SkipSource as e:
            print(str(e))
        except Exception as e:  # noqa: BLE001
            fails.append(f'{spec}: {e}')
        finally:
            if a.keep_tmp:
                print(f'  temp kept: {tmp}')
            else:
                shutil.rmtree(tmp, ignore_errors=True)
    if entries:
        added, skipped = add_entries(entries)
        print(f'catalog: +{len(added)} added' + (f', {len(skipped)} already present (left unchanged)' if skipped else ''))
    for f in fails:
        print('FAILED', f, file=sys.stderr)
    return 1 if fails else 0


def cmd_clean(a):
    """Clean already-downloaded GLBs (paths or catalog ids) into <name>.clean.glb beside them; catalog untouched."""
    byid = {e['id']: e for e in load_catalog()}
    fails = 0
    for t in a.targets:
        path = os.path.join(ASSETS, byid[t]['file']) if t in byid else os.path.abspath(t)
        if not os.path.isfile(path):
            print(f'{t}: no such file or catalog id', file=sys.stderr)
            fails += 1
            continue
        out = re.sub(r'(\.clean)?\.(glb|gltf)$', '', path, flags=re.I) + '.clean.glb'
        tmp = tempfile.mkdtemp(prefix='clean_')
        try:
            if not run_cleanup(path, out, a, os.path.join(tmp, 'r.json')):
                fails += 1
            else:
                print(f'{t}: -> {os.path.relpath(out, ROOT)} (original kept; point the catalog / scene at it if it looks right)')
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    return 1 if fails else 0


def cmd_credits(a):
    d = a.reel_dir if os.path.isabs(a.reel_dir) else os.path.join(ROOT, a.reel_dir)
    if not os.path.isdir(d) and os.path.isdir(os.path.join(ROOT, 'reels', a.reel_dir)):
        d = os.path.join(ROOT, 'reels', a.reel_dir)
    files = [os.path.join(d, f) for f in os.listdir(d) if f.endswith(('.html', '.js'))] if os.path.isdir(d) else []
    if not files:
        print(f'credits: no scene.html / .js in {d}', file=sys.stderr)
        return 1
    text = ''.join(open(f, encoding='utf8', errors='replace').read() for f in files)
    byid = {e['id']: e for e in load_catalog()}
    used = []
    for m in re.finditer(r"""['"`]((?:real/[a-z]+/[A-Za-z0-9_.-]+)|[a-z0-9]+/[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)?)['"`]""", text):
        i = m.group(1)
        e = byid.get(i)
        if not e and i.startswith('real/') and i not in used:
            print(f'{i}: WARNING not in catalog (fetch it, or the licence is unknown)')
            used.append(i)
            continue
        if e and (i.startswith('real/') or 'realistic' in e.get('tags', [])) and i not in used:
            used.append(i)
    if not used:
        print('no realistic assets used: no credits needed')
        return 0
    lines = []
    for i in used:
        if i not in byid:
            continue
        lic = byid[i]['license']
        if lic.startswith('CC-BY') or 'ccby' in byid[i].get('tags', []):
            m = re.match(r'CC-BY 4\.0 \((.*)\)', lic)
            lines.append(f'{m.group(1) if m else lic}, CC BY 4.0')
            print(f'{i}: CC-BY -> credit')
        else:
            print(f'{i}: {lic.split(" ")[0]} (no credit needed)')
    if lines:
        print('\nCaption credits:\n' + '\n'.join('3D: ' + re.sub(r' - credit required', '', l) for l in lines))
    else:
        print('\nall CC0: no caption credit needed')
    return 0


def cmd_smithsonian(a):
    print('Smithsonian Open Access 3D (CC0) is not implemented yet. It needs a free api.data.gov key: add SI_API_KEY=<key> '
          'to ~/roblox-reel/.env (sign up at https://api.data.gov/signup/), then implement search via '
          'https://api.si.edu/openaccess/api/v1.0/search?q=<q>&api_key=<key> filtered to 3D media with usage CC0.')
    return 0


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('search')
    s.add_argument('query')
    s.add_argument('-n', type=int, default=10)
    s.add_argument('--source', choices=SOURCES + ('all',), default='all')
    s.add_argument('--allow-ccby', action='store_true', help='sketchfab: also list CC-BY 4.0 models (credit needed)')
    g = sub.add_parser('get')
    g.add_argument('ids', nargs='+', help='<source>:<id>, e.g. polyhaven:food_apple_01 oga:pumpkin-0 sketchfab:<uid>')
    g.add_argument('--tex', choices=['1k', '2k'], default='1k')
    g.add_argument('--max-tris', type=int, default=60000)
    g.add_argument('--allow-ccby', action='store_true', help='sketchfab: accept CC-BY 4.0 (credit line goes in the caption)')
    g.add_argument('--keep-tmp', action='store_true')
    g.add_argument('--clean', action='store_true', help='run reelkit/tools/blender_cleanup.py before cataloguing')
    g.add_argument('--bake-ao', action='store_true', help='with --clean: bake an ambient-occlusion map')
    g.add_argument('--style', choices=['toy'], help='with --clean: matte soft colours (roughness .7, no metal)')
    k = sub.add_parser('clean', help='clean already-downloaded GLBs into <name>.clean.glb (original kept)')
    k.add_argument('targets', nargs='+', help='GLB/glTF paths or catalog ids')
    k.add_argument('--tex', choices=['1k', '2k'], default='1k')
    k.add_argument('--max-tris', type=int, default=60000)
    k.add_argument('--height', type=float, help='force the height in metres')
    k.add_argument('--bake-ao', action='store_true')
    k.add_argument('--style', choices=['toy'])
    c = sub.add_parser('credits')
    c.add_argument('reel_dir')
    sub.add_parser('smithsonian')
    a = p.parse_args()
    if a.cmd == 'get' and (a.bake_ao or a.style):
        a.clean = True  # --bake-ao / --style only make sense with the clean-up pass
    sys.exit({'search': cmd_search, 'get': cmd_get, 'clean': cmd_clean, 'credits': cmd_credits, 'smithsonian': cmd_smithsonian}[a.cmd](a) or 0)


if __name__ == '__main__':
    main()
