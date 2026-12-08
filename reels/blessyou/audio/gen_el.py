#!/usr/bin/env python3
"""One-off: generate the SFX the shared library lacks with the ElevenLabs sound-generation API -> ./el/<name>.mp3 (cached;
   delete a file to regenerate it). Key from ../../../.env (never printed)."""
import os, json, urllib.request, sys
HERE = os.path.dirname(os.path.abspath(__file__)); os.makedirs(os.path.join(HERE, 'el'), exist_ok=True)
for ln in open(os.path.join(HERE, '..', '..', '..', '.env')):
    if '=' in ln and not ln.startswith('#'): k, v = ln.strip().split('=', 1); os.environ.setdefault(k, v)
KEY = os.environ['ELEVENLABS_API_KEY']
SFX = {
 'sneeze_kid': ('A little boy does one huge explosive sneeze, "ah... ah... AH-CHOO!", very loud, close microphone, dry room', 2.5),
 'sneeze_kid2': ('A child sneezes loudly once, sharp "achoo!", close, dry', 1.5),
 'sneezes_many': ('Dozens of different people sneezing over and over, overlapping sneezes, echoing from deep inside a dark wet cave, eerie and distant', 6),
 'sneeze_monster': ('A gigantic monster takes a long wet inhale then lets out an enormous booming sneeze, deep, wet, explosive, huge', 4),
 'windows_crack': ('Many glass windows cracking at once in a house, sharp spreading cracks and splintering glass, tinkling, no full shatter', 3),
 'crowd_bless': ('A whole street of neighbours shouting "bless you!" all together from their porches, many voices, outdoors at night', 3),
 'baby_babble': ('A happy baby babbling and giggling, cute, close', 3),
 'car_idle': ('An old car slowly driving past on a quiet suburban street at night, engine idling, tires on asphalt', 6),
 'breath_wet': ('A huge creature breathing slowly, deep, wet, raspy, rattling breaths in a quiet room', 6),
 'sniff_big': ('A huge creature sniffing loudly and curiously close up, wet snuffling', 2.5),
 'pepper_shake': ('Shaking a glass pepper shaker hard, rattling, then a soft powdery puff', 2),
 'drawer_open': ('An old wooden dresser drawer yanked open fast, wood sliding and rattling', 1.5),
 'class_room': ('A noisy elementary school classroom, children chattering, chairs scraping', 5),
}
for name, (text, dur) in SFX.items():
    p = os.path.join(HERE, 'el', name + '.mp3')
    if os.path.exists(p): continue
    body = {'text': text, 'duration_seconds': dur, 'prompt_influence': .5}
    req = urllib.request.Request('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', data=json.dumps(body).encode(),
                                 headers={'xi-api-key': KEY, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    try: open(p, 'wb').write(urllib.request.urlopen(req, timeout=120).read()); print('ok', name)
    except Exception as e: print('FAIL', name, e, file=sys.stderr)
