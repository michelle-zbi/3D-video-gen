#!/usr/bin/env bash
# Cold-watch critic: a first-time viewer's account of a rendered reel -> <story>/critic/critic.md (see reelkit/critic/critic.py).
# Usage: reelkit/critic.sh <video.mp4> <story_dir> [--shots a,b] [--from s --to s] [--fps 1] [--model m] [--no-agent | --report]      or: reelkit/critic.sh <name>  (renders/<name>.mp4 + reels/<name>)
set -euo pipefail
D="$(dirname "$0")"; PY="$D/../.venv/bin/python"; [ -x "$PY" ] || PY=python3   # numpy + Pillow live in the repo venv
if [ $# -ge 1 ] && [[ "$1" != *.mp4 ]]; then N="$1"; shift; set -- "${OUTDIR:-$D/../renders}/$N.mp4" "$D/../reels/$N" "$@"; fi
exec "$PY" "$D/critic/critic.py" "$@"
