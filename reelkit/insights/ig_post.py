#!/usr/bin/env python3
"""Publish a finished reel to Instagram (approve-first: only run after the account holder says "post it").

    python3 reelkit/insights/ig_post.py <video.mp4> --caption-file cap.txt --yes [--trial]

Resumable upload straight to Meta (no public URL / hosting needed):
  1. POST /{ig-user}/media  media_type=REELS upload_type=resumable  -> container id + upload uri
  2. POST the file bytes to rupload.facebook.com (Authorization: OAuth <token>)
  3. poll the container until status_code == FINISHED
  4. POST /{ig-user}/media_publish creation_id=<container>  -> media id, permalink
The token is read from .env, sent only in POST bodies/headers, and never printed.

Guards (issues #8, #9), checked before anything is uploaded; --force skips the first three:
  same file  a video file (by content hash) that this script has posted before is refused, exit 5, whatever its caption
             or path now. Every post is recorded in library/ig_posts.json (local, gitignored).
  spacing    at most two posts per local calendar day, at least 6 h apart (DAILY.md §5), read from the account's
             own recent posts, so posts made outside the loop count too. Refusal exits 4 and says when it is allowed.
  duplicate  a post from the last 48 h with exactly this caption means this reel is already up: print it, exit 0.
  resume     the container id is saved in logs/ig_pending.json (per video file) as soon as it exists and removed after
             publishing. A rerun after a failure checks that container first: PUBLISHED -> report it, exit 0;
             FINISHED or IN_PROGRESS with the same caption -> publish it without uploading again; else start over.
"""
import argparse, datetime, hashlib, json, os, sys, time, urllib.error, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ig_stats import Live, APIError, FB_API, read_env, mask, die

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PENDING = os.path.join(ROOT, 'logs', 'ig_pending.json')
POSTED = os.path.join(ROOT, 'library', 'ig_posts.json')
MIN_GAP_H, PER_DAY, DUP_WINDOW_H = 6, 2, 48
EXIT_SPACING, EXIT_SAME_FILE = 4, 5


def parse_ts(ts):
    """Graph API timestamp '2026-12-12T21:33:24+0000' -> aware datetime."""
    return datetime.datetime.strptime(ts, '%Y-%m-%dT%H:%M:%S%z')


def spacing_problem(times, now):
    """(reason, allowed_at) if posting at `now` breaks the spacing rule, else None. times/now are aware datetimes."""
    if not times:
        return None
    local = now.astimezone()
    last = max(times)
    rules = []
    if now - last < datetime.timedelta(hours=MIN_GAP_H):
        rules.append((f'the last post went out {(now - last).total_seconds() / 3600:.1f} h ago; posts are at least '
                      f'{MIN_GAP_H} h apart', last + datetime.timedelta(hours=MIN_GAP_H)))
    today = [t for t in times if t.astimezone().date() == local.date()]
    if len(today) >= PER_DAY:
        midnight = (local + datetime.timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
        rules.append((f'{len(today)} posts already went out today; at most {PER_DAY} a day', midnight))
    if not rules:
        return None
    return '; '.join(r for r, _ in rules), max(at for _, at in rules)


def same_caption(media, caption, now):
    """The most recent post from the last DUP_WINDOW_H hours whose caption is exactly this one, or None."""
    for m in media:
        ts = m.get('timestamp')
        if ts and (m.get('caption') or '').strip() == caption and now - parse_ts(ts) < datetime.timedelta(hours=DUP_WINDOW_H):
            return m
    return None


def load_pending():
    try:
        return json.load(open(PENDING))
    except (OSError, ValueError):
        return {}


def save_pending(d):
    os.makedirs(os.path.dirname(PENDING), exist_ok=True)
    tmp = PENDING + '.tmp'
    json.dump(d, open(tmp, 'w'), indent=1)
    os.replace(tmp, PENDING)


def drop_pending(key):
    d = load_pending()
    if d.pop(key, None) is not None:
        save_pending(d)


def file_sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def load_posted():
    try:
        return json.load(open(POSTED))
    except (OSError, ValueError):
        return {}


def record_posted(vsha, video, m):
    """Remember that this file's bytes are on Instagram, so a rerun with an edited caption cannot post it again."""
    d = load_posted()
    d.setdefault(vsha, {'video': os.path.abspath(video), 'media_id': m.get('id', ''),
                        'permalink': m.get('permalink', ''), 'posted_at': m.get('timestamp', '')})
    os.makedirs(os.path.dirname(POSTED), exist_ok=True)
    tmp = POSTED + '.tmp'
    json.dump(d, open(tmp, 'w'), indent=1)
    os.replace(tmp, POSTED)


def report_published(m, note=''):
    """The line loop.sh reads the permalink from."""
    print(f"PUBLISHED media {m.get('id', '')}  {m.get('permalink', '')}  {m.get('timestamp', '')}{note}")

def post(url, fields=None, data=None, headers=None):
    body = data if data is not None else urllib.parse.urlencode(fields or {}).encode()
    req = urllib.request.Request(url, data=body, method='POST', headers={'User-Agent': 'reelkit-ig-post', **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        try:
            err = json.loads(e.read().decode())
            if isinstance(err, dict) and 'debug_info' in err:  # rupload's error shape
                d = err['debug_info']; err = {'message': f"{d.get('type')}: {d.get('message')} (retriable={d.get('retriable')})"}
            err = err.get('error', err) if isinstance(err, dict) else err
            msg = err.get('message', '') if isinstance(err, dict) else str(err)
            extra = f" (code={err.get('code')}, subcode={err.get('error_subcode')}, {err.get('error_user_msg','')})" if isinstance(err, dict) else ''
        except ValueError:
            msg, extra = '', ''
        raise APIError(f'HTTP {e.code}: {mask(msg)}{mask(extra)}') from None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('video'); ap.add_argument('--caption-file', required=True)
    ap.add_argument('--yes', action='store_true', help='required: the account holder approved this exact post')
    ap.add_argument('--trial', action='store_true', help='post as a trial reel (shown to non-followers first)')
    ap.add_argument('--no-feed', action='store_true', help="don't also show it in the profile grid/feed")
    ap.add_argument('--video-url', help='public https URL of the same mp4: Meta fetches it instead of the rupload upload '
                    '(use when rupload stalls; 2026-11-25 rupload stuck IN_PROGRESS on reels > ~40 s)')
    ap.add_argument('--force', action='store_true', help='skip the same-file, duplicate-caption and spacing checks (owner said so)')
    a = ap.parse_args()
    if not a.yes:
        die('Refusing to post without --yes (approve-first: the account holder must say "post it").', 2)
    tok = read_env().get('IG_TOKEN', '').strip()
    if not tok.startswith('EAA'):
        die('ig_post.py expects the Unified-login system-user token (EAA…) in .env as IG_TOKEN.', 2)
    c = Live(tok); igid = c._fb_ig_user()
    caption = open(a.caption_file).read().strip()
    size = os.path.getsize(a.video)
    ver = os.environ.get('IG_FB_VERSION', 'v23.0')
    sha = hashlib.sha1(caption.encode()).hexdigest()
    key = os.path.abspath(a.video)
    vsha = file_sha(a.video)
    now = datetime.datetime.now(datetime.timezone.utc)
    try:
        resume = None
        p = load_pending().get(key)
        if p:  # an earlier attempt for this file got as far as a container: find out what became of it
            try:
                st = c._raw(FB_API, f"/{p['container']}", {'fields': 'status_code'}).get('status_code')
            except APIError:
                st = None
            print(f"earlier attempt {p.get('created', '')}: container {p['container']} is {st or 'gone'}", flush=True)
            if st == 'PUBLISHED':
                drop_pending(key)
                media = c._raw(FB_API, f'/{igid}/media', {'fields': 'id,caption,permalink,timestamp', 'limit': 10}).get('data', [])
                m = same_caption(media, caption, now)
                if m: record_posted(vsha, a.video, m); report_published(m, '  (published by the earlier attempt)')
                else: record_posted(vsha, a.video, {'id': '', 'permalink': f"container {p['container']}"}); print(f"PUBLISHED by the earlier attempt (container {p['container']}); its permalink is not among the last 10 posts")
                return
            if st in ('FINISHED', 'IN_PROGRESS') and p.get('caption_sha') == sha:
                resume = p['container']
            else:
                drop_pending(key)  # failed, expired, or the caption changed since: start over
        if not a.force and not resume:
            prev = load_posted().get(vsha)
            if prev:
                die(f"not posting: this exact video file is already on Instagram ({prev.get('permalink') or prev.get('media_id')}, "
                    f"{prev.get('posted_at', '')}; posted from {prev.get('video', '')}). Nothing was uploaded. "
                    f"To post it again anyway: FORCE=1 reelkit/loop.sh approve post <name> (or ig_post.py --force).", EXIT_SAME_FILE)
        if not a.force:
            media = c._raw(FB_API, f'/{igid}/media', {'fields': 'id,caption,permalink,timestamp', 'limit': 10}).get('data', [])
            m = None if resume else same_caption(media, caption, now)
            if m:
                record_posted(vsha, a.video, m)
                report_published(m, f'  (already posted with this exact caption; not posting again. --force to post anyway)')
                return
            bad = spacing_problem([parse_ts(x['timestamp']) for x in media if x.get('timestamp')], now)
            if bad:
                reason, at = bad
                die(f"not posting now: {reason}. Allowed from {at.astimezone():%Y-%m-%d %H:%M}. Nothing was uploaded. "
                    f"To post anyway: FORCE=1 reelkit/loop.sh approve post <name> (or ig_post.py --force).", EXIT_SPACING)
        upErr = None
        if resume:
            cid = resume
            print(f'resuming container {cid}: not uploading again', flush=True)
        else:
            q = {'media_type': 'REELS', 'caption': caption,
                 'share_to_feed': 'false' if a.no_feed else 'true', 'access_token': tok}
            if a.video_url: q['video_url'] = a.video_url
            else: q['upload_type'] = 'resumable'
            if a.trial:
                q['trial_params'] = json.dumps({'graduation_strategy': 'MANUAL'})
            r = post(f'{FB_API}/{ver}/{igid}/media', q); cid = r['id']
            d = load_pending(); d[key] = {'container': cid, 'caption_sha': sha, 'created': now.isoformat(timespec='seconds')}; save_pending(d)
            print(f'container {cid}; ' + ('Meta is fetching the URL…' if a.video_url else f'uploading {size/1e6:.0f} MB…'), flush=True)
            uri = r.get('uri') or f'https://rupload.facebook.com/ig-api-upload/{ver}/{cid}'
            # rupload has a ~30 s server deadline after the last byte; when Meta's ingest is slow it answers
            # 400 ProcessingFailedError even though it has the file, so the container status is the verdict.
            # Send in 4 MB chunks (offset header): this Mac uploads at ~2.6 Mbps, and a one-shot POST of a
            # 60–180 MB file can fail mid-request. Files over ~60 MB often answer ProcessingFailedError on the last chunk
            # and never finish processing (2026-11-25: 61 MB finished, 93 MB stuck) — keep IG files ≲ 55 MB.
            # Each non-final chunk answers PartialRequestError (retriable) — that's the "send more" signal.
            data = open(a.video, 'rb').read(); CH = 4 << 20; off = size if a.video_url else 0
            while off < size:
                for attempt in range(4):
                    try:
                        up = post(uri, data=data[off:off + CH], headers={'Authorization': f'OAuth {tok}', 'offset': str(off), 'file_size': str(size)})  # no Content-Type: rupload 400s on it
                        break
                    except Exception as e:  # APIError or a dropped connection
                        upErr = mask(e)
                        print(f'  chunk @{off/1e6:.0f} MB failed ({upErr[:120]}); retry {attempt + 1}', flush=True)
                        if 'ProcessingFailed' in upErr:  # bytes are in; retrying resets the upload (412 offset 0)
                            up = {'error': upErr}; break
                        time.sleep(5)
                else:
                    break  # give up sending; the container status below is the verdict
                off += CH
                print(f'  sent {min(off, size)/1e6:.0f}/{size/1e6:.0f} MB', flush=True)
            if not a.video_url: print('upload:', mask(json.dumps(up))[:200] if off >= size else f'stopped at {off/1e6:.0f} MB', flush=True)
        for i in range(40):  # up to ~10 min of processing; 15 s apart to stay under the app rate limit (#4)
            s = c._raw(FB_API, f'/{cid}', {'fields': 'status_code,status'})
            st = s.get('status_code')
            if st == 'FINISHED': break
            if st in ('ERROR', 'EXPIRED'):
                drop_pending(key)
                die(f'processing failed: {mask(json.dumps(s))}' + (f' (upload: {upErr[:160]})' if upErr else ''))
            if i % 4 == 0: print(f'  processing… ({st})', flush=True)
            time.sleep(15)
        else:
            die(f'still processing after 10 min; run the same command again later to publish container {cid} without uploading again' + (f' (upload: {upErr[:160]})' if upErr else ''))
        pub = post(f'{FB_API}/{ver}/{igid}/media_publish', {'creation_id': cid, 'access_token': tok})
        drop_pending(key)
        mid = pub['id']
        info = {'id': mid, **c._raw(FB_API, f'/{mid}', {'fields': 'permalink,timestamp'})}
        record_posted(vsha, a.video, info)
        report_published(info)
    except APIError as e:
        die(f'Instagram API error: {e}')
    except Exception as e:
        die(f'error: {type(e).__name__}: {mask(e)}')

if __name__ == '__main__':
    main()
