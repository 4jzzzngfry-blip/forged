import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import '../../src/ui/style.css';
import './style.css';
import { cameraLive, closeCamera, grab, loadModel, openCamera, video } from './camera.ts';
import { LS, LW, RS, RW, clamp, mid, type Frame } from './body.ts';
import { demo, skeleton, type Map2 } from './draw.ts';
import { Bout, RIVALS, Reader, Rise, lap, rivalAt, rivalHp, strength, type Beat } from './fight.ts';
import { ico, type Icon } from './icons.ts';
import { Box, CUES, MOVES, Scanner, type Cue, type Ev, type MoveId } from './moves.ts';
import type { Ring } from './ring.ts';
import { day, level, save, store, streak } from './save.ts';
import { say, sfx, unlock } from './sound.ts';

document.body.insertAdjacentHTML('afterbegin', '<div class="glow"></div>');
const app = document.getElementById('app')!; app.className = 'app';
const $ = <T extends Element = HTMLElement>(s: string) => app.querySelector<T>(s)!;
const on = (s: string, f: () => void) => $(s).addEventListener('click', f);
const plural = (n: number, [a, b, c]: readonly string[]) => n % 100 > 10 && n % 100 < 20 ? c : n % 10 === 1 ? a : n % 10 > 1 && n % 10 < 5 ? b : c;
const DAYS = ['день', 'дня', 'дней'], IDS = Object.keys(MOVES) as MoveId[];
save.hp = save.hp > 0 ? Math.min(save.hp, rivalHp(save.boss)) : rivalHp(save.boss);
const fights = () => save.today[0] === day() ? save.today[1] : 0;
const name = (k: number) => rivalAt(k).name + (lap(k) > 1 ? ` ${'I'.repeat(Math.min(3, lap(k)))}` : '');
const bar = (k: number, label = '') => `<div class="bar"${label ? ` role="img" aria-label="${label}"` : ''}><i style="width:${clamp(k, 0, 1) * 100}%"></i></div>`;
let loop = 0;
const stop = () => { cancelAnimationFrame(loop); loop = 0; };
const run = (f: (t: number, dt: number) => void) => { stop(); let l = performance.now(); const g = (t: number) => { loop = requestAnimationFrame(g); f(t, Math.min(100, Math.max(0, t - l))); l = t; }; loop = requestAnimationFrame(g); };

/* ---------- Ринг: одна сцена на всё приложение ---------- */
let ring: Promise<Ring> | null = null;
const getRing = () => ring ??= import('./ring.ts').then(async m => { const r = new m.Ring(document.createElement('canvas')); await r.load(rivalAt(save.boss)); return r; }).catch(e => { ring = null; throw e; });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Вкладки, как в FORGED ---------- */
type Tab = 'fight' | 'train' | 'body' | 'progress';
const TABS: [Tab, string, Icon][] = [['fight', 'Бой', 'swords'], ['train', 'Тренировка', 'dumbbell'], ['body', 'Тело', 'person'], ['progress', 'Прогресс', 'trend']];
function page(tab: Tab, html: string) {
  stop(); closeCamera(); wake(false); scrollTo(0, 0);
  app.innerHTML = `<main class="page">${html}</main><nav class="nav four" aria-label="Разделы">${TABS.map(([id, t, i]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}"${id === tab ? ' aria-current="page"' : ''}>${ico(i, 22)}<span>${t}</span></button>`).join('')}</nav>`;
  app.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => b.addEventListener('click', () => SHOW[b.dataset.tab as Tab]()));
}
const top = (small: string, title: string, right = '') => `<header class="row between"><div class="grow"><p class="mut sm">${small}</p><h1>${title}</h1></div>${right}</header>`;

function home() {
  const h = new Date().getHours(), hi = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер', date = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase());
  const st = streak(), max = rivalHp(save.boss), hurt = save.hp < max;
  page('fight', `${top(date, hi, `<a class="ib" href="../" aria-label="Открыть план FORGED">${ico('house', 20)}</a><button class="ib" id="mute" aria-label="${save.mute ? 'Включить звук' : 'Выключить звук'}">${ico(save.mute ? 'off' : 'on', 20)}</button>`)}
    <section class="card hero foe"><div class="view" id="view"></div><div class="info"><div class="row between"><div><div class="sm" style="opacity:.85">Соперник ${save.boss % RIVALS.length + 1} из ${RIVALS.length}</div><h2>${name(save.boss)}</h2></div><div class="center"><b class="num" style="font-size:22px">${Math.ceil(save.hp / max * 100)}%</b><div class="xs" style="opacity:.85">${hurt ? 'ранен' : 'полон сил'}</div></div></div>${bar(save.hp / max, 'Силы соперника')}<button class="btn white" id="fight" style="min-height:62px;font:800 21px var(--head)">БОЙ</button></div></section>
    <button class="item tap" id="how"><span class="ico">${ico('shield')}</span><span class="body"><span class="ttl" style="display:block">Как драться</span><span class="tag">Удары, уклоны и блок за полминуты</span></span>${ico('next', 20)}</button>
    <div class="stats"><div class="card"><div class="num">${st}</div><div class="mut sm">${plural(st, DAYS)} подряд</div></div><div class="card"><div class="num">${save.wins}</div><div class="mut sm">${plural(save.wins, ['победа', 'победы', 'побед'])}</div></div></div>`);
  on('#mute', () => { save.mute = !save.mute; store(); home(); });
  on('#fight', () => { unlock(); if (save.taught) bout(); else how(true); }); on('#how', () => how(false));
  const v = $('#view');
  getRing().then(async r => {
    if (!v.isConnected) return; await r.load(rivalAt(save.boss)); if (!v.isConnected) return;
    v.append(r.canvas); r.solo(true); r.foe.reset(); r.size(v.clientWidth, v.clientHeight); r.foe.tired = 1 - save.hp / max;
    const far = r.eye.clone(), draw = (_: number, dt: number) => { r.foe.open(performance.now() % 7000 > 3800); r.foe.update(dt / 1000, far); r.frame(dt / 1000, { x: Math.sin(performance.now() / 2600) * .16, y: 0 }, []); };
    if (calm) { for (let i = 0; i < 30; i++) { r.foe.open(true); r.foe.update(.05, far); } r.frame(.05, { x: 0, y: 0 }, []); } else run(draw);
  }).catch(() => { if (v.isConnected) v.innerHTML = '<p class="mut sm center" style="padding:80px 24px">Телефон не смог показать ринг. Закрой другие вкладки и открой Арену снова.</p>'; });
}
/** Правила: три жеста, больше ничего учить не нужно */
function how(first: boolean) {
  const r = (i: Icon, a: string, b: string) => `<div class="item"><span class="ico">${ico(i)}</span><span class="body"><span class="ttl" style="display:block">${a}</span><span class="tag">${b}</span></span></div>`;
  stop(); app.innerHTML = `<main class="page" style="padding-bottom:calc(var(--bot) + 24px)">${top('Камера видит твои движения', 'Как драться', `<button class="ib" id="back" aria-label="Назад">${ico('x', 20)}</button>`)}
    <section class="stack">${r('swords', 'Бей, когда он раскрылся', 'Внизу появится серия: «Левой», «Правой»')}${r('left', 'От прямого уйди в сторону', 'Наклонись влево или вправо')}${r('down', 'От бокового присядь', 'Красный удар блок не держит')}${r('shield', 'Не успеваешь? Блок', 'Обе перчатки у лица')}</section>
    <section class="card stack"><h3>Подготовь место</h3><p class="mut sm">Поставь телефон вертикально на уровне груди и отойди на 2 метра. Вокруг должно быть свободно: бьёшь по воздуху, до телефона не дотягиваешься.</p><p class="mut sm">Видео не записывается и не уходит с телефона.</p></section>
    <button class="btn" id="ok">${first ? 'В бой' : 'Понятно'}</button></main>`;
  on('#back', home); on('#ok', () => { save.taught = true; store(); if (first) { unlock(); bout(); } else home(); });
}
function train() {
  page('train', `${top('Без соперника, на технику', 'Тренировка')}<section class="stack">${IDS.map(id => `<button class="item tap" data-id="${id}"><canvas class="demo"></canvas><span class="body"><span class="ttl" style="display:block">${id === 'box' ? 'Удары по целям' : MOVES[id].name}</span><span class="tag">${save.moves[id] ? `Рекорд: ${save.moves[id]!.reps}. Техника ${save.moves[id]!.last.at(-1) ?? 0}%` : `${secs(id)} секунд, подсказки голосом`}</span></span>${ico('play', 20)}</button>`).join('')}</section><p class="dim sm">Камера считает повторы и подсказывает, что исправить. Больно или кружится голова? Остановись.</p>`);
  const cvs = [...app.querySelectorAll<HTMLButtonElement>('[data-id]')]; cvs.forEach(x => x.addEventListener('click', () => { unlock(); drill(x.dataset.id as MoveId); }));
  const paint = (t: number) => cvs.forEach(x => demo(x.querySelector('canvas')!, x.dataset.id as MoveId, t / 2600 % 1, '#8FB4FF')); if (calm) paint(700); else run(paint);
}
const secs = (id: MoveId) => id === 'plank' || id === 'push' ? 40 : 60;
function progress() {
  const L = level(), all = RIVALS.map((r, i) => ({ r, i, at: save.boss - save.boss % RIVALS.length + i })), box = save.moves.box?.last.at(-1);
  page('progress', `${top('Твой путь к поясу', 'Прогресс')}
    <section class="card hero stack"><div class="row between"><div><div class="sm" style="opacity:.85">Уровень</div><div class="num" style="font-size:42px;line-height:1.1">${L.l}</div></div><div class="sm" style="opacity:.85">Ещё ${L.left} опыта</div></div><div class="bar" style="background:rgba(255,255,255,.2)"><i style="width:${L.k * 100}%;background:#fff"></i></div></section>
    <div class="stats"><div class="card"><div class="num">${save.wins}</div><div class="mut sm">${plural(save.wins, ['победа', 'победы', 'побед'])}</div></div><div class="card"><div class="num">${save.days.length}</div><div class="mut sm">${plural(save.days.length, ['день', 'дня', 'дней'])} с боями</div></div><div class="card"><div class="num">${streak()}</div><div class="mut sm">${plural(streak(), DAYS)} подряд</div></div><div class="card"><div class="num">${box ?? '–'}${box ? '%' : ''}</div><div class="mut sm">техника ударов</div></div></div>
    <section class="stack"><h2>Соперники</h2>${all.map(({ at }) => { const won = at < save.boss, now = at === save.boss; return `<div class="item ${won ? 'done' : ''}"${!won && !now ? ' style="opacity:.6"' : ''}><span class="ico">${ico(won ? 'trophy' : now ? 'swords' : 'lock')}</span><span class="body"><span class="ttl" style="display:block">${name(at)}</span><span class="tag">${won ? 'Побеждён' : now ? `Осталось сил: ${Math.ceil(save.hp / rivalHp(at) * 100)}%` : 'Откроется после предыдущего'}</span></span></div>`; }).join('')}</section>`);
}

/* ---------- Камера ---------- */
interface Stage { c: CanvasRenderingContext2D; map: Map2; unit: number; W: number; H: number; view: { x0: number; x1: number; y0: number } }
let lock: { release(): Promise<void> } | null = null;
function wake(yes: boolean) {
  if (yes) (navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l; }).catch(() => {}); else { lock?.release().catch(() => {}); lock = null; }
}
/** whole — показать весь кадр: лёжа тело занимает его в ширину */
function paint(cv: HTMLCanvasElement, whole = false): Stage {
  const r = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight, c = cv.getContext('2d')!;
  if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
  c.setTransform(r, 0, 0, r, 0, 0);
  const a = (video.videoWidth || 3) / (video.videoHeight || 4), s = whole ? Math.min(W / a, H) : Math.max(W / a, H), ox = (W - a * s) / 2, oy = (H - s) / 2;
  c.fillStyle = '#060D22'; c.fillRect(0, 0, W, H);
  if (video.readyState >= 2) { c.save(); c.translate(W, 0); c.scale(-1, 1); c.drawImage(video, ox, oy, a * s, s); c.restore(); }
  c.fillStyle = 'rgba(6,13,34,.5)'; c.fillRect(0, 0, W, H);
  return { c, map: q => [W - ox - q.x * s, oy + q.y * s], unit: s, W, H, view: { x0: (12 - ox) / s, x1: (W - 12 - ox) / s, y0: (120 - oy) / s } };
}
/** Загружает камеру и модель; при отказе объясняет, что сделать */
async function ready(): Promise<boolean> {
  stop();
  app.innerHTML = `<main class="page mid"><h1>Готовлю ринг</h1><div class="bar" style="width:220px"><i style="width:0"></i></div><p class="mut sm">Разреши камеру, когда телефон спросит. Видео остаётся на телефоне.</p></main>`;
  const here = $('.bar i');
  try {
    await openCamera();
    await loadModel(k => { here.style.width = `${k * 100}%`; });
    if (!here.isConnected) { closeCamera(); return false; }
    wake(true); return true;
  } catch (e) {
    const n = (e as Error).name; closeCamera();
    const [h, p] = n === 'NotAllowedError' ? ['Нет доступа к камере', 'Разреши камеру: закрой Арену, открой снова и нажми «Разрешить». Если вопроса нет, открой Настройки → Приложения → Safari → Камера и выбери «Спросить» или «Разрешить».'] : n === 'NotFoundError' || n === 'NotReadableError' ? ['Камера недоступна', 'Закрой другие приложения с камерой и попробуй ещё раз.'] : ['Не загрузилось', 'Для первого запуска нужен интернет. Проверь связь и попробуй ещё раз.'];
    app.innerHTML = `<main class="page mid"><h1>${h}</h1><p class="mut">${p}</p><button class="btn" id="again">Ещё раз</button><button class="btn ghost" id="back">На главную</button></main>`;
    on('#again', () => location.reload()); on('#back', home);
    return false;
  }
}
/** Маленькое окно с камерой: видно, что тело в кадре и как оно распознаётся */
function pip(cv: HTMLCanvasElement, f: Frame | undefined, ok: boolean) {
  const r = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight, c = cv.getContext('2d')!; if (cv.width !== Math.round(W * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
  c.setTransform(r, 0, 0, r, 0, 0); const a = (video.videoWidth || 3) / (video.videoHeight || 4), s = Math.max(W / a, H), ox = (W - a * s) / 2;
  c.fillStyle = '#0A1430'; c.fillRect(0, 0, W, H); if (video.readyState >= 2) { c.save(); c.globalAlpha = .55; c.translate(W, 0); c.scale(-1, 1); c.drawImage(video, ox, 0, a * s, s); c.restore(); }
  if (f) skeleton(c, f.p, q => [W - ox - q.x * s, q.y * s], 3, ok ? '#5B8CFF' : '#FFB454');
}

/* ---------- Бой ---------- */
interface Tally { id: MoveId; reps: number; sum: number; cues: Partial<Record<Cue, number>> }
const ROUNDS = 3, LEN = 60, REST = 20;
async function bout() {
  if (!await ready()) return;
  let r: Ring; try { r = await getRing(); await r.load(rivalAt(save.boss)); } catch { closeCamera(); app.innerHTML = '<main class="page mid"><h1>Ринг не открылся</h1><p class="mut">Закрой другие приложения и попробуй ещё раз. Тренировка работает и без ринга.</p><button class="btn" id="back">На главную</button></main>'; on('#back', home); return; }
  const max = rivalHp(save.boss), start = save.hp;
  app.innerHTML = `<main class="stage"><div class="red"></div>
    <div class="hud"><div class="card"><div class="hpb"><span>Ты</span><div class="bar meb"><i></i></div></div><div class="clock"><b class="num" role="timer"></b><span class="xs mut"></span></div><div class="hpb"><span>${name(save.boss)}</span><div class="bar foeb"><i></i></div></div></div><button class="ib x" aria-label="Закончить бой">${ico('x', 20)}</button></div>
    <div class="word" role="status"></div><div class="cue"></div><canvas class="pip"></canvas><div class="combo"><b class="num"></b><span class="sm">подряд</span></div>
    <section class="card brief"><div class="row between"><h2></h2><span class="mut sm sub"></span></div><p class="mut sm tipline"></p><b class="hint"></b></section><div class="three"></div></main>`;
  const stage = $('.stage'); stage.prepend(r.canvas); r.solo(false); r.foe.reset(); r.size(innerWidth, innerHeight);
  const word = $('.word'), cue = $('.cue'), pv = $<HTMLCanvasElement>('.pip'), red = $('.red'), brief = $('.brief'), three = $('.three'), combo = $('.combo');
  const b = new Bout(strength(save.boss), save.hp), body = new Reader(), cur: Tally = { id: 'box', reps: 0, sum: 0, cues: {} };
  let round = 1, mode: 'place' | 'count' | 'play' | 'end' = 'place', ok = 0, left = LEN, rest = 0, said = -1, f: Frame | undefined, lost = 0, slow = 0, pain = 0, after = 0, rise: Rise | null = null, sign = '', told = 0;
  const jab = [9, 9], base = r.eye.clone();
  const show = (t: string, c = '') => { word.textContent = t; word.className = 'word ' + c; void word.offsetWidth; word.classList.add('go'); };
  const setSign = (k: string, html: string) => { if (sign !== k) { sign = k; cue.innerHTML = html; } };
  const setText = (e: Element, t: string) => { if (e.textContent !== t) e.textContent = t; };
  const bars = () => { $('.meb i').style.width = `${b.me}%`; $('.foeb i').style.width = `${b.foe / max * 100}%`; r.foe.tired = 1 - b.foe / max; };
  const corner = () => { const w = (Object.entries(cur.cues) as [Cue, number][]).sort((x, y) => y[1] - x[1])[0]; return w ? `Совет угла: ${CUES[w[0]][1].toLowerCase()}.` : b.dodged < 3 ? 'Совет угла: жди замаха и уходи. После уклона он открыт.' : 'Совет угла: техника чистая, добавляй серии.'; };
  const prepare = () => { mode = 'place'; ok = 0; rest = round > 1 ? REST * 1000 : 0; said = -1; setSign('', ''); brief.hidden = false; setText($('.brief h2'), `Раунд ${round}`); setText($('.sub'), `из ${ROUNDS}`); setText($('.tipline'), round > 1 ? corner() : 'Встань боком вполоборота, перчатки у подбородка.'); if (round > 1) { b.me = Math.min(100, b.me + 25); r.foe.open(true); say(corner()); } bars(); };
  const beat = (e: Beat) => {
    const p = e.punch;
    if (p) {
      cur.reps++; cur.sum += p.score; jab[p.hand] = 0;
      if (p.cue) { cur.cues[p.cue] = (cur.cues[p.cue] ?? 0) + 1; if (performance.now() - told > 5000) { told = performance.now(); say(CUES[p.cue][0]); show(CUES[p.cue][0], 'warn'); } }
      const clean = e.kind === 'land', at = clean ? r.foe.head() : r.foe.fist(p.hand ? 0 : 1); at.z += .12; at.y -= .04;
      window.setTimeout(() => { r.foe.hit(p.hand ? -1 : 1, 0, clean ? .5 : .14); r.burst(at, clean ? 34 : 9); r.kick(clean ? .4 : .1); sfx.punch(clean); }, 60); navigator.vibrate?.(clean ? 30 : 10);
    }
    if (e.kind === 'warn') { r.foe.open(false); r.foe.strike(e.attack!, b.attack!.wind); sfx.warn(e.attack!.startsWith('hook')); }
    else if (e.kind === 'dodge') { slow = .55; r.foe.open(true); sfx.whoosh(); show('Уклон! Бей!', 'gold'); }
    else if (e.kind === 'open') r.foe.open(true);
    else if (e.kind === 'block') { sfx.punch(false); r.kick(.5); show('Блок'); }
    else if (e.kind === 'hurt') { pain = 1; sfx.hurt(); r.kick(1.4); show('Пропустил', 'bad'); navigator.vibrate?.(120); }
    else if (e.kind === 'combo') { show('Серия!', 'gold'); sfx.crit(); slow = .3; }
    else if (e.kind === 'down') { rise = new Rise(); r.floor = 1; sfx.crowd(); say('Нокдаун. Подними руки три раза', true); }
    else if (e.kind === 'ko') { r.foe.fall(true); r.kick(1.6); sfx.bell(); sfx.crowd(); show('НОКАУТ!', 'gold'); slow = 1.2; after = 3400; mode = 'end'; setSign('', ''); say('Нокаут! Победа', true); }
    else if (e.kind === 'lost') { r.floor = 1; sfx.bell(); show('Бой остановлен', 'bad'); after = 2200; mode = 'end'; setSign('', ''); }
    bars();
  };
  let done = false;
  const end = () => { if (done) return; done = true; stop(); removeEventListener('resize', size); save.hp = b.foe; finish([cur], start - b.foe, b.best, { ko: b.over === 'win', lost: b.over === 'loss', bout: b }); };
  const size = () => r.size(innerWidth, innerHeight); addEventListener('resize', size);
  on('.x', () => { if (cur.reps) end(); else { stop(); removeEventListener('resize', size); home(); } });
  prepare();
  run((_, ms) => {
    const dt = ms / 1000, g = grab(); if (g !== null) f = g;
    const need = f ? body.need(f) : 'Встань перед камерой', hits = g && !need ? body.update(g) : [];
    pip(pv, f, !need); slow = Math.max(0, slow - dt); const sp = slow ? .35 : 1;
    if (mode === 'place') {
      rest = Math.max(0, rest - ms); ok = need ? 0 : ok + ms; const h = need || (rest ? `Отдых: ${Math.ceil(rest / 1000)}` : 'Отлично, стой так'); if ($('.hint').textContent !== h) { setText($('.hint'), h); if (need) say(need); }
      if (ok > 1300 && !rest) { mode = 'count'; left = 3; brief.hidden = true; r.foe.open(false); }
    } else if (mode === 'count') {
      left -= dt / .85; const n = Math.ceil(left); if (n !== said) { said = n; three.textContent = n > 0 ? String(n) : ''; if (n > 0) sfx.tick(); }
      if (left <= 0) { mode = 'play'; left = LEN; b.bell(); sfx.bell(); show('БОЙ!', 'gold'); }
    } else if (mode === 'play') {
      lost = need ? lost + ms : 0;
      if (lost > 900) { setText(word, need); word.className = 'word bad hold'; say(need); }
      else {
        if (word.classList.contains('hold')) word.className = 'word';
        if (!b.down) left -= dt;
        for (const e of b.update(dt * sp, body)) beat(e);
        for (const p of hits) for (const e of b.punch(p)) beat(e);
        if (mode !== 'play') setSign('', '');
        else if (b.down && rise) { if (g && !need) rise.update(g); setSign(`d${rise.n}`, `<div class="sign heavy"><small>Нокдаун</small>Подними руки 3 раза<div class="pips" style="margin-top:12px">${[0, 1, 2].map(i => `<i class="${i < rise!.n ? 'on' : ''}"></i>`).join('')}</div></div>`); if (rise.n >= 3) { rise = null; b.rise(); r.floor = 0; r.foe.open(false); bars(); show('В бой!', 'gold'); sfx.bell(); } }
        else if (b.attack) { const a = b.attack, hook = a.kind.startsWith('hook'); setSign(a.kind + a.heavy, `<div class="sign ${a.heavy ? 'heavy' : ''}">${ico(hook ? 'down' : a.kind.endsWith('L') ? 'left' : 'right', 74, 2.6)}${hook ? 'Вниз' : 'Уклон'}${a.heavy ? '<small>блок не поможет</small>' : ''}</div>`); }
        else if (b.open && b.call.length) setSign(b.call.join('') + b.step, b.call.map((h, i) => `<span class="step ${i < b.step ? 'ok' : i === b.step ? 'now' : ''}">${h ? 'Правой' : 'Левой'}</span>`).join(''));
        else setSign('', '');
        if (!b.open && !b.attack && !b.down) r.foe.open(false);
        if (left <= 0 && mode === 'play') { sfx.bell(); if (++round > ROUNDS) { mode = 'end'; after = 1200; setSign('', ''); show('Гонг!'); } else prepare(); }
      }
    } else if ((after -= ms) <= 0) { end(); return; }
    // Тело игрока управляет камерой и перчатками
    const lk = need ? { x: 0, y: 0 } : { x: clamp(body.x, -1.3, 1.3) * .34, y: -clamp(body.y, -.2, 1.6) * .3 }, hands = [0, 1].map(h => { jab[h] += dt; const m = h ? 1 : -1, t = jab[h] / .26, k = Math.max(need ? 0 : body.ext[h] * .75, t < 1 ? Math.sin(t * Math.PI) : 0); let x = m * .2, y = -.27; if (f && !need) { const c = mid(f.p[LS], f.p[RS]), sw = Math.max(.05, Math.abs(f.p[LS].x - f.p[RS].x)), w = f.p[h ? RW : LW]; x = clamp(-(w.x - c.x) / sw * .34, m > 0 ? .06 : -.32, m > 0 ? .32 : -.06); y = -.27 + clamp(-(w.y - c.y) / sw, -1, 1.3) * .09; } return { x: x * (1 - k * .7), y: y * (1 - k) - .1 * k, k, roll: m * -.2 * (1 - k) }; });
    const heavy = !!b.attack?.heavy; r.foe.heavy = heavy; r.foe.update(dt * sp, base); r.frame(dt, lk, hands);
    pain = Math.max(0, pain - dt * 1.9); red.style.opacity = String(Math.max(pain, b.me < 30 && mode === 'play' ? .3 : 0)); pv.classList.toggle('hit', !!need);
    combo.classList.toggle('on', mode === 'play' && b.streak > 1); setText($('.combo b'), `×${b.streak}`);
    setText($('.clock b'), String(mode === 'play' || mode === 'end' ? Math.max(0, Math.ceil(left)) : LEN)); setText($('.clock span'), `Раунд ${Math.min(round, ROUNDS)}/${ROUNDS}`);
  });
}

/* ---------- Тренировка: одно упражнение ---------- */
async function drill(id: MoveId) {
  if (!await ready()) return;
  const m = MOVES[id], move = m.make(save.scan, 1 + Math.min(.5, save.wins * .05)), cur: Tally = { id, reps: 0, sum: 0, cues: {} };
  app.innerHTML = `<main class="stage"><canvas></canvas><div class="hud"><div class="card" style="grid-template-columns:minmax(0,1fr) auto"><b style="font:700 18px var(--head)">${id === 'box' ? 'Удары по целям' : m.name}</b><div class="clock"><b class="num" role="timer"></b></div></div><button class="ib x" aria-label="Закончить">${ico('x', 20)}</button></div>
    <div class="gauge" hidden><i></i></div><div class="word" role="status"></div><div class="combo count"><b class="num"></b><span></span></div>
    <section class="card brief"><div class="row"><canvas></canvas><div class="grow stack" style="gap:6px"><h2>${m.name}</h2><p class="mut sm">${m.how}</p></div></div><b class="hint"></b></section><div class="three"></div></main>`;
  const cv = $<HTMLCanvasElement>('.stage > canvas'), word = $('.word'), brief = $('.brief'), three = $('.three'), dcv = $<HTMLCanvasElement>('.brief canvas'), gauge = $('.gauge');
  let mode: 'place' | 'count' | 'play' = 'place', ok = 0, left = secs(id), combo = 0, best = 0, f: Frame | undefined, lost = 0, said = -1, done = false;
  const fx: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  const show = (t: string, c = '') => { word.textContent = t; word.className = 'word ' + c; void word.offsetWidth; word.classList.add('go'); };
  const event = (e: Ev, s: Stage) => {
    if (e.kind === 'miss') { combo = 0; sfx.miss(); show('Мимо', 'bad'); return; }
    if (e.kind === 'cue') { cur.cues[e.cue] = (cur.cues[e.cue] ?? 0) + 1; combo = 0; show(CUES[e.cue][0], 'warn'); say(CUES[e.cue][0]); return; }
    const top = e.score >= 92 && id !== 'plank'; cur.reps++; cur.sum += e.score; combo = e.score >= 70 ? combo + 1 : 0; best = Math.max(best, combo);
    if (id === 'box') sfx.punch(top); else if (id !== 'plank' || cur.reps % 5 === 0) sfx.hit(combo);
    const [x, y] = e.x !== undefined ? s.map({ x: e.x, y: e.y! }) : [s.W / 2, s.H * .42]; for (let k = 0; k < 14; k++) { const a = Math.random() * 6.3, v = .1 + Math.random() * .4; fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 1 }); }
    if (e.cue) { cur.cues[e.cue] = (cur.cues[e.cue] ?? 0) + 1; show(CUES[e.cue][0], 'warn'); say(CUES[e.cue][0]); } else { show(combo > 2 ? `Чисто ×${combo}` : 'Есть!', top ? 'gold' : ''); if (id !== 'box' && cur.reps % 5 === 0) say(String(cur.reps)); }
    navigator.vibrate?.(15);
  };
  const end = () => { if (done) return; done = true; stop(); finish(cur.reps || Object.keys(cur.cues).length ? [cur] : [], 0, best); };
  on('.x', () => { if (cur.reps) end(); else { stop(); train(); } }); say(`${m.name}. ${m.how}`, true);
  run((t, dt) => {
    const g = grab(); if (g !== null) f = g; const s = paint(cv, id === 'push' || id === 'plank'), c = s.c, need = f ? move.need(f) : 'Встань перед камерой';
    if (f) skeleton(c, f.p, s.map, s.unit * .009, mode === 'play' && need ? '#FFB454' : '#5B8CFF');
    if (mode === 'place') { demo(dcv, id, t / 2600 % 1, '#8FB4FF'); ok = need ? 0 : ok + dt; const h = need || 'Отлично, стой так'; if ($('.hint').textContent !== h) { $('.hint').textContent = h; if (need) say(need); } if (ok > 1300) { mode = 'count'; left = 3; brief.hidden = true; } }
    else if (mode === 'count') { left -= dt / 850; const n = Math.ceil(left); if (n !== said) { said = n; three.textContent = n > 0 ? String(n) : ''; if (n > 0) sfx.tick(); } if (left <= 0) { mode = 'play'; left = secs(id); sfx.bell(); $('.combo').classList.add('on'); gauge.hidden = false; } }
    else {
      lost = need ? lost + dt : 0;
      if (lost > 900) { word.textContent = need; word.className = 'word bad hold'; say(need); }
      else { if (word.classList.contains('hold')) word.className = 'word'; left -= dt / 1000; if (move instanceof Box) move.view = s.view; if (g && !need) for (const e of move.update(g)) event(e, s); }
      if (move instanceof Box) targets(move, s, t);
      $('.combo b').textContent = String(cur.reps); $('.combo span').textContent = plural(cur.reps, m.unit); $('.gauge i').style.height = `${move.gauge * 100}%`; if (left <= 0) { end(); return; }
    }
    c.fillStyle = '#8FB4FF'; for (const p of fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.t -= dt / 600; c.globalAlpha = Math.max(0, p.t); c.beginPath(); c.arc(p.x, p.y, 5 * Math.max(0, p.t) + 1, 0, 7); c.fill(); } c.globalAlpha = 1; for (let k = fx.length; k--;) if (fx[k].t <= 0) fx.splice(k, 1);
    $('.clock b').textContent = String(mode === 'play' ? Math.max(0, Math.ceil(left)) : secs(id));
  });
}
function targets(b: Box, s: Stage, t: number) {
  const c = s.c;
  if (b.target) {
    const q = b.target, [x, y] = s.map(q), r = q.r * s.unit, k = clamp((t - q.born) / q.life, 0, 1), col = q.hand ? '#FFB454' : '#5B8CFF';
    c.fillStyle = col + '55'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.lineWidth = 6; c.strokeStyle = col; c.stroke();
    c.fillStyle = col; c.beginPath(); c.arc(x, y, r * .42, 0, 7); c.fill();
    c.lineWidth = 7; c.strokeStyle = '#fff'; c.beginPath(); c.arc(x, y, r * 1.22, -1.57, -1.57 + 6.283 * (1 - k)); c.stroke();
  }
  if (b.bar) {
    const [, y] = s.map({ x: 0, y: b.bar.y }), k = (t - b.bar.born) / b.bar.life;
    c.fillStyle = `rgba(226,57,74,${.2 + k * .35})`; c.fillRect(0, 0, s.W, y); c.fillStyle = '#FF7A85'; c.fillRect(0, y - 7, s.W, 7);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '800 40px "Unbounded Variable"'; c.fillText('ВНИЗ!', s.W / 2, Math.max(190, y - 40));
  }
}

/* ---------- Итог ---------- */
function finish(tally: Tally[], dmg: number, combo: number, res?: { ko: boolean; lost: boolean; bout: Bout }) {
  closeCamera(); wake(false);
  if (!tally.length) { train(); return; }
  const reps = tally.reduce((n, t) => n + t.reps, 0), tech = reps ? Math.round(tally.reduce((n, t) => n + t.sum, 0) / reps) : 0, was = save.boss, ko = !!res?.ko;
  const xp = Math.round((res ? dmg / 4 + (res.bout.dodged + res.bout.blocked) * 2 : Math.min(60, reps * 1.5)) + tech / 3 + (ko ? 100 : 0)), l0 = level().l, cues: Partial<Record<Cue, number>> = {};
  for (const t of tally) {
    const b = save.moves[t.id] ??= { reps: 0, tech: 0, n: 0, cues: {}, last: [] };
    if (t.reps) { const s = Math.round(t.sum / t.reps); b.reps = Math.max(b.reps, t.reps); b.tech = Math.max(b.tech, s); b.last = [...b.last, s].slice(-10); b.n++; }
    for (const [k, n] of Object.entries(t.cues) as [Cue, number][]) { cues[k] = (cues[k] ?? 0) + n; b.cues[k] = (b.cues[k] ?? 0) + n; }
  }
  if (reps) { if (!save.days.includes(day())) save.days = [...save.days, day()].slice(-400); save.today = [day(), fights() + 1]; }
  save.xp += xp; if (ko) { save.wins++; save.boss++; save.hp = rivalHp(save.boss); }
  store();
  const worst = (Object.entries(cues) as [Cue, number][]).sort((a, b) => b[1] - a[1])[0], up = level().l > l0, tired = fights() >= 3;
  if (ko || up) sfx.win(); if (!ko) say(res?.lost ? 'Бой окончен' : `Техника ${tech} процентов`, true);
  const cell = (n: string | number, t: string) => `<div class="card"><div class="num">${n}</div><div class="mut xs">${t}</div></div>`;
  app.innerHTML = `<main class="page" style="padding-bottom:calc(var(--bot) + 24px)">${top(res ? name(was) : 'Тренировка', ko ? 'НОКАУТ!' : res?.lost ? 'Сегодня он сильнее' : res ? 'Бой окончен' : 'Готово!')}
    <section class="card hero row between"><div class="grow stack" style="gap:6px"><h2>${ko ? 'Победа твоя' : up ? `Уровень ${level().l}` : 'Чистая работа'}</h2><p class="sm" style="opacity:.88">${ko ? `Следующий: ${name(save.boss)}` : res ? `У соперника осталось ${Math.ceil(save.hp / rivalHp(save.boss) * 100)}% сил. Они не восстановятся` : `Засчитано: ${reps} ${plural(reps, MOVES[tally[0].id].unit)}`}</p>${ko && up ? `<p class="sm"><b>Новый уровень: ${level().l}</b></p>` : ''}</div><div class="dial" style="--v:${tech * 3.6}deg"><b class="num">${tech}%</b><span class="xs">техника</span></div></section>
    <div class="trio">${res ? cell(reps, 'ударов') + cell(res.bout.dodged, 'уклонов') + cell(`×${combo}`, 'лучшая серия') : cell(reps, plural(reps, MOVES[tally[0].id].unit)) + cell(`×${combo}`, 'чисто подряд') + cell(`+${xp}`, 'опыта')}</div>
    <section class="card stack"><h3>${tired ? 'На сегодня хватит' : worst ? 'Над чем поработать' : 'Техника чистая'}</h3><p class="mut sm">${tired ? 'Уже три захода за день. Мышцам нужен отдых, продолжим завтра.' : worst ? `${CUES[worst[0]][1]}.` : reps ? 'Ошибок не вижу. Так держать!' : 'Пока ни одного полного повтора. Попробуй медленнее.'}</p></section>
    <button class="btn" id="ok">Дальше</button>${tired ? '' : `<button class="btn ghost" id="more">${ko ? 'Следующий соперник' : res ? 'Реванш' : 'Ещё раз'}</button>`}</main>`;
  on('#ok', res ? home : train); if (!tired) on('#more', () => { unlock(); if (res) bout(); else drill(tally[0].id); });
}

/* ---------- Тело ---------- */
async function scan() {
  if (!await ready()) return;
  app.innerHTML = `<main class="stage"><canvas></canvas><button class="ib x" aria-label="Закрыть">${ico('x', 20)}</button><h1 class="scanh"></h1><div class="bar"><i></i></div></main>`; on('.x', body);
  const cv = $<HTMLCanvasElement>('canvas'), h = $('.scanh'), T = ['Встань прямо, целиком в кадр', 'Руки вверх, до конца', 'Присядь глубоко, как удобно, и замри'], s = new Scanner(); let f: Frame | undefined, told = -1;
  run(() => {
    const g = grab(); if (g !== null) f = g; const st = paint(cv); if (f) skeleton(st.c, f.p, st.map, st.unit * .009, '#5B8CFF');
    const need = f ? s.need(f) : 'Встань перед камерой'; if (need) { h.textContent = need; return; }
    if (told !== s.step) { told = s.step; if (told) sfx.crit(); say(T[told], true); } h.textContent = T[s.step]; if (g) s.update(f!); $('.bar i').style.width = `${s.hold * 100}%`;
    if (s.step === 3) { save.scan = s.result(day()); save.first ??= save.scan; save.xp += 50; store(); stop(); sfx.win(); body(); }
  });
}
function body() {
  const s = save.scan, z = save.first, stat = (n: string, k: number, w: string) => `<div class="stack" style="gap:7px"><div class="row between sm"><span class="mut">${n}</span><b>${w}</b></div>${bar(Math.max(.04, k))}</div>`;
  const depth = (k: number) => k <= 95 ? 'глубоко' : k <= 118 ? 'средне' : 'пока неглубоко', arm = (a: number) => a >= 160 ? 'до конца' : a >= 140 ? 'почти до конца' : 'есть куда расти';
  const diff = s ? Math.abs(s.armL - s.armR) : 0, grow = s && z && z.at !== s.at ? Math.round(z.squat - s.squat) : 0, used = IDS.filter(id => save.moves[id]?.last.length);
  page('body', `${top('Камера изучает, как ты двигаешься', 'Моё тело')}
    ${s ? `<section class="card stack" style="gap:16px">${stat('Присед', (175 - s.squat) / 100, depth(s.squat))}${stat('Левая рука вверх', s.armL / 175, arm(s.armL))}${stat('Правая рука вверх', s.armR / 175, arm(s.armR))}${diff >= 15 ? `<p class="mut sm">${s.armL < s.armR ? 'Левая' : 'Правая'} рука поднимается ниже. Разминай плечи плавно. Если больно, скажи тренеру или врачу.</p>` : ''}${grow >= 5 ? '<p class="sm"><b>С первого скана присед стал глубже</b></p>' : ''}<p class="dim sm">Упражнения подстроены под тебя.</p></section>` : `<section class="card hero stack"><h2>Скан за 20 секунд</h2><p class="sm" style="opacity:.88">Покажет, как глубоко ты приседаешь и как высоко поднимаешь руки. Упражнения подстроятся под тебя.</p></section>`}
    <button class="btn ${s ? 'ghost' : ''}" id="scan">${ico('scan', 20)}${s ? 'Сканировать снова' : 'Начать скан'}</button>
    ${used.length ? `<section class="stack"><h2>Техника</h2><div class="card stack" style="gap:18px">${used.map(id => { const b = save.moves[id]!, v = b.last.at(-1)!, w = (Object.entries(b.cues) as [Cue, number][]).sort((a, c) => c[1] - a[1])[0]; return `<div class="stack" style="gap:6px">${stat(id === 'box' ? 'Удары' : MOVES[id].name, v / 100, `${v}%`)}<p class="dim sm">Рекорд: ${b.reps} ${plural(b.reps, MOVES[id].unit)}${w ? `. Чаще всего: «${CUES[w[0]][0].toLowerCase()}»` : ''}</p></div>`; }).join('')}</div></section>` : ''}
    <p class="dim sm">Это игра, а не медицинская проверка. Больно или кружится голова? Остановись.</p>`);
  on('#scan', () => { unlock(); scan(); });
}
const SHOW: Record<Tab, () => void> = { fight: home, train, body, progress };

document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !app.querySelector('.stage')) return; wake(true); if (cameraLive()) video.play().catch(() => {}); else openCamera().catch(() => home()); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
home();
