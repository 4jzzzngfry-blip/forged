"""Final mix. python mix.py build_dir music_dir crowd_dir out.wav  (voices + procedural SFX + scored cues -> stereo 48k)"""
import sys,os,json,re,zlib,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,fftconvolve,resample_poly
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from sfx import sfx,SR,hall
B,MU,CR,OUT=sys.argv[1:5]; tl=json.load(open(B+'/timeline.json')); FPS=tl['meta']['fps']; N=int(tl['frames']/FPS*SR); voi,fxb,mus=(np.zeros((N+SR*12,2),'float32') for _ in range(3))
def put(bus,x,t,g=1.):
    i=int(t*SR); x=x if x.ndim==2 else np.stack([x,x],1); a=max(0,-i); i=max(0,i); n=min(len(x)-a,len(bus)-i)
    if n>0: bus[i:i+n]+=x[a:a+n]*g
filt=lambda x,f,k: sosfilt(butter(2,f,k,fs=SR,output='sos'),x,axis=0)
# ---- voices
HALL={'S04','S05','S06'}; key=np.zeros(N+SR*12,'float32')
for s in tl['shots']:
    for l in s['lines']:
        y,_=sf.read(f"{B}/vo/{l['id']}.wav",dtype='float32'); t=s['f0']/FPS+l['t0']; c=l['c']; y=filt(y,70,'high'); i=int(t*SR); key[i:i+len(y)]=1
        if c=='VOICE':
            n=np.arange(len(y)); low=resample_poly(y,100,84)  # slower+lower copy, windowed back in time
            hop=2400; w=np.hanning(4800); z=np.zeros(len(y)+9600)
            for q in range(0,len(y),hop):
                p=int(q*1.0); a=np.interp(np.arange(4800)*.749+p,n,y,right=0); z[q:q+4800]+=a*w
            z=filt(z,900,'low')[:len(y)]; body=y*.95+z*.42; wet=hall(body,3.2 if s['scene'] in('S01','S11') or s['id']=='s08d' else 2.2,.22,np.random.default_rng(3),3200); wr=hall(body,2.6,.22,np.random.default_rng(4),3200); n2=min(len(wet),len(wr)); st=np.stack([wet[:n2],wr[:n2]],1); put(voi,st,t,1.0)
        else:
            d,g,lp=(1.9,.10,3500) if s['scene'] in HALL and not l['vo'] else (.35,.10,5000) if s['scene'] in('S07','S08','S09','S10') else (.25,.03,6000); a=hall(y,d,g,np.random.default_rng(1),lp); b=hall(y,d,g,np.random.default_rng(2),lp); put(voi,np.stack([a,b],1),t,.9 if l['vo'] else 1.)
# ---- effects, each normalised to its own target peak
LV=dict(impact=.8,boom=.8,thunder=.6,clang=.42,tink=.34,war=.34,roar=.5,wind=.10,rain=.14,hum=.10,drone=.22,crowd=.13,hallcrowd=.13,birds=.07,riser=.34,chains=.42,bell=.34,shimmer=.20,sheath=.3,chop=.36,pop=.18,ice=.34,fire=.36,rumble=.42,coin=.22,door=.42,swish=.22,snap=.6,splash=.45,catch=.4,steps=.26,steps_slow=.24,wings=.2,staff=.55,bubble=.26,screen=.24,ooh=.3,choirhit=.34,cheer=.36,heart=.5,powerdown=.5,clatter=.5,beep=.13,laugh=.42,laugh_s=.28,rattle=.34,electric=.2,gasp=.24,gaspk=.25,scrape=.16,match=.26,cloth=.12,whisper=.13,fallchair=.5,pan=.42,spin=.16,glass=.45,ding=.24,swordstorm=.5,whoosh=.36)
takes={k:[sf.read(f'{CR}/{f}',dtype='float32') for f in sorted(os.listdir(CR)) if f.startswith(k)] for k in('laugh','ooh','cheer')} if os.path.isdir(CR) else {}
def crowd(kind,n,left,r,far):
    """layer real voiced takes at varied pitch, place and distance -> a room full of students"""
    dur={'laugh':5.,'ooh':2.2,'cheer':4.}[kind]; L=int(min(left+.6,dur)*SR); y=np.zeros((L+SR,2),'float32')
    for i in range(n):
        x,sr=takes[kind][r.integers(len(takes[kind]))]; k=2**r.uniform(-.16,.2); x=np.interp(np.arange(0,len(x),k*sr/SR),np.arange(len(x)),x).astype('float32'); x/=np.abs(x).max()+1e-6; p=r.uniform(.12,.88); a=int(r.uniform(0,(.5 if kind!='laugh' else 1.6) if i>1 else .05)*SR); x=x[:len(y)-a]; g=r.uniform(.35,1)
        y[a:a+len(x),0]+=x*(1-p)*g; y[a:a+len(x),1]+=x*p*g
    y[:int(.03*SR)]*=np.linspace(0,1,int(.03*SR))[:,None]; f=int(.9*SR); y[-f:]*=np.linspace(1,0,f)[:,None]
    w=np.stack([hall(y[:,q],2.3,.5 if far else .3,np.random.default_rng(q+8),3000) for q in(0,1)],1); return w.astype('float32')
cnt=0
for s in tl['shots']:
    for nm,at,g in s['sfx']:
        sd=zlib.crc32(f"{s['id']}{nm}{at}".encode()); left=s['d']-at; t=s['f0']/FPS+at; base={'laugh':'laugh','laugh_s':'laugh','ooh':'ooh','cheer':'cheer'}.get(nm)
        x=crowd(base,{'laugh':26,'laugh_s':9,'ooh':16,'cheer':26}[nm],left,np.random.default_rng(sd),nm!='laugh') if base and takes.get(base) else sfx(nm,left+(.35 if nm in('rain','wind','hum','hallcrowd') else 0),sd)
        put(fxb,x/(np.abs(x).max()+1e-6)*LV[nm],t,g); cnt+=1
# ---- music
SC={}
for s in tl['shots']: SC.setdefault(s['scene'],[s['f0']/FPS,0]); SC[s['scene']][1]=(s['f0']+s['n'])/FPS
CUE=dict(S01='hook',S02='world',S03='dream',S04='ceremony',S05='humiliation',S06='rival',S07='lonely',S08='awakening',S09='identification',S10='secret',S11='cliff'); GA=dict(S01=1.15,S02=1.,S03=.95,S04=1.,S05=.8,S06=1.05,S07=.8,S08=.75,S09=.95,S10=1.1,S11=1.1)
def tighten(m):
    """splice out dead air inside a cue"""
    h=SR//4; e=np.array([np.sqrt((m[i:i+h]**2).mean()) for i in range(0,len(m)-h,h)]); q=e<np.median(e)*.06; out=[]; i=0; L=len(e); c=int(.6*SR)
    parts=[]; st=0
    while i<L:
        if q[i]:
            j=i
            while j<L and q[j]: j+=1
            if (j-i)*h>1.5*SR and j<L: parts.append(m[st*h:i*h+c]); st=max(0,j-1)
            i=j
        else: i+=1
    parts.append(m[st*h:]); r=parts[0]
    for x in parts[1:]: f=np.linspace(0,1,c)[:,None]; r=np.concatenate([r[:-c],r[-c:]*(1-f)+x[:c]*f,x[c:]])
    return r
pick=json.load(open(MU+'/pick.json')) if os.path.exists(MU+'/pick.json') else {}
for sc,(a,b) in SC.items():
    m,sr=sf.read(f"{MU}/{CUE[sc]}_{pick.get(CUE[sc],1)}.wav",dtype='float32'); m=m if m.ndim==2 else np.stack([m,m],1); m=tighten(m) if sc!='S01' else m; rms=np.sqrt((m[np.abs(m).max(1)>.01]**2).mean()); m=np.tanh(m/rms*.085*1.1)/1.1; L=int((b-a+1.2)*SR)
    while len(m)<L: k=int(3*SR); q=m.copy(); m=np.concatenate([m[:-k],m[-k:]*np.linspace(1,0,k)[:,None]+q[8*SR:8*SR+k]*np.linspace(0,1,k)[:,None],q[8*SR+k:]])
    m=m[:L].copy(); i,o=int((.02 if sc=='S01' else .8)*SR),int(1.2*SR); m[:i]*=np.linspace(0,1,i)[:,None]; m[-o:]*=np.linspace(1,0,o)[:,None]; put(mus,m,a-(0 if sc=='S01' else .0),GA[sc])
au=np.ones(N+SR*12,'float32'); ev=lambda i:next((s['f0']/FPS,s['ev'],s['d']) for s in tl['shots'] if s['id']==i)
def mute(a,b,lv,fi=.06,fo=1.2):
    t=np.arange(len(au))/SR; au[:]*=1-(1-lv)*np.clip((t-a)/fi+1,0,1)*np.clip((b+fo-t)/fo,0,1)
f,e,d=ev('s01d'); g,e2,_=ev('s01e'); mute(f+e['white'],g+e2['title']-.1,.05,.2,.3)
f,e,d=ev('s05b'); mute(f+e['dark'],f+d+1.,.06,.05,2.)
f,e,d=ev('s06d'); mute(f+e['clash'],f+d+.3,.05,.03,2.5)
f,e,d=ev('s08a'); mute(f+e['out'],f+e['glow'],.12,.1,1.5)
f,e,d=ev('s09d'); mute(f+d-.3,f+d+4,.04,.15,3)
f,e,d=ev('s10b'); mute(f+e['scr'],f+d-.3,.35,.3,.5)
f,e,d=ev('s11a'); mute(f+e['cold'],f+d,.25,.1,.5)
f,e,d=ev('s11d'); mute(f,f+30,0,.02,1)
# ---- duck music and effects under dialogue
k=int(.05*SR); c=np.cumsum(np.concatenate([[0],key])); w=int(.35*SR); idx=np.arange(len(key)); act=np.clip((c[np.minimum(idx+w//2,len(key))]-c[np.maximum(idx-w//2,0)])/w*1.6,0,1)
mus*=(au*(1-.58*act))[:,None]; fxb*=(1-.38*act)[:,None]; fxb[int(ev('s11d')[0]*SR)+int(3.*SR):]*=0
def measure():
    o=[]
    for s in tl['shots']:
        for l in s['lines']:
            i,j=int((s['f0']/FPS+l['t0'])*SR),int((s['f0']/FPS+l['t1'])*SR); o.append((float(20*np.log10(np.sqrt(((voi[i:j]*1.25)**2).mean())/np.sqrt(((fxb[i:j]*.85+mus[i:j])**2).mean()))),l['id'],i,j))
    return o
rid=np.ones(N+SR*12,'float32')  # ride the background down only where a line would be masked
for db,_,i,j in measure():
    if db<9:
        g=10**((db-9)/20); f=int(.18*SR); e=np.interp(np.arange(len(rid)),[i-f,i,j,j+2*f],[1,g,g,1]).astype('float32'); rid=np.minimum(rid,e)
fxb*=rid[:,None]; mus*=rid[:,None]; snr=[x[:2] for x in measure()]
snr.sort(); print('voice over background dB, lowest:',' '.join(f'{b} {a:.1f}' for a,b in snr[:14]),'median %.1f'%snr[len(snr)//2][0])
mix=(voi*1.25+fxb*.85+mus)[:N]; mix=np.tanh(mix*1.05)/1.05; f=int(.4*SR); mix[-f:]*=np.linspace(1,0,f)[:,None]
sf.write(OUT+'.pre.wav',mix,SR); rm=lambda x:20*np.log10(np.sqrt((x[:N]**2).mean())+1e-9); print('sfx placed',cnt,'| rms dB voice %.1f sfx %.1f music %.1f'%(rm(voi),rm(fxb),rm(mus)))
# two-pass loudness for YouTube (-14 LUFS)
p=subprocess.run(['ffmpeg','-hide_banner','-i',OUT+'.pre.wav','-af','loudnorm=I=-14:TP=-1.2:LRA=14:print_format=json','-f','null','-'],capture_output=True,text=True).stderr; j=json.loads(p[p.rindex('{'):p.rindex('}')+1])
subprocess.run(['ffmpeg','-v','error','-y','-i',OUT+'.pre.wav','-af',f"loudnorm=I=-14:TP=-1.2:LRA=14:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=false",'-ar','48000',OUT],check=True); print(j['input_i'],'->',-14)
