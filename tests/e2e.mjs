// Сквозная проверка собранного приложения в мобильном браузере. Запуск: npm run build && npm run test:e2e
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = Number(process.env.PORT ?? 4179);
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

let { c, p } = await launch('2027-01-04T09:00:00+03:00');
await p.goto(URL_ + '#day');
await p.getByText('Мы создали для тебя план').waitFor();
await p.getByText('3 января 2028').waitFor();
await shot(p, '01-welcome', true);
await p.getByLabel('Текст личного обещания').fill('Обещаю не сдаваться');
ok('Стартовый экран: даты и обещание');

await btn(p, 'НАЧАТЬ МОЮ ТРАНСФОРМАЦИЮ').click(); await btn(p, 'Хочу ответить подробно').click();
const A = { 'Как тебя зовут?': 'Алекс', 'Сколько тебе лет?': '16', 'Какие у тебя главные цели?': 'Выучить английский\nПробежать 5 км', 'важную цель': 'Собрать свой первый проект', 'через 365 дней?': 'Спокойным и сильным', 'частью твоей жизни': 'Читать перед сном' };
const P = { 'обычный день': ['Размеренный, есть запас времени'], 'свободного времени': ['1–2 часа'], 'сейчас занимаешься': ['Учёба'], 'изменить за следующие': ['Дисциплина', 'Физическая активность', 'Программирование', 'Сон и режим'], 'хочешь отказаться': ['Слишком много времени в телефоне', 'Позднее засыпание'], 'Занимаешься ли ты спортом': ['Да, регулярно'], 'Каким спортом': ['Единоборства', 'Бег'], 'раз в неделю': ['3 раза'], 'тренер?': ['Да, занимаюсь с тренером'], 'спортивному залу': ['Да'], 'навыки хочешь': ['Выносливость'], 'за раз': ['1 час'], 'Когда у тебя свободное': ['Вечером'], 'сейчас уделяешь': ['До 30 минут в день'], 'улучшить оценки': ['Да'], 'предметы': ['Математика'], 'языки хочешь': ['Английский'], 'изучать программирование': ['Да, с нуля'], 'готов уделять обучению': ['45 минут'] };
let n = 0, testedBack = false, reloaded = false;
for (; n < 60; n++) {
  const s = p.locator('.survey'); if (!await s.count()) break;
  const q = (await s.locator('h1').textContent()).trim(), next = s.locator('.foot button').last();
  const t = Object.entries(A).find(([k]) => q.includes(k)), o = Object.entries(P).find(([k]) => q.includes(k));
  if (t) await s.locator('.mid input, .mid textarea').first().fill(t[1]);
  else if (o) for (const x of o[1]) await s.locator('.opt', { hasText: x }).first().click();
  if (q.includes('ложишься')) await s.locator('input').fill('00:30');
  if (q.includes('Когда у тебя тренировки')) for (const d of ['Пн', 'Ср', 'Пт']) await btn(s, d).click();
  if (n === 6) await shot(p, '02-survey-goals'); if (q.includes('дисциплинированным')) await shot(p, '03-survey-scale');
  if (n === 4 && !testedBack) { testedBack = true; await next.click(); await btn(s, 'Назад').click(); assert.equal(await s.locator('.opt.on').count(), 1, 'ответ сохранён при возврате'); }
  if (n === 9 && !reloaded) { reloaded = true; await p.waitForTimeout(150); await p.reload(); await s.waitFor(); assert.equal((await s.locator('h1').textContent()).trim(), q); }
  await next.click();
}
ok(`Анкета: ${n} вопросов, «Назад» и перезапуск посреди анкеты не теряют ответы`);

await p.getByText('Создаю твой план').waitFor(); await p.clock.runFor(4000);
await p.getByText('Цели этапа').first().waitFor(); await shot(p, '04-plan');
for (const x of ['31–90', '91–180', '181–365']) { await p.getByRole('tab', { name: x }).click(); await p.getByText('Контроль прогресса').waitFor(); }
await close(p);
await p.getByText('Алекс').first().waitFor(); await p.getByText('/365').first().waitFor();
let d = await db(p);
assert.equal(d.meta.startDate, '2027-01-04'); assert.equal(d.plan.stages.length, 4); assert.equal(d.goals.length, 3);
ok(`План создан: привычек ${d.habits.length}, записей расписания ${d.schedule.length}, задач в запасе ${d.plan.stages.reduce((a, s) => a + s.pool.length, 0)}`);

const boxes = p.locator('main [role=checkbox]'); const total = await boxes.count();
await boxes.nth(0).click(); await boxes.nth(1).click(); await p.locator('main .ck.sq').first().click();
await shot(p, '05-home', true);
await btn(p, 'Добавить').click(); await p.locator('.sheet textarea').fill('Моя задача'); await btn(p, 'Добавить задачу').click();
await p.getByText('Моя задача').waitFor();
await btn(p, 'Действия с задачей: Моя задача').click(); await p.locator('.sheet textarea').fill('Моя задача 2'); await btn(p, 'Сохранить').click(); await p.getByText('Моя задача 2').waitFor();
await btn(p, 'Действия с задачей: Моя задача 2').click(); await btn(p, 'Удалить').click(); assert.equal(await p.getByText('Моя задача 2').count(), 0);
await btn(p, 'Заметка дня и день отдыха').click(); await p.locator('.sheet textarea').last().fill('Первый день'); await close(p);
ok(`Главная: отметки (${total} пунктов), добавление, правка и удаление задач, заметка`);

await tab(p, 'Привычки'); await btn(p, 'Создать').click();
await p.locator('.sheet input').first().fill('Гитара'); await btn(p, 'Создать привычку').click(); await p.getByText('Гитара').waitFor();
await p.getByRole('checkbox', { name: 'Отметить привычку: Гитара' }).click(); await shot(p, '06-habits');
await p.locator('.item .body', { hasText: 'Гитара' }).first().click(); await p.getByText('регулярность').waitFor(); await shot(p, '07-habit');
await btn(p, 'Изменить привычку').click(); await p.locator('.sheet input').first().fill('Гитара 10 минут'); await btn(p, 'Сохранить').click(); await p.getByText('Гитара 10 минут').first().waitFor();
await btn(p, 'Завершить привычку').click(); await btn(p, 'Завершить').click();
await p.getByRole('tab', { name: 'Завершённые' }).click(); await p.locator('.item', { hasText: 'Гитара' }).click(); await btn(p, 'Вернуть привычку').click(); await close(p);
await p.getByRole('tab', { name: 'Все' }).click(); await p.getByText('Гитара 10 минут').waitFor();
ok('Привычки: создание, отметка, история, правка, завершение, возврат');

await tab(p, 'Расписание'); await shot(p, '08-schedule', true); await btn(p, 'Добавить').click();
await p.locator('.sheet input').first().fill('Плавание'); await p.getByRole('tab', { name: 'Каждую неделю' }).click(); await btn(p, 'Добавить').last().click();
await p.getByText('Плавание').first().waitFor(); await p.getByRole('checkbox', { name: 'Отметить занятие: Плавание' }).click();
await btn(p, 'Тренировки').click(); await btn(p, 'Все').click();
await p.locator('.item .body', { hasText: 'Плавание' }).first().click(); await p.locator('.sheet input').first().fill('Бассейн'); await btn(p, 'Сохранить').click(); await p.getByText('Бассейн').first().waitFor();
let dl = p.waitForEvent('download'); await btn(p, 'Перенести в календарь телефона').click(); const ics = readFileSync(await (await dl).path(), 'utf8');
assert.ok(ics.includes('RRULE:FREQ=WEEKLY') && ics.includes('BEGIN:VALARM') && ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
await p.getByRole('tab', { name: 'Месяц' }).click(); await btn(p, 'Следующий месяц').click(); await p.getByText('Февраль 2027').waitFor(); await btn(p, 'Предыдущий месяц').click(); await shot(p, '09-month');
await p.getByRole('tab', { name: '365 дней' }).click(); await p.getByText('осталось').waitFor(); await shot(p, '10-year', true);
ok('Расписание: неделя, месяц, год, создание, правка, экспорт в календарь');

await tab(p, 'Прогресс'); await shot(p, '11-progress'); for (const x of ['Месяц', 'Год', 'Неделя']) await p.getByRole('tab', { name: x }).click();
await btn(p, 'Добавить цель').click(); await p.locator('.sheet textarea').fill('Новая цель теста'); await btn(p, 'Добавить цель').last().click();
await p.locator('.item', { hasText: 'Новая цель теста' }).click(); await btn(p, 'Отметить достигнутой').click(); await p.getByText('Цель достигнута: Новая цель теста').waitFor();
ok('Прогресс: периоды, цели, история');

await tab(p, 'Профиль'); await shot(p, '12-profile');
const row = t => p.locator('.item', { hasText: t }).first().click();
await row('Личная информация'); await p.locator('.sheet input').first().fill('Саша'); await btn(p, 'Сохранить').click();
await row('Мои ответы'); await p.getByText('Собрать свой первый проект').waitFor(); await close(p);
await row('Настройки'); await p.getByRole('switch', { name: 'Анимации' }).click(); await p.getByRole('switch', { name: 'Анимации' }).click(); await shot(p, '13-settings'); await close(p);
await row('Мой план'); await btn(p, 'Добавить').first().click(); await p.locator('.sheet textarea').fill('Своя цель этапа'); await btn(p, 'Добавить').last().click(); await p.getByText('Своя цель этапа').waitFor(); await close(p);
await row('Изменить план'); await btn(p, 'Финансовая грамотность').click(); await btn(p, 'Задач в день: больше').click(); await shot(p, '14-tune'); await btn(p, 'Пересобрать план').click(); await btn(p, 'Пересобрать').click();
await p.waitForTimeout(300); let e = await db(p);
assert.ok(e.plan.params.areas.includes('finance') && e.plan.stages[0].goals.some(g => g.title === 'Своя цель этапа'));
assert.ok(e.schedule.some(x => x.title === 'Бассейн') && e.habits.some(h => h.title === 'Гитара 10 минут'));
const day1 = x => x.days.find(y => y.date === '2027-01-04');
assert.deepEqual(day1(e).habits, day1(d = await db(p)).habits); assert.ok(Object.keys(day1(e).habits).length >= 3);
ok('Профиль: данные, ответы, настройки; пересборка плана сохраняет прогресс и своё');

await row('Данные и копии'); await shot(p, '15-data');
dl = p.waitForEvent('download'); await p.locator('.item', { hasText: 'Создать резервную копию' }).click(); const file = join(dir, 'copy.json'); await (await dl).saveAs(file);
dl = p.waitForEvent('download'); await p.locator('.item', { hasText: 'История в таблицу' }).click(); assert.ok(readFileSync(await (await dl).path(), 'utf8').includes('Первый день'));
await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500);
await c.close();
ok('Резервная копия и таблица созданы');

// Полный перезапуск, сервер выключен = нет интернета, прошло 10 дней
await new Promise(r => { srv.closeAllConnections(); srv.close(r); });
({ c, p } = await launch('2027-01-14T18:30:00+03:00'));
await p.goto(URL_ + '#day'); await p.getByText('Саша').first().waitFor(); await p.getByText('С возвращением!').waitFor(); await shot(p, '16-return');
assert.ok((await p.locator('.hero .num').first().textContent()).startsWith('11'));
e = await db(p); assert.equal(Object.keys(day1(e).habits).length, Object.keys(day1(d).habits).length); assert.equal(e.days.filter(x => x.snap).length, 10);
ok('Перезапуск без интернета через 10 дней: данные на месте, день 11, прогресс не обнулён');

await p.evaluate(() => scrollTo(0, 0)); await p.clock.setFixedTime(new Date('2027-01-15T00:00:05+03:00')); await p.clock.runFor(16000);
await p.waitForFunction(() => document.querySelector('.hero .num').textContent.startsWith('12')); ok('Полночь: день переключился сам, без перезапуска');
await c.close();
({ c, p } = await launch('2027-02-03T10:00:00+03:00')); await p.goto(URL_ + '#day'); await p.getByText('Этап 2 начинается').waitFor(); await shot(p, '17-stage'); await btn(p, 'Продолжить путь').click(); ok('Переход на этап 2 на 31-й день');
await c.close();
({ c, p } = await launch('2028-01-04T10:00:00+03:00')); await p.goto(URL_ + '#day'); await btn(p, 'Продолжить путь').click(); await p.getByText('Год пройден').waitFor(); await shot(p, '18-finish');
for (const x of ['Привычки', 'Расписание', 'Прогресс', 'Профиль', 'Главная']) { await tab(p, x); await shot(p, `fin-${x}`); }
await btn(p, 'Начать новые 365 дней').click(); await btn(p, 'Начать новый год').click(); await p.waitForFunction(() => document.querySelector('.hero .num')?.textContent.startsWith('1/')); ok('Финиш на 366-й день и новый круг');

// Сброс и восстановление
await tab(p, 'Профиль'); await btn(p, 'Стереть все данные').click(); await btn(p, 'Продолжить').click(); await btn(p, 'Стереть всё').click(); await btn(p, 'НАЧАТЬ МОЮ ТРАНСФОРМАЦИЮ').waitFor();
let ch = p.waitForEvent('filechooser'); await btn(p, 'Восстановить из резервной копии').click(); await (await ch).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); await p.getByText('создан не приложением FORGED').waitFor();
ch = p.waitForEvent('filechooser'); await btn(p, 'Восстановить из резервной копии').click(); await (await ch).setFiles(file); await btn(p, 'Восстановить').click();
await p.locator('.nav').waitFor(); await p.waitForTimeout(300); e = await db(p); assert.equal(e.meta.answers.name, 'Саша'); assert.deepEqual(day1(e).habits, day1(d).habits);
ok('Сброс и восстановление из копии; чужой файл отклонён');
await c.close();

// Повторная анкета
({ c, p } = await launch('2027-01-20T10:00:00+03:00'));
await p.goto(URL_ + '#day'); await tab(p, 'Профиль'); await row('Пройти анкету заново'); await btn(p, 'Начать').click();
for (let i = 0; i < 60 && await p.locator('.survey').count(); i++) await p.locator('.survey .foot button').last().click();
await p.clock.runFor(4000); await p.getByText('Цели этапа').first().waitFor(); await p.waitForTimeout(300); e = await db(p);
assert.deepEqual(day1(e).habits, day1(d).habits); assert.equal(e.meta.startDate, '2027-01-04'); ok('Повторная анкета обновляет план и сохраняет историю');
await c.close();

assert.deepEqual(outside, [], 'внешних запросов нет'); ok('Ни одного запроса к внешним серверам');
const real = errors.filter(x => !/ERR_CONNECTION_REFUSED|Failed to fetch|sw\.js/.test(x)); assert.deepEqual(real, []);
const en = [...new Set(latin)].filter(x => !['FORGED', 'CSV', 'ICS', 'Excel', 'Google', 'README'].includes(x)); assert.deepEqual(en, [], 'английские слова в интерфейсе'); ok('Ошибок в консоли нет, интерфейс на русском');
console.log('\nВсе проверки пройдены');
process.exit(0);
