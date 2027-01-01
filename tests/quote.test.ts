import assert from 'node:assert/strict';
import { blank, contact, CURRENCIES, inkOn, money, pack, quote, sendUrl, shown, start, TEMPLATES, unpack, views, type Config } from '../quote/src/core.ts';
const c = blank(); let q = quote(c, start(c));
assert.deepEqual([q.low, q.high, q.floor], [140, 165, false]); // 60 + 2×25 + 1×30
q = quote(c, { ...start(c), 3: 0, 4: 0 }); assert.deepEqual([q.low, q.floor], [90, true]);
c.o = { 0: 0, 3: ['Rooms "A"', 40] }; q = quote(c, start(c));
assert.equal(q.low, 130 + 80 + 30); assert.equal(shown(c)[0].rows.length, 2); assert.equal(views(c)[0].rows.length, 3);
const full: Config = { ...c, n: 'Чистый дом & Co', p: '+7 999 123-45-67', l: 'ru', c: '₽', m: 0, x: 1 };
assert.deepEqual(unpack(pack(full)), full); assert.match(pack(full), /^[\w-]+$/);
for (const bad of ['', '%%%', btoa('null'), btoa('{"t":"constructor"}')]) assert.equal(unpack(bad), null);
const evil = unpack(pack({ ...full, a: 'red;}', s: 'z', c: 'toString', o: { 1: ['x', -5] } } as unknown as Config))!;
assert.deepEqual([evil.a, evil.s, evil.c, evil.o], ['#1557ff', 'w', '$', {}]);
assert.equal(contact({ ...blank(), p: '(555) 010-0199' }), '15550100199'); assert.equal(contact({ ...blank(), c: '₽', p: '8 999 123 45 67' }), '79991234567');
assert.equal(contact({ ...blank(), p: '123' }), ''); assert.equal(contact({ ...blank(), s: 'e', p: 'a@b.co?bcc=x@y.z' }), '');
assert.equal(sendUrl({ ...blank(), p: '+15550100199' }, 'a & b', ''), 'https://wa.me/15550100199?text=a%20%26%20b');
assert.equal(inkOn('#ffffff'), '#10182b'); assert.equal(inkOn('#000000'), '#ffffff'); assert.equal(money(1200, blank()), '$1,200');
for (const t of Object.keys(TEMPLATES)) for (const k of Object.keys(CURRENCIES)) { const z = { ...blank(), t, c: k }, r = quote(z, start(z)); assert.ok(r.low > 0 && r.high > r.low); }
console.log('✓ quote: pricing, links, contacts');
