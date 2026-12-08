#!/usr/bin/env bash
# One set/prop factory from 4 automatic cameras (front, 3/4, top, eye-level with a scale character), tiled 2x2.
# Usage: reelkit/set_preview.sh <set> [out.png] [key=value ...]
#   reelkit/set_preview.sh bedroom                                  -> reelkit/sets/previews/bedroom.png
#   reelkit/set_preview.sh bedroom /tmp/b.png call=night look=night
#   reelkit/set_preview.sh /reelkit/props/huss_props.js fn=makeHussCar 'opts={"color":16711680}'
# key=value pairs go to reelkit/sets/preview.html (set, fn, opts, call, look, mood, ground, ref). Read the PNG to check it.
# Interactive version (orbit, copy camera): node reelkit/serve.mjs, then /reelkit/player.html?set=<set>&...
set -euo pipefail
cd "$(dirname "$0")/.."
SET="${1:?usage: set_preview.sh <set> [out.png] [key=value ...]}"; shift
NAME=$(basename "$SET" .js)
OUT="reelkit/sets/previews/$NAME.png"; if [ $# -gt 0 ] && [[ "$1" != *=* ]]; then OUT="$1"; shift; fi
Q=$(python3 -c "import sys,urllib.parse;print(urllib.parse.urlencode([('set',sys.argv[1])]+[a.split('=',1) for a in sys.argv[2:]]))" "$SET" "$@")
DIR=$(mktemp -d); mkdir -p "$(dirname "$OUT")"
source reelkit/lock.sh; lock_acquire; trap 'lock_release; rm -r "$DIR"' EXIT; trap 'exit 130' INT TERM
OUTDIR="$DIR" node reelkit/stills.js "reelkit/sets/preview.html?$Q" 0.5 1.5 2.5 3.5
python3 reelkit/tools/sheet.py "$OUT" --width 540 --cols 2 "$DIR/t0.5.png" "$DIR/t1.5.png" "$DIR/t2.5.png" "$DIR/t3.5.png"
echo "wrote $OUT  (front | 3/4 / top | eye level)"
