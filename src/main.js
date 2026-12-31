import * as THREE from 'three';
import { camH } from '../vendor/iiith3d/terrain.js';
import { BOUNDS, blocked, outside, floorAt, buildWorld, lineBlocked, label, addSolid, flightBlocked, ceilingAt } from './world.js';
import { makeActor } from './character.js';
import { createWeather } from './weather.js';
import { createCombat, ARSENAL, SIGHT, SAFE } from './combat.js';
import { createDayNight } from './daynight.js';
import { sound, unlockAudio, setLevel, rocket } from './audio.js';
import { CODES, createCheats } from './cheats.js';
import { hideChits } from './chits.js';
import { ICONS } from './icons.js';
import { unlock } from './closed.js';
import { CHEAT_OPENS } from './access.js';
import { settings, settingsPanel } from './settings.js';
import { createCCTV } from './cctv.js';
import { createDoors } from './doors.js';
import { createFactory } from './factory.js';
import { furnishOffice } from './rooms.js';
import { furnishPrintLab } from './printlab.js';
import { createLocator } from './locator.js';
import { createBlackout } from './blackout.js';
import { createForge } from './forge.js';
import { createJammer } from './jammer.js';
import { createAmbush } from './ambush.js';
import { nearestFree, forget } from './nav.js';
import { roadKey } from './access.js';
import { createStory } from './story.js';
import { createCanteen } from './canteen.js';
import { createKiosk } from './kiosk.js';
import { createMessDoor } from './messdoor.js';
import { createMeal } from './meal.js';
import { createRoller } from './roller.js';
import { ACTIONS, canon, reserved, keyName, keyText, write, boundTo, bind, resetKeys } from './keys.js';
import { floorPlans } from './floors.js';
import { createPrologue } from './prologue.js';

const $ = id => document.getElementById(id);
const M = window.MAP;
const PLANNING = new URLSearchParams(location.search).has('plan'); // plan.html reads positions: never draw
const RADIUS = 0.4, WALK = 4.4, RUN = 9, SNEAK = 2.2, ROLL = 12;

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
$('load-text').textContent = 'Posting the patrols…';
await new Promise(r => setTimeout(r, 30));
const TH = campus.TH; // terrain height at a scene position
// graphics: how finely the picture is drawn, and which effects go over it. The campus itself is the same on all three.
const GRAPHICS = {
  low: { pr: () => Math.min(devicePixelRatio, 0.75), msaa: 0, ao: false, bloom: false },
  medium: { pr: () => Math.min(devicePixelRatio, 1), msaa: 2, ao: false, bloom: true },
  high: { pr: () => Math.min(devicePixelRatio, 2), msaa: 4, ao: true, bloom: true },
};
function resize() {
  const look = GRAPHICS[settings.quality] || GRAPHICS.medium, pr = look.pr() * sharpness, target = campus.post.a;
  Object.assign(campus.post.q = { ...campus.q }, { ao: look.ao, bloom: look.bloom });
  if (target.samples !== look.msaa) { target.samples = look.msaa; target.dispose(); }
  idle = 0;
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); campus.post.size(innerWidth, innerHeight, pr);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  cinema?.resize();
}
let cinema = null, newGame = false, landing = 0; // the prologue while it plays, and the fall that follows it
let idle = 0; // frames drawn since the game was paused
// when frames come late the picture is drawn a little coarser, and sharpens again once there is time to spare
let sharpness = 1, spent = 0, counted = 0;
function pace(ms) {
  spent += ms; if (++counted < 90) return;
  const mean = spent / counted; spent = counted = 0;
  const next = mean > 24 ? Math.max(0.6, sharpness - 0.1) : mean < 17.5 ? Math.min(1, sharpness + 0.05) : sharpness;
  if (next !== sharpness) { sharpness = next; resize(); }
}
addEventListener('resize', resize); resize();
// everything the game adds from here on moves: it is redrawn into shadows, and set on the terrain at render time
const addStatic = scene.add.bind(scene);
scene.add = (...objects) => { for (const o of objects) o.userData.moves = o.userData.game = true; return addStatic(...objects); };
const character = makeActor('hero', 1.6, null, true);
character.object.scale.set(0.88, 1, 0.88); // slimmer, to sit well beside the campus's own people
scene.add(character.object);

// map position: x east, y north
const player = { ...M.places.start, facing: Math.PI, speed: 0, stamina: 1, roll: 0, rx: 0, ry: 0, hp: 100, safe: 0, stride: 0, vx: 0, vy: 0, sneaking: false, h: 0, vy: 0, lift: 0, air: false, wx: 0, wy: 0, pace: 0, sprinting: false, shown: 0 };
player.h = floorAt(player.x, player.y);
let paused = false, firing = false;
let drop = null; // the height being fallen to as you jump out of the window
let aiming = false;

player.hit = (amount, from) => {
  if (cheats.on.health || cheats.on.ghost || cheats.on.armour) return;
  if (player.hp <= 0 || player.roll > 0 || player.safe < 0 || Math.abs(player.h - (from?.h || 0)) > 1.8) return; // nothing reaches through a floor
  player.hp = Math.max(0, player.hp - amount); player.safe = 0; character.flash(); sound('hurt');
  $('hurt').style.opacity = 0.7; setTimeout(() => $('hurt').style.opacity = 0, 120);
  if (!player.hp) { firing = false; setTimeout(() => show('KNOCKED OUT', 'You wake up at your last checkpoint, with only what you had there.', 'Get back up'), 1200); }
};
const START = { x: 0, y: 0 };
// ---------- cheats ----------
let jumping = false; // the map is up to pick a place to land
const cheats = createCheats((code, about, on) => {
  if (code === 'JUMP') {
    $('menu').hidden = true; // typed on the pause screen: straight to the map
    paused = jumping = locating = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false);
    document.exitPointerLock?.(); showMap();
    $('locator').firstElementChild.textContent = 'JUMP · click where you want to land · scroll to zoom, drag to move · Esc to cancel';
    return;
  }
  if (code === 'HEALTH' && on) player.hp = 100;
  // a word starting with M has just switched the sound: put it back as it was
  if (CODES[code][0][0] === 'M' && $('menu').hidden) { settings.effects = !settings.effects; setLevel(); panel.show(); }
  if (code === 'OPEN') {
    unlock(CHEAT_OPENS, on); forget();
    if (!on && outside(player.x, player.y, RADIUS)) land(player.x, player.y, true); // shut in: put out on the doorstep
  }
  if (code === 'WEAPONS') arm(true);
  if (code === 'ARMOUR') { combat.armour = on; character.armour(on); }
  if (code === 'FREEZE') {
    combat.frozen = on;
  }
  if (code === 'SLOW') combat.pace = on ? SLOWED : 1;
  if (code === 'JOIN') combat.joined = on;
  if (code === 'RAIN' || code === 'CLOUDY') weather.set(cheats.on);
  if (code === 'TIME') {
    const [hour, name] = TIMES.find(([h]) => h > clock.time * 24 + 0.1) || TIMES[0];
    clock.time = hour / 24; story.endless(); clock.redraw();
    sound('pickup'); return message(`Cheat: ${name}`);
  }
  if (code === 'GHOST') { player.unseen = on; character.fade(on); }
  if (code === 'FLY') {
    // pressing F has only just landed you: the rest of the word must not take off again
    if (performance.now() - landedAt < 2000) { cheats.on.fly = false; return; }
    if (on) takeOff(); else touchDown();
  }
  sound('pickup'); message(`Cheat ${on ? 'activated' : 'off'}: ${about}`);
});
const SLOWED = 0.35, WHEELS = 2.6, WHEELS_SHIFT = 4.5; // times your usual speed on wheels, and with Shift
const TIMES = [[6.5, 'sunrise'], [13, 'afternoon'], [17.6, 'sunset'], [22, 'night']];
/** How fast everything but you is going. */
const worldPace = () => cheats.on.slow ? SLOWED : 1;
// ---------- flying, as IIITH3D does it ----------
const FLY = 16, FLY_FAST = 60, CEILING = 400;
const wing = new THREE.Vector3(); // velocity: x east, y up, z north
let landedAt = -1e9;
function takeOff() { wing.set(player.wx, 0, player.wy); view.pitch = 0; drop = null; player.roll = 0; } // level, so W flies straight on
function touchDown() {
  view.pitch = THREE.MathUtils.clamp(view.pitch, -0.2, 1.2); player.wx = player.wy = 0;
  land(player.x, player.y, false); // and fall from where you are
}
/** W flies where you look, up or down included; Space rises, C sinks, Shift boosts. Walls, floors, roofs and trees stop you. */
function fly(dt) {
  const side = !!(keys.KeyD || keys.ArrowRight) - !!(keys.KeyA || keys.ArrowLeft);
  const ahead = !!(keys.KeyW || keys.ArrowUp) - !!(keys.KeyS || keys.ArrowDown);
  const up = !!keys.Space - !!(keys.KeyC || keys.ControlLeft);
  const speed = keys.ShiftLeft || keys.ShiftRight ? FLY_FAST : FLY, long = Math.max(1, Math.hypot(ahead, side));
  const f = ahead / long, r = side / long, sin = Math.sin(view.yaw), cos = Math.cos(view.yaw), tilt = Math.cos(view.pitch);
  const want = new THREE.Vector3((sin * f * tilt + cos * r) * speed, (up - Math.sin(view.pitch) * f) * speed, (cos * f * tilt - sin * r) * speed);
  wing.lerp(want, 1 - Math.exp(-dt * 7));
  // small steps, one direction at a time, so that you slide along what you hit and never pass through it
  const n = Math.ceil(wing.length() * dt / 0.2) || 1, step = dt / n, [x0, x1, y0, y1] = BOUNDS;
  for (let i = 0; i < n; i++) {
    // level flight stays level over hills; high up, the ground's small bumps are averaged out
    const before = camH(player.x, -player.y, player.h);
    for (const [axis, to] of [['x', [x0, x1]], ['y', [y0, y1]]]) {
      const way = axis === 'x' ? 'x' : 'z', next = THREE.MathUtils.clamp(player[axis] + wing[way] * step, ...to);
      if (flightBlocked(axis === 'x' ? next : player.x, axis === 'y' ? next : player.y, RADIUS, player.h)) wing[way] = 0;
      else player[axis] = next;
    }
    let h = player.h + wing.y * step + before - camH(player.x, -player.y, player.h);
    const floor = floorAt(player.x, player.y, player.h, 0.3), roof = ceilingAt(player.x, player.y, player.h, h);
    if (h < floor) { h = floor; wing.y = Math.max(0, wing.y); }
    if (h + 1.75 > roof) { h = Math.max(floor, roof - 1.75); wing.y = Math.min(0, wing.y); }
    player.h = Math.min(CEILING, h);
  }
  player.air = true; player.lift = 0; player.shown = player.h; player.top = undefined; player.speed = player.pace = 0;
  if (Math.hypot(wing.x, wing.z) > 0.5) player.facing = Math.atan2(wing.x, -wing.z);
}
/** Put you down at (x, y), moved out of any wall or closed building. From the air you fall; a jump sets you on the ground. */
function land(x, y, jumped) {
  // far out past the boundary there is nothing free close by: come in towards the middle until there is
  for (let i = 0; i < 200 && outside(x, y, RADIUS); i++) {
    const near = nearestFree(x, y, 0.6);
    if (!outside(near.x, near.y, RADIUS)) ({ x, y } = near);
    else { const d = Math.hypot(M.places.start.x - x, M.places.start.y - y) || 1; x += (M.places.start.x - x) / d * 15; y += (M.places.start.y - y) / d * 15; }
  }
  player.x = x; player.y = y; player.lift = 0; player.air = !jumped; player.guard = null;
  if (jumped) Object.assign(player, { h: floorAt(x, y), shown: floorAt(x, y), top: undefined, wx: 0, wy: 0 });
}
function message(text) {
  $('message').textContent = text; clearTimeout(message.timer);
  message.timer = setTimeout(() => $('message').textContent = '', 3000);
}
const panel = settingsPanel(changed => {
  if (changed === 'quality') resize();
  setLevel(); idle = 0;
  if (changed === 'effects' || changed === 'volume') { unlockAudio(); sound('pickup'); }
});
function openCCTV() {
  firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false);
  cctv.show(lock); document.exitPointerLock?.();
}
// a card with `auto` has no button: it goes by itself, or at Enter, Space, Esc or F
const SHOWN = 4500;
let leaving = 0;
function show(title, text, button, bare, award, auto) {
  cctv.close(false); locator.stop(); clearTimeout(leaving);
  $('menu').classList.toggle('auto', !!auto);
  if (auto) leaving = setTimeout(() => $('go').click(), SHOWN);
  $('menu').classList.toggle('award', !!award); document.body.classList.toggle('watching', !!award);
  if (award) { locator.award(award); $('menu').dataset.tag = award === 'locator' ? '★ ACHIEVEMENT UNLOCKED' : '★ FIRST FIND'; }
  // the title and pause screens have a menu; the story's cards only their one button
  $('menu').classList.toggle('bare', !!bare);
  $('b-inventory').hidden = $('b-brief').hidden = $('b-stats').hidden = $('b-saves').hidden = $('fresh').hidden = newGame; // nothing to tell before the prologue
  paused = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false);
  if (!auto) document.exitPointerLock?.(); // nothing to point at
  $('title').textContent = heading = title; $('text').textContent = keyText(text); $('go').textContent = button; menuPage(null); $('menu').hidden = false; select($('go')); opened = performance.now();
}
const queue = []; // story cards still to be read
// the pause menu's pages: the list of buttons, or one page with a way back
const PAGES = { brief: 'Objectives', stats: 'Stats', saves: 'Saved checkpoints', controls: 'Controls', settings: 'Settings' };
let heading = '';
function menuPage(page) {
  for (const id in PAGES) $(id).hidden = id !== page;
  $('list').hidden = !!page; $('back').hidden = !page; $('text').hidden = !!page;
  $('title').textContent = page ? PAGES[page] : heading;
  waiting = null;
}
// the menu by keyboard: up and down move the highlight, Enter presses it, Esc goes back
const choices = () => [...$('menu').querySelectorAll('button, input')].filter(el => el.offsetParent !== null || el.type === 'radio' && el.checked && !$('settings').hidden)
  .filter(el => el.type !== 'radio' || el.checked);
let picked = null, opened = 0;
function select(el) {
  picked?.classList.remove('sel'); picked = el; if (!el) return;
  el.classList.add('sel'); el.scrollIntoView?.({ block: 'nearest' });
  if (el.tagName === 'INPUT') el.focus(); else document.activeElement?.blur?.(); // sliders take left and right themselves
}
/**
 * Close the pause screen from the keyboard. A browser will not give the mouse back for Esc (and takes it straight off
 * again if it does), so after Esc you play on and a click takes it.
 */
let escaped = false;
function resumeBy(key) {
  escaped = key === 'Escape'; $('go').click(); escaped = false;
  if (!paused && key === 'Escape' && everLocked && !locked()) message('Click to look around again');
}
function menuKey(e) {
  const code = canon(e.code);
  if ($('menu').classList.contains('auto')) { // not on the press that brought it up
    if (!e.repeat && performance.now() - opened > 500 && ['Enter', 'NumpadEnter', 'Space', 'Escape', 'KeyF'].includes(e.code)) { e.preventDefault(); $('go').click(); }
    return;
  }
  // cheat codes can be typed on the pause screen too
  if (heading === 'Paused' && !e.repeat && player.hp > 0 && cheats.type(e.code)) { idle = 0; return; }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    // the Esc that let the mouse go has only just opened this: it must not shut it again
    if (e.repeat || e.code === 'Escape' && performance.now() - opened < 300) return;
    if (!$('back').hidden) { menuPage(null); select($('go')); }
    else if (heading === 'Paused' || $('menu').classList.contains('bare')) { e.preventDefault(); resumeBy(e.code); }
    return;
  }
  // on a slider or the graphics choice, left and right change the value
  const adjusting = picked?.type === 'range' || picked?.type === 'radio';
  const sideways = !adjusting && (['ArrowLeft', 'ArrowRight'].includes(e.code) || code === 'KeyA' || code === 'KeyD');
  const back = e.code === 'ArrowUp' || code === 'KeyW' || sideways && (e.code === 'ArrowLeft' || code === 'KeyA') || e.code === 'Tab' && e.shiftKey;
  const move = back ? -1 : e.code === 'ArrowDown' || code === 'KeyS' || sideways || e.code === 'Tab' ? 1 : 0;
  if (move) {
    e.preventDefault();
    const all = choices(), i = all.indexOf(picked);
    return select(all[i < 0 ? 0 : (i + move + all.length) % all.length]);
  }
  if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) {
    e.preventDefault();
    if (e.repeat || performance.now() - opened < 500) return; // a jump pressed as a card comes up must not dismiss it
    if (!choices().includes(picked)) return select(choices()[0]);
    picked.click();
    if (!$('menu').hidden && !choices().includes(picked)) select($('back').hidden ? $('go') : choices()[0]);
  }
}
$('menu').addEventListener('mouseover', e => { const el = e.target.closest('button'); if (el) select(el); });
// the controls page: click an action (or Enter), then press its new key
let waiting = null;
function listKeys() {
  $('binds').replaceChildren(...ACTIONS.map(([action, label]) => {
    const b = document.createElement('button'), name = document.createElement('span'), key = document.createElement('kbd');
    b.dataset.action = action; name.textContent = label; key.textContent = waiting === action ? 'Press a key…' : keyName(boundTo(action));
    b.append(name, key);
    b.onclick = () => { waiting = action; listKeys(); };
    return b;
  }));
  if (picked?.dataset.action) select($('binds').querySelector(`[data-action="${picked.dataset.action}"]`));
}
function rekey() { // the key names written into the page itself
  for (const el of document.querySelectorAll('[data-keys]')) el.textContent = keyText(el.dataset.keys);
}
function takeKey(code) {
  if (code !== 'Escape') { if (reserved(code)) return message('That key works the menus. Try another.'); bind(waiting, code); rekey(); }
  waiting = null; listKeys();
}
$('reset-keys').onclick = () => { resetKeys(); rekey(); listKeys(); };
listKeys(); rekey();
for (const id in PAGES) $(`b-${id}`).onclick = () => { if (id === 'saves') listSaves(); if (id === 'brief') writeBrief(); if (id === 'stats') writeStats(); menuPage(id); if (id === 'controls') listKeys(); select(choices()[0]); };
function writeStats() {
  $('stats').replaceChildren(...story.stats.flatMap(([what, much]) => [['dt', what], ['dd', much]].map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text }))));
}
function writeBrief() {
  $('brief').replaceChildren(...story.brief.map(line => write(document.createElement('li'), keyText(line))));
}
$('back').onclick = () => { menuPage(null); select($('go')); };
function listSaves() {
  const clockText = t => `${Math.floor(t)}:${String(Math.floor(t % 1 * 60)).padStart(2, '0')}`;
  $('saves').replaceChildren(...story.checkpoints.map((c, i) => {
    const b = document.createElement('button'), name = document.createElement('b'), about = document.createElement('span');
    name.textContent = c.label; about.textContent = `${clockText(c.time)} · health ${c.hp}`;
    b.append(name, about);
    b.onclick = () => {
      if (!confirm(`Go back to “${c.label}”? Anything after it will be lost.`)) return;
      story.load(i); queue.length = 0; toCheckpoint();
      heading = 'Paused'; $('go').click();
    };
    return b;
  }).reverse());
}
let timeUp = false; // it is dark and you have no locator
function showCards(cards) { // one already open: these wait their turn
  if (!$('menu').hidden) return queue.push(...cards);
  queue.push(...cards.slice(1)); show(cards[0].title, cards[0].text, cards[0].button, cards[0].bare, cards[0].award, cards[0].auto);
}
function toCheckpoint() {
  story.restore(); clock.time = story.time / 24;
  const p = story.checkpoint, h = floorAt(p.x, p.y, p.h);
  // a few seconds' grace, so you are not knocked out again while getting your bearings
  Object.assign(player, p, { stamina: 1, roll: 0, safe: -3, h, shown: h }); combat.reset(); aim(); follow(0, true);
}
$('go').onclick = () => {
  unlockAudio();
  // the mouse is taken on this first click, so it is already looking around when you land
  if (newGame) { newGame = false; lock(); return playPrologue(); }
  if (queue.length) { const c = queue.shift(); $('go').blur(); return show(c.title, c.text, c.button, c.bare, c.award, c.auto); }
  clearTimeout(leaving);
  if (timeUp) {
    timeUp = false; story.retry(); clock.time = story.time / 24;
    Object.assign(player, START, { hp: story.checkpoint.hp, stamina: 1, roll: 0, safe: -3, h: floorAt(START.x, START.y), shown: floorAt(START.x, START.y) });
    combat.reset(); aim(); follow(0, true);
  } else if (player.hp <= 0) { story.knocked(); toCheckpoint(); }
  locator.stop(); document.body.classList.remove('watching');
  paused = false; $('menu').hidden = true; $('go').blur();
  lock();
};
function playPrologue() {
  paused = true; $('menu').hidden = true; $('go').blur(); document.body.classList.add('watching');
  cinema = createPrologue(renderer, () => {
    cinema = null; document.body.classList.remove('watching');
    // the fall continues into the game: down behind the mess, then the first mission
    const h = floorAt(START.x, START.y);
    Object.assign(player, START, { h: h + 1.6, shown: h + 1.6, lift: 0, air: true });
    drop = h; landing = 0.9; paused = false; idle = 0; aim(); follow(0, true);
    if (navigator.userActivation?.isActive) lock(); // let go during the film: the key that skipped it takes it back
  });
}
const view = { yaw: 0, pitch: 0.34, distance: 8 };
// #x,y,yaw,distance in the address starts there (handy for checking places)
const at = location.hash.slice(1).split(',').map(Number);
if (at.length >= 2 && at.every(Number.isFinite)) {
  [player.x, player.y] = at; view.yaw = at[2] || 0; view.distance = at[3] || 8;
  player.h = floorAt(player.x, player.y);
}
const keys = {};

// ---------- the locator: the whole campus, every bot and the places that matter ----------
const ground = M.boundary.flat();
const edge = { x0: Math.min(...ground.map(p => p[0])) - 20, x1: Math.max(...ground.map(p => p[0])) + 20, y0: Math.min(...ground.map(p => p[1])) - 20, y1: Math.max(...ground.map(p => p[1])) + 20 };
// how far in you are, and the spot in the middle of the screen
const chart = { zoom: 1, x: 0, y: 0, scale: 1 };
function drawMap() {
  const c = $('locator-map'), w = edge.x1 - edge.x0, h = edge.y1 - edge.y0, g = c.getContext('2d');
  const fit = Math.min((innerWidth - 40) / w, (innerHeight - (blackout.phase === 'map' ? 250 : 90)) / h);
  c.width = w * fit; c.height = h * fit;
  const zoom = chart.scale = fit * chart.zoom; // screen pixels per metre
  // never slid past the edge of the campus
  const spanX = c.width / zoom / 2, spanY = c.height / zoom / 2;
  chart.x = THREE.MathUtils.clamp(chart.x, edge.x0 + spanX, edge.x1 - spanX);
  chart.y = THREE.MathUtils.clamp(chart.y, edge.y0 + spanY, edge.y1 - spanY);
  const sx = x => (x - chart.x) * zoom + c.width / 2, sy = y => (chart.y - y) * zoom + c.height / 2;
  g.drawImage(map, sx(X0), sy(Y1), (X1 - X0) * zoom, (Y1 - Y0) * zoom);
  const dot = (p, color, r) => { g.beginPath(); g.arc(sx(p.x), sy(p.y), r, 0, 7); g.fillStyle = color; g.fill(); g.strokeStyle = '#000'; g.stroke(); };
  for (const b of combat.bots) if (b.state !== 'dead') dot(b, b.K.tint, b.kind === 'red' ? 5 : 3.5);
  { // key places
    g.font = 'bold 11px system-ui'; g.textAlign = 'center';
    const taken = []; // boxes already written in, so names never sit on each other
    for (const k of M.places.keyRooms || []) {
      const p = { x: k.at[0], y: k.at[1] }, x = sx(p.x), from = sy(p.y);
      const half = g.measureText(k.name).width / 2 + 3;
      const free = y => !taken.some(t => Math.abs(t.x - x) < t.half + half && Math.abs(t.y - y) < 13);
      let y = from - 7;
      for (let i = 1; !free(y) && i < 40; i++) y = from - 7 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 13;
      taken.push({ x, y, half });
      g.strokeStyle = '#c77dff'; g.beginPath(); g.moveTo(x, from); g.lineTo(x, y); g.stroke();
      dot(p, '#c77dff', 3);
      g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText(k.name, x, y); g.fillStyle = '#fff'; g.fillText(k.name, x, y); g.lineWidth = 1;
    }
  }
  const jam = story.jamming;
  if (jam) { // the safe zone the fake signal makes: round the canteen and along Research Street
    const zone = document.createElement('canvas'); zone.width = g.canvas.width; zone.height = g.canvas.height;
    const z = zone.getContext('2d'); z.setTransform(g.getTransform()); // drawn solid apart, then laid on thinly, so the two do not add up
    z.fillStyle = z.strokeStyle = '#53e0ff'; z.lineCap = z.lineJoin = 'round'; z.lineWidth = SAFE.wide * 2 * zoom;
    z.beginPath(); SAFE.street().forEach(([x, y], i) => z[i ? 'lineTo' : 'moveTo'](sx(x), sy(y))); z.stroke();
    z.beginPath(); z.arc(sx(SAFE.canteen.x), sy(SAFE.canteen.y), SAFE.around * zoom, 0, 7); z.fill();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.4; g.drawImage(zone, 0, 0); g.restore();
    dot(jam, '#53e0ff', 6);
    const x = sx(SAFE.canteen.x), y = sy(SAFE.canteen.y) + SAFE.around * zoom - 6;
    g.font = '800 13px system-ui'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#000'; g.strokeText('SAFE ZONE', x, y); g.fillStyle = '#53e0ff'; g.fillText('SAFE ZONE', x, y); g.lineWidth = 1;
  }
  const at = story.blip();
  if (at) dot(at, '#ffd23f', 8);
  dot(player, '#fff', 7);
}
let locating = false;
function openLocator() {
  if (!story.locator) return message('You do not have the locator yet');
  paused = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false);
  locating = true; document.exitPointerLock?.();
  $('menu').hidden = true;
  locator.take(showMap); // out of your pocket first
}
function showMap() {
  $('locator').hidden = false;
  Object.assign(chart, { zoom: 1, x: (edge.x0 + edge.x1) / 2, y: (edge.y0 + edge.y1) / 2 });
  drawMap();
}
// zoom about a point on the map (the middle unless the pointer says otherwise), so that it stays put
function zoomMap(by, px, py) {
  const c = $('locator-map'), dx = (px ?? c.width / 2) - c.width / 2, dy = (py ?? c.height / 2) - c.height / 2;
  const next = THREE.MathUtils.clamp(chart.zoom * by, 1, 8), grow = next / chart.zoom;
  chart.x += dx / chart.scale * (1 - 1 / grow); chart.y -= dy / chart.scale * (1 - 1 / grow);
  chart.zoom = next; drawMap();
}
addEventListener('wheel', e => { // only the full-screen locator zooms: the radar in the corner stays as it is
  if (!locating) return;
  e.preventDefault();
  const by = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)); // ctrl is what a trackpad pinch sends
  const box = $('locator-map').getBoundingClientRect();
  zoomMap(by, e.clientX - box.left - $('locator-map').clientLeft, e.clientY - box.top - $('locator-map').clientTop);
}, { passive: false });
let pressed = null;
$('locator-map').onpointerdown = e => { $('locator-map').setPointerCapture(e.pointerId); pressed = [e.clientX, e.clientY]; };
$('locator-map').onpointerup = e => { // a click, not a drag, picks the place to jump to
  if (!jumping || !pressed || Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) > 5) return;
  const c = $('locator-map');
  const x = chart.x + (e.offsetX - c.width / 2) / chart.scale, y = chart.y - (e.offsetY - c.height / 2) / chart.scale;
  closeLocator(); land(x, y, true); aim(); follow(0, true); message('Jumped');
};
$('locator-map').onpointermove = e => { // drag to look around
  if (!(e.buttons & 1)) return;
  chart.x -= e.movementX / chart.scale; chart.y += e.movementY / chart.scale; drawMap();
};
function closeLocator() {
  if (jumping) { jumping = false; rekey(); } // the locator's own heading again
  $('locator').hidden = true; locating = false; paused = false; lock();
}

addEventListener('keydown', e => {
  if (waiting) { e.preventDefault(); return takeKey(e.code); }
  if ((e.code.startsWith('Arrow') || e.code === 'Space') && !e.target.matches?.('input')) e.preventDefault();
  if (cinema) return sceneKey(e, cinema.skip);
  const code = canon(e.code);
  if (roller.open) return roller.key(e, code);
  if (!$('menu').hidden) return menuKey(e);
  if (blackout.phase === 'map') return !e.repeat && ['Enter', 'Space', 'Escape', 'KeyF', 'KeyL'].includes(e.code) ? blackout.close() : undefined;
  const skip = scene_();
  if (skip) return sceneKey(e, skip);
  const step = ['Equal', 'NumpadAdd'].includes(e.code) ? 1.25 : ['Minus', 'NumpadSubtract'].includes(e.code) ? 0.8 : 0;
  // LANDOWN starts with the locator's key: its next letter puts the map away again
  if (locating && !jumping && cheats.type(e.code)) return closeLocator();
  if (locating) return step ? zoomMap(step) : e.code === 'Escape' || code === 'KeyL' ? closeLocator() : undefined;
  // cheat codes are typed straight into the game
  if (!paused && player.hp > 0 && !canteen.open && !cctv.open && !story.reading && !e.repeat && cheats.type(e.code)) {
    if (!paused && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) keys[code] = true; // still walking
    return;
  }
  if (canteen.open && e.code === 'Escape') return canteen.close();
  if (cctv.open) return cctv.key(e.code); // the cameras keep their own keys
  if (e.code === 'KeyP' || e.code === 'Escape') return e.repeat ? undefined : !paused ? show('Paused', '', 'Resume') : resumeBy(e.code);
  if (canteen.open) return canteen.key(code);
  if (paused || player.hp <= 0) return;
  lock(); // should the mouse have got loose, any key takes it back
  if (story.reading) return ['KeyF', 'Enter', 'Space'].includes(code) && !e.repeat ? story.closeBook() : undefined;
  if (code === 'KeyF' && cheats.on.fly) {
    if (e.repeat) return;
    cheats.on.fly = false; landedAt = performance.now(); touchDown(); return message('Walking');
  }
  if (code === 'KeyE' && !e.repeat) return atMess() && story.kiosk() ? undefined : canteen.enter();
  if (code === 'KeyL') return openLocator();
  if (code === 'KeyI' && !e.repeat) return openRoller();
  if (code === 'KeyF' && !e.repeat) {
    if (cctv.near() && !story.wantsDesk) return openCCTV();
    if (story.prompt() || story.atBin) { story.interact(); if (paused) return; } else doors.use(player);
  }
  if (code === 'KeyC' && !cheats.on.fly) { player.sneaking = !player.sneaking; message(player.sneaking ? 'Sneaking' : 'Standing'); }
  if (code === 'KeyV') view.distance = view.distance < 7 ? 8 : view.distance < 10 ? 12 : 5;
  if (code === 'KeyM') { settings.effects = !settings.effects; setLevel(); panel.show(); message(settings.effects ? 'Sound on' : 'Sound off'); }
  if (code === 'Space' && !e.repeat && !player.air && drop === null) { player.guard = byStairs() ? player.h : null; player.lift = 4.6; player.air = true; player.h += 0.05; }
  if (code === 'KeyQ' && !e.repeat && player.roll <= 0 && player.stamina > 0.25) {
    player.roll = 0.35; player.stamina -= 0.25;
    player.rx = Math.sin(player.facing); player.ry = -Math.cos(player.facing);
  }
  keys[code] = true;
});
addEventListener('keyup', e => { if (e.code === FASTER) fast = false; keys[canon(e.code)] = false; });
// every cutscene: any key skips it, except the one that hurries it along while held
const FASTER = 'KeyF';
let fast = false;
const speed = () => fast ? 4 : 1;
/** How to skip the cutscene playing now, or null if none is. */
function scene_() {
  if (cinema) return cinema.skip;
  if (blackout.phase === 'room') return blackout.skip;
  if (forge.active) return forge.skip;
  if (jammer.active) return jammer.skip;
  if (ambush.active) return ambush.skip;
  if (meal.running) return meal.skip;
  if (locator.busy) return locator.skip;
  return story.playing ? story.skipScene : null;
}
function sceneKey(e, skip) {
  if (e.code === FASTER) fast = true;
  else if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) skip();
}
$('skip').onclick = () => { $('skip').blur(); scene_()?.(); };
addEventListener('blur', () => { firing = aiming = fast = false; Object.keys(keys).forEach(k => keys[k] = false); });

// ---------- mouse look: the pointer is captured while playing, Esc lets it go and pauses ----------
const canvas = renderer.domElement;
const locked = () => document.pointerLockElement === canvas;
let everLocked = false, noLock = false; // where capture is refused outright, dragging looks around instead
const refused = () => { if (!everLocked) noLock = true; };
function lock() { if (!noLock && !escaped && !locked()) canvas.requestPointerLock?.()?.catch?.(refused); }
document.addEventListener('pointerlockerror', refused);
document.addEventListener('pointerlockchange', () => {
  if (locked()) everLocked = true;
  else if (!paused && player.hp > 0 && !cctv.open) show('Paused', '', 'Resume');
});
addEventListener('mousemove', e => {
  if (paused || !(locked() || (noLock && e.buttons))) return;
  const turn = settings.sensitivity / 100;
  view.yaw += e.movementX * 0.0025 * turn;
  const [low, high] = cheats.on.fly ? [-1.35, 1.35] : [-0.2, 1.2]; // in the air you can look right up and down
  view.pitch = THREE.MathUtils.clamp(view.pitch + e.movementY * 0.002 * turn * (settings.invert ? -1 : 1), low, high);
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (paused || player.hp <= 0) return;
  unlockAudio();
  if (story.reading) return story.closeBook();
  if (!locked() && !noLock) return lock();
  if (e.button === 2) aiming = true;
  if (e.button === 0 && !combat.gun.armed) message(owned().length > 1 ? 'Your hands are empty: scroll for a weapon' : 'You have nothing to fight with yet');
  else if (e.button === 0) { face(); firing = true; combat.attack(); }
});
addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2) aiming = false; });
// attacks go where the camera looks
function face() { player.facing = Math.PI - view.yaw; }
// slide along walls as the reference's walker does, climbing steps and stairs
function move(dx, dy) {
  if (drop !== null) return; // no steering through walls on the way down
  const n = Math.ceil(Math.hypot(dx, dy) / 0.15) || 1;
  for (let i = 0; i < n; i++) {
    const q = { x: player.x + dx / n, z: -(player.y + dy / n) };
    campus.world.person = true; campus.world.resolve(q, 0.3, player.h); campus.world.person = false; // closed doors stop you
    if (outside(q.x, -q.z, RADIUS)) return;
    // the amphitheatre stage is a knee-high step: walk straight up onto it
    const climb = Math.hypot(q.x + 111.8, -q.z - 290.7) < 17 ? 0.8 : 0.5;
    // You cannot walk off a ledge (the side of a flight, the back of a landing), only jump off it: slide along it instead
    // on something built, hold your true height as the ground under it rises and falls
    const feet = !player.air && player.h > 0.05 ? Math.max(0, player.h + TH(player.x, -player.y) - TH(q.x, q.z)) : player.h;
    // on or beside a staircase a jump does not carry you over a drop either: there are slots along the walls to fall into
    const ledge = (x, y) => !player.air ? feet - floorAt(x, y, feet, climb) > 0.7
      : player.guard != null && player.guard - floorAt(x, y, player.h, 0.3) > 0.7;
    if (ledge(q.x, -q.z)) {
      if (!ledge(q.x, player.y)) q.z = -player.y;
      else if (!ledge(player.x, -q.z)) q.x = player.x;
      else return;
    }
    player.x = q.x; player.y = -q.z;
    if (!player.air) { const g = floorAt(player.x, player.y, feet, climb); if (Math.abs(g - feet) < climb + 0.05) player.h = g; }
  }
}
/** Are you on a flight of stairs, or right beside one? */
const byStairs = () => campus.world.stairs.some(s => {
  const x = player.x - s.o[0], z = -player.y - s.o[1], a = x * s.e[0] + z * s.e[1], b = x * s.f[0] + z * s.f[1];
  return a > -1 && a < s.w + 1 && b > -1.5 && b < s.l + 1 && player.h > s.y - 0.3 && player.h < s.y + s.H + 0.3;
});
// jumping and falling
function gravity(dt) {
  if (drop !== null) { // straight down to the ground, past any roof or upper floor
    player.lift -= 13 * dt; player.h += player.lift * dt;
    if (player.h <= drop) { player.h = drop; player.lift = 0; player.air = false; drop = null; }
    return;
  }
  const g = floorAt(player.x, player.y, player.h, 0.3);
  if (player.air || player.h > g + 0.04) {
    player.air = true; player.lift -= 13 * dt; player.h += player.lift * dt;
    if (player.h <= g) { player.h = g; player.lift = 0; player.air = false; player.guard = null; }
  } else player.h = g;
}

function update(dt) {
  if (player.hp <= 0) {
    character.pose('die', { once: true }); character.update(dt); combat.update(dt, false); return;
  }
  if (meal.running) { player.safe = -99; meal.update(dt * speed()); serve(dt); story.update(dt); return; } // nothing moves you but the meal
  player.safe += dt;
  if (story.reading) { // bent over the register: nothing moves you, and nothing else is going on
    character.pose('idle'); character.update(dt); story.update(dt); return;
  }
  const side = !!(keys.KeyD || keys.ArrowRight) - !!(keys.KeyA || keys.ArrowLeft);
  const ahead = !!(keys.KeyW || keys.ArrowUp) - !!(keys.KeyS || keys.ArrowDown);
  // turn keyboard input into map directions, relative to where the camera looks
  const sin = Math.sin(view.yaw), cos = Math.cos(view.yaw);
  let dx = side * cos + ahead * sin, dy = ahead * cos - side * sin;
  const len = Math.hypot(dx, dy);
  const running = len > 0 && (keys.ShiftLeft || keys.ShiftRight) && player.stamina > 0;
  if (running) player.sneaking = false;
  player.stamina = THREE.MathUtils.clamp(player.stamina + (running && !cheats.on.fast && !cheats.on.wheels ? -0.16 : 0.16) * dt, 0, 1);

  const skating = cheats.on.wheels && !cheats.on.fly;
  const target = (len ? (running ? RUN : player.sneaking ? SNEAK : WALK) : 0) * Math.max(cheats.on.fast ? 3 : 1, skating ? running ? WHEELS_SHIFT : WHEELS : 1);
  // build up and shed speed instead of starting, stopping and turning on the spot
  const ease = 1 - Math.exp(-dt * (skating ? (len ? 2.5 : 1.6) : len ? 11 : 15)); // on wheels you glide
  player.wx += ((len ? dx / len : 0) * target - player.wx) * ease;
  player.wy += ((len ? dy / len : 0) * target - player.wy) * ease;
  player.speed = Math.hypot(player.wx, player.wy);
  const before = [player.x, player.y];
  if (cheats.on.fly) fly(dt);
  else if (player.roll > 0) {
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
  if (!cheats.on.fly) gravity(dt);
  // ease the true height, not the height above the ground: under built steps the ground itself is lumpy
  const under = TH(player.x, -player.y), top = under + player.h;
  player.top = player.air || player.top === undefined || Math.abs(top - player.top) > 1.5 ? top : player.top + (top - player.top) * (1 - Math.exp(-dt * 12));
  player.shown = player.top - under;
  character.object.position.set(player.x, 0.08, -player.y);
  const gun = combat.gun;
  if (player.roll <= 0 && (firing || aiming || gun.swing > 0)) face();
  character.object.rotation.y = player.facing;
  player.pace += (moved - player.pace) * (1 - Math.exp(-dt * 12));
  player.sprinting = player.pace > (player.sprinting ? 5.6 : 6.4); // two thresholds, so the gait does not flicker
  // on wheels you stand and lean into it, instead of running
  const rolls = skating && !player.air && player.roll <= 0;
  character.wheels(skating ? Math.max(0.001, player.pace) : 0, dt);
  character.object.rotation.order = 'YXZ'; // leaning into it, on wheels or on your boots
  character.object.rotation.x = cheats.on.fly ? Math.min(0.55, Math.hypot(wing.x, wing.z) * 0.01) : rolls ? Math.min(0.22, player.pace * 0.012) : 0;
  player.wheeling = rolls && player.pace > 0.5 ? Math.min(0.8, player.pace / 20) : 0;
  const gait = rolls || cheats.on.fly ? 'idle' : player.air ? 'jump' : player.roll > 0 || (player.sneaking && player.pace < 0.25) ? 'crouch' : player.sprinting ? 'sprint' : player.pace > 0.25 ? 'walk' : 'idle';
  const ranged = gun.armed && gun.kind !== 'bat';
  const armPose = player.roll > 0 ? null : gun.swing > 0 ? ranged ? 'holding-right-shoot' : 'attack-melee-right' : ranged ? 'holding-right' : null;
  character.pose(gait, { speed: gait === 'walk' ? player.pace / 3.4 : gait === 'sprint' ? player.pace / 7 : 1, armPose });
  character.update(dt);
  // the harder you push, the longer the flames and the louder the roar
  const thrust = cheats.on.fly ? (keys.ShiftLeft || keys.ShiftRight ? 1 : wing.length() > 2 || keys.Space ? 0.65 : 0.35) : 0;
  character.boots(thrust, dt); rocket(thrust);
  if (moved > 0.5 && !rolls && !player.air && !player.sneaking && player.roll <= 0 && (player.stride += moved * dt) > 1.3) { player.stride = 0; sound('step'); }
  combat.sightRange = SIGHT - clock.night * 6; // bots see less after dark
  combat.safe = !!story.jamming;
  combat.delay = story.lull;
  combat.update(dt, firing);
  if (!story.camerasOff && cctv.spot(dt)) message('A camera has seen you');
  story.update(dt);
  serve(dt);
  works.update(cheats.on.freeze ? 0 : dt * worldPace(), player);
  if (landing && drop === null && (landing -= dt) <= 0) { landing = 0; sound('step'); story.begin(); }
  if (owned().join() !== had) arm(true);
}
// what you can have in your hand, gone round with the mouse wheel: nothing, and whatever you have got
const owned = () => ['hands', ...(cheats.on.weapons ? Object.keys(ARSENAL) : [story.armed && 'bat', story.blaster && 'blaster'].filter(Boolean))];
let wielded = 'hands', had = '', turned = 0;
/** Put the right thing in your hand. `fresh`: what you own has changed, so take up the newest. */
function arm(fresh) {
  const have = owned();
  if (fresh) wielded = have.length === 1 ? 'hands' : cheats.on.weapons ? 'bat' : have.at(-1);
  had = have.join();
  combat.gun.armed = wielded !== 'hands'; combat.gun.kind = combat.gun.armed ? wielded : 'bat';
  character.hold(combat.gun.armed ? wielded : null);
  $('weapon-icon').innerHTML = ICONS[wielded];
}
addEventListener('wheel', e => {
  if (locating || paused || roller.open || canteen.open || cctv.open || owned().length < 2) return;
  e.preventDefault();
  turned += e.deltaY || e.deltaX;
  if (Math.abs(turned) < 40) return; // one step for a notch, or a short swipe
  const have = owned();
  wielded = have[(have.indexOf(wielded) + Math.sign(turned) + have.length) % have.length];
  turned = 0; arm(); sound('step');
}, { passive: false });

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
  const hall = !cheats.on.fly && (works.inside(player) || works.inStore(player)), indoors = inside && !cheats.on.fly; // the factory is tall: more room for the camera than a corridor
  const distance = indoors ? Math.min(view.distance, 3.4) : hall ? Math.min(view.distance, 6) : aiming ? view.distance * 0.6 : view.distance, pitch = indoors ? Math.min(view.pitch, 0.4) : hall ? Math.min(view.pitch, 0.6) : view.pitch;
  look.set(player.x, base + 1.45, -player.y);
  const clear = clearance(pitch, distance);
  reach = snap || clear < reach ? clear : THREE.MathUtils.damp(reach, clear, 4, dt);
  camera.position.lerpVectors(look, want, reach);
  // pulled in close by a wall: look over your own head instead of into the back of it
  const close = Math.max(0, 3 - reach * distance);
  camera.position.y += close * 0.4; look.y += close * 0.25;
  character.object.visible = reach * distance > 1.9; // otherwise your own head fills the screen
  if (indoors) camera.position.y = Math.min(camera.position.y, base + 2.7);
  else if (hall) camera.position.y = THREE.MathUtils.clamp(camera.position.y, base + 0.3, base + (works.inside(player) && player.h > 3 ? 3.8 : 5.5));
  camera.position.y = Math.max(camera.position.y, TH(camera.position.x, camera.position.z) + 0.3);
  look.y += 0.7; // keeps the crosshair above your head
  camera.lookAt(look);
  const fov = aiming ? 45 : 60;
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov = snap ? fov : THREE.MathUtils.damp(camera.fov, fov, 12, dt); camera.updateProjectionMatrix(); }
}

// turn the camera towards where you are headed, or the nearest direction to it that no wall is in the way of
function aim() {
  const at = story.goal(), want = at ? Math.atan2(at.x - player.x, at.y - player.y) : view.yaw;
  look.set(player.x, TH(player.x, -player.y) + player.h + 1.45, -player.y);
  let best = want, most = -1e9;
  for (let i = 0; i < 16; i++) {
    const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8;
    view.yaw = want + off;
    // open ground behind you counts most: that is where the camera goes
    let behind = 0;
    while (behind < view.distance && !blocked(player.x - Math.sin(view.yaw) * (behind + 0.5), player.y - Math.cos(view.yaw) * (behind + 0.5), 0.3)) behind += 0.5;
    const score = behind / view.distance + clearance(view.pitch, view.distance) - Math.abs(off) * 0.1;
    if (score > most) { most = score; best = view.yaw; }
  }
  view.yaw = best; player.facing = Math.PI - best;
}

// ---------- drawing ----------
// the game runs on a flat plane; lift what it added onto the terrain and floors just while drawing
const lifted = [];
let time = 0;
function render(dt) {
  time += dt * worldPace(); campus.U.time.value = time;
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
  campus.people.update(time, dt * worldPace(), walker.p, camera);
  weather.update(paused ? 0 : dt * worldPace(), camera, inside || works.inside(player) || works.inStore(player));
  for (const o of scene.children) if (o.userData.game && !o.isLight) {
    const mine = o === character.object;
    const level = o.userData.level;
    let floor = player.shown;
    if (!mine) { // held and eased by true height, the same way as yours, so that a flight of steps can be climbed
      const under = TH(o.position.x, o.position.z), was = o.userData.top;
      const from = level || (was === undefined ? 0 : Math.max(0, was - under)); // how high it stood a moment ago
      let top = under + floorAt(o.position.x, -o.position.z, from, level ? 0.5 : 0.8);
      if (was !== undefined && Math.abs(top - was) < 1.5) top = was + (top - was) * (1 - Math.exp(-dt * 12));
      o.userData.top = top; floor = top - under;
    }
    o.position.y += TH(o.position.x, o.position.z) + floor; const up = TH(o.position.x, o.position.z) + floor; lifted.push(o, o.position.y - up);
  }
  renderer.info.reset();
  const exposure = (1 + (inside ? 0.06 : 0) + 0.55 * clock.night) * settings.brightness / 100 * weather.gloom;
  if (!cctv.open) { campus.post.render(exposure, time); cctv.ambient(dt); }
  else if (!cctv.monitor(exposure)) { cctv.close(true); message('Something hit you'); }
  for (let i = 0; i < lifted.length; i += 2) lifted[i].position.y = lifted[i + 1];
  lifted.length = 0;
}

// ---------- radar: the campus drawn once, then cropped around the player ----------
const [X0, X1, Y0, Y1] = BOUNDS;
const FINE = 3; // pixels to a metre in the drawn map, so that it stays sharp zoomed in
const map = document.createElement('canvas'); map.width = (X1 - X0) * FINE; map.height = (Y1 - Y0) * FINE;
{
  const g = map.getContext('2d');
  g.scale(FINE, FINE);
  const path = rings => { g.beginPath(); for (const r of rings) { r.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x - X0, Y1 - y)); g.closePath(); } };
  const line = pts => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x - X0, Y1 - y)); g.stroke(); };
  g.fillStyle = '#3d5236'; g.fillRect(0, 0, X1 - X0, Y1 - Y0);
  g.fillStyle = '#77746c'; for (const polys of Object.values(M.surf)) for (const r of polys) { path(r); g.fill(); }
  g.lineCap = g.lineJoin = 'round';
  for (const r of M.roads) { g.strokeStyle = r.s === 'asphalt' ? '#c9c9c9' : '#98938a'; g.lineWidth = r.w; line(r.p); }
  g.fillStyle = '#b08d70'; for (const b of M.buildings) { path(b.r); g.fill('evenodd'); }
  g.fillStyle = '#3b86b8'; for (const w of M.water) { path([w]); g.fill(); }
  g.strokeStyle = '#2b2b2b'; g.lineWidth = 1.5; for (const w of M.walls) line(w.p);
  g.strokeStyle = '#ff4030'; g.lineWidth = 3; for (const r of M.boundary) line([...r, r[0]]);
  for (const b of M.places.blockades || []) line([b.a, b.b]);
  g.strokeStyle = '#a03a30'; for (const r of M.roads) if (M.places.access?.roads?.includes(roadKey(r))) { g.lineWidth = r.w; line(r.p); }
}
const RW = 240, RH = 170, mini = $('minimap').getContext('2d');
function radar() {
  mini.clearRect(0, 0, RW, RH);
  mini.save();
  mini.translate(RW / 2, RH / 2); mini.rotate(-view.yaw); mini.scale(1.3, 1.3);
  mini.drawImage(map, -(player.x - X0), -(Y1 - player.y), X1 - X0, Y1 - Y0);
  const dot = (p, color, r) => {
    mini.fillStyle = color; mini.strokeStyle = '#000'; mini.beginPath(); mini.arc(p.x - player.x, player.y - p.y, r, 0, 7); mini.fill(); mini.stroke();
  };
  const letter = (p, text, color) => {
    mini.save(); mini.translate(p.x - player.x, player.y - p.y); mini.rotate(view.yaw);
    mini.fillStyle = color; mini.fillRect(-6, -6, 12, 12); mini.fillStyle = '#fff'; mini.font = 'bold 9px system-ui';
    mini.textAlign = 'center'; mini.textBaseline = 'middle'; mini.fillText(text, 0, 1); mini.restore();
  };
  for (const c of canteens) if (distance(c, player) < 80) letter(c, 'C', '#c0392b');
  // bots appear only once they are onto you, until you have the locator
  for (const b of combat.bots) if (b.state !== 'dead' && (story.locator || ['alert', 'chase', 'windup'].includes(b.state)) && Math.abs(b.h - player.h) < 1.8 && distance(b, player) < 60) dot(b, b.K.tint, b.kind === 'red' ? 4 : 2.5);
  const at = story.blip();
  if (at) { // held to the edge of the radar when it is further off than the radar reaches
    const k = Math.min(1, 55 / (distance(at, player) || 1));
    dot({ x: player.x + (at.x - player.x) * k, y: player.y + (at.y - player.y) * k }, '#ffd23f', 4);
  }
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
  $('radar').hidden = !story.locator; // no map until you have the locator
  radar();
  story.marker($('way'), camera);
  $('prompt').textContent = keyText((messDoor.at(player) ? story.messOpen ? 'Locked. Scan at the kiosk' : 'The mess is closed' : '') || story.prompt() || (cctv.near() ? 'Press F to watch the cameras' : '') || (atMess() && story.canAvail ? 'Press I to open your inventory and avail lunch' : canteen.prompt()) || doors.prompt(player));
  $('health').style.width = `${player.hp}%`;
  $('health').style.background = player.hp > 60 ? '#53c653' : player.hp > 30 ? '#ffb020' : '#ff3b30';
  $('health-text').textContent = Math.ceil(player.hp);
  $('stamina').style.width = `${player.stamina * 100}%`;
  $('low').style.opacity = player.hp > 0 && player.hp < 30 ? 0.35 + Math.sin(now / 200) * 0.25 : 0;
  if (now - hudTick < 150) return;
  hudTick = now;
  $('clock').textContent = clock.label;
  walker.p.set(player.x, player.h, -player.y); walker.yaw = player.facing + Math.PI;
  const here = where();
  inside = !!here.inside; placeName = here.n;
  $('place').textContent = works.inside(player) ? `Bot Works · ${['First floor · Assembly line', 'Second floor · Fabrication', 'Third floor · Armoury', 'Fourth floor · Control room'][works.floor(player.h) - 1]}` : works.inStore(player) ? 'Bot Works · Warehouse' : here.inside && here.d ? `${here.n} · ${here.d}` : here.n;
}

const combat = createCombat(scene, player);
const locator = createLocator(renderer);
const { bench } = furnishOffice({ scene, campus, addSolid });
furnishPrintLab({ scene, campus });
const doors = createDoors(scene, campus);
const cctv = createCCTV({ scene, M, renderer, campus, TH, player, you: character.object, combat, off: () => story.camerasOff,
  // the campus map on the control room's wall
  survey(g, w, h) {
    const sw = edge.x1 - edge.x0, sh = edge.y1 - edge.y0, k = Math.min(w / sw, h / sh), ox = (w - sw * k) / 2, oy = (h - sh * k) / 2;
    g.fillStyle = '#07101c'; g.fillRect(0, 0, w, h);
    g.drawImage(map, (edge.x0 - X0) * FINE, (Y1 - edge.y1) * FINE, sw * FINE, sh * FINE, ox, oy, sw * k, sh * k);
    g.fillStyle = '#07101c88'; g.fillRect(0, 0, w, h);
    for (const b of combat.bots) if (b.state !== 'dead') { g.fillStyle = b.K.tint; g.beginPath(); g.arc(ox + (b.x - edge.x0) * k, oy + (edge.y1 - b.y) * k, b.kind === 'red' ? 5 : 3.5, 0, 7); g.fill(); }
    g.fillStyle = '#53e0ff'; g.font = '700 22px system-ui'; g.fillText('CAMPUS · LIVE', 14, 28);
  } });
const story = createStory({ scene, player, M, TH, message, showCards, bench, chits: hideChits(campus), bins: campus.bins,
  standing: area => combat.standing(area), incoming: () => combat.incoming(),
  hunted: () => combat.bots.some(b => ['alert', 'chase', 'windup'].includes(b.state)) });
combat.onDeath = story.drop;
combat.cleared = story.cleared;
const works = createFactory({ scene, campus, TH });
combat.factory = works;
story.floorPlan(floorPlans({ floors: campus.fl, world: campus.w }, [{ key: 'vindhya', name: 'Vindhya', interior: true }])[1]);
const canteens = M.places.canteens;
const canteen = createCanteen({ canteens, player, story, message, clock: { get time() { return clock.time; } },
  pause: () => { paused = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false); document.exitPointerLock?.(); },
  resume: () => { paused = false; lock(); } });
// the rolling inventory: from the game on I, or from the pause menu, and it goes back to whichever it was
let fromMenu = false;
const roller = createRoller({
  list: () => story.holdings,
  closed() {
    if (fromMenu) { $('menu').hidden = false; return; }
    paused = false; lock();
  },
  use(kind) {
    if (fromMenu) $('go').click(); // back into the game first
    if ((kind === 'coupon' || kind === 'card') && atMess()) haveLunch(kind);
    else if (kind === 'coupon') message('Use it at the Bakul Mess');
    else if (kind === 'locator') openLocator();
    else if (kind === 'card') canteen.prompt() ? canteen.enter() : message('Use them at a canteen kiosk');
  },
});
const atMess = () => canteen.prompt().includes('Bakul Mess');
const meal = createMeal({ scene, character, player, camera, view, TH });
function haveLunch(kind) {
  const no = story.cannotDine(kind);
  if (no) return message(no);
  firing = aiming = false; document.body.classList.add('watching');
  meal.start(() => { document.body.classList.remove('watching'); player.safe = -3; story.dine(kind); });
}
function openRoller(menu) {
  fromMenu = !!menu; paused = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false);
  if (menu) $('menu').hidden = true;
  document.exitPointerLock?.(); roller.show();
}
$('b-inventory').onclick = () => openRoller(true);
const kiosks = canteens.map(c => {
  const sign = label(c.n, '#8c2f23dd', c.in ? 280 : 110), post = new THREE.Group(), kiosk = createKiosk(c.n);
  sign.position.y = c.in ? 3.1 : 4.4; post.add(sign, kiosk.group); post.position.set(c.x, 0, -c.y); post.userData.level = c.h; scene.add(post);
  addSolid(c.x, c.y, 0.5);
  return { c, kiosk };
});
function serve(dt) { // only the machines near enough to see are kept moving
  const hour = clock.time * 24;
  const clockText = h => `${Math.floor(h) % 12 || 12}:${String(Math.round(h % 1 * 60)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  for (const { c, kiosk } of kiosks) {
    if (distance(c, player) >= 70) continue;
    const open = !c.hours || c.hours.some(h => hour >= h.from && hour < h.to), next = c.hours && (c.hours.find(h => h.from > hour) || c.hours[0]);
    const mess = c.n === 'Bakul Mess';
    kiosk.update(dt, open, !mess ? 'SCAN ID CARD' : meal.running ? 'DOOR OPEN' : 'ID OR COUPON', next ? `opens ${clockText(next.from)}` : '');
  }
  messDoor.update(dt, player, meal.running && distance(player, meal.door) < 2.4);
}
const messDoor = createMessDoor(scene);
const clock = createDayNight(scene, campus);
const weather = createWeather(scene, campus, clock);
// begin somewhere no patrol can see: the usual start, or the nearest open spot well away from every beat
const quiet = p => combat.squads.every(q => q.points.every(o => distance(o, p) > 30));
const fine = p => quiet(p) && !blocked(p.x, p.y, 0.6);
const base = story.start;
let start = base;
for (let d = 3; !fine(start) && d < 200; d += 3) for (let a = 0; a < 6.28 && !fine(start); a += 0.3) {
  const p = { x: base.x + Math.cos(a) * d, y: base.y + Math.sin(a) * d };
  if (!outside(p.x, p.y, 0.6) && !blocked(p.x, p.y, 0.6) && !campus.solidAt(p.x, p.y) && quiet(p)) start = p;
}
Object.assign(START, start);
const pinned = at.length >= 2 && at.every(Number.isFinite);
if (!pinned) Object.assign(player, story.saved ? story.checkpoint : START);
if (!story.saved) player.hp = story.checkpoint.hp; // hurt from the window
player.h = player.shown = floorAt(player.x, player.y, pinned || !story.saved ? 0 : story.checkpoint.h);
combat.reset();
arm();
story.refresh();
clock.time = story.time / 24; // the story opens at 1 PM, or where you left it
if (!pinned) aim();
clock.update(0, player);
follow(0, true);
$('loading').remove();
document.body.classList.remove('loading');
document.title = M.places.title;
if (story.saved) {
  show(M.places.title, 'Your progress is saved.', 'Continue');
} else {
  newGame = true;
  show(M.places.title, 'Bots have taken over the campus.', 'Play');
}
$('fresh').onclick = () => confirm('Start again from the prologue? Your saved progress will be lost.') && story.restart();
const FRAME = 1000 / 60;
let last = performance.now();
if (!PLANNING) renderer.setAnimationLoop(now => {
  if (document.hidden || now - last < FRAME - 2) return;
  $('skip').hidden = !scene_() || !$('menu').hidden && !cinema;
  if (cinema) { cinema.update(Math.min(0.05, (now - last) / 1000) * speed()); last = now; return; }
  if (!paused || locator.busy || locator.awarding || blackout.phase || forge.active || jammer.active || ambush.active) idle = 0; else if (++idle > 30) { last = now; return; }
  if (!paused && now - last < 250) pace(now - last); // a long gap is a hidden tab, not a slow machine
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
  if (!paused) {
    update(dt); clock.update(dt * worldPace(), player); doors.update(dt, combat.bots);
    if (player.hp > 0 && drop === null && !story.reading && story.tick(clock.time * 24)) {
      timeUp = true; show('TIME’S UP', 'It is dark, and you still do not have the locator.', 'Try again', true);
    }
  }
  follow(dt);
  meal.film();
  story.film(paused ? 0 : dt * speed(), camera, character.object);
  blackout.update(dt * speed(), camera);
  forge.update(dt * speed(), camera);
  jammer.update(paused && !jammer.active ? 0 : dt * speed(), camera);
  ambush.update(dt * speed(), camera);
  hud(now);
  if (!locator.awarding) render(dt); // the achievement has the screen to itself
  locator.draw(dt * speed());
});
// the cameras go off: a look at the dead wall, then the way to the printing lab on the Locator
const blackout = createBlackout({
  cctv, locator, story, chart, drawMap, showMap, you: character.object,
  began() { paused = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false); document.body.classList.add('watching'); },
  ended() { paused = false; document.body.classList.remove('watching'); lock(); },
});
// building the blaster
const forge = createForge({
  scene, TH, story, renderer, you: character.object,
  began() { paused = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false); document.body.classList.add('watching'); },
  ended() { paused = false; document.body.classList.remove('watching'); },
});
// planting the jammer
const jammer = createJammer({
  scene, TH, story, you: character.object,
  began() { paused = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false); document.body.classList.add('watching'); },
  ended() { paused = false; document.body.classList.remove('watching'); },
});
// the replacements arrive, and you run for it
const ambush = createAmbush({
  scene, TH, player, character,
  spots: () => { const at = id => M.places.items.find(o => o.id === id), [x, y] = at(72).at, [px, py] = at(7).at; return { bench: { x, y, h: at(72).h }, hall: { x: px - 2, y: py - 2 } }; },
  began() { paused = true; firing = aiming = false; Object.keys(keys).forEach(k => keys[k] = false); document.body.classList.add('watching'); },
  ended() { paused = false; player.safe = -3; document.body.classList.remove('watching'); },
});
const scenes = { forge, jammer, ambush };
story.onScene = (name, after) => scenes[name] ? scenes[name].start(after) : blackout.start();
// handle for checking the game from the browser console
window.game = { get cinema() { return cinema; }, player, clock, combat, story, view, camera, locate: (x, y) => { walker.p.set(x, floorAt(x, y), -y); return where().n; } };
