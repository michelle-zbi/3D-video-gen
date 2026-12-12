#!/usr/bin/env python3
"""SFX cues for excuses -> audio/sfx.wav (the music bed is added later by mix_ig.sh).
   Get every sound through A.get() (rules: .claude/skills/make-reel/sound.md): the shared library first (assets/sfx/preview.html,
   sfx.find('door')), then the shared generated cache, and only then ElevenLabs from a gen= prompt (made once, reused by every reel).
   New synthesized sounds go in reelkit/audio/sfxgen.py LIBRARY (named + tagged), never inline here."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import sfx
A = sfx.Track(__file__)
cut, end, wt, add, S = A.cut, A.end, A.wt, A.add, A.get     # cut('shot') = cut time; wt('shot', 'WORD') = when the word is spoken

A.bed(S('room_tone'), 0, A.total, .24)                      # never silent: room tone under everything
A.whooshes()                                                # soft whoosh on every cut
for sound, gain, shots in [
    ('pop_cartoon', .41, 'hook pup name tutor specs price tray student seat reverse'),
    ('book_flip_01', .42, 'blank chew test back folder ask end'),
    ('ding_soft', .44, 'fractions bell swap score warning'),
    ('swish_02', .36, 'office zip line shrink look'),
    ('snore', .32, 'nap snore'),
    ('hit_generic_01', .28, 'problem rule panic save voice')]:
    for shot in shots.split():
        add(cut(shot) + .12, S(sound), gain)

A.write()
