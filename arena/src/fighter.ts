import * as T from 'three';

/** Соперник: реалистичное тело из открытых данных MakeHuman (CC0). Файл собран заранее, движения считаются кодом */
interface Part { name: string; v: number; i: number; o: number }
interface Head { bones: { n: string; p: number; h: [number, number, number] }[]; parts: Part[] }
export interface Look { skin: number; shorts: string; band: string; glove: string; hair: boolean; size: number }
export type Attack = 'jabL' | 'jabR' | 'hookL' | 'hookR';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Y = V(0, 1, 0);
let raw: Promise<ArrayBuffer> | null = null;
const tex = (u: string, flip = true) => { const t = new T.TextureLoader().load(u); t.colorSpace = T.SRGBColorSpace; t.flipY = flip; t.anisotropy = 4; return t; };
export const preload = () => raw ??= fetch('./fighter.bin').then(r => { if (!r.ok) throw new Error('fighter'); return r.arrayBuffer(); }).catch(e => { raw = null; throw e; });

export class Fighter {
  root = new T.Group();
  /** 0 — здоров, 1 — еле стоит */
  tired = 0;
  attack: { kind: Attack; t: number; wind: number; hit: boolean } | null = null;
  guard = 1; private guardTo = 1; private hurt = V(); private hurtV = V(); private down = 0; private downTo = 0; private time = 0; private flash = 0;
  private b: Record<string, T.Bone> = {}; private rest: Record<string, T.Quaternion> = {}; private at: Record<string, T.Vector3> = {};
  private mats: Record<string, T.MeshStandardMaterial> = {}; private skins: T.Texture[] = [];
  private gloves: T.Group[] = []; private armor: T.MeshStandardMaterial;

  constructor(buf: ArrayBuffer) {
    const n = new DataView(buf).getUint32(0, true), h: Head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    const bones = h.bones.map(x => { const b = new T.Bone(); b.name = x.n; return b; });
    h.bones.forEach((x, i) => {
      const p = x.p >= 0 ? h.bones[x.p].h : [0, 0, 0]; bones[i].position.set(x.h[0] - p[0], x.h[1] - p[1], x.h[2] - p[2]);
      if (x.p >= 0) bones[x.p].add(bones[i]); else this.root.add(bones[i]);
      this.b[x.n] = bones[i]; this.at[x.n] = V(...x.h);
    });
    this.root.updateMatrixWorld(true);
    const sk = new T.Skeleton(bones);
    const m = (o: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ roughness: .55, ...o });
    this.mats = {
      skin: m({ roughness: .48 }), shorts: m({ roughness: .3, side: T.DoubleSide }), band: m({ roughness: .5 }), boots: m({ color: '#101218', roughness: .4 }),
      eyes: m({ map: tex('./eyes.webp'), roughness: .1 }), brows: m({ map: tex('./brows.webp'), alphaTest: .35, side: T.DoubleSide, color: '#55463c' }), hair: m({ map: tex('./hair.webp'), transparent: true, alphaTest: .08, side: T.DoubleSide, color: '#4c423b', roughness: .7 }),
    };
    for (const p of h.parts) {
      let o = 4 + n + p.o; const g = new T.BufferGeometry(), take = <A,>(C: new (b: ArrayBuffer, o: number, n: number) => A, k: number, sz: number) => { const a = new C(buf, o, k); o += k * sz; return a; };
      const q = take(Int16Array, p.v * 3, 2), pos = new Float32Array(p.v * 3); for (let i = 0; i < q.length; i++) pos[i] = q[i] / 8000;
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(take(Uint16Array, p.v * 2, 2), 2, true));
      g.setAttribute('skinIndex', new T.BufferAttribute(take(Uint8Array, p.v * 4, 1), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(take(Uint8Array, p.v * 4, 1), 4, true)); g.setIndex(new T.BufferAttribute(take(Uint16Array, p.i, 2), 1));
      smooth(g);
      const s = new T.SkinnedMesh(g, this.mats[p.name]); s.name = p.name; s.bind(sk, new T.Matrix4()); s.frustumCulled = false; s.castShadow = p.name !== 'brows' && p.name !== 'eyes'; s.receiveShadow = true; this.root.add(s);
    }
    this.armor = m({ roughness: .32 });
    for (const s of ['L', 'R']) { const g = glove(this.armor); const w = this.b[`wrist.${s}`], d = this.at[`wrist.${s}`].clone().sub(this.at[`lowerarm02.${s}`]).normalize(); g.quaternion.setFromUnitVectors(V(0, 0, 1), d); g.scale.setScalar(1.06); w.add(g); this.gloves.push(g); }
    for (const k in this.b) this.rest[k] = this.b[k].quaternion.clone();
  }
  dress(l: Look) {
    this.skins[l.skin] ??= tex(`./skin${l.skin}.webp`);
    this.mats.skin.map = this.skins[l.skin]; this.mats.skin.needsUpdate = true; this.mats.shorts.color.set(l.shorts); this.mats.band.color.set(l.band); this.armor.color.set(l.glove);
    this.root.getObjectByName('hair')!.visible = l.hair; this.root.scale.setScalar(l.size);
  }
  /** Начать удар: wind — время замаха, по нему игрок успевает уйти */
  strike(kind: Attack, wind: number) { this.attack = { kind, t: 0, wind, hit: false }; }
  open(yes: boolean) { this.guardTo = yes ? 0 : 1; }
  hit(x: number, y: number, force: number) { this.hurtV.x += x * force * 7; this.hurtV.y += y * force * 5; this.hurtV.z -= force * 7; this.flash = 1; }
  heavy = false;
  reset() { this.attack = null; this.down = this.downTo = 0; this.guard = this.guardTo = 1; this.hurt.set(0, 0, 0); this.hurtV.set(0, 0, 0); this.tired = 0; }
  fall(yes: boolean) { this.downTo = yes ? 1 : 0; if (!yes) this.attack = null; }
  get fallen() { return this.down; }
  head(v = V()) { return this.b.head.getWorldPosition(v).add(V(0, .1, 0)); }
  chest(v = V()) { return this.b.spine02.getWorldPosition(v); }
  fist(i: 0 | 1, v = V()) { return this.gloves[i].getWorldPosition(v); }

  /** Возвращает удар в момент касания */
  update(dt: number, target: T.Vector3): Attack | null {
    dt = Math.min(dt, .05); this.time += dt * (1 - this.tired * .3); const t = this.time; let landed: Attack | null = null;
    this.guard += (this.guardTo - this.guard) * Math.min(1, dt * 9); this.down += (this.downTo - this.down) * Math.min(1, dt * (this.downTo ? 4.5 : 2.4));
    this.hurtV.addScaledVector(this.hurt, -90 * dt).multiplyScalar(Math.exp(-9 * dt)); this.hurt.addScaledVector(this.hurtV, dt); this.flash = Math.max(0, this.flash - dt * 5);
    this.armor.emissive.setRGB(0, 0, 0);
    // Стойка: пружинит на ногах, корпус вполоборота
    const bob = Math.sin(t * 5.2) * .014, sw = Math.sin(t * 1.7) * .035, d = this.down, R = this.root;
    let kL = 0, kR = 0, coil = 0, hook = 0; const a = this.attack;
    if (a) {
      a.t += dt; const wind = clamp01(a.t / a.wind), out = clamp01((a.t - a.wind) / .13), back = clamp01((a.t - a.wind - .19) / .34), go = ease(out) * (1 - ease(back));
      const L = a.kind.endsWith('L'); if (L) kL = go; else kR = go; hook = a.kind.startsWith('hook') ? 1 : 0; coil = (L ? 1 : -1) * (ease(wind) * (1 - out) * -.38 + go * .5);
      if (wind < 1 && wind > .1) this.heavy ? this.armor.emissive.setRGB(1.6 * wind, .02, .02) : this.armor.emissive.setRGB(.5 * wind, .16 * wind, .03);
      if (!a.hit && out >= 1) { a.hit = true; landed = a.kind; }
      if (back >= 1) this.attack = null;
    }
    for (const k in this.b) this.b[k].quaternion.copy(this.rest[k]);
    const b = this.b, sp = .13 + this.tired * .1;
    b.root.position.copy(this.at.root).add(V(sw, -.075 + bob - d * .72, d * -.35)); b.root.quaternion.setFromEuler(new T.Euler(d * -.25, -.42 + coil * .35, d * .2));
    b.spine04.quaternion.setFromEuler(new T.Euler(sp * .6 + this.hurt.z * .3 + d * .4, coil * .4, this.hurt.x * -.3)); b.spine02.quaternion.setFromEuler(new T.Euler(sp + this.hurt.z * .4 + d * .4, coil * .55 + .16, this.hurt.x * -.4));
    b.neck01.quaternion.setFromEuler(new T.Euler(.1 + this.hurt.z * .7, .12 - coil * .4, this.hurt.x * -.7)); b.head.quaternion.setFromEuler(new T.Euler(.1 - sp + this.hurt.z - this.hurt.y * .6 + d * .5, .12 - coil * .5 + this.hurt.x * .8, this.hurt.x * -.6));
    R.updateMatrixWorld(true);
    const s = R.scale.x, W = (x: number, y: number, z: number) => R.localToWorld(V(x, y, z));
    // Ноги стоят на полу: левая впереди
    this.ik(`upperleg01.L`, `lowerleg01.L`, `foot.L`, W(.17, .1, .24), W(.3, .7, 1.4)); this.ik(`upperleg01.R`, `lowerleg01.R`, `foot.R`, W(-.2, .12, -.2), W(-.75, .7, 1.1));
    this.level('foot.L', -.1); this.level('foot.R', -.75);
    // Руки: защита у подбородка, удар тянется к цели
    const h = this.head(), side = V(1, 0, 0).applyQuaternion(R.quaternion), fw = V(0, 0, 1).applyQuaternion(R.quaternion), low = (1 - this.guard) * .27 + this.tired * .06 + d * .25;
    for (const [i, k, sg] of [[0, kL, 1], [1, kR, -1]] as const) {
      const on = h.clone().addScaledVector(side, sg * (.115 + low * .25) * s).addScaledVector(fw, (.2 + (i ? 0 : .07) - low * .2) * s).add(V(0, (-.13 - low + Math.sin(t * 5.2 + i) * .012) * s, 0)), to = target.clone(), arc = Math.sin(k * Math.PI) * hook * .42;
      if (a && (a.kind.endsWith('L') ? i === 0 : i === 1)) { const w = clamp01(a.t / a.wind) * (1 - clamp01((a.t - a.wind) / .1)); on.addScaledVector(fw, -.16 * w).addScaledVector(side, sg * (.05 + hook * .24) * w).add(V(0, -.05 * w, 0)); }
      const reach = on.lerp(to, k * .86).addScaledVector(side, sg * arc), x = i ? 'R' : 'L';
      this.ik(`upperarm01.${x}`, `lowerarm01.${x}`, `wrist.${x}`, reach, h.clone().addScaledVector(side, sg * (.5 + hook * k * .7)).addScaledVector(fw, -.1).add(V(0, -.75 + hook * k * .7, 0)));
      // Кулак смотрит вперёд и вверх в защите, к цели в ударе
      const dir = k > .15 ? to.sub(this.fist(i)).normalize() : V(side.x * -sg * .32, .78, side.z * -sg * .32).addScaledVector(fw, .5).normalize(); this.aim(`wrist.${x}`, this.gloves[i], dir);
    }
    this.mats.skin.emissive.setRGB(.34 * this.flash, .05 * this.flash, .03 * this.flash);
    return landed;
  }
  /** Спортивная форма вместо голого торса: цвет рисует шейдер по исходным точкам тела */
  kit(color: string, skin: number, shorts = '#0e1a3f') {
    this.dress({ skin, shorts, band: shorts, glove: '#1b3f9c', hair: true, size: 1 }); this.gloves.forEach(g => { g.scale.setScalar(.78); }); const c = new T.Color(color), m = this.mats.skin, sh = this.at['upperarm01.L'], nk = this.at.neck01.y, u = { value: c }; m.roughness = .55; this.mats.boots.color.set('#1a2446');
    m.onBeforeCompile = q => {
      q.uniforms.kitC = u; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform vec3 kitC;').replace('#include <map_fragment>', `#include <map_fragment>
        float ax=abs(vRest.x), arm=distance(vec2(ax,vRest.y),vec2(${sh.x.toFixed(3)},${sh.y.toFixed(3)})); float col=${(nk + .012).toFixed(3)}-max(0.,.085-ax)*.55*step(0.,vRest.z);
        float on=step(vRest.y,col)*step(${(this.at.root.y - .05).toFixed(3)},vRest.y)*(ax<${(sh.x + .02).toFixed(3)}?1.:step(arm,.17)); float hem=on*(smoothstep(.150,.153,arm)*step(${(sh.x + .02).toFixed(3)},ax)+smoothstep(col-.013,col-.010,vRest.y)*step(ax,.1));
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(kitC*(.82+.18*diffuseColor.r),vec3(.92),clamp(hem,0.,1.)),on);`);
    }; m.customProgramCacheKey = () => 'kit'; m.needsUpdate = true; return this;
  }
  /** Поза по суставам: j — точки в системе root, порядок как у MediaPipe */
  follow(j: T.Vector3[], lift = 0, ground = true) {
    const b = this.b, c = j[11].clone().add(j[12]).multiplyScalar(.5), h = j[23].clone().add(j[24]).multiplyScalar(.5), up = c.clone().sub(h).normalize(), hip = j[23].clone().sub(j[24]).normalize(), sh = j[11].clone().sub(j[12]).normalize();
    for (const k in b) b[k].quaternion.copy(this.rest[k]); const basis = (l: T.Vector3) => { const f = l.clone().cross(up).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(up.clone().cross(f).normalize(), up, f)); }, q1 = basis(hip), q2 = basis(sh);
    b.root.position.copy(h); b.root.quaternion.copy(q1); const tw = q1.clone().invert().multiply(q2), half = new T.Quaternion().slerp(tw, .5); b.spine04.quaternion.premultiply(half); b.spine02.quaternion.premultiply(half); const f = V(0, 0, 1).applyQuaternion(q2), nod = Math.asin(Math.max(-1, Math.min(1, f.y))); b.neck01.quaternion.setFromEuler(new T.Euler(nod * .5, 0, 0)); b.head.quaternion.setFromEuler(new T.Euler(nod * .4, 0, 0)); this.root.updateMatrixWorld(true);
    const Q = this.root.getWorldQuaternion(new T.Quaternion()), seg = (n: string, e: string, d: T.Vector3) => { const o = b[n].getWorldPosition(V()); this.turn(b[n], new T.Quaternion().setFromUnitVectors(b[e].getWorldPosition(V()).sub(o).normalize(), d.applyQuaternion(Q).normalize())); };
    for (const [i, x] of [[0, 'L'], [1, 'R']] as const) {
      const up2 = j[13 + i].clone().sub(j[11 + i]), hi = Math.max(0, up2.y) / (up2.length() || 1); if (hi > 0 && b[`clavicle.${x}`]) this.turn(b[`clavicle.${x}`], new T.Quaternion().setFromAxisAngle(f.clone().applyQuaternion(Q), (i ? -1 : 1) * hi * .4));
      seg(`upperarm01.${x}`, `lowerarm01.${x}`, up2); seg(`lowerarm01.${x}`, `wrist.${x}`, j[15 + i].clone().sub(j[13 + i])); seg(`upperleg01.${x}`, `lowerleg01.${x}`, j[25 + i].clone().sub(j[23 + i])); const shin = j[27 + i].clone().sub(j[25 + i]), tilt = shin.clone().normalize(); seg(`lowerleg01.${x}`, `foot.${x}`, shin); if (tilt.y < -.86) this.level(`foot.${x}`, Math.atan2(f.x, f.z) * .6);
    }
    if (ground) { const w = this.root.getWorldPosition(V()).y, low = Math.min(b['foot.L'].getWorldPosition(V()).y, b['foot.R'].getWorldPosition(V()).y) - w; b.root.position.y += this.at['foot.L'].y - low + lift; this.root.updateMatrixWorld(true); }
  }
  wrist(i: 0 | 1, v = V()) { return this.root.worldToLocal(this.b[i ? 'wrist.R' : 'wrist.L'].getWorldPosition(v)); }
  private point(n: string, to: T.Vector3) { const b = this.b[n], c = b.children.find(x => (x as T.Bone).isBone)!, o = b.getWorldPosition(V()), q = new T.Quaternion().setFromUnitVectors(c.getWorldPosition(V()).sub(o).normalize(), to.clone().sub(o).normalize()); this.turn(b, q); }
  private turn(b: T.Object3D, q: T.Quaternion) { const w = b.getWorldQuaternion(new T.Quaternion()).premultiply(q), p = b.parent!.getWorldQuaternion(new T.Quaternion()).invert(); b.quaternion.copy(p.multiply(w)); b.updateMatrixWorld(true); }
  /** Двухзвенная рука или нога до точки, pole — куда смотрит локоть или колено */
  private ik(a: string, m: string, e: string, to: T.Vector3, pole: T.Vector3) {
    const A = this.b[a].getWorldPosition(V()), M = this.b[m].getWorldPosition(V()), E = this.b[e].getWorldPosition(V()), l1 = A.distanceTo(M), l2 = M.distanceTo(E), v = to.clone().sub(A), L = Math.min(v.length(), (l1 + l2) * .995); v.normalize();
    const c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), u = pole.clone().sub(A); u.addScaledVector(v, -u.dot(v)).normalize();
    this.point(a, A.clone().addScaledVector(v, l1 * c).addScaledVector(u, l1 * Math.sqrt(Math.max(0, 1 - c * c)))); const lo = this.b[m], o = lo.getWorldPosition(V());
    this.turn(lo, new T.Quaternion().setFromUnitVectors(this.b[e].getWorldPosition(V()).sub(o).normalize(), A.clone().addScaledVector(v, L).sub(o).normalize()));
  }
  private level(n: string, yaw: number) { const b = this.b[n], q = this.root.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(Y, yaw)), p = b.parent!.getWorldQuaternion(new T.Quaternion()).invert(); b.quaternion.copy(p.multiply(q)); b.updateMatrixWorld(true); }
  private aim(n: string, g: T.Object3D, dir: T.Vector3) { const f = V(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new T.Quaternion())); this.turn(this.b[n], new T.Quaternion().setFromUnitVectors(f, dir)); }
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => x * x * (3 - 2 * x);
/** Нормали общие для точек на швах развёртки, иначе на теле видны полосы */
function smooth(g: T.BufferGeometry) {
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, m = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; const a = m.get(k); if (a) a.push(i); else m.set(k, [i]); }
  for (const a of m.values()) if (a.length > 1) { const v = V(); for (const i of a) v.add(V(n.getX(i), n.getY(i), n.getZ(i))); v.normalize(); for (const i of a) n.setXYZ(i, v.x, v.y, v.z); }
}
/** Боксёрская перчатка: кулак вдоль +Z */
export function glove(mat: T.Material) {
  const g = new T.Group(), add = (geo: T.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, m = mat, rx = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.x = rx; o.castShadow = true; g.add(o); };
  const S = new T.SphereGeometry(1, 24, 18); add(new T.CapsuleGeometry(.056, .055, 10, 24), 0, .004, .078, 1.08, 1, 1.1, mat, Math.PI / 2); add(S, 0, -.042, .085, .026, .025, .05, mat, .2);
  add(new T.CylinderGeometry(.05, .044, .085, 24), 0, 0, -.012, 1, 1, 1, new T.MeshStandardMaterial({ color: '#e9ecf5', roughness: .6 }), Math.PI / 2); return g;
}
