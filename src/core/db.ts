/** Локальная база IndexedDB: данные лежат только на устройстве. */
import type { AppState, DayRecord } from './types.ts';

const NAME = 'forged', VERSION = 1;
const KEYS = ['meta', 'draft', 'plan', 'habits', 'schedule', 'goals', 'log'] as const;
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');
      r.result.createObjectStore('days', { keyPath: 'date' });
      r.result.createObjectStore('backups');
    };
    r.onsuccess = () => {
      // iOS может закрыть соединение в фоне — откроем заново при следующем обращении
      r.result.onclose = () => { dbp = null; };
      r.result.onversionchange = () => { r.result.close(); dbp = null; };
      res(r.result);
    };
    r.onerror = () => { dbp = null; rej(r.error); };
  });
}

async function tx(stores: string[], fn: (t: IDBTransaction) => void): Promise<void> {
  const run = async () => {
    const db = await open();
    return new Promise<void>((res, rej) => {
      const t = db.transaction(stores, 'readwrite', { durability: 'strict' });
      t.oncomplete = () => res();
      t.onerror = t.onabort = () => rej(t.error);
      fn(t);
    });
  };
  try { await run(); } catch { dbp = null; await run(); }
}

const req = <T,>(r: IDBRequest<T>) => new Promise<T>((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });

export async function loadAll(): Promise<Partial<AppState>> {
  const db = await open();
  const t = db.transaction(['kv', 'days']);
  const kv = t.objectStore('kv');
  const reads = KEYS.map(k => req(kv.get(k)));
  const days = req(t.objectStore('days').getAll() as IDBRequest<DayRecord[]>);
  const vals = await Promise.all(reads);
  const out: any = {};
  KEYS.forEach((k, i) => { if (vals[i] !== undefined) out[k] = vals[i]; });
  out.days = Object.fromEntries((await days).map(d => [d.date, d]));
  return out;
}

/** Записывает только то, что изменилось, одной транзакцией */
export function saveDiff(prev: AppState, next: AppState): Promise<void> | null {
  const keys = KEYS.filter(k => prev[k] !== next[k]);
  const put: DayRecord[] = [], del: string[] = [];
  if (prev.days !== next.days) {
    for (const d in next.days) if (prev.days[d] !== next.days[d]) put.push(next.days[d]);
    for (const d in prev.days) if (!next.days[d]) del.push(d);
  }
  if (!keys.length && !put.length && !del.length) return null;
  return tx(['kv', 'days'], t => {
    const kv = t.objectStore('kv'), ds = t.objectStore('days');
    keys.forEach(k => kv.put(next[k], k));
    put.forEach(d => ds.put(d));
    del.forEach(d => ds.delete(d));
  });
}

export const putBackup = (key: string, value: string) => tx(['backups'], t => { t.objectStore('backups').put(value, key); });
export async function getBackup(key: string): Promise<string | undefined> {
  return req((await open()).transaction('backups').objectStore('backups').get(key));
}
