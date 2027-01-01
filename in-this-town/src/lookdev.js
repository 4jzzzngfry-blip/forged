import { T, V, Film, U } from './core.js'; import { EX } from './actor.js'; import { makeAvatar } from './avatars.js';
let film, scene, cam, A = {};
window.init = async (w, h, names) => {
  film = new Film(w, h); scene = new T.Scene(); scene.background = new T.Color(.25, .3, .36); cam = new T.PerspectiveCamera(30, w / h, .1, 200);
  const d = new T.DirectionalLight('#ffe2c0', 3.4); d.position.set(-4, 6, 6); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); d.shadow.normalBias = .02; scene.add(d, new T.HemisphereLight('#9fc0ff', '#5a4a3a', 1.3));
  const r = new T.DirectionalLight('#7fb0ff', 2); r.position.set(4, 3, -6); scene.add(r);
  const g = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshStandardMaterial({ color: '#77736a' })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  for (const n of names) { A[n] = makeAvatar(n); scene.add(A[n].root); }
};
window.shot = (fn, t = 1) => { U.time.value = t; for (const a of Object.values(A)) a.hide(); const g = film.g; new Function('A', 'cam', 'g', 't', 'V', 'EX', fn)(A, cam, g, t, V, EX); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const t0 = performance.now(); film.render(scene, cam, t); const u = film.r.domElement.toDataURL('image/jpeg', .92); return [u, performance.now() - t0]; };
window.ready = 1;
