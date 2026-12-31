// The fake signal transmitter at Vindhya Canteen: its mast goes up in a short scene, and from then on it pulses where you left it.
import * as THREE from 'three';
import { itemModel } from './items.js';
import { sound } from './audio.js';
import { floorAt } from './world.js';

const END = 5.5; // seconds the scene lasts

export function createJammer({ scene, TH, story, you, began, ended }) {
  const at = story.jammerSpot, base = TH(at.x, -at.y) + floorAt(at.x, at.y, at.h, 0.8);
  const station = new THREE.Group(); station.position.set(at.x, base, -at.y);
  scene.add(station); station.userData.game = false; // it is already at its full height
  const unit = itemModel('jammer'); station.add(unit);
  const mast = unit.getObjectByName('mast');
  const rings = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 96).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#53e0ff', transparent: true, depthWrite: false }));
    m.position.y = 1.5; station.add(m); return m;
  });
  let t = -1, done = null, clock = 0, pulses = 0;

  function close() {
    if (t < 0) return;
    t = -1; you.visible = true; document.getElementById('caption').hidden = true;
    ended(); done?.(); done = null;
  }
  const say = text => { const el = document.getElementById('caption'); el.textContent = text; el.hidden = false; };

  return {
    get active() { return t >= 0; },
    start(after) { t = 0; done = after; pulses = 0; began(); say('Raising the antenna…'); sound('slot'); },
    skip: close,
    /** Every frame, after the usual camera has been placed. */
    update(dt, camera) {
      clock += dt;
      station.visible = !!story.jamming;
      if (!station.visible) return;
      const playing = t >= 0;
      if (playing) t += dt;
      mast.scale.y = playing ? Math.max(0.05, Math.min(1, t / 1.8)) : 1;
      // wide rings while it starts up, small ones ever after
      const on = !playing || t > 2, reach = playing ? 30 : 2.2;
      rings.forEach((r, i) => {
        const k = ((playing ? t - 2 - i * 0.5 : clock * 0.45 + i / 3) % (playing ? 1.6 : 1) + 1.6) % (playing ? 1.6 : 1) / (playing ? 1.6 : 1);
        r.visible = on && (!playing || t - 2 - i * 0.5 > 0);
        r.scale.setScalar(0.2 + k * reach); r.material.opacity = 1 - k;
      });
      if (!playing) return;
      you.visible = false;
      if (t > 2 && pulses < 1 + Math.floor((t - 2) / 0.8) && pulses < 4) { pulses++; sound('jam'); say('Sending a false all-clear'); }
      const turn = 0.6 + t * 0.22, far = 3 + Math.max(0, t - 2) * 1.6;
      camera.position.set(at.x + Math.sin(turn) * far, base + 1.6 + Math.max(0, t - 2) * 1.1, -at.y + Math.cos(turn) * far);
      camera.lookAt(at.x, base + 1.1, -at.y);
      camera.fov = 55; camera.updateProjectionMatrix();
      if (t > END) close();
    },
  };
}
