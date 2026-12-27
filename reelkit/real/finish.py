"""Step 3 of the realistic renderer: lens glow, vignette and film grain on the Cycles frames, then the reel's captions on top.
    python3 reelkit/real/finish.py JOB RENDERED OUT.mp4 [--no-captions] [--grain 2.2] [--bloom .1]     needs numpy, pillow, ffmpeg
    python3 reelkit/real/finish.py JOB RENDERED OUTDIR --stills
"""
import argparse
import glob
import json
import os
import subprocess

import numpy as np
from PIL import Image, ImageChops, ImageFilter

ap = argparse.ArgumentParser()
ap.add_argument('job'), ap.add_argument('src'), ap.add_argument('out')
ap.add_argument('--stills', action='store_true'), ap.add_argument('--no-captions', action='store_true')
ap.add_argument('--grain', type=float, default=2.2), ap.add_argument('--bloom', type=float, default=.1)
a = ap.parse_args()
W, H = 1080, 1920
y, x = np.mgrid[0:H // 4, 0:W // 4].astype(np.float32)
r = np.hypot((x / (W / 4) - .5) * 1.1, (y / (H / 4) - .48) * 1.25)
vig = Image.fromarray((255 * (1 - .32 * np.clip((r - .38) / .5, 0, 1) ** 1.6)).astype(np.uint8)).resize((W, H), Image.BICUBIC).convert('RGB')


def frame(i, f):
    im = Image.open(f).convert('RGB')
    if im.size != (W, H):
        im = im.resize((W, H), Image.LANCZOS)
    info = json.load(open(f'{a.job}/frames/{i:05d}.json'))
    if info['blur'] > .3:  # whip pan
        im = im.filter(ImageFilter.GaussianBlur(info['blur']))
    # glow: only what is brighter than white paper, spread wide
    s = im.resize((W // 4, H // 4), Image.BOX).point(lambda v: max(0, v - 214) * 5)
    s = s.filter(ImageFilter.GaussianBlur(9))
    im = ImageChops.screen(im, s.resize((W, H), Image.BICUBIC).point(lambda v: int(v * a.bloom)))
    im = ImageChops.multiply(im, vig)
    if a.grain:
        g = np.random.default_rng(i).normal(128, a.grain, (H, W)).clip(0, 255).astype(np.uint8)
        im = ImageChops.add(im, Image.merge('RGB', [Image.fromarray(g)] * 3), 1, -128)
    if not a.no_captions:
        o = Image.open(f'{a.job}/overlay/{i:05d}.png').convert('RGBA')
        im.paste(o, (0, 0), o)
    return im


files = sorted(f for f in glob.glob(f'{a.src}/*.png') if '.part' not in f)
if a.stills:
    os.makedirs(a.out, exist_ok=True)
    for f in files:
        frame(int(os.path.basename(f)[:5]), f).save(f'{a.out}/{os.path.basename(f)}')
else:
    fps = json.load(open(f'{a.job}/job.json'))['fps']
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-',
                          '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', a.out], stdin=subprocess.PIPE)
    for f in files:
        p.stdin.write(frame(int(os.path.basename(f)[:5]), f).tobytes())
    p.stdin.close()
    if p.wait():
        raise SystemExit('ffmpeg failed')
print(f'{len(files)} frames -> {a.out}')
