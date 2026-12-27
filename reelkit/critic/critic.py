#!/usr/bin/env python3
"""Cold-watch critic: a first-time viewer's account of a rendered reel, turned into a fix list.

Usage:
  reelkit/critic.sh <video.mp4> <story_dir>             # pack + blind watch + report
  reelkit/critic.sh <video.mp4> <story_dir> --no-agent  # pack only (hand critic/pack to a fresh agent yourself)
  reelkit/critic.sh <video.mp4> <story_dir> --report    # rebuild critic.md from an existing critic/watch.json

Spend fewer tokens (every knob is optional; measured numbers are in the README, "What costs tokens"):
  --shots a,b        watch only these shots (a re-check after a fix); the result is merged into the last full watch
  --from s --to s    watch only this time window (--to 5 = just the opening)
  --fps 1            half the frames (default 2 per second)
  --model <name>     model for the watch (or CRITIC_MODEL=<name>); a smaller model costs less and misses more
  --no-agent         0 tokens: build the pack and the music-bed check only
Spend more for a steadier answer:
  --runs 3           three separate viewers at once; a problem counts only when most of them report it. One viewer's
                     yes/partly calls move a lot between runs (santacon: 8 to 15 of 23 on the same file), the majority's don't.
Every watch appends its token use and result to <story>/critic/runs.jsonl.

What it does:
  1. pack (script, no tokens): frames at 2 per second tiled into timestamped sheets, the opening frames and eight shots large, and the
     narration as a numbered transcript. Shot names, lines.txt and the scene never go into the pack.
  2. watch (one agent, blind): `claude -p` runs in a temp copy of the pack outside the repo and follows watch.md.
     It says what is on screen for every line and whether that shows what the narrator names. No `claude` on PATH, or
     --no-agent: give <story>/critic/pack to a fresh subagent that has not seen the script, save its JSON as
     <story>/critic/watch.json, then run with --report.
  3. report (script): <story>/critic/critic.md = picture-match count, fix list in time order with shot names added
     back, what looks fake or cheap, and whether the final mix has a continuous music bed.
The checklist in watch.md comes from the owner's past feedback. The critic sees stills and reads the narration: it
cannot judge motion, voice or music quality, and it does not predict views.
No headless Chrome, so no lock.sh needed. CRITIC_MODEL=<model> picks the model for the watch."""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, time
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from timing import cut_times   # reelkit/timing.py: the shared cut rule

HERE = os.path.dirname(os.path.abspath(__file__))
LOOK_N = 8   # large frames for the "does it look real" part, 4 to a sheet
COLS, ROWS, TILE_W = 5, 4, 300   # 20 frames a sheet = 10 s at 2 fps; ~1500 px wide so captions stay readable
TAGS = {'not_shown': 'not on screen', 'unrecognisable': "can't tell what it is", 'too_small': 'too small', 'blocked': 'blocked',
        'cheap_prop': 'prop looks cheap or wrong', 'text_cut': 'text cut off or unreadable', 'face': 'face', 'late': 'shows up late',
        'blank': 'blank or broken frame', 'other': 'other'}


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, capture_output=True, **kw)


def duration(video):
    return float(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).stdout)


def font(size):
    for f in ('/System/Library/Fonts/Helvetica.ttc', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def label(im, text, size=22):
    d = ImageDraw.Draw(im); f = font(size); w = d.textlength(text, font=f)
    d.rectangle([0, 0, w + 12, size + 10], fill=(0, 0, 0)); d.text((6, 4), text, font=f, fill=(255, 235, 60))
    return im


def inside(t, ranges):
    return not ranges or any(a - .01 <= t < b for a, b in ranges)


def line_end(lines, i, dur):
    return lines[i + 1]['start'] if i + 1 < len(lines) else dur


def look_times(lines, dur, ranges=None, n=LOOK_N):
    """Up to n moments spread over the video, each in the middle of a shot: the frames the viewer judges for how real they look."""
    cuts = cut_times(lines) + [dur]
    mids = [round((a + b) / 2, 1) for a, b in zip(cuts, cuts[1:]) if inside((a + b) / 2, ranges)]
    if len(mids) <= n:
        return mids
    return [mids[round(i * (len(mids) - 1) / (n - 1))] for i in range(n)]


def style_of(story):
    p = os.path.join(story, 'script_notes.md')
    m = re.search(r'^style:\s*([\w-]+)', open(p).read(), re.M) if os.path.exists(p) else None
    return m.group(1) if m else ''


def make_pack(video, story, out, fps, ranges=None):
    pack = os.path.join(out, 'pack'); shutil.rmtree(pack, ignore_errors=True); os.makedirs(pack)
    timing = json.load(open(os.path.join(story, 'timing.json'))); lines = timing['lines']; dur = duration(video)
    if timing.get('estimated'):
        sys.exit('critic: timing.json is still an estimate (no voice yet); the transcript times would not match the video')
    if abs(dur - timing['total']) > 1.5:
        print(f'critic: WARNING video is {dur:.1f}s but timing.json says {timing["total"]:.1f}s; was it rendered from this script?', file=sys.stderr)
    with tempfile.TemporaryDirectory() as tmp:
        # every Nth source frame, so a tile's label is the exact time of the frame in it (ffmpeg's fps filter keeps the LAST frame
        # of each slot: a tile labelled 35.0 s showed the frame from 35.23 s, which was already the next shot)
        num, den = run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', video]).stdout.decode().strip().split('/')
        src = float(num) / float(den); cuts = cut_times(lines); want = []
        # camfx lands every cut punched in, tilted and blurred for ~0.3 s. A still from that moment looks broken, so a sample
        # that falls within 0.2 s after a cut is taken 0.3 s after the cut instead.
        for k in range(int(dur * fps) + 1):
            t = k / fps; c = max((c for c in cuts if c <= t), default=0)
            if 0 < c and t - c < .2:
                t = min(c + .3, dur - .05)
            n = round(t * src)
            if inside(n / src, ranges) and n not in want:
                want.append(n)
        sel = '+'.join(f'eq(n\\,{n})' for n in want)
        run(['ffmpeg', '-loglevel', 'error', '-y', '-i', video, '-vf', f"select='{sel}',scale={TILE_W}:-1", '-vsync', 'vfr', '-q:v', '3', f'{tmp}/f%05d.jpg'])
        got = sorted(f for f in os.listdir(tmp) if f.startswith('f')); files = [(n / src, f) for n, f in zip(want, got)]
        per = COLS * ROWS
        for s in range(0, len(files), per):
            tiles = [label(Image.open(f'{tmp}/{f}').convert('RGB'), f'{t:.1f}s') for t, f in files[s:s + per]]
            th = tiles[0].height; sheet = Image.new('RGB', (COLS * TILE_W, -(-len(tiles) // COLS) * th))
            for i, t in enumerate(tiles):
                sheet.paste(t, ((i % COLS) * TILE_W, (i // COLS) * th))
            sheet.save(f'{pack}/sheet_{int(files[s][0]):03d}s.jpg', quality=88)
        def big_row(times, name):
            ims = []
            for t in times:
                p = f'{tmp}/big.jpg'
                run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', str(t), '-i', video, '-frames:v', '1', '-vf', 'scale=480:-1', '-q:v', '2', '-update', '1', p])
                with Image.open(p) as im:
                    ims.append(label(im.convert('RGB'), f'{t:.1f}s', 30))
            if ims:
                row = Image.new('RGB', (480 * len(ims), ims[0].height))
                for i, h in enumerate(ims):
                    row.paste(h, (480 * i, 0))
                row.save(f'{pack}/{name}.jpg', quality=90)
        big_row([t for t in (0.0, 0.5, 1.5, 3.0) if inside(t, ranges)], 'hook')
        lt = look_times(lines, dur, ranges)
        for k in range(0, len(lt), 4):
            big_row(lt[k:k + 4], f'look_{k // 4 + 1}')
    with open(f'{pack}/transcript.txt', 'w') as f:
        f.write(f'Video length {dur:.1f} s. Intended look: {style_of(story) or "not stated"}. Narration, one line each (number, start-end in seconds, words):\n\n')
        if ranges:
            f.write('(You are shown only part of the video: judge only the lines listed here.)\n\n')
        for i, l in enumerate(lines):
            if not any(l['start'] < b and line_end(lines, i, dur) > a for a, b in ranges or [(0, 1e9)]):
                continue
            f.write(f'{i + 1:02d}  {l["start"]:5.1f}-{l["end"]:5.1f}  {l["text"]}\n')
    shutil.copy(os.path.join(HERE, 'watch.md'), f'{pack}/watch.md')
    return pack, lines, dur


def music_bed(video, lines):
    """Is there continuous sound under the voice? Level of the final mix in the gaps between narration lines and after the last one."""
    try:
        raw = run(['ffmpeg', '-loglevel', 'error', '-i', video, '-ac', '1', '-ar', '8000', '-f', 's16le', '-']).stdout
    except subprocess.CalledProcessError:
        return dict(verdict='unknown', note='no audio stream')
    a = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768
    if not len(a):
        return dict(verdict='unknown', note='no audio stream')
    win = 800; n = len(a) // win; rms = np.sqrt((a[:n * win].reshape(n, win) ** 2).mean(1) + 1e-12); db = 20 * np.log10(rms)
    t = np.arange(n) * .1; voiced = np.zeros(n, bool)
    for l in lines:
        voiced |= (t >= l['start'] - .1) & (t <= l['end'] + .15)
    gaps = db[~voiced]; quiet = float((db < -50).mean())
    gap = float(np.median(gaps)) if len(gaps) >= 5 else None
    ref = gap if gap is not None else float(np.percentile(db, 10))
    verdict = 'present' if ref > -42 and quiet < .03 else 'faint' if ref > -52 else 'absent'
    return dict(verdict=verdict, gap_db=None if gap is None else round(gap, 1), p10_db=round(float(np.percentile(db, 10)), 1),
                silent_share=round(quiet, 3), voice_db=round(float(np.median(db[voiced])), 1) if voiced.any() else None)


def watch(pack, out, model=None):
    exe = shutil.which('claude')
    if not exe:
        return None, None
    tmp = tempfile.mkdtemp(prefix='coldwatch_'); t0 = time.time()
    try:
        for f in os.listdir(pack):
            shutil.copy(os.path.join(pack, f), tmp)
        names = ' '.join(sorted(os.listdir(tmp)))
        # Trimmed session: only the Read tool, no MCP servers, skills or default system prompt. On the owner's machine the
        # default prompt cost ~46,000 tokens on every turn (11 turns a watch); this one costs ~2,400.
        cmd = [exe, '-p', f'The files in this folder are: {names}. Read watch.md, then read ALL the other files in one step '
               '(one Read call each, all in the same turn), then do exactly what watch.md says. Read nothing outside this folder. '
               'Reply with the JSON object only.', '--allowedTools', 'Read', '--tools', 'Read', '--strict-mcp-config',
               '--disable-slash-commands', '--no-chrome', '--no-session-persistence', '--output-format', 'json',
               '--system-prompt', 'You are a careful first-time viewer of a short video. Follow the instructions you are given exactly.']
        if model:
            cmd += ['--model', model]
        env = {k: v for k, v in os.environ.items() if not k.startswith('CLAUDE')}   # a fresh session, not a child of the caller's
        r = subprocess.run(cmd, cwd=tmp, capture_output=True, text=True, timeout=1500, env=env)
        open(os.path.join(out, 'watch_raw.txt'), 'w').write(r.stdout + ('\n--- stderr ---\n' + r.stderr if r.stderr.strip() else ''))
        try:
            res = json.loads(r.stdout); m = re.search(r'\{.*\}', res.get('result') or '', re.S); w = json.loads(m.group(0))
        except Exception:
            sys.exit(f'critic: the watch agent failed (exit {r.returncode}); see {out}/watch_raw.txt')
        mu = res.get('modelUsage') or {}; tot = lambda k: sum(int(v.get(k) or 0) for v in mu.values())
        use = dict(model='+'.join(mu) or model or '?', input=tot('inputTokens'), cache_write=tot('cacheCreationInputTokens'),
                   cache_read=tot('cacheReadInputTokens'), output=tot('outputTokens'), cost_usd=round(float(res.get('total_cost_usd') or 0), 4),
                   turns=res.get('num_turns'), seconds=round(time.time() - t0))
        use['total'] = use['input'] + use['cache_write'] + use['cache_read'] + use['output']
        print(f'critic: blind watch done in {use["seconds"]}s, {use["total"]:,} tokens ({use["output"]:,} out), ${use["cost_usd"]:.2f} at list price, model {use["model"]}')
        return w, use
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def report(w, lines, bed, story, out, video, use=None, opts=None):
    by = {int(x.get('n', 0)): x for x in w.get('lines', [])}
    missing = [i + 1 for i in range(len(lines)) if i + 1 not in by]
    yes = sum(1 for x in by.values() if x.get('match') == 'yes'); partly = sum(1 for x in by.values() if x.get('match') == 'partly')
    no = sum(1 for x in by.values() if x.get('match') == 'no')
    shot_at = lambda t: next((l['shot'] for l in reversed(lines) if t >= l['start'] - .05), lines[0]['shot'])
    fixes = []; N = int(w.get('viewers') or 1); who = lambda x: '' if N == 1 else f' · {x["votes"]} of {N} viewers' if x.get('votes') else ' · from a one-viewer re-check'
    for n, x in sorted(by.items()):
        if x.get('match') in ('partly', 'no') and 1 <= n <= len(lines):
            l = lines[n - 1]
            fixes.append((-(x.get('votes') or 0), l['start'], f'- **{l["start"]:.1f} s** · shot `{l["shot"]}` · line {n} · picture match **{x["match"]}**' + who(x) +
                          f' ({TAGS.get(x.get("tag"), x.get("tag") or "?")})\n  - narrator: "{l["text"]}"\n  - viewer saw: {x.get("seen", "")}\n'
                          f'  - problem: {x.get("problem", "")}'))
    for x in w.get('frames', []):
        t = float(x.get('t') or 0)
        fixes.append((-(x.get('votes') or 0), t, f'- **{t:.1f} s** · shot `{shot_at(t)}` · frame fault ({TAGS.get(x.get("tag"), x.get("tag") or "?")}){who(x)}\n  - problem: {x.get("problem", "")}'))
    fixes.sort(key=lambda f: f[:2]); allv = sum(1 for f in fixes if N > 1 and -f[0] == N)
    name = os.path.basename(os.path.normpath(story)); L = [f'# Cold watch: {name}', '']
    viewers = 'A first-time viewer' if N == 1 else f'{N} separate first-time viewers'
    L += [f'{viewers} watched `{os.path.basename(video)}` as stills (2 per second) plus the narration, without the script.',
          'It cannot judge motion, voice or music quality. Use this as a list of things to look at, not as a score: on the same file the',
          'match count moves by several lines between runs. After a fix, re-check those shots (`--shots a,b`) and see whether that item is gone.', '',
          f'**Picture match: {yes}/{len(lines)} lines** ({partly} partly, {no} no' + (f', {len(missing)} not judged: {missing}' if missing else '') + ')',
          *([f'**Tokens for this watch: {use["total"]:,}** ({use["output"]:,} output; ${use["cost_usd"]:.2f} at list price; {use["model"]}; {use["seconds"]} s)'] if use else []),
          f'**Music bed in the final mix: {bed["verdict"]}**' + (f' (level between lines {bed["gap_db"]} dB, voice {bed["voice_db"]} dB)' if bed.get('gap_db') is not None else ''), '',
          '## The opening', '', f'- First frame: {w.get("first_frame", "")}', f'- Premise as understood after 3 s: {w.get("premise_after_3s", "")}',
          f'- Line 1 actually says: "{lines[0]["text"]}"', '',
          f'## Fix list ({len(fixes)}' + (f'; the first {allv} were reported by all {N} viewers, start there' if N > 1 else '; in time order') + ')', '']
    L += [f[2] for f in fixes] or ['(nothing flagged)']
    minor = [f'- line {int(x["n"])} (shot `{lines[int(x["n"]) - 1]["shot"]}`): {x["minority"]}' for x in w.get('lines', []) if x.get('minority') and 1 <= int(x['n']) <= len(lines)]
    minor += [f'- {float(x.get("t") or 0):.1f} s (shot `{shot_at(float(x.get("t") or 0))}`): {x.get("problem", "")}' for x in w.get('frames_minority', [])]
    if minor:
        L += ['', f'## Reported by a minority of the {N} viewers ({len(minor)}; not counted, fix only if it is cheap and you agree)', ''] + minor
    look = sorted(w.get('look', []), key=lambda x: (-(x.get('votes') or 0), float(x.get('t') or 0)))
    if look:
        L += ['', f'## What looks fake or cheap ({len(look)}; judged on the large frames in `pack/look_*.jpg`)', '']
        L += [f'- **{float(x.get("t") or 0):.1f} s** · shot `{shot_at(float(x.get("t") or 0))}` · {x.get("thing", "?")}{who(x)}: {x.get("why", "")}'
              + (f' Fix: {x["fix"]}' if x.get('fix') else '') for x in look]
    L += ['', '## The story', '']
    for x in w.get('lost_at', []):
        L.append(f'- Lost the thread at {x.get("t")} s (shot `{shot_at(float(x.get("t") or 0))}`): {x.get("why", "")}')
    for x in w.get('drag', []):
        L.append(f'- Drags {x.get("from")}–{x.get("to")} s (from shot `{shot_at(float(x.get("from") or 0))}`): {x.get("why", "")}')
    for x in w.get('generic_lines', []):
        n = int(x.get('n') or 0)
        if 1 <= n <= len(lines):
            L.append(f'- Generic line {n} (shot `{lines[n - 1]["shot"]}`, "{lines[n - 1]["text"]}"): {x.get("why", "")}')
    b = w.get('best_moment') or {}; e = w.get('ending') or {}
    L += [f'- Would send to a friend: {"nothing" if b.get("t") is None else str(b.get("t")) + " s"}: {b.get("why", "")}',
          f'- Ending lands: **{e.get("lands", "?")}**: {e.get("why", "")}', f'- One change: {w.get("one_change", "")}', '']
    open(os.path.join(out, 'critic.md'), 'w').write('\n'.join(L))
    res = dict(video=video, lines=len(lines), match_yes=yes, match_partly=partly, match_no=no, fixes=len(fixes), music_bed=bed)
    json.dump(res, open(os.path.join(out, 'critic.json'), 'w'), indent=1)
    if use:
        with open(os.path.join(out, 'runs.jsonl'), 'a') as f:
            f.write(json.dumps(dict(at=time.strftime('%Y-%m-%d %H:%M'), **(opts or {}), tokens=use, match_yes=yes, match_partly=partly, match_no=no, fixes=len(fixes))) + '\n')
    print(f'== cold watch {name}: picture match {yes}/{len(lines)}, {len(fixes)} fixes, music bed {bed["verdict"]}  ->  {out}/critic.md')


def consensus(ws):
    """Several blind watches -> one: a line or frame fault stands only when more than half the viewers reported it."""
    N = len(ws); out = dict(ws[0]); out['viewers'] = N; lines = []; rank = {'no': 2, 'partly': 1}
    for n in sorted({int(x.get('n', 0)) for w in ws for x in w.get('lines', [])}):
        es = [x for w in ws for x in w.get('lines', []) if int(x.get('n', 0)) == n]; bad = sorted((x for x in es if x.get('match') in rank), key=lambda x: -rank[x['match']])
        if len(bad) * 2 > N:
            lines.append(dict(bad[0], votes=len(bad)))
        else:
            lines.append(dict(es[0], match='yes', tag='', problem='', **({'minority': bad[0].get('problem', '')} if bad else {})))
    fr = sorted(((float(x.get('t') or 0), i, x) for i, w in enumerate(ws) for x in w.get('frames', [])), key=lambda x: x[0]); groups = []
    for t, i, x in fr:
        if groups and t - groups[-1][-1][0] <= .6: groups[-1].append((t, i, x))
        else: groups.append([(t, i, x)])
    out['lines'] = lines; out['frames'] = []; out['frames_minority'] = []; out['look'] = []
    # all viewers judge the same large frames, so the time says which frame. Every remark is kept; the vote count sorts them
    for t in sorted({round(float(x.get('t') or 0), 1) for w in ws for x in w.get('look', [])}):
        per = [[x for x in w.get('look', []) if round(float(x.get('t') or 0), 1) == t] for w in ws]; votes = sum(1 for p in per if p)
        for p in per:
            out['look'] += [dict(x, votes=votes) for x in p]
    for g in groups:
        v = len({i for _, i, _ in g})
        (out['frames'] if v * 2 > N else out['frames_minority']).append(dict(g[0][2], votes=v))
    return out


def merge(old, new, ranges):
    """A partial watch replaces only what it looked at: its lines, and frame faults inside its time ranges."""
    seen = {int(x.get('n', 0)) for x in new.get('lines', [])}
    old['lines'] = sorted([x for x in old.get('lines', []) if int(x.get('n', 0)) not in seen] + new.get('lines', []), key=lambda x: int(x.get('n', 0)))
    old['frames'] = [x for x in old.get('frames', []) if not inside(float(x.get('t') or 0), ranges)] + new.get('frames', [])
    old['look'] = [x for x in old.get('look', []) if not inside(float(x.get('t') or 0), ranges)] + new.get('look', [])
    return old


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('video'); ap.add_argument('story'); ap.add_argument('--fps', type=float, default=2)
    ap.add_argument('--shots'); ap.add_argument('--from', dest='t0', type=float); ap.add_argument('--to', dest='t1', type=float)
    ap.add_argument('--model', default=os.environ.get('CRITIC_MODEL')); ap.add_argument('--runs', type=int, default=1)
    ap.add_argument('--no-agent', action='store_true'); ap.add_argument('--report', action='store_true'); ap.add_argument('--out')
    a = ap.parse_args(); out = a.out or os.path.join(a.story, 'critic'); os.makedirs(out, exist_ok=True)
    wj = os.path.join(out, 'watch.json'); use = None
    lines = json.load(open(os.path.join(a.story, 'timing.json')))['lines']
    if a.report:
        if not os.path.exists(wj):
            sys.exit(f'critic: {wj} not found; run the watch first')
        w = json.load(open(wj))
    else:
        ranges = None; dur = duration(a.video)
        if a.shots:
            want = set(a.shots.split(',')); cuts = cut_times(lines) + [dur]; ranges = [(cuts[i], cuts[i + 1]) for i, l in enumerate(lines) if l['shot'] in want]   # the pipeline's own cut rule
            if not ranges:
                sys.exit(f'critic: no shot named {a.shots} in timing.json')
        elif a.t0 is not None or a.t1 is not None:
            ranges = [(a.t0 or 0, a.t1 if a.t1 is not None else dur)]
        pack, lines, dur = make_pack(a.video, a.story, out, a.fps, ranges)
        n = len([f for f in os.listdir(pack) if f.startswith('sheet_')])
        print(f'critic: pack ready ({n} sheets, {dur:.0f}s' + (', partial' if ranges else '') + f') -> {pack}')
        if a.no_agent or a.runs <= 1:
            w, use = (None, None) if a.no_agent else watch(pack, out, a.model)
        else:
            from concurrent.futures import ThreadPoolExecutor
            t0 = time.time(); got = list(ThreadPoolExecutor(a.runs).map(lambda i: watch(pack, out, a.model), range(a.runs)))
            if any(g[0] is None for g in got):
                w, use = None, None
            else:
                for i, (g, _) in enumerate(got):
                    json.dump(g, open(os.path.join(out, f'watch_{i + 1}.json'), 'w'), indent=1)
                w = consensus([g for g, _ in got]); us = [u for _, u in got]
                use = {k: sum(u[k] for u in us) for k in ('input', 'cache_write', 'cache_read', 'output', 'total')}
                use.update(model=us[0]['model'], cost_usd=round(sum(u['cost_usd'] for u in us), 4), turns=sum(u['turns'] or 0 for u in us), seconds=round(time.time() - t0), viewers=a.runs)
        if w is None:
            print(f'critic: music bed in the final mix: {music_bed(a.video, lines)["verdict"]}')
            print(f'critic: no watch run. Give {pack} to a fresh agent that has NOT seen the script (it follows watch.md there),\n'
                  f'  save its JSON as {wj}, then: reelkit/critic.sh {a.video} {a.story} --report')
            return
        if ranges and os.path.exists(wj):
            w = merge(json.load(open(wj)), w, ranges)
        elif ranges:
            print('critic: partial watch with no earlier full watch; the report covers only this part')
        json.dump(w, open(wj, 'w'), indent=1)
    report(w, lines, music_bed(a.video, lines), a.story, out, a.video, use,
           dict(fps=a.fps, runs=a.runs, shots=a.shots, window=[a.t0, a.t1] if (a.t0 is not None or a.t1 is not None) else None))


if __name__ == '__main__':
    main()
