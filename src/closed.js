// Only the Himalaya block (with the red brick block behind it) can be entered. Every other building is shut,
// and the doors of the other two academic blocks get rolling shutters.
import * as THREE from 'three';
import { drape } from '../vendor/iiith3d/terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const OPEN = 'himalaya';

function inRings(x, y, rings) {
  let inside = false;
  for (const p of rings) for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
  return inside;
}

/** Returns a test: is (x, y) inside a building that is shut? */
export function closedBuildings(campus) {
  // the academic blocks as the campus draws them: each part is a list of rings
  const plan = id => campus.fl[id].floors[0].shape.map(part => part.map(ring => ring.map(([u, v]) => campus.wp(id, u, v))));
  const blocks = Object.fromEntries(Object.keys(campus.fl).map(id => [id, plan(id)]));
  const covered = ([x, y]) => Object.values(blocks).some(parts => parts.some(p => inRings(x, y, p)));
  const others = window.MAP.buildings.filter(b => {
    const r = b.r[0], mid = [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
    return !/himalaya/i.test(b.n || '') && !covered(mid) && r.filter(covered).length < r.length * 0.3;
  }).map(b => b.r);
  const shut = [...others, ...Object.entries(blocks).filter(([id]) => id !== OPEN).flatMap(([, parts]) => parts)].map(rings => {
    const xs = rings[0].map(p => p[0]), ys = rings[0].map(p => p[1]);
    return { rings, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  return (x, y) => shut.some(s => x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1 && inRings(x, y, s.rings));
}

export function addShutters(scene, campus, floorAt) {
  const slats = [];
  for (const id in campus.fl) {
    if (id === OPEN) continue;
    for (const e of campus.fl[id].entry) {
      if (e[3] || e.length < 6) continue;
      const [u, v, width, , nu, nv] = e, [x, y] = campus.wp(id, u, v), [ox, oy] = campus.wp(id, u + nu, v + nv);
      const nx = ox - x, ny = oy - y, turn = Math.atan2(ny, nx) + Math.PI / 2, base = floorAt(x + nx * 0.5, y + ny * 0.5);
      for (let k = 0; k < 14; k++)
        slats.push(drape(new THREE.BoxGeometry(width + 0.3, 0.19, k % 2 ? 0.14 : 0.2).rotateY(turn).translate(x + nx * 0.05, base + 0.1 + k * 0.2, -(y + ny * 0.05))));
    }
  }
  if (slats.length) scene.add(new THREE.Mesh(mergeGeometries(slats), new THREE.MeshLambertMaterial({ color: '#7d858c' })));
}
