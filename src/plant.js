// The shell and fittings of Bot Works: a dark, lit plant. In the building's own metres: x east, z south, the floor
// at y = 0, the gate in the west wall. Everything that stands still is welded into one mesh per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawMark } from './logo.js';
import { botSkins, gunGeometry, standingBot } from './botbody.js';

const lit = (color, extra) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.45, metalness: 0.45, ...extra });
const glow = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const glass = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

/** A plane showing what `draw` paints; `.paint(…)` draws it afresh. */
function screen(width, height, px, draw) {
  const canvas = document.createElement('canvas'); canvas.width = px; canvas.height = Math.round(px * height / width);
  const g = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  mesh.paint = (...more) => { draw(g, canvas.width, canvas.height, ...more); map.needsUpdate = true; };
  mesh.paint(0);
  return mesh;
}

// how high each floor is above the first, where the roof is, and the stair well, all in the building's own metres
export const FLOORS = [0, 7.45, 12.45, 17.45], ROOF = 22.2, STAIR = { x0: -8.7, x1: -5.9, z0: -11.4, z1: -4 };
// the armoury is the third floor; its gun line stands inside a laser cage, and the shaft takes what it makes downstairs
export const ARMOURY = FLOORS[2], CAGE = { x0: -3, x1: 8, z0: -6.5, z1: 8 }, SHAFT = { x: 6.6, z: 3.27, half: 0.55 };

export function createPlant(group, w, d) {
  const bins = new Map();
  /** Add a still part. */
  function put(geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    (bins.get(material) || bins.set(material, []).get(material)).push(g);
  }
  const box = (a, b, c, m, x, y, z, rx, ry, rz) => put(new THREE.BoxGeometry(a, b, c), m, x, y, z, rx, ry, rz);
  const cyl = (top, bottom, h, m, x, y, z, rx, ry, rz, sides = 20) => put(new THREE.CylinderGeometry(top, bottom, h, sides), m, x, y, z, rx, ry, rz);
  const ring = (r, tube, m, x, y, z, rx = Math.PI / 2, ry = 0) => put(new THREE.TorusGeometry(r, tube, 8, 40), m, x, y, z, rx, ry);
  const move = (geometry, material, x, y, z, parent = group) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; };

  const HULL = lit('#2a313d', { emissiveIntensity: 0.3 }), PANEL = lit('#39424f'), PALE = lit('#c3ccd8', { emissiveIntensity: 0.3 }),
    BLACK = lit('#11151c'), STEEL = lit('#8b96a5', { metalness: 0.8, roughness: 0.3 });
  const CYAN = glow('#53e0ff'), BLUE = glow('#2f7bff'), RED = glow('#ff3b56'), WHITE = glow('#eaf7ff'), AMBER = glow('#ffb347');
  const GLASS = glass('#7fd4ff', 0.16), HOLO = new THREE.MeshBasicMaterial({ color: '#53e0ff', wireframe: true, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
  const solids = []; // rectangles on the floor you cannot walk through: [x0, z0, x1, z1]
  const solid = (x, z, rx, rz) => solids.push([x - rx, z - rz, x + rx, z + rz]);
  const turning = [], pulses = [];
  const X = w / 2, Z = d / 2, TOP = 7.2;

  // ---------- the shell ----------
  box(w + 1, 1.6, d + 1, BLACK, 0, -0.8, 0); // the slab, deep enough to meet sloping ground
  for (const z of [-Z + 0.15, Z - 0.15]) box(w, TOP, 0.3, HULL, 0, TOP / 2, z);
  box(0.3, TOP, d, HULL, X - 0.15, TOP / 2, 0);
  for (const s of [-1, 1]) box(0.3, TOP, Z - 3.5, HULL, -X + 0.15, TOP / 2, s * (Z + 3.5) / 2);
  box(0.3, TOP - 4.8, 7, HULL, -X + 0.15, (TOP + 4.8) / 2, 0);
  /** A run of wall seen from outside: `len` long, facing `ry`, its middle at (x, z). Panels, a window band, lit seams. */
  function facade(x, z, len, ry) {
    const n = Math.round(len / 2.3), step = len / n, out = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)), along = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry));
    const at = (a, o) => [x + along.x * a + out.x * o, z + along.z * a + out.z * o];
    const slab = (m, a, o, y, wide, tall, deep) => { const [px, pz] = at(a, o); box(wide, tall, deep, m, px, y, pz, 0, ry); };
    for (let i = 0; i < n; i++) {
      const a = -len / 2 + step * (i + 0.5);
      slab(i % 2 ? PANEL : HULL, a, 0.06, 1.5, step - 0.12, 2.7, 0.12);
      slab(i % 2 ? HULL : PANEL, a, 0.1, 5.9, step - 0.12, 2.2, 0.2);
      slab(PALE, a, 0.24, 6.6 - (i % 3) * 0.5, step * 0.55, 0.12, 0.1);
      slab(BLACK, a, 0.05, 3.9, step - 0.1, 1.5, 0.1); slab(i % 4 === 1 ? AMBER : BLUE, a, 0.12, 3.9, step - 0.5, 1.05, 0.05);
      for (let k = 0; k < 4; k++) slab(BLACK, a - step * 0.28 + k * step * 0.18, 0.16, 3.9, 0.05, 1.15, 0.04);
      if (i % 2 === 0) { // a slanted fin with a light up its edge
        const [px, pz] = at(a - step / 2, 0.55);
        box(0.22, 6.4, 0.7, PALE, px, 3.2, pz, 0, ry);
        const [lx, lz] = at(a - step / 2, 0.93); box(0.07, 6.2, 0.05, CYAN, lx, 3.2, lz, 0, ry);
      }
    }
    for (const [y, m] of [[0.12, CYAN], [3.05, CYAN], [4.75, BLUE]]) slab(m, 0, 0.2, y, len, 0.07, 0.06);
  }
  facade(X, 0, d, Math.PI / 2); facade(0, -Z, w, Math.PI); facade(0, Z, w, 0);
  for (const s of [-1, 1]) facade(-X, s * (Z + 4.2) / 2, Z - 4.2, -Math.PI / 2);

  // the floors above, each a slab with the stair well left open, then the roof
  const slab = (x0, x1, z0, z1, y) => { const m = move(new THREE.BoxGeometry(x1 - x0, 0.25, z1 - z0), HULL, (x0 + x1) / 2, y - 0.125, (z0 + z1) / 2); m.castShadow = false; m.receiveShadow = true; };
  for (const y of FLOORS.slice(1)) {
    slab(-X, STAIR.x0, -Z, Z, y);
    const h = SHAFT.half; slab(STAIR.x1, SHAFT.x - h, -Z, Z, y); slab(SHAFT.x + h, X, -Z, Z, y); slab(SHAFT.x - h, SHAFT.x + h, -Z, SHAFT.z - h, y); slab(SHAFT.x - h, SHAFT.x + h, SHAFT.z + h, Z, y); slab(STAIR.x0, STAIR.x1, -Z, STAIR.z0, y); slab(STAIR.x0, STAIR.x1, STAIR.z1, Z, y);
    for (let z = -Z + 2; z < Z; z += 4) box(w - 4.6, 0.012, 0.06, BLUE, 1.6, y + 0.008, z);
  }
  slab(-X, X, -Z, Z, ROOF + 0.25);
  // their walls: a sill, a long window you can see the campus through, a header, and lit fins outside
  FLOORS.slice(1).forEach((y, i) => {
    const top = i + 2 < FLOORS.length ? FLOORS[i + 2] - 0.25 : ROOF, tall = top - y;
    for (const [len, x, z, ry] of [[d, X - 0.15, 0, Math.PI / 2], [d, -X + 0.15, 0, -Math.PI / 2], [w, 0, -Z + 0.15, Math.PI], [w, 0, Z - 0.15, 0]]) {
      const out = [Math.sin(ry), Math.cos(ry)], along = [Math.cos(ry), -Math.sin(ry)];
      const part = (m, a, o, py, wide, high, deep) => box(wide, high, deep, m, x + along[0] * a + out[0] * o, py, z + along[1] * a + out[1] * o, 0, ry);
      part(HULL, 0, 0, y + 0.5, len, 1, 0.3); part(HULL, 0, 0, top - 0.45, len, 0.9, 0.3);
      part(glass('#7fd4ff', 0.12), 0, 0, y + (tall - 0.9 + 1) / 2, len, tall - 1.9, 0.04);
      const n = Math.round(len / 2.8);
      for (let k = 0; k <= n; k++) { const a = -len / 2 + k * len / n; part(PANEL, a, 0, y + tall / 2, 0.22, tall, 0.34); if (k % 2) { part(PALE, a, 0.45, y + tall / 2, 0.16, tall + 0.3, 0.55); part(CYAN, a, 0.75, y + tall / 2, 0.06, tall, 0.05); } }
      part(CYAN, 0, 0.2, y - 0.12, len, 0.08, 0.06); part(BLUE, 0, 0.2, top - 0.8, len, 0.06, 0.06);
    }
  });
  // the stair: two flights to a floor, with a half landing at the far end
  const lane = (STAIR.x1 - STAIR.x0) / 2, west = STAIR.x0 + lane / 2, east = STAIR.x1 - lane / 2, run = STAIR.z1 - STAIR.z0 - 1.3 - 0.15;
  for (let i = 0; i + 1 < FLOORS.length; i++) {
    const y = FLOORS[i], half = (FLOORS[i + 1] - y) / 2, steps = Math.round(half / 0.2), tread = run / steps;
    for (let k = 0; k < steps; k++) {
      const up = (k + 1) / steps * half, z = STAIR.z1 - 0.15 - (k + 0.5) * tread;
      box(lane - 0.08, 0.12, tread + 0.02, PANEL, west, y + up - 0.06, z); box(lane - 0.1, 0.025, 0.04, CYAN, west, y + up, z + tread / 2);
      box(lane - 0.08, 0.12, tread + 0.02, PANEL, east, y + 2 * half - up + 0.14 - 0.06, z); box(lane - 0.1, 0.025, 0.04, CYAN, east, y + 2 * half - up + 0.14, z + tread / 2);
    }
    box(2 * lane - 0.08, 0.14, 1.3, PANEL, (STAIR.x0 + STAIR.x1) / 2, y + half - 0.07, STAIR.z0 + 0.65);
    const slope = Math.atan2(half, run), long = Math.hypot(half, run), z = STAIR.z1 - 0.15 - run / 2;
    for (const x of [STAIR.x0 + 0.04, STAIR.x0 + lane]) box(0.05, 0.05, long, BLUE, x, y + half / 2 + 1, z, slope);
    for (const x of [STAIR.x0 + lane, STAIR.x1 - 0.04]) box(0.05, 0.05, long, BLUE, x, y + half * 1.5 + 1, z, -slope);
  }
  for (const y of FLOORS.slice(1)) for (const x of [STAIR.x0, STAIR.x1]) { box(0.06, 0.06, STAIR.z1 - STAIR.z0, PALE, x, y + 1.05, (STAIR.z0 + STAIR.z1) / 2); for (let z = STAIR.z0; z <= STAIR.z1; z += 1.48) box(0.05, 1.05, 0.05, STEEL, x, y + 0.52, z); }

  // the roof: a parapet, a glazed spine, fans, a dish and masts
  for (const s of [-1, 1]) { box(w + 0.6, 0.7, 0.3, PALE, 0, ROOF + 0.55, s * (Z + 0.1)); box(0.3, 0.7, d + 0.6, PALE, s * (X + 0.1), ROOF + 0.55, 0); box(w + 0.7, 0.08, 0.36, CYAN, 0, ROOF + 0.95, s * (Z + 0.1)); box(0.36, 0.08, d + 0.7, CYAN, s * (X + 0.1), ROOF + 0.95, 0); }
  put(new THREE.CylinderGeometry(2.6, 2.6, d - 6, 24, 1, true, -Math.PI / 2, Math.PI), glass('#8fdcff', 0.35), 0, ROOF + 0.25, 0, -Math.PI / 2);
  for (let z = -Z + 3; z <= Z - 3; z += 2.75) put(new THREE.TorusGeometry(2.62, 0.07, 6, 24, Math.PI), PALE, 0, ROOF + 0.25, z);
  for (const [x, z] of [[-6, -8], [-6, -3], [-6, 3], [-6, 8], [6, 6], [6, 10]]) {
    cyl(1.2, 1.3, 0.7, PANEL, x, ROOF + 0.6, z); ring(1.15, 0.06, CYAN, x, ROOF + 0.97, z);
    const fan = new THREE.Group(); fan.position.set(x, ROOF + 1, z); group.add(fan);
    for (let k = 0; k < 5; k++) { const blade = move(new THREE.BoxGeometry(1, 0.04, 0.3), STEEL, 0, 0, 0, fan); blade.rotation.set(0.35, k * Math.PI * 2 / 5, 0, 'YXZ'); blade.position.set(Math.cos(k * Math.PI * 2 / 5) * 0.55, 0, -Math.sin(k * Math.PI * 2 / 5) * 0.55); }
    turning.push([fan, 'y', 4]);
  }
  const dish = new THREE.Group(); dish.position.set(-4.5, ROOF + 2.2, -12); group.add(dish);
  cyl(0.12, 0.18, 1.8, STEEL, -4.5, ROOF + 1.1, -12);
  move(new THREE.SphereGeometry(1.5, 24, 10, 0, Math.PI * 2, 0, 0.9), lit('#c3ccd8', { side: THREE.DoubleSide }), 0, 1.1, 0, dish).rotation.x = Math.PI - 0.8;
  turning.push([dish, 'y', 0.5]);
  // two reactor towers at the back, with rings going round them
  for (const [z, h] of [[-9.5, 6], [-3.5, 4.5]]) {
    const x = 5.8;
    cyl(0.9, 1.35, h, HULL, x, ROOF + h / 2, z); cyl(0.55, 0.55, h * 0.8, CYAN, x, ROOF + h * 0.5, z, 0, 0, 0, 12);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.78; box(0.18, h, 0.3, PALE, x + Math.cos(a) * 1.15, ROOF + h / 2, z + Math.sin(a) * 1.15, 0, -a); }
    cyl(1.2, 0.9, 0.6, PANEL, x, ROOF + h + 0.3, z); ring(1.05, 0.08, RED, x, ROOF + h + 0.62, z);
    for (let k = 0; k < 3; k++) { const hoop = move(new THREE.TorusGeometry(1.7, 0.06, 6, 40), k % 2 ? BLUE : CYAN, x, ROOF + 2 + k * h / 3.4, z); hoop.rotation.x = Math.PI / 2; pulses.push([hoop, k, ROOF + 2 + k * h / 3.4]); }
  }
  for (const [x, z, h] of [[-7.5, 12, 4.5], [7.8, 12.5, 6], [1.5, -12.6, 3.5]]) { cyl(0.05, 0.1, h, STEEL, x, ROOF + h / 2, z); for (let k = 1; k < 4; k++) box(0.7 - k * 0.15, 0.05, 0.05, STEEL, x, ROOF + h * k / 4, z); put(new THREE.SphereGeometry(0.12, 8, 6), RED, x, ROOF + h, z); }

  // the gate: a deep, chamfered portal with light running round it
  for (const [i, reach] of [0.25, 0.85].entries()) {
    const x = -X - reach, half = 3.75 + i * 0.35, high = 4.9 + i * 0.3;
    for (const s of [-1, 1]) {
      box(0.45, high - 0.8, 0.5, i ? PALE : PANEL, x, (high - 0.8) / 2, s * half);
      box(0.45, 1.3, 0.5, i ? PALE : PANEL, x, high - 0.45, s * (half - 0.45), -s * Math.PI / 4);
      box(0.06, high - 1, 0.08, CYAN, x - 0.24, (high - 1) / 2, s * (half - 0.2));
    }
    box(0.45, 0.45, (half - 0.85) * 2, i ? PALE : PANEL, x, high, 0); box(0.06, 0.08, (half - 0.9) * 2, CYAN, x - 0.24, high - 0.24, 0);
  }
  box(1.7, 0.14, 9.4, BLACK, -X - 0.75, 5.75, 0); box(0.08, 0.1, 9.4, CYAN, -X - 1.62, 5.75, 0); // canopy
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) box(0.6, 0.05, 0.18, k % 2 ? CYAN : BLUE, -X - 1 - k * 0.9, 0.02, s * 3.3); // lights up the drive
  const beam = move(new THREE.BoxGeometry(0.04, 0.04, 6.8), RED, -X - 0.3, 1, 0); // the scanner in the gateway
  const name = screen(8.4, 1.9, 1024, (g, cw, ch) => {
    g.fillStyle = '#080d16'; g.fillRect(0, 0, cw, ch); g.strokeStyle = '#53e0ff'; g.lineWidth = 8; g.strokeRect(8, 8, cw - 16, ch - 16);
    drawMark(g, ch / 2, ch / 2, ch * 0.34); g.textAlign = 'center';
    g.fillStyle = '#eaf7ff'; g.font = `900 ${ch * 0.42}px system-ui`; g.fillText('BOT WORKS', cw * 0.6, ch * 0.54);
    g.fillStyle = '#53e0ff'; g.font = `700 ${ch * 0.17}px system-ui`; g.fillText('B L U E   L O C U S   ·   P L A N T  0 1', cw * 0.6, ch * 0.83);
  });
  name.position.set(-X - 0.35, 6.75, 0); name.rotation.y = -Math.PI / 2; group.add(name);
  // the mark, turning in the air above the door
  const emblem = new THREE.Group(); emblem.position.set(-X + 0.2, ROOF + 2.9, 0); group.add(emblem);
  const face = screen(2.2, 2.2, 256, (g, cw) => { g.clearRect(0, 0, cw, cw); drawMark(g, cw / 2, cw / 2, cw * 0.47); });
  face.material.transparent = true; face.material.side = THREE.DoubleSide; face.rotation.y = -Math.PI / 2; emblem.add(face);
  for (const [r, tilt] of [[1.5, 0.35], [1.8, -0.5]]) { const hoop = move(new THREE.TorusGeometry(r, 0.035, 6, 48), CYAN, 0, 0, 0, emblem); hoop.rotation.set(Math.PI / 2 + tilt, 0, 0); turning.push([hoop, 'z', tilt * 3]); }
  turning.push([emblem, 'y', 0.7]);

  // ---------- inside ----------
  const floor = screen(w - 0.6, d - 0.6, 768, (g, cw, ch) => {
    const k = cw / (w - 0.6), px = x => (x + (w - 0.6) / 2) * k, pz = z => (z + (d - 0.6) / 2) * k;
    g.fillStyle = '#1c222c'; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = '#303a48'; g.lineWidth = 2;
    for (let x = -X; x < X; x += 1.5) { g.beginPath(); g.moveTo(px(x), 0); g.lineTo(px(x), ch); g.stroke(); }
    for (let z = -Z; z < Z; z += 1.5) { g.beginPath(); g.moveTo(0, pz(z)); g.lineTo(cw, pz(z)); g.stroke(); }
    g.strokeStyle = '#53e0ff'; g.lineWidth = 0.09 * k; // the walkway, from the gate round the middle
    g.beginPath(); g.moveTo(px(-X), pz(-2.4)); g.lineTo(px(3.6), pz(-2.4 - 0)); g.lineTo(px(3.6), pz(8.6)); g.lineTo(px(-1.6), pz(8.6)); g.lineTo(px(-1.6), pz(-2.4)); g.stroke();
    g.strokeStyle = '#ffb347'; g.lineWidth = 0.14 * k; g.setLineDash([0.35 * k, 0.25 * k]); // keep-clear marks
    for (const [x, z, r] of [[-4.6, 1.2, 1.3], [-6.9, 10.6, 1.9], [0.8, 2.6, 1.7]]) { g.beginPath(); g.arc(px(x), pz(z), r * k, 0, 7); g.stroke(); }
    g.setLineDash([]); g.fillStyle = '#53e0ff'; g.font = `900 ${0.6 * k}px system-ui`; g.textAlign = 'center';
    g.fillText('DANGER · LIVE LINE', px(0.5), pz(7.4));
  });
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.012; group.add(floor);
  // panelled walls with strips of light
  for (let z = -Z + 2; z < Z - 1; z += 2.8) for (const s of [-1, 1]) {
    if (s < 0 && Math.abs(z) < 4.6) continue;
    box(0.12, 5.6, 2.3, PANEL, s * (X - 0.36), 3, z); box(0.06, 5.6, 0.07, s < 0 ? BLUE : CYAN, s * (X - 0.45), 3, z + 1.3);
  }
  for (let x = -X + 1.6; x < X - 1; x += 2.8) for (const s of [-1, 1]) { box(2.3, 5.6, 0.12, PANEL, x, 3, s * (Z - 0.36)); box(0.07, 5.6, 0.06, CYAN, x + 1.3, 3, s * (Z - 0.45)); }
  // ceiling: trusses, light rings and a rail with carriers on it
  for (let z = -Z + 3.5; z < Z; z += 5.25) {
    const from = z > STAIR.z0 - 0.5 && z < STAIR.z1 + 0.5 ? STAIR.x1 : -X + 0.3;
    box(X - 0.3 - from, 0.12, 0.16, STEEL, (X - 0.3 + from) / 2, 6.95, z); box(X - 0.3 - from, 0.12, 0.16, STEEL, (X - 0.3 + from) / 2, 6.35, z);
    for (let x = from + 0.5; x < X - 1; x += 1.5) box(0.07, 0.85, 0.07, STEEL, x + 0.4, 6.65, z, 0, 0, 0.72);
  }
  for (const [x, z] of [[-3, -7], [3, -7], [-5, 5], [1, 2.6], [1, 11.8], [6.5, 3]]) { ring(1.1, 0.07, WHITE, x, 6.85, z); ring(0.6, 0.05, CYAN, x, 6.75, z); }
  const rail = [[-5, -10.5], [2.5, -10.5], [2.5, 6.5], [-5, 6.5]];
  rail.forEach((a, i) => { const b = rail[(i + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]); box(0.14, 0.14, len, BLACK, (a[0] + b[0]) / 2, 5.7, (a[1] + b[1]) / 2, 0, Math.atan2(b[0] - a[0], b[1] - a[1])); });
  const carriers = Array.from({ length: 5 }, (_, i) => {
    const c = new THREE.Group(); group.add(c);
    move(new THREE.BoxGeometry(0.5, 0.2, 0.5), PALE, 0, 5.55, 0, c); move(new THREE.BoxGeometry(0.05, 0.9, 0.05), STEEL, 0, 5, 0, c);
    move(i % 2 ? new THREE.BoxGeometry(0.55, 0.45, 0.35) : new THREE.SphereGeometry(0.3, 12, 8), i % 2 ? STEEL : PALE, 0, 4.4, 0, c);
    move(new THREE.BoxGeometry(0.1, 0.06, 0.52), CYAN, 0, 5.47, 0, c);
    return { c, at: i / 5 };
  });
  const lengths = rail.map((a, i) => Math.hypot(rail[(i + 1) % 4][0] - a[0], rail[(i + 1) % 4][1] - a[1])), round = lengths.reduce((s, l) => s + l, 0);
  // the design table: a turning hologram of the bot being made
  cyl(1.05, 1.25, 0.8, PANEL, 0.8, 0.4, 2.6); ring(1.02, 0.05, CYAN, 0.8, 0.83, 2.6); ring(1.27, 0.04, BLUE, 0.8, 0.05, 2.6); solid(0.8, 2.6, 1.15, 1.15);
  put(new THREE.CylinderGeometry(0.85, 0.55, 2, 24, 1, true), glass('#53e0ff', 0.09), 0.8, 1.85, 2.6);
  const holo = new THREE.Group(); holo.position.set(0.8, 1.05, 2.6); group.add(holo);
  for (const x of [-0.17, 0.17]) move(new THREE.BoxGeometry(0.2, 0.36, 0.24), HOLO, x, 0.2, 0, holo);
  move(new THREE.BoxGeometry(0.62, 0.52, 0.38), HOLO, 0, 0.66, 0, holo); move(new THREE.SphereGeometry(0.33, 10, 8), HOLO, 0, 1.22, 0, holo);
  for (const x of [-0.44, 0.44]) move(new THREE.BoxGeometry(0.16, 0.46, 0.18), HOLO, x, 0.64, 0, holo);
  turning.push([holo, 'y', 0.8]);
  const scan = move(new THREE.TorusGeometry(0.75, 0.02, 6, 36), CYAN, 0.8, 1, 2.6); scan.rotation.x = Math.PI / 2;
  // charging bays along the north wall, a finished bot asleep in each
  for (let i = 0; i < 6; i++) {
    const x = -6.9 + i * 2, z = -Z + 1.35, body = i % 2 ? lit('#2f7bff') : lit('#e8b923');
    cyl(0.72, 0.8, 0.25, PANEL, x, 0.12, z); ring(0.7, 0.04, CYAN, x, 0.27, z); cyl(0.72, 0.72, 0.3, PANEL, x, 2.6, z); ring(0.74, 0.04, BLUE, x, 2.45, z);
    put(new THREE.CylinderGeometry(0.66, 0.66, 2.1, 20, 1, true), GLASS, x, 1.35, z);
    for (const s of [-0.14, 0.14]) box(0.18, 0.3, 0.22, body, x + s, 0.4, z);
    box(0.54, 0.46, 0.34, body, x, 0.78, z); box(0.5, 0.4, 0.42, body, x, 1.25, z);
    for (const s of [-0.37, 0.37]) box(0.15, 0.4, 0.17, body, x + s, 0.77, z);
    for (const s of [-0.11, 0.11]) box(0.08, 0.03, 0.02, CYAN, x + s, 1.25, z + 0.22);
    box(0.06, 2.2, 0.06, STEEL, x, 1.4, z - 0.72); solid(x, z, 0.75, 0.75);
  }
  // server racks down the east wall, their lamps winking
  const winks = [glow('#53e0ff'), glow('#53ff9a'), glow('#ffb347')];
  for (let z = -3; z <= 12; z += 1.5) {
    box(0.8, 3, 1.3, BLACK, X - 0.8, 1.5, z); box(0.04, 2.9, 0.04, CYAN, X - 1.22, 1.5, z - 0.62);
    for (let r = 0; r < 9; r++) { box(0.03, 0.16, 1.05, PANEL, X - 1.21, 0.35 + r * 0.3, z); for (let k = 0; k < 3; k++) box(0.03, 0.05, 0.07, winks[Math.abs(r * 2 + k + Math.round(z)) % 3], X - 1.235, 0.35 + r * 0.3, z - 0.3 + k * 0.22 + (r % 3) * 0.07); }
  }
  solid(X - 0.8, 4.5, 0.45, 8.2);
  // the power core in the south-west corner
  cyl(1.3, 1.5, 0.5, PANEL, -6.9, 0.25, 10.6); cyl(0.42, 0.42, 6, glow('#8fefff'), -6.9, 3.4, 10.6, 0, 0, 0, 16); cyl(0.95, 0.95, 5.8, GLASS, -6.9, 3.4, 10.6);
  cyl(1.3, 1.1, 0.6, PANEL, -6.9, 6.5, 10.6); for (const y of [0.55, 6.15]) ring(1.15, 0.07, CYAN, -6.9, y, 10.6);
  const hoops = [0, 1, 2].map(i => move(new THREE.TorusGeometry(1.2, 0.055, 6, 40), i === 1 ? BLUE : CYAN, -6.9, 1.6 + i * 1.7, 10.6));
  solid(-6.9, 10.6, 1.4, 1.4);
  box(2, 0.08, 0.18, BLUE, -4.6, 0.05, 10.6); box(0.18, 0.08, 3, BLUE, -6.9, 0.05, 7.8); // its cables
  // screens over the bays and at the south end
  let made = 1204;
  const stats = (title, seed) => screen(5, 2.2, 640, (g, cw, ch, t) => {
    g.fillStyle = '#05101c'; g.fillRect(0, 0, cw, ch); g.strokeStyle = '#53e0ff'; g.lineWidth = 4; g.strokeRect(4, 4, cw - 8, ch - 8);
    g.fillStyle = '#53e0ff'; g.font = '800 34px system-ui'; g.fillText(title, 24, 48);
    g.fillStyle = '#eaf7ff'; g.font = '900 72px system-ui'; g.fillText(seed ? `${92 + Math.round(Math.sin(t) * 4)}%` : String(made).padStart(5, '0'), 24, 130);
    for (let i = 0; i < 16; i++) { const h = 14 + Math.abs(Math.sin(i * 1.7 + t * 1.3 + seed)) * 90; g.fillStyle = i % 4 ? '#2f7bff' : '#53e0ff'; g.fillRect(260 + i * 22, ch - 30 - h, 15, h); }
    g.strokeStyle = '#ffb347'; g.lineWidth = 3; g.beginPath(); for (let x = 24; x < 240; x += 6) g.lineTo(x, ch - 50 - Math.sin(x / 22 + t * 3) * 18 - Math.sin(x / 7 + seed) * 6); g.stroke();
  });
  const boards = [stats('UNITS BUILT', 0), stats('CORE LOAD', 2), stats('LINE SPEED', 5)];
  [[-3.5, -Z + 0.5, 0], [3, -Z + 0.5, 0], [0, Z - 0.5, Math.PI]].forEach(([x, z, ry], i) => { boards[i].position.set(x, 4.3, z); boards[i].rotation.y = ry; group.add(boards[i]); });
  // a gantry walk high on the east side
  box(1.4, 0.12, d - 3, BLACK, X - 1.1, 3.6, 0); box(0.05, 0.06, d - 3, CYAN, X - 1.82, 3.6, 0); box(0.06, 0.06, d - 3, PALE, X - 1.8, 4.55, 0);
  for (let z = -Z + 2; z <= Z - 2; z += 1.6) box(0.05, 0.95, 0.05, STEEL, X - 1.8, 4.1, z);

  const upstairs = [[], [], []]; // what you cannot walk through, on each floor above the first
  const block = (floor, x, z, rx, rz) => upstairs[floor].push([x - rx, z - rz, x + rx, z + rz]);
  // What is made upstairs waits on stands. A thing is made only to fill a place left empty on them.
  const stands = {
    shell: { floor: FLOORS[1], geometry: standingBot(['torso']).center(), skins: botSkins('#c3ccd8'), size: 1.8, seconds: 3.5, slots: [], job: null },
    gun: { floor: ARMOURY, geometry: gunGeometry(), skins: botSkins('#2f7bff'), size: 2.2, seconds: 4, slots: [], job: null },
  };
  const item = (stand, x, y, z) => { const m = move(stand.geometry, stand.skins, x, y, z); m.scale.setScalar(stand.size); return m; };
  const shelve = (name, x, y, z) => stands[name].slots.push({ mesh: item(stands[name], x, y, z), at: new THREE.Vector3(x, y, z), full: true });
  for (const stand of Object.values(stands)) { stand.work = item(stand, 0, 0, 0); stand.work.visible = false; }
  const presses = [], workers = [];
  /** A board saying what is made here. */
  function label(title, under, x, y, z, ry, wide = 4.4) {
    const board = screen(wide, wide / 4, 768, (g, cw, ch) => {
      g.fillStyle = '#080d16'; g.fillRect(0, 0, cw, ch); g.strokeStyle = '#53e0ff'; g.lineWidth = 8; g.strokeRect(5, 5, cw - 10, ch - 10); g.textAlign = 'center';
      g.fillStyle = '#eaf7ff'; g.font = `900 ${ch * 0.42}px system-ui`; g.fillText(title, cw / 2, ch * 0.52, cw - 40);
      g.fillStyle = '#53e0ff'; g.font = `700 ${ch * 0.2}px system-ui`; g.fillText(under, cw / 2, ch * 0.83, cw - 40);
    });
    board.position.set(x, y, z); board.rotation.y = ry; group.add(board);
  }
  { // second floor: the printers that make the armour, and benches of parts
    const y = FLOORS[1];
    for (const x of [-2.2, 2.8]) for (const z of [-8, -1, 6]) {
      box(2, 0.7, 2, PANEL, x, y + 0.35, z); box(1.7, 0.04, 1.7, BLUE, x, y + 0.72, z);
      for (const a of [-0.9, 0.9]) for (const b of [-0.9, 0.9]) box(0.1, 2, 0.1, PALE, x + a, y + 1.7, z + b);
      box(2, 0.14, 2, BLACK, x, y + 2.75, z); box(2.02, 0.04, 2.02, CYAN, x, y + 2.67, z);
      put(new THREE.BoxGeometry(1.8, 1.9, 1.8), GLASS, x, y + 1.7, z);
      const part = move(standingBot(['torso']).center(), HOLO, x, y + 1.15, z); part.visible = false;
      const nozzle = move(new THREE.BoxGeometry(0.22, 0.28, 0.22), STEEL, x, y + 1.7, z), spot = move(new THREE.BoxGeometry(0.08, 0.3, 0.08), AMBER, x, y + 1.44, z);
      presses.push({ part, nozzle, spot, x, z, y });
      block(0, x, z, 1.05, 1.05);
    }
    for (const z of [-9, -3, 3, 9]) {
      box(1.3, 0.9, 3.4, BLACK, X - 1.2, y + 0.45, z); box(1.34, 0.05, 3.44, CYAN, X - 1.2, y + 0.92, z);
      for (let k = -1; k <= 1; k++) shelve('shell', X - 1.2, y + 1.3, z + k);
      block(0, X - 1.2, z, 0.7, 1.75);
    }
    label('ARMOUR SHELLS', 'BODY PRINTING · SENT TO LINE STAGE 2', -4.2, y + 3.3, 0, -Math.PI / 2);
    label('ARMOUR SHELLS', 'BODY PRINTING · SENT TO LINE STAGE 2', 0.3, y + 3.3, 9.5, 0);
  }
  // the shaft from the armoury to the line
  put(new THREE.CylinderGeometry(SHAFT.half, SHAFT.half, ARMOURY + 0.4, 24, 1, true), GLASS, SHAFT.x, (ARMOURY + 1.6) / 2 + 0.6, SHAFT.z);
  for (let y = 2; y < ARMOURY + 2; y += 1.6) ring(SHAFT.half + 0.02, 0.03, CYAN, SHAFT.x, y, SHAFT.z);
  cyl(0.55, 0.55, 0.4, PANEL, SHAFT.x, ARMOURY + 2.3, SHAFT.z);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(0.07, ARMOURY + 2.3, 0.07, PALE, SHAFT.x + a * 0.42, (ARMOURY + 2.3) / 2, SHAFT.z + b * 0.42); // the lift's guides
  solid(SHAFT.x, SHAFT.z, SHAFT.half, SHAFT.half); block(0, SHAFT.x, SHAFT.z, SHAFT.half, SHAFT.half); block(1, SHAFT.x, SHAFT.z, SHAFT.half, SHAFT.half);
  { // third floor: the armoury, where the guns are made
    const y = ARMOURY, START = -5, END = 6.6, TURN = 3;
    box(0.9, 0.9, END - START, BLACK, TURN, y + 0.45, (START + END) / 2);
    for (const s of [-0.47, 0.47]) box(0.04, 0.05, END - START, CYAN, TURN + s, y + 0.86, (START + END) / 2);
    box(1.6, 1.8, 1.4, PANEL, TURN, y + 0.9, START - 0.3); box(1.2, 0.5, 0.05, CYAN, TURN, y + 1.2, START + 0.42); // the fabricator they come out of
    for (const z of [-3, -0.8, 1.4]) { // workers over the belt
      cyl(0.18, 0.26, 1.5, PALE, TURN - 1.1, y + 0.75, z);
      const arm = new THREE.Group(); arm.position.set(TURN - 1.1, y + 1.65, z); group.add(arm);
      move(new THREE.BoxGeometry(1.1, 0.12, 0.12), PALE, 0.5, 0, 0, arm); move(new THREE.BoxGeometry(0.08, 0.35, 0.08), STEEL, 1.05, -0.2, 0, arm); move(new THREE.SphereGeometry(0.07, 8, 6), AMBER, 1.05, -0.4, 0, arm);
      workers.push(arm);
    }
    for (let z = -5; z <= 6; z += 2.2) { // the stands: all the guns there are waiting to go down
      box(0.2, 1.8, 1.6, BLACK, -1.6, y + 0.9, z);
      for (const h of [0.6, 1.1, 1.6]) shelve('gun', -1.4, y + h, z);
    }
    // the laser cage: posts round it, beams from the floor to over head height
    const { x0, x1, z0, z1 } = CAGE, LASER = glow('#ff2440');
    for (let h = 0.2; h <= 3; h += 0.35) { for (const z of [z0, z1]) box(x1 - x0, 0.025, 0.025, LASER, (x0 + x1) / 2, y + h, z); for (const x of [x0, x1]) box(0.025, 0.025, z1 - z0, LASER, x, y + h, (z0 + z1) / 2); }
    const posts = [];
    for (let x = x0; x <= x1 + 0.1; x += (x1 - x0) / 4) posts.push([x, z0], [x, z1]);
    for (let z = z0 + (z1 - z0) / 5; z < z1 - 0.1; z += (z1 - z0) / 5) posts.push([x0, z], [x1, z]);
    for (const [x, z] of posts) { box(0.16, 3.2, 0.16, BLACK, x, y + 1.6, z); box(0.2, 0.08, 0.2, RED, x, y + 3.24, z); }
    for (const [x, z, ry] of [[x0 - 0.1, 1, -Math.PI / 2], [2.5, z0 - 0.1, Math.PI], [2.5, z1 + 0.1, 0]]) label('RAIL CARBINES', 'GUN PRODUCTION · SENT TO LINE STAGE 3', x, y + 3.65, z, ry);
  }
  { // fourth floor: the control room
    const y = FLOORS[3];
    cyl(2.3, 2.5, 0.9, PANEL, 1, y + 0.45, 0, 0, 0, 0, 32); ring(2.25, 0.06, CYAN, 1, y + 0.93, 0); block(2, 1, 0, 2.4, 2.4);
    const world = move(new THREE.SphereGeometry(1.2, 18, 12), HOLO, 1, y + 2.4, 0); turning.push([world, 'y', 0.4]);
    for (const [r, tilt] of [[1.6, 0.4], [1.9, -0.3]]) { const hoop = move(new THREE.TorusGeometry(r, 0.02, 6, 48), CYAN, 1, y + 2.4, 0); hoop.rotation.x = Math.PI / 2 + tilt; turning.push([hoop, 'z', tilt * 2]); }
    for (const z of [-9, -4.5, 4.5, 9]) { // desks looking out of the west windows
      box(1, 0.1, 2.6, BLACK, -4.4, y + 0.95, z); box(1.02, 0.03, 2.62, BLUE, -4.4, y + 0.9, z);
      for (const s of [-1.1, 1.1]) box(0.8, 0.9, 0.12, PANEL, -4.4, y + 0.45, z + s);
      for (const s of [-0.65, 0.65]) { box(0.06, 0.55, 1, BLACK, -4.75, y + 1.35, z + s); box(0.03, 0.45, 0.9, glow(s < 0 ? '#2f7bff' : '#53e0ff'), -4.71, y + 1.35, z + s); }
      box(0.5, 0.1, 0.5, PANEL, -3.3, y + 0.55, z); box(0.1, 0.8, 0.5, PANEL, -3.05, y + 0.95, z); box(0.12, 0.5, 0.12, STEEL, -3.3, y + 0.25, z);
      block(2, -4.4, z, 0.55, 1.35);
    }
    for (const z of [-12, 12]) { box(2.4, 3, 0.8, BLACK, 6.5, y + 1.5, z); for (let r = 0; r < 8; r++) box(2.1, 0.05, 0.03, r % 3 ? CYAN : AMBER, 6.5, y + 0.4 + r * 0.33, z - Math.sign(z) * 0.42); block(2, 6.5, z, 1.2, 0.4); }
  }
  for (const y of FLOORS.slice(1)) for (const [x, z] of [[-3, -7], [3, -7], [-3, 3], [3, 3], [1, 10]]) { ring(1.1, 0.07, WHITE, x, y + 4.4, z); ring(0.6, 0.05, CYAN, x, y + 4.3, z); }
  const wall = [['FLEET STATUS', 1], ['CAMPUS GRID', 4]].map(([title, seed], i) => { const m = stats(title, seed); m.position.set(X - 0.4, FLOORS[3] + 2.4, i ? 4 : -4); m.rotation.y = -Math.PI / 2; group.add(m); return m; });

  for (const [material, parts] of bins) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.castShadow = !material.transparent && !(material instanceof THREE.MeshBasicMaterial); mesh.receiveShadow = true;
    group.add(mesh);
  }

  // ---------- the stands are filled, and emptied down the shaft ----------
  const deliveries = [], spare = { shell: [], gun: [] };
  const up = new THREE.Vector3();
  /** Take one off its stand and send it down to (x, z) by the line, to arrive in `seconds`. */
  function send(name, x, z, seconds) {
    const stand = stands[name], slot = stand.slots.find(o => o.full);
    if (slot) { slot.full = false; slot.mesh.visible = false; }
    const from = slot ? slot.at : stand.slots[0].at, rail = stand.floor + 2.6;
    const points = [from, new THREE.Vector3(from.x, rail, from.z), new THREE.Vector3(SHAFT.x, rail, SHAFT.z), new THREE.Vector3(SHAFT.x, 2.3, SHAFT.z), new THREE.Vector3(x, 2.3, z), new THREE.Vector3(x, 1.5, z)];
    let mesh = spare[name].pop();
    if (!mesh) {
      mesh = new THREE.Group(); const thing = item(stand, 0, 0, 0); mesh.add(thing);
      move(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 24), STEEL, 0, -0.42, 0, mesh);
      const hoop = move(new THREE.TorusGeometry(0.48, 0.035, 6, 32), AMBER, 0, -0.42, 0, mesh); hoop.rotation.x = Math.PI / 2;
      move(new THREE.CylinderGeometry(0.4, 0.46, 0.9, 24, 1, true), glass('#ffb347', 0.22), 0, 0.05, 0, mesh);
      group.add(mesh);
    }
    mesh.visible = true; mesh.position.copy(from);
    deliveries.push({ name, mesh, points, t: 0, seconds, length: points.reduce((s, p, i) => s + (i ? p.distanceTo(points[i - 1]) : 0), 0) });
  }
  const ease = k => k * k * (3 - 2 * k);
  let clock = 0;
  function make(dt) {
    clock += dt;
    for (let i = deliveries.length - 1; i >= 0; i--) {
      const d = deliveries[i]; d.t += dt / d.seconds;
      let far = Math.min(1, d.t) * d.length, n = 1;
      while (n < d.points.length - 1 && far > d.points[n].distanceTo(d.points[n - 1])) { far -= d.points[n].distanceTo(d.points[n - 1]); n++; }
      d.mesh.position.lerpVectors(d.points[n - 1], d.points[n], Math.min(1, far / Math.max(0.01, d.points[n].distanceTo(d.points[n - 1]))));
      d.mesh.rotation.y += dt * 4;
      if (d.t >= 1) { d.mesh.visible = false; spare[d.name].push(d.mesh); deliveries.splice(i, 1); }
    }
    for (const [name, stand] of Object.entries(stands)) {
      if (!stand.job) { // nothing is begun unless there is an empty place for it
        const slot = stand.slots.find(o => !o.full);
        if (!slot) continue;
        stand.job = { slot, t: 0, press: presses[stand.slots.indexOf(slot) % presses.length] };
      }
      const job = stand.job, w = stand.work;
      job.t = Math.min(1, job.t + dt / stand.seconds);
      w.visible = true;
      if (name === 'gun') { // along the belt to opposite its place, then over onto the stand
        const along = Math.min(1, job.t / 0.7), over = ease(Math.max(0, (job.t - 0.7) / 0.3)), y = stand.floor + 1.02;
        up.set(3, y, -4.6 + (job.slot.at.z + 4.6) * along);
        w.position.lerpVectors(up, job.slot.at, over); w.position.y += Math.sin(Math.PI * over) * 1.2; w.rotation.y = over * Math.PI;
      } else { // it grows in a printer, then floats over to its place
        const p = job.press, grow = Math.min(1, job.t / 0.65), over = ease(Math.max(0, (job.t - 0.65) / 0.35));
        p.part.visible = over === 0; p.part.scale.setScalar(stand.size * (0.2 + 0.8 * grow)); p.part.rotation.y += dt * 2;
        w.visible = over > 0;
        up.set(p.x, p.y + 1.15, p.z);
        w.position.lerpVectors(up, job.slot.at, over); w.position.y += Math.sin(Math.PI * over) * 2;
        p.nozzle.position.x = p.spot.position.x = p.x + Math.sin(clock * 9) * 0.4 * (over === 0);
        p.nozzle.position.z = p.spot.position.z = p.z + Math.cos(clock * 11) * 0.3 * (over === 0);
      }
      if (job.t >= 1) { w.visible = false; job.slot.full = true; job.slot.mesh.visible = true; stand.job = null; }
    }
    workers.forEach((arm, i) => arm.rotation.z = stands.gun.job ? Math.sin(clock * 7 + i * 2) * 0.12 : 0);
  }

  let t = 0, painted = 0;
  return {
    solids, upstairs, send, make,
    update(dt) {
      t += dt;
      for (const [o, axis, speed] of turning) o.rotation[axis] += speed * dt;
      for (const [hoop, k, y] of pulses) hoop.position.y = y + Math.sin(t * 1.4 + k * 2) * 0.6;
      hoops.forEach((h, i) => { h.position.y = 3.4 + Math.sin(t * 1.1 + i * 2.1) * 2.4; h.rotation.set(Math.PI / 2 + Math.sin(t + i) * 0.18, 0, 0); });
      scan.position.y = 1.1 + (Math.sin(t * 2) + 1) * 0.7; beam.position.y = 0.4 + (Math.sin(t * 1.7) + 1) * 1.9;
      emblem.position.y = ROOF + 2.9 + Math.sin(t) * 0.2;
      winks.forEach((m, i) => m.color.setHSL([0.53, 0.4, 0.09][i], 0.95, Math.sin(t * (2 + i * 1.3) + i * 2) > -0.2 ? 0.62 : 0.16));
      for (const c of carriers) {
        let s = (c.at * round + t * 1.3) % round, i = 0;
        while (s > lengths[i]) s -= lengths[i++];
        const a = rail[i], b = rail[(i + 1) % 4], k = s / lengths[i];
        c.c.position.set(a[0] + (b[0] - a[0]) * k, 0, a[1] + (b[1] - a[1]) * k); c.c.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
      }
      if ((painted += dt) > 0.25) { painted = 0; made = 1204 + Math.floor(t / 5.2); boards.forEach(b => b.paint(t)); wall.forEach(b => b.paint(t)); }
    },
  };
}
