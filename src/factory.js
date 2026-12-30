// The bots' manufacturing unit, on the empty ground east of OBH. Every replacement bot walks out of its gate and takes the
// roads to its post.
import * as THREE from 'three';
import { drawMark } from './logo.js';
import { barred } from './nav.js';
import { roadKey } from './access.js';
import { SITE, GATE, siteRing } from './site.js';

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
const glow = color => new THREE.MeshBasicMaterial({ color });

function sign(width, height) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#14181f'; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#ff3b30'; g.lineWidth = 14; g.strokeRect(14, 14, 996, 228);
  g.textAlign = 'center';
  drawMark(g, 128, 128, 88);
  g.fillStyle = '#ff5a4d'; g.font = '900 110px system-ui'; g.fillText('BOT WORKS', 600, 138);
  g.fillStyle = '#c9d2de'; g.font = '700 46px system-ui'; g.fillText('BLUE LOCUS ROBOTICS', 600, 208);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
}

export function createFactory({ scene, campus, TH }) {
  const group = new THREE.Group(), w = SITE.w, d = SITE.h;
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; group.add(m); return m;
  };
  const box = (a, b, c, material, x, y, z) => add(new THREE.BoxGeometry(a, b, c), material, x, y, z);
  const wall = mat('#6d7681', { metalness: 0.45, roughness: 0.55 }), rib = mat('#565e69', { metalness: 0.5 }), dark = mat('#20242b'),
    roof = mat('#8a3a2e', { metalness: 0.35 }), steel = mat('#aab2bd', { metalness: 0.8, roughness: 0.35 }), yellow = mat('#f2c230');

  box(w + 1, 1.6, d + 1, mat('#77746c'), 0, -0.6, 0); // the slab, deep enough to meet sloping ground
  box(w, 7, d, wall, 0, 3.7, 0);
  for (let z = -d / 2; z <= d / 2; z += 2) for (const x of [-w / 2, w / 2]) box(0.25, 7, 0.25, rib, x, 3.7, z);
  for (let x = -w / 2; x <= w / 2; x += 2.25) for (const z of [-d / 2, d / 2]) box(0.25, 7, 0.25, rib, x, 3.7, z);
  // a sawtooth roof, its glass facing north
  const tooth = new THREE.Shape([[-3.5, 0], [3.5, 0], [-3.5, 2.6]].map(p => new THREE.Vector2(...p)));
  for (let i = 0; i < 4; i++) {
    const z = -d / 2 + 3.5 + i * 7;
    add(new THREE.ExtrudeGeometry(tooth, { depth: w, bevelEnabled: false }).rotateY(-Math.PI / 2), roof, w / 2, 7.2, z);
    box(w - 1, 1.8, 0.1, glow('#ffb257'), 0, 8.3, z - 3.56);
  }
  for (const [z, h] of [[-9, 9], [-5, 7]]) { // chimneys
    add(new THREE.CylinderGeometry(0.9, 1.15, h, 18), mat('#8d8f93'), 6, 7 + h / 2, z);
    add(new THREE.CylinderGeometry(1.05, 1.05, 0.5, 18), mat('#b3362b'), 6, 7 + h - 0.6, z);
  }
  // the gate, on the road side
  const face = -w / 2 - 0.06;
  box(0.1, 4.6, 7, dark, face, 2.5, 0);
  for (const z of [-3.75, 3.75]) {
    box(0.35, 4.9, 0.5, yellow, face - 0.1, 2.65, z);
    for (let y = 0.5; y < 5; y += 0.9) box(0.37, 0.4, 0.52, dark, face - 0.1, y, z);
    box(0.3, 0.3, 0.3, glow('#ff2a1a'), face - 0.3, 5.4, z);
  }
  box(0.5, 0.45, 8, steel, face - 0.1, 5.05, 0);
  box(0.12, 0.25, 6.6, glow('#ff7a3c'), face - 0.05, 4.55, 0);
  // the line coming out of it, with shells waiting on it
  box(1.6, 0.25, 2, dark, face - 0.7, 0.7, -2.2);
  for (let k = 0; k < 4; k++) add(new THREE.CylinderGeometry(0.14, 0.14, 2.1, 12).rotateX(Math.PI / 2), steel, face - 0.15 - k * 0.38, 0.84, -2.2);
  for (const [x, color] of [[-0.35, '#ffd21f'], [-1.15, '#2f7bff']]) {
    box(0.45, 0.45, 0.6, mat(color), face + x, 1.22, -2.2);
    box(0.34, 0.3, 0.4, mat('#d9dee5'), face + x, 1.6, -2.2);
    box(0.04, 0.08, 0.26, glow('#ff3b30'), face + x - 0.18, 1.62, -2.2);
  }
  const name = sign(9, 2.25); name.position.set(face - 0.08, 6.45, 0); name.rotation.y = -Math.PI / 2; group.add(name);
  for (const y of [1.6, 2.3]) box(w * 0.8, 0.25, 0.25, steel, 0, y, d / 2 + 0.3); // pipes
  for (const x of [-6, -2, 2, 6]) box(2.2, 1.1, 0.1, glow('#ffb257'), x, 4.8, d / 2 + 0.07);

  group.position.set(SITE.x, TH(SITE.x, -SITE.y) + 0.05, -SITE.y);
  scene.add(group); group.userData.game = group.userData.moves = false; // it stands where it is built
  group.updateMatrixWorld(true);
  campus.world.ring(siteRing(), -1, 7); // walls: they stop you, the bots, their bolts and their sight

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
    gate: GATE,
    /** Points to walk through from the gate to `to`. */
    route(to) {
      nodes ||= survey();
      const gap = n => Math.hypot(n.x - to.x, n.y - to.y);
      const path = [{ x: to.x, y: to.y }];
      for (let n = nodes.reduce((best, n) => gap(n) < gap(best) ? n : best); n; n = n.from) path.unshift({ x: n.x, y: n.y });
      return path;
    },
  };
}
