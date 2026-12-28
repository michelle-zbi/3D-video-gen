#!/usr/bin/env bash
# Re-download the CC0 sound packs (Kenney audio packs + picked OpenGameArt CC0 entries) and rebuild assets/sfx/
# (wavs + catalog.json + README.md + preview.html). Archives go to a temp dir that is deleted afterwards.
# Licences: assets/LICENSES.md (SFX section) and reelkit/docs/THIRD_PARTY.md. Needs ffmpeg + python3 with numpy.
#   reelkit/tools/fetch_sfx.sh              # full rebuild (~90 MB download)
#   KEEP_SRC=1 reelkit/tools/fetch_sfx.sh   # keep the downloaded/extracted packs (path printed at the end)
set -euo pipefail
cd "$(dirname "$0")/../.."
command -v ffmpeg >/dev/null || { echo "ffmpeg not found"; exit 1; }
PY=python3; [[ -x .venv/bin/python ]] && .venv/bin/python -c 'import numpy' 2>/dev/null && PY=.venv/bin/python
SRC=$(mktemp -d "${TMPDIR:-/tmp}/reel_sfx.XXXXXX")   # GNU mktemp needs the X template
"$PY" reelkit/tools/sfx_build.py fetch "$SRC"
"$PY" reelkit/tools/sfx_build.py build "$SRC"
if [[ -n "${KEEP_SRC:-}" ]]; then echo "sources kept in $SRC"; else rm -r "$SRC"; fi
du -sh assets/sfx
