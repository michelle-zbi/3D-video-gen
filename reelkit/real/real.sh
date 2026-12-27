#!/usr/bin/env bash
# Realistic render of a reel (see reelkit/real/README.md).
# Usage: reelkit/real/real.sh <name[?query]> [--at t1,t2 | --start s --end s | --fps n]
#   SAMPLES=64 SCALE=100 DEVICE=auto   BLENDER_PY=<python that has bpy>   (default .venv-blender/bin/python)
set -euo pipefail
cd "$(dirname "$0")/../.."
NAME="${1:?usage: real.sh <name[?query]> [--at t1,t2]}"; shift
BASE="${NAME%%\?*}"; Q=""; [[ "$NAME" == *\?* ]] && Q="?${NAME#*\?}"
TAG="${BASE}_real${Q//[^a-z0-9]/}"
PY="${BLENDER_PY:-.venv-blender/bin/python}"
[ -x "$PY" ] || { echo "no Blender python at $PY; set it up as in reelkit/real/README.md"; exit 1; }
OUT="${OUTDIR:-renders}"; JOB="$OUT/$TAG.job"
mkdir -p "$OUT"
ARGS="$NAME $* ${SAMPLES:-64} ${SCALE:-100}"
if [ "$(cat "$JOB/args" 2>/dev/null || true)" != "$ARGS" ]; then   # same request again = continue it
  reelkit/lock.sh node reelkit/real/export.mjs "reels/$BASE/scene.html$Q" "$JOB" "$@"
  echo "$ARGS" > "$JOB/args"
fi
"$PY" reelkit/real/render.py "$JOB" "$JOB/rendered" --samples "${SAMPLES:-64}" --scale "${SCALE:-100}" --device "${DEVICE:-auto}"
if [[ " $* " == *" --at "* ]]; then "$PY" reelkit/real/finish.py "$JOB" "$JOB/rendered" "$OUT/$TAG" --stills
else "$PY" reelkit/real/finish.py "$JOB" "$JOB/rendered" "$OUT/$TAG.mp4"; fi
