#!/usr/bin/env bash
# Scaffold a new reel on the shared engine.
# Usage: reelkit/new_reel.sh <name> [day|night]
#   creates reels/<name>/ with lines.txt, voice.py (reelkit/audio/voicebuild.py config), sounds.py (sfx cues via reelkit/audio/sfx.py), timing.json (word-count estimate so review works before any voice exists)
#   and scene.html (engine + sets + 2 example shots). Next: edit lines.txt + shots, then reelkit/review.sh <name>
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="${1:?usage: new_reel.sh <name> [day|night]}"; LOOK="${2:-day}"
[[ "$NAME" =~ ^[a-z0-9_]+$ ]] || { echo "name must be [a-z0-9_]+"; exit 1; }
[[ "$LOOK" == day || "$LOOK" == night ]] || { echo "look must be day or night"; exit 1; }
[ -e "reels/$NAME" ] && { echo "reels/$NAME already exists"; exit 1; }
D="reels/$NAME"; mkdir -p "$D/audio"
if [ "$LOOK" = day ]; then
  printf 'hook|POV: you live in the only town where nobody is allowed to walk.\nbeat|So you buy a car. It is a shopping cart.\n' > "$D/lines.txt"
else
  printf 'hook|In this town, nobody goes outside after dark.\nbeat|Except me. And that was my first mistake.\n' > "$D/lines.txt"
fi
python3 - "$NAME" "$LOOK" <<'PY'
import sys,re,json
name,look=sys.argv[1],sys.argv[2]
# voice.py (shared builder reelkit/audio/voicebuild.py) + sounds.py (shared sfx.Track + get()): config/cues only
for f in ('voice.py','sounds.py'):
    open(f'reels/{name}/{f}','w').write(open(f'reelkit/templates/{f}').read().replace('__NAME__',name))
# estimated timing (same estimate as the engine fallback: 3.6 words/s, 0.12 s gaps); voice.py overwrites it
lines=[l.rstrip('\n').split('|',1) for l in open(f'reels/{name}/lines.txt') if l.strip() and not l.startswith('#')]
t=.25;out=[]
for shot,text in lines:
    d=max(1.1,len(text.split())/3.6);out.append({'shot':shot,'text':text,'start':round(t,3),'end':round(t+d,3)});t+=d+.12
json.dump({'total':round(t+1.5,3),'lines':out,'estimated':True},open(f'reels/{name}/timing.json','w'),indent=1)
# scene
if look=='day':
    imports="import {makeHighway} from '/reelkit/sets/highway.js';\nimport {makeCoast} from '/reelkit/sets/coast.js';"
    sets=("const HW = await makeHighway(E);                 // scrolling highway at x=0 (HW.road(T), HW.traffic(T), HW.chasers(T,n), HW.COPS...)\n"
          "const CO = makeCoast(E, {x: 700});                // beach + sea + DMV at x=700\n"
          "const CAR = PR.makeDrivingCar(E, {signText: 'STUDENT DRIVER'});")
    shots=("  hook(lt, f, T) {   // wide establishing: highway, car with you at the wheel, chase cam pushing in\n"
           "    HW.road(T); HW.traffic(T); CAR.carAt(HW.LANES[2], 0); CAR.inCar(T, {driver: YOU}); face(YOU, 'grin');\n"
           "    const p = CAR.MYCAR.position; cam(vl(V(p.x + 4, 14, p.z - 30), V(p.x + 3.2, 12.6, p.z - 25.5), f), V(p.x, 2, p.z + 10), 70);\n"
           "    OV.sfxWord({text: 'POV', x: 540, y: 420, lt, color: '#ffd23a', size: 140, dur: 9}); E.subject(CAR.MYCAR, 'car'); },\n"
           "  beat(lt, f, T) {   // close-up on the beach: friend reacts, punch-in + stat pop\n"
           "    mood('day'); HW.HWY.visible = false; put(YOU, CO.CX + 10, 34, -2.6); put(PAL, CO.CX + 14, 31, -2.2); face(PAL, 'shock'); E.point(YOU); idle(PAL, T);\n"
           "    fr(PAL, 'med', -.4, {push: .2, f}); OV.statPop({text: '−$40', x: 700, y: 560, lt: lt - .4, color: '#ff2b3a', size: 170, dur: 9, rise: 30}); E.subject(PAL, 'friend'); },")
    hills=", hills: true"; cap='lower'
else:
    imports="import {makeSuburb} from '/reelkit/sets/suburb_night.js';\nimport {makeLivingRoom} from '/reelkit/sets/living_room.js';"
    sets=("const SUB = await makeSuburb(E);                  // street along z at x=0: SUB.lampsAll(v), SUB.allPorch(on), SUB.LAMPS, SUB.drawFace(h,m)\n"
          "const LR = await makeLivingRoom(E);              // living room at x=300: LR.lamp(), LR.dark(T), LR.sofaSeat(), LR.FDOOR\n"
          "const HIM = E.makeShadow();                      // dark figure with a glowing face")
    shots=("  hook(lt, f, T) {   // dusk street, lamps on, you walking toward camera; the clock tower behind\n"
           "    mood('dusk'); SUB.lampsAll(1); SUB.allPorch(true); put(YOU, -1, 6 - f * 4, Math.PI * .05); walk(YOU, T); face(YOU, 'smile');\n"
           "    cam(vl(V(-4, 6.5, 26), V(-3, 6.2, 20), f), V(0, 5, -20), 70); E.clockOV('6:06', lt - .3, {y: 470}); E.subject(YOU, 'you'); },\n"
           "  beat(lt, f, T) {   // inside, lamp light, the figure in the doorway behind you\n"
           "    LR.lamp(); seat(YOU, LR.sofaSeat(), -Math.PI / 2); face(YOU, 'shock'); put(HIM, LR.X - 6, -10.5, 0); face(HIM, 'creepy'); LR.FDOOR.rotation.y = -1.2;\n"
           "    cam(vl(V(LR.X - 16.5, 6.4, 7), V(LR.X - 15, 6.2, 5.5), f), V(LR.X - 7, 4.8, -5), 66); E.subject(HIM, 'figure', {occl: .6}); },")
    hills=""; cap='caps'
h=open('reelkit/templates/reel.html').read()
for k,v in {'__IMPORTS__':imports,'__SETS__':sets,'__SHOTS__':shots,'__HILLS__':hills,'__CAPSTYLE__':cap,'__LOOK__':look,'__NAME__':name}.items(): h=h.replace(k,v)
open(f'reels/{name}/scene.html','w').write(h)
print(f'scaffolded reels/{name}/ ({look})')
PY
echo "next: edit $D/lines.txt + shots in $D/scene.html, then"
echo "  reelkit/lock.sh reelkit/review.sh $NAME"
