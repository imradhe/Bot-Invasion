// Inside Bot Works: a moving line that builds a bot in six stages, from a pair of legs to one that rolls away.
// Everything is in the building's own metres: x east, z south, the floor at y = 0, the gate in the west wall.
import * as THREE from 'three';
import { makeActor } from './character.js';

// lit from within as well, so that nothing is murky under the roof or at night
const lit = (color, extra) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.28, roughness: 0.6, ...extra });
const glow = color => new THREE.MeshBasicMaterial({ color });
const STEEL = lit('#9aa3ae', { metalness: 0.5 }), DARK = lit('#22262d'), YELLOW = lit('#f2c230'), BARE = lit('#b9c0c9', { metalness: 0.6 });
const PAINT = [lit('#ffd21f'), lit('#2f7bff'), lit('#ffd21f')];
const BELT = 0.7; // height of the belt

// the belt: down the east side, along the south end, back up and out through the gate
const PATH = [[5, -11], [5, 10], [-3, 10], [-3, 2.2], [-11, 2.2]];
const LEGS = PATH.slice(1).map((b, i) => ({ a: PATH[i], b, len: Math.hypot(b[0] - PATH[i][0], b[1] - PATH[i][1]) }));
const LENGTH = LEGS.reduce((s, l) => s + l.len, 0);
const STAGES = ['FRAME', 'TORSO', 'ARMS', 'HEAD + CHIP', 'PAINT', 'WHEELS + POWER'];
const FIRST = 3, GAP = (LENGTH - FIRST - 2) / STAGES.length; // where the first station is, and from one to the next
const MOVE = 2, WORK = 2.5; // seconds the belt runs, and stands while the stations work
function along(s) {
  for (const l of LEGS) {
    if (s <= l.len) { const k = s / l.len; return { x: l.a[0] + (l.b[0] - l.a[0]) * k, z: l.a[1] + (l.b[1] - l.a[1]) * k, turn: Math.atan2(l.b[0] - l.a[0], l.b[1] - l.a[1]) }; }
    s -= l.len;
  }
  return { x: PATH.at(-1)[0], z: PATH.at(-1)[1], turn: -Math.PI / 2 };
}
/** The rectangles the belt covers: [x0, z0, x1, z1]. */
export const belts = LEGS.map(({ a, b }) => [Math.min(a[0], b[0]) - 0.65, Math.min(a[1], b[1]) - 0.65, Math.max(a[0], b[0]) + 0.65, Math.max(a[1], b[1]) + 0.65]);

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

export function createAssembly(group) {
  const add = (geometry, material, x = 0, y = 0, z = 0, to = group) => {
    const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); to.add(m); return m;
  };
  const box = (a, b, c, material, x, y, z, to) => add(new THREE.BoxGeometry(a, b, c), material, x, y, z, to);

  for (const [x0, z0, x1, z1] of belts) {
    box(x1 - x0 - 0.1, BELT - 0.12, z1 - z0 - 0.1, STEEL, (x0 + x1) / 2, (BELT - 0.12) / 2, (z0 + z1) / 2);
    box(x1 - x0 - 0.25, 0.12, z1 - z0 - 0.25, DARK, (x0 + x1) / 2, BELT - 0.06, (z0 + z1) / 2);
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
    for (const x of [-0.95, 0.95]) box(0.18, 3, 0.18, YELLOW, x, 1.5, 0, here);
    box(2.1, 0.22, 0.3, YELLOW, 0, 3, 0, here);
    const arms = [-1, 1].map(side => {
      const arm = new THREE.Group(); arm.position.set(side * 0.9, 2.3, 0); here.add(arm);
      box(0.8, 0.12, 0.12, STEEL, -side * 0.35, 0, 0, arm); box(0.12, 0.45, 0.12, DARK, -side * 0.72, -0.2, 0, arm);
      add(new THREE.SphereGeometry(0.07, 8, 6), glow(i === 4 ? '#7fd4ff' : '#ff9a3c'), -side * 0.72, -0.46, 0, arm);
      return arm;
    });
    const sparks = Array.from({ length: 14 }, () => { const m = box(0.04, 0.04, 0.04, glow(i === 4 ? '#9fe3ff' : '#ffd23f'), 0, 0, 0, here); m.visible = false; return m; });
    const sign = board([[`STAGE ${i + 1}`, 52, '#53e0ff'], [name, name.length > 10 ? 46 : 70, '#ffffff']], 2.4, 1.1, '#ffd23f');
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
  const title = board([['ASSEMBLY LINE', 54, '#ff5a4d'], ['BLUE LOCUS ROBOTICS', 30, '#c9d2de']], 7, 1.9, '#ff3b30');
  title.position.set(8.8, 4.8, 0); title.rotation.y = -Math.PI / 2; group.add(title);
  for (const x of [-5, 1, 6]) for (const z of [-9, 0, 9]) box(0.25, 0.08, 3.5, glow('#fff3d6'), x, 6.9, z); // ceiling lamps

  // ---------- the bots on the line ----------
  function body(tint) {
    const g = new THREE.Group(); group.add(g);
    const part = () => { const p = new THREE.Group(); g.add(p); return p; };
    const parts = [part(), part(), part(), part()], meshes = [];
    const piece = (n, geometry, x, y, z, fixed) => { const m = add(geometry, fixed || BARE, x, y, z, parts[n]); if (!fixed) meshes.push(m); };
    for (const x of [-0.14, 0.14]) piece(0, new THREE.BoxGeometry(0.18, 0.3, 0.22), x, 0.15, 0);
    piece(1, new THREE.BoxGeometry(0.54, 0.46, 0.34), 0, 0.53, 0);
    for (const x of [-0.37, 0.37]) piece(2, new THREE.BoxGeometry(0.15, 0.4, 0.17), x, 0.52, 0);
    piece(3, new THREE.BoxGeometry(0.5, 0.4, 0.42), 0, 1, 0);
    for (const x of [-0.11, 0.11]) piece(3, new THREE.BoxGeometry(0.08, 0.08, 0.02), x, 1.02, 0.22, DARK);
    piece(3, new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6), 0, 1.29, 0, DARK);
    piece(3, new THREE.SphereGeometry(0.07, 10, 8), 0, 1.42, 0);
    const done = makeActor('robot', 1.5, tint === PAINT[1] ? '#2f7bff' : '#e8b923'); group.add(done.object); done.pose('idle');
    return { g, parts, meshes, tint, done };
  }
  const bots = STAGES.map((_, i) => body(PAINT[i % 2])).map((b, i) => ({ ...b, s: FIRST + GAP * i }));
  let t = 0, clock = 0;

  function update(dt) {
    clock += dt; t = (t + dt) % (MOVE + WORK);
    const running = t < MOVE, run = running ? GAP / MOVE * dt : 0, working = !running;
    for (const b of bots) {
      b.s += run;
      if (b.s >= LENGTH) b.s -= GAP * STAGES.length; // out of the gate; a new one is begun
      // how many stations have finished with it
      let stage = 0;
      for (const st of stations) if (b.s > st.s + 0.3 || Math.abs(b.s - st.s) <= 0.3 && working && t > MOVE + WORK / 2) stage++;
      const at = along(Math.max(0, b.s)), powered = stage === 6;
      b.g.visible = !powered; b.done.object.visible = powered;
      b.parts.forEach((p, n) => p.visible = stage > n);
      for (const m of b.meshes) m.material = stage >= 5 ? b.tint : BARE;
      b.g.position.set(at.x, BELT, at.z); b.g.rotation.y = at.turn;
      if (powered) {
        b.done.object.position.set(at.x, BELT, at.z); b.done.object.rotation.y = at.turn;
        b.done.wheels(running ? 4 : 0.01, dt); b.done.update(dt);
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
    if (running) for (const r of rollers) r.rotation.x += run / 0.06;
  }
  update(0);
  return { update };
}
