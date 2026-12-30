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

// the wheels of bots rolling out from the factory: the smooth hum of an electric car, running all the time
let wheels = null;
function motor(ac, to) {
  const gain = ac.createGain(), road = ac.createBufferSource(), low = ac.createBiquadFilter(), air = ac.createGain();
  gain.gain.value = 0;
  // most of it arrives as a wash from all round: a two second tail, different in each ear
  const room = ac.createConvolver(), dry = ac.createGain(), wet = ac.createGain();
  const tail = ac.createBuffer(2, ac.sampleRate * 2, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
  room.buffer = tail; dry.gain.value = 0.35; wet.gain.value = 0.9;
  gain.connect(dry).connect(to); gain.connect(room).connect(wet).connect(to);
  // a low hum in whole steps, so nothing beats or buzzes
  const tones = [[1, 0.35], [2, 0.06]].map(([times, loud]) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = 90 * times; g.gain.value = loud;
    o.connect(g).connect(gain); o.start();
    return { o, times };
  });
  // mostly the soft rush of tyres
  const buffer = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  road.buffer = buffer; road.loop = true; low.type = 'lowpass'; low.frequency.value = 450; low.Q.value = 0.3; air.gain.value = 0.7;
  road.connect(low).connect(air).connect(gain); road.start();
  return {
    /** Glide towards a loudness and pitch: never a jump. */
    set(near, t) {
      gain.gain.setTargetAtTime(0.14 * near, t, 0.6);
      for (const { o, times } of tones) o.frequency.setTargetAtTime((85 + 95 * near) * times, t, 0.6); // vroom: up as they come, down as they go
    },
  };
}
/** `near` from 0 (none about) to 1 (on top of you). Call every frame: it dies away by itself when the calls stop. */
export function rolling(near) {
  if (!ac || (!wheels && !(near > 0))) return;
  wheels ||= motor(ac, out);
  wheels.set(near, ac.currentTime);
  clearTimeout(wheels.off);
  wheels.off = setTimeout(() => wheels.set(0, ac.currentTime), 300);
}
