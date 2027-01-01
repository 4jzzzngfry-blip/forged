import type { DB, Table } from '../core/types.ts';
/** IndexedDB: одна таблица на сущность, индексы по пользователю и дате */
export const NAME = 'levelup365', VERSION = 2;
const IDX: Partial<Record<Table, string[]>> = {
  habits: ['user'], events: ['date', 'user'], sessions: ['date', 'user'], days: ['date', 'user'], steps: ['date', 'user'], tasks: ['date', 'user'], goals: ['user'], entries: ['date', 'user'],
  books: ['user'], skills: ['user'], practice: ['date', 'user'], words: ['user', 'due'], money: ['date', 'user'], savings: ['user'], deposits: ['saving', 'date'], lessons: ['user'], pills: ['user'], favs: ['user'], blocks: ['date', 'user'], plans: ['date', 'user'],
};
export const TABLES: Table[] = ['users', 'habits', 'events', 'sessions', 'days', 'steps', 'tasks', 'goals', 'entries', 'books', 'skills', 'practice', 'words', 'money', 'savings', 'deposits', 'lessons', 'pills', 'favs', 'recipes', 'shop', 'blocks', 'plans', 'settings'];
const wrap = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finish = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error ?? new Error('Запись прервана')); });
let db: IDBDatabase | undefined;

export async function open() {
  if (db) return db;
  const r = indexedDB.open(NAME, VERSION);
  r.onupgradeneeded = () => {
    for (const t of TABLES) if (!r.result.objectStoreNames.contains(t)) { const s = r.result.createObjectStore(t, { keyPath: 'id' }); IDX[t]?.forEach(i => s.createIndex(i, i)); }
    // Автокопии внутри устройства: последние семь дней
    if (!r.result.objectStoreNames.contains('snapshots')) r.result.createObjectStore('snapshots', { keyPath: 'id' });
  };
  db = await wrap(r);
  db.onversionchange = () => { db?.close(); db = undefined; };
  db.onclose = () => { db = undefined; };
  return db;
}
export async function readAll(): Promise<{ [T in Table]: DB[T][] }> {
  const d = await open(), t = d.transaction(TABLES);
  return Object.fromEntries(await Promise.all(TABLES.map(async n => [n, await wrap(t.objectStore(n).getAll())]))) as { [T in Table]: DB[T][] };
}
/** Записывает пачку изменений одной транзакцией: либо всё, либо ничего */
export async function write(ops: { t: Table; rec: unknown }[]) {
  const d = await open(), t = d.transaction([...new Set(ops.map(o => o.t))], 'readwrite');
  ops.forEach(o => t.objectStore(o.t).put(o.rec)); await finish(t);
}
/** Полная замена содержимого, тоже одной транзакцией */
export async function replaceAll(data: Partial<Record<Table, unknown[]>>) {
  const d = await open(), t = d.transaction(TABLES, 'readwrite');
  for (const n of TABLES) { const s = t.objectStore(n); s.clear(); data[n]?.forEach(r => s.put(r)); }
  await finish(t);
}
export const snaps = {
  async all() { const d = await open(); return (await wrap(d.transaction('snapshots').objectStore('snapshots').getAll())) as { id: string; at: number; json: string }[]; },
  async put(s: { id: string; at: number; json: string }, keep = 7) {
    const d = await open(), old = (await this.all()).filter(x => x.id !== s.id).sort((a, b) => b.at - a.at).slice(keep - 1), t = d.transaction('snapshots', 'readwrite'), o = t.objectStore('snapshots');
    o.put(s); old.forEach(x => o.delete(x.id)); await finish(t);
  },
};
