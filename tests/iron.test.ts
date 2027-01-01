import assert from 'node:assert/strict';
import { addAll, begin, bump, dayRows, grow, habitsOf, isDone, mark, now, okState, percent, rankOf, streak, tell, trainDays, xpOf, HABITS, type Me, type Goal, type Block } from '../iron/src/core.ts';
import { addDays, toMin } from '../src/core/dates.ts';
const MON = '2027-01-04', me: Me = { age: 16, h: 176, w: 64, goals: ['strong', 'phone'], block: ['phone', 'lazy'], busy: { name: 'Школа', from: '08:30', to: '15:00' }, sport: { names: ['Бокс', 'Зал'], days: [0, 2, 4], times: ['16:30', '19:00'] }, wake: '07:00', bed: '23:00' };
const show = (t: string) => { const r = tell(t, MON, me); return [r.wake && `wake ${r.wake}`, r.bed && `bed ${r.bed}`, ...r.list.map(x => `${x.name}|${x.time ?? '-'}|${x.date ? x.date.slice(5) : x.days.join('')}`)].filter(Boolean).join('; '); };
const T: [string, string][] = [
  ['сделать уроки, 50 отжиманий, завтра позвонить бабушке', 'Сделать уроки|-|01-04; 50 отжиманий|-|01-04; Позвонить бабушке|-|01-05'],
  ['каждый день 20 минут английский', '20 минут английский|-|0123456'],
  ['бокс в 18:00 по вт и чт', 'Бокс|18:00|13'],
  ['добавь тренировку в 7 утра по пн, ср, пт', 'Тренировка|07:00|024'],
  ['в пятницу контрольная по математике', 'Контрольная по математике|-|01-08'],
  ['в пятницу в 18 кино', 'Кино|18:00|01-08'],
  ['завтра в 17 врач', 'Врач|17:00|01-05'],
  ['в 18 убраться в комнате', 'Убраться в комнате|18:00|01-04'],
  ['по субботам помогать дома', 'Помогать дома|-|5'],
  ['мне надо прочитать 20 страниц', 'Прочитать 20 страниц|-|01-04'],
  ['Встаю в 7, школа с 8:30 до 15:00, зал в 16 по пн и ср, спать в 23', 'wake 07:00; bed 23:00; Занятия|08:30|01234; Зал|16:00|02'],
  ['по будням читать', 'Читать|-|01234'], ['', ''], ['уборка\nвынести мусор', 'Уборка|-|01-04; Вынести мусор|-|01-04'],
];
for (const [a, b] of T) assert.equal(show(a), b, a);
console.log(`✓ Задания своими словами: ${T.length} фраз`);
let s = begin(me, MON); assert.ok(okState(JSON.parse(JSON.stringify(s)))); assert.deepEqual(trainDays(s).filter(d => [0, 2, 4].includes(d)), []); assert.equal(habitsOf(s, MON).length, 3); assert.ok(habitsOf(s, MON).includes('phone'));
assert.equal(habitsOf(s, addDays(MON, 7)).length, 4); assert.equal(habitsOf(s, addDays(MON, 20)).length, 5);
const mon = dayRows(s, MON); assert.deepEqual(mon.filter(r => r.sport).map(r => r.name), ['Бокс', 'Зал']); assert.ok(mon.some(r => r.id === 'rest')); assert.ok(!mon.some(r => r.id === 'train'));
const G: Goal[] = ['strong', 'fit', 'tech', 'will', 'mind', 'phone', 'sleep', 'calm'], B: Block[] = ['phone', 'lazy', 'chaos', 'tired', 'drop', 'shy'], pick = <A>(a: A[]) => a.filter(() => Math.random() < .4), R = <A>(a: A[]) => a[Math.floor(Math.random() * a.length)];
let days = 0;
for (let i = 0; i < 800; i++) {
  const m: Me = { age: 10 + i % 60, h: 170, w: 60, goals: pick(G), block: pick(B), busy: Math.random() < .7 ? R([{ name: 'Школа', from: '08:00', to: '14:30' }, { name: 'Работа', from: '09:00', to: '18:00' }, { name: 'Работа', from: '22:00', to: '06:00' }]) : undefined, sport: Math.random() < .6 ? { names: ['Бокс'], days: pick([0, 1, 2, 3, 4, 5, 6]), times: R([['18:00'], ['07:00', '19:00'], ['16:00']]) } : undefined, wake: R(['05:30', '07:00', '09:00', '11:00']), bed: R(['21:30', '23:00', '00:30', '02:00']) }, x = begin(m, MON);
  for (let d = 0; d < 21; d += 3) { days++; const D = addDays(MON, d), r = dayRows(x, D), fix = r.filter(q => q.time && q.kind !== 'busy' && !q.sport && q.id !== 'sleep'), all = r.filter(q => q.time && q.id !== 'sleep'); for (const a of fix) for (const b of all) if (a !== b) { const s1 = toMin(a.time!), s2 = toMin(b.time!), e1 = s1 + (a.min ?? 5), e2 = s2 + (b.min ?? 5); assert.ok(e1 <= s2 || e2 <= s1, `накладка ${a.name} ${a.time} и ${b.name} ${b.time} ${JSON.stringify(m)}`); } assert.equal(new Set(r.map(q => q.id)).size, r.length); for (let h = 0; h < 1440; h += 60) { const n = now(x, D, h, 3); assert.ok(n.title && n.text); } }
}
console.log(`✓ План: 800 анкет, ${days} дней, накладок нет, совет есть на каждый час`);
for (const r of mon.filter(x => x.kind !== 'busy')) s = r.act === 'count' ? [...Array(r.goal)].reduce((a, _) => bump(a, MON, r.id, 1), s) : mark(s, MON, r.id, true);
assert.equal(percent(s, MON), 100); assert.ok(isDone(s, MON, 'all')); assert.equal(streak(s, MON), 1); const top = xpOf(s); s = mark(s, MON, mon.find(r => r.sport)!.id, false); assert.equal(xpOf(s), top - 45); assert.ok(!isDone(s, MON, 'all'));
for (let i = 1; i < 8; i++) { const d = addDays(MON, i); for (const r of dayRows(s, d)) if (r.kind !== 'busy') s = mark(s, d, r.id, true); } const g = grow(s, addDays(MON, 8)); assert.ok(g.up.includes('phone')); assert.equal(g.s.lv.phone.n, 1); assert.equal(streak(s, addDays(MON, 8)), 8);
assert.ok(streak(s, addDays(MON, 10)) === 0); const ill = { ...s, feel: { [addDays(MON, 8)]: { f: 'pain' as const } } }; assert.equal(streak(ill, addDays(MON, 9)), 8); assert.ok(rankOf(0) === 0 && rankOf(300) === 1 && rankOf(99999) === 5);
s = addAll(s, tell('встаю в 6, каждый день 10 минут гитара', MON, me), MON); assert.equal(s.me!.wake, '06:00'); assert.equal(dayRows(s, addDays(MON, 9)).find(r => r.name.includes('гитара'))?.act, 'timer'); const again = begin({ ...me, age: 17 }, addDays(MON, 9), s); assert.equal(xpOf(again), xpOf(s)); assert.equal(again.start, MON); assert.ok(Object.keys(HABITS).length === 10);
console.log('✓ Уровни, серия, болезнь, опыт, повторная анкета');
