#!/usr/bin/env bash
# Add a viral reference reel to the library.
# Usage: reelkit/insights/add_ref.sh <link>   (TikTok, Instagram reel, YouTube Short, or a tweet)
#  0. a tweet: saves its text with tweet.py, and stops there unless it carries a video
#  1. downloads to ref/ref<N>.mp4 (next free number; video+audio merged)
#  2. runs reelkit/insights/analyze_ref.py -> library/refs/ref<N>/ (analysis.json, transcript.txt, sheet.png, hook.png)
#  3. appends a stub entry to library/REFERENCES.md with the measured numbers filled in and the
#     qualitative fields marked TODO. Fill them after reading sheet.png + hook.png + transcript.txt,
#     then update library/FORMATS.md if the reel is a new format.
#  Also writes the beat map (pacing.py, next to santacon and figuring) to library/refs/ref<N>/beats.md.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
URL="${1:?usage: add_ref.sh <link>}"
PY="$ROOT/.venv/bin/python"; [ -x "$PY" ] || PY=python3
mkdir -p "$ROOT/ref" "$ROOT/library/refs"

if [[ "$URL" =~ (x|twitter)\.com/[^/]+/status/ ]]; then
  rc=0; "$PY" "$ROOT/reelkit/insights/tweet.py" "$URL" || rc=$?
  [ "$rc" -eq 3 ] || exit "$rc"          # 3 = it has a video, carry on and study that too
fi

# next free number: videos on disk, studied folders and entries already written up all count (ref.mp4 counts as 1)
N=1
for n in $( { ls "$ROOT/ref" "$ROOT/library/refs" 2>/dev/null; sed -n 's/^## \(ref[0-9]*\).*/\1/p' "$ROOT/library/REFERENCES.md"; } \
            | sed -n -e 's/^ref\.mp4$/1/p' -e 's/^ref\([0-9][0-9]*\)\(\.mp4\)\{0,1\}$/\1/p'); do
  [ "$n" -ge "$N" ] && N=$((n+1))
done
ID="ref$N"; VID="$ROOT/ref/$ID.mp4"
[ -e "$VID" ] && { echo "$VID exists, refusing to overwrite" >&2; exit 1; }

echo "== downloading $URL -> ref/$ID.mp4"
yt-dlp --no-warnings -f "bv*+ba/b" --merge-output-format mp4 -o "$VID" "$URL"

echo "== analysing"
"$PY" "$ROOT/reelkit/insights/analyze_ref.py" "$VID" --url "$URL" --out "$ROOT/library/refs/$ID"

P="$ROOT/reelkit/insights/pacing.py"; R="$ROOT/library/refs/$ID"
{ "$PY" "$P" compare "$R" "$ROOT/reels/santacon" "$ROOT/reels/figuring"; echo; "$PY" "$P" map "$R" 2>&1 || true; } > "$R/beats.md"
cat "$R/beats.md"

echo "== appending stub to library/REFERENCES.md"
"$PY" - "$ROOT" "$ID" <<'PYEOF'
import json, sys, os
root, rid = sys.argv[1], sys.argv[2]
a = json.load(open(f'{root}/library/refs/{rid}/analysis.json'))
m = a.get('meta', {})
cap = (m.get('caption') or '').strip().splitlines()
eng = ', '.join(f'{v:,} {k}' for k, v in (('likes', m.get('likes')), ('views', m.get('views')),
                                           ('comments', m.get('comments'))) if v) or 'unknown'
mus = a['audio'].get('music_likely')
stub = f"""
## {rid} — TODO title
- **URL:** {m.get('url', 'unknown')} · @{m.get('handle') or m.get('uploader') or '?'} · posted {m.get('upload_date') or '?'}
- **Caption:** {cap[0] if cap else '—'}
- **Engagement:** {eng}
- **Numbers:** {a['duration_s']:.0f} s · {a['words']} words · {a['wpm_speaking']} wpm · {a['cuts']} cuts ({a['cuts_per_sec']}/s, avg shot {a['avg_shot_s']} s, longest {a['longest_shot_s']} s) · {a['loudness_lufs']} LUFS · music guess: {'yes' if mus else 'no' if mus is not None else '?'}
- **Hook (first sentence):** "{a['hook_first_sentence']}"
- **Ending (last 2 s):** "{a['last_2s']}"
- **Format type:** TODO (pick from FORMATS.md or name a new one)
- **Premise:** TODO
- **Structure beats:** TODO setup → escalation → twist → CTA/loop
- **Gag/beat density:** TODO
- **Visual style:** TODO (read refs/{rid}/sheet.png)
- **Captions:** TODO (read refs/{rid}/hook.png)
- **Audio:** TODO voice / music / SFX
- **Why it works:** TODO
- **How we'd adapt it:** TODO
- Files: [analysis](refs/{rid}/analysis.json) · [beat map](refs/{rid}/beats.md) · [transcript](refs/{rid}/transcript.txt) · [sheet](refs/{rid}/sheet.png) · [hook](refs/{rid}/hook.png)
"""
with open(f'{root}/library/REFERENCES.md', 'a') as f:
    f.write(stub)
print(stub)
PYEOF
echo "done: ref/$ID.mp4, library/refs/$ID/  (now fill the TODOs in library/REFERENCES.md)"
