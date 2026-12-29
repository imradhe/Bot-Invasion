import * as THREE from 'three';
import { BOUNDS, blocked, buildWorld, cutBuildings, thinTrees } from './world.js';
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

const world = buildWorld(scene);
const character = makeActor('hero', 1.75);
scene.add(character.object);

// map position: x east, y north
const player = { x: 10, y: 40, facing: Math.PI, speed: 0, stamina: 1, roll: 0, rx: 0, ry: 0, hp: 100, safe: 0, stride: 0, armour: 0 };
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
  player.hp = Math.max(0, player.hp - amount * (1 - player.armour)); player.safe = 0; character.flash(); sound('hurt');
  $('hurt').style.opacity = 0.7; setTimeout(() => $('hurt').style.opacity = 0, 120);
  if (!player.hp) { firing = false; setTimeout(() => show('You were knocked out', 'Cleared camps stay cleared. Pets that were not home yet are caged again, and the Overlord recovers.', 'Get back up'), 1200); }
};
function show(title, text, button) {
  paused = true; firing = false;
  $('title').textContent = title; $('text').textContent = text; $('go').textContent = button; $('menu').hidden = false;
}
$('go').onclick = () => {
  unlockAudio();
  if (player.hp <= 0) { Object.assign(player, START, { hp: 100, stamina: 1, roll: 0 }); missions.interrupt(); rescue.recapture(); combat.reset(); }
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
  if (open) loot.render();
}
$('bag-close').onclick = () => toggleBag(false);
function use() {
  if (rescue.actionable()?.ready) return rescue.interact();
  const a = loot.actionable();
  if (a?.bench) toggleBag(true); else if (a) loot.search(a.container);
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
  if (player.safe > 6 && player.hp < 100) player.hp = Math.min(100, player.hp + (rescue.has('hamster') ? 10 : 5) * dt);
  view.yaw += (!!keys.KeyQ - !!keys.KeyE) * 1.8 * dt;
  const side = !!(keys.KeyD || keys.ArrowRight) - !!(keys.KeyA || keys.ArrowLeft);
  const ahead = !!(keys.KeyW || keys.ArrowUp) - !!(keys.KeyS || keys.ArrowDown);
  // turn keyboard input into map directions, relative to where the camera looks
  const sin = Math.sin(view.yaw), cos = Math.cos(view.yaw);
  let dx = side * cos - ahead * sin, dy = ahead * cos + side * sin;
  const len = Math.hypot(dx, dy);
  const running = len > 0 && (keys.ShiftLeft || keys.ShiftRight) && player.stamina > 0;
  player.stamina = THREE.MathUtils.clamp(player.stamina + (running ? -0.14 : rescue.has('bunny') ? 0.35 : 0.2) * dt, 0, 1);

  const target = len ? (running ? RUN : WALK) : 0;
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
  const moved = Math.hypot(player.x - before[0], player.y - before[1]) / dt;
  character.object.position.set(player.x, 0.08, -player.y);
  const gun = combat.gun, baton = gun.weapon === 'baton';
  if (player.roll <= 0 && (firing || gun.aiming > 0 || gun.swing > 0)) face();
  character.object.rotation.y = player.facing;
  const gait = player.roll > 0 ? 'crouch' : moved > 4 ? 'sprint' : moved > 0.2 ? 'walk' : 'idle';
  const armPose = player.roll > 0 ? null : gun.swing > 0 ? 'attack-melee-right'
    : !baton && (gun.aiming > 0 || firing) ? 'holding-right-shoot' : !baton ? 'holding-right' : null;
  character.pose(gait, { speed: gait === 'walk' ? moved / 2.6 : gait === 'sprint' ? moved / 5.5 : 1, armPose });
  character.update(dt);
  if (moved > 0.5 && player.roll <= 0 && (player.stride += moved * dt) > 1.3) { player.stride = 0; sound('step'); }
  combat.sightRange = 18 - clock.night * 6; // bots see less after dark
  combat.update(dt, firing);
  loot.update(dt);
  rescue.update(dt);
  if (missions.update(dt) === 'won') {
    save(); sound('clear');
    show('The campus is safe!', `All four pets are home and the Overlord is scrap. You destroyed ${combat.destroyed} bots.`, 'Keep exploring');
  }
  if ((sinceSave += dt) > 5) save();
}

const eye = new THREE.Vector3(), look = new THREE.Vector3();
function follow(dt, snap) {
  const flat = view.distance * 0.66, high = view.distance * 0.75;
  eye.set(player.x + Math.sin(view.yaw) * flat, high, -player.y + Math.cos(view.yaw) * flat);
  camera.position.lerp(eye, snap ? 1 : 1 - Math.exp(-dt * 9));
  look.set(camera.position.x - Math.sin(view.yaw) * flat, 1, camera.position.z - Math.cos(view.yaw) * flat);
  camera.lookAt(look);
  sun.position.set(player.x, 0, -player.y).add(clock.offset);
  sun.target.position.set(player.x, 0, -player.y);
}

// ---------- minimap: drawn once, then cropped around the player ----------
const [X0, X1, Y0, Y1] = BOUNDS;
const map = document.createElement('canvas'); map.width = X1 - X0; map.height = Y1 - Y0;
{
  const g = map.getContext('2d');
  const path = (pts, close) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x - X0, Y1 - y)); if (close) g.closePath(); };
  g.fillStyle = '#4f7a3c'; g.fillRect(0, 0, map.width, map.height);
  g.lineCap = g.lineJoin = 'round';
  for (const r of M.roads) { path(r.p); g.strokeStyle = '#d8d3c4'; g.lineWidth = r.w; g.stroke(); }
  g.fillStyle = '#c99a72'; for (const b of M.buildings) { path(b.p, true); g.fill(); }
  g.fillStyle = '#3b86b8'; for (const w of M.water) { path(w, true); g.fill(); }
}
const mini = $('minimap').getContext('2d');
function hud() {
  mini.clearRect(0, 0, 180, 180);
  mini.save();
  mini.beginPath(); mini.arc(90, 90, 90, 0, 7); mini.clip();
  mini.translate(90, 90); mini.rotate(view.yaw); mini.scale(1.1, 1.1);
  mini.drawImage(map, -(player.x - X0), -(Y1 - player.y));
  const dot = (p, color, r) => {
    mini.fillStyle = color; mini.beginPath(); mini.arc(p.x - player.x, player.y - p.y, r, 0, 7); mini.fill();
  };
  for (const c of combat.camps) if (!c.cleared) {
    const color = c.active ? '#ff3b3088' : '#9aa0a688';
    // keep far camps on the rim so there is always somewhere to head for
    const d = Math.hypot(c.x - player.x, c.y - player.y), k = Math.min(1, 74 / d);
    dot({ x: player.x + (c.x - player.x) * k, y: player.y + (c.y - player.y) * k }, color, c.active ? 6 : 4);
  }
  const sight = rescue.has('cat') ? 70 : 30;
  for (const b of combat.bots) if (b.state !== 'dead' && Math.hypot(b.x - player.x, b.y - player.y) < sight) dot(b, '#ff3b30', 3);
  const rim = p => { // far markers sit on the edge of the map
    const k = Math.min(1, 74 / Math.hypot(p.x - player.x, p.y - player.y));
    return { x: player.x + (p.x - player.x) * k, y: player.y + (p.y - player.y) * k };
  };
  for (const p of rescue.pets) if (p.state === 'caged' && p.campAt.cleared) dot(rim(p), '#ffd23f', 6);
  for (const p of rescue.followers()) dot(p, p.state === 'down' ? '#ffd23f' : '#7df9a0', 3);
  dot(rim(rescue.shelter), '#2ecc71', 7);
  dot(rim(loot.bench), '#ff8c42', 4);
  if (combat.boss && combat.boss.state !== 'dead') dot(rim(combat.boss), '#c77dff', 8);
  // Biscuit the dog sniffs out loot once safely home
  if (rescue.has('dog')) for (const c of loot.containers) if (c.wait <= 0 && Math.hypot(c.x - player.x, c.y - player.y) < 70) dot(c, '#ffe25a', 2.5);
  mini.rotate(-player.facing + Math.PI);
  mini.fillStyle = '#ffd23f'; mini.strokeStyle = '#000';
  mini.beginPath(); mini.moveTo(0, -7); mini.lineTo(5, 6); mini.lineTo(-5, 6); mini.closePath(); mini.fill(); mini.stroke();
  mini.restore();
  $('stamina').style.width = `${player.stamina * 100}%`;
  $('health').style.width = `${player.hp}%`;
  const gun = combat.gun;
  const W = WEAPONS[gun.weapon];
  $('weapon').textContent = !W.mag ? W.label : `${W.label}  ${gun.reloading ? 'reloading…' : `${gun.ammo[gun.weapon]}/${W.mag}`}`;
  $('items').textContent = `${Object.entries(ITEMS).map(([k, v]) => `${v.label} ${loot.bag[k]}`).join(' · ')} · EMP ${loot.bag.emp}`;
  $('goal').textContent = `${clock.label} · Pets home ${rescue.home}/${rescue.pets.length}\n${missions.objective()}`;
  const boss = combat.boss, fighting = boss && boss.state !== 'dead' && boss.state !== 'patrol';
  $('boss').hidden = !fighting;
  if (fighting) $('boss-bar').style.width = `${Math.max(0, boss.hp / boss.K.hp * 100)}%`;
  const act = player.hp > 0 && (rescue.actionable() || loot.actionable());
  $('prompt').textContent = act ? act.text : '';
  let near = '', best = 30;
  for (const b of M.buildings) if (b.n) for (const [x, y] of b.p) {
    const d = Math.hypot(x - player.x, y - player.y); if (d < best) { best = d; near = b.n; }
  }
  $('place').textContent = near;
}

const combat = createCombat(scene, player, say, bot => loot.drop(bot));
const rescue = createRescue(scene, player, combat, say);
combat.watch(rescue);
const loot = createLoot(scene, player, combat, rescue.shelter, say);
const missions = createMissions({ combat, rescue, loot, player, say });
const clock = createDayNight(scene, sun, hemisphere, world.lamps);
const game = { player, clock, combat, rescue, loot, missions };
const saved = loadSave();
if (saved) restore(saved, game); else missions.refresh();
let sinceSave = 0;
function save() { sinceSave = 0; if (player.hp > 0) writeSave(snapshot(game)); }
addEventListener('pagehide', save);
addEventListener('visibilitychange', () => document.hidden && save());
equip(saved?.weapon || 'baton');
clock.update(0, player);
follow(0, true);
cutBuildings(world.buildings, player, camera, 10);
$('loading').remove();
show('Campus Pet Rescue', 'Rogue bots have caged the campus pets. Break up their camps and walk the pets to the shelter.', saved ? 'Continue' : 'Play');
$('fresh').hidden = !saved;
$('fresh').onclick = () => { if (confirm('Erase your saved progress and start again?')) newGame(); };
let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
  if (!paused) { update(dt); clock.update(dt, player); }
  follow(dt);
  cutBuildings(world.buildings, player, camera, dt);
  thinTrees(world, player, camera);
  hud();
  renderer.render(scene, camera);
});
// handle for checking the game from the browser console
window.game = { ...game, view, camera };
