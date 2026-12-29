// Builds the campus from window.MAP. World units are metres: x = east, z = south, y = up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M = window.MAP;
export const BOUNDS = M.bounds; // [west, east, south, north] in map coordinates
const V = (x, n, y = 0) => new THREE.Vector3(x, y, -n);

// deterministic random, so the campus looks the same on every load
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function noiseTexture(base, specks, size = 256, count = 5000) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    g.fillStyle = specks[(rand() * specks.length) | 0];
    g.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// flat polygon at height y, textured in world metres
function flat(pts, y, tile) {
  const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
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
  const pos = [];
  const tri = (a, b, c) => pos.push(a[0], y, -a[1], b[0], y, -b[1], c[0], y, -c[1]);
  for (let i = 1; i < pts.length; i++) {
    tri(left[i - 1], right[i - 1], right[i]); tri(left[i - 1], right[i], left[i]);
  }
  for (const p of [pts[0], pts[pts.length - 1]]) for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, b = (i + 1) / 16 * Math.PI * 2;
    tri(p, [p[0] + Math.cos(a) * h, p[1] + Math.sin(a) * h], [p[0] + Math.cos(b) * h, p[1] + Math.sin(b) * h]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / tile, pos[i + 2] / tile);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export function segmentDistance(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
function inPolygon(x, y, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) &&
        x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
  }
  return inside;
}
const edgeDistance = (x, y, p) =>
  p.reduce((d, a, i) => { const b = p[(i + 1) % p.length]; return Math.min(d, segmentDistance(x, y, a[0], a[1], b[0], b[1])); }, Infinity);
const onRoad = (x, y, margin, skip) => M.roads.some(r => r !== skip && r.p.some((b, i) =>
  i && segmentDistance(x, y, r.p[i - 1][0], r.p[i - 1][1], b[0], b[1]) < r.w / 2 + margin));
const inSolid = (x, y, margin) => solids.some(s =>
  x > s.x0 - margin && x < s.x1 + margin && y > s.y0 - margin && y < s.y1 + margin &&
  (inPolygon(x, y, s.p) || edgeDistance(x, y, s.p) < margin));

// ---------- collision ----------
const solids = [...M.buildings.map(b => b.p), ...M.water].map(p => ({
  p,
  x0: Math.min(...p.map(v => v[0])), x1: Math.max(...p.map(v => v[0])),
  y0: Math.min(...p.map(v => v[1])), y1: Math.max(...p.map(v => v[1])),
}));
const CELL = 8, posts = new Map(); // round obstacles: tree trunks, lamp posts, benches
function addPost(x, y, r) {
  const k = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
  const list = posts.get(k) || posts.set(k, []).get(k), post = [x, y, r];
  list.push(post);
  return () => { const i = list.indexOf(post); if (i >= 0) list.splice(i, 1); };
}
/** Add a round obstacle. Returns a function that removes it again. */
export const addSolid = addPost;
export const inBuilding = (x, y) => M.buildings.some((b, i) => {
  const s = solids[i];
  return x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1 && inPolygon(x, y, b.p);
});
/** Is a circle of radius r at map position (x, y) overlapping something solid? */
export function blocked(x, y, r) {
  const [X0, X1, Y0, Y1] = BOUNDS;
  if (x < X0 + r || x > X1 - r || y < Y0 + r || y > Y1 - r) return true;
  if (inSolid(x, y, r)) return true;
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
    for (const [px, py, pr] of posts.get(`${cx + i},${cy + j}`) || [])
      if (Math.hypot(x - px, y - py) < r + pr) return true;
  return false;
}

// ---------- scenery ----------
function facade(wall) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = wall; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, 128, 8);       // floor slab
  g.fillStyle = '#efe9dd'; g.fillRect(32, 34, 64, 62);             // window frame
  g.fillStyle = '#3d5566'; g.fillRect(37, 39, 54, 52);             // glass
  g.fillStyle = '#7f9aab'; g.fillRect(37, 39, 54, 14);
  g.fillStyle = '#efe9dd'; g.fillRect(62, 39, 4, 52);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(30, 96, 68, 5);      // sill shadow
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function sign(text) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = 'bold 44px system-ui';
  g.font = font; c.width = g.measureText(text).width + 40; c.height = 68;
  g.fillStyle = '#163a5fdd'; g.fillRect(0, 0, c.width, c.height);
  g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 20, 36);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
  s.scale.set(c.width / 45, c.height / 45, 1);
  return s;
}

export function buildWorld(scene) {
  const [X0, X1, Y0, Y1] = BOUNDS;
  const lambert = o => new THREE.MeshLambertMaterial(o);
  const mesh = (geos, material, cast = false) => {
    if (!geos.length) return;
    const m = new THREE.Mesh(mergeGeometries(geos), material);
    m.receiveShadow = true; m.castShadow = cast; scene.add(m); return m;
  };

  // ground
  const grass = noiseTexture('#5d8a45', ['#4e7a39', '#6c9a50', '#739f57', '#557f3f']);
  mesh([flat([[X0 - 60, Y0 - 60], [X1 + 60, Y0 - 60], [X1 + 60, Y1 + 60], [X0 - 60, Y1 + 60]], 0, 8)], lambert({ map: grass }));

  // roads and footpaths: every kerb goes down first and every surface on top, so junctions merge cleanly
  const foot = r => /footway|path|steps|pedestrian|track/.test(r.k);
  const drive = M.roads.filter(r => !foot(r)), walk = M.roads.filter(r => foot(r) && r.k !== 'track');
  const tracks = M.roads.filter(r => r.k === 'track');
  const asphalt = noiseTexture('#4a4c50', ['#3f4145', '#56585c', '#606266']);
  const paving = noiseTexture('#b5ab99', ['#a59b89', '#c3b9a7', '#9d9482']);
  const side = { side: THREE.DoubleSide };
  mesh(walk.map(r => ribbon(r.p, Math.max(r.w, 2), 0.02)), lambert({ map: paving, ...side }));
  mesh(tracks.map(r => ribbon(r.p, r.w, 0.03)), lambert({ map: noiseTexture('#a9805a', ['#98714d', '#b98f68']), ...side }));
  mesh(drive.map(r => ribbon(r.p, r.w + 2.4, 0.04)), lambert({ map: paving, ...side }));  // pavement
  mesh(drive.map(r => ribbon(r.p, r.w + 0.5, 0.06)), lambert({ color: '#e4e0d4', ...side })); // kerb
  mesh(drive.map(r => ribbon(r.p, r.w, 0.08)), lambert({ map: asphalt, ...side }));
  const dashes = [];
  for (const r of drive) {
    if (r.w < 5) continue;
    let run = 0;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, ay] = r.p[i - 1], [bx, by] = r.p[i], len = Math.hypot(bx - ax, by - ay);
      for (let d = (6 - run % 6) % 6; d + 2.5 < len; d += 6) {
        const at = k => [ax + (bx - ax) * k / len, ay + (by - ay) * k / len];
        const mid = at(d + 1.25);
        if (!onRoad(mid[0], mid[1], 0.5, r)) dashes.push(ribbonFlat(at(d), at(d + 2.5), 0.18, 0.1));
      }
      run += len;
    }
  }
  mesh(dashes, lambert({ color: '#f3f0e6', ...side }));

  // pitches and water
  const turf = noiseTexture('#6fa04e', ['#659446', '#7aac58']);
  const clay = noiseTexture('#b9875a', ['#a9784d', '#c79668']);
  for (const p of M.pitches) {
    const pool = p.k === 'swimming_pool';
    if (pool) continue;
    mesh([flat(p.p, 0.012, 6)], lambert({ map: /basket|tennis|volley|cricket/.test(p.s) ? clay : turf }));
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(p.p.map(q => V(q[0], q[1], 0.14))),
      new THREE.LineBasicMaterial({ color: '#f3f0e6' })));
  }
  mesh(M.water.map(w => flat(w, 0.11, 8)), new THREE.MeshPhongMaterial({ color: '#3b86b8', shininess: 90 }));

  // buildings
  const walls = ['#d9b48f', '#c98f6b', '#e3d3b5', '#c7a98b', '#d6c3a5'].map(facade);
  const buildings = M.buildings.map((b, i) => {
    const h = b.l * 3.2, group = new THREE.Group();
    const wallMat = lambert({ map: walls[i % walls.length], side: THREE.DoubleSide });
    const roofMat = lambert({ color: '#9a9289' }), trimMat = lambert({ color: '#efe6d6' });
    const pos = [], uv = [];
    let along = 0;
    for (let j = 0; j < b.p.length; j++) {
      const a = b.p[j], c = b.p[(j + 1) % b.p.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const u0 = along / 3.2, u1 = (along + len) / 3.2; along += len;
      const q = [[a, 0, u0], [c, 0, u1], [c, h, u1], [a, 0, u0], [c, h, u1], [a, h, u0]];
      for (const [p, y, u] of q) { pos.push(p[0], y, -p[1]); uv.push(u, y / 3.2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const body = new THREE.Mesh(g, wallMat);
    const roof = new THREE.Mesh(flat(b.p, h, 4), roofMat);
    const trim = new THREE.Mesh(mergeGeometries(b.p.map((a, j) => {
      const c = b.p[(j + 1) % b.p.length];
      return new THREE.BoxGeometry(Math.hypot(c[0] - a[0], c[1] - a[1]) + 0.3, 0.7, 0.35)
        .rotateY(Math.atan2(c[1] - a[1], c[0] - a[0]))
        .translate((a[0] + c[0]) / 2, h + 0.3, -(a[1] + c[1]) / 2);
    })), trimMat);
    for (const m of [body, roof, trim]) { m.castShadow = m.receiveShadow = true; group.add(m); }
    if (b.n) {
      const cx = b.p.reduce((s, p) => s + p[0], 0) / b.p.length, cy = b.p.reduce((s, p) => s + p[1], 0) / b.p.length;
      const s = sign(b.n); s.position.copy(V(cx, cy, h + 3)); group.add(s);
    }
    scene.add(group);
    return { p: b.p, h, group, cut: 0 };
  });

  // trees: skip any that would stand in a road or inside a wall
  const trees = M.trees.filter(([x, y]) => !onRoad(x, y, 1) && !inSolid(x, y, 1.5));
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1, 7).translate(0, 0.5, 0);
  const leafGeo = mergeGeometries([[0, 0, 0, 1], [0.55, -0.25, 0.2, 0.65], [-0.5, -0.15, -0.3, 0.7], [0.05, 0.55, -0.1, 0.65]]
    .map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)));
  const trunks = new THREE.InstancedMesh(trunkGeo, lambert({ color: '#6b4a2f' }), trees.length);
  const leaves = new THREE.InstancedMesh(leafGeo, lambert({ color: '#ffffff', flatShading: true }), trees.length);
  const o = new THREE.Object3D(), tint = new THREE.Color(), crowns = [];
  trees.forEach(([x, y, r, h], i) => {
    const crown = Math.min(r * 0.6, 3), top = Math.max(h * 0.65, 3.2);
    o.position.copy(V(x, y)); o.rotation.y = rand() * 6.28; o.scale.set(1, top, 1); o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    const trunk = o.matrix.clone();
    o.position.y = top; o.scale.setScalar(crown); o.updateMatrix();
    leaves.setMatrixAt(i, o.matrix);
    crowns.push({ x, y, top, size: crown, matrix: o.matrix.clone(), trunk, hidden: false, thin: false });
    leaves.setColorAt(i, tint.setHSL(0.27 + rand() * 0.07, 0.45, 0.24 + rand() * 0.1));
    addPost(x, y, 0.35);
  });
  trunks.castShadow = leaves.castShadow = true;
  scene.add(trunks, leaves);

  // lamps and benches
  const metal = lambert({ color: '#2f3438' }), glow = new THREE.MeshBasicMaterial({ color: '#ffeaa0' });
  const wood = lambert({ color: '#9a6b3f' });
  const free = ([x, y]) => !inSolid(x, y, 0.5) && !onRoad(x, y, -0.2);
  const lamps = M.lamps.filter(free);
  lamps.forEach(([x, y]) => addPost(x, y, 0.2));
  mesh(lamps.map(([x, y]) => new THREE.CylinderGeometry(0.07, 0.11, 4.2, 8).translate(x, 2.1, -y)), metal, true);
  mesh(lamps.map(([x, y]) => new THREE.SphereGeometry(0.24, 10, 8).translate(x, 4.35, -y)), glow);
  const benches = M.benches.filter(free), seats = [], legs = [];
  for (const [x, y, a] of benches) {
    const part = (w, h, d, px, py, pz) => new THREE.BoxGeometry(w, h, d).translate(px, py, pz).rotateY(a).translate(x, 0, -y);
    seats.push(part(1.6, 0.08, 0.5, 0, 0.48, 0), part(1.6, 0.4, 0.07, 0, 0.82, -0.25));
    legs.push(part(0.08, 0.46, 0.44, -0.65, 0.23, 0), part(0.08, 0.46, 0.44, 0.65, 0.23, 0));
    addPost(x, y, 0.7);
  }
  mesh(seats, wood, true); mesh(legs, metal, true);

  return { buildings, trees, crowns, leaves, trunks, lamps };
}

function ribbonFlat(a, b, width, y) {
  const g = new THREE.PlaneGeometry(Math.hypot(b[0] - a[0], b[1] - a[1]), width).rotateX(-Math.PI / 2);
  return g.rotateY(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, y, -(a[1] + b[1]) / 2);
}

/** Cut any building that stands between the camera and the player down to a low wall. */
export function cutBuildings(buildings, player, camera, dt) {
  const cx = camera.position.x, cy = -camera.position.z;
  for (const b of buildings) {
    let hide = false;
    // test the player and a little to each side, so the cut happens before they disappear
    for (const side of [-2, 0, 2]) for (let t = 0; t <= 1 && !hide; t += 0.04) {
      const height = 1 + (camera.position.y - 1) * t;
      if (height < b.h + 1 && inPolygon(player.x + side + (cx - player.x - side) * t, player.y + (cy - player.y) * t, b.p)) hide = true;
    }
    b.cut = THREE.MathUtils.damp(b.cut, hide ? 1 : 0, 10, dt);
    b.group.scale.y = 1 - b.cut * (1 - 0.8 / b.h);
    for (const child of b.group.children) if (child.isSprite) child.visible = b.cut < 0.5;
  }
}

/** Shrink the crown or trunk of any tree that would hide the player from the camera. */
export function thinTrees({ crowns, leaves, trunks }, player, camera) {
  const cx = camera.position.x, cy = -camera.position.z, small = new THREE.Matrix4();
  const shrink = (x, y, z) => new THREE.Vector3(x, y, z);
  let changed = false;
  crowns.forEach((c, i) => {
    // how far the sight line is from the tree, and how high it is when it passes
    const dx = cx - player.x, dy = cy - player.y;
    const t = Math.max(0, Math.min(1, ((c.x - player.x) * dx + (c.y - player.y) * dy) / (dx * dx + dy * dy || 1)));
    const gap = Math.hypot(c.x - player.x - dx * t, c.y - player.y - dy * t);
    const height = 1 + (camera.position.y - 1) * t;
    const hide = gap < c.size + 0.8 && Math.abs(height - c.top) < c.size * 1.4;
    const thin = t > 0 && gap < 0.9 && height < c.top + 1;
    if (hide !== c.hidden) {
      c.hidden = hide; changed = true;
      leaves.setMatrixAt(i, hide ? small.copy(c.matrix).scale(shrink(0.2, 0.2, 0.2)) : c.matrix);
    }
    if (thin !== c.thin) {
      c.thin = thin; changed = true;
      trunks.setMatrixAt(i, thin ? small.copy(c.trunk).scale(shrink(0.3, 0.12, 0.3)) : c.trunk);
    }
  });
  if (changed) leaves.instanceMatrix.needsUpdate = trunks.instanceMatrix.needsUpdate = true;
}
