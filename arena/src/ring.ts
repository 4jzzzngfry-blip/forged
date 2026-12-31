import * as T from 'three';
import { Fighter, glove, preload, type Look } from './fighter.ts';

/** Ринг от первого лица: тёмный зал, прожекторы, канаты, соперник и твои перчатки */
export class Ring {
  scene = new T.Scene(); cam = new T.PerspectiveCamera(52, 1, .05, 40); me: T.Group[] = []; foe!: Fighter; private gl: T.WebGLRenderer; private sparks: T.Points; private vel: number[] = []; private life = 0; private shake = 0; private dust: T.Points; private spot: T.SpotLight;
  eye = new T.Vector3(0, 1.62, 1.32); /** Игрок в нокдауне: взгляд снизу */ floor = 0; private low = 0; private wh = [1, 1]; private lite = false; private avg = 16; aim = 1.36;
  constructor(cv: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = T.PCFShadowMap; this.gl.toneMapping = T.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.15;
    const s = this.scene; s.background = new T.Color('#060D22'); s.fog = new T.Fog('#060D22', 3.4, 11);
    const m = (o: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial(o), box = (w: number, h: number, d: number, x: number, y: number, z: number, mt: T.Material) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), mt); o.position.set(x, y, z); o.receiveShadow = true; s.add(o); return o; };
    box(6.4, .2, 6.4, 0, -.1, 0, m({ color: '#17306f', roughness: .85 })); box(30, .1, 30, 0, -1, 0, m({ color: '#04081a', roughness: 1 }));
    const mark = new T.Mesh(new T.RingGeometry(.92, 1, 64), m({ color: '#7fa6ff', roughness: .8 })); mark.rotation.x = -Math.PI / 2; mark.position.y = .003; mark.receiveShadow = true; s.add(mark);
    ['#e9eefc', '#2F6BFF', '#e9eefc'].forEach((c, i) => { const r = m({ color: c, roughness: .4 }); for (const [x, z, a] of [[0, -3, 0], [-3, 0, 1], [3, 0, 1]]) { const o = new T.Mesh(new T.CylinderGeometry(.022, .022, 6, 10), r); o.rotation.set(a ? Math.PI / 2 : 0, 0, a ? 0 : Math.PI / 2); o.position.set(x, .45 + i * .42, z); s.add(o); } });
    for (const x of [-3, 3]) { box(.13, 1.6, .13, x, .8, -3, m({ color: '#0f1c45', roughness: .4 })); box(.24, 1.1, .24, x * .97, .88, -2.9, m({ color: x < 0 ? '#2F6BFF' : '#c9d6f7', roughness: .5 })); }
    s.add(new T.HemisphereLight('#a9c1ff', '#0a1230', .85));
    const key = this.spot = new T.SpotLight('#fff1df', 60, 12, .5, .6, 1.8); key.position.set(1.7, 4.4, 2.3); key.target.position.set(0, 1.1, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0006; key.shadow.normalBias = .02; s.add(key, key.target);
    for (const [x, c, p] of [[-2.4, '#3d78ff', 70], [2.6, '#5aa0ff', 46]] as const) { const l = new T.SpotLight(c, p, 11, .7, .7, 1.7); l.position.set(x, 3, -2.6); l.target.position.set(0, 1.2, 0); s.add(l, l.target); }
    const red = m({ color: '#2F6BFF', roughness: .28 }); for (let i = 0; i < 2; i++) { const g = glove(red), arm = new T.Mesh(new T.CylinderGeometry(.04, .052, .42, 20), m({ color: '#0d1a3c', roughness: .6 })); arm.rotation.x = Math.PI / 2; arm.position.z = -.26; g.add(arm); g.scale.setScalar(.86); g.traverse(o => { o.castShadow = false; }); this.me.push(g); s.add(g); }
    const dc = document.createElement('canvas'); dc.width = dc.height = 32; const dx = dc.getContext('2d')!, gr = dx.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(.4, '#ffffffaa'); gr.addColorStop(1, '#ffffff00'); dx.fillStyle = gr; dx.fillRect(0, 0, 32, 32); const dot = new T.CanvasTexture(dc);
    const pts = (n: number, size: number, c: string, o: number) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3).fill(-9), 3)); const p = new T.Points(g, new T.PointsMaterial({ map: dot, size, color: c, transparent: true, opacity: o, depthWrite: false, blending: T.AdditiveBlending })); p.frustumCulled = false; s.add(p); return p; };
    this.sparks = pts(70, .028, '#cfe0ff', 1); this.dust = pts(160, .012, '#9dbeff', .5); const d = this.dust.geometry.attributes.position; for (let i = 0; i < d.count; i++) d.setXYZ(i, (Math.random() - .5) * 5, Math.random() * 3, (Math.random() - .5) * 5);
  }
  get canvas() { return this.gl.domElement; }
  async load(l: Look) { if (!this.foe) { const f = new Fighter(await preload()); this.foe = f; this.scene.add(f.root); } this.foe.dress(l); this.foe.root.position.set(0, 0, -.12); }
  size(w: number, h: number) { this.wh = [w, h]; this.gl.setPixelRatio(Math.min(this.lite ? 1 : 1.75, devicePixelRatio || 1)); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 58 : 46; this.cam.updateProjectionMatrix(); }
  burst(p: T.Vector3, n: number) { const a = this.sparks.geometry.attributes.position; this.vel = []; for (let i = 0; i < a.count; i++) { if (i < n) a.setXYZ(i, p.x, p.y, p.z); else a.setXYZ(i, 0, -9, 0); this.vel.push((Math.random() - .5) * 3.4, Math.random() * 2.6, Math.random() * 2); } a.needsUpdate = true; this.life = 1; }
  kick(k: number) { this.shake = Math.max(this.shake, k); }
  /** look: где голова игрока; hands: перчатки в координатах вида, 0–1 — вытянута ли рука */
  /** Слабый телефон: меньше точек и без теней, зато без рывков */
  private pace(dt: number) { this.avg += (dt * 1000 - this.avg) * .02; if (!this.lite && this.avg > 34) { this.lite = true; this.spot.castShadow = false; this.size(this.wh[0], this.wh[1]); } }
  frame(dt: number, look: { x: number; y: number }, hands: { x: number; y: number; k: number; roll: number }[]) {
    this.pace(dt); const c = this.cam; this.shake *= Math.exp(-9 * dt);
    const fd = this.foe?.fallen ?? 0; this.low += (this.floor - this.low) * Math.min(1, dt * 5); const to = this.eye.clone().add(new T.Vector3(look.x, look.y - this.low * .95 + fd * .15, fd * .75)); c.position.lerp(to, Math.min(1, dt * 14)); c.position.x += (Math.random() - .5) * this.shake * .07; c.position.y += (Math.random() - .5) * this.shake * .07;
    c.lookAt(c.position.x * .35, this.aim + look.y * .5 - fd * .85 + this.low * .1, 0); c.rotateZ(-look.x * .16 + this.low * .22); c.updateMatrixWorld();
    hands.forEach((h, i) => { const g = this.me[i], p = new T.Vector3(h.x, h.y, -.52 - h.k * .6).applyMatrix4(c.matrixWorld); g.position.lerp(p, Math.min(1, dt * 30)); g.quaternion.copy(c.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(.95 * (1 - h.k), Math.PI + (i ? -1 : 1) * .3 * (1 - h.k), h.roll))); });
    if (this.life > 0) { this.life -= dt * 2.2; const a = this.sparks.geometry.attributes.position; for (let i = 0; i < a.count; i++) { this.vel[i * 3 + 1] -= 6 * dt; a.setXYZ(i, a.getX(i) + this.vel[i * 3] * dt, a.getY(i) + this.vel[i * 3 + 1] * dt, a.getZ(i) + this.vel[i * 3 + 2] * dt); } a.needsUpdate = true; } (this.sparks.material as T.PointsMaterial).opacity = Math.max(0, this.life);
    this.dust.rotation.y += dt * .02; this.spot.intensity = 60 + this.shake * 25; this.gl.render(this.scene, c);
  }
  solo(yes: boolean) { this.me.forEach(g => { g.visible = !yes; }); this.eye.set(yes ? .12 : 0, yes ? 1.5 : 1.62, yes ? 1.75 : 1.32); this.aim = yes ? 1.3 : 1.36; this.floor = 0; this.low = 0; this.cam.position.copy(this.eye); }
}
