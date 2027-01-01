// Blocky avatar builder: rigid block parts on the actor skeleton, drawn faces, block hair
import { T, V, clamp, lerp, rng } from './core.js'; import { Actor } from './actor.js';
const shade = (c, k) => '#' + new T.Color(c).multiplyScalar(k).getHexString(), P2 = Math.PI * 2;

/** geometry soup with per-part bone index, vertex colour and atlas uv */
class Soup {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.b = []; this.i = []; }
  add(g, bone, col, uvf) {
    const q = g.index ? g : g, pos = q.attributes.position, nor = q.attributes.normal, base = this.p.length / 3, c = new T.Color(col);
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i); this.p.push(x, y, z); this.n.push(nx, ny, nz); const uv = uvf?.(x, y, z, nx, ny, nz); this.u.push(...(uv || [.98, .02])); uv ? this.c.push(1, 1, 1) : this.c.push(c.r, c.g, c.b); this.b.push(bone, 0, 0, 0); }
    if (q.index) for (const k of q.index.array) this.i.push(base + k); else for (let k = 0; k < pos.count; k++) this.i.push(base + k);
  }
}
/** rounded box: unit cube grid pushed onto a superellipsoid-ish bevel */
function rbox(w, h, d, r = .03, s = 3, taper = 0) {
  const g = new T.BoxGeometry(w, h, d, s + 2, s + 2, s + 2), p = g.attributes.position, n = g.attributes.normal, a = [w / 2, h / 2, d / 2]; r = Math.min(r, ...a.map(x => x * .98));
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)], f = q.map((v, k) => { const e = Math.round((v / a[k] * .5 + .5) * (s + 2)), N = s + 2; if (e === 0 || e === N) return Math.sign(v) * a[k]; const m = a[k] - r; if (e === 1 || e === N - 1) return Math.sign(v) * m; return v / a[k] * m; });
    const inn = f.map((v, k) => clamp(v, -(a[k] - r), a[k] - r)), dl = f.map((v, k) => v - inn[k]), L = Math.hypot(...dl); let o = f, nn = [n.getX(i), n.getY(i), n.getZ(i)];
    if (L > 1e-6) { nn = dl.map(v => v / L); o = inn.map((v, k) => v + nn[k] * r); }
    const tp = 1 + taper * (o[1] / h); p.setXYZ(i, o[0] * tp, o[1], o[2]); n.setXYZ(i, ...nn);
  }
  return g;
}
function lathe(prof, n = 28) { const g = new T.LatheGeometry(prof.map(([x, y]) => new T.Vector2(x, y)), n); g.rotateY(Math.PI); return g; }
/** chunky hair lock: bent tapered capsule through points */
function lock(pts, r0, r1, flat = 1, seg = 6) {
  const c = new T.CatmullRomCurve3(pts.map(p => V(...p))), g = new T.TubeGeometry(c, seg, 1, 7, false), p = g.attributes.position, ce = []; for (let i = 0; i <= seg; i++) ce.push(c.getPointAt(i / seg));
  for (let i = 0; i <= seg; i++) { const k = i / seg, r = lerp(r0, r1, k) * Math.min(1, .55 + 3 * k) * (k > .86 ? Math.sqrt(Math.max(.02, 1 - ((k - .86) / .14) ** 2)) : 1); for (let j = 0; j <= 7; j++) { const q = i * 8 + j, x = V(p.getX(q), p.getY(q), p.getZ(q)).sub(ce[i]); x.multiplyScalar(r); x.y *= flat; x.add(ce[i]); p.setXYZ(q, x.x, x.y, x.z); } }
  g.computeVertexNormals(); return g;
}
const mv = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z)); return g; };

// ------------------------------------------------------------------ faces
class Face {
  constructor(o) { this.o = { iris: '#4c7a4a', brow: '#3a2a1e', skin: '#e8b795', lash: 0, ...o }; const c = this.c = document.createElement('canvas'); c.width = c.height = 512; this.x = c.getContext('2d'); this.tex = new T.CanvasTexture(c); this.tex.colorSpace = T.SRGBColorSpace; this.tex.generateMipmaps = true; this.tex.anisotropy = 4; this.key = ''; }
  draw(f) {
    const key = Object.entries(f).map(([k, v]) => k + (typeof v === 'number' ? v.toFixed(2) : v)).join(); if (key === this.key) return; this.key = key;
    const { x, o } = this, g = k => f[k] || 0; x.clearRect(0, 0, 512, 512); x.lineCap = x.lineJoin = 'round';
    const es = o.es || 1, EY = 232, EX = 92, W = 37 * es, H = 52 * es * (1 + g('wide') * .2), lid = clamp(g('blink') + 0), sq = g('squint') * .5;
    for (const s of [-1, 1]) {
      const cx = 256 + s * EX;
      x.save(); x.beginPath(); const top = EY - H * (1 - lid * 1.0 - sq * .35), bot = EY + H * (1 - lid * .92 - sq * .6);
      if (bot - top > 7) {
        x.ellipse(cx, (top + bot) / 2, W, (bot - top) / 2, 0, 0, P2); x.fillStyle = '#fbfaf6'; x.fill(); x.save(); x.clip();
        const gx = cx + g('gx') * W * .46 - s * 2, gy = EY + 4 + g('gy') * H * .42, R = W * (.80 - g('wide') * .16);
        x.fillStyle = o.iris; x.beginPath(); x.ellipse(gx, gy, R, R * 1.18, 0, 0, P2); x.fill(); x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(gx, gy - R * .4, R, R * .9, 0, 0, P2); x.fill();
        x.fillStyle = '#0c0a0c'; x.beginPath(); x.ellipse(gx, gy, R * .58, R * .74, 0, 0, P2); x.fill(); x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.ellipse(gx - R * .32, gy - R * .5, R * .27, R * .32, 0, 0, P2); x.fill(); x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.arc(gx + R * .35, gy + R * .5, R * .15, 0, P2); x.fill();
        x.fillStyle = 'rgba(20,10,20,.22)'; x.fillRect(cx - W, top, W * 2, H * .3); x.restore();
        x.strokeStyle = '#1a1214'; x.lineWidth = 9 + (o.lash ? 3 : 0); x.beginPath(); x.ellipse(cx, (top + bot) / 2, W, (bot - top) / 2, 0, Math.PI * 1.04, Math.PI * 1.96); x.stroke();
        if (o.lash) { x.lineWidth = 7; x.beginPath(); x.moveTo(cx + s * W * .9, top + H * .5); x.lineTo(cx + s * (W + 15), top + H * .24); x.stroke(); }
      } else { x.strokeStyle = '#1a1214'; x.lineWidth = 10; x.beginPath(); x.moveTo(cx - W, EY + 12); x.quadraticCurveTo(cx, EY + 24 + (g('smile') > .5 ? -26 : 0), cx + W, EY + 12); x.stroke(); }
      x.restore();
      if (g('worn') + g('sad') * .5 > .2) { x.strokeStyle = 'rgba(90,40,60,.22)'; x.lineWidth = 7; x.beginPath(); x.arc(cx, EY + H * .55, W * .9, .5, 2.64); x.stroke(); }
      // brows
      const by = EY - H - 20 - g('browUp') * 24 - g('wide') * 8 + g('browDown') * 15, inn = by - g('browIn') * 20 + g('browDown') * 15, out = by + 5 + g('browIn') * 9 - g('browDown') * 7;
      x.strokeStyle = o.brow; x.lineWidth = o.browW || 15; x.beginPath(); x.moveTo(cx - s * 40, inn); x.quadraticCurveTo(cx, (inn + out) / 2 - 9, cx + s * 42, out); x.stroke();
      if (o.blush) { x.fillStyle = `rgba(230,90,90,${.16 + g('smile') * .12})`; x.beginPath(); x.ellipse(256 + s * 140, 318, 34, 20, 0, 0, P2); x.fill(); }
      if (g('tear')) { const k = clamp(g('tear')), y = EY + H * .8; x.strokeStyle = 'rgba(190,225,255,.75)'; x.lineWidth = 9; x.beginPath(); x.moveTo(cx + s * 8, y); x.lineTo(cx + s * 12, y + 120 * k); x.stroke(); x.fillStyle = 'rgba(235,248,255,.95)'; x.beginPath(); x.arc(cx + s * 12, y + 120 * k, 9, 0, P2); x.fill(); }
    }
    if (o.freckles) { x.fillStyle = 'rgba(150,80,50,.35)'; const r = rng(4); for (let i = 0; i < 14; i++) { x.beginPath(); x.arc(256 + (r() - .5) * 250, 296 + r() * 24, 3.4, 0, P2); x.fill(); } }
    if (o.age) { x.strokeStyle = 'rgba(110,55,35,.3)'; x.lineWidth = 5; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(256 + s * 72, 322); x.quadraticCurveTo(256 + s * 98, 350, 256 + s * 92, 392); x.stroke(); } for (const y of [104, 124]) { x.beginPath(); x.moveTo(190, y); x.quadraticCurveTo(256, y - 7, 322, y); x.stroke(); } }
    // mouth
    const my = 374, mw = 56 * (1 + g('stretch') * .35 + g('smile') * .38 - g('pucker') * .5 - g('press') * .15), cv = (g('smile') * 30 - g('sad') * 24), op = clamp(g('open') + g('part') * .25) * 74;
    x.strokeStyle = '#4a1f1c'; x.lineWidth = 10;
    if (op > 5) {
      const sm = clamp(g('smile') / .45), P = new Path2D();
      if (sm < .55) { const rx = mw * lerp(.6, .9, sm) * (1 - .12 * clamp(op / 40)), ry = op * .62; P.ellipse(256, my + op * .22 - cv * .1, rx, ry, 0, 0, P2); }
      else { P.moveTo(256 - mw, my - cv * .55); P.quadraticCurveTo(256, my + cv * .35 - op * .22, 256 + mw, my - cv * .55); P.quadraticCurveTo(256 + mw * .75, my + cv * .5 + op * 1.25, 256, my + cv * .5 + op * 1.25); P.quadraticCurveTo(256 - mw * .75, my + cv * .5 + op * 1.25, 256 - mw, my - cv * .55); P.closePath(); }
      x.fillStyle = '#4b1216'; x.fill(P); x.save(); x.clip(P); x.fillStyle = '#d9606a'; x.beginPath(); x.ellipse(256, my + cv * .5 + op * 1.25, mw * .62, op * .5, 0, 0, P2); x.fill(); x.fillStyle = '#fffdf7'; x.fillRect(256 - mw, my - 40, mw * 2, 40 + cv * .2 + Math.min(11, op * .3)); if (o.gap && g('smile') > .3) { x.fillStyle = '#4b1216'; x.fillRect(258, my - 20, 17, 60); } x.restore(); x.stroke(P);
    } else { x.beginPath(); x.moveTo(256 - mw, my - cv * .5); x.quadraticCurveTo(256, my + cv * .8, 256 + mw, my - cv * .5); x.stroke(); }
    if (o.stache) { x.fillStyle = o.stache; x.beginPath(); x.moveTo(256, 334); x.quadraticCurveTo(330, 328, 348, 366); x.quadraticCurveTo(300, 364, 256, 356); x.quadraticCurveTo(212, 364, 164, 366); x.quadraticCurveTo(182, 328, 256, 334); x.fill(); }
    if (o.glasses) { x.strokeStyle = o.glasses; x.lineWidth = 10; for (const s of [-1, 1]) { x.beginPath(); x.roundRect(256 + s * EX - 56, EY - 58, 112, 116, 34); x.stroke(); x.fillStyle = 'rgba(200,230,255,.10)'; x.fill(); } x.beginPath(); x.moveTo(220, EY - 8); x.quadraticCurveTo(256, EY - 26, 292, EY - 8); x.stroke(); }
    this.tex.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ outfits painted on the torso atlas
const FIT = {
  jacket(x, f, o) { base(x, o.top); if (!f) { seam(x, 256, 0, 256, 512); return hem(x, o.top); } x.fillStyle = o.in || '#ddd6c8'; x.beginPath(); x.moveTo(176, 0); x.lineTo(336, 0); x.lineTo(308, 512); x.lineTo(204, 512); x.fill(); if (o.stripe) { x.fillStyle = o.stripe; for (let y = 60; y < 512; y += 62) x.fillRect(190, y, 134, 22); } x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 9; line(x, [[176, 0], [204, 512]]); line(x, [[336, 0], [308, 512]]); x.strokeStyle = '#c9ccd0'; x.lineWidth = 4; x.setLineDash([5, 5]); line(x, [[185, 60], [209, 512]]); line(x, [[327, 60], [303, 512]]); x.setLineDash([]); for (const X of [40, 352]) { x.fillStyle = shade(o.top, .8); x.fillRect(X, 300, 120, 120); x.fillStyle = shade(o.top, 1.12); x.fillRect(X, 292, 120, 32); x.fillStyle = '#d9d3c0'; dot(x, X + 60, 310, 6); } hem(x, o.top); },
  tee(x, f, o) { base(x, o.top); x.fillStyle = shade(o.top, .78); x.beginPath(); x.ellipse(256, -14, 96, f ? 58 : 34, 0, 0, P2); x.fill(); if (f) { x.fillStyle = o.skin; x.beginPath(); x.ellipse(256, -18, 76, 48, 0, 0, P2); x.fill(); } if (o.band) { x.fillStyle = o.band; x.fillRect(0, 200, 512, 70); } if (f && o.star) { x.fillStyle = o.star; x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 46 : 104; x.lineTo(256 + Math.cos(a) * r, 262 + Math.sin(a) * r); } x.fill(); } },
  cardigan(x, f, o) { base(x, o.top); x.strokeStyle = 'rgba(0,0,0,.07)'; x.lineWidth = 5; for (let i = 8; i < 512; i += 18) line(x, [[i, 0], [i, 512]]); if (f) { x.fillStyle = o.in; x.beginPath(); x.moveTo(150, 0); x.lineTo(362, 0); x.lineTo(276, 330); x.lineTo(236, 330); x.fill(); x.fillStyle = shade(o.top, .8); x.fillRect(244, 300, 24, 212); x.fillStyle = '#6b4a34'; for (let y = 345; y < 500; y += 60) dot(x, 256, y, 10); x.strokeStyle = '#d8b25c'; x.lineWidth = 5; x.beginPath(); x.arc(256, 0, 82, .5, 2.64); x.stroke(); dot(x, 256, 84, 9, '#e0bb62'); } hem(x, o.top); },
  vest(x, f, o) { base(x, o.in); x.globalAlpha = .4; for (let i = 0; i < 512; i += 64) { x.fillStyle = o.plaid; x.fillRect(i, 0, 26, 512); x.fillRect(0, i, 512, 26); } x.globalAlpha = 1; x.fillStyle = o.top; x.beginPath(); if (f) { x.moveTo(60, 0); x.lineTo(170, 0); x.lineTo(256, 210); x.lineTo(342, 0); x.lineTo(452, 0); } else { x.moveTo(60, 0); x.lineTo(452, 0); } x.lineTo(470, 512); x.lineTo(42, 512); x.fill(); if (f) { x.fillStyle = '#d8c48a'; for (let y = 250; y < 500; y += 62) dot(x, 256, y, 9); x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 5; line(x, [[268, 210], [268, 512]]); } },
  blazer(x, f, o) { base(x, o.top); if (f) { x.fillStyle = o.in; x.beginPath(); x.moveTo(168, 0); x.lineTo(344, 0); x.lineTo(256, 320); x.fill(); x.fillStyle = shade(o.top, 1.25); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(256 + s * 88, 0); x.lineTo(256 + s * 150, 120); x.lineTo(256 + s * 112, 140); x.lineTo(256, 330); x.lineTo(256 + s * 60, 90); x.fill(); } x.fillStyle = '#d8b25c'; dot(x, 256, 370, 11); dot(x, 256, 430, 11); } hem(x, o.top); },
  pj(x, f, o) { base(x, o.top); x.fillStyle = o.in; for (let i = 14; i < 512; i += 54) x.fillRect(i, 0, 14, 512); if (f) { x.fillStyle = shade(o.top, .85); x.fillRect(244, 0, 24, 512); x.fillStyle = '#fff'; for (let y = 90; y < 500; y += 100) dot(x, 256, y, 9); } },
  robe(x, f, o) { base(x, o.top); x.fillStyle = shade(o.top, .75); x.fillRect(0, 380, 512, 60); if (f) { x.fillStyle = o.in; x.beginPath(); x.moveTo(170, 0); x.lineTo(342, 0); x.lineTo(256, 220); x.fill(); x.strokeStyle = shade(o.top, 1.3); x.lineWidth = 26; line(x, [[160, 0], [262, 240], [220, 512]]); line(x, [[352, 0], [256, 220]]); } },
};
const base = (x, c) => { const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, shade(c, 1.08)); g.addColorStop(1, shade(c, .84)); x.fillStyle = g; x.fillRect(0, 0, 512, 512); }, line = (x, p) => { x.beginPath(); p.forEach(q => x.lineTo(...q)); x.stroke(); }, seam = (x, ...a) => { x.strokeStyle = 'rgba(0,0,0,.15)'; x.lineWidth = 5; line(x, [[a[0], a[1]], [a[2], a[3]]]); }, hem = (x, c) => { x.fillStyle = shade(c, .72); x.fillRect(0, 470, 512, 42); }, dot = (x, a, b, r, c) => { if (c) x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, P2); x.fill(); };

// ------------------------------------------------------------------ hair (head space: origin = head centre, r≈.215, half height .205)
const HAIR = {
  cap(a, c, o = {}) { const R = .228, pr = [[0, .25], [.1, .247], [.18, .225], [R, .17], [R + .006, .08], [R, o.low ?? -.02]], g = lathe(pr.slice().reverse(), 26), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i), x = p.getX(i); const fr = clamp((z - .02) / .2); if (y < .13) p.setY(i, lerp(y, Math.max(y, .125 + Math.abs(x) * -.1), ss3(fr))); } g.computeVertexNormals(); a(g, c); },
  messy(a, c) { HAIR.cap(a, c, { low: -.06 }); const r = rng(7); for (let i = 0; i < 9; i++) { const k = i / 8 - .5, x = k * .36; a(lock([[x * .7, .23, .06], [x + .03, .265, .17], [x + .05 + k * .05, .16 - Math.abs(k) * .05 - r() * .03, .245 - Math.abs(k) * .12]], .058, .018), shade(c, .92 + r() * .25)); } for (let i = 0; i < 15; i++) { const q = i / 15 * P2 + .2, d = r(); a(lock([[Math.sin(q) * .05, .22, Math.cos(q) * .05 - .02], [Math.sin(q) * .15, .285 + d * .03, Math.cos(q) * .15 - .02], [Math.sin(q + .35) * .235, .22 + d * .04, Math.cos(q + .35) * .225 - .03]], .062, .015), shade(c, .85 + r() * .35)); } for (const s of [-1, 1]) for (let i = 0; i < 3; i++) a(lock([[s * .2, .13, .07 - i * .07], [s * .24, .03, .08 - i * .07], [s * .232, -.06 - i * .015, .09 - i * .07]], .05, .02), shade(c, .9)); },
  bob(a, c, o = {}) { HAIR.cap(a, c, { low: -.05 }); const L = o.len ?? -.2; for (let i = 0; i < 17; i++) { const q = (i / 16 - .5) * 4.5 + Math.PI, s = Math.sin(q), z = Math.cos(q); a(lock([[s * .12, .225, z * .12], [s * .232, .1, z * .225], [s * .255, L * .5, z * .245], [s * .235, L, z * .225]], .06, .05), shade(c, .92 + (i % 3) * .1)); } for (let i = 0; i < 9; i++) { const k = i / 8 - .5; a(lock([[k * .2, .24, .07], [k * .34, .21, .19 - Math.abs(k) * .06], [k * .4, .105, .228 - Math.abs(k) * .13]], .05, .036), shade(c, .95 + (i % 2) * .12)); } },
  long(a, c, o = {}) { HAIR.bob(a, c, { len: o.len ?? -.34 }); },
  part(a, c, o = {}) { HAIR.cap(a, c, { low: -.05 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const k = i / 5; a(lock([[s * .01, .245, .12 - k * .2], [s * .15, .215, .175 - k * .24], [s * .238, .06, .135 - k * .2], [s * .238, (o.len ?? -.17) * (1 - k * .1), .11 - k * .2]], .05, .045), shade(c, .9 + (i % 2) * .15)); } for (let i = 0; i < 7; i++) { const q = Math.PI + (i / 6 - .5) * 2; a(lock([[0, .24, -.1], [Math.sin(q) * .22, .1, Math.cos(q) * .22], [Math.sin(q) * .235, (o.len ?? -.17), Math.cos(q) * .235]], .065, .05), c); } },
  pigtails(a, c, o) { HAIR.cap(a, c, { low: -.07 }); for (let i = 0; i < 7; i++) { const k = i / 6 - .5; a(lock([[k * .16, .24, .07], [k * .3, .215, .19 - Math.abs(k) * .05], [k * .38 + .02, .11, .23 - Math.abs(k) * .12]], .05, .032), shade(c, .95 + (i % 2) * .12)); } for (const s of [-1, 1]) { a(mv(rbox(.07, .07, .07, .03), s * .235, .1, -.03), o.bow || '#d8433b'); for (const q of [-1, 1]) a(mv(rbox(.07, .05, .03, .014), s * .25, .1 + q * .035, -.005, 0, 0, q * .7), o.bow || '#d8433b'); a(lock([[s * .24, .1, -.03], [s * .33, .09, -.03], [s * .36, -.03, -.02], [s * .33, -.17, 0]], .062, .03), c); a(lock([[s * .24, .09, -.05], [s * .31, .05, -.06], [s * .32, -.06, -.05], [s * .29, -.14, -.04]], .05, .025), shade(c, .85)); } },
  bun(a, c) { HAIR.cap(a, c, { low: -.07 }); a(mv(new T.SphereGeometry(.105, 16, 12), 0, .27, -.08), shade(c, 1.1)); for (let i = 0; i < 9; i++) { const k = i / 8 - .5; a(lock([[k * .44, .1 - Math.abs(k) * .12, .2 - Math.abs(k) * .2], [k * .32, .215, .13], [k * .1, .27, -.02]], .035, .03), shade(c, .9 + (i % 2) * .2)); } },
  afro(a, c) { const g = new T.SphereGeometry(.3, 30, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), k = 1 + .07 * Math.sin(v.x * 38) * Math.sin(v.y * 41 + 1) * Math.sin(v.z * 36); v.multiplyScalar(k); v.y = v.y * .85 + .1; if (v.z > .1 && v.y < .13) v.z = Math.min(v.z, .1); p.setXYZ(i, v.x, v.y, v.z * .95 - .02); } g.computeVertexNormals(); a(g, c); },
  short(a, c) { HAIR.cap(a, c, { low: -.03 }); a(mv(rbox(.36, .07, .34, .034), 0, .225, -.01), c); },
  flat(a, c) { HAIR.cap(a, c, { low: -.03 }); a(mv(rbox(.4, .1, .39, .045), 0, .235, -.005), shade(c, 1.1)); },
  swoop(a, c) { HAIR.cap(a, c, { low: -.05 }); for (let i = 0; i < 7; i++) { const k = i / 6; a(lock([[-.17 + k * .05, .18, .12 - k * .05], [-.05 + k * .04, .29, .16 - k * .06], [.12 + k * .03, .25, .18 - k * .08], [.2, .15, .15 - k * .08]], .05, .025), shade(c, .9 + (i % 2) * .22)); } },
  sides(a, c) { const g = lathe([[.229, -.07], [.236, 0], [.232, .09]], 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > .03) { p.setX(i, p.getX(i) * .9); p.setZ(i, p.getZ(i) * .8); } a(g, c); },
};
const ss3 = x => x * x * (3 - 2 * x);

export const CAST = {
  alex: { h: 1.72, skin: '#eab592', hair: ['messy', '#5b3a22'], face: { iris: '#4f8a56', brow: '#3d2616' }, fit: 'jacket', top: '#27566a', in: '#e6ddcb', stripe: '#c8693a', arm: '#27566a', pants: '#39465e', shoe: '#c64a32', hood: '#1f4656', watch: 1 },
  mara: { h: 1.66, skin: '#e3ad85', hair: ['bob', '#211c26', { len: -.19 }], face: { iris: '#5a3b26', brow: '#1a151b', lash: 1 }, fit: 'jacket', top: '#a8201f', in: '#23232a', arm: '#a8201f', pants: '#25272f', shoe: '#1b1b20', hood: '#8a1918', w: .5 },
  mom: { h: 1.72, skin: '#edbb9a', hair: ['part', '#8a4f2c'], face: { iris: '#4f8a56', brow: '#6d3d21', lash: 1, blush: 1 }, fit: 'cardigan', top: '#dcc7a2', in: '#b0563f', arm: '#dcc7a2', pants: '#4e6080', shoe: '#7a4630', w: .5 },
  lily: { h: 1.16, hs: 1.42, skin: '#f0c0a0', hair: ['pigtails', '#96602f'], face: { iris: '#4f8a56', brow: '#7a4b25', lash: 1, blush: 1, gap: 1, freckles: 1, es: 1.14 }, fit: 'tee', top: '#edb62f', star: '#fff6dc', arm: '#edb62f', short: 1, pants: '#5d76a0', shoe: '#d8433b', w: .5 },
  dobbs: { h: 1.74, skin: '#e2a585', hair: ['sides', '#c9c6c0'], face: { iris: '#5d86a8', brow: '#c9c6c0', browW: 19, stache: '#d3d0ca', age: 1, es: .86 }, fit: 'vest', top: '#5b4a33', in: '#cdbb94', plaid: '#a8452f', arm: '#c2a984', pants: '#6a6252', shoe: '#4a3122', hat: '#6b5a42' },
  pruitt: { h: 1.72, skin: '#7a4a31', hair: ['bun', '#211713'], face: { iris: '#3e2618', brow: '#1d1410', lash: 1, glasses: '#d2a545' }, fit: 'blazer', top: '#5a3d70', in: '#f1e9da', arm: '#5a3d70', pants: '#382a46', shoe: '#1f1822', w: .5 },
  boy1: { h: 1.74, skin: '#6e432c', hair: ['flat', '#17110f'], face: { iris: '#3a2416', brow: '#17110f' }, fit: 'tee', top: '#8f98a3', band: '#2d4a7a', arm: '#8f98a3', short: 1, pants: '#3b4250', shoe: '#e4e4e4' },
  boy2: { h: 1.68, skin: '#e6b48c', hair: ['swoop', '#1b1718'], face: { iris: '#3a2618', brow: '#1b1718', glasses: '#26262c' }, fit: 'jacket', top: '#3f6b4b', in: '#e8e4d8', arm: '#3f6b4b', pants: '#58503f', shoe: '#efefef' },
  girl1: { h: 1.64, skin: '#f0c3a4', hair: ['long', '#d8ac5c'], face: { iris: '#4b7fb0', brow: '#a67d3a', lash: 1, blush: 1 }, fit: 'cardigan', top: '#7fa0c9', in: '#f5efe2', arm: '#7fa0c9', pants: '#3f4f74', shoe: '#f2f2f2', w: .5 },
  girl2: { h: 1.66, skin: '#8a5738', hair: ['afro', '#2a1a14'], face: { iris: '#4a2d1a', brow: '#22150f', lash: 1 }, fit: 'tee', top: '#d0662f', band: '#f2c14e', arm: '#d0662f', short: 1, pants: '#2f2f3b', shoe: '#efefef', w: .5 },
  boy3: { h: 1.7, skin: '#eebd9a', hair: ['messy', '#c9853f'], face: { iris: '#5d86a8', brow: '#a5672c', freckles: 1 }, fit: 'tee', top: '#4f7f8f', band: '#e9e4d6', arm: '#4f7f8f', short: 1, pants: '#6a5f4c', shoe: '#2c2c33' },
  girl3: { h: 1.62, skin: '#c98d63', hair: ['bun', '#3a231a'], face: { iris: '#3e2618', brow: '#2f1c14', lash: 1 }, fit: 'jacket', top: '#b9809a', in: '#f4ece6', arm: '#b9809a', pants: '#4a4f68', shoe: '#f2f2f2', w: .5 },
  man3: { h: 1.78, skin: '#c98f66', hair: ['swoop', '#2a1d16'], face: { iris: '#3e2618', brow: '#2a1d16', stache: '#2a1d16' }, fit: 'robe', top: '#5d6f5a', in: '#e9e4d6', arm: '#5d6f5a', pants: '#4f5f4d', shoe: '#6a5440' },
  wom3: { h: 1.66, skin: '#8a5738', hair: ['afro', '#2a1a14'], face: { iris: '#4a2d1a', brow: '#22150f', lash: 1 }, fit: 'pj', top: '#d8a25c', in: '#f5e6c8', arm: '#d8a25c', pants: '#c08c4a', shoe: '#efe3d2', w: .5 },
  man1: { h: 1.84, skin: '#6a3f2a', hair: ['short', '#1a1311'], face: { iris: '#3a2416', brow: '#17110f' }, fit: 'pj', top: '#7f97b8', in: '#dbe4f0', arm: '#7f97b8', pants: '#7f97b8', shoe: '#5a4a3c' },
  man2: { h: 1.8, skin: '#edbd9c', hair: ['short', '#6a4526'], face: { iris: '#6b7f8c', brow: '#4f331c' }, fit: 'pj', top: '#a8b59a', in: '#e7ecdf', arm: '#a8b59a', pants: '#8c997e', shoe: '#6a5440', w: .62 },
  wom1: { h: 1.62, skin: '#e8b890', hair: ['part', '#2a2224', { len: -.12 }], face: { iris: '#3c2719', brow: '#2a2224', lash: 1 }, fit: 'robe', top: '#9a6f9c', in: '#efe4ee', arm: '#9a6f9c', pants: '#9a6f9c', shoe: '#d9c9d8', skirt: 1, w: .5 },
  wom2: { h: 1.6, skin: '#edc0a4', hair: ['bun', '#cfcbc6'], face: { iris: '#6b8fae', brow: '#b9b4ae', glasses: '#9a8f86', age: 1 }, fit: 'robe', top: '#8fa6c4', in: '#f2eee6', arm: '#8fa6c4', pants: '#8fa6c4', shoe: '#e6d7cf', skirt: 1, w: .52 },
};

export function makeAvatar(name, o = CAST[name]) {
  const k = o.h / 1.72, W = (o.w || .56) * k, hs = (o.hs || 1.06) * k, aw = .215 * k, lw = W / 2 - .004, tb = .84 * k, tt = 1.29 * k, hx = W / 4, sx = W / 2 + aw / 2 + .004, D = .285 * k, HC = tt + .012 * k + .205 * hs;
  const B = [], ix = {}, add = (n, p, x, y, z, tx = x, ty = y - .05, tz = z) => { ix[n] = B.length; B.push({ n, p: p ? ix[p] : -1, h: [x, y, z], t: [tx, ty, tz] }); };
  add('root', 0, 0, .78 * k, 0); add('spine04', 'root', 0, tb, 0); add('spine02', 'spine04', 0, .95 * k, 0); add('spine01', 'spine02', 0, 1.1 * k, 0); add('neck01', 'spine01', 0, tt - .02 * k, 0); add('neck03', 'neck01', 0, tt, 0); add('head', 'neck03', 0, tt + .01, 0);
  for (const [s, g] of [['L', 1], ['R', -1]]) {
    add('eye.' + s, 'head', g * .08 * hs, HC + .02, .2 * hs); add('clavicle.' + s, 'spine01', g * .1 * k, 1.2 * k, 0); add('upperarm01.' + s, 'clavicle.' + s, g * sx, 1.185 * k, 0); add('lowerarm01.' + s, 'upperarm01.' + s, g * sx, .955 * k, 0); add('lowerarm02.' + s, 'lowerarm01.' + s, g * sx, .85 * k, 0); add('wrist.' + s, 'lowerarm02.' + s, g * sx, .75 * k, 0);
    add('finger3-1.' + s, 'wrist.' + s, g * sx, .65 * k, 0); add('finger2-1.' + s, 'wrist.' + s, g * sx, .65 * k, .05); add('finger5-1.' + s, 'wrist.' + s, g * sx, .65 * k, -.05);
    add('upperleg01.' + s, 'root', g * hx, .74 * k, 0); add('lowerleg01.' + s, 'upperleg01.' + s, g * hx, .4 * k, 0); add('foot.' + s, 'lowerleg01.' + s, g * hx, .1 * k, 0); add('toe2-1.' + s, 'foot.' + s, g * hx, .04 * k, .1 * k);
  }
  const S = new Soup(), part = (g, b, c, uv) => S.add(g, ix[b], c, uv);
  const atlas = document.createElement('canvas'); atlas.width = 1024; atlas.height = 1024; const x = atlas.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 1024);
  for (const f of [1, 0]) { x.save(); x.translate(f ? 0 : 512, 0); x.beginPath(); x.rect(0, 0, 512, 512); x.clip(); FIT[o.fit](x, f, o); x.restore(); }
  const th = tt - tb, tuv = (X, y, z, nx, ny, nz) => { const v = clamp((y - tb) / th, .004, .996), cl = clamp(X / W + .5, .004, .996); if (nz > .35) return [cl * .5, .5 + v * .5]; if (nz < -.35) return [.5 + (1 - cl) * .5, .5 + v * .5]; return [Math.abs(nx) > .5 ? .03 : .03, .5 + v * .5]; };
  part(mv(rbox(W, th, D, .035 * k, 3, -.0), 0, (tb + tt) / 2, 0), 'spine02', '#fff', tuv);
  part(mv(rbox(W * .985, .17 * k, D * .97, .03 * k), 0, .78 * k, 0), 'root', o.skirt ? o.top : o.pants); part(mv(rbox(W * .995, .035 * k, D * .99, .01), 0, .85 * k, 0), 'root', o.skirt ? shade(o.top, .8) : '#3a2a20');
  for (const [s, g] of [['L', 1], ['R', -1]]) {
    const X = g * sx, sk = o.short, c = o.arm; part(mv(rbox(aw, .36 * k, aw * 1.06, .035 * k), X, 1.11 * k, 0), 'upperarm01.' + s, c);
    if (sk) part(mv(rbox(aw * .93, .2 * k, aw * .98, .03 * k), X, .97 * k, 0), 'upperarm01.' + s, o.skin);
    part(mv(rbox(aw * .965, .26 * k, aw * 1.02, .034 * k), X, .855 * k, 0), 'lowerarm01.' + s, sk ? o.skin : c); if (!sk) part(mv(rbox(aw * 1.03, .05 * k, aw * 1.09, .014 * k), X, .755 * k, 0), 'lowerarm02.' + s, shade(c, .74));
    part(mv(rbox(aw * .9, .15 * k, aw * .95, .036 * k), X, .685 * k, 0), 'wrist.' + s, o.skin); part(mv(rbox(.06 * k, .09 * k, .07 * k, .022 * k), X - g * .05 * k, .70 * k, aw * .55), 'wrist.' + s, o.skin);
    if (o.watch && s === 'L') { part(mv(rbox(aw * 1.0, .04 * k, aw * 1.06, .01), X, .725 * k, 0), 'wrist.L', '#1c1c20'); part(mv(rbox(.018, .07, .085, .008), X + aw * .5 + .004, .725 * k, 0), 'wrist.L', '#2e3138'); part(mv(rbox(.006, .05, .065, .002), X + aw * .5 + .014, .725 * k, 0), 'wrist.L', '#8fe6ff'); }
    const LX = g * hx, pc = o.pants; part(mv(rbox(lw, .4 * k, D * .95, .034 * k), LX, .56 * k, 0), 'upperleg01.' + s, pc); part(mv(rbox(lw * .97, .36 * k, D * .92, .034 * k), LX, .26 * k, 0), 'lowerleg01.' + s, pc);
    part(mv(rbox(lw * .99, .115 * k, D * 1.18, .036 * k), LX, .066 * k, .035 * k), 'foot.' + s, o.shoe); part(mv(rbox(lw * 1.02, .032 * k, D * 1.22, .01 * k), LX, .016 * k, .035 * k), 'foot.' + s, '#e9e5dc');
  }
  if (o.hood) { part(mv(rbox(W * .72, .15 * k, .13 * k, .05 * k), 0, tt - .03 * k, -D * .52), 'spine02', o.hood); for (const g of [1, -1]) { part(mv(rbox(.07 * k, .075 * k, D * 1.02, .025 * k), g * W * .33, tt + .005, 0, 0, 0, g * .3), 'spine02', o.hood); if (name === 'alex') part(mv(rbox(.012, .13, .012, .004), g * .06, tt - .1, D * .5 + .006), 'spine02', '#efe9dc'); } }
  if (o.skirt) part(mv(lathe([[.33 * k, 0], [.3 * k, .25 * k], [.24 * k, .42 * k]], 20), 0, .36 * k, 0), 'root', o.top);
  // head
  const R = .215, H = .205, hp = [[.001, -H], [R * .74, -H], [R * .93, -H + .022], [R, -H + .07], [R, H - .07], [R * .93, H - .022], [R * .74, H], [.001, H]], head = lathe(hp, 32); head.scale(hs, hs, hs); part(mv(head, 0, HC, 0), 'head', o.skin); part(mv(new T.CylinderGeometry(.1 * k, .11 * k, .06 * k, 14), 0, tt, 0), 'neck01', shade(o.skin, .9));
  for (const g of [1, -1]) part(mv(rbox(.045 * hs, .09 * hs, .07 * hs, .02 * hs), g * .222 * hs, HC - .01, -.005), 'head', shade(o.skin, .97));
  const ha = (g, c) => { g.scale(hs, hs, hs); part(mv(g, 0, HC, 0), 'head', c); }; HAIR[o.hair[0]](ha, o.hair[1], o.hair[2] || { bow: o.bow });
  if (o.hat) { ha(lathe([[.001, .13], [.33, .125], [.345, .135], [.33, .15], [.235, .155], [.225, .3], [.19, .335], [.06, .315], [.001, .31]], 28), o.hat); ha(lathe([[.24, .155], [.24, .2], [.232, .205]], 28), '#2c241b'); }
  const g = new T.BufferGeometry(), at = (n, a, s) => g.setAttribute(n, new T.Float32BufferAttribute(a, s)); at('position', S.p, 3); at('normal', S.n, 3); at('uv', S.u, 2); at('color', S.c, 3); g.setAttribute('skinIndex', new T.Uint8BufferAttribute(S.b, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(S.b.map((_, i) => i % 4 ? 0 : 1), 4)); g.setIndex(S.i);
  const map = new T.CanvasTexture(atlas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const plastic = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ float nv=saturate(dot(normal,normalize(vViewPosition))); float l=dot(outgoingLight,vec3(.33)); outgoingLight+=(diffuseColor.rgb*.7+.06)*pow(1.-nv,3.)*min(l+.02,.5)*1.4; }\n#include <opaque_fragment>`); }; return m; };
  const bones = B.map(b => { const q = new T.Bone(); q.name = b.n; return q; }); B.forEach((b, i) => { bones[i].position.set(...b.h); if (b.p >= 0) { bones[i].position.sub(V(...B[b.p].h)); bones[b.p].add(bones[i]); } });
  const root = new T.Group(); root.add(bones[0]); root.updateMatrixWorld(true); const skel = new T.Skeleton(bones), m = new T.SkinnedMesh(g, plastic(new T.MeshStandardMaterial({ map, vertexColors: true, roughness: .48, envMapIntensity: .7, side: T.DoubleSide, shadowSide: T.FrontSide })));
  m.bind(skel, new T.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m);
  const face = new Face({ skin: o.skin, ...o.face }), fg = new T.CylinderGeometry(R * hs + .0025, R * hs + .0025, .37 * hs, 24, 1, true, -1.08, 2.16); fg.translate(0, HC - .004, 0);
  const n = fg.attributes.position.count; fg.setAttribute('skinIndex', new T.Uint8BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : ix.head), 4)); fg.setAttribute('skinWeight', new T.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : 1), 4));
  const fm = new T.SkinnedMesh(fg, new T.MeshStandardMaterial({ map: face.tex, transparent: true, roughness: .4, envMapIntensity: .6, polygonOffset: true, polygonOffsetFactor: -2 })); fm.bind(skel, new T.Matrix4()); fm.frustumCulled = false; fm.receiveShadow = true; fm.renderOrder = 1; root.add(fm); root.visible = false;
  return new Actor(name, { height: o.h, bones: B }, bones, root, [m, fm], face);
}
