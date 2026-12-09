"""Shared narration builder: lines.txt -> voice/<i>.wav clips -> voice.wav + timing.json (ElevenLabs text-to-speech).

A reel's voice.py is only its casting and pacing:

    import os, sys
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'reelkit', 'audio')); import voicebuild as VB
    GMA = 'wGcFBfKz5yUQqhqr0mVy'                                  # ElevenLabs voice id
    NARR = VB.narrator(fx='atempo=1.15')                         # Liam (ELEVENLABS_VOICE_ID), speed EL_SPEED (default 1.2)
    CRUNCH = VB.voice(GMA, fx='atempo=1.05', stability=.25, speed=1.1)
    VB.build(__file__, NARR,
             split={'grandma': [("It lands in Grandma's mashed potatoes. She eats it.", NARR, .06), ('"Crunchy!"', CRUNCH, 0)]},
             pause={'sleep': .75})

- One shot per lines.txt line (`shot|text`, '#' lines skipped). A line can be split into segments spoken by different voices
  (split={shot: [(text, voice, gap_after)]}) or given one voice for the whole line (vox={shot: voice}).
- A voice is (voice_id, pitch, ffmpeg filters, stability, speed). pitch != 1 resamples (deeper/higher), fx runs after.
- Each clip is cached in voice/<i>_<k>.raw.mp3 with a signature of text + voice settings, so re-running only calls the API
  for lines whose text or voice changed. VOICE_OFFLINE=1 refuses to call the API (fails on a cache miss).
- previous_text is passed for narrator segments so the narrator's delivery flows from line to line.
- timing.json keeps the full line text, one entry per shot; cuts and captions re-time automatically from it.
- No ElevenLabs key (ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID in .env), or VOICE_TTS=say: every voice falls back to macOS
  `say` (SAY_VOICE, default Samantha), or `espeak-ng` on Linux (SAY_VOICE, default en-us). Good enough for drafts and for
  trying the pipeline.
"""
import json, os, subprocess, sys, urllib.request, wave

SR = 48000
MODEL = 'eleven_multilingual_v2'
TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
HUSH = 'highpass=f=180,lowpass=f=5500,volume=1.4,alimiter=limit=0.6:level=disabled'   # whisper
PHONE = 'highpass=f=350,lowpass=f=3200,volume=1.6'                                         # phone call
DOOR = 'lowpass=f=1700,volume=1.4'                                                         # through a door
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def _env():
    p = os.path.join(ROOT, '.env')
    if os.path.exists(p):
        for ln in open(p):
            if '=' in ln and not ln.startswith('#'):
                k, v = ln.strip().split('=', 1); os.environ.setdefault(k, v)


def voice(vid, pitch=1.0, fx='', stability=.45, speed=1.0):
    return (vid, pitch, fx, stability, speed)


def narrator(fx='', stability=.45, speed=None, pitch=1.0):
    """The default narrator: ELEVENLABS_VOICE_ID (Liam) at EL_SPEED (default 1.2)."""
    _env()
    return (os.environ.get('ELEVENLABS_VOICE_ID') or 'say', pitch, fx, stability, speed if speed is not None else float(os.environ.get('EL_SPEED', '1.2')))


def _tts(text, vid, stab, speed, prev, raw):
    tf = raw + '.txt'; sig = f'{text}|{vid}|{stab}|{speed}'
    if os.path.exists(raw + '.mp3') and os.path.exists(tf) and open(tf).read() == sig:
        return
    if os.environ.get('VOICE_OFFLINE'):
        raise RuntimeError(f'VOICE_OFFLINE set but {raw}.mp3 is missing or stale for: {text!r}')
    _env()
    if os.environ.get('VOICE_TTS') == 'say' or not os.environ.get('ELEVENLABS_API_KEY') or vid == 'say':
        _say(text, speed, raw); open(tf, 'w').write(sig); return
    body = {'text': text, 'model_id': MODEL, 'voice_settings': {'stability': stab, 'similarity_boost': 0.8, 'style': 0.35, 'use_speaker_boost': True, 'speed': speed}}
    if prev:
        body['previous_text'] = prev
    req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128', data=json.dumps(body).encode(),
                                 headers={'xi-api-key': os.environ['ELEVENLABS_API_KEY'], 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    open(raw + '.mp3', 'wb').write(urllib.request.urlopen(req).read()); open(tf, 'w').write(sig)


def _say(text, speed, raw):
    """Offline fallback (no ElevenLabs key): macOS `say`, else `espeak-ng`/`espeak`. Writes the same 44.1 kHz mp3 the API
    returns, so the rest of the chain is unchanged."""
    global _warned
    import shutil
    mac = shutil.which('say')
    esp = None if mac else (shutil.which('espeak-ng') or shutil.which('espeak'))
    if not (mac or esp):
        sys.exit('voicebuild: no ElevenLabs key and no offline voice. Add ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID to .env, '
                 'or install espeak-ng (Debian/Ubuntu: sudo apt install espeak-ng).')
    if not _warned:
        print(f'voicebuild: no ElevenLabs key (or VOICE_TTS=say), using {os.path.basename(mac or esp)}. '
              'Add ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID to .env for the real voice.')
        _warned = True
    tmp = raw + ('.aiff' if mac else '.wav')
    if mac:
        cmd = ['say', '-v', os.environ.get('SAY_VOICE', 'Samantha'), '-r', str(int(180 * speed)), '-o', tmp, text]
    else:
        cmd = [esp, '-v', os.environ.get('SAY_VOICE', 'en-us'), '-s', str(int(165 * speed)), '-w', tmp, text]
    subprocess.run(cmd, check=True)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp, '-ar', '44100', '-ac', '1', '-b:a', '128k', raw + '.mp3'], check=True)
    os.remove(tmp)


_warned = False


def _render(text, conf, prev, raw, out):
    vid, pitch, fx, stab, speed = conf; _tts(text, vid, stab, speed, prev, raw)
    af = ''
    if pitch != 1:
        af += f'asetrate={int(44100 * pitch)},aresample=44100,atempo={1 / pitch:.4f},'
    if fx:
        af += fx + ','
    chain = (TRIM + ',' + af.rstrip(',')) if fx else af + TRIM
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', raw + '.mp3', '-af', chain, '-ar', str(SR), '-ac', '1', out], check=True)
    w = wave.open(out); d = w.readframes(w.getnframes()); w.close(); return d


def build(story, narr, split=None, vox=None, pause=None, gap=.08, lead=.04, tail=1.6):
    """story: the reel's voice.py (__file__) or its folder. gap: silence after every line; pause: extra silence per shot;
    lead: silence before the first word (keep it tiny so the voice starts on frame 1); tail: silence after the last line."""
    split, vox, pause = split or {}, vox or {}, pause or {}
    here = os.path.abspath(story); here = os.path.dirname(here) if os.path.isfile(here) else here
    os.chdir(here); os.makedirs('voice', exist_ok=True)
    lines = [l.rstrip('\n').split('|', 1) for l in open('lines.txt') if l.strip() and not l.startswith('#')]
    for s in list(split) + list(vox) + list(pause):
        if s not in {sh for sh, _ in lines}:
            print(f'voicebuild: warning: {s!r} is configured but not a shot in lines.txt')
    prev = None
    for i, (shot, text) in enumerate(lines):
        segs = split.get(shot, [(text, vox.get(shot, narr), 0)]); pcm = b''
        for k, (tx, conf, g) in enumerate(segs):
            d = _render(tx, conf, prev if conf is narr else None, f'voice/{i:02d}_{k}.raw', f'voice/{i:02d}_{k}.wav')
            pcm += d + b'\x00\x00' * int(g * SR)
            if conf is narr:
                prev = tx
        w = wave.open(f'voice/{i:02d}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm); w.close()
    timing = []; t = lead; pcm = b'\x00\x00' * int(t * SR)
    for i, (shot, text) in enumerate(lines):
        w = wave.open(f'voice/{i:02d}.wav'); d = w.readframes(w.getnframes()); dur = w.getnframes() / SR
        timing.append({'shot': shot, 'text': text, 'start': round(t, 3), 'end': round(t + dur, 3)})
        g = gap + pause.get(shot, 0); pcm += d + b'\x00\x00' * int(g * SR); t += dur + g
    pcm += b'\x00\x00' * int(tail * SR); total = len(pcm) / 2 / SR
    w = wave.open('voice.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm); w.close()
    json.dump({'total': round(total, 3), 'lines': timing}, open('timing.json', 'w'), indent=1)
    words = sum(len(t.split()) for _, t in lines); speech = sum(l['end'] - l['start'] for l in timing)
    print('voice.wav', round(total, 2), 's', f'{words / total * 60:.0f} wpm overall, {words / speech * 60:.0f} wpm speaking')
