// Lunch in Bakul Mess, played out: through the door, down to a table, the plate eaten, and out again.
import * as THREE from 'three';
import { reach } from './handheld.js';
import { inMess } from './messdoor.js';
import { sound } from './audio.js';

// places in the hall, as (along the front wall, out from it): the tables are those of vendor/iiith3d/yards.js
const PATH = [[3.4, 1.4], [3.4, -0.8], [2.3, -3.2], [1.37, -3.2]];
const SPEED = 1.9, EAT = 5.5, WAIT = 0.8, FLOOR = 0.07, HIP = 0.42, BENCH = 0.51, TABLE = 0.81;
const points = PATH.map(([u, v]) => inMess(u, v));
const legs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
const WALK = legs.reduce((a, b) => a + b) / SPEED, TOTAL = WAIT + WALK + EAT + WALK + 1.4;

export function createMeal({ scene, character, player, camera, view, TH }) {
  const body = character.object;
  const bones = ['torso', 'leg-left', 'leg-right', 'head', 'arm-left', 'arm-right'].map(n => body.getObjectByName(n));
  const clean = bones.map(b => b.quaternion.clone());
  // the outline that shows you through walls would show your legs through the table
  const ghosts = []; body.traverse(o => o.material?.depthFunc === THREE.GreaterDepth && ghosts.push(o));
  const plate = new THREE.Group(), food = new THREE.Group();
  const mesh = (geometry, color, x, y, z, parent) => { const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.55 })); m.position.set(x, y, z); parent.add(m); return m; };
  mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.02, 24), '#b9c2cc', 0, 0.01, 0, plate);
  [[-0.07, -0.05, '#f0ead8'], [0.07, -0.05, '#d9a032'], [0, 0.08, '#a8442a']].forEach(([x, z, color]) => mesh(new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), color, x, 0.02, z, food));
  plate.add(food);
  const morsel = mesh(new THREE.SphereGeometry(0.028, 10, 8), '#d9a032', 0, 0, 0, scene);
  const at = inMess(0.85, -3.2);
  plate.position.set(at.x, TABLE - FLOOR, -at.y); plate.userData.level = 0; scene.add(plate);
  morsel.userData.level = 0;
  plate.visible = morsel.visible = false;

  let t = 0, done = null, bite = 0;
  const hand = new THREE.Vector3(), mouth = new THREE.Vector3();
  // how far along the path, in metres, facing the way you go
  function along(far, back) {
    let i = 0;
    while (i < legs.length - 1 && far > legs[i]) far -= legs[i++];
    const a = points[i], b = points[i + 1], k = Math.min(1, far / legs[i]);
    player.x = a.x + (b.x - a.x) * k; player.y = a.y + (b.y - a.y) * k;
    player.facing = back ? Math.atan2(a.x - b.x, -(a.y - b.y)) : Math.atan2(b.x - a.x, -(b.y - a.y));
  }
  const whole = legs.reduce((a, b) => a + b);
  function end() {
    if (!done) return;
    const then = done; done = null;
    plate.visible = morsel.visible = false;
    for (const g of ghosts) g.visible = true;
    bones.forEach((b, i) => b.quaternion.copy(clean[i]));
    // clear of the door, walking away from it, with the camera outside looking back so that you see it shut
    const here = inMess(3.4, 2.2), on = inMess(3.4, 4);
    Object.assign(player, here, { h: 0, shown: 0, facing: Math.atan2(on.x - here.x, -(on.y - here.y)) });
    view.yaw = Math.atan2(here.x - on.x, here.y - on.y);
    then();
  }
  return {
    door: inMess(3.4, 0),
    get running() { return !!done; },
    start(then) { t = 0; bite = 0; done = then; plate.visible = true; for (const g of ghosts) g.visible = false; food.scale.setScalar(1); bones.forEach((b, i) => clean[i].copy(b.quaternion)); },
    skip: end,
    update(dt) {
      if (!done) return;
      t += dt;
      bones.forEach((b, i) => b.quaternion.copy(clean[i]));
      const sat = t - WAIT - WALK, out = sat - EAT, eating = sat > 0 && out < 0;
      player.h = player.shown = FLOOR; player.vx = player.vy = player.speed = player.wx = player.wy = 0;
      if (eating) { const seat = points.at(-1), table = inMess(0.4, -3.2); player.x = seat.x; player.y = seat.y; player.facing = Math.atan2(table.x - seat.x, -(table.y - seat.y)); }
      else if (out >= 0) along(Math.max(0, whole - out * SPEED), true);
      else along(Math.max(0, (t - WAIT) * SPEED));
      const walking = !eating && ((t > WAIT && sat < 0) || (out >= 0 && out < WALK));
      body.position.set(player.x, eating ? BENCH - FLOOR - HIP : 0.01, -player.y); body.rotation.set(0, player.facing, 0);
      character.pose(eating ? 'static' : walking ? 'walk' : 'idle', { speed: SPEED / 3.4 });
      character.update(dt);
      bones.forEach((b, i) => clean[i].copy(b.quaternion));
      morsel.visible = false;
      if (eating) { // sat down: your legs under the table, and your right hand to the plate and to your mouth
        const [torso, left, right, head] = bones, beat = (sat * 0.85) % 1, up = Math.sin(Math.min(1, beat * 1.4) * Math.PI);
        torso.rotation.set(0.08 + (1 - up) * 0.08, 0, 0); left.rotation.set(-Math.PI / 2, 0, 0); right.rotation.set(-Math.PI / 2, 0, 0); head.rotation.set(up * 0.12, 0, 0);
        body.updateMatrixWorld(true);
        mouth.set(-0.06, HIP + 0.62, 0.26); body.localToWorld(mouth);
        hand.set(plate.position.x, plate.position.y + 0.1, plate.position.z).lerp(mouth, up);
        reach(character, 'right', hand, 1);
        morsel.position.copy(hand); morsel.visible = beat < 0.45;
        food.scale.setScalar(Math.max(0.05, 1 - sat / EAT));
        if (Math.floor(sat * 0.85) > bite) { bite = Math.floor(sat * 0.85); sound('step'); }
      } else if (sat >= EAT) food.scale.setScalar(0.05);
      if (t >= TOTAL) end();
    },
    /** The camera for it: from outside as you go in and come out, from across the table while you eat. */
    film() {
      if (!done) return;
      const eating = t > WAIT + WALK - 0.8 && t < WAIT + WALK + EAT + 0.6;
      const from = inMess(eating ? -0.5 : 5.6, eating ? -1.9 : 4.4), to = inMess(eating ? 1.1 : 3.4, eating ? -3.2 : 0);
      camera.position.set(from.x, TH(from.x, -from.y) + (eating ? 1.75 : 2.3), -from.y);
      camera.lookAt(to.x, TH(to.x, -to.y) + (eating ? 0.85 : 1.1), -to.y);
    },
  };
}
