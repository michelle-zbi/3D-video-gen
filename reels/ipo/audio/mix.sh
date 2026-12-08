#!/usr/bin/env bash
# Usage: mix.sh <video_in> <video_out>
# Mixes video + voice.wav (+4 dB, priority) + music.wav + sfx.wav; copies the video stream.
set -euo pipefail
if [ $# -ne 2 ]; then echo "usage: $0 <video_in> <video_out>" >&2; exit 1; fi
DIR="$(cd "$(dirname "$0")" && pwd)"
VOICE="$DIR/../voice.wav"; MUSIC="$DIR/music.wav"; SFX="$DIR/sfx.wav"
for f in "$1" "$VOICE" "$MUSIC" "$SFX"; do [ -f "$f" ] || { echo "missing: $f" >&2; exit 1; }; done
ffmpeg -hide_banner -loglevel error -y \
  -i "$1" -i "$VOICE" -i "$MUSIC" -i "$SFX" \
  -filter_complex "\
[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=4dB[v];\
[2:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[m];\
[3:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[s];\
[v][m][s]amix=inputs=3:duration=longest:normalize=0,alimiter=limit=0.95:level=disabled[a]" \
  -map 0:v:0 -map "[a]" -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$2"
echo "wrote $2"
