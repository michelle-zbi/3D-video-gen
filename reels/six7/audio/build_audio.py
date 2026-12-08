#!/usr/bin/env python3
"""Horror SFX for 'In this town, nobody goes outside at 6:07' (numpy only, no music). Cues are relative to shots in ../timing.json."""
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
for i in range(4):add(c('shops')+.05+i*.2,rattle(.2),.5,pan=-.4+i*.27);add(c('shops')+.27+i*.2,slam(),.8,pan=-.4+i*.27)
d0,d1=c('dark'),end('dark')
for i in range(9):add(d0+.15+(d1-d0)*.85*(i/8)**1.4,clunk(),.6,pan=.3*np.sin(i))
add(d1-.25,boom(1.2,45),.6)
for i in range(4):add(c('price')+.12+i*.16,thud(),.6)
add(c('price')+.12+2*.16+.35,sting(.8),.5)
add(c('grandpa'),drone(end('grandpa')-c('grandpa')),.7)
add(c('hendersons')+.2,creak(1.4),.5);add(c('gone'),wind(end('gone')-c('gone')+.3),.8)
add(c('dare')+.5,buzz(.35),.6);add(c('dare')+1.1,buzz(.3),.5)
add(c('t605')+.3,creak(.8,260,200),.5);add(c('t605')+1.2,creak(.7,240,190),.45)
for k in range(int((end('t605')-c('t605'))*2)):add(c('t605')+k*.5,tick(),.8)
for k in range(4):add(c('t606')+.1+k*.62,heartbeat(),1.0)
add(c('t607')+.05,creak(1.2,150,90),.7);add(c('t607')+.3,boom(1.4,40),.6)
add(c('silent'),drone(end('steps')-c('silent'),40),.6)
add(c('selfie')+.35,shutter(),1.0)
add(c('zoom'),whoosh(.4,3000),.5);add(c('zoom')+.3,sting(1.0),.7)
add(c('turn')+.1,whoosh(.4,900),.4)
for tt in [.18,.4,.62,.84,1.06,1.28]:add(c('steps')+tt,step(),.9)
add(c('seventh')+.0,step(),1.3);add(c('seventh')+.05,boom(1.3,50),.8);add(c('seventh')+.05,sting(1.2),.6)
add(c('behind'),boom(1.6,38),1.0);add(c('behind'),sting(1.4),.8)
add(c('lean')+.1,breath(1.1),.7)
s7=c('sixseven');add(s7,static(end('sixseven')-s7-.8),.8)
for tt in [.1,.85]:add(s7+tt,boom(1.0,60),.9);add(s7+tt,sting(.9),.6)
add(c('bed'),chirp(),.6);add(c('bed')+.25,chirp(),.5)
for k in range(3):add(c('hands')+.05+k*.62,heartbeat(),1.0)
add(c('everyone')+.05,boom(1.4,44),.9);add(c('everyone')+.05,sting(1.2),.6);add(c('everyone')+.3,static(.6),.6)
for k in range(int((end('tonight')-c('tonight'))*2)):add(c('tonight')+k*.5,tick(),.8)
add(c('loop'),drone(end('loop')-c('loop'),42),.7);add(c('loop')+1.0,ebuzz(1.2),.4);add(TOTAL-.4,clunk(),.8)
pk=np.abs(out).max();out*=10**(-6/20)/pk
w=wave.open(os.path.join(HERE,'sfx.wav'),'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((out*32767).astype('<i2').tobytes());w.close()
print('sfx.wav',round(TOTAL,2),'s')
