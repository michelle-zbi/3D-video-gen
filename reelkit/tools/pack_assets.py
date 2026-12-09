"""Pack the CC0 part of assets/ into one tarball for a GitHub release (maintainers only; users run fetch_assets.sh).

    python3 reelkit/tools/pack_assets.py [out.tar.gz]      (default renders/assets-cc0.tar.gz)

Includes every catalog model whose licence starts with CC0 (plus the external .bin/texture files a .gltf/.glb references),
assets/textures/ and assets/hdri/ (Poly Haven, CC0). Leaves out anything that may not be redistributed or needs
credit: Polyfork, Poly Pizza (CC-BY), TurboSquid, CC-BY "real" props, splats, thumbnails, sfx (fetch_sfx.sh rebuilds it).
"""
import json, os, struct, sys, tarfile
from urllib.parse import unquote

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
A = os.environ.get('ASSETS_DIR') or os.path.join(ROOT, 'assets')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'renders', 'assets-cc0.tar.gz')
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)

def gltf_json(path):
    """The glTF JSON of a .gltf, or the JSON chunk of a .glb (Kenney .glb files point at an external Textures/colormap.png)."""
    if path.endswith('.gltf'):
        return json.load(open(path))
    with open(path, 'rb') as fh:
        head = fh.read(20)
        if len(head) < 20 or head[:4] != b'glTF':
            return None
        n, kind = struct.unpack('<II', head[12:20])
        return json.loads(fh.read(n)) if kind == 0x4E4F534A else None


files = set()
for e in json.load(open(os.path.join(A, 'catalog.json'))):
    if not e.get('license', '').startswith('CC0'):
        continue
    f = e['file']; files.add(f)
    g = gltf_json(os.path.join(A, f))
    if g:
        for item in g.get('buffers', []) + g.get('images', []):
            u = item.get('uri', '')
            if u and not u.startswith('data:'):
                files.add(os.path.normpath(os.path.join(os.path.dirname(f), unquote(u))))
for d in ('textures', 'hdri'):
    for dp, _, fs in os.walk(os.path.join(A, d)):
        files.update(os.path.relpath(os.path.join(dp, x), A) for x in fs if not x.startswith('.'))

missing = [f for f in files if not os.path.exists(os.path.join(A, f))]
if missing:
    sys.exit(f'{len(missing)} files missing, e.g. {missing[:5]}')
size = 0
with tarfile.open(out, 'w:gz') as t:
    for f in sorted(files):
        t.add(os.path.join(A, f), arcname=os.path.join('assets', f)); size += os.path.getsize(os.path.join(A, f))
print(f'{len(files)} files, {size / 1e6:.0f} MB raw -> {out} ({os.path.getsize(out) / 1e6:.0f} MB)')
