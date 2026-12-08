#!/usr/bin/env bash
# Download the sample Gaussian splat scenes used by reelkit/sets/splat.js into assets/splats/ (gitignored).
# Usage: reelkit/tools/fetch_splats.sh [fountain_place] [truck] [fountain_sindelfingen]   (no args = fountain_place + truck)
# Sources + licenses: reelkit/docs/THIRD_PARTY.md. Splats are converted to .spz (much smaller) when the
# Python converter is available; the .ply stays as a fallback.
set -euo pipefail
cd "$(dirname "$0")/../.."
D=assets/splats; mkdir -p "$D"
NV=http://developer.download.nvidia.com/ProGraphics/nvpro-samples
get() { # name url
  if [ -s "$D/$1" ]; then echo "have $D/$1"; return; fi
  echo "fetching $1"; curl -fL --retry 3 -o "$D/$1.part" "$2"; mv "$D/$1.part" "$D/$1"; }
unz() { # zip -> dir (keeps only the .ply files)
  local z="$D/$1.zip" out="$D/$1"; [ -d "$out" ] && { echo "have $out"; return; }
  mkdir -p "$out"; unzip -o -j -q "$z" '*.ply' -d "$out"; ls -la "$out"; }
want=("$@"); [ ${#want[@]} -eq 0 ] && want=(fountain_place truck)
for w in "${want[@]}"; do case "$w" in
  fountain_place)        get fountain_place.zip "$NV/fountain_place.zip"; unz fountain_place ;;          # CC BY-SA 4.0, 3ds-scan (Christian Rochner)
  fountain_sindelfingen) get fountain_sindelfingen.zip "$NV/fountain_sindelfingen.zip"; unz fountain_sindelfingen ;;
  truck)                 get truck.splat https://huggingface.co/cakewalk/splat-data/resolve/main/truck.splat ;; # Tanks and Temples "Truck", CC BY 4.0 capture
  *) echo "unknown splat: $w"; exit 1 ;;
esac; done
