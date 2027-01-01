import '@fontsource-variable/onest';
import './studio.css';
import { blank, CURRENCIES, contact, esc, minOf, pack, TEMPLATES, unpack, views, type Config } from './core.ts';

type Client = { id: string; link: string; status: string; fee: number };
const KEY = 'quote-studio', STATUS = ['Not sent', 'Sent', 'Replied', 'Paid', 'Said no'];
const app = document.getElementById('app')!, $ = <T extends HTMLElement = HTMLInputElement>(q: string) => app.querySelector<T>(q)!;
const load = (): Client[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter(x => x && typeof x.link === 'string' && unpack(x.link)) : []; } catch { return []; } };
let c: Config = blank(), list = load(), open = '';

const page = () => new URL('../', location.href).href.split('#')[0];
const link = () => `${page()}#${pack(c)}`;
const embed = () => `<iframe src="${link()}" title="Price calculator" style="width:100%;height:1150px;border:0"></iframe>`;
const pitch = () => c.l === 'ru'
  ? `Здравствуйте! Я сделал(а) для «${c.n}» образец калькулятора цены: клиент выбирает услугу, сразу видит стоимость и отправляет вам готовую заявку.\n\n${link()}\n\nЦены там примерные, поставлю ваши. Настройка стоит [ваша цена], один раз. Хотите такой на сайт?`
  : `Hi! I made a sample price calculator for ${c.n}. Customers pick what they need, see a price right away, and send you the details as a ready-made message.\n\n${link()}\n\nThe prices are examples, I'd put in your real ones. Setup is [your price], one time. Want it for your business?`;

app.innerHTML = `<header><b>Quote Studio</b><span id="earned"></span></header><main><div class="work">
<section><h1>Make a calculator for a business</h1>
<label>Business name<input id="n" maxlength="60" placeholder="Sparkle Cleaning Co."></label>
<div class="two"><label>Type of business<select id="t"></select></label><label>Page language<select id="l"><option value="en">English</option><option value="ru">Русский</option></select></label></div>
<div class="two"><label>Requests arrive by<select id="s"><option value="w">WhatsApp</option><option value="m">Text message</option><option value="e">Email</option></select></label><label><span id="pl"></span><input id="p" maxlength="80"></label></div><p class="hint" id="ph"></p>
<div class="two"><label>Currency<select id="c">${Object.keys(CURRENCIES).map(x => `<option>${x}</option>`).join('')}</select></label><label>Brand color<input id="a" type="color"></label></div></section>
<section><h2>Services and prices</h2><p class="hint">These are examples. Replace them with the owner’s real prices before the page goes live. Untick anything they don’t offer.</p><div id="rows"></div></section>
<section><h2>Send it</h2><label class="check"><input type="checkbox" id="x"> The business approved this page. Remove the “sample” banner</label>
<div class="acts"><button id="msg" class="main">Copy message</button><button id="lnk">Copy link</button><button id="emb">Copy website code</button><button id="save">Save business</button></div><p id="say" role="status"></p></section>
<section><h2>Your businesses</h2><div id="list"></div></section></div>
<div class="view"><iframe id="f" title="Preview of the calculator"></iframe></div></main>`;

const put = () => localStorage.setItem(KEY, JSON.stringify(list));
const say = (t: string) => { $('#say').textContent = t; };
let wait = 0;
function preview() { clearTimeout(wait); wait = window.setTimeout(() => { const f = $<HTMLIFrameElement>('#f'); if (!f.src) f.src = link(); else f.contentWindow!.location.replace(link()); }, 120); }
function hint() {
  const bad = c.p.trim() && !contact(c);
  $('#pl').textContent = c.s === 'e' ? 'Their email' : 'Their phone number'; $('#p').placeholder = c.s === 'e' ? 'hello@example.com' : '+1 555 010 0199';
  $('#p').type = c.s === 'e' ? 'email' : 'tel';
  $('#ph').textContent = bad ? (c.s === 'e' ? 'That email doesn’t look complete.' : 'Include the country code, like +1 or +7.') : '';
}
function rows() {
  $('#rows').innerHTML = views(c).map(v => `<h3>${esc(v.kind === 'qty' ? `${v.rows[0].label} (price for each)` : v.name)}</h3>${v.rows.map(r => `<div class="row"><input type="checkbox" data-on="${r.i}" ${r.off ? '' : 'checked'} aria-label="Offer ${esc(r.label)}"><input data-lab="${r.i}" value="${esc(r.label)}" maxlength="60" aria-label="Name" ${r.off ? 'disabled' : ''}><input data-pr="${r.i}" type="number" min="0" inputmode="decimal" value="${r.price}" aria-label="Price of ${esc(r.label)}" ${r.off ? 'disabled' : ''}></div>`).join('')}`).join('')
    + `<div class="row least"><h3>Minimum order</h3><input id="m" type="number" min="0" inputmode="decimal" value="${minOf(c)}" aria-label="Minimum order"></div>`;
}
function fill() {
  $('#t').innerHTML = Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}">${t.name[0]}</option>`).join('');
  for (const k of ['n', 't', 'l', 's', 'p', 'c', 'a'] as const) $(`#${k}`).value = c[k];
  $('#x').checked = !!c.x; hint(); rows(); preview();
}
function clients() {
  const paid = list.filter(x => x.status === 'Paid'), sent = list.filter(x => x.status !== 'Not sent').length;
  $('#earned').textContent = `${sent} sent, ${paid.length} paid, ${paid.reduce((a, x) => a + x.fee, 0).toLocaleString('en-US')} earned`;
  $('#list').innerHTML = list.length ? list.map(x => `<div class="client" data-id="${x.id}"><button data-open>${esc(unpack(x.link)!.n)}</button><select aria-label="Status">${STATUS.map(t => `<option ${t === x.status ? 'selected' : ''}>${t}</option>`).join('')}</select><input type="number" min="0" inputmode="decimal" value="${x.fee || ''}" placeholder="Fee" aria-label="Fee"><button data-del aria-label="Remove ${esc(unpack(x.link)!.n)}">×</button></div>`).join('') : '<p class="hint">Businesses you save show up here, so you can track who replied and who paid.</p>';
}
const ready = () => {
  if (!c.n.trim()) { say('Enter the business name first.'); $('#n').focus(); return false; }
  if (!contact(c)) { say('Add a working phone number or email first, so requests reach the owner.'); $('#p').focus(); return false; }
  return true;
};
function save() {
  const old = list.find(x => x.id === open);
  if (old) old.link = pack(c); else { open = crypto.randomUUID(); list.unshift({ id: open, link: pack(c), status: 'Not sent', fee: 0 }); }
  put(); clients();
}
async function copy(t: string, done: string) { try { await navigator.clipboard.writeText(t); say(done); } catch { prompt('Copy this:', t); } }

app.addEventListener('input', e => {
  const t = e.target as HTMLInputElement, d = t.dataset;
  const at = (i: string) => views(c).flatMap(v => v.rows).find(r => r.i === +i)!;
  if (t.closest('.client')) return;
  if (d.on) { if (t.checked) delete c.o[+d.on]; else c.o[+d.on] = 0; rows(); $(`[data-on="${d.on}"]`).focus(); }
  else if (d.lab) c.o[+d.lab] = [t.value, at(d.lab).price];
  else if (d.pr) c.o[+d.pr] = [at(d.pr).label, Math.max(0, +t.value || 0)];
  else if (t.id === 'm') c.m = Math.max(0, +t.value || 0);
  else if (t.id === 'x') { if (t.checked) c.x = 1; else delete c.x; }
  else {
    (c as Record<string, unknown>)[t.id] = t.value;
    if ('tlc'.includes(t.id)) { c.o = {}; delete c.m; rows(); } // rows belong to the template, language and currency
    hint();
  }
  say(''); preview();
});
app.addEventListener('change', e => {
  const t = e.target as HTMLInputElement, box = t.closest<HTMLElement>('.client'), x = list.find(y => y.id === box?.dataset.id); if (!x) return;
  if (t.tagName === 'SELECT') x.status = t.value; else x.fee = Math.max(0, +t.value || 0);
  put(); clients();
});
app.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('button'); if (!b) return;
  const id = b.closest<HTMLElement>('.client')?.dataset.id;
  if (id) {
    const x = list.find(y => y.id === id)!;
    if ('del' in b.dataset) { if (!confirm(`Remove ${unpack(x.link)!.n} from your list?`)) return; list = list.filter(y => y !== x); if (open === id) open = ''; put(); clients(); }
    else { c = unpack(x.link)!; open = id; fill(); scrollTo({ top: 0 }); }
    return;
  }
  if (!ready()) return;
  if (b.id === 'msg') void copy(pitch(), 'Message copied. Put your price in the brackets, then send it.');
  if (b.id === 'lnk') void copy(link(), 'Link copied.');
  if (b.id === 'emb') void copy(embed(), 'Website code copied. It goes in an HTML block on their site.');
  if (b.id === 'save') { save(); c = blank(); open = ''; fill(); say('Saved. The form is clear for the next business.'); }
});
fill(); clients();
