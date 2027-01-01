/** Камера, цикл кадров и холст: то, на чём работают скан и тренировка */
import { cameraLive, closeCamera, loadModel, openCamera, video } from '../../arena/src/camera.ts';
import { LA, LH, LK, RA, RH, RK, type Frame, type P } from '../../arena/src/body.ts';
import { STAND } from '../../arena/src/sports.ts';
export const app = document.getElementById('app')!; app.className = 'app';
let loop = 0, lock: { release(): Promise<void> } | null = null;
export const stop = () => { cancelAnimationFrame(loop); loop = 0; };
export const run = (f: (t: number, dt: number) => void) => { stop(); let l = performance.now(); const g = (t: number) => { loop = requestAnimationFrame(g); f(t, Math.min(100, Math.max(0, t - l))); l = t; }; loop = requestAnimationFrame(g); };
export function wake(yes: boolean) { if (yes) (navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l; }).catch(() => {}); else { lock?.release().catch(() => {}); lock = null; } }
export function paint(cv: HTMLCanvasElement, whole = false) {
  const r = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight, c = cv.getContext('2d')!;
  if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); } c.setTransform(r, 0, 0, r, 0, 0);
  const a = (video.videoWidth || 3) / (video.videoHeight || 4), s = whole ? Math.min(W / a, H) : Math.max(W / a, H), ox = (W - a * s) / 2, oy = (H - s) / 2; c.fillStyle = '#070912'; c.fillRect(0, 0, W, H);
  if (video.readyState >= 2) { c.save(); c.translate(W, 0); c.scale(-1, 1); c.drawImage(video, ox, oy, a * s, s); c.restore(); } c.fillStyle = 'rgba(7,9,18,.45)'; c.fillRect(0, 0, W, H);
  return { c, map: (q: P) => [W - ox - q.x * s, oy + q.y * s] as [number, number], unit: s };
}
export function posed(f: Frame): P[] {
  const w = f.w.map(q => ({ ...q })), hip = (w[LH].y + w[RH].y) / 2, base = (STAND[LH].y + STAND[RH].y) / 2; if (Math.min(f.p[LK].v, f.p[RK].v) < .4) for (const i of [LH, RH, LK, RK, LA, RA]) w[i] = { ...STAND[i], y: STAND[i].y - base + hip };
  else if (Math.min(f.p[LA].v, f.p[RA].v) < .35) for (const s of [0, 1]) w[LA + s] = { ...w[LK + s], y: w[LK + s].y + .4 }; return w;
}
export async function ready(title: string, back: () => void): Promise<boolean> {
  stop(); app.innerHTML = `<main class="page mid"><h1>${title}</h1><div class="bar" style="width:220px"><i style="width:0"></i></div><p class="mut sm">Разреши камеру, когда телефон спросит. Видео остаётся на телефоне.</p></main>`; const here = app.querySelector<HTMLElement>('.bar i')!;
  try { await openCamera(); await loadModel(k => { here.style.width = `${k * 100}%`; }); if (!here.isConnected) { closeCamera(); return false; } wake(true); return true; } catch (e) {
    const n = (e as Error).name; closeCamera(); if (!here.isConnected) return false;
    const [h, p] = n === 'NotAllowedError' ? ['Нет доступа к камере', 'Закрой IRON, открой снова и нажми «Разрешить». Если вопроса нет, открой Настройки → Приложения → Safari → Камера и выбери «Спросить» или «Разрешить».'] : n === 'NotFoundError' || n === 'NotReadableError' ? ['Камера недоступна', 'Закрой другие приложения с камерой и попробуй ещё раз.'] : ['Не загрузилось', 'Для первого запуска нужен интернет. Проверь связь и попробуй ещё раз.'];
    app.innerHTML = `<main class="page mid"><h1>${h}</h1><p class="mut">${p}</p><button class="btn" id="again">Ещё раз</button><button class="btn ghost" id="back">Назад</button></main>`;
    app.querySelector('#again')!.addEventListener('click', () => location.reload()); app.querySelector('#back')!.addEventListener('click', back); return false;
  }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !app.querySelector('.stage')) return; wake(true); if (cameraLive()) video.play().catch(() => {}); else openCamera().catch(() => location.reload()); });
