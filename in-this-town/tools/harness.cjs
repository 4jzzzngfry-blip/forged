// serves src bundle + work dir to headless Chromium (software WebGL)
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const MIME = { '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.html': 'text/html', '.json': 'application/json' };
exports.open = async (dir, bundle) => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<!doctype html><body style="margin:0"><script src="/' + bundle + '"></script>'); } const f = path.join(dir, path.normalize(u)); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  await new Promise(k => srv.listen(0, '127.0.0.1', k));
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-watchdog'] }), p = await b.newPage();
  p.on('console', m => { const t = m.text(); if (!/GPU stall|GL Driver|favicon|404/.test(t)) console.log('[page]', t.slice(0, 1500)); }); p.on('pageerror', e => console.log('[err]', String(e.stack || e).slice(0, 1200)));
  p.setDefaultTimeout(0); await p.goto('http://127.0.0.1:' + srv.address().port + '/'); await p.waitForFunction('window.ready');
  return { page: p, close: async () => { await b.close(); srv.close(); } };
};
