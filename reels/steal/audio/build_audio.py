#!/usr/bin/env python3
"""Horror SFX for 'You stole a driving school car' (numpy only, no music). Cues are relative to shots in ../timing.json."""
import json,os,wave
import numpy as np
SR=48000;HERE=os.path.dirname(os.path.abspath(__file__));R=np.random.default_rng(13)
T=json.load(open(os.path.join(HERE,'..','timing.json')));TOTAL=T['total'];N=int(TOTAL*SR)
L=T['lines'];S={l['shot']:l for l in L};ORD=[l['shot'] for l in L]
def cut(n):i=ORD.index(n);return 0 if i==0 else L[i]['start']-.08
def end(n):i=ORD.index(n);return L[i+1]['start']-.08 if i+1<len(L) else TOTAL
out=np.zeros((N,2))
t_=lambda d:np.arange(int(d*SR))/SR
def env(n,a=.005,r=.1):
    e=np.ones(n);na=max(1,int(a*SR));nr=max(1,min(n-na,int(r*SR)));e[:na]=np.linspace(0,1,na);e[-nr:]*=np.linspace(1,0,nr)**2;return e
def lp(x,c):  # one-pole lowpass
    a=np.exp(-2*np.pi*c/SR);y=np.empty_like(x);p=0.
    for i in range(len(x)):p=(1-a)*x[i]+a*p;y[i]=p
    return y
def lpf(x,c,k=2):
    for _ in range(k):x=lp(x,c)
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
def whoosh(d=.5,c=1500):t=t_(d);return lpf(noise(d),c)*np.sin(np.pi*t/d)**2*1.5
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
for n in ORD[1:]:add(cut(n),whoosh(.35,1800),.18)
c=cut
add(0,boom(),.9);add(0,sting(1.6),.6);add(.02,ebuzz(2.6),.5)
def siren_snd(d):t=t_(d);f=700+250*np.sign(np.sin(2*np.pi*1.6*t));ph=2*np.pi*np.cumsum(f)/SR;return np.sin(ph)*.18*env(len(t),.05,.2)
def zap():t=t_(.5);f=2400*np.exp(-t*6)+200;ph=2*np.pi*np.cumsum(f)/SR;return np.sign(np.sin(ph))*.25*np.exp(-t*4)
def ding(f=1320):t=t_(.6);return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*2.01*t))*np.exp(-t*6)*.3
def blink():t=t_(.05);return np.sin(2*np.pi*2000*t)*np.exp(-t*120)*.3
def honk(d=.6):t=t_(d);return (np.sign(np.sin(2*np.pi*400*t))+np.sign(np.sin(2*np.pi*500*t)))*.12*env(len(t),.01,.05)
def lull():
    ns=[659,587,523,587,659,659,659];x=np.zeros(0)
    for n in ns:t=t_(.28);x=np.concatenate([x,np.sin(2*np.pi*n*t)*np.exp(-t*5)*.3+np.sin(2*np.pi*n*2*t)*np.exp(-t*8)*.08])
    return x
def rotor(d):t=t_(d);return lpf(noise(d),250)*4*(0.55+0.45*np.sign(np.sin(2*np.pi*11*t)))*env(len(t),.2,.3)
def inflate():t=t_(.9);return lpf(noise(.9),1200)*np.linspace(.3,1,len(t))*env(len(t),.05,.1)*2
def boing():t=t_(.6);f=180+80*np.sin(2*np.pi*9*t)*np.exp(-t*4);ph=2*np.pi*np.cumsum(f)/SR;return np.sin(ph)*np.exp(-t*3)*.5
def squeak():t=t_(.35);f=1500+600*np.sin(np.pi*t/.35);ph=2*np.pi*np.cumsum(f)/SR;return np.sin(ph)*env(len(t),.02,.05)*.3
def flap(d=.6):t=t_(d);return lpf(noise(d),1800)*(np.sin(2*np.pi*12*t)>0)*1.2*env(len(t),.02,.1)
def splash():t=t_(1.0);return lpf(noise(1.0),3000)*np.exp(-t*3)*2.5
def cuffclick():t=t_(.15);return (noise(.15)*np.exp(-t*80)+np.sin(2*np.pi*2600*t)*np.exp(-t*60))*.5
def metal():t=t_(.8);return (lpf(noise(.8),3500)*np.exp(-t*6)*3+np.sin(2*np.pi*140*t)*np.exp(-t*8))*.8
for n in ORD[1:]:add(cut(n),whoosh(.3,2200),.22)
c=cut
add(c('steal')+.2,clunk(),.5);add(c('steal')+.9,ding(2200),.3)
add(c('instructor')+.25,creak(.6,300,220),.4);add(c('instructor')+1.4,ding(),.4)
s0=c('stars');add(s0,boom(1.4,55),.6);[add(s0+.15+i*.12,ding(1046+i*130),.5) for i in range(5)]
add(s0+.4,siren_snd(end('pigeons')-s0-.4),.35)
for k in range(5):add(c('laser')+k*.25,blink(),.8)
add(c('laser')+.6,zap(),.9);add(c('laser')+.95,metal(),.8)
add(c('minus')+.2,boing(),.3)
add(c('stack')+.1,metal(),.4)
add(c('fold')+.1,creak(.7,260,140),.6);add(c('fold')+.6,thud(),.7);add(c('fold')+1.3,whoosh(1.2,700),.6)
add(c('horse')+1.2,creak(.5,500,700),.4)
add(c('bouncy'),inflate(),.6);add(c('bouncy')+1.0,boing(),.8);add(end('bouncy')-.3,boing(),.6)
add(c('heli'),rotor(end('heli')-c('heli')+1.5),.9)
add(c('lullaby')+.05,honk(.35),.7);add(c('lullaby')+.5,lull(),.8);add(c('lullaby')+1.5,rotor(1.5)*np.linspace(1,0,int(1.5*SR)),.6)
add(c('trench')+.1,step(),.7);add(c('trench')+.5,step(),.7);add(c('trench')+.9,step(),.7)
add(c('pigeons')+.05,whoosh(.5,2500),.6);add(c('pigeons')+.5,thud(),.6);[add(c('pigeons')+.55+i*.12,flap(.5),.5,pan=(-.5+i*.25)) for i in range(5)]
add(c('ocean')+.1,ding(880),.3)
add(c('flamingo')+.05,splash(),.9);add(c('flamingo')+.5,lpf(noise(3),300)*1.5*env(int(3*SR),.5,.5),.5)
add(c('navy')+.4,squeak(),.8);add(c('navy')+1.2,squeak(),.7)
add(c('salute')+1.0,squeak(),.9);add(c('salute')+1.8,ding(1568),.5)
add(c('dmv')+.9,thud(),.9);add(c('dmv')+.95,ding(1760),.5)
add(c('cuffs')+.1,ding(2093),.3);add(c('cuffs')+.95,cuffclick(),1.0);add(c('cuffs')+1.05,cuffclick(),1.0)
add(c('car')+1.2,ding(2200),.4);add(TOTAL-.6,clunk(),.5)
pk=np.abs(out).max();out*=10**(-6/20)/pk
w=wave.open(os.path.join(HERE,'sfx.wav'),'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((out*32767).astype('<i2').tobytes());w.close()
print('sfx.wav',round(TOTAL,2),'s')
