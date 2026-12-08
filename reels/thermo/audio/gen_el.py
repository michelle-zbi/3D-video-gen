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
 'teeth_chatter': ('A cold shivering person, teeth chattering fast, brrr, close, cartoon', 1.5),
 'thermo_beep': ('Two short digital thermostat button beeps', .6),
 'fan_whir': ('An electric standing fan switching on with a click and spinning up to a loud steady whir', 2.5),
 'sizzle_melt': ('Wax and ice cream melting fast with a hot sizzling drip sound, cartoon', 2.5),
 'cat_splat': ('A soft squishy cartoon splat, something flattening like a pancake, then a tiny sad cat meow', 1.4),
 'window_wind': ('A window being thrown open and a howling blizzard wind rushing into a room', 2.5),
 'ice_chip': ('Chipping at a big block of ice with a metal spatula, sharp ice chips cracking, several quick hits', 2.0),
 'heater_on': ('Seven electric space heaters clicking on one after another, each with a rising electric hum', 1.8),
 'power_down': ('A whole neighborhood power outage, electric hum dropping, lights buzzing off with a thunk', 1.4),
 'tape_rip': ('A long strip of painters tape being pulled off a roll quickly, ripping sound', 1.8),
 'beach_waves': ('Gentle ocean waves on a beach with a seagull call, summer', 3.5),
 'arctic_wind': ('Cold arctic wind whistling, icy, lonely', 3.5),
 'thunder_crack': ('A sudden sharp lightning strike crack then rumbling thunder, close', 2.5),
 'popcorn_burst': ('A big burst of popcorn popping all at once, dozens of rapid pops, explosive and fun', 1.6),
 'snuggle': ('Bed sheets rustling and a soft cozy sigh as two people snuggle into a bed', 2.0),
}
for name, (text, dur) in SFX.items():
    p = os.path.join(HERE, 'el', name + '.mp3')
    if os.path.exists(p): continue
    body = {'text': text, 'duration_seconds': dur, 'prompt_influence': .5}
    req = urllib.request.Request('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', data=json.dumps(body).encode(),
                                 headers={'xi-api-key': KEY, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    try: open(p, 'wb').write(urllib.request.urlopen(req, timeout=120).read()); print('ok', name)
    except Exception as e: print('FAIL', name, e, file=sys.stderr)
