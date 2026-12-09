#!/usr/bin/env bash
# Download the third-party assets the scenes need into assets/ (gitignored; the loader code and catalog are tracked):
#   1-2) animation clips for reelkit/chars/mocap.js -> assets/anim/
#   3)   the CC0 model + texture + HDRI pack (Kenney, Quaternius, KayKit, OpenGameArt, Poly Haven; ~370 MB download,
#        ~570 MB unpacked) from this repo's GitHub release, built by reelkit/tools/pack_assets.py
# Sounds are separate: reelkit/tools/fetch_sfx.sh. Everything here is CC0 1.0; see reelkit/docs/THIRD_PARTY.md and
# assets/LICENSES.md. Safe to re-run (skips files that already exist; FORCE=1 re-fetches).
#   reelkit/tools/fetch_assets.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT=assets/anim; mkdir -p "$OUT/ual" "$OUT/robot"
TMP=$(mktemp -d)
have() { [[ -s "$1" && -z "${FORCE:-}" ]]; }

# 1) Quaternius "Universal Animation Library" [Standard] (CC0), itch.io free download (no login; pay-what-you-want = $0)
if ! have "$OUT/ual/UAL1_Standard.glb"; then
  PAGE=https://quaternius.itch.io/universal-animation-library; CJ="$TMP/cj"
  csrf() { grep -o 'name="csrf_token" value="[^"]*"' "$1" | head -1 | sed 's/.*value="//;s/"$//'; }
  curl -fsSL -c "$CJ" -b "$CJ" "$PAGE" -o "$TMP/p.html"
  DL=$(curl -fsS -c "$CJ" -b "$CJ" -X POST --data-urlencode "csrf_token=$(csrf "$TMP/p.html")" "$PAGE/download_url" | python3 -c 'import json,sys;print(json.load(sys.stdin)["url"])')
  curl -fsSL -c "$CJ" -b "$CJ" "$DL" -o "$TMP/d.html"
  UP=$(python3 - "$TMP/d.html" <<'PY'
import re,sys;s=open(sys.argv[1],encoding='utf8').read()
# the free upload is the one named "...[Standard].zip"
for m in re.finditer(r'data-upload_id="(\d+)"',s):
    if '[Standard].zip' in s[m.end():m.end()+600]: print(m.group(1)); break
PY
)
  [[ -n "$UP" ]] || { echo "UAL: could not find the [Standard] upload on $PAGE"; exit 1; }
  FILE=$(curl -fsS -c "$CJ" -b "$CJ" -X POST --data-urlencode "csrf_token=$(csrf "$TMP/d.html")" "$PAGE/file/$UP?source=game_download&as_props=1" | python3 -c 'import json,sys;print(json.load(sys.stdin)["url"])')
  curl -fsSL "$FILE" -o "$TMP/ual.zip"
  python3 - "$TMP/ual.zip" "$OUT/ual" <<'PY'
import zipfile,sys,os;z=zipfile.ZipFile(sys.argv[1])
for n in z.namelist():
    b=os.path.basename(n)
    if n.endswith('Unreal-Godot/UAL1_Standard.glb') or b in ('License.txt','README.txt'): open(os.path.join(sys.argv[2],b),'wb').write(z.read(n))
PY
  echo "UAL -> $OUT/ual"
fi

# 2) RobotExpressive by Tomás Laulhé (Quaternius), CC0, shipped in the three.js repo examples (wave / yes / no / thumbs-up clips)
if ! have "$OUT/robot/RobotExpressive.glb"; then
  R=https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/models/gltf/RobotExpressive
  curl -fsSL "$R/RobotExpressive.glb" -o "$OUT/robot/RobotExpressive.glb"
  curl -fsSL "$R/README.md" -o "$OUT/robot/README.md"
  echo "RobotExpressive -> $OUT/robot"
fi
# 3) CC0 model/texture pack (release asset; kenney.nl blocks scripted downloads, so we mirror the CC0 packs)
PACK_URL="${PACK_URL:-https://github.com/michelle-zbi/3D-video-gen/releases/download/assets-v1/assets-cc0.tar.gz}"
if [[ -d assets/kenney && -d assets/textures/brick && -z "${FORCE:-}" ]]; then echo "model pack: already there"
else
  echo "model pack: downloading ~370 MB from $PACK_URL"
  curl -fL --progress-bar "$PACK_URL" -o "$TMP/pack.tgz"
  tar -xzf "$TMP/pack.tgz"   # unpacks into assets/
  echo "model pack -> assets/ ($(du -sh assets | cut -f1))"
fi
rm -r "$TMP"
ls -la "$OUT"/*/
