"""Street crowd bed, the song while the speaker plays, station doors, cans, sirens."""
import sys
from importlib import import_module
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'reelkit/audio'))
sfx = import_module('sfx')

track = sfx.Track(__file__)
sr = 48000
g = track.get
murmur = g('crowd_murmur')
# crowd under every shot that has the Santas in it; room tone elsewhere
for a, b, gain in [('hook', 'penn', .38), ('ban', 'doors', .42), ('end', None, .36)]:
    track.bed(murmur, track.cut(a), track.cut(b) if b else track.total, gain)
track.bed(g('room_tone'), track.cut('empty'), track.cut('ban'), .3)
track.bed(g('room_tone'), track.cut('wake'), track.cut('end'), .26)

# the speaker: the real song (music/santacon/brightside.m4a, gitignored; fetch with yt-dlp), from "hit play" until the
# avenue is empty, and again under the last line. Starts 9 s in, one bar of the riff before the band comes in.
SONG = Path(__file__).resolve().parents[2]/'music/santacon/brightside.m4a'
def song(t_in, t_out, offset, gain, fin=.05, fout=1.0):
    x = sfx._decode(str(SONG), sr)[int(offset*sr):int((offset + t_out - t_in)*sr)]
    track.add(t_in, sfx.fade(x, fin, fout, sr), gain)
if SONG.exists():
    song(track.wt('speaker', r'^hit$', 2.2), track.cut('empty') + .25, 9.0, .62, fout=.35)
    song(track.wt('end', r'^headed$', 2.5), track.total, 57.0, .5, fin=.3, fout=.6)
else:
    print('sounds: no', SONG, '- speaker shots have no song')

def at(shot, frac, name, gain, **kw):
    a = track.cut(shot)
    track.add(a + frac*(track.end(shot)-a), g(name, **kw), gain*1.5)

at('hook', .0, 'whoosh_low_long', .2)
at('bagel', .62, 'ding_soft', .3)
at('kyle', .3, 'pop_cartoon', .25)
at('kyle', .72, 'tin_can_hit_01', .22)
at('pleather', .6, 'swish_02', .2)
at('logic', .0, 'ui_scratch_01', .3)
at('logic', .62, 'ding_soft', .3)
at('speaker', .1, 'creak_door_short_01', .25)
track.add(track.wt('turn', r'^turn$', .75), g('whoosh_mid'), .4)
track.add(track.wt('turn', r'^turn$', .75)+.15, g('boom_low'), .35)
at('grow', .35, 'tone_high_up_01', .22)
at('penn', .0, 'engine_low_hum_01', .22)
at('penn', .45, 'three_tone_01', .3)
at('empty', .08, 'whoosh_air', .16)
at('empty', .7, 'ding_soft', .3)
at('ban', .0, 'ui_scratch_02', .32)
at('ban', .45, 'sting_dissonant', .22)
at('cops', .0, 'siren_two_tone', .16)
for i in range(6):
    at('cops', .15+i*.13, f'tin_can_hit_0{i%3+1}', .25)
at('pile', .1, 'stones_01', .3)
at('pile', .45, 'boom_mid', .3)
at('cry', .1, 'tone_low_down_01', .25)
at('wave', .05, 'whoosh_low_long', .3)
at('wave', .75, 'thud_soft', .4)
at('doors', .0, 'three_tone_02', .3)
at('doors', .35, 'metal_door_slam', .4)
at('wake', .15, 'boing', .25)
at('mom', .05, 'honk_horn', .22)
at('mom', .6, 'ding_soft', .28)
at('basement', .7, 'retro_coin_01', .25)
at('rent', .2, 'hit_generic_01', .25)
at('stay', .3, 'pop_cartoon', .22)
at('end', .22, 'tin_can_hit_02', .22)
at('end', .88, 'whoosh_mid', .25)
track.whooshes(g=.05)
track.write()
