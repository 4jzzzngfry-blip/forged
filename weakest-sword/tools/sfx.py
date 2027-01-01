"""Procedural sound effects: every sound is synthesised here, no samples. sfx(name, seconds_left, rng) -> stereo float32 @48k"""
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
SR=48000
n_=lambda d:max(8,int(d*SR)); T=lambda d:np.arange(n_(d))/SR
def bp(x,lo=None,hi=None,o=2):
    if lo and hi: return sosfilt(butter(o,[lo,min(hi,SR*.49)],'band',fs=SR,output='sos'),x)
    return sosfilt(butter(o,lo or hi,'high' if lo else 'low',fs=SR,output='sos'),x)
def env(t,a,d): return np.clip(t/a,0,1)*np.exp(-np.maximum(0,t-a)/d)
def fade(x,a=.05,b=.3):
    x=x.copy(); i,j=min(len(x)//2,int(a*SR)),min(len(x)//2,int(b*SR)); x[:i]*=np.linspace(0,1,i); x[-j:]*=np.linspace(1,0,j); return x
def swp(f0,f1,t,k=1): u=(t/t[-1])**k; f=f0*(f1/f0)**u; return np.sin(2*np.pi*np.cumsum(f)/SR)
def metal(t,f,parts,dec): return sum(a*np.sin(2*np.pi*f*r*t+i)*np.exp(-t/(dec*q)) for i,(r,a,q) in enumerate(parts))
BL=[(1,1,1),(2.01,.6,.7),(2.76,.5,.55),(4.1,.35,.35),(5.43,.3,.25),(7.9,.2,.15),(10.3,.12,.1)]
BE=[(.5,.5,1.3),(1,1,1),(1.19,.5,.8),(1.5,.35,.6),(2,.6,.6),(2.66,.3,.4),(3.01,.25,.3),(4.2,.15,.2)]
def hall(x,d=2.2,g=.35,r=None,lp=5000):
    r=r or np.random.default_rng(5); t=T(d); ir=bp(r.standard_normal(len(t))*np.exp(-t*6.9/d),hi=lp); ir/=np.sqrt((ir**2).sum()); y=np.zeros(len(x)+len(ir)-1); y[:len(x)]+=x; return y+g*fftconvolve(x,ir)
def grains(d,rate,f,r,g=1):
    y=np.zeros(n_(d)+SR//2)
    for a in np.cumsum(r.exponential(1/rate,int(d*rate*1.5)+2)):
        if a<d: s=f(); i=int(a*SR); s=s[:len(y)-i]; y[i:i+len(s)]+=s*(.4+.6*r.random())*g
    return y[:n_(d)]
def voices(d,n,f0,r,form=((700,110),(1150,140),(2600,300)),trem=0,ha=None):
    """crude crowd voice: pulse trains through formants"""
    t=T(d); y=np.zeros(len(t))
    for i in range(n):
        f=f0*2**r.uniform(-.55,.75)*(1+.03*np.sin(2*np.pi*r.uniform(.5,5)*t+r.random()*6)); p=np.cumsum(f)/SR+r.random(); s=(p%1)*2-1; s+=.15*r.standard_normal(len(t))
        if ha: rt=r.uniform(4.2,6); q=(t*rt+r.random())%1; s*=np.exp(-q*4.5)*(q>.02)*np.clip(1.15-t/d*.3,0,1)
        k=2**r.uniform(-.15,.2); y+=sum(bp(s,c*k-b,c*k+b,1)*w for (c,b),w in zip(form,(1,.7,.25)))
    return y/np.sqrt(n)
def make(nm,d,r):
    N=lambda q:r.standard_normal(n_(q)); w=lambda t:r.standard_normal(len(t))
    if nm=='whoosh': t=T(.9); return bp(w(t),300,2600)*np.sin(np.pi*t/.9)**3*.7+bp(w(t),90,400)*np.sin(np.pi*t/.9)**2*.6
    if nm=='swish': t=T(.32); return bp(w(t),900,6000)*np.sin(np.pi*t/.32)**3*.5
    if nm=='impact': t=T(2.5); return hall(np.tanh(2.2*swp(130,32,t,.3)*np.exp(-t/.5))*.9+bp(w(t),hi=900)*np.exp(-t/.12)*.9+bp(w(t),2000,7000)*np.exp(-t/.04)*.3,2.5,.3,r,2500)
    if nm=='clang': t=T(2.6); return hall(metal(t,620*r.uniform(.94,1.08),BL,.9)*.32+bp(w(t),3000)*np.exp(-t/.02)*.4,2,.3,r)
    if nm=='tink': t=T(1.8); return hall(metal(t,1980,BL,.45)*.26,2.4,.4,r,9000)
    if nm=='thunder': t=T(5); c=bp(w(t),400,5000)*np.exp(-t/.14)*.8; b=bp(w(t),25,150)*env(t,.06,1.5)*(1+.6*np.sin(t*9+np.sin(t*5)*2))*2.2; return hall(np.tanh(c+b),3,.3,r,1500)
    if nm=='wind': t=T(d); m=.55+.45*np.sin(t*.7+r.random()*6)*np.sin(t*.31+1); return fade(bp(w(t),150,700)*m*.35+bp(w(t),700,1600,1)*m**2*.08,.6,.6)
    if nm=='hum': t=T(d); return fade(sum(a*np.sin(2*np.pi*f*t+2*np.sin(t*.8+i)) for i,(f,a) in enumerate([(73.4,.3),(110,.2),(146.8,.14),(220.6,.07),(293,.04)]))*(.8+.2*np.sin(t*2.1))*.55,.8,.6)
    if nm=='drone': t=T(d); return fade(np.tanh(sum(np.sin(2*np.pi*f*t+np.sin(t*.5)) for f in (36.7,55.2,73.6,77.8))*.5)*.4+bp(w(t),60,260)*.2,.8,.8)
    if nm=='riser': q=min(d,2.6); t=T(q); u=t/q; return fade((swp(110,880,t,1.6)*.16+swp(165,1320,t,1.6)*.12+bp(w(t),1200,7000)*.3)*u**2.2,.05,.04)
    if nm=='chains': return hall(grains(min(d,1.7),26,lambda:metal(T(.25),r.uniform(1400,3200),BL[:5],.05)*.22+bp(N(.25),2500)*np.exp(-T(.25)/.012)*.3,r),1.5,.25,r)
    if nm=='boom': t=T(4); return hall(np.tanh(2.6*swp(95,24,t,.35)*np.exp(-t/1.1))*.95+bp(w(t),hi=220)*np.exp(-t/.5)*.8,3,.35,r,900)
    if nm=='birds':
        def b(): q=r.uniform(.05,.14); t=T(q); f=r.uniform(2600,4800); return np.sin(2*np.pi*np.cumsum(f*(1+.18*np.sin(t*r.uniform(40,120))))/SR)*np.sin(np.pi*t/q)**2*.09
        return fade(grains(min(d,6),4,b,r),.3,.6)
    if nm=='bell': t=T(5.5); return hall(metal(t,261.6,BE,2.0)*.28+bp(w(t),1500,5000)*np.exp(-t/.015)*.2,3,.35,r)
    if nm=='ding': t=T(1.4); return hall((np.sin(2*np.pi*1318*t)*np.exp(-t/.3)+.8*np.sin(2*np.pi*1976*t)*np.exp(-np.maximum(0,t-.09)/.35)*(t>.09))*.16,1.6,.35,r,9000)
    if nm=='shimmer': return hall(grains(1.5,24,lambda:np.sin(2*np.pi*r.choice([1174.7,1480,1760,2349,2960,3520])*T(.7))*np.exp(-T(.7)/.18)*.09,r),2.8,.6,r,10000)
    if nm=='sheath': t=T(.75); return hall(bp(w(t),2500,9000)*env(t,.12,.2)*.4+metal(t,2400,BL,.25)*np.clip(t/.2,0,1)*.12,1.2,.25,r,9000)
    if nm=='chop': t=T(.22); return np.tanh(3*swp(260,90,t,.4)*np.exp(-t/.035))*.6+bp(w(t),1500)*np.exp(-t/.008)*.35
    if nm=='pop': t=T(.12); return swp(380,1100,t)*np.exp(-t/.03)*.4
    if nm=='ice': t=T(1.3); return hall(grains(1.1,60,lambda:metal(T(.3),r.uniform(2600,6200),BL[:4],.06)*.14+bp(N(.3),4000)*np.exp(-T(.3)/.01)*.25,r)+bp(w(T(1.1)),3000,9000)*env(T(1.1),.3,.3)*.1,2,.4,r,11000)
    if nm=='fire': q=min(d,4); t=T(q); return fade(bp(w(t),60,900)*(.5+.3*np.sin(t*7+np.sin(t*13)))*env(t,.15,2)*.9+grains(q,22,lambda:bp(N(.04),1500,7000)*np.exp(-T(.04)/.006)*.5,r),.02,.5)
    if nm=='rumble': t=T(min(d,3.5)); return fade(np.tanh(bp(w(t),22,95)*5)*.5*np.sin(np.pi*t/t[-1]),.1,.5)
    if nm in('crowd','hallcrowd'): q=d; y=voices(q,16,150,r,trem=1); t=T(q); m=.7+.3*np.sin(t*1.7)*np.sin(t*2.9); return fade(bp(y,200,1800)*m*.32,.5,.7) if nm=='crowd' else hall(fade(bp(y,200,1400)*m*.2,.5,.7),2.5,.7,r,2500)
    if nm=='coin': t=T(.9); return metal(t,3100,BL[:4],.18)*.22+np.roll(metal(t,3900,BL[:4],.14)*.2,int(.09*SR))*(t>.09)
    if nm=='door': t=T(.6); return hall(np.tanh(4*swp(120,50,t,.4)*np.exp(-t/.07))*.7+bp(w(t),300,1800)*np.exp(-t/.03)*.6,1,.2,r,1800)
    if nm=='snap': t=T(.35); return bp(w(t),900,8000)*np.exp(-t/.012)*1.1+swp(500,160,t,.4)*np.exp(-t/.03)*.5
    if nm=='splash': t=T(.8); return bp(w(t),500,5000)*env(t,.02,.12)*.55+grains(.7,24,lambda:swp(r.uniform(500,1100),r.uniform(1300,2400),T(.05))*np.sin(np.pi*T(.05)/.05)*.2,r)[:len(t)].copy().__add__(0) if 0 else (lambda a,b:a[:min(len(a),len(b))]+b[:min(len(a),len(b))])(bp(w(t),500,5000)*env(t,.02,.12)*.55,grains(.8,24,lambda:swp(r.uniform(500,1100),r.uniform(1300,2400),T(.05))*np.sin(np.pi*T(.05)/.05)*.2,r))
    if nm=='catch': t=T(.16); return bp(w(t),200,2200)*np.exp(-t/.022)*.8
    if nm in('steps','steps_slow'):
        run=nm=='steps'; y=np.zeros(n_(min(d,8))+SR); a=0.05; 
        while a<min(d,8)-.2: t=T(.18); s=swp(150,60,t,.4)*np.exp(-t/.03)*.5+bp(w(t),700,3200)*np.exp(-t/.014)*.25; i=int(a*SR); y[i:i+len(s)]+=s*r.uniform(.75,1); a+=.23 if run else .55
        return hall(y,1.6,0 if run and d<0 else .3,r,2500)
    if nm=='wings': return fade(grains(min(d,2),22,lambda:bp(N(.06),500,3000)*np.sin(np.pi*T(.06)/.06)*.3,r),.05,.9)
    if nm=='staff': t=T(1.2); return hall(np.tanh(3*swp(170,70,t,.3)*np.exp(-t/.06))*.7+bp(w(t),1200,5000)*np.exp(-t/.012)*.4,2.6,.5,r)
    if nm=='bubble': return hall(grains(1.1,13,lambda:swp(r.uniform(250,600),r.uniform(700,1500),T(.07))*np.sin(np.pi*T(.07)/.07)*.3,r),1,.25,r)
    if nm=='screen': t=T(.9); return hall(swp(400,1800,t,.5)*np.exp(-t/.09)*.18+sum(np.sin(2*np.pi*f*t)*np.exp(-np.maximum(0,t-.1*i)/.16)*(t>.1*i)*.11 for i,f in enumerate((880,1318,1760))),1.4,.3,r,9000)
    if nm=='beep': t=T(.16); return np.sign(np.sin(2*np.pi*740*t))*.06*np.exp(-t/.07)+np.sin(2*np.pi*740*t)*np.exp(-t/.08)*.16
    if nm=='laugh': return hall(fade(voices(min(d,4),26,210,r,ha=1)*.55,.15,.9),2.4,.45,r,3500)
    if nm=='laugh_s': return hall(fade(voices(1.5,8,230,r,ha=1)*.45,.05,.5),2.2,.4,r,3500)
    if nm=='ooh': t=T(1.7); return hall(fade(voices(1.7,22,190,r,((380,80),(820,110),(2400,200)))*.42*np.sin(np.pi*t/1.7)**.8,.25,.6),2.6,.5,r,3000)
    if nm in('gasp','gaspk'): t=T(.5); k=1 if nm=='gasp' else .5; y=bp(w(t),900,3600)*np.clip(t/.3,0,1)**1.5*(t<.38)*.45*k; return hall(fade(y,.02,.1),2 if k==1 else .6,.5 if k==1 else .1,r,4000)
    if nm=='roar': t=T(2.4); f=95*(1+.35*np.sin(np.pi*t/2.4))*(1+.04*np.sin(t*60)); s=np.sign(np.sin(2*np.pi*np.cumsum(f)/SR))*.5+w(t)*.7; return hall(np.tanh((bp(s,90,500)*1.4+bp(s,600,1700)*.8)*env(t,.18,1.0)*2)*.75,2.5,.4,r,2500)
    if nm=='choirhit': t=T(3.2); y=sum(voices(3.2,5,f,np.random.default_rng(i+3)) if 0 else sum(bp(((np.cumsum(f*(1+.006*np.sin(2*np.pi*(5+.2*j)*t+j)))/SR+j*.31)%1)*2-1,c-120,c+120,1)*g for c,g in((600,1),(1050,.6),(2700,.2))) for i,f in enumerate((146.8,220,293.7,349.2,440)) for j in range(3)); return hall(y*.11*env(t,.06,1.3),3.2,.6,r,5000)
    if nm=='cheer': q=min(d,4.5); t=T(q); return hall(fade(voices(q,26,260,r)*.34+grains(q,90,lambda:bp(N(.03),900,3500)*np.exp(-T(.03)/.005)*.35,r),.2,1.4),2.4,.45,r,4000)
    if nm=='heart': t=T(1); return sum(np.tanh(2*swp(75,38,t[:n_(.3)],.5)*np.exp(-t[:n_(.3)]/.07))*g if 0 else np.pad(np.tanh(2*swp(75,38,T(.3),.5)*np.exp(-T(.3)/.07))*g,(int(o*SR),len(t)-n_(.3)-int(o*SR))) for o,g in((0,.8),(.27,.6)))
    if nm=='powerdown': t=T(2); return hall((swp(420,38,t,.6)*.35+swp(210,20,t,.6)*.35)*np.exp(-t/.8)+bp(w(t),100,900)*np.exp(-t/.3)*.25,2.5,.35,r,2500)
    if nm=='clatter': y=np.zeros(n_(1.9)); 
    if nm=='clatter':
        a,g=0,.5
        for k in range(9): s=metal(T(.4),r.uniform(700,1300),BL,.09)*g+bp(N(.4),800,5000)*np.exp(-T(.4)/.01)*g*.8; i=int(a*SR); s=s[:len(y)-i]; y[i:i+len(s)]+=s; a+=.33*.74**k+.02; g*=.8
        return hall(y,1.8,.3,r)
    if nm=='rattle': q=min(d,1.1); return fade(grains(q,32,lambda:metal(T(.1),r.uniform(1500,2600),BL[:5],.03)*.25+bp(N(.1),2000)*np.exp(-T(.1)/.006)*.2,r),.02,.15)
    if nm=='electric': q=min(d,2.2); t=T(q); g=np.repeat(r.random(int(q*40)+2)>.45,SR//40)[:len(t)]; s=np.sign(np.sin(2*np.pi*100*t+3*np.sin(t*400)))*.2+w(t)*.5; return fade(bp(s*g,900,7000)*.28,.02,.5)
    if nm=='scrape': t=T(1); return bp(w(t),2200,7000)*np.sin(np.pi*t)**2*(.7+.3*np.sin(t*90))*.3+metal(t,1700,BL[:4],.3)*.05
    if nm=='rain': t=T(d); return fade(bp(w(t),700,8000,1)*.075+bp(w(t),120,500)*.05+grains(d,45,lambda:bp(N(.02),1500,6000)*np.exp(-T(.02)/.003)*.18,r),.3,.3)
    if nm=='match': t=T(.9); return bp(w(t),2000,9000)*env(t,.05,.12)*.5+bp(w(t),200,1200)*env(t,.2,.3)*.25
    if nm=='cloth': t=T(.5); return bp(w(t),700,3500)*np.sin(np.pi*t/.5)**2*.25
    if nm=='whisper': q=min(d,2.6); t=T(q); g=np.abs(np.sin(t*9+np.sin(t*4)*2)); y=bp(w(t),1200,2400)*g+bp(w(t),3800,6500)*(1-g); return hall(fade(y*.13,.4,.8),3,.9,r,7000)
    if nm=='fallchair': t=T(.9); return hall(sum(np.pad(np.tanh(3*swp(170,60,T(.25),.4)*np.exp(-T(.25)/.05))*g+bp(N(.25),400,2600)*np.exp(-T(.25)/.02)*g,(int(o*SR),len(t)-n_(.25)-int(o*SR))) for o,g in((0,.7),(.14,.45),(.33,.55))),.9,.2,r,2500)
    if nm=='pan': t=T(1); return metal(t,440,BL,.35)*.35+bp(w(t),1500)*np.exp(-t/.01)*.3
    if nm=='spin': q=min(d,3.6); t=T(q); rate=10+38*(t/q)**2; p=np.cumsum(rate)/SR; return np.sin(2*np.pi*(700+900*t/q)*t)*np.exp(-(p%1)*9)*.13*(.5+.5*t/q)
    if nm=='glass': return hall(grains(.5,80,lambda:metal(T(.5),r.uniform(2400,7000),BL[:4],.1)*.14,r)+np.pad(bp(N(.1),3000)*np.exp(-T(.1)/.03)*.8,(0,n_(.5)-n_(.1))),2,.35,r,12000)
    if nm=='war':
        t=T(d); y=bp(voices(d,20,130,r),150,1500)*.3+bp(w(t),30,160)*.9*(.6+.4*np.sin(t*3)); c=grains(d,7,lambda:metal(T(.4),r.uniform(500,1500),BL,.1)*.2+bp(N(.4),1500)*np.exp(-T(.4)/.01)*.15,r); return hall(fade(np.tanh(y+c)*.6,.1,.1),2,.25,r)
    if nm=='swordstorm': t=T(d); u=t/d; return fade(grains(d,70,lambda:metal(T(.3),r.uniform(900,4200),BL[:5],.07)*.15,r)*(.3+.9*u)+bp(w(t),800,6000)*u**2*.4+np.tanh(bp(w(t),25,110)*5)*u*.5,.1,.03)
    raise KeyError(nm)
LEN=dict(impact=1.2)
def sfx(nm,left,seed):
    r=np.random.default_rng(seed); x=np.asarray(make(nm,max(.3,left),r)); pan=r.uniform(-.25,.25) if nm not in('impact','boom','heart','drone','hum') else 0
    if nm in('wind','rain','crowd','hallcrowd','laugh','cheer','war','fire','swordstorm','birds','ooh','ice','shimmer','chains'):
        y=np.asarray(make(nm,max(.3,left),np.random.default_rng(seed+999))); n=min(len(x),len(y)); return np.stack([x[:n]*.9+y[:n]*.25,y[:n]*.9+x[:n]*.25],1).astype('float32')
    return np.stack([x*(1-pan),x*(1+pan)],1).astype('float32')
