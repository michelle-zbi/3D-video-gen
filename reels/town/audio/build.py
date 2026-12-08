import numpy as np, wave
SR=48000; DUR=9.0
def write(name,x):
    x=np.clip(x,-1,1); d=(x*32767).astype('<i2')
    with wave.open(name,'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(np.column_stack([d,d]).tobytes())
def env(n,a=0.005,r=0.1):
    e=np.ones(n); A=int(a*SR); R=int(r*SR)
    e[:A]=np.linspace(0,1,A); e[-R:]*=np.linspace(1,0,R); return e
def place(buf,start,sig,gain=1.0):
    i=int(start*SR); j=min(len(buf),i+len(sig)); buf[i:j]+=sig[:j-i]*gain
T=np.arange(int(DUR*SR))/SR
# ---- chiptune music: 140 bpm, square lead + triangle bass + noise hats
music=np.zeros(len(T)); bpm=140; beat=60/bpm
def note(f,l,wave='sq',duty=0.5):
    n=int(l*SR); t=np.arange(n)/SR
    if wave=='sq': s=np.where((t*f)%1<duty,1,-1)*0.5
    else: s=2*np.abs(2*((t*f)%1)-1)-1
    return s*env(n,0.004,min(0.08,l*0.5))
C=lambda n: 261.63*2**(n/12)
lead=[0,4,7,12, 7,4,0,4, 2,5,9,14, 9,5,2,5, 0,4,7,12,7,4,0,4, -1,2,7,11,7,2,-1,2]
t0=0.0
for k in range(int(DUR/(beat/2))+1):
    semi=lead[k%len(lead)]; place(music,t0,note(C(semi),beat/2*0.9,'sq',0.25),0.18)
    if k%2==0:
        bass=[0,0,-3,-3,-5,-5,-7,-7][(k//2)%8]-12
        place(music,t0,note(C(bass),beat*0.8,'tri'),0.35)
    t0+=beat/2
rng=np.random.default_rng(3)
for k in range(int(DUR/beat)+1):
    tb=k*beat
    kick=np.sin(2*np.pi*(55+120*np.exp(-np.arange(int(0.25*SR))/SR*30))*np.arange(int(0.25*SR))/SR)*env(int(0.25*SR),0.002,0.2)
    place(music,tb,kick,0.5)
    hat=rng.normal(0,1,int(0.05*SR))*env(int(0.05*SR),0.001,0.045)
    place(music,tb+beat/2,hat,0.12)
# duck music after the impact so OOF reads
duck=np.ones(len(T)); duck[int(5.9*SR):]*=0.35
music*=duck
write('music.wav',music*0.9)
# ---- sfx
sfx=np.zeros(len(T))
# footsteps during walk (0-3 s): cadence matches the walk cycle, 7 rad/s -> step every ~0.45 s
for i in range(7):
    ts=0.1+i*0.449
    n=int(0.08*SR); step=rng.normal(0,1,n)*env(n,0.001,0.07)
    b,a=np.exp(-2*np.pi*900/SR),0
    y=np.zeros(n); 
    for j in range(1,n): y[j]=step[j]*(1-b)+y[j-1]*b   # cheap lowpass
    place(sfx,ts,y,0.9)
# whoosh 5.5-6.0: rising filtered noise
n=int(0.5*SR); wn=rng.normal(0,1,n)
sweep=np.sin(np.cumsum(2*np.pi*np.linspace(200,1400,n)/SR))
whoosh=(wn*0.4+sweep*0.3)*np.linspace(0,1,n)**2*env(n,0.01,0.05)
place(sfx,5.5,whoosh,0.6)
# thud at 6.0: low sine drop + noise crack
n=int(0.6*SR); tt=np.arange(n)/SR
thud=np.sin(2*np.pi*np.cumsum(90*np.exp(-tt*6))/SR)*np.exp(-tt*7)
crack=rng.normal(0,1,n)*np.exp(-tt*40)
place(sfx,6.0,thud,1.0); place(sfx,6.0,crack,0.5)
# cartoon "oof" at 6.05: two formant-ish tones gliding down
n=int(0.35*SR); tt=np.arange(n)/SR
f0=np.linspace(260,150,n); ph=np.cumsum(2*np.pi*f0/SR)
oof=(np.sin(ph)+0.5*np.sin(2*ph)+0.35*np.sin(3*ph)+0.2*np.sin(4*ph))*env(n,0.01,0.12)
place(sfx,6.05,oof,0.55)
write('sfx.wav',sfx*0.9)
print('ok')
