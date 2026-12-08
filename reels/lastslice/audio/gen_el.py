#!/usr/bin/env python3
"""One-off: generate the SFX the shared library lacks with the ElevenLabs sound-generation API -> ./el/<name>.mp3 (cached;
   delete a file to regenerate). Key from ../../../.env (never printed). Same approach as reels/foodcoma/audio/gen_el.py.
"""
import os, json, urllib.request, sys
HERE = os.path.dirname(os.path.abspath(__file__)); os.makedirs(os.path.join(HERE, 'el'), exist_ok=True)
for ln in open(os.path.join(HERE, '..', '..', '..', '.env')):
    if '=' in ln and not ln.startswith('#'): k, v = ln.strip().split('=', 1); os.environ.setdefault(k, v)
KEY = os.environ['ELEVENLABS_API_KEY']
SFX = {
 'dinner_room': ('Muffled family Thanksgiving dinner in the next room, soft overlapping chatter and laughter, cutlery clinks, warm and cozy, no words', 6.0),
 'fork_clink': ('A silver fork gently set down on a ceramic dinner plate, one clear clink', .8),
 'fork_tap': ('A metal fork tapping hesitantly on a ceramic pie dish twice', 1.0),
 'pie_cut': ('A knife cutting down through flaky pie crust and soft filling, crisp crunch then a tap on the plate', 1.0),
 'dish_slide': ('A ceramic pie dish sliding across a cotton tablecloth', 1.0),
 'napkin_drop': ('A cloth napkin dropped onto a plate, soft fabric flop', .7),
 'scoop_lift': ('A fork scooping a piece of pie off a ceramic plate, a soft scrape and lift', .9),
 'lid_snap': ('A plastic food storage container lid pressed shut, two firm plastic snaps', .9),
 'marker_write': ('A felt tip marker writing three capital letters on masking tape, squeaky strokes', 1.4),
 'marker_underline': ('One quick felt marker underline stroke, squeak', .5),
 'pie_land': ('A ceramic pie dish set down on a wooden table with a soft thud', .6),
 'candle_timelapse': ('Time lapse ambience, a clock ticking fast and candles crackling softly', 2.0),
 'tiny_sad': ('A tiny comedic sad trombone wah wah, short and soft', 1.4),
}
for name, (text, dur) in SFX.items():
    p = os.path.join(HERE, 'el', name + '.mp3')
    if os.path.exists(p): continue
    body = {'text': text, 'duration_seconds': dur, 'prompt_influence': .5}
    req = urllib.request.Request('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', data=json.dumps(body).encode(),
                                 headers={'xi-api-key': KEY, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    try: open(p, 'wb').write(urllib.request.urlopen(req, timeout=120).read()); print('ok', name)
    except Exception as e: print('FAIL', name, e, file=sys.stderr)
