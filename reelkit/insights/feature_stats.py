#!/usr/bin/env python3
"""Compare outlier reels with control reels in library/features.csv.

  python3 reelkit/insights/feature_stats.py [library/features.csv] [--with-refs]

Outlier = views >= 3x the creator's median; control = 0.7-1.3x. --with-refs also files the
hand-picked refs by their own ratio (>=3 outlier, 0.5-1.6 control); they were chosen for being
good, so that set leans positive. Numbers: medians per group, Cliff's delta (-1..1; |d| >= 0.33 is
a medium effect, >= 0.47 large) and a Mann-Whitney p. With ~30 vs ~20 reels only large effects
mean much; treat p < 0.05 as "worth believing", 0.05-0.2 as "a hint".
"""
import csv, sys
from collections import Counter

try:
    from scipy.stats import mannwhitneyu, fisher_exact
except ImportError:  # still prints medians and deltas
    mannwhitneyu = fisher_exact = None

NUM = ['duration_s', 'words', 'wpm', 'first_word_at_s', 'hook_end_s', 'cuts_per_s', 'avg_shot_s', 'hook_words',
       'beats', 's_per_beat', 'beats_per_10s', 'you_per100', 'i_per100', 'profanity_per100', 'numbers_per100',
       'wait_count', 'turn_words_per100', 'questions', 'avg_sentence_words', 'repeat_bigrams', 'no_image_share',
       'mundane_share', 'caption_hashtags', 'comments_per_1k_likes']
BIN = ['hook_rule_frame', 'hook_whatif', 'hook_you', 'hook_number', 'hook_question', 'hook_proper_noun',
       'music_likely', 'reset']
# hand-coded writing features (library/features_labels.csv `codes`):
CODES = {'loved': 'a loved one (sibling/parent/grandparent/crush/pet) is at stake',
         'death': 'someone dies or pays a permanent cost',
         'twist': 'a reveal that reframes earlier scenes',
         'rulepay': "the line-1 rule (or its loophole) causes or solves the climax",
         'gags': '>=3 quick gags / examples of the rule in the first ~25 s',
         'shame': 'narrator is mocked, or mocks someone who turns out good',
         'echo': 'last line echoes the first line or a planted phrase',
         'univ': 'premise built on an everyday act everyone does (sleep, walk, lie, bath, birthday, cold)',
         'series': 'part N of a serial'}
CAT = ['hook_type', 'premise', 'ending_type', 'cta_type', 'caption_style']


def f(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def cliffs(a, b):
    if not a or not b:
        return None
    gt = sum(x > y for x in a for y in b)
    lt = sum(x < y for x in a for y in b)
    return (gt - lt) / (len(a) * len(b))


def med(xs):
    xs = sorted(xs)
    n = len(xs)
    return None if not n else (xs[n // 2] if n % 2 else (xs[n // 2 - 1] + xs[n // 2]) / 2)


def truthy(v):
    return str(v).strip().lower() in ('1', 'true', 'yes', 'y')


def groups(rows, with_refs):
    o = [r for r in rows if r['group'] == 'outlier']
    c = [r for r in rows if r['group'] == 'control']
    if with_refs:
        for r in rows:
            if r['group'] != 'ref' or f(r['outlier']) is None:
                continue
            if f(r['outlier']) >= 3:
                o.append(r)
            elif 0.5 <= f(r['outlier']) <= 1.6:
                c.append(r)
    return o, c


def report(path='library/features.csv', with_refs=False):
    rows = list(csv.DictReader(open(path)))
    o, c = groups(rows, with_refs)
    print(f'outliers n={len(o)}  controls n={len(c)}' + ('  (incl. refs)' if with_refs else ''))
    print(f"\n{'feature':22s} {'out med':>8s} {'ctl med':>8s} {'delta':>6s} {'p':>6s}  n")
    res = []
    for k in NUM:
        a = [f(r[k]) for r in o if f(r.get(k)) is not None]
        b = [f(r[k]) for r in c if f(r.get(k)) is not None]
        if len(a) < 3 or len(b) < 3:
            continue
        d = cliffs(a, b)
        p = mannwhitneyu(a, b).pvalue if mannwhitneyu else float('nan')
        res.append((abs(d), k, med(a), med(b), d, p, len(a), len(b)))
    for _, k, ma, mb, d, p, na, nb in sorted(res, reverse=True):
        print(f'{k:22s} {ma:8.2f} {mb:8.2f} {d:+6.2f} {p:6.3f}  {na}/{nb}')
    print(f"\n{'yes/no feature':22s} {'outliers':>10s} {'controls':>10s} {'p':>6s}")
    for k in BIN:
        a = [truthy(r.get(k)) for r in o if r.get(k, '') != '']
        b = [truthy(r.get(k)) for r in c if r.get(k, '') != '']
        if not a or not b:
            continue
        p = fisher_exact([[sum(a), len(a) - sum(a)], [sum(b), len(b) - sum(b)]])[1] if fisher_exact else float('nan')
        print(f'{k:22s} {sum(a):3d}/{len(a):<3d}{100*sum(a)/len(a):4.0f}% {sum(b):3d}/{len(b):<3d}{100*sum(b)/len(b):4.0f}% {p:6.3f}')
    print(f"\n{'writing code':10s} {'outliers':>10s} {'controls':>10s} {'p':>6s}")
    has = lambda r, k: k in (r.get('codes') or '').split(';')
    for k, desc in CODES.items():
        a, b = sum(has(r, k) for r in o), sum(has(r, k) for r in c)
        p = fisher_exact([[a, len(o) - a], [b, len(c) - b]])[1] if fisher_exact else float('nan')
        print(f'{k:10s} {a:3d}/{len(o):<3d}{100*a/len(o):4.0f}% {b:3d}/{len(c):<3d}{100*b/len(c):4.0f}% {p:6.3f}  {desc}')
    sa = [len([x for x in (r.get('codes') or '').split(';') if x and x != 'series']) for r in o]
    sb = [len([x for x in (r.get('codes') or '').split(';') if x and x != 'series']) for r in c]
    p = mannwhitneyu(sa, sb).pvalue if mannwhitneyu else float('nan')
    print(f'codes per reel (excl. series): outliers median {med(sa)}, controls {med(sb)}, delta {cliffs(sa, sb):+.2f}, p {p:.3f}')
    for k in CAT:
        ca, cb = Counter(r.get(k) or '?' for r in o), Counter(r.get(k) or '?' for r in c)
        print(f'\n{k}: value  outliers/{len(o)}  controls/{len(c)}')
        for v in sorted(set(ca) | set(cb), key=lambda v: -(ca[v] / len(o) - cb[v] / len(c))):
            print(f'  {v:28s} {ca[v]:3d} ({100*ca[v]/len(o):3.0f}%)  {cb[v]:3d} ({100*cb[v]/len(c):3.0f}%)')


if __name__ == '__main__':
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    report(args[0] if args else 'library/features.csv', '--with-refs' in sys.argv)
