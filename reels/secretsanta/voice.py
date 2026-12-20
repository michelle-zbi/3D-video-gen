#!/usr/bin/env python3
"""Voice for secretsanta: lines.txt -> voice.wav + timing.json (shared builder: reelkit/audio/voicebuild.py; docs at its top).
   Casting: narrator = Liam (ELEVENLABS_VOICE_ID). Add other speakers with VB.voice(<voice id>, ...) and split their quotes out."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import voicebuild as VB

NARR = VB.narrator(fx='atempo=1.15')
# GMA = VB.voice('wGcFBfKz5yUQqhqr0mVy', fx='atempo=1.05', stability=.25, speed=1.1)   # Maria Moody (grandma); VB.HUSH whispers

VB.build(__file__, NARR,
         split={},   # shot -> [(text, voice, gap_after_s)], e.g. {'grandma': [('She eats it.', NARR, .06), ('"Crunchy!"', GMA, 0)]}
         pause={})   # shot -> extra silence after its line, e.g. {'reveal': .25}
