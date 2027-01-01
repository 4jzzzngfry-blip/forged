import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = import.meta.dirname, out = join(root, '../dist/levelup');
/** Service worker, который целиком сохраняет приложение для работы без интернета */
const offline = (): Plugin => ({
  name: 'levelup-offline', apply: 'build',
  closeBundle() {
    const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'sw.js' && !f.name.endsWith('.txt')).map(f => join(f.parentPath, f.name).slice(out.length + 1).replace(/\\/g, '/')).sort();
    const h = createHash('sha256'); files.forEach(f => h.update(f).update(readFileSync(join(out, f))));
    writeFileSync(join(out, 'sw.js'), `const C='levelup-${h.digest('hex').slice(0, 12)}',F=${JSON.stringify(['./', ...files])};
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('levelup-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
e.respondWith(caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request).catch(()=>e.request.mode==='navigate'?caches.match(new URL('./',location.href).href):Response.error())));});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(w=>{const t=w.find(x=>x.url.startsWith(self.registration.scope));return t?t.focus():clients.openWindow('./')}));});
`);
  },
});
export default defineConfig({ root, base: './', plugins: [react(), offline()], build: { outDir: out, emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 900 } });
