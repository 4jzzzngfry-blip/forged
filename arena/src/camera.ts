import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import { Smooth, type Frame, type P } from './body.ts';

/** Камера и распознавание. Кадры обрабатываются на телефоне и нигде не сохраняются */
let model: PoseLandmarker | null = null, loading: Promise<PoseLandmarker> | null = null;
export const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
video.setAttribute('playsinline', '');
let stream: MediaStream | null = null, last = -1, smooth = new Smooth(), stamp = 0;

export function loadModel(progress: (k: number) => void) {
  return loading ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const r = await fetch('./pose.task');
    if (!r.ok || !r.body) throw new Error('model');
    const total = 5777746, rd = r.body.getReader(), parts: Uint8Array[] = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(1, got / total) * .7); }
    const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    const files = await FilesetResolver.forVisionTasks(new URL('./wasm', location.href).href);
    const make = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: buf.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minTrackingConfidence: .5 });
    try { model = await make('GPU'); } catch { model = await make('CPU'); }
    progress(1);
    return model;
  })().catch(e => { loading = null; throw e; });
}
export async function openCamera() {
  if (stream?.active) return;
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera'), { name: 'NotFoundError' });
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  video.srcObject = stream; await video.play(); smooth = new Smooth();
}
export function closeCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; }
export const cameraLive = () => !!stream?.active && stream.getVideoTracks()[0]?.readyState === 'live';

/** Новый кадр с телом; null — кадра ещё нет, undefined — человека не видно */
export function grab(): Frame | null | undefined {
  if (!model || video.readyState < 2 || !video.videoWidth || video.currentTime === last) return null;
  last = video.currentTime;
  const t = performance.now(); stamp = Math.max(stamp + 1, t);
  const r = model.detectForVideo(video, stamp), a = video.videoWidth / video.videoHeight;
  const p = r.landmarks[0], w = r.worldLandmarks[0];
  if (!p || !w) return undefined;
  const get = (q: typeof p, k: number): P[] => q.map((z, i) => ({ x: z.x * k, y: z.y, z: z.z, v: p[i].visibility ?? 1 }));
  return smooth.push({ t, p: get(p, a), w: get(w, 1) });
}
