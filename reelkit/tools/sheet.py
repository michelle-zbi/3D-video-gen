#!/usr/bin/env python3
"""Contact sheet: tile frames into one image (used by review.sh, set_preview.sh, splat_sheet.sh).

    python3 reelkit/tools/sheet.py <out.png> --width 216 --cols 8 a.png b.png ...    # cols 'auto' = 10 above 24 tiles, else 8
Each tile is scaled to --width (height keeps the 9:16 frame aspect); empty cells are black."""
import argparse, subprocess


def sheet(out, files, width=216, cols=8):
    n = len(files)
    if cols == 'auto':
        cols = 10 if n > 24 else 8
    cols = int(cols); height = width * 16 // 9
    if n == 1:  # xstack needs two inputs
        return subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', files[0], '-vf', f'scale={width}:-1', out], check=True)
    args = [a for f in files for a in ('-i', f)]
    filt = ''.join(f'[{i}]scale={width}:-1[s{i}];' for i in range(n)) + ''.join(f'[s{i}]' for i in range(n))
    filt += f'xstack=inputs={n}:fill=black:layout=' + '|'.join(f'{(i % cols) * width}_{(i // cols) * height}' for i in range(n))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *args, '-filter_complex', filt, out], check=True)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('out'); ap.add_argument('files', nargs='+')
    ap.add_argument('--width', type=int, default=216); ap.add_argument('--cols', default='8')
    a = ap.parse_args(); sheet(a.out, a.files, a.width, a.cols)
