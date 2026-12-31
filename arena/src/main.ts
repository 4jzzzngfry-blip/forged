import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import './style.css';
import { bossAt, bossHp, bossSvg } from './boss.ts';
import { cameraLive, closeCamera, grab, loadModel, openCamera, video } from './camera.ts';
import { clamp, type Frame } from './body.ts';
import { demo, skeleton, type Map2 } from './draw.ts';
import { Box, CUES, MOVES, Scanner, type Cue, type Ev, type Move, type MoveId } from './moves.ts';
import { day, level, save, store, streak } from './save.ts';
import { say, sfx, unlock } from './sound.ts';

const app = document.getElementById('app')!;
const $ = <T extends Element = HTMLElement>(s: string) => app.querySelector<T>(s)!;
const on = (s: string, f: () => void) => $(s).addEventListener('click', f);
const plural = (n: number, [a, b, c]: readonly string[]) => n % 100 > 10 && n % 100 < 20 ? c : n % 10 === 1 ? a : n % 10 > 1 && n % 10 < 5 ? b : c;
const IDS = Object.keys(MOVES) as MoveId[];
if (!save.hp) save.hp = bossHp(save.boss);
const fights = () => save.today[0] === day() ? save.today[1] : 0;
let loop = 0;
const stop = () => { cancelAnimationFrame(loop); loop = 0; };
const run = (f: (t: number, dt: number) => void) => { stop(); let l = performance.now(); const g = (t: number) => { loop = requestAnimationFrame(g); f(t, Math.min(100, Math.max(0, t - l))); l = t; }; loop = requestAnimationFrame(g); };

/* ---------- Главный экран ---------- */
function home() {
  closeCamera(); wake(false);
  const L = level(), st = streak(), b = bossAt(save.boss);
  app.innerHTML = `<main class="home">
    <header><div class="lvl"><b>${L.l}</b><span><i style="width:${L.k * 100}%"></i></span></div>${st ? `<div class="pill">🔥 ${st} ${plural(st, ['день', 'дня', 'дней'])}</div>` : ''}<button class="ic" id="mute" aria-label="${save.mute ? 'Включить звук' : 'Выключить звук'}">${save.mute ? '🔇' : '🔊'}</button></header>
    <section class="boss"><p class="say">${b.line}</p><div class="mob">${bossSvg(save.boss)}</div><h1>${b.name}</h1><div class="hp"><i style="width:${save.hp / bossHp(save.boss) * 100}%"></i><span>${Math.ceil(save.hp)}</span></div></section>
    <button class="go" id="fight">БОЙ</button>
    <nav aria-label="Отдельные упражнения">${IDS.map(id => `<button data-id="${id}"><canvas></canvas><span>${MOVES[id].name}</span></button>`).join('')}</nav>
    <button class="link" id="body">Моё тело</button>
  </main>`;
  on('#mute', () => { save.mute = !save.mute; store(); home(); });
  on('#fight', () => { unlock(); if (save.scan) fight(plan()); else intro(); });
  on('#body', body);
  const cvs = [...app.querySelectorAll<HTMLButtonElement>('nav button')];
  cvs.forEach(x => x.addEventListener('click', () => { unlock(); fight([[x.dataset.id as MoveId, x.dataset.id === 'plank' || x.dataset.id === 'push' ? 40 : 60]]); }));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paint = (t: number) => cvs.forEach(x => demo(x.querySelector('canvas')!, x.dataset.id as MoveId, t / 2600 % 1, '#7FA6FF'));
  if (calm) { stop(); paint(700); } else run(paint);
}
/** Три раунда стоя, телефон переставлять не нужно */
const plan = (): [MoveId, number][] => { const k = fights() + save.wins; return [['box', 40], [k % 2 ? 'jack' : 'squat', 35], [k % 2 ? 'squat' : 'box', 40]]; };

/* ---------- Первый запуск ---------- */
function intro() {
  stop();
  app.innerHTML = `<main class="page mid"><canvas class="big"></canvas><h1>Сначала узнаю твоё тело</h1><p>Поставь телефон вертикально на стол или полку, отойди на 2 метра. Нужно 20 секунд: встань прямо, подними руки, присядь.</p><p class="dim">Видео не записывается и не уходит с телефона.</p><button class="go" id="ok">Начать скан</button><button class="link" id="skip">Сразу в бой</button><button class="link dim" id="back">Назад</button></main>`;
  on('#ok', () => { unlock(); scan(); }); on('#skip', () => { unlock(); fight(plan()); }); on('#back', home);
  run(t => demo($('canvas'), t % 5200 < 2600 ? 'jack' : 'squat', t / 2600 % 1));
}

/* ---------- Экран с камерой ---------- */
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
  c.fillStyle = '#070B1C'; c.fillRect(0, 0, W, H);
  if (video.readyState >= 2) { c.save(); c.translate(W, 0); c.scale(-1, 1); c.drawImage(video, ox, oy, a * s, s); c.restore(); }
  c.fillStyle = 'rgba(7,11,28,.5)'; c.fillRect(0, 0, W, H);
  return { c, map: q => [W - ox - q.x * s, oy + q.y * s], unit: s, W, H, view: { x0: (12 - ox) / s, x1: (W - 12 - ox) / s, y0: (120 - oy) / s } };
}
/** Загружает модель и камеру; при отказе объясняет, что сделать */
async function ready(): Promise<boolean> {
  stop();
  app.innerHTML = `<main class="page mid"><div class="mob">${bossSvg(save.boss)}</div><h1>Готовлю арену</h1><div class="hp"><i style="width:0"></i></div><p class="dim">Разреши камеру, когда телефон спросит. Видео остаётся на телефоне.</p></main>`;
  const here = $('.hp i');
  try {
    await openCamera();
    await loadModel(k => { here.style.width = `${k * 100}%`; });
    if (!here.isConnected) { closeCamera(); return false; }
    wake(true); return true;
  } catch (e) {
    const n = (e as Error).name; closeCamera();
    const [h, p] = n === 'NotAllowedError' ? ['Нет доступа к камере', 'Разреши камеру: закрой игру, открой снова и нажми «Разрешить». Если вопроса нет, открой Настройки → Приложения → Safari → Камера и выбери «Спросить» или «Разрешить».'] : n === 'NotFoundError' || n === 'NotReadableError' ? ['Камера недоступна', 'Закрой другие приложения с камерой и попробуй ещё раз.'] : ['Не загрузилось', 'Для первого запуска нужен интернет. Проверь связь и попробуй ещё раз.'];
    app.innerHTML = `<main class="page mid"><h1>${h}</h1><p>${p}</p><button class="go" id="again">Ещё раз</button><button class="link" id="back">На главную</button></main>`;
    on('#again', () => location.reload()); on('#back', home);
    return false;
  }
}

/* ---------- Скан ---------- */
async function scan() {
  if (!await ready()) return;
  app.innerHTML = `<main class="stage"><canvas></canvas><button class="ic x" aria-label="Закрыть">✕</button><div class="top"><h2 id="t"></h2></div><div class="bar"><i></i></div></main>`;
  on('.x', home);
  const cv = $<HTMLCanvasElement>('canvas'), T = ['Встань прямо, целиком в кадр', 'Руки вверх, до конца', 'Присядь глубоко, как удобно, и замри'];
  const s = new Scanner(); let f: Frame | undefined, told = -1;
  run(() => {
    const g = grab(); if (g !== null) f = g; const st = paint(cv);
    if (f) skeleton(st.c, f.p, st.map, st.unit * .009, '#4FE0FF');
    if (!f || s.need(f)) { $('#t').textContent = f ? s.need(f) : 'Встань перед камерой'; return; }
    if (told !== s.step) { told = s.step; if (told) sfx.crit(); say(T[told], true); }
    $('#t').textContent = T[s.step];
    if (g) s.update(f);
    $('.bar i').style.width = `${s.hold * 100}%`;
    if (s.step === 3) { save.scan = s.result(day()); save.first ??= save.scan; save.xp += 50; store(); stop(); sfx.win(); body(true); }
  });
}

/* ---------- Бой ---------- */
interface Tally { id: MoveId; reps: number; sum: number; cues: Partial<Record<Cue, number>> }
async function fight(rounds: [MoveId, number][]) {
  if (!await ready()) return;
  app.innerHTML = `<main class="stage"><canvas></canvas>
    <div class="hud"><div class="mob">${bossSvg(save.boss)}</div><div class="grow"><b>${bossAt(save.boss).name}</b><div class="hp"><i></i></div></div><b class="time" role="timer"></b><button class="ic x" aria-label="Закончить бой">✕</button></div>
    <div class="gauge"><i></i></div><div class="word" role="status"></div><div class="count"><b></b><span></span></div>
    <div class="brief"><canvas></canvas><h2></h2><p></p><b class="hint"></b></div><div class="three"></div></main>`;
  const cv = $<HTMLCanvasElement>('.stage > canvas'), hud = $('.hud .mob'), hp = $('.hud .hp i'), word = $('.word'), brief = $('.brief'), three = $('.three'), dcv = $<HTMLCanvasElement>('.brief canvas');
  const tally: Tally[] = [], start = save.hp, max = bossHp(save.boss);
  let i = 0, mode: 'place' | 'count' | 'play' = 'place', ok = 0, left = 0, combo = 0, top = 0, shake = 0, mood = 0, f: Frame | undefined, lost = 0, rest = 0, ended = false, said = -1;
  let move: Move, cur: Tally;
  const fx: { x: number; y: number; vx: number; vy: number; t: number; c: string; s?: string }[] = [];
  const show = (t: string, c = '') => { word.textContent = t; word.className = 'word ' + c; void word.offsetWidth; word.classList.add('pop'); };
  const setup = () => {
    const [id, sec] = rounds[i], m = MOVES[id];
    move = m.make(save.scan, 1 + Math.min(.5, save.wins * .05) + (i ? .08 : 0)); cur = { id, reps: 0, sum: 0, cues: {} }; tally.push(cur);
    mode = 'place'; ok = 0; left = sec; combo = 0; rest = i ? 12000 : 0; said = -1;
    brief.hidden = false; three.textContent = ''; $('.brief h2').textContent = m.name; $('.brief p').textContent = m.how; $('.count').classList.remove('on'); $('.gauge').classList.remove('on');
    say(`${m.name}. ${m.how}`, true);
  };
  const boss = () => { hp.style.width = `${clamp(save.hp / max, 0, 1) * 100}%`; };
  const burst = (x: number, y: number, n: number, c: string) => { for (let k = 0; k < n; k++) { const a = Math.random() * 6.3, v = .1 + Math.random() * .4; fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 1, c }); } };
  const event = (e: Ev, s: Stage) => {
    if (e.kind === 'miss') { combo = 0; sfx.miss(); show('Мимо', 'bad'); return; }
    if (e.kind === 'cue') { cur.cues[e.cue] = (cur.cues[e.cue] ?? 0) + 1; combo = 0; show(CUES[e.cue][0], 'bad'); say(CUES[e.cue][0]); return; }
    const m = MOVES[cur.id], crit = e.score >= 92 && cur.id !== 'plank';
    cur.reps++; cur.sum += e.score; combo = e.score >= 70 ? combo + 1 : 0; top = Math.max(top, combo);
    const dmg = Math.round(m.dmg * e.score / 100 * (1 + Math.min(combo, 15) * .06) * (crit ? 1.4 : 1));
    save.hp = Math.max(0, save.hp - dmg); boss(); shake = crit ? 1 : .5; mood = 260;
    if (cur.id !== 'plank' || cur.reps % 5 === 0) (crit ? sfx.crit : () => sfx.hit(combo))();
    const [x, y] = e.x !== undefined ? s.map({ x: e.x, y: e.y! }) : [s.W / 2, s.H * .42];
    burst(x, y, crit ? 22 : 11, crit ? '#FFD166' : '#5B8CFF'); fx.push({ x, y: y - 20, vx: 0, vy: -.09, t: 1, c: crit ? '#FFD166' : '#fff', s: `-${dmg}` });
    if (e.cue) { cur.cues[e.cue] = (cur.cues[e.cue] ?? 0) + 1; show(CUES[e.cue][0], 'warn'); say(CUES[e.cue][0]); }
    else { show(combo > 2 ? `Комбо ×${combo}` : crit ? 'Идеально!' : 'Есть!', crit ? 'gold' : ''); if (cur.id !== 'box' && cur.reps % 5 === 0) say(String(cur.reps)); }
    navigator.vibrate?.(crit ? 40 : 15);
  };
  const end = () => { if (ended) return; ended = true; stop(); finish(tally.filter(t => t.reps || Object.keys(t.cues).length), start - save.hp, top); };
  on('.x', () => { if (tally.some(t => t.reps)) end(); else { stop(); home(); } });
  setup(); boss();
  run((t, dt) => {
    const g = grab(); if (g !== null) f = g;
    const s = paint(cv, cur.id === 'push' || cur.id === 'plank'), c = s.c, need = f ? move.need(f) : 'Встань перед камерой';
    c.save();
    if (shake > .02) { c.translate((Math.random() - .5) * 16 * shake, (Math.random() - .5) * 16 * shake); shake *= .86; }
    if (f) skeleton(c, f.p, s.map, s.unit * .009, mode === 'play' && need ? '#FF9C5B' : combo > 4 ? '#FFD166' : '#4FE0FF');
    if (mode === 'place') {
      demo(dcv, cur.id, t / 2600 % 1); rest = Math.max(0, rest - dt);
      ok = need ? 0 : ok + dt;
      const h = need || (rest ? `Отдохни: ${Math.ceil(rest / 1000)}` : 'Отлично, стой так'); if ($('.hint').textContent !== h) { $('.hint').textContent = h; if (need) say(need); }
      if (ok > 1300 && !rest) { mode = 'count'; left = 3; brief.hidden = true; }
    } else if (mode === 'count') {
      left -= dt / 850; const n = Math.ceil(left);
      if (n !== said) { said = n; three.textContent = n > 0 ? String(n) : ''; if (n > 0) sfx.tick(); }
      if (left <= 0) { mode = 'play'; left = rounds[i][1]; sfx.go(); show('Бей!', 'gold'); $('.count').classList.add('on'); $('.gauge').classList.add('on'); }
    } else {
      lost = need ? lost + dt : 0;
      // Человек вышел из кадра: время стоит, пока он не вернётся
      if (lost > 900) { word.textContent = need; word.className = 'word bad'; say(need); }
      else {
        left -= dt / 1000;
        if (move instanceof Box) move.view = s.view;
        if (g && !need) for (const e of move.update(g)) event(e, s);
      }
      if (move instanceof Box) targets(move, s, t);
      $('.count b').textContent = String(cur.reps); $('.count span').textContent = plural(cur.reps, MOVES[cur.id].unit); $('.gauge i').style.height = `${move.gauge * 100}%`;
      if (save.hp <= 0) { end(); return; }
      if (left <= 0) { if (++i < rounds.length) { sfx.win(); setup(); } else { end(); return; } }
    }
    for (const p of fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.t -= dt / (p.s ? 900 : 600); c.globalAlpha = Math.max(0, p.t); c.fillStyle = p.c; if (p.s) { c.font = '900 44px "Unbounded Variable"'; c.textAlign = 'center'; c.fillText(p.s, p.x, p.y); } else { c.beginPath(); c.arc(p.x, p.y, 5 * p.t + 1, 0, 7); c.fill(); } }
    for (let k = fx.length; k--;) if (fx[k].t <= 0) fx.splice(k, 1);
    c.globalAlpha = 1; c.restore();
    mood = Math.max(0, mood - dt); hud.classList.toggle('hurt', mood > 0);
    $('.time').textContent = mode === 'play' ? String(Math.max(0, Math.ceil(left))) : `${Math.min(i + 1, rounds.length)}/${rounds.length}`;
  });
}
function targets(b: Box, s: Stage, t: number) {
  const c = s.c;
  if (b.target) {
    const q = b.target, [x, y] = s.map(q), r = q.r * s.unit, k = clamp((t - q.born) / q.life, 0, 1), col = q.hand ? '#FF9C5B' : '#4FA3FF';
    c.fillStyle = col + '55'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.lineWidth = 6; c.strokeStyle = col; c.stroke();
    c.fillStyle = col; c.beginPath(); c.arc(x, y, r * .42, 0, 7); c.fill();
    c.lineWidth = 7; c.strokeStyle = '#fff'; c.beginPath(); c.arc(x, y, r * 1.22, -1.57, -1.57 + 6.283 * (1 - k)); c.stroke();
  }
  if (b.bar) {
    const [, y] = s.map({ x: 0, y: b.bar.y }), k = (t - b.bar.born) / b.bar.life;
    c.fillStyle = `rgba(255,70,90,${.2 + k * .35})`; c.fillRect(0, 0, s.W, y); c.fillStyle = '#FF4F6A'; c.fillRect(0, y - 7, s.W, 7);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '900 46px "Unbounded Variable"'; c.fillText('ВНИЗ!', s.W / 2, Math.max(150, y - 40));
  }
}

/* ---------- Итог ---------- */
function finish(tally: Tally[], dmg: number, combo: number) {
  closeCamera(); wake(false);
  if (!tally.length) { home(); return; }
  const reps = tally.reduce((n, t) => n + t.reps, 0), tech = reps ? Math.round(tally.reduce((n, t) => n + t.sum, 0) / reps) : 0;
  const dead = save.hp <= 0, was = save.boss, xp = Math.round(dmg / 5 + tech / 2 + (dead ? 100 : 0)), l0 = level().l;
  const cues: Partial<Record<Cue, number>> = {};
  for (const t of tally) {
    const b = save.moves[t.id] ??= { reps: 0, tech: 0, n: 0, cues: {}, last: [] };
    if (t.reps) { const s = Math.round(t.sum / t.reps); b.reps = Math.max(b.reps, t.reps); b.tech = Math.max(b.tech, s); b.last = [...b.last, s].slice(-10); b.n++; }
    for (const [k, n] of Object.entries(t.cues) as [Cue, number][]) { cues[k] = (cues[k] ?? 0) + n; b.cues[k] = (b.cues[k] ?? 0) + n; }
  }
  if (reps) { if (!save.days.includes(day())) save.days = [...save.days, day()].slice(-400); save.today = [day(), fights() + 1]; }
  save.xp += xp; if (dead) { save.wins++; save.boss++; save.hp = bossHp(save.boss); }
  store();
  const worst = (Object.entries(cues) as [Cue, number][]).sort((a, b) => b[1] - a[1])[0], up = level().l > l0, tired = fights() >= 3;
  if (dead || up) sfx.win();
  say(dead ? `Победа! ${bossAt(was).name} повержен` : `Техника ${tech} процентов`, true);
  app.innerHTML = `<main class="page mid end">${dead ? Array.from({ length: 26 }, (_, k) => `<i class="conf" style="left:${k * 37 % 100}%;animation-delay:${k % 9 * .12}s;background:${['#FFD166', '#5B8CFF', '#fff', '#FF6FA5'][k % 4]}"></i>`).join('') : ''}
    <div class="mob ${dead ? 'dead' : ''}">${bossSvg(was, dead ? 'dead' : 'hurt')}</div><h1>${dead ? 'ПОБЕДА!' : 'Отличный бой'}</h1>
    <p class="dim">${dead ? `Дальше: ${bossAt(save.boss).name}` : `Урон ${dmg}. ${bossAt(save.boss).name} ослаблен и не восстановится`}</p>
    <div class="ring" style="--v:${tech * 3.6}deg"><b>${tech}%</b><span>техника</span></div>
    <div class="row3"><div><b>${reps}</b><span>повторов</span></div><div><b>×${combo}</b><span>комбо</span></div><div><b>+${xp}</b><span>опыта</span></div></div>
    ${up ? `<p class="gold">Новый уровень: ${level().l}</p>` : ''}
    <p class="tip">${tired ? 'Уже три боя за день. Мышцам нужен отдых, продолжим завтра.' : worst ? `<b>Над чем поработать:</b> ${CUES[worst[0]][1].toLowerCase()}.` : reps ? 'Ошибок в технике не вижу. Так держать!' : 'Пока ни одного полного повтора. Попробуй медленнее.'}</p>
    <button class="go" id="ok">Дальше</button></main>`;
  on('#ok', home);
}

/* ---------- Моё тело ---------- */
function body(fresh: boolean | Event = false) {
  stop(); closeCamera(); wake(false);
  const s = save.scan, z = save.first, now = fresh === true;
  const bar = (name: string, k: number, word: string) => `<div class="stat"><div><span>${name}</span><b>${word}</b></div><div class="hp"><i style="width:${clamp(k, .04, 1) * 100}%"></i></div></div>`;
  const depth = (k: number) => k <= 95 ? 'глубоко' : k <= 118 ? 'средне' : 'пока неглубоко', arm = (a: number) => a >= 160 ? 'до конца' : a >= 140 ? 'почти до конца' : 'есть куда расти';
  const diff = s ? Math.abs(s.armL - s.armR) : 0, grow = s && z && z.at !== s.at ? Math.round(z.squat - s.squat) : 0;
  const used = IDS.filter(id => save.moves[id]?.last.length);
  app.innerHTML = `<main class="page"><header><button class="ic" id="back" aria-label="Назад">←</button><h1>Моё тело</h1></header>
    ${s ? `<section class="card">${bar('Присед', (175 - s.squat) / 100, depth(s.squat))}${bar('Левая рука вверх', s.armL / 175, arm(s.armL))}${bar('Правая рука вверх', s.armR / 175, arm(s.armR))}
      ${diff >= 15 ? `<p class="tip">${s.armL < s.armR ? 'Левая' : 'Правая'} рука поднимается ниже. Разминай плечи плавно. Если больно, скажи тренеру или врачу.</p>` : ''}${grow >= 5 ? `<p class="gold">С первого скана присед стал глубже</p>` : ''}
      <p class="dim">Игра подстроила упражнения под тебя.</p></section>` : '<section class="card"><p>Скан покажет, как глубоко ты приседаешь и как высоко поднимаешь руки. Игра подстроит под это упражнения.</p></section>'}
    ${now ? '<button class="go" id="fight">В БОЙ</button>' : `<button class="go small" id="scan">${s ? 'Сканировать снова' : 'Сканировать тело'}</button>`}
    ${used.length ? `<h2>Техника</h2><section class="card">${used.map(id => { const b = save.moves[id]!, v = b.last[b.last.length - 1], w = (Object.entries(b.cues) as [Cue, number][]).sort((a, c) => c[1] - a[1])[0]; return bar(MOVES[id].name, v / 100, `${v}%`) + `<p class="dim">Рекорд: ${b.reps} ${plural(b.reps, MOVES[id].unit)}${w ? `. Чаще всего: «${CUES[w[0]][0].toLowerCase()}»` : ''}</p>`; }).join('')}</section>` : ''}
    <p class="dim small">Это игра, а не медицинская проверка. Больно или кружится голова — остановись.</p></main>`;
  on('#back', home);
  if (now) on('#fight', () => { unlock(); fight(plan()); }); else on('#scan', () => { unlock(); scan(); });
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !app.querySelector('.stage')) return; wake(true); if (cameraLive()) video.play().catch(() => {}); else openCamera().catch(() => home()); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
home();
