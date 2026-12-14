#!/usr/bin/env python3
"""Publish a finished reel as a YouTube Short (approve-first: only run after the account holder says "post it").

    python3 reelkit/insights/yt_post.py <video.mp4> --caption-file reels/<name>/caption.txt --yes
        [--reel <name>] [--kids | --not-kids] [--privacy public|unlisted|private] [--dry-run]

The upload itself is done by porjo/youtubeuploader (`brew install youtubeuploader`, Apache-2.0); this wrapper
only turns our caption.txt into its metadata JSON and checks the file is a Short. Setup: docs/youtube-setup.md.
Credentials live in .youtube/ (gitignored): client_secrets.json from Google Cloud, request.token after first login.

How the caption maps:
  title        first line of caption.txt, cut to fit, plus " #Shorts" (YouTube caps titles at 100 characters)
  description  the whole caption
  tags         the caption's hashtags, without the #
  made for kids  always no (owner, 2026-12-13: made-for-kids loses comments and personalized ads).
               --kids exists but is used only if the owner asks for it on that post.
A Short is a vertical or square video of at most 3 minutes; YouTube decides that from the file, not from a flag.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
YTDIR = os.path.join(ROOT, '.youtube')
SECRETS = os.path.join(YTDIR, 'client_secrets.json')
TOKEN = os.path.join(YTDIR, 'request.token')


def die(msg, code=1):
    print(msg, file=sys.stderr); sys.exit(code)


def probe(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                          'stream=width,height:format=duration', '-of', 'json', path],
                         capture_output=True, text=True, check=True).stdout
    j = json.loads(out); s = j['streams'][0]
    return int(s['width']), int(s['height']), float(j['format']['duration'])


def meta_from_caption(text, kids, privacy):
    text = text.replace('<', '').replace('>', '').strip()  # YouTube rejects angle brackets in title/description
    first = next((l.strip() for l in text.splitlines() if l.strip()), '')
    first = re.sub(r'\s*#\w+', '', first).strip() or 'storytime'
    suffix = ' #Shorts'
    if len(first) + len(suffix) > 100:
        first = first[:100 - len(suffix) - 1].rsplit(' ', 1)[0] + '…'
    tags, total = [], 0
    for t in dict.fromkeys(h.lower() for h in re.findall(r'#(\w+)', text)):
        if total + len(t) + 1 > 450: break  # API limit is 500 characters for all tags
        tags.append(t); total += len(t) + 1
    return {'title': first + suffix, 'description': text, 'tags': tags, 'privacyStatus': privacy,
            'madeForKids': kids, 'categoryId': '1',  # Film & Animation
            'containsSyntheticMedia': False, 'embeddable': True, 'publicStatsViewable': True}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('video'); ap.add_argument('--caption-file', required=True)
    ap.add_argument('--reel', help='reel name for library/yt_posts.json (default: the caption file\'s folder)')
    k = ap.add_mutually_exclusive_group()
    k.add_argument('--kids', dest='kids', action='store_true', default=None, help='declare made for kids')
    k.add_argument('--not-kids', dest='kids', action='store_false', help='declare not made for kids')
    ap.add_argument('--privacy', default='public', choices=['public', 'unlisted', 'private'])
    ap.add_argument('--yes', action='store_true', help='required: the account holder approved this exact post')
    ap.add_argument('--dry-run', action='store_true', help='print the metadata and checks, upload nothing')
    ap.add_argument('--force', action='store_true', help='post even if this reel already has a Short in yt_posts.json')
    a = ap.parse_args()
    reel = a.reel or os.path.basename(os.path.dirname(os.path.abspath(a.caption_file)))
    log = os.path.join(ROOT, 'library', 'yt_posts.json')  # yt_stats.py reads this to name each video's reel
    posts = json.load(open(log)) if os.path.isfile(log) else []
    done = [p for p in posts if p.get('reel') == reel]
    if done and not a.force:  # issue #10: a retry must never make a second Short
        vid = done[-1].get('video_id', '')
        print(f'PUBLISHED youtube {vid}  https://www.youtube.com/shorts/{vid}  (already posted {done[-1].get("posted_at", "")}; '
              f'not posting again. --force to post anyway)')
        return

    if not os.path.isfile(a.video): die(f'no such video: {a.video}', 2)
    w, h, dur = probe(a.video)
    if w > h: die(f'{w}x{h} is landscape; a Short must be vertical or square', 2)
    if dur > 180: die(f'{dur:.0f} s is over the 3-minute Shorts limit', 2)

    kids = bool(a.kids)  # default: not made for kids (owner's standing choice)

    meta = meta_from_caption(open(a.caption_file, encoding='utf-8').read(), kids, a.privacy)
    print(f'{w}x{h}, {dur:.1f} s; made for kids: {"yes" if kids else "no"}; privacy: {a.privacy}')
    print(json.dumps(meta, ensure_ascii=False, indent=2))
    if a.dry_run: return
    if not a.yes:
        die('Refusing to post without --yes (approve-first: the account holder must say "post it").', 2)
    exe = shutil.which('youtubeuploader') or '/opt/homebrew/bin/youtubeuploader'
    if not os.path.exists(exe): die('youtubeuploader not found: brew install youtubeuploader', 2)
    if not os.path.isfile(SECRETS): die(f'missing {SECRETS}; see docs/youtube-setup.md', 2)
    if not os.path.isfile(TOKEN) and os.environ.get('REEL_LOOP_HEADLESS'):
        die('no YouTube login yet: the owner signs in once by hand (docs/youtube-setup.md)', 2)
    if not os.path.isfile(TOKEN):
        print('First sign-in: a browser window opens. Pick the channel, allow YouTube access, then come back here.', flush=True)

    with tempfile.TemporaryDirectory() as td:
        mj, out = os.path.join(td, 'meta.json'), os.path.join(td, 'out.json')
        json.dump(meta, open(mj, 'w', encoding='utf-8'), ensure_ascii=False)
        r = subprocess.run([exe, '-filename', os.path.abspath(a.video), '-metaJSON', mj, '-metaJSONout', out,
                            '-secrets', SECRETS, '-cache', TOKEN, '-sendFilename=false', '-quiet', '-oAuthPort', '8091'])
        if r.returncode != 0 or not os.path.isfile(out):
            die('upload failed (see above). Check YouTube Studio before retrying: a failed upload can still publish.')
        vid = json.load(open(out)).get('id', '')
    print(f'PUBLISHED youtube {vid}  https://www.youtube.com/shorts/{vid}')
    posts = json.load(open(log)) if os.path.isfile(log) else []
    posts.append({'reel': reel, 'video_id': vid, 'posted_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())})
    json.dump(posts, open(log, 'w'), indent=1)


if __name__ == '__main__':
    main()
