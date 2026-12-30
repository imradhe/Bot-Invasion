// The warehouse beside Bot Works. Finished bots stand here in ranks until a squad has to be replaced, and you can
// walk in and see how many are left.
import * as THREE from 'three';
import { drawMark } from './logo.js';
import { botSkins, standingBot } from './botbody.js';
import { STORE, MODELS, storeRing } from './site.js';

const lit = (color, extra) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.45, metalness: 0.45, ...extra });
const glow = color => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const KINDS = Object.keys(MODELS), CAPACITY = KINDS.reduce((n, k) => n + MODELS[k].cap, 0);

export function createWarehouse({ scene, campus, TH }) {
  const { w, h: d } = STORE, X = w / 2, Z = d / 2, TOP = 6, door = STORE.y - STORE.door; // local z of the doorway
  let floor = 0; // just above the highest ground under it
  for (const [x, y] of [...storeRing(), [STORE.x, STORE.y]]) floor = Math.max(floor, TH(x, -y) + 0.06);
  const group = new THREE.Group(); group.position.set(STORE.x, floor, -STORE.y);
  const box = (a, b, c, material, x, y, z, parent = group) => { const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), material); m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m; };
  const HULL = lit('#2a313d'), PANEL = lit('#39424f'), PALE = lit('#c3ccd8'), BLACK = lit('#11151c'), CYAN = glow('#53e0ff'), BLUE = glow('#2f7bff');

  box(w + 0.6, 1.6, d + 0.6, BLACK, 0, -0.81, 0);
  box(w - 0.6, 0.02, d - 0.6, lit('#1c222c'), 0, 0, 0);
  for (const z of [-Z + 0.15, Z - 0.15]) box(w, TOP, 0.3, HULL, 0, TOP / 2, z);
  box(0.3, TOP, d, HULL, X - 0.15, TOP / 2, 0);
  for (const [z0, z1] of [[-Z, door - 3.2], [door + 3.2, Z]]) box(0.3, TOP, z1 - z0, HULL, -X + 0.15, TOP / 2, (z0 + z1) / 2);
  box(0.3, TOP - 4, 6.4, HULL, -X + 0.15, (TOP + 4) / 2, door);
  for (const s of [-1, 1]) { box(0.4, 4.2, 0.3, PALE, -X - 0.1, 2.1, door + s * 3.35); box(0.06, 3.9, 0.08, CYAN, -X - 0.33, 2, door + s * 3.2); }
  box(0.4, 0.35, 7, PALE, -X - 0.1, 4.15, door); box(0.06, 0.08, 6.5, CYAN, -X - 0.33, 3.95, door);
  // outside: ribs, two bands of light and a flat roof that lets the daylight in
  for (let x = -X; x <= X; x += 3) for (const s of [-1, 1]) box(0.2, TOP, 0.25, PANEL, x, TOP / 2, s * (Z + 0.1));
  for (let z = -Z; z <= Z; z += 3) box(0.25, TOP, 0.2, PANEL, X + 0.1, TOP / 2, z);
  for (const y of [0.15, TOP - 0.5]) { for (const s of [-1, 1]) box(w + 0.5, 0.08, 0.06, CYAN, 0, y, s * (Z + 0.25)); box(0.06, 0.08, d + 0.5, CYAN, X + 0.25, y, 0); }
  box(w + 0.6, 0.3, d + 0.6, PANEL, 0, TOP + 0.15, 0).castShadow = false;
  for (let z = -Z + 3; z < Z; z += 4) { box(w - 4, 0.1, 0.5, glow('#9fe3ff'), 0, TOP + 0.34, z); box(w - 2, 0.08, 0.25, glow('#eaf7ff'), 0, TOP - 0.2, z); }

  // the sign, with the count on it
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const g = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const board = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  function write(stock) {
    g.fillStyle = '#080d16'; g.fillRect(0, 0, 1024, 256); g.strokeStyle = '#53e0ff'; g.lineWidth = 8; g.strokeRect(8, 8, 1008, 240);
    drawMark(g, 128, 128, 86); g.textAlign = 'center';
    g.fillStyle = '#eaf7ff'; g.font = '900 100px system-ui'; g.fillText('WAREHOUSE', 610, 124);
    g.font = '800 54px system-ui';
    KINDS.forEach((k, i) => { g.fillStyle = MODELS[k].tint; g.fillText(`${k.toUpperCase()} ${stock[k]}/${MODELS[k].cap}`, 365 + i * 245, 208, 230); });
    map.needsUpdate = true;
  }
  for (const [x, y, z, ry, wide] of [[-X - 0.36, 5.1, door, -Math.PI / 2, 6], [X - 0.34, 4.4, 0, -Math.PI / 2, 8]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide / 4), board); m.position.set(x, y, z); m.rotation.y = ry; group.add(m);
  }

  // the ranks: three rows of docks, a bot on each, facing the door
  const spots = [];
  for (let row = 0; row < 3; row++) for (let n = 0; n < CAPACITY / 3; n++) spots.push({ x: -1 + row * 3.4, z: -Z + 1.8 + n * ((d - 3.6) / (CAPACITY / 3 - 1)) });
  for (const { x, z } of spots) { box(1.2, 0.12, 1.2, BLACK, x, 0.06, z); box(1.22, 0.03, 0.08, BLUE, x, 0.13, z + 0.6); box(0.12, 2, 0.5, PANEL, x + 0.66, 1, z); box(0.04, 1.6, 0.06, CYAN, x + 0.59, 1, z); }
  // each colour has its own docks: blue the middle row, red the middle of the back one, yellow the rest
  const row = r => spots.slice(r * 12, r * 12 + 12);
  const docks = { blue: row(1), red: row(2).slice(4, 8), yellow: [...row(0), ...row(2).slice(0, 4), ...row(2).slice(8)] };
  const shape = standingBot(), armed = standingBot(['leg-left', 'leg-right', 'torso', 'arm-left', 'arm-right', 'head', 'gun']), ranks = {};
  const shapeOf = k => k === 'blue' ? armed : shape;
  for (const k of KINDS) { const m = ranks[k] = new THREE.InstancedMesh(shapeOf(k), botSkins(MODELS[k].tint), MODELS[k].cap); m.frustumCulled = false; group.add(m); }
  const one = new THREE.Matrix4(), size = new THREE.Vector3(), facing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
  let shown = '';
  /** Stand this many of each in their docks. */
  function place(count) {
    const key = KINDS.map(k => count[k]).join();
    if (key === shown) return;
    shown = key;
    for (const k of KINDS) {
      size.setScalar(MODELS[k].size / 0.845);
      for (let i = 0; i < count[k]; i++) ranks[k].setMatrixAt(i, one.compose(new THREE.Vector3(docks[k][i].x, 0.12, docks[k][i].z), facing, size));
      ranks[k].count = count[k]; ranks[k].instanceMatrix.needsUpdate = true;
    }
  }

  // ---------- the robot hand: it takes each arrival from inside the door and stands it in its dock ----------
  const PICK = { x: -6, z: door }, HIGH = 5, CARRY = 2.45;
  const STEEL = lit('#8b96a5', { metalness: 0.8, roughness: 0.3 });
  for (const s of [-1, 1]) box(w - 0.6, 0.18, 0.18, STEEL, 0, 5.55, s * (Z - 0.5));
  const bridge = new THREE.Group(); group.add(bridge);
  box(0.4, 0.22, d - 1, PALE, 0, 5.4, 0, bridge); box(0.42, 0.04, d - 1, CYAN, 0, 5.28, 0, bridge);
  const trolley = new THREE.Group(); bridge.add(trolley);
  box(0.8, 0.3, 0.8, BLACK, 0, 5.15, 0, trolley);
  const mast = box(0.14, 1, 0.14, STEEL, 0, 4.5, 0, trolley);
  const hand = new THREE.Group(); trolley.add(hand);
  box(0.5, 0.2, 0.5, PALE, 0, 0.14, 0, hand); box(0.52, 0.05, 0.52, BLUE, 0, 0.05, 0, hand);
  const fingers = [-1, 1].map(side => { const f = box(0.08, 0.5, 0.18, STEEL, 0, -0.16, 0, hand); f.userData.side = side; box(0.1, 0.06, 0.2, CYAN, 0, -0.24, 0, f); return f; });
  box(1.5, 0.03, 1.5, glow('#1c6f8f'), PICK.x, 0.03, PICK.z); // where arrivals wait

  const queue = [], spares = {}; // queue: { kind, mesh }, the first of them is the one being handled
  const at = { x: PICK.x, z: PICK.z, y: HIGH };
  let job = null;
  /** A bot has driven in at the door. */
  function receive(kind) {
    const mesh = (spares[kind] ||= []).pop() || new THREE.Mesh(shapeOf(kind), ranks[kind].material);
    mesh.scale.setScalar(MODELS[kind].size / 0.845); mesh.rotation.y = Math.PI / 2; group.add(mesh);
    queue.push({ kind, mesh });
  }
  const ease = k => k * k * (3 - 2 * k);
  // the steps of one placing: how long, and where the hand ends up
  const STEPS = [['reach', 0.6], ['drop', 0.5], ['lift', 0.5], ['carry', 1.3], ['set', 0.6], ['clear', 0.4]];
  function crane(dt, count) {
    if (!job && queue.length) job = { ...queue[0], step: 0, t: 0, from: { ...at } };
    if (job) {
      const { kind, mesh } = job, name = STEPS[job.step][0], head = MODELS[kind].size;
      const dock = docks[kind][Math.min(count[kind], MODELS[kind].cap - 1)];
      job.t = Math.min(1, job.t + dt / STEPS[job.step][1]);
      const to = name === 'reach' ? { x: PICK.x, z: PICK.z, y: HIGH } : name === 'drop' ? { x: PICK.x, z: PICK.z, y: head } : name === 'lift' ? { x: PICK.x, z: PICK.z, y: CARRY + head }
        : name === 'carry' ? { x: dock.x, z: dock.z, y: CARRY + head } : name === 'set' ? { x: dock.x, z: dock.z, y: 0.12 + head } : { x: dock.x, z: dock.z, y: HIGH };
      const k = ease(job.t);
      for (const axis of ['x', 'y', 'z']) at[axis] = job.from[axis] + (to[axis] - job.from[axis]) * k;
      const holding = name === 'lift' || name === 'carry' || name === 'set';
      if (holding) {
        mesh.position.set(at.x, at.y - head, at.z);
        mesh.rotation.y = Math.PI / 2 - (name === 'lift' ? 0 : name === 'carry' ? k : 1) * Math.PI;
      }
      for (const f of fingers) f.position.x = f.userData.side * (holding ? 0.34 : 0.5);
      if (job.t >= 1) {
        if (name === 'set') { queue.shift(); group.remove(mesh); spares[kind].push(mesh); } // it is in its dock now
        job.step++; job.t = 0; job.from = { ...at };
        if (job.step === STEPS.length) job = null;
      }
    }
    queue.forEach(({ mesh }, i) => { if (!(job && i === 0 && job.step >= 2)) mesh.position.set(PICK.x, 0, PICK.z + i * 1.7); });
    bridge.position.x = at.x; trolley.position.z = at.z; hand.position.y = at.y;
    const top = 5, long = Math.max(0.05, top - at.y - 0.2);
    mast.scale.y = long; mast.position.y = top - long / 2;
  }

  /** `stock` counts every bot the warehouse owns, whether or not the hand has put it away yet. */
  function update(dt, stock) {
    const count = {};
    for (const k of KINDS) count[k] = Math.max(0, stock[k] - queue.filter(q => q.kind === k).length);
    crane(dt, count);
    for (const k of KINDS) count[k] = Math.max(0, stock[k] - queue.filter(q => q.kind === k).length);
    place(count);
    const key = KINDS.map(k => stock[k]).join();
    if (key !== written) { written = key; write(stock); }
  }
  let written = '';

  scene.add(group); group.userData.game = group.userData.moves = false;
  const seg = (x0, z0, x1, z1, top = TOP) => campus.world.seg(STORE.x + x0, -STORE.y + z0, STORE.x + x1, -STORE.y + z1, -1, top);
  seg(-X, -Z, X, -Z); seg(X, -Z, X, Z); seg(X, Z, -X, Z); seg(-X, -Z, -X, door - 3.2); seg(-X, door + 3.2, -X, Z);
  for (let row = 0; row < 3; row++) { const x = -1 + row * 3.4; seg(x - 0.6, -Z + 1.2, x - 0.6, Z - 1.2, 1.2); seg(x + 0.7, -Z + 1.2, x + 0.7, Z - 1.2, 1.2); seg(x - 0.6, -Z + 1.2, x + 0.7, -Z + 1.2, 1.2); seg(x - 0.6, Z - 1.2, x + 0.7, Z - 1.2, 1.2); }
  campus.world.surf([storeRing()], floor, true);

  return { update, receive, inside: p => Math.abs(p.x - STORE.x) < X && Math.abs(p.y - STORE.y) < Z };
}
