#!/usr/bin/env python3
"""YouTube Shorts stats for postmortems, next to ig_stats.py. Stdlib only.

  python3 reelkit/insights/yt_stats.py pull                     # every upload -> library/yt_results.json
  python3 reelkit/insights/yt_stats.py postmortem --reel <name> # adds a "## YouTube" section to reels/<name>/postmortem.md

Sign-in: .youtube/request.token from yt_login.py (scopes youtube.upload, youtube.readonly, yt-analytics.readonly).
Which reel a video belongs to: library/yt_posts.json (yt_post.py appends to it on every post); for older uploads,
the video title is matched against the first line of reels/*/caption.txt.

Endpoints (checked 2026-12-13):
  YouTube Data API v3  channels?mine=true&part=contentDetails, playlistItems, videos?part=statistics,contentDetails
  YouTube Analytics v2 reports?ids=channel==MINE&dimensions=video&filters=video==ID&metrics=...
Analytics numbers lag a day or two behind the Data API counters; a Short posted today shows views but no watch time.
"""
import argparse, datetime as dt, json, os, re, sys, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
YTDIR = os.path.join(ROOT, '.youtube')
LIB = os.path.join(ROOT, 'library')
RESULTS = os.path.join(LIB, 'yt_results.json')
POSTS = os.path.join(LIB, 'yt_posts.json')
DATA = 'https://www.googleapis.com/youtube/v3/'
ANALYTICS = 'https://youtubeanalytics.googleapis.com/v2/reports'
METRICS = ['views', 'engagedViews', 'estimatedMinutesWatched', 'averageViewDuration', 'averageViewPercentage',
           'likes', 'comments', 'shares', 'subscribersGained']


def die(msg, code=1):
    print(msg, file=sys.stderr); sys.exit(code)


def access_token():
    tp, sp = os.path.join(YTDIR, 'request.token'), os.path.join(YTDIR, 'client_secrets.json')
    if not os.path.isfile(tp): die('no YouTube sign-in yet: python3 reelkit/insights/yt_login.py', 2)
    t = json.load(open(tp)); c = json.load(open(sp)); c = c.get('web') or c.get('installed')
    body = urllib.parse.urlencode({'client_id': c['client_id'], 'client_secret': c['client_secret'],
                                   'refresh_token': t['refresh_token'], 'grant_type': 'refresh_token'}).encode()
    try:
        return json.loads(urllib.request.urlopen(urllib.request.Request(c['token_uri'], data=body)).read())['access_token']
    except urllib.error.HTTPError as e:
        die(f'YouTube sign-in refused ({e.code}); run python3 reelkit/insights/yt_login.py again', 2)


def get(tok, url, params):
    req = urllib.request.Request(url + '?' + urllib.parse.urlencode(params), headers={'Authorization': 'Bearer ' + tok})
    try:
        return json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f'{e.code} {e.read().decode()[:300]}')


def iso_seconds(d):  # PT1M5S -> 65
    m = re.fullmatch(r'P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?', d or '')
    return sum(int(x or 0) * k for x, k in zip(m.groups(), (3600, 60, 1))) if m else None


def local_names():
    """video id -> reel name, from yt_posts.json, then caption first lines."""
    out = {}
    if os.path.isfile(POSTS):
        for p in json.load(open(POSTS)): out[p['video_id']] = p['reel']
    caps = {}
    for n in os.listdir(os.path.join(ROOT, 'reels')):
        f = os.path.join(ROOT, 'reels', n, 'caption.txt')
        if os.path.isfile(f):
            first = next((l.strip() for l in open(f, encoding='utf-8') if l.strip()), '')
            caps[re.sub(r'\s*#\w+', '', first).strip().lower()[:60]] = n
    return out, caps


def analytics(tok, vid, start):
    today = dt.date.today().isoformat()
    ms = list(METRICS)
    while ms:
        try:
            r = get(tok, ANALYTICS, {'ids': 'channel==MINE', 'startDate': start, 'endDate': today,
                                     'dimensions': 'video', 'filters': f'video=={vid}', 'metrics': ','.join(ms)})
            heads = [h['name'] for h in r.get('columnHeaders', [])]
            return dict(zip(heads, r['rows'][0])) if r.get('rows') else {}
        except RuntimeError as e:
            bad = next((m for m in ms if m in str(e)), None)  # drop a metric the API refuses, keep the rest
            if not bad: raise
            ms.remove(bad)
    return {}


def cmd_pull(a):
    tok = access_token()
    ch = get(tok, DATA + 'channels', {'part': 'contentDetails,snippet', 'mine': 'true'})['items'][0]
    uploads = ch['contentDetails']['relatedPlaylists']['uploads']
    ids, page = [], None
    while True:
        p = {'part': 'contentDetails', 'playlistId': uploads, 'maxResults': 50}
        if page: p['pageToken'] = page
        r = get(tok, DATA + 'playlistItems', p)
        ids += [i['contentDetails']['videoId'] for i in r.get('items', [])]
        page = r.get('nextPageToken')
        if not page: break
    db = json.load(open(RESULTS)) if os.path.isfile(RESULTS) else {}
    known, caps = local_names()
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    for i in range(0, len(ids), 50):
        vs = get(tok, DATA + 'videos', {'part': 'snippet,statistics,contentDetails,status', 'id': ','.join(ids[i:i + 50])})
        for v in vs.get('items', []):
            vid, sn, st = v['id'], v['snippet'], v.get('statistics', {})
            posted = sn['publishedAt']
            name = known.get(vid) or caps.get(re.sub(r'\s*#\w+', '', sn['title']).strip().rstrip('…').lower()[:60])
            snap = {'fetched_at': now.isoformat(),
                    'hours_since_post': round((now - dt.datetime.fromisoformat(posted.replace('Z', '+00:00'))).total_seconds() / 3600, 1),
                    'views': int(st.get('viewCount', 0)), 'likes': int(st.get('likeCount', 0)),
                    'comments': int(st.get('commentCount', 0))}
            try:
                an = analytics(tok, vid, posted[:10])
            except RuntimeError as e:
                an = {}; print(f'{vid}: analytics unavailable ({e})', file=sys.stderr)
            snap.update({f'yta_{k}': val for k, val in an.items() if k != 'video'})
            e = db.setdefault(vid, {'snapshots': []})
            e.update({'video_id': vid, 'title': sn['title'], 'url': f'https://www.youtube.com/shorts/{vid}',
                      'posted_at': posted, 'duration_s': iso_seconds(v['contentDetails'].get('duration')),
                      'privacy': v.get('status', {}).get('privacyStatus'),
                      'made_for_kids': v.get('status', {}).get('madeForKids'), 'latest': snap})
            if name: e['local_name'] = name
            e['snapshots'].append(snap)
            print(f"{name or '?':12} {vid}  {snap['views']:>7} views  {snap['likes']:>5} likes  "
                  f"avg watch {an.get('averageViewDuration', '-')} s  {sn['title'][:50]}")
    os.makedirs(LIB, exist_ok=True)
    json.dump(db, open(RESULTS, 'w'), indent=1, ensure_ascii=False)
    print(f'wrote {os.path.relpath(RESULTS, ROOT)} ({len(db)} videos)')


def ig_entry(name):
    p = os.path.join(LIB, 'results.json')
    if not os.path.isfile(p): return None
    for e in json.load(open(p)).values():
        if e.get('local_name') == name: return e
    return None


def fmt(v, unit=''):
    if v is None: return '-'
    if isinstance(v, float): v = round(v, 1)
    return f'{v}{unit}'


def section(name, e, db):
    s, ig = e['latest'], ig_entry(name)
    il = (ig or {}).get('latest', {})
    per_k = lambda n, d: round(1000 * n / d, 1) if n is not None and d else None
    ig_avg = il.get('ig_reels_avg_watch_time') / 1000 if il.get('ig_reels_avg_watch_time') else None
    L = ['## YouTube', '',
         f"- Short: {e['url']} (posted {e['posted_at']}; numbers fetched {s['fetched_at']}, {s['hours_since_post']} h after posting)",
         f"- Instagram numbers below are from {il.get('fetched_at', '-')} ({il.get('hours_since_post', '-')} h after its post), "
         'so the two columns are at different ages.', '',
         '| metric | YouTube | Instagram |', '|---|---|---|',
         f"| views | {fmt(s.get('views'))} | {fmt(il.get('views'))} |",
         f"| engaged views (YouTube) | {fmt(s.get('yta_engagedViews'))} | - |",
         f"| likes per 1,000 views | {fmt(per_k(s.get('likes'), s.get('views')))} | {fmt(per_k(il.get('likes'), il.get('views')))} |",
         f"| comments | {fmt(s.get('comments'))} | {fmt(il.get('comments'))} |",
         f"| shares per 1,000 views | {fmt(per_k(s.get('yta_shares'), s.get('views')))} | {fmt(per_k(il.get('shares'), il.get('views')))} |",
         f"| average watch | {fmt(s.get('yta_averageViewDuration'), ' s')} | {fmt(ig_avg, ' s')} |",
         f"| watched (avg watch / length) | {fmt(s.get('yta_averageViewPercentage'), '%')} | - |",
         f"| subscribers gained | {fmt(s.get('yta_subscribersGained'))} | - |"]
    others = [x['latest']['views'] for v, x in db.items() if v != e['video_id']]
    L += ['', f'- Channel: {len(db)} Shorts so far' + (f"; median views of the others {sorted(others)[len(others) // 2]}." if len(others) >= 3 else '; too few to compare against.')]
    if 'yta_averageViewDuration' not in s:
        L.append('- No YouTube Analytics rows yet (they lag a day or two). Pull again later for watch time and shares.')
    return '\n'.join(L) + '\n'


def cmd_postmortem(a):
    if not os.path.isfile(RESULTS): die('no YouTube results yet; run pull first', 2)
    db = json.load(open(RESULTS))
    hit = [e for e in db.values() if a.reel in (e.get('local_name'), e['video_id'])]
    if not hit: die(f'no YouTube upload matches "{a.reel}"; check library/yt_posts.json', 2)
    e = max(hit, key=lambda x: x['posted_at'])
    name = e.get('local_name') or a.reel
    sec = section(name, e, db); print(sec)
    p = os.path.join(ROOT, 'reels', name, 'postmortem.md')
    if not os.path.isdir(os.path.dirname(p)):
        print('not written: no reels/<name>/ folder'); return
    old = open(p, encoding='utf-8').read() if os.path.isfile(p) else f'# Postmortem: {name}\n\n'
    old = re.sub(r'## YouTube\n.*?(?=\n## |\Z)', '', old, flags=re.S).rstrip() + '\n'
    if '\n## Reading' in old:
        head, tail = old.split('\n## Reading', 1)
        new = head.rstrip() + '\n\n' + sec + '\n## Reading' + tail
    else:
        new = old.rstrip() + '\n\n' + sec
    open(p, 'w', encoding='utf-8').write(new)
    print(f'wrote {os.path.relpath(p, ROOT)}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['pull', 'postmortem'])
    ap.add_argument('--reel', help='postmortem: reel name or video id')
    a = ap.parse_args()
    if a.cmd == 'postmortem' and not a.reel: die('postmortem needs --reel <name>', 2)
    {'pull': cmd_pull, 'postmortem': cmd_postmortem}[a.cmd](a)


if __name__ == '__main__':
    main()
