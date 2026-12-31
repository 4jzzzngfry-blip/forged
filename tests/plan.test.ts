import assert from 'node:assert/strict';
import { bedTargets, buildGoals, buildHabits, buildPlan, buildSchedule, deriveParams, findSlot, generateTasks, ownTraining, pickDays, trainingRamp } from '../src/core/plan.ts';
import { addDays, dayNumber, endDate, stageOf, toMin } from '../src/core/dates.ts';
import { QUESTIONS } from '../src/data/questions.ts';

import { parseDay, parseSlots } from '../src/core/slots.ts';

const start = '2027-01-01';
const c = (...v: string[]) => ({ v });
const base = { name: 'Тест', age: '15', goals: 'раз\nдва', dayType: c('packed'), free: c('90'), occupation: c('study'), areas: c('discipline', 'strength', 'languages'), quit: c('phone', 'late'), sportNow: c('yes'), sports: c('martial', 'gym'), sportFreq: c('3'), coach: c('no'), gym: c('no'), sportMin: c('60'), wake: '07:00', bed: '00:30', busyStart: '08:30', busyEnd: '15:00', trainAt: { days: [0, 2, 4], time: '18:00' }, freeAt: c('evening'), studyNow: c('0'), selfDisc: 5, schedEase: 3, grades: c('yes'), subjects: c('math'), langs: c('en'), code: c('no'), studyMin: c('45'), mainGoal: 'Стать сильнее', keyHabit: 'Читать' };

assert.equal(endDate(start), '2027-12-31');
assert.equal(dayNumber(start, start), 1);
assert.equal(dayNumber('2027-03-01', addDays('2027-03-01', 364)), 365);
assert.deepEqual([30, 31, 90, 91, 180, 181].map(stageOf), [1, 2, 2, 3, 3, 4]);

// Отбой: 00:30 → 22:00 для подростка (9 часов сна), плавно
assert.deepEqual(bedTargets(deriveParams(base), 15), ['23:40', '22:50', '22:00', '22:00']);
assert.equal(findSlot([[1000, 1100]], 1050, 30, 400, 1300), 1100);
assert.deepEqual(pickDays(3, [0, 1, 2, 3, 4, 5]), [0, 2, 4]);

const pick = <T,>(x: T[], n: number) => x[n % x.length];
let checked = 0, own = 0;
/** Перебор случайных анкет: план обязан быть корректным для любых ответов */
for (let i = 0; i < 1500; i++) {
  const a: any = {};
  for (const q of QUESTIONS) {
    const r = Math.floor(Math.random() * 1e6);
    if (q.type === 'number') a[q.id] = String(7 + r % 94);
    else if (q.type === 'scale') a[q.id] = q.min! + r % (q.max! - q.min! + 1);
    else if (q.type === 'time') a[q.id] = `${String(r % 24).padStart(2, '0')}:${pick(['00', '30'], r)}`;
    else if (q.type === 'slots') {
      const some = () => [0, 1, 2, 3, 4, 5, 6].filter(() => Math.random() < .4), one = [r % 7];
      const at = q.id === 'trainAt' ? [6, 17] : [12, 20]; // свои занятия в тесте не накладываются друг на друга
      a[q.id] = { days: some(), time: `${String(r % 24).padStart(2, '0')}:15`, slots: r % 2 ? [] : at.slice(0, 1 + r % 4 / 2).map((h, k) => ({ id: `${k}`, name: 'Своё', days: [...new Set([...some(), ...one])], time: `${String(h).padStart(2, '0')}:00`, min: 60 + r % 60 })) };
    }
    else if (q.options) a[q.id] = { v: q.type === 'single' ? [pick(q.options, r).v] : q.options.filter(() => Math.random() < .35).map(x => x.v), own: q.own && r % 3 === 0 ? 'своё' : '' };
    else a[q.id] = r % 2 ? 'текст' : '';
  }
  const p = deriveParams(a), plan = buildPlan(p, a, i), h = buildHabits(p, a, start), s = buildSchedule(p, a);
  assert.equal(plan.stages.length, 4);
  assert.ok(h.length >= 2 && h.length <= 8);
  assert.equal(new Set(h.map(x => x.key)).size, h.length);
  for (const r of trainingRamp(p, a)) assert.ok(r.n <= 5 && r.min <= 90, 'безопасная нагрузка');
  if (Number(a.age) < 18) for (const r of trainingRamp(p, a)) assert.ok(r.min <= 75);
  for (const x of s) { assert.match(x.start, /^\d\d:\d\d$/); assert.ok(x.duration > 0); assert.ok(x.days!.length); }
  // Свои тренировки попадают в расписание без изменений, лишних план не добавляет
  const mine = ownTraining(a);
  if (mine.length) { const w = s.filter(x => x.category === 'workout' && !x.title.startsWith('Прогулка')); assert.deepEqual(w.map(x => [x.title, x.start, x.duration, x.days]), mine.map(x => [x.name, x.time, x.min, x.days])); own++; }
  // Занятия одного дня не пересекаются
  for (const st of [1, 2, 3, 4]) for (let d = 0; d < 7; d++) {
    const it = s.filter(x => !x.fixed && x.category !== 'reminder' && (!x.stage || x.stage === st) && x.days!.includes(d)).map(x => [toMin(x.start), toMin(x.start) + x.duration]).sort((x, y) => x[0] - y[0]);
    for (let k = 1; k < it.length; k++) assert.ok(it[k][0] >= it[k - 1][1], 'пересечение занятий');
  }
  if (i < 60) for (let d = 1; d <= 365; d++) {
    const t = generateTasks(plan, start, addDays(start, d - 1));
    assert.ok(t.length >= 1 && t.length <= 7);
    assert.equal(new Set(t.map(x => x.id)).size, t.length);
    assert.ok(t.every(x => x.title && !x.title.includes('undefined')));
    checked++;
  }
  assert.ok(!JSON.stringify([plan, h, s]).includes('undefined'));
}
const p = deriveParams(base), plan = buildPlan(p, base, 5);
assert.deepEqual(generateTasks(plan, start, '2027-05-05'), generateTasks(plan, start, '2027-05-05'), 'день стабилен');
assert.deepEqual(buildGoals(base).map(g => g.title), ['Стать сильнее', 'раз', 'два']);
assert.ok(!buildSchedule(p, base).some(x => x.title === 'Тренажёрный зал'), 'без зала — тренировка дома');
if (process.argv.includes('-v')) { console.log(buildSchedule(p, base).filter(x => (x.stage ?? 1) === 1).map(x => `${x.start} ${x.duration} ${x.days} ${x.title}`).join('\n')); console.log(buildHabits(p, base, start).map(h => h.from + ' ' + h.title + ' | ' + h.levels![0]).join('\n')); for (let d = 1; d < 8; d++) console.log(d, generateTasks(plan, start, addDays(start, d - 1)).map(t => t.title)); }
assert.ok(own > 300);
const say = (t: string) => parseSlots(t).map(x => `${x.name} ${x.days.join('')} ${x.time} ${x.min}`);
for (const [t, ...want] of [
  ['По будням зал в 8 утра и бокс в 18:00', 'Зал 01234 08:00 60', 'Бокс 01234 18:00 60'],
  ['бокс в 18:00 по пн, ср и пт, зал в 8:00 по вт и чт', 'Бокс 024 18:00 60', 'Зал 13 08:00 60'],
  ['у меня 2 трени в день: в 8 и в 18', 'Тренировка  08:00 60', 'Тренировка  18:00 60'],
  ['утром зал вечером бокс', 'Зал  08:00 60', 'Бокс  18:00 60'],
  ['Каждый день кроме воскресенья в 7:00 бег, в 19.30 борьба полтора часа', 'Бег 012345 07:00 60', 'Борьба 012345 19:30 90'],
  ['зал с 8 до 10 утра, борьба с 6 до 8 вечера пн-пт', 'Зал 01234 08:00 120', 'Борьба 01234 18:00 120'],
  ['Плавание в восемь утра и футбол в шесть вечера каждый день', 'Плавание 0123456 08:00 60', 'Футбол 0123456 18:00 60'],
  ['зал в 10 часов на 2 часа с понедельника по пятницу', 'Зал 01234 10:00 120'],
  ['Репетитор по математике вт 16:00-17:30', 'Репетитор по математике 1 16:00 90'],
  ['люблю спорт'],
]) assert.deepEqual(say(t), want, t);
const day = (t: string) => { const r = parseDay(t, '2027-01-04'); return [r.wake ?? '', r.bed ?? '', r.busy?.join('-') ?? '', ...r.slots.map(x => `${x.kind} ${x.name} ${x.date ?? x.days.join('')} ${x.time} ${x.min}`)]; };
assert.deepEqual(day('Встаю в 7, школа с 8:30 до 15:00, в 16 английский, в 18 бокс, ложусь спать в 23'), ['07:00', '23:00', '08:30-15:00', 'study Английский 01234 16:00 60', 'workout Бокс 01234 18:00 60']);
assert.deepEqual(day('просыпаюсь в 6:30\nучёба с 8 до 14\nзал в 16:00 пн ср пт\nуроки в 20:00 на 1 час\nотбой в 22:30'), ['06:30', '22:30', '08:00-14:00', 'workout Зал 024 16:00 60', 'study Уроки 01234 20:00 60']);
assert.deepEqual(day('по выходным встаю в 10, футбол в 12. Уроки в 20:00'), ['', '', '', 'workout Футбол 56 12:00 60', 'study Уроки 01234 20:00 60']);
assert.deepEqual(day('Понедельник:\nзал в 16:00\nбокс в 18:00\nВторник: английский в 17:00, бокс в 19:00'), ['', '', '', 'workout Зал 0 16:00 60', 'workout Бокс 0 18:00 60', 'study Английский 1 17:00 60', 'workout Бокс 1 19:00 60']);
assert.deepEqual(day('по будням зал в 8 утра и бокс с 18:00 до 19:30'), ['', '', '', 'workout Зал 01234 08:00 60', 'workout Бокс 01234 18:00 90']);
assert.deepEqual(day('в школу к 8, трени в 16 и в 19, домашка в 21'), ['', '', '08:00-15:00', 'workout Тренировка 01234 16:00 60', 'workout Тренировка 01234 19:00 60', 'study Домашка 01234 21:00 60']);
assert.deepEqual(day('2 трени в день: утром зал, вечером бокс'), ['', '', '', 'workout Зал 01234 08:00 60', 'workout Бокс 01234 18:00 60']);
assert.deepEqual(day('сплю с 23 до 7'), ['07:00', '23:00', '']);
assert.deepEqual(day('завтра в 15:00 врач'), ['', '', '', 'personal Врач 2027-01-05 15:00 60']);
console.log(`✓ Движок плана: 1500 анкет, ${checked} сгенерированных дней`);
