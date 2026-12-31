// Проверка старта с 1 января и своих тренировок: сборка в мобильном браузере. Запуск: npm run build && npm run test:e2e
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = Number(process.env.PORT ?? 4180);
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

let { c, p } = await launch('2026-12-31T00:58:00+03:00');
await p.goto(URL_ + '#day'); await p.getByText('Твоя новая версия начинается 4 января.').waitFor(); await p.getByText('3 января 2028').waitFor(); await shot(p, 's1-welcome', true);
await p.getByRole('tab', { name: 'Сегодня' }).click(); await p.getByText('30 декабря 2027').waitFor(); await p.getByRole('tab', { name: 'Другая дата' }).click(); await p.locator('input[type=date]').fill('2027-01-10'); await p.getByText('9 января 2028').waitFor();
await p.locator('input[type=date]').fill('2027-01-01'); await p.getByText('31 декабря 2027').waitFor(); ok('Старт: 4 января предложено само, даты можно менять');
await btn(p, 'НАЧАТЬ МОЮ ТРАНСФОРМАЦИЮ').click(); await btn(p, 'Хочу ответить подробно').click();
const seen = [];
for (let n = 0; n < 60 && await p.locator('.survey').count(); n++) {
  const s = p.locator('.survey'), q = (await s.locator('h1').textContent()).trim(), next = s.locator('.foot button').last(); seen.push(q);
  if (q.includes('тренировки')) {
    await s.locator('textarea').fill('люблю спорт'); await next.click(); await p.getByText('Не вижу времени').waitFor();
    await s.locator('textarea').fill('утром в 8 зал и бокс с 18:00 до 19:30'); await next.click();
    assert.equal(await s.locator('.card').count(), 2); assert.ok(await next.isDisabled(), 'без дней дальше нельзя');
    for (const i of [0, 1]) for (const d of ['Пн', 'Ср', 'Пт']) await s.locator('.card').nth(i).getByRole('button', { name: d, exact: true }).click();
    await btn(s, 'Добавить вручную').click(); await s.locator('.card').nth(2).locator('input').first().fill('Бег'); await btn(s.locator('.card').nth(2), 'Сб').click();
    await shot(p, 's2-slots', true);
  } else if (q.includes('Что ещё стоит')) { await s.locator('textarea').fill('репетитор по математике вт 16:00-17:30'); await btn(s, 'Разложить по расписанию').click(); await shot(p, 's3-extra'); }
  else if (q.includes('Сколько тебе лет')) await s.locator('input').fill('17');
  else if (await next.isDisabled()) { if (await s.locator('.opt').count()) await s.locator('.opt').first().click(); else await s.locator('.mid input, .mid textarea').first().fill('Тест'); }
  await next.click(); await p.waitForTimeout(30);
}
assert.ok(!seen.some(x => x.includes('раз в неделю'))); ok('Анкета: несколько тренировок в день своими словами и вручную');
await p.clock.runFor(4000); await p.getByText('Цели этапа').first().waitFor(); await shot(p, 's4-plan', true); await close(p);
await p.getByText('До старта').waitFor(); await p.getByText('1 день').first().waitFor(); await shot(p, 's5-countdown', true);
for (const x of ['Привычки', 'Расписание', 'Прогресс', 'Профиль']) { await tab(p, x); await shot(p, `s6-${x}`, true); if (x === 'Расписание') { await p.getByRole('tab', { name: '365 дней' }).click(); await shot(p, 's6-year', true); } if (x === 'Прогресс') for (const y of ['Месяц', 'Год']) await p.getByRole('tab', { name: y }).click(); }
let d = await db(p); const w = d.schedule.filter(x => x.category === 'workout' && !x.title.startsWith('Прогулка'));
assert.deepEqual(w.map(x => [x.title, x.start, x.duration, x.days.join('')]), [['Зал', '08:00', 60, '024'], ['Бокс', '18:00', 90, '024'], ['Бег', '18:00', 60, '5']]);
assert.equal(d.meta.startDate, '2027-01-01'); assert.ok(d.habits.every(h => h.from >= '2027-01-01')); assert.ok(d.schedule.some(x => x.fixed && x.title.startsWith('Репетитор')));
ok('31 декабря: обратный отсчёт, план готов, все вкладки открываются');
await c.close();
({ c, p } = await launch('2026-12-31T23:59:50+03:00')); await p.goto(URL_ + '#day'); await p.getByText('До старта').waitFor(); await p.clock.runFor(40000);
await p.waitForFunction(() => document.querySelector('.hero .num')?.textContent.startsWith('1/')); await shot(p, 's7-day1', true); ok('Полночь 1 января: день 1 начался сам');
await tab(p, 'Расписание'); for (const x of ['Зал', 'Бокс']) await p.getByRole('checkbox', { name: `Отметить занятие: ${x}` }).click(); ok('В первый день видны обе тренировки, каждая отмечается отдельно');
await tab(p, 'Профиль'); await p.locator('.item', { hasText: 'Изменить план' }).first().click(); await btn(p, 'Удалить: Бег').click(); await p.getByLabel('Расскажи своими словами').fill('плавание вс 10:00'); await btn(p, 'Разложить по расписанию').click(); await shot(p, 's8-tune', true);
await btn(p, 'Пересобрать план').click(); await btn(p, 'Пересобрать').click(); await p.waitForTimeout(400); d = await db(p);
assert.ok(d.schedule.some(x => x.title === 'Плавание' && x.days.join('') === '6') && !d.schedule.some(x => x.title === 'Бег'));
assert.equal(Object.keys(d.days.find(x => x.date === '2027-01-01').sessions).filter(i => d.schedule.some(x => x.id === i)).length, 2); ok('Тренировки меняются в профиле, отметки сохраняются');
const first = d.habits.map(h => h.from).sort()[0];
await p.locator('.item', { hasText: 'Настройки' }).first().click(); await p.locator('input[type=date]').fill('2027-01-05'); await btn(p, 'Изменить').click(); await close(p); await tab(p, 'Главная'); await p.getByText('4 дня').first().waitFor();
await btn(p, 'Не ждать, начать сегодня').click(); await btn(p, 'Начать сегодня').click(); await p.waitForFunction(() => document.querySelector('.hero .num')?.textContent.startsWith('1/')); await p.waitForTimeout(300); d = await db(p); assert.equal(d.habits.map(h => h.from).sort()[0], first); ok('Дату старта можно перенести вперёд и вернуть');
await tab(p, 'Расписание'); await p.getByText('Написать своё расписание').click(); const T = p.getByLabel('Расскажи о своём дне');
await T.fill('люблю спорт'); await btn(p, 'Собрать расписание').click(); await p.getByText('Не вижу времени').waitFor();
await T.fill('Встаю в 6:30, школа с 8 до 14:00, зал в 15:30 по пн ср и пт, бокс с 18:00 до 19:30 каждый день, английский в 20:00, завтра в 17 врач, спать в 11'); await btn(p, 'Собрать расписание').click();
await p.getByText('поставил будни').waitFor(); await shot(p, 's9-compose', true); await btn(p, 'Сохранить расписание').click(); await p.waitForTimeout(400); d = await db(p); await shot(p, 's10-week', true);
const it = t => d.schedule.filter(x => x.title === t).map(x => [x.category, x.start, x.duration, x.days?.join('') ?? x.date, !!x.fixed]);
assert.deepEqual(it('Зал'), [['workout', '15:30', 60, '024', false]]); assert.deepEqual(it('Бокс'), [['workout', '18:00', 90, '0123456', false]]); assert.deepEqual(it('Английский'), [['study', '20:00', 60, '01234', false]]);
assert.deepEqual(it('Врач'), [['personal', '17:00', 60, '2027-01-02', false]]); assert.deepEqual([d.plan.params.wake, d.plan.params.bed, d.meta.answers.busyStart, d.meta.answers.busyEnd], ['06:30', '23:00', '08:00', '14:00']);
await p.getByText('Написать своё расписание').click(); await p.getByLabel('Расскажи о своём дне').fill('бокс в 19:00 по вт и чт'); await btn(p, 'Собрать расписание').click(); await btn(p, 'Сохранить расписание').click(); await p.waitForTimeout(400); d = await db(p);
assert.deepEqual(it('Бокс'), [['workout', '19:00', 60, '13', false]]); assert.equal(it('Врач').length, 1); assert.equal(it('Зал').length, 1); ok('Расписание собирается из рассказа о дне и меняется новой фразой');
await c.close();
assert.deepEqual(outside, []); assert.deepEqual(errors.filter(x => !/sw\.js/.test(x)), []);
assert.deepEqual([...new Set(latin)].filter(x => x !== 'FORGED'), []);
console.log('\nСтарт с 1 января и свои тренировки: всё пройдено'); process.exit(0);
