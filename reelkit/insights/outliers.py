#!/usr/bin/env python3
"""Which recent videos from accounts we follow did far better than that account usually does (TikTok and YouTube Shorts).

  outliers.py                        accounts from library/watch_accounts.txt (one URL per line, gitignored)
  outliers.py <url> [<url> ...]      e.g. https://www.tiktok.com/@name  https://www.youtube.com/@name/shorts
  options: --limit 40 (videos read per account)  --min 3 (times the account's median)  --max-age 30 (days, when known)

Lists only; nothing is downloaded. Study a hit with reelkit/insights/add_ref.sh <link>.
Instagram has its own route through the Meta API: ig_stats.py discover.
Writes library/refs/outliers.json (gitignored). Needs yt-dlp.
"""
import argparse, json, os, statistics, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def listing(url, n, *extra):
    r = subprocess.run(['yt-dlp', *extra, '-J', '--no-warnings', '--playlist-end', str(n), url], capture_output=True, text=True)
    try:
        es = [e for e in (json.loads(r.stdout) or {}).get('entries') or [] if e]
    except ValueError:
        es = []
    if r.returncode and not es:
        print(f"  {url}: FAILED, {(r.stderr.strip().splitlines() or ['no message'])[0][:300]}", file=sys.stderr); return None
    return es


def videos(url, n):
    es = listing(url, n, '--flat-playlist')
    # the YouTube Shorts tab lists titles only (no views, dates or lengths): read each video's own page, about 1 s each
    if es and 'youtube.com' in url and not any(e.get('view_count') for e in es):
        es = listing(url, n, '--skip-download', '--ignore-errors')
    return es


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('urls', nargs='*'); ap.add_argument('--limit', type=int, default=40)
    ap.add_argument('--min', type=float, default=3); ap.add_argument('--max-age', type=float, default=30)
    a = ap.parse_args()
    lst = os.path.join(ROOT, 'library/watch_accounts.txt')
    urls = a.urls or ([x for x in (l.split('#')[0].strip() for l in open(lst)) if x] if os.path.exists(lst) else [])
    if not urls:
        sys.exit(f'no accounts: pass URLs or add them to {os.path.relpath(lst, ROOT)}')
    rows, failed = [], 0
    for u in urls:
        es = videos(u, a.limit)
        if es is None:
            failed += 1; continue
        seen = [e for e in es if e.get('view_count')]
        if len(seen) < 5:
            print(f'  {u}: only {len(seen)} videos with view counts, too few to compare', file=sys.stderr); continue
        med = statistics.median(e['view_count'] for e in seen)
        print(f'  {u}: {len(seen)} videos, median {med:,.0f} views', file=sys.stderr)
        for e in seen:
            age = (time.time() - e['timestamp']) / 86400 if e.get('timestamp') else None
            x = e['view_count'] / med
            if x >= a.min and (age is None or age <= a.max_age):
                rows.append(dict(times_median=round(x, 1), views=e['view_count'], age_days=age and round(age, 1),
                                 seconds=e.get('duration'), account=u, url=e.get('webpage_url') or e.get('url'),
                                 title=(e.get('title') or e.get('description') or '')[:90]))
    rows.sort(key=lambda r: -r['times_median'])
    out = os.path.join(ROOT, 'library/refs/outliers.json'); os.makedirs(os.path.dirname(out), exist_ok=True)
    json.dump(rows, open(out, 'w'), indent=1)
    for r in rows:
        age = f"{r['age_days']:.0f}d" if r['age_days'] is not None else 'age ?'
        print(f"{r['times_median']:6.1f}x {r['views']:>11,} {age:>6}  {r['url']}  {r['title']}")
    print(f'{len(rows)} outliers from {len(urls) - failed} of {len(urls)} accounts', file=sys.stderr)
    if failed == len(urls):
        sys.exit(1)


if __name__ == '__main__':
    main()
