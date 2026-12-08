#!/usr/bin/env bash
# Renders one still per shot of reels/tree_test/scene.html and tiles them (4 x 2, day row / night row) into compare.png.
# Takes the Chrome lock itself. Usage: reels/tree_test/compare.sh [scene-query]
set -euo pipefail
cd "$(dirname "$0")/../.."
D=reels/tree_test/frames; mkdir -p "$D"
until mkdir .chrome_lock 2>/dev/null; do sleep 5; done
trap 'rmdir .chrome_lock' EXIT
OUTDIR="$D" node reelkit/stills.js "reels/tree_test/scene.html${1:+?$1}" 1 3 5 7 9 11 13 15
ffmpeg -loglevel error -y $(for t in 1 3 5 7 9 11 13 15; do echo -i $D/t$t.png; done) -filter_complex \
 "$(for i in 0 1 2 3 4 5 6 7; do printf '[%d]scale=540:-1[s%d];' $i $i; done)[s0][s1][s2][s3][s4][s5][s6][s7]xstack=inputs=8:layout=0_0|540_0|1080_0|1620_0|0_960|540_960|1080_960|1620_960" \
 reels/tree_test/compare.png
echo wrote reels/tree_test/compare.png
