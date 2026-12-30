// The story: prologue, missions, the things to pick up, student ID cards, and saving.
// Where everything is comes from map.js (places.items), so it can be moved in bots.html.
import * as THREE from 'three';
import { floorAt } from './world.js';
import { nearestFree, barred } from './nav.js';
import { sound } from './audio.js';
import { createRegister } from './register.js';
import { locatorModel } from './locator.js';
import { itemModel } from './items.js';

import { keyText } from './keys.js';
const SAVE = 'rescue.story.v2'; // 2: the story now opens at the mess
// each step: go to item `item`; with `act`, press F there, otherwise just arrive within `reach` metres.
// `blip` steps show on the radar from the start: the rest you have to find, until the locator marks them.
const STEPS = [
  // you land hurt and hungry: the mess first, where it turns out that you need a card
  { mission: 1, item: 'mess', blip: true, done: 'Found out the mess needs an ID card', todo: 'Get lunch at Bakul Mess', how: 'The counter is inside the mess, this side of the building. Walk up to it and press E.' }, // at the counter: see needsCard()
  { mission: 1, item: 2, blip: true, act: 'Pick up the cricket bat', done: 'Picked up the cricket bat', todo: 'Pick up the cricket bat', how: 'It lies by a tree behind the mess. Press F to pick it up.',
    card: ['Congrats! You found a weapon.', 'A cricket bat. Use it to fight off the bots.\nLeft click to swing. Press Q to dodge.', 'bat'] },
  // break a squad for its cards, enough for one meal, then back to eat it
  { mission: 1, money: 80, done: 'Collected enough ID cards', todo: 'Get ₹80 on ID cards', how: 'Break bots with the bat and walk over the cards they drop. A small squad is close by.', say: 'That is enough for a meal. Back to the mess.' },
  { mission: 1, item: 'mess', eat: true, done: 'Had lunch at Bakul Mess', todo: 'Go back and have lunch', how: 'Press E at the mess counter. Lunch ends at 2:30 PM; after that, use any canteen.', blip: true },
  { mission: 2, item: 3, reach: 9, done: 'Reached Blue Locus Robotics', todo: 'Find Blue Locus Robotics in CIE', how: 'The startup whose brochure you have. CIE is in the Vindhya block. Get there before 3 PM.', blip: true },
  { mission: 2, item: 3, act: 'Read the register', done: 'Read the register', todo: 'Read the register', how: 'It shows where the office is. Press F.', blip: true,
    card: ['BLUE LOCUS ROBOTICS', 'Second floor, right here in CIE.'] },
  { mission: 2, item: 4, act: 'Take the locator', done: 'Got the Locator', todo: 'Take the Locator', how: 'It is in the Blue Locus office. Press F. You have until 3 PM.', blip: true,
    card: ['Congrats! You got the Locator.', 'Built by Blue Locus Robotics.\nPress L to see every bot and key place. Next, the CCTV room: B2-101.', 'locator'] },
  // you have run all day on nothing: finished by eating, wherever you do it
  { mission: 3, item: 70, eat: true, done: 'Ate and recovered', todo: 'Get something to eat', how: 'Your health is low. Any open canteen will do; CIE Cafe is the safest.' },
  { mission: 4, item: 5, reach: 4, done: 'Reached the CCTV room', todo: 'Go to the CCTV room', how: 'Room B2-101. Press L and the Locator shows the way.',
    card: ['END OF STAGE 1', 'You are at the CCTV room. Press F at the desk to watch the cameras. The rest comes in the next stage.'] },
];
const MISSIONS = { 1: 'Get lunch at Bakul Mess', 2: 'Find Blue Locus Robotics in CIE', 3: 'Get something to eat', 4: 'Turn off the cameras' };
// hints come up one at a time, each only once
const HINTS = {
  move: 'Move with W A S D. Look around with the mouse.',
  sneak: 'Hold Shift to run. Press C to crouch and slip past bots.',
  weapon: 'You won’t last long empty-handed. Look around for something to swing.',
  bat: 'Left click to swing. Press Q to dodge out of the way.',
  cie: 'CIE is in the Vindhya block, on the far side of the campus. You will have to find your own way.',
  bots: 'A bot that spots you tells its squad. Yellow bots hit up close, blue ones shoot.',
  cards: 'Broken bots leave things behind. Walk over them to pick them up.',
  hurt: 'Your health will not come back on its own. Eat at a canteen: walk up and press E. ID cards pay.',
  locator: 'Press L to open the locator.',
};
const NO_CARD = ['No ID card', 'The mess serves only on ID cards, and you never got yours.\nThe bots carry them. A cricket bat is lying by a tree behind the mess.'];
const START_ITEM = 1, BAT = 2, REGISTER = 3, LOCATOR = 4, HUNGRY = 50;
const BAT_STEP = STEPS.findIndex(s => s.item === BAT), LOCATOR_STEP = STEPS.findIndex(s => s.item === LOCATOR);
const HUNGER = ['YOUR HEALTH IS LOW', 'You need to eat something to regain health.\n\nFind a place to eat nearby with the ID cards you found.\n\nVindhya Canteen is heavily guarded. CIE Cafe is easier to clear and reach.'];
const OPENS = 13, DEADLINE = 15; // you land at 1 PM, and the locator has to be yours by 3
const LANDED_HP = 85; // what going through a window leaves you with
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createStory({ scene, player, M, TH, message, showCards, hunted }) {
  const items = new Map((M.places.items || []).map(o => {
    const h = o.h || 0;
    let [x, y] = o.at;
    if (barred(x, y, 0.4, h)) ({ x, y } = nearestFree(x, y, 0.5, h) || { x, y });
    return [o.id, { x, y, h, label: o.label }];
  }));
  const mess = (M.places.canteens || []).find(c => c.n === 'Bakul Mess');
  if (mess) items.set('mess', { x: mess.x, y: mess.y, h: mess.h || 0 });
  const start = items.get(START_ITEM) || { ...M.places.start, h: 0 };
  const fresh = () => ({ step: 0, x: start.x, y: start.y, h: 0, cards: 0, money: 0, parts: {}, sold: [], seen: [], unread: [], hinted: [], time: OPENS, hp: LANDED_HP, dead: [] });
  // a checkpoint is everything you had at that moment, and being knocked out (or reloading) takes you back to it
  const KEPT = ['x', 'y', 'h', 'hp', 'time', 'cards', 'money', 'parts', 'sold'];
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
  if (saved) rewind();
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
  const register = createRegister(M);
  const props = new Map();
  let clock = 0;
  for (const [id, build] of Object.entries(PROPS)) {
    const o = items.get(+id);
    if (!o) continue;
    const group = new THREE.Group(); group.add(...build());
    group.position.set(o.x, 0, -o.y); group.userData.level = o.h; scene.add(group); props.set(+id, group);
  }
  // a column of light over wherever you are headed
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 2.6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
  scene.add(beacon);
  // and a pulsing ring round the thing to pick up or read, so that it is not missed
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.15, 40), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07;
  const halo = new THREE.Group(); halo.add(ring); scene.add(halo);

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
  const goal = () => step() ? items.get(step().item) : null;
  function refresh() {
    const s = step(), at = goal();
    document.getElementById('goal').innerHTML = s ? `<small>MISSION ${s.mission}${state.step <= LOCATOR_STEP ? ' · BEFORE 3 PM' : ''}</small>${MISSIONS[s.mission]}${s.money ? ` · ID cards ₹${state.money} of ₹${s.money}` : ''}` : '<small>STAGE 1 COMPLETE</small>More missions are on the way.';
    const parts = Object.entries(state.parts).map(([kind, n]) => `${kind[0].toUpperCase()}${kind.slice(1)} ${n}`).join(' · ');
    document.getElementById('purse').textContent = [state.cards ? `${state.cards} ID cards · ₹${state.money}` : '', parts].filter(Boolean).join('\n');
    beacon.visible = !!at && state.step > LOCATOR_STEP; // only the locator points at things
    if (at) { beacon.position.set(at.x, 1.3, -at.y); beacon.userData.level = at.h; delete beacon.userData.floor; }
    const bat = props.get(BAT); if (bat) bat.visible = state.step <= BAT_STEP;
    const gadget = props.get(4); if (gadget) gadget.visible = state.step <= LOCATOR_STEP;
    halo.visible = !!(at && s.act && props.has(s.item));
    if (halo.visible) { halo.position.set(at.x, 0, -at.y); halo.userData.level = at.h; delete halo.userData.floor; }
  }
  function advance() {
    const s = step(), at = goal();
    state.step++;
    // the errand to eat is only for someone who needs it; otherwise straight on to the cameras
    let hungry = state.step === LOCATOR_STEP + 1;
    if (hungry && player.hp >= HUNGRY) { hungry = false; state.step++; }
    // what you come back to if you are knocked out
    Object.assign(state, { x: player.x, y: player.y, h: player.h, hp: Math.max(1, Math.ceil(player.hp)) });
    state.kept = snapshot(state);
    if (s.done) state.history.push(entry(s.done));
    save(); refresh(); sound('alert');
    const cards = [s.card, hungry && HUNGER].filter(Boolean);
    if (s.say) message(s.say);
    if (cards.length) showCards(cards.map(([title, text, award]) => ({ title, text, button: 'Continue', bare: true, award })));
    else if (step().mission !== s.mission) message(`Mission ${step().mission}: ${MISSIONS[step().mission]}`);
    if (s.item === BAT) hint('bat', 'bots');
    if (s.eat && s.mission === 1) hint('cie');
    if (s.item === LOCATOR) hint('locator');
    return at;
  }
  const near = (p, reach) => distance(player, p) < reach && Math.abs(player.h - p.h) < 1.5;

  // ---------- what bots leave behind: student ID cards and parts ----------
  // how many of each a bot drops, and the few words said the first time you get one (the model is in items.js)
  const LOOT = {
    card: { yellow: 1, blue: 2, red: 3, first: ['Congrats! You collected your first student ID card.', 'Bots carry them, taken from captured students. Break more bots to find more.\nUse them to get food at the automatic canteens and mess.'] },
    scrap: { yellow: 1, blue: 1, red: 3, first: ['Congrats! You collected your first scrap.', 'Every broken bot leaves some behind.\nUse it to build weapons in the 3D printing lab.'] },
    battery: { yellow: 0.5, blue: 1, red: 2, first: ['Congrats! You collected your first battery.', 'The power cell of a bot. Blue and red bots drop the most.\nUse it to power the weapons you build.'] },
    circuit: { yellow: 0, blue: 0.5, red: 2, first: ['Congrats! You collected your first circuit.', 'Only blue and red bots carry these.\nUse it for the strongest weapons, like the wall breaker.'] },
  };
  const loot = [];
  function drop(bot) {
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
  function pickUp(dt) {
    for (let i = loot.length - 1; i >= 0; i--) {
      const c = loot[i];
      c.m.rotation.y += dt * 2;
      if (!near(c, 1.3)) continue;
      scene.remove(c.m); loot.splice(i, 1);
      if (c.kind === 'card') { state.cards++; state.money += c.value; message(`Student ID card: ₹${c.value}`); }
      else { state.parts[c.kind] = (state.parts[c.kind] || 0) + 1; message(`${c.kind[0].toUpperCase()}${c.kind.slice(1)} +1`); }
      if (!state.seen.includes(c.kind)) { state.seen.push(c.kind); state.unread.push(c.kind); }
      save(); refresh(); sound('step');
    }
  }
  // the first of each is worth a word, but not in the middle of a fight: it waits until no bot is after you
  let calm = 0;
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

  return {
    start, goal,
    drop(bot) {
      // indoors it stays broken, through knock-outs and reloads; only a new game brings it back
      if (bot.indoor && !state.dead.includes(bot.id)) { state.dead.push(bot.id); save(); }
      drop(bot); hint('cards');
    },
    cleared: id => state.dead.includes(id),
    /** Where the radar may point: nowhere for things you are meant to find yourself. */
    blip: () => step() && (step().blip || state.step > LOCATOR_STEP) ? goal() : null,
    /** The first hints, once you are on your feet. */
    begin: () => hint('move', 'sneak', 'weapon'),
    get saved() { return saved; },
    get checkpoint() { return { x: state.x, y: state.y, h: state.h, hp: state.hp }; },
    get armed() { return state.step > BAT_STEP; },
    get locator() { return state.step > LOCATOR_STEP; },
    refresh,
    /** The game brief: what to do now, what is behind you, and the rules you have met so far. It grows as you go. */
    get brief() {
      const s = step();
      return {
        now: s ? s.todo : 'Stage 1 complete',
        how: s ? s.how : 'More missions are on the way.',
        done: state.history.slice(1).map(c => c.label),
        rules: [
          'Health does not come back on its own. Eat to get it back.',
          state.step > BAT_STEP && 'A bot that sees you calls its squad. Press C to crouch and slip past.',
          state.step > BAT_STEP && 'If you are knocked out, you return to your last checkpoint.',
          state.step > LOCATOR_STEP && 'Broken indoor bots stay broken. Road squads are rebuilt at the factory near OBH.',
        ].filter(Boolean),
      };
    },
    /** The card shown once the prologue has played. */
    intro: { title: 'MISSION 1', text: 'Get lunch at Bakul Mess.', button: 'Start', bare: true },
    restart() { try { localStorage.removeItem(SAVE); } catch { /* nothing to clear */ } location.reload(); },
    /** The checkpoints reached, oldest first. */
    get checkpoints() { return state.history.map(c => ({ label: c.label, time: c.kept.time, hp: c.kept.hp })); },
    /** Make checkpoint `i` the last one again; restore() then takes you there. Later ones are forgotten. */
    load(i) {
      const c = state.history[i];
      Object.assign(state, { step: c.step, kept: snapshot(c.kept), seen: [...c.seen], dead: [...c.dead], unread: [] });
      state.history.length = i + 1;
    },
    /** At the mess counter with no card to show: say so, instead of opening the menu. */
    needsCard() {
      if (state.cards || (step()?.item !== 'mess' && !step()?.money && state.step !== BAT_STEP)) return false;
      if (step().eat) return false;
      if (step().item === 'mess') advance();
      const [title, text] = NO_CARD;
      showCards([{ title, text, button: 'Continue', bare: true }]);
      return true;
    },
    /** F pressed: use whatever is in reach. */
    interact() {
      // the bat can be had before you ever get to the mess
      if (state.step < BAT_STEP && near(items.get(BAT), 2.4)) { state.step = BAT_STEP; return advance(); }
      if (state.step === BAT_STEP && near(items.get(BAT), 2.4)) return advance();
      const at = items.get(REGISTER);
      if (!(at && near(at, 2.4))) { if (step()?.act && goal() && near(goal(), 2.4)) advance(); return; }
      // the register can be read at any time; on the mission to read it, it counts once you have closed it
      register.open({ x: at.x, y: TH(at.x, -at.y) + floorAt(at.x, at.y, at.h), z: -at.y }, player);
      document.body.classList.add('watching');
    },
    prompt: () => register.reading ? '' : state.step <= BAT_STEP && near(items.get(BAT), 2.4) ? 'F · Pick up the cricket bat' : items.get(REGISTER) && near(items.get(REGISTER), 2.4) ? 'F · Read the register'
      : step()?.act && goal() && near(goal(), 2.4) ? `F · ${step().act}` : '',
    get reading() { return register.reading; },
    closeBook() { if (!register.close()) return; document.body.classList.remove('watching'); if (step()?.item === REGISTER && step().act) advance(); },
    /** While the book is open the camera looks down at it, and you are out of the way. */
    film(dt, camera, you) { if (register.film(dt, camera)) you.visible = false; },
    get money() { return state.money; },
    /** What a one-time counter has already handed over. */
    sold: key => state.sold.includes(key),
    /** You have eaten: from a one-time counter `key` says what. That finishes the meal mission. */
    ate(key) {
      if (key) state.sold.push(key);
      if (step()?.eat) advance(); else save();
    },
    /** The hour on the campus clock, as it was last saved. */
    get time() { return state.time; },
    /** Keep the time, warn as 3 PM comes near, and say true once it has run out before you have the locator. */
    tick(hour) {
      const was = state.time;
      state.time = hour;
      if (Math.floor(hour * 60) !== Math.floor(was * 60)) save(); // once a minute of campus time
      if (!step() || state.step > LOCATOR_STEP) return false;
      const lunch = step().mission === 1;
      for (const [at, text] of [[14, lunch ? 'The mess closes at 2:30' : 'One hour left'], [14.5, lunch ? 'The mess has closed. Any canteen will do.' : 'Half an hour left'], [14 + 50 / 60, 'Ten minutes left']])
        if (was < at && hour >= at) { message(text); sound('alert'); }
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
    /** Out of time: the story again from 1 PM, with nothing, as it began. */
    retry() {
      const { step, x, y, h, hp, time, cards, money, parts, sold } = fresh();
      Object.assign(state, { step, x, y, h, hp, time, cards, money, parts, sold, unread: [], seen: [], dead: [] });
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
      const beat = Math.sin(clock * 3); ring.scale.setScalar(1 + beat * 0.1); ring.material.opacity = 0.65 + beat * 0.25;
      if (player.hp > 0 && player.hp < 45) hint('hurt');
      tell(dt);
      if (step() && !step().act && goal() && near(goal(), step().reach)) advance();
      pickUp(dt);
      if (step()?.money && state.money >= step().money) advance();
      congratulate(dt);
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
