#!/usr/bin/env python3
"""Hook A/B variants for Instagram trial reels.

Renders only the opening N seconds of a scene once per hook variant, splices each onto the already-rendered
main video (<story>/render.mp4) from N seconds on, then runs the Instagram audio mix (reelkit/mix_ig.sh).

Usage:
  python3 reelkit/hook_variants.py <scene.html> <story_dir> <name> --variants a,b,c [--seconds 2.5]
         [--workers 3] [--draft] [--main <story>/render.mp4] [--out-dir ~/Desktop] [--keep]
  -> ~/Desktop/<name>-hookA.mp4, <name>-hookB.mp4, ...

How a scene declares variants (see reels/steal/hooks.html):
  1. Declare them:        window.HOOKS = {a:'current opening', b:'POV text + punch-in', c:'cold open ...'};
  2. Read the choice:     const QS=new URLSearchParams(location.search);
                          const HOOK=QS.get('hook')||'a', HOOK_END=+(QS.get('hook_end')||2.5);
  3. Switch the opening:  wrap the first shot, e.g. shots.steal=(lt,f,T)=>HOOK==='b'?hookB(lt,f,T):stealA(lt,f,T);
  The renderer loads  <scene>?hook=<key>&hook_end=<seconds>.  Everything after hook_end comes from the main
  render, so a variant should hand back to the main shot's look by hook_end (fade overlays out, undo zooms),
  or be a deliberate hard cut (cold open). Variant 'a' should be the unchanged opening (control).

The main render must come from the same scene logic at 1080x1920 (render_fast final); the splice is done by
decoding both and re-encoding the joined video, so there is no GOP/timestamp glitch at the boundary.
Every headless-Chrome render holds ~/roblox-reel/.chrome_lock (shared with other agents) and always releases it.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCK = os.path.join(ROOT, '.chrome_lock')


class ChromeLock:
    """Same rules as reelkit/lock.sh: pid file inside the lock dir; a dead pid or a pid-less lock older than
    LOCK_STALE_MIN (45) minutes is cleared."""
    def __enter__(self):
        waited = False
        while True:
            try:
                os.mkdir(LOCK)
                open(os.path.join(LOCK, 'pid'), 'w').write(str(os.getpid()))
                return self
            except FileExistsError:
                pid = None
                try: pid = int(open(os.path.join(LOCK, 'pid')).read().strip())
                except (OSError, ValueError): pass
                if pid:
                    try: os.kill(pid, 0)
                    except ProcessLookupError:
                        print(f'  clearing stale .chrome_lock (pid {pid} is gone)', flush=True); self._clear(); continue
                    except PermissionError: pass
                elif time.time() - os.path.getmtime(LOCK) > 60 * float(os.environ.get('LOCK_STALE_MIN', 45)):
                    print('  clearing pid-less .chrome_lock (too old)', flush=True); self._clear(); continue
                if not waited:
                    print('  waiting for .chrome_lock (another render is running)...', flush=True)
                    waited = True
                time.sleep(5)

    @staticmethod
    def _clear():
        try: os.remove(os.path.join(LOCK, 'pid'))
        except OSError: pass
        try: os.rmdir(LOCK)
        except OSError: pass

    def __exit__(self, *exc):
        self._clear()
        return False


def run(cmd, **kw):
    print('  $', ' '.join(cmd), flush=True)
    subprocess.run(cmd, check=True, **kw)


def probe(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                          'stream=width,height,r_frame_rate,nb_frames:format=duration', '-of', 'json', path],
                         check=True, capture_output=True, text=True).stdout
    j = json.loads(out); st = j['streams'][0]; n, d = st['r_frame_rate'].split('/')
    return {'w': st['width'], 'h': st['height'], 'fps': float(n) / float(d), 'dur': float(j['format']['duration'])}


def declared_hooks(scene_path):
    src = open(scene_path, encoding='utf-8').read()
    m = re.search(r'window\.HOOKS\s*=\s*\{(.*?)\};', src, re.S)
    if not m:
        return None
    return re.findall(r"(?:^|,)\s*['\"]?(\w+)['\"]?\s*:", m.group(1))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('scene'); ap.add_argument('story'); ap.add_argument('name')
    ap.add_argument('--variants', required=True, help='comma list of hook keys, e.g. a,b,c')
    ap.add_argument('--seconds', type=float, default=2.5, help='length of the swappable opening (default 2.5)')
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--draft', action='store_true', help='half-res 15 fps opening (upscaled; for quick looks only)')
    ap.add_argument('--main', help='main render to splice onto (default <story>/render.mp4)')
    ap.add_argument('--out-dir', default=os.path.expanduser('~/Desktop'))
    ap.add_argument('--keep', action='store_true', help='keep the raw opening renders next to the outputs')
    a = ap.parse_args()

    scene_abs = os.path.abspath(a.scene)
    if not os.path.isfile(scene_abs):
        sys.exit(f'scene not found: {a.scene}')
    scene_rel = os.path.relpath(scene_abs, ROOT)
    if scene_rel.startswith('..'):
        sys.exit('scene must live inside ~/roblox-reel (the renderer serves files from there)')
    story = os.path.abspath(a.story)
    main_mp4 = os.path.abspath(a.main or os.path.join(story, 'render.mp4'))
    for f in (main_mp4, os.path.join(story, 'voice.wav'), os.path.join(story, 'audio', 'sfx.wav')):
        if not os.path.isfile(f):
            sys.exit(f'missing: {f}')
    variants = [v.strip() for v in a.variants.split(',') if v.strip()]
    hooks = declared_hooks(scene_abs)
    if hooks is None:
        sys.exit(f'{a.scene} does not declare window.HOOKS = {{...}}; see the docstring of this script')
    bad = [v for v in variants if v not in hooks]
    if bad:
        sys.exit(f'variants {bad} not declared in window.HOOKS (declared: {hooks})')

    mi = probe(main_mp4)
    fps = round(mi['fps'])
    K = int(-(-a.seconds * fps // 1))  # ceil: frames taken from the variant; matches render_fast's ceil(secs*fps)
    if (mi['w'], mi['h']) != (1080, 1920):
        print(f'  note: main render is {mi["w"]}x{mi["h"]}; output is scaled to 1080x1920')
    if K / fps >= mi['dur']:
        sys.exit('--seconds is longer than the main render')
    os.makedirs(a.out_dir, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='hooks-')
    outs = []
    try:
        for v in variants:
            tag = v.upper() if len(v) == 1 else v
            print(f'[hook {tag}] render first {K / fps:.2f}s ({K} frames) of {scene_rel}?hook={v}', flush=True)
            op = os.path.join(tmp, f'open_{v}.mp4')
            cmd = ['node', os.path.join(ROOT, 'reelkit', 'render_fast.mjs'), f'{scene_rel}?hook={v}&hook_end={K / fps:g}',
                   f'{K / fps:g}', op, '--workers', str(a.workers), '--fps', str(fps // 2 if a.draft else fps)]
            if a.draft:
                cmd.append('--draft')
            with ChromeLock():
                run(cmd, cwd=ROOT)
            # splice: decode both, take frames [0,K) of the opening and [K,end) of the main, re-encode as one stream
            sp = os.path.join(tmp, f'splice_{v}.mp4')
            fc = (f'[0:v]scale=1080:1920:flags=lanczos,fps={fps},setsar=1,trim=end_frame={K},setpts=PTS-STARTPTS[h];'
                  f'[1:v]scale=1080:1920:flags=lanczos,fps={fps},setsar=1,trim=start_frame={K},setpts=PTS-STARTPTS[m];'
                  f'[h][m]concat=n=2:v=1:a=0,format=yuv420p[v]')
            run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', op, '-i', main_mp4, '-filter_complex', fc,
                 '-map', '[v]', '-c:v', 'libx264', '-crf', '12', '-preset', 'veryfast', '-r', str(fps), sp])  # intermediate; mix_ig re-encodes
            out = os.path.join(a.out_dir, f'{a.name}-hook{tag}.mp4')
            run(['bash', os.path.join(ROOT, 'reelkit', 'mix_ig.sh'), sp, story, out])
            if a.keep:
                shutil.copy(op, os.path.join(a.out_dir, f'{a.name}-hook{tag}-opening.mp4'))
            outs.append(out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print('\nwrote:\n  ' + '\n  '.join(outs))
    print(f'splice at frame {K} ({K / fps:.3f}s); audio is the full story mix, identical across variants.')


if __name__ == '__main__':
    main()
