#!/usr/bin/env python3
"""SFX for grandma (numpy only, NO music). Cues are relative to shots in ../timing.json -> writes sfx.wav.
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
import re as _re
VJ=json.load(open(os.path.join(HERE,'..','voice.json')));WD=[(w['word'].strip().strip('.,!?"').upper(),w['start']) for sg in VJ['segments'] for w in sg['words']]
def wt(shot,rx,d=.5):
    i=ORD.index(shot);a=L[i]['start']-.2;b=L[i]['end']+.05
    for w,s0 in WD:
        if a<=s0<=b and _re.match(rx,w):return s0
    return cut(shot)+d
def shimmer(d=1.1):
    t=t_(d);x=sum(np.sin(2*np.pi*f*t+k)*np.exp(-t*(2.2+k*.4))*(.5+.5*np.sin(2*np.pi*(5+k)*t)) for k,f in enumerate([1568,1976,2349,2637,3136]))
    return x*env(len(t),.04,.3)*.16
def kettle(d=1.6):t=t_(d);f=2150+40*np.sin(2*np.pi*6*t);ph=2*np.pi*np.cumsum(f)/SR;return (np.sin(ph)*.12+lpf(noise(d),3000)*.05)*np.linspace(0,1,len(t))**1.5*env(len(t),.05,.15)
def clink():t=t_(.3);return (np.sin(2*np.pi*3400*t)+.6*np.sin(2*np.pi*5200*t))*np.exp(-t*25)*.18
def plop():t=t_(.18);f=900-2400*t;ph=2*np.pi*np.cumsum(f)/SR;return np.sin(ph)*np.exp(-t*30)*.35
def softtick():t=t_(.04);return np.sin(2*np.pi*2400*t)*np.exp(-t*160)*.25+lpf(noise(.04),5000)*np.exp(-t*200)*.3
# room tone under everything (no silent pauses)
add(0,lpf(noise(TOTAL),350,2)*1.2*env(N,.3,.5),.18)
for n in ORD[1:]:add(cut(n),whoosh(.3,1800),.12)
add(0,boom(1.2,48),.28); add(.02,shimmer(1.4),.5)            # hook: soft low hit + the counter's shimmer
HOUSE=['grandma','fortyone','always','asks','okay','yes','still','rule','goes','every','glow','years','fortyonecut','look','okay2','yes2','minus','forever','sweet','weaker','notea','tea']
for n in HOUSE:
    t=cut(n)+.15
    while t<end(n)-.05:add(t,softtick(),.55,-.3);t+=1.0                   # grandma's wall clock
# -1 dings (lies)
for sh,rx in [('fine','FINE'),('dad','LOVES'),('mom','MAD'),('dog','MINUS'),('teacher','GREAT')]:add(wt(sh,rx)+.05,ding(1320),.5)
add(cut('tick'),tick(),.6)
for i in range(8):add(cut('homework')+.35+i*.14,ding(1180+i*40),.22,(i%2)*.6-.3)
add(cut('rule')+.6,ding(1320),.45)
ty=wt('yes2','YES',.25);add(ty+.15,ding(1250),.45)
# +1 shimmers (days given)
add(wt('yes','YES',.9)+.1,shimmer(.9),.18)                               # the plant: barely there
add(cut('goes')+.85,shimmer(),.7)
for k in range(3):add(cut('every')+k*.62+.4,shimmer(.7),.5)
for k in range(3):add(cut('glow')+k*.45+.6,shimmer(.8),.5)
for k in range(4):add(cut('years')+k*.27+.15,shimmer(.4),.35)
add(ty+.3,shimmer(1.4),.6);add(cut('minus')+.95,shimmer(1.3),.7)
# dread: thumps + heartbeat
add(cut('dropped')+.9,heartbeat(),.9);add(cut('nine'),boom(1.4,42),.55);add(cut('nine')+.1,heartbeat(),1.)
add(cut('momfinds')+.8,heartbeat(),.7);add(cut('twohundred'),boom(1.4,40),.6);add(cut('twohundred')+.15,heartbeat(),1.)
add(cut('okay2')+1.2,heartbeat(),.6)
# kitchen
for i in range(4):add(cut('sweet')+.15+i*.32+.3,plop(),.6)
add(cut('sweet')+1.6,clink(),.6)
add(cut('tea')+.1,kettle(1.3),.7)
# footsteps
for n,sp in [('visits',.36),('sunday',.5),('weaker',.55)]:
    t=cut(n)+.1
    while t<end(n):add(t,step(),.18);t+=sp
add(cut('dog')+.1,rattle(.5),.15)
# end card + loop back
add(TOTAL-2.0,shimmer(1.6),.4)
pk=np.abs(out).max() or 1.;out*=10**(-6/20)/pk
w=wave.open(os.path.join(HERE,'sfx.wav'),'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((out*32767).astype('<i2').tobytes());w.close()
print('sfx.wav',round(TOTAL,2),'s')
