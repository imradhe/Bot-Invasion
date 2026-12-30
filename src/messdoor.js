// The only way into Bakul Mess: two leaves the system keeps shut until you have paid with a card or a coupon,
// and shuts again when the meal is over. You can always walk out.
import * as THREE from 'three';
import { addSolid } from './world.js';
import { badge } from './logo.js';

// the same measurements the shed is built from (vendor/iiith3d/yards.js): its front wall, and the gap in it
const A = [-93.9, 298.4], B = [-107.7, 310.5], AT = 3.4, WIDE = 1.9;
const L = Math.hypot(B[0] - A[0], B[1] - A[1]), along = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
const out = [-along[1], along[0]], side = [-out[1], out[0]]; // out of the front door, and along the wall
const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
const door = { x: mid[0] + side[0] * AT, y: mid[1] + side[1] * AT };

/** A spot by the mess: so far along its front wall from the middle, and so far out from it (less than none is inside). */
export const inMess = (u, v) => ({ x: mid[0] + side[0] * u + out[0] * v, y: mid[1] + side[1] * u + out[1] * v });

export function createMessDoor(scene) {
  const group = new THREE.Group(); group.position.set(door.x, 0, -door.y); group.rotation.y = Math.atan2(side[1], side[0]); group.userData.level = 0;
  const wood = new THREE.MeshStandardMaterial({ color: '#7f9a92', roughness: 0.6 }), steel = new THREE.MeshStandardMaterial({ color: '#cfd4da', metalness: 0.8, roughness: 0.3 });
  const leaves = [1, -1].map(s => { // hinged at the jambs, swinging in
    const hinge = new THREE.Group(); hinge.position.x = -s * WIDE / 2; group.add(hinge);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(WIDE / 2 - 0.01, 2.22, 0.07), wood); panel.position.set(s * WIDE / 4, 1.11, 0); hinge.add(panel);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.14), steel); bar.position.set(s * (WIDE / 2 - 0.12), 1.05, 0); hinge.add(bar);
    const mark = badge(0.2); mark.position.set(s * WIDE / 4, 1.55, 0.04); hinge.add(mark);
    return { hinge, s };
  });
  scene.add(group);
  const bar = () => [-0.6, 0, 0.6].map(u => addSolid(door.x + side[0] * u, door.y + side[1] * u, 0.38));
  let solid = bar(), open = 0;
  const where = p => { const x = p.x - door.x, y = p.y - door.y; return { u: x * side[0] + y * side[1], v: x * out[0] + y * out[1] }; };
  return {
    update(dt, player, allowed) {
      const { u, v } = where(player), inDoorway = Math.abs(u) < 1.3 && Math.abs(v) < 0.7, leaving = Math.abs(u) < 1.6 && v < 0 && v > -2.2;
      const want = allowed || leaving || (open > 0 && inDoorway);
      if (want && solid) { solid.forEach(free => free()); solid = null; } else if (!want && !solid) solid = bar();
      open = THREE.MathUtils.clamp(open + (want ? 1.6 : -1.6) * dt, 0, 1);
      for (const { hinge, s } of leaves) hinge.rotation.y = s * open * 1.7;
    },
    /** Are you standing at the shut door, from outside? */
    at(player) { const { u, v } = where(player); return open < 0.5 && Math.abs(u) < 1.4 && v > 0 && v < 1.6; },
  };
}
