#!/usr/bin/env python3
"""Measure a reference reel so new scripts can copy proven pacing.

Usage:
  reelkit/insights/analyze_ref.py <video.mp4> [--url URL] [--out library/refs/<id>]
                         [--transcript whisper.json] [--threshold 0.28]

Writes to --out (default library/refs/<video stem>):
  analysis.json   numbers (duration, words, wpm, cuts, shots, hook, end, loudness, music guess, metadata)
  transcript.txt  one whisper segment per line
  words.json      whisper word timings (reused on the next run, so re-analysis skips whisper)
  sheet.png       a frame every 1.5 s, 10 per row, with timestamps
  hook.png        frames at 0, 0.5, 1, 1.5, 2 s side by side

Cut detection: ffmpeg's scene score on 180x320 frames; a cut is a local peak >= threshold
(default 0.28), at least 0.3 s after the previous cut. Calibrated on ref5 (hand-checked cut list:
47/48 found, no false positives) and ref3 (53 vs 53 counted by eye). Lower it (0.2) for reels with
soft dissolves or dark/night footage (ref10 needed 0.18: its night cuts score 0.19-0.25);
raise it for reels with flashes/strobe. Don't use an adaptive low threshold on 60 fps reels with
stepped/low-fps animation (ref8 then 'cuts' every 0.3 s).
"""
import argparse, json, os, re, subprocess, sys, tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WHISPER = os.path.join(ROOT, '.venv/bin/mlx_whisper')
MODEL = 'mlx-community/whisper-small.en-mlx'


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def duration(v):
    return float(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', v]).stdout.strip())


def video_info(v):
    out = run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
               'stream=width,height,r_frame_rate', '-of', 'json', v]).stdout
    s = json.loads(out)['streams'][0]
    n, d = s['r_frame_rate'].split('/')
    return {'width': s['width'], 'height': s['height'], 'fps': round(float(n) / float(d), 2)}


# ---------- cuts ----------
def scene_scores(v):
    with tempfile.NamedTemporaryFile(suffix='.txt', delete=False) as f:
        path = f.name
    run(['ffmpeg', '-loglevel', 'error', '-i', v, '-an', '-vf',
         f"scale=180:320,select='gte(scene,0)',metadata=print:file={path}", '-f', 'null', '-'])
    t, s = [], []
    for line in open(path):
        m = re.search(r'pts_time:([\d.]+)', line)
        if m:
            t.append(float(m.group(1)))
        m = re.search(r'scene_score=([\d.]+)', line)
        if m:
            s.append(float(m.group(1)))
    os.unlink(path)
    n = min(len(t), len(s))
    return np.array(t[:n]), np.array(s[:n])


def find_cuts(t, s, thr=0.28, gap=0.3):
    cuts = []
    for i in range(1, len(s) - 1):
        if s[i] < thr or s[i] < s[i - 1] or s[i] < s[i + 1]:
            continue
        if cuts and t[i] - cuts[-1] < gap:
            continue
        cuts.append(round(float(t[i]), 3))
    return cuts


# ---------- transcript ----------
def has_audio(v):
    return bool(run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index',
                     '-of', 'csv=p=0', v]).stdout.strip())


def whisper_words(v, outdir, transcript=None):
    """Return (segments, words). Reuses words.json in outdir, or a given whisper json."""
    cache = os.path.join(outdir, 'words.json')
    src = transcript or (cache if os.path.exists(cache) else None)
    if src is None:
        with tempfile.TemporaryDirectory() as td:
            wav = os.path.join(td, 'a.wav')
            run(['ffmpeg', '-loglevel', 'error', '-i', v, '-vn', '-ac', '1', '-ar', '16000', wav], check=True)
            r = run([WHISPER, wav, '--model', MODEL, '-f', 'json', '-o', td, '--word-timestamps', 'True'])
            if r.returncode:
                sys.exit('whisper failed: ' + r.stderr[-500:])
            d = json.load(open(os.path.join(td, 'a.json')))
    else:
        d = json.load(open(src))
    segs = [{'start': round(x['start'], 2), 'end': round(x['end'], 2), 'text': x['text'].strip()}
            for x in d['segments']]
    words = d.get('words')
    if words is None:
        words = [{'w': w['word'].strip(), 's': round(w['start'], 2), 'e': round(w['end'], 2)}
                 for x in d['segments'] for w in x.get('words', [])]
    json.dump({'segments': segs, 'words': words}, open(cache, 'w'))
    return segs, words


def drop_hallucinated_tail(segs, words):
    """Whisper loops on music-only tails ("I'm sorry." x20). Drop repeated trailing segments."""
    texts = [s['text'].lower() for s in segs]
    k = len(segs)
    while k >= 3 and texts[k - 1] == texts[k - 2] == texts[k - 3]:
        k -= 1
    if k < len(segs):
        while k > 0 and texts[k - 1] == texts[-1]:
            k -= 1
        end = segs[k - 1]['end'] if k else 0
        segs = segs[:k]
        words = [w for w in words if w['s'] <= end + 0.05]
    return segs, words


def first_sentence(words):
    out = []
    for w in words:
        out.append(w['w'])
        if re.search(r'[.!?]["\']?$', w['w']) and len(out) >= 3:
            break
    return ' '.join(out)


# ---------- audio ----------
def loudness(v):
    r = run(['ffmpeg', '-hide_banner', '-nostats', '-i', v, '-vn', '-af', 'ebur128', '-f', 'null', '-'])
    m = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr)
    lra = re.findall(r'LRA:\s+([\d.]+) LU', r.stderr)
    return (float(m[-1]) if m else None), (float(lra[-1]) if lra else None)


def music_guess(v, words, dur):
    """Rough: RMS in gaps between words (>=0.25 s) vs RMS while speaking.
    A continuous music bed keeps gaps within ~25 dB of speech; dry voice+SFX drops 35+ dB."""
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', v, '-vn', '-ac', '1', '-ar', '16000',
                          '-f', 's16le', '-'], capture_output=True).stdout
    a = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    if len(a) == 0:
        return {'music_likely': None, 'note': 'no audio'}
    hop = 160  # 10 ms
    n = len(a) // hop
    rms = np.sqrt((a[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    db = 20 * np.log10(rms)
    speech = np.zeros(n, bool)
    for w in words:
        speech[int(w['s'] * 100):int(w['e'] * 100) + 1] = True
    gaps = np.zeros(n, bool)
    ws = sorted(words, key=lambda w: w['s'])
    for a_, b_ in zip(ws, ws[1:]):
        if b_['s'] - a_['e'] >= 0.25:
            gaps[int(a_['e'] * 100) + 5:int(b_['s'] * 100) - 5] = True
    if not ws:
        gaps[:] = True
    gaps &= ~speech
    sp = float(np.median(db[speech])) if speech.any() else None
    gp = float(np.percentile(db[gaps], 30)) if gaps.sum() > 20 else None
    floor = float(np.percentile(db, 10))
    res = {'speech_db': sp and round(sp, 1), 'gap_db': gp and round(gp, 1), 'floor_db': round(floor, 1),
           'gap_seconds': round(gaps.sum() / 100, 1)}
    if gp is None:
        res['music_likely'] = None
        res['note'] = 'too few pauses to judge (wall-to-wall narration)'
        if sp is not None:
            res['music_likely'] = bool(floor > sp - 30)
            res['note'] += '; judged from 10th-percentile floor'
    else:
        diff = (sp - gp) if sp is not None else 0
        res['speech_minus_gap_db'] = round(diff, 1)
        res['music_likely'] = bool(gp > -55 and diff < 28)
    return res


# ---------- images ----------
def palette_png(filtergraph, inputs, out):
    """Render a filtergraph to an 8-bit palette PNG (keeps sheets small)."""
    cmd = ['ffmpeg', '-loglevel', 'error', '-y'] + inputs + [
        '-filter_complex', filtergraph + ',split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer',
        '-frames:v', '1', out]
    r = run(cmd)
    if r.returncode:
        sys.exit('ffmpeg image failed: ' + r.stderr[-800:])


def make_sheet(v, dur, out, step=1.5, cols=10, tw=96):
    n = max(1, int(dur // step))
    rows = (n + cols - 1) // cols
    th = tw * 16 // 9
    font = '/System/Library/Fonts/Supplemental/Arial.ttf'
    txt = (f",drawtext=fontfile={font}:text='%{{pts\\:hms}}':x=3:y=3:fontsize=13:fontcolor=yellow:"
           "box=1:boxcolor=black@0.6") if os.path.exists(font) else ''
    g = (f"[0:v]fps=1/{step},scale={tw}:{th}:force_original_aspect_ratio=decrease,"
         f"pad={tw}:{th}:(ow-iw)/2:(oh-ih)/2{txt},tile={cols}x{rows}:padding=2:color=black")
    palette_png(g, ['-i', v], out)


def make_hook(v, out, times=(0.05, 0.5, 1, 1.5, 2), w=216):
    h = w * 16 // 9
    inputs, parts = [], []
    for i, t in enumerate(times):
        inputs += ['-ss', str(t), '-i', v]
        parts.append(f"[{i}:v]trim=end_frame=1,scale={w}:{h},setpts=PTS-STARTPTS[v{i}]")
    g = ';'.join(parts) + ';' + ''.join(f'[v{i}]' for i in range(len(times))) + f'hstack=inputs={len(times)}'
    palette_png(g, inputs, out)


# ---------- metadata ----------
def metadata(url):
    r = run(['yt-dlp', '--skip-download', '-j', '--no-warnings', url])
    if r.returncode:
        return {'url': url, 'error': r.stderr.strip()[-300:]}
    d = json.loads(r.stdout.splitlines()[0])
    return {'url': url, 'id': d.get('id'), 'uploader': d.get('uploader'), 'handle': d.get('channel'),
            'upload_date': d.get('upload_date'), 'likes': d.get('like_count'), 'views': d.get('view_count'),
            'comments': d.get('comment_count'), 'caption': d.get('description') or d.get('title')}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('video')
    ap.add_argument('--url')
    ap.add_argument('--out')
    ap.add_argument('--transcript', help='existing whisper json (with word timings) to reuse')
    ap.add_argument('--threshold', type=float, default=0.28)
    ap.add_argument('--audio', help='separate audio file when the mp4 is video-only (DASH downloads)')
    a = ap.parse_args()
    v = os.path.abspath(a.video)
    stem = os.path.splitext(os.path.basename(v))[0]
    out = a.out or os.path.join(ROOT, 'library', 'refs', stem)
    os.makedirs(out, exist_ok=True)

    dur = duration(v)
    info = video_info(v)
    print(f'[{stem}] {dur:.1f}s {info}', file=sys.stderr)

    t, s = scene_scores(v)
    cuts = find_cuts(t, s, a.threshold)
    bounds = [0.0] + cuts + [dur]
    shots = np.diff(bounds)

    av = os.path.abspath(a.audio) if a.audio else v
    audio_ok = has_audio(av)
    if audio_ok:
        segs, words = whisper_words(av, out, a.transcript)
    else:
        print(f'[{stem}] no audio stream; pass --audio <file>', file=sys.stderr)
        segs, words = [], []
    segs, words = drop_hallucinated_tail(segs, words)
    with open(os.path.join(out, 'transcript.txt'), 'w') as f:
        for sg in segs:
            f.write(f"[{sg['start']:6.2f}] {sg['text']}\n")

    nw = len(words)
    speech_span = (words[-1]['e'] - words[0]['s']) if words else 0
    hook3 = ' '.join(w['w'] for w in words if w['s'] < 3.0)
    tail2 = ' '.join(w['w'] for w in words if w['e'] > dur - 2.0)
    lufs, lra = loudness(av) if audio_ok else (None, None)
    mus = music_guess(av, words, dur) if audio_ok else {'music_likely': None, 'note': 'no audio available'}
    first_word = words[0]['s'] if words else None

    an = {
        'id': os.path.basename(os.path.normpath(out)), 'file': os.path.relpath(v, ROOT),
        'audio_file': os.path.relpath(av, ROOT) if audio_ok else None, 'duration_s': round(dur, 2), **info,
        'words': nw,
        'wpm_overall': round(nw / dur * 60, 1) if dur else None,
        'wpm_speaking': round(nw / speech_span * 60, 1) if speech_span else None,
        'first_word_at_s': first_word,
        'cuts': len(cuts), 'cut_threshold': a.threshold,
        'cuts_per_sec': round(len(cuts) / dur, 3),
        'avg_shot_s': round(float(shots.mean()), 2),
        'median_shot_s': round(float(np.median(shots)), 2),
        'longest_shot_s': round(float(shots.max()), 2),
        'longest_shot_at_s': round(float(bounds[int(shots.argmax())]), 2),
        'cuts_in_first_3s': sum(c < 3 for c in cuts),
        'hook_first_3s': hook3,
        'hook_first_sentence': first_sentence(words),
        'last_2s': tail2,
        'last_sentence': segs[-1]['text'] if segs else '',
        'loudness_lufs': lufs, 'loudness_range_lu': lra,
        'audio': mus,
        'caption_style': None,  # fill by eye from sheet.png (see REFERENCES.md)
        'cut_times': cuts,
    }
    if a.url:
        an['meta'] = metadata(a.url)
    json.dump(an, open(os.path.join(out, 'analysis.json'), 'w'), indent=1)

    sheet, tw = os.path.join(out, 'sheet.png'), 96
    make_sheet(v, dur, sheet, tw=tw)
    while os.path.getsize(sheet) > 490_000 and tw > 60:  # keep git-friendly
        tw -= 12
        make_sheet(v, dur, sheet, tw=tw)
    make_hook(v, os.path.join(out, 'hook.png'))
    keys = ['duration_s', 'words', 'wpm_speaking', 'cuts', 'cuts_per_sec', 'avg_shot_s', 'longest_shot_s',
            'loudness_lufs', 'hook_first_3s', 'last_2s']
    print(json.dumps({k: an[k] for k in keys} | {'music_likely': mus.get('music_likely')}, indent=1))
    print('->', out, file=sys.stderr)


if __name__ == '__main__':
    main()
