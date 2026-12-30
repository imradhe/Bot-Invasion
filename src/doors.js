// Every door inside the buildings you can enter. F opens and closes them; bots push them open as they pass.
// The building code (vendor/iiith3d/buildings.js) lists the leaves in world.doorList instead of drawing them.
import * as THREE from 'three';
import { H as terrain } from '../vendor/iiith3d/terrain.js';

const SPEED = 3.2; // radians a second

export function createDoors(scene, campus) {
  const world = campus.world, doors = new Map(), sets = new Map();
  for (const leaf of world.doorList || []) {
    const door = doors.get(leaf.id) || doors.set(leaf.id, { leaves: [], shut: true, open: 0, byBot: 0, y: leaf.y }).get(leaf.id);
    const lift = terrain(leaf.x, leaf.z);
    const set = sets.get(leaf.im) || sets.set(leaf.im, []).get(leaf.im);
    door.leaves.push({ ...leaf, lift, set, index: set.length }); set.push(leaf);
  }
  const geometry = new THREE.BoxGeometry(1, 2.06, 0.045).translate(0.5, 1.05, 0); // hinged at x = 0
  const handle = new THREE.BoxGeometry(0.09, 0.035, 0.13);
  const wood = new THREE.MeshStandardMaterial({ roughness: 0.55 }), steel = new THREE.MeshStandardMaterial({ color: '#cfd4da', metalness: 0.8, roughness: 0.3 });
  for (const [im, list] of sets) {
    const material = im.wrap(wood.clone(), 'door');
    list.mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.knobs = new THREE.InstancedMesh(handle, im.wrap(steel.clone(), 'knob'), list.length);
    for (const m of [list.mesh, list.knobs]) { m.frustumCulled = false; m.receiveShadow = true; scene.add(m); m.userData.game = false; } // already at their full height
  }
  const M = new THREE.Matrix4(), K = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  function pose(door) {
    const t = door.open * door.open * (3 - 2 * door.open);
    for (const leaf of door.leaves) {
      const a = leaf.shut + (leaf.open - leaf.shut) * t;
      M.compose(P.set(leaf.x, leaf.y + leaf.lift + 0.02, leaf.z), Q.setFromAxisAngle(UP, a), S.set(leaf.w - 0.02, 1, 1));
      leaf.set.mesh.setMatrixAt(leaf.index, M);
      K.compose(P.set(leaf.x + Math.cos(a) * (leaf.w - 0.14), leaf.y + leaf.lift + 1.03, leaf.z - Math.sin(a) * (leaf.w - 0.14)), Q, S.set(1, 1, 1));
      leaf.set.knobs.setMatrixAt(leaf.index, K);
      leaf.set.mesh.instanceMatrix.needsUpdate = leaf.set.knobs.instanceMatrix.needsUpdate = true;
    }
  }
  const all = [...doors.values()];
  for (const door of all) {
    door.x = 0; door.z = 0;
    for (const leaf of door.leaves) {
      const ex = leaf.x + Math.cos(leaf.shut) * leaf.w, ez = leaf.z - Math.sin(leaf.shut) * leaf.w;
      // the closed leaf, to walk into and to hide behind
      world.put(world.h, Math.min(leaf.x, ex), Math.min(leaf.z, ez), Math.max(leaf.x, ex), Math.max(leaf.z, ez), { a: leaf.x, b: leaf.z, c: ex, d: ez, y0: leaf.y, y1: leaf.y + 2.1, t: 0, door });
      door.x += (leaf.x + ex) / 2 / door.leaves.length; door.z += (leaf.z + ez) / 2 / door.leaves.length;
      leaf.set.mesh.setColorAt(leaf.index, C.set(leaf.dbl ? '#c7ccd4' : '#a9794e'));
    }
    pose(door);
  }
  // to find the doors by a spot without looking through them all
  const cells = new Map(), key = (i, j) => i * 100003 + j;
  for (const door of all) { const k = key(Math.floor(door.x / 6), Math.floor(door.z / 6)); (cells.get(k) || cells.set(k, []).get(k)).push(door); }
  function around(x, y, h, reach) {
    const found = [], z = -y, i = Math.floor(x / 6), j = Math.floor(z / 6);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const d of cells.get(key(a, b)) || [])
      if (Math.abs(d.y - h) < 1.2 && Math.hypot(d.x - x, d.z - z) < reach) found.push(d);
    return found.sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z));
  }
  const moving = new Set();
  const set = (door, shut) => { door.shut = shut; moving.add(door); };
  const inTheWay = (door, x, y) => Math.hypot(door.x - x, door.z + y) < 0.65;
  let since = 0;
  return {
    count: all.length,
    near: player => around(player.x, player.y, player.h, 1.6)[0] || null,
    prompt(player) { const d = this.near(player); return d ? `Press F to ${d.shut ? 'open' : 'close'} the door` : ''; },
    /** Open or close the door beside you. False if there is none. */
    use(player) {
      const door = this.near(player);
      if (!door) return false;
      if (!door.shut && inTheWay(door, player.x, player.y)) return true; // not on top of yourself
      door.byBot = 0; set(door, !door.shut);
      return true;
    },
    update(dt, bots) {
      if ((since += dt) > 0.15) {
        since = 0;
        const held = new Set();
        for (const b of bots) if (b.state !== 'dead' && b.actor.object.visible) for (const d of around(b.x, b.y, b.h, 1.7)) { held.add(d); if (d.shut) { d.byBot = 1; set(d, false); } }
        for (const d of all) if (d.byBot && !held.has(d)) { d.byBot = 0; set(d, true); }
      }
      for (const door of moving) {
        door.open = THREE.MathUtils.clamp(door.open + (door.shut ? -1 : 1) * SPEED * dt / 1.45, 0, 1);
        pose(door);
        if (door.open === (door.shut ? 0 : 1)) moving.delete(door);
      }
    },
  };
}
