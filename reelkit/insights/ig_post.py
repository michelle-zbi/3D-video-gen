#!/usr/bin/env python3
"""Publish a finished reel to Instagram (approve-first: only run after the account holder says "post it").

    python3 reelkit/insights/ig_post.py <video.mp4> --caption-file cap.txt --yes [--trial]

Resumable upload straight to Meta (no public URL / hosting needed):
  1. POST /{ig-user}/media  media_type=REELS upload_type=resumable  -> container id + upload uri
  2. POST the file bytes to rupload.facebook.com (Authorization: OAuth <token>)
  3. poll the container until status_code == FINISHED
  4. POST /{ig-user}/media_publish creation_id=<container>  -> media id, permalink
The token is read from .env, sent only in POST bodies/headers, and never printed.
"""
import argparse, json, os, sys, time, urllib.error, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ig_stats import Live, APIError, FB_API, read_env, mask, die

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
    try:
        q = {'media_type': 'REELS', 'caption': caption,
             'share_to_feed': 'false' if a.no_feed else 'true', 'access_token': tok}
        if a.video_url: q['video_url'] = a.video_url
        else: q['upload_type'] = 'resumable'
        if a.trial:
            q['trial_params'] = json.dumps({'graduation_strategy': 'MANUAL'})
        r = post(f'{FB_API}/{ver}/{igid}/media', q); cid = r['id']
        print(f'container {cid}; ' + ('Meta is fetching the URL…' if a.video_url else f'uploading {size/1e6:.0f} MB…'), flush=True)
        uri = r.get('uri') or f'https://rupload.facebook.com/ig-api-upload/{ver}/{cid}'
        # rupload has a ~30 s server deadline after the last byte; when Meta's ingest is slow it answers
        # 400 ProcessingFailedError even though it has the file, so the container status is the verdict.
        upErr = None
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
            if st in ('ERROR', 'EXPIRED'): die(f'processing failed: {mask(json.dumps(s))}' + (f' (upload: {upErr[:160]})' if upErr else ''))
            if i % 4 == 0: print(f'  processing… ({st})', flush=True)
            time.sleep(15)
        else:
            die(f'still processing after 10 min; container {cid} can be published later with media_publish' + (f' (upload: {upErr[:160]})' if upErr else ''))
        pub = post(f'{FB_API}/{ver}/{igid}/media_publish', {'creation_id': cid, 'access_token': tok})
        mid = pub['id']
        info = c._raw(FB_API, f'/{mid}', {'fields': 'permalink,timestamp'})
        print(f"PUBLISHED media {mid}  {info.get('permalink','')}  {info.get('timestamp','')}")
    except APIError as e:
        die(f'Instagram API error: {e}')
    except Exception as e:
        die(f'error: {type(e).__name__}: {mask(e)}')

if __name__ == '__main__':
    main()
