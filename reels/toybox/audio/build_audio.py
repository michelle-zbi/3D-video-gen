#!/usr/bin/env python3
"""SFX for toybox (numpy only, NO music). Cues are relative to shots in ../timing.json -> writes sfx.wav.
   Library: boom knock thud click clunk tick heartbeat creak buzz whoosh static ebuzz chirp slam rattle step sting drone
            wind shutter breath siren_snd zap ding blink honk rotor inflate boing squeak flap splash cuffclick metal
   Cue:     add(c('shot') + offset_s, sound(), gain, pan=-1..1)    c(name) = cut time, end(name) = next cut."""
import json,os,wave
import numpy as np
SR=48000;HERE=os.path.dirname(os.path.abspath(__file__));R=np.random.default_rng(29)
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
def wt(shot,rx,d=.5,nth=0):
    i=ORD.index(shot);a=L[i]['start']-.2;b=L[i]['end']+.05;k=0
    for w,s0 in WD:
        if a<=s0<=b and _re.match(rx,w):
            if k==nth:return s0
            k+=1
    return cut(shot)+d
def conv_rev(x,dur=2.5,decay=2.2,mix=.6):
    n=int(dur*SR);ir=R.standard_normal(n)*np.exp(-np.arange(n)/SR*decay);ir=lpf(ir,2500,1);ir/=np.abs(ir).sum()**.5*8
    m=len(x)+n;F=np.fft.rfft;y=np.fft.irfft(F(x,m*1)*F(ir,m*1),m)[:m];out=np.zeros(m);out[:len(x)]+=x*(1-mix);return out+y*mix*3
def toll(d=4.0,f0=98):   # deep church-bell: inharmonic partials, long decay, reverb
    t=t_(d);parts=[(.5,1.0,.8),(1.0,.9,1.1),(1.19,.6,1.6),(1.5,.45,1.9),(2.0,.35,2.4),(2.74,.2,3.2),(3.0,.15,3.6)]
    x=sum(a*np.sin(2*np.pi*f0*r*t+r)*np.exp(-t*dk) for r,a,dk in parts)*.35+lpf(noise(d),3000)*np.exp(-t*40)*.6
    return conv_rev(x,3.0,1.6,.55)
def scrape(d=1.0):t=t_(d);return lpf(noise(d),900)*(.6+.4*np.sin(2*np.pi*9*t))*env(len(t),.08,.2)*1.6
def giantstep():t=t_(1.6);return (np.sin(2*np.pi*34*t*np.exp(-t*.4))*np.exp(-t*2.5)*1.4+lpf(noise(1.6),180,2)*np.exp(-t*3)*6)
def hammer():t=t_(.3);return (np.sin(2*np.pi*1900*t)*np.exp(-t*40)*.5+np.sin(2*np.pi*2700*t)*np.exp(-t*55)*.3+lpf(noise(.3),2500)*np.exp(-t*50)*3)
def crack():t=t_(.5);return lpf(noise(.5),4000)*np.exp(-t*18)*2.5+np.sin(2*np.pi*140*t)*np.exp(-t*25)*.5
def hum(d,f=60):t=t_(d);return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*2*t)+.2*np.sign(np.sin(2*np.pi*f*3*t)))*.12*env(len(t),.2,.2)
def rumble(d):return lpf(noise(d),110,3)*9*env(int(d*SR),.3,.5)+drone(d,31)*.8
def mknock():t=t_(.3);return lpf(np.sin(2*np.pi*80*t)*np.exp(-t*25)*1.4+noise(.3)*np.exp(-t*45)*2,400,2)
def spray(d=.7):return (noise(d)*.25)*env(int(d*SR),.03,.1)
def murmur(d):x=sum(np.sin(2*np.pi*(140+k*23)*t_(d)+k)*(0.5+0.5*np.sin(2*np.pi*(1.3+k*.37)*t_(d)+k)) for k in range(7));return lpf(x+noise(d)*.6,900)*.08*env(int(d*SR),.2,.3)
def warmroom(d):return lpf(noise(d),500,2)*1.5*env(int(d*SR),.6,.6)+hum(d,50)*.5
TOWN=['hook','except','sky','thunder','nobody','grandma','saying','rats','faster','neighbors','rule','nailed','alone','mom','ring','light','lifted','eye','hand','picked','voice','giant','toys','skipped','lid','held','saying2','ask']
# room tone everywhere (no dead air), wind over the town / roof shots
add(0,lpf(noise(TOTAL),320,2)*1.1*env(N,.3,.5),.16)
for n in TOWN:
    a,b=cut(n),end(n); add(a,wind(b-a+.3),.22)
for n in ORD[1:]:add(cut(n),whoosh(.25,1500),.08)
# hook: deep midnight toll + sliding under the bed
add(wt('hook','BELL',.8)-.05,toll(4.5,92),.85); add(cut('hook')+wt('hook','EVERYONE',1.7)-cut('hook')+.1,scrape(1.2),.5)
add(cut('except')+.2,creak(.8,160,120),.25)
add(cut('locks')+.38,clunk(),.9); add(cut('locks')+.4,click(),.6)
t=cut('drills')+.05
while t<end('drills'):add(t,tick(),.45);t+=.25
add(cut('drills')+.1,scrape(1.6),.45)
add(cut('mrpell'),drone(1.6,44),.5)
t=cut('desk')+.1
while t<end('desk'):add(t,tick(),.35,-.4);t+=.5
add(wt('desk','IN',1.4)-.05,sting(1.6),.45)
add(cut('dents')+.05,boom(1.4,40),.5); add(cut('dents')+.2,heartbeat(),.9)
# the square light switching on/off
tq=wt('sky','JUST',1.3)-.08
for k in range(6):
    t0=tq+k/2.6
    if t0<end('sky'):add(t0,click(),.5); 
    if t0<end('sky') and k%2==0:add(t0,ebuzz(min(.38,end('sky')-t0)),.25)
# giant footsteps
for n,rx,nth in [('thunder','BOOM',0),('thunder','BOOM',1),('bell','BOOM',0),('bell','BOOM',1)]:
    t0=wt(n,rx,1.6,nth);add(t0-.04,giantstep(),1.0);add(t0+.02,rattle(.5),.45)
for k in range(3):add(cut('thunder')+.3+k*.6,rattle(.3),.15)
add(cut('nobody'),drone(1.8,40),.4)
for k in range(4):add(cut('roof')+.2+k*.45,creak(.3,300,240),.15)
add(wt('rats','ROOF',1.1)-.05,spray(.8),.6)
add(cut('faster'),toll(3.0,96),.6); add((cut('faster')+end('faster'))/2,toll(3.0,96),.6)
add(cut('gone'),drone(1.6,38),.45)
for k,rx in enumerate(['THE','THE','THE']):add(wt('neighbors',rx,.9*k,k)-.08,sting(.8),.18)
add(cut('winnie'),breath(1.2),.25)
add(cut('bell'),toll(3.5,90),.9)
for k in range(5):add(cut('dragged')+k*.36,creak(.25,320,260),.25)
add(cut('dragged'),breath(1.6),.4)
add(cut('below')+.1,scrape(1.4),.55); 
for k in range(5):add(cut('below')+1.4+k*.27,knock(),.18)
add(cut('rule'),murmur(end('rule')-cut('rule')),.9)
add(wt('rule','NO',3.4)+.17,slam(),.8)
for k in range(10):
    t0=cut('nailed')+k/4.2
    if t0<end('nailed'):add(t0,hammer(),.55)
add(cut('pry')+.3,creak(1.0,140,90),.5); add(cut('pry')+1.15,crack(),.8)
add(cut('mom')+.1,creak(.6,200,150),.3)
# silence before the bell: duck the bed, then the biggest toll
add(cut('ring')-.02,toll(5.0,84),1.0); add(cut('ring'),boom(2.0,36),.55)
add(cut('light'),hum(end('light')-cut('light')+.1,60),.7); add(cut('light')+.05,ebuzz(.5),.4)
# the lid lifts: long low wood creak + rumble, then the bedroom (warm room tone + clock)
lc=cut('lifted');add(lc+.2,creak(2.4,95,60),.9);add(lc,rumble(2.6),.6)
warmA,warmB=lc+1.0,cut('lid')+.9
add(warmA,warmroom(warmB-warmA),.35)
t=warmA
while t<warmB:add(t,tick(),.25,.5);t+=1.0
add(cut('eye'),heartbeat(),.9);add(cut('eye')+.7,heartbeat(),.8); add(cut('eye')+1.18,lpf(noise(.18),800)*np.exp(-t_(.18)*20)*2,.4)
add(cut('hand'),whoosh(1.0,500),.7); add(wt('hand','INTO',1.1)+.2,creak(1.0,120,80),.6); add(wt('hand','INTO',1.1)+.4,boom(1.2,50),.5)
add(wt('hand','UNDER',2.4),scrape(.8),.4)
for k in range(3):add(wt('picked','THE',1.4*k,k) if k<2 else wt('picked','EVERYONE',2.9),whoosh(.6,900),.5)
gv=cut('giant');add(cut('voice')+.3,rumble(end('giant')-cut('voice')+.8),.9)
add(gv,giantstep(),.6)
add(cut('toys'),sting(2.2),.4); add(cut('toys'),boom(2.4,38),.45)
add(cut('skipped')+.2,whoosh(1.0,600),.5)
lt0=cut('lid');add(lt0+.05,creak(1.1,110,70),.9);add(lt0+1.18,boom(3.0,30),1.0);add(lt0+1.2,conv_rev(slam(),2.2,2.0,.5),.9)
add(cut('held'),breath(1.0),.2)
t=cut('callback')
while t<end('knocking'):add(t,tick(),.18,.4);t+=1.0
for tk in [.35,.55,1.25,1.45,2.1,2.3,2.9,3.1,3.6]:add(cut('knocking')+tk,mknock(),.85,-.2)
add(cut('ask'),drone(TOTAL-cut('ask'),42),.4)
# loop seam: the toll at the very end leads back into the hook's toll
pk=np.abs(out).max() or 1.;out*=10**(-6/20)/pk
w=wave.open(os.path.join(HERE,'sfx.wav'),'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((out*32767).astype('<i2').tobytes());w.close()
print('sfx.wav',round(TOTAL,2),'s')
