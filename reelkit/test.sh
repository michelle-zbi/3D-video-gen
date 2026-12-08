#!/usr/bin/env bash
# Regression snapshot for refactors: renders stills of every reel and every set/prop module, and fingerprints the audio
# builders, so a cleanup can prove nothing visible or audible changed.
#   reelkit/test.sh snapshot <dir>         write <dir>/reels/<name>/t*.png, <dir>/sets/<set>.png, <dir>/audio.txt, <dir>/md5.txt
#   reelkit/test.sh compare <dirA> <dirB>  list every file that differs (exit 1 if any); PSNR for differing PNGs
# Typical: snapshot before a change, snapshot after, compare. Runs under reelkit/lock.sh (one Chrome job at a time).
#   ONLY="foodcoma bedroom"  limit to these reels/sets    SKIP_AUDIO=1  skip the audio fingerprints
# Audio: reels that have voice.py/sounds.py are rebuilt with VOICE_OFFLINE=1 SFX_OFFLINE=1 (cached clips only, never the
# API) and the md5 of voice.wav, timing.json and audio/sfx.wav is recorded.
set -euo pipefail
cd "$(dirname "$0")/.."
# Old reels that call Math.random() unseeded: two renders of the same code differ (measured 2026-11-26: chud 17.6 dB,
# film 23.8, ipo 30.5, comp 54.4), so compare skips them. Seed them (createReel does) to bring them back under test.
NONDET="${NONDET-chud film ipo comp}"
cmd="${1:-}"; want() { [ -z "${ONLY:-}" ] || [[ " $ONLY " == *" $1 "* ]]; }

snapshot() {
  local D; D="$(mkdir -p "$1" && cd "$1" && pwd)"; mkdir -p "$D/reels" "$D/sets"
  source reelkit/lock.sh; lock_acquire; trap lock_release EXIT
  for f in reels/*/scene.html; do
    n=$(basename "$(dirname "$f")"); want "$n" || continue
    [ -f "reels/$n/timing.json" ] || continue
    ts=$(python3 -c "import json;t=json.load(open('reels/$n/timing.json'))['total'];print(1.0, round(t/2,2), round(max(1.5,t-1.5),2))")
    OUTDIR="$D/reels/$n" node reelkit/stills.js "$f" $ts >/dev/null 2>"$D/reels/$n.err" || echo "FAIL reel $n (see $D/reels/$n.err)"
  done
  lock_release
  # sets + prop modules: every module under sets/ and props/ (and their moved locations) with a make* export
  for m in $(ls reelkit/sets/*.js reelkit/props/*.js 2>/dev/null); do
    n=$(basename "$m" .js); want "$n" || continue
    grep -q "^export \(async \)\?function make" "$m" || continue
    case "$n" in splat) continue;; esac                           # needs a splat url
    reelkit/set_preview.sh "/$m" "$D/sets/$n.png" >/dev/null 2>"$D/sets/$n.err" || echo "FAIL set $n (see $D/sets/$n.err)"
  done
  if [ -z "${SKIP_AUDIO:-}" ]; then : > "$D/audio.txt"
    for d in reels/*/; do n=$(basename "$d"); want "$n" || continue
      [ -f "$d/voice.py" ] && { VOICE_OFFLINE=1 python3 "$d/voice.py" >/dev/null 2>&1 && echo "$n voice $(md5 -q "$d/voice.wav" 2>/dev/null || md5sum "$d/voice.wav" | cut -d' ' -f1) timing $(md5 -q "$d/timing.json" 2>/dev/null || md5sum "$d/timing.json" | cut -d' ' -f1)" >> "$D/audio.txt" || echo "$n voice FAIL" >> "$D/audio.txt"; }
      [ -f "$d/sounds.py" ] && { SFX_OFFLINE=1 python3 "$d/sounds.py" >/dev/null 2>&1 && echo "$n sfx $(md5 -q "$d/audio/sfx.wav" 2>/dev/null || md5sum "$d/audio/sfx.wav" | cut -d' ' -f1)" >> "$D/audio.txt" || echo "$n sfx FAIL" >> "$D/audio.txt"; }
    done; fi
  (cd "$D" && find reels sets -name "*.png" -exec md5 -r {} \; 2>/dev/null | sort -k2 > md5.txt)
  echo "snapshot: $(wc -l < "$D/md5.txt" | tr -d ' ') images, $(wc -l < "$D/audio.txt" 2>/dev/null | tr -d ' ') audio lines -> $D"
}

compare() {
  local A="$1" B="$2" bad=0
  while read -r h f; do
    h2=$(grep " $f\$" "$B/md5.txt" | cut -d' ' -f1 || true)
    if [ -z "$h2" ]; then echo "missing in B: $f"; bad=1
    elif [ "$h" != "$h2" ]; then   # different bytes: compare decoded pixels (PSNR inf = identical image, only the PNG encoding differs)
      ps=$(ffmpeg -hide_banner -i "$A/$f" -i "$B/$f" -lavfi psnr -f null - 2>&1 | grep -o 'average:[^ ]*' | cut -d: -f2)
      r=$(echo "$f" | cut -d/ -f2)
      if [[ " $NONDET " == *" $r "* ]]; then :                                        # renders differ run to run anyway
      elif [ "$ps" != "inf" ] && python3 -c "import sys; sys.exit(0 if float('$ps') >= 60 else 1)"; then echo "noise:   $f  (PSNR ${ps} dB, invisible)"
      elif [ "$ps" != "inf" ]; then bad=1; echo "differs: $f  (PSNR ${ps} dB)"; fi; fi
  done < "$A/md5.txt"
  comm -13 <(awk '{print $2}' "$A/md5.txt" | sort) <(awk '{print $2}' "$B/md5.txt" | sort) | sed 's/^/new in B: /'
  if ! diff <(sort "$A/audio.txt") <(sort "$B/audio.txt") >/dev/null 2>&1; then bad=1; echo "audio differs:"; diff <(sort "$A/audio.txt") <(sort "$B/audio.txt") || true; fi
  [ $bad = 0 ] && echo "identical: $(wc -l < "$A/md5.txt" | tr -d ' ') images + audio" || { echo "DIFFERENCES FOUND"; exit 1; }
}

case "$cmd" in
  snapshot) snapshot "${2:?usage: test.sh snapshot <dir>}";;
  compare) compare "${2:?}" "${3:?}";;
  *) sed -n 2,9p "$0"; exit 1;;
esac
