// The bots' manufacturing unit, on the empty ground east of OBH. Every replacement bot walks out of its gate and takes the
// roads to its post.
import * as THREE from 'three';
import { barred } from './nav.js';
import { roadKey } from './access.js';
import { SITE, GATE, STORE, MODELS, siteRing } from './site.js';
import { createAssembly, belts } from './assembly.js';
import { createPlant, FLOORS, ROOF, STAIR, ARMOURY, CAGE } from './plant.js';
import { createWarehouse } from './warehouse.js';

const FLOOR = 3.16; // the factory floor, just above the highest ground on the plot


export function createFactory({ scene, campus, TH }) {
  const group = new THREE.Group(), w = SITE.w, d = SITE.h;
  // what is in the warehouse: each bot off the line adds one, and each replacement takes one out
  const store = createWarehouse({ scene, campus, TH });
  const stock = Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, m.start]));
  let visited = false;
  const stored = kind => { if (stock[kind] < MODELS[kind].cap) { stock[kind]++; store.receive(kind); } };
  /** The colour the warehouse is shortest of, counting those on the line; null if it has room for none. */
  const next = building => {
    let best = null, most = 0;
    for (const [kind, { cap }] of Object.entries(MODELS)) {
      const short = (cap - stock[kind] - (building[kind] || 0)) / cap;
      if (short > most) { best = kind; most = short; }
    }
    return best;
  };
  store.update(0, stock);
  const plant = createPlant(group, w, d), line = createAssembly(group, stored, next, plant.send);
  // from the warehouse door, round the north end of the works, to the gate where the roads begin
  const DOOR = [{ x: STORE.x - STORE.w / 2 - 0.5, y: STORE.door }, { x: -247.5, y: STORE.door }, { x: -247.5, y: -6.5 }, { x: GATE.x - 0.8, y: -6.5 }, { x: GATE.x, y: GATE.y }];
  group.position.set(SITE.x, FLOOR, -SITE.y);
  scene.add(group); group.userData.game = group.userData.moves = false; // it stands where it is built
  group.updateMatrixWorld(true);
  // walls: they stop you, the bots, their bolts and their sight. The belt is only waist high.
  const seg = (x0, z0, x1, z1, top = 7) => campus.world.seg(SITE.x + x0, -SITE.y + z0, SITE.x + x1, -SITE.y + z1, -1, top);
  seg(-w / 2, -d / 2, w / 2, -d / 2); seg(w / 2, -d / 2, w / 2, d / 2); seg(w / 2, d / 2, -w / 2, d / 2);
  seg(-w / 2, -d / 2, -w / 2, -3.5); seg(-w / 2, 3.5, -w / 2, d / 2);
  // the tall fittings also keep the camera out of themselves
  for (const [rects, top] of [[belts, 1.1], [plant.solids, 3]]) for (const [x0, z0, x1, z1] of rects) for (const [a, b, c, e] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) seg(a, b, c, e, top);
  campus.world.surf([siteRing()], FLOOR, true);

  // the upper floors, each with the stair well cut out of it, walled all round
  const map = (x, z) => [SITE.x + x, SITE.y - z], well = [map(STAIR.x0, STAIR.z0), map(STAIR.x1, STAIR.z0), map(STAIR.x1, STAIR.z1), map(STAIR.x0, STAIR.z1)];
  for (const y of FLOORS.slice(1)) campus.world.surf([siteRing(), well], FLOOR + y, true);
  const base = FLOOR - TH(SITE.x + STAIR.x0, -SITE.y + STAIR.z1); // the ground floor, as the collision measures it
  const rail = (x0, z0, x1, z1, y0, y1) => campus.world.seg(SITE.x + x0, -SITE.y + z0, SITE.x + x1, -SITE.y + z1, y0, y1);
  const high = base + FLOORS[1] - 0.3, roof = base + ROOF;
  const X = w / 2, Z = d / 2;
  for (const [x0, z0, x1, z1] of [[-X, -Z, X, -Z], [X, -Z, X, Z], [X, Z, -X, Z], [-X, Z, -X, -Z]]) rail(x0, z0, x1, z1, high, roof);
  // a dog-leg stair from each floor to the next, climbing north in the west lane and coming back in the east one
  for (let i = 0; i + 1 < FLOORS.length; i++)
    campus.world.stair([SITE.x + STAIR.x0, -SITE.y + STAIR.z1], [1, 0], [0, -1], STAIR.x1 - STAIR.x0, STAIR.z1 - STAIR.z0, base + FLOORS[i], FLOORS[i + 1] - FLOORS[i], 0.1);
  const mid = (STAIR.x0 + STAIR.x1) / 2, top = base + FLOORS.at(-1);
  rail(STAIR.x0, STAIR.z0, STAIR.x0, STAIR.z1, -1, top + 1.5); rail(STAIR.x1, STAIR.z0, STAIR.x1, STAIR.z1, -1, top + 1.5);
  rail(STAIR.x0, STAIR.z0, STAIR.x1, STAIR.z0, -1, top + 1.5); rail(mid, STAIR.z0 + 1.3, mid, STAIR.z1, -1, top + 1.5);
  rail(mid, STAIR.z1, STAIR.x1, STAIR.z1, -1, base + 1); // no walking in under the stair
  rail(STAIR.x0, STAIR.z1, mid, STAIR.z1, top - 0.5, top + 1.5); // and no stepping off at the top
  // what stands on each upper floor
  plant.upstairs.forEach((rects, i) => { for (const [x0, z0, x1, z1] of rects) for (const [a, b, c, e] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) rail(a, b, c, e, base + FLOORS[i + 1] - 0.3, base + FLOORS[i + 1] + 1.6); });

  // ---------- the way from the gate to anywhere, along the roads ----------
  let nodes = null;
  function survey() {
    const closed = new Set(window.MAP.places.access?.roads || []), found = new Map();
    const node = (x, y) => {
      const key = `${Math.round(x / 1.5)},${Math.round(y / 1.5)}`;
      if (!found.has(key)) found.set(key, { x, y, next: [], open: !barred(x, y, 0.45) });
      return found.get(key);
    };
    const link = (a, b) => { if (a !== b && a.open && b.open) { a.next.push(b); b.next.push(a); } };
    for (const road of window.MAP.roads) {
      if (closed.has(roadKey(road))) continue;
      let last = null;
      road.p.forEach((p, i) => {
        const q = road.p[i + 1] || p, steps = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3));
        for (let s = 0; s < (i + 1 < road.p.length ? steps : 1); s++) {
          const here = node(p[0] + (q[0] - p[0]) * s / steps, p[1] + (q[1] - p[1]) * s / steps);
          if (last) link(last, here);
          last = here;
        }
      });
    }
    const all = [...found.values()].filter(n => n.open);
    // ways that meet without sharing a point
    for (const a of all) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const b = found.get(`${Math.round(a.x / 1.5) + i},${Math.round(a.y / 1.5) + j}`);
      if (b && b !== a && !a.next.includes(b) && Math.hypot(a.x - b.x, a.y - b.y) < 3.5) link(a, b);
    }
    // outwards from the gate, nearest first
    const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const start = all.reduce((best, n) => gap(n, GATE) < gap(best, GATE) ? n : best);
    start.cost = 0;
    const queue = [start];
    while (queue.length) {
      let k = 0;
      for (let i = 1; i < queue.length; i++) if (queue[i].cost < queue[k].cost) k = i;
      const a = queue.splice(k, 1)[0];
      for (const b of a.next) {
        const cost = a.cost + gap(a, b);
        if (cost < (b.cost ?? Infinity)) { if (b.cost === undefined) queue.push(b); b.cost = cost; b.from = a; }
      }
    }
    return all.filter(n => n.cost !== undefined);
  }

  return {
    /** Where replacements set off from: just inside the warehouse door. */
    gate: { x: STORE.x - STORE.w / 2 + 3, y: STORE.door },
    /** Take a squad's worth out of the warehouse, if it has every colour of it. */
    take(kinds) {
      const want = {};
      for (const k of kinds) want[k] = (want[k] || 0) + 1;
      if (Object.entries(want).some(([k, n]) => stock[k] < n)) return false;
      for (const [k, n] of Object.entries(want)) stock[k] -= n;
      return true;
    },
    get stock() { return stock; },
    /** Which floor you are on, counted as IIIT does: the ground floor is the first. */
    floor: h => 1 + FLOORS.filter(y => h > y - 1).length - 1,
    inStore: store.inside,
    /** Is this map position under the factory's roof? */
    inside: p => Math.abs(p.x - SITE.x) < w / 2 && Math.abs(p.y - SITE.y) < d / 2,
    /** It all runs while you are near enough to see it. */
    update(dt, p) {
      const far = Math.hypot(p.x - SITE.x, p.y - SITE.y);
      if (far < 180) plant.update(dt);
      // The works waits until you first come by, so that you find it busy; from then on, or once a convoy has drawn
      // the stock down, it runs whether or not you are watching
      visited ||= far < 45 || Object.entries(MODELS).some(([k, m]) => stock[k] < m.start);
      if (visited) { line.update(dt); plant.make(dt); }
      store.update(dt, stock);
      // the armoury's lasers: to touch them, or be among them, is the end of you
      const x = p.x - SITE.x, z = SITE.y - p.y;
      if (Math.abs(p.h - ARMOURY - 0.6) < 2.6 && x > CAGE.x0 - 0.35 && x < CAGE.x1 + 0.35 && z > CAGE.z0 - 0.35 && z < CAGE.z1 + 0.35) { p.roll = 0; p.hit?.(1e4, { x: p.x, y: p.y, h: p.h }); }
    },
    /** Points to walk through from the warehouse to `to`. */
    route(to) {
      nodes ||= survey();
      const gap = n => Math.hypot(n.x - to.x, n.y - to.y);
      const path = [{ x: to.x, y: to.y }];
      for (let n = nodes.reduce((best, n) => gap(n) < gap(best) ? n : best); n; n = n.from) path.unshift({ x: n.x, y: n.y });
      return [...DOOR, ...path];
    },
  };
}
