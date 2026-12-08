#!/usr/bin/env bash
# Usage: mix.sh <video_in> <video_out>   voice (+4 dB) + sfx, no music
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
ffmpeg -hide_banner -loglevel error -y -i "$1" -i "$DIR/../voice.wav" -i "$DIR/sfx.wav" -filter_complex "\
[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=4dB[v];\
[2:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[s];\
[v][s]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95:level=disabled[a]" \
  -map 0:v:0 -map "[a]" -c:v libx264 -crf 17 -profile:v high -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart "$2"
echo "wrote $2"
