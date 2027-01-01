"""subs.py <workdir>: writes episode.srt and episode.ass from timing.json (the same data that placed the voices)"""
import json, sys, re
W = sys.argv[1]; TM = json.load(open(W + '/timing.json')); F = TM['fps']; cues = []
def split(t, n=78):
    if len(t) <= n: return [t]
    parts = re.findall(r'[^.?!…,;:—]+[.?!…,;:—"”]*\s*|.+', t); out = ['']
    for p in parts:
        if out[-1] and len(out[-1]) + len(p.strip()) > n: out.append('')
        out[-1] += p
    r = []
    for q in out:
        q = q.strip()
        while len(q) > n: k = q.rfind(' ', 0, n); r.append(q[:k]); q = q[k + 1:]
        r.append(q)
    return [q for q in r if q]
def wrap(t, n=42):
    if len(t) <= n: return t
    c = [m.start() for m in re.finditer(' ', t)]; k = min(c, key=lambda i: abs(i - len(t) / 2) - (6 if t[i - 1] in ',.?!;:—…' else 0)); return t[:k] + '\n' + t[k + 1:]
for s in TM['shots']:
    for l in s['lines']:
        a = s['start'] / F + l['at']; cs = split(l['text']); tot = sum(map(len, cs)); x = 0; b = [0]
        for c in cs[:-1]:
            x += len(c); e = x / tot * l['dur']; m = l['m']; i0, i1 = max(1, int((e - .6) * F)), min(len(m) - 1, int((e + .6) * F)); b.append(min(range(i0, i1), key=lambda i: m[i] + .1 * abs(i / F - e)) / F + .04)
        b.append(l['dur'])
        for c, p, q in zip(cs, b, b[1:]): cues.append([a + p, a + q, wrap(c), l['who']])
cues.sort(key=lambda c: c[0]); keep = []
for c in cues:
    if keep and c[0] - keep[-1][0] < .15: keep[-1][1] = max(keep[-1][1], c[1]); continue  # two people saying the same words together
    keep.append(c)
cues = keep
for c, d in zip(cues, cues[1:]): c[1] = min(max(c[1] + .25, c[0] + 1.0), d[0] - .04)
def f(t, c): ms = int(round(t * 1000)); return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}{c}{ms % 1000:03d}'
open(W + '/episode.srt', 'w').write('\n'.join(f"{i}\n{f(a, ',')} --> {f(b, ',')}\n{t}\n" for i, (a, b, t, _) in enumerate(cues, 1)))
H = '''[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: N,Inter,46,&H00EAF2FA,&H0,&H00101010,&H80000000,0,1,0,0,100,100,0.3,0,1,2.2,1,2,160,160,20,1
Style: D,Inter,46,&H00FFFFFF,&H0,&H00101010,&H80000000,0,0,0,0,100,100,0.3,0,1,2.2,1,2,160,160,20,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'''
g = lambda t: f'{int(t // 3600)}:{int(t // 60 % 60):02d}:{t % 60:05.2f}'
open(W + '/episode.ass', 'w').write(H + ''.join(f"Dialogue: 0,{g(a)},{g(b)},{'N' if w == 'N' else 'D'},{w},0,0,0,,{t.replace(chr(10), chr(92) + 'N')}\n" for a, b, t, w in cues))
print(len(cues), 'cues; max chars/s', round(max(len(t) / (b - a) for a, b, t, _ in cues), 1), 'overlaps', sum(c[1] > d[0] for c, d in zip(cues, cues[1:])), 'shortest', round(min(b - a for a, b, *_ in cues), 2))
