"""reelkit/timing.py — the one definition of reel timing for the Python tools (mirror of reelkit/timing.mjs).
A shot is on screen from its cut to the next cut; the cut leads the spoken line by CUT_LEAD, the first shot starts at 0."""
import json
import os

CUT_LEAD = 0.08


def load(story):
    """timing.json of a reel folder (or a path to the file)."""
    p = story if story.endswith('.json') else os.path.join(story, 'timing.json')
    return json.load(open(p))


def cut_time(lines, i):
    return 0.0 if i == 0 else lines[i]['start'] - CUT_LEAD


def cut_times(lines):
    return [cut_time(lines, i) for i in range(len(lines))]


def shot_index(lines, t):
    idx = 0
    for i in range(len(lines)):
        if t >= cut_time(lines, i):
            idx = i
    return idx


def shot_at(lines, t):
    """Name of the shot on screen at t ('' when there are no lines)."""
    return lines[shot_index(lines, t)]['shot'] if lines else ''


def shots(lines, total):
    """[{name, start (cut), end (next cut or total)}] for every line."""
    c = cut_times(lines)
    return [dict(name=l['shot'], start=c[i], end=c[i + 1] if i + 1 < len(c) else total) for i, l in enumerate(lines)]
