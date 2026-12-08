#!/usr/bin/env python3
"""Build library/features.csv: one row per reel (reference library, discover sample, our own posts).

  python3 reelkit/insights/build_features.py            # rebuild the csv
  python3 reelkit/insights/build_features.py --stats    # also print outlier-vs-control comparisons

Sources
  library/refs/ref*/            the 23 hand-analysed refs (analysis.json + words.json)
  library/refs/discover/<sc>/   sampled discover reels (analyze_ref.py output; video.mp4 is gitignored)
  library/refs/discover/sample.csv  which discover reels were sampled and as what (outlier / control)
  library/discover.csv          views, likes, comments, outlier ratio, caption
  library/reels.csv + results.csv + reels/<dir>/lines.txt   our own posted reels
  library/features_labels.csv   hand labels (hook type, premise, beats, ending, CTA) read off the transcripts

Mechanical text metrics come from reelkit/insights/grade_script.py so scripts and reels are measured the same way.
"""
import argparse, csv, json, os, re, statistics, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from grade_script import text_metrics, read_lines  # noqa: E402

LIB = os.path.join(ROOT, 'library')
OUT = os.path.join(LIB, 'features.csv')

# our posted reels without a reels.csv row: story dir + render file (for duration/cuts)
OWN_EXTRA = {
    '18643418896034416': ('huss-valley', 'huss', 'huss_render.mp4'),
    '18083472083372653': ('gta-call-in-sick', 'gta', 'gta_render.mp4'),
    '17954887482319627': ('perfect-memory', 'mem', 'render.mp4'),
    '18098768171399045': ('ipo-day', 'ipo', 'ipo-day-ant-v2_render.mp4'),
    '18110088575198914': ('total-comp', 'comp', 'total-comp_render.mp4'),
}

COLS = ['id', 'group', 'creator', 'views', 'likes', 'comments', 'outlier', 'age_d', 'comments_per_1k_likes',
        'own_avg_watch_s', 'own_completion', 'own_skip_rate', 'own_shares',
        'duration_s', 'words', 'wpm', 'first_word_at_s', 'hook_end_s', 'cuts_per_s', 'avg_shot_s', 'music_likely',
        'hook', 'hook_words', 'hook_type', 'hook_rule_frame', 'hook_whatif', 'hook_you', 'hook_number',
        'hook_question', 'hook_proper_noun',
        'premise', 'premise_tags', 'codes', 'beats', 's_per_beat', 'beats_per_10s', 'reset', 'ending_type', 'cta_type',
        'you_per100', 'i_per100', 'profanity_per100', 'numbers_per100', 'wait_count', 'turn_words_per100',
        'questions', 'avg_sentence_words', 'repeat_bigrams', 'callback_words', 'no_image_share', 'mundane_share',
        'caption_style', 'caption_hashtags', 'last_line', 'permalink', 'notes']


def fnum(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def caption_style(cap):
    c = (cap or '').strip()
    if not c:
        return ''
    first = c.splitlines()[0]
    if re.match(r'send this to', first, re.I):
        return 'send-this-to'
    if re.match(r'(in (this|my) (town|world))', first, re.I):
        return 'rule-title'
    if re.match(r'what if', first, re.I):
        return 'what-if-title'
    if re.match(r'pov', first, re.I):
        return 'pov'
    letters = [ch for ch in first if ch.isalpha()]
    if letters and sum(ch.isupper() for ch in letters) / len(letters) > 0.8:
        return 'caps-title'
    if '?' in first:
        return 'question'
    return 'title'


def hook_end(words, hook_words):
    if not words or not hook_words:
        return None
    i = min(hook_words, len(words)) - 1
    return round(words[i]['e'], 2)


def from_analysis(d):
    a = json.load(open(os.path.join(d, 'analysis.json')))
    wj = os.path.join(d, 'words.json')
    w = json.load(open(wj)) if os.path.exists(wj) else {'segments': [], 'words': []}
    text = ' '.join(s['text'].strip() for s in w['segments'])
    m = text_metrics(text)
    m.update({
        'duration_s': a['duration_s'], 'wpm': a.get('wpm_speaking'), 'first_word_at_s': a.get('first_word_at_s'),
        'cuts_per_s': a.get('cuts_per_sec'), 'avg_shot_s': a.get('avg_shot_s'),
        'music_likely': (a.get('audio') or {}).get('music_likely'),
        'hook_end_s': hook_end(w['words'], m['hook_words']),
    })
    return m


def load_discover():
    rows = {}
    for r in csv.DictReader(open(os.path.join(LIB, 'discover.csv'))):
        rows[r['permalink'].rstrip('/').split('/')[-1]] = r
    return rows


def creator_medians(disc):
    by = {}
    for r in disc.values():
        by.setdefault(r['user'], []).append(int(r['views']))
    return {u: statistics.median(v) for u, v in by.items()}


def ref_rows(disc, med):
    out = []
    refmd = open(os.path.join(LIB, 'REFERENCES.md')).read()
    for blk in re.split(r'\n## ', refmd)[1:]:
        m = re.match(r'(ref\d+)', blk)
        u = re.search(r'instagram\.com/reel/([^/\s]+)/?\s*·\s*@?([\w.]+)', blk)
        if not m or not u:
            continue
        rid, sc, creator = m.group(1), u.group(1), u.group(2)
        d = os.path.join(LIB, 'refs', rid)
        if not os.path.exists(os.path.join(d, 'analysis.json')):
            continue
        row = {'id': rid, 'group': 'ref', 'creator': creator, 'permalink': f'https://www.instagram.com/reel/{sc}/'}
        dr = disc.get(sc)
        if dr:
            row.update(views=dr['views'], likes=dr['likes'], comments=dr['comments'], age_d=dr['age_d'],
                       caption=dr['caption'])
            o = fnum(dr['outlier']) or (int(dr['views']) / med[dr['user']] if dr['user'] in med else None)
            row['outlier'] = round(o, 2) if o else ''
        else:
            lk = re.search(r'\*\*Engagement:\*\*\s*([\d.,]+)(k|M)?\s*likes', blk)
            cm = re.search(r'([\d,]+)\s*comments', blk)
            if lk:
                mult = {'k': 1e3, 'M': 1e6}.get(lk.group(2), 1)
                row['likes'] = int(float(lk.group(1).replace(',', '')) * mult)
            if cm:
                row['comments'] = int(cm.group(1).replace(',', ''))
            cap = re.search(r'\*\*Caption:\*\*\s*(.*)', blk)
            row['caption'] = cap.group(1) if cap else ''
        row.update(from_analysis(d))
        out.append(row)
    return out


def discover_rows(disc, med):
    out = []
    sp = os.path.join(LIB, 'refs', 'discover', 'sample.csv')
    for s in csv.DictReader(open(sp)):
        d = os.path.join(LIB, 'refs', 'discover', s['shortcode'])
        if not os.path.exists(os.path.join(d, 'analysis.json')):
            continue
        dr = disc[s['shortcode']]
        row = {'id': s['shortcode'], 'group': s['group'], 'creator': dr['user'], 'views': dr['views'],
               'likes': dr['likes'], 'comments': dr['comments'], 'outlier': s['outlier'], 'age_d': dr['age_d'],
               'permalink': dr['permalink'], 'caption': dr['caption']}
        row.update(from_analysis(d))
        out.append(row)
    return out


def render_cuts(path):
    """scene-cut rate of our own render (cached in library/refs/own_cuts.json)"""
    cache_p = os.path.join(LIB, 'refs', 'own_cuts.json')
    cache = json.load(open(cache_p)) if os.path.exists(cache_p) else {}
    key = os.path.relpath(path, ROOT)
    if key not in cache and os.path.exists(path):
        from analyze_ref import scene_scores, find_cuts, duration
        t, s = scene_scores(path)
        c = find_cuts(t, s)
        dur = duration(path)
        cache[key] = {'duration_s': round(dur, 2), 'cuts_per_s': round(len(c) / dur, 3),
                      'avg_shot_s': round(dur / (len(c) + 1), 2)}
        json.dump(cache, open(cache_p, 'w'), indent=1)
    return cache.get(key, {})


def own_rows():
    res = {}
    for r in csv.DictReader(open(os.path.join(LIB, 'results.csv'))):
        res[r['media_id']] = r  # last snapshot wins
    reels = {r['ig_media_id']: r for r in csv.DictReader(open(os.path.join(LIB, 'reels.csv'))) if r['ig_media_id']}
    own = {}
    for mid, r in reels.items():
        own[mid] = (r['local_name'], r['story_dir'], None, r)
    for mid, (name, sd, render) in OWN_EXTRA.items():
        own[mid] = (name, sd, render, None)
    vals = [fnum(r['views']) for r in res.values() if fnum(r['views'])]
    med = statistics.median(vals) if vals else None
    out = []
    for mid, (name, sd, render, meta) in own.items():
        st = res.get(mid)
        lp = os.path.join(ROOT, 'reels', sd, 'lines.txt')
        if not st or not os.path.exists(lp):
            continue
        texts = [t for _, t in read_lines(lp)]
        m = text_metrics(' '.join(texts), texts)
        row = {'id': name, 'group': 'own', 'creator': 'us', 'views': st['views'], 'likes': st['likes'],
               'comments': st['comments'], 'age_d': round(float(st['hours_since_post']) / 24, 1),
               'outlier': round(float(st['views']) / med, 2) if med else '',
               'own_avg_watch_s': st['avg_watch_s'], 'own_skip_rate': st['skip_rate'], 'own_shares': st['shares'],
               'permalink': st['permalink'], 'caption': st['caption']}
        if meta:
            row.update(duration_s=fnum(meta['length_s']), wpm=fnum(meta['wpm']),
                       cuts_per_s=round(fnum(meta['cuts_per_min']) / 60, 3) if fnum(meta['cuts_per_min']) else None)
        else:
            rc = render_cuts(os.path.join(ROOT, 'reels', sd, render))
            row.update(rc)
            if rc.get('duration_s'):
                row['wpm'] = round(m['words'] / rc['duration_s'] * 60, 1)
        if row.get('duration_s') and fnum(st['avg_watch_s']):
            row['own_completion'] = round(float(st['avg_watch_s']) / row['duration_s'], 2)
        row['first_word_at_s'] = 0.0
        row.update(m)
        out.append(row)
    return out


def apply_labels(rows):
    lp = os.path.join(LIB, 'features_labels.csv')
    labels = {r['id']: r for r in csv.DictReader(open(lp))} if os.path.exists(lp) else {}
    for r in rows:
        lab = labels.get(r['id'], {})
        for k in ('hook_type', 'premise', 'premise_tags', 'codes', 'beats', 'reset', 'ending_type', 'cta_type', 'notes'):
            if lab.get(k, '') != '':
                r[k] = lab[k]
        b, dur = fnum(r.get('beats')), fnum(r.get('duration_s'))
        if b and dur:
            r['s_per_beat'] = round(dur / b, 1)
            r['beats_per_10s'] = round(b / dur * 10, 2)
        r['caption_style'] = caption_style(r.get('caption'))
        r['caption_hashtags'] = len(re.findall(r'#\w+', r.get('caption') or ''))
        lk, cm = fnum(r.get('likes')), fnum(r.get('comments'))
        if lk and lk > 3 and cm is not None:
            r['comments_per_1k_likes'] = round(cm / lk * 1000, 1)
    return rows


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--stats', action='store_true')
    a = ap.parse_args()
    disc = load_discover()
    med = creator_medians(disc)
    rows = apply_labels(ref_rows(disc, med) + discover_rows(disc, med) + own_rows())
    with open(OUT, 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=COLS, extrasaction='ignore')
        w.writeheader()
        for r in rows:
            w.writerow({k: ('' if r.get(k) is None else r.get(k)) for k in COLS})
    print(f'wrote {OUT}: {len(rows)} rows', {g: sum(r["group"] == g for r in rows) for g in ('ref', 'outlier', 'control', 'own')})
    if a.stats:
        from feature_stats import report
        report(OUT)


if __name__ == '__main__':
    main()
