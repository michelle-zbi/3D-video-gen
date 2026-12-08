"""Builds voice.wav + timing.json from lines.txt (ElevenLabs) for thankful.
   Narrator = Liam (the kid everyone calls "Pass"). Quoted speakers are split into segments (SPLIT), same approach as
   reels/blessyou: Junie = Jessica pitched up (little girl), Mom = Matilda (warm; whispered at the end),
   the voice under the floor ("I'm thankful for Ray.") = Sarah pitched down, muffled through the floorboards + cellar echo.
   One shot per line; timing.json keeps the full line text so captions/cuts stay one per line."""
import os, json, subprocess, wave, urllib.request
SR=48000; GAP=0.1
here=os.path.dirname(os.path.abspath(__file__)); os.chdir(here); os.makedirs('voice',exist_ok=True)
lines=[l.rstrip('\n').split('|',1) for l in open('lines.txt') if l.strip() and not l.startswith('#')]
envf=os.path.join(here,'..','..','.env')
for ln in open(envf):
    if '=' in ln and not ln.startswith('#'):
        k,v=ln.strip().split('=',1);os.environ.setdefault(k,v)
key=os.environ['ELEVENLABS_API_KEY']; LIAM=os.environ['ELEVENLABS_VOICE_ID']
model='eleven_multilingual_v2'
TRIM='silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
JESS='cgSgspJ2msm6clMCkdW9'    # Jessica (young, cute) -> pitched up for 4-year-old Junie
MATI='XrExE9yKIg1WjnnlVkGX'    # Matilda (warm mom)
SARAH='EXAVITQu4vr4xnSDxMaL'   # Sarah -> the woman under the floor
UNDER='lowpass=f=900,bass=g=6:f=140,aecho=0.8:0.7:90|210:0.45|0.3,volume=2.2,alimiter=limit=0.6:level=disabled'      # low, muffled through boards, cellar echo
HUSH='highpass=f=180,lowpass=f=5500,volume=1.3,alimiter=limit=0.6:level=disabled'
NARR_SPEED=float(os.environ.get('EL_SPEED','1.2'))
# (voice, pitch, ffmpeg fx, stability, speed)
NARR=(LIAM,1.0,'atempo=1.04',.45,NARR_SPEED); JUNIE=(JESS,1.22,'',.4,1.0); MOM=(MATI,1.0,'',.5,1.05); MOMW=(MATI,.97,HUSH,.3,.95); LYNN=(SARAH,.82,UNDER,.7,.85)
SPLIT={
 'mom':[('Mom practiced with her all week.',NARR,.12),('"You say broccoli, sweetheart. Always broccoli."',MOM,0)],
 'point':[('She looked right at Mom, smiled, and said,',NARR,.1),('"I\'m thankful for my mommy."',JUNIE,0)],
 'junie2':[('Then Junie waved at the empty chair.',NARR,.12),('"Why is Mommy crying?"',JUNIE,0)],
 'where':[('"She\'s at the other table,"',JUNIE,.06),('Junie said.',NARR,.08),('"Under ours. Lots of people are down there."',JUNIE,0)],
 'whisper':[('"They have dinner down there too,"',MOMW,.06),('she whispered.',NARR,.1),('"And they go around the table."',MOMW,0)],
 'say':[('"I\'m thankful my mom is gone."',(LIAM,1.0,'',.35,1.0),0)],
 'lynn':[('"I\'m thankful for Ray."',LYNN,0)],
}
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
PAUSE={'poof':.1,'ray':.15,'breath':.3,'point':.25,'fork':.15,'gravy':.1,'silent':.3,'see':.1,'where':.15,'scrape':.2,'stop':.4,
       'say':.35,'gasp':.15,'gone':.15,'but':.1,'whisper':.25,'voice':.25,'lynn':.5,'empty':.2,'last':.35}
pcm=b'';timing=[];t=0.04;pcm=b'\x00\x00'*int(t*SR)   # voice on frame 1
for i,(shot,text) in enumerate(lines):
    w=wave.open(f'voice/{i:02d}.wav'); d=w.readframes(w.getnframes()); dur=w.getnframes()/SR
    timing.append({'shot':shot,'text':text,'start':round(t,3),'end':round(t+dur,3)})
    gap=GAP+PAUSE.get(shot,0); pcm+=d+b'\x00\x00'*int(gap*SR); t+=dur+gap
pcm+=b'\x00\x00'*int(1.6*SR); total=len(pcm)/2/SR
w=wave.open('voice.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm); w.close()
json.dump({'total':round(total,3),'lines':timing},open('timing.json','w'),indent=1)
words=sum(len(t.split()) for _,t in lines); speech=sum(l['end']-l['start'] for l in timing)
print('voice.wav',round(total,2),'s', f'{words/total*60:.0f} wpm overall, {words/speech*60:.0f} wpm speaking')
