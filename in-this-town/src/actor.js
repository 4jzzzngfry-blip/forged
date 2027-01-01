// Skinned actors: posing is a pure function of time, so any frame can be rendered on its own
import { T, V, clamp, lerp, smooth, ss, n1, U, NOISE } from './core.js';

const Q = () => new T.Quaternion(), ID = Q();
const eul = (x, y, z, o = 'YXZ') => Q().setFromEuler(new T.Euler(x, y, z, o));
const basis = (d, n) => { // columns: d, n, d×n
  const a = d.clone().normalize(), b = n.clone().addScaledVector(a, -n.dot(a)).normalize(), c = V().crossVectors(a, b);
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(a, b, c));
};
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

export class Actor {
  constructor(name, H, bones, root, meshes, face) {
    Object.assign(this, { name, H, bones, root, meshes, faceC: face, h: H.height }); this.ix = Object.fromEntries(H.bones.map((b, i) => [b.n, i])); this.par = H.bones.map(b => b.p);
    this.rest = H.bones.map(b => V(...b.h)); this.tail = H.bones.map(b => V(...b.t)); this.wq = bones.map(() => Q()); this.wp = bones.map(() => V()); this.k = this.h / 1.73;
    const P = n => this.rest[this.ix[n]], D = (a, b) => V().subVectors(P(b), P(a)); this.len = {};
    this.rb = {};
    for (const s of ['L', 'R']) {
      const a = [D('upperarm01.' + s, 'lowerarm01.' + s), D('lowerarm01.' + s, 'wrist.' + s)], l = [D('upperleg01.' + s, 'lowerleg01.' + s), D('lowerleg01.' + s, 'foot.' + s)];
      this.len['a' + s] = a.map(v => v.length()); this.len['l' + s] = l.map(v => v.length());
      const hand = D('wrist.' + s, 'finger3-1.' + s), across = D('finger2-1.' + s, 'finger5-1.' + s);
      this.rb[s] = { ua: basis(a[0], V().crossVectors(a[0], Z)), fa: basis(a[1], V().crossVectors(a[1], Z)), ul: basis(l[0], V().crossVectors(l[0], V(0, 0, -1))), ll: basis(l[1], V().crossVectors(l[1], V(0, 0, -1))), palm: V(s === 'L' ? -1 : 1, 0, 0), across: across.normalize(), hand: hand.normalize() };
    }
    this.hipH = P('upperleg01.L').y; this.ankH = P('foot.L').y; this.hipW = Math.abs(P('upperleg01.L').x); this.rootRest = P('root').clone(); this.eyeY = P('eye.L').y;
  }
  W(n, q) { this.ov[this.ix[n]] = q; }
  /** main pose solver. o: pos [x,z] or [x,y,z], yaw, hip{y,x,z,pitch,yaw,roll}, spine[x,y,z], neck/head [pitch,yaw,roll], look (world Vector3), eyes, arms{L,R}, legs{L,R}, face{} */
  pose(o) {
    const { ix, wq, wp, rest, par, bones } = this; this.root.visible = true;
    const pos = o.pos.length === 3 ? V(...o.pos) : V(o.pos[0], o.y || 0, o.pos[1]), yaw = o.yaw || 0, B = eul(0, yaw, 0); if (o.tilt) B.multiply(eul(...o.tilt));
    this.baseY = pos.y; const hip = { y: 0, x: 0, z: 0, pitch: 0, yaw: 0, roll: 0, ...o.hip }, local = this.ov = {};
    const sp = o.spine || [0, 0, 0], nk = o.neck || [0, 0, 0], br = (o.breath ?? 1) * Math.sin(U.time.value * 1.5 + this.h * 9) * .012;
    const loc = {}; loc.root = eul(hip.pitch, hip.yaw, hip.roll);
    for (const [n, k] of [['spine04', .3], ['spine02', .4], ['spine01', .3]]) loc[n] = eul(sp[0] * k + (n === 'spine02' ? -br : 0), sp[1] * k, sp[2] * k);
    loc.neck01 = eul(nk[0] * .25, nk[1] * .25, nk[2] * .3); loc.neck03 = eul(nk[0] * .25, nk[1] * .25, nk[2] * .3); loc.head = eul(nk[0] * .5, nk[1] * .5, nk[2] * .4);
    for (const s of ['L', 'R']) { const a = o.arms?.[s] || {}, sg = s === 'L' ? 1 : -1; loc['clavicle.' + s] = eul(0, sg * -(a.fwd || 0) * .35, sg * ((a.shrug || 0) * .35 - br * .6)); if (a.fist !== undefined || a.fingers) { } }
    const fk = (i, lq) => { const p = par[i]; if (p < 0) { wq[i].copy(B).multiply(lq || ID); wp[i].copy(V(hip.x, this.rootRest.y + hip.y, hip.z).applyQuaternion(B)).add(pos).add(V()); } else { wq[i].copy(wq[p]).multiply(lq || ID); wp[i].copy(rest[i]).sub(rest[p]).applyQuaternion(wq[p]).add(wp[p]); } };
    const setW = (i, q) => { const p = par[i]; wp[i].copy(rest[i]).sub(rest[p]).applyQuaternion(wq[p]).add(wp[p]); wq[i].copy(q); };
    const done = new Set();
    // look-at: head first, eyes finish
    const aim = o.look && (o.look.isVector3 ? o.look : V(...o.look));
    for (let i = 0; i < bones.length; i++) {
      const n = this.H.bones[i].n; if (done.has(i)) continue;
      const s = n.slice(-1), b = n.slice(0, -2);
      if (b === 'upperarm01') { this.arm(s, o.arms?.[s] || {}, B, setW, done); continue; }
      if (b === 'upperleg01') { this.leg(s, o.legs?.[s] || {}, B, pos, setW, done); continue; }
      if (n === 'neck01' && aim) { // distribute the turn over the neck
        fk(i, loc[n]); const hp = wp[i].clone().add(V(0, this.eyeY - rest[i].y, 0)), d = aim.clone().sub(hp), chest = wq[par[i]], ld = d.clone().applyQuaternion(chest.clone().invert()), k = o.lookK ?? .8;
        this._ly = clamp(Math.atan2(ld.x, ld.z), -1.25, 1.25) * k; this._lp = clamp(-Math.atan2(ld.y, Math.hypot(ld.x, ld.z)), -.7, .75) * k;
        loc.neck01.premultiply(eul(this._lp * .25, this._ly * .3, 0)); loc.neck03.premultiply(eul(this._lp * .25, this._ly * .3, 0)); loc.head.premultiply(eul(this._lp * .5, this._ly * .4, 0));
      }
      if (b === 'eye') {
        fk(i); if (aim) { const d = aim.clone().sub(wp[i]).applyQuaternion(wq[par[i]].clone().invert()); let y = clamp(Math.atan2(d.x, d.z), -.55, .55), p = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -.35, .4); y += n1(U.time.value * 1.7, 3) * .012; this.gx = y / .55; this.gy = p / .4; }
        else { this.gx = o.eyes ? o.eyes[1] : 0; this.gy = o.eyes ? o.eyes[0] : 0; } continue;
      }
      fk(i, loc[n]);
    }
    for (let i = 0; i < bones.length; i++) { const p = par[i]; if (p < 0) { bones[i].position.copy(wp[i]); bones[i].quaternion.copy(wq[i]); } else bones[i].quaternion.copy(wq[p]).invert().multiply(wq[i]); }
    this.face(o.face || {}); return this;
  }
  /** a: {u:dir local, pole:dir local, e:flex} or {to:[x,y,z] (body space) | at:world Vector3, pole}, twist, bend, fist */
  arm(s, a, B, setW, done) {
    const sg = s === 'L' ? 1 : -1, { ix, wp, wq, rb } = this, [l1, l2] = this.len['a' + s], iU = ix['upperarm01.' + s], iF = ix['lowerarm01.' + s], iF2 = ix['lowerarm02.' + s], iW = ix['wrist.' + s], p = this.par[iU];
    wp[iU].copy(this.rest[iU]).sub(this.rest[p]).applyQuaternion(wq[p]).add(wp[p]);
    const chest = wq[ix.spine01]; let u, f, n; const pole = V(...(a.pole || [sg * .25, -.2, 1])).applyQuaternion(a.to || a.at ? B : chest); let space = chest;
    if (a.to || a.at) {
      const tg = a.at ? a.at.clone() : V(...a.to).multiplyScalar(this.k).applyQuaternion(B).add(V(wp[ix.root].x, 0, wp[ix.root].z)).add(V(0, this.baseY || 0, 0)), d = tg.sub(wp[iU]); let L = clamp(d.length(), Math.abs(l1 - l2) * 1.3, (l1 + l2) * .995); d.normalize();
      const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), ang = Math.acos(c), po = V(...(a.elbow || [sg * .6, -1, -.4])).applyQuaternion(B), ax = V().crossVectors(d, po).normalize();
      u = d.clone().applyAxisAngle(ax, ang); f = d.clone().multiplyScalar(L).addScaledVector(u, -l1).normalize(); n = V().crossVectors(u, f); if (n.lengthSq() < 1e-5) n = ax.clone().negate(); n.normalize();
    } else {
      u = V(...(a.u || [sg * .16, -1, .02])).normalize().applyQuaternion(space); n = V().crossVectors(u, pole).normalize(); f = u.clone().applyAxisAngle(n, a.e ?? .22);
    }
    const R = rb[s]; setW(iU, basis(u, n).multiply(R.ua.clone().invert())); setW(iF, basis(f, n).multiply(R.fa.clone().invert()));
    const tw = (a.twist || 0) * sg; setW(iF2, Q().setFromAxisAngle(f, tw * .6).multiply(wq[iF])); const wr = Q().setFromAxisAngle(f, tw).multiply(wq[iF]);
    const fl = V().crossVectors(R.hand, R.palm).normalize(); setW(iW, wr.multiply(Q().setFromAxisAngle(fl, a.bend || 0)).multiply(Q().setFromAxisAngle(R.palm, (a.side || 0) * sg)));
    [iU, iF, iF2, iW].forEach(i => done.add(i)); this['hand' + s] = wp[iW].clone().addScaledVector(R.hand.clone().applyQuaternion(wq[iW]), .09 * this.k).addScaledVector(R.palm.clone().applyQuaternion(wq[iW]), .03 * this.k);
  }
  /** l: {to:[x,y,z] ankle offset in body space (y above rest ankle), pitch, yaw, toe, knee} */
  leg(s, l, B, pos, setW, done) {
    const sg = s === 'L' ? 1 : -1, { ix, wp, wq, rb } = this, [l1, l2] = this.len['l' + s], iU = ix['upperleg01.' + s], iF = ix['lowerleg01.' + s], iA = ix['foot.' + s], iT = ix['toe2-1.' + s], p = this.par[iU];
    wp[iU].copy(this.rest[iU]).sub(this.rest[p]).applyQuaternion(wq[p]).add(wp[p]);
    const t = l.to || [sg * this.hipW * 1.05, 0, 0], tg = l.at ? l.at.clone() : V(t[0], this.ankH + t[1], t[2] - .0).applyQuaternion(B).add(pos), d = tg.sub(wp[iU]), L = clamp(d.length(), .1, (l1 + l2) * .9985); d.normalize();
    const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), kn = V(...(l.knee || [sg * .18, 0, 1])).applyQuaternion(B), ax = V().crossVectors(d, kn).normalize(), u = d.clone().applyAxisAngle(ax, Math.acos(c)), f = d.clone().multiplyScalar(L).addScaledVector(u, -l1).normalize(), n = ax.clone().negate();
    const R = rb[s]; setW(iU, basis(u, n).multiply(R.ul.clone().invert())); setW(iF, basis(f, n).multiply(R.ll.clone().invert()));
    const fy = (l.yaw ?? .07) * sg; setW(iA, l.free ? wq[iF].clone().multiply(eul(l.pitch || 0, 0, 0)) : B.clone().multiply(eul(l.pitch || 0, fy, 0))); setW(iT, wq[iA].clone().multiply(eul(-(l.toe || 0), 0, 0))); [iU, iF, iA, iT].forEach(i => done.add(i));
  }
  face(f) {
    const t = U.time.value, seed = this.h * 31 + this.name.length * 3, c = (t + seed * 1.7) / 3.3, ph = (c - Math.floor(c)) * 3.3, off = (Math.sin(Math.floor(c) * 12.9 + seed) * .5 + .5) * 2, bl = f.noBlink ? 0 : Math.max(0, 1 - Math.abs(ph - .3 - off) / .1);
    const w = { ...f }; w.blink = clamp((f.blink || 0) + bl); w.gx = this.gx || 0; w.gy = this.gy || 0; this.faceC.draw(w);
  }
  headPos() { return this.wp[this.ix.head].clone().add(V(0, .08 * this.k, .05).applyQuaternion(this.wq[this.ix.head])); }
  hide() { this.root.visible = false; }

  // ---- behaviours -------------------------------------------------------------
  stand(t, o = {}) {
    const s = o.seed ?? this.h * 7, sw = n1(t * .35, s) * .018, a = o.alive ?? 1;
    return this.pose({ ...o, hip: { y: -.006, x: sw * a, roll: sw * .8, yaw: n1(t * .3, s + 2) * .03, ...o.hip }, spine: add3([.02 + n1(t * .4, s + 4) * .012, n1(t * .25, s + 5) * .03, -sw * .7], o.spine), neck: add3([n1(t * .5, s + 7) * .025, n1(t * .4, s + 8) * .04, n1(t * .3, s + 9) * .02], o.neck),
      arms: { L: { ...restArm(1, t, s), ...o.arms?.L }, R: { ...restArm(-1, t, s), ...o.arms?.R } }, legs: o.legs || { L: { to: [this.hipW * 1.04, 0, .02] }, R: { to: [-this.hipW * 1.04, 0, -.02] } } });
  }
  /** walk along a path fn(dist)->[x,z,yaw] or straight from pos with yaw; d = distance travelled */
  walk(d, o = {}) {
    const k = this.k, run = o.run || 0, stride = (o.stride || lerp(1.12, 2.1, run)) * k, ph = d / stride + (o.ph || 0), y0 = o.yaw || 0; let x, z, yaw;
    if (o.path) [x, z, yaw] = o.path(d); else { x = o.pos[0] + Math.sin(y0) * d; z = o.pos[1] + Math.cos(y0) * d; yaw = y0; }
    const amt = o.amt ?? 1, duty = lerp(.6, .36, run), foot = p => {
      p -= Math.floor(p); const S = stride * duty * .5;
      if (p < duty) { const q = p / duty; return { z: lerp(S, -S, q) * amt, y: (q > .62 ? Math.pow((q - .62) / .38, 1.6) * .085 * k : 0) * amt, pitch: (q < .14 ? -lerp(.34, 0, q / .14) : q > .55 ? Math.pow((q - .55) / .45, 1.4) * .78 : 0) * amt, toe: (q > .6 ? (q - .6) / .4 * .55 : 0) * amt }; }
      const q = (p - duty) / (1 - duty), e = q * q * (3 - 2 * q); return { z: lerp(-S, S, e) * amt, y: (Math.sin(q * Math.PI) * lerp(.07, .3, run) + (1 - q) * (1 - q) * .085) * k * amt, pitch: lerp(.78 + run * .5, -.34, Math.min(1, q * 1.25)) * amt, toe: 0 };
    };
    const L = foot(ph), R = foot(ph + .5), c = Math.cos(ph * Math.PI * 2), c2 = Math.cos(ph * Math.PI * 4), sn = Math.sin(ph * Math.PI * 2), A = lerp(.42, .95, run) * amt, lat = this.hipW * lerp(1, .85, run);
    const arm = (sg, c) => ({ u: [sg * lerp(.06, .12, run), -1, c * A * .85 + .02], pole: [sg * -.12, 0, 1], e: lerp(.28, 1.5, run) + Math.max(0, c) * .28 * amt, fist: lerp(.55, .85, run), twist: .2 });
    return this.pose({ ...o, pos: o.y !== undefined ? [x, o.y, z] : [x, z], yaw,
      hip: { y: (-.032 - .02 * c2 * 1 - run * .05 + run * .05 * Math.cos(ph * Math.PI * 4 + 2.2)) * k * (amt * .8 + .2), x: sn * .018 * amt, yaw: c * -.10 * amt, roll: sn * .035 * amt, pitch: run * .1, ...o.hip },
      spine: add3([.05 + run * .2 + c2 * .012, c * .17 * amt, -sn * .03 * amt], o.spine), neck: add3([-.03 - run * .16 - c2 * .012, -c * .06, 0], o.neck),
      arms: { L: { ...arm(1, -c), ...o.arms?.L }, R: { ...arm(-1, c), ...o.arms?.R } }, legs: { L: { to: [lat, L.y, L.z], pitch: L.pitch, toe: L.toe, yaw: .03 }, R: { to: [-lat, R.y, R.z], pitch: R.pitch, toe: R.toe, yaw: .03 } } });
  }
  /** seated at height h (seat top) */
  sit(t, o = {}) {
    const k = this.k, h = o.seat ?? .46, s = this.h * 5, y = h + .13 * k - this.hipH, z = (o.legZ ?? .36) * k, dang = Math.max(0, h - this.hipH * .53);
    return this.pose({ ...o, hip: { y, pitch: -.1, roll: n1(t * .3, s) * .01, ...o.hip }, spine: add3([.16 + n1(t * .4, s + 1) * .015, n1(t * .3, s + 2) * .03, 0], o.spine), neck: add3([n1(t * .5, s + 3) * .03, n1(t * .35, s + 4) * .05, 0], o.neck),
      arms: { L: { to: [.34, (h + .2 * k) / k, .34], ...o.arms?.L }, R: { to: [-.34, (h + .2 * k) / k, .34], ...o.arms?.R } },
      legs: o.legs || { L: { to: [this.hipW, dang, z + Math.sin(t * 2.2) * dang * .25], knee: [.1, .6, 1] }, R: { to: [-this.hipW, dang, z - Math.sin(t * 2.2 + .6) * dang * .25], knee: [-.1, .6, 1] } } });
  }
  /** on the back; bed top height y, head towards -dir of yaw */
  lie(t, o = {}) {
    return this.pose({ breath: 1.6, ...o, pos: [o.pos[0], 0, o.pos[1]], tilt: [-Math.PI / 2, 0, 0], hip: { y: -this.rootRest.y, z: o.bed + .12, ...o.hip }, spine: add3([0, 0, 0], o.spine), neck: add3([.18, 0, 0], o.neck),
      arms: { L: { u: [.35, -1, .05], e: .5, ...o.arms?.L }, R: { u: [-.35, -1, .05], e: .5, ...o.arms?.R } }, legs: o.legs || { L: { to: [.12, -this.rootRest.y + .02, o.bed + .1] , free: 1, pitch: .5 }, R: { to: [-.12, -this.rootRest.y + .02, o.bed + .1], free: 1, pitch: .5 } } });
  }
}
const add3 = (a, b) => b ? a.map((x, i) => x + b[i]) : a;
const restArm = (sg, t, s) => ({ u: [sg * .07, -1, .03 + n1(t * .4, s + sg) * .02], e: .24 + n1(t * .3, s + 3 * sg) * .03, pole: [sg * -.1, 0, 1], fist: .55, twist: .15 });
/** expression presets, blendable */
export const EX = {
  calm: {}, worn: { squint: .25, sad: .12, browIn: .15, blink: .12 }, worry: { browIn: .8, browUp: .2, sad: .3, wide: .15 }, fear: { browIn: .7, browUp: .6, wide: .85, part: .5, open: .12, stretch: .15 }, shock: { browUp: .9, wide: 1, open: .32, part: .4 }, smile: { smile: .7, squint: .25, browUp: .1 }, joy: { smile: 1, squint: .35, browUp: .45, part: .7, open: .18 }, warm: { smile: .4, browIn: .25, squint: .15 }, sadsmile: { smile: .35, browIn: .75, sad: .1, squint: .2 }, cold: { browDown: .35, squint: .2, press: .3 }, stern: { browDown: .55, press: .25 }, grief: { browIn: 1, sad: .7, squint: .4, press: .2 }, think: { browDown: .3, browIn: .2, squint: .3 }, blank: { noBlink: 1 },
};
export const mixEx = (a, b, k) => { const r = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) r[n] = lerp(a[n] || 0, b[n] || 0, k); return r; };
