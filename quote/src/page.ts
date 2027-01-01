import '@fontsource-variable/onest';
import './page.css';
import { blank, contact, esc, inkOn, money, quote, sendUrl, shown, start, unpack, type Choice, type Config } from './core.ts';

const W = {
  en: { h: 'Get your price', your: 'Your business', sub: 'Pick what you need. The estimate updates as you go.', est: 'Estimate', min: 'Minimum order applied', note: 'The final price is confirmed before work starts.', name: 'Your name', when: 'When do you need it?', whenH: 'This Saturday morning', w: 'Send on WhatsApp', m: 'Send by text', e: 'Send by email', demo: 'Sample page. Example prices, not an official site.', less: 'Fewer', more: 'More', hi: 'Hi! I used your price calculator.', from: 'Name', date: 'When', need: 'Enter your name to send the request.', no: 'Contact details haven’t been added to this page yet.', subj: 'Quote request' },
  ru: { h: 'Узнайте цену', your: 'Ваша компания', sub: 'Выберите, что нужно. Цена сразу пересчитается.', est: 'Предварительно', min: 'Учтён минимальный заказ', note: 'Точную цену подтвердим до начала работы.', name: 'Ваше имя', when: 'Когда нужно?', whenH: 'В субботу утром', w: 'Отправить в WhatsApp', m: 'Отправить в СМС', e: 'Отправить на почту', demo: 'Образец. Цены примерные, сайт не официальный.', less: 'Меньше', more: 'Больше', hi: 'Здравствуйте! Посчитал(а) цену на вашем сайте.', from: 'Имя', date: 'Когда', need: 'Укажите имя, чтобы отправить заявку.', no: 'На этой странице пока не указаны контакты.', subj: 'Заявка на расчёт' },
};
const app = document.getElementById('app')!, $ = <T extends HTMLElement>(q: string) => app.querySelector<T>(q)!;
let c: Config, s: Choice, last = '';

function draw() {
  c = unpack(location.hash.slice(1)) ?? { ...blank(), n: 'Bright Home Cleaning' };
  const w = W[c.l], shape = c.t + JSON.stringify(Object.keys(c.o).filter(k => c.o[+k] === 0));
  if (shape !== last) { s = start(c); last = shape; } // the studio preview keeps its choices while you type
  document.documentElement.lang = c.l; document.title = `${c.n || w.your}: ${w.h}`;
  document.documentElement.style.setProperty('--a', c.a); document.documentElement.style.setProperty('--on', inkOn(c.a));
  app.innerHTML = `${c.x ? '' : `<p class="demo">${w.demo}</p>`}
  <main><header><p class="biz">${esc(c.n || w.your)}</p><h1>${w.h}</h1><p>${w.sub}</p></header>
  <div class="cols"><form>${shown(c).map((v, g) => v.kind === 'qty'
    ? `<div class="qty"><span id="q${g}">${esc(v.rows[0].label)}</span><div role="group" aria-labelledby="q${g}"><button type="button" data-q="${v.rows[0].i}" data-d="${-v.step}" data-min="${v.min}" data-max="${v.max}" aria-label="${w.less}">−</button><output id="n${v.rows[0].i}"></output><button type="button" data-q="${v.rows[0].i}" data-d="${v.step}" data-min="${v.min}" data-max="${v.max}" aria-label="${w.more}">+</button></div></div>`
    : `<fieldset><legend>${esc(v.name)}</legend>${v.rows.map(r => `<label><input type="${v.kind === 'pick' ? 'radio' : 'checkbox'}" name="g${g}" value="${r.i}" ${s[r.i] ? 'checked' : ''}><span>${esc(r.label)}</span><small>${r.price ? (v.kind === 'add' || g > 0 ? '+' : '') + money(r.price, c) : ''}</small></label>`).join('')}</fieldset>`).join('')}
    <div class="who"><label>${w.name}<input id="name" autocomplete="name" maxlength="60"></label><label>${w.when}<input id="when" placeholder="${w.whenH}" maxlength="80"></label></div></form>
  <aside><div class="slip"><div id="lines"></div><div class="sum" aria-live="polite"><span>${w.est}</span><strong id="total"></strong></div><p id="floor">${w.min}</p></div>
  <button id="send" type="button">${w[c.s]}</button><p id="msg" role="status"></p><p class="note">${w.note}</p></aside></div></main>`;
  tally();
}
const range = () => { const q = quote(c, s); return `${money(q.low, c)} – ${money(q.high, c)}`; };
function tally() {
  const q = quote(c, s);
  $('#lines').innerHTML = q.lines.map(l => `<div><span>${esc(l.label)}${l.n > 1 ? ` × ${l.n}` : ''}</span><i></i><b>${money(l.sum, c)}</b></div>`).join('');
  $('#total').textContent = range(); $('#floor').hidden = !q.floor;
  app.querySelectorAll<HTMLButtonElement>('[data-q]').forEach(b => {
    const { q: i, d, min, max } = b.dataset, n = s[+i!]; $(`#n${i}`).textContent = String(n);
    b.disabled = +d! < 0 ? n <= +min! : n >= +max!;
  });
}
app.addEventListener('input', () => { $('#msg').textContent = ''; });
app.addEventListener('submit', e => e.preventDefault());
app.addEventListener('change', e => {
  const t = e.target as HTMLInputElement; if (!t.name.startsWith('g')) return;
  app.querySelectorAll<HTMLInputElement>(`[name="${t.name}"]`).forEach(x => { s[+x.value] = +x.checked; }); tally();
});
app.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('button'); if (!b) return;
  if (b.dataset.q) { const i = +b.dataset.q; s[i] = Math.min(+b.dataset.max!, Math.max(+b.dataset.min!, s[i] + +b.dataset.d!)); tally(); return; }
  const w = W[c.l], name = $<HTMLInputElement>('#name').value.trim(), when = $<HTMLInputElement>('#when').value.trim(), msg = $('#msg');
  if (!contact(c)) { msg.textContent = w.no; return; }
  if (!name) { msg.textContent = w.need; $('#name').focus(); return; }
  msg.textContent = '';
  const text = [w.hi, '', ...quote(c, s).lines.map(l => `• ${l.label}${l.n > 1 ? ` × ${l.n}` : ''}`), '', `${w.est}: ${range()}`, `${w.from}: ${name}`, ...(when ? [`${w.date}: ${when}`] : [])].join('\n');
  const url = sendUrl(c, text, `${w.subj}: ${name}`);
  if (c.s === 'w') window.open(url, '_blank', 'noopener'); else location.href = url;
});
addEventListener('hashchange', draw);
draw();
