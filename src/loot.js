// Crates and bins to search, parts dropped by bots, the inventory and the workbench.
import * as THREE from 'three';
import { addSolid } from './world.js';
import { nearestFree } from './nav.js';
import { WEAPONS } from './combat.js';
import { sound } from './audio.js';

export const ITEMS = {
  scrap: { label: 'Scrap', color: '#b8c2cc' },
  battery: { label: 'Battery', color: '#57e06b' },
  circuit: { label: 'Circuit', color: '#4cc9ff' },
  food: { label: 'Snack', color: '#ff9f43' },
};
const RECIPES = [
  { id: 'blaster', name: 'Pulse blaster', note: 'Ranged weapon (key 2)', cost: { scrap: 6, circuit: 2, battery: 1 }, once: true },
  { id: 'scatter', name: 'Scatter gun', note: 'Six-shot spread, strong up close (key 3)', cost: { scrap: 10, circuit: 3, battery: 2 }, once: true },
  { id: 'emp', name: 'EMP grenade', note: 'Stuns every bot near your pointer (key G)', cost: { battery: 2, circuit: 1 } },
  { id: 'baton', name: 'Charged baton', note: 'Baton hits 60% harder', cost: { scrap: 8, battery: 2 }, once: true },
  { id: 'magazine', name: 'Big magazines', note: 'Blaster 18 shots, scatter gun 8', cost: { scrap: 7, circuit: 2 }, once: true },
  { id: 'vest', name: 'Armour vest', note: 'Take 35% less damage', cost: { scrap: 12, circuit: 1 }, once: true },
];
const REFILL = 90; // seconds before a searched crate or bin has something again

const costText = cost => Object.entries(cost).map(([k, n]) => `${n} ${ITEMS[k].label.toLowerCase()}`).join(', ');
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const roll = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

export function createLoot(scene, player, combat, shelter, say) {
  const bag = { scrap: 0, battery: 0, circuit: 0, food: 0, emp: 0 };
  const made = new Set();
  const lambert = color => new THREE.MeshLambertMaterial({ color });
  const part = (parent, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // ---------- the workbench, beside the shelter ----------
  const bench = nearestFree(shelter.x - 7.5, shelter.y - 1, 1.4);
  {
    const g = new THREE.Group(); g.position.set(bench.x, 0, -bench.y);
    part(g, B(2, 0.16, 0.9), lambert('#a06a3c'), 0, 0.92, 0);
    for (const x of [-0.85, 0.85]) part(g, B(0.14, 0.86, 0.75), lambert('#4a4f55'), x, 0.43, 0);
    part(g, B(2, 0.7, 0.1), lambert('#56616b'), 0, 1.35, -0.4);
    part(g, B(0.4, 0.22, 0.3), lambert('#d94f30'), -0.5, 1.11, 0);
    part(g, B(0.09, 0.09, 0.55), lambert('#c9d1d8'), 0.3, 1.05, 0.05);
    part(g, B(0.3, 0.14, 0.14), lambert('#c9d1d8'), 0.3, 1.07, -0.22);
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#b5541f'; x.fillRect(0, 0, 256, 64);
    x.font = 'bold 36px system-ui'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Workbench', 128, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); sign.scale.set(2.6, 0.65, 1); sign.position.y = 2.4; g.add(sign);
    scene.add(g); addSolid(bench.x, bench.y, 1.1);
  }

  // ---------- crates and bins ----------
  const containers = [];
  function container(kind, x, y) {
    const at = nearestFree(x, y, 0.9), g = new THREE.Group();
    g.position.set(at.x, 0, -at.y); g.rotation.y = Math.random() * 6.28;
    let lid;
    if (kind === 'crate') {
      part(g, B(0.9, 0.7, 0.9), lambert('#b98a4e'), 0, 0.35, 0);
      for (const k of [-0.42, 0.42]) part(g, B(0.1, 0.72, 0.94), lambert('#7a5530'), k, 0.36, 0);
      lid = part(g, B(0.96, 0.1, 0.96), lambert('#8d6338'), 0, 0.75, 0);
    } else {
      part(g, new THREE.CylinderGeometry(0.38, 0.32, 0.9, 12), lambert('#2f7d55'), 0, 0.45, 0);
      lid = part(g, new THREE.CylinderGeometry(0.42, 0.42, 0.1, 12), lambert('#1f5a3c'), 0, 0.95, 0);
    }
    const glint = part(g, new THREE.OctahedronGeometry(0.14), new THREE.MeshBasicMaterial({ color: '#ffe25a' }), 0, 1.45, 0);
    scene.add(g); addSolid(at.x, at.y, 0.55);
    containers.push({ kind, ...at, g, lid, glint, lidY: lid.position.y, wait: 0, fresh: true });
  }
  // two by the shelter so the first weapon is within reach, then around the camps and along the way
  container('crate', shelter.x + 8, shelter.y + 2);
  container('crate', shelter.x - 6, shelter.y - 9);
  for (const camp of combat.camps) for (const [kind, dx, dy] of [['crate', 8, 5], ['bin', -9, -4], ['crate', -3, 11]]) container(kind, camp.x + dx, camp.y + dy);
  for (const [kind, x, y] of [['bin', 25, 20], ['crate', -35, 35], ['bin', -20, 100], ['crate', 30, 75], ['bin', -90, 45], ['crate', -75, 110],
    ['bin', -100, 150], ['crate', -35, 180], ['bin', 75, 10], ['crate', -160, 45]]) container(kind, x, y);

  function search(c) {
    const got = !c.fresh ? { scrap: roll(1, 2), [Math.random() < 0.5 ? 'battery' : 'food']: 1 }
      : c.kind === 'crate' ? { scrap: roll(3, 4), circuit: 1, battery: 1 }
      : { scrap: roll(1, 2), battery: 1, food: 1 };
    c.fresh = false; c.wait = REFILL;
    give(got);
  }
  function give(got) {
    const text = [];
    for (const [k, n] of Object.entries(got)) if (n) { bag[k] += n; text.push(`+${n} ${ITEMS[k].label.toLowerCase()}`); }
    say(text.join('  ')); sound('pickup');
    render();
  }

  // ---------- parts dropped by destroyed bots ----------
  const drops = [];
  const dropGeo = { scrap: new THREE.TetrahedronGeometry(0.22), battery: new THREE.CylinderGeometry(0.1, 0.1, 0.34, 8), circuit: B(0.3, 0.06, 0.3), food: new THREE.SphereGeometry(0.17, 10, 8) };
  function drop(bot) {
    const got = bot.kind === 'brute' ? ['scrap', 'scrap', 'scrap', 'battery', 'circuit']
      : bot.kind === 'shooter' ? ['scrap', 'circuit', Math.random() < 0.5 ? 'battery' : 'scrap']
      : ['scrap', 'scrap', Math.random() < 0.35 ? 'food' : 'battery'];
    for (const item of got) {
      const m = part(scene, dropGeo[item], new THREE.MeshLambertMaterial({ color: ITEMS[item].color, emissive: ITEMS[item].color, emissiveIntensity: 0.35 }), 0, 0, 0);
      const a = Math.random() * 6.28, r = 0.3 + Math.random() * 0.7;
      drops.push({ item, m, x: bot.x + Math.cos(a) * r, y: bot.y + Math.sin(a) * r, age: 0 });
    }
  }

  // ---------- crafting ----------
  const nearBench = () => distance(player, bench) < 3;
  const affordable = r => Object.entries(r.cost).every(([k, n]) => bag[k] >= n);
  function craft(id) {
    const r = RECIPES.find(r => r.id === id);
    if (!nearBench() || !affordable(r) || (r.once && made.has(id))) return false;
    for (const [k, n] of Object.entries(r.cost)) bag[k] -= n;
    if (r.once) made.add(id);
    if (id === 'emp') bag.emp++; else apply(id);
    sound('clear'); say(`Crafted: ${r.name}`); render();
    return true;
  }
  function apply(id) {
    if (id === 'blaster' || id === 'scatter') combat.unlock(id);
    if (id === 'baton') WEAPONS.baton.damage = Math.round(WEAPONS.baton.damage * 1.6);
    if (id === 'magazine') { WEAPONS.blaster.mag = 18; WEAPONS.scatter.mag = 8; combat.refill(); }
    if (id === 'vest') player.armour = 0.35;
  }
  function restore(saved, recipes) {
    Object.assign(bag, saved);
    for (const id of recipes) { made.add(id); apply(id); }
    render();
  }
  function eat() {
    if (!bag.food) return say('No snacks left');
    if (player.hp >= 100) return say('Already at full health');
    bag.food--; player.hp = Math.min(100, player.hp + 35); sound('pickup'); render();
  }
  function throwEmp(at) {
    if (!bag.emp) return say('No EMP grenades. Craft one at the workbench.');
    bag.emp--; combat.emp(at); render();
  }

  // the inventory panel; recipes can only be made while standing at the bench
  function render() {
    const at = nearBench();
    document.getElementById('bag-title').textContent = at ? 'Workbench' : 'Inventory';
    document.getElementById('bag-items').textContent =
      `${Object.entries(ITEMS).map(([k, v]) => `${v.label}: ${bag[k]}`).join('   ')}   EMP grenades: ${bag.emp}`;
    document.getElementById('bag-hint').textContent = at ? '' : 'Go to the workbench beside the pet shelter to craft.';
    document.getElementById('recipes').replaceChildren(...RECIPES.map(r => {
      const b = document.createElement('button'), done = r.once && made.has(r.id);
      b.disabled = done || !at || !affordable(r);
      b.innerHTML = `<b>${r.name}${done ? ' ✓' : ''}</b><span>${r.note}</span><em>${done ? 'Made' : costText(r.cost)}</em>`;
      b.onclick = () => craft(r.id);
      return b;
    }));
  }

  function actionable() {
    if (nearBench()) return { text: 'F: use the workbench', bench: true };
    const c = containers.find(c => c.wait <= 0 && distance(player, c) < 1.9);
    return c ? { text: `F: search the ${c.kind}`, container: c } : null;
  }

  function update(dt) {
    for (const c of containers) {
      if (c.wait > 0) c.wait -= dt;
      c.glint.visible = c.wait <= 0; c.glint.rotation.y += dt * 3;
      c.lid.position.y = c.wait > 0 ? c.lidY + 0.22 : c.lidY;
      c.lid.rotation.z = c.wait > 0 ? 0.4 : 0;
    }
    const got = {};
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i], near = distance(d, player);
      d.age += dt;
      if (near < 3 && d.age > 0.5) { // drawn toward you
        d.x += (player.x - d.x) * Math.min(1, dt * 8); d.y += (player.y - d.y) * Math.min(1, dt * 8);
      }
      d.m.position.set(d.x, 0.45 + Math.sin(d.age * 4) * 0.08, -d.y); d.m.rotation.y += dt * 2;
      if (near < 0.8 && d.age > 0.5) { got[d.item] = (got[d.item] || 0) + 1; scene.remove(d.m); drops.splice(i, 1); }
    }
    if (Object.keys(got).length) give(got);
  }

  render();
  return { bag, made, bench, containers, drops, update, drop, search, craft, eat, throwEmp, actionable, render, restore };
}
