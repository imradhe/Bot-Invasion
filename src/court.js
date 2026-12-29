// The net around the basketball court, with a way in on two sides.
import * as THREE from 'three';
import { drape } from '../vendor/iiith3d/terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HEIGHT = 4, GATE = 4;

// galvanised chain-link: one metre of interlocked diamond wire, repeated along the fence
function chainLink() {
  const size = 512, cells = 8, step = size / cells, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const wires = (color, width, shift) => {
    g.strokeStyle = color; g.lineWidth = width;
    for (let k = -cells; k <= cells * 2; k++) for (const d of [1, -1]) {
      g.beginPath(); g.moveTo(k * step + shift, shift); g.lineTo(k * step + d * size + shift, size + shift); g.stroke();
    }
  };
  wires('#3c444a', 5, 1.5); wires('#b9c2c7', 4, 0); wires('#eef2f4', 1.2, -1);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

/** A tube or wall from a to b (map coordinates) at height h above the ground. */
const beam = (a, b, h, thick, tall) => drape(new THREE.BoxGeometry(Math.hypot(b[0] - a[0], b[1] - a[1]) + thick, tall, thick, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])), 1, 1)
  .rotateY(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, h, -(a[1] + b[1]) / 2));

export function netCourt(scene, campus) {
  const court = window.MAP.pitches.find(p => p.s === 'basketball').p;
  const mid = [court.reduce((s, p) => s + p[0], 0) / court.length, court.reduce((s, p) => s + p[1], 0) / court.length];
  const ring = court.map(([x, y]) => { const l = Math.hypot(x - mid[0], y - mid[1]); return [x + (x - mid[0]) / l, y + (y - mid[1]) / l]; });
  const mesh = [], steel = [], kerb = [];
  const pole = (x, y, r, tall) => {
    steel.push(drape(new THREE.CylinderGeometry(r, r, tall, 10).translate(x, tall / 2, -y)));
    steel.push(drape(new THREE.SphereGeometry(r * 1.35, 10, 6).translate(x, tall, -y))); // cap
    kerb.push(drape(new THREE.CylinderGeometry(r * 2.6, r * 2.8, 0.22, 10).translate(x, 0.11, -y))); // footing
  };
  ring.forEach((a, side) => {
    const c = ring[(side + 1) % ring.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const at = d => [a[0] + (c[0] - a[0]) * d / len, a[1] + (c[1] - a[1]) * d / len];
    // gates on the side by the canteens and the side by the amphitheatre
    const runs = side >= 2 ? [[0, len / 2 - GATE / 2], [len / 2 + GATE / 2, len]] : [[0, len]];
    for (const [from, to] of runs) {
      // players are kept out by a row of thin posts, which sight and the camera pass through
      for (let d = from; d <= to; d += 0.25) { const [x, y] = at(d); campus.world.post(x, -y, 0.12, 0, HEIGHT); }

      const n = Math.ceil(to - from), positions = [], uvs = [], index = [];
      for (let i = 0; i <= n; i++) {
        const d = from + (to - from) * i / n, [x, y] = at(d);
        positions.push(x, 0.12, -y, x, HEIGHT, -y); uvs.push(d, 0.12, d, HEIGHT);
        if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
      const sheet = new THREE.BufferGeometry();
      sheet.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      sheet.setIndex(index);
      mesh.push(drape(sheet));

      for (const h of [HEIGHT, HEIGHT / 2]) steel.push(beam(at(from), at(to), h, 0.06, 0.06)); // top and middle rails
      steel.push(beam(at(from), at(to), 0.14, 0.02, 0.02)); // tension wire
      kerb.push(beam(at(from), at(to), 0.05, 0.22, 0.14));
      const k = Math.max(1, Math.ceil((to - from) / 3));
      for (let i = 0; i <= k; i++) {
        const end = i === 0 || i === k;
        pole(...at(from + (to - from) * i / k), end ? 0.075 : 0.045, HEIGHT + 0.06);
      }
    }
  });
  const wire = new THREE.Mesh(mergeGeometries(mesh), new THREE.MeshBasicMaterial({ map: chainLink(), color: '#b4bcc2', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  const poles = new THREE.Mesh(mergeGeometries(steel), new THREE.MeshLambertMaterial({ color: '#9aa4aa' }));
  poles.castShadow = true;
  scene.add(wire, poles, new THREE.Mesh(mergeGeometries(kerb), new THREE.MeshLambertMaterial({ color: '#a9a49a' })));
}
