#!/usr/bin/env bash
# Lays a song under a finished reel (voice+SFX already mixed) at a level people can actually hear.
#   reelkit/mix_song.sh <reel.mp4> <song file> <out.mp4> [song_start_s] [target_music_lufs]
# Target: music stem about 10 dB under the voice, i.e. ~-24 LUFS after ducking when the reel is at -14.
# The song gain is computed from a measurement, so quiet and loud sources land at the same level.
# The song loops if the reel is longer than it. Default bed for every reel (owner rule 2026-11-25):
# music/numbers/numbers_intro_loop.wav; mix_ig.sh calls this automatically.
set -euo pipefail
IN="$1"; SONG="$2"; OUT="$3"; SS="${4:-0}"; TARGET="${5:--24}"
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
VMAP=(-map 0:v -c:v copy); [ -z "$(ffprobe -v error -select_streams v -show_entries stream=index -of csv=p=0 "$IN")" ] && VMAP=()   # audio-only input (.m4a)
FO=$(python3 -c "print(round(max(0,$D-3),2))")
lufs(){ ffmpeg -hide_banner -nostats "$@" -f null - 2>&1 | grep "I:" | tail -1 | awk '{print $2}'; }
music_chain(){ echo "[1:a]aresample=48000,aformat=channel_layouts=stereo,atrim=${SS}:$(python3 -c "print($SS+$D)"),asetpts=N/SR/TB,volume=${1}dB[m];[0:a]aresample=48000,aformat=channel_layouts=stereo[vk];[m][vk]sidechaincompress=threshold=0.1:ratio=2:attack=20:release=500"; }
# Measure the ducked stem at 0 dB gain, then set the gain that hits the target.
M0=$(lufs -i "$IN" -stream_loop -1 -i "$SONG" -filter_complex "$(music_chain 0),ebur128[o]" -map "[o]")
G=$(python3 -c "print(round($TARGET-($M0),1))")
ffmpeg -hide_banner -loglevel error -y -i "$IN" -stream_loop -1 -i "$SONG" -filter_complex "\
[0:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[v][vk];\
[1:a]aresample=48000,aformat=channel_layouts=stereo,atrim=${SS}:$(python3 -c "print($SS+$D)"),asetpts=N/SR/TB,volume=${G}dB,afade=t=in:d=0.5,afade=t=out:st=${FO}:d=3[m];\
[m][vk]sidechaincompress=threshold=0.1:ratio=2:attack=20:release=500[md];\
[v][md]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=192000,alimiter=limit=0.72:attack=1:release=40:level=disabled,aresample=48000[a]" \
  ${VMAP[@]+"${VMAP[@]}"} -map "[a]" -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$OUT"
MS=$(lufs -i "$IN" -stream_loop -1 -i "$SONG" -filter_complex "$(music_chain "$G"),ebur128[o]" -map "[o]")
TOT=$(ffmpeg -hide_banner -nostats -i "$OUT" -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|Peak:" | tail -2 | awk '{print $2}' | paste -sd' ' -)
echo "wrote $OUT  song gain ${G} dB, ducked music ${MS} LUFS (target ${TARGET}), final I/peak: ${TOT}"
python3 -c "import sys; sys.exit(0 if abs(($MS)-($TARGET))<=2 else 1)" || echo "WARNING: music level off target, listen before sending"
