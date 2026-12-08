"""Load sounds from the shared SFX library (assets/sfx, see assets/sfx/README.md). numpy only.

    import sys; sys.path.insert(0, 'reelkit/lib'); import sfx
    x = sfx.load('bell_toll_deep')          # exact name -> float64 (n, 2) at 48 kHz
    x = sfx.load('creak', pick='random', seed=3)   # name prefix or tag
    sfx.find('door', 'slam')                # names having all these tags
    sfx.place(out, 12.3, x, gain=.8, pan=-.2)

Getting a sound for a reel: ALWAYS go through get() (rule: reelkit skill sound.md):
    x = sfx.get('creak_floorboard')                                   # 1. the library (CC0 packs + procedural sfxgen)
    x = sfx.get('munch', gen='Someone eating greedily, fast chewing, close', dur=3)
        # 2. assets/sfx/generated/ (shared ElevenLabs cache, made once, reused by every reel)
        # 3. only if both miss: generate it with ElevenLabs from gen=..., save it to the shared cache, catalogue it
Cue scripts (reels/<name>/sfx.py) build on Track: timing helpers, beds, fades and the final write.
"""
import json, os, re, subprocess, sys, urllib.request, wave
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from timing import cut_time   # reelkit/timing.py: the shared cut rule

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DIR = os.path.join(ROOT, 'assets', 'sfx')
_CAT = None


def catalog():
    """List of catalog entries (dicts with name, path, category, duration, tags, source, license, credit, ...)."""
    global _CAT
    if _CAT is None:
        p = os.path.join(DIR, 'catalog.json')
        if not os.path.exists(p):
            raise FileNotFoundError(f'{p} missing: run reelkit/tools/fetch_sfx.sh (or python3 reelkit/tools/sfx_build.py procedural)')
        _CAT = json.load(open(p))['sounds']
    return _CAT


def info(name):
    for e in catalog():
        if e['name'] == name:
            return e
    raise KeyError(name)


def find(*tags):
    """Names of sounds that carry every given tag (tags are lowercase; a category name also works as a tag)."""
    want = {t.lower() for t in tags}
    return [e['name'] for e in catalog() if want <= set(e['tags'])]


def matches(name_or_tag):
    """Exact name, else names starting with it followed by sounds tagged with it."""
    q = name_or_tag.lower()
    names = [e['name'] for e in catalog()]
    if q in names:
        return [q]
    pre = [n for n in names if n.startswith(q)]
    return pre + [n for n in find(q) if n not in pre]


def _read_wav(path):
    w = wave.open(path, 'rb')
    ch, sw, sr, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
    raw = w.readframes(n); w.close()
    if sw != 2:
        raise ValueError(f'{path}: expected 16-bit wav')
    x = np.frombuffer(raw, dtype='<i2').astype(np.float64).reshape(-1, ch) / 32767.
    if ch == 1:
        x = np.repeat(x, 2, 1)
    return x[:, :2], sr


def _resample(x, sr0, sr):
    if sr0 == sr:
        return x
    n = int(round(len(x) * sr / sr0)); t = np.arange(n) * (sr0 / sr)
    return np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in range(2)], 1)


def load(name_or_tag, sr=48000, pick=0, seed=None):
    """Stereo float64 array (n, 2), peak about -1 dBFS. pick: index into the matches, or 'random' (with seed)."""
    m = matches(name_or_tag)
    if not m:
        raise KeyError(f'no sound named or tagged {name_or_tag!r}; try sfx.find() or open assets/sfx/preview.html')
    if pick == 'random':
        name = m[np.random.default_rng(seed).integers(len(m))]
    else:
        name = m[min(int(pick), len(m) - 1)]
    e = info(name); p = os.path.join(DIR, e['path'])
    if os.path.exists(p):
        x, sr0 = _read_wav(p)
    elif e.get('procedural'):  # wav not built yet: synthesize it
        import sfxgen
        y = sfxgen.render(name); y = y / (np.abs(y).max() or 1.) * 10 ** (-1 / 20)
        x, sr0 = np.stack([y, y], 1), sfxgen.SR
    else:
        raise FileNotFoundError(f'{p} missing: run reelkit/tools/fetch_sfx.sh')
    return _resample(x, sr0, sr)


def place(out, t, x, gain=1., pan=0., sr=48000):
    """Mix x (mono or (n,2)) into the stereo bus out (n,2) at time t seconds. pan -1 = left, +1 = right."""
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    i = int(round(t * sr))
    if i < 0:
        x = x[-i:]; i = 0
    x = x[:max(0, len(out) - i)]
    if not len(x):
        return out
    out[i:i + len(x), 0] += x[:, 0] * gain * (1 - max(0., pan))
    out[i:i + len(x), 1] += x[:, 1] * gain * (1 + min(0., pan))
    return out


# ---------------------------------------------------------------- shared generated cache (ElevenLabs)
GEN_DIR = os.path.join(DIR, 'generated')
GEN_CAT = os.path.join(GEN_DIR, 'generated.json')


def generated():
    """{name: entry} of the shared generated sounds (prompt, duration, first_reel, used_by, ...)."""
    return json.load(open(GEN_CAT))['sounds'] if os.path.exists(GEN_CAT) else {}


def _decode(path, sr=48000, peak=.89):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-f', 's16le', '-ac', '2', '-ar', str(sr), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<i2').astype(np.float64).reshape(-1, 2) / 32767.
    return x / (np.abs(x).max() or 1) * peak


def _env(k):
    if k not in os.environ and os.path.exists(os.path.join(ROOT, '.env')):
        for ln in open(os.path.join(ROOT, '.env')):
            if '=' in ln and not ln.startswith('#'):
                a, b = ln.strip().split('=', 1); os.environ.setdefault(a, b)
    return os.environ.get(k)


def _generate(name, prompt, dur=None, influence=.5, reel=None):
    if os.environ.get('SFX_OFFLINE'):
        raise RuntimeError(f'SFX_OFFLINE set and {name!r} is not cached (prompt: {prompt!r})')
    key = _env('ELEVENLABS_API_KEY')
    if not key:
        raise RuntimeError('ELEVENLABS_API_KEY missing from .env; cannot generate ' + name)
    body = {'text': prompt, 'prompt_influence': influence}
    if dur: body['duration_seconds'] = dur
    req = urllib.request.Request('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', data=json.dumps(body).encode(),
                                 headers={'xi-api-key': key, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    data = urllib.request.urlopen(req, timeout=120).read()
    os.makedirs(GEN_DIR, exist_ok=True); open(os.path.join(GEN_DIR, name + '.mp3'), 'wb').write(data)
    cat = json.load(open(GEN_CAT)) if os.path.exists(GEN_CAT) else {'sounds': {}}
    cat['sounds'][name] = {'file': name + '.mp3', 'prompt': prompt, 'duration_requested': dur, 'prompt_influence': influence,
                           'source': 'ElevenLabs sound generation', 'first_reel': reel, 'used_by': [reel] if reel else []}
    json.dump(cat, open(GEN_CAT, 'w'), indent=1)
    print(f'sfx: generated {name!r} with ElevenLabs -> assets/sfx/generated/{name}.mp3', file=sys.stderr)


def _note_use(name, reel):
    if not reel: return
    cat = json.load(open(GEN_CAT)); e = cat['sounds'][name]
    if reel not in e.setdefault('used_by', []):
        e['used_by'].append(reel); json.dump(cat, open(GEN_CAT, 'w'), indent=1)


def get(name, gen=None, dur=None, influence=.5, sr=48000, reel=None, pick=0, seed=None):
    """The one way to fetch a sound: library -> shared generated cache -> generate with ElevenLabs (only when gen= is given).
    Without gen=, name may be a prefix or tag (like load()). With gen=, name is exact: the library is checked first, then
    the generated cache, then the prompt is generated once and cached for every reel. Returns stereo float64 (n, 2)."""
    names = {e['name'] for e in catalog()}
    if gen is None:
        if name in names:
            return load(name, sr=sr)
        if name in generated():
            _note_use(name, reel); return _decode(os.path.join(GEN_DIR, generated()[name]['file']), sr)
        if matches(name):
            return load(name, sr=sr, pick=pick, seed=seed)
        g = [n for n in generated() if n.startswith(name)]
        hint = f' generated: {g[:5]}' if g else ''
        raise KeyError(f'no sound {name!r} in the library or the generated cache.{hint} Pass gen="<description>" to generate it once.')
    if name in names:
        return load(name, sr=sr)
    if name not in generated():
        _generate(name, gen, dur, influence, reel)
    elif generated()[name].get('prompt') not in (None, gen):
        print(f'sfx: {name!r} is cached with a different prompt; using the cached sound. Use a new name for a new sound.', file=sys.stderr)
    _note_use(name, reel)
    return _decode(os.path.join(GEN_DIR, generated()[name]['file']), sr)


# ---------------------------------------------------------------- helpers for cue scripts
def fade(x, a=.3, r=.5, sr=48000):
    x = x.copy(); n = len(x); na = min(n, int(a * sr)); nr = min(n - na, int(r * sr))
    if na: x[:na] *= np.linspace(0, 1, na)[:, None]
    if nr: x[-nr:] *= np.linspace(1, 0, nr)[:, None]
    return x


def seg(x, a, b=None, sr=48000):
    return x[int(a * sr):(int(b * sr) if b is not None else None)]


def lpf(x, cf, sr=48000):
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / sr); F *= (1 / (1 + (f / cf) ** 4))[:, None]
    return np.fft.irfft(F, len(x), axis=0)


class Track:
    """One reel's SFX bus, timed from <story>/timing.json (+ whisper words in voice.json).

        import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../reelkit/lib')); import sfx
        A = sfx.Track(__file__)                       # story dir = the folder of this file
        A.add(A.wt('hook', 'SHOT', 1.9) - .05, A.get('button_ping', gen='A small metal jeans button popping off...', dur=1.5), .75, .2)
        A.bed(A.get('room_tone'), 0, A.total, .24)
        A.write()                                     # -> <story>/audio/sfx.wav (tamed, peak -6 dBFS)
    """
    def __init__(self, story, sr=48000):
        d = os.path.abspath(story); self.dir = os.path.dirname(d) if os.path.isfile(d) else d
        self.reel = os.path.basename(self.dir); self.sr = sr
        T = json.load(open(os.path.join(self.dir, 'timing.json'))); self.total = T['total']; self.lines = T['lines']
        self.order = [l['shot'] for l in self.lines]; self.out = np.zeros((int(self.total * sr), 2))
        vp = os.path.join(self.dir, 'voice.json')
        self.words = [(w['word'].strip().strip('.,!?":').upper(), w['start']) for sg in json.load(open(vp))['segments'] for w in sg['words']] if os.path.exists(vp) else []

    def cut(self, n):
        return cut_time(self.lines, self.order.index(n))

    def end(self, n):
        i = self.order.index(n); return cut_time(self.lines, i + 1) if i + 1 < len(self.lines) else self.total

    def lend(self, n):
        return self.lines[self.order.index(n)]['end']

    def wt(self, shot, rx, d=.5, nth=0):
        """Global time of the nth spoken word matching regex rx inside shot's line (cut + d if whisper missed it)."""
        i = self.order.index(shot); a = self.lines[i]['start'] - .2; b = self.lines[i]['end'] + .05; k = 0
        for w, s0 in self.words:
            if a <= s0 <= b and re.match(rx + '$', w):
                if k == nth: return s0
                k += 1
        return self.cut(shot) + d

    def get(self, name, **kw):
        return get(name, sr=self.sr, reel=self.reel, **kw)

    def add(self, t, x, g=1., pan=0.):
        place(self.out, max(0, t), x, gain=g, pan=pan, sr=self.sr)

    def bed(self, x, a, b, g, fa=.25, fr=.35):
        """Loop x from a to b with overlapping fades (room tone, ambience)."""
        t = a; sg = len(x) / self.sr
        while t < b - .05:
            d = min(sg, b - t + .3); self.add(t, fade(x[:int(d * self.sr)], fa, fr, self.sr), g); t += max(.5, d - .4)

    def whooshes(self, name='whoosh_cut', g=.07, skip=()):
        """A soft whoosh on every cut except the first and the shots in skip."""
        for n in self.order[1:]:
            if n not in skip: self.add(self.cut(n) - .04, self.get(name), g)

    def write(self, path=None):
        """Soft-limit transients (keeps the IG chain's AAC under -1 dBTP), peak to -6 dBFS, write 16-bit stereo wav."""
        out = self.out; rms = np.sqrt(np.mean(out ** 2)) or 1.; k = 6 * rms; out = k * np.tanh(out / k)
        pk = np.abs(out).max() or 1.; out *= 10 ** (-6 / 20) / pk
        path = path or os.path.join(self.dir, 'audio', 'sfx.wav'); os.makedirs(os.path.dirname(path), exist_ok=True)
        w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(self.sr)
        w.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
        print('sfx.wav', round(self.total, 2), 's ->', os.path.relpath(path))
