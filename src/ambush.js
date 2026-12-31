// The canteen is clear and you have eaten, and then they are back: more bots run in and open fire, and watching them
// you work out what to do about it.
import * as THREE from 'three';
import { makeActor } from './character.js';
import { barred } from './nav.js';
import { sound } from './audio.js';
import { floorAt } from './world.js';

const RUN = 2.6, END = 12.5; // seconds spent running in, and for the whole scene
const LINES = [[0, 'More of them? The canteen was clear!'], [3.4, 'Every one I break is replaced.'],
  [6.2, 'What if the system thought they were all still standing?'], [9.2, 'A fake signal transmitter. The Electronics Lab has the parts!']];

export function createAmbush({ scene, TH, player, you, began, ended }) {
  const flash = new THREE.MeshBasicMaterial({ color: '#ff5a2a' }), round = new THREE.SphereGeometry(0.11, 8, 6);
  let t = -1, done = null, crew = [], bolts = [], from = 0, line = -1, shot = 0, ground = 0, side = 0;

  function close() {
    if (t < 0) return;
    t = -1; document.getElementById('caption').hidden = true;
    for (const b of crew) scene.remove(b.actor.object);
    for (const b of bolts) scene.remove(b.m);
    crew = []; bolts = []; ended(); done?.(); done = null;
  }
  /** How far the ground is open from you, that way. */
  const open = a => { let d = 1; while (d < 22 && !barred(player.x + Math.sin(a) * (d + 1), player.y + Math.cos(a) * (d + 1), 0.4, 0)) d++; return d; };

  /** A side to look at you from in close up, with nothing in the way. */
  const clear = () => [from + 0.6, from - 0.6, from + 1.2, from - 1.2, from, from + 2, from - 2].find(a => open(a) > 4) ?? from;

  return {
    get active() { return t >= 0; },
    start(after) {
      t = 0; done = after; line = -1; shot = RUN;
      // they come from wherever there is the most room to see them coming
      from = [...Array(16).keys()].map(i => i * Math.PI / 8).reduce((best, a) => open(a) > open(best) ? a : best, 0);
      const far = open(from);
      side = clear();
      ground = TH(player.x, -player.y) + floorAt(player.x, player.y, player.h || 0, 0.8);
      crew = [-2, -1, 0, 1, 2].map(n => {
        const actor = makeActor('robot', 1.75, n % 2 ? '#3d7bff' : '#ffc533');
        if (n % 2) actor.hold('rail');
        scene.add(actor.object);
        const side = { x: Math.cos(from) * n * 1.4, y: -Math.sin(from) * n * 1.4 };
        const spot = d => ({ x: player.x + Math.sin(from) * d + side.x, y: player.y + Math.cos(from) * d + side.y });
        return { actor, gun: !!(n % 2), a: spot(far + Math.abs(n)), b: spot(Math.min(far, 8) + Math.abs(n) * 0.6) };
      });
      began(); sound('alert');
    },
    skip: close,
    /** Every frame, after the usual camera has been placed. */
    update(dt, camera) {
      if (t < 0) return;
      t += dt;
      const k = Math.min(1, t / RUN);
      for (const b of crew) {
        const x = b.a.x + (b.b.x - b.a.x) * k, y = b.a.y + (b.b.y - b.a.y) * k;
        b.actor.object.position.set(x, 0.08, -y); b.actor.object.userData.level = player.h || 0;
        b.actor.object.rotation.y = Math.atan2(player.x - x, -(player.y - y));
        b.actor.pose(k < 1 ? 'sprint' : 'idle', { armPose: k < 1 ? null : b.gun ? 'holding-right-shoot' : 'holding-right' });
        b.actor.update(dt, dt);
      }
      if (t > shot && t < END - 1) { // the gunners fire, past you more than at you
        shot = t + 0.22;
        const guns = crew.filter(b => b.gun), b = guns[Math.floor(Math.random() * guns.length)];
        const m = new THREE.Mesh(round, flash); scene.add(m); m.userData.game = false;
        const a = new THREE.Vector3(b.b.x, ground + 1.2, -b.b.y), miss = (Math.random() - 0.5) * 3;
        const to = new THREE.Vector3(player.x + Math.cos(from) * miss, ground + 0.4 + Math.random(), -(player.y - Math.sin(from) * miss));
        bolts.push({ m, a, to, s: 0 }); sound('enemyShoot');
      }
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        if ((b.s += dt * 2.6) >= 1) { scene.remove(b.m); bolts.splice(i, 1); } else b.m.position.lerpVectors(b.a, b.to, b.s);
      }
      const at = LINES.findLastIndex(([when]) => t >= when);
      if (at !== line) { line = at; const el = document.getElementById('caption'); el.textContent = LINES[at][1]; el.hidden = false; }
      // over your shoulder at them, and then round to you as the idea comes
      const thinking = Math.min(1, Math.max(0, (t - 5.6) / 1.4)), ease = thinking * thinking * (3 - 2 * thinking);
      const bearing = from + Math.PI + 0.35 + ease * (side - 0.35 - Math.PI), far = 6 - ease * 2.8;
      camera.position.set(player.x + Math.sin(bearing) * far, ground + 3.4 - ease * 1.2, -(player.y + Math.cos(bearing) * far));
      const look = (1 - ease) * 6;
      camera.lookAt(player.x + Math.sin(from) * look, ground + 1.3, -(player.y + Math.cos(from) * look));
      camera.fov = 55; camera.updateProjectionMatrix();
      you.rotation.y = Math.atan2(Math.sin(from), -Math.cos(from));
      if (t > END) close();
    },
  };
}
