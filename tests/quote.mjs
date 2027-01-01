// Quote Studio end to end: build a page, copy it, open it as a customer, send. Needs a build first
import assert from 'node:assert/strict';
import { createRequire } from 'node:module'; import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = +(process.env.PORT ?? 4392), SHOTS = process.env.SHOTS, U = `http://localhost:${PORT}/quote/`; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' };
createServer(async (q, r) => { let u = decodeURI(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; try { const b = await readFile(new URL('../dist' + u, import.meta.url)); r.writeHead(200, { 'content-type': T[u.split('.').pop()] ?? 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(PORT);
const b = await chromium.launch(), errors = [];
const ctx = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] }); await c.route('https://wa.me/**', r => r.fulfill({ body: 'ok' })); const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && errors.push(m.text())); return p; };
const fits = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sideways scroll');
const shot = async (p, n, fullPage) => { await p.waitForTimeout(400); await fits(p); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage }); };
const clip = p => p.evaluate(() => navigator.clipboard.readText());

const p = await ctx(1280, 900); await p.goto(U + 'studio/');
await p.getByRole('button', { name: 'Скопировать сообщение' }).click(); await p.getByText('Сначала укажи название компании.').waitFor();
await p.locator('#l').selectOption('en'); await p.locator('#c').selectOption('$'); await p.locator('#n').fill('Tom & "Jerry" <b>Detailing</b>'); await p.locator('#t').selectOption('detail'); await p.locator('#p').fill('555 010 0199'); await p.locator('#a').fill('#d6301f');
await p.locator('[data-pr="2"]').fill('250'); await p.locator('[data-on="0"]').uncheck();
await p.getByRole('button', { name: 'Скопировать сообщение' }).click(); const pitch = await clip(p); assert.match(pitch, /sample price calculator/); await shot(p, 'studio-desktop');
await p.getByRole('button', { name: 'Скопировать код для сайта' }).click(); assert.match(await clip(p), /^<iframe src="http[^"]+" title/);
await p.getByRole('button', { name: 'Сохранить компанию' }).click(); await p.locator('.client select').selectOption('Оплачено'); await p.locator('.client input').fill('150'); await p.locator('.client input').blur(); await p.getByText('Отправлено: 1, оплачено: 1, заработано: 150').waitFor();
await p.reload(); await p.getByText('заработано: 150').waitFor(); await p.locator('[data-open]').click(); assert.equal(await p.locator('[data-pr="2"]').inputValue(), '250'); console.log('✓ studio');

const m = await ctx(390, 844); await m.goto(pitch.match(/http\S+/)[0]);
await m.getByText('Sample page.').waitFor(); assert.equal(await m.locator('.biz').textContent(), 'Tom & "Jerry" <b>Detailing</b>'); assert.equal(await m.getByText('Exterior wash').count(), 0);
await m.getByLabel('Full detail').check(); await m.getByLabel('SUV').check(); await m.getByLabel('Hand wax').check(); assert.equal(await m.locator('#total').textContent(), '$340 – $395');
await m.getByRole('button', { name: 'Send on WhatsApp' }).click(); await m.getByText('Enter your name to send').waitFor();
await m.getByLabel('Your name').fill('Sam'); assert.equal(await m.locator('#msg').textContent(), ''); await shot(m, 'customer-phone', true);
const [w] = await Promise.all([m.waitForEvent('popup'), m.getByRole('button', { name: 'Send on WhatsApp' }).click()]); await w.waitForURL(/wa\.me/);
const u = new URL(w.url()); assert.equal(u.pathname, '/15550100199'); assert.match(u.searchParams.get('text'), /Full detail[\s\S]*\$340 – \$395\nName: Sam$/); console.log('✓ customer');
const s = await ctx(360, 740); await s.goto(U + 'studio/'); await s.locator('#l').selectOption('ru'); await s.locator('#c').selectOption('₽'); await s.locator('#t').selectOption('move'); await s.locator('#n').fill('Быстрый переезд'); await s.locator('#p').fill('8 999 123 45 67'); await s.getByRole('button', { name: 'Скопировать сообщение' }).click(); assert.match(await clip(s), /образец калькулятора/); await s.getByRole('button', { name: 'Сохранить компанию' }).click(); assert.equal(await s.locator('#c').inputValue(), '₽'); await shot(s, 'studio-phone', true);
await s.goto('about:blank'); await s.goto(U + '#' + Buffer.from(JSON.stringify({ t: 'move', l: 'ru', c: '₽', n: 'Быстрый переезд', x: 1 })).toString('base64url')); assert.equal(await s.locator('.demo').count(), 0); await shot(s, 'customer-ru', true);
assert.deepEqual(errors, []); await b.close(); console.log('✓ phone, Russian, no errors'); process.exit();
