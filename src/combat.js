// Patrol squads: where they walk, how they behave, the player's baton, and everything that flies or sparks.
import * as THREE from 'three';
import { blocked, outside, campus, segmentDistance } from './world.js';
import { findPath, sees, walkable, nearestFree, barred } from './nav.js';
import { makeActor, CADENCE } from './character.js';
import { sound, rolling, stomp } from './audio.js';

export const BATON = { label: 'Cricket bat', damage: 24, cooldown: 0.45, range: 2.3 };
/** Everything the weapons cheat hands you. speed: of what it fires. blast: how far round the hit reaches. stun: seconds. */
export const ARSENAL = {
  bat: BATON,
  blaster: { label: 'Pulse blaster', damage: 30, cooldown: 0.22, speed: 45, range: 30, color: '#53e0ff' },
  breaker: { label: 'Wall breaker', damage: 160, cooldown: 1.2, speed: 28, range: 30, blast: 5, color: '#ff9a3c' },
  emp: { label: 'EMP grenade', damage: 0, cooldown: 1.5, speed: 16, range: 11, blast: 8, stun: 5, color: '#8f7bff' },
};
const REBUILD = 5; // seconds from a loss on the roads to the convoy that makes it good leaving the warehouse
const KINDS = {
  yellow: { hp: 46,  speed: 5.4, walk: 1.8, height: 1.15, tint: '#ffd21f', damage: 10, reach: 1.6, windup: 0.28, rest: 0.6 },
  blue:   { hp: 72,  speed: 3.8, walk: 1.8, height: 1.45, tint: '#2f7bff', damage: 10, reach: 18,  windup: 0.55, rest: 1.0 },
  red:    { hp: 230, speed: 3.3, walk: 1.8, height: 2.4,  tint: '#ff2a1a', damage: 38, reach: 2.6, windup: 0.65, rest: 1.0 },
};
const SQUAD = ['yellow', 'blue', 'yellow']; // one blue for every two yellows
const GUARD = [...SQUAD, 'blue', 'red'];    // the canteens get a second blue and a red giant
// where each member walks, as [metres to the side, metres behind the squad's middle]
const PLACES = [[-1.2, 0], [0, 1.2], [1.2, 0], [-1.2, 2.8], [1.2, 2.8]];
export const SIGHT = 18; // how far a patrol sees ahead
export const JAMS = 90; // metres the jammer reaches: the whole of Research Street from the canteen
// the crowd at a canteen under siege: how many, how far out they reach, how much room is left in the middle, and how soon one is replaced
export const SIEGE = { size: 14, zone: 34, clear: 11, every: 1.5, kinds: ['yellow', 'yellow', 'blue', 'yellow', 'yellow', 'blue', 'red'] };
export const GAP = 37;   // closest two squads' beats may come: more than twice SIGHT, so only one is set off at a time
const PACE = 1.6, BEAT = 22, SHORTEST = 8, GIVE_UP = 60;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleTo = (a, b) => Math.atan2(b.x - a.x, -(b.y - a.y)); // as a model's rotation.y
const turnToward = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);

// ---------- beats: the stretches of street the squads walk up and down ----------
const clear = p => !outside(p.x, p.y, 0.7) && !campus.solidAt(p.x, p.y) && !blocked(p.x, p.y, 0.7);
/** The unbroken walkable runs of a road, as points one metre apart. */
function runs(road) {
  const out = []; let run = [], over = 0;
  for (let i = 1; i < road.length; i++) {
    const [ax, ay] = road[i - 1], [bx, by] = road[i], len = Math.hypot(bx - ax, by - ay);
    for (; over < len; over += 1) {
      const p = { x: ax + (bx - ax) * over / len, y: ay + (by - ay) * over / len };
      if (clear(p) && (!run.length || walkable(run[run.length - 1], p, 0.5))) run.push(p);
      else { if (run.length) out.push(run); run = []; }
    }
    over -= len;
  }
  if (run.length) out.push(run);
  return out;
}
const apart = (points, beats) => points.every(p => beats.every(b => b.points.every(q => distance(p, q) >= GAP)));
/** The longest stretch (up to BEAT metres) of these runs that stays GAP away from every beat so far. */
function stretch(parts, beats) {
  let best = [];
  for (const run of parts) {
    let from = 0;
    for (let i = 0; i <= run.length; i++) {
      const ok = i < run.length && apart([run[i]], beats);
      if (ok && i - from < BEAT) continue;
      const end = ok ? i + 1 : i;
      if (end - from > best.length) best = run.slice(from, end);
      from = i + 1;
    }
  }
  return best.length > SHORTEST ? best : null;
}
/** The bots placed by hand in bots.html: those sharing a group number are a squad, the rest are on their own. */
function placedSquads(marks, squads) {
  const groups = new Map();
  marks.forEach((m, i) => { const key = m.g || `solo ${i}`; groups.set(key, [...groups.get(key) || [], m]); });
  for (const group of groups.values()) {
    const h = group[0].h || 0; // the floor they are on: 0 outdoors
    const posts = group.map(m => {
      const from = barred(m.x, m.y, 0.5, h) ? nearestFree(m.x, m.y, 0.5, h) : { x: m.x, y: m.y };
      const to = m.to ? { x: m.to[0], y: m.to[1] } : from;
      return { from, to, length: distance(from, to) };
    });
    const radius = Math.max(0, ...group.map(m => m.r || 0));
    const centre = { x: posts.reduce((s, p) => s + p.from.x, 0) / posts.length, y: posts.reduce((s, p) => s + p.from.y, 0) / posts.length };
    // every metre or two of everywhere they go, so the player's start can be kept clear of them
    const points = posts.flatMap(p => {
      const n = Math.max(1, Math.ceil(p.length / 2));
      return Array.from({ length: n + 1 }, (_, i) => ({ x: p.from.x + (p.to.x - p.from.x) * i / n, y: p.from.y + (p.to.y - p.from.y) * i / n }));
    });
    for (let a = 0; radius && a < 6.28; a += 0.25) points.push({ x: centre.x + Math.cos(a) * radius, y: centre.y + Math.sin(a) * radius });
    const indoor = group.some(m => m.in), ids = group.map(m => `${m.x},${m.y},${m.h || 0}`);
    squads.push({ indoor, ids, posts, points, radius, centre, h, kinds: group.map(m => m.t), name: `Squad ${squads.length + 1}`, start: 0, way: 1 });
  }
}
/**
 * Line patrols walking side by side (roughly parallel and within 30 m) go opposite ways. Each such group keeps one
 * rhythm: a full length takes the same time for all of them, and neighbours start from opposite ends.
 */
function opposeNeighbours(squads) {
  const lines = squads.filter(q => !q.radius && q.posts?.every(p => p.length > 1)).map(q => {
    const mean = key => ({ x: q.posts.reduce((s, p) => s + p[key].x, 0) / q.posts.length, y: q.posts.reduce((s, p) => s + p[key].y, 0) / q.posts.length });
    const a = mean('from'), b = mean('to'), length = distance(a, b);
    return { q, a, b, length, ux: (b.x - a.x) / length, uy: (b.y - a.y) / length };
  });
  /** How far apart two lines run, or Infinity if they are not side by side. */
  const gap = (m, n) => {
    if (m.q.h !== n.q.h) return Infinity;
    if (Math.abs(m.ux * n.ux + m.uy * n.uy) < 0.94) return Infinity; // more than 20 degrees apart
    const along = p => (p.x - m.a.x) * m.ux + (p.y - m.a.y) * m.uy;
    const s0 = along(n.a), s1 = along(n.b), overlap = Math.min(m.length, Math.max(s0, s1)) - Math.max(0, Math.min(s0, s1));
    if (overlap < 0.3 * Math.min(m.length, n.length)) return Infinity;
    const mx = (n.a.x + n.b.x) / 2 - m.a.x, my = (n.a.y + n.b.y) / 2 - m.a.y, off = Math.abs(mx * m.uy - my * m.ux);
    return off <= 30 ? off : Infinity;
  };
  const left = new Set(lines);
  for (const root of lines) {
    if (!left.delete(root)) continue;
    const group = [{ line: root, way: 1 }]; // way: which way it sets off, measured along the first one
    for (;;) { // take in the closest neighbour of the group each time, facing against it
      let best = null;
      for (const g of group) for (const n of left) { const d = gap(g.line, n); if (d < (best?.d ?? Infinity)) best = { d, n, way: -g.way }; }
      if (!best) break;
      left.delete(best.n); group.push({ line: best.n, way: best.way });
    }
    if (group.length < 2) continue;
    const span = Math.max(...group.map(g => g.line.length));
    for (const { line, way } of group) {
      line.q.span = span;
      line.q.phase = Math.sign(line.ux * root.ux + line.uy * root.uy) === way ? 0 : 1; // 1: starts at the far end
    }
  }
}
/** Roaming squads stroll to one spot after another inside their circle, as a body. */
function roam(q, dt) {
  const { centre, radius, offset } = q;
  if (!q.goal || distance(offset, q.goal) < 0.3) {
    q.goal = null;
    for (let tries = 0; tries < 8 && !q.goal; tries++) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * radius, next = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      const from = { x: centre.x + offset.x, y: centre.y + offset.y }, to = { x: centre.x + next.x, y: centre.y + next.y };
      if (!barred(to.x, to.y, 0.6, q.h) && walkable(from, to, 0.5, q.h)) q.goal = next;
    }
    return;
  }
  const d = distance(offset, q.goal), step = Math.min(d, PACE * dt);
  offset.x += (q.goal.x - offset.x) / d * step; offset.y += (q.goal.y - offset.y) / d * step;
}
/** One guard squad at each cluster of canteens. */
function canteenBeats(beats) {
  const groups = [];
  for (const c of window.MAP.places.canteens) {
    const g = groups.find(g => g.list.some(o => distance(o, c) < 70));
    if (g) g.list.push(c); else groups.push({ list: [c] });
  }
  for (const g of groups) {
    const mid = { x: g.list.reduce((s, c) => s + c.x, 0) / g.list.length, y: g.list.reduce((s, c) => s + c.y, 0) / g.list.length };
    let best = null;
    for (let r = 0; r <= 30 && !best; r += 3) for (let a = 0; a < 6.28 && !best; a += 0.5) {
      const from = { x: mid.x + Math.cos(a) * r, y: mid.y + Math.sin(a) * r };
      for (let turn = 0; turn < 3.14 && !best; turn += 0.4) {
        const to = { x: from.x + Math.cos(turn) * 14, y: from.y + Math.sin(turn) * 14 };
        const points = Array.from({ length: 15 }, (_, i) => ({ x: from.x + (to.x - from.x) * i / 14, y: from.y + (to.y - from.y) * i / 14 }));
        if (points.every(clear) && walkable(from, to, 0.7) && apart(points, beats)) best = points;
      }
    }
    const name = g.list.map(c => c.n).join(', ');
    if (best) beats.push({ points: best, kinds: GUARD, name, canteen: true, start: 0, way: 1 });
    else console.warn(`no room for a guard squad at ${name}`);
  }
}
/** Two squads on every street that has room, walking opposite ways on stretches far apart. */
function streetBeats(beats) {
  const length = p => p.reduce((s, v, i) => i ? s + Math.hypot(v[0] - p[i - 1][0], v[1] - p[i - 1][1]) : 0, 0);
  const streets = window.MAP.roads.filter(r => ['service', 'residential', 'pedestrian', 'track'].includes(r.k) && r.s !== 'dirt')
    .map(r => ({ parts: runs(r.p), length: length(r.p) }))
    .filter(s => s.length >= 60 && s.parts.reduce((n, p) => n + p.length, 0) >= 40)
    .sort((a, b) => b.length - a.length);
  // every street gets its first squad, from one half, before any gets its second, from the other
  streets.forEach((s, i) => {
    const all = s.parts.flat(), middle = all.length / 2;
    let n = 0;
    s.halves = [[], []];
    for (const run of s.parts) { const cutAt = Math.max(0, Math.min(run.length, Math.ceil(middle - n))); s.halves[0].push(run.slice(0, cutAt)); s.halves[1].push(run.slice(cutAt)); n += run.length; }
    s.squads = 0; s.name = `Street ${i + 1}`;
  });
  for (const half of [0, 1]) for (const s of streets) {
    const points = stretch(s.halves[half], beats);
    if (!points) continue;
    beats.push({ points, kinds: SQUAD, name: s.name, start: half ? points.length - 1 : 0, way: half ? -1 : 1 });
    s.squads++;
  }
  return streets;
}
const pointOn = (points, s) => {
  const i = Math.max(0, Math.min(points.length - 2, Math.floor(s))), t = Math.max(0, Math.min(1, s - i)), a = points[i], b = points[i + 1];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
};

const MARCH = 9, MARCH_TIME = 27; // on the way out from the factory: at least this many metres a second, and never longer than this many seconds

export function createCombat(scene, player) {
  const bots = [], bolts = [], sparks = [], squads = [];
  let clock = 0; // seconds of patrolling, for the squads that keep time together
  let frozen = false, pace = 1; // cheats: bots stopped dead, or everything of theirs slowed down
  const allies = []; // a cheat: bots that walk with you and fight the others. Nothing can hurt them
  let joined = false;
  let armour = false, slowmo = 0; // a cheat: whatever touches you blows up, and you get to watch
  const shots = []; // what your own weapons have fired
  let destroyed = 0, sightRange = SIGHT;
  // bots placed in bots.html replace the automatic patrols
  const marks = window.MAP.bots || [];
  let streets = [];
  if (marks.length) { placedSquads(marks, squads); opposeNeighbours(squads); }
  else { canteenBeats(squads); streets = streetBeats(squads); }
  const squadsOnStreets = streets.map(s => s.squads);

  // ---------- effects ----------
  const sparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
  const boltGeo = new THREE.CapsuleGeometry(0.07, 0.55, 2, 6).rotateX(Math.PI / 2);
  const mats = {};
  const glow = color => mats[color] ||= new THREE.MeshBasicMaterial({ color });
  function burst(x, y, height, color, count, force = 4, level = 0) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(sparkGeo, glow(color));
      m.position.set(x, height, -y); m.userData.level = level; scene.add(m);
      sparks.push({ m, life: 0.3 + Math.random() * 0.4,
        v: new THREE.Vector3((Math.random() - 0.5) * force, Math.random() * force, (Math.random() - 0.5) * force) });
    }
  }
  function bolt(x, y, angle, speed, life, damage, h) {
    const m = new THREE.Mesh(boltGeo, glow('#ff4d4d'));
    m.rotation.y = angle; m.position.set(x, 1, -y); m.userData.level = h; scene.add(m);
    bolts.push({ x, y, h, vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed, life, damage, m });
  }

  // ---------- the red giants' ground slam: a ring of force runs out along the floor, and only a jump clears it ----------
  const SLAM = { from: 6.5, windup: 1.0, every: 7, speed: 9, to: 8, damage: 30 };
  const waveGeo = new THREE.CylinderGeometry(1, 1, 0.45, 56, 1, true), waves = [];
  function shock(x, y, h) {
    const m = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({ color: '#ff5a2a', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.position.set(x, 0.3, -y); m.userData.level = h; scene.add(m);
    waves.push({ x, y, h, r: 0.6, hit: false, m });
    burst(x, y, 0.3, '#ffb060', 22, 6, h); sound('destroy');
  }
  function spread(dt) {
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.r += SLAM.speed * dt;
      w.m.scale.set(w.r, 1, w.r); w.m.material.opacity = 0.85 * (1 - w.r / SLAM.to / 1.2);
      if (!w.hit && !player.air && Math.abs(w.h - (player.h || 0)) < 1.2 && Math.abs(distance(player, w) - w.r) < 0.6 && sees(w, player)) { w.hit = true; player.hit(SLAM.damage, w); }
      if (w.r >= SLAM.to) { scene.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); }
    }
  }

  // ---------- robots ----------
  const ringGeo = new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2);
  const barBack = new THREE.SpriteMaterial({ color: '#111', depthTest: false });
  const barFront = new THREE.SpriteMaterial({ color: '#ff5252', depthTest: false });
  // where member n of a squad should be now
  function place(squad, n) {
    if (squad.radius) { // keeping its place in the squad as the squad roams
      const p = squad.posts[n], x = p.from.x + squad.offset.x, y = p.from.y + squad.offset.y;
      const at = barred(x, y, 0.45, squad.h) ? { x: squad.centre.x + squad.offset.x, y: squad.centre.y + squad.offset.y } : { x, y };
      return { x, y, at };
    }
    if (squad.posts) { // to and fro between its two marks, or standing on the one
      // side by side patrols run on one shared clock, so they never drift into step with each other
      const p = squad.posts[n], span = squad.span || p.length;
      const u = span ? (((squad.span ? clock : squad.s) * PACE) / span + (squad.phase || 0)) % 2 : 0, t = u > 1 ? 2 - u : u;
      const spot = { x: p.from.x + (p.to.x - p.from.x) * t, y: p.from.y + (p.to.y - p.from.y) * t };
      return { ...spot, at: spot };
    }
    const [side, back] = PLACES[n], way = squad.way;
    const at = pointOn(squad.points, squad.s - way * back), next = pointOn(squad.points, squad.s - way * back + 1), prev = pointOn(squad.points, squad.s - way * back - 1);
    const dx = next.x - prev.x, dy = next.y - prev.y, d = Math.hypot(dx, dy) || 1;
    return { x: at.x - dy / d * side, y: at.y + dx / d * side, at };
  }
  function spawn(squad, n, from) {
    if (squad.indoor && cleared(squad.ids[n])) return; // broken indoors: broken for good
    const kind = squad.kinds[n], K = KINDS[kind], spot = place(squad, n);
    let home = barred(spot.x, spot.y, 0.45, squad.h) ? { x: spot.at.x, y: spot.at.y } : { x: spot.x, y: spot.y };
    const route = from ? factory.route(home) : null;
    const rush = route ? Math.max(MARCH, route.reduce((sum, p, i) => sum + distance(i ? route[i - 1] : from, p), 0) / MARCH_TIME) : MARCH;
    if (from) home = from;
    const actor = makeActor('robot', K.height, K.tint);
    if (kind === 'blue') actor.hold('rail');
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: 0.8 }));
    ring.visible = false;
    const bar = new THREE.Sprite(barBack), front = new THREE.Sprite(barFront);
    front.center.set(0, 0.5); bar.renderOrder = 1; front.renderOrder = 2;
    bar.visible = front.visible = false;
    scene.add(actor.object, ring, bar, front);
    for (const o of [actor.object, ring, bar, front]) o.userData.level = squad.h || 0;
    bots.push({ id: squad.ids?.[n], indoor: !!squad.indoor, route, rush, stuck: 0, kind, K, squad, n, h: squad.h || 0, ...home, actor, ring, back: bar, front, hp: K.hp, state: route ? 'march' : 'patrol', t: 0,
      facing: Math.random() * 6.28, path: [], repath: 0, cool: 0, stun: 0, push: { x: 0, y: 0 }, seen: null, cover: null, moving: 0 });
  }
  function spawnSquad(squad) {
    squad.s = squad.start; squad.way = squad.startWay; squad.wait = REBUILD; squad.offset = { x: 0, y: 0 }; squad.goal = null;
    squad.kinds.forEach((_, n) => spawn(squad, n));
  }
  squads.forEach(q => q.startWay = q.way);
  // Losses on the roads are made good out of the warehouse: a few seconds after the first one, everything that is
  // missing by then, from whatever squads, sets out as one convoy. What the warehouse cannot supply waits for the next.
  let factory = null, cleared = () => false, due = REBUILD, release = 0;
  const convoy = []; // [squad, member], taken out of stock and not yet through the door
  // a jammer keeps the call for replacements from getting out of the streets around it
  let jam = null;
  const jammed = q => {
    if (!jam) return false;
    const post = q.posts?.[0];
    const at = q.radius ? q.centre : post ? { x: (post.from.x + post.to.x) / 2, y: (post.from.y + post.to.y) / 2 } : q.points[q.points.length >> 1];
    return distance(at, jam) < JAMS;
  };
  // Until the fake signal is out, a canteen under siege never runs short of bots. It is manned from the start, and
  // once you have struck there, what comes to make up the numbers comes after you.
  let siege = null, manned = false, next = 0, heat = 0;
  const besiegers = [];
  function ground() { // somewhere to stand about the canteen, not on top of you
    for (let tries = 0; tries < 40; tries++) {
      const a = Math.random() * 6.28, r = SIEGE.clear + Math.random() * (SIEGE.zone - SIEGE.clear - 6);
      const p = { x: siege.x + Math.cos(a) * r, y: siege.y + Math.sin(a) * r };
      if (!barred(p.x, p.y, 0.6, 0) && distance(p, player) > 16) return p;
    }
    return null;
  }
  function reinforce(hunting) {
    const at = ground();
    if (!at) return;
    const kind = SIEGE.kinds[besiegers.length % SIEGE.kinds.length];
    let q = besiegers.find(q => !bots.some(b => b.squad === q && b.state !== 'dead')); // a place that has fallen empty
    if (!q) { if (besiegers.length >= SIEGE.size) return; besiegers.push(q = { kinds: [kind], name: 'Siege', h: 0, s: 0, start: 0, way: 1 }); }
    q.posts = [{ from: at, to: at, length: 0 }];
    spawn(q, 0);
    if (hunting) alert(bots[bots.length - 1], player);
  }
  function lay(dt) {
    if (!siege) return;
    if (!manned) { manned = true; for (let i = 0; i < SIEGE.size; i++) reinforce(false); }
    heat -= dt;
    const here = distance(player, siege) < SIEGE.zone && player.hp > 0;
    const alive = bots.filter(b => besiegers.includes(b.squad) && b.state !== 'dead');
    if (here && alive.some(b => !['patrol', 'search'].includes(b.state))) heat = 8;
    if (!here || heat <= 0) next = SIEGE.every;
    if (alive.length < SIEGE.size && (next -= dt) <= 0) { next = SIEGE.every; reinforce(here && heat > 0); }
  }
  function dispatch(dt) {
    if (!factory) return;
    if (convoy.length) { // they leave in pairs, close behind one another
      if ((release -= dt) > 0) return;
      release = 0.3;
      convoy.splice(0, 2).forEach(([squad, n], i) => spawn(squad, n, { x: factory.gate.x, y: factory.gate.y + (i ? -0.7 : 0.7) }));
      return;
    }
    const missing = [];
    for (const q of squads) {
      if (q.indoor || jammed(q)) continue; // indoors, broken is broken; jammed, no call gets out
      const here = new Set();
      for (const b of bots) if (b.squad === q && b.state !== 'dead') here.add(b.n);
      if (!here.size) { q.s = q.start; q.way = q.startWay; q.offset = { x: 0, y: 0 }; q.goal = null; } // a whole squad starts its beat afresh
      q.kinds.forEach((_, n) => { if (!here.has(n)) missing.push([q, n]); });
    }
    if (!missing.length) { due = REBUILD; return; }
    if ((due -= dt) > 0) return;
    due = REBUILD; release = 0;
    convoy.push(...missing.filter(([q, n]) => factory.take([q.kinds[n]])));
  }
  const after = b => b.route ? 'march' : 'patrol'; // what it goes back to once it loses you
  function removeBot(b) { scene.remove(b.actor.object, b.ring, b.back, b.front); }

  function reset() {
    dismiss();
    bots.forEach(removeBot); bots.length = 0; convoy.length = 0; due = REBUILD;
    bolts.forEach(b => scene.remove(b.m)); bolts.length = 0;
    waves.forEach(w => scene.remove(w.m)); waves.length = 0;
    squads.forEach(spawnSquad);
    besiegers.length = 0; manned = false; heat = 0;
  }

  // a bot that notices you tells its own squad, and nobody else
  function alert(b, at) {
    if (b.state === 'dead' || player.unseen) return; // not even a blow tells them where you are
    b.seen = { x: at.x, y: at.y };
    if (!['patrol', 'search', 'march'].includes(b.state)) return;
    for (const o of bots) if (o.squad === b.squad && ['patrol', 'search', 'march'].includes(o.state) && !(o.state === 'march' && distance(o, b) > 30)) { o.state = 'alert'; o.t = 0.4; o.seen = { ...b.seen }; }
    sound('alert');
  }
  /** Something has seen you at `at`: the bots about that floor come to look. */
  function alarm(at, radius) { for (const b of bots) if (Math.abs(b.h - at.h) < 1.8 && distance(b, at) < radius) alert(b, at); }
  const sameFloor = b => Math.abs(b.h - (player.h || 0)) < 1.8;
  function noise(at, radius) { for (const b of bots) if (sameFloor(b) && distance(b, at) < radius) alert(b, at); }

  function damage(b, amount, from, knock) {
    if (b.state === 'dead') return;
    b.hp -= amount; b.actor.flash(); sound('hit');
    burst(b.x, b.y, b.K.height * 0.6, '#ffd75e', 8, 4, b.h);
    const d = distance(b, from) || 1, k = knock / (b.kind === 'red' ? 3 : 1);
    b.push.x = (b.x - from.x) / d * k; b.push.y = (b.y - from.y) / d * k;
    if (b.kind !== 'red') { b.stun = 0.3; b.ring.visible = false; if (b.state === 'windup') { b.state = 'chase'; b.cool = 0.4; } }
    alert(b, player);
    if (b.kind === 'blue') b.cover = findCover(b);
    if (b.hp > 0) return;
    if (besiegers.includes(b.squad)) heat = 20; // one down: the others are sent for
    b.state = 'dead'; b.t = 2.5; destroyed++; sound('destroy'); onDeath?.(b);
    burst(b.x, b.y, b.K.height * 0.5, '#ff9a3c', 30, 7, b.h);
    b.ring.visible = b.back.visible = b.front.visible = false;
  }

  function findCover(b) {
    for (let r = 3; r <= 12; r += 3) for (let a = 0; a < 6.28; a += 0.5) {
      const p = { x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, h: b.h };
      if (!barred(p.x, p.y, 0.6, b.h) && !sees(p, player)) return p;
    }
    return null;
  }

  // walk toward a point, using a path when there is something in the way
  function go(b, goal, speed, dt) {
    b.repath -= dt;
    let next = goal;
    if (b.repath <= 0) {
      b.repath = 0.5 + Math.random() * 0.3;
      b.path = walkable(b, goal, 0.45, b.h) ? [] : findPath(b, goal, 7000, b.h);
      while (b.path.length > 1 && walkable(b, b.path[1], 0.45, b.h)) b.path.shift(); // cut the grid's zigzags
    }
    while (b.path.length && distance(b, b.path[0]) < 0.8) b.path.shift();
    if (b.path.length) next = b.path[0];
    const d = distance(b, next);
    if (d < 0.15) return;
    const step = Math.min(d, speed * dt), dx = (next.x - b.x) / d * step, dy = (next.y - b.y) / d * step;
    if (!barred(b.x + dx, b.y, 0.45, b.h)) b.x += dx;
    if (!barred(b.x, b.y + dy, 0.45, b.h)) b.y += dy;
    b.facing = turnToward(b.facing, angleTo(b, next), dt * 9);
    b.moving = speed;
  }

  function think(b, dt) {
    const K = b.K, d = distance(b, player), alive = player.hp > 0;
    const sight = alive && !player.unseen && d < 42 && sees(b, player);
    b.moving = 0; b.cool -= dt; b.t -= dt;
    // notice the player: ahead of them within sightRange, or very close in any direction
    const ahead = Math.cos(angleTo(b, player) - b.facing) > 0.2;
    if (['patrol', 'search', 'march'].includes(b.state) && sight && (d < (player.sneaking ? 3 : 7) || (d < sightRange * (player.sneaking ? 0.45 : 1) && ahead))) alert(b, player);
    if (sight && b.state !== 'patrol' && b.state !== 'march') b.seen = { x: player.x, y: player.y };

    if (b.state === 'alert') {
      b.facing = turnToward(b.facing, angleTo(b, b.seen), dt * 8);
      if (b.t <= 0) b.state = 'chase';
    } else if (b.state === 'patrol') {
      // fall in with the squad, hurrying if left behind
      const goal = place(b.squad, b.n), far = distance(b, goal);
      const to = barred(goal.x, goal.y, 0.45, b.h) ? goal.at : goal;
      if (far > 0.25) go(b, to, Math.min(K.walk + 1.5, PACE + (far - 0.5)), dt);
    } else if (b.state === 'march') {
      // on to the next point of the route; one it cannot reach is given up on
      if (distance(b, b.route[0]) < 1.5 || (b.stuck += dt) > 6) { b.route.shift(); b.stuck = 0; }
      if (!b.route.length) { b.route = null; b.state = 'patrol'; } else go(b, b.route[0], b.rush, dt);
    } else if (b.state === 'chase') {
      const post = b.squad.posts?.[b.n], from = post ? post.from : b.squad.points[0], to = post ? post.to : b.squad.points.at(-1);
      const lost = b.route ? d > 30 : segmentDistance(b.x, b.y, from.x, from.y, to.x, to.y) > GIVE_UP + (b.squad.radius || 0);
      if (!alive || lost || player.unseen) { b.state = after(b); return; }
      if (b.kind === 'blue') {
        if (b.cover) {
          go(b, b.cover, K.speed, dt);
          if (distance(b, b.cover) < 0.8 || b.cool < -2) b.cover = null;
        } else if (!sight || d > K.reach) go(b, b.seen, K.speed, dt);
        else if (d < 6) go(b, { x: b.x * 2 - player.x, y: b.y * 2 - player.y }, K.speed, dt);
        else {
          b.facing = turnToward(b.facing, angleTo(b, player), dt * 8);
          if (b.cool <= 0) { b.state = 'windup'; b.t = K.windup; }
        }
      } else if (b.kind === 'red' && sight && d < SLAM.from && b.cool <= 0 && clock >= (b.slamAt || 0)) {
        b.state = 'windup'; b.t = SLAM.windup; b.slam = true; // up it goes: be ready to jump
      } else if (sight && d < K.reach) {
        b.facing = turnToward(b.facing, angleTo(b, player), dt * 10);
        if (b.cool <= 0) { b.state = 'windup'; b.t = K.windup; }
      } else go(b, b.seen, K.speed, dt);
      if (!sight && distance(b, b.seen) < 1.5) { b.state = 'search'; b.t = 5; }
    } else if (b.state === 'windup') {
      b.facing = turnToward(b.facing, angleTo(b, player), dt * (b.kind === 'red' ? 2.5 : 6));
      if (b.t <= 0) {
        b.state = 'chase'; b.cool = K.rest;
        if (b.slam) { b.slam = false; b.slamAt = clock + SLAM.every; shock(b.x, b.y, b.h); }
        else if (b.kind === 'blue') {
          // aim where you are heading, and fire a pair
          const lead = d / 22, aim = angleTo(b, { x: player.x + player.vx * lead, y: player.y + player.vy * lead });
          for (const off of [-0.035, 0.05]) bolt(b.x + Math.sin(aim) * 0.8, b.y - Math.cos(aim) * 0.8, aim + off, 22, 1.3, K.damage, b.h);
          sound('enemyShoot');
          if (Math.random() < 0.4) b.cover = findCover(b);
        } else {
          sound('swing');
          if (distance(b, player) < K.reach + 0.4 && Math.cos(angleTo(b, player) - b.facing) > 0.4) player.hit(K.damage, b);
        }
      }
    } else if (b.state === 'search') {
      b.facing += dt * 1.6;
      if (b.t <= 0) b.state = after(b);
    }
  }

  // ---------- bots on your side ----------
  function dismiss() { allies.forEach(a => scene.remove(a.actor.object)); allies.length = 0; }
  function beside(a, n) { // out on your flanks, where they do not block the view
    const back = [[-2.2, 0.4], [2.2, 0.4], [-3, -1.8]][n], sin = Math.sin(player.facing), cos = Math.cos(player.facing);
    return { x: player.x - sin * back[1] + cos * back[0], y: player.y + cos * back[1] + sin * back[0] };
  }
  function recruit(n) {
    const kind = SQUAD[n], K = KINDS[kind], actor = makeActor('robot', K.height, '#2fe07a');
    scene.add(actor.object);
    allies.push({ n, K, actor, x: player.x, y: player.y, h: player.h || 0, facing: 0, path: [], repath: 0, cool: 0, moving: 0 });
  }
  function march(dt) {
    if (!joined) return;
    if (!allies.length) SQUAD.forEach((_, n) => recruit(n));
    for (const a of allies) {
      // lost, or left on another floor: they turn up beside you again
      if (!player.air && (Math.abs(a.h - (player.h || 0)) > 1.8 || distance(a, player) > 30)) {
        const spot = beside(a, a.n), at = barred(spot.x, spot.y, 0.45, player.h) ? player : spot;
        a.x = at.x; a.y = at.y; a.h = player.h || 0; a.path = [];
      }
      a.cool -= dt; a.moving = 0;
      let foe = null, near = 20;
      for (const b of bots) {
        const d = distance(a, b);
        if (b.state !== 'dead' && Math.abs(b.h - a.h) < 1.8 && d < near && distance(b, player) < 24 && sees(a, b)) { foe = b; near = d; }
      }
      const px = a.x, py = a.y;
      if (foe && near > 1.7) go(a, foe, 5.5, dt);
      else if (foe) {
        a.facing = turnToward(a.facing, angleTo(a, foe), dt * 10);
        if (a.cool <= 0) { a.cool = 0.9; sound('swing'); damage(foe, 18, a, 5); }
      } else {
        const spot = beside(a, a.n), far = distance(a, spot);
        if (far > 0.6) go(a, spot, Math.min(9, 1 + far * 2), dt);
      }
      const speed = Math.hypot(a.x - px, a.y - py) / dt;
      a.actor.pose(speed > 2.4 ? 'sprint' : speed > 0.2 ? 'walk' : 'idle', { armPose: a.cool > 0.55 ? 'attack-melee-right' : null });
      a.actor.object.position.set(a.x, 0.08, -a.y); a.actor.object.rotation.y = a.facing;
      a.actor.object.userData.level = a.h;
      a.actor.update(dt);
    }
  }

  // `dt` is the time that has passed, `world` how much of it the bots get
  function updateBot(b, dt, world) {
    const h = b.K.height;
    // far away bots are not drawn or thought about; they just keep their place in the squad
    // a bot on a CCTV screen is drawn and keeps walking, however far off it is
    const far = b.state !== 'dead' && distance(b, player) > 100 && !watched.some(c => distance(b, c) < 40);
    const on = watched.some(c => distance(b, c) < 40), seen = !far && (on || distance(b, player) < 60);
    b.actor.object.visible = seen;
    b.actor.shadow(on || distance(b, player) < 30);
    if (far) {
      if (b.route) { // still on its way: it gets there whether you are watching or not
        const next = b.route[0], gap = distance(b, next), step = b.rush * dt;
        if (gap <= step) { b.x = next.x; b.y = next.y; b.route.shift(); if (!b.route.length) b.route = null; }
        else { b.x += (next.x - b.x) / gap * step; b.y += (next.y - b.y) / gap * step; }
        b.state = after(b);
      } else { const spot = place(b.squad, b.n).at; b.x = spot.x; b.y = spot.y; b.state = 'patrol'; }
      b.sx = undefined; b.ring.visible = b.back.visible = b.front.visible = false; return;
    }
    if (b.state === 'dead') {
      b.actor.pose('die', { once: true }); b.actor.wheels(0, dt);
      const fall = dt * (slowmo > 0 ? 0.25 : 1);
      if (b.t < 0.8) b.actor.object.position.y -= fall * 1.2;
      b.t -= fall;
    } else if (world) {
      dt = world;
      if (b.stun > 0) { b.stun -= dt; b.moving = 0; } else think(b, dt);
      if (!barred(b.x + b.push.x * dt, b.y + b.push.y * dt, 0.45, b.h)) { b.x += b.push.x * dt; b.y += b.push.y * dt; }
      b.push.x *= Math.exp(-dt * 9); b.push.y *= Math.exp(-dt * 9);
      for (const o of bots) { // don't stand inside each other
        const d = distance(b, o);
        if (o !== b && o.h === b.h && o.state !== 'dead' && d < 0.9 && d > 0.01) {
          const x = b.x + (b.x - o.x) / d * dt * 2, y = b.y + (b.y - o.y) / d * dt * 2;
          if (!barred(x, y, 0.45, b.h)) { b.x = x; b.y = y; }
        }
      }
      const arm = b.state === 'windup' ? (b.kind === 'blue' ? 'holding-right-shoot' : 'attack-melee-right')
        : b.kind === 'blue' && b.state !== 'march' ? 'holding-right' : null; // gunners never swing their rifle
      // draw a little behind the thinking, so steps, shoves and turns come out rounded
      if (b.sx === undefined || Math.hypot(b.x - b.sx, b.y - b.sy) > 3) { b.sx = b.x; b.sy = b.y; b.sf = b.facing; b.pace = 0; }
      const k = 1 - Math.exp(-dt * 14), px = b.sx, py = b.sy;
      b.sx += (b.x - b.sx) * k; b.sy += (b.y - b.sy) * k;
      b.sf += Math.atan2(Math.sin(b.facing - b.sf), Math.cos(b.facing - b.sf)) * (1 - Math.exp(-dt * 12));
      b.pace += (Math.hypot(b.sx - px, b.sy - py) / dt - b.pace) * (1 - Math.exp(-dt * 8));
      b.running = b.pace > (b.running ? 1.8 : 2.4);
      const rolling = b.state === 'march'; // coming out from the factory, on wheels
      const gait = rolling ? 'idle' : b.running ? 'sprint' : b.pace > 0.2 ? 'walk' : 'idle';
      b.actor.wheels(rolling ? Math.max(0.1, b.pace) : 0, dt);
      const leap = b.slam && b.state === 'windup' ? 1 - b.t / SLAM.windup : 0; // 0 to 1 through the jump
      b.gait = leap ? 'jump' : gait;
      const beat = gait === 'walk' ? CADENCE.march : gait === 'sprint' ? CADENCE.charge : 0;
      b.actor.pose(b.gait, { once: !!leap, armPose: leap ? null : arm, phase: !leap && beat ? clock * beat / 2 % 1 : null });
      b.actor.object.position.set(b.sx, 0.08 + Math.sin(Math.PI * leap) * 1.8, -b.sy);
      b.actor.object.rotation.x = 0; b.actor.object.rotation.order = 'YXZ'; if (rolling) b.actor.object.rotation.x = 0.16; // leaning into it
      b.actor.object.rotation.y = b.sf;
    } else if (b.sx === undefined) { // frozen before it was ever drawn
      b.sx = b.x; b.sy = b.y; b.sf = b.facing; b.pace = 0; b.actor.object.position.set(b.x, 0.08, -b.y); b.actor.object.rotation.y = b.facing;
    }
    if (seen) b.actor.update(dt, world ? (b.state === 'dead' ? dt : world) : 0);
    b.ring.visible = b.state === 'windup' || b.state === 'alert';
    b.ring.material.color.set(b.state === 'alert' ? '#ffd23f' : '#ff3b30');
    b.ring.position.set(b.sx ?? b.x, 0.16, -(b.sy ?? b.y));
    b.ring.scale.setScalar(b.state !== 'windup' ? 0.8 : b.kind === 'red' ? 1.8 : 1);
    const hurt = b.state !== 'dead' && b.hp < b.K.hp;
    b.back.visible = b.front.visible = hurt;
    if (hurt) {
      b.back.position.set(b.sx ?? b.x, h + 0.4, -(b.sy ?? b.y)); b.back.scale.set(1.24, 0.18, 1);
      b.front.position.copy(b.back.position); b.front.center.set(0.6 / Math.max(0.01, 1.2 * b.hp / b.K.hp), 0.5);
      b.front.scale.set(1.2 * b.hp / b.K.hp, 0.12, 1);
    }
  }

  // ---------- the player's baton ----------
  const gun = { cool: 0, swing: 0, armed: false, kind: 'bat' };
  let onDeath = null;
  function attack() {
    if (!gun.armed || gun.cool > 0 || player.roll > 0) return;
    const W = ARSENAL[gun.kind];
    if (gun.kind !== 'bat') return shoot(W);
    gun.cool = BATON.cooldown; gun.swing = 0.35; sound('swing'); noise(player, 7);
    for (const b of bots) if (sameFloor(b) && distance(b, player) < BATON.range + (b.kind === 'red' ? 0.5 : 0) &&
        Math.cos(angleTo(player, b) - player.facing) > 0.35) damage(b, BATON.damage, player, 9);
  }

  function shoot(W) {
    gun.cool = W.cooldown; gun.swing = 0.25; sound('enemyShoot'); noise(player, 14);
    // at whoever is nearest roughly where you face, or else straight ahead
    let angle = player.facing, near = W.range;
    for (const b of bots) {
      const d = distance(player, b);
      if (b.state !== 'dead' && sameFloor(b) && d < near && Math.cos(angleTo(player, b) - player.facing) > 0.9 && sees(player, b)) { near = d; angle = angleTo(player, b); }
    }
    const m = new THREE.Mesh(boltGeo, glow(W.color)), h = player.h || 0;
    m.scale.setScalar(W.blast ? 2.4 : 1); m.rotation.y = angle; m.position.set(player.x, 1.1, -player.y); m.userData.level = h; scene.add(m);
    shots.push({ W, m, x: player.x, y: player.y, h, vx: Math.sin(angle) * W.speed, vy: -Math.cos(angle) * W.speed, gone: 0 });
  }
  function land(s, hit) {
    const W = s.W;
    if (W.blast) {
      burst(s.x, s.y, 1, W.color, 40, 10, s.h); sound('destroy');
      for (const b of bots) if (b.state !== 'dead' && Math.abs(b.h - s.h) < 1.8 && distance(b, s) < W.blast) {
        if (W.stun) { b.stun = W.stun; b.ring.visible = false; if (b.state === 'windup') { b.state = 'chase'; b.cool = 0.4; } burst(b.x, b.y, b.K.height * 0.6, W.color, 10, 3, b.h); }
        else damage(b, W.damage, s, 14);
      }
    } else if (hit) damage(hit, W.damage, s, 5);
    scene.remove(s.m);
  }
  function fly(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      let done = false, hit = null;
      for (let step = 0; step < 4 && !done; step++) {
        const dx = s.vx * dt / 4, dy = s.vy * dt / 4;
        if (barred(s.x + dx, s.y + dy, 0.1, s.h)) done = true; // a wall: go off on this side of it
        else {
          s.x += dx; s.y += dy; s.gone += Math.hypot(dx, dy);
          hit = bots.find(b => b.state !== 'dead' && Math.abs(b.h - s.h) < 1.8 && distance(b, s) < (b.kind === 'red' ? 1.1 : 0.75));
          done = !!hit || s.gone >= s.W.range;
        }
      }
      s.m.position.set(s.x, s.W.stun ? 1.1 + Math.sin(Math.PI * s.gone / s.W.range) * 2 : 1.1, -s.y); // the grenade is lobbed
      if (done) { land(s, hit); shots.splice(i, 1); }
    }
  }
  function zap() {
    if (!armour || player.hp <= 0) return;
    for (const b of bots) if (b.state !== 'dead' && sameFloor(b) && distance(b, player) < Math.max(1.6, b.kind === 'blue' ? 0 : b.K.reach)) {
      damage(b, 1e4, player, 14); burst(b.x, b.y, b.K.height * 0.5, '#53e0ff', 50, 12, b.h); slowmo = 1.4;
    }
  }

  let watched = [];
  // one stamp for each colour that comes down on this beat: louder the closer and the more of them there are
  function footfalls(dt) {
    for (const [gait, beat] of [['walk', CADENCE.march], ['sprint', CADENCE.charge]]) {
      if (Math.floor(clock * beat) === Math.floor((clock - dt) * beat)) continue;
      const heard = {};
      for (const b of bots) {
        if (b.gait !== gait || b.state === 'dead' || !sameFloor(b)) continue;
        const d = distance(b, player);
        if (d > 45) continue;
        const h = heard[b.kind] ||= { near: 0, count: 0 };
        h.near = Math.max(h.near, (1 - d / 45) ** 1.6); h.count++;
      }
      for (const [kind, h] of Object.entries(heard)) stomp(kind, h.near, h.count);
    }
  }
  function update(dt, firing) {
    gun.cool -= dt; gun.swing -= dt;
    slowmo -= dt;
    const slow = slowmo > 0 ? 0.25 : 1, world = frozen ? 0 : dt * pace * slow;
    clock += world;
    for (const q of world ? squads : []) {
      const crew = bots.filter(b => b.squad === q && b.state !== 'dead');
      if (!crew.length) continue;
      // the squad moves along its beat only while none of it is busy; replacements still on their way catch it up
      if (crew.some(b => b.state === 'patrol') && crew.every(b => b.state === 'patrol' || b.state === 'march')) {
        if (q.radius) roam(q, world);
        else if (q.posts) q.s += world;
        else {
        q.s += q.way * PACE * world;
        if (q.s >= q.points.length - 1) { q.s = q.points.length - 1; q.way = -1; }
        if (q.s <= 0) { q.s = 0; q.way = 1; }
        }
      }
    }
    if (world) { dispatch(world); lay(world); }
    if (firing) attack();
    if (world) spread(world);

    for (const b of bots) updateBot(b, dt, world);
    fly(dt * slow);
    zap();
    march(dt);
    if (world) footfalls(world);
    // you hear replacements coming on their wheels from 100 m off, swelling gently
    const closest = bots.reduce((m, b) => b.state === 'march' ? Math.min(m, distance(b, player)) : m, 100);
    rolling(Math.max(world ? (1 - closest / 100) ** 1.3 : 0, player.wheeling || 0)); // yours, if you are on wheels
    for (let i = bots.length - 1; i >= 0; i--) if (bots[i].state === 'dead' && bots[i].t <= 0) { removeBot(bots[i]); bots.splice(i, 1); }

    for (let i = bolts.length - 1; i >= 0; i--) {
      const s = bolts[i];
      for (let step = 0; world && step < 4 && s.life > 0; step++) { // small steps so a bolt cannot jump through anything
        s.x += s.vx * world / 4; s.y += s.vy * world / 4;
        if (player.hp > 0 && distance(player, s) < 0.55 && player.roll <= 0) { s.life = 0; player.hit(s.damage, s); }
        if (s.life > 0 && barred(s.x, s.y, 0.1, s.h)) { s.life = 0; burst(s.x, s.y, 1, '#cfd8dc', 5, 2, s.h); }
      }
      s.life -= world; s.m.position.set(s.x, 1, -s.y);
      if (s.life <= 0) { scene.remove(s.m); bolts.splice(i, 1); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      const t = dt * slow;
      s.life -= t; s.v.y -= 14 * t; s.m.position.addScaledVector(s.v, t);
      if (s.life <= 0) { scene.remove(s.m); sparks.splice(i, 1); }
    }
  }

  return { watch: points => watched = points,
    allies,
    set frozen(on) { frozen = on; },
    set pace(n) { pace = n; },
    set armour(on) { armour = on; },
    set jam(spot) { if (spot && !jam) { jam = spot; for (let i = convoy.length - 1; i >= 0; i--) if (jammed(convoy[i][0])) convoy.splice(i, 1); } jam = spot; },
    set siege(spot) { siege = spot; },
    /** How many bots out of doors are still standing: within `reach` of a spot, or else all that the jam covers. */
    left: (spot, reach) => bots.filter(b => b.state !== 'dead' && !b.indoor && (reach ? distance(b, spot) < reach : jam && jammed(b.squad))).length,
    set joined(on) { joined = on; if (!on) dismiss(); },
    bots, squads, gun, update, attack, reset, alarm,
    get streets() { return squadsOnStreets; },
    get destroyed() { return destroyed; },
    set sightRange(n) { sightRange = n; },
    set onDeath(f) { onDeath = f; },
    set factory(f) { factory = f; },
    set cleared(f) { cleared = f; },
  };
}
