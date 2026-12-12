"""Foley on motion beats; let the dog speak into a quiet room."""
import sys
from importlib import import_module
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'reelkit/audio'))
sfx = import_module('sfx')

track = sfx.Track(__file__)
track.bed(track.get('room_tone'), 0, track.total, .21)
for sound, gain, fraction, shots in [
    ('shimmer_sparkle', .23, .44, 'hook tutor swap'),
    ('book_flip_02', .32, .12, 'blank chew test folder ask end'),
    ('swish_02', .19, .06, 'excuse office board line nap look'),
    ('boing', .25, .16, 'pup stay student'),
    ('hit_generic_01', .23, .25, 'problem zip rule back'),
    ('ding_soft', .31, .24, 'name fractions bell score'),
    ('retro_coin_01', .17, .27, 'price tray'),
    ('snore', .25, .14, 'nap snore'),
    ('pop_cartoon', .25, .21, 'specs draw shrink seat warning'),
    ('children_giggling', .14, .12, 'bell end')]:
    for shot in shots.split():
        a=track.cut(shot)
        track.add(a+fraction*(track.end(shot)-a),track.get(sound),gain)
track.write()
