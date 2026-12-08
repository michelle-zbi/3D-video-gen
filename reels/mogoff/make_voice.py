"""Builds voice.wav + timing.json from lines.txt (ElevenLabs) for mogoff. Per-shot voices/effects in VOX."""
import os, json, subprocess, wave, urllib.request
SR=48000; GAP=0.12
here=os.path.dirname(os.path.abspath(__file__)); os.chdir(here); os.makedirs('voice',exist_ok=True)
lines=[l.rstrip('\n').split('|',1) for l in open('lines.txt') if l.strip() and not l.startswith('#')]
envf=os.path.join(here,'..','..','.env')
for ln in open(envf):
    if '=' in ln and not ln.startswith('#'):
        k,v=ln.strip().split('=',1);os.environ.setdefault(k,v)
key=os.environ['ELEVENLABS_API_KEY']; LIAM=os.environ['ELEVENLABS_VOICE_ID']

model='eleven_multilingual_v2'
TRIM='silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=stop_periods=-1:stop_duration=0.35:stop_threshold=-45dB:stop_silence=0.3'   # also caps pauses inside a line at ~0.3 s
DOOR='lowpass=f=1700,volume=1.4'                       # heard through the front door
PHONE='highpass=f=350,lowpass=f=3200,volume=1.6'        # phone call
WRONG='aecho=0.8:0.7:40|75:0.35|0.25'                   # doubled, slightly hollow
# shot -> (voice, pitch, extra filters, stability, speed)
INS='iP95p4xoKVk53GoZ742B'
VOX={}   # shot -> (voice_id, pitch, ffmpeg filters, stability, speed), e.g. {'phone':(LIAM,1.0,PHONE,.45,1.1)}
NARR_SPEED=float(os.environ.get('EL_SPEED','1.17'))
PITCH=float(os.environ.get('PITCH','1.07')); TEMPO=float(os.environ.get('TEMPO','1.1'))   # slightly higher + faster than the raw take
def tts(text,vid,stab,speed,prev,raw):
    tf=raw+'.txt';sig=f'{text}|{vid}|{stab}|{speed}'
    if os.path.exists(raw+'.mp3') and os.path.exists(tf) and open(tf).read()==sig: return
    body={'text':text,'model_id':model,'voice_settings':{'stability':stab,'similarity_boost':0.8,'style':0.35,'use_speaker_boost':True,'speed':speed}}
    if prev: body['previous_text']=prev
    req=urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128',
        data=json.dumps(body).encode(),headers={'xi-api-key':key,'Content-Type':'application/json','Accept':'audio/mpeg'})
    open(raw+'.mp3','wb').write(urllib.request.urlopen(req).read()); open(tf,'w').write(sig)
prev=None
for i,(shot,text) in enumerate(lines):
    vid,pitch,fx,stab,speed=VOX.get(shot,(LIAM,PITCH,f'atempo={TEMPO}',.45,NARR_SPEED))
    say=text.replace('1621','sixteen twenty-one').replace('mog off','mog-off').replace('looksmaxxing','looks-maxxing')
    raw=f'voice/{i:02d}.raw'; tts(say,vid,stab,speed,prev if vid==LIAM else None,raw)
    af=''
    if pitch!=1: af+=f'asetrate={int(44100*pitch)},aresample=44100,atempo={1/pitch:.4f},'
    if fx: af+=fx+','
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',raw+'.mp3','-af',af+TRIM,'-ar',str(SR),'-ac','1',f'voice/{i:02d}.wav'],check=True)
    if vid==LIAM: prev=text
# extra silence after a line (dread beats)
PAUSE={'stare':.06,'loss':.08,'home':.08,'duck':.1,'guests':.08}   # shot -> extra silence (s) after its line
pcm=b'';timing=[];t=0.25;pcm=b'\x00\x00'*int(t*SR)
for i,(shot,text) in enumerate(lines):
    w=wave.open(f'voice/{i:02d}.wav'); d=w.readframes(w.getnframes()); dur=w.getnframes()/SR
    timing.append({'shot':shot,'text':text,'start':round(t,3),'end':round(t+dur,3)})
    gap=GAP+PAUSE.get(shot,0); pcm+=d+b'\x00\x00'*int(gap*SR); t+=dur+gap
pcm+=b'\x00\x00'*int(1.5*SR); total=len(pcm)/2/SR
w=wave.open('voice.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm); w.close()
json.dump({'total':round(total,3),'lines':timing},open('timing.json','w'),indent=1)
print('voice.wav',round(total,2),'s')
