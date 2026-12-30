import { createRoot } from 'react-dom/client';
import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import './ui/style.css';
import { App } from './App.tsx';
import { flushed, init } from './core/store.ts';
import { toast } from './ui/kit.tsx';
import { native } from './platform/backup.ts';

createRoot(document.getElementById('root')!).render(<App />);
init();
// Просим систему не очищать данные приложения при нехватке места
navigator.storage?.persist?.().catch(() => {});
if (!native && 'serviceWorker' in navigator && import.meta.env.PROD) {
  // Новая версия подхватывается сама: перезапуск, когда приложение свёрнуто
  const had = !!navigator.serviceWorker.controller; let fresh = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { fresh = true; toast('Загружена новая версия. Она включится, когда свернёшь приложение'); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (fresh) flushed().then(() => location.reload()); } else navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {}); });
  navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Офлайн-режим недоступен', e));
}
