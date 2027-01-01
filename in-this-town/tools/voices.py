"""Synthesises every line with Kokoro-82M (Apache-2.0) and writes the exact shot/line timing to timing.json.
usage: python voices.py <kokoro dir> <work dir>"""
import sys, json, subprocess, os, numpy as np, soundfile as sf
from scipy.signal import resample_poly
from fractions import Fraction
K, W = sys.argv[1], sys.argv[2]; here = os.path.dirname(os.path.abspath(__file__)); os.makedirs(W + '/vo', exist_ok=True)
ep = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"const m=await import('file://{here}/../src/episode.js');console.log(JSON.stringify(m))"]))
from kokoro_onnx import Kokoro
k = None; SR = 24000; FPS = ep['FPS']
def synth(who, text):
    global k
    import hashlib
    v, sp, pit = ep['CASTV'][who]; f = f"{W}/vo/{hashlib.md5(json.dumps([v, sp, pit, text]).encode()).hexdigest()[:12]}.wav"
    if not os.path.exists(f):
        k = k or Kokoro(K + '/kokoro-v1.0.onnx', K + '/voices-v1.0.bin'); a, _ = k.create(text, voice=v, speed=sp / pit, lang='en-us')
        if pit != 1: r = Fraction(1 / pit).limit_denominator(60); a = resample_poly(a, r.numerator, r.denominator)
        e = np.abs(a) > .012; i = np.flatnonzero(e); a = a[max(0, i[0] - 700):i[-1] + 2400]; a = a / np.abs(a).max() * .9; sf.write(f, a, SR)
    return f, sf.read(f)[0]
def env(a):
    """per-frame mouth data: openness and wide(+)/round(-)"""
    n = SR // FPS; o = []; w = []
    for i in range(0, len(a), n):
        x = a[max(0, i - n // 2):i + n]; r = np.sqrt((x ** 2).mean()); S = np.abs(np.fft.rfft(x * np.hanning(len(x)))); fr = np.fft.rfftfreq(len(x), 1 / SR); b = (fr > 200) & (fr < 4500); c = (S[b] * fr[b]).sum() / (S[b].sum() + 1e-9); o.append(r); w.append((c - 1150) / 900)
    o = np.array(o); o = np.clip(o / (np.percentile(o, 92) + 1e-9), 0, 1.1); return [round(float(x), 2) for x in o], [round(float(np.clip(x, -1, 1)), 2) for x in w]
T = []; 
for s in ep['SCENES']:
    for sh in s['shots']:
        t = 0; L = []
        for ln in sh[2]:
            o = ln[3] if len(ln) > 3 else {}; f, a = synth(ln[0], ln[1]); t0 = L[-1]['at'] if o.get('sync') else t + (ln[2] if len(ln) > 2 else .3)
            m, w = env(a); L.append(dict(who=ln[0], text=ln[1], at=round(t0, 3), dur=round(len(a) / SR, 3), file=f, m=m, w=w, sync=o.get('sync', 0))); t = max(t, t0 + len(a) / SR)
        T.append(dict(id=sh[0], scene=s['n'], min=sh[1], need=t + (.5 if L else 0), lines=L, sfx=sh[3], cam=sh[4]))
for x in T: x['d'] = max(x['min'], x['need'])
tot = sum(x['d'] for x in T); gap = ep['TARGET'] - tot; print('raw total', round(tot, 1), 'gap', round(gap, 1), 'speech', round(sum(l['dur'] for x in T for l in x['lines']), 1))
w = np.array([x['d'] for x in T]); w = w / w.sum(); fr = [round((x['d'] + gap * q) * FPS) for x, q in zip(T, w)]; fr[-1] += ep['TARGET'] * FPS - sum(fr)
t = 0
for x, n in zip(T, fr): x['frames'] = n; x['start'] = t; x['d'] = n / FPS; t += n; assert n / FPS >= x['need'] - .45, (x['id'], n / FPS, x['need'])
json.dump(dict(fps=FPS, frames=t, shots=T), open(W + '/timing.json', 'w')); print(len(T), 'shots', t / FPS, 's'); print([(x['id'], round(x['need'], 1), round(x['d'], 1)) for x in T if x['need'] > x['min']])
