import * as THREE from 'three';
import { BOUNDS, blocked, buildWorld, hidden } from './world.js';
import { makeActor } from './character.js';
import { createCombat, WEAPONS } from './combat.js';
import { createRescue } from './rescue.js';
import { createLoot, ITEMS } from './loot.js';
import { createMissions } from './missions.js';
import { createDayNight } from './daynight.js';
import { loadSave, writeSave, newGame, snapshot, restore } from './save.js';
import { sound, unlockAudio, toggleMute } from './audio.js';

const $ = id => document.getElementById(id);
const M = window.MAP;
const RADIUS = 0.4, WALK = 3, RUN = 6.5, ROLL = 10;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#a9d3ef');
scene.fog = new THREE.Fog('#a9d3ef', 70, 190);
const hemisphere = new THREE.HemisphereLight('#dcefff', '#55663f', 1.6);
scene.add(hemisphere);
const sun = new THREE.DirectionalLight('#fff1d6', 2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, far: 160 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 400);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const world = await buildWorld(scene);
const character = makeActor('hero', 1.75, null, true);
scene.add(character.object);

// map position: x east, y north
const player = { x: 10, y: 40, facing: Math.PI, speed: 0, stamina: 1, roll: 0, rx: 0, ry: 0, hp: 100, safe: 0, stride: 0, armour: 0, vx: 0, vy: 0, sneaking: false };
const stats = { bins: 0, labs: 0, earned: 0, spent: 0, deaths: 0, walked: 0, played: 0 };
const START = { x: player.x, y: player.y };
let paused = false, firing = false;
const mouse = new THREE.Vector2(0, 0.3), ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1), aim = new THREE.Vector3();

let messageTimer;
function say(text) {
  $('message').textContent = text; clearTimeout(messageTimer);
  messageTimer = setTimeout(() => $('message').textContent = '', 3000);
}
player.hit = (amount) => {
  if (player.hp <= 0 || player.roll > 0) return;
  const absorbed = Math.min(player.armour, amount * 0.7); // armour takes most of a hit while it lasts
  player.armour -= absorbed;
  player.hp = Math.max(0, player.hp - (amount - absorbed)); player.safe = 0; character.flash(); sound('hurt');
  $('hurt').style.opacity = 0.7; setTimeout(() => $('hurt').style.opacity = 0, 120);
  if (!player.hp) { firing = false; stats.deaths++; setTimeout(() => show('KNOCKED OUT', 'You lost half your money and parts. Pets that were not home yet are caged again.', 'Get back up'), 1200); }
};
function show(title, text, button) {
  paused = true; firing = false;
  $('title').textContent = title; $('text').textContent = text; $('go').textContent = button; $('menu').hidden = false;
}
$('go').onclick = () => {
  unlockAudio();
  if (player.hp <= 0) { Object.assign(player, START, { hp: 100, stamina: 1, roll: 0 }); missions.interrupt(); loot.penalty(); rescue.recapture(); combat.reset(); }
  paused = false; $('menu').hidden = true; $('fresh').hidden = true; $('go').blur();
};
const view = { yaw: 0, distance: 17 };
// #x,y,yaw,distance in the address starts there (handy for checking places)
const at = location.hash.slice(1).split(',').map(Number);
if (at.length >= 2 && at.every(Number.isFinite)) {
  [player.x, player.y] = at; view.yaw = at[2] || 0; view.distance = at[3] || 17;
}
const keys = {};

function equip(name) {
  if (!combat.gun.owned.has(name)) return say(`Craft the ${WEAPONS[name].label.toLowerCase()} at the workbench first`);
  if (combat.gun.weapon !== name) { combat.gun.weapon = name; combat.gun.reloading = 0; sound('reload'); }
  character.hold(name);
}
function toggleBag(open = $('bag').hidden) {
  $('bag').hidden = !open; paused = open; firing = false;
  if (!open) return;
  loot.render();
  const gun = combat.gun, minutes = Math.floor(stats.played / 60);
  const rows = [
    ['Health', `${Math.ceil(player.hp)} / 100`], ['Armour', `${Math.ceil(player.armour)} / 100`], ['Money', `₹${loot.wallet.money}`],
    ['Weapons', [...gun.owned].map(w => WEAPONS[w].mag ? `${WEAPONS[w].label} ${gun.ammo[w]}+${gun.reserve[w]}` : WEAPONS[w].label).join(', ')],
    ...Object.entries(ITEMS).map(([k, v]) => [v.label, loot.bag[k]]),
    ['Pets home', `${rescue.home} / ${rescue.pets.length}`], ['Bots destroyed', combat.destroyed], ['Times knocked out', stats.deaths],
    ['Dustbins searched', stats.bins], ['Labs searched', stats.labs], ['Money earned', `₹${stats.earned}`], ['Money spent', `₹${stats.spent}`],
    ['Distance walked', `${(stats.walked / 1000).toFixed(2)} km`], ['Time played', `${minutes} min`],
  ];
  $('stats').innerHTML = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
}
$('bag-close').onclick = () => toggleBag(false);
function use() {
  if (rescue.actionable()?.ready) return rescue.interact();
  const a = loot.actionable();
  if (a?.menu) toggleBag(true); else a?.run?.();
}
addEventListener('keydown', e => {
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (e.code === 'Tab' || e.code === 'KeyI') e.preventDefault();
  if (!$('bag').hidden) { if (['Tab', 'KeyI', 'KeyF', 'Escape'].includes(e.code)) toggleBag(false); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') return paused ? $('go').click() : show('Paused', '', 'Resume');
  if (paused || player.hp <= 0) return;
  if (e.code === 'Digit1') equip('baton');
  if (e.code === 'Digit2') equip('blaster');
  if (e.code === 'Digit3') equip('scatter');
  if (e.code === 'KeyI' || e.code === 'Tab') toggleBag(true);
  if (e.code === 'KeyH') loot.eat();
  if (e.code === 'KeyC') { player.sneaking = !player.sneaking; say(player.sneaking ? 'Sneaking' : 'Standing'); }
  if (e.code === 'KeyG') { ray.setFromCamera(mouse, camera); if (ray.ray.intersectPlane(ground, aim)) loot.throwEmp({ x: aim.x, y: -aim.z }); }
  if (e.code === 'KeyR') combat.reload();
  if (e.code === 'KeyF' && !e.repeat) use();
  if (e.code === 'KeyM') say(toggleMute() ? 'Sound off' : 'Sound on');
  if (e.code === 'Space' && !e.repeat && player.roll <= 0 && player.stamina > 0.25) {
    player.roll = 0.35; player.stamina -= 0.25;
    player.rx = Math.sin(player.facing); player.ry = -Math.cos(player.facing);
  }
  keys[e.code] = true;
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { firing = false; Object.keys(keys).forEach(k => keys[k] = false); });
addEventListener('pointermove', e => mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2));
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.button !== 0 || paused || player.hp <= 0) return;
  unlockAudio(); mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  face(); firing = true; combat.attack();
});
addEventListener('pointerup', () => firing = false);
function face() {
  ray.setFromCamera(mouse, camera);
  if (ray.ray.intersectPlane(ground, aim)) player.facing = Math.atan2(aim.x - player.x, aim.z + player.y);
}
addEventListener('wheel', e => view.distance = THREE.MathUtils.clamp(view.distance + e.deltaY * 0.01, 8, 32), { passive: true });

function move(dx, dy) {
  if (!blocked(player.x + dx, player.y, RADIUS)) player.x += dx;
  if (!blocked(player.x, player.y + dy, RADIUS)) player.y += dy;
}

function update(dt) {
  if (player.hp <= 0) {
    character.pose('die', { once: true }); character.update(dt); combat.update(dt, false); return;
  }
  player.safe += dt;
  // you only recover a little on your own; food does the rest
  const floor = rescue.has('hamster') ? 55 : 30;
  if (player.safe > 10 && player.hp < floor) player.hp = Math.min(floor, player.hp + 3 * dt);
  stats.played += dt;
  view.yaw += (!!keys.KeyQ - !!keys.KeyE) * 1.8 * dt;
  const side = !!(keys.KeyD || keys.ArrowRight) - !!(keys.KeyA || keys.ArrowLeft);
  const ahead = !!(keys.KeyW || keys.ArrowUp) - !!(keys.KeyS || keys.ArrowDown);
  // turn keyboard input into map directions, relative to where the camera looks
  const sin = Math.sin(view.yaw), cos = Math.cos(view.yaw);
  let dx = side * cos - ahead * sin, dy = ahead * cos + side * sin;
  const len = Math.hypot(dx, dy);
  const running = len > 0 && (keys.ShiftLeft || keys.ShiftRight) && player.stamina > 0;
  if (running) player.sneaking = false;
  player.stamina = THREE.MathUtils.clamp(player.stamina + (running ? -0.16 : rescue.has('bunny') ? 0.3 : 0.16) * dt, 0, 1);

  const target = len ? (running ? RUN : player.sneaking ? 1.6 : WALK) : 0;
  player.speed += (target - player.speed) * Math.min(1, dt * 12);
  const before = [player.x, player.y];
  if (player.roll > 0) {
    player.roll -= dt;
    move(player.rx * ROLL * dt, player.ry * ROLL * dt);
  } else if (len) {
    dx /= len; dy /= len;
    move(dx * player.speed * dt, dy * player.speed * dt);
    const want = Math.atan2(dx, -dy);
    const turn = Math.atan2(Math.sin(want - player.facing), Math.cos(want - player.facing));
    player.facing += turn * Math.min(1, dt * 14);
  }
  // animate from the distance really covered, so walking into a wall does not keep striding
  player.vx = (player.x - before[0]) / dt; player.vy = (player.y - before[1]) / dt;
  const moved = Math.hypot(player.vx, player.vy);
  stats.walked += moved * dt;
  character.object.position.set(player.x, 0.08, -player.y);
  const gun = combat.gun, baton = gun.weapon === 'baton';
  if (player.roll <= 0 && (firing || gun.aiming > 0 || gun.swing > 0)) face();
  character.object.rotation.y = player.facing;
  const gait = player.roll > 0 || (player.sneaking && moved < 0.2) ? 'crouch' : moved > 4 ? 'sprint' : moved > 0.2 ? 'walk' : 'idle';
  const armPose = player.roll > 0 ? null : gun.swing > 0 ? 'attack-melee-right'
    : !baton && (gun.aiming > 0 || firing) ? 'holding-right-shoot' : !baton ? 'holding-right' : null;
  character.pose(gait, { speed: gait === 'walk' ? moved / 2.6 : gait === 'sprint' ? moved / 5.5 : 1, armPose });
  character.update(dt);
  if (moved > 0.5 && !player.sneaking && player.roll <= 0 && (player.stride += moved * dt) > 1.3) { player.stride = 0; sound('step'); }
  combat.sightRange = 26 - clock.night * 8; // bots see less after dark
  combat.update(dt, firing);
  loot.update(dt, rescue.has('dog'));
  rescue.update(dt);
  if (missions.update(dt) === 'won') {
    save(); sound('clear');
    show('The campus is safe!', `All four pets are home and the Overlord is scrap. You destroyed ${combat.destroyed} bots.`, 'Keep exploring');
  }
  if ((sinceSave += dt) > 5) save();
}

const eye = new THREE.Vector3(), look = new THREE.Vector3();
let pitch = 0.86; // radians above the horizon
function follow(dt, snap) {
  const reach = view.distance, at = p => ({ x: player.x - Math.sin(view.yaw) * reach * Math.cos(p), y: player.y - Math.cos(view.yaw) * reach * Math.cos(p), height: reach * Math.sin(p) + 1 });
  const want = hidden(player, at(0.86)) ? (hidden(player, at(1.15)) ? 1.45 : 1.15) : 0.86;
  pitch = THREE.MathUtils.damp(pitch, want, snap ? 1000 : 5, snap ? 1 : dt);
  const c = at(pitch);
  eye.set(c.x, c.height, -c.y);
  camera.position.lerp(eye, snap ? 1 : 1 - Math.exp(-dt * 9));
  look.set(camera.position.x - Math.sin(view.yaw) * reach * Math.cos(pitch), 1, camera.position.z - Math.cos(view.yaw) * reach * Math.cos(pitch));
  camera.lookAt(look);
  sun.position.set(player.x, 0, -player.y).add(clock.offset);
  sun.target.position.set(player.x, 0, -player.y);
}

// ---------- minimap: drawn once, then cropped around the player ----------
// ---------- radar: the campus drawn once, then cropped around the player ----------
const [X0, X1, Y0, Y1] = BOUNDS;
const map = document.createElement('canvas'); map.width = X1 - X0; map.height = Y1 - Y0;
{
  const g = map.getContext('2d');
  const path = rings => { g.beginPath(); for (const r of rings) { r.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x - X0, Y1 - y)); g.closePath(); } };
  const line = pts => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x - X0, Y1 - y)); g.stroke(); };
  g.fillStyle = '#3d5236'; g.fillRect(0, 0, map.width, map.height);
  g.fillStyle = '#77746c'; for (const polys of Object.values(M.surf)) for (const r of polys) { path(r); g.fill(); }
  g.lineCap = g.lineJoin = 'round';
  for (const r of M.roads) { g.strokeStyle = r.s === 'asphalt' ? '#c9c9c9' : '#98938a'; g.lineWidth = r.w; line(r.p); }
  g.fillStyle = '#b08d70'; for (const b of M.buildings) { path(b.r); g.fill('evenodd'); }
  g.fillStyle = '#3b86b8'; for (const w of M.water) { path([w]); g.fill(); }
  g.strokeStyle = '#2b2b2b'; g.lineWidth = 1.5; for (const w of M.walls) line(w.p);
}
const RW = 240, RH = 170, mini = $('minimap').getContext('2d');
function radar() {
  mini.clearRect(0, 0, RW, RH);
  mini.save();
  mini.translate(RW / 2, RH / 2); mini.rotate(view.yaw); mini.scale(1.3, 1.3);
  mini.drawImage(map, -(player.x - X0), -(Y1 - player.y));
  const dot = (p, color, r) => {
    mini.fillStyle = color; mini.strokeStyle = '#000'; mini.beginPath(); mini.arc(p.x - player.x, player.y - p.y, r, 0, 7); mini.fill(); mini.stroke();
  };
  // places far away stay on the edge of the radar
  const rim = p => { const k = Math.min(1, 58 / Math.hypot(p.x - player.x, p.y - player.y)); return { x: player.x + (p.x - player.x) * k, y: player.y + (p.y - player.y) * k }; };
  const letter = (p, text, color) => {
    mini.save(); mini.translate(p.x - player.x, player.y - p.y); mini.rotate(-view.yaw);
    mini.fillStyle = color; mini.fillRect(-6, -6, 12, 12); mini.fillStyle = '#fff'; mini.font = 'bold 9px system-ui';
    mini.textAlign = 'center'; mini.textBaseline = 'middle'; mini.fillText(text, 0, 1); mini.restore();
  };
  for (const c of loot.canteens) if (distance(c, player) < 80) letter(c, 'C', '#c0392b');
  letter(rim(loot.bench), 'W', '#b5541f');
  letter(rim(rescue.shelter), 'S', '#1f7a4c');
  for (const c of combat.camps) if (!c.cleared) dot(rim(c), c.active ? '#ff3b30' : '#8b9096', c.active ? 5 : 3);
  for (const p of rescue.pets) if (p.state === 'caged' && p.campAt.cleared) dot(rim(p), '#ffd23f', 5);
  for (const p of rescue.followers()) dot(p, p.state === 'down' ? '#ffd23f' : '#7df9a0', 3);
  // bots appear only once they are onto you (Miso the cat spots the others)
  for (const b of combat.bots) {
    if (b.state === 'dead' || b.kind === 'boss') continue;
    const onto = ['alert', 'chase', 'windup'].includes(b.state);
    if ((onto || rescue.has('cat')) && distance(b, player) < 50) dot(b, onto ? '#ff3b30' : '#c98', 2.5);
  }
  if (combat.boss && combat.boss.state !== 'dead') dot(rim(combat.boss), '#c77dff', 7);
  mini.restore();
  mini.save(); mini.translate(RW / 2, RH / 2); mini.rotate(Math.PI - player.facing + view.yaw);
  mini.fillStyle = '#fff'; mini.strokeStyle = '#000';
  mini.beginPath(); mini.moveTo(0, -8); mini.lineTo(6, 7); mini.lineTo(0, 3); mini.lineTo(-6, 7); mini.closePath(); mini.fill(); mini.stroke();
  mini.restore();
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const named = M.buildings.filter(b => b.n).flatMap(b => b.r[0].map(p => ({ x: p[0], y: p[1], n: b.n })));

let hudTick = 0;
function hud(now) {
  radar();
  $('health').style.width = `${player.hp}%`;
  $('armour').style.width = `${player.armour}%`;
  $('stamina').style.width = `${player.stamina * 100}%`;
  $('low').style.opacity = player.hp > 0 && player.hp < 30 ? 0.35 + Math.sin(now / 200) * 0.25 : 0;
  if (now - hudTick < 150) return;
  hudTick = now;
  const gun = combat.gun, W = WEAPONS[gun.weapon];
  $('clock').textContent = clock.label;
  $('money').textContent = `₹${String(loot.wallet.money).padStart(6, '0')}`;
  $('weapon').textContent = W.label;
  $('ammo').textContent = !W.mag ? '' : gun.reloading ? 'reloading…' : `${gun.ammo[gun.weapon]} / ${gun.reserve[gun.weapon]}`;
  const stars = Math.min(5, Math.ceil(combat.hunters / 2));
  $('wanted').innerHTML = '★'.repeat(stars) + `<i>${'★'.repeat(5 - stars)}</i>`;
  $('items').innerHTML = Object.entries(ITEMS).map(([k, v]) => `<div title="${v.label}" class="${loot.bag[k] ? '' : 'none'}">${v.icon}<b>${loot.bag[k]}</b></div>`).join('');
  $('tally').textContent = `Pets ${rescue.home}/${rescue.pets.length} · Bots destroyed ${combat.destroyed}${player.sneaking ? ' · SNEAKING' : ''}`;
  $('goal').textContent = missions.objective();
  const boss = combat.boss, fighting = boss && boss.state !== 'dead' && boss.state !== 'patrol';
  $('boss').hidden = !fighting;
  if (fighting) $('boss-bar').style.width = `${Math.max(0, boss.hp / boss.K.hp * 100)}%`;
  let near = '', best = 30;
  for (const p of named) { const d = distance(p, player); if (d < best) { best = d; near = p.n; } }
  $('place').textContent = near;
  const act = player.hp > 0 && (rescue.actionable() || loot.actionable());
  $('prompt').textContent = act ? act.text : '';
}

const combat = createCombat(scene, player, say, bot => loot.drop(bot));
const rescue = createRescue(scene, player, combat, say);
combat.watch(rescue);
const loot = createLoot(scene, player, combat, rescue.shelter, stats, say);
const missions = createMissions({ combat, rescue, loot, player, say });
const clock = createDayNight(scene, sun, hemisphere, world.lamps);
const game = { player, clock, combat, rescue, loot, missions, stats };
const saved = loadSave();
if (saved) restore(saved, game);
combat.reset(); // patrols, plus the camps that are open
missions.refresh();
let sinceSave = 0;
function save() { sinceSave = 0; if (player.hp > 0) writeSave(snapshot(game)); }
addEventListener('pagehide', save);
addEventListener('visibilitychange', () => document.hidden && save());
equip(saved?.weapon || 'baton');
clock.update(0, player);
follow(0, true);
$('loading').remove();
show('Campus Pet Rescue', 'Rogue bots have caged the campus pets. Break up their camps and walk the pets to the shelter.', saved ? 'Continue' : 'Play');
$('fresh').hidden = !saved;
$('fresh').onclick = () => { if (confirm('Erase your saved progress and start again?')) newGame(); };
let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
  if (!paused) { update(dt); clock.update(dt, player); }
  follow(dt);
  hud(now);
  renderer.render(scene, camera);
});
// handle for checking the game from the browser console
window.game = { ...game, view, camera };
