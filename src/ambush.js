// The replacements are seen coming, and you run for it: back to the 3D printing lab, where the Electronics Lab next
// door gives you the idea of a transmitter that sends the system a false all-clear.
import * as THREE from 'three';
import { makeActor } from './character.js';
import { sound } from './audio.js';
import { floorAt } from './world.js';

const SEEN = 3.6, RUN = 7.6, END = 14.5; // seconds: the bots arrive, you run, you work it out
const FROM = { x: 8.9, y: 44.9 }, TO = { x: 41.8, y: 14.2 }; // a clear stretch of Research Street
const LINES = [[0, 'Replacements! Every one I break comes back.'], [SEEN, 'Back to the 3D printing lab!'],
  [RUN, 'Wait… the Electronics Lab, right next door. A transmitter!'], [11, 'If it sends a false all-clear, they will think every bot is still standing.']];

export function createAmbush({ scene, TH, player, character, spots, began, ended }) {
  let t = -1, done = null, crew = [], line = -1, start = null;

  function close() {
    if (t < 0) return;
    t = -1; document.getElementById('caption').hidden = true;
    for (const b of crew) scene.remove(b.actor.object);
    crew = [];
    const { bench } = spots(); // that is where you have run to
    put(bench.x + 1.2, bench.y, bench.h); character.pose('idle'); character.object.visible = true;
    ended(); done?.(); done = null;
  }
  function put(x, y, h) {
    Object.assign(player, { x, y, h, shown: h, top: undefined, air: false, lift: 0, vx: 0, vy: 0 });
    character.object.position.set(x, 0.08, -y); character.object.userData.level = h;
  }
  const ground = (x, y, h) => TH(x, -y) + floorAt(x, y, h, 0.8);

  return {
    get active() { return t >= 0; },
    start(after) {
      t = 0; done = after; line = -1; start = { x: player.x, y: player.y, h: player.h || 0 };
      // shown on Research Street, where there is room to see them: rolling down it towards the canteen
      crew = [0, 1, 2, 3, 4].map(n => {
        const actor = makeActor('robot', 1.75, n % 2 ? '#3d7bff' : '#ffc533');
        actor.wheels(1, 0); scene.add(actor.object); actor.object.userData.level = 0;
        const along = d => ({ x: FROM.x + (TO.x - FROM.x) * d + (n % 2 ? 1.3 : -1.3), y: FROM.y + (TO.y - FROM.y) * d + (n % 2 ? 1.3 : -1.3) });
        return { actor, a: along(0.55 + n * 0.09), b: along(0.05 + n * 0.09) };
      });
      began(); sound('alert');
    },
    skip: close,
    /** Every frame, after the usual camera has been placed. */
    update(dt, camera) {
      if (t < 0) return;
      const was = t;
      t += dt;
      const { bench, hall } = spots();
      if (t < SEEN) { // the street, and what is coming down it
        const k = Math.min(1, t / SEEN);
        character.object.visible = false;
        for (const b of crew) {
          const x = b.a.x + (b.b.x - b.a.x) * k, y = b.a.y + (b.b.y - b.a.y) * k;
          b.actor.object.position.set(x, 0.08, -y); b.actor.object.rotation.y = Math.atan2(TO.x - FROM.x, -(TO.y - FROM.y)) + Math.PI;
          b.actor.wheels(8, dt); b.actor.pose('idle', {}); b.actor.update(dt, dt);
        }
        const eye = { x: TO.x - 2, y: TO.y + 2 };
        camera.position.set(eye.x, ground(eye.x, eye.y, 0) + 2.6, -eye.y); camera.lookAt(FROM.x, ground(FROM.x, FROM.y, 0) + 1, -FROM.y);
      } else if (t < RUN) { // through the hall of the printers to the lab next door
        for (const b of crew) b.actor.object.visible = false;
        character.object.visible = true;
        const k = Math.min(1, (t - SEEN) / (RUN - SEEN - 0.3));
        // only as far as stays in view of the camera: the wall between the two labs is left to the cut
        const x = hall.x + (bench.x + 1.2 - hall.x) * k * 0.22, y = hall.y + (bench.y - hall.y) * k * 0.22; // short of the pillar
        put(x, y, bench.h);
        character.object.rotation.y = Math.atan2(bench.x + 1.2 - hall.x, -(bench.y - hall.y));
        character.pose(k < 1 ? 'sprint' : 'idle', { speed: 1 });
        if (Math.floor(t * 3.4) !== Math.floor(was * 3.4) && k < 1) sound('step');
        const h = ground(x, y, bench.h);
        camera.position.set(hall.x + 2.6, h + 2.5, -(hall.y + 2.2)); camera.lookAt(x, h + 1, -y);
      } else { // the bench, and what is on it
        const k = Math.min(1, (t - RUN) / 2.5), ease = k * k * (3 - 2 * k), h = ground(bench.x, bench.y, bench.h);
        put(bench.x + 1.2, bench.y, bench.h); character.pose('idle'); character.object.rotation.y = -Math.PI / 2;
        if (was < RUN) sound('found');
        camera.position.set(bench.x + 0.3 + (1 - ease) * 1.4, h + 2.1 - ease * 0.3, -(bench.y - 1.9 + ease * 0.4));
        camera.lookAt(bench.x + 0.2, h + 0.95, -bench.y);
      }
      character.update(dt);
      camera.fov = 55; camera.updateProjectionMatrix();
      const at = LINES.findLastIndex(([when]) => t >= when);
      if (at !== line) { line = at; const el = document.getElementById('caption'); el.textContent = LINES[at][1]; el.hidden = false; }
      if (t > END) close();
    },
  };
}
