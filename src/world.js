// Builds the campus from window.MAP. Map units are metres: x = east, y = north. In the scene, z = -north and y = up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M = window.MAP;
export const BOUNDS = M.bounds; // [west, east, south, north]

let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function segmentDistance(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
// even-odd over all rings, so courtyards are holes
function inRings(x, y, rings) {
  let inside = false;
  for (const p of rings) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
  }
  return inside;
}
const edges = p => p.map((a, i) => [a, p[(i + 1) % p.length]]);
const bounds = pts => [Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[1]))];

// ---------- collision, bucketed so lookups stay quick ----------
const CELL = 12;
function grid() {
  const cells = new Map();
  return {
    add(item, x0, x1, y0, y1) {
      const keys = [];
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        const k = i * 4096 + j;
        (cells.get(k) || cells.set(k, []).get(k)).push(item); keys.push(k);
      }
      return () => keys.forEach(k => { const list = cells.get(k), n = list.indexOf(item); if (n >= 0) list.splice(n, 1); });
    },
    at: (x, y) => cells.get(Math.floor(x / CELL) * 4096 + Math.floor(y / CELL)) || [],
  };
}
const solids = grid(), buildingGrid = grid(), posts = grid(), walls = grid();
for (const rings of [...M.buildings.map(b => b.r), ...M.water.map(w => [w])]) {
  const [x0, x1, y0, y1] = bounds(rings[0]);
  solids.add({ rings }, x0 - 3, x1 + 3, y0 - 3, y1 + 3);
}
for (const b of M.buildings) {
  const [x0, x1, y0, y1] = bounds(b.r[0]);
  buildingGrid.add(b, x0, x1, y0, y1);
}
for (const w of M.walls) for (let i = 1; i < w.p.length; i++) {
  const [a, b] = [w.p[i - 1], w.p[i]];
  walls.add([a, b], Math.min(a[0], b[0]) - 3, Math.max(a[0], b[0]) + 3, Math.min(a[1], b[1]) - 3, Math.max(a[1], b[1]) + 3);
}
/** Add a round obstacle. Returns a function that removes it again. */
export const addSolid = (x, y, r) => posts.add([x, y, r], x - r - 3, x + r + 3, y - r - 3, y + r + 3);

export const inBuilding = (x, y) => buildingGrid.at(x, y).some(b => inRings(x, y, b.r));
/** Is a circle of radius r (at most 3 m) at (x, y) overlapping something solid? */
export function blocked(x, y, r) {
  const [X0, X1, Y0, Y1] = BOUNDS;
  if (x < X0 + r || x > X1 - r || y < Y0 + r || y > Y1 - r) return true;
  for (const [px, py, pr] of posts.at(x, y)) if (Math.hypot(x - px, y - py) < r + pr) return true;
  for (const [a, b] of walls.at(x, y)) if (segmentDistance(x, y, a[0], a[1], b[0], b[1]) < r + 0.15) return true;
  for (const s of solids.at(x, y)) {
    if (inRings(x, y, s.rings)) return true;
    for (const ring of s.rings) for (const [a, b] of edges(ring)) if (segmentDistance(x, y, a[0], a[1], b[0], b[1]) < r) return true;
  }
  return false;
}

/** A spot just outside a named building, on the side facing `from`. Used for lab doors and canteen counters. */
export function doorOf(name, from) {
  let best = null, bestD = Infinity;
  for (const b of M.buildings) if (b.n === name) for (const [a, c] of edges(b.r[0])) {
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 2.5) continue;
    let nx = (c[1] - a[1]) / len, ny = -(c[0] - a[0]) / len;
    const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
    if (inRings(mx + nx * 0.5, my + ny * 0.5, b.r)) { nx = -nx; ny = -ny; }
    const x = mx + nx * 1.6, y = my + ny * 1.6, d = Math.hypot(x - from.x, y - from.y);
    if (d < bestD && !blocked(x, y, 0.9) && !blocked(mx + nx * 4, my + ny * 4, 0.9)) {
      bestD = d; best = { x, y, wallX: mx + nx * 0.12, wallY: my + ny * 0.12, rot: Math.atan2(nx, -ny) };
    }
  }
  return best;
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
        if (!blocked(x, y, 0.9) && !spots.some(s => Math.hypot(s.x - x, s.y - y) < spacing * 0.6)) spots.push({ x, y });
      }
      run -= len;
    }
  }
  return spots;
}

// ---------- scenery ----------
const texture = (canvas, repeat = true) => {
  const t = new THREE.CanvasTexture(canvas);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};
function noiseTexture(base, specks, size = 256, count = 5000) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    g.fillStyle = specks[(rand() * specks.length) | 0];
    g.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 3);
  }
  return texture(c);
}
// grass and bare soil where the reference's ground mask says they are (1 pixel of mask = 1 metre)
async function groundTexture() {
  const image = new Image(); image.src = 'assets/ground.webp'; await image.decode();
  const c = document.createElement('canvas'); c.width = c.height = 2048;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0, 2048, 2048);
  const data = g.getImageData(0, 0, 2048, 2048), p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    const k = Math.min(1, Math.max(0, (p[i] - 70) / 130)), n = (rand() - 0.5) * 22;
    p[i] = 166 + (88 - 166) * k + n; p[i + 1] = 133 + (134 - 133) * k + n; p[i + 2] = 92 + (66 - 92) * k + n; p[i + 3] = 255;
  }
  g.putImageData(data, 0, 0);
  return texture(c, false);
}

function flat(rings, y, tile) {
  const vectors = r => r.map(p => new THREE.Vector2(p[0], p[1]));
  const shape = new THREE.Shape(vectors(rings[0]));
  for (const hole of rings.slice(1)) shape.holes.push(new THREE.Path(vectors(hole)));
  const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  return g;
}
function fromTriangles(pos, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
// a road as one continuous strip with mitred corners and rounded ends
function ribbon(pts, width, y, tile = 6) {
  const h = width / 2, left = [], right = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 1)];
    let ix = b[0] - a[0], iy = b[1] - a[1], ox = c[0] - b[0], oy = c[1] - b[1];
    const il = Math.hypot(ix, iy) || 1, ol = Math.hypot(ox, oy) || 1;
    ix /= il; iy /= il; ox /= ol; oy /= ol;
    let tx = ix + ox, ty = iy + oy; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const ref = i ? [ix, iy] : [ox, oy];
    const k = h / Math.max(0.5, Math.abs(tx * ref[0] + ty * ref[1]));
    left.push([b[0] - ty * k, b[1] + tx * k]); right.push([b[0] + ty * k, b[1] - tx * k]);
  }
  const pos = [], uv = [];
  const tri = (...v) => v.forEach(p => { pos.push(p[0], y, -p[1]); uv.push(p[0] / tile, p[1] / tile); });
  for (let i = 1; i < pts.length; i++) { tri(left[i - 1], right[i - 1], right[i]); tri(left[i - 1], right[i], left[i]); }
  for (const p of [pts[0], pts[pts.length - 1]]) for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, b = (i + 1) / 12 * Math.PI * 2;
    tri(p, [p[0] + Math.cos(a) * h, p[1] + Math.sin(a) * h], [p[0] + Math.cos(b) * h, p[1] + Math.sin(b) * h]);
  }
  return fromTriangles(pos, uv);
}
// upright faces along every ring, from y0 to y1
function faces(rings, y0, y1) {
  const pos = [], uv = [];
  for (const ring of rings) {
    let along = 0;
    for (const [a, c] of edges(ring)) {
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]), u0 = along / 3.2, u1 = (along + len) / 3.2; along += len;
      for (const [p, y, u] of [[a, y0, u0], [c, y0, u1], [c, y1, u1], [a, y0, u0], [c, y1, u1], [a, y1, u0]]) {
        pos.push(p[0], y, -p[1]); uv.push(u, y / 3.2);
      }
    }
  }
  return fromTriangles(pos, uv);
}
const beam = (a, b, height, thick, y) => new THREE.BoxGeometry(Math.hypot(b[0] - a[0], b[1] - a[1]) + thick, height, thick)
  .rotateY(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, y, -(a[1] + b[1]) / 2);

function facade(wall) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = wall; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, 0, 128, 8);
  g.fillStyle = '#efe9dd'; g.fillRect(32, 34, 64, 62);
  g.fillStyle = '#3d5566'; g.fillRect(37, 39, 54, 52);
  g.fillStyle = '#7f9aab'; g.fillRect(37, 39, 54, 14);
  g.fillStyle = '#efe9dd'; g.fillRect(62, 39, 4, 52);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(30, 96, 68, 5);
  return texture(c);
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

export async function buildWorld(scene) {
  const [X0, X1, Y0, Y1] = BOUNDS;
  const lambert = o => new THREE.MeshLambertMaterial(o);
  const two = { side: THREE.DoubleSide };
  const mesh = (geos, material, cast = false) => {
    if (!geos.length) return;
    const m = new THREE.Mesh(mergeGeometries(geos), material);
    m.receiveShadow = true; m.castShadow = cast; scene.add(m); return m;
  };
  const surfaces = {
    asphalt: lambert({ map: noiseTexture('#4a4c50', ['#3f4145', '#56585c', '#606266']), ...two }),
    concrete: lambert({ map: noiseTexture('#aaa79f', ['#9a978f', '#bab7af']), ...two }),
    paver: lambert({ map: noiseTexture('#b09a85', ['#9d8774', '#c2ad98', '#8f7b69']), ...two }),
    dirt: lambert({ map: noiseTexture('#a9805a', ['#98714d', '#b98f68']), ...two }),
  };

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Y1 - Y0).rotateX(-Math.PI / 2), lambert({ map: await groundTexture() }));
  ground.position.set((X0 + X1) / 2, 0, -(Y0 + Y1) / 2); ground.receiveShadow = true; scene.add(ground);

  // paved and bare areas, then roads and paths on the surface the map gives them
  const height = { dirt: 0.02, concrete: 0.03, paver: 0.04, asphalt: 0.06 };
  for (const [kind, polys] of Object.entries(M.surf)) mesh(polys.map(r => flat(r, height[kind], 6)), surfaces[kind]);
  mesh(M.park.map(r => flat(r, 0.022, 6)), surfaces.dirt);
  for (const [kind, mat] of Object.entries(surfaces)) {
    const y = kind === 'asphalt' ? 0.07 : height[kind] + 0.005;
    mesh(M.roads.filter(r => r.s === kind).map(r => ribbon(r.p, r.w, y)), mat);
  }
  const dashes = [];
  for (const r of M.roads) {
    if (r.s !== 'asphalt' || r.w < 5) continue;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, ay] = r.p[i - 1], [bx, by] = r.p[i], len = Math.hypot(bx - ax, by - ay);
      for (let d = 2; d + 2.5 < len - 2; d += 6) {
        const at = k => [ax + (bx - ax) * k / len, ay + (by - ay) * k / len];
        dashes.push(beam(at(d), at(d + 2.2), 0.01, 0.16, 0.09));
      }
    }
  }
  mesh(dashes, lambert({ color: '#eeeade' }));
  mesh(M.kerbs.flatMap(k => k.slice(1).map((p, i) => beam(k[i], p, 0.16, 0.25, 0.1))), lambert({ color: '#b5402f' }));

  // pitches and water
  const turf = lambert({ map: noiseTexture('#6fa04e', ['#659446', '#7aac58']) });
  const clay = lambert({ map: noiseTexture('#b9875a', ['#a9784d', '#c79668']) });
  const lines = new THREE.LineBasicMaterial({ color: '#f3f0e6' });
  for (const p of M.pitches) {
    if (p.k === 'swimming_pool') continue;
    mesh([flat([p.p], 0.085, 6)], /basket|tennis|volley|cricket/.test(p.s) ? clay : turf);
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(p.p.map(q => new THREE.Vector3(q[0], 0.14, -q[1]))), lines));
  }
  mesh(M.water.map(w => flat([w], 0.11, 8)), new THREE.MeshPhongMaterial({ color: '#3b86b8', shininess: 90 }));

  // buildings: merged by wall colour
  const tones = { nab: '#d8c7ae', palash: '#c98f6b', kadamba: '#c9785a', bakul: '#b86a52', tower: '#cfd3d8', villa: '#e3d3b5', quarters: '#d9b48f',
    campus: '#c7a98b', academic: '#c4785c', mess: '#c9b26b', guest: '#e6ddcc', stadium: '#9fb0bd', arena: '#8fa3b5', kiosk: '#c96f4a', construction: '#a9a49a', generic: '#d6c3a5' };
  const walls = {}, roofs = [], trims = [], signs = new Set();
  const volume = (rings, y0, y1, tone) => {
    (walls[tone] ||= []).push(faces(rings, y0, y1));
    roofs.push(flat(rings, y1, 4));
    for (const ring of rings) for (const [a, c] of edges(ring)) trims.push(beam(a, c, 0.6, 0.3, y1 + 0.25));
  };
  for (const b of M.buildings) {
    const h = b.l * 3.2;
    volume(b.r, 0, h, tones[b.k] || tones.generic);
    if (b.n && !signs.has(b.n)) {
      signs.add(b.n);
      const p = b.r[0], s = label(b.n);
      s.position.set(p.reduce((a, q) => a + q[0], 0) / p.length, h + 3, -p.reduce((a, q) => a + q[1], 0) / p.length);
      scene.add(s);
    }
  }
  for (const p of M.parts) {
    const top = Math.max(p.l, p.m + 0.2) * 3.2;
    if (p.k === 'porch' || p.k === 'roof') { // a slab overhead that you can walk under
      roofs.push(flat(p.r, top, 4));
      for (const [a, c] of edges(p.r[0])) trims.push(beam(a, c, 0.3, 0.3, top));
    } else volume(p.r, p.m * 3.2, top + 0.05, tones.generic);
  }
  for (const [tone, geos] of Object.entries(walls)) mesh(geos, lambert({ map: facade(tone), ...two }), true);
  mesh(roofs, lambert({ color: '#9a9289', ...two }), true);
  mesh(trims, lambert({ color: '#efe6d6' }), true);

  // compound walls and fences
  const solidWalls = [], rails = [];
  for (const w of M.walls) for (let i = 1; i < w.p.length; i++) {
    const a = w.p[i - 1], b = w.p[i];
    if (w.k === 'wall') solidWalls.push(beam(a, b, w.h, 0.3, w.h / 2));
    else {
      rails.push(beam(a, b, 0.08, 0.07, w.h * 0.9), beam(a, b, 0.08, 0.07, w.h * 0.45));
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 0; d < len; d += 2) rails.push(new THREE.BoxGeometry(0.1, w.h, 0.1)
        .translate(a[0] + (b[0] - a[0]) * d / len, w.h / 2, -(a[1] + (b[1] - a[1]) * d / len)));
    }
  }
  mesh(solidWalls, lambert({ color: '#b9a58c' }), true);
  mesh(rails, lambert({ color: '#4a4f55' }), true);

  // trees, in blocks so only the ones in view are drawn
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1, 6).translate(0, 0.5, 0);
  const leafGeo = mergeGeometries([[0, 0, 0, 1], [0.55, -0.25, 0.2, 0.65], [-0.5, -0.15, -0.3, 0.7], [0.05, 0.55, -0.1, 0.65]]
    .map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 0).translate(x, y, z)));
  const bark = lambert({ color: '#6b4a2f' }), foliage = lambert({ color: '#ffffff', flatShading: true });
  const blocks = new Map();
  for (const t of M.trees) {
    const k = `${Math.floor(t[0] / 90)},${Math.floor(t[1] / 90)}`;
    (blocks.get(k) || blocks.set(k, []).get(k)).push(t);
  }
  const o = new THREE.Object3D(), tint = new THREE.Color(), hues = [0.27, 0.31, 0.23, 0.34, 0.25];
  for (const list of blocks.values()) {
    const trunks = new THREE.InstancedMesh(trunkGeo, bark, list.length), leaves = new THREE.InstancedMesh(leafGeo, foliage, list.length);
    list.forEach(([x, y, r, h, species], i) => {
      const crown = Math.min(r * 0.6, 3.4), top = Math.max(h * 0.65, 3);
      o.position.set(x, 0, -y); o.rotation.y = rand() * 6.28; o.scale.set(1, top, 1); o.updateMatrix(); trunks.setMatrixAt(i, o.matrix);
      o.position.y = top; o.scale.setScalar(crown); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix);
      leaves.setColorAt(i, tint.setHSL(hues[species % 5] + rand() * 0.03, 0.45, 0.23 + rand() * 0.1));
      addSolid(x, y, 0.3);
    });
    trunks.castShadow = leaves.castShadow = true;
    scene.add(trunks, leaves);
  }

  // street furniture and parked vehicles
  const metal = lambert({ color: '#2f3438' }), wood = lambert({ color: '#9a6b3f' }), glow = new THREE.MeshBasicMaterial({ color: '#ffeaa0' });
  M.lamps.forEach(([x, y]) => addSolid(x, y, 0.2));
  mesh(M.lamps.map(([x, y]) => new THREE.CylinderGeometry(0.07, 0.11, 4.2, 6).translate(x, 2.1, -y)), metal, true);
  mesh(M.lamps.map(([x, y]) => new THREE.SphereGeometry(0.24, 8, 6).translate(x, 4.35, -y)), glow);
  const part = (w, h, d, px, py, pz, x, y, a) => new THREE.BoxGeometry(w, h, d).translate(px, py, pz).rotateY(a).translate(x, 0, -y);
  const seats = [], legs = [];
  for (const [x, y, a] of M.benches) {
    seats.push(part(1.6, 0.08, 0.5, 0, 0.48, 0, x, y, a), part(1.6, 0.4, 0.07, 0, 0.82, -0.25, x, y, a));
    legs.push(part(0.08, 0.46, 0.44, -0.65, 0.23, 0, x, y, a), part(0.08, 0.46, 0.44, 0.65, 0.23, 0, x, y, a));
    addSolid(x, y, 0.6);
  }
  mesh(seats, wood, true); mesh(legs, metal, true);
  const paints = ['#b8433a', '#2f5d8a', '#d9d9d6', '#3b3f45', '#8a8f96'], bodies = paints.map(() => []), glass = [], tyres = [];
  for (const [x, y, a, k] of M.cars) {
    bodies[k % 5].push(part(4, 0.6, 1.8, 0, 0.6, 0, x, y, a), part(2, 0.1, 1.66, -0.3, 1.46, 0, x, y, a));
    glass.push(part(2.1, 0.5, 1.62, -0.3, 1.16, 0, x, y, a));
    for (const [px, pz] of [[-1.3, -0.85], [1.3, -0.85], [-1.3, 0.85], [1.3, 0.85]]) tyres.push(part(0.62, 0.62, 0.24, px, 0.32, pz, x, y, a));
    for (const s of [-1.1, 1.1]) addSolid(x + Math.cos(a) * s, y + Math.sin(a) * s, 0.95);
  }
  bodies.forEach((g, i) => mesh(g, lambert({ color: paints[i] }), true));
  mesh(glass, lambert({ color: '#33475a' }));
  for (const [x, y, a] of M.bikes) tyres.push(part(0.5, 0.55, 0.1, -0.55, 0.3, 0, x, y, a), part(0.5, 0.55, 0.1, 0.55, 0.3, 0, x, y, a), part(1, 0.12, 0.12, 0, 0.62, 0, x, y, a));
  mesh(tyres, metal, true);

  return { lamps: M.lamps };
}

/** Is a building between the player and the camera? The camera then looks down more steeply. */
export function hidden(player, camera) {
  for (let t = 0.02; t < 1; t += 0.025) {
    const x = player.x + (camera.x - player.x) * t, y = player.y + (camera.y - player.y) * t, h = 1 + (camera.height - 1) * t;
    if (h > 25) break;
    if (buildingGrid.at(x, y).some(b => b.l * 3.2 > h && inRings(x, y, b.r))) return true;
  }
  return false;
}
