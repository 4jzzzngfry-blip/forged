"""Pick the most in-character take per line, trim, level, and extract lip-sync.
python voice.py episode.json sv_model out_dir take_dir [take_dir ...]  -> out/vo/*.wav (48k), out/lips.json"""
import sys,json,os,numpy as np,librosa,soundfile as sf,torch
from transformers import AutoFeatureExtractor,WavLMForXVector
from scipy.signal import resample_poly
ep=json.load(open(sys.argv[1])); out=sys.argv[3]; D=sys.argv[4:]; os.makedirs(out+'/vo',exist_ok=True); torch.set_num_threads(4)
fe=AutoFeatureExtractor.from_pretrained(sys.argv[2]); m=WavLMForXVector.from_pretrained(sys.argv[2]).eval()
def trim(y,sr):
    e=librosa.feature.rms(y=y,frame_length=1024,hop_length=256)[0]; k=np.where(e>e.max()*.03)[0]; return y[max(0,k[0]*256-int(.04*sr)):min(len(y),k[-1]*256+int(.16*sr))]
def emb(y,sr):
    z=librosa.resample(y,orig_sr=sr,target_sr=16000); z=np.tile(z,int(np.ceil(32000/len(z)))) if len(z)<32000 else z
    with torch.no_grad(): v=m(**fe(z,sampling_rate=16000,return_tensors='pt')).embeddings[0].numpy()
    return v/np.linalg.norm(v)
def f0(y,sr):
    z=librosa.resample(y,orig_sr=sr,target_sr=16000); f=librosa.yin(z,fmin=55,fmax=520,sr=16000); e=librosa.feature.rms(y=z)[0]; n=min(len(f),len(e)); return float(np.median(f[:n][e[:n]>e.max()*.3]))
ONLY=os.environ.get('ONLY'); PK=dict(x.split('=') for x in ONLY.split(',')) if ONLY else {}  # ONLY=s06e_1=0 : redo single lines with a fixed take
T={}
if ONLY: ep['lines']=[l for l in ep['lines'] if l['id'] in PK]
for l in ep['lines']:
    c=[]
    for d in D:
        p=f"{d}/{l['id']}.wav"
        if os.path.exists(p): y,sr=sf.read(p,dtype='float32'); y=trim(y,sr); c.append((y,sr,emb(y,sr),np.log2(f0(y,sr)),len(y)/sr))
    T[l['id']]=c
lips=json.load(open(out+'/lips.json')) if ONLY else {}
for ch in dict.fromkeys(l['c'] for l in ep['lines']):
    L=[l for l in ep['lines'] if l['c']==ch]; A=[x for l in L for x in T[l['id']]]; w=np.array([x[4] for x in A]); E=np.stack([x[2] for x in A])
    cen=(E*w[:,None]).sum(0); cen/=np.linalg.norm(cen)
    for _ in range(4): s=E@cen; k=np.exp(s*12)*w; cen=(E*k[:,None]).sum(0); cen/=np.linalg.norm(cen)
    p0=np.median([x[3] for x in A])
    for l in L:
        c=T[l['id']]; md=np.median([x[4] for x in c]); sc=[float(x[2]@cen)-.22*max(0,abs(x[3]-p0)-.25)-.3*max(0,x[4]/md-1.25) for x in c]; i=int(PK.get(l['id'],np.argmax(sc))); y,sr,_,p,_=c[i]
        # pull outliers gently towards the character's register
        sh=np.clip((p0-p),-1,1); sh=0 if abs(sh)<.35 else min(1.5,(abs(sh)-.35)*12*.5)*np.sign(sh)
        if abs(sh)>.4: y=librosa.effects.pitch_shift(y,sr=sr,n_steps=float(sh))
        y=resample_poly(y,2,1) if sr==24000 else librosa.resample(y,orig_sr=sr,target_sr=48000); y=y/np.sqrt(np.mean(y[np.abs(y)>.02]**2))*.11; y=np.tanh(y*1.15)/1.15
        sf.write(f"{out}/vo/{l['id']}.wav",y.astype('float32'),48000)
        hop=2000; n=len(y)//hop+1; v=[]; mx=np.percentile(np.abs(y),99)
        for q in range(n):
            a=y[q*hop:q*hop+hop*2]; 
            if len(a)<400: v.append([0,.5]); continue
            r=min(1,np.sqrt(np.mean(a*a))/(mx*.42)); S=np.abs(np.fft.rfft(a*np.hanning(len(a)))); F=np.fft.rfftfreq(len(a),1/48000); lo=S[(F>250)&(F<1000)].sum(); hi=S[(F>1600)&(F<3200)].sum()+1e-9
            v.append([round(float(max(0,r-.12)*1.1),2),round(float(np.clip(.5+.35*np.log10(hi/lo+1e-9)+.35,0,1)),2)])
        lips[l['id']]=dict(d=round(len(y)/48000,3),v=v); print(l['id'],ch,f"take{i} sim={c[i][2]@cen:.2f} f0={2**p:.0f} shift={sh:.1f} {len(y)/48000:.1f}s")
json.dump(lips,open(out+'/lips.json','w'))
