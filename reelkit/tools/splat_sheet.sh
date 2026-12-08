#!/usr/bin/env bash
# Stills at given times -> one contact sheet (360 px wide tiles, 3 per row). Run under the Chrome lock.
# Usage: reelkit/tools/splat_sheet.sh <scene.html> <out.png> t1 t2 ...
set -euo pipefail; cd "$(dirname "$0")/../.."
SCENE="$1"; OUT="$2"; shift 2; DIR=$(mktemp -d)
OUTDIR="$DIR" node reelkit/stills.js "$SCENE" "$@"
python3 reelkit/tools/sheet.py "$OUT" --width 360 --cols 3 $(for t in "$@"; do printf "%s " "$DIR/t$t.png"; done) && echo "wrote $OUT"
