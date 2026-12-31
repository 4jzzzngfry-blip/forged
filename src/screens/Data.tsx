import { useEffect, useState } from 'react';
import { CalendarPlus, FileSpreadsheet, HardDriveDownload, HardDriveUpload, History } from 'lucide-react';
import { putCoach } from '../core/coach.ts';
import { actions, useApp } from '../core/store.ts';
import { fmt, iso } from '../core/dates.ts';
import { Full, ask, toast } from '../ui/kit.tsx';
import { exportCsv, exportIcs, exportJson, latestAuto, native, parseBackup } from '../platform/backup.ts';

async function restore(text: string) {
  try {
    const n = parseBackup(text);
    const days = Object.keys(n.days).length;
    if (!await ask('Восстановить данные?', `В копии: начало ${fmt(n.meta.startDate, true)}, записей по дням: ${days}. Текущие данные в приложении будут заменены.`, 'Восстановить')) return;
    actions.replaceAll(n);
    putCoach(JSON.parse(text).coach);
    actions.log('Данные восстановлены из копии');
    toast('Данные восстановлены');
  } catch (e: any) { toast(e.message); }
}
export function pickBackup() {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json,text/plain,application/octet-stream' });
  i.style.display = 'none';
  document.body.append(i);
  i.onchange = async () => { const f = i.files?.[0]; i.remove(); if (f) await restore(await f.text()); };
  i.click();
}

export function Data({ onClose }: { onClose: () => void }) {
  const { state: s } = useApp();
  const [auto, setAuto] = useState<string>();
  useEffect(() => { latestAuto().then(setAuto).catch(() => {}); }, []);
  const run = (f: () => Promise<boolean>, ok: string) => f().then(r => r && toast(ok)).catch(() => toast('Не получилось создать файл. Проверь свободное место.'));
  const last = s.meta.settings.lastBackup;
  const autoDate = auto ? JSON.parse(auto).exportedAt as string : '';
  const Row = ({ icon, t, sub, on }: { icon: React.ReactNode; t: string; sub: string; on: () => void }) => <button className="item tap" onClick={on}><span className="ico">{icon}</span><span className="body"><span className="ttl" style={{ display: 'block' }}>{t}</span><span className="tag">{sub}</span></span></button>;
  return <Full title="Данные и копии" onClose={onClose}>
    <section className="card stack"><h3>{last ? `Последняя копия: ${fmt(iso(new Date(last)), true)}` : 'Копий ещё не было'}</h3><p className="mut sm">Все данные хранятся только на этом устройстве. Раз в пару недель сохраняй файл копии в облако, на компьютер или отправляй себе в мессенджер: он спасёт прогресс при потере телефона.</p></section>
    <Row icon={<HardDriveDownload size={21} />} t="Создать резервную копию" sub="Один файл со всеми данными" on={() => run(exportJson, 'Копия создана')} />
    <Row icon={<HardDriveUpload size={21} />} t="Восстановить из файла" sub="Подойдёт и для переноса на новый телефон" on={pickBackup} />
    {auto && <Row icon={<History size={21} />} t="Вернуться к автокопии" sub={`От ${fmt(iso(new Date(autoDate)), true)}`} on={() => restore(auto)} />}
    <Row icon={<FileSpreadsheet size={21} />} t="История в таблицу" sub="Файл CSV для Excel и Google Таблиц" on={() => run(exportCsv, 'Таблица создана')} />
    <Row icon={<CalendarPlus size={21} />} t="Расписание в календарь" sub="Файл ICS с напоминаниями" on={() => run(exportIcs, 'Файл календаря готов')} />
    <p className="dim sm">Автокопия создаётся раз в день{native ? ' и дополнительно сохраняется в папку «Документы/FORGED»' : ' внутри приложения'}.</p>
  </Full>;
}
