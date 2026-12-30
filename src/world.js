// The campus itself is the reference project's (see campus.js). This answers the game's questions about it in map
// coordinates: x = east, y = north, metres, on a flat plane. Terrain height is added only when drawing.
import * as THREE from 'three';
import { drape, H as TH } from '../vendor/iiith3d/terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCampus } from './campus.js';
import { closedBuildings, addShutters } from './closed.js';
import { netCourt } from './court.js';
import { roadKey } from './access.js';

const M = window.MAP;
export const BOUNDS = [-640, 520, -560, 560]; // [west, east, south, north], as far as the reference lets you walk
export let campus = null;
let shut = () => false; // buildings nobody can enter

export function segmentDistance(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
function inRings(x, y, rings) {
  let inside = false;
  for (const p of rings) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
  }
  return inside;
}
const edges = p => p.map((a, i) => [a, p[(i + 1) % p.length]]);
const bounds = pts => [Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[1]))];

const texture = canvas => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// small round obstacles the game adds (cages, dustbins, the workbench)
const CELL = 12, cells = new Map(), around = (x, y) => cells.get(Math.floor(x / CELL) * 4096 + Math.floor(y / CELL)) || [];
/** Add a round obstacle. Returns a function that removes it again. */
export function addSolid(x, y, r) {
  const item = [x, y, r], keys = [];
  for (let i = Math.floor((x - r - 3) / CELL); i <= Math.floor((x + r + 3) / CELL); i++) for (let j = Math.floor((y - r - 3) / CELL); j <= Math.floor((y + r + 3) / CELL); j++) {
    const k = i * 4096 + j; (cells.get(k) || cells.set(k, []).get(k)).push(item); keys.push(k);
  }
  return () => keys.forEach(k => { const list = cells.get(k), n = list.indexOf(item); if (n >= 0) list.splice(n, 1); });
}

/** The campus boundary drawn in editor.html. No shapes means everywhere. */
const zone = M.boundary || [];
const enclosed = (M.enclosures || []).map(e => e.p); // walled off: nobody gets in
const inZone = (x, y) => (!zone.length || zone.some(r => inRings(x, y, [r]))) && !enclosed.some(r => inRings(x, y, [r]));
// roads closed in bots.html: their surface cannot be walked on, except where an open road crosses them
const closedKeys = new Set(M.places.access?.roads || []);
const shutRoads = M.roads.filter(r => closedKeys.has(roadKey(r))), openRoads = M.roads.filter(r => !closedKeys.has(roadKey(r)));
const onRoad = (x, y, roads) => roads.some(r => r.p.some((b, i) => i && segmentDistance(x, y, r.p[i - 1][0], r.p[i - 1][1], b[0], b[1]) < r.w / 2));
const roadShut = (x, y) => shutRoads.length > 0 && onRoad(x, y, shutRoads) && !onRoad(x, y, openRoads);
/** Outside the map or the boundary, or in something the game put there, or in water. */
export function outside(x, y, r) {
  const [X0, X1, Y0, Y1] = BOUNDS;
  if (x < X0 + r || x > X1 - r || y < Y0 + r || y > Y1 - r) return true;
  if (!inZone(x - r, y) || !inZone(x + r, y) || !inZone(x, y - r) || !inZone(x, y + r)) return true;
  if (roadShut(x, y)) return true;
  for (const [px, py, pr] of around(x, y)) if (Math.hypot(x - px, y - py) < r + pr) return true;
  if (shut(x - r, y) || shut(x + r, y) || shut(x, y - r) || shut(x, y + r)) return true;
  return campus.w.water.some(ring => inRings(x, y, [ring]));
}
/**
 * In the air: is there anything solid where you would be, `h` metres above the ground? A shut building is solid up to
 * its roof, the compound wall and the things the game put down only as high as they stand, and a tree has its crown.
 */
export function flightBlocked(x, y, r, h) {
  if (h < 3.2 && outside(x, y, r) && !shut(x, y)) return true;
  if (shut(x, y) && h < roofAt(x, y) - 0.05) return true;
  for (const [tx, ty, spread, tall, kind] of crowns.get(Math.floor(x / 12) * 4096 + Math.floor(y / 12)) || [])
    if (h + 1.6 > tall * 0.35 && h < tall * 0.95 && Math.hypot(x - tx, y - ty) < r + spread * (kind === 5 ? 0.4 : 0.65)) return true;
  const p = { x, z: -y };
  campus.world.person = true; campus.world.resolve(p, r, h); campus.world.person = false;
  return Math.abs(p.x - x) + Math.abs(p.z + y) > 0.01;
}
/** Every floor and roof over (x, y), as heights above the ground there. */
function levels(x, y) {
  const q = campus.world.sh.get(campus.world.key(Math.floor(x / C), Math.floor(-y / C))) || [];
  return q.filter(s => x >= s.x0 && x <= s.x1 && -y >= s.z0 && -y <= s.z1 && inRings(x, y, s.rings))
    .map(s => s.abs ? (s.y.call ? s.y(x, y) : s.y) - TH(x, -y) : s.y);
}
const roofAt = (x, y) => { const all = levels(x, y); return all.length ? Math.max(...all) : 8; };
/** The lowest floor or roof that a head going up from `h0` to `h1` would hit, or Infinity. */
export const ceilingAt = (x, y, h0, h1) => Math.min(Infinity, ...levels(x, y).filter(v => v > h0 + 1 && v < h1 + 1.75));
const crowns = new Map(); // tree crowns by 12 m cell, and in each cell round them
function plantCrowns(trees) {
  for (const t of trees) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const k = (Math.floor(t[0] / 12) + i) * 4096 + Math.floor(t[1] / 12) + j; (crowns.get(k) || crowns.set(k, []).get(k)).push(t);
  }
}
/** Height of the floor above the ground: plinths, steps and storeys. */
export const floorAt = (x, y, from = 0, up = 0.8) => campus.world.ground(x, from, -y, up);
/** Is a circle of radius r (at most 3 m) at (x, y) overlapping something solid? */
export function blocked(x, y, r, feet) {
  if (outside(x, y, r)) return true;
  const p = { x, z: -y };
  campus.world.resolve(p, r, feet ?? floorAt(x, y));
  return Math.abs(p.x - x) + Math.abs(p.z + y) > 0.01;
}

const C = 4; // cell size of the reference's collision grid
function* segmentsNear(x0, y0, x1, y1, height = 1.4) {
  const h = campus.world.h;
  for (let i = Math.floor(Math.min(x0, x1) / C); i <= Math.floor(Math.max(x0, x1) / C); i++)
    for (let j = Math.floor(Math.min(-y0, -y1) / C); j <= Math.floor(Math.max(-y0, -y1) / C); j++)
      for (const s of h.get(campus.world.key(i, j)) || []) if (!s.p && s.y1 > height && s.y0 < height && !(s.door && !s.door.shut)) yield s; // walls only, not thin posts
}
const side = (ax, ay, bx, by, x, y) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
/** Is there a wall between a and b at this height above the ground (eye height by default)? */
export function lineBlocked(a, b, height) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12) || 1;
  for (let k = 0; k < n; k++) {
    const x0 = a.x + (b.x - a.x) * k / n, y0 = a.y + (b.y - a.y) * k / n, x1 = a.x + (b.x - a.x) * (k + 1) / n, y1 = a.y + (b.y - a.y) * (k + 1) / n;
    for (const s of segmentsNear(x0, y0, x1, y1, height))
      if (side(x0, y0, x1, y1, s.a, -s.b) !== side(x0, y0, x1, y1, s.c, -s.d) && side(s.a, -s.b, s.c, -s.d, x0, y0) !== side(s.a, -s.b, s.c, -s.d, x1, y1)) return true;
  }
  return false;
}

/** The wall nearest a counter or lab door, so it can be drawn against it. */
export function wallAt(x, y, reach = 5) {
  let best = null, bestD = reach;
  for (const s of segmentsNear(x - reach, y - reach, x + reach, y + reach)) {
    const ax = s.a, ay = -s.b, dx = s.c - ax, dy = -s.d - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const wx = ax + dx * t, wy = ay + dy * t, d = Math.hypot(x - wx, y - wy);
    if (d < bestD) { bestD = d; best = { wallX: wx + (x - wx) / (d || 1) * 0.12, wallY: wy + (y - wy) / (d || 1) * 0.12, rot: Math.atan2(x - wx, -(y - wy)) }; }
  }
  return best || { wallX: x, wallY: y, rot: 0 };
}

/** Points along the roads, roughly `spacing` metres apart, for dustbins and patrols. */
export function roadSpots(spacing, offset) {
  const spots = [];
  for (const r of M.roads) {
    let run = spacing / 2;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, ay] = r.p[i - 1], [bx, by] = r.p[i], len = Math.hypot(bx - ax, by - ay);
      for (; run < len; run += spacing) {
        const side = (spots.length % 2 ? 1 : -1) * (r.w / 2 + offset);
        const x = ax + (bx - ax) * run / len - (by - ay) / len * side, y = ay + (by - ay) * run / len + (bx - ax) / len * side;
        if (!blocked(x, y, 0.9) && !campus.solidAt(x, y) && !spots.some(s => Math.hypot(s.x - x, s.y - y) < spacing * 0.6)) spots.push({ x, y });
      }
      run -= len;
    }
  }
  return spots;
}

export function label(text, color = '#163a5fdd', scale = 45) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = 'bold 44px system-ui';
  g.font = font; c.width = g.measureText(text).width + 40; c.height = 68;
  g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 20, 36);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture(c, false) }));
  s.scale.set(c.width / scale, c.height / scale, 1);
  return s;
}

export async function buildWorld(renderer, scene, camera, progress) {
  campus = await buildCampus(renderer, scene, camera, progress);
  shut = closedBuildings(campus);
  plantCrowns(campus.w.trees);
  addShutters(scene, campus, floorAt);
  netCourt(scene, campus);
  // the compound wall along the campus boundary (built in walls.html)
  const plaster = [], coping = [];
  for (const ring of [...zone, ...enclosed]) for (const [a, c] of edges(ring)) {
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.ceil(len / 3), turn = Math.atan2(c[1] - a[1], c[0] - a[0]);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, mx = a[0] + (c[0] - a[0]) * t, my = a[1] + (c[1] - a[1]) * t;
      for (const [list, h, d, y] of [[plaster, 2.4, 0.3, 1.2], [coping, 0.18, 0.44, 2.49]])
        list.push(drape(new THREE.BoxGeometry(len / n + 0.2, h, d).rotateY(turn).translate(mx, y, -my)));
    }
  }
  if (plaster.length) for (const [list, color] of [[plaster, '#d9cbb0'], [coping, '#8c3f2e']])
    scene.add(new THREE.Mesh(mergeGeometries(list), new THREE.MeshLambertMaterial({ color })));
  addBlockades(scene);
  return campus;
}

/** A barrier across each end of a closed road, clear of the open roads it meets, so you can see why you are stopped. */
function roadEnds() {
  return shutRoads.flatMap(road => [road.p, [...road.p].reverse()].flatMap(p => {
    let run = 1;
    for (let i = 1; i < p.length; i++) {
      const [ax, ay] = p[i - 1], [bx, by] = p[i], len = Math.hypot(bx - ax, by - ay);
      for (; run < len; run += 1) {
        const x = ax + (bx - ax) * run / len, y = ay + (by - ay) * run / len;
        if (onRoad(x, y, openRoads)) continue;
        const half = road.w / 2 + 0.3, nx = -(by - ay) / len * half, ny = (bx - ax) / len * half;
        return [{ a: [x + nx, y + ny], b: [x - nx, y - ny] }];
      }
      run -= len;
    }
    return [];
  }));
}

/** Red and white road barriers placed in bots.html. Nobody gets through one, walking or jumping. */
function addBlockades(scene) {
  const red = [], white = [];
  for (const { a, b } of [...M.places.blockades || [], ...roadEnds()]) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), turn = Math.atan2(dy, dx), n = Math.ceil(len / 1.5) || 1;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      (k % 2 ? white : red).push(drape(new THREE.BoxGeometry(len / n + 0.02, 1.1, 0.55).rotateY(turn).translate(a[0] + dx * t, 0.55, -(a[1] + dy * t))));
    }
    // a row of overlapping round obstacles along its length
    const posts = Math.ceil(len / 0.8) || 1;
    for (let k = 0; k <= posts; k++) addSolid(a[0] + dx * k / posts, a[1] + dy * k / posts, 0.6);
  }
  for (const [list, color] of [[red, '#c8352b'], [white, '#f1ede4']]) if (list.length) scene.add(new THREE.Mesh(mergeGeometries(list), new THREE.MeshLambertMaterial({ color })));
}
