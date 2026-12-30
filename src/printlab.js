// The 3D printing lab: the Prayas Shala hall, filled with printers from desktop ones to one taller than you, all running.
// Laid out in metres from the middle of the hall: +x along the building's u, +z along v. Doors are on three sides.
import * as THREE from 'three';
import { addSolid } from './world.js';
import { PRINT, roomGroup } from './rooms.js';

export function furnishPrintLab({ scene, campus }) {
  const room = roomGroup(campus, PRINT), { box, panel, solid, group } = room;
  const frame = solid('#232a34', { metalness: 0.5, roughness: 0.4 }), steel = solid('#aab2bd', { metalness: 0.85, roughness: 0.3 });
  const shell = solid('#d9dee6'), dark = solid('#0f1319'), wood = solid('#8a5f3a');
  const glass = solid('#9fd8ff', { transparent: true, opacity: 0.18, depthWrite: false });
  const glow = color => solid(color, { emissive: color, emissiveIntensity: 0.9 });
  const PLASTIC = ['#e8892b', '#2f7bff', '#3ce86b', '#ff4a3d', '#ffd23f', '#c77dff', '#f4f6f8'].map(glow);
  const moving = []; // what each printer does while it runs

  const block = (x, z, r) => { const p = room.wp(PRINT.at[0] + x, PRINT.at[1] + z); addSolid(p.x, p.y, r); };
  const cylinder = (r, h, material, x, y, z, parent, flat) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), material); m.position.set(x, y, z); if (flat) m.rotation.x = Math.PI / 2; parent.add(m); return m;
  };
  const at = (x, y, z, turn = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = turn; group.add(g); return g; };
  const spool = (color, x, y, z, parent, r = 0.1) => { cylinder(r, 0.07, color, x, y, z, parent, true); for (const e of [-0.04, 0.04]) cylinder(r * 1.25, 0.012, dark, x, y, z + e, parent, true); };

  /** A printer w wide, d deep and h tall, standing at y = 0 of its group: a gantry, a head and the part it is printing. */
  function printer(x, y, z, turn, w, h, d, { closed = false, color = PLASTIC[0] } = {}) {
    const g = at(x, y, z, turn), t = Math.max(0.025, w * 0.05), base = h * 0.16;
    box(w, base, d, closed ? shell : frame, 0, base / 2, 0, 0, g);
    box(w * 0.3, base * 0.5, 0.012, glow('#53e0ff'), w * 0.2, base / 2, d / 2 + 0.008, 0, g);   // its screen
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(t, h - base, t, frame, sx * (w / 2 - t / 2), base + (h - base) / 2, sz * (d / 2 - t / 2), 0, g);
    for (const sz of [-1, 1]) box(w, t, t, frame, 0, h - t / 2, sz * (d / 2 - t / 2), 0, g);
    for (const sx of [-1, 1]) box(t, t, d, frame, sx * (w / 2 - t / 2), h - t / 2, 0, 0, g);
    if (closed) {
      box(w, 0.04, d, shell, 0, h + 0.02, 0, 0, g);
      for (const sx of [-1, 1]) box(0.008, h - base - t, d - t * 2, glass, sx * (w / 2 - 0.01), base + (h - base) / 2, 0, 0, g);
      box(w - t * 2, h - base - t, 0.008, glass, 0, base + (h - base) / 2, d / 2 - 0.01, 0, g);
    }
    box(w * 0.74, 0.02, d * 0.74, steel, 0, base + 0.015, 0, 0, g);                              // bed
    const part = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.15, w * 0.19, 1, 6 + (moving.length % 4) * 3), color); g.add(part);
    const gantry = new THREE.Group(); g.add(gantry);
    box(w - t * 2, t * 0.7, t * 0.7, steel, 0, 0, 0, 0, gantry);
    const head = new THREE.Group(); gantry.add(head);
    box(w * 0.13, w * 0.13, w * 0.12, dark, 0, 0, 0, 0, head);
    cylinder(w * 0.012, w * 0.06, glow('#ffb347'), 0, -w * 0.09, 0, head);
    spool(color, w / 2 + 0.05, h * 0.7, 0, g, Math.min(0.14, w * 0.2));
    const phase = moving.length * 0.37, high = (h - base) * 0.55;
    moving.push(time => {
      const grown = 0.08 + ((time / 90 + phase) % 1) * 0.92, tall = high * grown;
      part.scale.y = tall; part.position.y = base + 0.025 + tall / 2;
      gantry.position.y = base + 0.025 + tall + w * 0.11;
      head.position.set(Math.sin(time * 2.3 + phase * 9) * w * 0.17, 0, Math.cos(time * 3.1 + phase * 7) * d * 0.06);
    });
  }

  /** A delta printer: three posts, and a head hung on thin arms from carriages that ride them. */
  function delta(x, z, r, h) {
    const g = at(x, 0, z);
    cylinder(r + 0.08, 0.16, dark, 0, 0.08, 0, g); cylinder(r + 0.08, 0.12, dark, 0, h, 0, g); cylinder(r * 0.8, 0.02, steel, 0, 0.17, 0, g);
    const posts = [0, 1, 2].map(i => ({ x: Math.cos(i * 2.094 + 0.5) * r, z: Math.sin(i * 2.094 + 0.5) * r }));
    for (const p of posts) box(0.05, h, 0.05, steel, p.x, h / 2, p.z, 0, g);
    const part = new THREE.Mesh(new THREE.TorusKnotGeometry(r * 0.28, r * 0.09, 64, 8), PLASTIC[5]); part.position.y = 0.18 + r * 0.42; g.add(part);
    const head = new THREE.Group(); g.add(head);
    cylinder(0.07, 0.07, frame, 0, 0, 0, head); cylinder(0.008, 0.05, glow('#ffb347'), 0, -0.06, 0, head);
    const arms = posts.map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 6), dark); g.add(m); return m; });
    const carriages = posts.map(p => box(0.1, 0.1, 0.1, PLASTIC[1], p.x, 1, p.z, 0, g));
    const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3();
    moving.push(time => {
      head.position.set(Math.sin(time * 1.7) * r * 0.35, 0.18 + r * 0.95 + Math.sin(time * 0.3) * 0.04, Math.cos(time * 2.2) * r * 0.35);
      posts.forEach((p, i) => {
        a.set(p.x, head.position.y + 0.45 + Math.hypot(p.x - head.position.x, p.z - head.position.z) * -0.3 + 0.25, p.z); b.copy(head.position);
        carriages[i].position.copy(a);
        arms[i].position.copy(a).add(b).multiplyScalar(0.5); arms[i].scale.y = a.distanceTo(b); arms[i].quaternion.setFromUnitVectors(up, a.sub(b).normalize());
      });
    });
  }

  // Along the window wall, which slants in at its east end: nothing may stand past x = 1 at the back.
  // the big one, taller than you
  printer(-2.2, 0, 3.35, Math.PI, 1.7, 2.15, 1.05, { closed: true, color: PLASTIC[1] });
  for (const x of [-2.75, -2.2, -1.65]) block(x, 3.35, 0.5);
  // two cabinet printers, one each side of it
  for (const [x, color] of [[-4.15, PLASTIC[2]], [-0.1, PLASTIC[3]]]) { printer(x, 0, 3.35, Math.PI, 0.9, 1.55, 0.75, { closed: true, color }); block(x, 3.35, 0.45); }
  // two delta printers: one by the west wall, one where the window wall turns
  delta(-4.45, 1.85, 0.32, 1.9); block(-4.45, 1.85, 0.4);
  delta(1.35, 2.2, 0.26, 1.4); block(1.35, 2.2, 0.34);
  // benches of desktop printers in all sizes along the back wall, clear of its two doors
  const bench = (x, z, len) => {
    box(len, 0.06, 0.7, wood, x, 0.76, z);
    for (const e of [-len / 2 + 0.07, 0, len / 2 - 0.07]) box(0.07, 0.73, 0.62, frame, x + e, 0.365, z);
    for (let dx = -len / 2 + 0.3; dx <= len / 2 - 0.3; dx += 0.45) block(x + dx, z, 0.33);
  };
  const desktops = (x, list) => list.forEach(([dx, w, h, c]) => printer(x + dx, 0.79, -3.45, 0, w, h, w * 0.9, { color: PLASTIC[c] }));
  bench(1.0, -3.45, 1.8); desktops(1.0, [[-0.55, 0.34, 0.38, 4], [0.05, 0.48, 0.56, 0], [0.62, 0.3, 0.34, 6]]);
  bench(-3.15, -3.45, 1.9); desktops(-3.15, [[-0.55, 0.52, 0.66, 5], [0.12, 0.32, 0.36, 2], [0.65, 0.4, 0.46, 3]]);
  // and one in the middle of the floor, with finished prints on it
  bench(-2.6, -0.2, 1.8);
  printer(-3.15, 0.79, -0.2, Math.PI / 2, 0.42, 0.5, 0.42, { color: PLASTIC[6] });
  printer(-2.55, 0.79, -0.2, 0, 0.3, 0.36, 0.3, { color: PLASTIC[4], closed: true });
  [[-2.1, 0.07, 0], [-1.93, 0.05, 2], [-1.84, 0.09, 3]].forEach(([x, s, c], i) => {
    const m = new THREE.Mesh([new THREE.IcosahedronGeometry(s), new THREE.TorusGeometry(s, s * 0.4, 10, 20), new THREE.ConeGeometry(s, s * 2.2, 8)][i], PLASTIC[c]);
    m.position.set(x, 0.79 + s, -0.2 + (i - 1) * 0.12); group.add(m);
  });
  // the filament rack on the back wall: reels of every colour, what the blaster is printed from
  const rack = at(4.25, 0, -3.6);
  for (const y of [0.9, 1.35, 1.8]) {
    box(1.6, 0.04, 0.3, wood, 0, y, 0, 0, rack);
    for (let i = 0; i < 6; i++) spool(PLASTIC[(i + Math.round(y * 3)) % PLASTIC.length], -0.65 + i * 0.26, y + 0.14, 0, rack);
  }
  for (const x of [-0.78, 0.78]) box(0.05, 2.0, 0.3, frame, x, 1.0, 0, 0, rack);
  for (const x of [3.75, 4.25, 4.75]) block(x, -3.6, 0.3);
  panel(1.8, 0.4, (g, w, h) => {
    g.fillStyle = '#0b1f3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8892b'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `800 ${h * 0.34}px system-ui`; g.fillText('3D PRINTING LAB', w / 2, h * 0.5);
    g.fillStyle = '#e8892b'; g.font = `600 ${h * 0.19}px system-ui`; g.fillText('B3-102 · DST PRAYAS SHALA', w / 2, h * 0.79);
  }, 1.0, 2.35, -3.8, 0);

  scene.add(group);
  campus.extra.tick.push(time => moving.forEach(f => f(time)));
}
