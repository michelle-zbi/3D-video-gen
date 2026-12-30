#!/usr/bin/env python3
"""SFX cues for __NAME__ -> audio/sfx.wav (the music bed is added later by mix_ig.sh).
   Get every sound through A.get() (rules: .claude/skills/make-reel/sound.md): the shared library first (assets/sfx/preview.html,
   sfx.find('door')), then the shared generated cache, and only then ElevenLabs from a gen= prompt (made once, reused by every reel).
   New synthesized sounds go in reelkit/audio/sfxgen.py LIBRARY (named + tagged), never inline here."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx
A = sfx.Track(__file__)
cut, end, wt, add, S = A.cut, A.end, A.wt, A.add, A.get     # cut('shot') = cut time; wt('shot', 'WORD') = when the word is spoken

A.bed(S('room_tone'), 0, A.total, .03)                      # never silent: a faint room tone (at .24 it reads as hiss)
A.whooshes()                                                # soft whoosh on every cut
add(cut('hook') + .1, S('pop_cartoon'), .4)                 # example cue
# add(wt('beat', 'CAR'), S('car_horn', gen='A small car horn, two short honks, outdoors', dur=1.2), .6)

A.write()
