#!/usr/bin/env python3
"""SFX for the Mars what-if reel (numpy, no music). Whoosh on every cut + per-shot cues from ../timing.json."""
import json,os,wave,math
import numpy as np
SR=48000;HERE=os.path.dirname(os.path.abspath(__file__));R=np.random.default_rng(21)
T=json.load(open(os.path.join(HERE,'..','timing.json')));TOTAL=T['total'];N=int(TOTAL*SR)
L=T['lines'];ORD=[l['shot'] for l in L]
def cut(n):i=ORD.index(n);return 0 if i==0 else L[i]['start']-.08
def end(n):i=ORD.index(n);return L[i+1]['start']-.08 if i+1<len(L) else TOTAL
out=np.zeros((N,2));t_=lambda d:np.arange(int(d*SR))/SR;noise=lambda d:R.standard_normal(int(d*SR))
def lp(x,c):
    a=np.exp(-2*np.pi*c/SR);y=np.empty_like(x);p=0.
    for i in range(len(x)):p=(1-a)*x[i]+a*p;y[i]=p
    return y
def lpf(x,c,k=2):
    for _ in range(k):x=lp(x,c)
    return x
def env(n,a=.005,r=.1):
    e=np.ones(n);na=max(1,int(a*SR));nr=max(1,min(n-na,int(r*SR)));e[:na]=np.linspace(0,1,na);e[-nr:]*=np.linspace(1,0,nr)**2;return e
def add(t,x,g=1.,pan=0.):
    i=int(t*SR);x=x[:max(0,N-i)]
    if i<0 or len(x)==0:return
    out[i:i+len(x),0]+=x*g*(1-max(0,pan));out[i:i+len(x),1]+=x*g*(1+min(0,pan))
def whoosh(d=.35,c=2200):t=t_(d);return lpf(noise(d),c)*np.sin(np.pi*t/d)**2*1.6
def boom(d=1.4,f0=55):t=t_(d);return np.sin(2*np.pi*f0*t*np.exp(-t*.6))*np.exp(-t*2.4)+lpf(noise(d),300)*np.exp(-t*6)*3
def ding(f=1320):t=t_(.6);return (np.sin(2*np.pi*f*t)+.5*np.sin(2*np.pi*f*1.5*t))*np.exp(-t*8)*.3
def pop():t=t_(.12);return np.sin(2*np.pi*(900-3000*t)*t)*np.exp(-t*40)*.5
def thud():t=t_(.4);return np.sin(2*np.pi*70*t)*np.exp(-t*18)+lpf(noise(.4),500)*np.exp(-t*30)*4
def rumble(d):return lpf(noise(d),160,3)*6*env(int(d*SR),.3,.8)
def beep(f=2000,d=.12):t=t_(d);return np.sign(np.sin(2*np.pi*f*t))*.15*env(len(t),.005,.02)
def scratch():t=t_(.5);f=900*np.exp(-t*4)+200;ph=2*np.pi*np.cumsum(f)/SR;return (np.sign(np.sin(ph))*.3+lpf(noise(.5),3000)*.8)*env(len(t),.01,.15)
def cricket():x=np.zeros(int(1.4*SR));
def chirp():t=t_(.05);return np.sin(2*np.pi*4200*t)*np.sin(np.pi*t/.05)*.25
def heartbeat():t=t_(.6);b=np.sin(2*np.pi*48*t)*np.exp(-t*14);x=b.copy();s=int(.2*SR);x[s:]+=b[:len(x)-s]*.75;return lpf(x,200,1)*1.8
def zap():t=t_(.25);return lpf(noise(.25),6000,1)*np.exp(-t*14)*.6*np.sign(np.sin(2*np.pi*60*t))
def chomp():t=t_(.18);return lpf(noise(.18),1500)*np.exp(-t*25)*3
def sparkle():return sum(np.pad(ding(f)*.5,(int(i*.06*SR),int(.4*SR)))[:int(.9*SR)] for i,f in enumerate([1760,2093,2637,3136]))
def alarm(d):t=t_(d);return np.sign(np.sin(2*np.pi*(700+200*np.sign(np.sin(2*np.pi*2*t)))*t))*.12*env(len(t),.01,.1)
def mixs(a,b):n=max(len(a),len(b));return np.pad(a,(0,n-len(a)))+np.pad(b,(0,n-len(b)))
def stamp():return mixs(thud()*1.2,pop())
def riser(d):t=t_(d);f=200+800*(t/d)**2;ph=2*np.pi*np.cumsum(f)/SR;return (np.sin(ph)*.25+lpf(noise(d),1000+3000*t[-1])*.3)*(t/d)**2
def wind(d):x=lpf(noise(d),350,2);m=.6+.4*np.sin(2*np.pi*.13*t_(d));return x*m*3*env(len(x),1.,1.)
def blip(n=6):return np.concatenate([beep(1600+200*(i%3),.06)for i in range(n)])
def tick(n):return np.concatenate([np.pad(beep(2500,.03),(0,int(.07*SR))) for _ in range(n)])
# whoosh on every cut
for i,l in enumerate(L[1:],1):add(l['start']-.12,whoosh(.32,1800+(i%3)*600),.5,pan=(-1)**i*.35)
add(0,wind(cut('window')),.12);add(cut('landing'),wind(cut('thermo')-cut('landing')),.12)
add(cut('cold')+1.25,stamp(),.9)
add(cut('title'),sparkle(),.7)
add(cut('window')+1.55,ding(),.8)
add(cut('tower'),tick(14),.7)
add(cut('liftoff'),rumble(end('liftoff')-cut('liftoff')+.8),1.2);add(cut('liftoff')+.3,boom(2,40),1.)
add(cut('capsule'),tick(10),.5);add(cut('capsule')+(end('capsule')-cut('capsule'))*.5+.05,pop(),1.)
add(cut('bunk')+.1,pop(),.8)
for i in range(6):add(cut('tiktok')+i*.35,blip(3),.35,pan=.4)
for i in range(5):add(cut('tier')+.3+i*.18,pop(),.7)
add(cut('landing'),rumble(end('landing')-cut('landing')),1.);add(end('landing')-.25,thud(),1.)
add(cut('pop2')+.1,ding(990),.7)
add(cut('selfie')+.95,lpf(noise(.12),5000,1)*np.exp(-t_(.12)*30)*1.5,1.)
dk=cut('dunk');d=end('dunk')-dk;add(dk+.05,whoosh(.5,1200),.8);add(dk+d*.5,thud(),1.3);add(dk+d*.5,boom(.8,90),.6)
add(cut('cold2'),lpf(noise(1.5),5000,1)*.15*env(int(1.5*SR),.2,.6),1.)
for i in range(3):add(cut('thermo')+.3+i*.25,beep(1800,.08),.8)
add(cut('sol')+1.1,pop(),.9)
for i in range(4):add(cut('fivemore')+i*.6,beep(2600,.1),.9);add(cut('fivemore')+i*.6+.15,beep(2600,.1),.9)
hs=cut('house');d=end('house')-hs
for i in range(5):add(hs+.1+i*d*.5/5,mixs(thud()*.5,pop()*.5),.7)
add(hs+d*.5+.1,scratch(),.6)
add(cut('potato'),sparkle(),.6);add(cut('potato')+(end('potato')-cut('potato'))*.55,pop(),.9)
add(cut('storm'),rumble(end('storm')-cut('storm')),1.3);add(cut('storm'),wind(end('inside')-cut('storm')),.5)
add(cut('inside')+.05,beep(400,.4),.6)
add(cut('says'),riser(end('says')-cut('says')),.5)
add(cut('us'),sparkle(),.6)
add(cut('heart'),np.concatenate([heartbeat() for _ in range(4)])[:int(2.4*SR)],1.3)
w=cut('whatabout');add(w+(end('whatabout')-w)*.6,scratch(),1.)
for i in range(3):add(cut('clears')+i*.5,blip(4),.6)
add(cut('delay'),tick(12),.5)
add(cut('real'),alarm(end('populate')-cut('real')),.6)
add(cut('need')+.1,stamp(),1.)
add(cut('populate')+.2,stamp(),1.2);add(cut('populate')+.2,boom(1.6,45),1.)
lk=cut('look')
for i in range(4):add(lk+.8+i*.3,chirp(),.9);add(lk+.85+i*.3,chirp(),.9)
add(cut('brother')+.9,stamp(),1.)
for i in range(6):add(cut('robots')+i*.35,zap(),.6)
add(cut('pop3'),ding(990),.6);add(cut('pop3')+.4,sparkle(),.6)
add(cut('rizz')+.2,riser(1.0),.5)
add(cut('clone'),riser(1.2),.6);add(cut('clone')+(end('clone')-cut('clone'))*.5,boom(1,70),1.)
add(cut('taller')+.3,pop(),.9)
add(cut('dating'),sparkle(),.5)
for i in range(3):add(cut('gerald')+i*.5,chomp(),1.)
lg=cut('logical')
for i in range(int((end('logical')-lg)*7)):add(lg+i/7,pop(),.6)
p1=cut('pop110');d=end('pop110')-p1
for i in range(int(d*14)):add(p1+i/14,pop(),.35*(1+i/(d*14)))
add(p1+d*.82,boom(1.2,60),1.);add(p1+d*.82,sparkle(),.8)
add(cut('saved'),sparkle(),.6)
add(cut('vote')+1.2,stamp(),1.)
add(cut('robot')+.2,scratch(),.6)
add(cut('ask')+.1,ding(880),.6)
pk=np.abs(out).max();out*=10**(-6/20)/pk
o=(np.clip(out,-1,1)*32767).astype('<i2')
w=wave.open(os.path.join(HERE,'sfx.wav'),'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes(o.tobytes());w.close()
print('sfx.wav',round(TOTAL,2))
