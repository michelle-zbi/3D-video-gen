#!/usr/bin/env python3
"""Voice for foodcoma: lines.txt -> voice.wav + timing.json (shared builder: reelkit/lib/voicebuild.py).
   Narrator = Liam (second person, fast comedy ~255 wpm). Quoted speakers are split into segments:
   Grandma = Maria Moody (elderly; same voice as reels/grandma, toybox, blessyou): "Crunchy!" punchy and bright,
   "Don't let that one nap." whispered, "Let's go around..." and "I'm thankful for this year's turkey." slow and sweet."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'lib')); import voicebuild as VB

GMA = 'wGcFBfKz5yUQqhqr0mVy'     # 'Maria Moody - Grandmotherly Storykeeper' (old, american)
NARR = VB.narrator(fx='atempo=1.15')
CRUNCH = VB.voice(GMA, fx='atempo=1.05', stability=.25, speed=1.1)    # punchy, delighted
GMAW = VB.voice(GMA, fx=VB.HUSH, stability=.35, speed=.95)            # kitchen whisper
GMAS = VB.voice(GMA, fx='atempo=1.06', stability=.6, speed=.95)       # sweet, slow, at the table

VB.build(__file__, NARR, split={
    'grandma': [("It lands in Grandma's mashed potatoes. She eats it.", NARR, .06), ('"Crunchy!"', CRUNCH, 0)],
    'whisper': [('In the kitchen, Grandma whispers,', NARR, .06), ('"Don\'t let that one nap."', GMAW, 0)],
    'round': [('"Let\'s go around and say what we\'re thankful for."', GMAS, 0)],
    'grandma2': [('Grandma smiles.', NARR, .12), ('"I\'m thankful for this year\'s turkey."', GMAS, 0)],
}, pause={   # extra silence after a line: the flip to horror gets a beat of silence (then a creak) before "You wake up cold"
    'grandma': .12, 'rule': .08, 'chair': .1, 'couch': .08, 'eyes': .15, 'whisper': .12, 'horn': .05, 'sleep': .75, 'cold': .1,
    'platter': .12, 'table': .15, 'round': .2, 'brother': .2, 'grandma2': .3, 'couch2': .15})
