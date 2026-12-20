#!/usr/bin/env python3
"""Instagram analytics puller + results log (Instagram API with Instagram Login, graph.instagram.com). Stdlib only.

  python3 reelkit/insights/ig_stats.py whoami            # username + account type (never prints the token)
  python3 reelkit/insights/ig_stats.py pull              # all reels + insights -> library/results.csv + results.json
  python3 reelkit/insights/ig_stats.py refresh           # refresh the long-lived token, rewrite IG_TOKEN in .env in place
  python3 reelkit/insights/ig_stats.py report            # table sorted by views + "what's working" by tag/attribute
  python3 reelkit/insights/ig_stats.py postmortem --reel <name>   # one reel against the others -> reels/<name>/postmortem.md
  add --mock to any command to run against library/fixtures/ig_mock.json (writes library/fixtures/*_mock.*)

Token: IG_TOKEN=... in .env (repo root) (chmod 600). It is read here and nowhere else; it is never printed,
logged or written anywhere except .env, and every error message is passed through mask() first.

Endpoints (developers.facebook.com/docs/instagram-platform, checked 2026-11-22, API v27.0):
  GET /me?fields=user_id,username,account_type,media_count
  GET /me/media?fields=id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count
  GET /{media-id}/insights?metric=<REEL_METRICS>
  GET /refresh_access_token?grant_type=ig_refresh_token&access_token=...   (token >= 24 h old, valid 60 days)
"""
import argparse, csv, datetime as dt, json, os, re, sys, tempfile, urllib.error, urllib.parse, urllib.request
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ENV = os.path.join(ROOT, '.env')
LIB = os.path.join(ROOT, 'library')
FIX = os.path.join(LIB, 'fixtures')
API = 'https://graph.instagram.com'
VER = os.environ.get('IG_API_VERSION', 'v27.0')
# Current REELS media-insight metrics (Instagram Login). Deprecated and not requested: plays,
# clips_replays_count, ig_reels_aggregated_all_plays_count (replaced by views, 2025), impressions (media after
# 2024-07-02), video_views. total_views/total_likes/total_comments are Facebook-Login only.
REEL_METRICS = ['views', 'reach', 'saved', 'shares', 'total_interactions', 'likes', 'comments',
                'ig_reels_avg_watch_time', 'ig_reels_video_view_total_time', 'reels_skip_rate', 'reposts']
OPTIONAL_METRICS = ['crossposted_views', 'facebook_views']  # only meaningful when cross-posted to Facebook
MEDIA_FIELDS = 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count'
NO_TOKEN = ('Instagram token not set up yet: add a line IG_TOKEN=<long-lived token> to .env (repo root) '
            '(then chmod 600 .env). Use --mock to try the tool with fake data.')
CSV_COLS = ['media_id', 'local_name', 'fetched_at', 'posted_at', 'hours_since_post', 'views', 'reach',
            'avg_watch_s', 'total_watch_s', 'duration_s', 'completion', 'skip_rate', 'shares', 'saved', 'likes',
            'comments', 'reposts', 'total_interactions', 'crossposted_views', 'facebook_views', 'permalink', 'caption']

_SECRETS = []


def mask(s):
    s = str(s)
    for t in _SECRETS:
        if t:
            s = s.replace(t, '***')
            s = s.replace(urllib.parse.quote(t, safe=''), '***')
    return re.sub(r'(access_token=)[^&\s"\']+', r'\1***', s)


def die(msg, code=1):
    print(mask(msg), file=sys.stderr)
    sys.exit(code)


def read_env(path=ENV):
    vals = {}
    if os.path.isfile(path):
        for line in open(path, encoding='utf-8'):
            m = re.match(r'\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$', line)
            if m:
                v = m.group(2)
                if len(v) >= 2 and v[0] == v[-1] and v[0] in '"\'':
                    v = v[1:-1]
                vals[m.group(1)] = v
    return vals


def write_env(updates, path=ENV):
    """Rewrite keys in place (other lines untouched, order kept), append missing keys, chmod 600, atomic."""
    lines = open(path, encoding='utf-8').read().splitlines() if os.path.isfile(path) else []
    done = set()
    for i, line in enumerate(lines):
        m = re.match(r'\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=', line)
        if m and m.group(1) in updates:
            lines[i] = f'{m.group(1)}={updates[m.group(1)]}'
            done.add(m.group(1))
    lines += [f'{k}={v}' for k, v in updates.items() if k not in done]
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path), prefix='.env.tmp')
    try:
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines) + '\n')
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    os.chmod(path, 0o600)


class APIError(Exception):
    def __init__(self, msg, code=None):
        super().__init__(mask(msg)); self.code = code


FB_API = 'https://graph.facebook.com'


class Live:
    """Instagram Login tokens use graph.instagram.com. System-user / Facebook-style tokens (the 'Unified login'
    setup) are rejected there with OAuthException 190 'does not contain a valid app ID'; then we switch to
    graph.facebook.com and address the Instagram account by its IG user id instead of /me."""
    def __init__(self, token):
        self.token = token; _SECRETS.append(token); self.igid = None
        self.api = FB_API if token.startswith('EAA') else API  # EAA… = Facebook-graph token (system user / Unified login)

    def _raw(self, base, path, params=None, versioned=True):
        q = dict(params or {}); q['access_token'] = self.token
        ver = VER if base == API else os.environ.get('IG_FB_VERSION', '')  # FB graph: app default version unless set
        url = f'{base}/{ver}{path}' if versioned and ver else f'{base}{path}'
        return self._fetch(url + '?' + urllib.parse.urlencode(q))

    def _fb_ig_user(self):
        env = read_env().get('IG_USER_ID', '').strip()
        tries = [('/me/assigned_instagram_accounts', {'fields': 'id,username'}),('/me', {'fields': 'id,name,instagram_business_account{id,username}'}),
                 ('/me/accounts', {'fields': 'instagram_business_account{id,username}'}),
                 ('/me/instagram_accounts', {'fields': 'id,username'})]
        errs = []
        for path, q in tries:
            try:
                r = self._raw(FB_API, path, q)
            except APIError as e:
                errs.append(f'{path}: {mask(str(e))}'); continue
            if r.get('instagram_business_account'):
                return r['instagram_business_account']['id']
            for row in r.get('data', []):
                if path.endswith('assigned_instagram_accounts') and row.get('id'):
                    return row['id']
                if row.get('instagram_business_account'):
                    return row['instagram_business_account']['id']
                if row.get('username') and row.get('id'):
                    return row['id']
        if env:
            return env
        if len(errs) == len(tries):
            die('Token rejected by graph.facebook.com too:\n  ' + '\n  '.join(errs) +
                '\nCheck it at developers.facebook.com/tools/debug/accesstoken (app id, type, scopes).', 3)
        die('Token accepted by graph.facebook.com, but no Instagram account was found on it. Add IG_USER_ID=<your IG user id> '
            'to .env (repo root) (shown in the Meta app under Instagram > API setup next to your account).', 3)

    def get(self, path, params=None, versioned=True):
        if self.api == API:
            try:
                return self._raw(API, path, params, versioned)
            except APIError as e:
                if e.code != 190:
                    raise
                self.api = FB_API
                print('  note: token is a Facebook-style (Unified login) token; using graph.facebook.com')
        if self.igid is None and path.startswith('/me'):
            self.igid = self._fb_ig_user()
        params = dict(params or {})
        if path == '/me':
            params['fields'] = 'id,username,name,media_count,followers_count'
            r = self._raw(FB_API, f'/{self.igid}', params, versioned); r.setdefault('account_type', 'BUSINESS/CREATOR (via Facebook graph)')
            return r
        if path.startswith('/me/'):
            path = f'/{self.igid}' + path[3:]
        return self._raw(FB_API, path, params, versioned)

    def get_url(self, url):  # paging.next already carries the token; never printed
        return self._fetch(url)

    def _fetch(self, url):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'reelkit-ig-stats'}),
                                        timeout=30) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            try:
                err = json.loads(e.read().decode()).get('error', {})
                raise APIError(f"HTTP {e.code}: {err.get('message', '')} (type={err.get('type')}, code={err.get('code')}, "
                               f"subcode={err.get('error_subcode')})", err.get('code')) from None
            except (ValueError, AttributeError):
                raise APIError(f'HTTP {e.code}', e.code) from None
        except urllib.error.URLError as e:
            raise APIError(f'network error: {e.reason}') from None


class Mock:
    """Serves library/fixtures/ig_mock.json with the same shapes the live API returns."""
    def __init__(self):
        self.d = json.load(open(os.path.join(FIX, 'ig_mock.json')))

    def get(self, path, params=None, versioned=True):
        params = params or {}
        if path == '/me':
            return self.d['me']
        if path == '/me/media':
            return {'data': self.d['media'], 'paging': {}}
        if path == '/refresh_access_token':
            return self.d['refresh']
        m = re.match(r'/(\w+)/insights$', path)
        if m:
            ins = self.d['insights'].get(m.group(1))
            if ins is None:
                raise APIError('HTTP 400: Not enough viewers for the media to show insights', 10)
            want = params['metric'].split(',')
            bad = [w for w in want if w not in ins]
            if bad:
                raise APIError(f'HTTP 400: (#100) metric[{bad[0]}] must be one of the following values: ...', 100)
            return {'data': [{'name': k, 'period': 'lifetime', 'values': [{'value': ins[k]}], 'id': f'{m.group(1)}/insights/{k}/lifetime'} for k in want]}
        raise APIError(f'mock: no fixture for {path}')

    def get_url(self, url):
        return {'data': []}


def client(a):
    if a.mock:
        return Mock()
    tok = read_env().get('IG_TOKEN', '').strip()
    if not tok:
        die(NO_TOKEN, 2)
    return Live(tok)


def paths(a):
    sfx = '_mock' if a.mock else ''
    base = FIX if a.mock else LIB
    return os.path.join(base, f'results{sfx}.json'), os.path.join(base, f'results{sfx}.csv'), \
        os.path.join(base, f'reels{sfx}.csv') if a.mock else os.path.join(LIB, 'reels.csv')


def now_utc():
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0)


def parse_ts(s):
    return dt.datetime.strptime(s.replace('Z', '+0000'), '%Y-%m-%dT%H:%M:%S%z')


# ---------------- commands
def cmd_whoami(a):
    me = client(a).get('/me', {'fields': 'user_id,username,account_type,media_count'})
    print(f"username: {me.get('username')}\naccount_type: {me.get('account_type')}\nmedia_count: {me.get('media_count')}")


def list_media(c):
    out, fields = [], MEDIA_FIELDS
    try:
        page = c.get('/me/media', {'fields': fields, 'limit': 50})
    except APIError as e:
        if e.code != 100:
            raise
        fields = fields.replace(',media_product_type', '')  # fall back if the field is rejected
        print('  note: media_product_type not available; treating VIDEO posts as reels')
        page = c.get('/me/media', {'fields': fields, 'limit': 50})
    while True:
        out += page.get('data', [])
        nxt = page.get('paging', {}).get('next')
        if not nxt or len(out) > 2000:
            break
        page = c.get_url(nxt)
    return out


def is_reel(m):
    return m.get('media_product_type') == 'REELS' or (not m.get('media_product_type') and m.get('media_type') == 'VIDEO')


def insights(c, mid):
    """All REEL_METRICS in one call; on error fall back to one call per metric. Returns (values, errors)."""
    vals, errs = {}, {}
    def parse(resp):
        for d in resp.get('data', []):
            v = d.get('values', [{}])[0].get('value') if d.get('values') else d.get('total_value', {}).get('value')
            vals[d['name']] = v
    try:
        parse(c.get(f'/{mid}/insights', {'metric': ','.join(REEL_METRICS)}))
    except APIError as e:
        if 'Not enough viewers' in str(e):
            return vals, {'all': str(e)}
        for m in REEL_METRICS:
            try:
                parse(c.get(f'/{mid}/insights', {'metric': m}))
            except APIError as e2:
                errs[m] = str(e2)
    for m in OPTIONAL_METRICS:  # silently skipped when not supported
        try:
            parse(c.get(f'/{mid}/insights', {'metric': m}))
        except APIError:
            pass
    return vals, errs


def load_reels(path):
    if not os.path.isfile(path):
        return [], []
    with open(path, newline='', encoding='utf-8') as f:
        r = csv.DictReader(f); return list(r), r.fieldnames


def save_reels(path, rows, cols):
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=cols); w.writeheader(); w.writerows(rows)


def words(s):
    return set(re.findall(r'[a-z0-9]+', (s or '').lower()))


def auto_match(reels, media):
    """Fill ig_media_id/permalink/posted_at for local reels by caption hints, then by posted_at date."""
    taken = {r['ig_media_id'] for r in reels if r.get('ig_media_id')}
    for r in reels:
        if r.get('ig_media_id'):
            continue
        best, score = None, 0
        hints = [h.strip().lower() for h in (r.get('caption_hint') or '').split(';') if h.strip()]
        tw = words(r.get('title')) - {'the', 'a', 'in', 'this', 'of'}
        for m in media:
            if m['id'] in taken:
                continue
            cap = (m.get('caption') or '').lower(); s = 0
            s += sum(3 for h in hints if h in cap)
            s += len(tw & words(cap))
            if r.get('posted_at') and m.get('timestamp', '')[:10] == r['posted_at'][:10]:
                s += 4
            if s > score:
                best, score = m, s
        if best and score >= 3:
            r['ig_media_id'], r['permalink'] = best['id'], best.get('permalink', '')
            r['posted_at'] = r.get('posted_at') or best.get('timestamp', '')
            taken.add(best['id'])
            print(f"  matched {r['local_name']} -> {best['id']} ({best.get('permalink', '')}) score {score}")
    return reels


def cmd_pull(a):
    c = client(a)
    rj, rc, reels_csv = paths(a)
    media = [m for m in list_media(c) if is_reel(m)]
    print(f'{len(media)} reels on the account')
    reels, cols = load_reels(reels_csv)
    reels = auto_match(reels, media)
    if reels:
        save_reels(reels_csv, reels, cols)
    by_id = {r['ig_media_id']: r for r in reels if r.get('ig_media_id')}
    db = json.load(open(rj)) if os.path.isfile(rj) else {}
    t = now_utc()
    for m in media:
        vals, errs = insights(c, m['id'])
        posted = parse_ts(m['timestamp'])
        loc = by_id.get(m['id'], {})
        snap = {'fetched_at': t.isoformat(), 'hours_since_post': round((t - posted).total_seconds() / 3600, 1),
                'like_count': m.get('like_count'), 'comments_count': m.get('comments_count'), **vals}
        if errs:
            snap['errors'] = errs
        e = db.setdefault(m['id'], {'snapshots': []})
        e.update({'media_id': m['id'], 'local_name': loc.get('local_name', ''), 'permalink': m.get('permalink', ''),
                  'caption': (m.get('caption') or '')[:300], 'posted_at': posted.isoformat(),
                  'media_product_type': m.get('media_product_type', '')})
        e['snapshots'].append(snap)
        e['latest'] = snap
        print(f"  {m['id']}  {loc.get('local_name') or '(unmatched)':22s} {snap['hours_since_post']:7.1f} h  "
              f"views {vals.get('views')}  reach {vals.get('reach')}" + (f'  [{len(errs)} metric errors]' if errs else ''))
    os.makedirs(os.path.dirname(rj), exist_ok=True)
    with open(rj, 'w', encoding='utf-8') as f:
        json.dump(db, f, indent=1, sort_keys=True)
    write_results_csv(rc, db, reels)
    print(f'wrote {os.path.relpath(rj, ROOT)} and {os.path.relpath(rc, ROOT)} ({sum(len(e["snapshots"]) for e in db.values())} snapshots)')
    um_local = [r['local_name'] for r in reels if not r.get('ig_media_id')]
    um_ig = [m for m in media if m['id'] not in by_id and m['id'] not in {r.get('ig_media_id') for r in reels}]
    if um_local:
        print('unmatched local reels (set ig_media_id in library/reels.csv): ' + ', '.join(um_local))
    for m in um_ig:
        print(f"unmatched IG reel: {m['id']}  {m['timestamp'][:10]}  {(m.get('caption') or '').splitlines()[0][:60] if m.get('caption') else ''}  {m.get('permalink', '')}")


def derived(snap, dur):
    def n(k):
        v = snap.get(k); return v if isinstance(v, (int, float)) else None
    avg = n('ig_reels_avg_watch_time'); tot = n('ig_reels_video_view_total_time')
    avg_s = avg / 1000 if avg is not None else None  # API reports milliseconds
    return {'avg_watch_s': round(avg_s, 2) if avg_s is not None else None,
            'total_watch_s': round(tot / 1000) if tot is not None else None,
            'duration_s': dur, 'completion': round(avg_s / dur, 3) if avg_s is not None and dur else None,
            'skip_rate': n('reels_skip_rate')}


def write_results_csv(path, db, reels):
    durs = {r.get('ig_media_id'): float(r['length_s']) for r in reels if r.get('ig_media_id') and r.get('length_s')}
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=CSV_COLS); w.writeheader()
        for mid, e in sorted(db.items(), key=lambda kv: kv[1].get('posted_at', '')):
            for s in e['snapshots']:
                row = {'media_id': mid, 'local_name': e.get('local_name', ''), 'fetched_at': s['fetched_at'],
                       'posted_at': e.get('posted_at'), 'hours_since_post': s['hours_since_post'],
                       'permalink': e.get('permalink'), 'caption': (e.get('caption') or '').replace('\n', ' ')[:120],
                       **{k: s.get(k) for k in ['views', 'reach', 'shares', 'saved', 'likes', 'comments', 'reposts',
                                                'total_interactions', 'crossposted_views', 'facebook_views']},
                       **derived(s, durs.get(mid))}
                w.writerow(row)


def nearest(snaps, h, tol=12):
    c = [s for s in snaps if abs(s['hours_since_post'] - h) <= tol]
    return min(c, key=lambda s: abs(s['hours_since_post'] - h)) if c else None


def fmt(v, p=''):
    if v is None or v == '':
        return '-'
    if p == '%':
        return f'{v * 100:.0f}%'
    if isinstance(v, float):
        return f'{v:.1f}'
    return str(v)


def cmd_report(a):
    rj, _, reels_csv = paths(a)
    if not os.path.isfile(rj):
        die(f'no results yet ({os.path.relpath(rj, ROOT)}); run pull first' + ('' if a.mock else ' (needs IG_TOKEN in .env)'), 2)
    db = json.load(open(rj)); reels, _ = load_reels(reels_csv)
    loc = {r['ig_media_id']: r for r in reels if r.get('ig_media_id')}
    rows = []
    for mid, e in db.items():
        s = e['latest']; r = loc.get(mid, {})
        dur = float(r['length_s']) if r.get('length_s') else None
        d = derived(s, dur)
        v = s.get('views') or 0
        s24, s72 = nearest(e['snapshots'], 24), nearest(e['snapshots'], 72)
        rows.append({'name': r.get('local_name') or e.get('local_name') or (e.get('caption') or mid)[:22], 'r': r,
                     'age': s['hours_since_post'], 'views': s.get('views'), 'reach': s.get('reach'), **d,
                     'shares': s.get('shares'), 'saved': s.get('saved'), 'likes': s.get('likes'),
                     'v24': s24.get('views') if s24 else None, 'v72': s72.get('views') if s72 else None,
                     'share_k': (s.get('shares') or 0) * 1000 / v if v else None,
                     'save_k': (s.get('saved') or 0) * 1000 / v if v else None})
    rows.sort(key=lambda x: x['views'] or 0, reverse=True)
    hdr = f"{'reel':24s} {'age h':>6s} {'views':>8s} {'@24h':>7s} {'@72h':>7s} {'reach':>8s} {'avg s':>6s} {'dur':>5s} {'compl':>6s} {'skip':>5s} {'shares':>6s} {'saves':>6s} {'likes':>6s}"
    print(hdr); print('-' * len(hdr))
    for x in rows:
        print(f"{x['name'][:24]:24s} {fmt(x['age']):>6s} {fmt(x['views']):>8s} {fmt(x['v24']):>7s} {fmt(x['v72']):>7s} {fmt(x['reach']):>8s} "
              f"{fmt(x['avg_watch_s']):>6s} {fmt(x['duration_s']):>5s} {fmt(x['completion'], '%'):>6s} "
              f"{fmt(x['skip_rate'] / 100 if isinstance(x['skip_rate'], (int, float)) else None, '%'):>5s} "
              f"{fmt(x['shares']):>6s} {fmt(x['saved']):>6s} {fmt(x['likes']):>6s}")
    print('\ncompletion = avg watch time / reel length (can exceed 100% with replays); skip = % of views skipped in the first 3 s')
    # what's working: group matched reels by attribute and tag
    m = [x for x in rows if x['r']]
    if len(m) < 2:
        print("\nwhat's working: need at least 2 reels matched in library/reels.csv to compare."); return
    def lenb(r):
        L = float(r.get('length_s') or 0); return '<60s' if L < 60 else '60-90s' if L < 90 else '90s+'
    groups = {}
    for x in m:
        r = x['r']
        keys = [('format', r.get('format')), ('voice', r.get('voice')), ('music', r.get('music')), ('length', lenb(r))]
        keys += [('tag', t.strip()) for t in (r.get('tags') or '').split(';') if t.strip()]
        for k in keys:
            if k[1]:
                groups.setdefault(k, []).append(x)
    def avg(xs, k):
        v = [x[k] for x in xs if isinstance(x[k], (int, float))]; return sum(v) / len(v) if v else None
    allv = avg(m, 'views') or 0
    print(f"\nwhat's working (matched reels: {len(m)}, mean views {allv:.0f}; small samples, treat as hints):")
    print(f"{'group':34s} {'n':>2s} {'views':>8s} {'vs avg':>7s} {'compl':>6s} {'shares/1k':>9s} {'saves/1k':>8s}")
    stats = []
    for (k, val), xs in groups.items():
        if len(xs) == len(m):
            continue  # same for every reel: nothing to compare
        stats.append((avg(xs, 'views') or 0, k, val, xs))
    for v, k, val, xs in sorted(stats, key=lambda s: s[0], reverse=True):
        print(f"{(k + ': ' + val)[:34]:34s} {len(xs):>2d} {v:>8.0f} {(v / allv if allv else 0):>6.2f}x {fmt(avg(xs, 'completion'), '%'):>6s} "
              f"{fmt(avg(xs, 'share_k')):>9s} {fmt(avg(xs, 'save_k')):>8s}")
    if stats:
        top = max(stats, key=lambda s: s[0]); low = min(stats, key=lambda s: s[0])
        print(f"\n-> strongest: {top[1]}={top[2]} ({top[0] / allv:.2f}x mean views); weakest: {low[1]}={low[2]} ({low[0] / allv:.2f}x).")
        best_c = max(m, key=lambda x: x['completion'] or 0)
        if best_c['completion']:
            print(f"-> best retention: {best_c['name']} ({best_c['completion'] * 100:.0f}% of its {best_c['duration_s']:.0f}s watched on average).")


def cmd_refresh(a):
    env_path = os.path.join(FIX, 'mock.env') if a.mock else ENV
    if a.mock:
        if not os.path.isfile(env_path):
            write_env({'OTHER_KEY': 'keep-me', 'IG_TOKEN': 'MOCKTOKEN-old'}, env_path)
        c = Mock()
    else:
        c = client(a)
    r = c.get('/refresh_access_token', {'grant_type': 'ig_refresh_token'}, versioned=False)
    new = r.get('access_token')
    if not new:
        die('refresh failed: no access_token in response')
    _SECRETS.append(new)
    t = now_utc()
    exp = (t + dt.timedelta(seconds=int(r.get('expires_in', 0)))).isoformat() if r.get('expires_in') else ''
    write_env({'IG_TOKEN': new, 'IG_TOKEN_REFRESHED_AT': t.isoformat(), **({'IG_TOKEN_EXPIRES_AT': exp} if exp else {})}, env_path)
    print(f"token refreshed; {os.path.relpath(env_path, ROOT)} updated (chmod 600). refreshed_at {t.isoformat()}"
          + (f', expires {exp[:10]}' if exp else ''))


# ---------------- discover (Business Discovery: public Creator/Business accounts by username)
DISC_MEDIA = 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count'


def read_creators(path):
    out = []
    for ln in open(path):
        h = ln.split('#', 1)[0].strip().lstrip('@')
        if h:
            out.append(h)
    return out


def discover_user(c, igid, user, n):
    for mf in (DISC_MEDIA + ',view_count', DISC_MEDIA):
        q = {'fields': f'business_discovery.username({user}){{username,name,followers_count,media_count,media.limit({n}){{{mf}}}}}'}
        try:
            return c._raw(FB_API, f'/{igid}', q).get('business_discovery', {})
        except APIError as e:
            if 'view_count' in mf and e.code == 100:
                continue
            raise


def cmd_discover(a):
    import statistics
    c = client(a)
    if a.mock:
        die('discover has no mock fixture yet', 2)
    if c.api != FB_API:
        die('Business Discovery needs a Facebook-graph (EAA…, Unified login) token.', 2)
    igid = c.igid or c._fb_ig_user(); c.igid = igid
    users = a.users or read_creators(os.path.join(LIB, 'creators.txt'))
    dbp = os.path.join(LIB, 'discover.json'); db = json.load(open(dbp)) if os.path.exists(dbp) else {}
    now = now_utc(); rows = []
    for u in users:
        try:
            bd = discover_user(c, igid, u, a.limit)
        except APIError as e:
            print(f'  {u:22s} skipped: {mask(str(e))[:120]}'); continue
        media = [m for m in bd.get('media', {}).get('data', []) if m.get('media_type') == 'VIDEO' or m.get('media_product_type') == 'REELS']
        likes = [m.get('like_count') or 0 for m in media]
        # rank by views when the API returns them (reach is what we want, and creators who hide likes return 0;
        # semigenius had a median of 0 likes, so its outliers never showed, 2026-12-19); likes otherwise
        key = 'view_count' if sum(1 for m in media if m.get('view_count')) * 2 >= max(len(media), 1) else 'like_count'
        vals = [m.get(key) or 0 for m in media]
        med = statistics.median(vals) if vals else 0
        db[u] = {'fetched_at': now.isoformat(), 'followers': bd.get('followers_count'), 'media_count': bd.get('media_count'), 'median_likes': med, 'media': media}
        print(f"  {u:22s} followers {bd.get('followers_count') or 0:>9,}  reels {len(media):3d}  median {'views' if key == 'view_count' else 'likes'} {med:>9,.0f}")
        for m in media:
            lk = m.get('like_count') or 0
            score = m.get(key) or 0
            age_d = (now - parse_ts(m['timestamp'])).total_seconds() / 86400 if m.get('timestamp') else None
            rows.append({'user': u, 'likes': lk, 'comments': m.get('comments_count') or 0, 'views': m.get('view_count'),
                         'outlier': round(score / med, 2) if med else None, 'by': 'likes' if key == 'like_count' else 'views', 'age_d': round(age_d, 1) if age_d is not None else None,
                         'permalink': m.get('permalink'), 'caption': (m.get('caption') or '').replace('\n', ' ')[:90]})
    json.dump(db, open(dbp, 'w'), indent=1)
    rows.sort(key=lambda r: (r['outlier'] or 0, r['likes']), reverse=True)
    cp = os.path.join(LIB, 'discover.csv')
    with open(cp, 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()) if rows else ['user']); w.writeheader(); w.writerows(rows)
    print(f'\ntop outliers (likes vs that creator\'s median; {len(rows)} reels from {len(users)} creators):')
    print(f"{'x med':>6} {'likes':>9} {'cmts':>6} {'age d':>6}  user                   permalink / caption")
    for r in rows[:a.top]:
        print(f"{r['outlier'] or 0:6.1f} {r['likes']:9,} {r['comments']:6,} {r['age_d'] or 0:6.0f}  {r['user']:22s} {r['permalink']}  {r['caption'][:50]}")
    print(f'wrote {os.path.relpath(dbp, ROOT)} and {os.path.relpath(cp, ROOT)}')
    if a.add:
        have = open(os.path.join(LIB, 'REFERENCES.md')).read()
        fresh = lambda r: (r['outlier'] or 0) >= a.min_outlier and r['age_d'] is not None and r['age_d'] <= a.max_age
        picked = [r for r in rows if r['permalink'] and fresh(r) and r['permalink'].rstrip('/').split('/')[-1] not in have][:a.add]
        print(f"\n{len(picked)} fresh outliers (>= {a.min_outlier}x median, <= {a.max_age} days) not yet in REFERENCES.md")
        for r in picked:
            print(f"adding to reference library: {r['permalink']}")
            subprocess.run([os.path.join(ROOT, 'reelkit', 'insights', 'add_ref.sh'), r['permalink']], check=False)


def cmd_hashtag(a):
    """Top (and optionally recent) public posts for hashtags -> library/hashtags.json + hashtags.csv.
    Meta allows 30 different hashtags per rolling 7 days per account; ids are cached so a repeat costs nothing new."""
    c = client(a)
    if a.mock:
        die('hashtag has no mock fixture yet', 2)
    if c.api != FB_API:
        die('Hashtag search needs a Facebook-graph (EAA…, Unified login) token.', 2)
    if not a.tags:
        die('give hashtags: ig_stats.py hashtag --tags santacon murrayhill', 2)
    igid = c.igid or c._fb_ig_user(); c.igid = igid
    dbp = os.path.join(LIB, 'hashtags.json'); db = json.load(open(dbp)) if os.path.exists(dbp) else {}
    now = now_utc(); rows = []
    fields = 'id,caption,media_type,media_product_type,like_count,comments_count,permalink,timestamp'
    for tag in [t.lstrip('#').lower() for t in a.tags]:
        e = db.setdefault(tag, {})
        try:
            if not e.get('id'):
                r = c._raw(FB_API, '/ig_hashtag_search', {'user_id': igid, 'q': tag}).get('data', [])
                if not r:
                    print(f'  #{tag:22s} not found'); continue
                e['id'] = r[0]['id']; e['first_queried'] = now.isoformat()
            media = []
            for edge in (['top_media', 'recent_media'] if a.recent else ['top_media']):
                got = c._raw(FB_API, f"/{e['id']}/{edge}", {'user_id': igid, 'fields': fields, 'limit': min(50, a.limit)}).get('data', [])
                for m in got: m['edge'] = edge
                media += got
        except APIError as err:
            print(f'  #{tag:22s} skipped: {mask(str(err))[:140]}'); continue
        e['fetched_at'] = now.isoformat(); e['media'] = media
        print(f'  #{tag:22s} {len(media):3d} posts')
        for m in media:
            rows.append({'tag': tag, 'edge': m['edge'], 'likes': m.get('like_count') or 0, 'comments': m.get('comments_count') or 0,
                         'type': m.get('media_product_type') or m.get('media_type'), 'date': (m.get('timestamp') or '')[:10],
                         'permalink': m.get('permalink'), 'caption': (m.get('caption') or '').replace('\n', ' ')[:400]})
    json.dump(db, open(dbp, 'w'), indent=1)
    rows.sort(key=lambda r: (r['comments'], r['likes']), reverse=True)
    cp = os.path.join(LIB, 'hashtags.csv')
    with open(cp, 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()) if rows else ['tag']); w.writeheader(); w.writerows(rows)
    week = [t for t, e in db.items() if e.get('first_queried') and (now - parse_ts(e['first_queried'])).days < 7]
    print(f'\n{len(rows)} posts; {len(week)}/30 hashtags used this week ({", ".join(sorted(week))})')
    for r in rows[:a.top]:
        print(f"{r['likes']:8,} {r['comments']:6,} {r['date']} #{r['tag']:16s} {r['permalink']}  {r['caption'][:70]}")
    print(f'wrote {os.path.relpath(dbp, ROOT)} and {os.path.relpath(cp, ROOT)}')


def cmd_comments(a):
    """Fetch comments on our reels -> library/comments/<media_id>.json; tally --vote words (e.g. OPEN,RUN)."""
    c = client(a); media = [m for m in list_media(c) if is_reel(m)]
    media.sort(key=lambda m: m.get('timestamp', ''), reverse=True)
    os.makedirs(os.path.join(LIB, 'comments'), exist_ok=True)
    votes = [v.strip().upper() for v in (a.vote or '').split(',') if v.strip()]
    for m in media[:a.top if a.top != 25 else 8]:
        rows, page = [], c.get(f"/{m['id']}/comments", {'fields': 'id,text,timestamp,like_count', 'limit': 100})
        while True:
            rows += page.get('data', [])
            nxt = page.get('paging', {}).get('next')
            if not nxt or len(rows) > 2000: break
            page = c.get_url(nxt)
        json.dump({'media_id': m['id'], 'permalink': m.get('permalink'), 'caption': (m.get('caption') or '')[:120],
                   'fetched': now_utc().isoformat(), 'comments': rows}, open(os.path.join(LIB, 'comments', f"{m['id']}.json"), 'w'), indent=1)
        line = f"{(m.get('caption') or '')[:40]:40s} {len(rows):4d} comments"
        if votes:
            tally = {v: sum(1 for r in rows if re.search(rf'\b{v}\b', (r.get('text') or '').upper())) for v in votes}
            tot = sum(tally.values()) or 1
            line += '  votes: ' + '  '.join(f'{v} {n} ({100*n//tot}%)' for v, n in tally.items())
        print(line)
        for r in sorted(rows, key=lambda r: -(r.get('like_count') or 0))[:3]:
            print('    ·', (r.get('text') or '').replace('\n', ' ')[:100])


# ---------------- postmortem: one reel against the account's other reels (no model tokens)
PM_METRICS = [  # key, label, unit, higher is better
    ('views', 'views', '', True), ('reach', 'reach', '', True),
    ('share_k', 'shares per 1,000 views', '', True), ('save_k', 'saves per 1,000 views', '', True),
    ('like_k', 'likes per 1,000 views', '', True), ('comment_k', 'comments per 1,000 views', '', True),
    ('skip', 'skipped in first 3 s', '%', False), ('avg_watch_s', 'average watch', ' s', True),
    ('completion', 'watched (avg watch / length)', '%', True)]


def pm_row(e, r):
    s = e['latest']; v = s.get('views') or 0
    d = derived(s, float(r['length_s']) if r.get('length_s') else None)
    def per_k(k):
        return round((s.get(k) or 0) * 1000 / v, 2) if v else None
    return {'name': r.get('local_name') or (e.get('caption') or '').splitlines()[0][:40], 'age': s['hours_since_post'],
            'views': s.get('views'), 'reach': s.get('reach'), 'shares': s.get('shares'), 'saved': s.get('saved'),
            'likes': s.get('likes'), 'comments': s.get('comments'), 'share_k': per_k('shares'), 'save_k': per_k('saved'),
            'like_k': per_k('likes'), 'comment_k': per_k('comments'),
            'skip': d['skip_rate'], 'avg_watch_s': d['avg_watch_s'],
            'completion': round(d['completion'] * 100, 1) if d['completion'] is not None else None}


def cmd_postmortem(a):
    """Compare one reel (--reel name, permalink or media id; default: the newest) with the account's other reels.
    Prints the comparison and writes reels/<story_dir>/postmortem.md. Run `pull` first for fresh numbers."""
    rj, _, reels_csv = paths(a)
    if not os.path.isfile(rj):
        die(f'no results yet ({os.path.relpath(rj, ROOT)}); run pull first', 2)
    db = json.load(open(rj)); reels, _ = load_reels(reels_csv)
    loc = {r['ig_media_id']: r for r in reels if r.get('ig_media_id')}
    want = (a.reel or '').strip().rstrip('/')
    if want:
        hit = [m for m, e in db.items() if want in (m, loc.get(m, {}).get('local_name'), loc.get(m, {}).get('story_dir'))
               or (want.startswith('http') and want in (e.get('permalink') or ''))]
        if not hit:
            die(f'no reel matches "{want}". Add it to library/reels.csv (local_name, ig_media_id) or pass a permalink.', 2)
        mid = hit[0]
    else:
        mid = max(db, key=lambda m: db[m].get('posted_at', ''))
    e, r = db[mid], loc.get(mid, {})
    me = pm_row(e, r); others = [pm_row(x, loc.get(m, {})) for m, x in db.items() if m != mid]
    if len(others) < 3:
        die('need at least 3 other reels with results to compare against', 2)
    L = [f"# Postmortem: {me['name']}", '',
         f"- Reel: {e.get('permalink')}", f"- Posted: {e.get('posted_at')}; numbers fetched {e['latest']['fetched_at']} ({me['age']} h after posting)",
         f"- Compared with the account's {len(others)} other reels at their latest numbers. They are older, so they have had more time to collect views.",
         f"- Totals: {me['views']} views, {me['reach']} reach, {me['shares']} shares, {me['saved']} saves, {me['likes']} likes, {me['comments']} comments.", '',
         '| metric | this reel | median of the others | ratio | rank |', '|---|---|---|---|---|']
    far, ordinary, low = [], [], []
    for k, label, unit, hib in PM_METRICS:
        v = me[k]; pool = sorted(x[k] for x in others if isinstance(x[k], (int, float)))
        if v is None or len(pool) < 3:
            L.append(f'| {label} | {fmt(v)}{unit if v is not None else ""} | - | - | - |'); continue
        med = pool[len(pool) // 2] if len(pool) % 2 else (pool[len(pool) // 2 - 1] + pool[len(pool) // 2]) / 2
        rank = 1 + sum(1 for p in pool if (p > v if hib else p < v))
        ratio = v / med if med else None
        L.append(f"| {label} | {fmt(v)}{unit} | {fmt(float(med)) if isinstance(med, float) else med}{unit} | {f'{ratio:.1f}x' if ratio else '-'} | {rank} of {len(pool) + 1} |")
        good = ratio if hib else (1 / ratio if ratio else None)
        if rank == 1 and (good is None or good >= 2):
            far.append(label)
        elif good is not None and good < 0.67:
            low.append(label)
        elif good is None or good < 1.5:
            ordinary.append(label)
    L += ['', '## What the numbers show', '']
    if far: L.append('- Best on the account by at least 2x the median: ' + ', '.join(far) + '.')
    if ordinary: L.append('- Ordinary for the account (within 0.67x to 1.5x of the median): ' + ', '.join(ordinary) + '.')
    if low: L.append('- Worse than usual (under 0.67x of the median): ' + ', '.join(low) + '.')
    if (me['shares'] or 0) > (me['likes'] or 0): L.append(f"- More shares than likes ({me['shares']} against {me['likes']}): people sent it to someone.")
    if me['age'] < 60: L.append(f"- Only {me['age']} h old. Run this again after 72 h before changing any rule.")
    if r.get('tags'): L.append(f"- What was different about this reel (tags in reels.csv): {r['tags']}.")
    cf = os.path.join(LIB, 'comments', f'{mid}.json')
    if os.path.isfile(cf):
        cs = sorted(json.load(open(cf)).get('comments', []), key=lambda c: -(c.get('like_count') or 0))
        L += ['', f'## Comments ({len(cs)}; top {min(len(cs), 15)} by likes)', ''] + [f"- {(c.get('text') or '').replace(chr(10), ' ')[:200]}" for c in cs[:15]]
    else:
        L += ['', '## Comments', '', '- Not fetched. Run `ig_stats.py comments` first.']
    L += ['', '## Reading (the agent or the owner fills this in)', '',
          '- Which choices in `script_notes.md` do the outlier metrics point to, and which changed at the same time?',
          '- One line for `library/LEARNINGS.md`: belief, evidence, how many reels back it.', '']
    out = '\n'.join(L); print(out)
    d = os.path.join(ROOT, 'reels', r.get('story_dir') or r.get('local_name') or '')
    if (r.get('story_dir') or r.get('local_name')) and os.path.isdir(d) and not a.mock:
        p = os.path.join(d, 'postmortem.md')
        keep = ''
        if os.path.isfile(p):  # keep a Reading that was already written
            old = open(p, encoding='utf-8').read().split('## Reading', 1)
            if len(old) == 2 and 'fills this in' not in old[1].splitlines()[0]:
                keep = '## Reading' + old[1]
        if os.path.isfile(p):  # keep the YouTube section yt_stats.py wrote
            yt = re.search(r'\n## YouTube\n.*?(?=\n## |\Z)', open(p, encoding='utf-8').read(), re.S)
            if yt:
                head, sep, tail = out.partition('## Reading')
                out = head.rstrip() + '\n' + yt.group(0).rstrip() + '\n\n' + sep + tail
        if keep:
            out = out.split('## Reading', 1)[0] + keep
        with open(p, 'w', encoding='utf-8') as f:
            f.write(out)
        print(f'\nwrote {os.path.relpath(p, ROOT)}')
    else:
        print('\nnot written to a file: this reel has no row with story_dir in library/reels.csv')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['whoami', 'pull', 'refresh', 'report', 'postmortem', 'discover', 'hashtag', 'comments'])
    ap.add_argument('--reel', help='postmortem: local_name, story_dir, permalink or media id (default: the newest reel)')
    ap.add_argument('--users', nargs='*', help='discover: handles (default: library/creators.txt)')
    ap.add_argument('--limit', type=int, default=50, help='discover: recent media per creator')
    ap.add_argument('--top', type=int, default=25, help='discover: rows to print')
    ap.add_argument('--add', type=int, default=0, help='discover: add the top N new fresh outliers to the reference library')
    ap.add_argument('--min-outlier', type=float, default=3, help='discover --add: at least this many times the creator median')
    ap.add_argument('--max-age', type=float, default=7, help='discover --add: posted at most this many days ago')
    ap.add_argument('--tags', nargs='*', help='hashtag: hashtags to search (30 different ones per week)')
    ap.add_argument('--recent', action='store_true', help='hashtag: also fetch recent_media (last 24 h)')
    ap.add_argument('--vote', help='comments: comma-separated vote words to tally, e.g. OPEN,RUN')
    ap.add_argument('--mock', action='store_true', help='use library/fixtures/ig_mock.json instead of the API')
    a = ap.parse_args()
    if not a.mock and a.cmd not in ('report', 'postmortem') and not read_env().get('IG_TOKEN', '').strip():
        die(NO_TOKEN, 2)
    try:
        {'whoami': cmd_whoami, 'pull': cmd_pull, 'refresh': cmd_refresh, 'report': cmd_report, 'postmortem': cmd_postmortem, 'discover': cmd_discover, 'hashtag': cmd_hashtag, 'comments': cmd_comments}[a.cmd](a)
    except APIError as e:
        die(f'Instagram API error: {e}')
    except Exception as e:  # never let a traceback leak a URL with the token
        die(f'error: {type(e).__name__}: {mask(e)}')


if __name__ == '__main__':
    main()
