// Inside Bot Works: a moving line that builds a bot in six stages, from a pair of legs to one that rolls away.
// Everything is in the building's own metres: x east, z south, the floor at y = 0, the gate in the west wall.
import * as THREE from 'three';
import { makeActor } from './character.js';
import { botSkins, standingBot } from './botbody.js';
import { MODELS } from './site.js';
import { SHAFT, ARMOURY } from './plant.js';

// lit from within as well, so that nothing is murky under the roof or at night
const lit = (color, extra) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.28, roughness: 0.6, ...extra });
const glow = color => new THREE.MeshBasicMaterial({ color });
const STEEL = lit('#5d6877', { metalness: 0.7 }), DARK = lit('#161a22'), FRAME = lit('#d5dde8'), BARE = lit('#b9c0c9', { metalness: 0.6 });
const BELT = 0.7; // height of the belt

// the belt: down the east side, along the south end and back up to where the arm lifts them off
const PATH = [[5, -11], [5, 10], [-3, 10], [-3, 2.2]];
const LEGS = PATH.slice(1).map((b, i) => ({ a: PATH[i], b, len: Math.hypot(b[0] - PATH[i][0], b[1] - PATH[i][1]) }));
const LENGTH = LEGS.reduce((s, l) => s + l.len, 0);
const STAGES = ['FRAME', 'TORSO', 'ARMS + GUN', 'HEAD + CHIP', 'PAINT', 'WHEELS + POWER'];
const FIRST = 3, GAP = (LENGTH - FIRST) / STAGES.length; // where the first station is, and from one to the next: one more step reaches the end
const MOVE = 2, WORK = 3.2; // seconds the belt runs, and stands while the stations and the arm work
const END = FIRST + GAP * STAGES.length;
// the arm: its foot, where it lifts from and where it sets down, and where they roll off to
const BASE = [-4.6, 1.2], PICK = PATH.at(-1), DROP = [-5.8, -0.5], REACH = 1.8, SHOULDER = 2.6, GRIP = 1.55;
// out through the gate, round the north end and in at the warehouse door
const TO_STORE = [[-11.4, -0.5], [-11.4, -17.5], [12.5, -17.5], [12.5, -5], [19, -5]], DRIVE = 5;
function along(s) {
  for (const l of LEGS) {
    if (s <= l.len) { const k = s / l.len; return { x: l.a[0] + (l.b[0] - l.a[0]) * k, z: l.a[1] + (l.b[1] - l.a[1]) * k, turn: Math.atan2(l.b[0] - l.a[0], l.b[1] - l.a[1]) }; }
    s -= l.len;
  }
  return { x: PATH.at(-1)[0], z: PATH.at(-1)[1], turn: Math.PI };
}
/** The rectangles you cannot walk through, [x0, z0, x1, z1]: the belt, and the arm's foot. */
const track = LEGS.map(({ a, b }) => [Math.min(a[0], b[0]) - 0.65, Math.min(a[1], b[1]) - 0.65, Math.max(a[0], b[0]) + 0.65, Math.max(a[1], b[1]) + 0.65]);
export const belts = [...track, [BASE[0] - 0.55, BASE[1] - 0.55, BASE[0] + 0.55, BASE[1] + 0.55]];

function board(lines, width, height, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * height / width);
  const g = c.getContext('2d');
  g.fillStyle = '#10151d'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = color; g.lineWidth = 10; g.strokeRect(5, 5, c.width - 10, c.height - 10);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach(([text, size, fill], i) => { g.fillStyle = fill; g.font = `900 ${size}px system-ui`; g.fillText(text, 256, c.height * (i + 1) / (lines.length + 1)); });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
}

/** `stored(kind)` is told of each bot that reaches the warehouse. `next(building)` is asked which kind to begin,
 *  given how many of each are already being built: null if the warehouse will have no place for another. */
export function createAssembly(group, stored, next) {
  const add = (geometry, material, x = 0, y = 0, z = 0, to = group) => {
    const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); to.add(m); return m;
  };
  const box = (a, b, c, material, x, y, z, to) => add(new THREE.BoxGeometry(a, b, c), material, x, y, z, to);

  for (const [x0, z0, x1, z1] of track) {
    box(x1 - x0 - 0.1, BELT - 0.12, z1 - z0 - 0.1, STEEL, (x0 + x1) / 2, (BELT - 0.12) / 2, (z0 + z1) / 2);
    box(x1 - x0 - 0.25, 0.12, z1 - z0 - 0.25, DARK, (x0 + x1) / 2, BELT - 0.06, (z0 + z1) / 2);
    const edge = glow('#53e0ff'), long = x1 - x0 > z1 - z0; // light along both sides of the belt
    for (const side of [-1, 1]) for (const y of [0.12, BELT - 0.1]) box(long ? x1 - x0 - 0.1 : 0.04, 0.05, long ? 0.04 : z1 - z0 - 0.1, edge,
      long ? (x0 + x1) / 2 : (x0 + x1) / 2 + side * (x1 - x0 - 0.09) / 2, y, long ? (z0 + z1) / 2 + side * (z1 - z0 - 0.09) / 2 : (z0 + z1) / 2);
  }
  // rollers, which turn while the belt runs
  const rollers = [];
  for (let s = 0.4; s < LENGTH; s += 0.8) {
    const at = along(s), r = new THREE.Group(); r.position.set(at.x, BELT - 0.03, at.z); r.rotation.y = at.turn; group.add(r);
    rollers.push(add(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8).rotateZ(Math.PI / 2), BARE, 0, 0, 0, r));
  }
  // at each stage: a gantry over the belt, two working arms, sparks and its number
  const stations = STAGES.map((name, i) => {
    const s = FIRST + GAP * i, at = along(s), here = new THREE.Group(); here.position.set(at.x, 0, at.z); here.rotation.y = at.turn; group.add(here);
    for (const x of [-0.95, 0.95]) box(0.18, 3, 0.18, FRAME, x, 1.5, 0, here);
    box(2.1, 0.22, 0.3, FRAME, 0, 3, 0, here);
    for (const x of [-0.85, 0.85]) box(0.04, 2.7, 0.04, glow('#53e0ff'), x, 1.5, 0, here);
    box(1.7, 0.05, 0.34, glow('#2f7bff'), 0, 2.86, 0, here);
    const arms = [-1, 1].map(side => {
      const arm = new THREE.Group(); arm.position.set(side * 0.9, 2.3, 0); here.add(arm);
      box(0.8, 0.12, 0.12, STEEL, -side * 0.35, 0, 0, arm); box(0.12, 0.45, 0.12, DARK, -side * 0.72, -0.2, 0, arm);
      add(new THREE.SphereGeometry(0.07, 8, 6), glow(i === 4 ? '#7fd4ff' : '#ff9a3c'), -side * 0.72, -0.46, 0, arm);
      return arm;
    });
    const sparks = Array.from({ length: 14 }, () => { const m = box(0.04, 0.04, 0.04, glow(i === 4 ? '#9fe3ff' : '#ffd23f'), 0, 0, 0, here); m.visible = false; return m; });
    const sign = board([[`STAGE ${i + 1}`, 52, '#53e0ff'], [name, name.length > 10 ? 46 : 70, '#ffffff']], 2.4, 1.1, '#53e0ff');
    const out = new THREE.Vector2(1 - at.x, 1 - at.z).normalize(); // turned to the middle of the floor
    sign.position.set(at.x + out.x * 0.2, 3.75, at.z + out.y * 0.2); sign.rotation.y = Math.atan2(out.x, out.y); group.add(sign);
    return { s, arms, sparks };
  });
  // the paint booth's glass, and bins of parts by the start of the line
  const booth = new THREE.Group(), p = along(stations[4].s); booth.position.set(p.x, 0, p.z); booth.rotation.y = p.turn; group.add(booth);
  for (const x of [-1.15, 1.15]) box(0.05, 2.4, 1.9, new THREE.MeshBasicMaterial({ color: '#7fd4ff', transparent: true, opacity: 0.18, depthWrite: false }), x, 1.5, 0, booth);
  for (const [z, fill] of [[-11.5, BARE], [-9.5, DARK], [-7.5, BARE]]) {
    box(1.2, 0.8, 1.5, lit('#3f6f8f'), 8, 0.4, z);
    for (let k = 0; k < 9; k++) box(0.25, 0.25, 0.25, fill, 7.7 + (k % 3) * 0.3, 0.9, z - 0.4 + Math.floor(k / 3) * 0.4).rotation.y = k;
  }
  const title = board([['ASSEMBLY LINE', 54, '#eaf7ff'], ['BLUE LOCUS ROBOTICS', 30, '#53e0ff']], 7, 1.9, '#2f7bff');
  title.position.set(8.4, 5.4, 0); title.rotation.y = -Math.PI / 2; group.add(title);

  // ---------- the bots on the line ----------
  const STAGE_PARTS = [['leg-left', 'leg-right'], ['torso'], ['arm-left', 'arm-right'], ['head']].map(j => standingBot(j));
  const primer = [BARE, DARK, DARK]; // before the paint and the power
  const GUN = standingBot(['gun']);
  function body(kind) {
    const { tint, size } = MODELS[kind];
    const g = new THREE.Group(); group.add(g);
    const skins = botSkins(tint);
    const parts = STAGE_PARTS.map(geometry => { const m = new THREE.Mesh(geometry, primer); m.scale.setScalar(size / 0.845); g.add(m); return m; });
    const done = makeActor('robot', size, tint); group.add(done.object); done.pose('idle');
    let gun = null;
    if (kind === 'blue') { gun = new THREE.Mesh(GUN, skins); gun.scale.setScalar(size / 0.845); g.add(gun); done.hold('rail'); }
    return { g, parts, gun, skins, done, kind, grip: GRIP * size / 1.5 };
  }

  // a gun on its way down from the armoury: down the shaft, then across to the bot waiting for it
  const delivery = new THREE.Group(); group.add(delivery);
  const inFlight = add(GUN.clone().center(), botSkins(MODELS.blue.tint), 0, 0, 0, delivery); inFlight.scale.setScalar(MODELS.blue.size / 0.845);
  add(new THREE.TorusGeometry(0.34, 0.025, 6, 28).rotateX(Math.PI / 2), glow('#53e0ff'), 0, 0, 0, delivery);

  // ---------- the arm that lifts finished bots off and stands them on the floor ----------
  box(1.1, 0.3, 1.1, DARK, BASE[0], 0.15, BASE[1]);
  add(new THREE.CylinderGeometry(0.28, 0.4, SHOULDER, 14), FRAME, BASE[0], SHOULDER / 2, BASE[1]);
  const rod = radius => add(new THREE.CylinderGeometry(radius, radius, 1, 10), FRAME);
  const upper = rod(0.14), fore = rod(0.11), wrist = rod(0.05);
  const joints = [0.24, 0.2, 0.13].map(r => add(new THREE.SphereGeometry(r, 12, 10), DARK));
  const claw = new THREE.Group(); group.add(claw);
  box(0.62, 0.1, 0.16, DARK, 0, 0, 0, claw);
  const fingers = [-1, 1].map(side => { const f = box(0.07, 0.3, 0.14, STEEL, side * 0.3, -0.17, 0, claw); f.userData.side = side; return f; });
  const V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0), shoulder = V(BASE[0], SHOULDER, BASE[1]);
  const join = (mesh, a, b) => {
    mesh.position.lerpVectors(a, b, 0.5); mesh.scale.y = a.distanceTo(b);
    mesh.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
  };
  const tip = V(PICK[0], BELT + GRIP + 0.8, PICK[1]);
  /** Put the claw at `tip`, the elbow bent upwards. */
  function pose(shut) {
    const end = tip.clone().add(V(0, 0.45, 0)), flat = V(end.x - shoulder.x, 0, end.z - shoulder.z);
    const r = flat.length(), y = end.y - shoulder.y, d = Math.min(Math.hypot(r, y), REACH * 2 - 0.01);
    const lift = Math.atan2(y, r) + Math.acos(d / (2 * REACH));
    const elbow = shoulder.clone().add(flat.normalize().multiplyScalar(Math.cos(lift) * REACH)).add(V(0, Math.sin(lift) * REACH, 0));
    join(upper, shoulder, elbow); join(fore, elbow, end); join(wrist, end, tip);
    joints[0].position.copy(shoulder); joints[1].position.copy(elbow); joints[2].position.copy(end);
    claw.position.copy(tip); claw.rotation.y = Math.atan2(end.x - shoulder.x, end.z - shoulder.z);
    for (const f of fingers) f.position.x = f.userData.side * (shut ? 0.3 : 0.45);
  }
  // the claw's way through one lift: [how far through the work, x, height, z]
  const rest = BELT + GRIP + 0.8;
  const WAY = [[0, PICK[0], rest, PICK[1]], [0.22, PICK[0], BELT + GRIP, PICK[1]], [0.34, PICK[0], BELT + GRIP, PICK[1]], [0.5, PICK[0], 3.3, PICK[1]],
    [0.72, DROP[0], 3.3, DROP[1]], [0.88, DROP[0], GRIP, DROP[1]], [0.94, DROP[0], GRIP, DROP[1]], [1, DROP[0], 3, DROP[1]]];
  const HOLD = 0.3, LET_GO = 0.91;
  const ease = k => k * k * (3 - 2 * k);
  function claws(k, extra = 0) { // extra: how much higher the claw holds a taller bot
    let n = 1; while (n < WAY.length - 1 && k > WAY[n][0]) n++;
    const a = WAY[n - 1], b = WAY[n], m = ease(THREE.MathUtils.clamp((k - a[0]) / (b[0] - a[0]), 0, 1));
    tip.set(a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m + extra, a[3] + (b[3] - a[3]) * m);
  }

  // ---------- the bots on the line ----------
  // what is already on the belt when you first come; more are made as they are needed, and used again
  const bots = Array.from({ length: STAGES.length }, (_, i) => ({ ...body(['yellow', 'blue', 'yellow', 'red', 'yellow', 'blue'][i % 6]), s: FIRST + GAP * i, state: 'line', x: 0, z: 0 }));
  let carried = 0; // the extra height of the one in the claw
  let t = MOVE, clock = 0, was = false, lifting = null, swing = 1;

  function update(dt) {
    clock += dt; t = (t + dt) % (MOVE + WORK);
    const moving = t < MOVE, working = !moving;
    if (moving && !was) { // a new frame comes on behind the others, of whatever is most wanted
      const building = {};
      for (const b of bots) if (b.state !== 'spare') building[b.kind] = (building[b.kind] || 0) + 1;
      const kind = next(building);
      if (kind) {
        let fresh = bots.find(b => b.state === 'spare' && b.kind === kind);
        if (!fresh) bots.push(fresh = { ...body(kind), x: 0, z: 0 });
        Object.assign(fresh, { state: 'line', s: FIRST - GAP });
      }
    }
    const running = moving && bots.some(b => b.state === 'line'); // an empty belt stands still
    if (!moving && was) { // it stops: everything square under its station, and the arm takes the one at the end
      for (const b of bots) if (b.state === 'line') b.s = FIRST + GAP * Math.round((b.s - FIRST) / GAP);
      lifting = bots.find(b => b.state === 'line' && b.s > END - 0.1) || null;
      if (lifting) { lifting.state = 'lifted'; swing = 0; carried = lifting.grip - GRIP; }
    }
    was = moving;
    if (swing < 1) {
      swing = Math.min(1, swing + dt / WORK * 1.02);
      claws(swing, carried);
      if (lifting && swing >= LET_GO) { Object.assign(lifting, { state: 'leaving', x: DROP[0], z: DROP[1], leg: 0 }); lifting = null; }
    } else { tip.x += (PICK[0] - tip.x) * Math.min(1, dt * 3); tip.z += (PICK[1] - tip.z) * Math.min(1, dt * 3); tip.y += (rest - tip.y) * Math.min(1, dt * 3); }
    pose(!!lifting && swing >= 0.22);

    const run = running ? GAP / MOVE * dt : 0;
    for (const b of bots) {
      if (b.state === 'line') b.s += run;
      // how many stations have finished with it
      let stage = 0;
      for (const st of stations) if (b.s > st.s + 0.3 || Math.abs(b.s - st.s) <= 0.3 && working && t > MOVE + WORK / 2) stage++;
      const powered = stage === STAGES.length;
      let x, y = BELT, z, turn, speed = running ? 4 : 0.01;
      if (b.state === 'line') { const at = along(Math.max(0, b.s)); x = at.x; z = at.z; turn = at.turn; }
      else if (b.state === 'lifted') {
        const held = swing >= HOLD;
        x = held ? tip.x : PICK[0]; z = held ? tip.z : PICK[1]; y = held ? tip.y - b.grip : BELT;
        // it is turned round to face the gate on the way down
        turn = Math.PI + ease(THREE.MathUtils.clamp((swing - 0.5) / 0.3, 0, 1)) * Math.PI / 2;
        speed = 0.01;
      } else if (b.state === 'leaving') { // down on its wheels and off to the store
        let step = DRIVE * dt;
        while (step > 0 && b.leg < TO_STORE.length) {
          const [tx, tz] = TO_STORE[b.leg], far = Math.hypot(tx - b.x, tz - b.z);
          if (far <= step) { b.x = tx; b.z = tz; step -= far; b.leg++; } else { b.x += (tx - b.x) / far * step; b.z += (tz - b.z) / far * step; b.turn = Math.atan2(tx - b.x, tz - b.z); step = 0; }
        }
        x = b.x; z = b.z; y = 0; turn = b.turn ?? -Math.PI / 2; speed = DRIVE;
        if (b.leg >= TO_STORE.length) { b.state = 'spare'; stored(b.kind); }
      }
      const seen = b.state !== 'spare' && !(b.state === 'line' && b.s < 0);
      b.g.visible = seen && !powered; b.done.object.visible = seen && powered;
      if (!seen) continue;
      b.parts.forEach((p, n) => p.visible = stage > n);
      if (b.gun) b.gun.visible = stage > 2;
      for (const p of b.parts) p.material = stage >= 5 ? b.skins : primer;
      b.g.position.set(x, y, z); b.g.rotation.y = turn;
      if (powered) {
        b.done.object.position.set(x, y, z); b.done.object.rotation.y = turn;
        b.done.wheels(speed, dt); b.done.update(dt);
      }
    }
    stations.forEach((st, i) => {
      const busy = working && bots.some(b => Math.abs(b.s - st.s) < 0.4);
      st.arms.forEach((arm, n) => arm.position.y = busy ? 1.75 - BELT * 0.1 + Math.sin(clock * 9 + n * 2 + i) * 0.3 : 2.5);
      for (const m of st.sparks) {
        m.visible = busy && Math.random() < 0.7;
        if (m.visible) m.position.set((Math.random() - 0.5) * 0.9, BELT + 0.3 + Math.random() * 0.9, (Math.random() - 0.5) * 0.7);
      }
    });
    const wanted = working && bots.some(b => b.state === 'line' && b.kind === 'blue' && Math.abs(b.s - stations[2].s) < 0.4), k = (t - MOVE) / (WORK / 2);
    delivery.visible = wanted && k < 1;
    if (delivery.visible) {
      const down = Math.min(1, k / 0.7), over = Math.max(0, (k - 0.7) / 0.3), end = along(stations[2].s);
      delivery.position.set(SHAFT.x + (end.x - SHAFT.x) * over, ARMOURY + 1 + (2.3 - ARMOURY - 1) * down - over * 0.9, SHAFT.z + (end.z - SHAFT.z) * over);
      delivery.rotation.y = clock * 6;
    }
    if (running) for (const r of rollers) r.rotation.x += run / 0.06;
  }
  update(0);
  return { update };
}
