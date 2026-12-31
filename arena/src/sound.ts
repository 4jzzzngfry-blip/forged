import { save } from './save.ts';
let ac: AudioContext | null = null, voice: SpeechSynthesisVoice | undefined, spoke = 0;
/** iPhone разрешает звук и голос только после нажатия, поэтому вызываем это из кнопки */
export function unlock() {
  try { ac ??= new AudioContext(); void ac.resume(); } catch { ac = null; }
  try { voice = speechSynthesis.getVoices().find(v => v.lang.startsWith('ru')); if (!save.mute) speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(' '), { volume: 0 })); } catch { /* голоса нет */ }
}
function tone(f: number, to: number, len: number, type: OscillatorType, vol: number, at = 0) {
  if (!ac || save.mute) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}
export const sfx = {
  hit: (combo: number) => { tone(170, 50, .16, 'square', .25); tone(420 + Math.min(combo, 14) * 45, 520 + Math.min(combo, 14) * 45, .1, 'triangle', .3, .02); },
  crit: () => { tone(220, 40, .25, 'sawtooth', .3); [660, 880, 1320].forEach((f, i) => tone(f, f, .12, 'triangle', .3, i * .05)); },
  miss: () => tone(200, 90, .25, 'sine', .3),
  tick: () => tone(700, 700, .09, 'triangle', .35),
  go: () => tone(1100, 1100, .35, 'triangle', .4),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, .3, 'triangle', .35, i * .11)),
};
/** force — важная команда: перебивает предыдущую */
export function say(text: string, force = false) {
  if (save.mute || !('speechSynthesis' in window)) return;
  const now = performance.now();
  if (!force && (now - spoke < 1700 || speechSynthesis.speaking)) return;
  spoke = now; if (force) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU'; u.rate = 1.12; if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}
