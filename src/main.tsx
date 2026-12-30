import { createRoot } from 'react-dom/client';
import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import './ui/style.css';
import { App } from './App.tsx';
import { init } from './core/store.ts';
import { native } from './platform/backup.ts';

createRoot(document.getElementById('root')!).render(<App />);
init();
// Просим систему не очищать данные приложения при нехватке места
navigator.storage?.persist?.().catch(() => {});
if (!native && 'serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Офлайн-режим недоступен', e));
