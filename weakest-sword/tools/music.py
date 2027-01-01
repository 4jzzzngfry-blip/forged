"""Scores each cue with ACE-Step 1.5 turbo (MIT). python music.py model_dir out_dir [cue,cue] [seeds]"""
import sys,os,time,torch,soundfile as sf,numpy as np
from diffusers import AceStepPipeline
B='cinematic fantasy anime film score, instrumental, no vocals, high quality orchestral recording, '
Q={ # cue: (seconds, prompt, bpm, key)
'hook':(28,B+'dark epic trailer, deep sub bass hit, low male choir drone, war drums building, brass crescendo, ominous prophecy, huge climax',80,'D minor'),
'world':(64,B+'warm adventurous main theme, french horns, soaring strings, woodwinds, light percussion, wonder, fairytale kingdom, uplifting',104,'D major'),
'dream':(64,B+'gentle hopeful morning, solo flute and harp, pizzicato strings, acoustic guitar, builds to warm heartfelt strings, youthful dream',92,'D major'),
'ceremony':(64,B+'grand ceremonial processional, pipe organ, cathedral choir aahs, snare drum, majestic brass, magical bells, sparkling celesta, rising awe',88,'F major'),
'humiliation':(64,B+'tense quiet suspense, sparse low piano, held strings, then melancholic sad solo piano and cello, heartbreak, lonely',66,'D minor'),
'rival':(64,B+'menacing villain theme, driving low string ostinato, aggressive cello, timpani, brass stabs, cold electric tension, battle',128,'C minor'),
'lonely':(64,B+'very sad slow solo piano and cello, rainy night, intimate, sparse, long pauses, tender, tears',60,'D minor'),
'awakening':(64,B+'mysterious magical awakening, low choir drone, glassy bells, deep pulse, shimmering strings, ancient secret, wonder growing',70,'D minor'),
'identification':(64,B+'suspense ticking pulse, rising strings, ancient mystery, sudden epic choir, war drums and distorted brass, then eerie quiet',100,'D minor'),
'secret':(66,B+'playful pizzicato strings then explosive heroic orchestral theme, fast strings, triumphant brass, epic choir, drums, exhilarating power unlocked',140,'D major'),
'cliff':(30,B+'terrifying suspense, reversed choir, low brass unison, accelerating metallic percussion, rising horror tension, massive crescendo',90,'D minor')}
torch.set_num_threads(int(os.environ.get('TH','3'))); os.makedirs(sys.argv[2],exist_ok=True)
p=AceStepPipeline.from_pretrained(sys.argv[1],torch_dtype=torch.bfloat16); p.vae.to(torch.float32) if os.environ.get('VF32') else None
if hasattr(p.vae,'enable_tiling'): p.vae.enable_tiling()
for c in (sys.argv[3].split(',') if len(sys.argv)>3 and sys.argv[3] else Q):
    d,t,b,k=Q[c]
    for s in (sys.argv[4].split(',') if len(sys.argv)>4 else ['1']):
        f=f'{sys.argv[2]}/{c}_{s}.wav'
        if os.path.exists(f): continue
        t0=time.time(); a=p(prompt=t,lyrics='[Instrumental]',audio_duration=float(d),bpm=b,keyscale=k,timesignature='4',num_inference_steps=8,guidance_scale=1.0,generator=torch.Generator().manual_seed(int(s)*101)).audios[0]
        a=a.float().cpu().numpy(); a=a.T if a.shape[0]<8 else a; sf.write(f,a,48000); print(c,s,a.shape,f'peak {np.abs(a).max():.2f} rms {np.sqrt((a**2).mean()):.3f} {time.time()-t0:.0f}s',flush=True)
