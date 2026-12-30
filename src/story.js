// The story: prologue, missions, the things to pick up, student ID cards, and saving.
// Where everything is comes from map.js (places.items), so it can be moved in bots.html.
import * as THREE from 'three';
import { floorAt } from './world.js';
import { nearestFree, barred } from './nav.js';
import { sound } from './audio.js';
import { createRegister } from './register.js';
import { locatorModel } from './locator.js';

const SAVE = 'rescue.story.v1';
// each step: go to item `item`; with `act`, press F there, otherwise just arrive within `reach` metres.
// `blip` steps show on the radar from the start: the rest you have to find, until the locator marks them.
const STEPS = [
  { mission: 1, item: 2, act: 'Pick up the cricket bat' },
  { mission: 1, item: 3, reach: 9, blip: true },
  { mission: 1, item: 3, act: 'Read the register', blip: true,
    card: ['BLUE LOCUS ROBOTICS', 'Second floor, right here in CIE.'] },
  { mission: 1, item: 4, act: 'Take the locator', blip: true,
    card: ['The Locator', 'Built by Blue Locus Robotics. Every bot, live, and the places that matter.\n\nPress L to take it out. It shows the CCTV room: B2-101.', true] },
  // you have run all day on nothing: finished by eating, wherever you do it
  { mission: 2, item: 70, eat: true },
  { mission: 3, item: 5, reach: 4,
    card: ['END OF STAGE 1', 'You are at the CCTV room. Press F at the desk to watch the cameras. The rest comes in the next stage.'] },
];
const MISSIONS = { 1: 'Find Blue Locus Robotics in CIE', 2: 'Get something to eat', 3: 'Turn off the cameras' };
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
const START_ITEM = 1, REGISTER = 3, LOCATOR_STEP = 3, HUNGRY = 30;
const HUNGER = ['YOUR HEALTH IS LOW', 'You need to eat something to regain health.\n\nFind a place to eat nearby with the ID cards you found.\n\nVindhya Canteen is heavily guarded. CIE Cafe is easier to clear and reach.'];
const OPENS = 14, DEADLINE = 16; // the story starts at 2 PM, and the first mission has to be done by 4
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createStory({ scene, player, M, TH, message, showCards, hunted }) {
  const items = new Map((M.places.items || []).map(o => {
    const h = o.h || 0;
    let [x, y] = o.at;
    if (barred(x, y, 0.4, h)) ({ x, y } = nearestFree(x, y, 0.5, h) || { x, y });
    return [o.id, { x, y, h, label: o.label }];
  }));
  const start = items.get(START_ITEM) || { ...M.places.start, h: 0 };
  const fresh = () => ({ step: 0, x: start.x, y: start.y, h: 0, cards: 0, money: 0, parts: {}, sold: [], seen: [], unread: [], hinted: [], time: OPENS, hp: 100 });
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
  const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(state)); } catch { /* private windows */ } };

  // ---------- things in the world ----------
  const solid = color => new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const box = (w, h, d, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), solid(color)); m.position.set(x, y, z); m.castShadow = true; return m; };
  const PROPS = {
    // the bat is drawn larger than life, glowing a little, in a ring that pulses, so it is not lost on the road
    2: () => {
      const blade = box(1.05, 0.11, 0.22, '#e8c27e', 0.2, 0.13), grip = box(0.52, 0.09, 0.09, '#c0261c', -0.58, 0.13);
      for (const m of [blade, grip]) { m.material.emissive.copy(m.material.color); m.material.emissiveIntensity = 0.3; }
      return [blade, grip];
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
    el.textContent = HINTS[id]; el.hidden = false; left = 6.5; sound('step');
  }

  const step = () => STEPS[state.step];
  const goal = () => step() ? items.get(step().item) : null;
  function refresh() {
    const s = step(), at = goal();
    document.getElementById('goal').innerHTML = s ? `<small>MISSION ${s.mission}${s.mission === 1 ? ' · BEFORE 4 PM' : ''}</small>${MISSIONS[s.mission]}` : '<small>STAGE 1 COMPLETE</small>More missions are on the way.';
    const parts = Object.entries(state.parts).map(([kind, n]) => `${kind[0].toUpperCase()}${kind.slice(1)} ${n}`).join(' · ');
    document.getElementById('purse').textContent = [state.cards ? `${state.cards} ID cards · ₹${state.money}` : '', parts].filter(Boolean).join('\n');
    beacon.visible = !!at && state.step > LOCATOR_STEP; // only the locator points at things
    if (at) { beacon.position.set(at.x, 1.3, -at.y); beacon.userData.level = at.h; delete beacon.userData.floor; }
    const bat = props.get(2); if (bat) bat.visible = state.step === 0;
    const gadget = props.get(4); if (gadget) gadget.visible = state.step <= LOCATOR_STEP;
    halo.visible = !!(at && s.act && props.has(s.item));
    if (halo.visible) { halo.position.set(at.x, 0, -at.y); halo.userData.level = at.h; delete halo.userData.floor; }
  }
  function advance() {
    const s = step(), at = goal();
    state.step++;
    const hungry = state.step === LOCATOR_STEP + 1;
    if (hungry) player.hp = Math.min(player.hp, HUNGRY);
    // what you come back to if you are knocked out
    Object.assign(state, { x: player.x, y: player.y, h: player.h, hp: Math.max(1, Math.ceil(player.hp)) });
    state.kept = snapshot(state);
    save(); refresh(); sound('alert');
    const cards = [s.card, hungry && HUNGER].filter(Boolean);
    if (cards.length) showCards(cards.map(([title, text, award]) => ({ title, text, button: 'Continue', bare: true, award })));
    else if (step().mission !== s.mission) message(`Mission ${step().mission}: ${MISSIONS[step().mission]}`);
    if (state.step === 1) hint('bat', 'cie', 'bots');
    if (state.step === LOCATOR_STEP + 1) hint('locator');
    return at;
  }
  const near = (p, reach) => distance(player, p) < reach && Math.abs(player.h - p.h) < 1.5;

  // ---------- what bots leave behind: student ID cards and parts ----------
  const lit = color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.5 });
  const shape = (geometry, color) => { const m = new THREE.Mesh(geometry, lit(color)); m.castShadow = true; return m; };
  // how many of each a bot drops, the model, and what you are told the first time you get one
  const LOOT = {
    card: { yellow: 1, blue: 2, red: 3,
      model: () => [box(0.3, 0.03, 0.2, '#f4f7fb'), box(0.3, 0.035, 0.05, '#2f7bff', 0, 0, -0.06)],
      first: ['ID card', 'The bots carry the ID cards of the students they captured.\n\nCampus canteens run on these cards. Each has some money left on it, which you can spend on food.'] },
    scrap: { yellow: 1, blue: 1, red: 3,
      model: () => [shape(new THREE.TetrahedronGeometry(0.17), '#c3ccd6')],
      first: ['scrap', 'Bent metal from a broken bot.\n\nKeep it. Scrap is the body of the weapons you can make in the 3D printing lab.'] },
    battery: { yellow: 0.5, blue: 1, red: 2,
      model: () => [shape(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 10), '#57e06b')],
      first: ['battery', 'A bot’s power cell, still charged.\n\nThe weapons you make will need batteries to work.'] },
    circuit: { yellow: 0, blue: 0.5, red: 2,
      model: () => [shape(new THREE.BoxGeometry(0.28, 0.05, 0.28), '#4cc9ff')],
      first: ['circuit', 'A board from inside a bot’s head, and the rarest part.\n\nThe stronger weapons need circuits, including the one that can break a wall.'] },
  };
  const loot = [];
  function drop(bot) {
    const got = Object.entries(LOOT).flatMap(([kind, L]) => { // a half means half the time
      const n = L[bot.kind];
      return Array(Math.floor(n) + (Math.random() < n % 1 ? 1 : 0)).fill(kind);
    });
    got.forEach((kind, i) => {
      const m = new THREE.Group(); m.add(...LOOT[kind].model());
      const round = i / got.length * Math.PI * 2, spread = got.length > 1 ? 0.45 : 0;
      const x = bot.x + Math.cos(round) * spread, y = bot.y + Math.sin(round) * spread;
      m.position.set(x, 0.16, -y); m.userData.level = bot.h; scene.add(m);
      loot.push({ kind, m, x, y, h: bot.h, value: 10 + 5 * Math.floor(Math.random() * 9) });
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
      return { title: `Congrats! You collected your first ${name}`, text, button: 'Continue', bare: true };
    });
    state.unread = []; save();
    showCards(news);
  }

  return {
    start, goal,
    drop(bot) { drop(bot); hint('cards'); },
    /** Where the radar may point: nowhere for things you are meant to find yourself. */
    blip: () => step() && (step().blip || state.step > LOCATOR_STEP) ? goal() : null,
    /** The first hints, once you are on your feet. */
    begin: () => hint('move', 'sneak', 'weapon'),
    get saved() { return saved; },
    get checkpoint() { return { x: state.x, y: state.y, h: state.h, hp: state.hp }; },
    get armed() { return state.step > 0; },
    get locator() { return state.step > LOCATOR_STEP; },
    refresh,
    /** The card shown once the prologue has played. */
    intro: { title: 'MISSION 1', text: 'Find Blue Locus Robotics in CIE before 4 PM.', button: 'Start', bare: true },
    restart() { try { localStorage.removeItem(SAVE); } catch { /* nothing to clear */ } location.reload(); },
    /** F pressed: use whatever is in reach. */
    interact() {
      const at = items.get(REGISTER);
      if (!(at && near(at, 2.4))) { if (step()?.act && goal() && near(goal(), 2.4)) advance(); return; }
      // the register can be read at any time; on the mission to read it, it counts once you have closed it
      register.open({ x: at.x, y: TH(at.x, -at.y) + floorAt(at.x, at.y, at.h), z: -at.y }, player);
      document.body.classList.add('watching');
    },
    prompt: () => register.reading ? '' : items.get(REGISTER) && near(items.get(REGISTER), 2.4) ? 'F · Read the register'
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
    /** Keep the time, warn as 4 PM comes near, and say true once the first mission has run out of it. */
    tick(hour) {
      const was = state.time;
      state.time = hour;
      if (Math.floor(hour * 60) !== Math.floor(was * 60)) save(); // once a minute of campus time
      if (step()?.mission !== 1) return false;
      for (const [at, text] of [[15, 'One hour left'], [15.5, 'Half an hour left'], [15 + 50 / 60, 'Ten minutes left']])
        if (was < at && hour >= at) { message(text); sound('alert'); }
      document.getElementById('clock').classList.toggle('short', hour >= 15.5);
      return hour >= DEADLINE;
    },
    /** Knocked out: back to the last checkpoint, and whatever was left lying about is gone. */
    restore() {
      rewind();
      for (const c of loot.splice(0)) scene.remove(c.m);
      document.getElementById('clock').classList.remove('short');
      save(); refresh();
    },
    /** Out of time: the first mission again from 2 PM, with nothing, as it began. */
    retry() {
      const { step, x, y, h, hp, time, cards, money, parts, sold } = fresh();
      Object.assign(state, { step, x, y, h, hp, time, cards, money, parts, sold, unread: [], seen: [] });
      state.kept = snapshot(state);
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
