"""Builds voice.wav + timing.json from lines.txt.
Narration: ElevenLabs if ELEVENLABS_API_KEY is set, else macOS `say -v Samantha`.
Lines whose shot starts with 'chant' are a crowd: several mac voices layered with small offsets."""
import os, json, subprocess, wave, urllib.request
SR=48000; GAP=0.10
here=os.path.dirname(os.path.abspath(__file__)); os.chdir(here); os.makedirs('voice',exist_ok=True)
lines=[l.rstrip('\n').split('|',1) for l in open('lines.txt') if l.strip()]
# load .env (KEY=VALUE lines) without overriding real env vars
envf=os.path.join(here,'..','..','.env')
if os.path.exists(envf):
    for ln in open(envf):
        if '=' in ln and not ln.startswith('#'):
            k,v=ln.strip().split('=',1);os.environ.setdefault(k,v)
key=os.environ.get('ELEVENLABS_API_KEY'); vid=os.environ.get('ELEVENLABS_VOICE_ID')
model=os.environ.get('ELEVENLABS_MODEL','eleven_multilingual_v2')
TRIM='silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
PITCH=float(os.environ.get('PITCH','1.0'))  # >1 = higher, chipmunk-ish; overall pace stays TEMPO
def to_wav(src,dst,tempo=1.0):
    af=''
    if PITCH!=1: af+=f'asetrate={int(44100*PITCH)},aresample=44100,'
    t=tempo/PITCH
    while t<0.5: af+='atempo=0.5,'; t/=0.5
    if abs(t-1)>1e-3: af+=f'atempo={t:.4f},'
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',src,'-af',af+TRIM,'-ar',str(SR),'-ac','1',dst],check=True)
CROWD=[('Fred',0,1.0),('Ralph',.03,1.0),('Daniel',.06,1.08),('Karen',.02,1.1),('Albert',.05,.95),('Rocko (English (US))',.08,1.0),('Eddy (English (US))',.04,1.05),('Samantha',0,1.0)]
def chant(text,dst):
    ins=[];flt=[]
    for j,(v,off,tp) in enumerate(CROWD):
        f=f'voice/crowd_{j}.aiff';subprocess.run(['say','-v',v,'-r','300','-o',f,text.replace('huss','huss!').replace('Huss','Huss!')],check=True)
        ins+=['-i',f];flt.append(f'[{j}:a]atempo={tp},{TRIM},adelay={int(off*1000)},aresample={SR}[a{j}]')
    n=len(CROWD);flt.append(''.join(f'[a{j}]' for j in range(n))+f'amix=inputs={n}:normalize=0,volume=0.42,alimiter=limit=0.9[o]')
    subprocess.run(['ffmpeg','-loglevel','error','-y',*ins,'-filter_complex',';'.join(flt),'-map','[o]','-ac','1','-ar',str(SR),dst],check=True)
prev=None
for i,(shot,text) in enumerate(lines):
    out=f'voice/{i:02d}.wav'
    if shot.startswith('chant'): chant(text,out); continue
    raw=f'voice/{i:02d}.raw'
    if key:
        body={'text':text,'model_id':model,'voice_settings':{'stability':0.4,'similarity_boost':0.8,'style':0.3,'use_speaker_boost':True,'speed':float(os.environ.get('EL_SPEED','1.2'))}}
        if prev: body['previous_text']=prev
        req=urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128',
            data=json.dumps(body).encode(),headers={'xi-api-key':key,'Content-Type':'application/json','Accept':'audio/mpeg'})
        tf=raw+'.txt'
        if not (os.path.exists(raw+'.mp3') and os.path.exists(tf) and open(tf).read()==text+vid):
            open(raw+'.mp3','wb').write(urllib.request.urlopen(req).read()); open(tf,'w').write(text+vid)
        src=raw+'.mp3'; tempo=float(os.environ.get('TEMPO','1.0'))
    else:
        subprocess.run(['say','-v','Samantha','-r','208','-o',raw+'.aiff',text],check=True); src=raw+'.aiff'; tempo=1.0
    to_wav(src,out,tempo); prev=text
PAUSE={'date','flat','friday','ledger','catch','superpower','orgame','lost'}
pcm=b'';timing=[];t=0.25;pcm=b'\x00\x00'*int(t*SR)
for i,(shot,text) in enumerate(lines):
    w=wave.open(f'voice/{i:02d}.wav'); d=w.readframes(w.getnframes()); dur=w.getnframes()/SR
    timing.append({'shot':shot,'text':text,'start':round(t,3),'end':round(t+dur,3)})
    gap=GAP+(0.3 if shot in PAUSE else 0)+(0.15 if shot.startswith('chant') else 0)
    pcm+=d+b'\x00\x00'*int(gap*SR); t+=dur+gap
pcm+=b'\x00\x00'*int(1.0*SR); total=len(pcm)/2/SR
w=wave.open('voice.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm); w.close()
json.dump({'total':round(total,3),'lines':timing},open('timing.json','w'),indent=1)
print('voice.wav',round(total,2),'s','elevenlabs' if key else 'mac say')
