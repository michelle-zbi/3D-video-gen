#!/usr/bin/env bash
# One command from script to phone-ready reel (engine-based scenes). mix_ig.sh adds the music bed (MUSIC=<file>; none if no bed is set up).
# Usage: reelkit/make_reel2.sh <name> [--draft] [--review-only] [--reuse-render] [--no-cache] [--shots=a,b] [--x264]   (reels/<name>/scene.html + reels/<name>)
#        reelkit/make_reel2.sh <scene.html> <story_dir> <name> [flags]                  (e.g. a variant like reels/steal/hooks.html)
#   --reuse-render: keep an existing <story>/<name>_render.mp4 (re-mix after SFX/voice-level tweaks without re-rendering)
#   --no-cache: render every frame (skip the per-shot cache in <story>/.render_cache)   --shots=a,b: force those shots to re-render
#   --x264: encode the intermediate render with libx264 crf 14 instead of h264_videotoolbox (see reelkit/docs/RENDER_PERF.md)
#   1 voice    <story>/voice.py (reelkit/audio/voicebuild.py; older reels: make_voice.py) — skipped when voice.wav is newer than lines.txt + voice.py
#   2 timings  mlx_whisper word timestamps -> voice.json — skipped when voice.json is newer than voice.wav
#   3 sfx      <story>/sounds.py (reelkit/audio/sfx.py Track; older reels: audio/build_audio.py) -> audio/sfx.wav
#   4 review   reelkit/review.sh -> <story>/review.png (one still per shot; Read it before trusting the render)
#   5 render   reelkit/render_fast.mjs --workers 4 --cache <story> [--draft]  (only shots whose code/timing/captions changed re-render)
#   6 mix      reelkit/mix_ig.sh AUDIO_ONLY=1 (voice + sfx + music bed, -14 LUFS) -> <story>/.mix.m4a
#   7 encode   reelkit/encode_final.sh render + mix -> $OUTDIR/<name>.mp4 (x264 crf 16 veryfast) + <name>-preview.mp4 (VideoToolbox, <30 MB)
#   8 check    python3 reelkit/check.py <video> <story>  (if that file exists)
# Every headless-Chrome step runs under the shared lock (reelkit/lock.sh: released on exit, stale locks cleared).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
[ -d "$ROOT/.venv/bin" ] && export PATH="$ROOT/.venv/bin:$PATH"   # python deps + mlx_whisper (README: Setup)
: "${1:?usage: make_reel2.sh <name> | <scene.html> <story_dir> <name> [flags]}"
if [[ "$1" != *.html* ]]; then N="$1"; shift; set -- "reels/$N/scene.html" "reels/$N" "$N" "$@"; fi
SCENE="${1:?usage: make_reel2.sh <scene.html> <story_dir> <name> [--draft] [--review-only] [--reuse-render] [--no-cache] [--shots=a,b] [--x264]}"; STORY="${2:?story dir}"; NAME="${3:?name}"; shift 3
DRAFT=""; REVIEW_ONLY=""; REUSE=""; CACHE=(--cache "$STORY"); RF=()
for a in "$@"; do case $a in --draft) DRAFT="--draft";; --review-only) REVIEW_ONLY=1;; --reuse-render) REUSE=1;;
  --no-cache) CACHE=();; --shots=*) RF+=(--shots "${a#--shots=}");; --x264) RF+=(--x264);; *) echo "unknown flag $a"; exit 1;; esac; done
OUT="${OUTDIR:-$HOME/Desktop/Reels}"; mkdir -p "$OUT"
source "$ROOT/reelkit/lock.sh"   # shared pid-aware .chrome_lock (stale locks from killed runs are cleared)
trap lock_release EXIT; trap 'lock_release; exit 130' INT TERM
chrome() { lock_acquire; local rc=0; "$@" || rc=$?; lock_release; return $rc; }
T0=$(date +%s); step() { echo "== $1  (+$(( $(date +%s) - T0 ))s)"; }
newer() { [ -f "$1" ] && [ -f "$2" ] && [ "$1" -nt "$2" ]; }

VOICE="$STORY/voice.py"; [ -f "$VOICE" ] || VOICE="$STORY/make_voice.py"
if newer "$STORY/voice.wav" "$STORY/lines.txt" && newer "$STORY/voice.wav" "$VOICE"; then step "voice: up to date, skipped"
else step "voice"; python3 "$VOICE"; fi
if newer "$STORY/voice.json" "$STORY/voice.wav"; then step "word timings: up to date, skipped"
else step "word timings (whisper)"; WL="$STORY/.whisper.log"
  command -v mlx_whisper >/dev/null || { echo "mlx_whisper not found: python3 -m venv .venv && .venv/bin/pip install -r requirements.txt"; exit 1; }
  mlx_whisper "$STORY/voice.wav" --model mlx-community/whisper-small.en-mlx -f json -o "$STORY" --word-timestamps True >"$WL" 2>&1 || { echo "whisper failed:"; tail -20 "$WL"; exit 1; }; fi
if [ -f "$STORY/sounds.py" ]; then step "sfx"; python3 "$STORY/sounds.py"
elif [ -f "$STORY/audio/build_audio.py" ]; then step "sfx"; (cd "$STORY/audio" && python3 build_audio.py); else echo "no $STORY/sounds.py or audio/build_audio.py"; exit 1; fi
if [ -z "$REUSE" ]; then step "review sheet"; chrome reelkit/review.sh "$SCENE" "$STORY" "$STORY/review.png"; fi
[ -n "$REVIEW_ONLY" ] && { echo "review sheet: $STORY/review.png"; exit 0; }
SECS=$(python3 -c "import json,math;print(math.ceil(json.load(open('$STORY/timing.json'))['total']*10)/10)")
RAW="$STORY/${NAME}_render.mp4"
if [ -n "$REUSE" ] && [ -f "$RAW" ]; then step "render: reusing $RAW"
else step "render ${SECS}s ${DRAFT:-final}"; chrome node reelkit/render_fast.mjs "$SCENE" "$SECS" "$RAW" --workers 4 $DRAFT ${CACHE[@]+"${CACHE[@]}"} ${RF[@]+"${RF[@]}"}; fi
MIX="$STORY/.mix.m4a"
step "mix (instagram chain + music bed, audio only)"; AUDIO_ONLY=1 reelkit/mix_ig.sh "$RAW" "$STORY" "$MIX"
step "encode final + preview (parallel, hardware decode)"; reelkit/encode_final.sh "$RAW" "$MIX" "$OUT/$NAME.mp4" "$OUT/$NAME-preview.mp4"; rm -f "$MIX"
if [ -f reelkit/check.py ]; then step "check"; python3 reelkit/check.py "$OUT/$NAME.mp4" "$STORY" || echo "check.py reported problems (see above)"; fi
for f in "$OUT/$NAME.mp4" "$OUT/$NAME-preview.mp4"; do printf "%6s  %s\n" "$(du -h "$f" | cut -f1)" "$f"; done
echo "done in $(( $(date +%s) - T0 ))s  ->  $OUT/$NAME.mp4"
