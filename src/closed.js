// Buildings that are shut cannot be entered, and a shut academic block gets rolling shutters on its doors.
// Which ones are shut is decided in access.js.
import * as THREE from 'three';
import { drape } from '../vendor/iiith3d/terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildingList, isOpen, inRings } from './access.js';

const forced = new Set(), shutters = {}; // buildings a cheat has opened, and the shutters of each academic block
export function unlock(keys, on) {
  for (const key of keys) { if (on) forced.add(key); else forced.delete(key); if (shutters[key]) shutters[key].visible = !on; }
}

/** Returns a test: is (x, y) inside a building that is shut? */
export function closedBuildings(campus) {
  const access = window.MAP.places.access;
  const shut = buildingList(campus.fl, campus.w.xf).filter(b => !isOpen(b, access)).flatMap(b => b.parts.map(rings => ({ key: b.key, rings }))).map(({ key, rings }) => {
    const xs = rings[0].map(p => p[0]), ys = rings[0].map(p => p[1]);
    return { key, rings, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  return (x, y) => shut.some(s => !forced.has(s.key) && x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1 && inRings([x, y], s.rings));
}

export function addShutters(scene, campus, floorAt) {
  for (const id in campus.fl) {
    const slats = [];
    if (isOpen({ key: id, interior: true }, window.MAP.places.access)) continue;
    for (const e of campus.fl[id].entry) {
      if (e[3] || e.length < 6) continue;
      const [u, v, width, , nu, nv] = e, [x, y] = campus.wp(id, u, v), [ox, oy] = campus.wp(id, u + nu, v + nv);
      const nx = ox - x, ny = oy - y, turn = Math.atan2(ny, nx) + Math.PI / 2, base = floorAt(x + nx * 0.5, y + ny * 0.5);
      for (let k = 0; k < 14; k++)
        slats.push(drape(new THREE.BoxGeometry(width + 0.3, 0.19, k % 2 ? 0.14 : 0.2).rotateY(turn).translate(x + nx * 0.05, base + 0.1 + k * 0.2, -(y + ny * 0.05))));
    }
    if (slats.length) scene.add(shutters[id] = new THREE.Mesh(mergeGeometries(slats), new THREE.MeshLambertMaterial({ color: '#7d858c' })));
  }
}
