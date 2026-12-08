"""Builds voice.wav + timing.json from lines.txt (ElevenLabs) for grandma. Per-shot voices/effects in VOX."""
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
TRIM='silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
DOOR='lowpass=f=1700,volume=1.4'                       # heard through the front door
PHONE='highpass=f=350,lowpass=f=3200,volume=1.6'        # phone call
WRONG='aecho=0.8:0.7:40|75:0.35|0.25'                   # doubled, slightly hollow
# shot -> (voice, pitch, extra filters, stability, speed)
INS='iP95p4xoKVk53GoZ742B'
GMA='wGcFBfKz5yUQqhqr0mVy'   # 'Maria Moody - Grandmotherly Storykeeper' (ElevenLabs shared library: old, american, calm, octogenarian)
VOX={'okay':(GMA,1.0,'',.55,.92),'okay2':(GMA,1.0,'',.6,.88)}   # grandma's two questions
NARR_SPEED=float(os.environ.get('EL_SPEED','0.96'))   # calmer emotional pace (~210 wpm)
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
    vid,pitch,fx,stab,speed=VOX.get(shot,(LIAM,1.0,'',.45,NARR_SPEED))
    raw=f'voice/{i:02d}.raw'; tts(text,vid,stab,speed,prev if vid==LIAM else None,raw)
    af=''
    if pitch!=1: af+=f'asetrate={int(44100*pitch)},aresample=44100,atempo={1/pitch:.4f},'
    if fx: af+=fx+','
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',raw+'.mp3','-af',af+TRIM,'-ar',str(SR),'-ac','1',f'voice/{i:02d}.wav'],check=True)
    if vid==LIAM: prev=text
# extra silence after a line (dread beats)
PAUSE={'okay':.35,'okay2':.9,'yes2':.6,'twohundred':.4,'rule':.4,'years':.4,'nine':.25,'grandma':.25,'always':.2,'goes':.3,'glow':.3,'cry':.3,'fortyonecut':.2,'tick':.2,'nobody':.3,'look':.4,'minus':.3,'callback':.3,'stare':.2,'hadnt':.3}   # dread/emotion beats
pcm=b'';timing=[];t=0.04;pcm=b'\x00\x00'*int(t*SR)   # voice on frame 1
for i,(shot,text) in enumerate(lines):
    w=wave.open(f'voice/{i:02d}.wav'); d=w.readframes(w.getnframes()); dur=w.getnframes()/SR
    timing.append({'shot':shot,'text':text,'start':round(t,3),'end':round(t+dur,3)})
    gap=GAP+PAUSE.get(shot,0); pcm+=d+b'\x00\x00'*int(gap*SR); t+=dur+gap
pcm+=b'\x00\x00'*int(2.1*SR); total=len(pcm)/2/SR   # tail: end card hold (1.5 s) + loop back into the hook
w=wave.open('voice.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm); w.close()
json.dump({'total':round(total,3),'lines':timing},open('timing.json','w'),indent=1)
print('voice.wav',round(total,2),'s')
