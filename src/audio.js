// Every sound is synthesised, so there is nothing to download.
import { settings } from './settings.js';
let ac, out; // every sound goes through `out`, which carries the volume
const level = () => settings.effects ? settings.volume / 100 : 0;
export function unlockAudio() {
  if (!ac) { ac = new AudioContext(); out = ac.createGain(); out.connect(ac.destination); setLevel(); }
  ac.resume();
}
export function setLevel() { if (out) out.gain.value = level(); }

function tone(type, from, to, time, gain) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + time);
  o.connect(g).connect(out); o.start(); o.stop(t + time);
}
function noise(time, gain, cutoff) {
  const n = Math.floor(ac.sampleRate * time), buffer = ac.createBuffer(1, n, ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buffer; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = gain;
  s.connect(f).connect(g).connect(out); s.start();
}
const SOUNDS = {
  shoot: () => tone('square', 900, 180, 0.12, 0.05),
  enemyShoot: () => tone('sawtooth', 420, 120, 0.18, 0.04),
  swing: () => noise(0.14, 0.12, 1800),
  hit: () => { noise(0.08, 0.2, 3000); tone('square', 220, 90, 0.08, 0.05); },
  destroy: () => { noise(0.45, 0.3, 900); tone('sawtooth', 300, 40, 0.4, 0.07); },
  hurt: () => tone('sawtooth', 160, 60, 0.25, 0.12),
  alert: () => { tone('square', 600, 1200, 0.1, 0.04); },
  reload: () => tone('triangle', 300, 700, 0.2, 0.08),
  pickup: () => tone('triangle', 660, 1320, 0.09, 0.07),
  empty: () => tone('square', 120, 100, 0.05, 0.05),
  step: () => noise(0.04, 0.05, 700),
  clear: () => [0, 1, 2].forEach(i => setTimeout(() => tone('triangle', 520 * (1 + i * 0.25), 520 * (1 + i * 0.25), 0.18, 0.09), i * 110)),
};
export function sound(name) { if (ac && level()) SOUNDS[name](); }
