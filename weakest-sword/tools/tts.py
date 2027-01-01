"""Voices every line with Qwen3-TTS VoiceDesign (Apache 2.0).
python tts.py episode.json model_dir out_dir [CHARS comma list] [ids comma list] [seed]"""
import sys,json,types,time,os
class _S(types.ModuleType):
    def __getattr__(s,n):
        if n.startswith('__'): raise AttributeError(n)
        return object
sys.modules['sox']=_S('sox')
import torch,soundfile as sf,numpy as np
from qwen_tts import Qwen3TTSModel
ep=json.load(open(sys.argv[1])); out=sys.argv[3]; os.makedirs(out,exist_ok=True)
ch=sys.argv[4].split(',') if len(sys.argv)>4 and sys.argv[4] else None
ids=sys.argv[5].split(',') if len(sys.argv)>5 and sys.argv[5] else None
seed=int(sys.argv[6]) if len(sys.argv)>6 else 7
torch.set_num_threads(int(os.environ.get('TH','4')))
L=[l for l in ep['lines'] if (not ch or l['c'] in ch) and (not ids or l['id'] in ids)]
L=[l for l in L if ids or not os.path.exists(f"{out}/{l['id']}.wav")]
m=Qwen3TTSModel.from_pretrained(sys.argv[2],dtype=torch.bfloat16,attn_implementation='sdpa',device_map='cpu')
for c in dict.fromkeys(l['c'] for l in L):
    g=[l for l in L if l['c']==c]
    for k in range(0,len(g),6):
        b=g[k:k+6]; t=time.time(); torch.manual_seed(seed); np.random.seed(seed)
        w,sr=m.generate_voice_design(text=[x['t'].replace('’',"'") for x in b],language=['English']*len(b),
            instruct=[ep['voices'][c]+' Delivery: '+x['d']+'.' for x in b],temperature=.75,top_p=.9,max_new_tokens=220)
        for x,y in zip(b,w): sf.write(f"{out}/{x['id']}.wav",y,sr)
        d=sum(len(y) for y in w)/sr; print(c,len(b),f'audio {d:.1f}s took {time.time()-t:.0f}s',flush=True)
