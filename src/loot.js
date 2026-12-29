// Dustbins, lab searches, canteens, parts dropped by bots, the inventory and the workbench.
// Nothing here is marked on the map (except canteens and the workbench): you have to find it.
import * as THREE from 'three';
import { addSolid, label, campus, floorAt, outside } from './world.js';
import { nearestFree, findPath } from './nav.js';
import { WEAPONS } from './combat.js';
import { inRings } from '../vendor/iiith3d/geo.js';
import { sound } from './audio.js';

export const ITEMS = {
  scrap: { label: 'Scrap', icon: '🔩', color: '#b8c2cc' },
  battery: { label: 'Battery', icon: '🔋', color: '#57e06b' },
  circuit: { label: 'Circuit', icon: '💾', color: '#4cc9ff' },
  snack: { label: 'Snack', icon: '🥟', color: '#ff9f43' },
  meal: { label: 'Meal', icon: '🍛', color: '#ffd166' },
  emp: { label: 'EMP', icon: '💥', color: '#7fd8ff' },
};
const RECIPES = [
  { id: 'blaster', name: 'Pulse blaster', note: 'Ranged weapon (key 2), with 24 shots', cost: { scrap: 10, circuit: 3, battery: 2 }, once: true },
  { id: 'cells', name: 'Power cells', note: '18 blaster shots', cost: { scrap: 3, battery: 1 }, needs: 'blaster' },
  { id: 'scatter', name: 'Scatter gun', note: 'Spread shot (key 3), with 10 shells', cost: { scrap: 16, circuit: 5, battery: 3 }, once: true },
  { id: 'shells', name: 'Shells', note: '8 scatter gun shells', cost: { scrap: 5, battery: 1 }, needs: 'scatter' },
  { id: 'emp', name: 'EMP grenade', note: 'Stuns bots in front of you (G)', cost: { battery: 2, circuit: 2 } },
  { id: 'vest', name: 'Armour', note: 'Fills your armour bar', cost: { scrap: 8, circuit: 1 } },
  { id: 'baton', name: 'Charged baton', note: 'Baton hits 60% harder', cost: { scrap: 12, battery: 3 }, once: true },
  { id: 'magazine', name: 'Big magazines', note: 'Blaster 18, scatter gun 8 per load', cost: { scrap: 10, circuit: 3 }, once: true },
];
const PLACES = window.MAP.places;
const NOTES = { drink: 'Drink now: +10 health, full stamina', snack: 'Carry it: +30 health', meal: 'Carry it: +80 health' };
const BIN_REFILL = 240, LAB_REFILL = 200, LAB_TIME = 5;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const roll = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const chance = p => Math.random() < p;

export function createLoot(scene, player, combat, shelter, stats, say) {
  const bag = { scrap: 0, battery: 0, circuit: 0, snack: 1, meal: 0, emp: 0 };
  const made = new Set();
  const wallet = { money: 60 };
  const lambert = color => new THREE.MeshLambertMaterial({ color });
  const part = (parent, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const spot = (x, y) => { const g = new THREE.Group(); g.position.set(x, 0, -y); scene.add(g); return g; };

  // ---------- the workbench, beside the shelter ----------
  const bench = nearestFree(PLACES.bench.x, PLACES.bench.y, 1.4);
  {
    const g = spot(bench.x, bench.y);
    part(g, B(2, 0.16, 0.9), lambert('#a06a3c'), 0, 0.92, 0);
    for (const x of [-0.85, 0.85]) part(g, B(0.14, 0.86, 0.75), lambert('#4a4f55'), x, 0.43, 0);
    part(g, B(2, 0.7, 0.1), lambert('#56616b'), 0, 1.35, -0.4);
    part(g, B(0.4, 0.22, 0.3), lambert('#d94f30'), -0.5, 1.11, 0);
    part(g, B(0.09, 0.09, 0.55), lambert('#c9d1d8'), 0.3, 1.05, 0.05);
    const sign = label('Workbench', '#b5541f', 90); sign.position.y = 2.4; g.add(sign);
    addSolid(bench.x, bench.y, 1.1);
  }

  // ---------- canteen counters and lab rooms, where the campus really has them ----------
  const canteens = PLACES.canteens.map(({ n: name, x, y, menu, hours }) => {
    return { name, menu, hours, ...nearestFree(x, y, 0.5) };
  });
  for (const c of canteens) { const sign = label(c.name, '#8c2f23dd', 110); const g = spot(c.x, c.y); sign.position.y = 2.7; g.add(sign); }
  const loot = {}; // main.js adds the clock
  /** What a canteen is selling at this hour; none when it is shut. */
  function selling(c) {
    if (!c.hours) return c.menu || [];
    const hour = (loot.clock?.time ?? 0.4) * 24;
    return c.hours.find(h => hour >= h.from && hour < h.to)?.menu || [];
  }
  const labs = PLACES.labs.map(({ n: name, x, y }) => ({ name, ...nearestFree(x, y, 0.45), wait: 0 }));

  // ---------- the campus's own waste bins ----------
  const bins = campus.bins.filter(at => !outside(at.x, at.y, 0.3)).map(at => ({ ...at, wait: 0 }));

  // ---------- rooms on the ground floor of the academic blocks: forgotten bags, and bots on guard ----------
  const rooms = [];
  for (const id of ['himalaya']) { // the only block that is open
    const F = campus.fl[id];
    const doors = F.entry.filter(e => !e[3] && e.length > 5).map(e => { const [x, y] = campus.wp(id, e[0] + e[4] * 2, e[1] + e[5] * 2); return { x, y }; });
    const all = F.floors[0].rooms.map(r => { const [x, y] = campus.wp(id, r[2], r[3]); return { x, y }; });
    let kept = 0;
    for (let k = 0; k < all.length && kept < 20; k++) {
      const at = nearestFree(...Object.values(all[(k * 7) % all.length]), 0.45);
      // the clear spot must still be indoors
      const t = campus.w.xf[id], dx = at.x - t.o[0], dy = at.y - t.o[1], uv = [dx * t.r[0] + dy * t.r[1], dx * t.d[0] + dy * t.d[1]];
      if (!F.floors[0].shape.some(s => inRings(...uv, s))) continue;
      if (rooms.some(o => distance(o, at) < 9) || !doors.length) continue;
      // only rooms that can be walked into from one of the block's doors
      const door = doors.reduce((a, b) => distance(b, at) < distance(a, at) ? b : a);
      const path = findPath(door, at, 9000), end = path[path.length - 1];
      if (end && distance(end, at) < 1.8) { rooms.push(at); kept++; }
    }
  }
  const bagMat = lambert('#8a5a2b'), strapMat = lambert('#2f3a45');
  const bags = rooms.map(at => {
    const g = spot(at.x, at.y);
    part(g, B(0.42, 0.46, 0.26), bagMat, 0, 0.23, 0);
    part(g, B(0.3, 0.18, 0.08), strapMat, 0, 0.2, 0.17);
    return { ...at, g, wait: 0 };
  });
  rooms.forEach((at, k) => { if (k % 2 === 0) combat.addPost(at, k % 4 === 0 ? ['scout', 'shooter'] : ['scout', 'scout']); });

  function give(got) {
    const text = [];
    for (const [k, n] of Object.entries(got)) {
      if (!n) continue;
      if (k === 'money') { wallet.money += n; stats.earned += n; text.push(`+₹${n}`); }
      else if (k === 'cells' || k === 'shells') {
        const w = k === 'cells' ? 'blaster' : 'scatter';
        combat.gun.reserve[w] = (combat.gun.reserve[w] || 0) + n; text.push(`+${n} ${k}`);
      } else { bag[k] += n; text.push(`+${n} ${ITEMS[k].label.toLowerCase()}`); }
    }
    if (text.length) { say(text.join('   ')); sound('pickup'); }
    render();
  }

  function searchBag(bag) {
    bag.wait = LAB_REFILL; stats.bags = (stats.bags || 0) + 1;
    if (chance(0.3)) { say('The bag is empty'); sound('empty'); return; }
    give({ scrap: roll(1, 3), battery: chance(0.35) ? 1 : 0, circuit: chance(0.3) ? 1 : 0, money: chance(0.3) ? 5 * roll(1, 8) : 0,
      cells: combat.gun.owned.has('blaster') && chance(0.25) ? roll(3, 8) : 0 });
  }

  function searchBin(bin) {
    bin.wait = BIN_REFILL; stats.bins++;
    if (chance(0.45)) { say('Nothing but wrappers'); sound('empty'); return; }
    give({ scrap: roll(1, 3), battery: chance(0.16) ? 1 : 0, circuit: chance(0.08) ? 1 : 0,
      money: chance(0.2) ? 5 * roll(1, 6) : 0, cells: combat.gun.owned.has('blaster') && chance(0.1) ? roll(3, 8) : 0 });
  }

  // searching a lab takes a few seconds, and sometimes sets off an alarm
  let search = null;
  function startLab(lab) {
    search = { lab, t: 0 };
    say(`Searching ${lab.name}…`); sound('reload');
    if (chance(0.4)) { combat.ambush(nearestFree(lab.x + 12, lab.y - 12, 1), ['scout', 'scout', 'shooter']); say('An alarm! Bots are coming.'); }
  }
  function finishLab(lab) {
    lab.wait = LAB_REFILL; stats.labs++;
    if (chance(0.2)) { say('The lab has been cleaned out'); return; }
    give({ scrap: roll(1, 4), circuit: roll(1, 2), battery: roll(0, 2), money: chance(0.25) ? 10 * roll(1, 5) : 0,
      shells: combat.gun.owned.has('scatter') && chance(0.25) ? roll(2, 5) : 0 });
  }

  // ---------- what destroyed bots leave behind ----------
  const drops = [];
  const dropGeo = { scrap: new THREE.TetrahedronGeometry(0.22), battery: new THREE.CylinderGeometry(0.1, 0.1, 0.34, 8), circuit: B(0.3, 0.06, 0.3), money: B(0.34, 0.04, 0.2), cells: B(0.14, 0.14, 0.34) };
  const dropColor = { scrap: ITEMS.scrap.color, battery: ITEMS.battery.color, circuit: ITEMS.circuit.color, money: '#7ddc6f', cells: '#59f2ff' };
  function drop(bot) {
    const got = { money: { scout: 8, shooter: 15, brute: 35, boss: 500 }[bot.kind] };
    if (bot.kind === 'brute') Object.assign(got, { scrap: roll(2, 3), battery: chance(0.4) ? 1 : 0, circuit: chance(0.4) ? 1 : 0 });
    else {
      if (chance(0.5)) got.scrap = 1;
      if (chance(0.14)) got.battery = 1;
      if (bot.kind === 'shooter' && chance(0.3)) got.circuit = 1;
      if (bot.kind === 'shooter' && combat.gun.owned.has('blaster') && chance(0.45)) got.cells = roll(3, 6);
    }
    for (const [item, amount] of Object.entries(got)) {
      if (!amount) continue;
      const m = part(scene, dropGeo[item], new THREE.MeshLambertMaterial({ color: dropColor[item], emissive: dropColor[item], emissiveIntensity: 0.25 }), 0, 0, 0);
      const a = Math.random() * 6.28, r = 0.3 + Math.random() * 0.7;
      drops.push({ item, amount, m, x: bot.x + Math.cos(a) * r, y: bot.y + Math.sin(a) * r, age: 0 });
    }
  }

  // ---------- crafting, buying and using ----------
  const nearBench = () => distance(player, bench) < 3;
  const nearCanteen = () => canteens.find(c => distance(player, c) < 2.6);
  const affordable = r => Object.entries(r.cost).every(([k, n]) => bag[k] >= n);
  const allowed = r => !(r.once && made.has(r.id)) && (!r.needs || made.has(r.needs)) && !(r.id === 'vest' && player.armour >= 100);
  function apply(id) {
    if (id === 'blaster' || id === 'scatter') combat.unlock(id);
    if (id === 'baton') WEAPONS.baton.damage = Math.round(WEAPONS.baton.damage * 1.6);
    if (id === 'magazine') { WEAPONS.blaster.mag = 18; WEAPONS.scatter.mag = 8; }
  }
  function craft(id) {
    const r = RECIPES.find(r => r.id === id);
    if (!nearBench() || !affordable(r) || !allowed(r)) return false;
    for (const [k, n] of Object.entries(r.cost)) bag[k] -= n;
    if (r.once) made.add(id);
    if (id === 'emp') bag.emp++;
    else if (id === 'vest') player.armour = 100;
    else if (id === 'cells') combat.gun.reserve.blaster += 18;
    else if (id === 'shells') combat.gun.reserve.scatter += 8;
    else apply(id);
    if (id === 'blaster') combat.gun.reserve.blaster += 12;
    if (id === 'scatter') combat.gun.reserve.scatter += 5;
    sound('clear'); say(`Crafted: ${r.name}`); render();
    return true;
  }
  function buy(item) {
    if (!nearCanteen() || wallet.money < item.price) return false;
    wallet.money -= item.price; stats.spent += item.price;
    if (item.kind === 'drink') { player.hp = Math.min(100, player.hp + 10); player.stamina = 1; }
    else bag[item.kind]++;
    sound('pickup'); say(`Bought: ${item.name}`); render();
    return true;
  }
  function eat() {
    if (player.hp >= 100) return say('Already at full health');
    // the biryani is saved for when you really need it
    const food = bag.meal && (100 - player.hp > 50 || !bag.snack) ? 'meal' : bag.snack ? 'snack' : null;
    if (!food) return say('No food. Buy some at a canteen.');
    bag[food]--; player.hp = Math.min(100, player.hp + (food === 'meal' ? 80 : 30)); sound('pickup'); render();
  }
  function throwEmp(at) {
    if (!bag.emp) return say('No EMP grenades. Craft one at the workbench.');
    bag.emp--; combat.emp(at); render();
  }

  // the workbench and canteen lists shown in the menu screen
  function render() {
    const bench = nearBench(), canteen = nearCanteen();
    const button = (title, note, price, enabled, action) => {
      const b = document.createElement('button');
      b.disabled = !enabled;
      b.innerHTML = `<b>${title}</b><span>${note}</span><em>${price}</em>`;
      b.onclick = action;
      return b;
    };
    document.getElementById('shop-title').textContent = canteen ? canteen.name : 'Workbench';
    document.getElementById('shop-hint').textContent = canteen || bench ? '' : 'Stand at the workbench beside the shelter to craft. Canteens sell food.';
    document.getElementById('recipes').replaceChildren(...(canteen
      ? selling(canteen).map(m => button(m.name, NOTES[m.kind], `₹${m.price}`, wallet.money >= m.price, () => buy(m)))
      : RECIPES.map(r => button(r.name + (r.once && made.has(r.id) ? ' ✓' : ''), r.note,
        r.once && made.has(r.id) ? 'Made' : Object.entries(r.cost).map(([k, n]) => `${n} ${ITEMS[k].label.toLowerCase()}`).join(', '),
        bench && allowed(r) && affordable(r), () => craft(r.id)))));
  }

  function actionable() {
    if (search) return { text: `Searching… ${Math.floor(search.t / LAB_TIME * 100)}%  (stay at the door)` };
    if (nearBench()) return { text: 'F: use the workbench', menu: true };
    const canteen = nearCanteen();
    if (canteen) return selling(canteen).length ? { text: `F: order at ${canteen.name}`, menu: true } : { text: `${canteen.name} is closed now` };
    const lab = labs.find(l => distance(player, l) < 2.2);
    if (lab) return lab.wait > 0 ? { text: 'You have searched this lab recently' } : { text: `F: search ${lab.name}`, run: () => startLab(lab) };
    const found = bags.find(b => b.wait <= 0 && player.h < 2 && distance(player, b) < 1.6);
    if (found) return { text: 'F: search the bag', run: () => searchBag(found) };
    const bin = bins.find(b => b.wait <= 0 && distance(player, b) < 1.8);
    return bin ? { text: 'F: search the dustbin', run: () => searchBin(bin) } : null;
  }

  let dogTimer = 40;
  function update(dt, hasDog) {
    for (const b of bins) if (b.wait > 0) b.wait -= dt;
    for (const b of bags) { if (b.wait > 0) b.wait -= dt; b.g.visible = b.wait <= 0; }
    for (const l of labs) if (l.wait > 0) l.wait -= dt;
    if (search) {
      if (distance(player, search.lab) > 3) { search = null; say('You walked away from the search'); }
      else if ((search.t += dt) >= LAB_TIME) { const { lab } = search; search = null; finishLab(lab); }
    }
    if (hasDog && (dogTimer -= dt) <= 0) { dogTimer = 60; give({ money: 5 * roll(1, 4) }); }
    const got = {};
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i], near = distance(d, player);
      d.age += dt;
      if (near < 2 && d.age > 0.5) { d.x += (player.x - d.x) * Math.min(1, dt * 8); d.y += (player.y - d.y) * Math.min(1, dt * 8); }
      d.m.position.set(d.x, 0.35, -d.y); d.m.rotation.y += dt * 2;
      if ((near < 0.8 && d.age > 0.5) || d.age > 45) {
        if (near < 0.8) got[d.item] = (got[d.item] || 0) + d.amount;
        scene.remove(d.m); drops.splice(i, 1);
      }
    }
    if (Object.keys(got).length) give(got);
  }

  /** Being knocked out costs you half your money and parts. */
  function penalty() {
    wallet.money = Math.floor(wallet.money / 2);
    for (const k of ['scrap', 'battery', 'circuit']) bag[k] = Math.floor(bag[k] / 2);
  }
  function restore(saved, recipes, money) {
    Object.assign(bag, saved); wallet.money = money;
    for (const id of recipes) { made.add(id); apply(id); }
  }

  return Object.assign(loot, { bag, made, wallet, bench, canteens, labs, bins, bags, drops, update, drop, searchBin, craft, buy, eat, throwEmp, actionable, render, penalty, restore });
}
