#!/usr/bin/env python3
"""Music bed for skipcutscene -> audio/bed.wav: music/beds/jingle_bells_calm.mp3 (calm, under the voice via mix_ig.sh MUSIC=...)
that stops at Grandma's empty chair (0.35 s fade), silent after. Re-run after voice.py (the chair cut moves).
Render: MUSIC=reels/skipcutscene/audio/bed.wav reelkit/make_reel2.sh skipcutscene"""
import json, os, subprocess, sys
D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(D, '..', '..', 'reelkit', 'audio')); import sfx
T = json.load(open(os.path.join(D, 'timing.json')))
t = sfx.Track(D).cut('chair')
src = os.path.join(D, '..', '..', 'music', 'beds', 'jingle_bells_calm.mp3')
out = os.path.join(D, 'audio', 'bed.wav')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-af',
                f"afade=t=in:d=0.3,afade=t=out:st={t - 0.3:.3f}:d=0.35,apad=whole_dur={T['total'] + 1}", '-t', f"{T['total'] + 1}",
                '-ar', '44100', '-ac', '2', out], check=True)
print('bed.wav: music until', round(t, 2), 's (the empty chair), silent to', T['total'])
