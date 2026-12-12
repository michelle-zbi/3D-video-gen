#!/usr/bin/env python3
"""Voice for excuses: lines.txt -> voice.wav + timing.json (shared builder: reelkit/audio/voicebuild.py; docs at its top).
   Casting: narrator = Liam (ELEVENLABS_VOICE_ID). Add other speakers with VB.voice(<voice id>, ...) and split their quotes out."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import voicebuild as VB

NARR = VB.narrator(fx='atempo=.845')
# GMA = VB.voice('wGcFBfKz5yUQqhqr0mVy', fx='atempo=1.05', stability=.25, speed=1.1)   # Maria Moody (grandma); VB.HUSH whispers

VB.build(__file__, NARR,
         split={'reverse': [('my dog said,', NARR, .16),
                            ('My kid ate my homework.', VB.narrator(pitch=.71), 0)]},
         gap=.055, lead=0, tail=1.105, pause={'voice': .38, 'reverse': .52})
