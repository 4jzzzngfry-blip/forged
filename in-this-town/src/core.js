// Renderer, film post-processing, materials and geometry helpers for IN THIS TOWN
import * as T from 'three';
export { T };
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
export const smoother = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
export const ss = (a, b, x) => smooth((x - a) / (b - a));
export const outC = x => 1 - Math.pow(1 - clamp(x), 3);
export const inC = x => Math.pow(clamp(x), 3);
/** pulse: rises at a over r, falls at b over f */
export const pulse = (t, a, b, r = .25, f = .25) => ss(a, a + r, t) * (1 - ss(b, b + f, t));
/** keyframes: kf(t, [[0, v], [1, w]]) with numbers or arrays, smooth in between */
export function kf(t, K, e = smooth) {
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (t < K[i][0]) {
    const k = e((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])), a = K[i - 1][1], b = K[i][1];
    return Array.isArray(a) ? a.map((x, j) => lerp(x, b[j], k)) : lerp(a, b, k);
  }
  return K[K.length - 1][1];
}
export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** smooth 1D noise, -1..1 */
export function n1(t, s = 0) { const h = i => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }; const i = Math.floor(t), f = t - i; return lerp(h(i), h(i + 1), f * f * (3 - 2 * f)); }

// ------------------------------------------------------------------ shared uniforms
export const U = {
  time: { value: 0 }, wind: { value: 1 },
  wave: { value: new T.Vector4(0, 0, -1, 0) }, // x, z, radius (<0 off), strength
  waveCol: { value: new T.Color(.35, .85, 1) },
  brk: { value: 0 }, char: { value: 0 }, brkT: { value: 0 }, warp: { value: 0 }, lit: { value: 1 },
};
const NOISE = `
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return vn(p)*.55+vn(p*2.1+3.)*.28+vn(p*4.3+7.)*.17;}`;
export { NOISE };

/** environment material: vertex tint, reset-wave glow, optional breakable chunks / char / lit windows / wind */
export function envMat(o = {}) {
  const { kind = '', flags = {}, ...p } = o;
  const m = new T.MeshStandardMaterial({ roughness: .9, metalness: 0, vertexColors: true, ...p });
  const F = flags; m.userData.flags = F;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uT: U.time, uWave: U.wave, uWaveC: U.waveCol, uBrk: U.brk, uChar: U.char, uBrkT: U.brkT, uWarp: U.warp, uWind: U.wind, uLit: U.lit });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; uniform float uT,uBrk,uBrkT,uWarp,uWind; uniform vec4 uWave; ${F.chunk ? 'attribute vec4 aChunk; varying float vCh;' : ''} ${F.lit ? 'attribute float aLit; varying float vLit;' : ''}
      vec3 rotA(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${F.lit ? 'vLit=aLit;' : ''}
      ${F.chunk ? `vCh=aChunk.w; { float r=aChunk.w; vec3 k=normalize(vec3(fract(r*13.7)-.5,fract(r*7.3)-.5,fract(r*29.1)-.5)+.001);
        float b=uBrk*smoothstep(0.,1.,1.) ; float d=clamp(b*1.6-fract(r*5.17)*.6,0.,1.); vec3 q=transformed-aChunk.xyz;
        q=rotA(q,k,d*(2.+5.*fract(r*3.1)));
        vec3 c=aChunk.xyz; vec2 out2=normalize(c.xz-vec2(0.)+.01); c.xz+=out2*d*(2.+6.*fract(r*11.3)); float up=sin(d*3.1416*.75)*(2.+5.*fract(r*17.9)); c.y=mix(c.y,.3+fract(r*41.)*.9,d*d)+up*(1.-uBrkT)*1.; transformed=c+q; }` : ''}`)
      .replace('#include <project_vertex>', `
      vec4 wp_=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wp_=instanceMatrix*wp_;
      #endif
      wp_=modelMatrix*wp_;
      ${F.wind ? `{float w=sin(uT*1.3+wp_.x*.35+wp_.z*.28)*.5+sin(uT*2.7+wp_.x*.9+wp_.y*.7)*.3; wp_.xz+=w*uWind*${F.wind}*${F.windH ? 'clamp(position.y,0.,1.)' : '1.'};}` : ''}
      if(uWave.z>0.){float d=length(wp_.xz-uWave.xy)-uWave.z; float g=exp(-d*d*.10)*uWave.w; wp_.y+=g*(.55+.5*sin(wp_.x*3.+wp_.z*2.3+uT*30.)*.5)*step(.02,wp_.y+.5); wp_.xz+=normalize(wp_.xz-uWave.xy+.001)*g*.5;}
      if(uWarp>0.){wp_.x+=sin(wp_.y*1.2+uT*7.)*uWarp*.12; wp_.y+=sin(wp_.z*.9+uT*9.)*uWarp*.08;}
      vWP=wp_.xyz; vec4 mvPosition=viewMatrix*wp_; gl_Position=projectionMatrix*mvPosition;`)
      .replace('#include <worldpos_vertex>', `#if defined(USE_ENVMAP)||defined(DISTANCE)||defined(USE_SHADOWMAP)||defined(USE_TRANSMISSION)||NUM_SPOT_LIGHT_COORDS>0
        vec4 worldPosition=wp_;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; uniform vec4 uWave; uniform vec3 uWaveC; uniform float uT,uChar,uLit; ${F.chunk ? 'varying float vCh;' : ''} ${F.lit ? 'varying float vLit;' : ''} ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${F.vary ? `{float n=fb(vec3(vWP.xz*${F.vary[0]},vWP.y*${F.vary[0]})); diffuseColor.rgb*=mix(${F.vary[1]},${F.vary[2]},n);}` : ''}
      ${F.leaves ? `{float n=fb(vec3(vWP.xz*.22,3.)),q=fb(vec3(vWP.xz*1.7,9.)); float l=smoothstep(.45,.75,n*.6+q*.5); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.9,.95,.35)*1.15,l*.55);}` : ''}
      ${F.chunk ? `float chN=fb(vWP*1.1+vCh*3.); float chK=smoothstep(.15,.5,uChar*1.3-chN*.45); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.014,.012),chK);` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      ${F.lit ? 'totalEmissiveRadiance+=vLit*uLit*vec3(1.,.62,.28)*(.55+.45*smoothstep(-.2,.9,fract(vWP.y*.31)));' : ''}
      ${F.chunk ? `{float e=smoothstep(.62,.78,fb(vWP*2.3+vec3(0.,-uT*.25,0.))); totalEmissiveRadiance+=chK*e*vec3(3.2,.62,.07)*uChar;}` : ''}
      if(uWave.z>0.){float d=length(vWP.xz-uWave.xy)-uWave.z; float g=exp(-abs(d)*1.1)*uWave.w; float tr=(d<0.?exp(d*.22):0.)*uWave.w; vec3 gp=abs(fract(vWP*1.0)-.5); float gr=smoothstep(.46,.5,max(gp.x,max(gp.y,gp.z))); totalEmissiveRadiance+=uWaveC*(g*2.2+tr*gr*1.1+tr*.06);}`);
    if (F.frag) s.fragmentShader = F.frag(s.fragmentShader);
  };
  m.customProgramCacheKey = () => JSON.stringify([kind, Object.keys(F), F.vary, F.wind, F.windH, String(F.frag || '')]);
  return m;
}

// ------------------------------------------------------------------ geometry builder
/** collects boxes / quads / prisms by material key; uv in metres; merges to a few meshes */
export class Geo {
  constructor() { this.b = {}; this.cid = 0; this.M = new T.Matrix4(); this.st = []; }
  push(x = 0, y = 0, z = 0, ry = 0) { this.st.push(this.M.clone()); this.M.multiply(new T.Matrix4().makeRotationY(ry).setPosition(x, y, z)); return this; }
  pop() { this.M = this.st.pop(); return this; }
  buf(k) { return this.b[k] || (this.b[k] = { p: [], n: [], u: [], c: [], h: [], l: [], i: [] }); }
  /** polygon (planar, CCW), uv from axes */
  poly(k, pts, o = {}) {
    const b = this.buf(k), base = b.p.length / 3, P = pts.map(q => V(...q).applyMatrix4(this.M));
    const n = V().subVectors(P[1], P[0]).cross(V().subVectors(P[2], P[0])).normalize(), c = new T.Color(o.c ?? '#ffffff'), s = o.s ?? 1;
    const local = pts.map(q => V(...q)), ln = V().subVectors(local[1], local[0]).cross(V().subVectors(local[2], local[0])).normalize();
    const ax = Math.abs(ln.y) > .75 ? [V(1, 0, 0), V(0, 0, 1)] : Math.abs(ln.x) > Math.abs(ln.z) ? [V(0, 0, 1), V(0, 1, 0)] : [V(1, 0, 0), V(0, 1, 0)];
    if (o.slope) { const r = V().crossVectors(V(0, 1, 0), ln).normalize(); ax[0] = r; ax[1] = V().crossVectors(ln, r); }
    const ch = o.h || [0, 0, 0, 0];
    P.forEach((p, j) => { b.p.push(p.x, p.y, p.z); b.n.push(n.x, n.y, n.z); if (o.uv) b.u.push(...o.uv[j]); else b.u.push(local[j].dot(ax[0]) * s + (o.du || 0), local[j].dot(ax[1]) * s); b.c.push(c.r, c.g, c.b); b.h.push(...ch); b.l.push(o.lit || 0); });
    for (let j = 1; j < P.length - 1; j++) b.i.push(base, base + j, base + j + 1);
  }
  chunk(c) { const p = V(...c).applyMatrix4(this.M); this.cid++; return [p.x, p.y, p.z, (Math.sin(this.cid * 91.7) * 4375.85 % 1 + 1) % 1 * .998 + .001]; }
  /** box centred at c, bevel b */
  box(k, c, s, o = {}) {
    const [x, y, z] = c, [a, b, d] = s.map(v => v / 2), e = Math.min(o.b ?? 0, a * .9, b * .9, d * .9), h = o.h || this.chunk(c), q = { ...o, h };
    if (o.ry) { this.push(x, y, z, o.ry); const r = this.box(k, [0, 0, 0], s, { ...o, ry: 0, h }); this.pop(); return r; }
    const f = (A, B, C, D) => this.poly(k, [A, B, C, D].map(p => [p[0] + x, p[1] + y, p[2] + z]), q), a1 = a - e, b1 = b - e, d1 = d - e;
    f([-a1, -b1, d], [a1, -b1, d], [a1, b1, d], [-a1, b1, d]); f([a1, -b1, -d], [-a1, -b1, -d], [-a1, b1, -d], [a1, b1, -d]);
    f([a, -b1, d1], [a, -b1, -d1], [a, b1, -d1], [a, b1, d1]); f([-a, -b1, -d1], [-a, -b1, d1], [-a, b1, d1], [-a, b1, -d1]);
    f([-a1, b, d1], [a1, b, d1], [a1, b, -d1], [-a1, b, -d1]); f([-a1, -b, -d1], [a1, -b, -d1], [a1, -b, d1], [-a1, -b, d1]);
    if (e > 0) {
      for (const sy of [1, -1]) for (const sz of [1, -1]) { const q_ = [[-a1, sy * b1, sz * d], [a1, sy * b1, sz * d], [a1, sy * b, sz * d1], [-a1, sy * b, sz * d1]]; f(...(sy * sz > 0 ? q_ : q_.reverse())); }
      for (const sx of [1, -1]) for (const sz of [1, -1]) { const q_ = [[sx * a1, -b1, sz * d], [sx * a, -b1, sz * d1], [sx * a, b1, sz * d1], [sx * a1, b1, sz * d]]; f(...(sx * sz > 0 ? q_ : q_.reverse())); }
      for (const sx of [1, -1]) for (const sy of [1, -1]) { const q_ = [[sx * a, sy * b1, -d1], [sx * a1, sy * b, -d1], [sx * a1, sy * b, d1], [sx * a, sy * b1, d1]]; f(...(sx * sy > 0 ? q_ : q_.reverse())); }
      for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) { const q_ = [[sx * a, sy * b1, sz * d1], [sx * a1, sy * b, sz * d1], [sx * a1, sy * b1, sz * d]].map(p => [p[0] + x, p[1] + y, p[2] + z]); this.poly(k, sx * sy * sz > 0 ? q_ : q_.reverse(), q); }
    }
  }
  /** surface of revolution around y; prof [[r,y]...] */
  lathe(k, c, prof, o = {}) {
    const n = o.n || 16, b = this.buf(k), base = b.p.length / 3, col = new T.Color(o.c ?? '#ffffff'), h = o.h || this.chunk(c), nm = new T.Matrix3().setFromMatrix4(this.M);
    prof.forEach(([r, y], j) => {
      const a = prof[Math.max(0, j - 1)], d = prof[Math.min(prof.length - 1, j + 1)], tx = d[0] - a[0], ty = d[1] - a[1], L = Math.hypot(tx, ty) || 1;
      for (let i = 0; i <= n; i++) {
        const q = i / n * Math.PI * 2, sx = Math.sin(q), cz = Math.cos(q);
        let p = V(r * sx, y, r * cz), N = V(ty / L * sx, -tx / L, ty / L * cz);
        if (o.rot) { p.applyEuler(o.rot); N.applyEuler(o.rot); }
        p.add(V(...c)).applyMatrix4(this.M); N.applyMatrix3(nm).normalize();
        b.p.push(p.x, p.y, p.z); b.n.push(N.x, N.y, N.z); b.u.push(i / n * (o.us || 1), y * (o.vs || 1)); b.c.push(col.r, col.g, col.b); b.h.push(...h); b.l.push(o.lit || 0);
      }
    });
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, d = a + n + 1; b.i.push(a, a + 1, d + 1, a, d + 1, d); }
  }
  cyl(k, c, r, h, o = {}) { const R = o.r2 ?? r; this.lathe(k, c, [[0, -h / 2], [r, -h / 2], [r, -h / 2], [R, h / 2], [R, h / 2], [0, h / 2]], o); }
  /** tube between two points */
  tube(k, A, B, r, o = {}) {
    const d = V(B[0] - A[0], B[1] - A[1], B[2] - A[2]), L = d.length(), q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize());
    this.lathe(k, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], [[r, -L / 2], [o.r2 ?? r, L / 2]], { n: 8, ...o, rot: new T.Euler().setFromQuaternion(q) });
  }
  grid(k, nx, ny, fn, o = {}) { // smooth parametric surface fn(u,v)->[x,y,z]
    const b = this.buf(k), base = b.p.length / 3, col = new T.Color(o.c ?? '#ffffff'), e = 1e-3, h = o.h || [0, 0, 0, 0], nm = new T.Matrix3().setFromMatrix4(this.M);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny, p = V(...fn(u, v)), a = V(...fn(Math.min(1, u + e), v)).sub(V(...fn(Math.max(0, u - e), v))), d = V(...fn(u, Math.min(1, v + e))).sub(V(...fn(u, Math.max(0, v - e))));
      const N = a.cross(d).applyMatrix3(nm).normalize(); if (o.flip) N.negate(); p.applyMatrix4(this.M);
      b.p.push(p.x, p.y, p.z); b.n.push(N.x, N.y, N.z); b.u.push(u * (o.us || 1), v * (o.vs || 1)); b.c.push(col.r, col.g, col.b); b.h.push(...h); b.l.push(o.lit || 0);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i, d = a + nx + 1; b.i.push(...(o.flip ? [a, d + 1, a + 1, a, d, d + 1] : [a, a + 1, d + 1, a, d + 1, d])); }
  }
  build(mats, o = {}) {
    const g = new T.Group();
    for (const [k, b] of Object.entries(this.b)) {
      const m = mats[k]; if (!m) throw new Error('no material ' + k);
      const q = new T.BufferGeometry(), A = (n, a, s) => q.setAttribute(n, new T.Float32BufferAttribute(a, s));
      A('position', b.p, 3); A('normal', b.n, 3); A('uv', b.u, 2); A('color', b.c, 3);
      if (m.userData.flags?.chunk) A('aChunk', b.h, 4); if (m.userData.flags?.lit) A('aLit', b.l, 1);
      q.setIndex(b.i); const e = new T.Mesh(q, m); e.castShadow = !m.userData.noCast && o.cast !== false; e.receiveShadow = true; e.name = k;
      if (m.userData.flags?.chunk) e.frustumCulled = false;
      g.add(e);
    }
    return g;
  }
}

// ------------------------------------------------------------------ textures
export const TEX = {};
const tl = new T.TextureLoader();
export function tex(url, o = {}) {
  const k = url + JSON.stringify(o); if (TEX[k]) return TEX[k];
  return TEX[k] = tl.loadAsync(url).then(t => { t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping; if (!o.linear) t.colorSpace = T.SRGBColorSpace; t.anisotropy = o.an ?? 2; if (o.rep) t.repeat.setScalar(o.rep); if (o.flip === false) t.flipY = false; return t; });
}
export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.colorSpace = o.linear ? T.NoColorSpace : T.SRGBColorSpace; t.anisotropy = o.an ?? 2; t.userData = { c, x }; return t;
}
/** normal map from a height function h(x,y) on a wrapping pixel grid */
export function normalTex(w, h, hf, k = 2) {
  const H = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = hf(x, y);
  return canvasTex(w, h, c => { const d = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) * k, b = (H[(y + 1) % h * w + x] - H[(y + h - 1) % h * w + x]) * k, l = Math.hypot(a, b, 1), i = (y * w + x) * 4; d.data[i] = (-a / l * .5 + .5) * 255; d.data[i + 1] = (b / l * .5 + .5) * 255; d.data[i + 2] = (1 / l * .5 + .5) * 255; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); }, { linear: true });
}

// ------------------------------------------------------------------ film pipeline
const VS = 'varying vec2 vU; void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Film {
  constructor(w, h) {
    this.w = w; this.h = h;
    const r = this.r = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); r.setPixelRatio(1); r.setSize(w, h); document.body.append(r.domElement);
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace; r.info.autoReset = false;
    const rt = (w, h, o = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
    this.main = rt(w, h, { depthBuffer: true }); this.main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
    const hw = w >> 1, hh = h >> 1, q = w >> 2, qh = h >> 2, e = w >> 3, eh = h >> 3;
    this.ao = rt(hw, hh, { type: T.UnsignedByteType }); this.ao2 = rt(hw, hh, { type: T.UnsignedByteType });
    this.b1 = rt(q, qh); this.b2 = rt(q, qh); this.c1 = rt(e, eh); this.c2 = rt(e, eh); this.ldr = rt(w, h, { type: T.UnsignedByteType });
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.sc = new T.Scene(); this.sc.add(this.quad);
    const M = (f, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    const LZ = 'uniform float uN,uF; float lz(float d){return uN*uF/(uF-d*(uF-uN));}';
    this.mAO = M(`varying vec2 vU; uniform sampler2D tD; uniform vec2 uP; uniform vec2 uR; uniform float uRad; ${LZ}
      vec3 vp(vec2 u){float z=lz(texture2D(tD,u).x);return vec3((u*2.-1.)*uP*z,-z);}
      void main(){ vec3 p=vp(vU); if(-p.z>90.){gl_FragColor=vec4(1.);return;} vec2 px=1./uR;
        vec3 dx1=vp(vU+vec2(px.x,0.))-p,dx2=p-vp(vU-vec2(px.x,0.)),dy1=vp(vU+vec2(0.,px.y))-p,dy2=p-vp(vU-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2,abs(dy1.z)<abs(dy2.z)?dy1:dy2));
        float a=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.283; float o=0.; float rad=uRad/(-p.z)/uP.y*.5; rad=clamp(rad,.004,.14);
        for(int i=0;i<9;i++){float f=(float(i)+.5)/9.; float an=a+float(i)*2.4; vec2 u=vU+vec2(cos(an)*uP.y/uP.x,sin(an))*rad*f; vec3 d=vp(u)-p; float l=length(d); o+=max(0.,dot(d,n)/(l+1e-4)-.08)*smoothstep(uRad*1.6,uRad*.2,l);}
        gl_FragColor=vec4(vec3(clamp(1.-o/9.*2.1,0.,1.)),1.);}`, { tD: { value: this.main.depthTexture }, uP: { value: new T.Vector2() }, uR: { value: new T.Vector2(hw, hh) }, uRad: { value: .6 }, uN: { value: .1 }, uF: { value: 500 } });
    this.mBl = M(`varying vec2 vU; uniform sampler2D tA,tD; uniform vec2 uD; ${LZ} void main(){float z=lz(texture2D(tD,vU).x),s=0.,w=0.; for(int i=-2;i<=2;i++){vec2 u=vU+uD*float(i); float k=exp(-abs(lz(texture2D(tD,u).x)-z)*4./(z*.15+.3)); s+=texture2D(tA,u).x*k; w+=k;} gl_FragColor=vec4(vec3(s/w),1.);}`, { tA: { value: null }, tD: { value: this.main.depthTexture }, uD: { value: new T.Vector2() }, uN: { value: .1 }, uF: { value: 500 } });
    this.mBr = M(`varying vec2 vU; uniform sampler2D tA; uniform vec2 uD; uniform float uTh; void main(){vec3 c=vec3(0.); for(int i=0;i<4;i++){vec2 o=vec2(float(i%2)*2.-1.,float(i/2)*2.-1.)*uD; vec3 x=min(texture2D(tA,vU+o).rgb,vec3(14.)); c+=x*smoothstep(uTh*.6,uTh*1.6,max(x.r,max(x.g,x.b)));} gl_FragColor=vec4(c*.25,1.);}`, { tA: { value: null }, uD: { value: new T.Vector2(1 / w, 1 / h) }, uTh: { value: 1 } });
    this.mG = M(`varying vec2 vU; uniform sampler2D tA; uniform vec2 uD; void main(){vec3 c=texture2D(tA,vU).rgb*.20; c+=(texture2D(tA,vU+uD*1.4).rgb+texture2D(tA,vU-uD*1.4).rgb)*.22; c+=(texture2D(tA,vU+uD*3.3).rgb+texture2D(tA,vU-uD*3.3).rgb)*.13; c+=(texture2D(tA,vU+uD*5.5).rgb+texture2D(tA,vU-uD*5.5).rgb)*.05; gl_FragColor=vec4(c,1.);}`, { tA: { value: null }, uD: { value: new T.Vector2() } });
    this.g = { focus: 5, ap: 0, bloom: .5, expo: 1, sat: 1, con: 1, lift: new T.Color(0, 0, 0), gain: new T.Color(1, 1, 1), vig: .35, grain: .035, ca: .0012, fade: 0, white: 0, mb: 0, ao: 1, bars: 0, shaft: 0 };
    this.mF = M(`varying vec2 vU; uniform sampler2D tC,tD,tO,tB,tB2; uniform vec2 uR; uniform float uFoc,uAp,uBloom,uExp,uSat,uCon,uVig,uGr,uCA,uFade,uWhite,uT,uAO,uShaft; uniform vec3 uLift,uGain; uniform vec2 uSun; uniform mat4 uRe; uniform float uMB; ${LZ}
      float coc(float z){return clamp(abs(1./uFoc-1./z)*uAp*uFoc,0.,1.);}
      vec3 aces(vec3 x){x*=.62;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){ float d0=texture2D(tD,vU).x,z=lz(d0); vec2 as=vec2(uR.y/uR.x,1.); vec3 c; vec2 q=(vU-.5);
        vec2 mv=vec2(0.); if(uMB>0.){vec4 p=uRe*vec4(vU*2.-1.,d0*2.-1.,1.); mv=clamp((vU-(p.xy/p.w*.5+.5))*uMB,-.03,.03);}
        float cc=coc(z); float maxR=.016;
        if(uAp>0.){ c=texture2D(tC,vU).rgb; float w=1.; float a0=h(gl_FragCoord.xy)*6.28;
          for(int i=0;i<18;i++){float f=sqrt((float(i)+.5)/18.); float an=float(i)*2.39996+a0; vec2 u=vU+vec2(cos(an),sin(an))*as*f*maxR; float zz=lz(texture2D(tD,u).x); float cs=coc(zz); if(zz>z) cs=min(cs,cc*1.4+.02); float k=smoothstep(f*1.-.18,f*1.+.05,cs)*(.25+cs); c+=min(texture2D(tC,u).rgb,vec3(12.))*k; w+=k;} c/=w;
        } else c=texture2D(tC,vU).rgb;
        if(uMB>0.&&dot(mv,mv)>1e-7){vec3 s=c; for(int i=1;i<5;i++) s+=texture2D(tC,vU-mv*(float(i)/4.-.5)).rgb; c=mix(c,s/5.,1.-cc);}
        if(uCA>0.){vec2 o=q*dot(q,q)*uCA*8.; c.r=mix(c.r,texture2D(tC,vU+o).r,.7*(1.-cc)); c.b=mix(c.b,texture2D(tC,vU-o).b,.7*(1.-cc));}
        float ao=texture2D(tO,vU).x; c*=mix(1.,mix(1.,ao,1.-cc*.5),uAO);
        vec3 b=texture2D(tB,vU).rgb*.55+texture2D(tB2,vU).rgb*.75; c+=b*uBloom;
        if(uShaft>0.){vec3 s=vec3(0.); vec2 st=(uSun-vU)/14.; vec2 u=vU+st*h(gl_FragCoord.xy); for(int i=0;i<12;i++){u+=st; s+=texture2D(tB2,clamp(u,0.,1.)).rgb*(1.-float(i)/13.);} c+=s/12.*uShaft;}
        c*=uExp; c=aces(c); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat); c=(c-.5)*uCon+.5; c=c*uGain+uLift*(1.-c);
        float v=dot(q*vec2(1.1,1.25),q*vec2(1.1,1.25)); c*=1.-uVig*smoothstep(.08,.62,v)*1.6;
        c=pow(max(c,0.),vec3(1./2.2)); c+=(h(gl_FragCoord.xy+fract(uT*7.13)*91.)-.5)*uGr*(1.2-l);
        c=mix(c,vec3(1.,.995,.98),uWhite); c*=1.-uFade; gl_FragColor=vec4(clamp(c,0.,1.),dot(c,vec3(.3,.59,.11))); }`,
      Object.fromEntries(Object.entries({ tC: this.main.texture, tD: this.main.depthTexture, tO: this.ao.texture, tB: this.b1.texture, tB2: this.c1.texture, uR: new T.Vector2(w, h), uFoc: 5, uAp: 0, uBloom: .5, uExp: 1, uSat: 1, uCon: 1, uVig: .3, uGr: .03, uCA: 0, uFade: 0, uWhite: 0, uT: 0, uAO: 1, uLift: new T.Color(0, 0, 0), uGain: new T.Color(1, 1, 1), uN: .1, uF: 500, uShaft: 0, uSun: new T.Vector2(.5, .8), uRe: new T.Matrix4(), uMB: 0 }).map(([k, v]) => [k, { value: v }])));
    this.mAA = M(`varying vec2 vU; uniform sampler2D tC; uniform vec2 uP; void main(){ vec4 m=texture2D(tC,vU); float nw=texture2D(tC,vU+vec2(-1.,1.)*uP).a,ne=texture2D(tC,vU+uP).a,sw=texture2D(tC,vU-uP).a,se=texture2D(tC,vU+vec2(1.,-1.)*uP).a; float mn=min(m.a,min(min(nw,ne),min(sw,se))),mx=max(m.a,max(max(nw,ne),max(sw,se)));
      if(mx-mn<max(.03,mx*.09)){ gl_FragColor=vec4(m.rgb,1.);return;} vec2 d=vec2(-((nw+ne)-(sw+se)),((nw+sw)-(ne+se))); d.y=-d.y; d=vec2(((sw+se)-(nw+ne)),((nw+sw)-(ne+se))); float r=max((nw+ne+sw+se)*.03125,.0078); float i=1./(min(abs(d.x),abs(d.y))+r); d=clamp(d*i,-8.,8.)*uP;
      vec3 A=.5*(texture2D(tC,vU+d*(1./3.-.5)).rgb+texture2D(tC,vU+d*(2./3.-.5)).rgb); vec3 B=A*.5+.25*(texture2D(tC,vU-d*.5).rgb+texture2D(tC,vU+d*.5).rgb); float l=dot(B,vec3(.3,.59,.11)); gl_FragColor=vec4(l<mn||l>mx?A:B,1.);}`, { tC: { value: this.ldr.texture }, uP: { value: new T.Vector2(1 / w, 1 / h) } });
    this.prev = new T.Matrix4();
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  render(scene, cam, t) {
    const r = this.r, g = this.g, F = this.mF.uniforms; r.info.reset();
    r.setRenderTarget(this.main); r.render(scene, cam);
    for (const m of [this.mAO, this.mBl, this.mF]) { m.uniforms.uN.value = cam.near; m.uniforms.uF.value = cam.far; }
    if (g.ao > 0) {
      const ty = Math.tan(cam.fov * Math.PI / 360); this.mAO.uniforms.uP.value.set(ty * cam.aspect, ty); this.mAO.uniforms.uRad.value = g.aoR || .6; this.pass(this.mAO, this.ao2);
      this.mBl.uniforms.tA.value = this.ao2.texture; this.mBl.uniforms.uD.value.set(2 / this.w, 0); this.pass(this.mBl, this.b0 ||= this.ao.clone());
      this.mBl.uniforms.tA.value = this.b0.texture; this.mBl.uniforms.uD.value.set(0, 2 / this.h); this.pass(this.mBl, this.ao);
    }
    this.mBr.uniforms.tA.value = this.main.texture; this.mBr.uniforms.uTh.value = g.th || 1; this.pass(this.mBr, this.b2);
    const G = (a, b, x, y) => { this.mG.uniforms.tA.value = a.texture; this.mG.uniforms.uD.value.set(x, y); this.pass(this.mG, b); };
    G(this.b2, this.b1, 4 / this.w, 0); G(this.b1, this.b2, 0, 4 / this.h); G(this.b2, this.c2, 8 / this.w, 0); G(this.c2, this.c1, 0, 8 / this.h); G(this.c1, this.c2, 20 / this.w, 0); G(this.c2, this.c1, 0, 20 / this.h); F.tB.value = this.b2.texture;
    F.uFoc.value = g.focus; F.uAp.value = g.ap; F.uBloom.value = g.bloom; F.uExp.value = g.expo; F.uSat.value = g.sat; F.uCon.value = g.con; F.uVig.value = g.vig; F.uGr.value = g.grain; F.uCA.value = g.ca; F.uFade.value = g.fade; F.uWhite.value = g.white; F.uT.value = t; F.uAO.value = g.ao; F.uLift.value = g.lift; F.uGain.value = g.gain; F.uShaft.value = g.shaft; if (g.sun) F.uSun.value.copy(g.sun);
    F.uMB.value = g.mb; F.uRe.value.multiplyMatrices(g.prevVP || this.prev, new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert());
    this.pass(this.mF, this.ldr); this.pass(this.mAA, null);
    if (this.ov && this.ov.a > 0) { const m = this.mOv ||= new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vU; uniform sampler2D t; uniform float a; void main(){vec4 c=texture2D(t,vU); gl_FragColor=vec4(pow(c.rgb/max(c.a,.001),vec3(1./2.2)),c.a*a);}', uniforms: { t: { value: null }, a: { value: 1 } }, transparent: true, depthTest: false }); m.uniforms.t.value = this.ov.tex; m.uniforms.a.value = this.ov.a; r.autoClear = false; this.pass(m, null); r.autoClear = true; }
  }
}
