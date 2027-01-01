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
    const all = readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'sw.js' && !f.name.endsWith('.txt')).map(f => join(f.parentPath, f.name).slice(out.length + 1).replace(/\\/g, '/')).sort(), files = all.filter(f => !f.endsWith('.wasm')), wasm = all.filter(f => f.endsWith('.wasm'));
    const h = createHash('sha256'); files.forEach(f => h.update(f).update(readFileSync(join(out, f))));
    writeFileSync(join(out, 'sw.js'), `const C='levelup-${h.digest('hex').slice(0, 12)}',F=${JSON.stringify(['./', ...files])},W=${JSON.stringify(wasm)},A='lvlai-wasm';
// Движок ИИ большой, поэтому хранится отдельно и скачивается, только когда человек включил модель
const engine=async q=>{const c=await caches.open(A),h=await c.match(q.url);if(h)return h;const r=await fetch(q);if(r.ok){await c.put(q.url,r.clone());const keep=W.map(u=>new URL(u,self.registration.scope).href);for(const k of await c.keys())if(!keep.includes(k.url))await c.delete(k)}return r};
// Эти заголовки разрешают модели работать в несколько потоков
const iso=r=>{if(!r||!r.ok)return r;const h=new Headers(r.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');return new Response(r.body,{status:r.status,headers:h})};
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('levelup-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
if(e.request.url.endsWith('.wasm')){e.respondWith(engine(e.request));return}
const nav=e.request.mode==='navigate';e.respondWith(caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request).catch(()=>nav?caches.match(new URL('./',location.href).href):Response.error())).then(r=>nav||e.request.destination==='worker'?iso(r):r));});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(w=>{const t=w.find(x=>x.url.startsWith(self.registration.scope));return t?t.focus():clients.openWindow('./')}));});
`);
  },
});
export default defineConfig({ root, base: './', plugins: [react(), offline()], optimizeDeps: { exclude: ['@wllama/wllama'] }, server: { headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } }, build: { outDir: out, emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 900 } });
