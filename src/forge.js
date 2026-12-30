// Building the pulse blaster: the printer lays it down layer by layer, the batteries and the circuit go in, and it wakes.
import * as THREE from 'three';
import { blasterModel } from './weapons.js';
import { sound } from './audio.js';
import { floorAt } from './world.js';

const PRINT = [0.8, 5], FIT = [5.3, 7.2], WAKE = 7.4, END = 9.4; // seconds into the scene
const PLATE = 0.865, LOW = -0.082, HIGH = 0.19, FLOAT = 1.55;    // the printer's plate, the blaster's extent, where it hovers

export function createForge({ scene, TH, story, you, renderer, began, ended }) {
  const $ = id => document.getElementById(id);
  const at = story.lab, base = TH(at.x, -at.y) + floorAt(at.x, at.y, at.h, 0.5);
  const solid = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, ...extra });
  const glow = (color, k = 1.4) => solid(color, { emissive: color, emissiveIntensity: k });
  const add = (parent, geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; };
  const station = new THREE.Group(); station.position.set(at.x, base, -at.y);
  scene.add(station); station.userData.game = false; // it is already at its full height

  // the printer's moving parts, there all the time
  const gantry = new THREE.Group(); station.add(gantry);
  add(gantry, new THREE.BoxGeometry(0.56, 0.03, 0.03), solid('#c9d2de', { metalness: 0.8 }));
  const head = new THREE.Group(); gantry.add(head);
  add(head, new THREE.BoxGeometry(0.09, 0.08, 0.08), solid('#e8892b'));
  const tip = add(head, new THREE.ConeGeometry(0.018, 0.05, 12).rotateX(Math.PI), glow('#ffb347', 2), 0, -0.064, 0);
  const rest = () => { gantry.position.set(0, 1.18, 0); head.position.set(0.08, -0.045, 0); tip.visible = false; };
  rest();

  // the blaster, seen only as far up as it has been printed
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const gun = blasterModel(), hold = new THREE.Group(); hold.add(gun); station.add(hold);
  gun.rotation.y = Math.PI / 2; gun.position.x = -0.09;
  const materials = [];
  gun.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.clippingPlanes = [cut]; materials.push(o.material); } });
  renderer.localClippingEnabled = true;

  // what goes into it
  const parts = [0, 1, 2].map(() => {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(0.022, 0.022, 0.085, 16), solid('#2fbf71', { metalness: 0.4 }));
    add(g, new THREE.CylinderGeometry(0.009, 0.009, 0.014, 12), solid('#c9d2de', { metalness: 0.9 }), 0, 0.048, 0);
    add(g, new THREE.CylinderGeometry(0.0225, 0.0225, 0.014, 16), glow('#53e0ff'));
    return g;
  });
  const board = new THREE.Group(); parts.push(board);
  add(board, new THREE.BoxGeometry(0.11, 0.008, 0.075), solid('#14603a'));
  add(board, new THREE.BoxGeometry(0.032, 0.014, 0.032), solid('#10141b'), 0, 0.008, 0);
  for (let i = 0; i < 6; i++) add(board, new THREE.BoxGeometry(0.004, 0.003, 0.05), glow('#ffd23f', 0.7), -0.045 + i * 0.018, 0.006, 0);
  for (const p of parts) station.add(p);

  const light = new THREE.PointLight('#53e0ff', 0, 4); light.position.set(0, FLOAT, 0); station.add(light);
  const rings = [0, 1].map(() => add(station, new THREE.TorusGeometry(0.3, 0.006, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#53e0ff', transparent: true }), 0, FLOAT, 0));
  const hide = () => { hold.visible = false; light.intensity = 0; for (const o of [...parts, ...rings]) o.visible = false; };
  hide();

  let t = -1, done = null, fitted = 0, tick = 0, woke = false;
  const say = text => { $('caption').textContent = text; $('caption').hidden = !text; };
  const ease = k => { k = THREE.MathUtils.clamp(k, 0, 1); return k * k * (3 - 2 * k); };

  function close() {
    if (t < 0) return;
    t = -1; hide(); rest(); say(''); you.visible = true;
    ended();
    done?.(); done = null;
  }

  return {
    get active() { return t >= 0; },
    start(after) { t = 0; done = after; fitted = 0; tick = 0; woke = false; began(); say('Loading filament…'); },
    skip: close,
    /** Every frame, after the usual camera has been placed. */
    update(dt, camera) {
      if (t < 0) return;
      t += dt;
      you.visible = false;
      // round the printer, closing in, then up with the blaster
      const turn = -0.85 + t * 0.17, rise = ease((t - PRINT[1]) / 0.6), far = 1.25 - ease(t / PRINT[1]) * 0.3 + rise * 0.1;
      const eye = base + 1.45 + rise * 0.3;
      camera.position.set(at.x + Math.sin(turn) * far, eye, -at.y + Math.cos(turn) * far);
      camera.lookAt(at.x, base + 1.02 + rise * (FLOAT - 1.02), -at.y);
      camera.fov = 45; camera.updateProjectionMatrix();

      const k = THREE.MathUtils.clamp((t - PRINT[0]) / (PRINT[1] - PRINT[0]), 0, 1), made = PLATE + (HIGH - LOW) * k;
      hold.visible = t > PRINT[0];
      hold.position.y = PLATE - LOW + rise * (FLOAT - PLATE + LOW);
      cut.constant = rise ? base + 3 : base + made + 0.002;
      if (t < PRINT[1]) {
        if (k > 0) {
          say(`Printing… ${Math.round(k * 100)}%`);
          gantry.position.y = made + 0.129; head.position.set(Math.sin(t * 11) * 0.17, -0.04, Math.sin(t * 27) * 0.03); tip.visible = true;
          if ((tick -= dt) <= 0) { tick = 0.16; sound('printing'); }
        }
      } else {
        gantry.position.y = 1.27; head.position.set(0.2, -0.04, 0); tip.visible = false;
      }

      // one battery after another, then the circuit, each flying in to its place
      const each = (FIT[1] - FIT[0]) / parts.length;
      parts.forEach((p, i) => {
        const f = (t - FIT[0] - i * each) / each, a = i * Math.PI / 2 + 0.6;
        p.visible = f > 0 && f < 1;
        const away = 0.55 * (1 - ease(f));
        p.position.set(Math.cos(a) * away, FLOAT + 0.08 + Math.sin(a) * away * 0.5, Math.sin(a) * away);
        p.rotation.set(f * 3, f * 5, a); p.scale.setScalar(1 - ease((f - 0.75) / 0.25) * 0.9);
      });
      const inside = Math.min(parts.length, Math.floor(Math.max(0, t - FIT[0]) / each));
      if (inside > fitted) { fitted = inside; sound('slot'); }
      if (t > FIT[0] && t < WAKE) say(fitted < 3 ? `Fitting batteries… ${fitted} of 3` : fitted < 4 ? 'Fitting the circuit…' : 'Powering up…');

      const w = (t - WAKE) / (END - WAKE);
      if (w > 0) {
        if (!woke) { woke = true; sound('powerup'); say('PULSE BLASTER READY'); }
        light.intensity = 6 * Math.max(0, 1 - w * 1.2) + 1;
        hold.rotation.y = ease(w * 1.4) * Math.PI * 2;
        rings.forEach((r, i) => { const g = THREE.MathUtils.clamp(w * 2 - i * 0.35, 0, 1); r.visible = g > 0 && g < 1; r.scale.setScalar(0.3 + g * 2); r.material.opacity = 1 - g; });
      }
      for (const m of materials) if (m.emissive && m.emissive.getHex()) m.emissiveIntensity = w > 0 ? 1.4 + Math.sin(t * 14) * 0.6 : 0.3;
      if (t > END) close();
    },
  };
}
