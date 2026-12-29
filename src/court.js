// The net around the basketball court, with a way in on two sides.
import * as THREE from 'three';
import { drape } from '../vendor/iiith3d/terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HEIGHT = 4, GATE = 4;

export function netCourt(scene, campus) {
  const court = window.MAP.pitches.find(p => p.s === 'basketball').p;
  const mid = [court.reduce((s, p) => s + p[0], 0) / court.length, court.reduce((s, p) => s + p[1], 0) / court.length];
  const ring = court.map(([x, y]) => { const l = Math.hypot(x - mid[0], y - mid[1]); return [x + (x - mid[0]) / l, y + (y - mid[1]) / l]; });
  const wires = [], posts = [];
  ring.forEach((a, side) => {
    const c = ring[(side + 1) % ring.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const at = d => [a[0] + (c[0] - a[0]) * d / len, a[1] + (c[1] - a[1]) * d / len];
    // gates on the side by the canteens and the side by the amphitheatre
    const runs = side >= 2 ? [[0, len / 2 - GATE / 2], [len / 2 + GATE / 2, len]] : [[0, len]];
    for (const [from, to] of runs) {
      // players are kept out by a row of thin posts, which sight and the camera pass through
      for (let d = from; d <= to; d += 0.25) { const [x, y] = at(d); campus.world.post(x, -y, 0.12, 0, HEIGHT); }
      const n = Math.max(1, Math.round((to - from) / 0.4)), line = (p, q) => wires.push(...p, ...q);
      for (let i = 0; i <= n; i++) { const [x, y] = at(from + (to - from) * i / n); line([x, 0, -y], [x, HEIGHT, -y]); }
      for (let h = 0.2; h <= HEIGHT; h += 0.4) for (let i = 0; i < n; i++) {
        const p = at(from + (to - from) * i / n), q = at(from + (to - from) * (i + 1) / n);
        line([p[0], h, -p[1]], [q[0], h, -q[1]]);
      }
      const k = Math.max(1, Math.ceil((to - from) / 5));
      for (let i = 0; i <= k; i++) { const [x, y] = at(from + (to - from) * i / k); posts.push(drape(new THREE.CylinderGeometry(0.07, 0.07, HEIGHT + 0.2, 6).translate(x, HEIGHT / 2, -y))); }
    }
  });
  const net = new THREE.BufferGeometry(); net.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(drape(net), new THREE.LineBasicMaterial({ color: '#c9d2d8', transparent: true, opacity: 0.45 })));
  scene.add(new THREE.Mesh(mergeGeometries(posts), new THREE.MeshLambertMaterial({ color: '#4a555e' })));
}
