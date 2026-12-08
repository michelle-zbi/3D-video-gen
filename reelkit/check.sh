#!/usr/bin/env bash
# Pre-send QA for a finished reel (see reelkit/check.py for the checks).
# Usage: reelkit/check.sh <video.mp4> <story_dir> [--out <dir>]
set -euo pipefail
exec python3 "$(dirname "$0")/check.py" "$@"
