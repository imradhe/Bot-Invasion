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
  // the cameras being switched off: the relay drops out and the power whines away
  shutdown: () => { noise(0.12, 0.45, 500); tone('square', 110, 40, 0.18, 0.12); tone('sawtooth', 2400, 40, 1.5, 0.07); tone('sine', 620, 30, 1.8, 0.12); },
  screenoff: () => { tone('square', 1500, 90, 0.09, 0.05); noise(0.22, 0.14, 6000); },
  // the printer's motors, a part clicking home, and the blaster coming to life
  printing: () => { const f = 160 + Math.random() * 260; tone('square', f, f * 1.15, 0.13, 0.022); },
  slot: () => { noise(0.05, 0.25, 2500); tone('triangle', 420, 900, 0.1, 0.09); },
  powerup: () => { tone('sawtooth', 90, 1400, 0.9, 0.07); tone('sine', 220, 1760, 1.1, 0.1); setTimeout(() => noise(0.4, 0.18, 5000), 850); },
  jam: () => { tone('sine', 180, 1500, 0.55, 0.11); tone('square', 90, 45, 0.5, 0.05); },
  static: () => noise(0.6, 0.035, 5000),
  found: () => [660, 880, 1320].forEach((f, i) => setTimeout(() => tone('triangle', f, f, 0.16, 0.08), i * 130)),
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

// marching: recordings of boots and dull impacts (Kenney's Impact Sounds, CC0, see assets/sounds)
// [recording, gain, rate, low-pass Hz, delay in seconds]; the low-pass keeps anything from ringing
const ARMOURED = [ // boots with a dull plate knock
  ...[0, 0.014, 0.03].map(d => ['footstep_concrete', 0.3, 0.75, 2500, d]),
  ['impactPlate_medium', 0.25, 0.55, 1200, 0.006],
  ['impactSoft_heavy', 0.35, 0.7, 700, 0],
];
const HEAVY = [ // deep stamps
  ['impactPunch_heavy', 0.45, 0.6, 700, 0],
  ['impactSoft_heavy', 0.45, 0.55, 500, 0.012],
  ['footstep_concrete', 0.2, 0.6, 1800, 0.004],
];
const MARCHES = { yellow: [ARMOURED, 0.25], blue: [ARMOURED, 0.55], red: [HEAVY, 0.25] }; // [layers, how loud]
const clips = {};
let bus = null;
function load() {
  bus = ac.createDynamicsCompressor(); bus.connect(out); // many feet, never clipping
  for (const name of new Set([...ARMOURED, ...HEAVY].map(l => l[0]))) {
    clips[name] = [];
    for (let i = 0; i < 5; i++) fetch(`assets/sounds/${name}_00${i}.ogg`).then(r => r.arrayBuffer())
      .then(b => ac.decodeAudioData(b)).then(b => clips[name].push(b)).catch(e => console.warn(`no sound ${name} ${i}`, e));
  }
}
/** One footfall of the `count` bots of one colour, `near` (the closest of them) from 0 to 1. */
export function stomp(kind, near, count) {
  if (!ac || !level() || !(near > 0)) return;
  if (!bus) load();
  const [layers, volume] = MARCHES[kind], t = ac.currentTime, loud = volume * near * Math.min(1.25, 0.75 + count * 0.08);
  for (const [name, gain, rate, cut, delay] of layers) {
    const takes = clips[name];
    if (!takes.length) continue;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = takes[Math.floor(Math.random() * takes.length)]; // one of five takes, so no two steps are alike
    s.playbackRate.value = rate;
    f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = gain * loud;
    s.connect(f).connect(g).connect(bus); s.start(t + delay);
  }
}

// your rocket boots: a roar of burning gas over a low drone, running while they are lit
let jets = null;
function burner(ac, to) {
  const gain = ac.createGain(), src = ac.createBufferSource(), low = ac.createBiquadFilter(), hiss = ac.createBiquadFilter(), sizzle = ac.createGain();
  gain.gain.value = 0; gain.connect(to);
  const buffer = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (0.7 + 0.3 * Math.random());
  src.buffer = buffer; src.loop = true;
  low.type = 'lowpass'; low.frequency.value = 500; src.connect(low).connect(gain);
  hiss.type = 'bandpass'; hiss.frequency.value = 2200; hiss.Q.value = 0.7; sizzle.gain.value = 0.18; src.connect(hiss).connect(sizzle).connect(gain);
  const drone = ac.createOscillator(), body = ac.createGain();
  drone.type = 'sawtooth'; drone.frequency.value = 55; body.gain.value = 0.12; drone.connect(body).connect(low);
  src.start(); drone.start();
  return {
    set(thrust, t) {
      gain.gain.setTargetAtTime(0.5 * thrust, t, 0.12);
      low.frequency.setTargetAtTime(350 + 900 * thrust, t, 0.15);
      drone.frequency.setTargetAtTime(45 + 45 * thrust, t, 0.2);
    },
  };
}
/** `thrust` from 0 (off) to 1 (boosting). Call every frame: it dies away by itself when the calls stop. */
export function rocket(thrust) {
  if (!ac || (!jets && !(thrust > 0))) return;
  if (!jets && thrust > 0) noise(0.5, 0.35, 1400); // the light-up
  jets ||= burner(ac, out);
  jets.set(thrust, ac.currentTime);
  clearTimeout(jets.off);
  jets.off = setTimeout(() => jets.set(0, ac.currentTime), 250);
}
