"""Builds voice.wav + timing.json from lines.txt.
Uses ElevenLabs if ELEVENLABS_API_KEY is set (voice from ELEVENLABS_VOICE_ID), else macOS `say`."""
import os, json, subprocess, wave, urllib.request
SR=48000; GAP=0.12
here=os.path.dirname(os.path.abspath(__file__)); os.chdir(here); os.makedirs('voice',exist_ok=True)
lines=[l.rstrip('\n').split('|',1) for l in open('lines.txt') if l.strip()]
key=os.environ.get('ELEVENLABS_API_KEY'); vid=os.environ.get('ELEVENLABS_VOICE_ID')
model=os.environ.get('ELEVENLABS_MODEL','eleven_multilingual_v2')
def to_wav(src,dst,tempo=1.0):
    af=f'atempo={tempo},' if tempo!=1 else ''
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',src,'-af',af+'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse',
                    '-ar',str(SR),'-ac','1',dst],check=True)
prev=None
for i,(shot,text) in enumerate(lines):
    raw=f'voice/{i:02d}.raw'
    if key:
        body={'text':text,'model_id':model,'voice_settings':{'stability':0.4,'similarity_boost':0.8,'style':0.3,'use_speaker_boost':True}}
        if prev: body['previous_text']=prev
        req=urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128',
            data=json.dumps(body).encode(),headers={'xi-api-key':key,'Content-Type':'application/json','Accept':'audio/mpeg'})
        open(raw+'.mp3','wb').write(urllib.request.urlopen(req).read()); src=raw+'.mp3'; tempo=float(os.environ.get('TEMPO','1.0'))
    else:
        subprocess.run(['say','-v','Samantha','-r','205','-o',raw+'.aiff',text],check=True); src=raw+'.aiff'; tempo=1.0
    to_wav(src,f'voice/{i:02d}.wav',tempo); prev=text
# concatenate with small gaps, record line timings
out=[];timing=[];t=0.35
pcm=b'\x00\x00'*int(t*SR)
for i,(shot,text) in enumerate(lines):
    w=wave.open(f'voice/{i:02d}.wav'); d=w.readframes(w.getnframes()); dur=w.getnframes()/SR
    timing.append({'shot':shot,'text':text,'start':round(t,3),'end':round(t+dur,3)})
    gap=GAP+(0.25 if text.endswith(('.','?')) and shot in('chest','pickup','gary2','garycar','school','maxx','yep','stare','score','giveup','fire','spatula','froze','silent','gary3','million','taught','end') else 0)
    pcm+=d+b'\x00\x00'*int(gap*SR); t+=dur+gap
pcm+=b'\x00\x00'*int(1.6*SR); total=len(pcm)/2/SR
w=wave.open('voice.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm); w.close()
json.dump({'total':round(total,3),'lines':timing},open('timing.json','w'),indent=1)
print('voice.wav',round(total,2),'s', 'elevenlabs' if key else 'mac say')
