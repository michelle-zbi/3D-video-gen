#!/usr/bin/env bash
# One still from the middle of every shot, tiled into a contact sheet for framing review, then the subject check
# (reelkit/subject_check.mjs: is what each line talks about visible, big enough, unblocked?).
# Usage: reelkit/review.sh <name> [out.png]                        (reels/<name>/scene.html + reels/<name>)
#        reelkit/review.sh <scene.html> <story_dir> [out.png]
set -euo pipefail
cd "$(dirname "$0")/.."
: "${1:?usage: review.sh <name> | <scene.html> <story_dir> [out.png]}"
if [[ "$1" != *.html* ]]; then N="$1"; shift; set -- "reels/$N/scene.html" "reels/$N" "$@"; fi
SCENE="$1"; STORY="$2"; OUT="${3:-$STORY/review.png}"
# fresh folder every run: stills from an earlier timing must never end up on the sheet
DIR="$STORY/review_frames"; NEW=$(mktemp -d "$STORY/.review_frames.XXXXXX"); trap 'rm -rf "$NEW"' EXIT
# no voice yet (timing.json still the new_reel.sh estimate): re-estimate from lines.txt so new shots show up
python3 - "$STORY" <<'PY2'
import json,os,sys
st=sys.argv[1]; tj=f'{st}/timing.json'; lt=f'{st}/lines.txt'
if os.path.exists(lt) and (not os.path.exists(tj) or (json.load(open(tj)).get('estimated') and os.path.getmtime(lt)>os.path.getmtime(tj))):
    lines=[l.rstrip('\n').split('|',1) for l in open(lt) if l.strip() and not l.startswith('#')]
    t=.25;out=[]
    for shot,text in lines:
        d=max(1.1,len(text.split())/3.6);out.append({'shot':shot,'text':text,'start':round(t,3),'end':round(t+d,3)});t+=d+.12
    json.dump({'total':round(t+1.5,3),'lines':out,'estimated':True},open(tj,'w'),indent=1); print(f'review: re-estimated timing for {len(out)} lines (no voice yet)')
elif os.path.exists(lt) and os.path.getmtime(lt)>os.path.getmtime(tj):
    print(f'review: WARNING lines.txt is newer than the voiced timing.json; re-run python3 {st}/voice.py or new/changed shots are missing', file=sys.stderr)
PY2
TIMES=$(python3 -c "
import json;d=json.load(open('$STORY/timing.json'));L=d['lines']
print(' '.join(str(round((L[i]['start']+(L[i+1]['start'] if i+1<len(L) else d['total']))/2,2)) for i in range(len(L))))")
OUTDIR="$NEW" node reelkit/stills.js "$SCENE" $TIMES
rm -rf "$DIR"; mv "$NEW" "$DIR"
FILES=$(python3 -c "import glob,sys;print(' '.join(sorted(glob.glob(sys.argv[1]+'/t*.png'),key=lambda f:float(f.split('/t')[-1][:-4]))))" "$DIR")
python3 reelkit/tools/sheet.py "$OUT" --width 216 --cols auto $FILES && echo "wrote $OUT $(echo $FILES | wc -w | tr -d ' ') shots"
# asset check (text only, < 1 s): hand-built props the catalog already has. ASSETS=0 skips it.
if [ "${ASSETS:-1}" != 0 ] && [ -f "$STORY/lines.txt" ]; then node reelkit/asset_check.mjs "$SCENE" "$STORY" || true; fi
# subject check (E.subject declarations): prints the fix list; SUBJECT=0 skips it. A FAIL here does not fail the review.
if [ "${SUBJECT:-1}" != 0 ] && grep -q "E\.subject(" "$SCENE"; then node reelkit/subject_check.mjs "$SCENE" "$STORY" || true
elif [ "${SUBJECT:-1}" != 0 ]; then echo "subject check: skipped (no E.subject() in $SCENE; declare what each shot is about)"; fi
