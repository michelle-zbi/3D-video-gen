#!/usr/bin/env python3
"""One-off: generate the SFX the shared library lacks with the ElevenLabs sound-generation API -> ./el/<name>.mp3 (cached;
   delete a file to regenerate it). Key from ../../../.env (never printed). Same approach as reels/blessyou/audio/gen_el.py."""
import os, json, urllib.request, sys
HERE = os.path.dirname(os.path.abspath(__file__)); os.makedirs(os.path.join(HERE, 'el'), exist_ok=True)
for ln in open(os.path.join(HERE, '..', '..', '..', '.env')):
    if '=' in ln and not ln.startswith('#'): k, v = ln.strip().split('=', 1); os.environ.setdefault(k, v)
KEY = os.environ['ELEVENLABS_API_KEY']
SFX = {
 'dinner_ambience': ('A big family Thanksgiving dinner indoors, cutlery clinking on china plates, glasses, quiet chatter and murmur of many people, cozy dining room', 10),
 'cutlery_clink': ('Forks and knives clinking on ceramic dinner plates, close, a few people eating, dining room', 4),
 'fork_drop': ('A single metal fork dropped onto a ceramic dinner plate, loud clatter, close', 1.2),
 'forks_drop_many': ('Twenty metal forks dropped onto ceramic plates all at once around a dinner table, loud clattering cascade', 2.5),
 'chair_scrape': ('A wooden dining chair scraped back loudly on a hardwood floor as someone stands up', 1.5),
 'poof': ('A magical poof, a soft puff of smoke as something vanishes instantly, airy whoosh pop', 1.2),
 'floor_creak': ('Old wooden floorboards creaking slowly under weight, a long eerie creak, quiet room', 2.5),
 'under_scrape': ('A fork scraping slowly across a ceramic plate heard muffled through a wooden floor from the cellar below, eerie', 3),
 'under_dinner': ('Muffled sounds of a dinner party heard from underneath a wooden floor, faint cutlery and low murmuring voices through the floorboards, eerie and distant', 8),
 'gasp_crowd': ('A room of twenty people gasping at the same time in shock', 1.5),
 'family_cry': ('A family sobbing and crying with relief together, several people, a child sniffling, indoors', 5),
 'hug_squeak': ('A little girl squeaking happily while being squeezed in a tight hug, cute', 1.2),
 'kids_laugh_pass': ('A group of children laughing and teasing, pointing and giggling, indoors', 3),
 'gravy_drip': ('Thick gravy dripping slowly from a spoon into a gravy boat, viscous drips, close', 2.5),
 'tablecloth_lift': ('A cloth tablecloth being lifted and rustling, fabric movement', 1.2),
 'wind_suburb': ('Cold autumn night wind outside in a quiet suburb, dry leaves skittering on the pavement', 6),
 'tent_flap': ('A camping tent canvas flapping in cold wind at night, outdoors', 4),
 'classroom': ('An elementary school classroom, children chattering softly, papers rustling, pencils', 5),
}
for name, (text, dur) in SFX.items():
    p = os.path.join(HERE, 'el', name + '.mp3')
    if os.path.exists(p): continue
    body = {'text': text, 'duration_seconds': dur, 'prompt_influence': .5}
    req = urllib.request.Request('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', data=json.dumps(body).encode(),
                                 headers={'xi-api-key': KEY, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    try: open(p, 'wb').write(urllib.request.urlopen(req, timeout=120).read()); print('ok', name)
    except Exception as e: print('FAIL', name, e, file=sys.stderr)
