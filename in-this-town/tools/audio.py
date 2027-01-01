"""Score (MIDI -> FluidSynth), synthesised sound design, ambiences and the final mix.
usage: audio.py <workdir> ; reads timing.json + vo/*.wav, writes mix.wav"""
import json, sys, struct, subprocess, os, zlib
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve, resample_poly
W = sys.argv[1]; SR = 48000; TM = json.load(open(W + '/timing.json')); SH = TM['shots']; FPS = TM['fps']; N = int(TM['frames'] / FPS * SR)
ST = {s['id']: s['start'] / FPS for s in SH}; D = {s['id']: s['frames'] / FPS for s in SH}
# ------------------------------------------------------------ primitives
RG = np.random.default_rng(7)
def tt(d): return np.arange(int(d * SR)) / SR
def noise(d): return RG.standard_normal(int(d * SR))
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def ex(d, k): return np.exp(-tt(d) * k)
def fade(x, a=.01, b=.05):
    x = np.array(x, float); n = min(len(x), int(a * SR)); m = min(len(x), int(b * SR))
    if n: x[:n] *= np.linspace(0, 1, n)
    if m: x[-m:] *= np.linspace(1, 0, m) ** 1.5
    return x
def norm(x, p=.8): return x / (np.abs(x).max() + 1e-9) * p
def sweep(d, a, b, k=1.): t = tt(d); f = a * (b / a) ** ((t / d) ** k); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def put(o, x, at, g=1.):
    i = int(at * SR); 
    if i < 0: x = x[-i:]; i = 0
    n = min(len(x), len(o) - i)
    if n > 0: o[i:i + n] += x[:n] * g
def slow(d, f, lo=0., hi=1.):
    n = int(d * f) + 4; p = RG.random(n); x = np.linspace(0, n - 1.001, int(d * SR)); i = x.astype(int); k = x - i; k = k * k * (3 - 2 * k); return lo + (hi - lo) * (p[i] * (1 - k) + p[i + 1] * k)
IR = {}
def verb(x, d=1.6, mix=.25, lo=300, hi=5000):
    k = (d, lo, hi)
    if k not in IR: r = np.random.default_rng(3); q = r.standard_normal(int(d * SR)) * np.exp(-tt(d) * 6.9 / d); IR[k] = norm(bp(q, lo, hi)) / np.sqrt(len(q)) * 9
    y = fftconvolve(x, IR[k])[:len(x) + int(d * SR)]; z = np.zeros(len(y)); z[:len(x)] = x; return z * (1 - mix * .4) + y * mix
def thud(f=60, d=.5, k=9, click=.3): return sweep(d, f * 2.2, f, .25) * ex(d, k) + click * lp(noise(d), 900) * ex(d, 60)
def step(kind):
    if kind == 'wood': x = thud(95, .22, 26, .5) + .25 * bp(noise(.22), 300, 1400) * ex(.22, 45)
    elif kind == 'hard': x = .6 * thud(110, .16, 34, .6) + .35 * bp(noise(.16), 900, 3800) * ex(.16, 60)
    else: x = .5 * thud(85, .2, 30, .5) + .35 * bp(noise(.2), 500, 3000) * ex(.2, 38)
    return x * (.85 + .3 * RG.random())
def seq(d, dt, f, jit=.04):
    o = np.zeros(int((d + 1) * SR)); t = .05
    while t < d: put(o, f(), t); t += dt * (1 + jit * (RG.random() - .5))
    return o
def tickv(hi=1): x = bp(noise(.05), 1800, 6500) * ex(.05, 160) + .5 * np.sin(2 * np.pi * 2300 * hi * tt(.05)) * ex(.05, 130); return x
def whoosh(d=.9, a=250, b=2400): t = tt(d); e = np.sin(np.pi * (t / d) ** .8) ** 2.2; n = noise(d); return norm((bp(n, a, a * 3) * (1 - t / d) + bp(n, b * .4, b * 1.6) * (t / d)) * e, .7)
def metal(fs, d, k): t = tt(d); return sum(np.sin(2 * np.pi * f * t + i) * np.exp(-t * k * (1 + i * .5)) / (i + 1) for i, f in enumerate(fs))
def creak(d=1.1, f=180):
    t = tt(d); fr = f * (1 + .5 * slow(d, 5) + .25 * np.sin(2 * np.pi * 1.3 * t)); ph = np.cumsum(fr) / SR; saw = (ph % 1) * 2 - 1; g = (slow(d, 18) > .28) * 1.; g = lp(g, 60); return fade(norm(bp(saw * g, 350, 2600) + .6 * bp(saw * g, 700, 1100), .5), .08, .2)
def fire(d):
    x = .55 * lp(noise(d), 380) * (.7 + .5 * slow(d, 6)) + .18 * bp(noise(d), 500, 3000) * slow(d, 9); o = norm(x, .42)
    for _ in range(int(d * 13)): q = bp(noise(.03), 900, 7000) * ex(.03, 190); put(o, norm(q, .55) * RG.random() ** 2, RG.random() * d)
    return fade(o, .15, .35)
def wind(d, lo=180, hi=900, k=.5): a = bp(noise(d), lo, hi); b = bp(noise(d), hi, hi * 2.2); m = slow(d, k); return fade(norm(a * (.35 + m) + .35 * b * m ** 2, .5), .5, .6)
def glass(d=.9):
    o = bp(noise(d), 2500, 12000) * ex(d, 16)
    for _ in range(22): f = 2200 + RG.random() * 6500; q = np.sin(2 * np.pi * f * tt(.3)) * ex(.3, 18 + 20 * RG.random()); put(o, q, RG.random() ** 1.7 * .55, .32 * RG.random())
    return norm(o, .7)
def bird(): 
    o = np.zeros(int(1.1 * SR)); b = 2600 + RG.random() * 1900
    for i in range(RG.integers(2, 6)): d = .06 + .08 * RG.random(); put(o, fade(sweep(d, b * (1 + .3 * RG.random()), b * (.8 + .5 * RG.random())), .01, .03), i * (.11 + .05 * RG.random()), .25)
    return o
def birds(d): o = np.zeros(int((d + 1.2) * SR)); [put(o, bird() * (.2 + .8 * RG.random()), RG.random() * d) for _ in range(int(d * 1.1) + 1)]; return verb(o, 1.3, .35, 800, 7000)[:int((d + 1) * SR)]
def engine(d, f0=42, f1=42): t = tt(d); f = np.linspace(f0, f1, len(t)) * (1 + .02 * slow(d, 8)); p = np.cumsum(f) / SR; x = sum(np.sin(2 * np.pi * p * k + k) / k ** .8 for k in (1, 2, 3, 4, 6)); return fade(norm(lp(np.tanh(x) + .5 * noise(d), 420), .6), .3, .4)
def heart(d, r=1.15):
    o = np.zeros(int((d + 1) * SR)); t = .1
    while t < d: put(o, thud(48, .28, 18, .05), t); put(o, thud(42, .28, 20, .05), t + .24, .65); t += 1 / r
    return o
def waves(d): t = tt(d); e = np.clip(t / d, 0, 1) ** 1.2; x = lp(noise(d), 160) * 1.3 + bp(noise(d), 300, 1800) * .5 * slow(d, 7, .4, 1) + .25 * bp(noise(d), 3000, 9000) * slow(d, 14) ** 2; y = x * (.35 + .65 * e) + .3 * sweep(d, 52, 88) * e + .12 * sweep(d, 420, 880) * slow(d, 11) * e; return fade(norm(y, .8), .5, .25)
def drone(d, f=46, k=1): t = tt(d); x = sum(np.sin(2 * np.pi * f * m * (1 + dt) * t + m) * a for m, dt, a in ((1, 0, 1), (1, .006, .8), (2, .003, .4), (3.01, 0, .18), (1.06, 0, .45))); return fade(norm(np.tanh(x * .7) * (.7 + .3 * slow(d, 1)) + .15 * lp(noise(d), 200), .55), min(1.2, d * .35), min(1.4, d * .4))
def alarm(d=1.4):
    o = np.zeros(int(d * SR))
    for i in range(int(d / .46) + 1):
        for j in range(3): put(o, fade(np.sign(np.sin(2 * np.pi * 1960 * tt(.055))) * .3 + .3 * np.sin(2 * np.pi * 980 * tt(.055)), .003, .01), i * .46 + j * .095)
    return lp(o, 5200)
def rumble(d): return fade(norm(lp(noise(d), 75) * (.6 + .6 * slow(d, 7)) + .2 * bp(noise(d), 90, 300) * slow(d, 12), .9), .15, .6)
def door(close=True): x = np.zeros(int(.9 * SR)); put(x, bp(noise(.06), 1200, 4200) * ex(.06, 90), 0, .5); put(x, thud(82, .5, 15, .7), .12); put(x, bp(noise(.04), 1500, 5000) * ex(.04, 110), .17, .5); return verb(norm(x, .7), .7, .18)
def boom(f=38, d=3.2): return verb(sweep(d, f * 2.6, f, .2) * ex(d, 1.7) + .4 * lp(noise(d), 240) * ex(d, 5), 2.2, .35, 40, 900)
def rain(d): o = .3 * hp(noise(d), 1800) * .4 + .25 * bp(noise(d), 500, 2000) * .5; return fade(norm(o, .22), .4, .5)
def sizzle(d): x = hp(noise(d), 3200) * slow(d, 24, .3, 1); return fade(norm(x, .2), .2, .3)
def rebuild(d=3.2):
    o = np.zeros(int(d * SR)); 
    for i in range(70): t = (i / 70) ** .85 * d * .85; q = thud(70 + 220 * RG.random(), .16, 34, .9)[::-1]; put(o, q, t, .25 + .5 * RG.random())
    return norm(o + .7 * fade(whoosh(d, 200, 3600)[:len(o)]), .9)
def musicbox(): return np.zeros(10)
def choir(d=6.5): t = tt(d); v = 1 + .006 * np.sin(2 * np.pi * 5 * t); o = sum(np.sin(2 * np.pi * f * np.cumsum(v) / SR * m) / m ** 1.6 for f in (220, 233.1, 329.6, 349.2) for m in (1, 2, 3)); return verb(fade(norm(bp(o, 200, 1800), .35), 2.2, 2), 2.5, .6)
def whisper(d=5):
    o = np.zeros(int((d + .5) * SR))
    for i in range(int(d * 9)): q = .06 + .12 * RG.random(); f = 1200 + 3600 * RG.random(); put(o, fade(bp(noise(q), f, f * 1.7), q * .4, q * .5), RG.random() * d, .6)
    return verb(norm(o, .35), 1.8, .5, 600, 7000)
def lampoff(): return verb(norm(.6 * bp(noise(.3), 1500, 6000) * ex(.3, 50) + thud(70, .3, 14, .2) + .5 * np.sin(2 * np.pi * 120 * tt(.3)) * ex(.3, 9), .7), 1.4, .3)
L = lambda s: s['frames'] / FPS
def SFX(n, s, at):
    r = max(.8, L(s) - at); B = s['scene'] == 7
    return {
     'fire': lambda: fire(r + .25), 'tick': lambda: seq(r, 1., lambda: tickv(), 0) * .8, 'boom': lambda: boom(), 'creak': lambda: verb(creak(), 1, .2), 'crash': lambda: norm(rumble(2.2) + seq(1.2, .07, lambda: thud(60 + 160 * RG.random(), .3, 16, 1.2), .8)[:int(2.2 * SR)] * np.exp(-tt(2.2) * 1.3)), 'whoosh': lambda: whoosh(),
     'riser': lambda: (lambda d: norm(sweep(d, 90, 620, 2) * (tt(d) / d) ** 2 * .5 + bp(noise(d), 500, 5000) * (tt(d) / d) ** 3, .7))(min(3.5, r)), 'freeze': lambda: verb(norm(metal([1244, 1865, 2637, 3322], 2.5, 1.6) * .5 + thud(50, 2.5, 3, .6) + .5 * bp(noise(2.5), 3000, 9000) * ex(2.5, 7)), 2.5, .4),
     'hum': lambda: fade(.12 * np.sin(2 * np.pi * 60 * tt(r)) + .09 * np.sin(2 * np.pi * 120 * tt(r)) + .02 * bp(noise(r), 2000, 5000), .4, .4), 'glass': lambda: verb(glass() * .5, 1, .2), 'glassrev': lambda: (lambda g: np.concatenate([g, np.zeros(int(1.45 * SR)), g[::-1]]))(glass(1.1)), 'wave': lambda: waves(r), 'rebuild': lambda: rebuild(), 'whiteout': lambda: verb(norm(metal([660, 990, 1485], 2, 2) + .5 * hp(noise(2), 4000) * ex(2, 5)), 2, .4) * .6,
     'clockflip': lambda: norm(tickv(.7) * 1.)[:] , 'alarm': lambda: alarm(min(1.5, r)), 'click': lambda: norm(tickv(.6), .6), 'sub': lambda: fade(sweep(2.4, 70, 34) * ex(2.4, 1.5), .01, .5), 'title': lambda: boom(33, 4), 'birds': lambda: birds(r), 'bus': lambda: engine(min(r + .8, 4.5), 30, 38) * np.sin(np.pi * np.linspace(0, 1, int(min(r + .8, 4.5) * SR))) ** 1.3, 'sizzle': lambda: sizzle(r), 'steps': lambda: seq(min(r, 4.2), .52, lambda: step('wood' if s['scene'] in (6, 8) or s['id'] in ('3.1', '2.5') else 'soft')), 'run': lambda: seq(r, .29, lambda: step('hard') * 1.2), 'stairs': lambda: verb(seq(r - .3, .78, lambda: step('wood') * 1.1), 1.4, .35), 'onestep': lambda: verb(norm(sum(np.pad(step('hard'), (int(RG.random() * 900), 2000))[:9000] for _ in range(9)) + .6 * thud(55, .1875, 12)[:9000]), 1.8, .35, 80, 4000),
     'chair': lambda: norm(bp(noise(.5), 250, 1500) * slow(.5, 40) * np.sin(np.pi * tt(.5) / .5), .5), 'clink': lambda: norm(metal([2100, 3350, 4900], .4, 14), .35), 'slow': lambda: norm(sweep(1.6, 300, 40) * .5 * ex(1.6, 1) + lp(noise(1.6), 500) * ex(1.6, 2), .6), 'catch': lambda: norm(bp(noise(.14), 300, 2500) * ex(.14, 40) + thud(120, .14, 30), .7), 'drone': lambda: drone(r + .3, 43 if B else 46), 'door': lambda: door(), 'paper': lambda: whoosh(.7, 400, 3000) * .6, 'bike': lambda: norm(metal([2637, 3951, 5274], .9, 5), .3), 'sprinkler': lambda: fade(norm(hp(noise(r), 2500) * (.3 + .7 * (np.sin(2 * np.pi * 5.5 * tt(r)) > 0)), .22), .2, .3), 'carrev': lambda: np.concatenate([norm(bp(noise(.35), 900, 2600) * ex(.35, 3) + .4 * np.sin(2 * np.pi * 1250 * tt(.35)) * ex(.35, 4), .4), engine(2.2, 62, 40)]),
     'whisper': lambda: whisper(r), 'heart': lambda: heart(r, 1.6 if s['scene'] in (5, 8) else 1.25), 'engine': lambda: engine(r + .2, 46, 62 if s['id'] == '4.2' else 28), 'wind': lambda: wind(r + .5), 'windlow': lambda: wind(r + .5, 90, 420), 'brake': lambda: norm(bp(noise(.9), 1300, 2600) * np.sin(np.pi * tt(.9) / .9) + .4 * sweep(.9, 1700, 1300) * np.sin(np.pi * tt(.9) / .9), .45), 'clock': lambda: seq(r, 1., lambda: tickv(.55) * .8, 0), 'rain': lambda: rain(r + .2), 'cloth': lambda: fade(norm(bp(noise(.6), 300, 2200) * np.sin(np.pi * tt(.6) / .6) ** 2, .3)), 'chalk': lambda: seq(min(r, 3.6), .2, lambda: fade(norm(bp(noise(.1), 1700, 5200), .35), .01, .05), .9), 'room': lambda: fade(norm(bp(noise(r), 100, 600), .06), .3, .3), 'chalkdrop': lambda: np.concatenate([norm(metal([1900, 3100, 4700], .2, 30) + tickv()[:0].sum(), .6), norm(metal([2200, 3500], .16, 40), .3), norm(metal([2500, 3900], .2, 45), .2)]),
     'suck': lambda: fade(norm(noise(1.1) * (tt(1.1) / 1.1) ** 3, .7), 0, .01) * .8, 'sting': lambda: verb(norm(metal([110, 116.5, 233, 466, 493], 3, 1.1) + .8 * thud(44, 3, 2.2, 1)), 2.5, .4, 60, 5000), 'sting2': lambda: verb(norm(metal([82, 87, 174, 185, 370, 392], 3.5, .9)), 2.5, .5, 60, 4000), 'snapturn': lambda: verb(norm(seq(.1, .02, lambda: bp(noise(.05), 500, 3500) * ex(.05, 90))[:int(.5 * SR)] + thud(52, .5, 7, .6)), 1.4, .35), 'breath': lambda: seq(r - .5, .85, lambda: fade(bp(noise(.38), 700, 2600) * .22, .15, .2)), 'leaves': lambda: fade(norm(bp(noise(r), 2000, 8000) * slow(r, 14) ** 2, .25), .3, .4), 'wood': lambda: step('wood') * .8, 'drip': lambda: verb(seq(r, 1.7, lambda: fade(sweep(.07, 900, 1900) * .35, .002, .04), .5), 1.8, .5), 'bulb': lambda: np.concatenate([norm(metal([3100, 4300], .15, 25), .3), creak(.9, 320) * .5]), 'swell': lambda: fade(norm(whoosh(3.5, 120, 1600), .6), .5, 1), 'flash': lambda: verb(norm(hp(noise(.5), 1500) * ex(.5, 14) + thud(60, .5, 9), .7), 1.2, .4), 'scratch': lambda: fade(norm(bp(noise(2), 900, 3200) * slow(2, 12) ** 2, .22), .2, .4), 'impact': lambda: boom(30, 4), 'ring': lambda: fade(.16 * np.sin(2 * np.pi * 4150 * tt(r)) * ex(r, .5), .5, .5), 'musicbox': musicbox, 'floor': lambda: creak(.7, 120),
     'lampoff': lampoff, 'slam': lambda: verb(norm(thud(58, .8, 8, 1.4)), 1.3, .4), 'rumble': lambda: rumble(r), 'rattle': lambda: norm(seq(r - 1, .045, lambda: metal([900 + 900 * RG.random(), 2400], .06, 60) * RG.random(), .9), .3), 'silence': lambda: np.zeros(10), 'lamp': lambda: verb(norm(tickv(.5) * .8 + thud(75, .05, 20)[:len(tickv())], .8), 1.1, .35), 'choir': lambda: choir(r + .5), 'blackout': lambda: boom(30, 3.4)}[n]()
# ------------------------------------------------------------ score
P = {0: 0, 1: 48, 2: 42, 3: 10, 4: 89, 5: 52, 6: 45, 7: 44, 8: 38, 10: 46, 11: 60, 12: 116, 13: 8, 14: 12, 15: 91}; PI, ST_, CE, MB, PAD, CH, PZ, TR, BS, HP, HN, TK, CL, MA, SP = 0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15
EV = []
def n(ch, t, d, p, v=70):
    for q in (p if isinstance(p, (list, tuple)) else [p]): EV.append((t, 1, ch, int(q), int(np.clip(v, 1, 127)))); EV.append((t + max(.05, d), 0, ch, int(q), 0))
def cc(ch, t, v): EV.append((t, 2, ch, 11, int(np.clip(v, 0, 127))))
def swell(ch, a, b, lo, hi): [cc(ch, a + (b - a) * i / 24, lo + (hi - lo) * i / 24) for i in range(25)]
AM, F, C, G, DM, E, EM, BB = [57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62], [57, 62, 65], [56, 59, 64], [55, 59, 64], [58, 62, 65]
TH = [(0, 1.5, 76), (1.5, .5, 74), (2, 1, 72), (3, 1, 67), (4, 3, 69), (8, 1.5, 72), (9.5, .5, 74), (10, 1, 76), (11, 1, 79), (12, 3, 74)]  # main theme, in beats
def theme(ch, t, b, v=70, tr=0, k=10): [n(ch, t + a * b, d * b * .98, p + tr, v) for a, d, p in TH[:k]]
def chords(ch, t, b, L_, v=50, oct=0): [n(ch, t + i * b, b * 1.02, [p + oct for p in c], v) for i, c in enumerate(L_)]
def ost(ch, t, e, dt, pat, v=60):
    i = 0
    while t < e - .02:
        p = pat[i % len(pat)]; i += 1
        if p: n(ch, t, dt * .9, p, v * (1.15 if i % 4 == 1 else .9))
        t += dt
def taiko(t, e, b, v=80):
    i = 0
    while t < e - .05: n(TK, t, .4, 43 if i % 4 == 0 else 48, v * (1 if i % 4 == 0 else .62 if i % 2 == 0 else .45)); i += 1; t += b
s = ST
for c in P: cc(c, 0, 100)
# 1 hook
n(SP, 0, 21.5, [33, 45], 62); ost(PZ, .5, s['1.5'] + 4.4, .5, [57, 0, 64, 0, 57, 0, 65, 0], 54); swell(TR, 9, s['1.6'], 30, 110); n(TR, 9, s['1.6'] - 9 - .05, [57, 64, 65], 62); n(CE, s['1.2'], 7, 45, 64); n(CE, s['1.2'] + 7, 9, 44, 66); n(HN, s['1.4'] + 2.3, 2.4, [45, 52], 70)
n(SP, s['1.6'] + .1, 5, [81, 88], 34); cc(TR, s['1.6'] + .1, 100); n(CL, s['1.6'] + 1.5, 1, 88, 48); n(CL, s['1.6'] + 2.5, 1, 86, 44); n(CL, s['1.6'] + 3.2, 1, 84, 42)
swell(TR, s['1.7'], s['1.8'], 50, 124); n(TR, s['1.7'], 4.25, [45, 52, 57, 60, 64], 84); taiko(s['1.7'], s['1.8'] + 3, .36, 92); cc(TR, s['1.8'] + .1, 110); ost(ST_, s['1.8'], s['1.8'] + 3.1, .18, [57, 60, 64, 69, 72, 76, 81, 84], 84); cc(TR, s['1.9'], 80)
for i, p in enumerate([69, 67, 64]): n(PI, s['1.10'] + 1.4 + i * 1.3, 3, [p, p - 12], 44)
n(PAD, s['1.10'] + 1, 9.2, [45, 52, 60], 54); n(PI, s['1.11'] + 2.2, 2.6, [65, 53], 46)
t = s['1.12']; n(TK, t, 1, [36, 43], 116); chords(ST_, t, 1.7, [AM, F, C, G], 78); chords(ST_, t, 1.7, [[33, 45], [29, 41], [36, 48], [31, 43]], 80); theme(HN, t, .425, 92, -12, 5); theme(ST_, t, .425, 84, 12, 5); ost(CL, t, t + 6.6, .2125, [81, 88, 84, 88], 50); n(TK, t + 3.4, 1, 43, 92)
# 2 clockwork
def clockw(t, e, b, v=50, mar=0):
    ch = [AM, AM, F, F, C, C, G, G]; i = 0
    while t < e - .1:
        c = ch[i % 8]; n(PZ, t, b * .8, c[0] - 12, v + 8); n(PZ, t + b, b * .6, c[1:], v - 6)
        if i % 2 == 0: n(CL, t + b / 2, b, c[2] + 24, v - 8); n(CL, t + b, b, c[1] + 24, v - 12); n(CL, t + 1.5 * b, b, c[2] + 24, v - 14)
        if mar: n(MA, t, b * .5, c[2] + 12, v); n(MA, t + b / 2, .2, c[1] + 12, v - 8); n(MA, t + b * 1.5, .2, c[0] + 12, v - 8)
        t += 2 * b; i += 1
clockw(s['2.1'] + .6, s['2.3'] - .2, .48, 50); n(SP, s['2.3'], 8, [45, 51, 57], 50); swell(TR, s['2.3'] + 2.4, s['2.4'], 30, 105); n(TR, s['2.3'] + 2.4, 5.6, [57, 60, 63], 60); cc(TR, s['2.4'] + .1, 95); clockw(s['2.4'], s['2.8'], .48, 50); n(SP, s['2.8'], 7.5, [57, 64], 42); ost(PZ, s['2.8'], s['2.10'], .5, [69, 0, 68, 0], 42)
t = s['2.10']; chords(PI, t, 2, [C, G, AM, F, C, G, F, G, C, AM], 44, 0); theme(CL, t, .5, 50, 0, 10); theme(MB, t + 8, .5, 48, 0, 5); n(PAD, t, 20.5, [48, 55, 60], 44)
t = s['2.14']; n(PI, t + .8, 2, [64, 52], 48); n(PI, t + 2.4, 2, [63, 51], 46); n(PI, t + 4, 2.6, [62, 50, 57], 44); n(CE, t + 2, 4.5, 45, 54)
# 3
clockw(s['3.1'], s['3.6'] + 2.2, .405, 56, 1); n(SP, s['3.6'] + 2.2, 4, [44, 50, 57], 52); n(TR, s['3.6'] + 2.3, 3.6, [68, 69], 38); theme(CL, s['3.7'] + .5, .55, 46, 0, 5); n(ST_, s['3.7'], 3.6, AM, 48); n(ST_, s['3.7'] + 3.6, 3.6, [53, 57, 64], 50)
# 4
ost(ST_, s['4.1'], s['4.2'], .2, [57, 58, 57, 60, 57, 58, 57, 63], 62); n(TR, s['4.1'], 5.9, [69, 70], 50); n(SP, s['4.1'], 21, [33, 40], 56); n(CE, s['4.2'], 3.6, 45, 64); n(CE, s['4.2'] + 3.6, 3.6, 41, 64); ost(PZ, s['4.2'], s['4.3'], .36, [57, 64, 60, 64], 44); n(CE, s['4.3'], 3, 40, 62); n(PI, s['4.3'] + 3.7, 2.6, [39, 51, 57], 58)
t = s['4.4']; chords(PI, t, 2.6, [AM, EM, F, C, DM], 40); theme(PI, t, .65, 50, 0, 10); n(ST_, t, 13, [45, 52, 60], 40); n(SP, s['4.6'] + 2.7, 3.2, [44, 51], 50)
n(PI, s['4.8'] + .4, 3, [60, 48], 42); n(PI, s['4.8'] + 2.4, 3, [59, 47], 42)
t = s['4.9']; b = .5; chords(ST_, t, 2, [AM, F, C, G, AM, F, DM, E], 54); chords(ST_, t, 2, [[45], [41], [48], [43], [45], [41], [38], [40]], 56); theme(CE, t, b, 84, -12); theme(PI, t + 8, b, 56, 0, 5); ost(HP, t, t + 15.6, .25, [57, 64, 69, 72, 69, 64], 40)
# 5
t = s['5.1']; ost(PZ, t, s['5.2'], .55, [57, 0, 60, 0, 63, 0, 60, 0], 40); n(SP, t, 18, [33, 45], 50); ost(PZ, s['5.3'], s['5.5'] - .6, .55, [57, 0, 60, 0, 63, 0, 62, 0], 42); swell(TR, s['5.4'], s['5.5'] - .05, 20, 118); n(TR, s['5.4'], 3.9, [56, 57, 63], 70); cc(TR, s['5.5'], 90)
n(HN, s['5.5'], 3, [33, 40, 45], 96); n(ST_, s['5.5'], 4.8, [57, 58, 64, 70], 74); ost(BS, s['5.6'], s['5.8'], .25, [33, 33, 0, 33], 54); n(TR, s['5.6'], 8.6, [69, 70], 48); n(SP, s['5.8'], 9, [44, 51, 57], 52); n(TR, s['5.9'] + 1.3, 3, [80, 81, 87], 50)
theme(MB, s['5.10'] + 1.1, .6, 66, 0, 5); n(CH, s['5.10'] + .6, 6, [57, 64], 52); n(ST_, s['5.10'] + .5, 9, [45, 52, 60], 46); n(PI, s['5.11'] + 1.6, 2, [72, 60], 50)
# 6 chase
t, e = s['6.1'], s['6.6']; b = .214; ost(ST_, t, e, b, [57, 57, 64, 57, 60, 57, 64, 65, 53, 53, 60, 53, 57, 53, 60, 62], 86); ost(CE, t, e, b * 2, [45, 45, 45, 45, 41, 41, 41, 41], 88); taiko(t, e, b * 2, 88); n(HN, s['6.3'], 3.4, [57, 64], 82); n(HN, s['6.4'], 4, [53, 60], 86); n(TK, e, 1, 36, 100)
n(SP, e, 26, [33, 40], 58); n(CH, s['6.7'], 8, [52, 57, 63], 42); n(TR, s['6.7'] + 4.3, .7, [76, 77, 82], 84); theme(MB, s['6.6'] + .8, .7, 46, -12, 5); n(CE, s['6.8'], 4, 45, 54); n(CE, s['6.8'] + 4, 4.6, 44, 58); n(CE, s['6.9'], 4.2, 38, 60)
# 7 reveal
t = s['7.1']; n(PAD, t, 14.5, [45, 52, 59], 48); n(PI, s['7.2'] + 2, 3, [76, 64], 40); n(PI, s['7.3'] + 2, 3, [74, 62], 38)
t = s['7.4'] + .4; chords(PI, t, 3.4, [F, C, AM, G, F], 36); theme(PI, t, .85, 48, 0, 8); n(ST_, t, 17, [41, 53, 60], 40)
n(SP, s['7.7'], 7.5, [44, 51], 48); swell(ST_, s['7.9'] - .4, s['7.9'] + 2, 40, 122); chords(ST_, s['7.9'], 2.1, [AM, F, DM, E], 86); chords(CH, s['7.9'], 2.1, [AM, F, DM, E], 80, 12); chords(CE, s['7.9'], 2.1, [[45, 33], [41], [38], [40]], 90); n(TK, s['7.9'], 1, [36, 43], 100); n(TK, s['7.9'] + 4.2, 1, 36, 84); swell(ST_, s['7.10'], s['7.10'] + 1.5, 110, 84)
n(PAD, s['7.10'], 10.4, [45, 52, 60], 46); ost(HP, s['7.10'] + 1, s['7.11'], .7, [57, 64, 69, 64, 53, 60, 69, 60], 34); n(SP, s['7.11'], 10.6, [34, 46, 52], 52); n(TR, s['7.12'] + 1, 6.3, [64, 65], 44); n(PAD, s['7.13'], 6.4, [45, 52, 57], 44)
swell(TR, s['7.14'], s['7.16'] + 4.9, 24, 116); n(TR, s['7.14'], 4.6, [57, 60], 62); n(TR, s['7.14'] + 4.6, 5, [57, 60, 63], 64); n(TR, s['7.16'], 5, [56, 60, 63, 69], 68); ost(CE, s['7.14'], s['7.16'] + 4.9, .5, [45, 0, 45, 45], 60)
t = s['7.16'] + 5.3; cc(TR, t, 90); n(HN, t, 3.5, [33, 40, 45, 52], 108); n(ST_, t, 7, [44, 56, 57, 63, 68], 84); n(CH, t, 7.5, [56, 63, 69], 84); n(TK, t, 1, [36, 43], 120)
t = s['7.18'] + .6; chords(ST_, t, 2.45, [AM, F, C, E, AM, F], 48); theme(CE, t, .6, 82, -12); theme(PI, s['7.19'] + 2.4, .6, 46, 0, 5)
n(SP, s['7.20'], 14, [33, 45], 52); ost(PZ, s['7.20'], s['7.22'], .5, [57, 0, 57, 0, 60, 0, 57, 0], 46); ost(ST_, s['7.20'] + 4, s['7.22'], .25, [57, 60, 64, 60], 50); chords(ST_, s['7.22'], 2, [F, C, G, AM], 56); theme(CE, s['7.22'], .5, 78, -12, 5); n(PI, s['7.22'] + 6.2, 2, [69, 57], 44)
# 8 lullaby
t = s['8.1'] + .6; theme(MB, t, .56, 66); theme(MB, t + 9.2, .56, 58); theme(MB, t + 18.4, .62, 50, 0, 5); chords(PAD, t, 2.3, [C, G, AM, F, C, G, AM, F, C, G, F, F], 38)
n(PI, s['8.5'] + 1.6, 3, [60, 52], 38); n(PI, s['8.5'] + 4, 4, [57, 48], 38); n(SP, s['8.6'] + 2.2, 9, [44, 50], 56); n(TR, s['8.6'] + 2.4, 2.8, [80, 81], 46); n(SP, s['8.8'], 7, [33, 39, 45], 62); theme(MB, s['8.8'] + .6, .9, 44, -1, 5); swell(TR, s['8.8'] + 3, s['8.9'] + 3, 30, 124); n(TR, s['8.8'] + 3, 7.4, [56, 57, 63, 68], 78)
# 9 climax
t, e = s['9.1'], s['9.7'] + 1.6; b = .2; cc(TR, t, 105); ost(ST_, t, e, b, [57, 64, 57, 65, 57, 64, 57, 68, 56, 64, 56, 65, 56, 64, 56, 62], 94); ost(CE, t, e, b * 2, [33, 33, 45, 33, 32, 32, 44, 32], 100); taiko(t, e, b * 2, 102); n(HN, s['9.2'] + 1.2, 2.8, [45, 52, 57], 96); n(HN, s['9.3'], 3.9, [53, 60, 65], 98); n(HN, s['9.4'], 2.9, [50, 57, 62], 100); n(CH, s['9.5'], 8.6, [64, 68, 71, 76], 92); n(HN, s['9.5'] + 2.3, 6, [52, 56, 64], 106); n(TK, s['9.5'] + 2.3, 1, [36, 43], 124)
t = s['9.8'] + 1; swell(ST_, t, t + 3.5, 50, 110); chords(ST_, t, 1.8, [F, G, [60, 64, 67]], 72); theme(PI, t + .2, .42, 60, 0, 5); n(HP, t + 3.4, 1, 60, 50); ost(HP, t + 3.6, t + 5, .11, [60, 64, 67, 72, 76, 79, 84], 52)
# 10 cliff
cc(ST_, s['10.1'], 84); n(PAD, s['10.1'], 6, [48, 55, 64], 42); n(SP, s['10.1'] + 3, 38, [33, 40], 52); n(CH, s['10.2'] + 1.2, 12, [57, 63], 50); n(TR, s['10.3'], 11.5, [68, 69], 40); [n(TK, s['10.2'] + q, 1, 36, 60 + i * 9) for i, q in enumerate([1.4, 2.1, 2.7, 3.2, 3.6])]; [n(PI, s['10.4'] + i * D['10.4'] / 3, 1.6, [33, 45, 46], 62) for i in range(3)]
theme(MB, s['10.5'] + .4, .72, 46, -1, 5); n(CH, s['10.5'], 10, [56, 59, 65], 48); n(CE, s['10.6'], 4, 44, 60); n(CE, s['10.7'], 3.4, 41, 66); swell(TR, s['10.7'], s['10.9'] + 1.1, 20, 127); n(TR, s['10.7'], D['10.7'] + D['10.8'] + 1.1, [56, 57, 63, 64, 70], 88); ost(CE, s['10.8'], s['10.9'] + .8, .25, [33], 84)
n(MB, s['10.10'] + 1.6, 2, 76, 60); n(MB, s['10.10'] + 2.3, 2, 74, 56); n(MB, s['10.10'] + 2.9, 2, 72, 54); n(MB, s['10.10'] + 3.7, 2.4, 67, 52); n(HN, s['10.10'] + 5.3, 3, [33, 45], 92); n(TK, s['10.10'] + 5.3, 1, [36, 43], 112); n(MB, s['10.10'] + 6.6, 2.4, 68, 50); n(SP, s['10.10'] + 1, 7.6, [33, 45], 46)
def midi(path, chans):
    def var(x):
        o = [x & 127]; x >>= 7
        while x: o.insert(0, (x & 127) | 128); x >>= 7
        return bytes(o)
    b = b''.join(b'\0' + bytes([0xC0 | c, P[c]]) + b'\0' + bytes([0xB0 | c, 91, 62]) for c in P); last = 0
    for t, k, c, p, v in sorted((e for e in EV if e[2] in chans), key=lambda e: (e[0], e[1] == 1)):
        q = int(round(t * 960)); b += var(max(0, q - last)) + (bytes([0x90 | c, p, v]) if k == 1 else bytes([0x80 | c, p, 0]) if k == 0 else bytes([0xB0 | c, p, v])); last = max(last, q)
    b += b'\0\xff\x2f\0'; open(path, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(b)) + b)
midi(W + '/score.mid', set(P)); subprocess.run(['fluidsynth', '-ni', '-q', '-g', '.7', '-r', str(SR), '-o', 'synth.reverb.room-size=0.85', '-o', 'synth.reverb.level=0.8', '-F', W + '/score.wav', '/usr/share/sounds/sf2/FluidR3_GM.sf2', W + '/score.mid'], check=True)
mus, _ = sf.read(W + '/score.wav', dtype='float64'); mus = np.pad(mus, ((0, max(0, N - len(mus))), (0, 0)))[:N]
# hard silences: freeze, reset, the clock passing 3:33, final blackout
def gate(a, b, r=.06, q=.15): 
    i, j = int(a * SR), int(b * SR); k = int(r * SR); g = np.ones(N); g[i:j] = 0; g[i:i + k] = np.linspace(1, 0, k); m = int(q * SR); g[j:j + m] = np.linspace(0, 1, m); mus[:] *= g[:N, None]
gate(s['1.9'] - .1, s['1.10'] + 1.2, .25); gate(s['5.2'], s['5.3'], .3); gate(s['7.16'] + 4.95, s['7.16'] + 5.28); gate(s['9.7'] + 1.5, s['9.8'] + .9, .12); gate(s['10.9'] + 1.15, s['10.10'] + .9, .03)
# ------------------------------------------------------------ buses
vo = np.zeros((N, 2)); fx = np.zeros((N, 2)); am = np.zeros((N, 2)); act = np.zeros(N)
VG = {'N': 1.0, 'ALEX': .95, 'LILY': .9, 'DOBBS': .95, 'MOM': .95, 'MARA': .98, 'PRUITT': .9}
for sh in SH:
    t0 = sh['start'] / FPS
    for l in sh['lines']:
        x, r = sf.read(l['file'] if os.path.exists(l['file']) else W + '/../' + l['file']); x = resample_poly(x, SR, r) if r != SR else x; x = hp(x, 75); rms = np.sqrt(np.mean(x[np.abs(x) > .02] ** 2)); x = x / rms * .13 * VG.get(l['who'], 1)
        if l['who'] == 'N': x = x + .18 * lp(x, 220); x = verb(x, .5, .05)
        elif sh['scene'] == 7: x = verb(x, 1.0, .2, 200, 4200)
        elif sh['scene'] in (2, 5, 8) or sh['id'] in ('4.5', '4.7'): x = verb(x, .6, .13)
        else: x = verb(x, .9, .09)
        x = np.tanh(x * 1.25) / 1.25
        for c in (0, 1): put(vo[:, c], x, t0 + l['at'])
        i = int((t0 + l['at'] - .12) * SR); act[max(0, i):int((t0 + l['at'] + l['dur'] + .18) * SR)] = 1
GAIN = {'tick': .32, 'clock': .3, 'hum': .5, 'room': .5, 'birds': .3, 'sizzle': .5, 'drone': .42, 'steps': .5, 'run': .55, 'alarm': .34, 'fire': .62, 'wind': .42, 'windlow': .5, 'heart': .8, 'wave': .8, 'rain': .55, 'bus': .5, 'engine': .5, 'chalk': .5, 'glass': .6, 'glassrev': .6, 'breath': .6, 'whisper': .6, 'click': .6, 'clockflip': .7}
for sh in SH:
    for nme, at, g in sh['sfx']:
        RG = np.random.default_rng(zlib.crc32((sh['id'] + nme + str(at)).encode())); x = SFX(nme, sh, at) * g * GAIN.get(nme, .7); pan = RG.uniform(-.35, .35) if nme not in ('boom', 'sub', 'drone', 'impact', 'title', 'blackout', 'sting', 'heart', 'wave', 'rumble') else 0; w = int(SR * .009) if len(x) > SR * 1.5 else 0
        put(fx[:, 0], x, sh['start'] / FPS + at, 1 - max(0, pan)); put(fx[:, 1], np.roll(x, w) if w else x, sh['start'] / FPS + at, 1 + min(0, pan))
def crick(d): o = np.zeros(int(d * SR)); t = tt(d); car = np.sin(2 * np.pi * 4300 * t) * (np.sin(2 * np.pi * 33 * t) > 0) * (np.sin(2 * np.pi * .9 * t) > .1); return bp(car, 3000, 6000) * .05 * slow(d, .6, .4, 1)
AMB = {'night': lambda d: crick(d) + .1 * wind(d), 'morning': lambda d: .06 * wind(d, 120, 500) + .012 * lp(noise(d), 500), 'mixed': lambda d: .12 * wind(d, 110, 480), 'class': lambda d: .05 * lp(noise(d), 260) + .006 * np.sin(2 * np.pi * 120 * tt(d)), 'dusk': lambda d: crick(d) * .6 + .16 * wind(d), 'basement': lambda d: .1 * norm(lp(noise(d), 110), .5) + .014 * np.sin(2 * np.pi * 60 * tt(d)), 'nightin': lambda d: .4 * lp(crick(d), 3900) + .05 * norm(lp(noise(d), 180), .5), 'fog': lambda d: .22 * wind(d, 90, 380, .3)}
import re; src = open(os.path.dirname(os.path.abspath(__file__)) + '/../src/episode.js').read(); ambs = re.findall(r"amb:\s*'(\w+)'", src)
for i, a in enumerate(ambs, 1):
    q = [x for x in SH if x['scene'] == i]; t0 = q[0]['start'] / FPS; d = (q[-1]['start'] + q[-1]['frames']) / FPS - t0; RG = np.random.default_rng(i)
    for c in (0, 1): put(am[:, c], fade(AMB[a](d), .6, .6), t0)
for a, b in ((s['1.6'], s['1.7']), (s['9.7'] + 1.7, s['9.8']), (s['10.9'] + 1.2, 599.9)): am[int(a * SR):int(b * SR)] *= .08
fx[int((s['9.7'] + 3.25) * SR) - int(1.0 * SR):int((s['9.7'] + 3.25) * SR)] *= .25
k = int(.09 * SR); duck = sosfiltfilt(butter(1, 2.2, 'low', fs=SR, output='sos'), act); duck = np.clip(duck, 0, 1)[:, None]
mus *= .11 / (np.sqrt(np.mean(mus ** 2)) + 1e-9); mus = np.tanh(mus * 1.1) / 1.1
mix = vo * 1.0 + mus * .78 * (1 - .52 * duck) + fx * .5 * (1 - .38 * duck) + am * .9
mix[-int(.8 * SR):] *= np.linspace(1, 0, int(.8 * SR))[:, None]
sf.write(W + '/premix.wav', (mix * .7).astype('float32'), SR, subtype='FLOAT'); sf.write(W + '/vo.wav', vo.astype('float32'), SR)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', W + '/premix.wav', '-af', 'acompressor=threshold=-16dB:ratio=2.2:attack=12:release=180:makeup=1.6,loudnorm=I=-14:TP=-1.2:LRA=13,aresample=48000', W + '/mix.wav'], check=True)
for a, b in ((mus * .78, 'music'), (fx * .5, 'fx'), (vo, 'vo'), (am * .9, 'amb')): print(b, 'rms dB', round(20 * np.log10(np.sqrt(np.mean(a ** 2)) + 1e-9), 1), 'peak', round(np.abs(a).max(), 2))
