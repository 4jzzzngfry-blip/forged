import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = import.meta.dirname, out = join(root, '../dist/arena'), wasm = join(root, '../node_modules/@mediapipe/tasks-vision');
/** Кладёт движок распознавания рядом с игрой и готовит работу без интернета */
const offline = (): Plugin => ({
  name: 'arena-offline', apply: 'build',
  closeBundle() {
    mkdirSync(join(out, 'wasm'), { recursive: true });
    for (const e of ['js', 'wasm']) cpSync(join(wasm, `wasm/vision_wasm_internal.${e}`), join(out, `wasm/vision_wasm_internal.${e}`));
    cpSync(join(wasm, 'LICENSE'), join(out, 'wasm/LICENSE.txt'));
    const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'sw.js' && !f.name.endsWith('.txt')).map(f => join(f.parentPath, f.name).slice(out.length + 1).replace(/\\/g, '/')).sort();
    const h = createHash('sha256'); files.forEach(f => h.update(f).update(readFileSync(join(out, f))));
    writeFileSync(join(out, 'sw.js'), `const C='arena-${h.digest('hex').slice(0, 12)}',F=${JSON.stringify(['./', ...files])};
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('arena-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
e.respondWith(caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request).catch(()=>e.request.mode==='navigate'?caches.match(new URL('./',location.href).href):Response.error())));});
`);
  },
});
export default defineConfig({ root, base: './', plugins: [offline()], build: { outDir: out, emptyOutDir: true, target: 'es2022' } });
