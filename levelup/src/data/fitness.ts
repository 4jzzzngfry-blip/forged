import type { Exp, FitGoal, Limit, Session, User, WKind } from '../core/types.ts';
export interface Ex { id: string; t: string; how: string; kind: 'main' | 'warm' | 'cool' | 'cardio'; kit?: 'gym' | 'band' | 'dumbbell' | 'bar'; secs?: boolean; side?: boolean; bad?: Limit[]; alt?: string }
const E = (id: string, t: string, how: string, o: Partial<Ex> = {}): Ex => ({ id, t, how, kind: 'main', ...o });
export const EX: Ex[] = [
  // разминка
  E('march', 'Шаг на месте с махами рук', 'Поднимай колени до удобной высоты, руки двигаются свободно. Дыхание ровное.', { kind: 'warm', secs: true }),
  E('circles', 'Круги плечами и руками', 'Медленные большие круги вперёд, затем назад. Шея расслаблена.', { kind: 'warm', secs: true }),
  E('hips', 'Круги тазом и коленями', 'Ноги на ширине плеч, круги плавные, без боли.', { kind: 'warm', secs: true }),
  E('lean', 'Наклоны и повороты корпуса', 'Колени мягкие, двигайся в удобной амплитуде.', { kind: 'warm', secs: true }),
  E('catcow', 'Кошка-корова', 'Стоя на четвереньках, на вдохе мягко прогни спину, на выдохе округли.', { kind: 'warm', secs: true }),
  // дом
  E('squat', 'Приседания', 'Стопы на ширине плеч, таз уходит назад, колени смотрят туда же, куда носки. Опускайся до удобной глубины.', { bad: ['knees'], alt: 'bridge' }),
  E('chairsquat', 'Приседания до стула', 'Сядь на край стула и встань без помощи рук. Спина длинная.', { bad: ['knees'], alt: 'bridge' }),
  E('bridge', 'Ягодичный мостик', 'Лёжа на спине, подними таз до прямой линии от плеч до колен, задержись на секунду.'),
  E('pushup', 'Отжимания', 'Тело прямое, локти под 45 градусов к корпусу. Тяжело? Отжимайся от стола или с колен.', { bad: ['shoulders'], alt: 'deadbug' }),
  E('incline', 'Отжимания от стола', 'Руки на устойчивой опоре, тело прямое, грудь тянется к краю.', { bad: ['shoulders'], alt: 'deadbug' }),
  E('lunge', 'Выпады назад', 'Шаг назад, оба колена сгибаются, корпус прямой. Держись за опору, если нужно.', { side: true, bad: ['knees'], alt: 'sidelift' }),
  E('sidelift', 'Подъём ноги лёжа на боку', 'Нижняя нога согнута, верхняя поднимается без рывка, таз не заваливается.', { side: true }),
  E('plank', 'Планка на предплечьях', 'Живот подтянут, поясница не провисает. Остановись, когда форма ломается.', { secs: true, bad: ['shoulders'], alt: 'deadbug' }),
  E('sideplank', 'Боковая планка с колен', 'Опора на предплечье и колено, таз поднят, тело в одну линию.', { secs: true, side: true, bad: ['shoulders'], alt: 'deadbug' }),
  E('deadbug', 'Мёртвый жук', 'Лёжа на спине, опускай противоположные руку и ногу. Поясница прижата к полу.', { side: true }),
  E('birddog', 'Птица-собака', 'На четвереньках вытяни противоположные руку и ногу, задержись на две секунды.', { side: true }),
  E('superman', 'Подъём груди лёжа', 'Лёжа на животе, мягко оторви грудь от пола, взгляд вниз.', { bad: ['back'], alt: 'birddog' }),
  E('bandrow', 'Тяга резинки к поясу', 'Закрепи резинку, сведи лопатки и подтяни руки к поясу.', { kit: 'band' }),
  E('towelrow', 'Тяга полотенца лёжа', 'Лёжа на животе, натяни полотенце перед собой и подтяни его к груди, сводя лопатки.', { bad: ['back'], alt: 'birddog' }),
  E('calf', 'Подъёмы на носки', 'Держись за стену, поднимайся высоко и опускайся медленно.'),
  E('dips', 'Отжимания от скамьи', 'Руки на краю опоры, локти назад, опускайся неглубоко.', { bad: ['shoulders'], alt: 'bridge' }),
  E('wallsit', 'Стульчик у стены', 'Спина прижата к стене, колени согнуты до удобного угла.', { secs: true, bad: ['knees'], alt: 'bridge' }),
  E('ngpress', 'Жим гантелей стоя', 'Живот напряжён, гантели идут вверх без прогиба в пояснице. Подойдут бутылки с водой.', { kit: 'dumbbell', bad: ['shoulders', 'heart'], alt: 'bandrow' }),
  // зал
  E('legpress', 'Жим ногами', 'Поясница прижата, колени не сходятся внутрь, ноги не выпрямляй до щелчка.', { kit: 'gym', bad: ['knees'], alt: 'hyper' }),
  E('goblet', 'Кубковые приседания', 'Держи гантель у груди, локти внутрь колен, корпус высокий.', { kit: 'gym', bad: ['knees'], alt: 'bridge' }),
  E('latpull', 'Тяга верхнего блока', 'Тяни рукоять к верху груди, плечи опущены, без раскачки.', { kit: 'gym' }),
  E('cablerow', 'Тяга горизонтального блока', 'Спина прямая, своди лопатки, затем плавно возвращай.', { kit: 'gym' }),
  E('dbpress', 'Жим гантелей лёжа', 'Лопатки сведены, гантели опускаются до уровня груди под контролем.', { kit: 'gym', bad: ['shoulders'], alt: 'cablerow' }),
  E('machpress', 'Жим в тренажёре сидя', 'Рукояти на уровне груди, плечи не поднимаются к ушам.', { kit: 'gym', bad: ['shoulders'], alt: 'cablerow' }),
  E('rdl', 'Румынская тяга с гантелями', 'Таз назад, спина прямая, гантели скользят вдоль бёдер. Сначала освой технику с лёгким весом.', { kit: 'gym', bad: ['back'], alt: 'bridge' }),
  E('hyper', 'Разгибание спины', 'Поднимайся до прямой линии, не выше. Движение плавное.', { kit: 'gym', bad: ['back'], alt: 'birddog' }),
  E('facepull', 'Тяга каната к лицу', 'Локти в стороны, в конце разведи руки. Вес лёгкий.', { kit: 'gym' }),
  E('legcurl', 'Сгибание ног в тренажёре', 'Сгибай плавно, возвращай ещё медленнее.', { kit: 'gym' }),
  E('pullassist', 'Подтягивания с поддержкой', 'Гравитрон или резинка. Грудь тянется к перекладине.', { kit: 'gym', bad: ['shoulders'], alt: 'latpull' }),
  E('pallof', 'Жим Паллофа', 'Стоя боком к блоку, выпрями руки и не дай корпусу повернуться.', { kit: 'gym', side: true }),
  // кардио
  E('walk', 'Быстрая ходьба', 'Темп, при котором можно говорить предложениями.', { kind: 'cardio', secs: true }),
  E('jog', 'Лёгкий бег', 'Беги так, чтобы мог разговаривать. Тяжело? Перейди на шаг.', { kind: 'cardio', secs: true, bad: ['knees', 'heart'], alt: 'walk' }),
  E('bike', 'Велосипед или велотренажёр', 'Ровный темп, сопротивление лёгкое или среднее.', { kind: 'cardio', secs: true }),
  E('jack', 'Прыжки ноги врозь', 'Приземляйся мягко. Вариант без прыжка: шаги в стороны.', { kind: 'cardio', secs: true, bad: ['knees', 'heart', 'asthma'], alt: 'march2' }),
  E('march2', 'Энергичный шаг с подъёмом колен', 'Руки помогают, корпус прямой.', { kind: 'cardio', secs: true }),
  E('boxing', 'Бой с тенью', 'Лёгкие удары по воздуху, ноги двигаются, плечи расслаблены.', { kind: 'cardio', secs: true }),
  E('climber', 'Скалолаз в спокойном темпе', 'Упор лёжа, подтягивай колени по очереди. Таз не поднимай.', { kind: 'cardio', secs: true, bad: ['shoulders', 'heart'], alt: 'march2' }),
  E('ellipse', 'Эллипс или гребля', 'Ровная работа руками и ногами, дыхание под контролем.', { kind: 'cardio', secs: true, kit: 'gym' }),
  // мобильность и растяжка
  E('thoracic', 'Повороты грудного отдела', 'На четвереньках, рука за голову, раскрывай локоть вверх вслед за взглядом.', { kind: 'cool', secs: true, side: true }),
  E('ankle', 'Мобильность голеностопа у стены', 'Колено тянется к стене, пятка остаётся на полу.', { kind: 'cool', secs: true, side: true }),
  E('hip9090', 'Положение 90/90', 'Сидя, обе ноги согнуты под прямым углом, плавно переводи колени из стороны в сторону.', { kind: 'cool', secs: true, bad: ['knees'], alt: 'figure4' }),
  E('figure4', 'Растяжка ягодиц лёжа', 'Лодыжка на противоположном колене, подтяни бедро к себе.', { kind: 'cool', secs: true, side: true }),
  E('hipflex', 'Растяжка сгибателей бедра', 'Выпад на колене с мягкой подкладкой, таз подкручен, корпус прямой.', { kind: 'cool', secs: true, side: true, bad: ['knees'], alt: 'figure4' }),
  E('hams', 'Растяжка задней поверхности бедра', 'Лёжа, тяни прямую ногу вверх полотенцем до мягкого натяжения.', { kind: 'cool', secs: true, side: true }),
  E('chest', 'Растяжка груди в проёме', 'Предплечье на косяке, мягко разверни корпус от руки.', { kind: 'cool', secs: true, side: true }),
  E('child', 'Поза ребёнка', 'Таз к пяткам, руки вперёд, дыши в спину.', { kind: 'cool', secs: true }),
  E('calfst', 'Растяжка икр у стены', 'Задняя нога прямая, пятка на полу.', { kind: 'cool', secs: true, side: true }),
  E('wallslide', 'Скольжение руками по стене', 'Спина и предплечья у стены, веди руки вверх и вниз.', { kind: 'cool', secs: true }),
  E('breath', 'Дыхание 4–6', 'Вдох на 4 счёта, выдох на 6. Плечи расслаблены.', { kind: 'cool', secs: true }),
  E('legsup', 'Ноги на стене', 'Лёжа на спине, ноги опираются на стену. Просто отдыхай.', { kind: 'cool', secs: true }),
];
export const exById = Object.fromEntries(EX.map(e => [e.id, e]));
/** Упражнение шаблона: подходы, повторы или секунды, отдых */
type Row = [string, number, number, number];
export interface Tpl { id: string; t: string; kind: WKind; place: 'home' | 'gym' | 'any'; min: number; d: string; minAge?: number; rows: Row[]; goals: FitGoal[] }
export const TPL: Tpl[] = [
  { id: 'home-a', t: 'Сила дома A: ноги и грудь', kind: 'strength', place: 'home', min: 30, d: 'Базовые движения с весом тела', goals: ['strength', 'energy'], rows: [['squat', 3, 10, 60], ['incline', 3, 8, 75], ['bridge', 3, 12, 60], ['deadbug', 2, 8, 45], ['calf', 2, 12, 45]] },
  { id: 'home-b', t: 'Сила дома B: спина и корпус', kind: 'strength', place: 'home', min: 30, d: 'Осанка, корпус и задняя поверхность', goals: ['strength', 'posture'], rows: [['towelrow', 3, 10, 60], ['lunge', 3, 8, 75], ['birddog', 3, 8, 45], ['plank', 3, 25, 45], ['superman', 2, 10, 45]] },
  { id: 'home-c', t: 'Сила дома C: всё тело', kind: 'strength', place: 'home', min: 35, d: 'Полное занятие с собственным весом', goals: ['strength', 'sport'], rows: [['chairsquat', 3, 12, 60], ['pushup', 3, 6, 90], ['bridge', 3, 12, 60], ['sideplank', 2, 20, 45], ['dips', 2, 8, 60]] },
  { id: 'home-db', t: 'Дом с гантелями', kind: 'strength', place: 'home', min: 35, d: 'Нужны лёгкие гантели или бутылки с водой и резинка', goals: ['strength'], rows: [['squat', 3, 12, 60], ['ngpress', 3, 10, 75], ['bandrow', 3, 12, 60], ['lunge', 2, 8, 60], ['plank', 2, 30, 45]] },
  { id: 'gym-a', t: 'Зал A: ноги и жим', kind: 'strength', place: 'gym', min: 50, minAge: 13, d: 'Техника важнее веса', goals: ['strength', 'sport'], rows: [['goblet', 3, 10, 90], ['machpress', 3, 10, 90], ['cablerow', 3, 12, 75], ['legcurl', 2, 12, 60], ['plank', 2, 30, 45]] },
  { id: 'gym-b', t: 'Зал B: тяги и спина', kind: 'strength', place: 'gym', min: 50, minAge: 13, d: 'Здоровая спина и осанка', goals: ['strength', 'posture'], rows: [['latpull', 3, 12, 90], ['rdl', 3, 10, 90], ['facepull', 3, 12, 60], ['hyper', 2, 12, 60], ['pallof', 2, 10, 45]] },
  { id: 'gym-c', t: 'Зал C: всё тело', kind: 'strength', place: 'gym', min: 55, minAge: 13, d: 'По одному движению на каждую группу', goals: ['strength', 'energy'], rows: [['legpress', 3, 12, 90], ['dbpress', 3, 10, 90], ['pullassist', 3, 8, 90], ['bridge', 2, 12, 60], ['deadbug', 2, 10, 45]] },
  { id: 'walk30', t: 'Быстрая ходьба', kind: 'cardio', place: 'any', min: 30, d: 'Самое надёжное кардио для любого уровня', goals: ['endurance', 'energy'], rows: [['walk', 1, 1500, 0]] },
  { id: 'run-int', t: 'Бег и ходьба интервалами', kind: 'cardio', place: 'any', min: 30, d: 'Две минуты бегом, две шагом', goals: ['endurance', 'sport'], rows: [['jog', 5, 120, 120]] },
  { id: 'circuit', t: 'Кардио-круг дома', kind: 'cardio', place: 'home', min: 22, d: 'Без оборудования, темп выбираешь сам', goals: ['endurance', 'energy'], rows: [['march2', 3, 40, 30], ['jack', 3, 30, 40], ['boxing', 3, 40, 30], ['climber', 3, 20, 45]] },
  { id: 'bike', t: 'Велосипед', kind: 'cardio', place: 'any', min: 35, d: 'Ровный спокойный темп', goals: ['endurance'], rows: [['bike', 1, 1800, 0]] },
  { id: 'gymcardio', t: 'Кардио в зале', kind: 'cardio', place: 'gym', min: 30, minAge: 13, d: 'Эллипс, гребля и дорожка', goals: ['endurance', 'energy'], rows: [['ellipse', 2, 480, 90], ['walk', 1, 600, 0]] },
  { id: 'mob-full', t: 'Мобильность всего тела', kind: 'mobility', place: 'any', min: 20, d: 'Суставы двигаются легко и без боли', goals: ['mobility', 'posture'], rows: [['catcow', 2, 45, 15], ['thoracic', 2, 30, 15], ['hip9090', 2, 45, 15], ['ankle', 2, 30, 15], ['wallslide', 2, 40, 15]] },
  { id: 'posture', t: 'Осанка за 15 минут', kind: 'mobility', place: 'any', min: 15, d: 'После учёбы или работы за столом', goals: ['posture', 'mobility'], rows: [['wallslide', 2, 40, 15], ['chest', 2, 30, 15], ['birddog', 2, 8, 20], ['thoracic', 2, 30, 15]] },
  { id: 'stretch', t: 'Растяжка всего тела', kind: 'stretch', place: 'any', min: 20, d: 'Тяни до мягкого натяжения, не до боли', goals: ['mobility', 'energy'], rows: [['hams', 2, 40, 10], ['hipflex', 2, 40, 10], ['figure4', 2, 40, 10], ['chest', 2, 30, 10], ['calfst', 2, 30, 10], ['child', 1, 60, 0]] },
  { id: 'evening', t: 'Вечерняя растяжка', kind: 'stretch', place: 'any', min: 10, d: 'Спокойно перед сном', goals: ['mobility', 'energy'], rows: [['child', 1, 60, 10], ['figure4', 1, 45, 10], ['hams', 1, 45, 10], ['breath', 1, 120, 0]] },
  { id: 'recover', t: 'Активное восстановление', kind: 'recovery', place: 'any', min: 25, d: 'Лёгкая прогулка и расслабление', goals: ['energy', 'endurance', 'mobility'], rows: [['walk', 1, 900, 0], ['legsup', 1, 180, 0], ['breath', 1, 180, 0]] },
  { id: 'relax', t: 'Дыхание и отдых', kind: 'recovery', place: 'any', min: 10, d: 'Когда устал или плохо спал', goals: ['energy'], rows: [['legsup', 1, 240, 0], ['breath', 2, 120, 20]] },
];
export const tplById = Object.fromEntries(TPL.map(t => [t.id, t]));
export const KIND: Record<WKind, string> = { strength: 'Сила', cardio: 'Кардио', mobility: 'Мобильность', stretch: 'Растяжка', recovery: 'Восстановление' };
export interface Move { ex: Ex; sets: number; n: number; rest: number; part: string }
/** Собирает занятие под возраст, опыт и ограничения человека */
export function program(s: Pick<Session, 'tpl' | 'level'>, u: User): Move[] {
  const t = tplById[s.tpl]; if (!t) return [];
  const { limits, exp } = u.survey, soft = u.age < 13 || u.age >= 55 || exp === 'none' || limits.includes('heart'), used = new Set<string>(), out: Move[] = [];
  const swap = (id: string): Ex => { let e = exById[id]; for (let i = 0; i < 4 && e.alt && (e.bad?.some(b => limits.includes(b)) || used.has(e.id)); i++) e = exById[e.alt]; return e; };
  const scale = [0.7, 0.85, 1, 1.1, 1.2][Math.min(4, Math.max(0, s.level))];
  for (const [id, sets, n, rest] of t.rows) {
    const e = swap(id); if (used.has(e.id)) continue; used.add(e.id);
    const base = exById[id], v = !!e.secs === !!base.secs ? n : e.secs ? 30 : 10;
    out.push({ ex: e, sets: Math.max(1, sets - (sets > 2 && (soft || s.level < 1) ? 1 : 0)), n: e.secs ? Math.max(10, Math.round(v * scale / 5) * 5) : Math.max(5, Math.round(v * scale)), rest: Math.round(rest * (soft ? 1.25 : 1) / 5) * 5, part: 'Основная часть' });
  }
  if (t.kind === 'strength' || t.kind === 'cardio') {
    const w = ['march', 'circles', 'hips', ...(u.age >= 40 || limits.includes('back') ? ['catcow'] : ['lean'])].map(i => ({ ex: exById[i], sets: 1, n: u.age >= 40 ? 50 : 40, rest: 0, part: 'Разминка' }));
    const c = (t.kind === 'strength' ? ['child', 'breath'] : ['calfst', 'breath']).map(i => ({ ex: exById[i], sets: 1, n: 45, rest: 0, part: 'Заминка' }));
    return [...w, ...out, ...c];
  }
  return out;
}
/** Подсказка о нагрузке по возрасту и опыту */
export function loadTip(u: User): string {
  if (u.survey.limits.includes('heart')) return 'Есть вопросы по сердцу или давлению: согласуй занятия с врачом и держи темп, при котором можешь спокойно говорить.';
  if (u.age < 13) return 'Занимайся рядом со взрослым и только с весом тела. Главное, чтобы было интересно.';
  if (u.age < 18) return 'Вес такой, чтобы в запасе оставалось 3–4 чистых повтора. Максимальные веса не нужны, техника важнее.';
  if (u.age >= 50) return 'Разминка чуть длиннее, вес такой, чтобы оставалось 3–4 повтора в запасе. Боль в суставах: повод остановиться.';
  return u.survey.exp === 'none' ? 'Оставляй 3–4 повтора в запасе. Лёгкая усталость мышц нормальна, боль нет.' : 'Оставляй 2–3 повтора в запасе. До отказа работать не нужно.';
}
export const maxDays = (age: number, exp: Exp) => (age < 13 ? 3 : exp === 'regular' ? 5 : exp === 'some' ? 4 : 3);
