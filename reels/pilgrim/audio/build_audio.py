#!/usr/bin/env python3
"""SFX for pilgrim (numpy only, NO music). Cues are relative to shots in ../timing.json -> writes sfx.wav.
   Library: boom knock thud click clunk tick heartbeat creak buzz whoosh static ebuzz chirp slam rattle step sting drone
            wind shutter breath siren_snd zap ding blink honk rotor inflate boing squeak flap splash cuffclick metal
   Cue:     add(c('shot') + offset_s, sound(), gain, pan=-1..1)    c(name) = cut time, end(name) = next cut."""
import json,os,wave
import numpy as np
SR=48000;HERE=os.path.dirname(os.path.abspath(__file__));R=np.random.default_rng(13)
T=json.load(open(os.path.join(HERE,'..','timing.json')));TOTAL=T['total'];N=int(TOTAL*SR)
L=T['lines'];ORD=[l['shot'] for l in L]
def cut(n):i=ORD.index(n);return 0 if i==0 else L[i]['start']-.08
def end(n):i=ORD.index(n);return L[i+1]['start']-.08 if i+1<len(L) else TOTAL
c=cut
out=np.zeros((N,2))
t_=lambda d:np.arange(int(d*SR))/SR
def env(n,a=.005,r=.1):
    e=np.ones(n);na=max(1,int(a*SR));nr=max(1,min(n-na,int(r*SR)));e[:na]=np.linspace(0,1,na);e[-nr:]*=np.linspace(1,0,nr)**2;return e
def lp(x,cf):  # one-pole lowpass (vectorised via scipy if present)
    a=np.exp(-2*np.pi*cf/SR)
    try:
        from scipy.signal import lfilter;return lfilter([1-a],[1,-a],x)
    except ImportError:
        y=np.empty_like(x);p=0.
        for i in range(len(x)):p=(1-a)*x[i]+a*p;y[i]=p
        return y
def lpf(x,cf,k=2):
    for _ in range(k):x=lp(x,cf)
    return x
def add(t,x,g=1.,pan=0.):
    i=int(t*SR);x=x[:max(0,N-i)]
    if i<0 or len(x)==0:return
    out[i:i+len(x),0]+=x*g*(1-max(0,pan));out[i:i+len(x),1]+=x*g*(1+min(0,pan))
noise=lambda d:R.standard_normal(int(d*SR))
def boom(d=1.6,f0=55):t=t_(d);return np.sin(2*np.pi*f0*t*np.exp(-t*.6))*np.exp(-t*2.2)+lpf(noise(d),300)*np.exp(-t*6)*3
def knock():t=t_(.35);return (np.sin(2*np.pi*95*t)*np.exp(-t*28)*1.2+lpf(noise(.35),900)*np.exp(-t*40)*6)
def thud():t=t_(.4);return np.sin(2*np.pi*70*t)*np.exp(-t*18)+lpf(noise(.4),500)*np.exp(-t*30)*4
def click():t=t_(.06);return noise(.06)*np.exp(-t*120)*.5+np.sin(2*np.pi*1800*t)*np.exp(-t*90)*.3
def clunk():t=t_(.25);return lpf(noise(.25),1200)*np.exp(-t*30)*4+np.sin(2*np.pi*120*t)*np.exp(-t*25)*.6
def tick():t=t_(.05);return np.sin(2*np.pi*3000*t)*np.exp(-t*150)*.4
def heartbeat():
    t=t_(.6);b=np.sin(2*np.pi*48*t)*np.exp(-t*14);x=np.zeros(int(.6*SR));x+=b;s=int(.2*SR);x[s:]+=b[:len(x)-s]*.75;return lpf(x,200,1)*1.6
def creak(d=1.2,f0=180,f1=120):
    t=t_(d);f=np.linspace(f0,f1,len(t))+np.sin(2*np.pi*7*t)*15;ph=2*np.pi*np.cumsum(f)/SR
    x=np.sign(np.sin(ph))*.4+np.sin(ph*2.01)*.3;am=(np.sin(2*np.pi*23*t)>0.2)*.7+.3;return lpf(x*am,2500)*env(len(t),.1,.3)*.6
def buzz(d=.5):t=t_(d);return (np.sin(2*np.pi*170*t)+.5*np.sign(np.sin(2*np.pi*85*t)))*.25*env(len(t),.01,.03)
def whoosh(d=.5,cf=1500):t=t_(d);return lpf(noise(d),cf)*np.sin(np.pi*t/d)**2*1.5
def static(d):return noise(d)*.15*env(int(d*SR),.01,.05)
def ebuzz(d):t=t_(d);return (np.sign(np.sin(2*np.pi*60*t))*.3+np.sin(2*np.pi*120*t)*.3)*env(len(t),.01,.05)*.35
def chirp():t=t_(.12);return np.sin(2*np.pi*(3200+2400*t/.12)*t)*np.exp(-t*25)*.15
def slam():t=t_(.6);return (lpf(noise(.6),2500)*np.exp(-t*9)*3+np.sin(2*np.pi*80*t)*np.exp(-t*10))*.8
def rattle(d=.25):t=t_(d);return lpf(noise(d),3000)*(0.5+0.5*np.sign(np.sin(2*np.pi*38*t)))*.6*env(len(t),.02,.05)
def step():t=t_(.3);return (lpf(noise(.3),600)*np.exp(-t*25)*5+np.sin(2*np.pi*60*t)*np.exp(-t*20)*.8)
def sting(d=1.4):t=t_(d);f=[220,233,311,330];return sum(np.sign(np.sin(2*np.pi*x*t))*.12 for x in f)*np.exp(-t*2.2)+lpf(noise(d),5000)*np.exp(-t*4)*.4
def drone(d,f0=46):t=t_(d);return (np.sin(2*np.pi*f0*t)+.5*np.sin(2*np.pi*f0*1.5*t+np.sin(t))*.6)*env(len(t),.6,.8)*.35
def wind(d):return lpf(noise(d),400,2)*4*env(int(d*SR),.5,.5)*(.6+.4*np.sin(2*np.pi*.3*t_(d)))
def shutter():t=t_(.12);return noise(.12)*np.exp(-t*60)*.6
def breath(d=1.0):t=t_(d);return lpf(noise(d),1200)*np.sin(np.pi*t/d)**2*1.2
def siren_snd(d):t=t_(d);f=700+250*np.sign(np.sin(2*np.pi*1.6*t));ph=2*np.pi*np.cumsum(f)/SR;return np.sin(ph)*.18*env(len(t),.05,.2)
def zap():t=t_(.5);f=2400*np.exp(-t*6)+200;ph=2*np.pi*np.cumsum(f)/SR;return np.sign(np.sin(ph))*.25*np.exp(-t*4)
def ding(f=1320):t=t_(.6);return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*2.01*t))*np.exp(-t*6)*.3
def blink():t=t_(.05);return np.sin(2*np.pi*2000*t)*np.exp(-t*120)*.3
def honk(d=.6):t=t_(d);return (np.sign(np.sin(2*np.pi*400*t))+np.sign(np.sin(2*np.pi*500*t)))*.12*env(len(t),.01,.05)
def rotor(d):t=t_(d);return lpf(noise(d),250)*4*(0.55+0.45*np.sign(np.sin(2*np.pi*11*t)))*env(len(t),.2,.3)
def inflate():t=t_(.9);return lpf(noise(.9),1200)*np.linspace(.3,1,len(t))*env(len(t),.05,.1)*2
def boing():t=t_(.6);f=180+80*np.sin(2*np.pi*9*t)*np.exp(-t*4);ph=2*np.pi*np.cumsum(f)/SR;return np.sin(ph)*np.exp(-t*3)*.5
def squeak():t=t_(.35);f=1500+600*np.sin(np.pi*t/.35);ph=2*np.pi*np.cumsum(f)/SR;return np.sin(ph)*env(len(t),.02,.05)*.3
def flap(d=.6):t=t_(d);return lpf(noise(d),1800)*(np.sin(2*np.pi*12*t)>0)*1.2*env(len(t),.02,.1)
def splash():t=t_(1.0);return lpf(noise(1.0),3000)*np.exp(-t*3)*2.5
def cuffclick():t=t_(.15);return (noise(.15)*np.exp(-t*80)+np.sin(2*np.pi*2600*t)*np.exp(-t*60))*.5
def metal():t=t_(.8);return (lpf(noise(.8),3500)*np.exp(-t*6)*3+np.sin(2*np.pi*140*t)*np.exp(-t*8))*.8

# ---------- cues
for n in ORD[1:]:add(cut(n),whoosh(.3,2200),.22)          # soft whoosh on every cut (keep it quiet: refs don't over-whoosh)
add(0,boom(),.6)                                            # hook hit on frame 0
c=cut
add(c('hook')+2.0,zap(),.35)                                  # the blink (time-jump)
add(c('hook')+2.1,honk(),.25,pan=.4)                          # 2026: a car honks
for k in range(3):add(c('knock')+.3+k*.22,knock(),.7)        # knock knock knock
add(c('table')+2.9,squeak(),.35)                              # cranberry slides out of the can
add(c('table')+3.2,boing(),.45)
add(c('can')+.2,boing(),.4)                                   # wobble
add(c('can')+1.7,clunk(),.6)                                  # musket drawn
for k in range(3):add(c('football')+2.5+k*.18,thud(),.55)    # tackles
add(c('parade')+.3,inflate(),.35)
add(c('phone')+3.4,shutter(),.5)
add(c('pie')+2.9,ding(1760),.3)
add(end('freezer')-2.0,clunk(),.6)                            # freezer lid
add(end('freezer')-1.9,wind(1.4),.25)                         # cold air
for k in range(10):add(c('black')+.2+k*.33,step(),.45,pan=(k%2)*.4-.2)  # stampede
add(c('winter')+.15,thud(),.7)
add(c('back')+.05,zap(),.35)                                  # blink back
add(c('feast')+.4,boing(),.4)

pk=np.abs(out).max() or 1.;out*=10**(-6/20)/pk
w=wave.open(os.path.join(HERE,'sfx.wav'),'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((out*32767).astype('<i2').tobytes());w.close()
print('sfx.wav',round(TOTAL,2),'s')
