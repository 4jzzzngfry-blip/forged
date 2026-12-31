import * as T from 'three';
import { LA, LE, LH, LK, LS, LW, NOSE, RA, RH, RK, RS, RW, clamp, type P } from './body.ts';
import { Fighter, glove, preload } from './fighter.ts';
import { STAND, motion, type Basket, type Game, type Keeper, type Lift, type Rope, type Ski, type SportId, type Sprint, type Swim, type Tennis } from './sports.ts';

/** Вечерний стадион: у каждого вида спорта своя сцена. Фигура игрока повторяет его движения */
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const mat = (color: string, roughness = .7, o: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, roughness, ...o });
const RIVALS = ['#E2394A', '#FFB454', '#d7def2'], SKINS = [1, 2, 3];

/** Атлет: реалистичное тело, позу задаёт набор точек. Живёт всё время, меняются только сцены */
export class Athlete {
  root = new T.Group(); hands = [V(), V()]; body: Fighter; mirror = false; private shade: T.Mesh; private pose: T.Vector3[] = [];
  constructor(buf: ArrayBuffer, kit: string, skin: number) {
    this.body = new Fighter(buf).kit(kit, skin); this.root.add(this.body.root); this.shade = new T.Mesh(new T.CircleGeometry(.36, 28), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .3, depthWrite: false })); this.shade.rotation.x = -Math.PI / 2; this.root.add(this.shade);
  }
  start(mirror: boolean) { this.mirror = mirror; this.pose = []; this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.visible = true; this.set(STAND); return this; }
  /** lift — на сколько оторваться от земли; ease — плавность, 1 — сразу. mirror — лицом к нам, как в зеркале */
  set(w: P[], lift = 0, ease = 1, flat = false) {
    const low = Math.max(w[LA].y, w[RA].y), n = this.pose, m = this.mirror; for (let i = 0; i < 29; i++) { const q = w[m && i > 10 ? i % 2 ? i + 1 : i - 1 : i], v = V(-q.x, low - q.y + .09, m ? -q.z : q.z); if (n[i]) n[i].lerp(v, ease); else n[i] = v; }
    this.body.follow(n, lift, !flat); for (const i of [0, 1] as const) this.root.worldToLocal(this.body.root.localToWorld(this.body.wrist(i, this.hands[i]))); this.shade.visible = !flat; (this.shade.material as T.MeshBasicMaterial).opacity = .3 * (1 - Math.min(.9, lift)); this.shade.position.set((n[LS].x + n[RS].x) / 2, .014, (n[LH].z + n[RH].z) / 2);
  }
}

let soft: T.Texture | null = null;
const dot = () => { if (soft) return soft; const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!, g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(.6, '#ffffffdd'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return soft = new T.CanvasTexture(c); };
type Draw = (dt: number, g: any, me: P[] | null) => void;
export class Field {
  private gl: T.WebGLRenderer; private scene = new T.Scene(); private cam = new T.PerspectiveCamera(60, 1, .05, 220); private draw: Draw = () => {}; private wh = [1, 1]; private res = 1.6; private avg = 16; private bits!: T.Points; private vel: number[] = []; private life = 0; private bump = 0; private k = 0; private team: Athlete[] = [];
  /** Фигуры готовим один раз: первая — игрок, остальные — соперники */
  async load() { if (this.team.length) return; const b = await preload(); this.team = [new Athlete(b, '#2F6BFF', 0), ...RIVALS.map((c, i) => new Athlete(b, c, SKINS[i]))]; }
  constructor() { this.gl = new T.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, powerPreference: 'high-performance' }); this.gl.toneMapping = T.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.2; }
  get canvas() { return this.gl.domElement; }
  size(w: number, h: number) { this.wh = [w, h]; this.gl.setPixelRatio(Math.min(this.res, devicePixelRatio || 1)); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 64 : 48; this.cam.updateProjectionMatrix(); }
  private clear() { this.team.forEach(a => a.root.removeFromParent()); this.scene.traverse(o => { const m = o as T.Mesh; if (m.geometry) { m.geometry.dispose(); for (const x of [m.material].flat()) { x.dispose(); } } }); this.scene = new T.Scene(); }
  free() { this.draw = () => {}; this.clear(); this.gl.renderLists.dispose(); }
  burst(at: T.Vector3, n = 40, c = '#cfe0ff') { const a = this.bits.geometry.attributes.position; this.vel = []; for (let i = 0; i < a.count; i++) { a.setXYZ(i, at.x, i < n ? at.y : -99, at.z); this.vel.push((Math.random() - .5) * 4, Math.random() * 4, (Math.random() - .5) * 3); } (this.bits.material as T.PointsMaterial).color.set(c); a.needsUpdate = true; this.life = 1; }
  shake() { this.bump = 1; }
  private box(w: number, h: number, d: number, x: number, y: number, z: number, m: T.Material) { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); this.scene.add(o); return o; }
  private pts(n: number, size: number, pos: (i: number) => [number, number, number], col?: (i: number) => string) { const g = new T.BufferGeometry(), a = new Float32Array(n * 3), c = new Float32Array(n * 3), q = new T.Color(); for (let i = 0; i < n; i++) { a.set(pos(i), i * 3); q.set(col ? col(i) : '#fff'); c.set([q.r, q.g, q.b], i * 3); } g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); const p = new T.Points(g, new T.PointsMaterial({ size, vertexColors: true, map: dot(), transparent: true, depthWrite: false })); p.frustumCulled = false; this.scene.add(p); return p; }
  /** Трибуны, зрители и мачты света вдоль поля длиной len */
  private stands(x: number, len: number, end: number) {
    const seat = mat('#0b1840', .95), z0 = 8, L = len + 8;
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) this.box(1.1, .6 + i * .62, L, s * (x + i * 1.1), (.6 + i * .62) / 2, z0 - L / 2, seat);
    for (let i = 0; i < 6; i++) this.box(x * 2 + 12, .6 + i * .62, 1.1, 0, (.6 + i * .62) / 2, -end - i * 1.1, seat);
    const tint = ['#5b76b8', '#3f5a9c', '#8fa5da', '#b9c7ea', '#2F6BFF', '#6d3a52', '#8a7a5a'], n = Math.min(2600, Math.round(L * 24));
    this.pts(n, .26, i => { const r = Math.floor(Math.random() * 6); return i % 5 ? [(i % 2 ? 1 : -1) * (x + r * 1.1), .95 + r * .62, z0 - Math.random() * L] : [(Math.random() - .5) * (x * 2 + 10), .95 + r * .62, -end - r * 1.1]; }, () => tint[Math.floor(Math.random() * 7)]);
    const glow = new T.MeshBasicMaterial({ color: '#eaf1ff' }), pole = mat('#22315f'); for (let z = -4; z > -Math.max(end, 14); z -= 26) for (const s of [-1, 1]) { this.box(.22, 9, .22, s * (x + 7.4), 4.5, z, pole); this.box(.3, 1.3, 2.6, s * (x + 7.2), 9.2, z, glow); }
  }
  set(id: SportId, g: Game) {
    this.clear(); this.k = 0; const s = this.scene, c = this.cam, snow = id === 'ski'; s.background = new T.Color(snow ? '#0c1c46' : '#060D22'); s.fog = new T.Fog(snow ? '#0c1c46' : '#060D22', 18, 95);
    s.add(new T.HemisphereLight('#cfdcff', '#1a2a5c', 1.7)); const sun = new T.DirectionalLight('#fff3e2', 2.4); sun.position.set(4, 9, 6); s.add(sun); const rim = new T.DirectionalLight('#4f8bff', 1.9); rim.position.set(-6, 5, -7); s.add(rim);
    this.bits = this.pts(80, .07, () => [0, -99, 0]); (this.bits.material as T.PointsMaterial).vertexColors = false;
    const look = (x: number, y: number, z: number, a: number, b: number, d: number, k = 1) => { c.position.lerp(V(x, y, z), k); c.lookAt(a, b, d); }, flat = (w: number, l: number, x: number, y: number, z: number, m: T.Material) => this.box(w, .04, l, x, y - .02, z, m), white = mat('#f1f5ff', .6);
    const enter = (a: Athlete, m = false) => { s.add(a.root); return a.start(m); }, me = (mirror = false) => enter(this.team[0], mirror), foes = (n = 3) => this.team.slice(1, 1 + n).map(a => enter(a));

    if (id === 'sprint' || id === 'hurdles') {
      const LX = [-1.25, 0, 1.25, 2.5], all = (g as Sprint), you = me(), them = foes(), ph = [0, 0, 0, 0]; flat(60, 160, 0, -.02, -60, mat('#0f2a35', 1)); flat(6.4, 124, .6, 0, -50, mat('#8f3323', .95)); for (let i = -2; i < 4; i++) flat(.05, 124, i * 1.25 - .62 + 1.25, .006, -50, white); flat(6.4, .16, .6, .008, 0, white);
      for (let i = 0; i < 24; i++) flat(.4, .4, -2.4 + (i % 12) * .54, .009, -100 - (i > 11 ? .4 : 0), i % 2 === (i > 11 ? 0 : 1) ? white : mat('#10182f')); this.stands(6.5, 120, 112); this.box(7.6, .7, .16, .6, 3.7, -100, mat('#2F6BFF', .4, { emissive: '#1c49c4', emissiveIntensity: .8 })); for (const x of [-3.2, 4.4]) this.box(.16, 4, .16, x, 2, -100, white);
      const bars = all.bars.map(b => LX.map(x => { const o = new T.Group(); for (const [w, h, y, z, m] of [[1.05, .1, .62, 0, white], [.05, .62, .31, 0, mat('#2F6BFF')], [.05, .62, .31, 0, mat('#2F6BFF')]] as const) { const q = new T.Mesh(new T.BoxGeometry(w, h, .05), m); q.position.set(w > 1 ? 0 : (o.children.length === 1 ? -.45 : .45), y, z); o.add(q); } o.position.set(x, 0, -b.x); s.add(o); return o; }));
      const pose = (a: Athlete, i: number, x: number, v: number, dt: number, up: number) => { ph[i] += dt * clamp(v / 2.1, 0, 5); a.root.position.set(LX[i], 0, -x); a.set(v < .2 ? STAND : motion('sprint', ph[i]), up); }; c.position.set(-.1, 2.1, 5.5);
      this.draw = (dt, g: Sprint) => {
        const near = (x: number) => { let u = 0; for (const b of g.bars) { const d = Math.abs(x - b.x); if (d < 1.5) u = Math.max(u, Math.cos(d / 1.5 * 1.57) * .62); } return u; };
        pose(you, 1, g.x, g.v, dt, g.air > 0 ? Math.sin(clamp(1 - g.air / .75, 0, 1) * Math.PI) * .72 : 0); them.forEach((a, i) => pose(a, i ? i + 1 : 0, Math.min(108, g.rivals[i].x), g.rivals[i].v, dt, near(g.rivals[i].x)));
        g.bars.forEach((b, i) => { if (b.hit) bars[i][1].rotation.x += (-1.5 - bars[i][1].rotation.x) * Math.min(1, dt * 9); }); look(.35, 1.95 - clamp(g.v, 0, 11) * .03, -g.x + 3.4, .45, 1.05, -g.x - 4.5, Math.min(1, dt * 7)); c.position.z = -g.x + 3.4 - clamp(g.v, 0, 12) * .03;
      };
    } else if (id === 'swim') {
      const you = me(), them = foes(), ph = [0, 0, 0, 0], LX = [-1.9, 0, 1.9, 3.8], water = mat('#0f62c9', .12, { metalness: .15, transparent: true, opacity: .86 }), pg = new T.PlaneGeometry(13, 66, 26, 110), sea = new T.Mesh(pg, water); sea.rotation.x = -Math.PI / 2; sea.position.set(.95, 0, -25); s.add(sea); flat(13, 66, .95, -1.6, -25, mat('#0a3f94')); for (const x of LX) flat(.22, 50, x, -1.5, -25, mat('#071c4c'));
      for (let i = 0; i < 5; i++) for (let z = 0; z < 50; z += 1.5) { const o = new T.Mesh(new T.CapsuleGeometry(.05, 1.1, 4, 8), i % 4 ? mat('#dfe8ff') : mat('#E2394A')); o.rotation.x = Math.PI / 2; o.position.set(-2.85 + i * 1.9, .03, -z); s.add(o); } this.box(15, .5, 1.6, .95, .1, -51.4, mat('#c9d6f5')); for (const x of [-6.6, 8.5]) this.box(2, .4, 66, x, 0, -25, mat('#9fb3e4')); this.stands(9.5, 58, 58);
      for (const a of [you, ...them]) { a.root.rotation.x = -Math.PI / 2 + .06; } let foam = this.pts(120, .11, () => [0, -99, 0], () => '#eaf3ff'), fi = 0; c.position.set(.4, 2.6, 4);
      const put = (a: Athlete, i: number, x: number, dt: number) => { a.root.position.set(LX[i], -.02 + Math.sin(ph[i] * 3) * .02, -x + 1); const w = motion('swim', ph[i]), kick = Math.sin(this.k * 14 + i) * .07; w[LK].z += kick; w[RK].z -= kick; w[LA].z += kick * 2; w[RA].z -= kick * 2; a.set(w, 0, 1, true); a.root.rotation.z = Math.sin(ph[i] * Math.PI) * .22; void dt; };
      this.draw = (dt, g: Swim) => {
        ph[1] += dt * clamp(g.rate, 0, 4); put(you, 1, g.x, dt); them.forEach((a, i) => { const j = i ? i + 1 : 0; ph[j] += dt * g.rivals[i].v * .95; put(a, j, Math.min(50, g.rivals[i].x), dt); }); const w = pg.attributes.position; for (let i = 0; i < w.count; i++) w.setZ(i, Math.sin(w.getX(i) * 1.7 + this.k * 2) * .025 + Math.sin(w.getY(i) * 1.3 - this.k * 2.6) * .03); w.needsUpdate = true; pg.computeVertexNormals();
        const f = foam.geometry.attributes.position; for (let i = 0; i < f.count; i++) f.setY(i, f.getY(i) - dt * .35); [[1, g.x, g.v], ...g.rivals.map((r, i) => [i ? i + 1 : 0, r.x, r.v])].forEach(([l, x, v]) => { if (v > .3) for (let k = 0; k < 1; k++) { fi = (fi + 1) % f.count; f.setXYZ(fi, LX[l] + (Math.random() - .5) * .7, .06 + Math.random() * .16, -x + (Math.random() < .5 ? -.7 : 1.5)); } }); f.needsUpdate = true;
        look(.5, 2.3, -g.x + 4.3, .5, .1, -g.x - 3, Math.min(1, dt * 6)); c.position.z = -g.x + 4.3;
      };
    } else if (id === 'ski') {
      const you = me(), tr: T.Object3D[] = []; flat(90, 330, 0, 0, -130, mat('#dbe6ff', .9)); const pine = mat('#12382f', 1), cap = mat('#e9f0ff', .9);
      for (let i = 0; i < 90; i++) { const o = new T.Group(), h = 2.4 + Math.random() * 2.6; for (let k = 0; k < 3; k++) { const q = new T.Mesh(new T.ConeGeometry((.95 - k * .24) * h * .3, h * .45, 7), k === 2 ? cap : pine); q.position.y = h * (.3 + k * .25); o.add(q); } o.position.set((i % 2 ? 1 : -1) * (5.6 + Math.random() * 16), 0, 6 - Math.random() * 275); s.add(o); tr.push(o); }
      const flags = (g as Ski).gates.map((q, i) => { const m = mat(i % 2 ? '#E2394A' : '#2F6BFF', .5, { emissive: i % 2 ? '#8a1420' : '#12399c', emissiveIntensity: .6 }), o = new T.Group(); for (const d of [-1.05, 1.05]) { const p = new T.Mesh(new T.CylinderGeometry(.03, .03, 1.7, 8), m); p.position.set(d, .85, 0); const f = new T.Mesh(new T.BoxGeometry(.5, .34, .02), m); f.position.set(d + (d < 0 ? -.26 : .26), 1.45, 0); o.add(p, f); } o.position.set(q.x, 0, -q.z); s.add(o); return { o, m }; });
      const skis = new T.Group(); for (const x of [-.13, .13]) { const o = new T.Mesh(new T.BoxGeometry(.1, .035, 1.8), mat('#E2394A', .3)); o.position.set(x, .02, -.08); skis.add(o); } s.add(skis); const flake = this.pts(260, .06, () => [(Math.random() - .5) * 14, Math.random() * 6, -Math.random() * 24]); this.box(12, .9, .16, 0, 4, -250, mat('#2F6BFF', .4, { emissive: '#1c49c4', emissiveIntensity: .8 })); for (const x of [-5, 5]) this.box(.2, 4.4, .2, x, 2.2, -250, white); let last = 0; c.position.set(0, 2.6, 5);
      this.draw = (dt, g: Ski) => {
        const vx = (g.x - last) / Math.max(dt, .001); last = g.x; const w = STAND.map(q => ({ ...q })), t = .25 + g.tuck * .75; for (const i of [NOSE, LS, RS, LE, LE + 1, LW, RW]) { w[i].y += t * .34; w[i].z -= t * .24; } for (const i of [LH, RH]) { w[i].y += t * .24; w[i].z += t * .16; } for (const i of [LK, RK]) { w[i].y += t * .07; w[i].z -= t * .26; } for (const i of [0, 1]) { const m = i ? -1 : 1; w[LE + i] = { x: m * .27, y: w[LS].y + .22, z: w[LS].z - .08, v: 1 }; w[LW + i] = { x: m * .22, y: w[LS].y + .28, z: w[LS].z - .3, v: 1 }; }
        you.set(w); you.root.position.set(g.x, 0, -g.z); you.root.rotation.z = clamp(-vx * .035 - g.lean * .14, -.28, .28); you.root.rotation.y = clamp(-vx * .08, -.4, .4); skis.position.copy(you.root.position); skis.rotation.copy(you.root.rotation); flags.forEach((f, i) => { const q = g.gates[i]; if (q.state === 1) f.m.color.set('#7DE2A8'); f.o.visible = q.z > g.z - 6 && q.z < g.z + 70; });
        const a = flake.geometry.attributes.position; flake.position.z = -g.z; for (let i = 0; i < a.count; i++) { let z = a.getZ(i) + g.v * dt, y = a.getY(i) - dt; if (z > 4) z -= 26; if (y < 0) y += 6; a.setY(i, y); a.setZ(i, z); } a.needsUpdate = true; look(g.x * .82, 2.35, -g.z + 4.3, g.x * .8, .75, -g.z - 5, Math.min(1, dt * 7)); c.position.z = -g.z + 4.3; c.rotateZ(clamp(vx * .012, -.09, .09));
      };
    } else if (id === 'tennis') {
      const you = me(), foe = foes(1)[0], ball = new T.Mesh(new T.SphereGeometry(.075, 18, 14), mat('#d8f43c', .6, { emissive: '#8fae10', emissiveIntensity: .7 })), ring = new T.Mesh(new T.RingGeometry(.93, 1, 48), new T.MeshBasicMaterial({ color: '#8FB4FF', transparent: true, side: T.DoubleSide })), spot = new T.Mesh(new T.RingGeometry(.2, .235, 40), new T.MeshBasicMaterial({ color: '#fff', transparent: true, side: T.DoubleSide })); s.add(ball, ring, spot);
      flat(60, 60, 0, -.02, -12, mat('#0c2350', .9)); flat(8.6, 23.8, 0, 0, -11.4, mat('#1d4fc4', .85)); for (const [w, l, x, z] of [[.06, 23.8, -4.3, -11.4], [.06, 23.8, 4.3, -11.4], [.06, 12.8, 0, -11.4], [8.6, .07, 0, -5], [8.6, .07, 0, -17.8], [8.6, .1, 0, -23.3], [8.6, .1, 0, .5]]) flat(w, l, x, .006, z, white);
      const net = this.box(9.6, .92, .02, 0, .46, -11.4, mat('#cdd9f7', .9, { transparent: true, opacity: .32 })); this.box(9.6, .07, .03, 0, .93, -11.4, white); void net; this.stands(8, 34, 32); const rac = (a: Athlete) => { const o = new T.Group(), r = new T.Mesh(new T.TorusGeometry(.14, .013, 8, 28), white), h = new T.Mesh(new T.CylinderGeometry(.014, .017, .3, 8), mat('#10182f')), n = new T.Mesh(new T.CircleGeometry(.135, 24), mat('#dfe8ff', .9, { transparent: true, opacity: .3, side: T.DoubleSide })); r.position.y = n.position.y = .42; h.position.y = .14; o.add(r, h, n); s.add(o); void a; return o; }, r1 = rac(you), r2 = rac(foe); foe.root.position.z = -23.6; foe.root.rotation.y = Math.PI; let sx = 0, fx = 0, sw = 9; c.position.set(0, 2.25, 3.4);
      this.draw = (dt, g: Tennis, live) => {
        const b = g.ball; sw += dt; sx += ((b ? b.side * .22 : 0) - sx) * Math.min(1, dt * 6); if (live) you.set(live, 0, Math.min(1, dt * 26)); else { const w = STAND.map(q => ({ ...q })); you.set(w); } you.root.position.x = sx; r1.position.copy(you.root.localToWorld(you.hands[g.hand].clone())); r1.rotation.set(-.5, 0, g.hand ? -.7 : .7); let far = false;
        ball.visible = !!b; ring.visible = spot.visible = !!b && !b.hit; if (b) { const tx = b.side * .78, ox = Math.sin(g.n * 2.3) * 2.2; fx += (ox - fx) * Math.min(1, dt * 4); if (b.hit < 2) { const u = b.t / b.fly; ball.position.set(ox + (tx - ox) * u, 1.15 + Math.sin(clamp(u, 0, 1) * Math.PI) * 1.05, -23 + 22.4 * u); far = u < .15; } else { const u = clamp((b.t - b.fly) / .8 + .25, 0, 1); ball.position.set(tx + (Math.sin(g.n * 4.1 + 2) * 2.6 - tx) * u, 1.15 + Math.sin(u * Math.PI) * 1.5, -.6 - 22 * u); } spot.position.set(tx, 1.15, -.6); ring.position.copy(spot.position); ring.scale.setScalar(.22 + Math.max(0, b.fly - b.t) * .5); (ring.material as T.MeshBasicMaterial).color.set(Math.abs(b.t - b.fly - .04) < .16 ? '#7DE2A8' : '#8FB4FF'); }
        foe.set(motion('tennis', far ? .3 : 0)); foe.root.position.x = fx; r2.position.copy(foe.root.localToWorld(foe.hands[1].clone())); r2.rotation.set(-.4, 0, -.6); look(sx * .4, 2.2, 3.3, sx * .2, 1.05, -5);
      };
    } else if (id === 'keeper') {
      flat(70, 60, 0, 0, -20, mat('#14502f', 1)); for (let i = 0; i < 8; i++) if (i % 2) flat(70, 4, 0, .003, -2 - i * 4, mat('#185c37', 1)); flat(16, .1, 0, .008, .4, white); flat(8, .1, 0, .008, -5, white); for (const x of [-4, 4]) flat(.1, 5.4, x, .008, -2.3, white); this.stands(13, 40, 36); for (const x of [-1.32, 1.32]) this.box(.09, 2.3, .09, x, 1.15, .3, white); this.box(2.73, .09, .09, 0, 2.3, .3, white);
      const kick = foes(); kick.forEach((a, i) => { a.root.position.set([0, -2.6, 2.6][i], 0, -11.5 - (i ? 1.4 : 0)); a.root.rotation.y = Math.PI; }); const ball = new T.Mesh(new T.IcosahedronGeometry(.13, 3), mat('#fff', .5)); { const col: number[] = [], q = ball.geometry.attributes.position; for (let i = 0; i < q.count; i += 3) { const v = V(q.getX(i), q.getY(i), q.getZ(i)).normalize(), d = Math.abs(Math.sin(v.x * 5) * Math.sin(v.y * 5 + 1) * Math.sin(v.z * 5 + 2)) > .42 ? .06 : 1; for (let k = 0; k < 3; k++) col.push(d, d, d); } ball.geometry.setAttribute('color', new T.Float32BufferAttribute(col, 3)); (ball.material as T.MeshStandardMaterial).vertexColors = true; } s.add(ball);
      const gm = mat('#2F6BFF', .45), gl = [0, 1].map(i => { const o = glove(gm); o.scale.setScalar(1.75); o.rotation.set(-1.35, 0, i ? -.2 : .2); s.add(o); return o; }), ring = new T.Mesh(new T.RingGeometry(.9, 1, 44), new T.MeshBasicMaterial({ color: '#FFB454', transparent: true, side: T.DoubleSide })); s.add(ring); const at = (x: number, y: number) => V(clamp(x, -1.8, 1.8) * .56, 1.2 + y * .56, 0);
      this.draw = (dt, g: Keeper) => {
        const b = g.ball; g.hands.forEach((h, i) => gl[i].position.lerp(at(h[0], h[1]), Math.min(1, dt * 30))); ring.visible = !!b && !b.state && b.t > .12; ball.visible = true;
        if (b) { const p = at(b.x, b.y), u = b.t / b.fly; if (!b.state) ball.position.set(p.x * u, .15 + (p.y - .15) * u + Math.sin(clamp(u, 0, 1) * Math.PI) * .5, -10.9 * (1 - u)); else if (b.state === 1) { ball.position.z -= dt * 9; ball.position.y += dt * 1.6; ball.position.x += dt * p.x * 3; } else ball.position.z += dt * 5; ring.position.copy(p); ring.scale.setScalar(.2 + Math.max(0, 1 - u) * .4); } else ball.position.set(0, .14, -10.9);
        ball.rotation.x -= dt * 9; kick[0].set(motion('sprint', b && b.t < .25 ? .5 : 0)); look(g.body * .16, 1.6, 3.05, g.body * .08, 1.25, -4, Math.min(1, dt * 10));
      };
    } else if (id === 'basket') {
      const you = me(), wood = mat('#a5693a', .45), ball = new T.Mesh(new T.SphereGeometry(.122, 24, 18), mat('#d9682a', .7)), line = mat('#241208'); for (const r of [0, 1.57]) { const o = new T.Mesh(new T.TorusGeometry(.123, .004, 6, 40), line); o.rotation.y = r; ball.add(o); } flat(40, 30, 0, -.02, -4, mat('#0b1a45')); flat(13, 18, 0, 0, -3, wood); flat(4.4, 5.6, 0, .005, -5.2, mat('#2559dd', .5)); flat(3.4, .06, 0, .01, -2.4, white); this.stands(9, 16, 11); s.add(ball);
      const hoop = V(0, 3.05, -5.1), rim = new T.Mesh(new T.TorusGeometry(.24, .017, 10, 36), mat('#ff5a2a', .4, { emissive: '#a02a08', emissiveIntensity: .6 })); rim.rotation.x = Math.PI / 2; rim.position.copy(hoop); s.add(rim); this.box(1.8, 1.1, .05, 0, 3.45, -5.42, mat('#e8efff', .2, { transparent: true, opacity: .5 })); this.box(.62, .46, .06, 0, 3.32, -5.41, mat('#2F6BFF', .4, { wireframe: true })); this.box(.16, 3.6, .16, 0, 1.8, -6.3, mat('#22315f')); this.box(.12, .12, .9, 0, 3.4, -5.9, mat('#22315f'));
      const net = new T.Mesh(new T.CylinderGeometry(.235, .14, .42, 14, 4, true), new T.MeshBasicMaterial({ color: '#fff', wireframe: true, transparent: true, opacity: .55 })); net.position.set(0, 2.83, -5.1); s.add(net); let from = V(), sag = 0; c.position.set(.5, 1.75, 2.9);
      this.draw = (dt, g: Basket, live) => {
        if (live) you.set(live, 0, Math.min(1, dt * 26)); else you.set(motion('basket', 0)); const h = you.hands[0].clone().add(you.hands[1]).multiplyScalar(.5); h.z -= .14; const b = g.ball; sag = Math.max(0, sag - dt * 3);
        if (!b) { ball.position.lerp(h, Math.min(1, dt * 26)); from.copy(ball.position); } else { const u = b.t / .75, to = hoop.clone(); if (!b.q) to.x += g.mark > 0 ? .33 : -.33; if (u < 1) ball.position.lerpVectors(from, to, u).y += Math.sin(u * Math.PI) * 1.25; else { ball.position.y -= dt * 4.6; if (!b.q) { ball.position.z += dt * 2; ball.position.x += dt * Math.sign(to.x) * 2; } else if (sag < .2 && u < 1.1) sag = 1; } }
        ball.rotation.x += dt * (b ? 10 : 1); net.scale.set(1 - sag * .15, 1 + sag * .3, 1 - sag * .15); look(.55, 1.75, 2.9, .05, 1.85, -5.1);
      };
    } else {
      const you = me(true), lift = id === 'lift'; flat(60, 40, 0, -.02, -6, mat('#0b1738', .8)); flat(4.4, 3.4, 0, 0, 0, mat(lift ? '#1d3f9c' : '#2559dd', .6)); flat(3.9, 2.9, 0, .006, 0, mat(lift ? '#b98a56' : '#183a96', .6)); this.stands(8, 14, 7); this.box(5.4, 2, .1, 0, 3, -5.8, mat('#17369f', .4, { emissive: '#12308f', emissiveIntensity: .8 }));
      if (lift) {
        const bar = new T.Group(), rod = new T.Mesh(new T.CylinderGeometry(.015, .015, 2.1, 12), mat('#d7dff2', .25, { metalness: .8 })); rod.rotation.z = Math.PI / 2; bar.add(rod); s.add(bar); let kg = 0, y = .23; const load = (n: number) => { bar.children.slice(1).forEach(o => { bar.remove(o); (o as T.Mesh).geometry.dispose(); }); const p = Math.min(6, 1 + Math.floor((n - 40) / 20)); for (let i = 0; i < p; i++) for (const d of [-1, 1]) { const o = new T.Mesh(new T.CylinderGeometry(.225 - i * .012, .225 - i * .012, .05, 30), mat(['#E2394A', '#2F6BFF', '#FFB454', '#38a169', '#e9eefc', '#E2394A'][i], .5)); o.rotation.z = Math.PI / 2; o.position.x = d * (.66 + i * .06); bar.add(o); } };
        this.draw = (dt, g: Lift, live) => { if (g.kg !== kg) load(kg = g.kg); if (live) you.set(live, 0, Math.min(1, dt * 24)); else you.set(STAND); const h = you.hands[0].clone().add(you.hands[1]).multiplyScalar(.5); y += (Math.max(.23, h.y) - y) * Math.min(1, dt * 24); bar.position.set(h.x, y, h.z + .03); bar.rotation.z = clamp((you.hands[0].y - you.hands[1].y) * -.5, -.25, .25); look(0, 1.5, 4.1, 0, 1.2, 0); }; c.position.set(0, 1.5, 4.1);
      } else {
        const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI; return V(-Math.cos(a) * .44, -Math.sin(a) * 1.08, 0); })), 40, .011, 6), mat('#8FB4FF', .4, { emissive: '#2F6BFF', emissiveIntensity: 1 })); s.add(tube); let a = 0;
        this.draw = (dt, g: Rope, live) => { const on = g.t - g.last < 1.2; a += dt * (on ? clamp(g.rate, 1, 4) * 6.283 : 0); if (on && g.t - g.last < dt * 2) a = 0; const w = live ?? STAND.map(q => ({ ...q })); you.set(w, clamp(g.jump.h * .55, 0, .4), Math.min(1, dt * 26)); tube.position.set(0, clamp((you.hands[0].y + you.hands[1].y) / 2, .9, 1.15), .05); tube.rotation.x = a - .3; look(0, 1.35, 3.7, 0, .95, 0); }; c.position.set(0, 1.35, 3.7);
      }
    }
    this.size(this.wh[0], this.wh[1]); this.life = 0;
  }
  frame(dt: number, g: Game, me: P[] | null) {
    this.k += dt; this.avg += (dt * 1000 - this.avg) * .02; if (this.avg > 30 && this.res > 1) { this.res = 1; this.size(this.wh[0], this.wh[1]); }
    this.draw(dt, g, me); if (this.bump > .02) { this.bump *= Math.exp(-9 * dt); this.cam.position.x += (Math.random() - .5) * this.bump * .12; this.cam.position.y += (Math.random() - .5) * this.bump * .1; }
    if (this.life > 0) { this.life -= dt * 1.5; const a = this.bits.geometry.attributes.position; for (let i = 0; i < a.count; i++) { this.vel[i * 3 + 1] -= 7 * dt; a.setXYZ(i, a.getX(i) + this.vel[i * 3] * dt, a.getY(i) + this.vel[i * 3 + 1] * dt, a.getZ(i) + this.vel[i * 3 + 2] * dt); } a.needsUpdate = true; } (this.bits.material as T.PointsMaterial).opacity = Math.max(0, this.life);
    this.gl.render(this.scene, this.cam);
  }
}
