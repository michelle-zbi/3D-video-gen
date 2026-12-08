#!/usr/bin/env python3
"""Horror SFX for 'Never open the door after 3 AM' (numpy only, no music). Cues are relative to shots in ../timing.json."""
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
def stinger(d=2.2):
    t=t_(d);x=sum(np.sin(2*np.pi*f*t+np.sin(2*np.pi*5*t)*k) for f,k in[(311,2),(329,1.5),(466,3),(622,2)])*.18
    return x*np.minimum(1,t/.05)*np.exp(-t*1.4)+boom(d)*.8
def drone(d,f0=41):t=t_(d);return (np.sin(2*np.pi*f0*t)+.6*np.sin(2*np.pi*f0*1.5*t+np.sin(2*np.pi*.3*t))+.3*lpf(noise(d),120))*env(len(t),1.2,1.2)*.35
def wind(d):x=lpf(noise(d),400,2);m=.6+.4*np.sin(2*np.pi*.17*t_(d));return x*m*3*env(len(x),1.,1.)
def step(wet=False):t=t_(.22);x=lpf(noise(.22),700 if not wet else 1800)*np.exp(-t*(25 if not wet else 16))*3;
def stepx(wet=False):
    t=t_(.25);x=lpf(noise(.25),700)*np.exp(-t*25)*3+np.sin(2*np.pi*80*t)*np.exp(-t*30)*.6
    if wet:x+=lpf(noise(.25),2500,1)*np.exp(-((t-.06)/.04)**2)*1.2
    return x
def vib(d=.9):t=t_(d);return np.sin(2*np.pi*150*t)*(np.sin(2*np.pi*14*t)>0)*.35*env(len(t),.01,.05)
def ding():t=t_(.5);return (np.sin(2*np.pi*1320*t)+.5*np.sin(2*np.pi*1980*t))*np.exp(-t*9)*.25
def tap():t=t_(.04);return noise(.04)*np.exp(-t*200)*.35
def rattle(d):x=np.zeros(int(d*SR));
def engine(d):t=t_(d);f=60+40*t/d;ph=2*np.pi*np.cumsum(f)/SR;return (np.sign(np.sin(ph))*.3+lpf(noise(d),300)*1.5)*env(len(t),.2,1.)*np.linspace(1,.25,len(t))*.7
# ---- ambience: wind under all night exterior/interior shots
NIGHT0=cut('rule');add(NIGHT0,wind(cut('jake')-NIGHT0),.12)
add(cut('flicker'),wind(cut('ask')-cut('flicker')),.07)
add(cut('rule'),whoosh(.9,600),.6)
add(cut('rule2')+.15,boom(2.2,48),.9);[add(cut('rule2')+i*.5,tick(),.6) for i in range(3)]
d3=(end('notfor')-cut('notfor'))/3
for k in range(3):add(cut('notfor')+k*d3+.05,whoosh(.3,2500),.4);add(cut('notfor')+k*d3+.45,thud(),.9)
add(cut('plaque')+.1,whoosh(.5,900),.4)
add(cut('hollis')+.2,creak(1.6,210,140),.8)
add(cut('slippers'),drone(end('slippers')-cut('slippers'),49),.6)
add(cut('car')+1.6,boom(1.6,60),.5)
add(cut('friday'),boom(2.4,44),1.);add(cut('friday'),static(.5),1.)
add(cut('wedding')+.2,engine(3.5),.7)
for k in range(3):add(cut('pizza')+k*(end('pizza')-cut('pizza'))/3,whoosh(.25,3000),.35)
fl=cut('flicker');d=end('flicker')-fl
for i in range(int(d*13)):
    tt=fl+i/13;import math
    if math.modf(math.sin(math.floor(tt*13)*127.1+311.7)*43758.5453)[0]%1<=.45 if False else False:pass
add(fl,ebuzz(d),.6);add(fl+.3,static(.25),1);add(fl+1.1,static(.2),1);add(fl,tick(),.6)
lo=cut('lightsout');dl=end('lightsout')-lo
for i in range(9):add(lo+.3+(dl-.6)*i/8,clunk(),.7*(.6+.4*i/8),pan=(-1)**i*.3)
wk=cut('walking')
for i in range(6):add(wk+.2+i*.42,stepx(),.5)
kn=cut('knock');[add(kn+t,knock(),1.3) for t in(3.25,3.85,4.45)];add(kn+3.2,drone(4,38),.7)
add(cut('exactly'),np.concatenate([heartbeat() for _ in range(5)]),.9)
add(cut('miles')+.2,whoosh(.4,2000),.3)
tx=cut('text');[add(tx+.4+i/14,tap(),.8) for i in range(14)];add(cut('reply')+.55,ding(),.9)
add(cut('peep'),creak(.6,300,260),.3)
add(cut('itsher'),drone(end('blink')-cut('itsher'),41),.7)
sm=cut('smile')+(end('smile')-cut('smile'))*.42;add(sm,stinger(2.0),.9)
add(cut('blink'),np.concatenate([heartbeat() for _ in range(3)]),1.2)
add(cut('lean'),drone(end('lean')-cut('lean'),36),.9)
m2=cut('mom2');add(m2,static(end('mom2')-m2),1.4);add(m2,boom(2,40),1.)
rg=cut('ring');[add(rg+i*1.1,vib(.8),1.) for i in range(2)]
add(cut('whisper'),drone(end('dad')-cut('whisper'),55),.35)
add(cut('stopped'),wind(end('stopped')-cut('stopped')),.18)
bd=cut('backdoor');add(bd+.2,creak(2.2,140,90),1.0);add(bd+2.3,click(),1.)
hd=cut('hide');dh=end('hide')-hd
for i in range(6):add(hd+i*.16,stepx(),.9)
add(hd+dh*.42,thud(),1.);add(hd+dh*.45,click(),1.2)
st=cut('steps');[add(st+.15+i*.4,stepx(True),.8) for i in range(6)]
add(cut('outside')+.3,stepx(True),.9);add(cut('outside')+.75,stepx(True),.9)
kb=cut('knob');dk=end('knob')-kb
for i in range(int(dk*.75*12)):add(kb+i/12,click(),.9)
add(kb+dk*.72,clunk(),1.)
add(cut('myvoice'),drone(end('letmein')-cut('myvoice'),33),.9)
bz=cut('buzz');[add(bz+i*1.0,vib(.6),1.) for i in range(2)]
ins=cut('inside');di=end('inside')-ins;add(ins+.1,ding(),.6);add(ins+di*.45,stinger(2.6),1.3);add(ins+di*.45,static(.35),1.5)
add(cut('ask'),drone(end('ask')-cut('ask'),36),.7)
pk=np.abs(out).max();out*=10**(-6/20)/pk
o=(np.clip(out,-1,1)*32767).astype('<i2')
w=wave.open(os.path.join(HERE,'sfx.wav'),'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes(o.tobytes());w.close()
print('sfx.wav',round(TOTAL,2),'s')
