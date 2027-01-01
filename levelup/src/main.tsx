import { createRoot } from 'react-dom/client';
import './ui/style.css';
import { App } from './App.tsx';
import { flushed, init, onError, settings } from './core/store.ts';
import { toast } from './ui/kit.tsx';
import { auto } from './platform/backup.ts';
import { start } from './platform/notify.ts';
import { applyTheme } from './screens/Settings.tsx';

onError.fn = toast;
createRoot(document.getElementById('root')!).render(<App />);
init().then(() => { if (settings().ready) applyTheme(settings().theme); start(); auto().catch(e => console.warn('Автокопия не создана', e)); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(settings().theme));
// Просим систему не очищать данные при нехватке места
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const had = !!navigator.serviceWorker.controller; let fresh = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) fresh = true; });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (fresh && !document.querySelector('[role=dialog],.full,.ob')) flushed().then(() => location.reload()); } else navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {}); });
  navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Офлайн-режим недоступен', e));
}
