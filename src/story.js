// The story: prologue, missions, the things to pick up, student ID cards, and saving.
// Where everything is comes from map.js (places.items), so it can be moved in bots.html.
import * as THREE from 'three';
import { floorAt } from './world.js';
import { nearestFree, barred } from './nav.js';
import { sound } from './audio.js';
import { createRegister } from './register.js';
import { locatorModel } from './locator.js';
import { itemModel } from './items.js';
import { CODES } from './cheats.js';

import { keyText, write } from './keys.js';
const SAVE = 'rescue.story.v3'; // 2: the story now opens at the mess
// each step: go to item `item`; with `act`, press F there, otherwise just arrive within `reach` metres.
// `blip` steps show on the radar from the start: the rest you have to find, until the locator marks them.
const STEPS = [
  // you land hurt and hungry: find somewhere to eat, which is where it turns out that you need a card
  { item: 'mess', eat: true, done: 'Ate and got your strength back', brief: 'You lost health. Find a *mess* or a *canteen* and eat to regain it.' },
  { item: 2, blip: true, act: 'Pick up the cricket bat', done: 'Picked up the cricket bat', brief: 'Find *Blue Locus Robotics*, room *C5-202*, Second floor, *CIE* (Vindhya) before it gets *dark*.',
    card: ['Congrats! You found a weapon.', 'A cricket bat. Use it to fight off the bots.\nLeft click to swing. Press Q to dodge.', 'bat'] },
  { item: 3, reach: 9, done: 'Reached CIE', brief: 'Find *Blue Locus Robotics*, room *C5-202*, Second floor, *CIE* (Vindhya) before it gets *dark*.', blip: true },
  // no longer asked for: the register is there to be read by anyone who wants to. Kept so that saves still count the same
  { item: 3, skip: true },
  { item: 4, act: 'Take the locator', done: 'Got the Locator', brief: 'Take the locator from *Blue Locus Robotics*, room *C5-202*, Second floor, *CIE* (Vindhya).',
    card: ['Congrats! You got the Locator.', 'Built by Blue Locus Robotics.\nPress L to see every bot and key place. Next, the CCTV room: B2-101.', 'locator'] },
  // you have run all day on nothing: finished by eating, wherever you do it
  { item: 70, eat: true, done: 'Ate and recovered', brief: 'Get *something to eat*. The *CIE Cafe* is the safest.' },
  { item: 5, reach: 4, done: 'Reached the CCTV room', brief: 'Go to the *CCTV room*, B2-101.' },
  { item: 5, act: 'Turn the cameras off', done: 'Turned the cameras off', brief: 'Turn the *cameras* off at the desk, so the bots cannot find you by them.', blip: true, scene: 'blackout' },
  { item: 7, act: 'Build the pulse blaster', craft: { battery: 3, circuit: 1 }, done: 'Built the pulse blaster', blip: true, scene: 'forge',
    brief: 'Build a *pulse blaster* in the *3D printing lab*, B3-102. It takes 3 batteries and 1 circuit: the lab has the filament.',
    card: ['Congrats! You built the pulse blaster.', 'It shoots from a distance. Scroll to switch weapons.\nNow take back Vindhya Canteen.', 'blaster'] },
  // ends not when the place is clear but when you see what clearing it is worth
  { item: 73, clear: true, done: 'Saw the replacements coming', blip: true, scene: 'ambush', safe: 72, brief: 'Clear the bots at *Vindhya Canteen* and *Research Street*.' },
  { item: 72, act: 'Build the transmitter', craft: { circuit: 2 }, done: 'Built the fake signal transmitter', blip: true,
    brief: 'Build a *fake signal transmitter* in the *Electronics Lab*, B3-103, next to the 3D printing lab. It takes 2 circuits.',
    card: ['Congrats! You built a fake signal transmitter.', 'Clear Research Street and the canteen again, then install it at the canteen.', 'jammer'] },
  { item: 73, area: 'street', done: 'Cleared Research Street', blip: true, safe: 72, brief: 'Clear *Research Street* again.' },
  { item: 73, area: 'canteen', done: 'Cleared Vindhya Canteen', blip: true, safe: 72, brief: 'Now clear *Vindhya Canteen*.' },
  { item: 73, act: 'Install the transmitter', done: 'Installed the fake signal transmitter', blip: true, scene: 'jammer', safe: 72,
    brief: 'Install the *fake signal transmitter* at *Vindhya Canteen*.',
    card: ['SAFE ZONE', 'Vindhya Canteen and Research Street are safe now. No bot comes back.'] },
];
// hints come up one at a time, each only once
const HINTS = {
  move: 'Press W A S D to move. Look around with the mouse.',
  sneak: 'Hold Shift to run. Press C to crouch and slip past bots.',
  bat: 'Left click to swing. Press Q to dodge out of the way.',
  bots: 'A bot that spots you tells its squad. Yellow bots hit up close, blue ones shoot.',
  cards: 'Broken bots leave things behind. Walk over them to pick them up.',
  hurt: 'Your health will not come back on its own. Eat at a canteen: walk up and press E.',
  locator: 'Press L to open the locator.',
  inventory: 'Press I to open your inventory.',
};
const COUPON = 'Avail lunch with temporary coupon.\n\nPress I to open your inventory.';
const MEAL = 80; // what a mess meal costs on an ID card
const START_ITEM = 1, BAT = 2, REGISTER = 3, LOCATOR = 4, HUNGRY = 50;
const BAT_STEP = STEPS.findIndex(s => s.item === BAT), LOCATOR_STEP = STEPS.findIndex(s => s.item === LOCATOR);
const CAMERA_STEP = STEPS.findIndex(s => s.act === 'Turn the cameras off'), CRAFT_STEP = STEPS.findIndex(s => s.craft);
const CLEAR_STEP = STEPS.findIndex(s => s.clear), BUILD_STEP = STEPS.findIndex(s => s.act === 'Build the transmitter'), PLANT_STEP = STEPS.findIndex(s => s.act === 'Install the transmitter');
const PARTS_STEP = BUILD_STEP, LULL = 180; // seconds between convoys once you have the transmitter: time to clear the street and the canteen
const PART_NAMES = { battery: ['battery', 'batteries'], circuit: ['circuit', 'circuits'] };
const HUNGER = ['YOUR HEALTH IS LOW', 'You need to eat something to regain health.\n\nFind a place to eat nearby.\n\nVindhya Canteen is heavily guarded. CIE Cafe is easier to clear and reach.'];
const OPENS = 14, DEADLINE = 18; // you land at 2 PM, lunch is on until half past, and the locator has to be yours before dark (the sun sets at a quarter to 6)
const LANDED_HP = 85; // what going through a window leaves you with
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createStory({ scene, player, M, TH, message, showCards, hunted, bench, standing = () => 0, incoming = () => false, chits = [], bins = [] }) {
  const items = new Map((M.places.items || []).map(o => {
    const h = o.h || 0;
    let [x, y] = o.at;
    if (barred(x, y, 0.4, h)) ({ x, y } = nearestFree(x, y, 0.5, h) || { x, y });
    return [o.id, { x, y, h, label: o.label }];
  }));
  // the locator lies in the middle of the office workbench, not pushed off it as something solid would be
  if (bench && items.has(LOCATOR)) Object.assign(items.get(LOCATOR), bench);
  const mess = (M.places.canteens || []).find(c => c.n === 'Bakul Mess');
  if (mess) items.set('mess', { x: mess.x, y: mess.y, h: mess.h || 0 });
  const start = items.get(START_ITEM) || { ...M.places.start, h: 0 };
  const fresh = () => ({ step: 0, x: start.x, y: start.y, h: 0, cards: 0, money: 0, parts: {}, sold: [], seen: [], unread: [], hinted: [], time: OPENS, hp: LANDED_HP, dead: [], coupon: false, stats: { yellow: 0, blue: 0, red: 0, meals: 0, walked: 0 }, knocks: 0, chits: [], searched: [], taken: [], endless: false });
  // a checkpoint is everything you had at that moment, and being knocked out (or reloading) takes you back to it
  const KEPT = ['x', 'y', 'h', 'hp', 'time', 'cards', 'money', 'parts', 'sold', 'coupon', 'stats', 'searched', 'taken'];
  const snapshot = from => JSON.parse(JSON.stringify(Object.fromEntries(KEPT.map(k => [k, from[k]]))));
  let state = fresh(), saved = false;
  function rewind() {
    Object.assign(state, snapshot(state.kept));
    // a first find you were never told about is still to come
    state.seen = state.seen.filter(kind => !state.unread.includes(kind)); state.unread = [];
  }
  try {
    const s = JSON.parse(localStorage.getItem(SAVE));
    if (s && Number.isInteger(s.step)) { state = { ...state, ...s }; saved = true; }
  } catch { /* a broken or blocked save just means a new game */ }
  state.kept ||= snapshot(state);
  for (const s of [state, state.kept]) delete s.parts.spool; // no longer a thing to collect
  if (saved) rewind();
  if (STEPS[state.step]?.skip) state.step++; // saved while the register was still a must
  // saved past the canteen by an earlier version, without ever having had the scene that leads to the transmitter: back there
  if (state.step > CLEAR_STEP && !state.ambushed) state.step = state.kept.step = CLEAR_STEP;
  // every checkpoint reached is kept, to go back to from the pause screen
  const entry = label => ({ label, step: state.step, kept: snapshot(state.kept), seen: [...state.seen], dead: [...state.dead] });
  state.history ||= [entry(saved ? 'Last checkpoint' : 'Landed outside the window')];
  const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(state)); } catch { /* private windows */ } };

  // ---------- things in the world ----------
  const solid = color => new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const box = (w, h, d, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), solid(color)); m.position.set(x, y, z); m.castShadow = true; return m; };
  const PROPS = {
    // the bat is drawn larger than life, in a ring that pulses, so it is not lost on the road
    2: () => {
      const bat = itemModel('bat');
      bat.rotation.x = -Math.PI / 2; bat.scale.setScalar(1.5); bat.position.set(-0.75, 0.13, 0);
      return [bat];
    },
    3: () => [box(1, 0.9, 1, '#6b4a2f', 0, 0.45), register.book],
    // the locator on its charging dock, on the office workbench
    4: () => {
      const device = locatorModel(); device.light(true, 1);
      device.group.rotation.x = -1.15; device.group.position.set(0, 1.0, 0); device.group.scale.setScalar(0.9);
      return [box(0.3, 0.07, 0.22, '#2b3440', 0, 0.89, -0.03), device.group];
    },
  };
  // the 3D printer, on its table in the lab
  PROPS[7] = () => {
    const parts = [box(1.1, 0.07, 0.75, '#6b4a2f', 0, 0.72)];
    for (const x of [-0.48, 0.48]) for (const z of [-0.3, 0.3]) parts.push(box(0.07, 0.69, 0.07, '#2b3440', x, 0.35, z));
    for (const x of [-0.27, 0.27]) for (const z of [-0.22, 0.22]) parts.push(box(0.035, 0.56, 0.035, '#1d232c', x, 1.04, z));
    for (const z of [-0.22, 0.22]) parts.push(box(0.575, 0.035, 0.035, '#1d232c', 0, 1.32, z));
    parts.push(box(0.6, 0.09, 0.5, '#1d232c', 0, 0.8), box(0.42, 0.02, 0.34, '#53e0ff', 0, 0.855));
    return parts;
  };
  // a bench in the Electronics Lab with the makings of a jammer on it
  PROPS[72] = () => {
    const parts = [box(1, 0.06, 0.6, '#6b4a2f', 0, 0.72)];
    for (const x of [-0.44, 0.44]) for (const z of [-0.24, 0.24]) parts.push(box(0.06, 0.69, 0.06, '#2b3440', x, 0.345, z));
    const makings = new THREE.Group(); makings.name = 'makings'; makings.position.y = 0.75;
    const unit = itemModel('jammer'); unit.scale.setScalar(0.7); unit.getObjectByName('mast').rotation.z = Math.PI / 2; unit.position.x = 0.1;
    const coil = itemModel('wire'); coil.position.set(-0.3, 0, 0.1);
    makings.add(unit, coil);
    return [...parts, makings];
  };
  const register = createRegister(M);
  // wire left about the labs, to be found: those in dustbins are had by searching the bin beside them
  const PARTS = { 'Copper wire coil': 'wire' };
  const stock = (M.places.items || []).filter(o => o.kind === 'part').flatMap(o => {
    const binned = o.label.endsWith('(in a dustbin)'), kind = PARTS[o.label.replace(' (in a dustbin)', '')];
    if (!kind) return [];
    const p = items.get(o.id), m = binned ? null : itemModel(kind);
    if (m) { m.position.set(p.x, 0.2, -p.y); m.userData.level = p.h; scene.add(m); }
    return [{ id: o.id, kind, ...p, m }];
  });
  const props = new Map();
  let clock = 0;
  for (const [id, build] of Object.entries(PROPS)) {
    const o = items.get(+id);
    if (!o) continue;
    const group = new THREE.Group(); group.add(...build());
    group.position.set(o.x, 0, -o.y); group.rotation.y = o.turn || 0; group.userData.level = o.h; scene.add(group); props.set(+id, group);
  }
  // a column of light over wherever you are headed
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 2.6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
  scene.add(beacon);
  // and a pulsing ring round the thing to pick up or read, so that it is not missed
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.15, 40), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07;
  const halo = new THREE.Group(); halo.add(ring); scene.add(halo);

  // chits with cheat codes on them: once read, they are yours for good, whatever happens to you
  const papers = chits.map(c => {
    const m = itemModel('chit');
    m.rotation.set(-Math.PI / 2, 0, c.x % 3); m.position.set(c.x, c.lift, -c.y); m.userData.level = c.h; scene.add(m);
    return { ...c, m };
  });
  const chitHere = () => papers.find(c => !state.chits.includes(c.code) && distance(player, c) < 1.8 && Math.abs(player.h - c.h) < 1.5);

  // ---------- hints ----------
  const waiting = [];
  let left = 0;
  function hint(...ids) { for (const id of ids) if (!state.hinted.includes(id) && !waiting.includes(id)) waiting.push(id); }
  function tell(dt) {
    const el = document.getElementById('hint');
    if ((left -= dt) > 0) return;
    if (!el.hidden) { el.hidden = true; left = 1.5; return; } // a breath between one and the next
    const id = waiting.shift();
    if (!id) return;
    state.hinted.push(id); save();
    el.textContent = keyText(HINTS[id]); el.hidden = false; left = 6.5; sound('step');
  }

  const step = () => STEPS[state.step];
  const messOpen = () => !!mess?.hours?.some(h => state.time >= h.from && state.time < h.to);
  // a new instruction is also said at the foot of the screen for a few seconds
  let told = '', telling = 0;
  function subtitle(dt) {
    const el = document.getElementById('subtitle');
    const line = step()?.brief || '';
    if (told !== line) { told = line; write(el, keyText(line)); telling = 8; } // the same words are not said twice
    el.hidden = (telling -= dt) <= 0;
  }
  const goal = () => step() ? items.get(step().item) : null;
  function refresh() {
    const s = step(), at = goal();
    const parts = Object.entries(state.parts).map(([kind, n]) => `${kind[0].toUpperCase()}${kind.slice(1)} ${n}`).join(' · ');
    document.getElementById('purse').textContent = [state.cards ? `${state.cards} ID cards · ₹${state.money}` : '', parts].filter(Boolean).join('\n');
    for (const c of papers) c.m.visible = !state.chits.includes(c.code);
    for (const p of stock) if (p.m) p.m.visible = !state.taken.includes(p.id);
    beacon.visible = !!at && state.step > LOCATOR_STEP; // only the locator points at things
    if (at) { beacon.position.set(at.x, 1.3, -at.y); beacon.userData.level = at.h; delete beacon.userData.top; }
    const bat = props.get(BAT); if (bat) bat.visible = state.step <= BAT_STEP;
    const gadget = props.get(4); if (gadget) gadget.visible = state.step <= LOCATOR_STEP;
    const makings = props.get(72)?.getObjectByName('makings'); if (makings) makings.visible = state.step <= PARTS_STEP;
    // the bat is ringed for as long as it lies there, whether or not you have been to the mess
    const ringed = state.step <= BAT_STEP ? items.get(BAT) : at && s.act && props.has(s.item) ? at : null;
    halo.visible = !!ringed;
    if (ringed) { halo.position.set(ringed.x, 0, -ringed.y); halo.userData.level = ringed.h; delete halo.userData.top; }
  }
  let onScene = null; // plays the cutscene a step calls for
  function advance() {
    const s = step(), at = goal();
    state.step++;
    if (s.scene === 'ambush') state.ambushed = true;
    if (step()?.skip) state.step++;
    // the errand to eat is only for someone who needs it; otherwise straight on to the cameras
    let hungry = state.step === LOCATOR_STEP + 1;
    if (hungry && player.hp >= HUNGRY) { hungry = false; state.step++; }
    // what you come back to if you are knocked out: where you stand, unless that is about to be no place to wake up in
    const safe = s.safe && items.get(s.safe);
    Object.assign(state, safe ? { x: safe.x + 1.2, y: safe.y, h: safe.h, hp: 100 } : { x: player.x, y: player.y, h: player.h, hp: Math.max(1, Math.ceil(player.hp)) });
    state.kept = snapshot(state);
    if (s.done) state.history.push(entry(s.done));
    save(); refresh(); sound('alert');
    const cards = [s.card, hungry && HUNGER].filter(Boolean);
    const tell = () => { if (cards.length) showCards(cards.map(([title, text, award]) => ({ title, text, bare: true, award, ...(award ? { button: 'Continue' } : { auto: true }) }))); }; // a card for an item you got waits for you
    if (s.scene && onScene) onScene(s.scene, tell); else tell(); // what a cutscene shows comes first
    if (s.item === BAT) hint('bat', 'bots');
    if (s.item === LOCATOR) hint('locator');
    return at;
  }
  let last = null; // where you were a moment ago, for how far you have walked
  const near = (p, reach) => distance(player, p) < reach && Math.abs(player.h - p.h) < 1.5;

  // ---------- what bots leave behind: student ID cards and parts ----------
  // how many of each a bot drops, and the few words said the first time you get one (the model is in items.js)
  const LOOT = {
    card: { yellow: 1, blue: 2, red: 3, first: ['Congrats! You collected your first student ID card.', 'Bots carry them, taken from captured students. Break more bots to find more.\nUse them to get food at the automatic canteens and mess.'] },
    scrap: { yellow: 1, blue: 1, red: 3, first: ['Congrats! You collected your first scrap.', 'Every broken bot leaves some behind.\nUse it to build weapons in the 3D printing lab.'] },
    battery: { yellow: 0.5, blue: 1, red: 2, first: ['Congrats! You collected your first battery.', 'The power cell of a bot. Blue and red bots drop the most.\nUse it to power the weapons you build.'] },
    // never dropped by bots: these turn up in dustbins
    wire: { yellow: 0, blue: 0, red: 0, first: ['Rare find! A coil of copper wire.', 'You will need it to build an antenna.'] },
    circuit: { yellow: 0, blue: 0.5, red: 2, first: ['Congrats! You collected your first circuit.', 'Only blue and red bots carry these.\nUse it for the strongest weapons, like the wall breaker.'] },
  };
  const loot = [];
  function drop(bot) {
    state.stats[bot.kind]++;
    const got = Object.entries(LOOT).flatMap(([kind, L]) => { // a half means half the time
      const n = L[bot.kind];
      return Array(Math.floor(n) + (Math.random() < n % 1 ? 1 : 0)).fill(kind);
    });
    got.forEach((kind, i) => {
      const m = itemModel(kind);
      const round = i / got.length * Math.PI * 2, spread = got.length > 1 ? 0.45 : 0;
      const x = bot.x + Math.cos(round) * spread, y = bot.y + Math.sin(round) * spread;
      m.position.set(x, 0.24, -y); m.userData.level = bot.h; scene.add(m);
      loot.push({ kind, m, x, y, h: bot.h, value: 20 + 5 * Math.floor(Math.random() * 9) });
    });
  }
  function gain(kind, said) { state.parts[kind] = (state.parts[kind] || 0) + 1; message(`${said} +1`); firstFind(kind); save(); refresh(); sound('step'); }
  function pickUp(dt) {
    for (const p of stock) {
      if (!p.m || state.taken.includes(p.id)) continue;
      p.m.rotation.y += dt * 2;
      if (near(p, 1.3)) { state.taken.push(p.id); gain(p.kind, 'Copper wire'); }
    }
    for (let i = loot.length - 1; i >= 0; i--) {
      const c = loot[i];
      c.m.rotation.y += dt * 2;
      if (!near(c, 1.3)) continue;
      scene.remove(c.m); loot.splice(i, 1);
      if (c.kind === 'card') { state.cards++; state.money += c.value; message(`Student ID card: ₹${c.value}`); }
      else { state.parts[c.kind] = (state.parts[c.kind] || 0) + 1; message(`${c.kind[0].toUpperCase()}${c.kind.slice(1)} +1`); }
      firstFind(c.kind); save(); refresh(); sound('step');
    }
  }
  function firstFind(kind) { if (!state.seen.includes(kind)) { state.seen.push(kind); state.unread.push(kind); } }

  // ---------- dustbins: each can be gone through once, and now and then something good is in it ----------
  // [what, how often out of 100, what you are told]; the rest of the time it is only rubbish
  const FINDS = [['scrap', 18, 'Scrap'], ['card', 10, 'Student ID card'], ['battery', 8, 'Battery'], ['wire', 5, 'Rare: copper wire'], ['circuit', 3, 'Rare: circuit']];
  const binHere = () => bins.findIndex(b => distance(player, b) < 1.8 && player.h < 1.5);
  function search(i) {
    if (state.searched.includes(i)) return message('You have already been through this one');
    state.searched.push(i);
    const left = stock.find(p => !p.m && !state.taken.includes(p.id) && distance(p, bins[i]) < 5);
    if (left) { state.taken.push(left.id); return gain(left.kind, 'Rare: copper wire'); }
    let roll = Math.random() * 100;
    const found = FINDS.find(([, odds]) => (roll -= odds) < 0);
    if (!found) message('Nothing but wrappers');
    else {
      const [kind, , said] = found;
      if (kind === 'card') { const value = 20 + 5 * Math.floor(Math.random() * 9); state.cards++; state.money += value; message(`${said}: ₹${value}`); }
      else { state.parts[kind] = (state.parts[kind] || 0) + 1; message(`${said} +1`); }
      firstFind(kind);
    }
    save(); refresh(); sound(found ? 'pickup' : 'step');
  }
  // the first of each is worth a word, but not in the middle of a fight: it waits until no bot is after you
  let calm = 0, coming = 0;
  function congratulate(dt) {
    calm = player.hp > 0 && !hunted() ? calm + dt : 0;
    if (!state.unread.length || calm < 1.5) return;
    const news = Object.keys(LOOT).filter(kind => state.unread.includes(kind)).map(kind => {
      const [name, text] = LOOT[kind].first;
      return { title: name, text, button: 'Continue', bare: true, award: kind };
    });
    state.unread = []; save();
    showCards(news);
  }

  /** F at the goal: do what the step asks, if you have what it takes. */
  function act() {
    const need = step().craft;
    if (need) {
      const short = Object.entries(need).map(([kind, n]) => [kind, n - (state.parts[kind] || 0)]).filter(([, n]) => n > 0);
      if (short.length) return message(`Still needed: ${short.map(([kind, n]) => `${n} ${PART_NAMES[kind][n > 1 ? 1 : 0]}`).join(', ')}`);
      for (const [kind, n] of Object.entries(need)) if (!(state.parts[kind] -= n)) delete state.parts[kind];
    }
    advance();
  }

  return {
    start, goal,
    get camerasOff() { return state.step > CAMERA_STEP; },
    get blaster() { return state.step > CRAFT_STEP; },
    get jammerSpot() { return items.get(STEPS[PLANT_STEP].item); },
    /** Where the transmitter is, once it is installed. */
    get jamming() { return state.step > PLANT_STEP ? items.get(STEPS[PLANT_STEP].item) : null; },
    /** How long the bots take to be replaced just now; 0 for the usual. */
    get lull() { return state.step > BUILD_STEP && state.step <= PLANT_STEP ? LULL : 0; },
    set onScene(fn) { onScene = fn; },
    /** Where the 3D printer is, and what the blaster takes against what you carry. */
    get lab() { return items.get(STEPS[CRAFT_STEP].item); },
    get recipe() { return Object.entries(STEPS[CRAFT_STEP].craft).map(([kind, need]) => ({ name: PART_NAMES[kind][1].replace(/^./, c => c.toUpperCase()), need, have: state.parts[kind] || 0 })); },
    get you() { return player; },
    /** At the desk with the cameras still to be turned off: F does that, not watching them. */
    get wantsDesk() { return state.step === CAMERA_STEP && near(goal(), 2.4); },
    drop(bot) {
      // indoors it stays broken, through knock-outs and reloads; only a new game brings it back
      if (bot.indoor && !state.dead.includes(bot.id)) { state.dead.push(bot.id); save(); }
      drop(bot); hint('cards');
    },
    cleared: id => state.dead.includes(id),
    /** Where the radar may point: nowhere for things you are meant to find yourself. */
    blip: () => step() && (step().blip || state.step > LOCATOR_STEP) ? goal() : null,
    /** The first hints, once you are on your feet. */
    begin: () => hint('move', 'sneak'),
    get saved() { return saved; },
    get checkpoint() { return { x: state.x, y: state.y, h: state.h, hp: state.hp }; },
    get armed() { return state.step > BAT_STEP; },
    get locator() { return state.step > LOCATOR_STEP; },
    refresh,
    /** The game brief: every instruction you have been given, the latest first. */
    get brief() { return state.history.map(c => STEPS[c.step]?.skip ? STEPS[c.step + 1].brief : STEPS[c.step]?.brief || 'Stage 2 complete.').filter((line, i, all) => line !== all[i - 1]).reverse(); },
    /** What you are carrying, for the inventory page. Nothing you have not got is listed, so nothing is given away. */
    get holdings() {
      const part = (kind, name, find, use) => state.parts[kind] && { kind, name, count: state.parts[kind], find, use };
      return [
        !state.coupon && { kind: 'coupon', name: 'Temporary mess coupon', find: 'Given to freshers. There is only one.', use: 'Use it at the Bakul Mess kiosk during meal hours.', usable: true },
        state.step > BAT_STEP && { kind: 'bat', name: 'Cricket bat', find: 'Lying about outdoors.', use: 'Left click to swing at bots.' },
        state.step > BUILD_STEP && state.step <= PLANT_STEP && { kind: 'jammer', name: 'Signal transmitter', find: 'Built in the Electronics Lab.', use: 'Install it at Vindhya Canteen.' },
        state.step > CRAFT_STEP && { kind: 'blaster', name: 'Pulse blaster', find: 'Built in the 3D printing lab.', use: 'Left click to shoot. Scroll to switch weapons.' },
        state.step > LOCATOR_STEP && { kind: 'locator', name: 'Locator', find: 'At Blue Locus Robotics, in CIE.', use: 'Press L to see bots and key places.', usable: true },
        state.cards && { kind: 'card', name: 'Student ID cards', count: state.cards, note: `₹${state.money} to spend`, find: 'Break bots. They drop them.', use: 'Pay for food at a kiosk: press E.', usable: true },
        part('wire', 'Copper wire', 'Rare. Search dustbins.', 'For building an antenna. Not open yet.'),
        part('scrap', 'Scrap', 'Break any bot.', 'For the heavier weapons, later on.'),
        part('battery', 'Battery', 'Break bots. Blue and red ones drop the most.', 'The pulse blaster takes 3.'),
        part('circuit', 'Circuit', 'Break blue and red bots.', 'The pulse blaster takes 1.'),
        state.chits.length && { kind: 'chit', name: 'Cheat chits', count: state.chits.length, find: 'Left about in unlikely places.', use: 'Type a code while playing or on the pause screen.', table: [['Code', 'What it does'], ...state.chits.filter(id => CODES[id]).map(id => [CODES[id][0], CODES[id][2].split('.')[0]])] },
        { kind: 'brochure', name: 'Blue Locus brochure', find: 'Handed out by the startup in CIE.', use: 'Blue Locus Robotics: room C5-202, Second floor, CIE, Vindhya block.' },
        { kind: 'phone', name: 'Phone', find: 'Yours.', use: 'No network. It holds Karthik’s voice message.' },
      ].filter(Boolean);
    },
    restart() { try { localStorage.removeItem(SAVE); } catch { /* nothing to clear */ } location.reload(); },
    knocked() { state.knocks++; },
    /** How the day has gone so far, as [what, how much]. */
    get stats() {
      const { yellow, blue, red, meals, walked } = state.stats, dusk = Math.max(0, Math.round((DEADLINE - state.time) * 60));
      return [
        ['Health', `${Math.ceil(player.hp)} / 100`],
        ['Daylight left', `${Math.floor(dusk / 60)} h ${dusk % 60} min`],
        ['Bots destroyed', `${yellow + blue + red}`],
        ['Yellow · blue · red', `${yellow} · ${blue} · ${red}`],
        ['Student ID cards', `${state.cards}`], ['Money', `₹${state.money}`], ['Meals eaten', `${meals}`],
        ['Scrap', `${state.parts.scrap || 0}`], ['Batteries', `${state.parts.battery || 0}`], ['Circuits', `${state.parts.circuit || 0}`],
        ['Distance walked', walked < 1000 ? `${Math.round(walked)} m` : `${(walked / 1000).toFixed(1)} km`],
        ['Knocked out', `${state.knocks}`],
      ];
    },
    /** The checkpoints reached, oldest first. */
    get checkpoints() { return state.history.map(c => ({ label: c.label, time: c.kept.time, hp: c.kept.hp })); },
    /** Make checkpoint `i` the last one again; restore() then takes you there. Later ones are forgotten. */
    load(i) {
      const c = state.history[i];
      Object.assign(state, { step: c.step, kept: snapshot(c.kept), seen: [...c.seen], dead: [...c.dead], unread: [] });
      state.history.length = i + 1;
    },
    /** At the mess kiosk: nothing is served until you pick what to scan from your inventory. */
    kiosk() {
      if (!messOpen()) return false;
      if (!state.cards && !state.coupon) showCards([{ title: 'No ID card', text: keyText(COUPON), button: 'Continue', bare: true }]);
      else message(keyText(state.cards || !state.coupon ? 'Press I to choose your ID card or coupon' : 'You have no ID card'));
      return true;
    },
    /** Why a meal cannot be had on the coupon or a card just now, or '' if it can. */
    cannotDine(kind) {
      if (!messOpen()) return 'The mess is closed';
      if (kind === 'coupon') return state.coupon ? 'The coupon is used up' : '';
      return state.money < MEAL ? `A meal costs ₹${MEAL}` : '';
    },
    /** The meal is eaten: you are the better for it. The coupon is good once; ID cards as often as there is money on them. */
    dine(kind) {
      if (kind === 'coupon') state.coupon = true; else state.money -= MEAL;
      player.hp = Math.min(100, player.hp + 60); state.stats.meals++;
      message(`Lunch: health ${Math.ceil(player.hp)}`);
      if (step()?.item === 'mess' || step()?.eat) advance(); else { save(); refresh(); }
    },
    get messOpen() { return messOpen(); },
    /** Have you anything to scan for a meal that you could use one now? */
    get canAvail() { return messOpen() && (!state.coupon || state.money >= MEAL); },
    /** Whether you have found out yet that bots carry ID cards: nothing says so before. */
    get knowsCards() { return state.seen.includes('card'); },
    /** F pressed: use whatever is in reach. */
    get atBin() { return binHere() >= 0; },
    interact() {
      const c = chitHere();
      if (c) {
        state.chits.push(c.code); save(); refresh(); sound('pickup');
        return showCards([{ title: 'You found a chit!', text: `Scrawled on it: ${CODES[c.code][0]}\n\n${CODES[c.code][2]}.\nType the word while playing.`, button: 'Continue', bare: true, award: 'chit' }]);
      }
      // the bat can be had before you ever get to the mess
      if (state.step < BAT_STEP && near(items.get(BAT), 2.4)) { state.step = BAT_STEP; return advance(); }
      if (state.step === BAT_STEP && near(items.get(BAT), 2.4)) return advance();
      // the office can be found by searching, without ever having stopped at the reception desk
      if (state.step > BAT_STEP && state.step < LOCATOR_STEP && near(items.get(LOCATOR), 2.4)) { state.step = LOCATOR_STEP; return advance(); }
      const at = items.get(REGISTER);
      if (!(at && near(at, 2.4))) { if (step()?.act && goal() && near(goal(), 2.4)) act(); else if (binHere() >= 0) search(binHere()); return; }
      // the register can be read at any time; on the mission to read it, it counts once you have closed it
      register.open({ x: at.x, y: TH(at.x, -at.y) + floorAt(at.x, at.y, at.h), z: -at.y }, player);
      document.body.classList.add('watching');
    },
    prompt: () => register.reading ? '' : chitHere() ? 'Press F to read the chit' : state.step <= BAT_STEP && near(items.get(BAT), 2.4) ? 'Press F to pick up the cricket bat' : state.step > BAT_STEP && state.step < LOCATOR_STEP && near(items.get(LOCATOR), 2.4) ? 'Press F to take the locator' : items.get(REGISTER) && near(items.get(REGISTER), 2.4) ? 'Press F to read the register'
      : step()?.act && goal() && near(goal(), 2.4) ? `Press F to ${step().act.toLowerCase()}` : binHere() >= 0 && !state.searched.includes(binHere()) ? 'Press F to search the dustbin' : '',
    get reading() { return register.reading; },
    get playing() { return register.playing; },
    skipScene: () => register.skip(),
    closeBook() { if (!register.close()) return; document.body.classList.remove('watching'); },
    /** While the book is open the camera looks down at it, and you are out of the way. */
    film(dt, camera, you) { if (register.film(dt, camera)) you.visible = false; },
    get money() { return state.money; },
    /** What a one-time counter has already handed over. */
    sold: key => state.sold.includes(key),
    /** You have eaten: from a one-time counter `key` says what. That finishes the meal mission. */
    ate(key) {
      if (key) state.sold.push(key);
      state.stats.meals++;
      if (step()?.eat) advance(); else save();
    },
    /** The hour on the campus clock, as it was last saved. */
    get time() { return state.time; },
    /** The time has been cheated with: from now on, dark does not end the game. */
    endless() { state.endless = true; document.getElementById('clock').classList.remove('short'); save(); },
    /** Keep the time, warn as dusk comes near, and say true once it has run out before you have the locator. */
    tick(hour) {
      const was = state.time;
      state.time = hour;
      if (Math.floor(hour * 60) !== Math.floor(was * 60)) save(); // once a minute of campus time
      if (state.endless || !step() || state.step > LOCATOR_STEP) return false;
      const lunch = state.step === 0;
      for (const [at, text] of [[14 + 20 / 60, lunch ? 'The mess closes at 2:30' : 'Ten minutes of lunch left'], [14.5, lunch && 'The mess has closed. Any canteen will do.'], [17, 'The sun is going down. One hour left.'], [17.5, 'Half an hour of light left'], [17 + 50 / 60, 'Ten minutes left']])
        if (text && was < at && hour >= at) { message(text); sound('alert'); }
      document.getElementById('clock').classList.toggle('short', hour >= DEADLINE - 0.5);
      return hour >= DEADLINE;
    },
    /** Knocked out: back to the last checkpoint, and whatever was left lying about is gone. */
    restore() {
      rewind();
      for (const c of loot.splice(0)) scene.remove(c.m);
      document.getElementById('clock').classList.remove('short');
      save(); refresh();
    },
    /** Out of time: the story again from 2 PM, with nothing, as it began. */
    retry() {
      const { step, x, y, h, hp, time, cards, money, parts, sold, coupon, stats, knocks, searched, taken } = fresh();
      Object.assign(state, { step, x, y, h, hp, time, cards, money, parts, sold, coupon, stats, knocks, searched, taken, unread: [], seen: [], dead: [] });
      state.kept = snapshot(state);
      state.history = [entry('Landed outside the window')];
      for (const c of loot.splice(0)) scene.remove(c.m);
      document.getElementById('clock').classList.remove('short');
      save(); refresh();
    },
    /** The plan of the floor the office is on, for the register to show. */
    floorPlan: data => register.setFloor(data),
    spend(price) { if (state.money < price) return false; state.money -= price; save(); refresh(); return true; },
    update(dt) {
      clock += dt;
      const stride = last ? distance(player, last) : 0; // a jump across the campus is not walking
      if (stride < 1) state.stats.walked += stride;
      last = { x: player.x, y: player.y };
      const beat = Math.sin(clock * 3); ring.scale.setScalar(1 + beat * 0.1); ring.material.opacity = 0.65 + beat * 0.25;
      if (player.hp > 0 && player.hp < 45) hint('hurt');
      tell(dt);
      subtitle(dt);
      if (step() && !step().act && goal() && near(goal(), step().reach)) advance();
      pickUp(dt);
      congratulate(dt);
      // cleared once you are there and nothing is left standing. The first time, it is the replacements that end it
      const s = step();
      if (!s?.clear) coming = 0;
      if (s?.clear || s?.area) {
        const at = goal(), there = s.area === 'street' || Math.hypot(at.x - player.x, at.y - player.y) < 60;
        // replacements on their way are enough, with you still about the place: you hear them well before you see them
        if (s.clear) coming = player.hp > 0 && incoming() && Math.hypot(at.x - player.x, at.y - player.y) < 130 ? coming + dt : 0;
        if (player.hp > 0 && (s.clear ? coming > 4 || (there && !standing('both')) : there && !standing(s.area))) advance();
      }
    },
    /** Put the on-screen marker over the goal, pinned to the edge of the screen when it is out of view. */
    marker(el, camera) {
      const at = state.step > LOCATOR_STEP ? goal() : null;
      if (!at) return el.hidden = true;
      el.hidden = false;
      const v = new THREE.Vector3(at.x, TH(at.x, -at.y) + floorAt(at.x, at.y, at.h) + 2.2, -at.y).applyMatrix4(camera.matrixWorldInverse);
      const behind = v.z > 0;
      v.applyMatrix4(camera.projectionMatrix);
      let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
      if (behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.85) {
        const k = Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.85) || 1;
        x /= k; y /= k; if (behind && !x && !y) y = -0.85;
      }
      el.style.left = `${(x + 1) / 2 * innerWidth}px`; el.style.top = `${(1 - y) / 2 * innerHeight}px`;
      const above = at.h - player.h;
      el.textContent = `◆ ${Math.round(distance(player, at))} m${above > 1.8 ? ' ↑' : above < -1.8 ? ' ↓' : ''}`;
    },
  };
}
