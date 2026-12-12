"""Local neural cast. Model and uv environment live outside the repo."""
from pathlib import Path
import json, os, sys
root = Path(__file__).resolve().parent
cache = Path.home()/'.cache/kokoro'
if Path(sys.prefix) != cache/'venv':
    os.execv(cache/'venv/bin/python', ['python', __file__])
import numpy as np
from importlib import import_module
from scipy.io import wavfile
from scipy.signal import resample_poly

# Kokoro is a plugin installed only in the isolated Python 3.11 runtime.
Kokoro = import_module('kokoro_onnx').Kokoro
model = Kokoro(str(cache/'kokoro-v1.0.onnx'), str(cache/'voices-v1.0.bin'))
lines = [x.split('|',1) for x in (root/'lines.txt').read_text().splitlines()]
# Keep clauses together so the narrator doesn't restart mid-sentence.
ends = [0,1,2,3,4,6,7,8,9,10,12,13,15,16,17,18,19,20,21,22,23,24,27,28,29,30,31,32,33,34,35,36,38,39]
groups=[]
start=0
for last in ends:
    text=' '.join(x[1] for x in lines[start:last+1]).replace('"','')
    if last==38:
        groups.append((start,38,text.split('My kid')[0].strip(' ,')+'.','af_heart',.15))
        groups.append((38,38,'My kid ate my homework.','am_michael',.29))
    else:
        groups.append((start,last,text,'af_bella' if last in (9,33,35) else 'af_heart',.15 if last in (2,3,7,12,22,27,36) else .045))
    start=last+1
sr=24000
silence=sum(g[-1] for g in groups)
target=60-silence-.56
speed=1.35
slow,fast=1.20,1.48
spoken=0.0
clips=[]
for attempt in range(7):
    clips.clear()
    for a,b,text,voice,gap in groups:
        pace={10:1.18,21:1.08,28:1.18,33:1.10}.get(a,speed)
        data,hz=model.create(text,voice=voice,speed=pace*(.84 if voice=='am_michael' else 1),lang='en-us')
        assert hz==sr
        nz=np.flatnonzero(abs(data)>.002)
        data=data[max(0,nz[0]-430):nz[-1]+920].copy()
        data[:120]*=np.linspace(0,1,120);data[-120:]*=np.linspace(1,0,120)
        clips.append(data*(.79/np.max(abs(data))))
    spoken=sum(map(len,clips))/sr
    print('native synthesis speed',round(speed,3),'speech seconds',round(spoken,3),flush=True)
    if target-1.8<spoken<target+.25:break
    if spoken>target:slow=speed
    else:fast=speed
    speed=(slow+fast)/2
extra=(60-.56-spoken-silence)/len(groups)
assert extra>-.03 and extra<.15, 'adjust native speech speed'
parts=[];times=[];pos=0
for (a,b,text,voice,gap),data in zip(groups,clips):
    end=pos+len(data)
    if voice=='am_michael':times[-1]['end']=end/sr
    else:
        weights=[len(lines[k][1].split()) for k in range(a,b+1)]
        if b==38:weights[-1]=3
        for k in range(a,b+1):
            left=sum(weights[:k-a])/sum(weights);right=sum(weights[:k-a+1])/sum(weights)
            times.append(dict(shot=lines[k][0],text=lines[k][1],start=(pos+left*len(data))/sr,end=(pos+right*len(data))/sr))
    pad=round((gap+extra)*sr);parts.extend([data,np.zeros(pad)]);pos=end+pad
parts.append(np.zeros(60*sr-pos));pcm=resample_poly(np.concatenate(parts),147,80)
assert len(times)==len(lines) and len(pcm)==60*44100
pcm16=np.rint(np.clip(pcm,-1,1)*32767).astype(np.int16)
(root/'audio').mkdir(exist_ok=True)
wavfile.write(root/'voice.wav',44100,pcm16)
wavfile.write(root/'audio'/'opening.wav',44100,pcm16[:int(44100*times[4]['start'])])
(root/'timing.json').write_text(json.dumps({'total':60,'lines':times},indent=2))
