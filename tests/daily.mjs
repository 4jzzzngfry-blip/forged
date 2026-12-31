// Проверка таймера, дневника, итогов недели и карточки прогресса: сборка в мобильном браузере. Запуск: npm run build && npm run test:e2e
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import assert from 'node:assert/strict';
process.env.LC_ALL ??= 'C.UTF-8'; // русские имена скачанных файлов
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = Number(process.env.PORT ?? 4184);
const SHOTS = process.env.SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const srv = createServer((q, r) => { const f = join('dist', q.url.split('?')[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': types[extname(f)] ?? 'text/plain' }).end(readFileSync(f)); });
await new Promise(r => srv.listen(PORT, r));
const URL_ = `http://localhost:${PORT}/`, dir = mkdtempSync(join(tmpdir(), 'forged-'));
const errors = [], outside = [];
const launch = async when => {
  const c = await chromium.launchPersistentContext(dir, { viewport: { width: Number(process.env.W ?? 390), height: Number(process.env.H ?? 844) }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', timezoneId: 'Europe/Moscow', acceptDownloads: true });
  await c.clock.install({ time: new Date(when) });
  const p = c.pages()[0] ?? await c.newPage();
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  p.on('request', r => { if (!r.url().startsWith(URL_) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  p.setDefaultTimeout(8000);
  return { c, p };
};
let step = 0;
const ok = t => console.log(`✓ ${++step}. ${t}`);
const latin = [];
const shot = async (p, n, full) => {
  await p.clock.runFor(700); await p.waitForTimeout(450);
  const wide = await p.evaluate(vw => [...document.querySelectorAll("#root button, #root .card, #root h1, .full button, .sheet button")].filter(x => x.offsetParent && x.getBoundingClientRect().right > vw + 1).map(x => x.textContent), p.viewportSize().width);
  assert.deepEqual(wide, [], `элементы за краем экрана: ${n}`);
  const t = await p.evaluate(() => document.body.innerText); latin.push(...(t.match(/\b[A-Za-z]{3,}\b/g) ?? []));
  const cut = await p.evaluate(() => [...document.querySelectorAll('h1,h2,h3,.ttl,.btn,.opt,.chip,.num')].filter(x => x.offsetParent && (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline')).map(x => x.textContent)); assert.deepEqual(cut, [], `обрезанный текст: ${n}`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: !!full });
};
const btn = (p, n, exact = true) => p.getByRole('button', { name: n, exact });
const close = p => p.locator('[role=dialog]').last().getByRole('button', { name: /^(Закрыть|Назад)$/ }).first().click();
const tab = async (p, n) => { const part = { 'Главная': 'Сегодня', 'Привычки': 'Привычки', 'Расписание': 'Расписание' }[n]; await p.locator('.nav').getByRole('button', { name: part ? 'Мой день' : n }).click(); if (part) await p.locator('.parts').getByRole('button', { name: part }).click(); };
const db = p => p.evaluate(() => new Promise(r => { const q = indexedDB.open('forged'); q.onsuccess = () => { const t = q.result.transaction(['kv', 'days']), o = {}; for (const k of ['meta', 'habits', 'schedule', 'goals', 'plan', 'log']) t.objectStore('kv').get(k).onsuccess = e => o[k] = e.target.result; t.objectStore('days').getAll().onsuccess = e => o.days = e.target.result; t.oncomplete = () => { q.result.close(); r(o); }; }; }));

let { c, p } = await launch('2027-01-01T17:30:00+03:00');
await p.goto(URL_ + '#day'); await p.getByText('начинается 4 января').waitFor(); await p.getByRole('tab', { name: 'Сегодня' }).click(); await btn(p, 'НАЧАТЬ МОЮ ТРАНСФОРМАЦИЮ').click(); await btn(p, 'Хочу ответить подробно').click();
for (let n = 0; n < 60 && await p.locator('.survey').count(); n++) {
  const s = p.locator('.survey'), q = (await s.locator('h1').textContent()).trim(), next = s.locator('.foot button').last();
  if (q.includes('тренировки')) { await s.locator('textarea').fill('каждый день зал в 8 утра и бокс с 18:00 до 19:30'); await next.click(); }
  else if (q.includes('Сколько тебе лет')) await s.locator('input').fill('17');
  else if (q.includes('отказаться')) await s.locator('.opt').nth(0).click();
  else if (await next.isDisabled()) { if (await s.locator('.opt').count()) await s.locator('.opt').first().click(); else await s.locator('.mid input, .mid textarea').first().fill('Тест'); }
  await next.click(); await p.waitForTimeout(15);
}
await p.clock.runFor(4000); await p.getByText('Цели этапа').first().waitFor(); await close(p);
const nowOf = () => p.locator('.now'); let now = nowOf();
await now.getByRole('heading', { name: 'Бокс' }).waitFor(); await now.getByText(/через/).waitFor(); await p.clock.runFor(4000); await shot(p, 'p1-home', true);
ok('Главная: ближайшая тренировка на первом экране');

await btn(now, 'Начать').click(); await p.getByRole('timer').waitFor(); assert.match(await p.getByRole('timer').textContent(), /^1:(30:00|29:5\d)$/);
await btn(p, 'Пауза').click(); const at = await p.getByRole('timer').textContent(); await p.clock.runFor(60000); assert.equal(await p.getByRole('timer').textContent(), at, 'пауза держит время'); await btn(p, 'Дальше').click(); await shot(p, 'p2-timer');
await close(p); await p.locator('.pill').waitFor(); await shot(p, 'p3-pill'); await p.reload(); await p.locator('.pill').waitFor(); ok('Таймер: пауза, свёрнутый вид, переживает перезапуск');
await p.clock.fastForward(91 * 60000); await p.clock.runFor(1500); await p.locator('.pill').click(); await p.getByText('время вышло', { exact: true }).waitFor(); await btn(p, 'Готово, отметить').click(); await p.waitForTimeout(300);
let d = await db(p); const box = d.schedule.find(x => x.title === 'Бокс'); assert.ok(d.days[0].sessions[box.id]); assert.equal(await p.locator('.pill').count(), 0); ok('Таймер закончился и отметил тренировку');

await btn(p, 'Как прошло: Бокс').first().click(); await p.getByRole('radio', { name: 'Тяжело' }).click(); await p.locator('.sheet textarea').fill('5 раундов в парах'); await shot(p, 'p4-diary'); await btn(p, 'Сохранить').click();
await p.getByText('Тяжело · 5 раундов в парах').first().waitFor(); ok('Дневник: нагрузка и заметка сохраняются');

for (let k = 0; k < 40; k++) { const b = p.locator('main [role=checkbox][aria-checked=false]'); if (!await b.count()) break; await b.first().click(); }
await p.locator('.party').waitFor(); await p.waitForTimeout(1500); await shot(p, 'p5-party'); await p.locator('.party').click(); await p.getByText('День закрыт на 100%').waitFor(); ok('День на 100%: поздравление с ракетой');

await tab(p, 'Привычки'); await p.locator('.item .body', { hasText: 'Время без телефона' }).first().click(); assert.equal(await p.getByText('Запустить таймер').count(), 0, 'сделанной привычке таймер не нужен'); await close(p);
await tab(p, 'Прогресс'); await p.getByText('выполнено сегодня, период только начался').waitFor();
const dl = p.waitForEvent('download'); await btn(p, 'Поделиться прогрессом').click(); const f = await dl; assert.ok(f.suggestedFilename().endsWith('.png'), f.suggestedFilename()); const png = readFileSync(await f.path()); assert.ok(png.length > 20000 && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1350); if (SHOTS) await f.saveAs(`${SHOTS}/p6-card.png`); ok('Карточка прогресса создаётся на устройстве');
await tab(p, 'Профиль'); await p.locator('.item', { hasText: 'Изменить план' }).first().click(); await btn(p, 'Пересобрать план').click(); await btn(p, 'Пересобрать').click(); await p.waitForTimeout(300); d = await db(p);
const nb = d.schedule.find(x => x.title === 'Бокс'); assert.equal(d.days.find(x => x.date === '2027-01-01').diary[nb.id].e, 4); ok('Пересборка плана сохраняет дневник');
await c.close();

({ c, p } = await launch('2027-01-02T08:10:00+03:00')); await p.goto(URL_ + '#day'); now = nowOf(); await now.getByText('Сейчас').waitFor(); await now.getByRole('heading', { name: 'Зал' }).waitFor(); await p.getByText('Прошлый раз').first().waitFor(); await btn(now, 'Готово').click(); await c.close();
({ c, p } = await launch('2027-01-03T17:00:00+03:00')); await p.goto(URL_ + '#day'); now = nowOf(); await btn(now, 'Готово').waitFor(); await c.close();
({ c, p } = await launch('2027-01-04T07:30:00+03:00')); await p.goto(URL_ + '#day'); await p.getByText('Итоги недели готовы').click(); await p.getByText('Лучший день').waitFor(); await shot(p, 'p7-recap'); await btn(p, 'Вперёд, новая неделя').click(); assert.equal(await p.getByText('Итоги недели готовы').count(), 0);
await tab(p, 'Прогресс'); assert.equal(await p.getByText(/п. п. ниже/).count(), 0); await btn(p, 'Раньше').click(); await p.getByText('плана выполнено').waitFor(); await p.getByText('Дневник тренировок').waitFor(); ok('Понедельник: итоги недели и честное сравнение');
await c.close();
assert.deepEqual(outside, []); assert.deepEqual(errors.filter(x => !/sw\.js/.test(x)), []);
assert.deepEqual([...new Set(latin)].filter(x => x !== 'FORGED'), []);
console.log('\nТаймер, дневник, итоги, карточка: всё пройдено'); process.exit(0);
