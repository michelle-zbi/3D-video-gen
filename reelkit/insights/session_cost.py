#!/usr/bin/env python3
"""What a reel cost in model tokens and time, from Claude Code's own session transcripts. Uses no model tokens.

  python3 reelkit/insights/session_cost.py --reel figuring            # find the sessions that built it, write cost.json
  python3 reelkit/insights/session_cost.py --reel figuring --session 98d56bba   # count these sessions only (id prefix)
  python3 reelkit/insights/session_cost.py --list                     # every session: when, tokens, which reels it touched
  python3 reelkit/insights/session_cost.py --harness                  # what building the harness (reelkit/, docs/, skills...) cost
  python3 reelkit/insights/session_cost.py --harness --since 2026-12-12

Claude Code keeps one transcript per session in ~/.claude/projects/<repo path with dashes>/<session>.jsonl, with the
token usage of every model reply, and subagent transcripts in <session>/subagents/. A session is not tied to a reel, so
a session is counted for the reel whose folder (reels/<name>/) its tool calls name most often; a session that also
worked on other reels or on the harness is still counted whole, and cost.json says what share of its reel mentions
were this reel's. Give --session to override. The cold-watch critic runs outside the session (its own `claude` call),
so its tokens are added from reels/<name>/critic/runs.jsonl.

Writes reels/<name>/cost.json (local, gitignored) and prints the totals. No prices: token counts and time only.

--harness counts the sessions that mostly changed the harness rather than a reel: each file a session edits (Edit/Write)
or writes from the shell (redirects, tee, sed -i, open(...,'w')) is filed under the reel folder it is in, or under the harness area (reelkit/, docs/, library/, .claude/, top-level
files that exist; generated folders such as logs/ and audio/ are skipped) when it is outside reels/. A session is a harness session when more of its edited files are harness files than
reel files. Reading reels/santacon/ as a model does not count; only edits do. Writes logs/harness_cost.json (gitignored).
"""
import argparse, collections, datetime as dt, glob, json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
IDLE = 300  # a gap longer than this between two transcript lines is not counted as working time
KEYS = ('input', 'cache_write', 'cache_read', 'output')


def project_dir():
    d = os.path.expanduser('~/.claude/projects/' + re.sub(r'[^A-Za-z0-9]', '-', ROOT))
    if not os.path.isdir(d):
        sys.exit(f'no Claude Code transcripts for this repo at {d}')
    return d


def ts(s):
    try:
        return dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
    except Exception:
        return None


NOT_HARNESS = {'logs', 'audio', 'music', 'assets', 'out', 'renders', 'scratchpad', 'node_modules', '.venv', '.git'}
EDIT_TOOLS = ('Edit', 'Write', 'MultiEdit', 'NotebookEdit')
# files a shell command writes: redirect targets, tee, sed -i, and open('<file>', 'w') in an inline python script
BASH_WRITES = (r'>>?\s*([\w./~-]+)', r'\btee\s+(?:-a\s+)?([\w./~-]+)', r'\bsed\s+-i\s*(?:\'\'|"")?\s+.*?\s([\w./~-]+\.\w+)\s*(?:$|[;&|])',
               r'open\(\s*[\'"]([\w./~-]+)[\'"]\s*,\s*[\'"][wa]')


def area(path):
    """'reel:<name>' for a file in reels/<name>/, the top folder (or 'root') for another file in the repo, else None."""
    p = os.path.abspath(path) if path.startswith('/') else os.path.join(ROOT, path)
    if not p.startswith(ROOT + os.sep):
        return None
    rel = os.path.relpath(p, ROOT).split(os.sep)
    if rel[0] == 'reels':
        return 'reel:' + rel[1] if len(rel) > 2 else None
    if rel[0] in NOT_HARNESS or not os.path.isfile(p):  # generated output, or not a real file (a '>' in inline code)
        return None
    return rel[0] if len(rel) > 1 else 'root'


def read(path, reels=None, edits=None):
    """Token usage (one count per API message id), time stamps, and reel-folder mentions in tool calls."""
    use, stamps, models = {}, [], collections.Counter()
    for line in open(path, errors='replace'):
        try:
            d = json.loads(line)
        except Exception:
            continue
        t = ts(d.get('timestamp') or '')
        if t:
            stamps.append(t)
        if d.get('type') != 'assistant':
            continue
        m = d.get('message') or {}
        u = m.get('usage')
        if u and m.get('id'):
            use[m['id']] = u  # the same usage is repeated on each content block of one reply
            models[m.get('model') or '?'] += 0
        if reels is not None:
            for b in m.get('content') or []:
                if isinstance(b, dict) and b.get('type') == 'tool_use':
                    for name in re.findall(r'reels/([A-Za-z0-9_]+)/', json.dumps(b.get('input') or {})):
                        reels[name] += 1
                    if edits is None:
                        continue
                    inp = b.get('input') or {}
                    fps = []
                    if b.get('name') in EDIT_TOOLS:
                        fps = [inp.get('file_path') or inp.get('notebook_path') or '']
                    elif b.get('name') == 'Bash':
                        cmd = inp.get('command') or ''
                        fps = [f for pat in BASH_WRITES for f in re.findall(pat, cmd, re.M)]
                    for fp in fps:
                        if not fp or fp.startswith(('/dev/', '/tmp', '/private/', '~', '&')):
                            continue
                        a_ = area(fp)
                        if a_:
                            edits[a_].add(os.path.relpath(fp if fp.startswith('/') else os.path.join(ROOT, fp), ROOT))
    tok = dict.fromkeys(KEYS, 0)
    for u in use.values():
        tok['input'] += u.get('input_tokens') or 0
        tok['cache_write'] += u.get('cache_creation_input_tokens') or 0
        tok['cache_read'] += u.get('cache_read_input_tokens') or 0
        tok['output'] += u.get('output_tokens') or 0
    stamps.sort()
    active = sum(min((b - a).total_seconds(), IDLE) for a, b in zip(stamps, stamps[1:]) if (b - a).total_seconds() <= IDLE)
    return {'tokens': tok, 'replies': len(use), 'models': sorted(models),
            'start': stamps[0] if stamps else None, 'end': stamps[-1] if stamps else None, 'active_s': int(active)}


def session(path):
    reels, edits = collections.Counter(), collections.defaultdict(set)
    main = read(path, reels, edits)
    subs = [read(p, reels, edits) for p in sorted(glob.glob(os.path.join(path[:-6], 'subagents', '*.jsonl')))]
    files = {k: sorted(v) for k, v in edits.items()}
    n_reel = sum(len(v) for k, v in files.items() if k.startswith('reel:'))
    n_harness = sum(len(v) for k, v in files.items() if not k.startswith('reel:'))
    return {'id': os.path.basename(path)[:-6], 'main': main, 'subs': subs, 'reels': reels, 'edits': files,
            'kind': 'harness' if n_harness > n_reel else 'reel' if n_reel else 'none'}


def add(a, b):
    for k in KEYS:
        a[k] += b[k]
    return a


def fmt(tok):
    return f"{tok['output']:>9,} out  {tok['input'] + tok['cache_write']:>10,} fresh in  {tok['cache_read']:>12,} cached re-reads"


def hm(s):
    return f'{s // 3600} h {s % 3600 // 60:02d} min'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--reel')
    ap.add_argument('--session', action='append', default=[], help='session id or prefix; repeatable')
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--harness', action='store_true', help='cost of the sessions that mostly edited the harness')
    ap.add_argument('--since', help='with --harness: only sessions starting on or after this date (YYYY-MM-DD)')
    a = ap.parse_args()
    if not a.reel and not a.list and not a.harness:
        ap.error('give --reel <name>, --harness or --list')
    sessions = [session(p) for p in sorted(glob.glob(os.path.join(project_dir(), '*.jsonl')))]
    sessions = [s for s in sessions if s['main']['replies']]
    sessions.sort(key=lambda s: s['main']['start'])
    if a.list:
        for s in sessions:
            tok = add(dict(s['main']['tokens']), {k: sum(x['tokens'][k] for x in s['subs']) for k in KEYS})
            top = ', '.join(f'{n} {c}' for n, c in s['reels'].most_common(4)) or '-'
            print(f"{s['id'][:8]}  {s['main']['start'].astimezone():%Y-%m-%d %H:%M}  {hm(s['main']['active_s']):>10}  {tok['output']:>9,} out  {s['kind']:<7}  reels: {top}")
        return
    if a.harness:
        return harness(sessions, a)
    rdir = os.path.join(ROOT, 'reels', a.reel)
    if not os.path.isdir(rdir):
        sys.exit(f'no reels/{a.reel}/')
    if a.session:
        picked = [s for s in sessions if any(s['id'].startswith(x) for x in a.session)]
    else:
        picked = [s for s in sessions if s['reels'] and s['reels'].most_common(1)[0][0] == a.reel]
    if not picked:
        sys.exit(f'no session has reels/{a.reel}/ as its most-named reel folder; see --list and pass --session')
    out = {'reel': a.reel, 'written': dt.datetime.now().astimezone().isoformat(timespec='minutes'), 'sessions': [],
           'how': 'tokens from Claude Code session transcripts, one count per API reply; active time ignores gaps over 5 min; '
                  'a session is counted whole even if it also did other work (see share_of_reel_mentions)'}
    total, active = dict.fromkeys(KEYS, 0), 0
    for s in picked:
        sub = {k: sum(x['tokens'][k] for x in s['subs']) for k in KEYS}
        n = sum(s['reels'].values())
        row = {'session': s['id'], 'start': s['main']['start'].astimezone().isoformat(timespec='minutes'),
               'end': s['main']['end'].astimezone().isoformat(timespec='minutes'), 'active_seconds': s['main']['active_s'],
               'models': s['main']['models'], 'replies': s['main']['replies'], 'main': s['main']['tokens'],
               'subagents': {'count': len(s['subs']), **sub, 'models': sorted({m for x in s['subs'] for m in x['models']})},
               'share_of_reel_mentions': round(s['reels'][a.reel] / n, 2) if n else None,
               'other_reels_named': {k: v for k, v in s['reels'].most_common(6) if k != a.reel}}
        out['sessions'].append(row)
        add(add(total, s['main']['tokens']), sub)
        active += s['main']['active_s']
    critic = {'runs': 0, **dict.fromkeys(KEYS, 0), 'seconds': 0}
    cp = os.path.join(rdir, 'critic', 'runs.jsonl')
    if os.path.exists(cp):
        for line in open(cp):
            try:
                t = json.loads(line).get('tokens') or {}
            except Exception:
                continue
            if not t:
                continue
            critic['runs'] += 1
            critic['seconds'] += t.get('seconds') or 0
            for k in KEYS:
                critic[k] += t.get(k) or 0
    out['critic'] = critic
    add(total, critic)
    out['total'] = {**total, 'active_seconds': active + critic['seconds']}
    json.dump(out, open(os.path.join(rdir, 'cost.json'), 'w'), indent=1)
    print(f'reels/{a.reel}: {len(picked)} session(s), {hm(active)} of working time')
    for r in out['sessions']:
        print(f"  {r['session'][:8]}  {r['start'][:16]}  {hm(r['active_seconds'])}  main {fmt(r['main'])}")
        if r['subagents']['count']:
            print(f"            {r['subagents']['count']} subagent(s)            {fmt(r['subagents'])}")
        if r['share_of_reel_mentions'] is not None and r['share_of_reel_mentions'] < 0.8:
            print(f"            only {r['share_of_reel_mentions']:.0%} of its reel mentions are this reel; also: {r['other_reels_named']}")
    if critic['runs']:
        print(f"  critic    {critic['runs']} run(s), {critic['seconds']} s             {fmt(critic)}")
    print(f'  total                                     {fmt(total)}')
    print(f'  -> reels/{a.reel}/cost.json')


def harness(sessions, a):
    if a.since:
        since = dt.date.fromisoformat(a.since)
        sessions = [s for s in sessions if s['main']['start'].astimezone().date() >= since]
    if a.session:
        picked = [s for s in sessions if any(s['id'].startswith(x) for x in a.session)]
    else:
        picked = [s for s in sessions if s['kind'] == 'harness']
    if not picked:
        sys.exit('no harness sessions found; see --list')
    out = {'written': dt.datetime.now().astimezone().isoformat(timespec='minutes'), 'since': a.since, 'sessions': [],
           'how': 'sessions where more edited files were outside reels/ than inside; tokens from Claude Code session '
                  'transcripts, one count per API reply; active time ignores gaps over 5 min; sessions counted whole'}
    total, active, by_area = dict.fromkeys(KEYS, 0), 0, collections.Counter()
    for s in picked:
        sub = {k: sum(x['tokens'][k] for x in s['subs']) for k in KEYS}
        harness_files = {k: v for k, v in s['edits'].items() if not k.startswith('reel:')}
        for k, v in harness_files.items():
            by_area[k] += len(v)
        out['sessions'].append({
            'session': s['id'], 'start': s['main']['start'].astimezone().isoformat(timespec='minutes'),
            'end': s['main']['end'].astimezone().isoformat(timespec='minutes'), 'active_seconds': s['main']['active_s'],
            'models': s['main']['models'], 'replies': s['main']['replies'], 'main': s['main']['tokens'],
            'subagents': {'count': len(s['subs']), **sub},
            'harness_files': harness_files,
            'reel_files': {k[5:]: len(v) for k, v in s['edits'].items() if k.startswith('reel:')}})
        add(add(total, s['main']['tokens']), sub)
        active += s['main']['active_s']
    out['total'] = {**total, 'active_seconds': active, 'files_by_area': dict(by_area.most_common())}
    os.makedirs(os.path.join(ROOT, 'logs'), exist_ok=True)
    dest = os.path.join(ROOT, 'logs', 'harness_cost.json')
    json.dump(out, open(dest, 'w'), indent=1)
    print(f"harness: {len(picked)} session(s){' since ' + a.since if a.since else ''}, {hm(active)} of working time")
    for r in out['sessions']:
        top = ', '.join(f'{k} {len(v)}' for k, v in sorted(r['harness_files'].items(), key=lambda kv: -len(kv[1]))[:4])
        print(f"  {r['session'][:8]}  {r['start'][:16]}  {hm(r['active_seconds'])}  main {fmt(r['main'])}   edited: {top}")
        if r['subagents']['count']:
            print(f"            {r['subagents']['count']} subagent(s)            {fmt(r['subagents'])}")
    print(f'  total                                     {fmt(total)}')
    print(f"  files edited by area: {', '.join(f'{k} {v}' for k, v in by_area.most_common())}")
    print('  -> logs/harness_cost.json')


if __name__ == '__main__':
    main()
