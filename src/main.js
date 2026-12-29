import * as THREE from 'three';
import { BOUNDS, blocked, outside, floorAt, buildWorld, lineBlocked } from './world.js';
import { makeActor } from './character.js';
import { createCombat, WEAPONS } from './combat.js';
import { createRescue } from './rescue.js';
import { createLoot, ITEMS } from './loot.js';
import { createMissions } from './missions.js';
import { createDayNight } from './daynight.js';
import { loadSave, writeSave, newGame, snapshot, restore } from './save.js';
import { sound, unlockAudio, toggleMute } from './audio.js';
import { nearestFree } from './nav.js';
import { createHints } from './hints.js';

const $ = id => document.getElementById(id);
const M = window.MAP;
const PLANNING = new URLSearchParams(location.search).has('plan'); // plan.html reads positions: never draw or save
const RADIUS = 0.4, WALK = 3, RUN = 6.5, ROLL = 10;

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1800);
const campus = await buildWorld(renderer, scene, camera, (p, text) => {
  document.querySelector('#load-bar div').style.width = `${Math.round(p * 90)}%`;
  if (text) $('load-text').textContent = `${text}…`;
});
$('load-text').textContent = 'Hiding the loot and posting the guards…';
await new Promise(r => setTimeout(r, 30));
const TH = campus.TH; // terrain height at a scene position
function resize() {
  const pr = Math.min(devicePixelRatio, Math.max(campus.q.pr, 1.25));
  idle = 0;
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); campus.post.size(innerWidth, innerHeight, pr);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
let idle = 0; // frames drawn since the game was paused
addEventListener('resize', resize); resize();
// everything the game adds from here on moves: it is redrawn into shadows, and set on the terrain at render time
const addStatic = scene.add.bind(scene);
scene.add = (...objects) => { for (const o of objects) o.userData.moves = o.userData.game = true; return addStatic(...objects); };
const character = makeActor('hero', 1.6, null, true);
character.object.scale.set(0.88, 1, 0.88); // slimmer, to sit well beside the campus's own people
scene.add(character.object);

// map position: x east, y north
const player = { ...M.places.start, facing: Math.PI, speed: 0, stamina: 1, roll: 0, rx: 0, ry: 0, hp: 100, safe: 0, stride: 0, armour: 0, vx: 0, vy: 0, sneaking: false, h: 0, vy: 0, lift: 0, air: false, wx: 0, wy: 0, pace: 0, sprinting: false, shown: 0 };
player.h = floorAt(player.x, player.y);
const stats = { bins: 0, labs: 0, earned: 0, spent: 0, deaths: 0, walked: 0, played: 0 };
const START = { x: player.x, y: player.y };
let paused = false, firing = false;
let aiming = false;

let messageTimer;
function say(text) {
  $('message').textContent = text; clearTimeout(messageTimer);
  messageTimer = setTimeout(() => $('message').textContent = '', 3000);
}
player.hit = (amount) => {
  if (player.hp <= 0 || player.roll > 0 || player.h > 2.5) return; // nothing reaches you upstairs
  const absorbed = Math.min(player.armour, amount * 0.7); // armour takes most of a hit while it lasts
  player.armour -= absorbed;
  player.hp = Math.max(0, player.hp - (amount - absorbed)); player.safe = 0; character.flash(); sound('hurt');
  $('hurt').style.opacity = 0.7; setTimeout(() => $('hurt').style.opacity = 0, 120);
  if (!player.hp) { firing = false; stats.deaths++; setTimeout(() => show('KNOCKED OUT', 'You lost half your money and parts. Pets that were not home yet are caged again.', 'Get back up'), 1200); }
};
function show(title, text, button) {
  paused = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false);
  document.exitPointerLock?.();
  $('title').textContent = title; $('text').textContent = text; $('go').textContent = button; $('menu').hidden = false;
}
$('go').onclick = () => {
  unlockAudio();
  if (player.hp <= 0) { Object.assign(player, START, { hp: 100, stamina: 1, roll: 0, h: floorAt(START.x, START.y) }); missions.interrupt(); loot.penalty(); rescue.recapture(); combat.reset(); }
  paused = false; $('menu').hidden = true; $('fresh').hidden = true; $('go').blur();
  lock();
};
const view = { yaw: 0, pitch: 0.34, distance: 8 };
// #x,y,yaw,distance in the address starts there (handy for checking places)
const at = location.hash.slice(1).split(',').map(Number);
if (at.length >= 2 && at.every(Number.isFinite)) {
  [player.x, player.y] = at; view.yaw = at[2] || 0; view.distance = at[3] || 8;
  player.h = floorAt(player.x, player.y);
}
const keys = {};

function equip(name) {
  if (!combat.gun.owned.has(name)) return say(`Craft the ${WEAPONS[name].label.toLowerCase()} at the workbench first`);
  if (combat.gun.weapon !== name) { combat.gun.weapon = name; combat.gun.reloading = 0; sound('reload'); }
  character.hold(name);
}
function toggleBag(open = $('bag').hidden) {
  $('bag').hidden = !open; paused = open; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false);
  if (!open) return lock();
  document.exitPointerLock?.();
  loot.render();
  const gun = combat.gun, minutes = Math.floor(stats.played / 60);
  const rows = [
    ['Health', `${Math.ceil(player.hp)} / 100`], ['Armour', `${Math.ceil(player.armour)} / 100`], ['Money', `₹${loot.wallet.money}`],
    ['Weapons', [...gun.owned].map(w => WEAPONS[w].mag ? `${WEAPONS[w].label} ${gun.ammo[w]}+${gun.reserve[w]}` : WEAPONS[w].label).join(', ')],
    ...Object.entries(ITEMS).map(([k, v]) => [v.label, loot.bag[k]]),
    ['Pets home', `${rescue.home} / ${rescue.pets.length}`], ['Bots destroyed', combat.destroyed], ['Times knocked out', stats.deaths],
    ['Dustbins searched', stats.bins], ['Bags searched', stats.bags || 0], ['Labs searched', stats.labs], ['Money earned', `₹${stats.earned}`], ['Money spent', `₹${stats.spent}`],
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
  if (e.code === 'KeyE' && !e.repeat) loot.eat();
  if (e.code === 'KeyC') { player.sneaking = !player.sneaking; say(player.sneaking ? 'Sneaking' : 'Standing'); }
  if (e.code === 'KeyG') loot.throwEmp({ x: player.x + Math.sin(view.yaw) * 8, y: player.y + Math.cos(view.yaw) * 8 });
  if (e.code === 'KeyR') combat.reload();
  if (e.code === 'KeyF' && !e.repeat) use();
  if (e.code === 'KeyV') view.distance = view.distance < 7 ? 8 : view.distance < 10 ? 12 : 5;
  if (e.code === 'KeyM') say(toggleMute() ? 'Sound off' : 'Sound on');
  if (e.code === 'Space' && !e.repeat && !player.air) { player.lift = 4.6; player.air = true; player.h += 0.05; }
  if (e.code === 'KeyQ' && !e.repeat && player.roll <= 0 && player.stamina > 0.25) {
    player.roll = 0.35; player.stamina -= 0.25;
    player.rx = Math.sin(player.facing); player.ry = -Math.cos(player.facing);
  }
  keys[e.code] = true;
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false); });

// ---------- mouse look: the pointer is captured while playing, Esc lets it go and pauses ----------
const canvas = renderer.domElement;
const locked = () => document.pointerLockElement === canvas;
let everLocked = false, noLock = false; // where capture is refused outright, dragging looks around instead
const refused = () => { if (!everLocked) noLock = true; };
function lock() { if (!noLock && !locked()) canvas.requestPointerLock?.()?.catch?.(refused); }
document.addEventListener('pointerlockerror', refused);
document.addEventListener('pointerlockchange', () => {
  if (locked()) everLocked = true;
  else if (!paused && $('bag').hidden && player.hp > 0) show('Paused', '', 'Resume');
});
addEventListener('mousemove', e => {
  if (paused || !(locked() || (noLock && e.buttons))) return;
  view.yaw += e.movementX * 0.0025;
  view.pitch = THREE.MathUtils.clamp(view.pitch + e.movementY * 0.002, -0.2, 1.2);
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (paused || player.hp <= 0) return;
  unlockAudio();
  if (!locked() && !noLock) return lock();
  if (e.button === 2) aiming = true;
  if (e.button === 0) { face(); firing = true; combat.attack(); }
});
addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2) aiming = false; });
// attacks go where the camera looks
function face() { player.facing = Math.PI - view.yaw; }
let wheelAt = 0;
addEventListener('wheel', e => {
  if (paused || Math.abs(e.deltaY) < 4 || performance.now() - wheelAt < 200) return;
  wheelAt = performance.now();
  const owned = Object.keys(WEAPONS).filter(w => combat.gun.owned.has(w));
  if (owned.length > 1) equip(owned[(owned.indexOf(combat.gun.weapon) + Math.sign(e.deltaY) + owned.length) % owned.length]);
}, { passive: true });

// slide along walls as the reference's walker does, climbing steps and stairs
function move(dx, dy) {
  const n = Math.ceil(Math.hypot(dx, dy) / 0.15) || 1;
  for (let i = 0; i < n; i++) {
    const q = { x: player.x + dx / n, z: -(player.y + dy / n) };
    campus.world.resolve(q, 0.3, player.h);
    if (outside(q.x, -q.z, RADIUS)) return;
    player.x = q.x; player.y = -q.z;
    // the amphitheatre stage is a knee-high step: walk straight up onto it
    const climb = Math.hypot(player.x + 111.8, player.y - 290.7) < 17 ? 0.8 : 0.5;
    if (!player.air) { const g = floorAt(player.x, player.y, player.h, climb); if (Math.abs(g - player.h) < climb + 0.05) player.h = g; }
  }
}
// jumping and falling
function gravity(dt) {
  const g = floorAt(player.x, player.y, player.h, 0.3);
  if (player.air || player.h > g + 0.04) {
    player.air = true; player.lift -= 13 * dt; player.h += player.lift * dt;
    if (player.h <= g) { player.h = g; player.lift = 0; player.air = false; }
  } else player.h = g;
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
  const side = !!(keys.KeyD || keys.ArrowRight) - !!(keys.KeyA || keys.ArrowLeft);
  const ahead = !!(keys.KeyW || keys.ArrowUp) - !!(keys.KeyS || keys.ArrowDown);
  // turn keyboard input into map directions, relative to where the camera looks
  const sin = Math.sin(view.yaw), cos = Math.cos(view.yaw);
  let dx = side * cos + ahead * sin, dy = ahead * cos - side * sin;
  const len = Math.hypot(dx, dy);
  const running = len > 0 && (keys.ShiftLeft || keys.ShiftRight) && player.stamina > 0;
  if (running) player.sneaking = false;
  player.stamina = THREE.MathUtils.clamp(player.stamina + (running ? -0.16 : rescue.has('bunny') ? 0.3 : 0.16) * dt, 0, 1);

  const target = len ? (running ? RUN : player.sneaking ? 1.6 : WALK) : 0;
  // build up and shed speed instead of starting, stopping and turning on the spot
  const ease = 1 - Math.exp(-dt * (len ? 11 : 15));
  player.wx += ((len ? dx / len : 0) * target - player.wx) * ease;
  player.wy += ((len ? dy / len : 0) * target - player.wy) * ease;
  player.speed = Math.hypot(player.wx, player.wy);
  const before = [player.x, player.y];
  if (player.roll > 0) {
    player.roll -= dt;
    move(player.rx * ROLL * dt, player.ry * ROLL * dt);
  } else if (player.speed > 0.05) {
    move(player.wx * dt, player.wy * dt);
    const want = Math.atan2(player.wx, -player.wy);
    const turn = Math.atan2(Math.sin(want - player.facing), Math.cos(want - player.facing));
    player.facing += turn * Math.min(1, dt * 14);
  }
  // animate from the distance really covered, so walking into a wall does not keep striding
  player.vx = (player.x - before[0]) / dt; player.vy = (player.y - before[1]) / dt;
  const moved = Math.hypot(player.vx, player.vy);
  stats.walked += moved * dt;
  gravity(dt);
  player.shown = player.air || Math.abs(player.h - player.shown) > 1.5 ? player.h : player.shown + (player.h - player.shown) * (1 - Math.exp(-dt * 12));
  character.object.position.set(player.x, 0.08, -player.y);
  const gun = combat.gun, baton = gun.weapon === 'baton';
  if (player.roll <= 0 && (firing || aiming || gun.aiming > 0 || gun.swing > 0)) face();
  character.object.rotation.y = player.facing;
  player.pace += (moved - player.pace) * (1 - Math.exp(-dt * 12));
  player.sprinting = player.pace > (player.sprinting ? 3.6 : 4.4); // two thresholds, so the gait does not flicker
  const gait = player.air ? 'jump' : player.roll > 0 || (player.sneaking && player.pace < 0.25) ? 'crouch' : player.sprinting ? 'sprint' : player.pace > 0.25 ? 'walk' : 'idle';
  const armPose = player.roll > 0 ? null : gun.swing > 0 ? 'attack-melee-right'
    : !baton && (gun.aiming > 0 || firing || aiming) ? 'holding-right-shoot' : !baton ? 'holding-right' : null;
  character.pose(gait, { speed: gait === 'walk' ? player.pace / 2.6 : gait === 'sprint' ? player.pace / 5.5 : 1, armPose });
  character.update(dt);
  if (moved > 0.5 && !player.air && !player.sneaking && player.roll <= 0 && (player.stride += moved * dt) > 1.3) { player.stride = 0; sound('step'); }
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

// third person: behind the player, pulled in by walls, low enough indoors to stay under the ceiling
const eye = new THREE.Vector3(), look = new THREE.Vector3(), want = new THREE.Vector3(), spot = { x: 0, y: 0 };
let reach = 1, inside = false;
// how much of the way from the player to the wanted camera spot is free of walls
function clearance(pitch, distance) {
  want.set(player.x - Math.sin(view.yaw) * Math.cos(pitch) * distance, look.y + Math.sin(pitch) * distance, -player.y + Math.cos(view.yaw) * Math.cos(pitch) * distance);
  for (let i = 1; i <= 24; i++) {
    eye.lerpVectors(look, want, i / 24);
    spot.x = eye.x; spot.y = -eye.z;
    if (lineBlocked(player, spot, eye.y - TH(eye.x, eye.z))) return Math.max(0.2, (i - 1.5) / 24);
  }
  return 1;
}
function follow(dt, snap) {
  const base = TH(player.x, -player.y) + (snap ? player.h : player.shown);
  const distance = inside ? Math.min(view.distance, 3.4) : aiming ? view.distance * 0.6 : view.distance, pitch = inside ? Math.min(view.pitch, 0.4) : view.pitch;
  look.set(player.x, base + 1.45, -player.y);
  const clear = clearance(pitch, distance);
  reach = snap || clear < reach ? clear : THREE.MathUtils.damp(reach, clear, 4, dt);
  camera.position.lerpVectors(look, want, reach);
  // pulled in close by a wall: look over your own head instead of into the back of it
  const close = Math.max(0, 3 - reach * distance);
  camera.position.y += close * 0.4; look.y += close * 0.25;
  character.object.visible = reach * distance > 1.9; // otherwise your own head fills the screen
  if (inside) camera.position.y = Math.min(camera.position.y, base + 2.7);
  camera.position.y = Math.max(camera.position.y, TH(camera.position.x, camera.position.z) + 0.3);
  look.y += 0.7; // keeps the crosshair above your head
  camera.lookAt(look);
  const fov = aiming ? 45 : 60;
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov = snap ? fov : THREE.MathUtils.damp(camera.fov, fov, 12, dt); camera.updateProjectionMatrix(); }
}

// ---------- drawing ----------
// the game runs on a flat plane; lift what it added onto the terrain and floors just while drawing
const lifted = [];
let time = 0;
function render(dt) {
  time += dt; campus.U.time.value = time;
  const p = camera.position, floor = p.y - TH(p.x, p.z);
  let block = null;
  if (inside) block = campus.plan.find(b => b.floors.length && campus.fl[b.id].title === placeName) || null;
  camera.updateMatrixWorld();
  campus.updateLod(campus.L, campus.plan, p, floor, block);
  campus.palIn.visible = Math.hypot(p.x + 320, p.z - 55) < 145;
  campus.forest.update(p, camera, floor);
  campus.ground.grass.update(p, camera);
  campus.sky.update(camera, time);
  campus.extra.tick.forEach(f => f(time, p));
  campus.people.update(time, dt, walker.p, camera);
  for (const o of scene.children) if (o.userData.game && !o.isLight) {
    const mine = o === character.object;
    let floor = mine ? player.shown : floorAt(o.position.x, -o.position.z);
    if (!mine) { const was = o.userData.floor; if (was !== undefined && Math.abs(floor - was) < 1.5) floor = was + (floor - was) * (1 - Math.exp(-dt * 12)); o.userData.floor = floor; }
    o.position.y += TH(o.position.x, o.position.z) + floor; const up = TH(o.position.x, o.position.z) + floor; lifted.push(o, o.position.y - up);
  }
  renderer.info.reset();
  campus.post.render(1 + (inside ? 0.06 : 0) + 0.55 * clock.night, time);
  for (let i = 0; i < lifted.length; i += 2) lifted[i].position.y = lifted[i + 1];
  lifted.length = 0;
}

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
  g.strokeStyle = '#ff4030'; g.lineWidth = 3; for (const r of M.boundary) line([...r, r[0]]);
}
const RW = 240, RH = 170, mini = $('minimap').getContext('2d');
function radar() {
  mini.clearRect(0, 0, RW, RH);
  mini.save();
  mini.translate(RW / 2, RH / 2); mini.rotate(-view.yaw); mini.scale(1.3, 1.3);
  mini.drawImage(map, -(player.x - X0), -(Y1 - player.y));
  const dot = (p, color, r) => {
    mini.fillStyle = color; mini.strokeStyle = '#000'; mini.beginPath(); mini.arc(p.x - player.x, player.y - p.y, r, 0, 7); mini.fill(); mini.stroke();
  };
  // places far away stay on the edge of the radar
  const rim = p => { const k = Math.min(1, 58 / Math.hypot(p.x - player.x, p.y - player.y)); return { x: player.x + (p.x - player.x) * k, y: player.y + (p.y - player.y) * k }; };
  const letter = (p, text, color) => {
    mini.save(); mini.translate(p.x - player.x, player.y - p.y); mini.rotate(view.yaw);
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
  mini.save(); mini.translate(RW / 2, RH / 2); mini.rotate(Math.PI - player.facing - view.yaw);
  mini.fillStyle = '#fff'; mini.strokeStyle = '#000';
  mini.beginPath(); mini.moveTo(0, -8); mini.lineTo(6, 7); mini.lineTo(0, 3); mini.lineTo(-6, 7); mini.closePath(); mini.fill(); mini.stroke();
  mini.restore();
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const walker = { p: new THREE.Vector3(), yaw: 0 };
const where = campus.locate({ plan: campus.plan, fl: campus.fl, places: campus.places, named: campus.named, w: campus.w, pal: campus.pal, pl: walker });
let placeName = '';
let hudTick = 0;
function hud(now) {
  radar();
  $('health').style.width = `${player.hp}%`;
  $('health').style.background = player.hp > 60 ? '#53c653' : player.hp > 30 ? '#ffb020' : '#ff3b30';
  $('health-text').textContent = Math.ceil(player.hp);
  $('armour-text').textContent = Math.ceil(player.armour);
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
  $('items').innerHTML = Object.entries(ITEMS).map(([k, v]) => `<div title="${v.label}" class="${loot.bag[k] ? '' : 'none'}">${v.icon}<b>${loot.bag[k]}</b></div>`).join('');
  const boss = combat.boss, fighting = boss && boss.state !== 'dead' && boss.state !== 'patrol';
  $('boss').hidden = !fighting;
  if (fighting) $('boss-bar').style.width = `${Math.max(0, boss.hp / boss.K.hp * 100)}%`;
  walker.p.set(player.x, player.h, -player.y); walker.yaw = player.facing + Math.PI;
  const here = where();
  inside = !!here.inside; placeName = here.n;
  $('place').textContent = here.inside && here.d ? `${here.n} · ${here.d}` : here.n;
  const act = player.hp > 0 && (rescue.actionable() || loot.actionable());
  $('prompt').textContent = act ? act.text : '';
  const tip = hints.near();
  $('hint').hidden = !tip;
  if (tip) { $('hint-title').textContent = tip.title; $('hint-text').textContent = tip.text; }
}

const combat = createCombat(scene, player, say, bot => loot.drop(bot));
const rescue = createRescue(scene, player, combat, say);
combat.watch(rescue);
const loot = createLoot(scene, player, combat, rescue.shelter, stats, say);
const missions = createMissions({ combat, rescue, loot, player, say });
const hints = createHints(scene, { combat, loot, rescue, player });
const clock = createDayNight(scene, campus);
loot.clock = clock; // canteen menus change through the day
const game = { player, clock, combat, rescue, loot, missions, stats };
const saved = loadSave();
if (saved) restore(saved, game);
// the map may have been edited since the game was saved
if (outside(player.x, player.y, RADIUS)) Object.assign(player, nearestFree(START.x, START.y, 1));
player.h = player.shown = floorAt(player.x, player.y, player.h);
combat.reset(); // patrols, plus the camps that are open
missions.refresh();
let sinceSave = 0;
function save() { sinceSave = 0; if (!PLANNING && player.hp > 0) writeSave(snapshot(game)); }
addEventListener('pagehide', save);
addEventListener('visibilitychange', () => document.hidden && save());
equip(saved?.weapon || 'baton');
clock.update(0, player);
follow(0, true);
$('loading').remove();
document.body.classList.remove('loading');
document.title = M.places.title;
show(M.places.title, M.places.intro, saved ? 'Continue' : 'Play');
$('fresh').hidden = !saved;
$('fresh').onclick = () => { if (confirm('Erase your saved progress and start again?')) newGame(); };
const FRAME = 1000 / 60;
let last = performance.now();
if (!PLANNING) renderer.setAnimationLoop(now => {
  if (document.hidden || now - last < FRAME - 2) return;
  if (!paused) idle = 0; else if (++idle > 30) { last = now; return; }
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
  if (!paused) { update(dt); clock.update(dt, player); }
  follow(dt);
  hud(now);
  render(dt);
});
// handle for checking the game from the browser console
window.game = { ...game, view, camera, hints, locate: (x, y) => { walker.p.set(x, floorAt(x, y), -y); return where().n; } };
