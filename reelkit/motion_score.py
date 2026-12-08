#!/usr/bin/env python3
"""Score a rendered reel's motion per 0.5 s window and flag weak (static) moments.
Usage: reelkit/motion_score.py <video.mp4> [timing.json]
Mean absolute frame difference (downscaled gray). Windows below 40% of the median are flagged, with the shot name if timing.json is given.
Fix flagged moments with a push-in, a sub-cut, a zoom kick or a pop-in overlay.
check.py imports the constants and window_scores() from here, so both always measure motion the same way."""
import sys, subprocess, json
import numpy as np
from timing import shot_at   # reelkit/timing.py

W, H, FPS = 90, 160, 30      # analysis size (gray) and frame rate
WEAK_FRAC = 0.40             # a 0.5 s window is weak below 40% of the median


def frame_diffs(frames):
    """Mean absolute difference between consecutive gray frames (n, H, W) -> (n-1,)."""
    return np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2))


def window_scores(d, fps=FPS):
    """Mean frame difference per 0.5 s window, and their median."""
    win = int(fps) // 2
    sc = [d[i:i + win].mean() for i in range(0, len(d), win)]
    return sc, float(np.median(sc))


def main(vid, timing_path=None):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', vid, '-vf', f'scale={W}:{H},format=gray', '-f', 'rawvideo', '-'],
                         capture_output=True, check=True).stdout
    fr = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)
    sc, med = window_scores(frame_diffs(fr))
    lines = json.load(open(timing_path))['lines'] if timing_path else []
    weak = [(i * .5, s) for i, s in enumerate(sc) if s < WEAK_FRAC * med]
    print(f'motion median {med:.2f}  windows {len(sc)}  weak {len(weak)}  score {100 * (1 - len(weak) / max(1, len(sc))):.0f}/100')
    for t, s in weak:
        print(f'  {t:6.1f}s  {s:5.2f}  {shot_at(lines, t)}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
