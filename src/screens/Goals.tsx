import { useState } from 'react';
import { Check, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import type { Goal } from '../core/types.ts';
import { actions, useApp } from '../core/store.ts';
import { Bar, Empty, Field, Sheet, ask, toast } from '../ui/kit.tsx';

export function GoalList({ only }: { only?: 'done' }) {
  const { state: s } = useApp();
  const [open, setOpen] = useState<Goal | 'new' | null>(null);
  const list = s.goals.filter(g => only ? g.done : true).sort((a, b) => Number(!!b.main) - Number(!!a.main) || Number(a.done) - Number(b.done));
  return <div className="stack">
    {list.map(g => <button key={g.id} className={`item tap ${g.done ? 'done' : ''}`} onClick={() => setOpen(g)}>
      <span className="ico">{g.done ? <Check size={21} /> : g.main ? <Star size={21} /> : <Pencil size={18} />}</span>
      <span className="body stack" style={{ gap: 7 }}><span className="ttl">{g.title}</span><Bar v={g.progress} /><span className="tag">{g.main ? 'Главная цель · ' : ''}{g.done ? 'достигнута' : `${g.progress}%`}</span></span>
    </button>)}
    {!list.length && <Empty t={only ? 'Достигнутые цели появятся здесь.' : 'Добавь первую цель.'} />}
    {!only && <button className="btn ghost" onClick={() => setOpen('new')}><Plus size={19} />Добавить цель</button>}
    {open && <GoalSheet g={open === 'new' ? undefined : open} onClose={() => setOpen(null)} />}
  </div>;
}

function GoalSheet({ g, onClose }: { g?: Goal; onClose: () => void }) {
  const [title, setTitle] = useState(g?.title ?? ''), [why, setWhy] = useState(g?.why ?? ''), [pr, setPr] = useState(g?.progress ?? 0);
  const save = () => {
    if (!g || title.trim() !== g.title || why !== (g.why ?? '')) actions.saveGoal(g?.id ?? null, title.trim(), why.trim());
    if (g && pr !== g.progress) actions.goalProgress(g.id, pr);
    if (g && pr === 100 && !g.done) toast('Цель достигнута. Поздравляю!');
    onClose();
  };
  return <Sheet title={g ? 'Цель' : 'Новая цель'} onClose={onClose}>
    <Field label="Цель"><textarea className="inp" value={title} maxLength={200} onChange={e => setTitle(e.target.value)} /></Field>
    <Field label="Зачем мне это (необязательно)"><input className="inp" value={why} maxLength={200} onChange={e => setWhy(e.target.value)} /></Field>
    {g && <div className="field"><span>Прогресс: {pr}%</span><input type="range" min={0} max={100} step={5} value={pr} aria-label="Прогресс цели" onChange={e => setPr(Number(e.target.value))} style={{ width: '100%', height: 44, accentColor: '#2F6BFF' }} /></div>}
    <button className="btn" disabled={!title.trim()} onClick={save}>{g ? 'Сохранить' : 'Добавить цель'}</button>
    {g && !g.done && <button className="btn ghost" onClick={() => { actions.goalProgress(g.id, 100); toast('Цель достигнута. Поздравляю!'); onClose(); }}><Check size={19} />Отметить достигнутой</button>}
    {g && <button className="btn danger" onClick={async () => { if (await ask('Удалить цель?', 'Цель и её прогресс будут удалены.', 'Удалить', true)) { actions.removeGoal(g.id); onClose(); } }}><Trash2 size={19} />Удалить</button>}
  </Sheet>;
}
