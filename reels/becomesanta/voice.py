#!/usr/bin/env python3
"""Voice for becomesanta: lines.txt -> voice.wav + timing.json (shared builder reelkit/audio/voicebuild.py).
   Narrator = Liam (ELEVENLABS_VOICE_ID), the grown-up son looking back: calm, emotional pace (~230-245 wpm), NOT the
   300 wpm experiment. Dad's one line ("You're asleep, bud...") = Bill (older American man, same id as Uncle Ray in
   earlier reels), whispered. "Go to bed, Dad." stays in the narrator's voice: it is the narrator speaking.
   Pauses let the twist breathe: after `smell` (It was Dad), after `asleep`, `hummed`, `bed`, and before the last line."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import voicebuild as VB

os.environ.setdefault('ELEVENLABS_VOICE_ID', 'TX3LPaxmHKxFdv7VOQHJ')   # Liam (house narrator); .env no longer carries the id
BILL = 'pqHfZKP75CvOlQylNhV4'     # Bill (older American man)
NARR = VB.narrator(fx='atempo=1.13', stability=.5, speed=1.08)
DADW = VB.voice(BILL, fx='atempo=1.05,' + VB.HUSH, stability=.55, speed=.95)                 # whisper by the couch
NARRS = VB.voice(os.environ['ELEVENLABS_VOICE_ID'], fx='atempo=1.06', stability=.6, speed=.98)   # the quiet lines

VB.build(__file__, NARR, split={
    'asleep': [('"You\'re asleep, bud. You\'ve been asleep since nine."', DADW, 0)],
}, vox={'bed': NARRS, 'hand': NARRS, 'smell': NARRS}, pause={
    'hook': .15, 'suit': .1, 'kevin': .12, 'potatoes': .2, 'thump': .15, 'count': .15, 'smell': .55, 'glove': .25,
    'asleep': .35, 'hummed': .5, 'thirty': .3, 'roof': .3, 'plate': .3, 'reach': .2, 'bed': 1.6, 'son': .15, 'coffee': .3})
