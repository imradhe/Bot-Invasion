// The things you pick up, each modelled once. The same model lies in the world, sits in your hand and is shown off the
// first time you get one. All stand facing +z; the bat lies along +x, a metre long from the knob to the toe.
import * as THREE from 'three';
import { blasterModel } from './weapons.js';

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });
const metal = (color, roughness = 0.35) => mat(color, { metalness: 0.8, roughness });
const glow = color => mat(color, { emissive: color, emissiveIntensity: 0.5 });
const part = (group, geometry, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = true; group.add(m); return m;
};
/** A flat face painted on a canvas. */
function painted(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return mat('#fff', { map, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.25, roughness: 0.6 });
}
function rounded(w, h, depth, r, bevel = 0.004) {
  const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
  s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -depth / 2);
}

/** A student's card on its clip. */
function card() {
  const g = new THREE.Group();
  part(g, rounded(0.34, 0.22, 0.01, 0.018), mat('#e8edf5'));
  const face = painted(512, 320, x => {
    x.fillStyle = '#f7f9fc'; x.fillRect(0, 0, 512, 320);
    x.fillStyle = '#12408f'; x.fillRect(0, 0, 512, 78);
    x.fillStyle = '#fff'; x.font = '800 42px system-ui'; x.fillText('IIIT HYDERABAD', 24, 54);
    x.fillStyle = '#c9d6ea'; x.fillRect(24, 100, 140, 170);
    x.fillStyle = '#5b6f93'; x.beginPath(); x.arc(94, 160, 38, 0, 7); x.fill(); x.beginPath(); x.arc(94, 272, 62, Math.PI, 0); x.fill();
    x.fillStyle = '#1d2533'; x.font = '800 36px system-ui'; x.fillText('STUDENT', 188, 134);
    x.fillStyle = '#9aa6b8'; for (const [y, w] of [[158, 280], [188, 220]]) x.fillRect(188, y, w, 14);
    x.fillStyle = '#111'; for (let i = 0, at = 188; at < 478; i++) { const w = 3 + (i * 7) % 9; x.fillRect(at, 222, w, 50); at += w + 4; }
    x.fillStyle = '#f2a81d'; x.fillRect(0, 296, 512, 24);
  });
  part(g, new THREE.PlaneGeometry(0.322, 0.202), face, 0, 0, 0.0095);
  part(g, new THREE.PlaneGeometry(0.322, 0.202), face, 0, 0, -0.0095).rotation.y = Math.PI;
  part(g, new THREE.BoxGeometry(0.06, 0.035, 0.022), metal('#aab2bd'), 0, 0.125, 0);
  part(g, new THREE.TorusGeometry(0.028, 0.007, 8, 24), metal('#d5dbe2'), 0, 0.16, 0);
  return g;
}

/** What is left of a bot's shell: a cog, a torn yellow plate and a bolt. */
function scrap() {
  const g = new THREE.Group();
  const cog = new THREE.Shape(), teeth = 10;
  for (let i = 0; i <= teeth * 4; i++) {
    const a = i / (teeth * 4) * Math.PI * 2, r = i % 4 < 2 ? 0.13 : 0.1;
    cog[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  cog.holes.push(new THREE.Path().absarc(0, 0, 0.04, 0, Math.PI * 2, true));
  const steel = metal('#b9c2cc', 0.4);
  part(g, new THREE.ExtrudeGeometry(cog, { depth: 0.035, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1 }), steel, -0.04, 0.02, 0);
  const torn = new THREE.Shape([[-0.11, -0.07], [0.08, -0.09], [0.12, 0.01], [0.04, 0.03], [0.07, 0.1], [-0.09, 0.07]].map(p => new THREE.Vector2(...p)));
  const plate = part(g, new THREE.ExtrudeGeometry(torn, { depth: 0.015, bevelEnabled: false }), metal('#d9a520', 0.55), 0.08, -0.06, 0.05);
  plate.rotation.set(0.25, -0.35, 0.3);
  const bolt = new THREE.Group(); bolt.position.set(0.12, 0.11, 0.04); bolt.rotation.z = -0.8; g.add(bolt);
  part(bolt, new THREE.CylinderGeometry(0.04, 0.04, 0.035, 6), steel);
  part(bolt, new THREE.CylinderGeometry(0.018, 0.018, 0.11, 12), metal('#8d97a3'), 0, -0.07, 0);
  return g;
}

/** A power cell, still charged. */
function battery() {
  const g = new THREE.Group();
  part(g, new THREE.CylinderGeometry(0.09, 0.09, 0.26, 28), mat('#1c232e', { metalness: 0.3 }));
  for (const y of [-0.14, 0.14]) part(g, new THREE.CylinderGeometry(0.096, 0.096, 0.028, 28), metal('#c7ced8'), 0, y, 0);
  part(g, new THREE.CylinderGeometry(0.035, 0.035, 0.035, 20), metal('#e3b65b'), 0, 0.17, 0);
  const label = painted(512, 200, x => {
    x.fillStyle = '#1c232e'; x.fillRect(0, 0, 512, 200);
    for (let k = 0; k < 2; k++) { // the same on both sides
      const at = k * 256;
      x.strokeStyle = '#57e06b'; x.lineWidth = 8; x.strokeRect(at + 58, 34, 130, 132);
      x.fillStyle = '#57e06b'; for (let i = 0; i < 3; i++) x.fillRect(at + 74, 122 - i * 36, 98, 26);
      x.fillStyle = '#ffd23f'; x.beginPath(); [[214, 30], [196, 108], [216, 108], [204, 170], [244, 80], [222, 80], [238, 30]].forEach(([px, py], i) => x[i ? 'lineTo' : 'moveTo'](at + px, py)); x.fill();
    }
  });
  part(g, new THREE.CylinderGeometry(0.0915, 0.0915, 0.19, 28, 1, true), label);
  return g;
}

/** A board from a bot's head: traces, a processor and gold fingers. */
function circuit() {
  const g = new THREE.Group();
  part(g, rounded(0.3, 0.24, 0.016, 0.014), mat('#0f6b4a'));
  const traces = painted(500, 400, x => {
    x.fillStyle = '#0f6b4a'; x.fillRect(0, 0, 500, 400);
    x.strokeStyle = '#57e0b0'; x.fillStyle = '#e3b65b'; x.lineWidth = 5;
    for (let i = 0; i < 9; i++) {
      const y = 40 + i * 40, mid = 90 + (i % 3) * 30, end = 200 + (i - 4) * 14;
      for (const side of [1, -1]) {
        const at = v => side > 0 ? v : 500 - v;
        x.beginPath(); x.moveTo(at(26), y); x.lineTo(at(mid), y); x.lineTo(at(mid + 40), end); x.lineTo(at(180), end); x.stroke();
        x.beginPath(); x.arc(at(26), y, 9, 0, 7); x.fill();
      }
    }
  });
  part(g, new THREE.PlaneGeometry(0.284, 0.224), traces, 0, 0, 0.0125);
  part(g, new THREE.BoxGeometry(0.1, 0.1, 0.022), mat('#14181f', { metalness: 0.4 }), 0, 0.005, 0.022);
  part(g, new THREE.BoxGeometry(0.052, 0.052, 0.006), glow('#4cc9ff'), 0, 0.005, 0.035);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    part(g, new THREE.BoxGeometry(0.012, 0.022, 0.006), metal('#e3b65b'), -0.036 + i * 0.018, 0.005 + s * 0.059, 0.016);
    part(g, new THREE.BoxGeometry(0.022, 0.012, 0.006), metal('#e3b65b'), s * 0.059, -0.031 + i * 0.018, 0.016);
  }
  for (const [x, y] of [[-0.1, 0.07], [0.1, -0.06]]) part(g, new THREE.CylinderGeometry(0.022, 0.022, 0.045, 16).rotateX(Math.PI / 2), metal('#3b6ea8', 0.3), x, y, 0.035);
  for (let i = 0; i < 9; i++) part(g, new THREE.BoxGeometry(0.018, 0.035, 0.012), metal('#e3b65b'), -0.096 + i * 0.024, -0.135, 0);
  return g;
}

/** A willow cricket bat with a rubber grip. */
function bat() {
  const g = new THREE.Group(), willow = mat('#e2bd80', { roughness: 0.6 });
  const s = new THREE.Shape();
  s.moveTo(0.36, -0.018); s.quadraticCurveTo(0.39, -0.055, 0.45, -0.056); s.lineTo(0.955, -0.056);
  s.quadraticCurveTo(1, -0.054, 1, 0); s.quadraticCurveTo(1, 0.054, 0.955, 0.056); s.lineTo(0.45, 0.056);
  s.quadraticCurveTo(0.39, 0.055, 0.36, 0.018);
  part(g, new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3 }), willow, 0, 0, -0.011);
  // the spine down the back
  const ridge = new THREE.Shape([new THREE.Vector2(-0.04, 0), new THREE.Vector2(0.04, 0), new THREE.Vector2(0, 0.032)]);
  const down = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)); // along the blade, standing off its back
  part(g, new THREE.ExtrudeGeometry(ridge, { depth: 0.5, bevelEnabled: false }).applyMatrix4(down), willow, 0.93, 0, -0.018);
  const rod = (r, length, x, material) => part(g, new THREE.CylinderGeometry(r, r, length, 16).rotateZ(Math.PI / 2), material, x, 0, 0);
  rod(0.018, 0.1, 0.34, willow);
  rod(0.022, 0.3, 0.165, mat('#c0261c', { roughness: 0.8 }));
  for (let i = 0; i < 9; i++) part(g, new THREE.TorusGeometry(0.022, 0.0028, 6, 18).rotateY(Math.PI / 2), mat('#1f1f1f'), 0.035 + i * 0.033, 0, 0).rotation.y = 0.18;
  rod(0.028, 0.022, 0.008, mat('#1f1f1f'));
  const sticker = painted(512, 128, x => {
    x.fillStyle = '#c0261c'; x.beginPath(); x.moveTo(0, 20); x.lineTo(470, 20); x.lineTo(512, 64); x.lineTo(470, 108); x.lineTo(0, 108); x.fill();
    x.fillStyle = '#ffd23f'; x.fillRect(0, 96, 456, 12);
    x.fillStyle = '#fff'; x.font = 'italic 900 64px system-ui'; x.fillText('BAKUL XI', 30, 86);
  });
  part(g, new THREE.PlaneGeometry(0.27, 0.068), sticker, 0.66, 0, 0.0205);
  return g;
}

/** A torn scrap of ruled paper with something scrawled on it. */
function chit() {
  const g = new THREE.Group();
  const face = painted(256, 180, x => {
    x.fillStyle = '#f4ecd2'; x.fillRect(0, 0, 256, 180);
    x.strokeStyle = '#9db4d6'; x.lineWidth = 2;
    for (let y = 36; y < 180; y += 30) { x.beginPath(); x.moveTo(0, y); x.lineTo(256, y); x.stroke(); }
    x.strokeStyle = '#1d2a44'; x.lineWidth = 6; x.beginPath(); x.moveTo(30, 90);
    for (let i = 1; i < 12; i++) x.lineTo(30 + i * 18, 90 + (i % 2 ? -22 : 8));
    x.stroke();
  });
  face.side = THREE.DoubleSide;
  part(g, new THREE.PlaneGeometry(0.24, 0.17), face);
  return g;
}

/** A reel of printer filament. */

/** A coil of bare copper wire, tied in two places. */
function wire() {
  const g = new THREE.Group(), copper = metal('#d4813c', 0.3);
  for (let i = 0; i < 6; i++) part(g, new THREE.TorusGeometry(0.11 - (i % 3) * 0.006, 0.008, 8, 40), copper, (i % 2) * 0.004, 0, (i - 2.5) * 0.012);
  for (const s of [-1, 1]) part(g, new THREE.BoxGeometry(0.03, 0.036, 0.092), mat('#1f1f1f'), s * 0.11, 0, 0);
  part(g, new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8), copper, 0.06, 0.12, 0.02).rotation.z = -0.9;
  return g;
}

/** The pulse blaster, side on, as it is shown off and listed. */
function blaster() {
  const g = new THREE.Group(), gun = blasterModel();
  gun.rotation.y = Math.PI / 2; gun.position.x = -0.1; g.add(gun);
  return g;
}

/** The fake signal transmitter: a box of electronics with a mast that stands up out of it. */
function jammer() {
  const g = new THREE.Group();
  const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });
  const olive = mat('#3d4a34'), dark = mat('#14181f'), steel = mat('#aab2bd', { metalness: 0.85, roughness: 0.3 }), glow = mat('#53e0ff', { emissive: '#53e0ff', emissiveIntensity: 1.4 });
  const add = (parent, geometry, material, x, y, z) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; };
  add(g, new THREE.BoxGeometry(0.5, 0.28, 0.34), olive, 0, 0.14, 0);
  add(g, new THREE.BoxGeometry(0.42, 0.02, 0.26), dark, 0, 0.29, 0);
  for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(0.04, 0.04, 0.012), glow, -0.15 + i * 0.1, 0.17, 0.176);
  for (const x of [-0.24, 0.24]) add(g, new THREE.BoxGeometry(0.05, 0.31, 0.37), dark, x, 0.15, 0);
  const mast = new THREE.Group(); mast.name = 'mast'; mast.position.y = 0.3; g.add(mast);
  add(mast, new THREE.CylinderGeometry(0.018, 0.025, 1.2, 10), steel, 0, 0.6, 0);
  for (const [y, r] of [[0.75, 0.16], [0.95, 0.12], [1.12, 0.08]]) add(mast, new THREE.TorusGeometry(r, 0.008, 8, 24).rotateX(Math.PI / 2), steel, 0, y, 0);
  add(mast, new THREE.SphereGeometry(0.035, 12, 10), glow, 0, 1.23, 0);
  return g;
}

const BUILD = { jammer, card, scrap, battery, circuit, bat, chit, wire, blaster };
const made = {};
/** A fresh copy of an item; geometry and materials are shared between copies. */
export function itemModel(kind) { return (made[kind] ||= BUILD[kind]()).clone(true); }
