import * as T from 'three';
import { Athlete } from './field.ts';
import { preload } from './fighter.ts';
import type { P } from './body.ts';

/** Тренер в 3D: показывает упражнение или твоё тело после скана. Одна сцена, холст переносим между экранами */
export class Viewer {
  private gl: T.WebGLRenderer; private scene = new T.Scene(); private cam = new T.PerspectiveCamera(30, 1, .1, 60); private man!: Athlete; private flat: boolean | null = null; private marks: { m: T.Mesh; i: number }[] = []; private pts: P[] = [];
  constructor() {
    this.gl = new T.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true }); this.gl.toneMapping = T.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.2;
    const s = this.scene; s.add(new T.HemisphereLight('#cfdcff', '#1a2a5c', 1.7)); const sun = new T.DirectionalLight('#fff3e2', 2.4); sun.position.set(3, 6, 7); s.add(sun); const rim = new T.DirectionalLight('#4f8bff', 3); rim.position.set(-4, 4, -6); s.add(rim);
    const g = new T.Mesh(new T.RingGeometry(.62, .66, 64), new T.MeshBasicMaterial({ color: '#5B8CFF', transparent: true, opacity: .55 })); g.rotation.x = -Math.PI / 2; g.position.y = .006; s.add(g);
  }
  async load() { if (this.man) return this; const m = new Athlete(await preload(), '#e6ecfb', 0); this.man = m; this.scene.add(m.root); return this; }
  get canvas() { return this.gl.domElement; }
  put(box: Element) { box.append(this.canvas); }
  /** Точки, на которые стоит обратить внимание */
  mark(ids: number[]) { this.marks.forEach(x => { x.m.removeFromParent(); x.m.geometry.dispose(); (x.m.material as T.Material).dispose(); }); this.marks = ids.map(i => { const m = new T.Mesh(new T.SphereGeometry(.075, 20, 16), new T.MeshBasicMaterial({ color: '#FFB454', transparent: true, opacity: .75, depthTest: false })); m.renderOrder = 5; this.man.root.add(m); return { m, i }; }); }
  /** Лёжа фигура видна сбоку, стоя — лицом к нам */
  show(w: P[], turn = 0, flat = false, ease = .35) {
    const el = this.canvas.parentElement; if (!el || !this.man) return; const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    if (this.flat !== flat) { this.flat = flat; this.man.start(!flat); ease = 1; }
    this.man.set(w, 0, ease, flat); this.pts = w; this.man.root.rotation.y = turn;
    const low = Math.max(w[27].y, w[28].y); for (const { m, i } of this.marks) { const k = i % 2 ? i + 1 : i - 1, q = this.pts[i === 0 ? 0 : k]; m.position.set(-q.x, low - q.y + .09, -q.z); m.scale.setScalar(1 + Math.sin(performance.now() / 260) * .18); }
    const r = Math.min(2, devicePixelRatio || 1); if (this.canvas.width !== Math.floor(W * r) || this.canvas.height !== Math.floor(H * r)) { this.gl.setPixelRatio(r); this.gl.setSize(W, H, false); }
    this.cam.aspect = W / H; const need = flat ? 2.1 : 2.35, wide = flat ? 2.3 : 1.35, half = Math.tan(this.cam.fov * Math.PI / 360), d = Math.max(need / 2 / half, wide / 2 / half / this.cam.aspect), cx = flat ? -(w[11].x + w[27].x) / 2 : 0;
    this.cam.position.set(cx, flat ? .75 : 1.12, d); this.cam.lookAt(cx, flat ? .35 : 1.0, 0); this.cam.updateProjectionMatrix(); this.gl.render(this.scene, this.cam);
  }
}
