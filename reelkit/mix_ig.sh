#!/usr/bin/env bash
# Instagram audio chain: voice (cleanup + compression + presence) over SFX and a music bed, mastered to -14 LUFS / -1 dBTP.
# Usage: reelkit/mix_ig.sh <video_in> <story_dir> <video_out>     (uses <story>/voice.wav + <story>/audio/sfx.wav)
# Music (every reel gets a quiet bed under the voice, looped via mix_song.sh). Bring your own track; it isn't in the repo:
#   MUSIC=<file>     bed to use (default music/numbers/numbers_intro_loop.wav if you put one there, else no music; loops)
#   MUSIC=none       voice + sfx only
#   MUSIC_LUFS=-24   ducked bed loudness (~10 dB under the -14 LUFS voice; the level used for toybox). Higher = louder, e.g. -21
#   VCOPY=1          copy the video stream instead of re-encoding (remix audio on an already-final mp4)
#   AUDIO_ONLY=1     write only the mastered audio (out = .m4a, trimmed to the video's length); make_reel2.sh does this and
#                    then muxes it in reelkit/encode_final.sh, so the big render is never copied through the mix
set -euo pipefail
V="$1"; ST="$2"; OUT="$3"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEFAULT_MUSIC="$ROOT/music/numbers/numbers_intro_loop.wav"
if [ -z "${MUSIC:-}" ]; then
  if [ -f "$DEFAULT_MUSIC" ]; then MUSIC="$DEFAULT_MUSIC"
  else MUSIC=none; echo "mix_ig: no music bed (set MUSIC=<file>, or put one at music/numbers/numbers_intro_loop.wav)" >&2; fi
fi
if [ "${VCOPY:-0}" = 1 ]; then VENC=(-c:v copy); else VENC=(-c:v libx264 -crf 17 -profile:v high -pix_fmt yuv420p); fi
VMAP=(-map 0:v:0 "${VENC[@]}" -shortest)
if [ "${AUDIO_ONLY:-0}" = 1 ]; then VMAP=(-vn -t "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V")"); fi
EXT="${OUT##*.}"; DRY="$OUT"; [ "$MUSIC" != none ] && DRY="${OUT%.*}.nomusic.$EXT"
ffmpeg -hide_banner -loglevel error -y -i "$V" -i "$ST/voice.wav" -i "$ST/audio/sfx.wav" -filter_complex "\
[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,highpass=f=80,acompressor=threshold=-20dB:ratio=3.5:attack=5:release=80:makeup=4dB,equalizer=f=3200:t=q:w=1.2:g=2.5,volume=3dB,asplit=2[v][vk];\
[2:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[s];\
[s][vk]sidechaincompress=threshold=0.05:ratio=4:attack=10:release=250[sd];\
[sd][v]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.84:level=disabled[a]" \
  -map "[a]" "${VMAP[@]}" -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$DRY"
if [ "$MUSIC" != none ]; then
  [ -f "$MUSIC" ] || { echo "mix_ig: music file not found: $MUSIC (MUSIC=none to skip)" >&2; exit 1; }
  # Measured music level (mix_song.sh): ducked bed at ~-24 LUFS, ~10 dB under the voice, looped — same recipe as toybox.
  "$ROOT/reelkit/mix_song.sh" "$DRY" "$MUSIC" "$OUT" 0 "${MUSIC_LUFS:--24}"
  rm -f "$DRY"
else
  echo "wrote $OUT (no music)"
fi
