#!/usr/bin/env bash
# Delivery encode: render video + mastered audio -> the final (libx264) and the phone preview (VideoToolbox, bitrate from the
# duration so it lands under 30 MB first time), as two parallel ffmpeg runs with hardware decoding. Audio is copied (mix_ig.sh
# AUDIO_ONLY=1 already mastered it), so both files carry the same AAC stream.
# Usage: reelkit/encode_final.sh <render.mp4> <audio.m4a> <final.mp4> <preview.mp4>
#   FINAL_CRF=16 FINAL_PRESET=veryfast   measured 2026-11-26 on foodcoma (60 s): both files in ~26 s; final SSIM 0.983 vs the
#                                        render (the old crf 17 medium: ~60 s, 0.980); files ~17% bigger (Instagram re-encodes anyway)
#   PREVIEW_MB=26                        target size of the preview's video stream (VideoToolbox overshoots ~10%; audio ~1.5 MB)
# Hardware decode (-hwaccel videotoolbox) is what makes it fast: CPU decoding the ~55 Mb/s render was the bottleneck.
# Off macOS (no VideoToolbox) both files use libx264 and CPU decoding: slower, same output.
set -euo pipefail
V="$1"; A="$2"; FINAL="$3"; PREV="$4"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$A")
KB=$(python3 -c "print(int(${PREVIEW_MB:-26} * 8e6 / $DUR / 1000 / 1.15))")
if [ "$(uname)" = Darwin ]; then HW=(-hwaccel videotoolbox); PENC=(-c:v h264_videotoolbox); else HW=(); PENC=(-c:v libx264 -preset veryfast); fi
IN=(-hide_banner -loglevel error -y "${HW[@]}" -i "$V" -i "$A" -map 0:v:0 -map 1:a:0 -t "$DUR" -c:a copy -movflags +faststart)
preview() { ffmpeg "${IN[@]}" "${PENC[@]}" -b:v "${1}k" -maxrate "$(( $1 * 11 / 10 ))k" -bufsize "$(( $1 * 2 ))k" -profile:v high -pix_fmt yuv420p "$PREV"; }
ffmpeg "${IN[@]}" -c:v libx264 -crf "${FINAL_CRF:-16}" -preset "${FINAL_PRESET:-veryfast}" -profile:v high -pix_fmt yuv420p "$FINAL" & F=$!
preview "$KB"; wait $F
size() { stat -f%z "$1" 2>/dev/null || stat -c%s "$1"; }
if [ "$(size "$PREV")" -ge 30000000 ]; then KB=$(( KB * 8 / 10 )); preview "$KB"; fi   # rare: redo only the preview at 80 %
echo "final $(( $(size "$FINAL") / 1000000 )) MB, preview $(( $(size "$PREV") / 1000000 )) MB (${KB} kb/s)"
