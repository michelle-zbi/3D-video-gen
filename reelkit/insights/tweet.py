#!/usr/bin/env python3
"""Save a tweet as an idea source: tweet.py https://x.com/<user>/status/<id>

Prints the text, the numbers and any quoted post, and saves library/refs/tweets/<id>.json (gitignored). Exit code 3 means
the tweet carries a video: add_ref.sh then studies the video too. Reads through api.fxtwitter.com (free, no key, run by
the FxEmbed project, not by X), so it can stop working; then paste the text or a screenshot instead.
"""
import json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def main():
    m = re.search(r'(?:x|twitter)\.com/\w+/status/(\d+)', sys.argv[1] if len(sys.argv) > 1 else '')
    if not m:
        sys.exit(__doc__)
    req = urllib.request.Request(f'https://api.fxtwitter.com/i/status/{m[1]}', headers={'User-Agent': 'reel-script-notes/1.0'})
    try:
        t = json.load(urllib.request.urlopen(req, timeout=20)).get('tweet')
    except Exception as e:
        sys.exit(f'could not read the tweet ({e}); paste its text instead')
    if not t:
        sys.exit('no tweet came back (deleted, private or age-restricted); paste its text instead')
    media = t.get('media') or {}
    rec = dict(url=t.get('url'), author=(t.get('author') or {}).get('screen_name'), text=t.get('text'),
               created=t.get('created_at'), likes=t.get('likes'), reposts=t.get('retweets'), replies=t.get('replies'),
               views=t.get('views'), quoted=(t.get('quote') or {}).get('text'),
               photos=[p.get('url') for p in media.get('photos') or []], has_video=bool(media.get('videos')))
    d = os.path.join(ROOT, 'library/refs/tweets'); os.makedirs(d, exist_ok=True)
    json.dump(rec, open(os.path.join(d, m[1] + '.json'), 'w'), indent=1, ensure_ascii=False)
    print(json.dumps(rec, indent=1, ensure_ascii=False))
    sys.exit(3 if rec['has_video'] else 0)


if __name__ == '__main__':
    main()
