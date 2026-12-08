import numpy as np, wave
SR=48000; DUR=10.0; N=int(DUR*SR); rng=np.random.default_rng(7)
def write(name,x):
    d=(np.clip(x,-1,1)*32767).astype('<i2')
    with wave.open(name,'wb') as w: w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes(np.column_stack([d,d]).tobytes())
def env(n,a=.005,r=.1):
    e=np.ones(n);A=max(1,int(a*SR));R=max(1,int(r*SR));e[:A]=np.linspace(0,1,A);e[-R:]*=np.linspace(1,0,R);return e
def place(buf,t,sig,g=1.):
    i=int(t*SR);j=min(len(buf),i+len(sig));buf[i:j]+=sig[:j-i]*g
def note(f,l,kind='sq',duty=.5):
    n=int(l*SR);t=np.arange(n)/SR
    s=np.where((t*f)%1<duty,1,-1)*.5 if kind=='sq' else 2*np.abs(2*((t*f)%1)-1)-1
    return s*env(n,.004,min(.08,l*.5))
C=lambda s:261.63*2**(s/12)
# calm "small town" tune: 112 bpm, major, plucky
music=np.zeros(N);beat=60/112
mel=[7,4,0,4,7,12,11,7, 9,5,2,5,9,14,12,9, 7,4,0,4,7,12,16,14, 12,11,9,7,5,4,2,0]
for k in range(int(DUR/(beat/2))+1):
    t=k*beat/2; place(music,t,note(C(mel[k%len(mel)]),beat/2*.85,'sq',.25),.15)
    if k%2==0: place(music,t,note(C([0,-5,-3,-7][(k//4)%4]-12),beat*.9,'tri'),.32)
for k in range(int(DUR/beat)+1):
    n=int(.04*SR);place(music,k*beat+beat/2,rng.normal(0,1,n)*env(n,.001,.035),.08)
g=np.ones(N); g[int(6.55*SR):]=0.0                    # music cuts dead on the button press
g[int(8.0*SR):]=np.linspace(0,.5,N-int(8.0*SR))       # sad return under the card
music*=g
write('town_music.wav',music)
sfx=np.zeros(N)
def lowpass(x,fc):
    b=np.exp(-2*np.pi*fc/SR);y=np.zeros_like(x)
    for j in range(1,len(x)): y[j]=x[j]*(1-b)+y[j-1]*b
    return y
k=0;t=0.11
while t<5.9:
    n=int(.08*SR);step=lowpass(rng.normal(0,1,n)*env(n,.001,.07),900)
    place(sfx,t,step,.25+.75*min(1,t/5.5)*(1 if t>3.4 else .4)); t+=.449
# button click + gotcha buzzer
n=int(.03*SR);place(sfx,6.62,rng.normal(0,1,n)*env(n,.001,.025),.9)
place(sfx,6.62,np.sin(2*np.pi*1800*np.arange(n)/SR)*env(n,.001,.02),.4)
for i,f in enumerate([180,150]):
    n=int(.28*SR);tt=np.arange(n)/SR;s=np.where((tt*f*(1-.15*tt/0.28))%1<.5,1,-1)*.5*env(n,.01,.08)
    place(sfx,6.75+i*.3,s,.35)
# whoosh, thud, oof
n=int(.5*SR);sw=np.sin(np.cumsum(2*np.pi*np.linspace(200,1400,n)/SR))
place(sfx,7.0,(rng.normal(0,1,n)*.4+sw*.3)*np.linspace(0,1,n)**2*env(n,.01,.05),.6)
n=int(.7*SR);tt=np.arange(n)/SR
place(sfx,7.5,np.sin(2*np.pi*np.cumsum(90*np.exp(-tt*6))/SR)*np.exp(-tt*6),1.0)
place(sfx,7.5,rng.normal(0,1,n)*np.exp(-tt*40),.5)
n=int(.35*SR);ph=np.cumsum(2*np.pi*np.linspace(260,150,n)/SR)
place(sfx,7.56,(np.sin(ph)+.5*np.sin(2*ph)+.35*np.sin(3*ph)+.2*np.sin(4*ph))*env(n,.01,.12),.55)
write('town_sfx.wav',sfx*.9); print('ok')
