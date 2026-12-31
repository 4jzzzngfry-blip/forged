// АРЕНА целиком: бот вместо модели двигает скелет, игра считает. Нужна сборка: npm run build
import assert from 'node:assert/strict';
import { createRequire } from 'node:module'; import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { build } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +(process.env.PORT ?? 4190), W = +(process.env.W ?? 390), H = +(process.env.H ?? 844), SHOTS = process.env.SHOTS, URL_ = `http://localhost:${PORT}/arena/`;
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', webmanifest: 'application/manifest+json', png: 'image/png', woff2: 'font/woff2' };
const srv = createServer(async (q, r) => { let u = decodeURI(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; try { const b = await readFile(new URL('../dist' + u, import.meta.url)); r.writeHead(200, { 'content-type': T[u.split('.').pop()] ?? 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(PORT);
const fig = (await build({ configFile: false, logLevel: 'error', build: { write: false, lib: { entry: new URL('../arena/src/figure.ts', import.meta.url).pathname, formats: ['iife'], name: 'FIG' } } }))[0].output[0].code;
const fake = `export const FilesetResolver={forVisionTasks:async()=>({})};export const PoseLandmarker={createFromOptions:async()=>({detectForVideo(v,t){const f=window.__bot?.(t);if(!f)return{landmarks:[],worldLandmarks:[]};const a=v.videoWidth/v.videoHeight;return{landmarks:[f.p.map(q=>({x:q.x/a,y:q.y,z:q.z,visibility:q.v}))],worldLandmarks:[f.w]}}})};`;
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], outside = [], latin = [];
const open = async (perm = true, o = {}) => {
  const c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, permissions: perm ? ['camera'] : [], serviceWorkers: 'block', ...o }), p = await c.newPage(); p.setDefaultTimeout(9000);
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && errors.push(m.text())); p.on('request', r => !r.url().startsWith(URL_) && !/^(data|blob):/.test(r.url()) && outside.push(r.url()));
  if (o.serviceWorkers !== 'allow') await p.route('**/assets/vision_bundle*.js', r => r.fulfill({ contentType: 'text/javascript', body: fake }));
  await p.addInitScript(fig + `;window.FIG=FIG;window.__say=[];speechSynthesis.speak=u=>__say.push(u.text);window.__move='stand';window.__bot=t=>{const m=window.__move;if(!m)return null;const S={squat:[2e3,{}],jack:[1100,{}],push:[2e3,{}],bad:[2e3,{knees:.5}]}[m];if(m==='stand')return FIG.frameOf(t,FIG.figure('jack',0),{cx:.66});if(m==='arms')return FIG.frameOf(t,FIG.figure('jack',.5,{feet:0}),{cx:.66});if(m==='low')return FIG.frameOf(t,FIG.figure('squat',.5,{depth:95}),{cx:.66});if(m==='half'){const f=FIG.frameOf(t,FIG.figure('jack',0),{cx:.66});for(const i of[25,26,27,28])f.p[i].v=.1;return f}if(m==='plank')return FIG.frameOf(t,FIG.figure('plank',0),{cx:.3});return FIG.frameOf(t,FIG.figure(m==='bad'?'squat':m,t/S[0]%1,S[1]),{cx:m==='push'?.3:.66})}`);
  return { c, p };
};
let n = 0; const ok = t => console.log(`✓ ${++n}. ${t}`);
const shot = async (p, k) => { latin.push(...((await p.evaluate(() => document.body.innerText)).match(/[A-Za-z]{3,}/g) ?? [])); const cut = await p.evaluate(w => [...document.querySelectorAll('h1,h2,p,button,.count b,.hud b')].filter(x => x.offsetParent && (x.getBoundingClientRect().right > w + 1 || x.getBoundingClientRect().left < -1 || x.scrollWidth > x.clientWidth + 2 && getComputedStyle(x).display !== 'inline')).map(x => x.textContent), W); assert.deepEqual(cut, [], `не помещается: ${k}`); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${k}.png` }); };
const move = (p, m) => p.evaluate(m => { window.__move = m; }, m), btn = (p, t) => p.getByRole('button', { name: t, exact: true }), sv = p => p.evaluate(() => JSON.parse(localStorage.getItem('arena-1')));

const main = async () => {
  const { c, p } = await open(); await p.goto(URL_); await p.getByRole('heading', { name: 'Лень' }).waitFor(); await p.waitForTimeout(300);
  const fits = await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1); assert.ok(fits, 'главная помещается на экран без прокрутки'); await shot(p, 'b1-home');
  await btn(p, 'БОЙ').click(); await shot(p, 'b2-intro'); await btn(p, 'Начать скан').click();
  await p.getByText('Встань прямо').waitFor(); await p.getByText('Руки вверх').waitFor(); await move(p, 'arms'); await shot(p, 'b3-scan'); await p.getByText('Присядь глубоко').waitFor(); await move(p, 'low');
  await p.getByRole('heading', { name: 'Моё тело' }).waitFor(); await shot(p, 'b4-body'); let s = await sv(p); assert.ok(Math.abs(s.scan.squat - 95) < 9 && s.scan.armL > 140, JSON.stringify(s.scan)); ok('Скан тела: три движения, результат сохранён');
  await btn(p, 'Назад').click(); await move(p, 'half'); await p.locator('nav button').nth(1).click(); await p.getByText('Отойди назад: не видно ног').waitFor(); await shot(p, 'b5-place'); await move(p, 'squat');
  await p.locator('.count.on').waitFor(); await p.waitForTimeout(7000); await shot(p, 'b6-squat'); const r = +(await p.locator('.count b').textContent()); assert.ok(r >= 2 && r <= 4, `приседов за 7 с: ${r}`);
  await move(p, 'bad'); await p.locator('.word', { hasText: 'Колени наружу' }).waitFor(); assert.ok((await p.evaluate(() => __say)).includes('Колени наружу'), 'подсказка голосом'); await shot(p, 'b7-cue');
  await move(p, ''); await p.waitForTimeout(1300); const t1 = await p.locator('.time').textContent(); await p.waitForTimeout(1300);
  await btn(p, 'Закончить бой').click(); await p.getByText('Над чем поработать').waitFor(); await p.getByText('направляй колени').waitFor(); await shot(p, 'b8-end'); assert.ok(+t1 > 0); s = await sv(p); assert.ok(s.hp < 700 && s.xp > 50 && s.days.length === 1); ok('Присед: счёт, урон, ошибка техники на экране и голосом');
  await btn(p, 'Дальше').click(); await p.reload(); assert.equal((await sv(p)).hp, s.hp); await p.getByText('1 день').waitFor(); ok('Прогресс и раненый босс сохраняются');
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('arena-1')); s.hp = 40; localStorage.setItem('arena-1', JSON.stringify(s)); }); await p.reload(); await move(p, 'jack'); await p.locator('nav button').nth(2).click();
  await p.getByRole('heading', { name: 'ПОБЕДА!' }).waitFor({ timeout: 20000 }); await p.waitForTimeout(500); await shot(p, 'b9-win'); await btn(p, 'Дальше').click(); await p.getByRole('heading', { name: 'Залипатель' }).waitFor(); await btn(p, 'Моё тело').click(); await p.getByText('Рекорд').first().waitFor(); await shot(p, 'b10-body'); ok('Победа открывает следующего босса'); await c.close();
};
const lying = async () => { const { c, p } = await open(); await p.goto(URL_); for (const [i, m] of [[3, 'push'], [4, 'plank']]) { await move(p, m); await p.locator('nav button').nth(i).click(); await p.locator('.count.on').waitFor(); await p.waitForTimeout(5200); const r = +(await p.locator('.count b').textContent()); assert.ok(r >= 2, `${m}: ${r}`); if (i === 3) await shot(p, 'b11-push'); await btn(p, 'Закончить бой').click(); await btn(p, 'Дальше').click(); } ok('Отжимания и планка сбоку'); await c.close(); };
const full = async () => { const { c, p } = await open(); await p.goto(URL_); await btn(p, 'БОЙ').click(); await btn(p, 'Сразу в бой').click(); await p.locator('.count.on').waitFor(); await p.waitForTimeout(2600); await shot(p, 'b12-box'); await p.getByText('2/3').waitFor({ timeout: 48000 }); await p.getByText(/Отдохни/).waitFor(); ok('Бой из трёх раундов: после раунда отдых'); await c.close(); };
const denied = async () => { const { c, p } = await open(false); await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; }); await p.goto(URL_); await p.locator('nav button').first().click(); await p.getByText('Нет доступа к камере').waitFor(); await shot(p, 'b13-denied'); await btn(p, 'На главную').click(); ok('Без доступа к камере понятно, что делать'); await c.close(); };
const off = async () => {
  const { c, p } = await open(true, { serviceWorkers: 'allow' }); await p.goto(URL_); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => { for (const k of await caches.keys()) if ((await (await caches.open(k)).keys()).length >= 15) return true; return false; }, null, { timeout: 20000 });
  await c.setOffline(true); await p.reload(); await p.locator('nav button').first().click(); await p.locator('.brief').waitFor({ timeout: 40000 }); ok('Без интернета: игра, настоящая модель и камера запускаются'); await c.close();
};
await Promise.all([main(), lying(), full(), denied(), off()]);
assert.deepEqual(outside, [], 'внешних запросов нет'); assert.deepEqual(errors.filter(x => !/INFO|XNNPACK|WebGL|gl_context|GL Driver|Graph successfully|inference_feedback|landmark_projection|OpenGL/i.test(x)), []); assert.deepEqual([...new Set(latin)].filter(x => x !== 'Safari'), []);
console.log('\nАРЕНА: всё пройдено'); process.exit(0);
