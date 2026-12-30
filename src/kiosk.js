// Every canteen and the mess is run by the system: a serving machine with a screen on each side and a robot
// arm on top, which swings food out while the counter is open and folds away when it is shut.
import * as THREE from 'three';
import { drawMark, drawPlate, badge } from './logo.js';

const solid = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.5, ...extra });
const STEEL = solid('#b9c2cc'), DARK = solid('#1b222c'), ARM = solid('#e8892b', { metalness: 0.3 }), TRAY = solid('#d9d4c8', { metalness: 0.1 }), FOOD = solid('#c96a2b', { metalness: 0 });

export function createKiosk(name) {
  const group = new THREE.Group();
  const add = (geometry, material, x = 0, y = 0, z = 0, parent = group) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (w, h, d, material, x, y, z, parent) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);

  box(0.95, 0.08, 0.95, DARK, 0, 0.04, 0);
  box(0.8, 1.5, 0.8, STEEL, 0, 0.83, 0);
  box(0.92, 0.06, 0.92, DARK, 0, 1.61, 0);

  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  canvas.width = 256; canvas.height = 320;
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.MeshBasicMaterial({ map, toneMapped: false }), lamp = new THREE.MeshBasicMaterial({ toneMapped: false });
  for (let i = 0; i < 4; i++) {
    const side = new THREE.Group(); side.rotation.y = i * Math.PI / 2; group.add(side);
    box(0.62, 0.76, 0.02, DARK, 0, 1.08, 0.405, side);
    add(new THREE.PlaneGeometry(0.56, 0.7), screen, 0, 1.08, 0.417, side);
    box(0.44, 0.1, 0.03, DARK, 0, 0.55, 0.41, side); // the slot the food comes out of
    box(0.5, 0.025, 0.14, STEEL, 0, 0.48, 0.46, side);
  }
  for (let i = 0; i < 4; i++) { // and on the pillar under each screen
    const mark = badge(0.11); mark.rotation.y = i * Math.PI / 2; mark.position.set(Math.sin(mark.rotation.y) * 0.421, 0.3, Math.cos(mark.rotation.y) * 0.421); group.add(mark);
  }
  add(new THREE.SphereGeometry(0.055, 14, 10), lamp, 0.34, 1.7, 0.34);

  const turret = new THREE.Group(); turret.position.y = 1.64; group.add(turret);
  add(new THREE.CylinderGeometry(0.13, 0.16, 0.12, 20), DARK, 0, 0.06, 0, turret);
  const shoulder = new THREE.Group(); shoulder.position.y = 0.12; turret.add(shoulder);
  box(0.09, 0.5, 0.09, ARM, 0, 0.25, 0, shoulder);
  const elbow = new THREE.Group(); elbow.position.y = 0.5; shoulder.add(elbow);
  add(new THREE.SphereGeometry(0.075, 14, 10), DARK, 0, 0, 0, elbow);
  box(0.07, 0.46, 0.07, ARM, 0, 0.23, 0, elbow);
  const hand = new THREE.Group(); hand.position.y = 0.46; elbow.add(hand);
  box(0.34, 0.025, 0.26, TRAY, 0, 0, 0.06, hand);
  const food = add(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), FOOD, 0, 0.012, 0.08, hand);

  let shown = null, t = Math.random() * 6;
  function draw(open, say, note) {
    g.fillStyle = '#06111f'; g.fillRect(0, 0, 256, 320);
    g.strokeStyle = open ? '#53e0ff' : '#ff5548'; g.lineWidth = 6; g.strokeRect(8, 8, 240, 304);
    g.textAlign = 'center';
    const line = (text, y, size, color, weight = 700) => { g.fillStyle = color; g.font = `${weight} ${size}px system-ui`; g.fillText(text, 128, y, 224); };
    line('AUTOMATED', 52, 30, '#53e0ff', 800);
    line(name.toUpperCase(), 92, 24, '#fff');
    drawMark(g, 128, 156, 46); // whose machine it is
    line(open ? say : 'CLOSED', 232, 28, open ? '#ffd23f' : '#ff5548', 800);
    if (!open) line(note, 250, 15, '#8fa3bd', 500);
    drawPlate(g, 34, 252, 188);
    map.needsUpdate = true; lamp.color.set(open ? '#39e079' : '#ff4a3d');
  }
  return {
    group,
    /** `say` is what the screen asks of you while open; `note` what it adds when shut. */
    update(dt, open, say = 'SCAN ID CARD', note = '') {
      const now = `${open} ${say} ${note}`;
      if (now !== shown) { shown = now; draw(open, say, note); }
      food.visible = open;
      if (open) t += dt;
      // reach out over one side, then back up
      turret.rotation.y = open ? Math.sin(t * 0.7) * 1.4 : 0;
      shoulder.rotation.x = open ? 0.25 + Math.sin(t * 1.4) * 0.2 : -0.9;
      elbow.rotation.x = open ? 0.9 + Math.sin(t * 1.4 + 1) * 0.35 : 2.3;
      hand.rotation.x = -(shoulder.rotation.x + elbow.rotation.x); // the tray stays level
    },
  };
}
