// Weapons, robot camps, robot behaviour and everything that flies or sparks.
import * as THREE from 'three';
import { blocked, addSolid, roadSpots } from './world.js';
import { findPath, sees, walkable, nearestFree } from './nav.js';
import { makeActor } from './character.js';
import { sound } from './audio.js';

export const WEAPONS = {
  baton: { label: 'Stun baton', damage: 24, cooldown: 0.45, range: 2.3 },
  blaster: { label: 'Pulse blaster', damage: 12, cooldown: 0.28, mag: 12, reload: 1.6, speed: 34, life: 0.85, pellets: 1, spread: 0, noise: 36 },
  scatter: { label: 'Scatter gun', damage: 9, cooldown: 0.75, mag: 5, reload: 1.7, speed: 28, life: 0.36, pellets: 6, spread: 0.42, noise: 42 },
};
const KINDS = {
  scout:   { hp: 46,  speed: 5.4, walk: 1.8, height: 1.1,  tint: '#ffe066', damage: 10, reach: 1.6, windup: 0.28, rest: 0.6 },
  brute:   { hp: 230, speed: 3.3, walk: 1.3, height: 1.95, tint: '#ff8a75', damage: 38, reach: 2.5, windup: 0.65, rest: 1.0 },
  shooter: { hp: 72,  speed: 3.8, walk: 1.5, height: 1.45, tint: '#8fc7ff', damage: 10, reach: 18,  windup: 0.55, rest: 1.0 },
  relay:   { hp: 280, speed: 0,   walk: 0,   height: 3.2,  damage: 0, reach: 0, windup: 1, rest: 1 },
  boss:    { hp: 2200, speed: 3.4, walk: 1.2, height: 3.6,  tint: '#c77dff', damage: 38, reach: 4.2, windup: 0.9,  rest: 1.0 },
};

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleTo = (a, b) => Math.atan2(b.x - a.x, -(b.y - a.y)); // as a model's rotation.y
const turnToward = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);
export function createCombat(scene, player, say, onDestroy) {
  let rescue = null; // set once the pets exist
  const bots = [], bolts = [], sparks = [];
  const camps = window.MAP.places.camps.map(c => ({ ...c, name: c.n, ...nearestFree(c.x, c.y, 2), cleared: false, active: false }));
  let destroyed = 0, boss = null, bossDown = false, sightRange = 26;
  // roaming patrols all over campus, away from the shelter; they come back some time after being destroyed
  const patrols = roadSpots(130, 1).filter(p => Math.hypot(p.x - window.MAP.places.shelter.x, p.y - window.MAP.places.shelter.y) > 60).map(p => ({ ...p, wait: 0 }));
  function spawnPatrol(slot, i) {
    const kinds = slot.kinds || [['scout', 'scout'], ['scout', 'shooter'], ['shooter', 'shooter'], ['scout', 'brute']][i % 4];
    kinds.forEach((kind, n) => { const b = spawn(kind, slot, n); b.camp = null; b.patrol = slot; });
    slot.wait = 90;
  }

  // ---------- effects ----------
  const sparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
  const boltGeo = new THREE.CapsuleGeometry(0.07, 0.55, 2, 6).rotateX(Math.PI / 2);
  const mats = {};
  const glow = color => mats[color] ||= new THREE.MeshBasicMaterial({ color });
  function burst(x, y, height, color, count, force = 4) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(sparkGeo, glow(color));
      m.position.set(x, height, -y); scene.add(m);
      sparks.push({ m, life: 0.3 + Math.random() * 0.4,
        v: new THREE.Vector3((Math.random() - 0.5) * force, Math.random() * force, (Math.random() - 0.5) * force) });
    }
  }
  function bolt(x, y, angle, speed, life, damage, friendly) {
    const m = new THREE.Mesh(boltGeo, glow(friendly ? '#59f2ff' : '#ff4d4d'));
    m.rotation.y = angle; m.position.set(x, 1, -y); scene.add(m);
    bolts.push({ x, y, vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed, life, damage, friendly, m });
  }

  // ---------- robots ----------
  const ringGeo = new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2);
  const barBack = new THREE.SpriteMaterial({ color: '#111', depthTest: false });
  const barFront = new THREE.SpriteMaterial({ color: '#ff5252', depthTest: false });
  function relayTower() {
    const object = new THREE.Group(), metal = new THREE.MeshLambertMaterial({ color: '#59636e' });
    const lamp = new THREE.MeshBasicMaterial({ color: '#ff4d4d' });
    const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; object.add(m); return m; };
    add(new THREE.CylinderGeometry(0.5, 0.7, 0.4, 8), metal, 0.2);
    add(new THREE.CylinderGeometry(0.09, 0.16, 2.8, 8), metal, 1.6);
    for (const y of [1.5, 2.2, 2.9]) add(new THREE.BoxGeometry(1.3 - y * 0.25, 0.07, 0.07), metal, y);
    const light = add(new THREE.SphereGeometry(0.24, 10, 8), lamp, 3.15);
    let flashing = 0, t = 0;
    return { object, pose() {}, hold() {}, flash() { flashing = 0.12; }, update(dt) {
      t += dt; flashing -= dt; metal.emissive.setScalar(flashing > 0 ? 0.8 : 0); light.visible = t % 1 < 0.6;
    } };
  }
  function spawn(kind, camp, i) {
    const K = KINDS[kind], spread = camp.indoor ? 0.9 : 4, home = nearestFree(camp.x + Math.cos(i * 2.1) * spread, camp.y + Math.sin(i * 2.1) * spread, camp.indoor ? 0.45 : 0.7);
    const actor = kind === 'relay' ? relayTower() : makeActor('robot', K.height, K.tint);
    if (kind === 'shooter') actor.hold('blaster');
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: 0.8 }));
    ring.visible = false;
    const back = new THREE.Sprite(barBack), front = new THREE.Sprite(barFront);
    front.center.set(0, 0.5); back.renderOrder = 1; front.renderOrder = 2;
    back.visible = front.visible = false;
    scene.add(actor.object, ring, back, front);
    bots.push({ kind, K, camp, home: { ...home }, ...home, actor, ring, back, front, hp: K.hp, state: 'patrol', t: Math.random() * 3,
      facing: Math.random() * 6.28, path: [], repath: 0, cool: 0, stun: 0, push: { x: 0, y: 0 }, seen: null, goal: null, cover: null, moving: 0 });
    const bot = bots[bots.length - 1];
    if (kind === 'relay') bot.unsolid = addSolid(bot.x, bot.y, 0.5);
    return bot;
  }
  function removeBot(b) { b.unsolid?.(); scene.remove(b.actor.object, b.ring, b.back, b.front); }

  function reset() {
    bots.forEach(removeBot); bots.length = 0;
    bolts.forEach(b => scene.remove(b.m)); bolts.length = 0;
    boss = null;
    for (const camp of camps) if (camp.active && !camp.cleared) camp.bots.forEach((k, i) => spawn(k, camp, i));
    patrols.forEach(spawnPatrol);
  }
  function activate(camp) {
    camp.active = true;
    if (!camp.cleared) camp.bots.forEach((k, i) => spawn(k, camp, i));
  }
  function spawnBoss() {
    boss = spawn('boss', { x: camps[2].x, y: camps[2].y }, 0);
    boss.camp = null; boss.summons = 2;
  }

  /** Bots that already know where you are, sent to take a freed pet back. */
  function ambush(at, kinds) {
    kinds.forEach((kind, i) => {
      spawn(kind, { x: at.x, y: at.y }, i);
      const b = bots[bots.length - 1];
      b.camp = null; b.state = 'chase'; b.seen = { x: player.x, y: player.y }; b.hunting = true;
    });
  }

  function alert(b, at) {
    if (b.state === 'dead' || b.kind === 'relay') return;
    b.seen = { x: at.x, y: at.y };
    if (b.state === 'patrol' || b.state === 'search') {
      b.state = 'alert'; b.t = 0.4; sound('alert');
      for (const o of bots) if (o !== b && o.state === 'patrol' && distance(o, b) < 16) alert(o, at); // they call their friends
    }
  }
  function noise(at, radius) { for (const b of bots) if (distance(b, at) < radius) alert(b, at); }

  function damage(b, amount, from, knock) {
    if (b.state === 'dead') return;
    b.hp -= amount; b.actor.flash(); sound('hit');
    burst(b.x, b.y, b.K.height * 0.6, '#ffd75e', 8);
    const heavy = b.kind === 'boss' || b.kind === 'relay';
    const d = distance(b, from) || 1, k = heavy ? 0 : knock / (b.kind === 'brute' ? 3 : 1);
    b.push.x = (b.x - from.x) / d * k; b.push.y = (b.y - from.y) / d * k;
    if (!heavy && (b.kind !== 'brute' || amount > 20)) { b.stun = 0.3; b.ring.visible = false; if (b.state === 'windup') { b.state = 'chase'; b.cool = 0.4; } }
    alert(b, player);
    if (b.kind === 'shooter') b.cover = findCover(b);
    if (b.hp > 0) return;
    b.state = 'dead'; b.t = 2.5; destroyed++; sound('destroy');
    burst(b.x, b.y, b.K.height * 0.5, '#ff9a3c', 30, 7);
    b.ring.visible = b.back.visible = b.front.visible = false;
    b.unsolid?.();
    if (b.kind === 'boss') bossDown = true;
    if (b.kind !== 'relay') onDestroy(b);
    if (b.camp && !bots.some(o => o.camp === b.camp && o.state !== 'dead')) {
      b.camp.cleared = true; sound('clear'); say(`${b.camp.name} camp cleared`);
    }
  }

  function findCover(b) {
    for (let r = 3; r <= 12; r += 3) for (let a = 0; a < 6.28; a += 0.5) {
      const p = { x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r };
      if (!blocked(p.x, p.y, 0.6) && !sees(p, player)) return p;
    }
    return null;
  }

  // walk toward a point, using a path when there is something in the way
  function go(b, goal, speed, dt) {
    b.repath -= dt;
    let next = goal;
    if (b.repath <= 0) {
      b.repath = 0.5 + Math.random() * 0.3;
      b.path = walkable(b, goal, 0.45) ? [] : findPath(b, goal);
      while (b.path.length > 1 && walkable(b, b.path[1], 0.45)) b.path.shift(); // cut the grid's zigzags
    }
    while (b.path.length && distance(b, b.path[0]) < 0.8) b.path.shift();
    if (b.path.length) next = b.path[0];
    const d = distance(b, next);
    if (d < 0.15) return;
    const step = Math.min(d, speed * dt), dx = (next.x - b.x) / d * step, dy = (next.y - b.y) / d * step;
    if (!blocked(b.x + dx, b.y, 0.45)) b.x += dx;
    if (!blocked(b.x, b.y + dy, 0.45)) b.y += dy;
    b.facing = turnToward(b.facing, angleTo(b, next), dt * 9);
    b.moving = speed;
  }

  function thinkBoss(b, dt) {
    const d = distance(b, player), alive = player.hp > 0;
    b.moving = 0; b.cool -= dt; b.t -= dt;
    if (b.state === 'patrol') { if (alive && d < 30) alert(b, player); return; }
    if (b.state === 'alert') { b.facing = turnToward(b.facing, angleTo(b, player), dt * 5); if (b.t <= 0) b.state = 'chase'; return; }
    if (!alive || d > 80) { b.state = 'patrol'; return; }
    if (b.summons && b.hp < b.K.hp * b.summons / 3) {
      b.summons--; ambush({ x: b.x, y: b.y }, ['scout', 'shooter']); say('The Overlord calls for help!'); sound('alert');
    }
    if (b.state === 'windup') {
      if (b.attack === 'volley') b.facing = turnToward(b.facing, angleTo(b, player), dt * 3);
      if (b.t > 0) return;
      b.state = 'chase'; b.cool = b.K.rest;
      if (b.attack === 'slam') {
        sound('destroy');
        for (let a = 0; a < 6.28; a += 0.25) burst(b.x + Math.cos(a) * 4, b.y + Math.sin(a) * 4, 0.3, '#c77dff', 3, 4);
        if (distance(b, player) < 5.5) player.hit(b.K.damage, b);
      } else {
        sound('enemyShoot');
        for (let i = -4; i <= 4; i++) {
          const f = b.facing + i * 0.16;
          bolt(b.x + Math.sin(f) * 1.8, b.y - Math.cos(f) * 1.8, f, 14, 1.8, 10, false);
        }
      }
      return;
    }
    if (d < b.K.reach + 0.5 && b.cool <= 0) { b.attack = 'slam'; b.state = 'windup'; b.t = b.K.windup; }
    else if (b.cool <= -1.2 && sees(b, player)) { b.attack = 'volley'; b.state = 'windup'; b.t = 0.8; }
    else if (d > b.K.reach - 1) go(b, player, b.K.speed, dt);
    else b.facing = turnToward(b.facing, angleTo(b, player), dt * 5);
  }

  function think(b, dt) {
    const K = b.K, d = distance(b, player), alive = player.hp > 0;
    if (b.kind === 'boss') return thinkBoss(b, dt);
    if (b.kind === 'relay') { // calls scouts while you are near
      const crew = bots.filter(o => o.camp === b.camp && o.state !== 'dead').length;
      if ((b.t -= dt) <= 0 && alive && d < 35 && crew < 6) {
        b.t = 9; const s = spawn('scout', b.camp, Math.floor(Math.random() * 6)); alert(s, player);
      }
      return;
    }
    const sight = alive && d < 42 && sees(b, player);
    b.moving = 0; b.cool -= dt; b.t -= dt;
    // notice the player: ahead of them within 18 m, or very close in any direction
    const ahead = Math.cos(angleTo(b, player) - b.facing) > 0.2;
    if ((b.state === 'patrol' || b.state === 'search') && sight && (d < (player.sneaking ? 3 : 9) || (d < sightRange * (player.sneaking ? 0.45 : 1) && ahead))) alert(b, player);
    if ((sight || b.hunting && alive && d < 60) && b.state !== 'patrol') b.seen = { x: player.x, y: player.y };

    if (b.state === 'alert') {
      b.facing = turnToward(b.facing, angleTo(b, b.seen), dt * 8);
      if (b.t <= 0) b.state = 'chase';
    } else if (b.state === 'patrol') {
      if (b.t <= 0) { const span = b.patrol?.indoor ? 3 : 12; b.goal = nearestFree(b.home.x + (Math.random() - 0.5) * span, b.home.y + (Math.random() - 0.5) * span, 0.45); b.t = 3 + Math.random() * 4; }
      if (b.goal && distance(b, b.goal) > 0.6) go(b, b.goal, K.walk, dt);
    } else if (b.state === 'chase') {
      if (!alive || distance(b, b.home) > 100) { b.state = 'patrol'; b.t = 0; b.goal = b.home; return; }
      if (b.kind === 'shooter') {
        if (b.cover) {
          go(b, b.cover, K.speed, dt);
          if (distance(b, b.cover) < 0.8 || b.cool < -2) b.cover = null;
        } else if (!sight || d > K.reach) go(b, b.seen, K.speed, dt);
        else if (d < 6) go(b, { x: b.x * 2 - player.x, y: b.y * 2 - player.y }, K.speed, dt);
        else {
          b.facing = turnToward(b.facing, angleTo(b, player), dt * 8);
          if (b.cool <= 0) { b.state = 'windup'; b.t = K.windup; }
        }
      } else if (sight && d < K.reach) {
        b.facing = turnToward(b.facing, angleTo(b, player), dt * 10);
        if (b.cool <= 0) { b.state = 'windup'; b.t = K.windup; }
      } else go(b, b.seen, K.speed, dt);
      if (!sight && distance(b, b.seen) < 1.5) { b.state = 'search'; b.t = 5; }
    } else if (b.state === 'windup') {
      b.facing = turnToward(b.facing, angleTo(b, player), dt * (b.kind === 'brute' ? 2.5 : 6));
      if (b.t <= 0) {
        b.state = 'chase'; b.cool = K.rest;
        if (b.kind === 'shooter') {
          // aim where you are heading, and fire a pair
          const lead = d / 22, aim = angleTo(b, { x: player.x + player.vx * lead, y: player.y + player.vy * lead });
          for (const off of [-0.035, 0.05]) bolt(b.x + Math.sin(aim) * 0.8, b.y - Math.cos(aim) * 0.8, aim + off, 22, 1.3, K.damage, false);
          sound('enemyShoot');
          if (Math.random() < 0.4) b.cover = findCover(b);
        } else {
          sound('swing');
          if (distance(b, player) < K.reach + 0.4 && Math.cos(angleTo(b, player) - b.facing) > 0.4) player.hit(K.damage, b);
        }
      }
    } else if (b.state === 'search') {
      b.facing += dt * 1.6;
      if (b.t <= 0) { b.state = 'patrol'; b.t = 0; }
    }
  }

  function updateBot(b, dt) {
    const h = b.K.height;
    // far away bots are neither drawn nor thought about
    const far = b.state !== 'dead' && b.kind !== 'boss' && distance(b, player) > 100;
    b.actor.object.visible = !far;
    if (far) { b.ring.visible = b.back.visible = b.front.visible = false; b.state = 'patrol'; return; }
    if (b.state === 'dead') {
      b.actor.pose('die', { once: true });
      if (b.t < 0.8) b.actor.object.position.y -= dt * 1.2;
      b.t -= dt;
    } else {
      if (b.stun > 0) { b.stun -= dt; b.moving = 0; } else think(b, dt);
      if (!blocked(b.x + b.push.x * dt, b.y + b.push.y * dt, 0.45)) { b.x += b.push.x * dt; b.y += b.push.y * dt; }
      b.push.x *= Math.exp(-dt * 9); b.push.y *= Math.exp(-dt * 9);
      for (const o of bots) { // don't stand inside each other
        const d = distance(b, o);
        if (o !== b && o.state !== 'dead' && d < 0.9 && d > 0.01) {
          const x = b.x + (b.x - o.x) / d * dt * 2, y = b.y + (b.y - o.y) / d * dt * 2;
          if (!blocked(x, y, 0.45)) { b.x = x; b.y = y; }
        }
      }
      const arm = b.state === 'windup' ? (b.kind === 'shooter' ? 'holding-right-shoot' : 'attack-melee-right')
        : b.kind === 'shooter' && b.state === 'chase' ? 'holding-right' : null;
      // draw a little behind the thinking, so steps, shoves and turns come out rounded
      if (b.sx === undefined || Math.hypot(b.x - b.sx, b.y - b.sy) > 3) { b.sx = b.x; b.sy = b.y; b.sf = b.facing; b.pace = 0; }
      const k = 1 - Math.exp(-dt * 14), px = b.sx, py = b.sy;
      b.sx += (b.x - b.sx) * k; b.sy += (b.y - b.sy) * k;
      b.sf += Math.atan2(Math.sin(b.facing - b.sf), Math.cos(b.facing - b.sf)) * (1 - Math.exp(-dt * 12));
      b.pace += (Math.hypot(b.sx - px, b.sy - py) / dt - b.pace) * (1 - Math.exp(-dt * 8));
      b.running = b.pace > (b.running ? 1.8 : 2.4);
      const gait = b.running ? 'sprint' : b.pace > 0.2 ? 'walk' : 'idle';
      b.actor.pose(gait, { speed: gait === 'walk' ? b.pace / (h * 1.4) : gait === 'sprint' ? b.pace / (h * 2.8) : 1, armPose: arm });
      b.actor.object.position.set(b.sx, 0.08, -b.sy);
      b.actor.object.rotation.y = b.sf;
    }
    b.actor.update(dt);
    b.ring.visible = b.state === 'windup' || b.state === 'alert';
    b.ring.material.color.set(b.state === 'alert' ? '#ffd23f' : '#ff3b30');
    b.ring.position.set(b.sx ?? b.x, 0.16, -(b.sy ?? b.y));
    b.ring.scale.setScalar(b.state !== 'windup' ? 0.8 : b.kind === 'brute' ? 1.8 : b.kind === 'boss' ? (b.attack === 'slam' ? 5.5 : 2.4) : 1);
    const hurt = b.state !== 'dead' && b.hp < b.K.hp;
    b.back.visible = b.front.visible = hurt;
    if (hurt) {
      b.back.position.set(b.sx ?? b.x, h + 0.4, -(b.sy ?? b.y)); b.back.scale.set(1.24, 0.18, 1);
      b.front.position.copy(b.back.position); b.front.center.set(0.6 / Math.max(0.01, 1.2 * b.hp / b.K.hp), 0.5);
      b.front.scale.set(1.2 * b.hp / b.K.hp, 0.12, 1);
    }
  }

  // ---------- the player's weapons ----------
  const gun = { weapon: 'baton', owned: new Set(['baton']), ammo: {}, reserve: {}, reloading: 0, cool: 0, swing: 0, aiming: 0 };
  function unlock(name) { gun.owned.add(name); gun.ammo[name] = WEAPONS[name].mag; gun.reserve[name] ??= 0; }
  function reload() {
    const W = WEAPONS[gun.weapon];
    if (!W.mag || gun.reloading || gun.ammo[gun.weapon] >= W.mag || !gun.reserve[gun.weapon]) return;
    gun.reloading = W.reload; sound('reload');
  }

  /** A pulse that stuns and damages every bot near a point. */
  function emp(at) {
    const d = distance(player, at), k = Math.min(1, 14 / (d || 1));
    const p = { x: player.x + (at.x - player.x) * k, y: player.y + (at.y - player.y) * k };
    burst(p.x, p.y, 0.5, '#7fd8ff', 90, 14); sound('destroy');
    for (const b of bots) if (b.state !== 'dead' && distance(b, p) < 7) {
      damage(b, 20, p, 2);
      if (b.state !== 'dead' && b.kind !== 'relay') { b.stun = b.kind === 'boss' ? 1.5 : 4; b.ring.visible = false; if (b.state === 'windup') b.state = 'chase'; }
    }
  }
  function attack() {
    if (gun.cool > 0 || player.roll > 0) return;
    const W = WEAPONS[gun.weapon];
    if (gun.weapon === 'baton') {
      gun.cool = W.cooldown; gun.swing = 0.35; sound('swing'); noise(player, 7);
      for (const b of bots) if (distance(b, player) < W.range + (b.kind === 'brute' ? 0.4 : b.kind === 'boss' ? 1.6 : 0) &&
          Math.cos(angleTo(player, b) - player.facing) > 0.35) damage(b, W.damage, player, 9);
      return;
    }
    if (gun.reloading) return;
    if (!gun.ammo[gun.weapon]) {
      if (!gun.reserve[gun.weapon]) { gun.cool = 0.8; sound('empty'); say('Out of ammo. Craft more at the workbench.'); }
      return reload();
    }
    gun.ammo[gun.weapon]--; gun.cool = W.cooldown; gun.aiming = 0.8;
    for (let i = 0; i < W.pellets; i++) {
      const f = player.facing + (W.pellets > 1 ? (i / (W.pellets - 1) - 0.5) * W.spread : 0);
      bolt(player.x + Math.sin(f) * 0.7, player.y - Math.cos(f) * 0.7, f, W.speed, W.life, W.damage, true);
    }
    sound('shoot'); noise(player, W.noise);
    if (!gun.ammo[gun.weapon]) reload();
  }

  function update(dt, firing) {
    gun.cool -= dt; gun.swing -= dt; gun.aiming -= dt;
    if (gun.reloading && (gun.reloading -= dt) <= 0) {
      gun.reloading = 0;
      const w = gun.weapon, n = Math.min(WEAPONS[w].mag - gun.ammo[w], gun.reserve[w]);
      gun.ammo[w] += n; gun.reserve[w] -= n;
    }
    patrols.forEach((slot, i) => {
      if (!bots.some(b => b.patrol === slot && b.state !== 'dead') && (slot.wait -= dt) <= 0 && distance(player, slot) > 70) spawnPatrol(slot, i);
    });
    if (firing) attack();

    for (const b of bots) updateBot(b, dt);
    for (let i = bots.length - 1; i >= 0; i--) if (bots[i].state === 'dead' && bots[i].t <= 0) { removeBot(bots[i]); bots.splice(i, 1); }

    for (let i = bolts.length - 1; i >= 0; i--) {
      const s = bolts[i];
      for (let step = 0; step < 4 && s.life > 0; step++) { // small steps so a bolt cannot jump through anything
        s.x += s.vx * dt / 4; s.y += s.vy * dt / 4;
        if (s.friendly) {
          const b = bots.find(b => b.state !== 'dead' && distance(b, s) < (b.kind === 'brute' ? 0.95 : b.kind === 'boss' ? 1.8 : b.kind === 'relay' ? 0.8 : 0.6));
          if (b) { s.life = 0; damage(b, s.damage, player, 3); }
        } else if (player.hp > 0 && distance(player, s) < 0.55) {
          if (player.roll <= 0) { s.life = 0; player.hit(s.damage, s); }
        } else {
          const pet = rescue.followers().find(p => p.state === 'following' && distance(p, s) < 0.45);
          if (pet) { s.life = 0; rescue.hurt(pet, s.damage); }
        }
        if (s.life > 0 && blocked(s.x, s.y, 0.1)) { s.life = 0; burst(s.x, s.y, 1, '#cfd8dc', 5, 2); }
      }
      s.life -= dt; s.m.position.set(s.x, 1, -s.y);
      if (s.life <= 0) { scene.remove(s.m); bolts.splice(i, 1); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt; s.v.y -= 14 * dt; s.m.position.addScaledVector(s.v, dt);
      if (s.life <= 0) { scene.remove(s.m); sparks.splice(i, 1); }
    }
  }

  return {
    addPost: (at, kinds) => patrols.push({ x: at.x, y: at.y, kinds, indoor: true, wait: 0 }),
    patrols, bots, camps, gun, update, attack, reload, reset, activate, spawnBoss, unlock, emp,
    get hunters() { return bots.filter(b => ['alert', 'chase', 'windup'].includes(b.state) && distance(b, player) < 60).length; }, ambush, watch: r => rescue = r,
    get destroyed() { return destroyed; }, set destroyed(n) { destroyed = n; },
    get boss() { return boss; }, get bossDown() { return bossDown; },
    set sightRange(n) { sightRange = n; },
  };
}
