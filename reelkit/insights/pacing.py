#!/usr/bin/env python3
"""Beat map of a video: not how fast it is on average, but WHEN things happen.

  pacing.py map <src>                 sentence-by-sentence map (time, words, pause before, cuts, role)
  pacing.py compare <src> <src> ...   the same numbers side by side
  pacing.py brief <src>               a script skeleton with the source's timing, to write a NEW story into
  pacing.py check <src> --like <src>  where a draft's timing leaves the source's
  pacing.py evidence                  do these numbers separate outliers from ordinary reels in our discover sample?

<src> is a studied reference (library/refs/ref7, needs words.json from analyze_ref.py), one of our reels (reels/figuring,
uses voice.json) or a draft lines.txt with no voice yet (timing estimated at --wpm, default 255, no pauses).
--json prints the raw numbers. No network, no model calls.

Roles are guessed from the words: HOOK first sentence, TURN opens with wait/but/then/until/so/now/"easy fix"..., HIT is 4 words or
fewer, END last sentence. They mark where to look; read the transcript before trusting one.
"""
import argparse, json, os, re, statistics as st, sys
from bisect import bisect_right

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.dirname(HERE))
from grade_script import content_words  # noqa: E402
import timing  # noqa: E402

TURN = re.compile(r"^\W*(wait|but|then|until|so(?! (is|are|was|were|do|does|did|much|many)\b)|now|except|instead|suddenly|turns out|that's when|and then|next|easy fix)\b", re.I)
PAUSE = 0.25   # s of silence between words that a viewer hears as a pause
ABBR = re.compile(r"^(mr|mrs|ms|dr|st|vs|[ap]\.m|[a-z])\.$", re.I)


def load(src, wpm=255):
    """-> dict(name, words [{w,s,e}], cuts [s], dur, estimated)"""
    src = src.rstrip('/'); d = os.path.dirname(src) if os.path.isfile(src) else src
    j = lambda f: json.load(open(os.path.join(d, f)))
    has = lambda f: os.path.exists(os.path.join(d, f))
    name = os.path.basename(d)
    if not src.endswith('lines.txt'):
        if has('words.json'):
            a = j('analysis.json') if has('analysis.json') else {}
            words = j('words.json')['words']
            return dict(name=name, words=words, cuts=a.get('cut_times', []), estimated=False,
                        dur=a.get('duration_s') or (words[-1]['e'] if words else 0))
        if has('voice.json') and has('timing.json'):
            words = [{'w': w['word'].strip(), 's': w['start'], 'e': w['end']}
                     for s in j('voice.json')['segments'] for w in s.get('words', [])]
            t = j('timing.json')
            return dict(name=name, words=words, cuts=timing.cut_times(t['lines'])[1:], dur=t['total'], estimated=False)
    path = src if src.endswith('lines.txt') else os.path.join(d, 'lines.txt')
    if not os.path.exists(path):
        sys.exit(f'{src}: no words.json, voice.json + timing.json, or lines.txt')
    t, words, cuts = 0.0, [], []
    for ln in open(path):
        if '|' not in ln or ln.lstrip().startswith('#'):
            continue
        if words:
            cuts.append(round(t, 2))
        for w in ln.split('|', 1)[1].split():
            words.append({'w': w, 's': round(t, 3), 'e': round(t + 60 / wpm, 3)}); t += 60 / wpm
    return dict(name=name, words=words, cuts=cuts, dur=round(t, 2), estimated=True)


def split_sentences(words):
    out, cur = [], []
    for w in words:
        cur.append(w)
        if re.search(r'[.!?…]["\'”’)]*$', w['w']) and not ABBR.match(w['w']):
            out.append(cur); cur = []
    return out + ([cur] if cur else [])


def beats(v):
    sents, rows, prev = split_sentences(v['words']), [], None
    for i, s in enumerate(sents):
        text = ' '.join(w['w'] for w in s); a, b = s[0]['s'], s[-1]['e']
        role = ('HOOK' if i == 0 else 'END' if i == len(sents) - 1 else 'TURN' if TURN.match(text)
                else 'HIT' if len(s) <= 4 else '')
        nxt = sents[i + 1][0]['s'] if i + 1 < len(sents) else v['dur']
        rows.append(dict(start=round(a, 2), end=round(b, 2), at=round(a / v['dur'], 3), words=len(s), role=role, text=text,
                         pause=round(max(0, a - prev), 2) if prev is not None else 0.0,
                         cuts=bisect_right(v['cuts'], nxt - .1) - bisect_right(v['cuts'], a - .1)))
        prev = b
    return rows


def quarters(times, dur):
    q = [0] * 4
    for t in times:
        q[min(3, max(0, int(t / dur * 4)))] += 1
    return q


def summary(v):
    b = beats(v)
    if not b:
        return dict(name=v['name'], seconds=round(v['dur'], 1), sentences=0, cuts=len(v['cuts']))
    dur, w = v['dur'], v['words']; n = [r['words'] for r in b]
    gaps = [(round(y['s'] - x['e'], 2), round(x['e'], 1)) for x, y in zip(w, w[1:]) if y['s'] - x['e'] >= PAUSE]
    marks = [0.0] + [r['start'] for r in b if r['role'] == 'TURN']
    spacing = [y - x for x, y in zip(marks, marks[1:] + [dur])]
    swears = {'fuck', 'fucking', 'shit', 'fucked'}   # said in every other line, so not a callback
    hook, last = set(content_words(b[0]['text'])) - swears, set(content_words(' '.join(r['text'] for r in b[-2:])))
    on = sum(any(abs(c - r['start']) <= .2 for r in b) for c in v['cuts'])
    return dict(
        name=v['name'], seconds=round(dur, 1), sentences=len(b),
        hook_words=n[0], hook_ends_s=b[0]['end'],
        words_per_min=round(len(w) / dur * 60),
        wpm_by_quarter=[round(x / (dur / 4) * 60) for x in quarters([x['s'] for x in w], dur)],
        sentence_words_median=st.median(n),
        short_sentences_pct=round(100 * sum(x <= 4 for x in n) / len(n)),
        length_swing=round(st.mean(abs(x - y) for x, y in zip(n, n[1:])), 1) if len(n) > 1 else 0,
        first_turn_s=marks[1] if len(marks) > 1 else None,
        turns=len(marks) - 1, longest_without_turn_s=round(max(spacing), 1),
        last_turn_before_end_s=round(dur - marks[-1], 1) if len(marks) > 1 else None,
        pauses=None if v['estimated'] else len(gaps),
        longest_pause=None if v['estimated'] else (list(max(gaps)) if gaps else None),
        cuts=len(v['cuts']), avg_shot_s=round(dur / (len(v['cuts']) + 1), 2),
        cuts_by_quarter=quarters(v['cuts'], dur),
        cuts_on_new_sentence_pct=round(100 * on / len(v['cuts'])) if v['cuts'] else None,
        end_repeats_hook=sorted(hook & last))


LABEL = dict(seconds='length (s)', sentences='sentences', hook_words='hook length (words)', hook_ends_s='hook ends at (s)',
             words_per_min='words per minute', wpm_by_quarter='wpm, each quarter', sentence_words_median='typical sentence (words)',
             short_sentences_pct='sentences of 4 words or fewer (%)', length_swing='change in length, sentence to sentence',
             first_turn_s='first turn at (s)', turns='turns', longest_without_turn_s='longest stretch without a turn (s)',
             last_turn_before_end_s='last turn, s before the end', pauses='pauses over 0.25 s',
             longest_pause='longest pause (s, at)', cuts='cuts', avg_shot_s='average shot (s)',
             cuts_by_quarter='cuts, each quarter', cuts_on_new_sentence_pct='cuts landing on a new sentence (%)',
             end_repeats_hook='ending repeats from the hook')


def cell(x):
    return '-' if x is None or x == [] else '/'.join(map(str, x)) if isinstance(x, list) else str(x)


def cmd_compare(vs):
    ss = [summary(v) for v in vs]
    print('| | ' + ' | '.join(s['name'] + (' (est.)' if v['estimated'] else '') for s, v in zip(ss, vs)) + ' |')
    print('|---' * (len(ss) + 1) + '|')
    for k, lab in LABEL.items():
        print(f'| {lab} | ' + ' | '.join(cell(s.get(k)) for s in ss) + ' |')


def cmd_map(v):
    print(f"{v['name']}: {v['dur']:.1f} s{' (estimated, no voice yet)' if v['estimated'] else ''}\n")
    print('   at    %  words pause cuts role  ')
    for r in beats(v):
        print(f"{r['start']:5.1f} {r['at'] * 100:3.0f}%  {r['words']:4d} {r['pause'] or '':>5} {r['cuts']:4d} {r['role']:5s} "
              f"{'#' * min(r['words'], 25):25s} {r['text']}")


def cmd_brief(v):
    print(f"# Timing skeleton from {v['name']} ({v['dur']:.0f} s). Copy the rhythm and what each beat DOES; write a new premise,\n"
          "# new details and new wording. Nothing below may reuse the source's sentences or characters.")
    for i, r in enumerate(beats(v), 1):
        does = {'HOOK': 'state the whole situation', 'TURN': 'change direction', 'HIT': 'short hit, one image',
                'END': 'pay off the hook'}.get(r['role'], 'build')
        pause = f", {r['pause']} s of silence first" if r['pause'] >= PAUSE else ''
        print(f"b{i:02d}|<{r['words']} words, at {r['start']:.1f} s, {max(1, r['cuts'])} shot{'s' if r['cuts'] > 1 else ''}{pause}: {does}>")


# (key, how far apart before it is worth saying: share of the source's value, and an absolute floor)
CHECK = [('hook_ends_s', .3, .8), ('words_per_min', .12, 20), ('sentence_words_median', .3, 2), ('short_sentences_pct', .4, 12),
         ('length_swing', .35, 1.5), ('first_turn_s', .4, 2.5), ('longest_without_turn_s', .4, 3),
         ('last_turn_before_end_s', .5, 3), ('avg_shot_s', .3, .4), ('pauses', .5, 3)]


def cmd_check(v, ref):
    a, b, bad = summary(v), summary(ref), 0
    for k, rel, floor in CHECK:
        if k == 'words_per_min' and v['estimated']:
            continue   # it would only report the --wpm guess
        x, y = a.get(k), b.get(k)
        if y is None or (x is None and (v['estimated'] or k != 'first_turn_s')):
            continue
        if x is None or abs(x - y) > max(rel * abs(y), floor):
            bad += 1; print(f"DIFFERENT  {LABEL[k]}: {cell(x)} here, {cell(y)} in {ref['name']}")
        else:
            print(f"close      {LABEL[k]}: {x} vs {y}")
    print(f"\n{bad} differences. They are places to listen again, not errors.")


def cmd_evidence():
    """Medians for the outlier and control reels listed in library/refs/discover/sample.csv (local only)."""
    import csv
    from feature_stats import cliffs, mannwhitneyu, med
    base = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'library/refs/discover')
    if not os.path.exists(os.path.join(base, 'sample.csv')):
        sys.exit(f'{base}/sample.csv is missing: this needs the private reference library')
    g, skipped = {'outlier': [], 'control': []}, 0
    for r in csv.DictReader(open(os.path.join(base, 'sample.csv'))):
        d = os.path.join(base, r['shortcode'])
        if r['group'] not in g or not os.path.exists(os.path.join(d, 'words.json')):
            skipped += 1; continue
        s = summary(load(d))
        if not s['sentences']:
            skipped += 1; continue
        for k in ('first_turn_s', 'longest_without_turn_s', 'last_turn_before_end_s'):   # lengths differ: also as a share
            s[k + '_share'] = None if s[k] is None else s[k] / s['seconds']
        s['turns_per_min'] = s['turns'] / s['seconds'] * 60
        if s['pauses'] is not None:
            s['pauses_per_min'] = s['pauses'] / s['seconds'] * 60
        g[r['group']].append(s)
    o, c = g['outlier'], g['control']
    print(f'{len(o)} outliers, {len(c)} controls, {skipped} skipped\n')
    print(f"{'':34s}{'outlier':>9}{'control':>9}{'delta':>7}{'p':>7}")
    for k in sorted({k for s in o + c for k, x in s.items() if isinstance(x, (int, float))}):
        a, b = ([s[k] for s in side if s.get(k) is not None] for side in (o, c))
        if not a or not b:
            continue
        p = f'{mannwhitneyu(a, b).pvalue:7.2f}' if mannwhitneyu else '      -'
        print(f'{k:34s}{med(a):9.2f}{med(b):9.2f}{cliffs(a, b):7.2f}{p}')
    print('\nMany numbers are tested at once, so one p under 0.05 is expected by chance. Trust a delta of 0.33 or more that\n'
          'also makes sense when you watch the reels.')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['map', 'compare', 'brief', 'check', 'evidence']); ap.add_argument('src', nargs='*')
    ap.add_argument('--like'); ap.add_argument('--wpm', type=float, default=255); ap.add_argument('--json', action='store_true')
    a = ap.parse_args()
    if a.cmd == 'evidence':
        cmd_evidence(); return
    if not a.src:
        ap.error(f'{a.cmd} needs at least one <src>')
    vs = [load(s, a.wpm) for s in a.src]
    if a.cmd == 'check' and not a.like:
        ap.error('check needs --like <src>')
    if a.json:
        print(json.dumps([summary(v) | {'beats': beats(v)} for v in vs], indent=1)); return
    if a.cmd != 'compare' and any(not v['words'] for v in vs):
        sys.exit('no narration found: this one paces by picture only. Use `compare` for its cuts and read sheet.png.')
    if a.cmd == 'compare':
        cmd_compare(vs)
    for v in vs:
        {'map': cmd_map, 'brief': cmd_brief, 'check': lambda x: cmd_check(x, load(a.like, a.wpm))}.get(a.cmd, lambda x: None)(v)


if __name__ == '__main__':
    main()
