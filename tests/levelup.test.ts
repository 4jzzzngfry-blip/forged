// Проверка генератора планов LEVEL UP 365 на 400 случайных анкетах
import assert from 'node:assert/strict';
import { build, sleepNorm } from '../levelup/src/core/plan.ts';
import { EX, TPL, exById, maxDays, program } from '../levelup/src/data/fitness.ts';
import { RECIPES, allergens, basket } from '../levelup/src/data/recipes.ts';
import { LESSONS, WORDS } from '../levelup/src/data/learn.ts';
import { ACQUIRE, CHANGES, FIT, JOINT, LIMITS, QUIT, RITUALS, SKILLS } from '../levelup/src/data/survey.ts';
import { add, diff, dow, hhmm, monday, monthEnd, plural, sleepMin } from '../levelup/src/core/dates.ts';
import type { Survey, User } from '../levelup/src/core/types.ts';
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, some = <T,>(l: readonly T[], p = .35) => l.filter(() => rnd() < p), one = <T,>(l: readonly T[]) => l[Math.floor(rnd() * l.length)];
assert.equal(add('2027-02-28', 1), '2027-03-01'); assert.equal(diff('2027-01-01', '2027-12-31'), 364); assert.equal(dow('2027-01-01'), 4); assert.equal(monday('2027-01-01'), '2026-12-28'); assert.equal(monthEnd('2027-02'), '2027-02-28'); assert.equal(sleepMin('22:30', '07:00'), 510); assert.equal(hhmm(-30), '23:30'); assert.equal(plural(21, 'день', 'дня', 'дней'), 'день'); assert.equal(plural(12, 'день', 'дня', 'дней'), 'дней');
for (const e of EX) if (e.bad) assert(e.alt && exById[e.alt], `замена для ${e.id}`);
for (const t of TPL) t.rows.forEach(r => assert(exById[r[0]], r[0]));
assert.equal(RECIPES.filter(r => r.type === 'smoothie').length, 30); assert.equal(new Set(RECIPES.map(r => r.id)).size, RECIPES.length); assert.equal(new Set(RECIPES.map(r => r.title)).size, RECIPES.length);
for (const r of RECIPES) { assert(!/[a-z]/i.test(r.title), `не по-русски: ${r.title}`); assert(r.items.length > 1 && r.steps.length > 1 && r.minutes > 0); }
assert(basket([RECIPES.find(r => r.id === 'strawberry-banana')!, RECIPES.find(r => r.id === 'chocolate-banana')!]).includes('Банан: 3 шт.')); assert(!allergens(RECIPES.find(r => r.id === 'curry-rice')!).includes('milk')); assert(allergens(RECIPES.find(r => r.id === 'penne')!).includes('gluten'));
for (const l of LESSONS) assert(l.ok >= 0 && l.ok < l.a.length); assert.equal(new Set(WORDS.map(w => w[0])).size, WORDS.length);
for (let i = 0; i < 400; i++) {
  const survey: Survey = { acquire: [...some(ACQUIRE).map(o => o.t), ...(rnd() < .3 ? ['Своя привычка'] : [])], quit: some(QUIT, .25).map(o => o.t), fitGoals: some(FIT).map(f => f.v), exp: one(['none', 'some', 'regular']), place: one(['home', 'gym', 'both']), trainDays: some([0, 1, 2, 3, 4, 5, 6], .6), trainTime: '18:00', limits: some(LIMITS, .2).map(l => l.v), allergies: [], wake: one(['05:30', '07:00', '09:00']), bed: one(['21:30', '23:00', '00:30']), skills: some(SKILLS, .2), changes: some(CHANGES, .2), rituals: some(RITUALS, .3).map(o => o.t), joint: some(JOINT, .3) };
  const u: User = { id: one(['son', 'dad']), upd: 0, name: 'Т', age: 6 + Math.floor(rnd() * 70), survey, waterGoal: 8, created: '2027-01-01' }, start = one(['2027-01-01', '2027-01-04', '2027-06-15']), p = build(u, start), end = add(start, 364);
  assert.equal(p.steps.length, 365); assert.equal(p.steps[364].date, end); assert.equal(new Set(p.steps.map(s => s.id)).size, 365); p.steps.forEach(s => assert(!s.title.includes('{x}') && s.title.length > 5));
  for (const k of ['habits', 'sessions', 'goals', 'skills'] as const) assert.equal(new Set(p[k].map(x => x.id)).size, p[k].length, `повтор id: ${k}`);
  p.habits.forEach(h => { assert.match(h.time, /^([01]\d|2[0-3]):[0-5]\d$/); assert(h.start >= start && h.start <= end, `${h.title} ${h.start}`); });
  const cold = p.habits.find(h => h.key === 'cold')!; assert(cold.optional && !cold.on, 'холодный душ только по желанию');
  const cap = maxDays(u.age, survey.exp), per = new Map<string, number>(); p.sessions.forEach(s => { per.set(monday(s.date), (per.get(monday(s.date)) ?? 0) + 1); assert(s.date >= start && s.date <= end && s.level >= 0 && s.level <= 4); });
  for (const n of per.values()) assert(n <= cap && n < 7, 'слишком много занятий');
  if (survey.trainDays.length) assert(p.sessions.length > 40, 'план тренировок пуст');
  if (u.age < 13) assert(p.sessions.every(s => s.place === 'home'), 'детям без зала');
  for (const s of p.sessions.slice(0, 20)) { const m = program(s, u); assert(m.length); m.forEach(x => { assert(!x.ex.bad?.some(b => survey.limits.includes(b)), `${x.ex.t} при ${survey.limits}`); assert(x.n > 0 && x.sets > 0); }); }
  // Дети не получают упражнения из зала
  assert(sleepNorm(u.age)[0] >= 7);
}
console.log('LEVEL UP 365: планы, рецепты и даты в порядке');
