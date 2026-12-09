#!/usr/bin/env bash
# Pre-send QA for a finished reel (see reelkit/check.py for the checks).
# Usage: reelkit/check.sh <video.mp4> <story_dir> [--out <dir>]
set -euo pipefail
D="$(dirname "$0")"; PY="$D/../.venv/bin/python"; [ -x "$PY" ] || PY=python3   # numpy lives in the repo venv
exec "$PY" "$D/check.py" "$@"
