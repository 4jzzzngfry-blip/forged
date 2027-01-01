// Page entry: init(w,h,timing), frame(n) renders absolute frame n
import { T, Film, U } from './core.js'; import { buildTown, W } from './town.js'; import { R, setup, begin, finish } from './shots.js';
let film, scene, cam, TM;
window.init = async (w, h, tm) => { TM = tm; film = new Film(w, h); scene = new T.Scene(); cam = new T.PerspectiveCamera(35, w / h, .08, 900); await buildTown(scene, film.r); W.px(h * 1.6); setup(scene, cam, film); return Object.keys(R).length; };
const stage = (s, t) => { U.time.value = s.start / TM.fps + t; begin(s, t); R[s.id](t, s.d, t / s.d); finish(); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
let LN = -9, LV = null, LS; const sunOf = () => scene.children.filter(c => c.isDirectionalLight)[0];
window.frame = n => { const s = TM.shots.find(x => n >= x.start && n < x.start + x.frames), t = (n - s.start) / TM.fps; const VP = () => new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); let pv;
  if (LS !== s || LN !== n - 1) { stage(s, Math.max(0, t - 1 / TM.fps)); pv = VP(); } else pv = LV; stage(s, t); LV = VP(); LN = n; LS = s; film.g.prevVP = pv; film.g.mb *= .55; film.render(scene, cam, n / TM.fps % 10); return s.id; };
window.still = (n, q = .9) => { frame(n); return film.r.domElement.toDataURL('image/jpeg', q); };
window.send = async (n, url) => { frame(n); const gl = film.r.getContext(), b = new Uint8Array(film.w * film.h * 4); gl.readPixels(0, 0, film.w, film.h, gl.RGBA, gl.UNSIGNED_BYTE, b); await fetch(url, { method: 'POST', body: b }); };
window.ready = 1;
