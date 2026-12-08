"""Builds voice.wav + timing.json from lines.txt (ElevenLabs) for blessyou.
   Narrator = Liam. Lines with a quoted speaker are split into segments (SPLIT): Mom = Maria Moody (as grandma/toybox),
   the creature's "Bless... you." = Liam pitched 0.7, slow, wet echo (like toybox's giant). One shot per line; timing.json
   keeps the full line text so captions/cuts stay one per line."""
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
GMA='wGcFBfKz5yUQqhqr0mVy'   # 'Maria Moody' (same voice as reels/grandma + toybox)
WET='bass=g=8:f=110,vibrato=f=4.5:d=0.12,aecho=0.8:0.75:140|300:0.4|0.22,lowpass=f=4200,volume=1.6'   # low, wet, slow
NARR_SPEED=float(os.environ.get('EL_SPEED','1.2'))
NARR=(LIAM,1.0,'',.45,NARR_SPEED); MOM=(GMA,1.0,'',.55,.95); THING=(LIAM,.7,WET,.75,.8)
# shot -> [(text, voice conf, gap after)]   (texts joined = the line in lines.txt)
SPLIT={'mom':[('Every night, Mom knocks twice on that wall.',NARR,.22),('"If he sneezes, you say it. Even in your sleep."',MOM,0)],
       'voice':[('Then a voice. Low. Wet. Slow.',NARR,.4),('"Bless... you."',THING,0)]}
def tts(text,vid,stab,speed,prev,raw):
    tf=raw+'.txt';sig=f'{text}|{vid}|{stab}|{speed}'
    if os.path.exists(raw+'.mp3') and os.path.exists(tf) and open(tf).read()==sig: return
    body={'text':text,'model_id':model,'voice_settings':{'stability':stab,'similarity_boost':0.8,'style':0.35,'use_speaker_boost':True,'speed':speed}}
    if prev: body['previous_text']=prev
    req=urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128',
        data=json.dumps(body).encode(),headers={'xi-api-key':key,'Content-Type':'application/json','Accept':'audio/mpeg'})
    open(raw+'.mp3','wb').write(urllib.request.urlopen(req).read()); open(tf,'w').write(sig)
def render(text,conf,prev,raw,out):
    vid,pitch,fx,stab,speed=conf; tts(text,vid,stab,speed,prev,raw)
    af=''
    if pitch!=1: af+=f'asetrate={int(44100*pitch)},aresample=44100,atempo={1/pitch:.4f},'
    if fx: af+=fx+','
    chain=(TRIM+','+af.rstrip(',')) if fx else af+TRIM
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',raw+'.mp3','-af',chain,'-ar',str(SR),'-ac','1',out],check=True)
    w=wave.open(out); d=w.readframes(w.getnframes()); w.close(); return d
prev=None
for i,(shot,text) in enumerate(lines):
    segs=SPLIT.get(shot,[(text,NARR,0)]); pcm=b''
    for k,(tx,conf,gap) in enumerate(segs):
        d=render(tx,conf,prev if conf is NARR else None,f'voice/{i:02d}_{k}.raw',f'voice/{i:02d}_{k}.wav')
        pcm+=d+b'\x00\x00'*int(gap*SR)
        if conf is NARR: prev=tx
    w=wave.open(f'voice/{i:02d}.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm); w.close()
# extra silence after a line (dread beats; >= .6 with GAP counts as a planned beat in check.py)
PAUSE={'keep':.3,'hobb':.3,'cork':.15,'wall':.15,'mom':.3,'asleep':.45,'achoo':.75,'silence':.6,'voice':.35,'notmine':.2,'corner':.25,
       'smile':.2,'key':.3,'reach':.2,'mouth':.6,'throw':.15,'wrinkle':.2,'sneeze':.55,'say':.4,'letgo':.2,'kneel':.2,'rule':.3,'sleeps':.2,'wait':.55}
pcm=b'';timing=[];t=0.04;pcm=b'\x00\x00'*int(t*SR)   # voice on frame 1
for i,(shot,text) in enumerate(lines):
    w=wave.open(f'voice/{i:02d}.wav'); d=w.readframes(w.getnframes()); dur=w.getnframes()/SR
    timing.append({'shot':shot,'text':text,'start':round(t,3),'end':round(t+dur,3)})
    gap=GAP+PAUSE.get(shot,0); pcm+=d+b'\x00\x00'*int(gap*SR); t+=dur+gap
pcm+=b'\x00\x00'*int(1.6*SR); total=len(pcm)/2/SR
w=wave.open('voice.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm); w.close()
json.dump({'total':round(total,3),'lines':timing},open('timing.json','w'),indent=1)
print('voice.wav',round(total,2),'s')
