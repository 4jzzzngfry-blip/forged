import { useSyncExternalStore } from 'react';
import type { Wllama } from '@wllama/wllama';
import { EDIT, PLAN, say, type Ask } from '../core/prompts.ts';
import type { AiItem, AiOp, Brain } from '../core/planner.ts';
/** Языковая модель прямо на устройстве: llama.cpp в браузере. Текст никуда не отправляется, ключи и подписка не нужны */
export type Size = 'lite' | 'pro';
const HF = 'https://huggingface.co/unsloth';
export const MODELS: Record<Size, { name: string; url: string; mb: number; t: string; d: string }> = {
  lite: { name: 'Qwen3.5 0.8B', url: `${HF}/Qwen3.5-0.8B-GGUF/resolve/6ab461498e2023f6e3c1baea90a8f0fe38ab64d0/Qwen3.5-0.8B-Q4_K_M.gguf`, mb: 533, t: 'Лёгкая', d: 'Для телефона. Находит дела в тексте, но намёки в просьбах понимает плохо: пишите прямо' },
  pro: { name: 'Qwen3.5 2B', url: `${HF}/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf`, mb: 1281, t: 'Точная', d: 'Для компьютера и мощного Android. Понимает и намёки: «завтра каникулы», «пощади меня». Отвечает дольше' },
};
type Phase = 'none' | 'down' | 'saved' | 'load' | 'ready' | 'busy';
export interface AiState { phase: Phase; size?: Size; pct: number; err?: string; off?: boolean }
// Настройки модели относятся к устройству, поэтому не попадают в резервную копию
const KEY = 'levelup-ai', TRY = 'levelup-ai-try', read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k: string, v?: string) => { try { if (v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* режим без хранилища */ } };
const saved = (): { size?: Size; off?: boolean } => { try { return JSON.parse(read(KEY) ?? '{}'); } catch { return {}; } };
let st: AiState = { phase: saved().size ? 'saved' : 'none', pct: 0, ...saved() }; const subs = new Set<() => void>(), set = (p: Partial<AiState>) => { st = { ...st, ...p }; subs.forEach(f => f()); };
export const useAI = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => st);
export const aiState = () => st;
export const supported = () => typeof WebAssembly === 'object' && !!navigator.storage?.getDirectory && 'Worker' in window;
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
export const advised = (): Size => (ios() || matchMedia('(pointer: coarse)').matches ? 'lite' : 'pro');
// Прошлый запуск оборвался: чаще всего система закрыла вкладку из-за нехватки памяти
if (read(TRY)) { write(TRY); if (st.size) { write(KEY, JSON.stringify({ size: st.size, off: true })); st = { ...st, off: true, err: 'В прошлый раз модель не запустилась: скорее всего, устройству не хватило памяти. Работает простой режим.' }; } }

let w: Wllama | undefined, stop: AbortController | undefined, idle: ReturnType<typeof setTimeout> | undefined, loading: Promise<void> | undefined;
async function make() {
  const [{ Wllama }, main, compat] = await Promise.all([import('@wllama/wllama'), import('@wllama/wllama/esm/wasm/wllama.wasm?url'), import('@wllama/wllama-compat/wasm/wllama.wasm?url')]), no = () => {};
  const x = new Wllama({ default: new URL(main.default, document.baseURI).href }, { suppressNativeLog: true, allowOffline: true, logger: { debug: no, log: no, warn: no, error: no } }); x.setCompat({ wasm: new URL(compat.default, document.baseURI).href }); return { x, wasm: [main.default, compat.default] };
}
const human = (e: unknown) => { const m = String((e as Error)?.message ?? e); return /quota|space/i.test(m) ? 'Не хватает свободного места на устройстве' : /fetch|network|load failed|connection/i.test(m) ? 'Нет связи с сервером модели. Проверьте интернет и нажмите ещё раз: загрузка продолжится с того же места' : /memory|alloc|oom|abort/i.test(m) ? 'Устройству не хватило памяти для этой модели' : 'Модель не запустилась на этом устройстве'; };
/** Скачивает модель один раз, потом она работает без интернета */
export async function download(size: Size): Promise<boolean> {
  if (st.phase === 'down') return false; await drop(); stop = new AbortController(); set({ phase: 'down', size, pct: 0, err: undefined, off: false }); const ab = stop;
  try {
    const { x, wasm } = await make(), m = MODELS[size]; navigator.storage.persist?.().catch(() => {});
    const q = await navigator.storage.estimate?.(); if (q?.quota && q.quota - (q.usage ?? 0) < m.mb * 1e6) throw new Error('quota');
    await Promise.all(wasm.map(u => fetch(u).then(r => r.arrayBuffer()))); // остаётся в кэше для работы без сети
    await x.modelManager.downloadModel(m.url, { signal: ab.signal, connections: 3, progressCallback: ({ loaded, total }) => { const p = Math.floor(loaded / (total || m.mb * 1e6) * 100); if (p !== st.pct) set({ pct: p }); } });
    for (const s of Object.keys(MODELS) as Size[]) if (s !== size) await x.cacheManager.delete(MODELS[s].url).catch(() => {});
    write(KEY, JSON.stringify({ size })); set({ phase: 'saved', pct: 100 }); await load(); return st.phase === 'ready';
  } catch (e) { const cut = ab.signal.aborted; console.warn('Загрузка модели', e); const s = saved(); set({ phase: s.size ? 'saved' : 'none', size: s.size, pct: 0, err: cut ? undefined : human(e) }); return false; }
}
export const cancel = () => stop?.abort();
export async function load() {
  if (st.phase === 'ready' || st.phase === 'busy' || !st.size) return; if (loading) return loading;
  const size = st.size; set({ phase: 'load', err: undefined });
  return (loading = (async () => {
    write(TRY, '1');
    try {
      const url = MODELS[size].url, cores = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / (ios() ? 2 : 1)))), up = async (n: number) => { const { x } = await make(); const m = (await x.modelManager.getModels()).find(y => y.url === url); if (!m) throw new Error('missing'); try { await x.loadModel(m, { n_ctx: 2048, n_threads: n, n_gpu_layers: 0 }); } catch (e) { await x.exit().catch(() => {}); throw e; } return x; };
      // Несколько потоков работают только в изолированной странице; если не вышло, хватит одного
      try { w = await up(window.crossOriginIsolated ? cores : 1); } catch (e) { if ((e as Error).message === 'missing' || !window.crossOriginIsolated || cores === 1) throw e; w = await up(1); }
      set({ phase: 'ready' }); rest();
    } catch (e) { console.warn('Запуск модели', e); w = undefined; if ((e as Error).message === 'missing') { write(KEY); set({ phase: 'none', size: undefined, err: 'Система удалила файл модели. Его можно скачать снова' }); } else set({ phase: 'saved', err: human(e) }); } finally { write(TRY); loading = undefined; }
  })());
}
/** Освобождает память: модель остаётся на устройстве */
async function drop() { clearTimeout(idle); const x = w; w = undefined; await x?.exit().catch(() => {}); if (st.phase === 'ready' || st.phase === 'busy') set({ phase: 'saved' }); }
const rest = () => { clearTimeout(idle); idle = setTimeout(() => { if (st.phase === 'ready') drop(); }, 180e3); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && st.phase === 'ready' && ios()) drop(); });
export async function remove() { await drop(); try { const { x } = await make(); for (const m of Object.values(MODELS)) await x.cacheManager.delete(m.url).catch(() => {}); } catch (e) { console.warn(e); } write(KEY); set({ phase: 'none', size: undefined, pct: 0, err: undefined, off: false }); }
export function power(on: boolean) { write(KEY, JSON.stringify({ size: st.size, off: !on })); set({ off: !on, err: undefined }); if (!on) drop(); }
const can = () => !!st.size && !st.off && st.phase !== 'down';
async function ask<R>(a: Ask, text: string, temperature: number, live?: (part: string) => void, signal?: AbortSignal): Promise<R> {
  await load(); if (!w || aiState().phase !== 'ready') throw new Error(st.err ?? 'Модель не готова'); clearTimeout(idle); set({ phase: 'busy' }); const limit = new AbortController(), t = setTimeout(() => limit.abort(), 150e3), off = () => limit.abort(); signal?.addEventListener('abort', off); let out = '';
  try {
    const s = await w.createChatCompletion({ messages: [{ role: 'system', content: a.system }, ...a.shots.flatMap(([q, r]) => [{ role: 'user' as const, content: q }, { role: 'assistant' as const, content: r }]), { role: 'user', content: text }], max_tokens: 800, temperature, top_p: .9, seed: temperature ? Math.floor(Math.random() * 1e6) : 1, cache_prompt: true, chat_template_kwargs: { enable_thinking: false }, response_format: { type: 'json_schema', json_schema: { name: 'answer', schema: a.schema } }, stream: true, abortSignal: limit.signal } as never) as unknown as AsyncIterable<{ choices: { delta?: { content?: string | null } }[] }>;
    for await (const c of s) { out += c.choices[0]?.delta?.content ?? ''; live?.(out); }
    if (limit.signal.aborted) throw new Error('Остановлено'); return JSON.parse(out) as R;
  } finally { clearTimeout(t); signal?.removeEventListener('abort', off); if (aiState().phase === 'busy') set({ phase: 'ready' }); rest(); }
}
export const extract = async (text: string, temp = 0, live?: (titles: string[]) => void, signal?: AbortSignal) => (await ask<{ items: AiItem[] }>(PLAN, text, temp, p => live?.([...p.matchAll(/"title"\s*:\s*"((?:[^"\\]|\\.)+)"/g)].map(m => m[1])), signal)).items;
export const brain: Brain = { ready: can, extract, edit: async (text, list) => (await ask<{ ops: AiOp[] }>(EDIT, say(list, text), 0)).ops };
