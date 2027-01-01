import { T, renderFrame, FX0, W, H, V } from './core.js';
await Promise.all(['600 20px Cinzel', '700 20px Cinzel', '900 20px Cinzel', '600 20px Rajdhani', '700 20px Rajdhani'].map(f => document.fonts.load(f)));
const Q = new URLSearchParams(location.search);
if (Q.get('test')) { const m = await import('./test.js'); window.frame = m[Q.get('test')](); }
else { const m = await import('./shots.js'); const tl = await (await fetch('/build/timeline.json')).json(); window.load = id => { window.frame = m.make(id, tl); }; window.ids = tl.shots.map(s => s.id); }
window.snap = async (t, q = .96, url) => { window.frame(t); const b = await new Promise(r => document.getElementById('c').toBlob(r, 'image/jpeg', q)); if (url) { await fetch(url, { method: 'POST', body: b }); return 1; } return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }); };
window.ready = 1;
