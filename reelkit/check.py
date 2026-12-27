#!/usr/bin/env python3
"""Pre-send QA for a finished reel: catch weak reels before anyone sees them.

Usage:
  reelkit/check.py <video.mp4> <story_dir> [--out <dir>] [--quiet]
  reelkit/check.sh  <video.mp4> <story_dir> [--out <dir>]

  e.g. reelkit/check.py ~/Desktop/stole-the-car.mp4 steal

Reads <story>/timing.json (shot cuts), voice.json (whisper word times), voice.wav.
Writes into <story>/check/ (or --out): report.md, report.json, sheet.png (one mid-shot frame per
shot, labelled), hook_0.0/0.5/1.0.png (full-res opening frames), loop.png (last frame | first frame).
Never touches the video or the story files. Exit code: 0 pass/warn, 1 any fail, 2 bad input.

Checks (each gets a number and pass/warn/fail; the score /100 is the weighted sum, warn = half):
  length      45-130 s ideal (top story refs run 100-127 s); warn > 130 or < 20, fail > 180
  cuts        timing.json cuts + ffmpeg scene changes (scene > 0.3); avg shot, longest stretch without a cut
  motion      mean frame diff per 0.5 s (same method as motion_score.py); windows < 40% of median are weak,
              grouped into spans and named by shot
  hook        first-frame contrast / edge density / saturation vs the reel's own mid-shot frames,
              plus motion in the first second
  loop        last frame vs first frame difference, compared to a typical in-reel cut
  loudness    integrated LUFS (target -14) + true peak (<= -1 dBTP) of the final mix
  silence     gaps > 0.9 s in voice.wav (beats that timing.json leaves room for are marked intentional)
  black/freeze  ffmpeg blackdetect + held frames (zero motion >= 0.5 s)
  captions    samples mid-word frames, looks for white text with a dark outline in y 900-1450
  file        1080x1920, 30 fps, h264 yuv420p, faststart, size; <name>-preview.mp4 < 30 MB if present
  occlusion   10 fps scan, WARN only (dark scenes and full-screen cards look the same as a blocked lens, so look at the frame): when >= 72% of the frame is flat (no gradient), or >= 90% is one colour after a blur (textured
              wall/carpet over the lens), for >= 0.4 s = camera inside/against geometry; WARN >= 65% flat / 85% one colour,
              or fully blocked for only 0.1-0.4 s (something sweeps across the lens)
After reading the report, an LLM reviewer should Read check/sheet.png, the hook_*.png frames and loop.png.
Pure ffmpeg + numpy + stdlib; one decode pass of the video (~10-20 s for a 2-min reel)."""
import sys, os, json, re, struct, subprocess, tempfile, argparse, time
import numpy as np
from timing import cut_times   # reelkit/timing.py: the shared cut rule

from motion_score import W as MW, H as MH, WEAK_FRAC, frame_diffs, window_scores   # same motion method as motion_score.py
SW, SH = 540, 960         # sampled frames for captions / hook metrics / contact sheet
FONT = next((f for f in ['/System/Library/Fonts/Helvetica.ttc', '/System/Library/Fonts/SFNS.ttf',
                         '/Library/Fonts/Arial.ttf'] if os.path.exists(f)), None)
PASS, WARN, FAIL, INFO = 'pass', 'warn', 'fail', 'info'
FACTOR = {PASS: 1.0, INFO: 1.0, WARN: 0.5, FAIL: 0.0}


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, **kw)


def ffprobe(path):
    r = run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], check=True)
    return json.loads(r.stdout)


def faststart(path):
    """True if the moov atom comes before mdat (top-level atom walk)."""
    try:
        with open(path, 'rb') as f:
            while True:
                h = f.read(8)
                if len(h) < 8: return None
                size, typ = struct.unpack('>I4s', h)
                if size == 1: size = struct.unpack('>Q', f.read(8))[0]; f.seek(size - 16, 1)
                elif size == 0: return None
                else: f.seek(size - 8, 1)
                if typ == b'moov': return True
                if typ == b'mdat': return False
    except OSError:
        return None


def fmt_t(t): return f'{t:5.1f}s'


class Report:
    def __init__(self): self.checks = []; self.fixes = []

    def add(self, key, title, verdict, value, detail='', weight=0):
        self.checks.append(dict(key=key, title=title, verdict=verdict, value=value, detail=detail, weight=weight))

    def fix(self, impact, text): self.fixes.append((impact, text))

    def score(self):
        tw = sum(c['weight'] for c in self.checks)
        return round(100 * sum(c['weight'] * FACTOR[c['verdict']] for c in self.checks) / max(tw, 1))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('video'); ap.add_argument('story'); ap.add_argument('--out'); ap.add_argument('--quiet', action='store_true')
    a = ap.parse_args()
    T0 = time.time()
    video, story = os.path.abspath(os.path.expanduser(a.video)), os.path.abspath(os.path.expanduser(a.story))
    if not os.path.isfile(video): sys.exit(f'no video {video}')
    if not os.path.isfile(os.path.join(story, 'timing.json')): sys.exit(f'no timing.json in {story}')
    out = os.path.abspath(os.path.expanduser(a.out)) if a.out else os.path.join(story, 'check')
    os.makedirs(out, exist_ok=True)
    R = Report()

    # ---------- inputs ----------
    timing = json.load(open(os.path.join(story, 'timing.json')))
    lines = timing['lines']
    words = []
    vj = os.path.join(story, 'voice.json')
    if os.path.exists(vj):
        for s in json.load(open(vj)).get('segments', []):
            for w in s.get('words', []): words.append((w['word'].strip(), float(w['start']), float(w['end'])))
    pr = ffprobe(video)
    vs = next(s for s in pr['streams'] if s['codec_type'] == 'video')
    aus = next((s for s in pr['streams'] if s['codec_type'] == 'audio'), None)
    dur = float(pr['format']['duration'])
    num, den = (int(x) for x in vs['r_frame_rate'].split('/')); fps = num / den if den else 30.0
    W, H = int(vs['width']), int(vs['height'])

    cuts = cut_times(lines)
    # pauses the script plans between lines (>= 0.6 s) count as intentional beats
    designed = [(lines[i]['end'], lines[i + 1]['start']) for i in range(len(lines) - 1)
                if lines[i + 1]['start'] - lines[i]['end'] >= 0.6]
    in_beat = lambda t0, t1: any(a0 - 0.4 < t1 and t0 < b0 + 0.4 for a0, b0 in designed)
    ends = cuts[1:] + [dur]
    shots = [dict(name=l['shot'], start=c, end=e) for l, c, e in zip(lines, cuts, ends)]

    def shot_at(t):
        n = shots[0]['name'] if shots else ''
        for s in shots:
            if s['start'] <= t: n = s['name']
        return n

    def shot_span(t0, t1):
        names = []
        for s in shots:
            if s['end'] > t0 and s['start'] < t1 and s['name'] not in names: names.append(s['name'])
        return '/'.join(names) or shot_at(t0)

    # sampled frame times: hook, shot mids, caption words
    mids = [(s['start'] + s['end']) / 2 for s in shots]
    cap_words = [w for w in words if w[2] - w[1] >= 0.12 and w[1] > 0.3 and w[2] < dur - 0.2]
    if len(cap_words) > 40: cap_words = [cap_words[int(i * len(cap_words) / 40)] for i in range(40)]
    cap_times = [(w[1] + w[2]) / 2 for w in cap_words]
    want = {}
    for tag, ts in (('hook', [0.0, 0.5, 1.0]), ('mid', mids), ('cap', cap_times)):
        for i, t in enumerate(ts):
            fn = min(int(round(t * fps)), max(0, int(dur * fps) - 2))
            want.setdefault(fn, []).append((tag, i))
    fnums = sorted(want)

    # ---------- one decode pass: motion frames + sampled frames + black/scene detection ----------
    tmp = tempfile.mkdtemp(prefix='reelcheck_')
    selfile, scenefile = os.path.join(tmp, 'sel.rgb'), os.path.join(tmp, 'scene.txt')
    sel = '+'.join(f'eq(n,{n})' for n in fnums)
    fc = (f"[0:v]split=3[a][b][c];[a]scale={MW}:{MH},format=gray[m];"
          f"[b]select='{sel}',scale={SW}:{SH},format=rgb24[s];"
          f"[c]scale=270:480,blackdetect=d=0.1:pix_th=0.10:pic_th=0.98,"
          f"select='gt(scene,0.3)',metadata=print:file={scenefile}[x]")
    r = run(['ffmpeg', '-hide_banner', '-nostats', '-i', video, '-filter_complex', fc,
             '-map', '[m]', '-f', 'rawvideo', 'pipe:1',
             '-map', '[s]', '-fps_mode', 'passthrough', '-f', 'rawvideo', selfile,
             '-map', '[x]', '-f', 'null', '-'])
    if r.returncode: sys.exit('ffmpeg decode failed:\n' + r.stderr.decode()[-2000:])
    err = r.stderr.decode(errors='replace')
    fr = np.frombuffer(r.stdout, np.uint8).reshape(-1, MH, MW).astype(np.float32)
    selraw = np.fromfile(selfile, np.uint8)
    nsel = selraw.size // (SW * SH * 3)
    selfr = selraw[:nsel * SW * SH * 3].reshape(nsel, SH, SW, 3)
    frames = {}
    for k, n in enumerate(fnums[:nsel]):
        for tag, i in want[n]: frames[(tag, i)] = selfr[k]
    scene_times = [float(m) for m in re.findall(r'pts_time:([0-9.]+)', open(scenefile).read())] if os.path.exists(scenefile) else []
    blacks = [(float(s), float(e)) for s, e in re.findall(r'black_start:([0-9.]+) black_end:([0-9.]+)', err)]
    for f in (selfile, scenefile):
        if os.path.exists(f): os.remove(f)
    os.rmdir(tmp) if not os.listdir(tmp) else None

    # ---------- file ----------
    size_mb = os.path.getsize(video) / 1e6
    fs = faststart(video)
    probs = []
    draft = (W, H) == (540, 960)   # render_fast --draft (half-res, 15 fps): not a delivery problem
    if (W, H) != (1080, 1920) and not draft: probs.append(f'{W}x{H} not 1080x1920')
    if abs(fps - 30) > 0.5 and fps < 24 and not draft: probs.append(f'{fps:.2f} fps')
    if vs.get('codec_name') != 'h264': probs.append(f"codec {vs.get('codec_name')}")
    if vs.get('pix_fmt') != 'yuv420p': probs.append(f"pix_fmt {vs.get('pix_fmt')}")
    if fs is False: probs.append('moov after mdat (no faststart)')
    if aus is None: probs.append('no audio stream')
    elif aus.get('codec_name') != 'aac': probs.append(f"audio {aus.get('codec_name')}")
    stem = os.path.splitext(video)[0]
    prev = stem + '-preview.mp4'
    prev_txt = ''
    if os.path.exists(prev):
        pmb = os.path.getsize(prev) / 1e6
        pp = ffprobe(prev); pdur = float(pp['format']['duration'])
        prev_txt = f'; preview {pmb:.1f} MB {pdur:.1f}s'
        if pmb >= 30: probs.append(f'preview {pmb:.1f} MB >= 30 MB')
        if abs(pdur - dur) > 0.5: probs.append(f'preview length {pdur:.1f}s != {dur:.1f}s')
        if faststart(prev) is False: probs.append('preview not faststart')
    else:
        prev_txt = '; no -preview.mp4 next to it'
    big = size_mb > 250
    v = FAIL if any(p.startswith(('1', 'codec', 'pix', 'no audio')) for p in probs) else WARN if (probs or big) else PASS
    R.add('file', 'File / format', v, f'{W}x{H} {fps:.0f}fps {vs.get("codec_name")} {vs.get("pix_fmt")} {size_mb:.0f} MB',
          ('faststart ' + ('yes' if fs else 'NO' if fs is False else '?')) + prev_txt + ('; ' + '; '.join(probs) if probs else '')
          + ('; master > 250 MB, slow to upload' if big else ''), 5)
    for p in probs: R.fix(5, f'file: {p} - re-export with mix_ig.sh settings (-pix_fmt yuv420p -movflags +faststart)')

    # ---------- length ----------
    v = FAIL if dur > 180 else WARN if dur > 130 or dur < 20 else PASS if dur >= 45 else WARN if dur < 30 else PASS
    R.add('length', 'Length', v, f'{dur:.1f} s', 'ideal 45-130 s, warn > 130, fail > 180', 10)
    if v != PASS:
        R.fix(12 * (1 - FACTOR[v]), f'length {dur:.0f}s - trim to <= 130 s: cut the weakest lines / merge setup beats'
              if dur > 130 else f'length {dur:.0f}s is short - fine for a gag, but 45 s+ earns more watch time')

    # ---------- cuts ----------
    nshots = len(shots)
    shot_lens = [s['end'] - s['start'] for s in shots]
    longest = max(range(nshots), key=lambda i: shot_lens[i])
    allcuts = sorted(set([round(c, 2) for c in cuts] + [round(t, 2) for t in scene_times]))
    merged = []
    for c in allcuts:
        if not merged or c - merged[-1] > 0.25: merged.append(c)
    stretches = [(merged[i], (merged[i + 1] if i + 1 < len(merged) else dur)) for i in range(len(merged))]
    lstretch = max(stretches, key=lambda s: s[1] - s[0])
    lsl = lstretch[1] - lstretch[0]
    avg = dur / max(nshots, 1)
    avg_vis = dur / max(len(merged), 1)
    long_shots = [(s['name'], s['end'] - s['start'], s['start']) for s in shots if s['end'] - s['start'] > 3.0]
    v = PASS
    if avg_vis > 2.5 or lsl > 4.0: v = WARN
    if avg_vis > 3.5 or lsl > 6.0: v = FAIL
    R.add('cuts', 'Cut rate', v,
          f'{nshots} shots (avg {avg:.2f}s), {len(scene_times)} scene changes, {len(merged)} visual cuts (avg {avg_vis:.2f}s)',
          f"longest shot '{shots[longest]['name']}' {shot_lens[longest]:.2f}s; longest stretch without any cut "
          f"{lsl:.2f}s at {lstretch[0]:.1f}-{lstretch[1]:.1f}s ({shot_span(*lstretch)}); "
          f"shots > 3 s: {len(long_shots)}", 15)
    for name, L, st in sorted(long_shots, key=lambda x: -x[1])[:4]:
        # only nag about long shots that have no scene-change sub-cut inside them
        inner = [t for t in scene_times if st + 0.3 < t < st + L - 0.3]
        if not inner: R.fix(min(6, 1 + 1.5 * (L - 2.5)), f"shot '{name}' {st:.1f}-{st + L:.1f}s runs {L:.1f}s with no sub-cut -> split it with a reaction/insert cut")

    # ---------- motion ----------
    d = frame_diffs(fr) if len(fr) > 1 else np.zeros(1)
    sc, med = window_scores(d, int(round(fps)) or 30); sc = np.array(sc)
    weak = [i for i, s in enumerate(sc) if s < WEAK_FRAC * med]
    spans = []
    for i in weak:
        if spans and spans[-1][1] == i - 1: spans[-1][1] = i
        else: spans.append([i, i])
    spans = [(a0 * 0.5, (b0 + 1) * 0.5, float(sc[a0:b0 + 1].mean())) for a0, b0 in spans]
    mscore = 100 * (1 - len(weak) / max(1, len(sc)))
    static_shots = []
    for s in shots:
        i0, i1 = int(s['start'] * fps), max(int(s['start'] * fps) + 1, int(s['end'] * fps) - 1)
        m = float(d[i0 + 1:i1].mean()) if i1 - i0 > 2 else med  # exclude the cut frame itself
        s['motion'] = m
        if m < WEAK_FRAC * med: static_shots.append(s)
    v = PASS if mscore >= 90 else WARN if mscore >= 75 else FAIL
    blocks = ' ▁▂▃▄▅▆▇█'
    spark = ''.join(blocks[min(8, int(8 * s / (2 * med)) if med else 0)] for s in sc)
    R.add('motion', 'Motion', v, f'score {mscore:.0f}/100, median {med:.2f}, {len(weak)}/{len(sc)} weak windows',
          (f'{len(spans)} weak spans; static shots: ' + (', '.join(f"'{s['name']}'" for s in static_shots) or 'none')), 15)
    R.spark = spark
    for t0, t1, m in sorted(spans, key=lambda s: -(s[1] - s[0]))[:6]:
        R.fix(min(6, 1 + 2 * (t1 - t0)), f"shot '{shot_span(t0, t1)}' {t0:.1f}-{t1:.1f}s static (motion {m:.2f} vs median {med:.2f})"
              f" -> add push-in / sub-cut / zoom kick / pop-in")

    # ---------- hook ----------
    def metrics(img):
        f = img.astype(np.float32)
        y = 0.299 * f[..., 0] + 0.587 * f[..., 1] + 0.114 * f[..., 2]
        gx = np.abs(np.diff(y, axis=1))[:-1]; gy = np.abs(np.diff(y, axis=0))[:, :-1]
        g = np.hypot(gx, gy)
        mx, mn = f.max(-1), f.min(-1)
        sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
        # centre region (where a face/figure/title should be)
        c = g[SH // 5:SH * 4 // 5, SW // 6:SW * 5 // 6]
        return dict(contrast=float(y.std()), edges=float((g > 24).mean()), centre_edges=float((c > 24).mean()),
                    sat=float(sat.mean()), bright=float(y.mean()))
    hook = {t: metrics(frames[('hook', i)]) for i, t in enumerate([0.0, 0.5, 1.0]) if ('hook', i) in frames}
    midm = [metrics(frames[('mid', i)]) for i in range(len(mids)) if ('mid', i) in frames]
    ref_edges = float(np.median([m['edges'] for m in midm])) if midm else 0.05
    ref_con = float(np.median([m['contrast'] for m in midm])) if midm else 40
    ref_sat = float(np.median([m['sat'] for m in midm])) if midm else 0.3
    pct = 100 * np.mean([m['edges'] + m['contrast'] / 1000 < hook[0.0]['edges'] + hook[0.0]['contrast'] / 1000 for m in midm]) if midm and 0.0 in hook else 0
    for i, t in enumerate([0.0, 0.5, 1.0]):
        p = os.path.join(out, f'hook_{t:.1f}.png')
        run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{t}', '-i', video, '-frames:v', '1', '-update', '1', p])
    h0 = hook.get(0.0, dict(contrast=0, edges=0, centre_edges=0, sat=0, bright=0))
    first_motion = float(sc[:2].mean()) if len(sc) else 0
    k = min(len(fr) - 1, int(0.3 * fps))
    flash = float(fr[0].mean() - fr[k].mean()) if len(fr) > k else 0.0
    issues = []
    if h0['edges'] < 0.6 * ref_edges or h0['edges'] < 0.02: issues.append('first frame is low-detail')
    if h0['contrast'] < 0.6 * ref_con or h0['contrast'] < 25: issues.append('first frame is low-contrast')
    if h0['bright'] < 12: issues.append('first frame is nearly black')
    if abs(flash) > 40: issues.append(f"opens on a {'white flash' if flash > 0 else 'fade from black'} (frame 0 luma {fr[0].mean():.0f} vs {fr[k].mean():.0f} at 0.3 s)")
    if h0['centre_edges'] < 0.5 * h0['edges']: issues.append('centre of first frame is empty (no figure/title)')
    if first_motion < WEAK_FRAC * med: issues.append('first second is static')
    first_word = words[0][1] if words else None
    if first_word is not None and first_word > 0.6: issues.append(f'voice starts late ({first_word:.2f}s)')
    v = FAIL if len(issues) >= 2 or 'first frame is nearly black' in issues else WARN if issues else PASS
    R.add('hook', 'Hook (first second)', v,
          f"frame0 edges {h0['edges']:.3f} (reel median {ref_edges:.3f}), contrast {h0['contrast']:.0f} ({ref_con:.0f}), "
          f"sat {h0['sat']:.2f} ({ref_sat:.2f}); detail percentile {pct:.0f}",
          ('; '.join(issues) or 'first frame has above-typical detail') + f"; first-second motion {first_motion:.2f}"
          + "; read: " + ', '.join(os.path.join(out, f'hook_{t:.1f}.png') for t in (0.0, 0.5, 1.0)), 15)
    if issues:
        R.fix(15 * (1 - FACTOR[v]) + 2, 'hook: ' + '; '.join(issues) + ' -> frame 0 must be the most striking frame (close-up face/figure or big title),'
              ' no fade/flash-in, action already moving')

    # ---------- loop ----------
    first, last = fr[0], fr[-1]
    loop_diff = float(np.abs(last - first).mean())
    best_tail = float(min(np.abs(fr[-k] - first).mean() for k in range(1, min(int(fps * 0.5), len(fr)) + 1)))
    cut_jumps = [float(d[int(round(c * fps)) - 1]) for c in cuts[1:] if 0 < int(round(c * fps)) - 1 < len(d)]
    cut_jumps = [j for j in cut_jumps if j > 1.5 * med] or cut_jumps
    typ_cut = float(np.median(cut_jumps)) if cut_jumps else 30.0
    if loop_diff <= max(3 * med, 0.35 * typ_cut): v, note = PASS, 'last frame flows into first (seamless)'
    elif loop_diff <= 1.25 * typ_cut: v, note = PASS, 'loop reads like a normal cut'
    else: v, note = WARN, 'loop seam is a harder jump than any typical cut'
    lp = os.path.join(out, 'loop.png')
    run(['ffmpeg', '-loglevel', 'error', '-y', '-sseof', '-0.1', '-i', video, '-ss', '0', '-i', video, '-filter_complex',
         f'[0:v]scale={SW // 2}:{SH // 2}[l];[1:v]trim=end_frame=1,scale={SW // 2}:{SH // 2}[f];[l][f]hstack', '-frames:v', '1', '-update', '1', lp])
    R.add('loop', 'Loop (last -> first)', v, f'seam diff {loop_diff:.1f} (best of last 0.5 s {best_tail:.1f}); typical cut {typ_cut:.1f}',
          f'{note}; read: {lp} (last | first)', 5)
    if v != PASS: R.fix(2.5, f'loop: last frame differs a lot from the first (diff {loop_diff:.0f} vs typical cut {typ_cut:.0f}) -> end on the opening framing or a line that runs back into the hook')

    # ---------- loudness ----------
    r = run(['ffmpeg', '-hide_banner', '-nostats', '-i', video, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'])
    e = r.stderr.decode(errors='replace')
    summ = e[e.rfind('Summary:'):] if 'Summary:' in e else ''
    mI = re.search(r'I:\s+(-?[0-9.]+|-inf) LUFS', summ); mP = re.search(r'Peak:\s+(-?[0-9.]+|-inf) dBFS', summ)
    lufs = float(mI.group(1)) if mI and mI.group(1) != '-inf' else None
    tp = float(mP.group(1)) if mP and mP.group(1) != '-inf' else None
    if lufs is None: v = FAIL
    else:
        v = PASS
        if abs(lufs + 14) > 1.0 or (tp is not None and tp > -1.0): v = WARN
        if abs(lufs + 14) > 3.0 or (tp is not None and tp > 0.0): v = FAIL
    R.add('loudness', 'Loudness', v, f"{lufs if lufs is not None else 'n/a'} LUFS, true peak {tp if tp is not None else 'n/a'} dBTP",
          'target -14 LUFS (+/-1), true peak <= -1 dBTP', 10)
    if v != PASS:
        if lufs is not None and abs(lufs + 14) <= 1.0:
            R.fix(10 * (1 - FACTOR[v]) + 1, f'true peak {tp} dBTP over -1 (AAC overshoot after the limiter) -> lower the final alimiter to ~0.84 (-1.5 dB) or loudnorm TP=-1.5')
        else:
            R.fix(10 * (1 - FACTOR[v]) + 1, f'loudness {lufs} LUFS / TP {tp} dBTP -> remaster with reelkit/mix_ig.sh (loudnorm I=-14:TP=-1)')

    # ---------- silence gaps in voice ----------
    vw = os.path.join(story, 'voice.wav')
    gaps, beats = [], []
    if os.path.exists(vw):
        r = run(['ffmpeg', '-hide_banner', '-nostats', '-i', vw, '-af', 'silencedetect=noise=-40dB:d=0.9', '-f', 'null', '-'])
        e = r.stderr.decode(errors='replace')
        ss = [float(x) for x in re.findall(r'silence_start: (-?[0-9.]+)', e)]
        se = [float(x) for x in re.findall(r'silence_end: ([0-9.]+)', e)]
        vdur = float(ffprobe(vw)['format']['duration'])
        for i, s0 in enumerate(ss):
            s1 = se[i] if i < len(se) else vdur
            s0 = max(0.0, s0)
            if s0 < 0.05 or s1 >= vdur - 0.05: continue  # leading / trailing silence handled by hook/loop
            beat = in_beat(s0, s1)
            (beats if beat else gaps).append((s0, s1))
        tail = dur - (words[-1][2] if words else vdur)
    else:
        tail = 0
    longest_gap = max([b - a for a, b in gaps], default=0)
    v = PASS if not gaps else WARN if len(gaps) <= 2 and longest_gap < 1.5 else FAIL
    det = '; '.join(f"{a:.1f}-{b:.1f}s ({b - a:.1f}s, {shot_at((a + b) / 2)})" for a, b in gaps) or 'no unplanned gaps'
    if beats: det += '; intentional beats: ' + ', '.join(f"{a:.1f}s ({b - a:.1f}s, {shot_at((a + b) / 2)})" for a, b in beats)
    if tail > 2.0: det += f'; {tail:.1f}s after the last word'
    R.add('silence', 'Voice gaps', v if os.path.exists(vw) else WARN, f'{len(gaps)} unplanned gaps > 0.9 s, {len(beats)} planned beats', det, 8)
    for a0, b0 in gaps:
        R.fix(1 + 2 * (b0 - a0), f"dead air {a0:.1f}-{b0:.1f}s ({b0 - a0:.1f}s) in '{shot_at((a0 + b0) / 2)}' -> tighten the voice clip or fill with an SFX hit")
    if tail > 2.0: R.fix(2, f'{tail:.1f}s of video after the last word -> shorten the tail for a cleaner loop')

    # ---------- black / frozen ----------
    tiny = max(0.05, 0.02 * med)
    frozen, i = [], 0
    while i < len(d):
        if d[i] < tiny:
            j = i
            while j < len(d) and d[j] < tiny: j += 1
            if (j - i) / fps >= 0.5: frozen.append(((i + 1) / fps, (j + 1) / fps))
            i = j
        else: i += 1
    frozen = [(a0, b0) for a0, b0 in frozen if not any(c0 - 0.1 <= a0 and b0 <= c1 + 0.1 for c0, c1 in blacks)]
    planned = [(a0, b0) for a0, b0 in blacks + frozen if in_beat(a0, b0) and a0 >= 0.1]
    blacks = [x for x in blacks if x not in planned]; frozen = [x for x in frozen if x not in planned]
    bad_black = [(a0, b0) for a0, b0 in blacks if a0 < 0.1 or b0 > dur - 0.1 or b0 - a0 > 0.5]
    items = [f"planned beat {a0:.2f}-{b0:.2f}s ({shot_at(a0)}, intentional)" for a0, b0 in planned] + [f"black {a0:.2f}-{b0:.2f}s ({shot_at(a0)})" for a0, b0 in blacks] + \
            [f"frozen {a0:.2f}-{b0:.2f}s ({shot_at(a0)})" for a0, b0 in frozen]
    v = FAIL if any(a0 < 0.1 for a0, _ in blacks) or any(b0 - a0 > 1.5 for a0, b0 in frozen) \
        else WARN if bad_black or frozen else PASS
    R.add('blackfreeze', 'Black / frozen frames', v, f'{len(blacks)} black, {len(frozen)} frozen (>= 0.5 s), {len(planned)} planned',
          '; '.join(items) or 'none (short black flashes < 0.5 s count as intentional)', 7)
    for a0, b0 in frozen: R.fix(min(7, 2 + 2 * (b0 - a0)), f"frozen picture {a0:.1f}-{b0:.1f}s in '{shot_at(a0)}' -> check render (dropped frames?) or add motion")
    for a0, b0 in bad_black: R.fix(7 if a0 < 0.1 else 3, f"black {a0:.1f}-{b0:.1f}s -> remove unless it is a deliberate beat")

    # ---------- camera inside / against geometry ----------
    # 10 fps (5 fps missed a 0.2 s pillar wipe in santacon at 38 s), 108x192 RGB. A frame is "blocked" when most of it (caption band excluded) has almost no gradient: the camera sits
    # inside a mesh, against a wall/curtain/body, or a big object fills the lens. Pure black (planned beats, handled above) is skipped.
    OW, OH, OF = 108, 192, 10
    raw = run(['ffmpeg', '-v', 'error', '-i', video, '-vf', f'fps={OF},scale={OW}:{OH}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout
    ofr = np.frombuffer(raw, np.uint8)[:len(raw) // (OW * OH * 3) * OW * OH * 3].reshape(-1, OH, OW, 3).astype(np.float32)
    omask = np.ones((OH - 1, OW - 1), bool); omask[int(OH * .66):int(OH * .80)] = False
    flat_f, lum_f = [], []
    # one-colour test: a TEXTURED surface over the lens (plaster wall, wallpaper, carpet) has gradient everywhere, so the flat
    # test above misses it. Box-blur 4x4 to kill the texture, then count pixels within 22 RGB of the frame's median colour.
    # Tuned 2026-11-26: brown wall at pilgrim 22 s = 1.00; worst real shots (night street, candle insert, white flash) <= 0.82.
    umask = np.ones((OH // 4, OW // 4), bool); umask[int(OH // 4 * .66):int(OH // 4 * .80)] = False
    for f in ofr:
        g = f.mean(-1); e = np.abs(np.diff(g, axis=1))[:-1, :] + np.abs(np.diff(g, axis=0))[:, :-1]
        sb = f.reshape(OH // 4, 4, OW // 4, 4, 3).mean((1, 3))[umask]; u = float((np.sqrt(((sb - np.median(sb, 0)) ** 2).sum(-1)) < 22).mean())
        lum = float(g.mean())
        # a frame counts as blocked by whichever test is worse, mapped onto the flat scale (uniform .90 -> .72, .85 -> .65)
        uf = 0 if lum > 200 else (.72 + (u - .90) * 1.4 if u >= .90 else .65 + (u - .85) * 1.4 if u >= .85 else 0)
        flat_f.append(max(float((e[omask] < 3).mean()), uf)); lum_f.append(lum)
    # Strong: >= 72% of the frame flat for >= 0.4 s (camera in a mesh / against a body or curtain / prop over the lens; tuned on
    # reels/thankful, where every such span was >= 72%). WARN: >= 65% (busy-but-dim inserts such as a sign on wallpaper sit ~60-65%).
    BLOCK, SOFT = 0.72, 0.65
    def spans(th, lo=.4, hi=1e9):
        out, i = [], 0
        while i < len(flat_f):
            if flat_f[i] >= th and lum_f[i] >= 2:
                j = i
                while j < len(flat_f) and flat_f[j] >= th and lum_f[j] >= 2: j += 1
                if lo - 1e-6 <= (j - i) / OF < hi: out.append((i / OF, j / OF, max(flat_f[i:j])))
                i = j
            else: i += 1
        return out
    blocked = spans(BLOCK); soft = [x for x in spans(SOFT) if not any(a0 <= x[0] < b0 or x[0] <= a0 < x[1] for a0, b0, _ in blocked)]
    # brief: fully blocked for 0.1-0.4 s (something sweeps across the lens mid-move). Visible as a flash of nothing: WARN, look at it.
    brief = spans(BLOCK, .1, .4)
    # never FAIL: on figuring, dunesday, homeforxmas and deadbulb every blocked span was a dark scene or a flat card on purpose
    v = WARN if blocked or soft or brief else PASS
    R.add('occlusion', 'Lens possibly blocked (look at the frames)', v, f'{len(blocked)} spans >= {BLOCK:.0%} flat, {len(soft)} spans >= {SOFT:.0%} (each >= 0.4 s), {len(brief)} brief (0.1-0.4 s)',
          '; '.join([f"flat frame at t={a0:.1f}-{b0:.1f}s, camera inside geometry or a flat/dark shot on purpose ({shot_span(a0, b0)}, {m:.0%} flat)" for a0, b0, m in blocked] +
                    [f"mostly flat frame at t={a0:.1f}-{b0:.1f}s ({shot_span(a0, b0)}, {m:.0%} flat; look at it)" for a0, b0, m in soft] +
                    [f"lens blocked briefly at t={a0:.1f}-{b0:.1f}s ({shot_span(a0, b0)}, {m:.0%} flat)" for a0, b0, m in brief]) or 'none', 10)
    for a0, b0, m in brief: R.fix(5, f"lens blocked for {b0 - a0:.1f}s at t={a0:.1f}s in '{shot_span(a0, b0)}' -> something sweeps across the camera (pillar, wall, body); move the camera path or the object")
    for a0, b0, m in blocked: R.fix(5, f"flat frame at t={a0:.1f}-{b0:.1f}s in '{shot_span(a0, b0)}' -> look at it; if a mesh fills the lens, move the camera off it or hide the occluder. A dark scene or full-screen card is fine")
    for a0, b0, m in soft: R.fix(3, f"mostly flat frame at t={a0:.1f}-{b0:.1f}s in '{shot_span(a0, b0)}' -> check for a prop/body over the lens")

    # one labelled frame per span, so the reviewer looks at the picture instead of trusting the number
    for f in os.listdir(out):
        if re.fullmatch(r'blocked_[\d.]+s\.jpg', f): os.remove(os.path.join(out, f))
    looks = []
    for a0, b0, _ in sorted(blocked + soft + brief)[:12]:
        p = os.path.join(out, f'blocked_{a0:.1f}s.jpg'); looks.append(p)
        run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{(a0 + b0) / 2:.2f}', '-i', video, '-frames:v', '1', '-vf', 'scale=540:-1', '-update', '1', p])
    if looks: R.checks[-1]['detail'] += '; read: ' + ', '.join(looks)

    # ---------- captions ----------
    def caption_px(img):
        f = img.astype(np.float32)
        y = 0.299 * f[..., 0] + 0.587 * f[..., 1] + 0.114 * f[..., 2]
        y0, y1 = int(SH * 900 / 1920), int(SH * 1450 / 1920)
        x0, x1 = SW // 10, SW * 9 // 10
        band = y[y0:y1, x0:x1]
        sat = (f[y0:y1, x0:x1].max(-1) - f[y0:y1, x0:x1].min(-1))
        mx = f[y0:y1, x0:x1].max(-1)
        white = ((band > 215) & (sat < 60)) | ((mx > 190) & (sat > 110))  # white, or bright saturated (yellow/red) text
        dark = band < 60
        dd = dark.copy()
        for dy, dx in ((-2, 0), (2, 0), (0, -2), (0, 2), (-3, 0), (3, 0), (0, -3), (0, 3)):
            dd |= np.roll(np.roll(dark, dy, 0), dx, 1)
        return int((white & dd).sum())
    caps = [(cap_words[i][0], t, caption_px(frames[('cap', i)])) for i, t in enumerate(cap_times) if ('cap', i) in frames]
    CAP_MIN = 60
    missing = [(w, t) for w, t, n in caps if n < CAP_MIN]
    cov = 100 * (1 - len(missing) / max(1, len(caps)))
    v = INFO if not caps else PASS if cov >= 85 else WARN if cov >= 60 else FAIL
    R.add('captions', 'Captions on screen', v, f'{cov:.0f}% of {len(caps)} sampled mid-word frames show outlined text',
          ('missing at: ' + ', '.join(f"{t:.1f}s '{w}' ({shot_at(t)})" for w, t in missing[:12])) if missing else 'all sampled words have a caption in the band', 10)
    if v in (WARN, FAIL):
        R.fix(10 * (1 - FACTOR[v]) + 2, f'captions missing on {len(missing)}/{len(caps)} sampled words (e.g. {", ".join(f"{t:.1f}s" for _, t in missing[:4])})'
              f' in shots {", ".join(sorted(set(shot_at(t) for _, t in missing)))}'
              f' -> caption hidden or clipped (phone/peephole/title overlays drawn over it, or masked): draw captions above overlays')

    # ---------- contact sheet ----------
    sheet = os.path.join(out, 'sheet.png')
    tw_, th_ = 216, 384
    n = len(mids); cols = 10 if n > 24 else 8 if n > 8 else max(n, 1); rows = (n + cols - 1) // cols
    canvas = np.zeros((rows * th_, cols * tw_, 3), np.uint8)
    for i in range(n):
        if ('mid', i) not in frames: continue
        im = frames[('mid', i)][np.linspace(0, SH - 1, th_).astype(int)][:, np.linspace(0, SW - 1, tw_).astype(int)]
        r0, c0 = (i // cols) * th_, (i % cols) * tw_
        canvas[r0:r0 + im.shape[0], c0:c0 + im.shape[1]] = im
    vf = []
    if FONT:
        for i, s in enumerate(shots):
            lab = re.sub(r"[^A-Za-z0-9 ._-]", '', f"{i + 1} {s['name']} {s['end'] - s['start']:.1f}s")
            vf.append(f"drawtext=fontfile='{FONT}':text='{lab}':x={(i % cols) * tw_ + 4}:y={(i // cols) * th_ + 4}:"
                      f"fontsize=17:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=3")
            if s in static_shots:
                vf.append(f"drawbox=x={(i % cols) * tw_}:y={(i // cols) * th_}:w={tw_}:h={th_}:color=red:t=4")
    run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{cols * tw_}x{rows * th_}', '-i', '-',
         *(['-vf', ','.join(vf)] if vf else []), '-frames:v', '1', '-update', '1', sheet], input=canvas.tobytes())

    # ---------- report ----------
    score = R.score()
    overall = FAIL if any(c['verdict'] == FAIL for c in R.checks) else WARN if any(c['verdict'] == WARN for c in R.checks) else PASS
    fixes = [t for _, t in sorted(R.fixes, key=lambda x: -x[0])]
    mark = {PASS: 'PASS', WARN: 'WARN', FAIL: 'FAIL', INFO: 'INFO'}
    name = os.path.basename(video)
    md = [f'# Reel check: {name}', '',
          f'**Score {score}/100 - {mark[overall]}**  ({dur:.1f}s, story `{os.path.basename(story)}`, checked in {time.time() - T0:.0f}s)', '',
          '| check | verdict | value | detail |', '|---|---|---|---|']
    for c in R.checks:
        md.append(f"| {c['title']} | {mark[c['verdict']]} | {c['value']} | {c['detail'].replace('|', '/')} |")
    md += ['', '## Fix list (by impact)', ''] + ([f'{i + 1}. {t}' for i, t in enumerate(fixes[:12])] or ['Nothing to fix.'])
    md += ['', '## Motion per 0.5 s window', '', '```', spark, '```',
           f'(full block = 2x median {med:.2f}; weak < {WEAK_FRAC * med:.2f})', '',
           '## Per-shot', '', '| # | shot | start | len | motion (x median) |', '|---|---|---|---|---|']
    for i, s in enumerate(shots):
        md.append(f"| {i + 1} | {s['name']} | {s['start']:.2f} | {s['end'] - s['start']:.2f} | {s['motion'] / med if med else 0:.2f}"
                  f"{' static' if s in static_shots else ''} |")
    md += ['', '## Visual review (Read these images)', '', f'- contact sheet: `{sheet}` (red box = static shot)',
           *[f'- hook {t:.1f}s: `{os.path.join(out, f"hook_{t:.1f}.png")}`' for t in (0.0, 0.5, 1.0)], f'- loop seam: `{lp}`',
           '', 'Reviewer questions: is frame 0 the most striking frame? does each sheet tile read at a glance? any off-model / clipped / empty framing?']
    open(os.path.join(out, 'report.md'), 'w').write('\n'.join(md) + '\n')
    json.dump(dict(video=video, story=story, score=score, verdict=overall, duration=dur, checks=R.checks, fixes=fixes,
                   motion_windows=[round(float(x), 3) for x in sc], scene_changes=scene_times),
              open(os.path.join(out, 'report.json'), 'w'), indent=1)

    if not a.quiet:
        print(f'== {name}  score {score}/100  {mark[overall]}  ({dur:.1f}s, {time.time() - T0:.0f}s to check)')
        for c in R.checks:
            print(f"  {mark[c['verdict']]:4}  {c['title']:22} {c['value']}")
            if c['detail']: print(f"        {c['detail']}")
        print('  motion ' + spark)
        print('  fix list:')
        for i, t in enumerate(fixes[:8]): print(f'   {i + 1}. {t}')
        if not fixes: print('   nothing to fix')
        print(f'  report {os.path.join(out, "report.md")}')
        print(f'  look at: {sheet}  {lp}  ' + '  '.join(os.path.join(out, f'hook_{t:.1f}.png') for t in (0.0, 0.5, 1.0)))
    sys.exit(1 if overall == FAIL else 0)


if __name__ == '__main__':
    main()
