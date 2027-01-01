// Renderer, toon materials, post-processing, math helpers. Everything is a pure function of shot time.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { T, RoundedBoxGeometry, mergeGeometries };
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), D = Math.PI / 180, TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
export const sm = (a, b, x) => { const k = clamp((x - a) / ((b - a) || 1e-6)); return k * k * (3 - 2 * k); };
export const lin = (a, b, x) => clamp((x - a) / ((b - a) || 1e-6));
export const ez = { io: k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, out: k => 1 - Math.pow(1 - k, 3), in: k => k * k * k, back: k => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2), lin: k => k,
  elastic: k => k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(2, -10 * k) * Math.sin((k * 10 - .75) * TAU / 3) + 1 };
export const rng = s => { let a = s * 2654435761 >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const h1 = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, s = 0) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return lerp(h1(i + s * 57), h1(i + 1 + s * 57), k) * 2 - 1; };
export const pulse = (t, at, d) => t < at ? 0 : Math.exp(-(t - at) / d);

// ---------- renderer
export const W = +(new URLSearchParams(location.search).get('w') || 1920), H = Math.round(W * 9 / 16);
export const canvas = document.getElementById('c'); canvas.width = W; canvas.height = H;
export const R = new T.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
R.setSize(W, H, false); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.outputColorSpace = T.LinearSRGBColorSpace; R.toneMapping = T.NoToneMapping; R.info.autoReset = false;

// ---------- materials
const ramp = (() => { const n = 64, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const x = i / (n - 1); let v = .46 + .26 * sm(.30, .36, x) + .28 * sm(.56, .66, x); d.set([v * 255, v * 255, v * 255, 255], i * 4); } const t = new T.DataTexture(d, n, 1); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; })();
export const U = { time: { value: 0 }, rim: { value: new T.Color(.5, .6, .8) }, wind: { value: 1 }, fl: { value: .12 } };
const inject = (m, o) => { m.onBeforeCompile = s => {
  s.uniforms.uTime = U.time; s.uniforms.uFl = U.fl; s.fragmentShader = 'uniform float uFl;\n' + s.fragmentShader; s.uniforms.uRim = o.rim || U.rim; s.uniforms.uSway = o.sway || { value: V() };
  if (o.tip) { s.vertexShader = 'attribute float tip; uniform vec3 uSway; uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    transformed += uSway*tip*tip + vec3(sin(uTime*3.1+position.y*9.+position.x*5.),0.,cos(uTime*2.6+position.x*9.))*tip*tip*.012*(1.+length(uSway)*12.);`); }
  if (o.grass) s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec3 ip=vec3(instanceMatrix[3]); float w=sin(uTime*2.2+ip.x*.5+ip.z*.3)+.5*sin(uTime*4.7+ip.x*1.7); transformed.x+=w*.22*position.y*position.y*2.; }`);
  // keep skin readable: cap the light reaching a surface and pull strong tints back towards white
  s.fragmentShader = s.fragmentShader.replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', `
    vec3 alb=max(diffuseColor.rgb,vec3(.02)),Lt=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/alb;float Lm=max(Lt.r,max(Lt.g,Lt.b)),La=dot(Lt,vec3(.3,.59,.11));
    Lt=mix(Lt,vec3(La),.22+.25*smoothstep(.6,2.,Lm));Lm=max(max(Lt.r,max(Lt.g,Lt.b)),.001);{float q=sqrt(Lm*Lm+uFl*uFl);Lt=Lt*(q/Lm);Lm=q;}if(Lm>.72)Lt*=(.72+(Lm-.72)/(1.+(Lm-.72)/.34))/Lm;
    vec3 outgoingLight=alb*Lt+totalEmissiveRadiance;`);
  if (!o.noRim) s.fragmentShader = 'uniform vec3 uRim;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
    { float rf=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.6); outgoingLight+=uRim*smoothstep(.25,.75,rf)*(.25+.75*diffuseColor.rgb); }
    #include <opaque_fragment>`);
}; m.customProgramCacheKey = () => (o.tip ? 't' : '') + (o.grass ? 'g' : '') + (o.noRim ? 'n' : ''); return m; };
export const toon = (color, o = {}) => inject(new T.MeshToonMaterial({ color, gradientMap: ramp, emissive: o.emissive || 0, emissiveIntensity: o.ei ?? 1, map: o.map || null, emissiveMap: o.emissiveMap || null, vertexColors: !!o.vc, transparent: !!o.transparent, side: o.side ?? T.FrontSide, opacity: o.opacity ?? 1, alphaTest: o.alphaTest || 0, depthWrite: o.depthWrite ?? true }), o);
export const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: o.rough ?? .8, metalness: o.metal ?? 0, emissive: o.emissive || 0, emissiveIntensity: o.ei ?? 1, map: o.map || null, emissiveMap: o.emissiveMap || null, bumpMap: o.bump || null, bumpScale: o.bs ?? 1, vertexColors: !!o.vc, side: o.side ?? T.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1 });
export const glow = (color, k = 1, o = {}) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), blending: o.normal ? T.NormalBlending : T.AdditiveBlending, transparent: true, opacity: o.opacity ?? 1, depthWrite: false, side: T.DoubleSide, map: o.map || null, fog: false });
const olMat = (tip, sway, w) => { const m = new T.MeshBasicMaterial({ color: 0x120d18, side: T.BackSide }); m.onBeforeCompile = s => { s.uniforms.uSway = sway || { value: V() }; s.uniforms.uTime = U.time; s.uniforms.uW = { value: w };
  s.vertexShader = 'uniform float uW;uniform float uTime;' + (tip ? 'attribute float tip;uniform vec3 uSway;' : '') + '\n' + s.vertexShader.replace('#include <project_vertex>', `
  ${tip ? 'transformed += uSway*tip*tip + vec3(sin(uTime*3.1+position.y*9.+position.x*5.),0.,cos(uTime*2.6+position.x*9.))*tip*tip*.012*(1.+length(uSway)*12.);' : ''}
  { vec4 c=modelViewMatrix*vec4(transformed,1.); transformed+=normalize(normal)*uW*clamp(-c.z*.35,.35,3.); }
  #include <project_vertex>`); }; m.customProgramCacheKey = () => 'ol' + !!tip; return m; };
const olCache = new Map();
export const outline = (mesh, w = .008, sway) => { const tip = !!mesh.geometry.attributes.tip; let m; if (sway) m = olMat(tip, sway, w); else { const k = w + '|' + tip; m = olCache.get(k) || olMat(tip, null, w); olCache.set(k, m); } const o = new T.Mesh(mesh.geometry, m); o.userData.ol = 1; mesh.add(o); return mesh; };
const gc = new Map(), memo = (k, f) => { if (!gc.has(k)) gc.set(k, f()); return gc.get(k); };
export const rbox = (w, h, d, r = .04, s = 3) => memo(`rb${w}|${h}|${d}|${r}|${s}`, () => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01)));
export const box = (w, h, d) => memo(`b${w}|${h}|${d}`, () => new T.BoxGeometry(w, h, d)), cyl = (a, b, h, n = 20, open = false) => memo(`c${a}|${b}|${h}|${n}|${open}`, () => new T.CylinderGeometry(a, b, h, n, 1, open)), sph = (r, n = 20) => memo(`s${r}|${n}`, () => new T.SphereGeometry(r, n, Math.round(n * .7)));
export const M = (geo, mat, x = 0, y = 0, z = 0, o = {}) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (o.r) m.rotation.set(o.r[0] * D, o.r[1] * D, o.r[2] * D); if (o.s) Array.isArray(o.s) ? m.scale.set(...o.s) : m.scale.setScalar(o.s); m.castShadow = o.cast ?? true; m.receiveShadow = o.recv ?? true; if (o.p) o.p.add(m); if (o.ol) outline(m, o.ol); return m; };
export const G = (p, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); if (p) p.add(g); return g; };
export const cv = (w, h, f, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g, w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (o.rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(o.rep[0], o.rep[1]); } t.userData = { c, g }; return t; };
export const inst = (geo, mat, list, o = {}) => { const m = new T.InstancedMesh(geo, mat, list.length), q = new T.Object3D(); list.forEach((l, i) => { q.position.set(l.x || 0, l.y || 0, l.z || 0); q.rotation.set(l.rx || 0, l.ry || 0, l.rz || 0); q.scale.set((l.s || 1) * (l.sx || 1), (l.s || 1) * (l.sy || 1), (l.s || 1) * (l.sz || 1)); q.updateMatrix(); m.setMatrixAt(i, q.matrix); if (l.c !== undefined) m.setColorAt(i, l.c.isColor ? l.c : new T.Color(l.c)); }); m.castShadow = o.cast ?? true; m.receiveShadow = o.recv ?? true; m.frustumCulled = false; if (o.p) o.p.add(m); return m; };

// ---------- post
const fsG = new T.PlaneGeometry(2, 2), fsC = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsS = new T.Scene(), fsM = new T.Mesh(fsG); fsM.frustumCulled = false; fsS.add(fsM);
const rt = (w, h, o = {}) => new T.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
const main = rt(W, H, { depthBuffer: true, samples: 4 }); main.depthTexture = new T.DepthTexture(W, H); main.depthTexture.type = T.UnsignedIntType;
const half = rt(W / 2, H / 2), dofT = rt(W / 2, H / 2), aoT = rt(W / 2, H / 2), rayT = rt(W / 4, H / 4), mips = [...Array(5)].map((_, i) => rt(W / 2 ** (i + 2), H / 2 ** (i + 2))), ups = mips.map(m => rt(m.width, m.height));
const pass = (fs, u) => new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;\n' + fs });
const uv = x => ({ value: x });
const LZ = 'uniform float n,f;uniform sampler2D dep;float lz(vec2 p){float z=texture2D(dep,p).r*2.-1.;return 2.*n*f/(f+n-z*(f-n));}';
const P = {
  bright: pass('uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i%2,i/2)*2.-1.;c+=min(texture2D(t,v+o*px).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(th,th+.8,l),1.);}', { t: uv(), px: uv(new T.Vector2()), th: uv(1) }),
  down: pass('uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+px*vec2(1,-1)).rgb+texture2D(t,v+px*vec2(-1,1)).rgb;gl_FragColor=vec4(c/8.,1.);}', { t: uv(), px: uv(new T.Vector2()) }),
  up: pass('uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=texture2D(t,v+px*vec2(-1,0)).rgb+texture2D(t,v+px*vec2(1,0)).rgb+texture2D(t,v+px*vec2(0,1)).rgb+texture2D(t,v+px*vec2(0,-1)).rgb;c+=(texture2D(t,v+px*.7).rgb+texture2D(t,v-px*.7).rgb+texture2D(t,v+px*vec2(.7,-.7)).rgb+texture2D(t,v+px*vec2(-.7,.7)).rgb)*2.;gl_FragColor=vec4(c/12.*.85+texture2D(b,v).rgb,1.);}', { t: uv(), b: uv(), px: uv(new T.Vector2()) }),
  ao: pass(LZ + `uniform vec2 px;uniform float asp,tanf;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
   void main(){float z=lz(v);if(z>120.){gl_FragColor=vec4(1.);return;}float r=clamp(.35/(z*tanf*2.),.004,.09),a=h(floor(gl_FragCoord.xy))*6.283,o=0.;
   for(int i=0;i<8;i++){float k=(float(i)+.6)/8.;a+=2.4;vec2 d=vec2(cos(a)/asp,sin(a))*r*sqrt(k);float q=lz(v+d),q2=lz(v-d);float c1=z-q,c2=z-q2;float s=(c1+c2)*.5;o+=smoothstep(.015,.10,s)*(1.-smoothstep(.35,.9,max(c1,c2)));}
   gl_FragColor=vec4(vec3(1.-o/8.),1.);}`, { dep: uv(main.depthTexture), n: uv(.1), f: uv(100), px: uv(new T.Vector2()), asp: uv(16 / 9), tanf: uv(1) }),
  dof: pass(LZ + `uniform sampler2D t;uniform float fd,ap,asp;float coc(float z){return clamp(ap*abs(z-fd)/max(z,.05),0.,1.);}
   void main(){float z=lz(v),c0=coc(z);vec4 s=vec4(texture2D(t,v).rgb,1.);float R=.016;for(int i=0;i<20;i++){float k=sqrt((float(i)+.5)/20.),a=float(i)*2.39996;vec2 d=vec2(cos(a)/asp,sin(a))*R*k;float q=lz(v+d),c=coc(q);if(q>z)c=min(c,c0);float w=smoothstep(k-.25,k+.05,c);s+=vec4(min(texture2D(t,v+d).rgb,vec3(9.)),1.)*w;}
   gl_FragColor=vec4(s.rgb/s.a,c0);}`, { t: uv(), dep: uv(main.depthTexture), n: uv(.1), f: uv(100), fd: uv(5), ap: uv(0), asp: uv(16 / 9) }),
  ray: pass(LZ + `uniform sampler2D t;uniform vec2 sun;void main(){vec2 d=(sun-v)/26.;vec2 p=v;vec3 c=vec3(0.);float w=1.;for(int i=0;i<26;i++){p+=d;float q=texture2D(dep,p).r;c+=min(texture2D(t,p).rgb,vec3(3.))*step(.9999,q)*w;w*=.95;}gl_FragColor=vec4(c/26.,1.);}`, { t: uv(), dep: uv(main.depthTexture), n: uv(.1), f: uv(100), sun: uv(new T.Vector2(.5, .8)) }),
  comp: pass(LZ + `uniform sampler2D t,bl,ao,df,ry,ov;uniform float bloom,aoK,dofK,rayK,time,vig,grain,ca,inv,sat,con,expo,white,black,lines,asp,ovK,red;uniform vec3 tint,shad,rayC;uniform vec2 lc;
   float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
   vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
   void main(){vec2 d=v-.5;vec3 c=ca>0.?vec3(texture2D(t,v+d*ca).r,texture2D(t,v).g,texture2D(t,v-d*ca).b):texture2D(t,v).rgb;
   vec2 px=vec2(1./${(W / 2).toFixed(1)},1./${(H / 2).toFixed(1)});
   float a=(texture2D(ao,v+px).r+texture2D(ao,v-px).r+texture2D(ao,v+px*vec2(1,-1)).r+texture2D(ao,v+px*vec2(-1,1)).r)*.25;c*=mix(1.,a,aoK);
   vec4 q=texture2D(df,v);c=mix(c,q.rgb*mix(1.,a,aoK*.5),smoothstep(.06,.3,q.a)*dofK);
   c+=texture2D(bl,v).rgb*bloom+texture2D(ry,v).rgb*rayK*rayC;
   c*=expo*tint;float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,sat);c+=shad*exp(-l*5.);
   c=aces(c*.82);c=pow(max(c,0.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),con);
   if(lines>0.){vec2 e=(v-lc)*vec2(asp,1.);float an=atan(e.y,e.x),r=length(e);float s=floor(an*46.),k=h(vec2(s,floor(time*12.)));float m=step(.45,k)*smoothstep(.30+.3*k,.62+.3*k,r)*smoothstep(.5,.15,abs(fract(an*46.)-.5));c=mix(c,vec3(1.),m*lines*.8);}
   c*=1.-vig*smoothstep(.35,.95,length(d*vec2(1.15,1.)));
   if(red>0.){float y=dot(c,vec3(.3,.59,.11));c=mix(c,vec3(y*1.25,y*.28,y*.22),red);}
   if(inv>0.){float y=dot(c,vec3(.3,.59,.11));c=mix(c,vec3(step(y,.42)),inv);}
   vec4 o=texture2D(ov,v);c=mix(c,o.rgb/max(o.a,.001),o.a*ovK);
   c=mix(c,vec3(1.),white);c*=1.-black;c+=(h(v*vec2(1920.,1080.)+fract(time)*91.)-.5)*grain;gl_FragColor=vec4(c,1.);}`,
    { t: uv(main.texture), bl: uv(ups[0].texture), ao: uv(aoT.texture), df: uv(dofT.texture), ry: uv(rayT.texture), ov: uv(), dep: uv(main.depthTexture), n: uv(.1), f: uv(100), lc: uv(new T.Vector2(.5, .5)), rayC: uv(new T.Color(1, .85, .6)), tint: uv(new T.Color(1, 1, 1)), shad: uv(new T.Color(0, 0, 0)), ...Object.fromEntries('bloom aoK dofK rayK time vig grain ca inv sat con expo white black lines asp ovK red'.split(' ').map(k => [k, uv(0)])) }),
};
const go = (m, u, to) => { for (const k in u) m.uniforms[k].value = u[k]; fsM.material = m; R.setRenderTarget(to); R.render(fsS, fsC); };
// 2D overlay (titles, plates, screens drawn flat)
export const ovc = document.createElement('canvas'); ovc.width = W; ovc.height = H; export const ov = ovc.getContext('2d'); const ovT = new T.CanvasTexture(ovc); ovT.colorSpace = T.NoColorSpace; ovT.premultiplyAlpha = true; P.comp.uniforms.ov.value = ovT;
export const FX0 = { bloom: .55, th: 1, ao: .75, dof: 0, fd: 5, ray: 0, sun: null, rayC: [1, .85, .6], vig: .35, grain: .02, ca: 0, inv: 0, sat: 1.04, con: .28, expo: 1, white: 0, black: 0, lines: 0, lc: [.5, .5], tint: [1, 1, 1], shad: [0, 0, 0], ov: 0, red: 0 };
export function renderFrame(scene, cam, t, fx) {
  U.time.value = t; R.info.reset(); R.setRenderTarget(main); R.render(scene, cam);
  const n = cam.near, f = cam.far, asp = W / H, px = (r, k = 1) => new T.Vector2(k / r.width, k / r.height);
  go(P.bright, { t: main.texture, px: new T.Vector2(1 / W, 1 / H), th: fx.th }, half);
  go(P.down, { t: half.texture, px: px(half) }, mips[0]); for (let i = 1; i < 5; i++) go(P.down, { t: mips[i - 1].texture, px: px(mips[i - 1]) }, mips[i]);
  let b = mips[4]; for (let i = 3; i >= 0; i--) { go(P.up, { t: b.texture, b: mips[i].texture, px: px(b) }, ups[i]); b = ups[i]; }
  if (fx.ao > 0) go(P.ao, { n, f, tanf: Math.tan(cam.fov * D / 2) }, aoT);
  if (fx.dof > 0) go(P.dof, { t: main.texture, n, f, fd: fx.fd, ap: fx.dof }, dofT);
  let rk = 0; if (fx.ray > 0 && fx.sun) { const s = fx.sun.clone().project(cam); if (s.z < 1 && Math.abs(s.x) < 1.8 && Math.abs(s.y) < 1.8) { rk = fx.ray * (1 - sm(1, 1.8, Math.max(Math.abs(s.x), Math.abs(s.y)))); go(P.ray, { t: main.texture, sun: new T.Vector2(s.x * .5 + .5, s.y * .5 + .5) }, rayT); } }
  if (fx.ov > 0) ovT.needsUpdate = true;
  go(P.comp, { n, f, bloom: fx.bloom, aoK: fx.ao, dofK: fx.dof > 0 ? 1 : 0, rayK: rk, time: t, vig: fx.vig, grain: fx.grain, ca: fx.ca, inv: fx.inv, sat: fx.sat, con: fx.con, expo: fx.expo, white: clamp(fx.white), black: clamp(fx.black), lines: fx.lines, asp, ovK: fx.ov, red: fx.red, lc: new T.Vector2(...fx.lc), tint: new T.Color(...fx.tint), shad: new T.Color(...fx.shad), rayC: new T.Color(...fx.rayC) }, null);
}
